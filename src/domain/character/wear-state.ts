/**
 * Per-character clothing state that carries across shots in a chat.
 *
 * The tagger only emits a change. Caption + roster keep the resolved English
 * token so NAI does not flip clothed/nude every shot.
 *
 * A state is two halves, each on, torn, half off or off (`wearOf`). There was a state called `nude` that meant "undressed
 * with the clothes still on", and models took it for naked, the same as `completely`: it is gone. Fully naked is
 * `completely`; clothes on but opened or pulled aside is `half` (both halves), `top_half` or `bottom_half`. A saved
 * or written `nude` is read as `half`.
 */
import { cleanText, joinTags } from '../../core/util/text.ts';
import type { ShotCharacter } from '../../core/types.ts';
import { penisTags } from './looks-fields.ts';

export const HALF_TOP_TAGS = '1.5::partially topless::';
export const HALF_BOTTOM_TAGS = '1.5::partially bottomless::';
export const TORN_TOP = '2::torn top::';
export const TORN_BOTTOM = '2::torn bottom::';
export const halfTopTags = (female: boolean): string => female ? `${HALF_TOP_TAGS}, 2::breasts out::` : HALF_TOP_TAGS;

export type WearHalf = 'on' | 'half' | 'off' | 'torn';
export interface Wear { top: WearHalf; bottom: WearHalf }

const HALVES = {
  clothed: { top: 'on', bottom: 'on' },
  torn: { top: 'torn', bottom: 'torn' },
  top_torn: { top: 'torn', bottom: 'on' },
  bottom_torn: { top: 'on', bottom: 'torn' },
  top_torn_bottom_half: { top: 'torn', bottom: 'half' },
  top_half_bottom_torn: { top: 'half', bottom: 'torn' },
  top_torn_bottomless: { top: 'torn', bottom: 'off' },
  topless_bottom_torn: { top: 'off', bottom: 'torn' },
  top_half: { top: 'half', bottom: 'on' },
  bottom_half: { top: 'on', bottom: 'half' },
  half: { top: 'half', bottom: 'half' },
  topless: { top: 'off', bottom: 'on' },
  bottomless: { top: 'on', bottom: 'off' },
  topless_bottom_half: { top: 'off', bottom: 'half' },
  top_half_bottomless: { top: 'half', bottom: 'off' },
  completely: { top: 'off', bottom: 'off' },
} as const satisfies Record<string, Wear>;

export type WearState = keyof typeof HALVES;
export const WEAR_STATES = Object.keys(HALVES) as WearState[];

export function wearOf(state: WearState): Wear {
  return HALVES[state] || HALVES.clothed;
}

export function wearFrom({ top, bottom }: Wear): WearState {
  return WEAR_STATES.find(key => HALVES[key].top === top && HALVES[key].bottom === bottom) ?? 'clothed';
}

export function isUndressed(half: WearHalf): boolean {
  return half === 'half' || half === 'off';
}

export function isDressed(state: WearState): boolean {
  const { top, bottom } = wearOf(state);
  return !isUndressed(top) && !isUndressed(bottom);
}

/** Map legacy shot.nude 0..3 onto wear_state. */
export function wearStateFromNudeLevel(level: 0 | 1 | 2 | 3): WearState {
  if (level <= 0) return 'clothed';
  if (level === 1) return 'torn';
  if (level === 2) return 'half';
  return 'completely';
}

// The words a model writes for one state. Several may be written together ("topless, bottom_half").
const WORD: Record<string, WearState> = {
  clothed: 'clothed', dressed: 'clothed', clothes: 'clothed', off: 'clothed', false: 'clothed', 0: 'clothed', none: 'clothed',
  torn: 'torn', 'torn clothes': 'torn', 1: 'torn',
  // `nude` was "undressed with the clothes on": both halves half off.
  nude: 'half', 2: 'half', half: 'half', 'half nude': 'half', 'half naked': 'half', 'half undressed': 'half', 'partially undressed': 'half',
  'top half': 'top_half', 'half top': 'top_half', 'upper half': 'top_half',
  'bottom half': 'bottom_half', 'half bottom': 'bottom_half', 'lower half': 'bottom_half',
  topless: 'topless', bottomless: 'bottomless',
  'torn top': 'top_torn', 'torn bottom': 'bottom_torn', 'torn bottoms': 'bottom_torn',
  ...Object.fromEntries(WEAR_STATES.map(state => [state.replace(/_/g, ' '), state])),
  completely: 'completely', 'completely nude': 'completely', complete: 'completely', 3: 'completely', on: 'completely', true: 'completely', naked: 'completely', 'fully nude': 'completely',
};
const RANK: Record<WearHalf, number> = { on: 0, torn: 1, half: 2, off: 3 };
const more = (a: WearHalf, b: WearHalf): WearHalf => RANK[b] > RANK[a] ? b : a;

/** Explicit token, or null when omitted (inherit previous). Words written together are joined half by half. */
export function parseWearState(value: unknown): WearState | null {
  if (value == null || value === '') return null;
  if (typeof value === 'boolean') return value ? 'completely' : 'clothed';
  if (typeof value === 'number' && Number.isFinite(value)) {
    const n = Math.floor(value);
    if (n <= 0) return 'clothed';
    if (n === 1) return 'torn';
    if (n === 2) return 'half';
    return 'completely';
  }
  const words = cleanText(value, 80).toLowerCase().split(/[,+/&;|]/).map(word => word.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (!words.length) return null;
  let top: WearHalf = 'on', bottom: WearHalf = 'on', known = false;
  for (const word of words) {
    const state = WORD[word];
    if (!state || !Object.hasOwn(HALVES, state)) continue;
    known = true;
    const halves = HALVES[state];
    top = more(top, halves.top); bottom = more(bottom, halves.bottom);
  }
  return known ? wearFrom({ top, bottom }) : null;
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
 * Clothes as written in every state except completely (dropped so the state tag is the only clothing signal).
 * Which of them a state with one half off still wears is the caption's to say (frame.ts `wornLess`).
 */
export function wrapWearCatalogTags(text: unknown, state: WearState): string {
  const base = cleanText(text, 4000).replace(/,\s*$/, '');
  if (!base || state === 'completely') return '';
  return base;
}

/**
 * The clothes, then what the state says of each half the picture shows.
 *
 * - off: `2::topless::` / `2::bottomless::` and what is bared there; both off is `completely nude` alone.
 * - half off: the clothes stay, with a weighted partial tag for each visible half so they are drawn opened or
 *   pulled aside and not gone, and what shows through. Any half half off also carries `2::nsfw::`.
 * - torn: `2::torn top:: / 2::torn bottom::`, and what shows through the tears.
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
   * A half shown only in spots (세부 부위) says less: `nipples` false for an armpit or a belly, `genitals` false for
   * thighs or an ass, `anus` true for a close-up of it.
   */
  shows: { upper: boolean; lower: boolean; upperCrop?: boolean; bottomOff?: boolean; bottomHalf?: boolean; male?: boolean; female?: boolean; nipples?: boolean; genitals?: boolean; anus?: boolean } = { upper: true, lower: true },
  /**
   * The body they have (wearBody). Left out, it is their gender's: a girl breasts and a vulva, a boy a penis. Given,
   * it is what their slots say: a boy with a chest size bares a chest, a girl with a penis size is futanari.
   */
  body: WearBody = { breasts: gender === 'f', vulva: gender === 'f', penis: gender === 'm', futanari: false },
): string {
  const base = wrapWearCatalogTags(attire, state);
  const wear = wearOf(state);
  const half = shows.bottomHalf ?? shows.lower, off = shows.bottomOff ?? shows.lower;
  const visible = shows.lower || shows.male || shows.female;
  if (state === 'clothed' || !(shows.upper || visible || (wear.bottom === 'half' && half) || (wear.bottom === 'off' && off))) return base;
  // `futanari` beside the size: a penis tag alone on a girl draws a second person to own it.
  // Upper keeps male state cues only. Explicit action tags are handled separately by actsInView.
  const between = shows.lower && (shows.upperCrop ? gender === 'm' : shows.genitals !== false);
  const penis = genitals && (shows.male ?? between) && body.penis ? joinTags(body.futanari ? 'futanari' : '', penisTags(penisSize) || 'penis') : '';
  const pussy = genitals && (shows.female ?? between) && body.vulva ? 'pussy' : '';
  const anus = genitals && shows.anus === true ? 'anus' : '';
  const nipples = shows.nipples !== false;
  const chest = (tag: string): string => body.breasts && nipples ? tag : '';
  if (state === 'completely') {
    const full = gender === 'm' ? '2.5::completely nude::' : '2::completely nude::';
    return joinTags(base, full, shows.upper ? chest('nipples') : '', visible ? pussy : '', visible ? penis : '', shows.lower ? anus : '');
  }
  const top = !shows.upper || wear.top === 'on' ? ''
    : wear.top === 'torn' ? joinTags(TORN_TOP, chest('nipples'))
    : wear.top === 'off' ? joinTags('2::topless::', nipples ? 'nipples' : '')
      : joinTags(halfTopTags(gender === 'f' && nipples), chest('2::nipples::'));
  const bottom = wear.bottom === 'on' ? ''
    : wear.bottom === 'torn' ? (shows.lower ? joinTags(TORN_BOTTOM, pussy) : '')
    : wear.bottom === 'off' ? joinTags(off ? '2::bottomless::' : '', pussy, penis, anus)
      : joinTags(half ? HALF_BOTTOM_TAGS : '', pussy ? '2::pussy::' : '', penis, anus);
  const exposed = (wear.top === 'half' && shows.upper) || (wear.bottom === 'half' && !!bottom);
  return joinTags(base, exposed ? '2::nsfw::' : '', top, bottom);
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
  return !isDressed(state);
}

/**
 * What the tagger is told of the states. The prompts shipped a list with `nude` in it; a prompt still carrying that
 * line word for word has it replaced, and one a user rewrote gets this after it (`upgradeWearRule`).
 */
const WEAR_CHOICES = 'clothed; top_half/bottom_half/half (opened or pulled aside); top_torn/bottom_torn/torn (ripped); topless/bottomless/completely (off). Each trio means top/bottom/both. Combine different states, e.g. "top_torn, bottom_half". Keep clothing tags. Use completely for naked, never nude.';
const PREVIOUS_TAGGER = '- wear_state: only on change from reference or earlier shots. ' + WEAR_CHOICES;
export const PREVIOUS_COMIC_WEAR_RULE = '- wear_state: only on change from previous state or earlier cuts. ' + WEAR_CHOICES;
const WEAR_DETAILS = 'Top / bottom / both: opened or pulled aside = top_half / bottom_half / half; ripped = top_torn / bottom_torn / torn; removed = topless / bottomless / completely. Example: shirt rips → "top_torn"; then skirt pulled aside → "top_torn, bottom_half"; fully dressed again → "clothed". Keep clothing tags. Use completely for naked, never nude.';
const LAST_STEPS = ' Write the full resulting state on that character in the FIRST shot or cut where clothes change, even in close-up. Otherwise omit wear_state and carry it across shots, cuts and pages. ' + WEAR_DETAILS;
const LAST_TAGGER = '- wear_state: only on change. Start from the reference for each character.' + LAST_STEPS;
export const LAST_COMIC_WEAR_RULE = '- wear_state: only on change. Start from the incoming state for each character.' + LAST_STEPS;
export const WEAR_RULE_224 = '- wear_state: Same scene: inherit the previous state. New scene/time skip: infer appropriate attire; set "clothed" when naturally redressed. Write the full state in the FIRST shot or cut showing a change, even in close-up. Otherwise omit wear_state. ' + WEAR_DETAILS;
const WEAR_STEPS = 'Same scene: inherit unless changed. New scene/time skip: explicitly set wear_state="clothed" for each character at first appearance, even if redressing is unstated, unless current context indicates otherwise. Write the full state in the FIRST shot or cut of the new scene or any clothing change, even in close-up. Otherwise omit wear_state. ' + WEAR_DETAILS;
export const WEAR_RULE_TAGGER = '- wear_state: ' + WEAR_STEPS;
export const WEAR_RULE_COMIC = WEAR_RULE_TAGGER;
const PRIOR_TAGGER = '- wear_state: emit only when it changes from the reference or earlier shots. Each half of the body is dressed, half off (clothes still on but opened or pulled aside so the body shows) or off: clothed, top_half, bottom_half, half (both halves half off), topless (top off), bottomless (bottom off), completely (everything off, naked). Halves that differ are written together: "topless, bottom_half". torn is torn clothes. There is no nude: naked is completely, exposed with clothes on is half / top_half / bottom_half. Keep attire tags: generation appends state.';
const PRIOR_COMIC = '- wear_state = clothed/torn/top_half/bottom_half/half/topless/bottomless/completely (half = clothes on but opened or pulled aside; completely = naked; no nude; "topless, bottom_half" when the halves differ); only on change from previous state or earlier entries for that person.';
const OLD_RULE_TAGGER = '- wear_state: emit only when it changes from the reference or earlier shots: clothed, torn, topless, bottomless, nude, completely. topless exposes nipples; bottomless exposes penis/pussy by gender; nude is partial undress/draping or exposed nipples/genitals; completely is fully undressed with nothing worn. Keep attire tags: generation appends state. Legacy nude 0–3 applies only without wear_state.';
const OLD_RULE_COMIC = '- wear_state = clothed/torn/topless/bottomless/nude/completely; only on change from previous state or earlier entries for that person.';

/** A tagger or comic prompt with the states as they now are. */
export function upgradeWearRule(prompt: unknown, kind: 'tagger' | 'comic'): string {
  const text = String(prompt ?? '');
  const [old, rule] = kind === 'tagger' ? [OLD_RULE_TAGGER, WEAR_RULE_TAGGER] : [OLD_RULE_COMIC, WEAR_RULE_COMIC];
  if (text.includes(WEAR_RULE_224)) return text.replace(WEAR_RULE_224, () => rule);
  const last = kind === 'tagger' ? LAST_TAGGER : LAST_COMIC_WEAR_RULE;
  if (text.includes(last)) return text.replace(last, () => rule);
  const previous = kind === 'tagger' ? PREVIOUS_TAGGER : PREVIOUS_COMIC_WEAR_RULE;
  if (text.includes(previous)) return text.replace(previous, () => rule);
  const prior = kind === 'tagger' ? PRIOR_TAGGER : PRIOR_COMIC;
  if (text.includes(prior)) return text.replace(prior, () => rule);
  if (text.includes(old)) return text.replace(old, () => rule);
  if (!text.trim() || text.includes(rule)) return text;
  return `${text.trimEnd()}\n${rule}`;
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
