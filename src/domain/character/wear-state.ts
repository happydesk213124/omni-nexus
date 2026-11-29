/**
 * Per-character clothing state that carries across shots in a chat.
 *
 * The tagger only emits a change. Caption + roster keep the resolved English
 * token so NAI does not flip clothed/nude every shot.
 */
import { cleanText, joinTags } from '../../core/util/text.ts';
import type { ShotCharacter } from '../../core/types.ts';

export const WEAR_STATES = [
  'clothed',
  'torn',
  'topless',
  'bottomless',
  'nude',
  'completely',
] as const;

export type WearState = (typeof WEAR_STATES)[number];

const STATE_SET = new Set<string>(WEAR_STATES);

/** Map legacy shot.nude 0..3 onto wear_state. */
export function wearStateFromNudeLevel(level: 0 | 1 | 2 | 3): WearState {
  if (level <= 0) return 'clothed';
  if (level === 1) return 'torn';
  if (level === 2) return 'nude';
  return 'completely';
}

/** Explicit token, or null when omitted (inherit previous). */
export function parseWearState(value: unknown): WearState | null {
  if (value == null || value === '') return null;
  if (typeof value === 'boolean') return value ? 'completely' : 'clothed';
  if (typeof value === 'number' && Number.isFinite(value)) {
    const n = Math.floor(value);
    if (n <= 0) return 'clothed';
    if (n === 1) return 'torn';
    if (n === 2) return 'nude';
    return 'completely';
  }
  const text = cleanText(value, 40).toLowerCase().replace(/_/g, ' ').trim();
  if (!text) return null;
  if (text === 'clothed' || text === 'dressed' || text === 'clothes') return 'clothed';
  if (text === 'off' || text === 'false' || text === '0' || text === 'none') return 'clothed';
  if (text === 'torn clothes' || text === '1') return 'torn';
  if (text === '2') return 'nude';
  if (text === 'completely nude' || text === 'complete' || text === '3' || text === 'on' || text === 'true') {
    return 'completely';
  }
  if (STATE_SET.has(text)) return text as WearState;
  return null;
}

export function resolveWearState(
  shot: { wear_state?: unknown; nude?: unknown } | null | undefined,
  previous: unknown,
): WearState {
  const fromWear = parseWearState(shot?.wear_state);
  if (fromWear) return fromWear;
  if (shot && Object.prototype.hasOwnProperty.call(shot, 'nude') && shot.nude != null && shot.nude !== '') {
    return parseWearState(shot.nude) || 'clothed';
  }
  return parseWearState(previous) || 'clothed';
}

/**
 * Clothes stay unweighted in every state except completely (dropped so the
 * nude state tag is the only clothing signal). Nude keeps the full outfit
 * visible and leans on `2::nsfw::` + anatomy instead of suppressing clothes.
 */
export function wrapWearCatalogTags(text: unknown, state: WearState): string {
  const base = cleanText(text, 4000).replace(/,\s*$/, '');
  if (!base || state === 'completely') return '';
  return base;
}

/**
 * Keep base attire unweighted in every state (dropped when completely); append
 * clothing-state tags + anatomy. torn → plain nipples, pussy (female) showing
 * through the tears, lighter than nude's 2:: emphasis; topless → nipples only;
 * bottomless → penis (male) or pussy (female). nude → `2::nsfw::` + exposure
 * anatomy, clothes kept as-is (partially undressed/draped, or clothed-but-exposed).
 */
export function wearTagsForWearState(
  attire: unknown,
  state: WearState,
  gender: 'f' | 'm' | null = null,
  penisSize: unknown = '',
  /** False: the state adds neither (the tagger writes them when they show). */
  genitals = true,
  /**
   * 구도 (frame.ts): which halves of the body the picture shows. A state's tags follow it: a bared chest is said only
   * with the chest in frame, what is between the legs only with the hips in frame, and a face or a hand alone carries
   * no undress tag at all. Left out, both show, as a shot with no framing always was.
   */
  shows: { upper: boolean; lower: boolean } = { upper: true, lower: true },
  /**
   * The body they have (wearBody). Left out, it is their gender's: a girl breasts and a vulva, a boy a penis. Given,
   * it is what their slots say: a boy with a chest size bares a chest, a girl with a penis size is futanari.
   */
  body: WearBody = { breasts: gender === 'f', vulva: gender === 'f', penis: gender === 'm', futanari: false },
): string {
  const base = wrapWearCatalogTags(attire, state);
  const any = shows.upper || shows.lower;
  const upper = (tag: string): string => shows.upper ? tag : '';
  const lower = (tag: string): string => shows.lower ? tag : '';
  // `futanari` beside the size: a penis tag alone on a girl draws a second person to own it.
  const penis = genitals && body.penis ? joinTags(body.futanari ? 'futanari' : '', cleanText(penisSize, 40) || 'penis') : '';
  const pussy = genitals && body.vulva ? 'pussy' : '';
  const chest = (tag: string): string => body.breasts ? upper(tag) : '';
  if (state === 'clothed' || !any) return base;
  if (state === 'torn') return joinTags(base, '2::torn clothes::', chest('nipples'), lower(pussy));
  if (state === 'topless') return shows.upper ? joinTags(base, '2::topless::', 'nipples') : base;
  if (state === 'bottomless') return shows.lower ? joinTags(base, '2::bottomless::', pussy, penis) : base;
  if (state === 'nude') {
    return joinTags(base, '2::nsfw::', chest('2::nipples::'), lower(pussy ? '2::pussy::' : ''), chest('2::breasts out::'), lower(penis));
  }
  const full = gender === 'm' ? '2.5::completely nude::' : '2::completely nude::';
  return joinTags(base, full, chest('nipples'), lower(pussy), lower(penis));
}

/** Which bared parts a character has to show. */
export interface WearBody { breasts: boolean; vulva: boolean; penis: boolean; futanari: boolean }

/**
 * The body a character's slots give them. With neither slot filled it is their gender's, as it always was: the
 * chest size slot adds a chest to anyone, and the penis size slot a penis to anyone (on a girl in place of a vulva;
 * one who has both says `pussy` in 하체·벗었을 때만).
 */
export function wearBody(gender: 'f' | 'm' | null, hasPenisSize: boolean, hasBreastSize: boolean): WearBody {
  if (gender === 'f') return { breasts: true, vulva: !hasPenisSize, penis: hasPenisSize, futanari: hasPenisSize };
  if (gender === 'm') return { breasts: hasBreastSize, vulva: false, penis: true, futanari: false };
  return { breasts: hasBreastSize, vulva: false, penis: hasPenisSize, futanari: false };
}

export function wearStateNeedsAnatomyAccessories(state: WearState): boolean {
  return state !== 'clothed' && state !== 'torn';
}

type ShotLike = { characters?: ShotCharacter[] | null };

/**
 * Walk shots in order. Omitted wear_state/nude inherits the running state
 * (roster previous, then this message's earlier shots). Bakes `wear_state`
 * onto each shot character for caption + persistence.
 */
export function applyWearContinuityToShots<T extends ShotLike>(
  shots: T[],
  previousForName: (name: string) => unknown,
): Map<string, WearState> {
  const running = new Map<string, WearState>();
  for (const shot of shots || []) {
    const chars = Array.isArray(shot.characters) ? shot.characters : [];
    for (const ch of chars) {
      if (!ch || typeof ch !== 'object') continue;
      const name = cleanText(ch.name, 200);
      if (!name) continue;
      const key = name.toLowerCase();
      const prev = running.get(key) || parseWearState(previousForName(name)) || 'clothed';
      const next = resolveWearState(ch, prev);
      running.set(key, next);
      // Always bake, including clothed. Deleting clothed made caption inherit
      // the stale roster nude/topless and clothes never came back.
      ch.wear_state = next;
    }
  }
  return running;
}

export function formatWearStateForPrompt(value: unknown): string {
  return parseWearState(value) || 'clothed';
}
