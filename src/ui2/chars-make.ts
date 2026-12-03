import { risuHost } from '../core/host';
import { personaPictures } from '../services/char-import';
import { actions } from './store';
import { listIsGlobal, loadCharacters } from './lists-chars';

/**
 * 캐릭터 ⋯: two ways the 그림 태그 · 에셋 model fills the roster, as sheets of the shell.
 *  - 모델에게 만들게 하기: a description goes to `/v1/characters/create-from-description`, which writes looks for the
 *    people in it and adds them (1.x's 「LLM 추가」).
 *  - 로어북에서 가져오기 · 페르소나에서 가져오기: the entries of this bot's lorebook picked for drawing, or the reader's
 *    personas (tiles with their pictures), are listed (`/v1/characters/import-picker`); the ones chosen go to
 *    `/v1/characters/import-fill`, which reads each and adds a character for it (1.x's 「불러오기」).
 * Both spend a model call, so neither starts by itself: each has its own button.
 */
type Ask = (path: string, body?: unknown, timeout?: number) => Promise<unknown>;
interface Pick { kind: string; id: string; name: string; preview: string; badge: string }
interface Target { session_id: string; character_id: string }

const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
const ask = (): Ask => { const request = actions()?.request as Ask | undefined; if (!request) throw new Error('창이 아직 준비되지 않았어요'); return request; };
const where = (): Target => ({ session_id: '', character_id: '', ...actions()?.characterTarget?.() });
const sure = <T extends { ok?: boolean; error?: { message?: string } }>(reply: unknown): T => { const row = (reply || {}) as T; if (row.ok === false) throw new Error(row.error?.message || '요청에 실패했어요'); return row; };
const GLOBAL = '__global__';

/** `global`: the shared roster (전역 캐릭터) instead of this chat's. Returns what the backend says it did. */
export async function makeFromText(text: string, global: boolean): Promise<string> {
  const instruction = text.trim();
  if (!instruction) throw new Error('어떤 캐릭터인지 적어 주세요');
  const target = where();
  if (!global && !target.session_id) throw new Error('봇과의 채팅을 연 뒤에 쓸 수 있어요');
  const reply = sure<{ ok?: boolean; error?: { message?: string }; message?: string; names?: string[] }>(await ask()('/v1/characters/create-from-description',
    { instruction, character_id: target.character_id, session_id: target.session_id, scope: global ? GLOBAL : target.session_id }, 180000));
  await loadCharacters(true);
  return reply.names?.length ? `${reply.names.join(', ')} 추가했어요` : reply.message || '추가했어요';
}

let picks: Pick[] = [], loaded = false, failed = '', mode: ImportKind = 'lore';
const chosen = new Set<string>();
const keyOf = (pick: Pick): string => `${pick.kind}:${pick.id}`;
// The personas' own pictures (Risu's persona icons) as object URLs once read, by picture path; and by persona id.
const faces = new Map<string, string>(), faceOf = new Map<string, string>();
let redraw: () => void = () => {};

/**
 * 로어북에서 가져오기 (`lore`: this bot's lorebook entries picked for drawing) and 페르소나에서 가져오기 (`persona`: the
 * reader's Risu personas, as tiles with their pictures): two sheets, each read when it opens.
 */
export type ImportKind = 'lore' | 'persona';
export async function loadImport(changed: () => void, kind: ImportKind = 'lore'): Promise<void> {
  loaded = false; failed = ''; picks = []; chosen.clear(); mode = kind; redraw = changed;
  changed();
  const target = where(), t = encodeURIComponent;
  const list = async (asked: string): Promise<Pick[]> => {
    const reply = (await ask()(`/v1/characters/import-picker?kind=${asked}&character_id=${t(target.character_id)}`).catch(() => null)) as { items?: Array<Record<string, unknown>> } | null;
    return (reply?.items || []).map(row => ({ kind: String(row.kind || asked), id: String(row.id || ''), name: String(row.name || ''), preview: String(row.preview || ''), badge: String(row.badge || '') })).filter(row => row.id);
  };
  try { picks = kind === 'persona' ? await list('persona') : target.character_id ? await list('session') : []; }
  catch (error) { failed = String((error as Error)?.message || error); }
  loaded = true;
  changed();
  if (kind === 'persona') void readFaces(picks);
}
/** Each persona's picture, one after another behind the tiles; one already read is not read again. */
async function readFaces(list: Pick[]): Promise<void> {
  const paths = await personaPictures().catch(() => new Map<string, string>());
  for (const pick of list) {
    const path = paths.get(pick.id);
    if (!path) continue;
    if (!faces.has(path)) {
      const raw = await Promise.resolve(risuHost()?.readImage?.(path)).catch(() => null);
      const bytes = raw instanceof Uint8Array ? raw : raw instanceof ArrayBuffer ? new Uint8Array(raw) : null;
      faces.set(path, bytes?.byteLength ? URL.createObjectURL(new Blob([bytes.slice()])) : '');
    }
    faceOf.set(pick.id, faces.get(path) || '');
    if (mode === 'persona') redraw();
  }
}

export function importBody(): string {
  if (!loaded) return '<p class="hint">가져올 수 있는 것을 찾는 중…</p>';
  if (failed) return `<p class="hint">${esc(failed)}</p>`;
  const where = listIsGlobal() ? '전역 캐릭터' : '이 채팅 캐릭터';
  if (mode === 'persona') {
    if (!picks.length) return '<p class="hint">Risu에 페르소나가 없어요. Risu 설정 › 페르소나에서 만든 것이 여기 나와요.</p>';
    const tiles = picks.map(pick => {
      const on = chosen.has(keyOf(pick)), shot = faceOf.get(pick.id) || '';
      return `<button class="item${on ? ' on' : ''}" data-act="가져올 것 · ${esc(keyOf(pick))}" aria-pressed="${on}"><span class="pic${shot ? '' : ' word'}"${shot ? ` style="background-image:url('${esc(shot)}')"` : ''}><i class="check">${on ? '✓' : ''}</i>${shot ? '' : esc([...pick.name][0] || '')}</span><b>${esc(pick.name)}</b>${pick.preview ? `<span>${esc(pick.preview.slice(0, 40))}</span>` : ''}</button>`;
    }).join('');
    return `<p class="hint">고른 페르소나를 글 모델이 읽어 ${where}로 만들어요 · ${chosen.size}명 고름</p><div class="grid picks tiles persona">${tiles}</div>`;
  }
  if (!picks.length) return '<p class="hint">가져올 로어북 항목이 없어요. 봇의 로어북 항목은 그림 › 무엇을 참고할까에서 고른 것만 나와요.</p>';
  const rows = picks.map(pick => `<button class="hit${chosen.has(keyOf(pick)) ? ' cur' : ''}" data-act="가져올 것 · ${esc(keyOf(pick))}">${esc(pick.name)}${pick.preview ? `<em>${esc(pick.preview.slice(0, 60))}</em>` : ''}</button>`).join('');
  return `<p class="hint">고른 항목을 글 모델이 읽어 ${where}로 만들어요 · ${chosen.size}개 고름</p><div class="card lines">${rows}</div>`;
}
/** A tap on a row of the sheet: picked, or no longer. */
export function toggleImport(key: string): boolean {
  if (!picks.some(pick => keyOf(pick) === key)) return false;
  if (chosen.has(key)) chosen.delete(key); else chosen.add(key);
  return true;
}
export async function runImport(global: boolean): Promise<string> {
  const list = picks.filter(pick => chosen.has(keyOf(pick)));
  if (!list.length) throw new Error('가져올 것을 골라 주세요');
  const target = where();
  if (!global && !target.session_id) throw new Error('봇과의 채팅을 연 뒤에 쓸 수 있어요');
  const reply = sure<{ ok?: boolean; error?: { message?: string }; message?: string; filled?: number | unknown[]; failed?: string[]; skipped?: number }>(await ask()('/v1/characters/import-fill',
    { picks: list.map(pick => ({ kind: pick.kind, id: pick.id })), character_id: target.character_id, session_id: target.session_id, scope: global ? GLOBAL : target.session_id, global }, 300000));
  chosen.clear();
  await loadCharacters(true);
  // What happened, as the backend counts it: made, already there (skipped), and the ones the model could not write.
  const made = Array.isArray(reply.filled) ? reply.filled.length : Number(reply.filled) || 0, failed = reply.failed || [], skipped = Number(reply.skipped) || 0;
  return reply.message || [made ? `${made}명 만들었어요` : '', skipped ? `${skipped}명은 이미 있어요` : '', failed.length ? `${failed.join(', ')}: 만들지 못했어요` : ''].filter(Boolean).join(' · ') || '새로 만든 캐릭터가 없어요';
}
