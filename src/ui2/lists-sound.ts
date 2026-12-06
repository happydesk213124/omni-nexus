import type { SoundItem, SoundKind } from '../core/sound-types';
import { soundTags } from '../domain/sound/tags';
import { omniSound } from '../services/sound-runtime';
import { setWordsFor, wordsFor } from '../sound-ui/glossary';
import { sampleSoundData } from '../config/sound-samples';
import { uuid } from '../core/util/text';
import { normalizeSoundData, saveSoundData, soundData, soundReady } from '../storage/sound-store';
import { deleteAsk, placed, type Item, type ListTools, type Provider, type Query } from './lists';
import { addStore, read } from './store';
import { playStateOf, trackPlay } from './play-state';

/**
 * 음악 · 효과음: the two sound lists as shell lists. The items are the ones 1.x keeps (soundData().bgm / .sfx) and
 * every change goes through the functions the 1.x list used (omniSound.add… / relink / remove, setWordsFor).
 * The sheet that edits a sound reads and writes it as `clip:<field>`; a sound that does not exist yet is a draft here
 * until 넣기.
 */
const KIND: Record<string, SoundKind> = { 음악: 'bgm', 효과음: 'sfx' };
const FOLDER = 'folder:';
/** The folder each list is inside ('' is the top, where folders show as tiles). */
const inside: Record<SoundKind, string> = { bgm: '', sfx: '' };

const list = (kind: SoundKind): SoundItem[] => (soundReady() ? omniSound.list(kind) : []);
const find = (id: string): SoundItem | undefined => (soundReady() ? [...soundData().bgm, ...soundData().sfx].find(item => item.key === id) : undefined);
const size = (bytes?: number): string => (bytes ? ` · ${(bytes / 1048576).toFixed(1)} MB` : '');
function sub(item: SoundItem): string {
  if (item.kind === 'sfx') { const words = wordsFor(item.key); if (words.length) return words.slice(0, 3).join(' · '); }
  return item.source === 'youtube' ? '유튜브' : item.source === 'asset' ? `파일${size(item.bytes)}` : '주소';
}

function items(kind: SoundKind, query: Query): Item[] {
  const words = query.find.trim().toLowerCase();
  // 전체 is every sound at once, 폴더 the same by folder, the last YouTube for music and a link for effects (every one of
  // that kind, folders or not).
  const scoped = list(kind).filter(item => query.scope < 2 || item.source === (kind === 'bgm' ? 'youtube' : 'url'));
  // A sound has no picture: its tile shows what it sounds like (its note, else its tags) where a letter would be.
  const tile = (item: SoundItem): Item => [item.name, query.scope === 1 || !item.folder ? sub(item) : `${item.folder} · ${sub(item)}`, item.off ? '!꺼짐' : '', item.key, '', '', item.note || item.tags.join(', ')];
  // Searching looks through every folder at once, and only 폴더 shows one folder at a time, with the folders as tiles at the top.
  if (words || query.scope !== 1) return scoped.filter(item => !words || `${item.name} ${item.tags.join(' ')} ${item.note || ''} ${item.folder || ''}`.toLowerCase().includes(words)).map(tile);
  const here = inside[kind];
  if (here) return [['‹ 전체', here, '', FOLDER], ...scoped.filter(item => item.folder === here).map(tile)];
  const folders = soundData().folders[kind].map((name): Item => [`📁 ${name}`, `${scoped.filter(item => item.folder === name).length}${kind === 'bgm' ? '곡' : '개'}`, '', FOLDER + name]);
  return [...folders, ...scoped.filter(item => !item.folder || !soundData().folders[kind].includes(item.folder)).map(tile)];
}

/** Adds sounds from a list file or the examples: read like stored data, links and files already here skipped. */
export async function mergeSounds(kind: SoundKind, rows: unknown, folders: unknown): Promise<number> {
  const parsed = normalizeSoundData({ [kind]: rows, folders: { [kind]: folders } });
  const mine = list(kind), seen = new Set(mine.map(item => item.url || item.assetPath));
  const fresh = parsed[kind].filter(item => !seen.has(item.url || item.assetPath)).map(item => ({ ...item, key: uuid() }));
  mine.push(...fresh);
  for (const name of parsed.folders[kind]) if (!soundData().folders[kind].includes(name)) soundData().folders[kind].push(name);
  await saveSoundData();
  return fresh.length;
}
/** What a list file holds: the same shape the 1.x list wrote. */
export const soundFile = (kind: SoundKind): string => JSON.stringify({ kind, items: list(kind), folders: soundData().folders[kind] }, null, 2);

/** The sound a clip sheet is making: nothing of it is stored until 넣기. */
interface Draft { kind: SoundKind; name: string; tags: string; note: string; folder: string; words: string; url: string; from: 'url' | 'file' | 'eleven'; prompt: string; seconds: number; file: File | null }
let draft: Draft | null = null;
let editing = '';
const blank = (kind: SoundKind): Draft => ({ kind, name: '', tags: '', note: '', folder: inside[kind], words: '', url: '', from: 'url', prompt: '', seconds: 0, file: null });

/** Called when a clip sheet opens: `id` is a sound's key, or the list's "새 …" label for a new one. */
export function openClip(id: string, kind: SoundKind): void {
  editing = find(id) ? id : '';
  draft = editing ? null : blank(kind);
}
export const clipNew = (): boolean => !!draft;
export const clipKind = (): SoundKind | '' => draft?.kind ?? find(editing)?.kind ?? '';
export const clipSource = (): string => (draft ? draft.from : find(editing)?.source === 'asset' ? 'asset' : 'link');
export const clipTitle = (): string => (draft ? (draft.kind === 'bgm' ? '새 음악' : '새 효과음') : find(editing)?.name || '');
export const clipFile = (): string => draft?.file?.name || '';
export function setClipFile(file: File | null): void { if (draft) { draft.file = file; if (file && !draft.name) draft.name = file.name.replace(/\.[^.]+$/, ''); } }
export const folderOptions = (): [string, string][] => { const kind = clipKind(); return [['', '미분류'], ...(kind ? soundData().folders[kind] : []).map((name): [string, string] => [name, name])]; };

addStore('clip', {
  get: () => {
    if (draft) return { ...draft } as unknown as Record<string, unknown>;
    const item = find(editing);
    return item ? { name: item.name, tags: item.tags.join(', '), note: item.note || '', folder: item.folder || '', words: wordsFor(item.key).join(', '), url: item.url || '' } : undefined;
  },
  set: async patch => {
    if (draft) { Object.assign(draft, patch); return; }
    const item = find(editing);
    if (!item) return;
    // A link is checked before anything else changes: a bad one leaves the sound as it was.
    if (typeof patch.url === 'string') await omniSound.relink(item.kind, item, patch.url);
    if (typeof patch.name === 'string') item.name = patch.name.trim() || item.name;
    if (typeof patch.tags === 'string') item.tags = soundTags(patch.tags);
    if (typeof patch.folder === 'string') item.folder = patch.folder;
    if (typeof patch.note === 'string') { if (patch.note.trim()) item.note = patch.note.trim().slice(0, 300); else delete item.note; }
    // One word means one effect: giving a word here takes it from every other effect, as the 1.x editor did.
    if (typeof patch.words === 'string') setWordsFor(item.key, patch.words.split(/[,，、\n]/).map(word => word.trim()).filter(Boolean));
    await saveSoundData();
  },
});

/** 넣기: makes the sound the draft describes, by the same three ways 1.x had. */
async function add(): Promise<SoundItem> {
  const d = draft!;
  const base = { name: d.name, tags: d.tags, folder: d.folder };
  const made = d.from === 'file'
    ? await (async () => { if (!d.file) throw new Error('파일을 먼저 골라 주세요'); return omniSound.addFromFile(d.kind, { ...base, file: d.file }); })()
    : d.from === 'eleven'
      ? await omniSound.addFromEleven(d.kind, { ...base, note: d.note, prompt: d.prompt, duration: Number(d.seconds) || 0 })
      : await (async () => { if (!d.url.trim()) throw new Error('주소를 적어 주세요'); return omniSound.addFromUrl(d.kind, { ...base, url: d.url }); })();
  if (d.note.trim() && d.from !== 'eleven') made.note = d.note.trim().slice(0, 300);
  if (d.kind === 'sfx' && d.words.trim()) setWordsFor(made.key, d.words.split(/[,，、\n]/).map(word => word.trim()).filter(Boolean));
  await saveSoundData();
  return made;
}

/** The folders go; a sound that was in one is in none (the top of 폴더별). */
async function dropFolders(kind: SoundKind, names: readonly string[]): Promise<void> {
  const gone = new Set(names), data = soundData();
  data.folders[kind] = data.folders[kind].filter(name => !gone.has(name));
  for (const item of list(kind)) if (gone.has(item.folder)) item.folder = '';
  if (gone.has(inside[kind])) inside[kind] = '';
  await saveSoundData();
}

async function play(item: SoundItem): Promise<void> {
  // A second tap on the music that is playing stops it.
  if (item.kind === 'bgm' && omniSound.player.bgmKey === item.key) { omniSound.player.stopBgm(); return; }
  await omniSound.play(item);
}

function provider(kind: SoundKind): Provider {
  return {
    items: query => items(kind, query),
    playState: id => playStateOf(`${kind}:${id}`) || (kind === 'bgm' && omniSound.player.bgmKey === id && omniSound.player.bgmPlaying ? 'playing' : ''),
    pick: id => { if (!id.startsWith(FOLDER)) return false; inside[kind] = id.slice(FOLDER.length); return true; },
    open: id => openClip(id, kind),
    act(name, tools: ListTools): boolean {
      const fail = (error: unknown): void => tools.toast(String((error as Error)?.message || error).slice(0, 140));
      const cut = name.lastIndexOf(' · ');
      const item = cut > 0 ? find(name.slice(0, cut)) : undefined;
      // Its ▶ turns while the sound is fetched; music then shows ■ while it plays (playState below).
      if (item && name.slice(cut + 3) === '듣기') { void trackPlay(`${kind}:${item.key}`, () => play(item)).catch(fail); return true; }
      // The bar's 삭제 (수정 · 삭제 · 듣기): the sound picked, after a yes.
      if (item && name.slice(cut + 3) === '삭제') {
        tools.confirm(`「${item.name}」 지우기`, async () => { if (omniSound.player.bgmKey === item.key) omniSound.player.stopBgm(); await omniSound.remove(kind, new Set([item.key])); tools.toast('지웠어요'); tools.redraw(); });
        return true;
      }
      if (name === '고른 것 삭제') {
        const keys = new Set(tools.ticked()), boxes = tools.tickedFolders();
        if (!keys.size && !boxes.length) { tools.toast('고른 것이 없어요'); return true; }
        tools.confirm(deleteAsk(kind === 'bgm' ? '음악' : '효과음', keys.size, boxes.length), async () => {
          if (keys.has(omniSound.player.bgmKey)) omniSound.player.stopBgm();
          if (keys.size) await omniSound.remove(kind, keys);
          if (boxes.length) await dropFolders(kind, boxes);
          tools.clear(); tools.toast('지웠어요'); tools.redraw();
        });
        return true;
      }
      if (name === '고른 것 내보내기') {
        const keys = new Set(tools.chosen());
        tools.save(JSON.stringify({ kind, items: list(kind).filter(row => keys.has(row.key)), folders: soundData().folders[kind] }, null, 2), `omni-${kind}.json`);
        return true;
      }
      // The ⋯ menu's tools.
      if (name === '예제 불러오기') {
        const samples = sampleSoundData();
        void mergeSounds(kind, samples[kind], samples.folders[kind]).then(added => { tools.close(); tools.toast(added ? `예제 ${added}개를 더했어요` : '예제는 이미 모두 목록에 있어요'); tools.redraw(); }, fail);
        return true;
      }
      if (name === '미리 받아 두기') {
        const links = list(kind).filter(row => row.source === 'url');
        if (!links.length) { tools.toast('미리 받을 주소 곡이 없어요'); return true; }
        if (soundData().settings.bgmCacheMb <= 0) { tools.toast('소리 › 저장 공간의 음악 저장 한도를 0보다 크게 해 주세요'); return true; }
        tools.close(); tools.toast(`받는 중 · ${links.length}곡`);
        void omniSound.prefetchBgm(links).then(fetched => tools.toast(`${fetched}곡을 이 기기에 받아 두었어요`), fail);
        return true;
      }
      if (name === '묶음으로 만들기') {
        const missing = omniSound.elevenPackMissing();
        if (!missing.length) { tools.toast('묶음은 이미 모두 목록에 있어요'); return true; }
        tools.confirm(`ElevenLabs로 효과음 ${missing.length}개 만들기 (크레딧을 써요)`, async () => {
          const made = await omniSound.makeElevenPack((done, all) => tools.toast(`만드는 중 · ${done}/${all}`));
          tools.toast(`${made.made}개를 만들었어요${made.failed ? ` · ${made.failed}개는 실패` : ''}`); tools.redraw();
        });
        return true;
      }
      return false;
    },
    sheetAct(name, tools): boolean {
      const fail = (error: unknown): void => tools.toast(String((error as Error)?.message || error).slice(0, 140));
      if (name === '넣기' && draft) {
        tools.toast(draft.from === 'eleven' ? '만드는 중…' : '넣는 중…');
        void add().then(made => { draft = null; editing = made.key; tools.close(); tools.toast(`「${made.name}」 넣었어요`); tools.redraw(); }, fail);
        return true;
      }
      if (name === '파일 고르기' && draft) { void tools.file('audio/*,.mp3,.wav,.ogg,.m4a,.flac,.webm').then(file => { setClipFile(file); tools.redraw(); }); return true; }
      const item = find(editing);
      if (!item) return false;
      if (name === '▶ 듣기') { void play(item).catch(fail); return true; }
      if (name === '삭제') {
        tools.confirm(`「${item.name}」 지우기`, async () => { await omniSound.remove(item.kind, new Set([item.key])); tools.close(); tools.toast('지웠어요'); tools.redraw(); });
        return true;
      }
      return false;
    },
    title: clipTitle,
    foot: () => (draft ? [['넣기', 'pri']] : [['▶ 듣기', 'pri'], ['삭제', 'bad']]),
    folders: () => soundData().folders[kind].map((name): [string, string] => [name, name]),
    move: async (ids, folder) => { const keys = new Set(ids); for (const item of list(kind)) if (keys.has(item.key)) item.folder = folder; await saveSoundData(); },
    // The list's own order is the order the sounds are kept in: the ones dragged take the place of the one they are set down on.
    reorder: async (ids, onto) => { const all = list(kind), next = placed(all, item => item.key, ids, onto); if (!next) return; all.splice(0, all.length, ...next); await saveSoundData(); },
    within: folder => list(kind).filter(item => item.folder === folder).map(item => item.key),
    dropFolders: folders => dropFolders(kind, folders),
    isOn: id => { const item = list(kind).find(row => row.key === id); return item ? !item.off : undefined; },
    setOn: async (ids, on) => { const keys = new Set(ids); for (const item of list(kind)) if (keys.has(item.key)) { if (on) delete item.off; else item.off = true; } await saveSoundData(); },
    addFolder: async name => { const title = name.trim().slice(0, 80); if (!title) throw new Error('폴더 이름을 적어 주세요'); if (!soundData().folders[kind].includes(title)) soundData().folders[kind].push(title); await saveSoundData(); return title; },
  };
}

export const SOUND_LISTS: Record<string, Provider> = { 음악: provider('bgm'), 효과음: provider('sfx') };
export const soundKindOf = (menuKey: string): SoundKind | undefined => KIND[menuKey];
/** Whether the 1.x sound settings let effects be made (the 만들기 choice needs the ElevenLabs key). */
export const canMake = (): boolean => !!read('snd:elevenKey');
