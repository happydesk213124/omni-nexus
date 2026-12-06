import type { CharacterRecord } from '../core/types';
import { unifiedSessionIdForCharacter, uuid } from '../core/util/text';
import { upsertCharacters } from '../services/characters';
import { characterDirectory } from '../storage/character-directory';
import { pickHead } from './lists';
import { loadCharacters, openBot } from './lists-chars';
import { actions } from './store';

/**
 * 캐릭터 ⋯ › 다른 봇에서 가져오기. 1.x's 「다른 봇 ▾」 turned the whole tab to another bot's roster; here the other
 * bots are listed, one is picked, and the people ticked in its roster are copied into the roster on show (this
 * chat's, or the shared one). A copy gets its own id and keeps its looks, costumes and pictures; the bot it came
 * from keeps its own.
 */
interface Bot { id: string; name: string }
const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
const GLOBAL = '__global__';

let bots: Bot[] = [], loaded = false, failed = '';
let bot: Bot | null = null, people: CharacterRecord[] = [], reading = false, ticket = 0;
const picked = new Set<string>();
let tell: () => void = () => { /* nobody is looking yet */ };

/** Read when the sheet opens: every bot but the one that is open. */
export async function loadBots(changed: () => void): Promise<void> {
  tell = changed;
  const mine = ++ticket;
  loaded = false; failed = ''; bots = []; bot = null; people = []; picked.clear();
  changed();
  try {
    const list = await characterDirectory({ fresh: true }), here = openBot();
    if (mine !== ticket) return;
    if (!list) failed = '봇 목록을 읽지 못했어요.';
    else bots = list.map(row => ({ id: row.chaId || row.id, name: row.name || '이름 없는 봇' })).filter(row => row.id && row.id !== here);
  } catch (error) { failed = String((error as Error)?.message || error); }
  if (mine !== ticket) return;
  loaded = true;
  changed();
}

/** The roster kept for a bot, read by the address 1.x keeps it under (one roster for all of the bot's chats). */
async function openRoster(next: Bot): Promise<void> {
  const mine = ++ticket;
  bot = next; people = []; picked.clear(); reading = true; failed = '';
  tell();
  try {
    const session = unifiedSessionIdForCharacter(next.id);
    const reply = await actions()?.request?.(`/v1/characters?session_id=${encodeURIComponent(session)}&character_id=${encodeURIComponent(next.id)}`) as { characters?: CharacterRecord[] } | undefined;
    if (mine !== ticket) return;
    people = (reply?.characters || []).filter(row => row && row.name);
  } catch (error) { if (mine === ticket) failed = String((error as Error)?.message || error); }
  if (mine !== ticket) return;
  reading = false;
  tell();
}

export function botsBody(): string {
  if (!loaded) return '<p class="hint busy">봇을 찾는 중…</p>';
  if (!bot) {
    if (failed) return `<p class="hint">${esc(failed)}</p>`;
    if (!bots.length) return '<p class="hint">다른 봇이 없어요.</p>';
    return `<p class="hint">어느 봇의 캐릭터를 가져올까요</p><div class="card lines">${bots.map(row => `<button class="hit" data-act="봇 · ${esc(row.id)}">${esc(row.name)}</button>`).join('')}</div>`;
  }
  const back = `<div class="card lines"><button class="hit" data-act="다른 봇 고르기">‹ ${esc(bot.name)}<em>다른 봇 고르기</em></button></div>`;
  if (reading) return `${back}<p class="hint busy">캐릭터를 읽는 중…</p>`;
  if (failed) return `${back}<p class="hint">${esc(failed)}</p>`;
  if (!people.length) return `${back}<p class="hint">이 봇에는 등록된 캐릭터가 없어요.</p>`;
  const rows = people.map(row => `<button class="hit${picked.has(String(row.id)) ? ' cur' : ''}" data-act="봇 캐릭터 · ${esc(row.id)}">${esc(row.name)}<em>${esc([row.gender, String(row.appearance || '').slice(0, 60)].filter(Boolean).join(' · ') || '외형 없음')}</em></button>`).join('');
  return `${back}${pickHead(`가져올 캐릭터를 골라요 · ${picked.size}/${people.length}명 고름`, picked.size === people.length, '봇 캐릭터 전체')}<div class="card lines">${rows}</div>`;
}

/** A tap in the sheet: a bot is opened, a person is ticked, or the list of bots comes back. */
export function botsAct(name: string): boolean {
  if (name === '다른 봇 고르기') { ticket++; bot = null; people = []; picked.clear(); reading = false; failed = ''; return true; }
  if (name.startsWith('봇 · ')) { const next = bots.find(row => row.id === name.slice('봇 · '.length)); if (next) void openRoster(next); return !!next; }
  // 전체 선택: everyone ticked, or nobody when everyone is.
  if (name === '봇 캐릭터 전체') {
    if (!people.length) return false;
    const all = picked.size === people.length;
    picked.clear();
    if (!all) for (const row of people) picked.add(String(row.id));
    return true;
  }
  if (name.startsWith('봇 캐릭터 · ')) {
    const id = name.slice('봇 캐릭터 · '.length);
    if (!people.some(row => String(row.id) === id)) return false;
    if (picked.has(id)) picked.delete(id); else picked.add(id);
    return true;
  }
  return false;
}

/** Copying is under way: a second press of the button starts no second one. */
let adopting = false;
export const adoptRunning = (): boolean => adopting;
/**
 * Copies the ticked people into the roster on show, in one write of it (one at a time wrote the whole roster for
 * each: a bot's is in its lorebook). Says what it did; `say` is told what is being done as it goes.
 */
export async function adoptPicked(global: boolean, say: (text: string) => void = () => {}): Promise<string> {
  const from = bot;
  if (!from) throw new Error('봇을 먼저 골라 주세요');
  const list = people.filter(row => picked.has(String(row.id)));
  if (!list.length) throw new Error('가져올 캐릭터를 골라 주세요');
  const target = { session_id: '', character_id: '', ...actions()?.characterTarget?.() };
  if (!global && !target.session_id) throw new Error('봇과의 채팅을 연 뒤에 가져올 수 있어요');
  if (adopting) throw new Error('가져오는 중이에요');
  adopting = true;
  try {
    say(`캐릭터 ${list.length}명 가져오는 중…`);
    const rows = list.map(row => {
      // Its own id here; its place in the other bot's shots (cast_id) is the other bot's.
      const { cast_id: _cast, ...rest } = structuredClone(row) as CharacterRecord & Record<string, unknown>;
      void _cast;
      return { ...rest, id: `new_${uuid()}` };
    });
    const count = (await upsertCharacters(global ? GLOBAL : target.session_id, rows)).filter(Boolean).length;
    picked.clear();
    say('목록을 다시 읽는 중…');
    await loadCharacters(true);
    return `${from.name}에서 ${count}명을 ${global ? '전역 캐릭터' : '이 채팅'}로 가져왔어요${count < list.length ? ` · ${list.length - count}명은 가져오지 못했어요` : ''}`;
  } finally { adopting = false; }
}
