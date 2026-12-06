import { actions } from './store';
import { listIsGlobal, loadCharacters } from './lists-chars';

/**
 * 캐릭터 ⋯ › 로어북 관리 및 가져오기: this bot's lorebook entries as tiles, in one sheet that does two things.
 *  - 관리: which entries are 「캐릭터 로어」 (services/lorefilter.ts): the ones about a person. A picture's tags are
 *    written from those alone (with none, from the whole lorebook). 스캔 has the model pick them from the titles, as
 *    1.x's 캐릭터 로어북 panel did; 「전체」 shows every entry, to put one in or take one out by hand.
 *  - 가져오기: the entries ticked go to `/v1/characters/import-fill`, which reads each and adds a character for it.
 * A bot never scanned is scanned once when 캐릭터 is come to (1.x did it when its tab opened): the sheet then opens
 * on what was found. The scan is one model call for a bot, and its result is kept with the bot.
 */
type Ask = (path: string, body?: unknown, timeout?: number) => Promise<unknown>;
interface Entry { key: string; kind: 'lore' | 'charinfo'; id: string; title: string; keys: string; preview: string }
interface Reply { ok?: boolean; error?: { message?: string }; selected?: unknown; initialized?: boolean; catalog?: Array<{ id?: unknown; title?: unknown; keys?: unknown; content?: unknown }> }

const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
const ask = (): Ask => { const request = actions()?.request as Ask | undefined; if (!request) throw new Error('창이 아직 준비되지 않았어요'); return request; };
const where = (): { session_id: string; character_id: string } => ({ session_id: '', character_id: '', ...actions()?.characterTarget?.() });
const sure = <T extends { ok?: boolean; error?: { message?: string } }>(reply: unknown): T => { const row = (reply || {}) as T; if (row.ok === false) throw new Error(row.error?.message || '요청에 실패했어요'); return row; };
const words = (error: unknown): string => String((error as Error)?.message || error).slice(0, 140);
const GLOBAL = '__global__';
/** The bot's own description: read into a character like an entry, but no lorebook entry (it is in neither list). */
const INFO: Entry = { key: 'charinfo:charinfo', kind: 'charinfo', id: 'charinfo', title: '봇 설명', keys: '', preview: '이 봇의 설명글을 읽어 캐릭터로 만들어요' };

// One bot at a time: the one the sheet (or the scan ahead of it) is about.
let bot = '', all: Entry[] = [], inSet = new Set<string>(), loaded = false, failed = '', said = '';
let scanning = false, busy = false, tab = 0, last = '';
let pending: Promise<void> | null = null;
let redraw: () => void = () => {};
const ticked = new Set<string>();
/** Bots read ahead this session (a visit to 캐릭터 does not read the lorebook again), and bots whose first scan was tried. */
const ahead = new Set<string>(), tried = new Set<string>();

function accept(reply: Reply): void {
  all = (reply.catalog || []).map(row => {
    const id = String(row.id || '');
    return { key: `lore:${id}`, kind: 'lore' as const, id, title: String(row.title || id), keys: (Array.isArray(row.keys) ? row.keys : []).map(String).filter(Boolean).slice(0, 6).join(', '), preview: String(row.content || '').replace(/\s+/g, ' ').trim().slice(0, 120) };
  }).filter(row => row.id);
  inSet = new Set((Array.isArray(reply.selected) ? reply.selected : []).map(String));
}
async function scan(id: string): Promise<void> {
  scanning = true; said = ''; redraw();
  try {
    const reply = sure<Reply>(await ask()('/v1/characters/lorefilter', { character_id: id, rescan: true }, 120000));
    if (id !== bot) return;
    accept(reply);
    const found = shown(0).length - 1;
    said = !all.length ? '' : found ? `스캔해서 인물 항목 ${found}개를 골랐어요` : '스캔했지만 인물 항목을 찾지 못했어요 · 「전체」에서 골라 넣어 주세요';
  } catch (error) { if (id === bot) said = `스캔하지 못했어요 · ${words(error)}`; }
  finally { scanning = false; redraw(); }
}
async function read(id: string): Promise<void> {
  const reply = sure<Reply>(await ask()(`/v1/characters/lorefilter?character_id=${encodeURIComponent(id)}`, undefined, 15000));
  if (id !== bot) return;
  accept(reply); loaded = true; failed = '';
  // Never scanned: scanned now, once (a scan that failed is not tried again by itself: 스캔 is there for it).
  if (!reply.initialized && all.length && !tried.has(id)) { tried.add(id); await scan(id); }
}
function start(id: string): Promise<void> {
  if (pending && bot === id) return pending;
  if (bot !== id) { bot = id; all = []; inSet = new Set(); loaded = false; failed = ''; said = ''; ticked.clear(); last = ''; }
  const run: Promise<void> = read(id).catch(error => { if (id === bot) { failed = words(error); loaded = true; } }).finally(() => { if (pending === run) pending = null; redraw(); });
  pending = run;
  return run;
}

/** 캐릭터 come to with a bot open: its lorebook read, and scanned if it never was, behind the list. */
export function prescanLore(): void {
  const id = where().character_id;
  if (!id || ahead.has(id) || !actions()?.request) return;
  ahead.add(id);
  void start(id);
}
/** The sheet opened: the list read again (the lorebook may have changed), or the scan already running waited for. */
export function openLore(changed: () => void): void {
  redraw = changed; ticked.clear(); last = ''; tab = 0;
  const id = where().character_id;
  if (!id) { bot = ''; all = []; inSet = new Set(); loaded = true; failed = ''; said = ''; changed(); return; }
  ahead.add(id);
  void start(id).then(() => { if (!shown(0).some(row => row.kind === 'lore') && all.length) tab = 1; changed(); });
  changed();
}

/** What a tab shows, in order: 0 캐릭터 로어, 1 전체. The bot's description leads both. */
function shown(which: number): Entry[] { return [INFO, ...(which === 0 ? all.filter(row => inSet.has(row.id)) : all)]; }
const tickedLore = (): Entry[] => all.filter(row => ticked.has(row.key));
export const loreHasSet = (): boolean => all.some(row => inSet.has(row.id));
export const loreBusy = (): boolean => scanning || busy;

export function loreBody(): string {
  const dest = listIsGlobal() ? '전역 캐릭터' : '이 채팅 캐릭터';
  const about = `<p class="hint lorehelp"><b>캐릭터 로어</b>는 이 봇의 로어북에서 인물을 적은 항목만 골라 둔 것이에요. 그림 태그를 쓸 때 로어북은 이 항목들만 읽어요 (하나도 없으면 전부 읽어요).<br><b>스캔</b>은 글 모델이 제목을 보고 인물 항목을 골라 줘요. 「전체」에서 직접 넣고 뺄 수도 있어요.<br><b>가져오기</b>는 고른 항목을 글 모델이 읽어 ${dest}로 만들어요.</p>`;
  if (!bot) return `${about}<p class="hint">봇과의 채팅을 연 뒤에 쓸 수 있어요.</p>`;
  if (!loaded) return `${about}<p class="hint busy">로어북을 읽는 중…</p>`;
  if (failed) return `${about}<p class="hint">${esc(failed)}</p>`;
  const mine = shown(0).length - 1, list = shown(tab), every = list.length > 0 && list.every(row => ticked.has(row.key));
  const tabs = `<div class="seg loretabs">${[`캐릭터 로어 ${mine}`, `전체 ${all.length}`].map((label, at) => `<button data-act="로어 탭 · ${at}" aria-pressed="${tab === at}">${label}</button>`).join('')}</div>`;
  const state = scanning ? '<p class="hint busy">글 모델이 로어북을 스캔하는 중…</p>' : said ? `<p class="hint">${esc(said)}</p>` : '';
  const head = `<div class="pickhead"><p class="hint">${ticked.size}개 고름 · Shift+클릭: 사이 전부</p><span class="pair"><button class="btn sm" data-act="로어북 스캔"${scanning ? ' disabled' : ''}>스캔</button><button class="btn sm${every ? ' pri' : ''}" data-act="로어 전체 선택" aria-pressed="${every}">${every ? '✓' : '○'} 전체 선택</button></span></div>`;
  const tiles = list.map(row => {
    const on = ticked.has(row.key);
    const mark = row.kind === 'charinfo' ? '<i class="mark info">봇 설명</i>' : tab === 1 && inSet.has(row.id) ? '<i class="mark">캐릭터 로어</i>' : '';
    return `<button class="loretile${on ? ' on' : ''}" data-act="로어 타일 · ${esc(row.key)}" aria-pressed="${on}"><i class="check">${on ? '✓' : ''}</i><b>${esc(row.title)}</b>${row.keys ? `<span>${esc(row.keys)}</span>` : ''}${row.preview ? `<em>${esc(row.preview)}</em>` : ''}${mark}</button>`;
  }).join('');
  const none = !all.length ? '<p class="hint">이 봇의 로어북에 항목이 없어요.</p>' : tab === 0 && !mine ? '<p class="hint">아직 캐릭터 로어가 없어요. 「스캔」을 누르거나 「+ 항목 넣기」로 골라 넣어 주세요.</p>' : '';
  const add = tab === 0 && all.length ? '<button class="loretile add" data-act="로어 넣으러 가기"><b>+ 항목 넣기</b><em>「전체」에서 골라 캐릭터 로어에 넣어요</em></button>' : '';
  return `${about}${tabs}${state}${head}<div class="grid picks lore">${add}${tiles}</div>${none}`;
}
/** The sheet's foot: what 관리 does with the entries ticked (in, unless they all are already), and 가져오기. */
export function loreFoot(): [string, string?][] {
  const lore = tickedLore();
  // 캐릭터 로어 shows only what is in: there it takes out. 전체 puts in, unless all the ones ticked are in already.
  return [[tab === 0 || (lore.length && lore.every(row => inSet.has(row.id))) ? '캐릭터 로어에서 빼기' : '캐릭터 로어에 넣기'], ['고른 것 가져오기', 'pri']];
}

/** A tap in the sheet that only changes what is ticked or shown. `shift`: every tile from the one tapped last to this one. */
export function loreTap(name: string, shift: boolean): boolean {
  if (name.startsWith('로어 타일 · ')) {
    const key = name.slice('로어 타일 · '.length), keys = shown(tab).map(row => row.key), from = keys.indexOf(last), to = keys.indexOf(key);
    if (to < 0) return true;
    if (shift && from >= 0) for (const one of keys.slice(Math.min(from, to), Math.max(from, to) + 1)) ticked.add(one);
    else { if (ticked.has(key)) ticked.delete(key); else ticked.add(key); last = key; }
    return true;
  }
  if (name.startsWith('로어 탭 · ')) {
    tab = Number(name.slice('로어 탭 · '.length)) === 1 ? 1 : 0; last = '';
    // Nothing stays ticked out of sight: 캐릭터 로어 keeps only the ticks on what it shows.
    const here = new Set(shown(tab).map(row => row.key));
    for (const key of [...ticked]) if (!here.has(key)) ticked.delete(key);
    return true;
  }
  if (name === '로어 넣으러 가기') { tab = 1; last = ''; ticked.clear(); said = '넣을 항목을 고른 뒤 아래 「캐릭터 로어에 넣기」를 눌러 주세요'; return true; }
  if (name === '로어 전체 선택') {
    const keys = shown(tab).map(row => row.key);
    if (keys.every(key => ticked.has(key))) for (const key of keys) ticked.delete(key); else for (const key of keys) ticked.add(key);
    return true;
  }
  return false;
}
/** 스캔 again: what the model picks takes the place of 캐릭터 로어 as it is. Says how it went (in the sheet too). */
export async function scanLore(): Promise<string> {
  if (!bot) throw new Error('봇과의 채팅을 연 뒤에 쓸 수 있어요');
  if (scanning) return '스캔하는 중이에요';
  tried.add(bot);
  await scan(bot);
  return said || '스캔했어요';
}
/** 캐릭터 로어에 넣기 · 빼기: the entries ticked, in or out, written with the bot. */
export async function keepLore(put: boolean): Promise<string> {
  const lore = tickedLore();
  if (!lore.length) throw new Error(ticked.size ? '봇 설명은 로어북 항목이 아니에요 · 로어북 항목을 골라 주세요' : '로어북 항목을 골라 주세요');
  if (busy) return '저장하는 중이에요';
  busy = true;
  try {
    const next = new Set(inSet);
    for (const row of lore) if (put) next.add(row.id); else next.delete(row.id);
    const id = bot, reply = sure<Reply>(await ask()('/v1/characters/lorefilter', { character_id: id, selected: [...next] }, 15000));
    if (id === bot) inSet = new Set((Array.isArray(reply.selected) ? reply.selected : [...next]).map(String));
    tried.add(id); said = '';
    // Put in: done with those, and shown where they went. Taken out of 전체: the ticks go, the tab stays.
    if (put) { ticked.clear(); tab = 0; last = ''; } else if (tab === 1) ticked.clear();
    if (tab === 0) { const here = new Set(shown(0).map(row => row.key)); for (const key of [...ticked]) if (!here.has(key)) ticked.delete(key); }
    return put ? `캐릭터 로어에 ${lore.length}개 넣었어요` : `캐릭터 로어에서 ${lore.length}개 뺐어요`;
  } finally { busy = false; }
}
/** 고른 것 가져오기: each entry ticked read by the model into a character of this chat (`global`: of 전역 캐릭터). */
export async function importLore(global: boolean): Promise<string> {
  const list = shown(1).filter(row => ticked.has(row.key));
  if (!list.length) throw new Error('가져올 것을 골라 주세요');
  if (busy) return '가져오는 중이에요';
  const target = where();
  if (!global && !target.session_id) throw new Error('봇과의 채팅을 연 뒤에 쓸 수 있어요');
  busy = true;
  try {
    const reply = sure<{ ok?: boolean; error?: { message?: string }; message?: string; filled?: number | unknown[]; failed?: string[]; skipped?: number }>(await ask()('/v1/characters/import-fill',
      { picks: list.map(row => ({ kind: row.kind, id: row.id })), character_id: target.character_id, session_id: target.session_id, scope: global ? GLOBAL : target.session_id, global }, 300000));
    ticked.clear();
    await loadCharacters(true);
    // What happened, as the backend counts it: made, already there (skipped), and the ones the model could not write.
    const made = Array.isArray(reply.filled) ? reply.filled.length : Number(reply.filled) || 0, lost = reply.failed || [], skipped = Number(reply.skipped) || 0;
    return reply.message || [made ? `${made}명 만들었어요` : '', skipped ? `${skipped}명은 이미 있어요` : '', lost.length ? `${lost.join(', ')}: 만들지 못했어요` : ''].filter(Boolean).join(' · ') || '새로 만든 캐릭터가 없어요';
  } finally { busy = false; }
}
