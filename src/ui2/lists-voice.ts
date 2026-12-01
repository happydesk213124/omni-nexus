import type { TtsVoice } from '../core/tts-types';
import { uuid } from '../core/util/text';
import { fishVoiceId, matchesVoiceSearch } from '../domain/tts/library';
import { fetchFishVoice } from '../providers/tts/fish';
import { designIrodoriVoice, irodoriNoRef, irodoriVoiceSlug, listIrodoriVoices, uploadIrodoriVoice } from '../providers/tts/irodori';
import { loadElevenVoiceList } from '../services/eleven-voices';
import { designVoice, loadGeminiVoiceList } from '../services/gemini-voices';
import { saveTtsData, ttsData, ttsEngine, ttsEngineVoices, updateTtsSettings } from '../storage/tts-store';
import { audition } from '../tts-ui/common';
import type { Item, ListTools, Provider, Query } from './lists';
import { addStore } from './store';

/**
 * 목소리: the voices of the engine in use (Fish's library, or the engine's own list) as a shell list. A voice is
 * edited as `voc:<field>`; a new one is a draft until 넣기, since a voice needs a name and where it comes from.
 * An engine's own ways in are here too: reading the voices its server or account holds, and making one from a description.
 */
const FOLDER = 'folder:';
let inside = '';
let editing = '';
interface Draft { name: string; gender: string; tags: string; fishId: string; languages: string; caption: string }
let draft: Draft | null = null;

const ready = (): boolean => { try { ttsData(); return true; } catch { return false; } };
const voices = (): TtsVoice[] => (ready() ? ttsEngineVoices() : []);
const byKey = (key: string): TtsVoice | undefined => voices().find(voice => voice.key === key);
const GENDER: Record<string, string> = { female: '여', male: '남', unknown: '미정' };
const list = (text: string): string[] => text.split(/[,，、\n]/).map(word => word.trim()).filter(Boolean);
/** Fish takes an id or a fish.audio link; the other engines take the id as it is. */
const idOf = (input: string): string => (ttsEngine() === 'fish' ? fishVoiceId(input) : input.trim());

function items(query: Query): Item[] {
  if (!ready()) return [];
  const narrator = ttsData().settings.narrationVoice;
  const scoped = voices().filter(voice => query.scope === 0 || voice.gender === (query.scope === 1 ? 'female' : 'male'));
  const tile = (voice: TtsVoice): Item => [voice.name, [GENDER[voice.gender] || '', ...voice.tags.slice(0, 2)].filter(Boolean).join(' · '), voice.error ? '!오류' : voice.key === narrator ? '나레이션' : '', voice.key];
  if (query.find.trim()) return scoped.filter(voice => matchesVoiceSearch(voice, query.find)).map(tile);
  const folders = ttsData().folders;
  if (inside) return [['‹ 전체', inside, '', FOLDER], ...scoped.filter(voice => voice.folder === inside).map(tile)];
  return [...folders.map((name): Item => [`📁 ${name}`, `${scoped.filter(voice => voice.folder === name).length}개`, '', FOLDER + name]), ...scoped.filter(voice => !voice.folder || !folders.includes(voice.folder)).map(tile)];
}

addStore('voc', {
  get: () => {
    if (draft) return { ...draft };
    const voice = byKey(editing);
    return voice ? { name: voice.name, gender: voice.gender, tags: voice.tags.join(', '), fishId: voice.fishId, languages: (voice.languages || []).join(', '), caption: voice.caption || '' } : undefined;
  },
  set: async patch => {
    if (draft) { Object.assign(draft, patch); return; }
    const voice = byKey(editing);
    if (!voice) return;
    if (typeof patch.name === 'string' && patch.name.trim()) voice.name = patch.name.trim();
    if (typeof patch.gender === 'string') voice.gender = patch.gender === 'female' || patch.gender === 'male' ? patch.gender : 'unknown';
    if (typeof patch.tags === 'string') voice.tags = list(patch.tags);
    if (typeof patch.languages === 'string') voice.languages = list(patch.languages).map(code => code.toLowerCase());
    if (typeof patch.fishId === 'string') {
      const id = idOf(patch.fishId);
      if (!id) throw new Error('올바른 ID나 링크를 적어 주세요');
      // Another voice now: what failed for the old one says nothing about this one.
      if (idOf(voice.fishId) !== id) delete voice.error;
      voice.fishId = id;
    }
    await saveTtsData();
  },
});

/** 정보 채우기: Fish's own record of the voice fills the name, tags, gender and languages (Fish only). */
async function fill(): Promise<void> {
  const source = draft ? draft.fishId : byKey(editing)?.fishId || '';
  const info = await fetchFishVoice(source, ttsData().settings);
  const patch = { name: info.name, tags: info.tags.join(', '), gender: info.gender, languages: info.languages.join(', '), fishId: info.fishId };
  if (draft) Object.assign(draft, patch);
  else { const voice = byKey(editing); if (voice) { Object.assign(voice, { name: info.name, tags: info.tags, gender: info.gender, languages: info.languages, fishId: info.fishId }); await saveTtsData(); } }
}

async function remove(keys: ReadonlySet<string>): Promise<void> {
  const data = ttsData(), all = voices();
  const left = all.filter(voice => !keys.has(voice.key));
  all.splice(0, all.length, ...left);
  // A character that named a deleted voice by its id keeps that id; only the narrator's choice is cleared.
  if (keys.has(data.settings.narrationVoice)) data.settings.narrationVoice = '';
  await saveTtsData();
}

export const voiceNew = (): boolean => !!draft;
export const voiceFish = (): boolean => ttsEngine() === 'fish';
/** A new voice can be made from a description: the engines that design one (the sheet shows 어떤 목소리 then). */
export const voiceDesigns = (): boolean => !!draft && (ttsEngine() === 'gemini' || ttsEngine() === 'irodori');

/** 서버 · 계정에서 불러오기, by engine. Says what came in. */
async function pullVoices(): Promise<string> {
  const engine = ttsEngine();
  if (engine === 'gemini') { const count = await loadGeminiVoiceList('', 300, false); return count ? `Gemini 목소리 ${count}개를 불러왔어요` : '새로 불러올 목소리가 없어요'; }
  if (engine === 'elevenlabs') { const count = await loadElevenVoiceList(); return count ? `ElevenLabs 목소리 ${count}개를 불러왔어요` : '새로 불러올 목소리가 없어요'; }
  if (engine === 'irodori') {
    // One row per server voice that has none yet, named by its id (the server's own no-reference voice is no recording).
    const ids = await listIrodoriVoices({ irodori: ttsData().settings.irodori }), known = new Set(ttsData().irodoriVoices.map(voice => voice.fishId));
    const held = ids.filter(id => !irodoriNoRef(id)), fresh = held.filter(id => !known.has(id));
    if (!fresh.length) return held.length ? '서버의 목소리는 모두 목록에 있어요' : '서버에 등록된 목소리가 없어요';
    ttsData().irodoriVoices.push(...fresh.map(id => ({ key: uuid(), name: id, fishId: id, tags: [], gender: 'unknown' as const, folder: '' })));
    await saveTtsData();
    return `목소리 ${fresh.length}개를 가져왔어요 · 성별과 느낌을 적어 두면 더 잘 골라요`;
  }
  return 'Fish 목소리는 ID나 링크로 넣어요 (＋ 새 목소리)';
}

/** A voice made from words, in the engine's own way, and put in the list. */
async function designFrom(name: string, caption: string, from: Draft): Promise<TtsVoice> {
  const gender = from.gender === 'female' || from.gender === 'male' ? from.gender : undefined;
  if (ttsEngine() === 'gemini') {
    const { voice } = await designVoice({ name, description: caption, ...(gender ? { gender } : {}) });
    return voice;
  }
  // Irodori speaks a sample in the described voice; the sample is kept on its server as the voice's reference.
  const settings = { irodori: ttsData().settings.irodori };
  const id = await uploadIrodoriVoice(await designIrodoriVoice(caption, settings), 'design.wav', irodoriVoiceSlug(name), settings);
  const made: TtsVoice = { key: uuid(), name, fishId: id, tags: list(from.tags), gender: gender || 'unknown', folder: inside, caption };
  ttsData().irodoriVoices.push(made);
  await saveTtsData();
  return made;
}

export const VOICE_LIST: Provider = {
  items,
  pick(id) { if (!id.startsWith(FOLDER)) return false; inside = id.slice(FOLDER.length); return true; },
  open(id) {
    editing = byKey(id) ? id : '';
    draft = editing ? null : { name: '', gender: 'unknown', tags: '', fishId: '', languages: '', caption: '' };
  },
  act(name, tools: ListTools) {
    const fail = (error: unknown): void => tools.toast(String((error as Error)?.message || error).slice(0, 140));
    const cut = name.lastIndexOf(' · ');
    const voice = cut > 0 ? byKey(name.slice(0, cut)) : undefined;
    if (voice && name.slice(cut + 3) === '듣기') { tools.toast('목소리를 만드는 중…'); void audition(voice.fishId, 0, { engine: ttsEngine() }).catch(fail); return true; }
    const keys = new Set(tools.chosen());
    if (name === '고른 것 삭제') {
      if (!keys.size) { tools.toast('고른 것이 없어요'); return true; }
      tools.confirm(`고른 목소리 ${keys.size}개 지우기`, async () => { await remove(keys); tools.clear(); tools.toast('지웠어요'); tools.redraw(); });
      return true;
    }
    if (name === '고른 것 내보내기') { tools.save(JSON.stringify({ voices: voices().filter(row => keys.has(row.key)) }, null, 2), 'omnitts-voices.json'); return true; }
    // 서버 · 계정에서 불러오기: the voices the engine's own server or account holds come into the list.
    if (name === '서버 · 계정에서 불러오기') {
      tools.close(); tools.toast('목소리 목록을 읽는 중…');
      void pullVoices().then(said => { tools.toast(said); tools.redraw(); }, fail);
      return true;
    }
    // 빈 정보 채우기 (the list's ⋯): every Fish voice with no tags yet (or the ones picked) takes Fish's own record of it.
    if (name === '빈 정보 채우기') {
      if (!voiceFish()) { tools.toast('Fish 목소리에서만 채울 수 있어요'); return true; }
      const todo = voices().filter(row => row.fishId && (keys.size ? keys.has(row.key) : !row.tags.length));
      if (!todo.length) { tools.toast('채울 목소리가 없어요'); return true; }
      tools.close(); tools.toast(`목소리 ${todo.length}개의 정보를 읽는 중…`);
      void (async () => {
        let done = 0, last = '';
        for (const row of todo) {
          try { const info = await fetchFishVoice(row.fishId, ttsData().settings); Object.assign(row, { name: info.name || row.name, tags: info.tags, gender: info.gender, languages: info.languages }); done++; }
          catch (error) { last = String((error as Error)?.message || error); }
        }
        if (done) await saveTtsData();
        tools.toast(last ? `${done}개 채웠어요 · ${last.slice(0, 80)}` : `${done}개 채웠어요`); tools.redraw();
      })().catch(fail);
      return true;
    }
    return false;
  },
  sheetAct(name, tools) {
    const fail = (error: unknown): void => tools.toast(String((error as Error)?.message || error).slice(0, 140));
    if (name === '정보 채우기') {
      if (!voiceFish()) { tools.toast('Fish 목소리에서만 채울 수 있어요'); return true; }
      void fill().then(() => { tools.toast('정보를 채웠어요'); tools.redraw(); }, fail);
      return true;
    }
    // 설명으로 만들기: the engine makes a new voice from the words (Gemini at Google, Irodori on its server).
    if (name === '설명으로 만들기' && draft) {
      const title = draft.name.trim(), caption = draft.caption.trim();
      if (!title || !caption) { tools.toast('이름과 어떤 목소리인지 적어 주세요'); return true; }
      tools.toast('목소리를 만드는 중…');
      void designFrom(title, caption, draft).then(made => { draft = null; editing = made.key; tools.close(); tools.toast(`「${made.name}」 만들었어요`); tools.redraw(); }, fail);
      return true;
    }
    if (name === '넣기' && draft) {
      const id = idOf(draft.fishId), title = draft.name.trim();
      if (!id || !title) { tools.toast('이름과 가져올 곳을 적어 주세요'); return true; }
      const made: TtsVoice = { key: uuid(), name: title, fishId: id, tags: list(draft.tags), gender: draft.gender === 'female' || draft.gender === 'male' ? draft.gender : 'unknown', folder: inside, languages: list(draft.languages).map(code => code.toLowerCase()) };
      voices().push(made);
      void saveTtsData().then(() => { draft = null; editing = made.key; tools.close(); tools.toast(`「${made.name}」 넣었어요`); tools.redraw(); }, fail);
      return true;
    }
    const voice = byKey(editing);
    const sound = draft ? idOf(draft.fishId) : voice?.fishId || '';
    if (name === '▶ 듣기') { if (!sound) { tools.toast('가져올 곳을 먼저 적어 주세요'); return true; } tools.toast('목소리를 만드는 중…'); void audition(sound, 0, { engine: ttsEngine() }).catch(fail); return true; }
    if (!voice) return false;
    if (name === '나레이션으로') {
      // The narrator's card speaks with it too, as the 1.x button set both.
      const card = ttsData().characters.find(row => row.role === 'narrator' && row.scope === 'global');
      if (card) { card.voiceKey = voice.key; card.fishId = voice.fishId; }
      void updateTtsSettings({ narrationVoice: voice.key }).then(() => { tools.toast('나레이션 목소리로 정했어요'); tools.redraw(); }, fail);
      return true;
    }
    if (name === '삭제') {
      tools.confirm(`「${voice.name}」 목소리 지우기`, async () => { await remove(new Set([voice.key])); tools.close(); tools.toast('지웠어요'); tools.redraw(); });
      return true;
    }
    return false;
  },
  title: () => (draft ? '새 목소리' : byKey(editing)?.name || '목소리'),
  folders: () => ttsData().folders.map((name): [string, string] => [name, name]),
  move: async (ids, folder) => { const keys = new Set(ids); for (const voice of voices()) if (keys.has(voice.key)) voice.folder = folder; await saveTtsData(); },
  addFolder: async name => { const title = name.trim().slice(0, 80); if (!title) throw new Error('폴더 이름을 적어 주세요'); if (!ttsData().folders.includes(title)) ttsData().folders.push(title); await saveTtsData(); return title; },
  foot: () => (draft ? (voiceDesigns() ? [['▶ 듣기'], ['설명으로 만들기'], ['넣기', 'pri']] : [['▶ 듣기'], ['넣기', 'pri']]) : [['▶ 듣기', 'pri'], ...(voiceFish() ? [['나레이션으로'] as [string]] : []), ['삭제', 'bad']]),
};
