import type { CharacterRecord } from '../core/types';
import { base64ToAb } from '../core/util/bytes';
import { bundleHas, pictureHashes, readBundle, type Bundle, type BundleParts } from '../domain/character/bundle';
import { countBundle, readIntoRoster, writeBundle, type BundleCount } from '../services/character-bundle';
import { currentEmotionBot } from '../services/emotion-assets';
import { readKnownChat } from '../storage/current-bot';
import { pickHead } from './lists';
import { listIsGlobal, listRecords, loadCharacters, recordPicture } from './lists-chars';
import { actions } from './store';

/**
 * 캐릭터 ⋯ › 파일로 › 내보내기 · 불러오기, as two sheets (services/character-bundle.ts):
 *  - charExport: the list's people as tiles, every one picked to begin with; what goes with them (목소리 카드 ·
 *    감정 그림 · 대표 · 코스튬 그림), each with how many, and roughly how big the file is.
 *  - charFile: a file read, its people as tiles (their own pictures from the file), the ones already here marked;
 *    what to bring of what it carries, and where to (이 채팅 · 전역). Nothing is written before 불러오기.
 * 1.x's file (the rows alone) reads the same way, with nothing else to bring.
 */
const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
const keyOf = (row: CharacterRecord): string => String(row.id || row.name);
const PARTS: Array<[keyof BundleParts, string, string]> = [['voices', '목소리 카드', '장'], ['faces', '감정 그림', '장'], ['pictures', '대표 · 코스튬 그림', '장']];
const today = (): string => new Date().toISOString().slice(0, 10);
const mb = (bytes: number): string => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

let redraw: () => void = () => {};
// ── 내보내기 ────────────────────────────────────────────────────────────────
let people: CharacterRecord[] = [];
const picked = new Set<string>();
const parts: BundleParts = { voices: true, faces: true, pictures: true };
let counted: BundleCount | null = null, counting = 0, bot = { id: '', name: '' };

export async function openExport(changed: () => void): Promise<void> {
  redraw = changed; people = listRecords(); picked.clear(); for (const row of people) picked.add(keyOf(row));
  counted = null; changed();
  const live = await readKnownChat().catch(() => null);
  if (live) bot = { id: live.characterId, name: live.characterName };
  else {
    const open = await currentEmotionBot().catch(() => null);
    bot = { id: open?.id || '', name: String(open?.character?.name || '') };
  }
  await recount();
}
async function recount(): Promise<void> {
  const mine = ++counting, chosen = people.filter(row => picked.has(keyOf(row)));
  const count = await countBundle(chosen, bot.id).catch(() => null);
  if (mine !== counting) return;
  counted = count; redraw();
}
export function exportBody(): string {
  if (!people.length) return '<p class="hint">내보낼 캐릭터가 없어요</p>';
  const tiles = people.map(row => {
    const on = picked.has(keyOf(row)), shot = recordPicture(row);
    return `<button class="item${on ? ' on' : ''}" data-act="내보낼 사람 · ${esc(keyOf(row))}" aria-pressed="${on}"><span class="pic${shot ? '' : ' word'}"${shot ? ` style="background-image:url('${esc(shot)}')"` : ''}><i class="check">${on ? '✓' : ''}</i>${shot ? '' : esc([...row.name][0] || '')}</span><b>${esc(row.name)}</b></button>`;
  }).join('');
  const switches = PARTS.map(([key, label, unit]) => {
    const n = counted?.[key];
    return `<div class="row"><div class="name"><span>${label}</span><em>${n === undefined ? '세는 중…' : n ? `${n}${unit}` : '없음'}</em></div><div class="ctl"><button class="sw" role="switch" aria-checked="${parts[key]}" data-act="담기 · ${key}"></button></div></div>`;
  }).join('');
  const all = picked.size === people.length;
  return pickHead(`${listIsGlobal() ? '전역' : '이 채팅'} 캐릭터를 파일 하나로 내보내요 · ${picked.size}/${people.length}명 고름`, all, all ? '전부 빼기' : '전부 고르기')
    + `<div class="grid picks tiles">${tiles}</div>`
    + `<p class="hint">같이 담을 것${bot.id ? '' : ' · 감정 그림은 봇과의 채팅을 열어야 담겨요'}</p><div class="card">${switches}</div>`;
}
export function exportAct(name: string): boolean {
  if (name.startsWith('내보낼 사람 · ')) { const key = name.slice('내보낼 사람 · '.length); if (picked.has(key)) picked.delete(key); else picked.add(key); void recount(); redraw(); return true; }
  if (name === '전부 고르기') { for (const row of people) picked.add(keyOf(row)); void recount(); redraw(); return true; }
  if (name === '전부 빼기') { picked.clear(); void recount(); redraw(); return true; }
  if (name.startsWith('담기 · ')) { const key = name.slice('담기 · '.length) as keyof BundleParts; if (key in parts) { parts[key] = !parts[key]; redraw(); } return true; }
  return false;
}
function saveFile(text: string, name: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** The file written and saved; what it carries, said back. */
export async function runExport(): Promise<string> {
  const chosen = people.filter(row => picked.has(keyOf(row)));
  if (!chosen.length) throw new Error('내보낼 캐릭터를 골라 주세요');
  const scope = listIsGlobal() ? 'global' : 'session';
  const { json, count, missing } = await writeBundle(chosen, scope, bot, parts);
  const who = chosen.length === 1 ? chosen[0]!.name.replace(/[\\/:*?"<>|]/g, '').slice(0, 30) : `${chosen.length}명`;
  saveFile(json, `omni-characters-${who}-${today()}.json`);
  const carried = PARTS.filter(([key]) => parts[key] && count[key]).map(([key, label, unit]) => `${label} ${count[key]}${unit}`);
  return [`${chosen.length}명을 내보냈어요 · ${mb(json.length)}`, ...carried, missing ? `못 읽은 그림 ${missing}장은 빠졌어요` : ''].filter(Boolean).join(' · ');
}

// ── 불러오기 ────────────────────────────────────────────────────────────────
let file: Bundle | null = null, fileName = '', where: 'session' | 'global' = 'session';
const bring = new Set<string>();
const take: BundleParts = { voices: true, faces: true, pictures: true };
let here = new Set<string>();
const shots = new Map<string, string>();

function pickFile(): Promise<File | null> {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json,application/json,text/plain'; input.style.display = 'none';
    input.addEventListener('change', () => { resolve(input.files?.[0] ?? null); input.remove(); });
    document.body.append(input); input.click();
  });
}
/** Asks for a file and reads it; true when there is one to show (the sheet opens on it). Throws with what is wrong with it. */
export async function chooseFile(changed: () => void): Promise<boolean> {
  const chosen = await pickFile();
  if (!chosen) return false;
  if (chosen.size > 200 * 1024 * 1024) throw new Error('캐릭터 파일은 200 MB까지 불러올 수 있어요');
  redraw = changed;
  where = listIsGlobal() ? 'global' : 'session';
  file = readBundle(await chosen.text(), where); fileName = chosen.name;
  bring.clear(); for (const row of file.characters) bring.add(keyOf(row));
  for (const url of shots.values()) URL.revokeObjectURL(url);
  shots.clear();
  // Who is here already, by id or name, in the roster they would go to: their tile says so.
  const mine = listRecords();
  here = new Set(file.characters.filter(row => mine.some(person => (row.id && person.id === row.id) || person.name === row.name)).map(keyOf));
  return true;
}
/** A person's picture from the file: their first costume's, else their 대표 그림, else none. */
function shotOf(row: CharacterRecord): string {
  const key = keyOf(row);
  if (shots.has(key)) return shots.get(key)!;
  const hash = [String((Array.isArray(row.costumes) ? row.costumes[0]?.image_hash : '') || ''), String(row.ref_hash || ''), ...pictureHashes(row)].find(one => one && file?.pictures?.[one]);
  let url = '';
  // (A plain loop: Uint8Array.from over a string calls back once a byte, many times slower, for every tile of the sheet.)
  if (hash) { try { const data = base64ToAb(file!.pictures![hash]!); url = data ? URL.createObjectURL(new Blob([data])) : ''; } catch { url = ''; } }
  shots.set(key, url);
  return url;
}
export function fileBody(): string {
  if (!file) return '<p class="hint">파일을 고르지 않았어요</p>';
  const tiles = file.characters.map(row => {
    const key = keyOf(row), on = bring.has(key), shot = shotOf(row), has = row.id ? bundleHas(file!, String(row.id)) : { voice: false, faces: 0, pictures: 0 };
    const said = [here.has(key) ? '파일 것으로 바뀜' : '', has.voice ? '목소리' : '', has.faces ? `감정 ${has.faces}` : ''].filter(Boolean).join(' · ');
    return `<button class="item${on ? ' on' : ''}" data-act="불러올 사람 · ${esc(key)}" aria-pressed="${on}"><span class="pic${shot ? '' : ' word'}"${shot ? ` style="background-image:url('${esc(shot)}')"` : ''}><i class="check">${on ? '✓' : ''}</i>${here.has(key) ? '<i class="tag">있음</i>' : ''}${shot ? '' : esc([...row.name][0] || '')}</span><b>${esc(row.name)}</b>${said ? `<span>${esc(said)}</span>` : ''}</button>`;
  }).join('');
  const has = (key: keyof BundleParts): number => (key === 'voices' ? file!.voices?.length || 0 : key === 'faces' ? file!.faces?.length || 0 : Object.keys(file!.pictures || {}).length);
  const offered = PARTS.filter(([key]) => has(key));
  const switches = offered.map(([key, label, unit]) => `<div class="row"><div class="name"><span>${label}</span><em>${has(key)}${unit}</em></div><div class="ctl"><button class="sw" role="switch" aria-checked="${take[key]}" data-act="가져오기 · ${key}"></button></div></div>`).join('');
  const all = bring.size === file.characters.length;
  const head = [fileName, file.from ? `${file.from}에서` : '', file.exported_at ? file.exported_at.slice(0, 10) : '', file.version < 2 ? '캐릭터만 든 파일' : ''].filter(Boolean).join(' · ');
  return pickHead(`${esc(head)} · ${bring.size}/${file.characters.length}명 고름`, all, all ? '전부 빼기' : '전부 고르기')
    + `<div class="grid picks tiles">${tiles}</div>`
    + `<div class="card"><div class="row col"><div class="name"><span>어디로</span><em>같은 캐릭터는 파일 것으로 바뀌어요</em></div><div class="ctl"><div class="seg">${[['session', '이 채팅'], ['global', '전역']].map(([value, label]) => `<button data-act="어디로 · ${value}" aria-pressed="${where === value}">${label}</button>`).join('')}</div></div></div>${switches}</div>`;
}
export function fileAct(name: string): boolean {
  if (!file) return false;
  if (name.startsWith('불러올 사람 · ')) { const key = name.slice('불러올 사람 · '.length); if (bring.has(key)) bring.delete(key); else bring.add(key); redraw(); return true; }
  if (name === '전부 고르기') { for (const row of file.characters) bring.add(keyOf(row)); redraw(); return true; }
  if (name === '전부 빼기') { bring.clear(); redraw(); return true; }
  if (name.startsWith('가져오기 · ')) { const key = name.slice('가져오기 · '.length) as keyof BundleParts; if (key in take) { take[key] = !take[key]; redraw(); } return true; }
  if (name === '어디로 · session' || name === '어디로 · global') { where = name.endsWith('global') ? 'global' : 'session'; redraw(); return true; }
  return false;
}
/** Reading a file in is under way: a second press of the button starts no second one. */
let running = false;
export const fileRunning = (): boolean => running;
/** `say`: what is being done, as it goes (kept on show until the next one). */
export async function runFile(say: (text: string) => void = () => {}): Promise<string> {
  if (!file) throw new Error('파일을 먼저 골라 주세요');
  if (!bring.size) throw new Error('불러올 캐릭터를 골라 주세요');
  if (running) throw new Error('불러오는 중이에요');
  running = true;
  try { return await readIn(file, say); } finally { running = false; }
}
async function readIn(file: Bundle, say: (text: string) => void): Promise<string> {
  const target = { session_id: '', ...actions()?.characterTarget?.() };
  if (where === 'session' && !target.session_id) throw new Error('봇과의 채팅을 연 뒤에 불러올 수 있어요');
  const open = await currentEmotionBot().catch(() => null);
  const done = await readIntoRoster(file, bring, take, { scope: where, sessionId: target.session_id, bot: open, say });
  say('목록을 다시 읽는 중…');
  await loadCharacters(true);
  const said = [`${done.people}명을 불러왔어요`, done.voices ? `목소리 카드 ${done.voices}장` : '', done.faces ? `감정 그림 ${done.faces}장` : '', done.pictures ? `그림 ${done.pictures}장` : '',
    take.faces && file.faces?.length && !open ? '감정 그림은 봇과의 채팅을 열어야 들어가요' : '', done.failed.length ? `못 한 것: ${done.failed.slice(0, 2).join(', ')}` : ''];
  return said.filter(Boolean).join(' · ');
}
