import { forgetOrphans, orphanMade, type OrphanMade } from '../services/emotion-assets';
import { cleanOrphans, orphanReport, type OrphanItem } from '../services/roster-store';

/**
 * 관리 › 안 쓰는 캐릭터 기억: what is kept for nobody (services/roster-store.ts `orphanReport`): the people and the
 * folders of a bot that is gone, a bot's old lorebook rows that plugin storage's rows stand in front of, and rows
 * kept aside when a roster was written back into its bot. They are listed, ticked by the reader, and only the
 * ticked ones are deleted, after a yes: who is gone is asked again first, so a bot that came back keeps its own.
 * One more line stands for 1.x's 고아 메모 정리: the records of pictures Omni drew (faces, backgrounds) for a bot or a
 * person that is gone (services/emotion-assets.ts). Only the records go, never Risu's files.
 */
const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
const WHAT: Record<OrphanItem['kind'], (count: number) => string> = {
  bot: count => `없어진 봇의 캐릭터 ${count}명`,
  folders: count => `없어진 봇의 폴더 ${count}개`,
  copies: count => `봇 로어북에 남은 옛 사본 ${count}줄`,
  old: count => `옮길 때 따로 둔 옛 목록 ${count}명`,
};

let items: OrphanItem[] = [], listed = true, loaded = false, failed = '';
let made: OrphanMade | null = null;
const MADE = 'made:records';
const picked = new Set<string>();
const keyOf = (item: OrphanItem): string => `${item.kind}:${item.botId}`;

export async function loadOrphans(changed: () => void): Promise<void> {
  loaded = false; failed = ''; items = []; picked.clear();
  changed();
  made = null;
  try { const report = await orphanReport(); items = report.items; listed = report.listed; made = await orphanMade().catch(() => null); }
  catch (error) { failed = String((error as Error)?.message || error); }
  loaded = true;
  changed();
}
export function orphansBody(): string {
  if (!loaded) return '<p class="hint">남은 기록을 찾는 중…</p>';
  if (failed) return `<p class="hint">${esc(failed)}</p>`;
  const records = made?.records.length || 0;
  if (!items.length && !records) return `<p class="hint">${listed ? '정리할 기록이 없어요.' : '봇 목록을 읽지 못해서 없어진 봇을 가릴 수 없어요. 잠시 뒤에 다시 열어 주세요.'}</p>`;
  const rows = items.map(item => `<button class="hit${picked.has(keyOf(item)) ? ' cur' : ''}" data-act="안 쓰는 기억 · ${esc(keyOf(item))}">${esc(WHAT[item.kind](item.count))}<em>${esc(item.name)}</em></button>`).join('');
  const drawn = records ? `<button class="hit${picked.has(MADE) ? ' cur' : ''}" data-act="안 쓰는 기억 · ${MADE}">그린 그림의 기록 ${records}개<em>없어진 봇 ${made!.bots}개 · 없어진 인물 ${made!.people}명 (그림 파일은 그대로)</em></button>` : '';
  return `<p class="hint">지울 것을 골라요 · ${picked.size}개 고름</p><div class="card lines">${rows}${drawn}</div>`;
}
export function toggleOrphan(key: string): boolean {
  if (key !== MADE && !items.some(item => keyOf(item) === key)) return false;
  if (picked.has(key)) picked.delete(key); else picked.add(key);
  return true;
}
export const orphansPicked = (): number => picked.size;
export async function cleanPicked(): Promise<number> {
  const list = items.filter(item => picked.has(keyOf(item)));
  let done = list.length ? await cleanOrphans(list.map(item => ({ kind: item.kind, botId: item.botId }))) : 0;
  // Asked again at the moment of deleting: a bot or a person that came back meanwhile keeps its records.
  if (picked.has(MADE)) { const now = await orphanMade(); if (now?.records.length) { await forgetOrphans(now.records); done++; } }
  picked.clear();
  return done;
}
