import { readPicture } from '../storage/shot-inlay';
import { BASE_EXPRESSIONS, NUDE_COSTUME, baseExpression } from '../domain/emotion/emotions';
import {
  currentEmotionBot, deleteSprite, findSprite, makeSprite, owns, recutSprites, spriteCostumes, spriteJobKey, spriteJobPlace, spriteJobs, subscribeSprites,
  type EmotionBot, type EmotionSprite,
} from '../services/emotion-assets';
import { emotionData, emotionReady } from '../storage/emotion-store';
import { faceCard } from './chars-voice';
import { costumePicture } from './lists-chars';
import type { FaceEditTarget } from './face-edit';
import type { Item, ListTools, Provider } from './lists';
import { addStore } from './store';

/**
 * 캐릭터 시트 › 표정: the character's expression pictures (their voice card's, else their own: chars-voice faceCard), for
 * the bot whose chat is open.
 * The costumes offered are the ones `spriteCostumes` lists, never a fixed list: it is that function that decides
 * whether the nude entry exists for this character at all. Pictures are found and read one by one after the tiles
 * are up; drawing one is a paid generation and always asked first when it is more than one.
 */
let bot: EmotionBot | null = null;
let costumes: Array<{ index: number; name: string; note: string }> = [{ index: 0, name: 'default', note: '' }];
let worn = 0, faceRead = 0;
let forWho = '';
let redrawNow: () => void = () => {};
let editor: (target: FaceEditTarget) => void = () => {};
// Every face found and every picture read asks for the sheet again: one redraw for each would draw it twenty and
// more times over as a costume's faces come in, so the asks within a moment are drawn once.
let soon: ReturnType<typeof setTimeout> | null = null;
const changed = (): void => { if (!soon) soon = setTimeout(() => { soon = null; redrawNow(); }, 40); };
const found = new Map<string, EmotionSprite | null>();
const files = new Map<string, string>();
const asking = new Set<string>();
let watching = false;

export function onFaces(redraw: () => void, edit: (target: FaceEditTarget) => void): void {
  redrawNow = redraw; editor = edit;
  if (!watching) { watching = true; subscribeSprites(() => { found.clear(); changed(); }); }
}

/** Reads who the open bot is and which costumes this character's pictures can be for. Called when the tab is shown. */
export async function loadFaces(costume?: number): Promise<void> {
  const mine = ++faceRead, person = faceCard();
  if (costume !== undefined) worn = costume;
  const current = await currentEmotionBot().catch(() => null);
  const options = person && current ? await spriteCostumes(person, current).catch(() => null) : null;
  if (mine !== faceRead || person?.id !== faceCard()?.id) return;
  bot = current;
  costumes = options ?? [{ index: 0, name: 'default', note: '' }];
  if (!costumes.some(costume => costume.index === worn)) worn = costumes[0]?.index ?? 0;
  if (forWho !== (person?.id || '')) { forWho = person?.id || ''; found.clear(); }
  changed();
}
/** Whether the tab can do anything: it needs a bot whose chat is open (the pictures are its assets). No voice card needed. */
export const facesReady = (): '' | 'card' | 'bot' => (!faceCard() ? 'card' : !bot ? 'bot' : '');
/** The 옷장 tiles: a costume by its number (what a cue's `이름_2` names) and name; nude has no picture, its word instead. */
export const faceCostumes = (): [string, string, string][] => costumes.map((costume): [string, string, string] => [String(costume.index), costume.index === NUDE_COSTUME ? 'nude' : costume.index ? `${costume.index} · ${costume.name}` : '기본', costume.index === NUDE_COSTUME ? 'nude' : '']);
/** A 옷장 tile's picture: the costume's own (the 외형 tab's), else its 기본 face, else its first face in the tab's order; none for nude. */
export const faceCostumePicture = (value: string): string => (Number(value) === NUDE_COSTUME ? '' : costumePicture(Number(value) || 0, faces()));

addStore('fce', { get: () => ({ costume: String(worn) }), set: async patch => { if (typeof patch.costume === 'string') worn = Number(patch.costume) || 0; } });
// A costume's faces are kept under their own key (keyOf has the costume in it): going back to one shows it at once.

const keyOf = (face: string): string => `${forWho}|${worn}|${face}`;
function sprite(face: string): EmotionSprite | null | undefined {
  const person = faceCard(), key = keyOf(face);
  if (!person || !bot) return null;
  if (found.has(key)) return found.get(key);
  if (!asking.has(key)) {
    asking.add(key);
    const here = bot, costume = worn;
    void findSprite(person, face, here, costume).catch(() => null).then(row => { found.set(key, row); }).finally(() => { asking.delete(key); changed(); });
  }
  return undefined;
}
function picture(path: string): string {
  const kept = files.get(path);
  if (kept !== undefined) return kept;
  if (!asking.has(path)) {
    asking.add(path);
    void Promise.resolve(readPicture(path)).then(raw => {
      const bytes = raw instanceof Uint8Array ? raw : raw instanceof ArrayBuffer ? new Uint8Array(raw) : null;
      files.set(path, bytes?.byteLength ? URL.createObjectURL(new Blob([bytes.slice()])) : '');
      if (files.size > 80) { const [first, old] = files.entries().next().value!; files.delete(first); if (old) URL.revokeObjectURL(old); }
    }, () => { files.set(path, ''); }).finally(() => { asking.delete(path); changed(); });
  }
  return '';
}

/** The faces shown: the ones seen in this character's lines first, then every base face not seen. */
function faces(): string[] {
  const person = faceCard();
  const seen = person && emotionReady() ? emotionData().seen[person.id] || [] : [];
  return [...seen, ...BASE_EXPRESSIONS.map(face => face.key).filter(key => !seen.includes(key))];
}
function items(): Item[] {
  const person = faceCard();
  if (!person || !bot) return [];
  const seen = new Set(emotionReady() ? emotionData().seen[person.id] || [] : []);
  return faces().map((face): Item => {
    // Drawn one at a time in the order asked: the one being drawn turns (the shell's 그리는 중 chip), the rest say
    // how many are before them, so it is plain which is which.
    const row = sprite(face), place = spriteJobPlace(spriteJobKey(bot!.id, person.id, face, worn));
    const sub = place === 0 ? '그리는 중…' : place > 0 ? `기다리는 중 · 앞에 ${place}장` : row === undefined ? '' : row ? (row.source === 'bot' ? '봇 그림' : '옴니') : '없음';
    return [baseExpression(face)?.label || face, sub, seen.has(face) ? '대사에 나옴' : '', face, row ? picture(row.path) : '', place === 0 ? '그리는 중' : place > 0 ? `대기 ${place}` : ''];
  });
}

/**
 * Every face asked for goes in the line at once, in the order given: each is then known to be waiting (and shown so),
 * and a face already in the line, by this press or an earlier one, is never put in it twice.
 */
function make(list: string[], tools: ListTools): Promise<void> {
  const person = faceCard();
  if (!person || !bot) return Promise.resolve();
  const busy = spriteJobs(), here = bot;
  const fresh = list.filter(face => !busy.has(spriteJobKey(here.id, person.id, face, worn)));
  if (!fresh.length) { tools.toast('이미 그리는 중이에요'); return Promise.resolve(); }
  tools.toast(fresh.length < list.length ? `${fresh.length}장 줄 세웠어요 · ${list.length - fresh.length}장은 이미 그리는 중` : fresh.length > 1 ? `${fresh.length}장 차례로 그려요` : '표정을 그리는 중…');
  const runs = fresh.map(face => makeSprite(person, face, here, true, worn));
  tools.redraw();
  return Promise.allSettled(runs).then(ends => {
    const done = ends.filter(end => end.status === 'fulfilled').length;
    const lost = ends.find((end): end is PromiseRejectedResult => end.status === 'rejected');
    found.clear();
    tools.toast(lost ? `${done}장 그렸어요 · ${String((lost.reason as Error)?.message || lost.reason).slice(0, 100)}` : `${done}장 그렸어요`); tools.redraw();
  });
}
const missing = (list: string[]): string[] => list.filter(face => found.get(keyOf(face)) === null);
/** 자동 · 흰색 · 검은색 · 원본 under the make buttons: what each does to every face of the costume shown. */
const RECUT: Record<string, 'auto' | 'white' | 'black' | 'none'> = { 자동: 'auto', 흰색: 'white', 검은색: 'black', 원본: 'none' };
async function recut(color: 'auto' | 'white' | 'black' | 'none', tools: ListTools): Promise<void> {
  const person = faceCard();
  if (!person || !bot) return;
  const { done, same, lost } = await recutSprites(person, bot, worn, faces(), color);
  found.clear();
  const left = [same ? `${same}장은 ${color === 'none' ? '이미 원본이에요' : '지울 배경을 못 찾았어요'}` : '', lost ? `${lost}장은 원본이 남아 있지 않아요` : ''].filter(Boolean).join(' · ');
  tools.toast(`${done}장 ${color === 'none' ? '원본으로 돌렸어요' : '배경을 지웠어요'}${left ? ` · ${left}` : ''}`); tools.redraw();
}

export const FACE_LIST: Provider = {
  items,
  act(name, tools) {
    const person = faceCard();
    if (!person || !bot) { tools.toast(facesReady() === 'card' ? '캐릭터를 먼저 골라 주세요' : '봇과의 채팅을 연 뒤에 쓸 수 있어요'); return true; }
    const fail = (error: unknown): void => tools.toast(String((error as Error)?.message || error).slice(0, 160));
    const cut = name.lastIndexOf(' · ');
    const face = cut > 0 ? name.slice(0, cut) : '', what = cut > 0 ? name.slice(cut + 3) : name;
    if (face && what === '그리기') { void make([face], tools); return true; }
    if (face && what === '편집') {
      const row = found.get(keyOf(face));
      // 표정 편집, a sheet of the window (face-edit.ts): a picture from the bot, a file or a paste, its background taken.
      editor({ person, face, label: baseExpression(face)?.label || face, bot, costume: worn, path: row?.path ?? null,
        from: row?.source === 'bot' ? row.path : row?.from });
      return true;
    }
    if (face && what === '지우기') {
      const row = found.get(keyOf(face));
      if (row?.source !== 'omni') { tools.toast('옴니가 그린 그림만 지울 수 있어요'); return true; }
      const here = bot, costume = worn;
      tools.confirm(`「${baseExpression(face)?.label || face}」 표정 그림 지우기`, async () => { await deleteSprite(person, face, here, costume); found.clear(); tools.toast('지웠어요'); tools.redraw(); });
      return true;
    }
    if (name === '대사에 나온 감정 에셋 만들기' || name === '기본 표정 전부') {
      const want = missing(name === '기본 표정 전부' ? BASE_EXPRESSIONS.map(row => row.key) : emotionReady() ? emotionData().seen[person.id] || [] : []);
      if (!want.length) { tools.toast('만들 표정이 없어요'); return true; }
      tools.confirm(`표정 ${want.length}장 그리기 (그림 ${want.length}장을 그려요)`, () => make(want, tools));
      return true;
    }
    if (RECUT[name]) {
      if (!faces().some(face => found.get(keyOf(face)))) { tools.toast('이 코스튬에는 표정 그림이 없어요'); return true; }
      tools.toast(name === '원본' ? '원본으로 돌리는 중…' : '배경 지우는 중…');
      void recut(RECUT[name]!, tools).catch(fail);
      return true;
    }
    if (name === '다시 만들기') {
      const mine = emotionReady() ? [...new Set(emotionData().made.filter(row => row.bot === bot!.id && owns(person, bot!, row.person) && (row.costume ?? 0) === worn).map(row => row.face))] : [];
      if (!mine.length) { tools.toast('옴니가 그린 표정이 없어요'); return true; }
      tools.confirm(`옴니가 그린 표정 ${mine.length}장 다시 그리기`, () => make(mine, tools).catch(fail));
      return true;
    }
    return false;
  },
};
