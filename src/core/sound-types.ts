/** BGM and sound effects: their own data, modules and player, next to TTS. */
export type SoundKind = 'bgm' | 'sfx';
/** How a BGM tag set or a sound-effect word picks an item. 'auto' = tag, then embedding, then JEV. */
/** 'embedding-only' (effects only): every word by the embedding, with the story around it; the glossary is neither read nor taught. */
/** 'jev-only' (effects only): every word asked of JEV with the story around it; likewise no glossary. */
export type SoundMatcher = 'auto' | 'tag' | 'embedding' | 'embedding-only' | 'jev' | 'jev-only' | 'llm';

export interface SoundItem {
  key: string;
  kind: SoundKind;
  name: string;
  tags: string[];
  folder: string;
  /** 상황: when this sound is heard (a kiss, a door in the wind), read by the embedding with the name and tags. */
  note?: string;
  /** 활성화 꺼짐: left out of every pick made for a reply (its music, an effect word). Its own ▶ still plays it. */
  off?: true;
  /**
   * 'url': fetched from a direct audio link. 'asset': stored in the kind's Risu module.
   * 'youtube': a YouTube video (BGM only), played by YouTube's own player, nothing downloaded.
   */
  source: 'url' | 'asset' | 'youtube';
  url?: string;
  /** A YouTube track's audio file, played instead when YouTube cannot play here (the examples have one). */
  fallbackUrl?: string;
  /** Module asset name and the path saveAsset returned. */
  assetName?: string;
  assetPath?: string;
  mime?: string;
  bytes?: number;
}
/** The marks around sound-effect words in a reply: `open`덜컹`close` (e.g. §덜컹§). */
export interface SfxRule { id: string; name: string; open: string; close: string; enabled: boolean }
/** Glossary row: words that all mean one sound effect. */
export interface SfxTerm { id: string; terms: string[]; sfxKey: string; enabled: boolean }

export interface SoundSettings {
  bgmEnabled: boolean;
  sfxEnabled: boolean;
  bgmVolume: number;
  sfxVolume: number;
  /** BGM level while TTS speaks, as a fraction of the normal level. */
  duck: number;
  crossfadeMs: number;
  bgmMatcher: SoundMatcher;
  sfxMatcher: SoundMatcher;
  /**
   * What picks the music: 'tags' the reply's [[bgm:…]] tags (its text when it has
   * none); 'message' always its text; 'both' its text and its tags together. Text
   * goes to JEV or the LLM.
   */
  bgmBasis: 'tags' | 'message' | 'both';
  /** The vocabulary the chat model chooses BGM tags from (three per reply). */
  bgmTags: string[];
  /** Ask the chat model for [[bgm:mood,place,tempo]] before the line where the music should change. */
  bgmPrompt: boolean;
  sfxRules: SfxRule[];
  /** Ask the chat model to mark sound effects with the first rule in use (§word§ by default). */
  sfxCue: boolean;
  /** 효과음 설명 붙이기: the marked word carries what makes the sound (`§티틱|불 타는 소리§`), for picking; the chat shows the word. */
  sfxHint: boolean;
  /** 'reply': a new reply and continuous reading play effects; 'button': only a tap does. */
  sfxAutoPlay: 'reply' | 'button';
  /** Longest effect in seconds (a longer one fades out there); 0 plays it to the end. */
  sfxMaxSec: number;
  /** 앞뒤 문단 수: paragraphs each side of an effect word that go with it to the embedding, JEV or LLM (1 to 3). */
  sfxStorySpan: number;
  /** ▶ goes on before any other module restyles the effect marks (see SOUND_DISPLAY_ORDER). */
  sfxFirst: boolean;
  /** Skip the silence before and after each effect. */
  sfxTrim: boolean;
  /** Level every effect to the same loudness, like TTS's automatic loudness. */
  sfxNormalize: boolean;
  /** BGM cues and effects join the TTS viewer list and continuous reading. */
  listBgm: boolean;
  listSfx: boolean;
  /** The TTS viewer shows its BGM bar (opened from the header ♪). */
  viewerBgm: boolean;
  /** ElevenLabs key, for generating effects (paid). */
  elevenKey: string;
  /**
   * Embedding for matching (the step after JEV in 「자동」). An empty key on
   * OpenRouter uses the JEV key, which is an OpenRouter key too.
   */
  embed: { provider: string; model: string; endpoint: string; key: string };
  /** When JEV/LLM says no listed effect fits (or none exist), generate one with ElevenLabs. */
  sfxAutoCreate: boolean;
  /** Prompt for generated effects; {word} is the sound word in English. */
  sfxPrompt: string;
  /** Generated effect length in seconds; 0 lets ElevenLabs decide. */
  sfxDuration: number;
  /** BGM kept on this device for the next play, in megabytes; 0 keeps nothing there. */
  bgmCacheMb: number;
  /** YouTube BGM plays through YouTube's player (off: only tracks with an audio file play, from that file). */
  youtubeBgm: boolean;
  /** The YouTube player is kept out of sight (YouTube's terms want it seen; the reader's call). */
  youtubeHidden: boolean;
  /** Upper bound for a file stored in a module (megabytes). */
  maxFileMb: number;
}

export interface SoundData {
  version: 4;
  settings: SoundSettings;
  bgm: SoundItem[];
  sfx: SoundItem[];
  glossary: SfxTerm[];
  /** Effect words seen in replies that the glossary does not know yet. */
  unknownTerms: string[];
  folders: { bgm: string[]; sfx: string[] };
}
