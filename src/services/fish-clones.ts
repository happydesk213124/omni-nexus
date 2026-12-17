import type { TtsSettings, TtsVoice, VoiceSlot } from '../core/tts-types';
import { KIND_SLOTS, SLOT_GENDERS } from '../domain/tts/default-slots';
import { fishVoiceId } from '../domain/tts/library';
import { objectValue, ttsFetch, ttsJson, TtsHttpError } from '../providers/tts/http';
import { irodoriBase, listIrodoriVoices } from '../providers/tts/irodori';
import { listQwen3Voices, qwen3Base } from '../providers/tts/qwen3';
import { fishKindFill, saveTtsData, ttsData } from '../storage/tts-store';

type Local = 'irodori' | 'qwen3';
export const cloneFishId = (input: string): string => /^omni-fish-([0-9a-f]{32})$/i.exec(input)?.[1]?.toLowerCase() || '';
export const localId = (id: string) => 'omni-fish-' + id;
const linkKey = (v: TtsVoice) => 'fish-ref:' + fishVoiceId(v.fishId) + ':' + v.key;
const library = (engine: Local) => engine === 'irodori' ? ttsData().irodoriVoices : ttsData().qwen3Voices;

export function fishImports(engine: Local): TtsVoice[] {
  const keys = new Set(library(engine).map(v => v.key));
  return ttsData().voices.filter(v => fishVoiceId(v.fishId) && !keys.has(linkKey(v)));
}

export async function importFishVoices(engine: Local, selected: readonly TtsVoice[]): Promise<number> {
  const data = ttsData(), list = library(engine), available = new Set(fishImports(engine));
  const rows = selected.filter(v => available.has(v));
  if (!rows.length) return 0;
  if (list.length + rows.length > 2000) throw new Error('목소리 2,000개까지 저장할 수 있어요. 가져올 수를 줄여 주세요.');
  const keys = new Map<string, string>();
  for (const v of rows) {
    const id = fishVoiceId(v.fishId), key = linkKey(v);
    list.push({ key, fishId: localId(id), name: v.name, gender: v.gender, tags: [...v.tags], folder: v.folder,
      ...(v.languages ? { languages: [...v.languages] } : {}) });
    keys.set(v.key, key);
  }
  const fill = fishKindFill(data), all = data.settings.defaultVoices;
  const source: Partial<Record<VoiceSlot, string>> = { ...fill?.base, ...fill?.filled, ...all?.fish };
  const mine = { ...all?.[engine] };
  for (const slot of [...SLOT_GENDERS, ...KIND_SLOTS]) {
    const key = keys.get(source[slot] || '');
    if (key && !mine[slot]) mine[slot] = key;
  }
  data.settings.defaultVoices = { ...all, [engine]: mine };
  await saveTtsData();
  return rows.length;
}

async function register(engine: Local, settings: TtsSettings, id: string, name: string): Promise<string> {
  const base = engine === 'irodori' ? irodoriBase(settings.irodori.url) : qwen3Base(settings.qwen3.url);
  const key = engine === 'irodori' ? settings.irodori.key.trim() : '';
  try {
    const response = await ttsFetch(`${base}/v1/audio/fish-clone`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
      body: JSON.stringify({ fish_id: id }),
    }, engine);
    if (objectValue(await ttsJson(response)).id !== name) throw new Error('Fish 목소리 등록 응답의 ID가 다릅니다.');
    return name;
  } catch (error) {
    if (error instanceof TtsHttpError && (error.status === 404 || error.status === 405)) {
      // An older server can still play voices registered before the upgrade.
      const held = engine === 'irodori' ? await listIrodoriVoices(settings) : (await listQwen3Voices(settings)).map(v => v.fishId);
      if (held.includes(name)) return name;
      throw new Error('Fish 등록 기능이 없는 서버예요. 최신 원클릭 폴더의 파일을 모두 교체하고 BAT를 다시 실행해 주세요.');
    }
    throw error;
  }
}

// Concurrent lines share the registration. Failed attempts can be retried, and a new server is checked separately.
const registrations = new Map<string, Promise<string>>();
export async function resolveFishClone(settings: TtsSettings, voice: string): Promise<string> {
  const engine = settings.engine;
  if (engine !== 'irodori' && engine !== 'qwen3') return voice;
  const id = cloneFishId(voice);
  if (!id || !library(engine).some(v => v.fishId === voice)) return voice;
  const key = JSON.stringify([engine, settings[engine].url, voice]);
  let pending = registrations.get(key);
  if (!pending) {
    pending = register(engine, settings, id, voice).catch(error => { registrations.delete(key); throw error; });
    registrations.set(key, pending);
  }
  return pending;
}
