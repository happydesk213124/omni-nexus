import type { TtsData, TtsVoice } from '../../core/tts-types';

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
export const PRESET = new Map(QWEN3_PRESETS.map(row => [row.id, row]));
export const QWEN3_KEY_PREFIX = 'qwen3:';

// Keep old keys resolvable for cards in unloaded chats. Custom edits remain visible.
export function isStockQwenVoice(v: TtsVoice): boolean {
  const preset = PRESET.get(v.fishId);
  return !!preset && v.key === QWEN3_KEY_PREFIX + preset.id && v.name === preset.id.replace(/_/g, ' ')
    && v.gender === preset.gender && !v.folder && !v.caption && !v.off
    && v.tags.join(',') === preset.tags.join(',') && (!v.languages?.length || v.languages.join(',') === preset.language);
}

export function visibleQwenVoices(data: TtsData): TtsVoice[] {
  const voices = data.qwen3Voices ?? [];
  return data.settings.qwenPresetsShown ? voices : voices.filter(v => !isStockQwenVoice(v));
}
