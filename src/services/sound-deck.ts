import { soundData, subscribeSound } from '../storage/sound-store';
import { subscribeTts, ttsData } from '../storage/tts-store';

/**
 * Where sound meets the floating viewer's deck (tools/vendor-patches/float-viewer*.js, which cannot import from
 * here: it reads this off `globalThis.__OMNI_SOUND_DECK__`).
 *
 * The deck is one window: the picture, a card, the mini bar and two rows of buttons. 대사 and 음악 are buttons of
 * it only while that sound is on, and their cards and the line being read in the mini bar are painted by the sound
 * side (src/tts-ui/host-viewer.ts) into two slots the deck hands over. With no deck up (플로팅 뷰어 off), the sound
 * side keeps its own window as before.
 */
export interface DeckSlots {
  /** The card's sound slot: 대사 or 음악 is painted here while that card is open. */
  card: SafeElement;
  /** The mini bar's slot: play and the line being read. */
  mini: SafeElement;
  /** Under 설정's own row, and all of 인물's card: painted by src/image-ui/deck-cards.ts. */
  panel?: SafeElement;
  /** Ask the deck to open (or, when open, close) a card. */
  toggle(kind: 'voice' | 'music' | 'quick' | 'cast'): void;
  /** The card's content changed size: the deck reads where it is again. */
  resized(): void;
  /** 설정's style picker is up (true) or down: the card is then a popup as tall as it can be (인물's always is). */
  tall?(on: boolean): void;
}
export type DeckCard = '' | 'voice' | 'music' | 'quick' | 'cast';

let slots: DeckSlots | null = null, open: DeckCard = '', painter = false, cards = false;
const heard = new Set<() => void>();
const tell = (): void => { for (const callback of [...heard]) { try { callback(); } catch { /* one listener never stops the others */ } } };

/** The deck's slots while it is up, else null. */
export const deckSlots = (): DeckSlots | null => slots;
/** The sound card the deck has open. */
export const deckCard = (): DeckCard => open;
/** Told when the deck comes, goes, or opens another card. */
export function onDeck(callback: () => void): () => void { heard.add(callback); return () => { heard.delete(callback); }; }
/** The sound side is up to paint into the deck (it is put up with the chat's TTS host). */
export function deckPainter(on: boolean): void { if (painter !== on) { painter = on; tell(); for (const callback of [...watchers]) callback(); } }

/** The plugin is up to paint 설정's and 인물's cards (src/image-ui/deck-cards.ts). */
export function deckCards(on: boolean): void { if (cards !== on) { cards = on; for (const callback of [...watchers]) callback(); } }

const watchers = new Set<() => void>();
export const soundDeck = {
  /** Which sound buttons the deck has: 대사 while TTS is on, 음악 while BGM is. Neither without the sound side up to paint them. */
  state(): { voice: boolean; music: boolean; cards: boolean } {
    if (!painter) return { voice: false, music: false, cards };
    let voice = false, music = false, tabs = true;
    // 관리 › 창 › 대사 · 음악 탭: off, the deck has neither button.
    try { const settings = ttsData().settings; tabs = settings.viewer !== false; voice = tabs && settings.enabled === true; } catch { /* not read yet */ }
    try { music = tabs && soundData().settings.bgmEnabled === true; } catch { /* not read yet */ }
    return { voice, music, cards };
  },
  /** Told when either sound's settings change (a button may come or go). */
  watch(callback: () => void): () => void {
    watchers.add(callback);
    const stops = [subscribeTts(callback), subscribeSound(callback)];
    return () => { watchers.delete(callback); for (const stop of stops) stop(); };
  },
  /** The deck is up with these slots, or (null) gone. */
  dock(next: DeckSlots | null): void { slots = next; if (!next) open = ''; tell(); },
  /** The card the deck shows now ('' for none). */
  open(kind: DeckCard): void { if (open === kind) return; open = kind; tell(); },
};
