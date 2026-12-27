import type { TtsCharacter } from '../core/tts-types';
import { readPicture } from '../storage/shot-inlay';
import type { CutoutColor } from '../domain/emotion/cutout';
import { cutoutNote, spriteRows, spriteSearch } from '../emotion-ui/sprite-editor';
import { replaceSprite, type EmotionBot } from '../services/emotion-assets';
import { cutoutBytes } from '../services/sprite-cutout';
import { defaultCutoutTolerance as defaultTolerance, emotionData, emotionReady, updateEmotionSettings } from '../storage/emotion-store';
import type { AssetJob } from './assets';
import { characterSearch, onceEach } from './lists-chars';

/**
 * 캐릭터 시트 › 표정 › 편집: one face's picture put in by hand, as a sheet of the window (the 1.x editor window,
 * emotion-ui/sprite-editor.ts, was a page of its own put under the window, where nothing of it showed).
 * The picture comes from the bot (its assets and Risu emotion images, the shared asset sheet), a file, a paste or a
 * drop; 누끼 takes its plain background (by itself, white or black) as close as 허용 범위 says; 저장 keeps it as Omni's
 * own face under the name a drawn one has (replaceSprite). Nothing is kept before 저장.
 */
export interface FaceEditTarget { person: TtsCharacter; face: string; label: string; bot: EmotionBot; costume: number; path: string | null; from?: string }
type Mode = CutoutColor | 'none';

const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char));
const CUTS: Array<[Mode, string]> = [['auto', '자동'], ['white', '흰 배경'], ['black', '검은 배경'], ['none', '원본']];
const TOL_STEP = 4;

let target: FaceEditTarget | null = null;
// Keep the saved preview until an edit actually needs the uncut asset.
let source = '';
let base: Uint8Array | null = null, shown: Uint8Array | null = null, url = '';
let mode: Mode | null = null, tolerance = 0, changed = false, busy = false, turn = 0, note = '';
let tell: () => void = () => { /* nobody is looking yet */ };

async function readBytes(path: string): Promise<Uint8Array | null> {
  const raw = await readPicture(path).catch(() => null);
  const bytes = raw instanceof Uint8Array ? raw : raw instanceof ArrayBuffer ? new Uint8Array(raw) : null;
  return bytes?.byteLength ? bytes : null;
}

function paint(): void {
  if (url) URL.revokeObjectURL(url);
  url = shown ? URL.createObjectURL(new Blob([shown.slice()])) : '';
  tell();
}
async function cut(next: Mode, quiet = false): Promise<void> {
  const mine = ++turn;
  if (source && (!base || next === 'none')) {
    busy = true; note = '원본을 불러오는 중…'; tell();
    const original = await readBytes(source);
    if (mine !== turn || !target) return;
    busy = false;
    if (!original) { note = '원본을 찾지 못했어요. 에셋에서 다시 골라 주세요.'; tell(); return; }
    base = original;
  }
  if (!base) { note = '먼저 그림을 가져와 주세요.'; tell(); return; }
  mode = next;
  if (next === 'none') {
    busy = false;
    if (!source && !changed) { note = '원본 경로가 없어요. 에셋에서 원본을 한 번 골라 주세요.'; tell(); return; }
    shown = base; changed = true; note = '원본을 불러왔어요. 저장하면 적용돼요.'; paint(); return;
  }
  busy = true; note = '누끼 따는 중…'; tell();
  const outcome = await cutoutBytes(base, { color: next, tolerance });
  if (mine !== turn || !target) return;
  busy = false;
  if (outcome.result === 'cut' || !quiet) changed = true;
  shown = outcome.bytes;
  note = cutoutNote(outcome, next);
  paint();
}
/** A picture brought in: as it is, its background taken by itself when 감정 에셋's 자동 누끼 is on. */
async function bring(blob: Blob, from: string, path = ''): Promise<void> {
  const current = target;
  if (!current) return;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (current !== target) return;
  if (!bytes.byteLength) { note = `${from}을(를) 읽지 못했어요.`; tell(); return; }
  turn++; busy = false; source = path;
  base = bytes; shown = bytes; changed = true; mode = 'none';
  if (emotionReady() && emotionData().settings.autoCutout) await cut('auto', true);
  else { note = `${from}을(를) 가져왔어요. 배경을 지우려면 누끼를 골라요.`; paint(); }
}

/** Opens the sheet's state for one face; the caller opens the sheet. Its own picture is read to start from. */
export function openFaceEdit(next: FaceEditTarget, redraw: () => void): void {
  closeFaceEdit();
  target = next; tell = redraw; source = next.from || ''; tolerance = defaultTolerance();
  const mine = ++turn;
  if (next.path) void readBytes(next.path).then(bytes => {
    if (mine !== turn || target !== next || !bytes) return;
    if (!source || source === next.path) base = bytes;
    shown = bytes; paint();
  });
}
export function closeFaceEdit(): void {
  if (url) URL.revokeObjectURL(url);
  target = null; source = ''; base = null; shown = null; url = ''; mode = null; changed = false; busy = false; note = ''; turn++;
}
export const faceEditOpen = (): boolean => !!target;
export const faceEditTitle = (): string => (target ? `${target.label} · 표정 편집` : '표정 편집');

function step(label: string, value: number, help: string): string {
  return `<div class="row"><div class="name"><span>${label}</span><span class="say">${help}</span></div>`
    + `<div class="ctl"><div class="step"><button data-act="${label} · -" aria-label="${label} 줄이기"${value <= 0 ? ' disabled' : ''}>−</button>`
    + `<output>${value}</output><button data-act="${label} · +" aria-label="${label} 늘리기"${value >= 100 ? ' disabled' : ''}>+</button></div></div></div>`;
}

export function faceEditBody(): string {
  if (!target) return '<section><div class="card"><div class="row"><div class="name"><span>편집할 표정이 없어요</span></div></div></div></section>';
  const pic = url ? `<button type="button" data-act="표정 크게 보기" aria-label="표정 크게 보기"><img src="${esc(url)}" alt="${esc(target.label)}" draggable="false"></button>` : `<span class="empty">아직 그림이 없어요<br><small>아래에서 가져오거나 그림을 끌어다 놓아요</small></span>`;
  const segs = CUTS.map(([val, label]) => `<button data-act="누끼 · ${val}" aria-pressed="${mode === val}"${base || source ? '' : ' disabled'}>${label}</button>`).join('');
  return `<section class="ffix"><div class="ffpic" data-drop="faceEdit" data-paste="faceEdit"${url ? '' : ' tabindex="0"'}>${pic}</div>`
    + `<p class="ffnote" role="status">${esc(note || (changed ? '저장하면 이 그림으로 바뀌어요.' : `${target.label} · ${target.face}`))}</p></section>`
    + `<section><h2>그림 가져오기</h2><div class="card"><div class="row"><div class="name"><span>어디서</span><span class="say">붙여 넣거나 끌어다 놓아도 돼요.</span></div>`
    + `<div class="ctl ffload"><button class="btn sm" data-act="다시 불러오기"${source || (changed && base) ? '' : ' disabled'}>다시 불러오기</button><button class="btn sm" data-open="assets" data-arg="표정 그림">에셋에서</button><button class="btn sm" data-act="표정 · 내 파일에서">내 파일에서</button></div></div></div></section>`
    + `<section><h2>누끼</h2><div class="card"><div class="row col"><div class="name"><span>지울 배경</span><span class="say">자동은 가장자리 색을 보고 흰 배경이나 검은 배경을 지워요.</span></div><div class="ctl"><div class="seg">${segs}</div></div></div>`
    + step('허용 범위', tolerance, '이 그림에만 적용해요. 높을수록 배경과 비슷한 색까지 지워요.')
    + step('앞으로 쓸 기본값', defaultTolerance(), '바로 저장돼요. 다음부터 모든 캐릭터의 누끼 작업을 이 값으로 시작해요.')
    + '</div></section>';
}
export const faceEditFoot = (): [string, string?][] => [['취소'], [busy ? '저장 · 기다려요' : '저장', changed && shown && !busy ? 'pri' : '']];

/** The sheet's buttons. Resolves with what to say and whether the sheet is done (saved or let go). */
export async function faceEditAct(name: string, pick: (accept: string) => Promise<File | null>): Promise<{ said?: string; done?: boolean } | null> {
  if (!target) return null;
  if (name === '다시 불러오기') { await cut('none'); return {}; }
  if (name === '앞으로 쓸 기본값 · -' || name === '앞으로 쓸 기본값 · +') {
    await updateEmotionSettings({ cutoutTolerance: defaultTolerance() + (name.endsWith('+') ? TOL_STEP : -TOL_STEP) });
    return {};
  }
  const cutAs = /^누끼 · (auto|white|black|none)$/.exec(name)?.[1] as Mode | undefined;
  if (cutAs) { await cut(cutAs); return {}; }
  if (name === '허용 범위 · -' || name === '허용 범위 · +') {
    tolerance = Math.max(0, Math.min(100, tolerance + (name.endsWith('+') ? TOL_STEP : -TOL_STEP)));
    if (mode && mode !== 'none' && base) await cut(mode); else tell();
    return {};
  }
  if (name === '표정 · 내 파일에서') {
    const file = await pick('image/*');
    if (file) await bring(file, '파일');
    return {};
  }
  if (name === '취소') return { done: true };
  if (name === '저장' || name === '저장 · 기다려요') {
    if (busy) return { said: '누끼가 끝나면 저장할 수 있어요' };
    if (!changed || !shown) return { said: '바뀐 것이 없어요' };
    const now = target;
    await replaceSprite(now.person, now.face, now.bot, shown, now.costume, source);
    return { said: `${now.label} 그림을 바꿨어요`, done: true };
  }
  return null;
}
/** A picture pasted or dropped on the sheet's picture. */
export async function faceEditImage(file: File): Promise<void> { await bring(file, '그림'); }

/**
 * 에셋에서: the bot's pictures (its assets and its Risu emotion images), looked for by the character's names. The
 * roster's names and 별칭 come first, as 캐릭터 › 에셋에서 searches: a voice card carries only the names it was made
 * with, so a person with one lost their 별칭 here.
 */
export const FACE_ASSETS: AssetJob = {
  hint: '적용을 누르면 선택한 그림을 가져와요',
  search: () => (target ? onceEach([characterSearch(), spriteSearch(target.person)].join(', ').split(',')).join(', ') : ''),
  rows: spriteRows,
  back: true,
  pick: async (asset, blob) => { await bring(blob, '에셋', asset.key); return '에셋 그림을 가져왔어요'; },
};
