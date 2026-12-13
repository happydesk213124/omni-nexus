import { forgetOrphans, orphanMade, type OrphanMade } from '../services/emotion-assets';
import { cleanOrphans, orphanReport, type OrphanItem } from '../services/roster-store';
import type { WorkLog } from './work';

/**
 * 관리 › 저장하는 곳 › 안 쓰는 기억 정리 (and 캐릭터 ⋯'s, 관리 › 지우기's): what is kept for nobody (services/roster-store.ts
 * `orphanReport`): what plugin storage
 * keeps for nobody: the people and the folders of a bot that is gone, and rows an older version kept aside when it
 * wrote a roster back into its bot. A lorebook is never touched (a bot's own copy stays its own). Everything found
 * starts ticked, grouped by what it is: the reader takes out what to keep (a line, a group, or all) and clears the
 * rest with one button, asked and shown as it goes in the work sheet (work.ts). Who is gone is asked again at that
 * moment, so a bot that came back keeps its own.
 * One more line stands for 1.x's 고아 메모 정리: the records of pictures Omni drew (faces, backgrounds) for a bot or a
 * person that is gone (services/emotion-assets.ts). Only the records go, never Risu's files.
 */
const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
const WHAT: Record<OrphanItem['kind'], (count: number) => string> = {
  bot: count => `없어진 봇의 캐릭터 ${count}명`,
  folders: count => `없어진 봇의 폴더 ${count}개`,
  old: count => `예전에 따로 둔 옛 목록 ${count}명`,
  voices: count => `없어진 봇의 목소리 배정 ${count}명`,
  shots: count => `없어진 봇의 채팅 그림 목록 ${count}장`,
  notes: count => `없어진 봇의 노트 ${count}개`,
  chatNotes: count => `지운 채팅의 노트 ${count}개`,
};
/** The groups, in the order shown: a gone bot's things together, then what moving the store left behind. */
const GROUPS: ReadonlyArray<{ id: string; title: string; kinds: ReadonlyArray<OrphanItem['kind'] | 'made'> }> = [
  { id: 'gone', title: '없어진 봇', kinds: ['bot', 'folders', 'voices', 'shots', 'notes'] },
  { id: 'chats', title: '지운 채팅', kinds: ['chatNotes'] },
  { id: 'old', title: '예전 버전이 따로 둔 목록', kinds: ['old'] },
  { id: 'made', title: '그린 그림의 기록', kinds: ['made'] },
];

let items: OrphanItem[] = [], listed = true, loaded = false, failed = '';
let made: OrphanMade | null = null;
const MADE = 'made:records';
const picked = new Set<string>();
const keyOf = (item: OrphanItem): string => `${item.kind}:${item.botId}`;
/** Every line there is, by key, with the group it sits in. */
function lines(): Array<{ key: string; group: string }> {
  const groupOf = (kind: OrphanItem['kind'] | 'made'): string => GROUPS.find(group => group.kinds.includes(kind))!.id;
  return [...items.map(item => ({ key: keyOf(item), group: groupOf(item.kind) })), ...(made?.records.length ? [{ key: MADE, group: 'made' }] : [])];
}

export async function loadOrphans(changed: () => void): Promise<void> {
  loaded = false; failed = ''; items = []; picked.clear();
  changed();
  made = null;
  try { const report = await orphanReport(); items = report.items; listed = report.listed; made = await orphanMade().catch(() => null); }
  catch (error) { failed = String((error as Error)?.message || error); }
  // Everything starts ticked: what is here is kept for nobody, so clearing it is the usual wish; keeping is the exception.
  for (const line of lines()) picked.add(line.key);
  loaded = true;
  changed();
}

/** A gone bot is named by its people, not its id: 「린 · 미선 외 2명」. */
function whoOf(item: OrphanItem): string {
  const names = item.people || [];
  // A list of pictures has no names: what clearing it leaves is said instead.
  if (item.kind === 'shots') return '목록만 지워요 · 그림은 Risu의 인레이 관리에서 지워요';
  // Notes have no people either: whose they were is said.
  if (item.kind === 'notes') return '이 캐릭터 노트 · 이 채팅 노트';
  if (item.kind === 'chatNotes') return `${item.name} · 이 채팅 노트`;
  if (!names.length) return item.kind === 'old' ? item.name : '이름 없음';
  const shown = names.slice(0, 3).join(' · '), more = names.length - 3;
  return `${item.kind === 'old' ? `${item.name} · ` : ''}${shown}${more > 0 ? ` 외 ${more}${item.kind === 'folders' ? '개' : '명'}` : ''}`;
}
const size = (bytes: number): string => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(bytes / 1024))}KB`);
const line = (key: string, title: string, sub: string): string => {
  const on = picked.has(key);
  return `<button class="hit pick${on ? ' cur' : ''}" aria-pressed="${on}" data-act="안 쓰는 기억 · ${esc(key)}"><i class="tick">${on ? '✓' : ''}</i><span>${esc(title)}<em>${esc(sub)}</em></span></button>`;
};

export function orphansBody(): string {
  if (!loaded) return '<p class="hint">남은 기록을 찾는 중…</p>';
  if (failed) return `<p class="hint">${esc(failed)}</p>`;
  const all = lines();
  if (!all.length) return `<p class="hint">${listed ? '정리할 기록이 없어요. 깨끗해요.' : '봇 목록을 읽지 못해서 없어진 봇을 가릴 수 없어요. 잠시 뒤에 다시 열어 주세요.'}</p>`;
  const groups = GROUPS.map(group => {
    const rows = group.id === 'made'
      ? (made?.records.length ? [line(MADE, `그린 그림의 기록 ${made.records.length}개`, `없어진 봇 ${made.bots}개 · 없어진 인물 ${made.people}명${made.bytes ? ` · 약 ${size(made.bytes)}` : ''} (그림 파일은 그대로)`)] : [])
      : items.filter(item => group.kinds.includes(item.kind)).map(item => line(keyOf(item), WHAT[item.kind](item.count), whoOf(item)));
    if (!rows.length) return '';
    const keys = all.filter(one => one.group === group.id), full = keys.every(one => picked.has(one.key));
    return `<div class="orphgroup"><button class="orphtitle" data-act="안 쓰는 기억 묶음 · ${group.id}">${esc(group.title)} · ${keys.length}<span>${full ? '전부 빼기' : '전부 고르기'}</span></button><div class="card lines">${rows.join('')}</div></div>`;
  }).join('');
  const full = all.every(one => picked.has(one.key));
  return `<p class="hint">플러그인 저장소에서 주인이 없어진 것만 보여요. 봇과 그림 파일은 건드리지 않아요. 전부 골라 두었으니 남길 것만 눌러서 빼요.</p>`
    + `<div class="orphhead"><b>${all.length}개 중 ${picked.size}개 지움</b><button class="btn sm" data-act="안 쓰는 기억 묶음 · 전부">${full ? '전부 빼기' : '전부 고르기'}</button></div>${groups}`;
}
/** A line, a group (`묶음 · <group>`) or all of them (`묶음 · 전부`): a group or all, fully ticked, is emptied; else filled. */
export function toggleOrphan(key: string): boolean {
  if (!lines().some(one => one.key === key)) return false;
  if (picked.has(key)) picked.delete(key); else picked.add(key);
  return true;
}
export function toggleOrphanGroup(group: string): boolean {
  const keys = lines().filter(one => group === '전부' || one.group === group).map(one => one.key);
  if (!keys.length) return false;
  const full = keys.every(key => picked.has(key));
  for (const key of keys) { if (full) picked.delete(key); else picked.add(key); }
  return true;
}
export const orphansPicked = (): number => picked.size;
/** What the ticked lines are, as the work sheet lists them before the yes. */
export function pickedLines(): string[] {
  const list = items.filter(item => picked.has(keyOf(item))).map(item => `${WHAT[item.kind](item.count)} · ${whoOf(item)}`);
  return picked.has(MADE) && made ? [...list, `그린 그림의 기록 ${made.records.length}개 (그림 파일은 그대로)`] : list;
}
/** Clears the ticked lines one by one, each said as it goes; the sentence for the end. */
export async function cleanPicked(log: WorkLog): Promise<string> {
  const list = items.filter(item => picked.has(keyOf(item))), drawn = picked.has(MADE), total = list.length + (drawn ? 1 : 0);
  const label = (item: Pick<OrphanItem, 'kind' | 'botId'>): string => { const row = list.find(one => one.kind === item.kind && one.botId === item.botId); return row ? `${WHAT[row.kind](row.count)} · ${whoOf(row)}` : item.botId; };
  let at = 0, done = 0;
  if (list.length) {
    await log.step(0, total, `지우는 중 · ${label(list[0]!)}`);
    done = await cleanOrphans(list.map(item => ({ kind: item.kind, botId: item.botId })), async (item, cleared) => {
      if (cleared) log.ok(label(item)); else log.bad(`${label(item)} · 그 봇이 다시 있어서 남겼어요`);
      at++;
      await log.step(at, total, at < list.length ? `지우는 중 · ${label(list[at]!)}` : '그린 그림의 기록');
    });
  }
  // Asked again at the moment of deleting: a bot or a person that came back meanwhile keeps its records.
  if (drawn) {
    await log.step(at, total, '지우는 중 · 그린 그림의 기록');
    const now = await orphanMade();
    if (now?.records.length) { await forgetOrphans(now.records); done++; log.ok(`그린 그림의 기록 ${now.records.length}개`); }
    at++;
  }
  picked.clear();
  return done ? `${done}개를 지웠어요` : '지운 것이 없어요';
}
