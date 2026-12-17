import type { TtsVoice } from '../../core/tts-types';
import { IRODORI_STARTERS, type IrodoriStarter } from './irodori-starter';

/**
 * Qwen3-TTS's starter voices: the same set as Irodori's (the same people, names and tags the assignment engines choose
 * by), each designed by the 1.7B VoiceDesign model and kept on the user's server as a clone. VoiceDesign reads an
 * English description best, so each one is put together from its id (gender, age, manner) rather than Irodori's
 * Japanese caption; the sample it speaks is Korean, so the clone speaks Korean as its own language.
 */
// {who}: girl or boy for a child, woman or man for everyone else.
const AGE: Record<string, string> = {
  child: 'A young {who}, around ten years old,', young: 'A young {who} in the late teens or twenties,', adult: 'An adult {who} around thirty,',
  middle: 'A middle-aged {who} around fifty,', elder: 'An elderly {who} around seventy,',
};
const MANNER: Record<string, string> = {
  plain: 'speaks naturally with a relaxed tone, clear diction and an even rhythm',
  timid: 'soft-spoken and shy, with a delicate voice and hesitant pauses',
  bright: 'bright, cheerful and full of energy; speaks lively and clearly',
  calm: 'calm and intelligent; speaks politely and clearly at an even pace',
  haughty: 'proud and strong-willed; speaks in a sharp, haughty, cutting tone',
  tsundere: 'a tsundere who cannot be honest; speaks curtly, a little embarrassed underneath',
  shy: 'shy and timid; speaks softly, quietly and hesitantly',
  gentle: 'gentle and kind; speaks softly and warmly, as if to comfort',
  cool: 'cool and reserved; speaks flatly with little emotion, in a lowish voice',
  mature: 'mature and alluring; speaks slowly in a low, relaxed voice',
  warm: 'warm and caring like a parent; speaks gently and calmly',
  rough: 'rough and blunt; speaks gruffly and irritably',
  sly: 'playful and sly; speaks teasingly in a light, relaxed tone',
  deep: 'deep-voiced and dignified; speaks slowly with authority',
  low: 'low, deep and slightly husky; speaks slowly and calmly',
  'low-cool': 'low and cold, composed and dignified; speaks flatly, holding feelings back',
  '': 'slightly hoarse; speaks slowly and gently',
};

/** The description a starter is designed from: who it is (gender, age) and how it speaks, from its id. */
export function qwen3StarterCaption(starter: Pick<IrodoriStarter, 'id' | 'gender'>): string {
  const [, sex = '', age = 'young', ...rest] = starter.id.split('-');
  const male = sex === 'm' || starter.gender === 'male', child = age === 'child';
  const who = child ? (male ? 'boy' : 'girl') : (male ? 'man' : 'woman');
  return `${(AGE[age] || AGE.young!).replace('{who}', who)} ${MANNER[rest.join('-')] ?? MANNER['']}. A natural, clear voice for a story character.`;
}

export const QWEN3_STARTERS: readonly IrodoriStarter[] = IRODORI_STARTERS.map(starter => ({ ...starter, caption: qwen3StarterCaption(starter) }));

/** The starters no preset stands for yet, by the server voice each is kept as. */
export function missingQwen3Starters(presets: readonly Pick<TtsVoice, 'fishId'>[]): IrodoriStarter[] {
  const held = new Set(presets.map(voice => voice.fishId));
  return QWEN3_STARTERS.filter(starter => !held.has(starter.id));
}
