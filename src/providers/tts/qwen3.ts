import type { TtsSettings, TtsVoice } from '../../core/tts-types';
import { base64ToBytes } from '../../core/util/bytes';
import { objectValue, ttsBytes, ttsFetch, ttsJson } from './http';

/**
 * Qwen3-TTS on the user's own PC: the server of the Omni Nexus one-click pack (oneclick/qwen3-tts), in front of the
 * official qwen-tts package. A voice is one of the nine preset speakers, or a clone kept in the server's voices
 * folder (a recording dropped there, one sent from here, or one designed from words). Reads Korean, Japanese,
 * English and more as they are: no translation. The model is chosen per request: 1.7B takes a line's delivery as an
 * instruction and designs voices; 0.6B is lighter and does neither.
 */
type Qwen3 = Pick<TtsSettings, 'qwen3'>;

/** The nine speakers every CustomVoice model has, with the language each speaks natively and how they sound. */
export const QWEN3_PRESETS: ReadonlyArray<{ id: string; gender: TtsVoice['gender']; language: string; tags: string[] }> = [
  { id: 'Sohee', gender: 'female', language: 'ko', tags: ['korean', 'young', 'warm'] },
  { id: 'Ono_Anna', gender: 'female', language: 'ja', tags: ['japanese', 'young', 'bright'] },
  { id: 'Vivian', gender: 'female', language: 'zh', tags: ['chinese', 'young', 'clear'] },
  { id: 'Serena', gender: 'female', language: 'zh', tags: ['chinese', 'gentle', 'soft'] },
  { id: 'Ryan', gender: 'male', language: 'en', tags: ['english', 'young', 'energetic'] },
  { id: 'Aiden', gender: 'male', language: 'en', tags: ['english', 'calm', 'clear'] },
  { id: 'Dylan', gender: 'male', language: 'zh', tags: ['chinese', 'young'] },
  { id: 'Eric', gender: 'male', language: 'zh', tags: ['chinese', 'lively'] },
  { id: 'Uncle_Fu', gender: 'male', language: 'zh', tags: ['chinese', 'old', 'deep'] },
];
const PRESET = new Map(QWEN3_PRESETS.map(row => [row.id, row]));
export const QWEN3_KEY_PREFIX = 'qwen3:';

/** The server's root, however the address was typed (bare, with /v1, or a full route). */
export function qwen3Base(url: string): string {
  return String(url || '').trim().replace(/\/+$/, '').replace(/\/v1(\/audio(\/(speech|voices(\/design)?))?)?$/i, '');
}
export const qwen3DefaultVoice = (s: Qwen3): string => s.qwen3.voice.trim() || 'Sohee';
export const qwen3Ready = (s: Qwen3): boolean => !!qwen3Base(s.qwen3.url);
/** Whether the model in use takes instructions and designs voices (1.7B). */
export const qwen3Acts = (s: Qwen3): boolean => s.qwen3.model !== '0.6b';
const base = (s: Qwen3): string => {
  const root = qwen3Base(s.qwen3.url);
  if (!root) throw new Error('TTS 모델 설정에 Qwen3-TTS 서버 주소를 넣어 주세요.');
  return root;
};
const JSON_HEADERS = { 'Content-Type': 'application/json' };

/** One line to audio (wav). `tone`: the line's delivery, sent as the instruction (1.7B presets act on it). */
export async function synthesizeQwen3(text: string, tone: string, voice: string, s: Qwen3): Promise<ArrayBuffer> {
  if (!text.trim() || text.length > 4000) throw new Error('재생 구간은 1~4000자여야 합니다.');
  const response = await ttsFetch(`${base(s)}/v1/audio/speech`, {
    method: 'POST', headers: JSON_HEADERS,
    body: JSON.stringify({ model: s.qwen3.model, input: text, voice: voice.trim() || qwen3DefaultVoice(s), ...(tone.trim() && qwen3Acts(s) ? { instructions: tone.trim().slice(0, 300) } : {}), response_format: 'wav' }),
  }, 'qwen3');
  const audio = await ttsBytes(response);
  if (audio.byteLength <= 44 || audio.byteLength > 60 * 1024 * 1024) throw new Error('Qwen3-TTS 음성 응답의 크기가 올바르지 않습니다.');
  return audio;
}

/** A row of the server's list as a preset here: a speaker with its known gender and language, a clone as it is named. */
export function qwen3ListedVoice(row: Record<string, unknown>): TtsVoice | null {
  const id = typeof row.id === 'string' ? row.id.trim() : '';
  if (!id) return null;
  const preset = PRESET.get(id);
  return { key: `${QWEN3_KEY_PREFIX}${id}`, name: id.replace(/_/g, ' '), fishId: id, tags: preset ? [...preset.tags] : ['clone'], gender: preset?.gender ?? 'unknown', folder: '',
    ...(preset ? { languages: [preset.language] } : {}) };
}
/** The voices the server holds: the preset speakers, then the clones in its voices folder. */
export async function listQwen3Voices(s: Qwen3): Promise<TtsVoice[]> {
  const answer = objectValue(await ttsJson(await ttsFetch(`${base(s)}/v1/audio/voices`, { method: 'GET' }, 'qwen3')));
  const rows = Array.isArray(answer.voices) ? answer.voices : [];
  return rows.map(row => qwen3ListedVoice(objectValue(row))).filter((voice): voice is TtsVoice => !!voice);
}
/**
 * A recording kept on the server as a clone (its voices folder), named after `name`. `words`: what is said in it,
 * which makes the clone far closer; without it only the timbre is taken. Returns the id the server gave it.
 */
export async function uploadQwen3Voice(s: Qwen3, name: string, audio: ArrayBuffer, words = ''): Promise<string> {
  const bytes = new Uint8Array(audio);
  let text = '';
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  const answer = objectValue(await ttsJson(await ttsFetch(`${base(s)}/v1/audio/voices`, {
    method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ name, audio_b64: btoa(text), ...(words.trim() ? { ref_text: words.trim() } : {}) }),
  }, 'qwen3')));
  const id = typeof answer.id === 'string' ? answer.id : '';
  if (!id) throw new Error('Qwen3-TTS 서버가 목소리 ID를 주지 않았어요.');
  return id;
}
/** Voice design (1.7B): a voice from a description, spoken once and kept on the server as a clone. */
export async function designQwen3Voice(s: Qwen3, name: string, description: string, language = ''): Promise<{ id: string; sample?: ArrayBuffer }> {
  const answer = objectValue(await ttsJson(await ttsFetch(`${base(s)}/v1/audio/voices/design`, {
    method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ name, description: description.trim().slice(0, 1000), ...(language ? { language } : {}) }),
  }, 'qwen3')));
  const id = typeof answer.id === 'string' ? answer.id : '';
  if (!id) throw new Error('Qwen3-TTS 서버가 만든 목소리의 ID를 주지 않았어요.');
  const audio = typeof answer.audio_b64 === 'string' ? answer.audio_b64 : '';
  return { id, ...(audio ? { sample: base64ToBytes(audio).slice().buffer as ArrayBuffer } : {}) };
}
/** A clone taken off the server (a preset speaker cannot be). */
export async function deleteQwen3Voice(s: Qwen3, id: string): Promise<void> {
  if (PRESET.has(id)) return;
  (await ttsFetch(`${base(s)}/v1/audio/voices/${encodeURIComponent(id)}`, { method: 'DELETE' }, 'qwen3')).finish?.();
}
