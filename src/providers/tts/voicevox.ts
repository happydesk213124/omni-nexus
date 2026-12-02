import type { TtsSettings, TtsVoice } from '../../core/tts-types';
import { objectValue, ttsBytes, ttsFetch, ttsJson } from './http';

/**
 * VOICEVOX ENGINE on the user's PC (the one-click pack starts it with `--cors_policy_mode all`, without which a page
 * gets 403). Japanese only: lines are translated to Japanese first, as for Irodori. A voice is a style id: one
 * character speaking one way (ノーマル, あまあま, ツンツン …). A line is two calls: the engine reads the text into
 * an accent query, then speaks that query.
 */
type Voicevox = Pick<TtsSettings, 'voicevox'>;
export const VOICEVOX_KEY_PREFIX = 'voicevox:';

export function voicevoxBase(url: string): string {
  return String(url || '').trim().replace(/\/+$/, '').replace(/\/(audio_query|synthesis|speakers)$/i, '');
}
export const voicevoxReady = (s: Voicevox): boolean => !!voicevoxBase(s.voicevox.url);
export const voicevoxDefaultVoice = (s: Voicevox): string => s.voicevox.voice.trim();
const base = (s: Voicevox): string => {
  const root = voicevoxBase(s.voicevox.url);
  if (!root) throw new Error('TTS 모델 설정에 VOICEVOX 엔진 주소를 넣어 주세요.');
  return root;
};

/** One line (in Japanese) to audio (wav) in a style. */
export async function synthesizeVoicevox(text: string, voice: string, s: Voicevox): Promise<ArrayBuffer> {
  const id = (voice.trim() || voicevoxDefaultVoice(s)).replace(VOICEVOX_KEY_PREFIX, '');
  if (!/^\d+$/.test(id)) throw new Error('VOICEVOX 목소리를 먼저 골라 주세요. 목소리 목록에서 「서버에서 불러오기」로 캐릭터를 불러올 수 있어요.');
  if (!text.trim() || text.length > 3000) throw new Error('재생 구간은 1~3000자여야 합니다.');
  const root = base(s), speaker = encodeURIComponent(id);
  // The text rides in the address; the body is there only because Risu's fetch refuses a POST without one.
  const query = await ttsJson(await ttsFetch(`${root}/audio_query?text=${encodeURIComponent(text)}&speaker=${speaker}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }, 'voicevox'));
  const response = await ttsFetch(`${root}/synthesis?speaker=${speaker}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(query) }, 'voicevox');
  const audio = await ttsBytes(response);
  if (audio.byteLength <= 44 || audio.byteLength > 60 * 1024 * 1024) throw new Error('VOICEVOX 음성 응답의 크기가 올바르지 않습니다.');
  return audio;
}

/** Every character's styles as voices: 「ずんだもん · あまあま」, the style id as the voice's id. */
export function voicevoxVoicesOf(answer: unknown): TtsVoice[] {
  const rows = Array.isArray(answer) ? answer : [];
  return rows.flatMap(raw => {
    const speaker = objectValue(raw), name = typeof speaker.name === 'string' ? speaker.name : '';
    const styles = Array.isArray(speaker.styles) ? speaker.styles.map(objectValue) : [];
    return styles.flatMap(style => {
      // Only the styles that speak (some engines list singing ones, typed otherwise).
      if (typeof style.id !== 'number' || (style.type !== undefined && style.type !== 'talk')) return [];
      const manner = typeof style.name === 'string' ? style.name : '';
      return [{ key: `${VOICEVOX_KEY_PREFIX}${style.id}`, name: manner && manner !== 'ノーマル' ? `${name} · ${manner}` : name, fishId: String(style.id), tags: manner ? [manner] : [], gender: 'unknown' as const, folder: '', languages: ['ja'] }];
    });
  });
}
export async function listVoicevoxVoices(s: Voicevox): Promise<TtsVoice[]> {
  return voicevoxVoicesOf(await ttsJson(await ttsFetch(`${base(s)}/speakers`, { method: 'GET' }, 'voicevox')));
}
