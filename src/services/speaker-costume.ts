import type { TtsCharacter } from '../core/tts-types';
import { NUDE_COSTUME } from '../domain/emotion/emotions';
import { emotionData } from '../storage/emotion-store';
import { nudeAllowedFor } from './costume-names';

export function speakerCostume(person: TtsCharacter | null, botId: string | undefined, costume?: number): number {
  const settings = emotionData().settings;
  if ((settings.nudeAll || (settings.nude && costume === NUDE_COSTUME)) && person && botId && nudeAllowedFor(botId, person.id)) return NUDE_COSTUME;
  return costume && costume !== NUDE_COSTUME && settings.costumes ? costume : 0;
}
