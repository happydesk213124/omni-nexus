import type { TtsSettings, TtsVoice, VoiceSlot } from '../core/tts-types';
import { KIND_SLOTS, SLOT_GENDERS } from '../domain/tts/default-slots';
import { fishVoiceId } from '../domain/tts/library';
import { objectValue, ttsBytes, ttsFetch, ttsJson } from '../providers/tts/http';
import { listIrodoriVoices, uploadIrodoriVoice } from '../providers/tts/irodori';
import { listQwen3Voices, uploadQwen3Voice } from '../providers/tts/qwen3';
import { fishKindFill, saveTtsData, ttsData } from '../storage/tts-store';

type Local = 'irodori' | 'qwen3';
const localId = (id: string) => 'omni-fish-' + id;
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
  const held = engine === 'irodori' ? await listIrodoriVoices(settings) : (await listQwen3Voices(settings)).map(v => v.fishId);
  if (held.includes(name)) return name;
  const model = objectValue(await ttsJson(await ttsFetch('https://api.fish.audio/model/' + id, { method: 'GET' })));
  const samples = Array.isArray(model.samples) ? model.samples.map(objectValue) : [];
  const sample = samples.find(s => typeof s.audio === 'string' && /^https:\/\/(?:[a-z0-9-]+\.)*fish\.audio\//i.test(s.audio));
  if (!sample) throw new Error('Fish Audio 공개 샘플이 없어요. 다른 목소리를 골라 주세요.');
  const audio = await ttsBytes(await ttsFetch(String(sample.audio), { method: 'GET' }));
  if (audio.byteLength < 1000 || audio.byteLength > 40 * 1024 * 1024) throw new Error('Fish Audio 샘플 크기를 확인해 주세요.');
  return engine === 'irodori' ? uploadIrodoriVoice(audio, 'sample.mp3', name, settings, 'create')
    : uploadQwen3Voice(settings, name, audio, typeof sample.text === 'string' ? sample.text : '');
}

// Concurrent lines share the registration. Failed attempts can be retried, and a new server is checked separately.
const registrations = new Map<string, Promise<string>>();
export async function resolveFishClone(settings: TtsSettings, voice: string): Promise<string> {
  const engine = settings.engine;
  if (engine !== 'irodori' && engine !== 'qwen3') return voice;
  const id = /^omni-fish-([0-9a-f]{32})$/.exec(voice)?.[1];
  if (!id || !library(engine).some(v => v.key.startsWith('fish-ref:' + id + ':') && v.fishId === voice)) return voice;
  const key = JSON.stringify([engine, settings[engine].url, voice]);
  let pending = registrations.get(key);
  if (!pending) {
    pending = register(engine, settings, id, voice).catch(error => { registrations.delete(key); throw error; });
    registrations.set(key, pending);
  }
  return pending;
}
