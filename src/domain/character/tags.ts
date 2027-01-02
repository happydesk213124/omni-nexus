import { garmentDetails, layerFilter, layers, outerCue } from './underwear';
/**
 * Tag classification: body vs clothes+jewelry vs weapons/props, plus person-count
 * tags for a shot's cast.
 *
 * Hint tables are substring matches. Order: weapon/prop → jewelry → clothing →
 * identity, so "holding umbrella" never lands in attire and earrings stay with
 * clothes (not the weapons tab).
 */
import { dressView, faceTagsInFrame, footwearFilter, frameShowsBuild, isUpperCrop, lookInFrame, resolveView, showsSpot, showsWhole, shoeKeys, slotInFrame, torsoCropTags, withoutBodySpots, wornInFrame, wornLess, type FramePart } from './frame.ts';
import { frameEdit, editedView, type FrameOptions } from './frame-settings';
import { actsInView } from './act-tags.ts';
import { BODY_FIELD_PART, breastTags, normalizeBreastSize, withoutBreastSizeTags, type BodyLookField } from './body-fields.ts';

const IDENTITY_SLOTS = ['face', 'breast_size', 'upper_body', 'lower_body'] as const;
const SHOWN_SLOTS = [...IDENTITY_SLOTS, 'hands', 'shoes'] as const;
import { hasUnderageLook, isUnderageAge, underageRules, withoutExposureTags, type UnderageRules } from './underage.ts';
import clothingHints from '../../config/clothing-hints.json';
import jewelryHints from '../../config/jewelry-hints.json';
import weaponHints from '../../config/weapon-hints.json';
import type { CardSettings, PersonTagMode, ShotCharacter } from '../../core/types.ts';
import { cleanText, joinTags, normalizeAlias, splitTagTokens, toInt } from '../../core/util/text.ts';
import type { CharacterInput } from './identity.ts';
import { normalizeGender } from './identity.ts';
import { applyInteractionKeys } from '../nai/action-tags.ts';
import { resolveCharacter } from './roster.ts';
import { addsToBase, ensureCostumes, expandShotField, resolveCostumeWear } from './costume.ts';import {
  cleanLookSlot,
  formatAgeCaption,
  formatHeightCaption,
  lookSlotMissingFromAppearance,
  normalizeEyeColorSlot,
  normalizeHairColorSlot,
  normalizePenisSize,
  penisTags,
} from './looks-fields.ts';
import {
  halfTopTags,
  TORN_TOP,
  isUndressed,
  resolveWearState,
  wearBody,
  wearOf,
  wearStateFromNudeLevel,
  wearStateNeedsAnatomyAccessories,
  wearTagsForWearState,
} from './wear-state.ts';

export { normalizeGender } from './identity.ts';
export {
  ensureCostumes,
  formatCostumeCatalog,
  mergeCostumeLists,
  normalizeCostume,
  promoteCostumeToDefault,
  resolveCostumeIndex,
  resolveCostumeWear,
  syncActiveCostumeFromWear,
  applyCostumeContinuityToShots,
  applyCreatedCostumesToShots,
  collectCostumePairs,
  createdCostumeWearByName,
} from './costume.ts';
export {
  applyWearContinuityToShots,
  formatWearStateForPrompt,
  parseWearState,
  resolveWearState,
  wearTagsForWearState,
  wrapWearCatalogTags,
} from './wear-state.ts';
export type { WearState } from './wear-state.ts';

const CLOTHING_HINTS: readonly string[] = clothingHints;
/** Permanent worn jewelry / glasses / earbuds — stored in attire with clothes. */
const JEWELRY_HINTS: readonly string[] = jewelryHints;
/** Weapons, bags, held props, ID gear — stored in accessories (무기·기타). */
const WEAPON_HINTS: readonly string[] = weaponHints;

const PERSON_TAG_MODES: readonly PersonTagMode[] = ['off', 'girls', 'people', 'gender'];
/** Exact comma-tokens only — never substring (girlyboy ≠ girl). */
const FEMALE_EXACT = new Set(['girl', 'woman', 'female']);
const MALE_EXACT = new Set(['boy', 'man', 'male']);
const PERSON_COUNT_TAG_RE = /^\d+\+?(?:girls?|boys?|people|person)$/i;
/** Bare person-count tokens (not `solo` — that is a normal scene tag too). */
const PERSON_BARE_RE = /^(?:1girl|1boy)$/i;
const PERSON_WORD = '(?:\\d+\\+?(?:girls?|boys?|people|person)|1girl|1boy|solo)';
/**
 * A whole NAI emphasis group whose inner tags are only person-count / solo
 * (e.g. `3::1girl, 1boy::`, `3::1boy, solo::`). `splitTagTokens` always keeps
 * such a group as one token, so this only needs to match the full token.
 */
const PERSON_EMPHASIS_GROUP_RE = new RegExp(
  `^-?\\d+(?:\\.\\d+)?::\\s*${PERSON_WORD}(?:\\s*,\\s*${PERSON_WORD})*\\s*::$`,
  'i',
);

const isPersonTagMode = (value: string): value is PersonTagMode =>
  (PERSON_TAG_MODES as readonly string[]).includes(value);

const hintMatch = (low: string, hints: readonly string[]): boolean =>
  hints.some((hint) => {
    // Short hints use token boundaries so "hat" does not match inside "chat".
    if (hint.length <= 3) {
      const escaped = hint.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:[^a-z0-9]|$)`, 'i').test(low);
    }
    return low.includes(hint);
  });

/** True for weapons, bags, held props, ID gear (accessories / 무기·기타 tab). */
export function isWeaponPropTag(tag: unknown): boolean {
  const low = cleanText(tag).toLowerCase();
  if (!low) return false;
  return hintMatch(low, WEAPON_HINTS);
}

/** True for permanent jewelry / glasses / earbuds (lives in attire with clothes). */
export function isJewelryTag(tag: unknown): boolean {
  const low = cleanText(tag).toLowerCase();
  if (!low) return false;
  if (isWeaponPropTag(low)) return false;
  return hintMatch(low, JEWELRY_HINTS);
}

/** Jewelry or weapon/prop — anything that is not body identity or clothing fabric. */
export function isAccessoryTag(tag: unknown): boolean {
  return isWeaponPropTag(tag) || isJewelryTag(tag);
}

/** True for worn clothing; jewelry and weapons win the tie. */
export function isClothingTag(tag: unknown): boolean {
  const low = cleanText(tag).toLowerCase();
  if (!low) return false;
  if (isAccessoryTag(low)) return false;
  return hintMatch(low, CLOTHING_HINTS);
}

/** Split tags → [identity, attire(clothes+jewelry), accessories(weapons/props)]. */
export function splitLookTags(tags: unknown): [string, string, string] {
  const identity: string[] = [];
  const attire: string[] = [];
  const accessories: string[] = [];
  for (const token of cleanText(tags).split(',')) {
    const t = token.trim();
    if (!t) continue;
    if (isWeaponPropTag(t)) accessories.push(t);
    else if (isJewelryTag(t) || isClothingTag(t)) attire.push(t);
    else identity.push(t);
  }
  return [joinTags(...identity), joinTags(...attire), joinTags(...accessories)];
}

export interface TaggedLookBuckets {
  appearance?: unknown;
  attire?: unknown;
  bottoms?: unknown;
  accessories?: unknown;
}

/**
 * Enforce look buckets at the LLM boundary. User-edited roster fields bypass
 * this helper; only tagger/new-character payloads need defensive sorting.
 */
export function normalizeTaggedLookBuckets(input: TaggedLookBuckets, fallback?: TaggedLookBuckets): {
  appearance: string;
  attire: string;
  bottoms: string;
  accessories: string;
} {
  const [identity, misplacedAttire, misplacedAccessories] = splitLookTags(input.appearance);
  const primary = {
    appearance: identity,
    attire: joinTags(misplacedAttire, input.attire),
    bottoms: cleanText(input.bottoms || '', 4000),
    accessories: joinTags(misplacedAccessories, input.accessories),
  };
  if (!fallback || characterHasAppearance(primary)) return primary;
  const secondary = normalizeTaggedLookBuckets(fallback);
  return {
    appearance: joinTags(primary.appearance, secondary.appearance),
    attire: joinTags(primary.attire, secondary.attire),
    bottoms: joinTags(primary.bottoms, secondary.bottoms),
    accessories: joinTags(primary.accessories, secondary.accessories),
  };
}

/** Jewelry tokens only (for nude captions that keep earrings etc.). */
export function jewelryFromAttire(attire: unknown): string {
  const jewelry: string[] = [];
  for (const token of cleanText(attire).split(',')) {
    const t = token.trim();
    if (t && isJewelryTag(t)) jewelry.push(t);
  }
  return joinTags(...jewelry);
}

/** Shot/roster flag: true / "true" / "on" / 1 / "1" (case-insensitive). */
export function flagOn(value: unknown): boolean {
  if (value === true || value === 1) return true;
  const text = cleanText(value, 20).toLowerCase();
  return text === 'true' || text === 'on' || text === '1';
}

/**
 * Nude caption level for a shot character.
 * 0 off · 1 torn · 2 nude · 3 completely nude.
 * Legacy `on`/`true` map to 3 (old “fully nude” intent). Bare `1` is torn
 * under the new scale (prefer `"on"` / `"nude"` / `"completely"` in prompts).
 */
export type NudeLevel = 0 | 1 | 2 | 3;

export function parseNudeLevel(value: unknown): NudeLevel {
  if (value == null || value === false) return 0;
  if (value === true) return 3;
  if (typeof value === 'number' && Number.isFinite(value)) {
    const n = Math.floor(value);
    if (n <= 0) return 0;
    if (n === 1) return 1;
    if (n === 2) return 2;
    return 3;
  }
  const text = cleanText(value, 40).toLowerCase().replace(/_/g, ' ').trim();
  if (!text || text === 'off' || text === 'false' || text === '0' || text === 'none') return 0;
  if (text === '1' || text === 'torn' || text === 'torn clothes') return 1;
  if (text === '2' || text === 'nude') return 2;
  if (
    text === '3'
    || text === 'on'
    || text === 'true'
    || text === 'completely'
    || text === 'completely nude'
    || text === 'complete'
  ) {
    return 3;
  }
  return 0;
}

/**
 * Wear tags for a nude level — always keeps base attire; appends weighted state
 * + gendered anatomy (f: nipples,pussy · m: penis · unknown: state only).
 */
export function wearTagsForNudeLevel(
  attire: unknown,
  level: NudeLevel,
  gender: 'f' | 'm' | null = null,
): string {
  return wearTagsForWearState(attire, wearStateFromNudeLevel(level), gender);
}

/** Substrings that mark accessories anatomy tags pulled in during nude (case-insensitive). */
const NUDE_ANATOMY_ACCESSORY_NEEDLES = ['penis', 'nipples', 'pussy'] as const;

/** True when an accessories token mentions nude anatomy (any case / weighted). */
export function isNudeAnatomyAccessoryTag(tag: unknown): boolean {
  const low = cleanText(tag).toLowerCase();
  if (!low) return false;
  return NUDE_ANATOMY_ACCESSORY_NEEDLES.some((n) => low.includes(n));
}

/**
 * Accessories tokens that contain penis/nipples/pussy — used when nude so they
 * remain independent of the props selected for this shot.
 */
export function nudeAnatomyTagsFromAccessories(accessories: unknown): string {
  const out: string[] = [];
  for (const token of cleanText(accessories, 4000).split(',')) {
    const t = token.trim();
    if (t && isNudeAnatomyAccessoryTag(t)) out.push(t);
  }
  return joinTags(...out);
}

/** `splitLookTags` without the accessories bucket. */
export function splitIdentityAndAttire(tags: unknown): [string, string] {
  const [identity, attire] = splitLookTags(tags);
  return [identity, attire];
}

/** Split look strings into exact lowercase tag tokens (strips `n::tag::` weights). */
export function exactTagTokens(...parts: unknown[]): string[] {
  const out: string[] = [];
  for (const part of parts) {
    if (part == null) continue;
    for (const raw of cleanText(part).split(',')) {
      let t = raw.trim().toLowerCase();
      if (!t) continue;
      const weighted = t.match(/^\d+(?:\.\d+)?::(.+)::$/);
      if (weighted) t = weighted[1]!.trim().toLowerCase();
      // Underscore form of the same exact word only (girl ↔ girl, not girly_boy).
      t = t.replace(/_/g, ' ').trim();
      if (t) out.push(t);
    }
  }
  return out;
}

/** Exact gender markers we manage on the appearance field (not `pretty girl`). */
const GENDER_APPEARANCE_TOKENS = new Set(['girl', '1girl', 'boy', '1boy', 'other']);

function normalizeAppearanceAtomic(tag: string): string {
  return tag.trim().toLowerCase().replace(/_/g, ' ').trim();
}

function genderAppearancePresence(gender: 'girl' | 'boy' | 'other'): Set<string> {
  if (gender === 'girl') return new Set(['girl', '1girl']);
  if (gender === 'boy') return new Set(['boy', '1boy']);
  return new Set(['other']);
}

function appearanceTokenHasGenderMark(token: string, marks: Set<string>): boolean {
  const m = token.match(/^(-?\d+(?:\.\d+)?)::(.+)::$/i);
  if (m) {
    return m[2]!
      .split(',')
      .map((s) => normalizeAppearanceAtomic(s))
      .some((k) => marks.has(k));
  }
  return marks.has(normalizeAppearanceAtomic(token));
}

/** Drop managed gender atomics; keep other tags (including inside weight groups). */
function stripManagedGenderFromAppearanceToken(token: string, keep: Set<string>): string | null {
  const m = token.match(/^(-?\d+(?:\.\d+)?)::(.+)::$/i);
  if (m) {
    const next = m[2]!
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .filter((inner) => {
        const key = normalizeAppearanceAtomic(inner);
        if (keep.has(key)) return true;
        return !GENDER_APPEARANCE_TOKENS.has(key);
      });
    if (!next.length) return null;
    return `${m[1]}::${next.join(', ')}::`;
  }
  const key = normalizeAppearanceAtomic(token);
  if (keep.has(key)) return token.trim();
  if (GENDER_APPEARANCE_TOKENS.has(key)) return null;
  return token.trim();
}

/**
 * Keep roster appearance's leading gender tag aligned with explicit `gender`.
 *
 * - gender empty/미정 → appearance unchanged
 * - girl → ensure exact `girl` or `1girl` (insert `girl` at front if neither)
 * - boy → `boy` / `1boy` (insert `boy`); other → `other`
 * - `pretty girl` is NOT `girl`. Weight groups are scanned for exact inners.
 * - Opposite gender markers are removed when syncing.
 */
export function syncGenderIntoAppearance(appearance: unknown, genderRaw: unknown): string {
  const gender = normalizeGender(genderRaw);
  const text = cleanText(appearance, 4000);
  if (!gender) return text;
  const keep = genderAppearancePresence(gender);
  const tokens = splitTagTokens(text);
  let hasPresence = false;
  for (const token of tokens) {
    if (appearanceTokenHasGenderMark(token, keep)) {
      hasPresence = true;
      break;
    }
  }
  const kept: string[] = [];
  for (const token of tokens) {
    const next = stripManagedGenderFromAppearanceToken(token, keep);
    if (next) kept.push(next);
  }
  if (!hasPresence) kept.unshift(gender);
  return kept.join(', ');
}

/**
 * Guess sex from exact tokens only: girl|woman|female vs boy|man|male,
 * plus count tags `1girl` / `2boys` (not substrings like girlyboy).
 */
export function classifyGenderFromTags(...parts: unknown[]): 'f' | 'm' | null {
  const tokens = exactTagTokens(...parts);
  if (!tokens.length) return null;
  let female = 0;
  let male = 0;
  for (const t of tokens) {
    if (FEMALE_EXACT.has(t) || /^\d+\+?girls?$/.test(t)) female += 1;
    if (MALE_EXACT.has(t) || /^\d+\+?boys?$/.test(t)) male += 1;
  }
  if (female > male) return 'f';
  if (male > female) return 'm';
  return null;
}

/**
 * Explicit roster/shot `gender` wins; else exact tag tokens on looks.
 * Shot `sex` is caption content (acts), not an explicit gender field — only
 * mined as tags. `stored` is the roster row when resolving a shot character.
 */
export function resolveCharacterGender(
  char: {
    gender?: unknown;
    sex?: unknown;
    appearance?: unknown;
    attire?: unknown;
    accessories?: unknown;
    label?: unknown;
    age?: unknown;
    body?: unknown;
    prompt?: unknown;
  } | null | undefined,
  stored?: {
    gender?: unknown;
    sex?: unknown;
    appearance?: unknown;
    attire?: unknown;
    accessories?: unknown;
  } | null,
): 'f' | 'm' | null {
  // Do not read shot.sex as explicit gender — tagger puts act tags there.
  const explicit = normalizeGender(char?.gender ?? stored?.gender ?? stored?.sex);
  if (explicit === 'girl') return 'f';
  if (explicit === 'boy') return 'm';
  if (explicit === 'other') return null;
  return classifyGenderFromTags(
    stored?.appearance,
    stored?.attire,
    stored?.accessories,
    char?.appearance,
    char?.attire,
    char?.accessories,
    char?.label,
    char?.age,
    char?.body,
    char?.prompt,
    char?.sex,
  );
}

/** Danbooru count tag for `n` of one kind: `1girl` / `3girls` / `6+girls`. */
export function formatCountTag(n: number, one: string, many: string, manyPlus: string): string {
  if (n <= 0) return '';
  if (n === 1) return one;
  if (n <= 5) return `${n}${many}`;
  return manyPlus;
}

/** Combined girl/boy count tags for a mixed cast. */
export function formatPersonCountTags(female: number, male: number): string {
  const parts: string[] = [];
  const girl = formatCountTag(female, '1girl', 'girls', '6+girls');
  const boy = formatCountTag(male, '1boy', 'boys', '6+boys');
  if (girl) parts.push(girl);
  if (boy) parts.push(boy);
  return parts.join(', ');
}

/** Drops `1girl` / `2boys` / `6+people` and NAI-weighted person-count blocks. */
export function stripPersonCountTags(tags: unknown): string {
  const text = cleanText(tags);
  if (!text) return '';
  const kept: string[] = [];
  for (const token of splitTagTokens(text)) {
    const t = token.trim();
    if (!t) continue;
    if (PERSON_COUNT_TAG_RE.test(t)) continue;
    if (PERSON_BARE_RE.test(t)) continue;
    if (PERSON_EMPHASIS_GROUP_RE.test(t)) continue;
    kept.push(t);
  }
  return joinTags(...kept);
}

/** Per-character captions may only say `girl`/`boy`, never a count. */
export function normalizeCharacterCaptionTags(tags: unknown): string {
  const kept: string[] = [];
  const seen = new Set<string>();
  for (const token of splitTagTokens(tags)) {
    let t = token.trim();
    if (!t) continue;
    if (PERSON_COUNT_TAG_RE.test(t)) {
      const low = t.toLowerCase();
      if (low.includes('girl')) t = 'girl';
      else if (low.includes('boy')) t = 'boy';
      else continue;
    }
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(t);
  }
  return joinTags(...kept);
}

/**
 * Clamp card.person_tag_weight to 0–5. Missing/NaN → 3 (shipped default).
 * Kept here so generation can wrap without importing schema.
 */
export function normalizePersonTagWeight(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 3;
  return Math.max(0, Math.min(5, Math.round(n)));
}

/** Only weights above 1 need an emphasis wrapper. */
export function emphasizePersonTags(tags: unknown, weight: unknown = 3): string {
  const text = cleanText(tags, 200);
  if (!text) return '';
  const w = normalizePersonTagWeight(weight);
  if (w <= 1) return text;
  return `${w}::${text}::`;
}

/** Accepts every legacy spelling of the person-tag setting, including the old boolean. */
export function normalizePersonTagMode(value: unknown, legacyAuto: unknown = null): PersonTagMode {
  let raw = value;
  if (raw == null && legacyAuto != null) raw = legacyAuto;
  if (raw === false) return 'off';
  if (raw === true) return 'gender';
  const text = cleanText(raw, 40).toLowerCase();
  if (['', 'auto', 'mixed', 'true', '1', 'on'].includes(text)) return 'gender';
  if (['off', 'none', 'false', '0', 'disable', 'disabled'].includes(text)) return 'off';
  if (['girl', 'all_girls', 'girls_only'].includes(text)) return 'girls';
  if (['person', 'persons'].includes(text)) return 'people';
  if (isPersonTagMode(text)) return text;
  return 'gender';
}

/** Truthy forms for card.person_tag_solo. */
export function personTagSoloOn(value: unknown): boolean {
  return value === true || value === 'true' || value === 1 || value === '1' || value === 'on';
}

/**
 * When the shot has no characters, append `no humans` at the end of the NAI
 * positive. Independent of person_tag_mode (안 넣기). Already present → no dup.
 */
export function appendNoHumansWhenNoCast(
  main: unknown,
  charCount: number,
  enabled: unknown,
): string {
  const text = cleanText(main);
  if (!flagOn(enabled) || !Number.isFinite(charCount) || charCount > 0) return text;
  // Background-cut bases already carry `2::no humans::`. That weighted group is
  // a different token than the bare tag, so check unwrapped before appending.
  if (exactTagTokens(text).includes('no humans')) return text;
  return joinTags(text, 'no humans');
}

/**
 * Person-count tags for one shot's cast, using roster looks to guess each sex.
 * When `soloWhenOne` is on and the cast is exactly one character, returns `solo`
 * instead of `1girl`/`1boy` — including when mode is `off` (안 넣기 still allows solo).
 */
export function personCountTagsForShot(
  chars: ShotCharacter[] | null | undefined,
  roster: CharacterInput[] | null | undefined,
  mode: unknown = 'gender',
  legacyAuto: unknown = null,
  soloWhenOne: unknown = false,
): string {
  const cast = (chars || []).slice(0, 6);
  const n = cast.length;
  if (n <= 0) return '';
  // Solo wins over mode=off: one char → `solo` at the front (then emphasized by caller).
  if (personTagSoloOn(soloWhenOne) && n === 1) return 'solo';
  const modeKey = normalizePersonTagMode(mode, legacyAuto);
  if (modeKey === 'off') return '';
  if (modeKey === 'girls') return formatCountTag(n, '1girl', 'girls', '6+girls');
  if (modeKey === 'people') return formatCountTag(n, '1person', 'people', '6+people');
  let female = 0;
  let male = 0;
  let unknown = 0;
  for (const char of cast) {
    const name = cleanText(char.name, 200);
    const found = name ? resolveCharacter(name, roster) : null;
    // Counted as the costume they wear in this shot: a transformation can change who is a girl or a boy.
    const worn = found ? resolveCostumeWear(found, (char as { costume?: unknown }).costume, found.active_costume).gender : '';
    const stored = found && worn ? { ...found, gender: worn } : found;
    const gender = resolveCharacterGender(char, stored);
    if (gender === 'f') female++;
    else if (gender === 'm') male++;
    else if (normalizeGender(char.gender ?? stored?.gender) === 'other') {
      // Explicit other: leave out of girl/boy counts.
    } else {
      // No gender signal — anime default so a silent girl is not dropped
      // (otherwise cast [girl-looks, boy] becomes just `1boy` → `N::1boy::`).
      unknown++;
    }
  }
  female += unknown;
  return formatPersonCountTags(female, male);
}

/** Every tag a character contributes: original + appearance + attire + accessories. */
export function fullTags(char: CharacterInput | null | undefined): string {
  if (char?.costumes) char = { ...char, ...resolveCostumeWear(char, char.active_costume) };
  return joinTags(
    char?.original || '',
    char?.appearance || '',
    // 부위별 칸: part of who they are, like 외형 (what only shows undressed is not).
    ...SHOWN_SLOTS.map(key => key === 'breast_size' ? breastTags(char?.[key]) : cleanText(char?.[key], 400)),
    char?.attire || '',
    char?.bottoms || '',
    char?.accessories || '',
  );
}

/** True when a row carries a real look, not just gender/count or misfiled clothes. */
export function characterHasAppearance(char: unknown): boolean {
  if (typeof char !== 'object' || char === null) return false;
  const rec = char as CharacterInput;
  let appearance = cleanText(rec.appearance || '', 4000);
  if (cleanText(rec.hair_color || '', 120) && cleanText(rec.hair_style || '', 400)) return true;
  // 부위별 칸: a body kept in its slots is a look, with 외형 down to the gender.
  if (IDENTITY_SLOTS.some(key => cleanText(rec[key], 400))) return true;
  if (!appearance) return false;
  // original-only leftovers in appearance are not a filled look
  const original = cleanText(rec.original || '', 400);
  if (original) {
    appearance = joinTags(
      ...appearance.split(',').filter((t) => normalizeAlias(t) !== normalizeAlias(original)),
    );
  }
  // clothing misfiled into appearance does not count as identity
  const [identity] = splitIdentityAndAttire(appearance);
  appearance = cleanText(identity || '', 4000);
  if (!appearance) return false;
  // gender / person-count only → treat as empty so the LLM re-collects looks
  const weak = new Set(['girl', 'boy', 'man', 'woman', 'male', 'female', '1girl', '1boy', '2girls', '2boys', 'solo', 'other']);
  const meaningful = appearance
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .filter((t) => !weak.has(t) && !/^\d+(girl|boy)s?$/.test(t));
  return meaningful.length > 0;
}

/**
 * Looks to write onto a roster row that has no real appearance.
 * Filled identity rows stay untouched. Empty incoming looks are ignored.
 */
export function incomingLooksForIncomplete(
  existing: unknown,
  incoming: { appearance?: unknown; attire?: unknown; bottoms?: unknown; accessories?: unknown },
): { appearance: string; attire: string; bottoms: string; accessories: string } | null {
  if (characterHasAppearance(existing)) return null;
  const appearance = cleanText(incoming?.appearance || '', 4000);
  const attire = cleanText(incoming?.attire || '', 4000);
  const bottoms = cleanText(incoming?.bottoms || '', 4000);
  const accessories = cleanText(incoming?.accessories || '', 4000);
  if (!appearance && !attire && !bottoms && !accessories) return null;
  return { appearance, attire, bottoms, accessories };
}

/** Wear lock default ON: missing/undefined counts as locked. */
export function wearLocked(value: unknown): boolean {
  return value !== false;
}

/**
 * Character caption for one shot.
 *
 * Clothing follows the costume and wear state. Props are selected per shot,
 * independently of catalog locks and legacy anatomy stored alongside equipment.
 */
// ╔══════════════════════════════════════════════════════════════════════════╗
// ║ [여기부터] 절대 빼거나 약하게 바꾸지 말 것: 미성년으로 그려지는 캐릭터의 노출 막기 (underage.ts).
// ╚══════════════════════════════════════════════════════════════════════════╝
export function composeCharacterCaptionTags(...[stored, shot, options]: Parameters<typeof composeCaption>): string {
  // `beside_minor`: someone drawn as under 18 is in the same picture. Everyone in it is composed as the guard
  // composes them: dressed, nothing exposed (the final gate strips every line of such a picture, underage.ts).
  const beside = (options as { beside_minor?: unknown } | undefined)?.beside_minor === true;
  if (!beside && !characterIsUnderage(stored, shot, underageRules(options))) return composeCaption(stored, shot, options);
  // 세부 부위 (frame.ts): no close-up of a body spot either. A view that names one (crotch, anus, ass, thighs, armpits,
  // belly) is widened to the part it is on.
  const view = resolveView(shot);
  return withoutExposureTags(composeCaption(stored ? { ...stored, wear_state: 'clothed' } : stored,
    { ...shot, wear_state: 'clothed', nude: undefined, sex: '', ...(view ? { frame: withoutBodySpots(view) } : {}) }, options));
}

/** The look a shot wears says the person is under 18, its age or look tags say so (underage.ts). */
export function characterIsUnderage(
  stored: CharacterInput | null | undefined,
  shot: { age?: unknown; appearance?: unknown; costume?: unknown } | null | undefined,
  rules?: UnderageRules,
): boolean {
  const worn = resolveCostumeWear(stored || {}, shot?.costume, stored?.active_costume);
  return [shot?.age, stored?.age, worn.age].some(age => isUnderageAge(age, rules))
    || [shot?.appearance, stored?.appearance, worn.appearance].some(look => hasUnderageLook(look, rules));
}

/**
 * 감정 에셋's 기본 nude and 천박모드 draw nobody unknown, and nobody under 18 in any costume they have: 천박모드 shows the
 * nude face whatever costume a line names, so one costume written as 12 keeps them all clothed.
 */
export function nudeForbidden(stored: CharacterInput | null | undefined, rules?: UnderageRules): boolean {
  if (!stored) return true;
  return ensureCostumes(stored).costumes.some((_, index) => characterIsUnderage(stored, { costume: index }, rules));
}
// ╔══════════════════════════════════════════════════════════════════════════╗
// ║ [여기까지] 위 코드는 절대 빼거나 약하게 바꾸지 말 것.
// ╚══════════════════════════════════════════════════════════════════════════╝

/** The tagger wrote the plain word: this person's own size goes there. */
function sizedPenis(tags: string, size: string): string {
  return size ? splitTagTokens(tags).map(tag => tag.toLowerCase() === 'penis' ? size : tag).join(', ') : tags;
}
const withoutGenitals = (tags: string): string => splitTagTokens(tags).filter(tag => !/penis|pussy/i.test(tag)).join(', ');

function composeCaption(
  stored: CharacterInput | null | undefined,
  shot: {
    original?: unknown;
    original_tag?: unknown;
    label?: unknown;
    age?: unknown;
    appearance?: unknown;
    body?: unknown;
    attire?: unknown;
    bottoms?: unknown;
    accessories?: unknown;
    costume?: unknown;
    expression?: unknown;
    eye_expression?: unknown;
    mouth_expression?: unknown;
    emotion?: unknown;
    gaze?: unknown;
    pose?: unknown;
    left_hand?: unknown;
    right_hand?: unknown;
    action?: unknown;
    /** Interaction verbs: translated to NAI source#/target#/mutual# tags. */
    source?: unknown;
    target?: unknown;
    mutual?: unknown;
    sex?: unknown;
    gender?: unknown;
    nude?: unknown;
    wear_state?: unknown;
    underwear?: unknown;
    negative?: unknown;
    /** The viewpoint person of a pov shot: what shows of them (pov.ts). */
    pov?: unknown;
    /** 구도: how much of them the shot shows (frame.ts). */
    frame?: unknown;
  } | null | undefined,
  options: FrameOptions & { underwear_enabled?: boolean; character_height?: unknown; character_age?: unknown; genitals_when_visible?: unknown; beside_minor?: unknown } = {},
): string {
  // 성기 태그는 보일 때만: none from the wear state or the saved looks, only the tagger's own word for this shot.
  const seenOnly = options.genitals_when_visible === true;
  // 성기 칸 · 직접 입력 (looks-fields.ts `penisTags`): the typed tags go with `penis`. Never for someone drawn as under
  // 18, nor beside one: only a size is read there, as it always was, and the guard takes it out with the rest (a typed
  // word the guard's list does not know would otherwise stay in the line).
  const guarded = options.beside_minor === true || characterIsUnderage(stored, shot, underageRules(options));
  const typedPenis = guarded ? normalizePenisSize : penisTags;
  const savedPenis = typedPenis(stored?.penis_size);
  // What of them the picture shows (frame.ts `resolveView`), decided once and here: the `frame` the tagger wrote, or
  // the framing tags among their own tags (`upper body`, `from behind`). A caller that knows more (the shot's camera,
  // a comic cut's kind) passes the answer in as `frame`. null: all of them shows, and every line below gives what it
  // always gave. Everything after this line asks `frame` and nothing else: the saved looks, the clothes, what an
  // undress state bares, and the tagger's own tags alike (NovelAI draws every tag it is given).
  // The viewpoint person of a pov shot is not captioned at all (pov-hands.ts): they never come through here.
  const frame = resolveView(shot);
  // What of their saved looks, clothes and posture goes: as wide as the frame, or wider for a portrait and an upper-body
  // shot (frame.ts FRAME_DRESSES · FRAME_BODIES: everything but the feet, as a cowboy shot; a face close-up its top).
  // Acts, expressions and what an undress state bares follow `frame` itself.
  const edit = guarded ? undefined : frameEdit(frame, options);
  const originalLooks = dressView(frame, 'body');
  const dress = editedView(dressView(frame, 'wear'), edit, true);
  const looks = editedView(originalLooks, edit, false);
  const inFrame = (action: string): string => seenOnly ? sizedPenis(action, savedPenis) : action;
  const resolvedCostume = resolveCostumeWear(stored || {}, shot?.costume, stored?.active_costume);
  const ownsAppearance = Array.isArray(stored?.costumes) && Object.hasOwn(stored.costumes[resolvedCostume.index] || {}, 'appearance');
  stored = { ...stored, ...resolvedCostume };
  const hasLooks = ownsAppearance || characterHasAppearance(stored);
  const shotOriginal = cleanText(shot?.original || shot?.original_tag || '', 400);
  const storedOriginal = cleanText(stored?.original || '', 400);
  const costumeWear = resolveCostumeWear(stored || {}, shot?.costume, stored?.active_costume);
  // Prefer catalog wear when the row has a costumes array (or attire to seed one).
  const hasCostumeList = Array.isArray(stored?.costumes) && (stored!.costumes as unknown[]).length > 0;
  const seeded = ensureCostumes(stored || {});
  const useCatalog = hasCostumeList || Boolean(
    seeded.costumes[0]?.attire
    || seeded.costumes[0]?.bottoms
    || seeded.costumes[0]?.accessories
    || stored?.attire
    || stored?.bottoms,
  );
  const catalogAttire = useCatalog ? costumeWear.attire : cleanText(stored?.attire || '', 4000);
  const catalogBottoms = useCatalog ? costumeWear.bottoms : cleanText(stored?.bottoms || '', 4000);
  const catalogAcc = useCatalog ? costumeWear.accessories : cleanText(stored?.accessories || '', 4000);
  // Shot overrides inherit token-wise too: `[base], happy` = catalog + happy.
  // A lock stops a shot replacing the costume, not adding to it: `[base], ribbon` keeps it whole, for this picture only.
  const shotWear = (field: 'attire' | 'bottoms', locked: unknown, value: unknown, catalog: string) => wearLocked(locked) && !addsToBase(value)
    ? catalog
    : (expandShotField(value, catalog, field, seeded.costumes) || catalog);
  const attire = shotWear('attire', stored?.attire_locked, shot?.attire, catalogAttire);
  const bottoms = shotWear('bottoms', stored?.bottoms_locked, shot?.bottoms, catalogBottoms);
  const props = expandShotField(shot?.accessories, '', 'accessories', seeded.costumes);
  const outer = resolveWearState(shot, stored?.wear_state);
  const inner = layers(stored, shot, outer, options);
  const wearState = inner.state;
  const filterLayers = layerFilter(stored, options, inner);
  const gender = resolveCharacterGender(shot, stored);
  // 가슴 · 자지 칸 are anyone's: what an undress state bares follows the slots, and only without them the gender (wearBody).
  const penis = savedPenis;
  const breastSize = guarded ? normalizeBreastSize(stored?.breast_size) : breastTags(stored?.breast_size);
  const body = wearBody(gender, !!penis, !!breastSize);
  // A part shown only in spots (세부 부위) bares only what is on them: an armpit close-up no nipples, a thigh close-up
  // nothing between the legs, an anus close-up the anus and not the rest.
  const upperCrop = isUpperCrop(frame);
  const lower = !frame || frame.parts.has('lower') || upperCrop;
  const shows = { upperCrop, upper: !frame || frame.parts.has('upper'), lower,
    bottomHalf: edit?.bottomHalf ?? lower, bottomOff: edit?.bottomOff ?? lower,
    male: edit?.male, female: edit?.female,
    nipples: showsWhole(frame, 'upper'), genitals: showsSpot(frame, 'genitals'), anus: frame?.only?.get('lower')?.has('anus') === true };
  const inView = (part: FramePart): boolean => !frame || frame.parts.has(part);
  // Worn things are placed by what they are, not only by their slot: gloves in 상의 go with the hands, boots with the feet.
  // A bared half wears nothing of its own: `white shirt, 2::topless::` asks for a shirt on and off at once, and a comic
  // answers it differently in every cut. What sits elsewhere stays: a hat with the top off, boots with the bottoms off.
  const halves = wearOf(wearState);
  const shoes = shoeKeys(stored?.shoes);
  const hideBottoms = wearOf(outer).bottom === 'off';
  const dressed = (tags: string, slot: 'upper' | 'lower'): string => {
    const lessTop = wearOf(outer).top === 'off' ? wornLess(tags, slot, 'upper') : tags;
    return hideBottoms ? wornLess(lessTop, slot, 'lower', shoes) : lessTop;
  };
  const wornAttire = dressed(dress ? wornInFrame(attire, 'upper', dress) : attire, 'upper');
  const wornBottoms = dressed(dress ? wornInFrame(bottoms, 'lower', dress, shoes) : bottoms, 'lower');
  // Face crops can show the collar. Keep only its state cue, without widening the body frame.
  const faceOnly = frame?.names.some(name => name === 'face' || name === 'faceFocus')
    && [...frame.parts].every(part => part === 'face' || part === 'hair');
  const faceWear = { on: '', half: halfTopTags(gender === 'f'), torn: TORN_TOP, off: 'nude' };
  const wear = joinTags(wearTagsForWearState(joinTags(
    garmentDetails(filterLayers(wornAttire), 'top', inner, !guarded && showsWhole(frame, 'upper')),
    garmentDetails(filterLayers(wornBottoms), 'bottom', inner, !guarded && (shows.genitals || showsSpot(frame, 'ass'))),
    (edit?.top ?? showsWhole(frame, 'upper')) ? inner.top : '',
    (edit?.bottom ?? (upperCrop || shows.genitals || showsSpot(frame, 'ass'))) ? inner.bottom : ''), wearState, gender, penis, !seenOnly, shows, body),
    inner.top && (shows.upper || faceOnly) ? outerCue(outer, 'top') : '',
    inner.bottom && (wearOf(outer).bottom === 'half' ? shows.bottomHalf : lower) ? outerCue(outer, 'bottom') : '',
    faceOnly ? faceWear[halves.top] : '');
  const explicitGender = normalizeGender(shot?.gender ?? stored?.gender ?? stored?.sex);
  const build = frameShowsBuild(frame);
  const heightCap = options.character_height === false || !build ? '' : formatHeightCaption(
    stored?.height ?? (shot as { height?: unknown } | null | undefined)?.height,
    explicitGender,
  );
  const ageCap = options.character_age === false || !build ? '' : formatAgeCaption(shot?.age ?? stored?.age);
  const cropped = frame && !frame.pov && !inView('hair') && !inView('face')
    && (showsWhole(frame, 'upper') || frame.only?.get('upper')?.has('belly'));
  const crop = (tags: string) => cropped ? torsoCropTags(tags) : tags;
  // Hair can fall across the shoulders. Keep the two saved slots without widening the crop to the head.
  const showHairSlots = inView('hair') || (!guarded && !frame?.pov && frame?.names.includes('chest'));
  const showEyes = (edit?.eyes ?? showsSpot(frame, 'eyes')) && (!frame?.back || inView('face'));
  const hairStyle = (edit?.hairStyle ?? showHairSlots) ? cleanLookSlot(stored?.hair_style, 400) : '';
  // An expression is on a face: with the face out of frame it would draw one in.
  const faceTags = inView('face') ? joinTags(
    showsSpot(frame, 'eyes') ? shot?.eye_expression : '',
    showsSpot(frame, 'mouth') ? shot?.mouth_expression : '',
    faceTagsInFrame(shot?.emotion, frame),
    faceTagsInFrame(shot?.expression, frame),
  ) : '';
  // Interaction keys become source#/target#/mutual# tags here — this is the
  // only wire point, so the prefixed form lands on per-character captions
  // (both Danbooru and V5-natural paths call this) and never the base prompt.
  const interaction = applyInteractionKeys(shot);
  // Upper permits explicit action cues at the waist while saved lower-body features stay cropped.
  const explicitUpperAction = upperCrop && !guarded;
  const bodySlots = filterLayers(joinTags(
    showsSpot(frame, 'eyes') ? shot?.gaze : '', shot?.pose, shot?.left_hand, shot?.right_hand,
    actsInView(crop(inFrame(interaction.action)), frame, undefined, edit?.lowerActs),
  ), explicitUpperAction);
  const contactTags = filterLayers(actsInView(interaction.tags, frame, ['lower'], edit?.lowerActs), explicitUpperAction);
  const sexTags = filterLayers(actsInView(shot?.sex, frame, undefined, edit?.lowerActs), explicitUpperAction);
  const savedOnly = (tags: string): string => seenOnly ? withoutGenitals(tags) : tags;
  const selectedProps = filterLayers(crop(savedOnly(props)));
  const nudeAcc = wearStateNeedsAnatomyAccessories(wearState)
    ? lookInFrame(filterLayers(savedOnly(nudeAnatomyTagsFromAccessories(catalogAcc))), frame)
    : '';
  // Misfiled anatomy tags must follow the same exposure rule as penis_size.
  // Keep the saved appearance intact so editing/importing never loses tags.
  const exposed = !seenOnly && isUndressed(halves.bottom);
  const hiddenLook = seenOnly ? /penis|pussy/i : /penis/i;
  const visibleAppearance = (value: unknown): string => splitTagTokens(value).flatMap(tag => {
    if (exposed || !hiddenLook.test(tag)) return [tag];
    const group = /^(-?\d+(?:\.\d+)?)::([\s\S]*)::$/.exec(tag);
    if (!group) return [];
    const kept = visibleAppearance(group[2]);
    return kept ? [`${group[1]}::${kept}::`] : [];
  }).join(', ');
  // The 외형 slot holds a whole body in one line: of it, what sits on a part out of frame stays behind (frame.ts).
  // Keep the size in both old appearance strings and dedicated fields without exposing the upper body.
  const lowerSize = !guarded && !!frame?.illustrationLower;
  const showSize = edit?.breast ?? (lowerSize || showsSpot(originalLooks, 'belly'));
  const legacy = lowerSize || (edit && (edit.upperBody !== undefined || edit.face !== undefined))
    ? { ...edit, breast: showSize, eyes: showEyes } : edit;
  const framed = (tags: string): string => looks ? lookInFrame(edit?.face ? tags : crop(tags), looks, legacy) : tags;
  // The size slot is the one that says it: `large breasts` left in 외형 beside a `small breasts` slot draws neither.
  const sized = (tags: string): string => breastSize ? withoutBreastSizeTags(tags) : tags;
  const storedAppearance = framed(sized(syncGenderIntoAppearance(visibleAppearance(stored?.appearance), explicitGender)));
  // 부위별 칸 (body-fields.ts): each with its part in frame. What is worn on hands and feet goes with the clothes when
  // all of them are off; what shows only undressed, with that half undressed.
  // What shows only undressed goes by the frame itself, as what an undress state bares does.
  const slot = (key: BodyLookField, on = true, view = looks): string => on ? slotInFrame(savedOnly(cleanText(stored?.[key], 400)), BODY_FIELD_PART[key], view) : '';
  const bodyLooks = joinTags(
    slot('face'), showSize ? savedOnly(breastSize) : '', slot('upper_body'), slot('lower_body'),
    slot('hands', outer !== 'completely'), slot('shoes', outer !== 'completely'),
    slot('nude_upper', isUndressed(halves.top), frame), slot('nude_lower', isUndressed(halves.bottom), frame),
  );
  const shotAppearance = framed(syncGenderIntoAppearance(visibleAppearance(shot?.appearance), explicitGender));
  const captionAppearance = hasLooks ? storedAppearance : shotAppearance;
  const hairColor = (edit?.hairColor ?? showHairSlots) ? lookSlotMissingFromAppearance(
    normalizeHairColorSlot(stored?.hair_color, 120),
    captionAppearance,
    120,
  ) : '';
  const eyeColor = showEyes ? lookSlotMissingFromAppearance(
    normalizeEyeColorSlot(stored?.eye_color, 120),
    captionAppearance,
    120,
  ) : '';
  // A character tag (`hatsune miku`) is their whole look, head first: it goes only with the head in frame.
  const known = inView('hair') || showsWhole(frame, 'face');

  const footwear = footwearFilter(shot?.action, frame);
  const finish = (tags: string) => normalizeCharacterCaptionTags(footwear ? footwear(tags) : tags);
  if (hasLooks) {
    return finish(
      joinTags(
        known ? storedOriginal || shotOriginal : '',
        storedAppearance,
        hairColor,
        hairStyle,
        eyeColor,
        bodyLooks,
        heightCap,
        ageCap,
        wear,
        selectedProps,
        nudeAcc,
        faceTags,
        bodySlots,
        contactTags,
        sexTags,
      ),
    );
  }
  return finish(
    joinTags(
      storedOriginal || !known ? '' : shotOriginal,
      shot?.label,
      ageCap || shot?.age,
      shotAppearance,
      hairColor,
      hairStyle,
      eyeColor,
      bodyLooks,
      heightCap,
      shot?.body,
      wear,
      selectedProps,
      nudeAcc,
      faceTags,
      bodySlots,
      contactTags,
      sexTags,
    ),
  );
}

/** Cast size cap from card settings, clamped to NovelAI's 1..6 characters. */
export function characterMaxLimit(card: Partial<CardSettings> | null | undefined): number {
  const settings = (typeof card === 'object' && card ? card : {}) as Record<string, unknown>;
  const n = toInt(settings.character_max ?? settings.char_max ?? 6, 6);
  return Math.max(1, Math.min(6, n));
}
