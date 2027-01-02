import { worksOf } from '../domain/character/works';
import { applyStates, remembersState, setState, stateChanges, stateReference } from '../domain/character/state-memory';
import { advanceLayer, hasUnderwear } from '../domain/character/underwear';
import { getConfig } from './context';
import { characterIdForNoteSession, queueChatNote, readChatNote, writeChatNote } from '../storage/chat-session-store';
import { readCharacterRoster } from '../storage/character-roster';
import { characterNoteLlmContent, readCharacterMainNote } from './character-note';
import type { MainPicks } from './author-note-presets';
import { GLOBAL_SCOPE, SESSION_AUTHOR_NOTE_PRESETS_KEY } from '../core/constants';
import type { ApiResult } from '../core/types';
import { cleanText, sessionIdHash } from '../core/util/text';
import { joinSessionAuthorNote, parseSessionAuthorNote, parseSessionWear, formatSessionOutfitReference, sessionAuthorNoteSystemContent, type SessionWearEntry } from '../domain/tagging/session-note';
import { parseWearState } from '../domain/character/wear-state';
import { psGet, psSet } from '../storage/device-store';
import { parseSessionCostumes, type SessionCostumeEntry } from '../domain/tagging/session-note';
import { costumeKey, resolveCostumeWear } from '../domain/character/costume';
import { resolveCharacter } from '../domain/character/roster';
import type { CharacterRecord } from '../core/types';

// Only explicit edits advance this revision. A running job must not undo them.
const outfitRevisions = new Map<string, number>();
export function sessionOutfitRevision(id: string): number { return outfitRevisions.get(id) || 0; }

let noteUpdates: Promise<unknown> = Promise.resolve();
function updateNote<T>(work: () => Promise<T>): Promise<T> {
  const next = noteUpdates.then(work);
  noteUpdates = next.catch(() => {});
  return next;
}

export interface SessionNotePreset {
  id: string;
  name: string;
  prefix: string;
  suffix: string;
}

function asPresets(raw: unknown): SessionNotePreset[] {
  const rec = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as { items?: unknown } : null;
  const arr = Array.isArray(raw) ? raw : Array.isArray(rec?.items) ? rec!.items : [];
  const out: SessionNotePreset[] = [];
  for (const row of arr) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const id = cleanText(r.id, 80);
    const name = cleanText(r.name, 80);
    if (!id || !name) continue;
    out.push({
      id,
      name,
      prefix: cleanText(r.prefix ?? r.text, 8000),
      suffix: cleanText(r.suffix ?? r.post, 8000),
    });
  }
  return out;
}

/** Notes belong to an actual chat, independently of gallery/roster scope. */
export function chatNoteSessionId(sessionId: unknown, extra: Record<string, unknown> = {}): string {
  const characterId = cleanText(extra.character_id ?? extra.characterId, 200);
  const chatId = cleanText(extra.chat_id ?? extra.chatId, 200);
  if (characterId && chatId && chatId !== '__unified__') {
    return `risu_${sessionIdHash(`${characterId}|${chatId}`)}`;
  }
  return cleanText(sessionId, 200);
}

export async function getSessionAuthorNote(
  sessionId: unknown,
  extra: Record<string, unknown> = {},
): Promise<ApiResult> {
  const id = chatNoteSessionId(sessionId, extra);
  if (!id) throw new Error('session_id required');
  const raw = await readChatNote(id);
  const parsed = parseSessionAuthorNote(raw);
  const text = joinSessionAuthorNote(parsed.prefix, parsed.suffix);
  // `wear` is omitted when empty so responses without remembered outfits stay
  // byte-identical to the pre-wear shape (parity + deepEqual tests).
  const { wear, ...rest } = parsed;
  void wear;
  return {
    ok: true,
    session_id: id,
    ...rest,
    ...(parsed.wear.length ? { wear: parsed.wear } : {}),
    text,
  };
}

interface NoteCast {
  roster?: readonly CharacterRecord[];
  listed?: readonly CharacterRecord[];
  notesOnly?: boolean;
}

// Older records have no scope. A known global and a bot-local person can share a name-based id.
function otherOwner(scope?: string, row?: CharacterRecord): boolean {
  return !!scope && !!row?.scope && (scope === GLOBAL_SCOPE) !== (row.scope === GLOBAL_SCOPE);
}

/** Filter a copy for generation only. A missing id can be a legacy note, so only
 * exclude confirmed disabled people or records belonging to another owner. */
export async function generationMemories(note: unknown, characterId: string, roster: readonly CharacterRecord[]) {
  const { wear, costumes = [], states = {} } = parseSessionAuthorNote(note);
  const rows = new Map(roster.map(row => [row.id, row]));
  const hidden = new Set(roster.filter(row => row.disabled).map(row => row.id));
  for (const entry of costumes) if (otherOwner(entry.scope, rows.get(entry.id))) hidden.add(entry.id);
  const remembered = [...wear, ...costumes].map(entry => entry.id).concat(Object.keys(states));
  if (remembered.some(key => !rows.has(key))) {
    const scopes = characterId ? [characterId, GLOBAL_SCOPE] : [GLOBAL_SCOPE];
    for (const scope of scopes) {
      const stored = await readCharacterRoster(scope).catch(() => []);
      for (const row of stored) if (row.disabled && !rows.has(row.id)) hidden.add(row.id);
    }
  }
  for (const key of hidden) delete states[key];
  return { wear: wear.filter(e => !hidden.has(e.id)), costumes: costumes.filter(e => !hidden.has(e.id)), states };
}

/**
 * Empty when no session or no text. Callers append this after the global note. `outfits`: the caller's roster, whose
 * lines (`listed`) give those people's outfits already (they are left out of this chat's outfits), and in which a
 * costume is the default by its place ([0]) rather than by its name.
 */
export async function sessionAuthorNoteLlmContent(sessionId: unknown, outfits: NoteCast = {}): Promise<string> {
  const { notes, worn } = await sessionAuthorNoteParts(sessionId, outfits);
  return [notes, worn].filter(Boolean).join('\n\n');
}
/**
 * The same in its two parts: `notes`, what the user wrote for the bot and for this chat (theirs to change, and so the
 * same from one reply to the next), and `worn`, what its people wear now (the chat's, changing as it goes). A request
 * that is read cheaply where it begins as the last one did keeps them apart: the first among what stays.
 */
export async function sessionAuthorNoteParts(sessionId: unknown, outfits: NoteCast = {}): Promise<{ notes: string; worn: string }> {
  const id = cleanText(sessionId, 200);
  if (!id) return { notes: '', worn: '' };
  try {
    const note = await getSessionAuthorNote(id);
    const characterId = await characterIdForNoteSession(id).catch(() => '');
    // The bot's note goes first: the session's own, after it, wins where they disagree.
    const bot = await characterNoteLlmContent(characterId);
    const notes = [bot, sessionAuthorNoteSystemContent(note)].filter(Boolean).join('\n\n');
    if (outfits.notesOnly) return { notes, worn: '' };
    const { wear, costumes, states } = await generationMemories(note, characterId, outfits.roster ?? []);
    const rows = new Map((outfits.roster ?? []).map(row => [cleanText(row.id, 200), row]));
    const isDefault = (entry: SessionCostumeEntry): boolean => {
      const row = rows.get(entry.id);
      return row && (!entry.scope || entry.scope === row.scope) ? resolveCostumeWear(row, entry.costume).index === 0 : costumeKey(entry.costume) === 'default';
    };
    const ref = formatSessionOutfitReference(wear, costumes,
      { skip: new Set((outfits.listed ?? []).map(row => cleanText(row.id, 200)).filter(Boolean)), isDefault });
    const appearance = remembersState(getConfig().card) ? stateReference(states) : '';
    return { notes, worn: [ref, appearance].filter(Boolean).join('\n') };
  } catch {
    return { notes: '', worn: '' };
  }
}

export async function chatMainPicks(sessionId: unknown, lite = false): Promise<[MainPicks, MainPicks]> {
  const id = cleanText(sessionId, 200);
  const picks = (row: MainPicks & {lite_main_note?: string; lite_main_note2?: string}): MainPicks =>
    lite ? { main_note: row.lite_main_note, main_note2: row.lite_main_note2 } : { main_note: row.main_note, main_note2: row.main_note2 };
  let chat: MainPicks = {}, bot: MainPicks = {};
  if (id) {
    chat = picks(parseSessionAuthorNote(await readChatNote(id).catch(() => '')));
    if (!chat.main_note || !chat.main_note2) {
      const cid = await characterIdForNoteSession(id).catch(() => '');
      if (cid) bot = picks(await readCharacterMainNote(cid).catch(() => ({})));
    }
  }
  return [chat, bot];
}

async function setSessionAuthorNoteUnlocked(
  sessionId: unknown,
  body: Record<string, unknown> | unknown,
): Promise<ApiResult> {
  const rec = body && typeof body === 'object' && !Array.isArray(body)
    ? body as Record<string, unknown>
    : { text: body };
  const id = chatNoteSessionId(sessionId, rec);
  if (!id) throw new Error('session_id required');
  const patch: Record<string, unknown> = {};
  for (const key of ['prefix', 'suffix', 'preset_id', 'location', 'main_note', 'main_note2', 'lite_main_note', 'lite_main_note2']) {
    if (rec[key] != null) patch[key] = rec[key];
  }
  if(Array.isArray(rec.original_works)) patch.original_works=worksOf(rec.original_works);
  if (rec.character_state && typeof rec.character_state === 'object') {
    const edit = rec.character_state as Record<string, unknown>;
    const states = parseSessionAuthorNote(await readChatNote(id)).states ?? {};
    setState(states, cleanText(edit.id, 200), cleanText(edit.name, 200), edit.text);
    patch.states = states;
  }
  if (rec.wear != null) {
    const entries = parseSessionWear(rec.wear);
    patch.wear = Object.fromEntries(entries.map((e) => [e.id, { name: e.name, wear: e.wear, ...(e.underwear ? { underwear: e.underwear } : {}) }]));
  }
  if (rec.costumes != null) patch.costumes = Object.fromEntries(parseSessionCostumes(rec.costumes).map(e => [e.id, { name: e.name, scope: e.scope, costume: e.costume }]));
  if (rec.prefix == null && rec.suffix == null && rec.text != null) {
    patch.prefix = rec.text;
    patch.suffix = '';
  }
  if (rec.preset_id == null && rec.presetId != null) patch.preset_id = rec.presetId;
  if (rec.location == null && rec.location_tags != null) patch.location = rec.location_tags;
  for (const key of Object.keys(patch)) {
    // wear is already a validated id→{name, wear} map, not text — cleanText
    // would stringify it into oblivion.
    if (key === 'original_works' || key === 'wear' || key === 'costumes' || key === 'states') continue;
    patch[key] = cleanText(patch[key], key === 'location' ? 800 : key === 'preset_id' || key === 'main_note' || key === 'main_note2' || key === 'lite_main_note' || key === 'lite_main_note2' ? 80 : 8000);
  }
  const next = parseSessionAuthorNote(await writeChatNote(id, patch));
  if (rec.wear != null || rec.costumes != null || patch.states) outfitRevisions.set(id, sessionOutfitRevision(id) + 1);
  const { prefix, suffix } = next;
  // Same omission as GET: no wear key when nothing is remembered.
  const { wear: _worn, ...rest } = next;
  void _worn;
  return {
    ok: true,
    session_id: id,
    ...rest,
    ...(next.wear.length ? { wear: next.wear } : {}),
    text: joinSessionAuthorNote(prefix, suffix),
  };
}

/** Keep prefix/suffix; write the running place tags after a job. */
function persistSessionLocationUnlocked(sessionId: unknown, location: unknown): Promise<void> {
  const id = cleanText(sessionId, 200);
  if (!id) return Promise.resolve();
  // Rides the reply's bake write (chat-session-store); written alone only if no bake comes.
  return queueChatNote(id, { location: cleanText(location, 800) });
}

/**
 * Replace the session's remembered outfit map with the latest generation's
 * final states. `clothed` is the default and is never stored — an empty map
 * means "everyone clothed", which also clears a stale nude entry when a
 * character dresses again. Looks are never touched; only the wear key.
 */
export interface SessionWearPersistEntry {
  id?: unknown;
  name?: unknown;
  wear?: unknown;
}

function persistSessionWearStatesUnlocked(sessionId: unknown, entries: SessionWearPersistEntry[]): Promise<void> {
  const id = cleanText(sessionId, 200);
  if (!id) return Promise.resolve();
  const map: Record<string, { name: string; wear: string }> = {};
  for (const entry of entries || []) {
    const wid = cleanText(entry?.id, 200);
    const wear = parseWearState(entry?.wear);
    if (!wid || !wear || wear === 'clothed') continue;
    map[wid] = { name: cleanText(entry?.name, 200) || wid, wear };
  }
  return writeChatNote(id, { wear: map }).then(() => {});
}

/**
 * The chat's cast in recent order (ids), for the streaming-tag roster. It rides
 * in the note but is not part of what the note API returns. It is written only
 * once a reply is finished: writing the chat while Risu streams into it would
 * put back the chat as it was before the reply.
 */
const RECENT_CAST_LIMIT = 40;
const recentCasts = new Map<string, string[]>();
const unsavedCasts = new Set<string>();
// An empty saved list also means this chat has already had its initial scan.
const initializedCasts = new Set<string>();
export const hasCastHistory = (id: string): boolean => initializedCasts.has(id);

export async function sessionRecentCast(id: string): Promise<string[]> {
  const held = recentCasts.get(id);
  if (held) return held;
  const raw = await readChatNote(id).catch(() => null) as { recent_cast?: unknown } | null;
  const ids = Array.isArray(raw?.recent_cast) ? raw!.recent_cast.map(v => cleanText(v, 200)).filter(Boolean) : [];
  if (Array.isArray(raw?.recent_cast)) initializedCasts.add(id);
  recentCasts.set(id, ids);
  return ids;
}

export function rememberRecentCast(id: string, ids: readonly string[]): void {
  const next = ids.slice(0, RECENT_CAST_LIMIT);
  if (hasCastHistory(id) && JSON.stringify(recentCasts.get(id)) === JSON.stringify(next)) return;
  initializedCasts.add(id);
  recentCasts.set(id, next);
  unsavedCasts.add(id);
}

/** Called when a reply is committed. */
export function saveRecentCasts(): Promise<void> {
  const ids = [...unsavedCasts];
  unsavedCasts.clear();
  return updateNote(async () => {
    for (const id of ids) await queueChatNote(id, { recent_cast: recentCasts.get(id) ?? [] });
  });
}

export function setSessionAuthorNote(sessionId: unknown, body: Record<string, unknown> | unknown): Promise<ApiResult> {
  return updateNote(() => setSessionAuthorNoteUnlocked(sessionId, body));
}

export function persistSessionLocation(sessionId: unknown, location: unknown): Promise<void> {
  // Only ever called once a reply is done: the moment the recent cast can be written too.
  return updateNote(() => persistSessionLocationUnlocked(sessionId, location)).then(saveRecentCasts);
}

export function persistSessionWearStates(sessionId: unknown, entries: SessionWearPersistEntry[]): Promise<void> {
  return updateNote(() => persistSessionWearStatesUnlocked(sessionId, entries));
}

export type { SessionWearEntry };

/** Session continuity is a temporary roster view, never a roster write. */
export function rosterWithSessionOutfits(roster: CharacterRecord[], note: unknown): CharacterRecord[] {
  const parsed = parseSessionAuthorNote(note);
  return roster.map(row => {
    const saved = parsed.costumes?.find(e => e.id === row.id);
    if (otherOwner(saved?.scope, row)) return { ...row };
    const wear = parsed.wear.find(e => e.id === row.id);
    const pick = !saved?.scope || saved.scope === row.scope ? saved : undefined;
    return { ...row, ...(wear ? { wear_state: wear.wear } : {}), ...(wear?.underwear ? { underwear: wear.underwear } : {}),
      ...(pick ? { active_costume: resolveCostumeWear(row, pick.costume).index } : {}) };
  });
}

/** Ids of the people this chat's shots have drawn: the note keeps what each of them wore. */
export function sessionDrawnCast(note: unknown): Set<string> {
  const parsed = parseSessionAuthorNote(note);
  return new Set([...parsed.wear, ...(parsed.costumes ?? [])].map(entry => entry.id));
}

/** Successful shots only, in narrative order; absent cast retain their state. */
export function persistSessionOutfits(id: string, shots: Array<{characters?: unknown; comic_page?: unknown}>, roster: CharacterRecord[], revision: number): Promise<void> {
  return updateNote(async () => {
    if (sessionOutfitRevision(id) !== revision) return;
    const old = parseSessionAuthorNote(await readChatNote(id));
    const wear = Object.fromEntries(old.wear.map(e => [e.id, { name: e.name, wear: e.wear, ...(e.underwear ? { underwear: e.underwear } : {}) }]));
    const costumes = Object.fromEntries((old.costumes || []).map(e => [e.id, { name: e.name, scope: e.scope, costume: e.costume }]));
    const card = getConfig().card;
    const states = old.states ?? {};
    let stateChanged = false;
    const liteWardrobe = card.lite_mode && card.costume;
    for (const shot of shots) {
      const page = shot.comic_page as { slots?: unknown } | undefined;
      const chars = page && Array.isArray(page.slots) ? page.slots : Array.isArray(shot.characters) ? shot.characters : [];
      if (remembersState(card)) {
        // A comic may put changes on the page cast or directly on a panel.
        const entries = page && Array.isArray(shot.characters) ? [...shot.characters, ...chars] : chars;
        for (const ch of entries) {
          const changes = stateChanges(ch?.state);
          if (!changes.length) continue;
          const row = resolveCharacter(cleanText(ch.name, 200), roster);
          if (!row) continue;
          const before = states[row.id]?.text ?? '';
          const after = applyStates(before, changes);
          if (after === before) continue;
          setState(states, row.id, row.name, after);
          stateChanged = true;
        }
      }
      for (const [index, ch] of chars.entries()) {
        if (!ch || typeof ch !== 'object') continue;
        const row = resolveCharacter(cleanText(ch.name, 200), roster);
        if (!row) continue;
        const state = parseWearState(ch.wear_state);
        // A later stream block may change only a layer, leaving the earlier costume implicit.
        const previous = costumes[row.id];
        const picked = resolveCostumeWear(row, ch.costume, !previous?.scope || previous.scope === row.scope ? previous?.costume : undefined);
        const person = liteWardrobe && card.underwear_enabled ? { ...row, ...picked } : row;
        if (card.underwear_enabled && hasUnderwear(person)) {
          const baked = Array.isArray(shot.characters) ? shot.characters[index] : undefined;
          wear[row.id] = { name: row.name, ...advanceLayer(person, wear[row.id], baked?.wear_state ?? state, baked?.underwear ?? ch.underwear) };
        } else if (state) wear[row.id] = { name: row.name, wear: state };
        costumes[row.id] = { name: row.name, scope: row.scope || '', costume: picked.name };
      }
    }
    if (sessionOutfitRevision(id) !== revision) return;
    await queueChatNote(id, { wear, costumes, ...(stateChanged ? { states } : {}) });
  });
}

export async function listSessionAuthorNotePresets(): Promise<ApiResult> {
  const items = asPresets(await psGet(SESSION_AUTHOR_NOTE_PRESETS_KEY));
  return { ok: true, items };
}

export async function saveSessionAuthorNotePresets(items: unknown): Promise<ApiResult> {
  const next = asPresets(items);
  await psSet(SESSION_AUTHOR_NOTE_PRESETS_KEY, { items: next });
  return { ok: true, items: next };
}
