import type { TtsCharacter, TtsData, TtsSettings, TtsVoice } from '../../core/tts-types';

export type TtsEngine = TtsSettings['engine'];
/** Engines whose voices are presets of their own (Irodori's, Gemini's, ElevenLabs's, Qwen3-TTS's, VOICEVOX's), not Fish's library. */
export type OwnVoiceEngine = Exclude<TtsEngine, 'fish'>;
type OwnKeys = Pick<TtsCharacter, 'irodoriKey' | 'geminiKey' | 'elevenKey' | 'qwen3Key' | 'voicevoxKey'>;
type OwnList = 'irodoriVoices' | 'geminiVoices' | 'elevenVoices' | 'qwen3Voices' | 'voicevoxVoices';
const OWN_KEY: Record<OwnVoiceEngine, keyof OwnKeys> = { irodori: 'irodoriKey', gemini: 'geminiKey', elevenlabs: 'elevenKey', qwen3: 'qwen3Key', voicevox: 'voicevoxKey' };
const OWN_LIST: Record<OwnVoiceEngine, OwnList> = { irodori: 'irodoriVoices', gemini: 'geminiVoices', elevenlabs: 'elevenVoices', qwen3: 'qwen3Voices', voicevox: 'voicevoxVoices' };
export const OWN_ENGINE_NAME: Record<OwnVoiceEngine, string> = { irodori: 'Irodori', gemini: 'Gemini', elevenlabs: 'ElevenLabs', qwen3: 'Qwen3-TTS', voicevox: 'VOICEVOX' };
/**
 * A card keeps one voice per engine: its Fish voice (`voiceKey`, `fishId`) and a preset of each other engine
 * (`irodoriKey`, `geminiKey`, `elevenKey`, `qwen3Key`, `voicevoxKey`). Switching the engine and back finds each as it was left.
 */
export function boundVoiceKey(character: Pick<TtsCharacter, 'voiceKey'> & OwnKeys, engine: TtsEngine): string {
  return ownVoiceEngine(engine) ? character[OWN_KEY[engine]] || '' : character.voiceKey;
}
export const ownVoiceEngine = (engine: TtsEngine): engine is OwnVoiceEngine => engine in OWN_KEY;
/** The presets of an engine of its own (an older save has no list for the newer engines: none yet). */
export const ownVoices = (data: Partial<Pick<TtsData, OwnList>>, engine: OwnVoiceEngine): TtsVoice[] => data[OWN_LIST[engine]] ?? [];
/** Gives the card the voice under that engine alone; `null` takes it away. */
export function bindVoice(character: Pick<TtsCharacter, 'voiceKey' | 'fishId'> & OwnKeys, voice: Pick<TtsVoice, 'key' | 'fishId'> | null, engine: TtsEngine): void {
  if (ownVoiceEngine(engine)) { if (voice) character[OWN_KEY[engine]] = voice.key; else delete character[OWN_KEY[engine]]; return; }
  character.voiceKey = voice?.key || ''; character.fishId = voice?.fishId || '';
}
