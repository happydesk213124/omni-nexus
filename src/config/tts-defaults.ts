import type { TtsSettings } from '../core/tts-types';
import type { LlmSettings } from '../core/types';

/** Status-panel defaults; seeded once into existing settings, then user-owned. */
// § is the effect mark: a line with one is read with the effect taken out (segment.ts),
// so it no longer stops the line. Saves that have it keep it until it is removed by hand.
export const TTS_DEFAULT_EXCLUDES = ['┣', '::', 'DD_', '✨Upcoming'] as const;
/** Read as the words inside: Fish takes [..] (s2) and (..) (s1) as delivery tags. */
/**
 * TTS 작가의 노트 as it starts: a scream tagged [shouting] came out shrill enough to hurt. The user's own from then
 * on (emptied, the tags are as the palette offers them).
 */
export const TTS_DEFAULT_CUE_NOTE = 'Never tag shouting, screaming or yelling: even a scream or an angry line is voiced at normal volume, never shrill.';
export const TTS_DEFAULT_OMITS =['[', ']', '(', ')'] as const;
export const TTS_RATES = [.5, .75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5];
export function ttsLlmDefaults(): LlmSettings {
  return { source: 'aux', provider: 'openai', endpoint: '', model: '', api_key: '',
    service_account_json: '', temperature: .2, max_tokens: 4096, timeout_seconds: 90,
    reasoning_effort: '', vertex_region: 'us-central1', anthropic_version: '2023-06-01' };
}
export const DEFAULT_THOUGHT_ECHO = 'light';
export function ttsDefaults(): TtsSettings {
  return {
    enabled: false, narration: true, narrationVoice: '', autoAssign: true, assignWithChat: true, cueEmoji: false, defaultOnly: false, qwenVoiceMigrated: true, qwenPresetsShown: false, fishImportAsked: {}, defaultVoiceDetails: {}, defaultOverCard: false,inlineTags: true, selector: 'embedding', jevNote: '', cueNote: TTS_DEFAULT_CUE_NOTE,
    clickPlay: true, hoverPlay: false, autoReply: false, continuous: true,
    illustration: false, hideName: false, hideTone: false, hideEmoji: false, passageLine: true, excludeText: TTS_DEFAULT_EXCLUDES.join(', '), excludeSeed: 1, presetSeed: 2, toneAccent: 'off', bareQuote: 'narration', stripBrackets: true, skipSymbolOnly: true, omitCharacters: TTS_DEFAULT_OMITS.join(', '), omitSeed: 1, omitParenText: false, omitRegex: '', controlGutter: false, tone: '', skipChars: 1,
    toast: true, viewer: true, minimized: false, viewerAnchor: null, panel: '', characterFilter: 'all', characterFolder: '*',
    rate: 1, rates: [...TTS_RATES], volume: .95, narrationVolume: null, thoughtEcho: DEFAULT_THOUGHT_ECHO, normalize: true,
    prefetch: 50, concurrency: 5, background: 5, cacheMb: 10,
    fish: { url: 'https://api.fish.audio/v1/tts', key: '', model: 's2.1-pro', via: 'fish', routerKey: '' },
    engine: 'fish', irodori: { version: 'v4', url: 'http://127.0.0.1:8088', key: '', model: 'irodori-tts', voice: '', format: 'mp3', concurrency: 1 },
    gemini: { via: 'studio', key: '', serviceAccountJson: '', location: 'global', model: 'gemini-3.8-flash-tts', voice: '', concurrency: 3, persona: true, assign: 'design', listed: false },
    // v4 is what ElevenLabs recommends now; two at once is the Free plan's limit (a line over it waits there anyway).
    eleven: { key: '', model: 'eleven_v4', voice: '', concurrency: 2, listed: false },
    // The one-click packs' own addresses (oneclick/qwen3-tts, oneclick/voicevox). One line at a time: a local GPU is one.
    qwen3: { url: 'http://127.0.0.1:8089', model: '1.7b', voice: '', concurrency: 1 },
    voicevox: { url: 'http://127.0.0.1:50021', voice: '', concurrency: 1 },
    llm: ttsLlmDefaults(),
    translation: { provider: 'google-free', language: 'ja', narrationLanguage: 'original', url: '', key: '', googleKey: '', deeplKey: '', llm: ttsLlmDefaults() },
    jev: { url: 'https://openrouter.ai/api/alpha/decisions', key: '', model: 'typesafe/jev-1.13', format: 'openrouter' },
  };
}
