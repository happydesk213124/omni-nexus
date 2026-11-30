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
  /** Ask the deck to open (or, when open, close) a sound card. */
  toggle(kind: 'voice' | 'music'): void;
  /** The card's content changed size: the deck reads where it is again. */
  resized(): void;
}
export type DeckCard = '' | 'voice' | 'music';

let slots: DeckSlots | null = null, open: DeckCard = '', painter = false;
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

const watchers = new Set<() => void>();
export const soundDeck = {
  /** Which sound buttons the deck has: 대사 while TTS is on, 음악 while BGM is. Neither without the sound side up to paint them. */
  state(): { voice: boolean; music: boolean } {
    if (!painter) return { voice: false, music: false };
    let voice = false, music = false;
    try { voice = ttsData().settings.enabled === true; } catch { /* not read yet */ }
    try { music = soundData().settings.bgmEnabled === true; } catch { /* not read yet */ }
    return { voice, music };
  },
  /** Told when either sound's settings change (a button may come or go). */
  watch(callback: () => void): () => void {
    watchers.add(callback);
    const stops = [subscribeTts(callback), subscribeSound(callback)];
    return () => { watchers.delete(callback); for (const stop of stops) stop(); };
  },
  /** The deck is up with these slots, or (null) gone. */
  dock(next: DeckSlots | null): void { slots = next; if (!next) open = ''; tell(); },
  /** The sound card the deck shows now ('' for none or for a card that is not sound's). */
  open(kind: DeckCard): void { if (open === kind) return; open = kind; tell(); },
};
