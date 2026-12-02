import type { TtsSettings, TtsVoice } from '../../core/tts-types';
import { elevenListedVoice, elevenVoiceId } from '../../domain/tts/eleven-voices';
import { fishText } from '../../domain/tts/segment';
import { withoutVoiceTags } from '../../domain/tts/voice-tags';
import { objectValue, ttsBytes, ttsFetch, ttsJson } from './http';

/**
 * ElevenLabs text to speech: one line a request, by an API key (`xi-api-key`), mp3 back. The voice is one of the
 * account's own (its id). The delivery goes in the text: the v3 and v4 models act on [audio tags] ([whispers],
 * [sighs] …), the multilingual and flash ones read a bracket aloud, so nothing in brackets is sent to those.
 */
type Eleven = Pick<TtsSettings, 'eleven'>;
const API = 'https://api.elevenlabs.io';
// ElevenLabs's docs recommend v4 over v3 in almost every case (library and professional clones are tuned for it too).
export const ELEVEN_DEFAULT_MODEL = 'eleven_v4';
/** The models offered; any other id may be typed. */
export const ELEVEN_MODELS: ReadonlyArray<readonly [string, string]> = [
  ['eleven_v4', 'v4 · 감정 태그 · 최고 품질 (추천)'], ['eleven_v4_turbo', 'v4 Turbo · 감정 태그 · 빠름'], ['eleven_v3', 'v3 · 감정 태그 · 5,000자'],
  ['eleven_multilingual_v2', 'Multilingual v2 · 태그 없음'], ['eleven_flash_v2_5', 'Flash v2.5 · 태그 없음 · 가장 빠름'],
];
export const elevenModel = (s: Eleven): string => s.eleven.model.trim() || ELEVEN_DEFAULT_MODEL;
export const elevenDefaultVoice = (s: Eleven): string => s.eleven.voice.trim();
/** A key is all it takes to ask; which voice speaks is checked when a line is made. */
export const elevenReady = (s: Eleven): boolean => !!s.eleven.key.trim();
/** v3 and everything numbered after it (v4, v4_turbo, v3_conversational) act on [audio tags]. */
export const elevenTagModel = (model: string): boolean => { const m = /^eleven_v(\d+)/.exec(model.trim()); return !!m && Number(m[1]) >= 3; };
/** What one request may hold: ElevenLabs's own limit for the model, never more than a line is here (8,000). */
export const elevenTextLimit = (model: string): number => /^eleven_v3/.test(model.trim()) ? 5000 : 8000;

/**
 * The words as that model takes them. A model that acts on tags gets the line's own tags as written and the base
 * delivery in front as [cue]s (Fish's form: ElevenLabs's tags are free words too). Any other model gets neither:
 * it would say "sad" out loud.
 */
export function elevenText(text: string, tone: string, model: string): string {
  // Japanese mode covers English tags too: whichever language the line's tags were written in, none is left.
  return elevenTagModel(model) ? fishText(text, tone) : withoutVoiceTags(text, 'ja');
}
/**
 * The language told to the model (it otherwise guesses from the voice, and reads numbers the wrong way), by the
 * script of the line: kana is Japanese, hangul Korean, Latin letters alone English. Every model takes it but
 * Multilingual v2, which refuses it.
 */
function languageOf(text: string, model: string): string {
  if (/multilingual_v2$/.test(model.trim())) return '';
  const words = text.replace(/\[[^\]]*\]/g, '');
  return /[぀-ヿ]/.test(words) ? 'ja' : /[가-힣]/.test(words) ? 'ko' : /[a-z]/i.test(words) && !/[^\x00-\x7f‘-”…]/.test(words) ? 'en' : '';
}
/**
 * The request for one line. `stability` (감정 폭): lower lets a v3 / v4 voice range wider in feeling; unset, the voice
 * keeps the settings made for it at ElevenLabs. Flash reads numbers and dates as written unless told to normalise.
 */
export function elevenBody(text: string, tone: string, model: string, stability?: number): Record<string, unknown> {
  const spoken = elevenText(text, tone, model), language = languageOf(spoken, model);
  const steady = typeof stability === 'number' && Number.isFinite(stability) ? Math.max(0, Math.min(1, stability)) : undefined;
  return { text: spoken, model_id: model, ...(language ? { language_code: language } : {}),
    ...(steady !== undefined ? { voice_settings: { stability: steady } } : {}),
    ...(/flash_v2_5$/.test(model.trim()) ? { apply_text_normalization: 'on' } : {}) };
}
const headers = (s: Eleven): Record<string, string> => {
  const key = s.eleven.key.trim();
  if (!key) throw new Error('TTS 모델 설정에 ElevenLabs API 키를 넣어 주세요.');
  return { 'xi-api-key': key, 'Content-Type': 'application/json' };
};

/** One line to audio. `voice` empty: the settings' default voice. */
export async function synthesizeEleven(text: string, tone: string, voice: string, s: Eleven): Promise<ArrayBuffer> {
  const model = elevenModel(s), id = elevenVoiceId(voice) || elevenVoiceId(elevenDefaultVoice(s));
  if (!id) throw new Error('ElevenLabs 목소리를 먼저 골라 주세요. 「ElevenLabs 목소리」 탭에서 목록을 불러와 기본 목소리로 지정할 수 있습니다.');
  const body = elevenBody(text, tone, model, s.eleven.stability), spoken = String(body.text);
  if (!spoken.trim()) throw new Error('읽을 내용이 없습니다.');
  if (spoken.length > elevenTextLimit(model)) throw new Error(`재생 구간이 너무 깁니다. ${model} 모델은 한 번에 ${elevenTextLimit(model).toLocaleString('en-US')}자까지 읽습니다.`);
  const response = await ttsFetch(`${API}/v1/text-to-speech/${encodeURIComponent(id)}?output_format=mp3_44100_128`, { method: 'POST', headers: headers(s), body: JSON.stringify(body) }, 'elevenlabs');
  const audio = await ttsBytes(response);
  if (audio.byteLength < 16 || audio.byteLength > 60 * 1024 * 1024) throw new Error('ElevenLabs 음성 응답의 크기가 올바르지 않습니다.');
  return audio;
}

/**
 * The account's voices (its own, cloned, designed, and those added from the library), a hundred a page until the list
 * says there is no more. Up to `max`.
 */
export async function listElevenVoices(s: Eleven, max = 1000): Promise<TtsVoice[]> {
  const out: TtsVoice[] = [], seen = new Set<string>();
  let page = '';
  for (let i = 0; i < 20 && out.length < max; i++) {
    const query = new URLSearchParams({ page_size: '100', include_total_count: 'false', ...(page ? { next_page_token: page } : {}) });
    const answer = objectValue(await ttsJson(await ttsFetch(`${API}/v2/voices?${query}`, { method: 'GET', headers: headers(s) }, 'elevenlabs')));
    const rows = Array.isArray(answer.voices) ? answer.voices : [];
    for (const row of rows) { const voice = elevenListedVoice(objectValue(row)); if (voice && !seen.has(voice.key)) { seen.add(voice.key); out.push(voice); } }
    page = typeof answer.next_page_token === 'string' ? answer.next_page_token : '';
    if (answer.has_more !== true || !page || !rows.length) break;
  }
  return out.slice(0, max);
}
/**
 * Voice design: a voice from a description in words (20-1,000 characters, English reads best). ElevenLabs makes
 * previews (`/v1/text-to-voice/design`, a sample text of its own); the first is kept as a voice of the account
 * (`/v1/text-to-voice`), which may count against the plan's voice slots. Returns the voice and the preview heard.
 */
export async function designElevenVoice(s: Eleven, name: string, description: string): Promise<{ voice: TtsVoice; sample?: ArrayBuffer }> {
  const words = description.trim();
  if (words.length < 20 || words.length > 1000) throw new Error('ElevenLabs 목소리 설명은 20~1,000자여야 해요 (영어로 적으면 가장 잘 알아들어요).');
  const made = objectValue(await ttsJson(await ttsFetch(`${API}/v1/text-to-voice/design`, { method: 'POST', headers: headers(s),
    body: JSON.stringify({ voice_description: words, model_id: 'eleven_ttv_v3', auto_generate_text: true }) }, 'elevenlabs')));
  const previews = Array.isArray(made.previews) ? made.previews.map(objectValue) : [];
  const first = previews.find(row => typeof row.generated_voice_id === 'string');
  if (!first) throw new Error('ElevenLabs가 목소리 미리 듣기를 만들지 않았어요.');
  const title = name.trim().slice(0, 80) || 'Omni voice';
  const saved = objectValue(await ttsJson(await ttsFetch(`${API}/v1/text-to-voice`, { method: 'POST', headers: headers(s),
    body: JSON.stringify({ voice_name: title, voice_description: words, generated_voice_id: first.generated_voice_id }) }, 'elevenlabs')));
  const id = typeof saved.voice_id === 'string' ? saved.voice_id : '';
  if (!id) throw new Error('ElevenLabs가 만든 목소리의 ID를 주지 않았어요.');
  const audio = typeof first.audio_base_64 === 'string' ? first.audio_base_64 : '';
  let sample: ArrayBuffer | undefined;
  if (audio) { const raw = atob(audio), bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i); sample = bytes.buffer; }
  return { voice: { key: `eleven:${id}`, name: title, fishId: id, tags: [], gender: 'unknown', folder: '', caption: words }, ...(sample ? { sample } : {}) };
}
/** One voice by its id (or a link ending in it): how a voice not in the list read is added by hand. */
export async function fetchElevenVoice(input: string, s: Eleven): Promise<TtsVoice> {
  const id = elevenVoiceId(input);
  if (!id) throw new Error('ElevenLabs 목소리 ID를 입력해 주세요. (20자 안팎의 영문·숫자)');
  const voice = elevenListedVoice(objectValue(await ttsJson(await ttsFetch(`${API}/v1/voices/${encodeURIComponent(id)}`, { method: 'GET', headers: headers(s) }, 'elevenlabs'))));
  if (!voice) throw new Error('ElevenLabs가 그 목소리의 정보를 주지 않았습니다.');
  return voice;
}
