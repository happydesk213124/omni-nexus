import type { CharacterRecord } from '../core/types';
import { cleanText, stripCbs } from '../core/util/text';
import { parseJsonLoose } from '../core/util/object';
import { commandBodySlotRules } from '../domain/character/body-llm';
import { commandNamePartRules } from '../domain/character/name-llm';
import {
  AGENT_REQUEST_LIMIT, AGENT_TURNS, agentChanges, agentFind, agentFirstMessage, agentOpen, agentSystem, agentToolMessage, parseAgentReply,
  type AgentChange, type AgentMessage, type AgentState, type AgentVoices,
} from '../domain/character/roster-agent';
import type { LookFolder } from '../domain/character/folders';
import { rosterAddsInstruction } from '../domain/character/roster-command';
import { authorNoteSystemContent } from '../domain/tagging/session-note';
import { mutateCharacterRoster } from '../storage/character-roster';
import { createCharactersFromDescription } from './character-create';
import { listCharacters, upsertCharacter } from './characters';
import { getConfig } from './context';
import { characterFolders, saveCharacterFolders } from './folders';
import { callLlm } from './llm-call';
import { getPrompt } from './settings';

/**
 * 캐릭터 ⋯ › 모델에게 맡기기 (domain/character/roster-agent.ts has the rules): the turns with the model, and the
 * plan applied. A request spends two calls as a rule (what to read, then the plan), one when the index is enough, and
 * never more than AGENT_TURNS: past that the model is told to answer with what it has.
 */
/** A roster as the services address it. `label`: its name as the model is told it. */
export interface AgentPlace { scope: string; characterId: string; sessionId: string; label: string }
/** What the model is doing, said to the reader while they wait. */
export interface AgentStep { kind: 'ask' | 'find' | 'open'; text: string }
export interface AgentRun { say: string; changes: AgentChange[]; notes: string[]; calls: number; stopped: boolean }

const state = async (place: AgentPlace): Promise<AgentState> => ({ rows: await listCharacters(place.scope), folders: await characterFolders(place.scope, place.characterId) });

/** `voices`: who speaks with which TTS voice now (ui2/chars-voice.ts knows), so the model can tell who has none. */
export async function runRosterAgent(place: AgentPlace, request: string, earlier: readonly string[], on: { step: (step: AgentStep) => void; stopped: () => boolean; voices?: (rows: readonly CharacterRecord[]) => AgentVoices | undefined }): Promise<AgentRun> {
  const text = cleanText(request, AGENT_REQUEST_LIMIT);
  if (!text) throw new Error('무엇을 할지 적어 주세요.');
  if (!place.scope) throw new Error('캐릭터 목록을 먼저 골라 주세요.');
  const now = await state(place), voices = on.voices?.(now.rows);
  const rules = [stripCbs(await getPrompt('command_char_edit')), commandBodySlotRules(), commandNamePartRules()].filter(Boolean).join('\n\n');
  const notes = [
    authorNoteSystemContent("Global Author's Note", await getPrompt('global_author_note')),
    authorNoteSystemContent("Asset Author's Note", await getPrompt('asset_author_note')),
  ].filter(Boolean);
  const messages: AgentMessage[] = [
    { role: 'system', content: agentSystem(rules) },
    ...notes.map(content => ({ role: 'system' as const, content })),
    { role: 'user', content: agentFirstMessage({ request: text, earlier, label: place.label, state: now, voices }) },
  ];
  const ops: unknown[] = [];
  let say = '', calls = 0, stopped = false;
  for (let turn = 1; turn <= AGENT_TURNS; turn++) {
    if (on.stopped()) { stopped = true; break; }
    on.step({ kind: 'ask', text: turn === 1 ? '목록을 보고 생각하는 중' : '받은 내용으로 정리하는 중' });
    const raw = await callLlm(getConfig().llm, messages.map(message => ({ ...message })));
    calls++;
    const reply = parseAgentReply(parseJsonLoose(raw));
    ops.push(...reply.ops);
    if (reply.say) say = reply.say;
    const reads = reply.find.length || reply.open === 'all' || reply.open.length;
    if (!reads || turn === AGENT_TURNS) break;
    const found: Record<string, string[]> = {};
    for (const word of reply.find) { found[word] = agentFind(now, word); on.step({ kind: 'find', text: `「${word}」 찾기 · ${found[word]!.length}명` }); }
    const { records, left } = agentOpen(now, reply.open);
    if (records.length) on.step({ kind: 'open', text: `${records.length}명 정보 열어 봄${left.length ? ` · ${left.length}명은 다음에` : ''}` });
    messages.push({ role: 'assistant', content: raw }, { role: 'user', content: agentToolMessage({ found, records, left, turn: turn + 1 }) });
  }
  const plan = agentChanges(ops, now, () => `folder_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, voices);
  return { say, changes: plan.changes, notes: plan.notes, calls, stopped };
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const idOf = (row: CharacterRecord): string => String(row.id);
/** The roster as it is kept (not as a list shows it): what 되돌리기 writes back, row for row. */
async function kept(scope: string): Promise<CharacterRecord[]> {
  let rows: CharacterRecord[] = [];
  await mutateCharacterRoster(scope, now => { rows = structuredClone(now); return now; });
  return rows;
}
/** What 되돌리기 needs: the kept rows and the folders as they were, and who the plan added. */
export interface AgentUndo { rows: CharacterRecord[]; folders: LookFolder[]; added: string[] }

/**
 * The picked changes, in the plan's order, over the lists as they are now (each change finds its people by id, so one
 * whose character has gone since does nothing). Only what differs is written. An edited character is saved the way
 * any edit is (upsertCharacter: the costume and name rules run), with one thing put right after: a save folds the
 * aliases already kept into the new ones, so aliases taken out would come straight back.
 */
export async function applyRosterAgent(place: AgentPlace, changes: readonly AgentChange[]): Promise<{ undo: AgentUndo; added: number }> {
  const raw = await kept(place.scope), before = await state(place);
  const next = changes.reduce((now, change) => change.apply(now), before);
  const was = new Map(before.rows.map(row => [idOf(row), row])), aliases = new Map<string, string[]>();
  for (const row of next.rows) {
    const old = was.get(idOf(row));
    if (same(old, row)) continue;
    await upsertCharacter(place.scope, row);
    if (old && !same(old.aliases, row.aliases)) aliases.set(idOf(row), [...(row.aliases || [])]);
  }
  const stay = new Set(next.rows.map(idOf)), gone = new Set(before.rows.map(idOf).filter(id => !stay.has(id)));
  if (gone.size || aliases.size) await mutateCharacterRoster(place.scope, rows => rows.filter(row => !gone.has(idOf(row))).map(row => (aliases.has(idOf(row)) ? { ...row, aliases: aliases.get(idOf(row))! } : row)));
  if (!same(before.folders, next.folders)) await saveCharacterFolders(place.scope, place.characterId, next.folders);
  const adds = changes.flatMap(change => (change.add ? [change.add] : []));
  let added = 0;
  if (adds.length) {
    const created = await createCharactersFromDescription({ character_id: place.characterId, session_id: place.sessionId || place.scope, scope: place.scope, instruction: rosterAddsInstruction(adds) });
    added = Number((created as { added?: unknown }).added) || 0;
  }
  const had = new Set(raw.map(idOf));
  return { undo: { rows: raw, folders: before.folders, added: (await kept(place.scope)).map(idOf).filter(id => !had.has(id)) }, added };
}

/**
 * 되돌리기: whoever the plan changed or removed is as they were kept, and whoever it added is gone. The rows are
 * written over as they were, not saved as edits: a save would keep whatever the old row had left empty. Someone who
 * joined the roster since by another way (the tagger) stays.
 */
export async function restoreRosterAgent(place: AgentPlace, undo: AgentUndo): Promise<void> {
  const old = new Map(undo.rows.map(row => [idOf(row), row])), added = new Set(undo.added);
  await mutateCharacterRoster(place.scope, rows => {
    const here = new Set(rows.map(idOf));
    return [...rows.filter(row => !added.has(idOf(row))).map(row => old.get(idOf(row)) ?? row), ...undo.rows.filter(row => !here.has(idOf(row)))];
  });
  await saveCharacterFolders(place.scope, place.characterId, undo.folders);
}
