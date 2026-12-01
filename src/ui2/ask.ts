import { glossaryLlmCommand, soundLlmCommand } from '../sound-ui/llm';
import { llmForChoice } from '../tts-ui/llm-actions';
import type { LlmCommand, LlmProposal } from '../tts-ui/llm-command';
import { voiceLlmCommand } from '../tts-ui/voice-llm';

/**
 * 모델에게 정리 맡기기 (the ⋯ of 목소리 · 음악 · 효과음 · 낱말): a request in words, the model's changes as a list to
 * tick, and one apply. The asking and the applying are 1.x's own (each list's `LlmCommand`: what it proposes, how a
 * proposal is applied, when one has gone stale); only the two sheets are the shell's. Nothing changes until
 * 「고른 것 적용」, and a list that changed meanwhile is asked again rather than written over.
 */
const COMMANDS: Record<string, () => LlmCommand> = {
  목소리: () => voiceLlmCommand(() => {}),
  음악: () => soundLlmCommand('bgm', () => {}),
  효과음: () => soundLlmCommand('sfx', () => {}),
  낱말: () => glossaryLlmCommand(() => {}),
};

let command: LlmCommand | null = null;
let proposals: LlmProposal[] = [];
const off = new Set<number>();

/** Whether a list can be handed to the model, and the command for the one being asked about. */
export const canAsk = (list: string): boolean => list in COMMANDS;
export function askFor(list: string): void { command = COMMANDS[list]?.() ?? null; proposals = []; off.clear(); }
/** What the first sheet says: how much there is to sort, an example of a request, and whether pasted source helps. */
export const askScope = (): { scope: string; example: string; source: boolean } => ({ scope: command?.scope || '', example: command?.placeholder || '', source: command?.source === true });

/** The model's proposals for a request; an empty list is a plain answer ("nothing to change"). */
export async function propose(request: string, source: string): Promise<number> {
  if (!command) throw new Error('정리할 목록을 찾지 못했어요');
  if (!request.trim() && !source.trim()) throw new Error('무엇을 할지 적어 주세요');
  // The model the sound side's helper uses (소리 › 글 모델), as 1.x's dialog starts with.
  proposals = await command.propose(request.trim(), command.source ? source : '', llmForChoice('shared'));
  off.clear();
  return proposals.length;
}

/** The second sheet: every proposal, ticked until tapped. A label is 1.x's own markup (already escaped there). */
export function proposalsBody(): string {
  if (!proposals.length) return '<p class="hint">바꿀 것이 없다는 답이에요.</p>';
  return `<p class="hint">${proposals.length - off.size} / ${proposals.length}개 적용 · 누르면 빼요</p><div class="card lines">${proposals.map((row, at) => `<button class="hit${off.has(at) ? '' : ' cur'}" data-act="정리안 · ${at}">${row.label}</button>`).join('')}</div>`;
}
export function toggleProposal(at: number): boolean {
  if (!proposals[at]) return false;
  if (off.has(at)) off.delete(at); else off.add(at);
  return true;
}
export async function applyProposals(): Promise<number> {
  if (!command) throw new Error('정리할 목록을 찾지 못했어요');
  const picked = proposals.filter((_, at) => !off.has(at));
  if (!picked.length) throw new Error('적용할 것을 골라 주세요');
  // A proposal describes the list as it was when asked.
  if (picked.some(row => row.stale?.())) throw new Error('그사이 목록이 바뀌었어요. 정리안을 다시 받아 주세요');
  for (const row of picked) row.apply();
  await command.commit();
  proposals = []; off.clear();
  return picked.length;
}
