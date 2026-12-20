import { shotCharacters } from '../character/shot-input';
import { parseUnderwear } from '../character/underwear';
/**
 * Comic LLM JSON → pages attached onto tagged comic shots (order fallback).
 *
 * A page is per-cut entries: `cuts[{cut_kind, base, characters[]}]`.
 * `koma` is always `cuts.length`. Generation flattens cut characters to at
 * most 6 caption slots; `layout` is synthesised from the cut bases so the
 * main prompt still describes panel order.
 */
import type { ShotCharacterFields, ShotCharacter, TaggedShot } from '../../core/types.ts';
import { cleanText } from '../../core/util/text.ts';
import { parseWearState, type WearState } from '../character/wear-state.ts';
import { readNaiCoord } from '../nai/coords.ts';
import { normalizeComicPageCoords } from './coords.ts';
import { resolveShotAspect } from '../nai-meta/aspect.ts';
import { isViewpoint, oneViewpoint, overShoulder } from '../character/pov';
import { normalizeShotKind } from './kind.ts';

/** NAI V5 caption ceiling. Comic pages ignore `card.character_max`. */
export const COMIC_SLOT_MAX = 6;
/** Cuts per page. 6 caption slots accumulate across cuts, so 4 koma is the practical max. */
export const COMIC_CUT_MAX = 6;

export function comicSlotLimit(): number {
  return COMIC_SLOT_MAX;
}

export function takeComicGenerationSlots<T>(slots: readonly T[] | null | undefined): T[] {
  return (Array.isArray(slots) ? slots.slice() : []).slice(0, COMIC_SLOT_MAX);
}

export type ComicCutKind = 'normal' | 'background' | 'object' | 'closeup' | 'cross_section' | 'upperbody';

const CUT_KINDS: readonly ComicCutKind[] = ['normal', 'background', 'object', 'closeup', 'cross_section', 'upperbody'];

export function normalizeComicCutKind(value: unknown): ComicCutKind {
  const text = cleanText(value, 40).toLowerCase().replace(/[\s-]+/g, '_');
  if ((CUT_KINDS as readonly string[]).includes(text)) return text as ComicCutKind;
  if (text === 'close_up' || text === 'zoom' || text === 'closeup_shot') return 'closeup';
  if (text === 'crosssection' || text === 'x_ray' || text === 'xray') return 'cross_section';
  if (text === 'upper_body' || text === 'waist_up' || text === 'bust') return 'upperbody';
  if (text === 'scenery' || text === 'empty' || text === 'no_humans') return 'background';
  return 'normal';
}

const CUT_LABELS: Record<ComicCutKind, string> = {
  normal: 'scene',
  background: 'scenery',
  object: 'object',
  closeup: 'close-up scene',
  cross_section: 'cross-section scene',
  upperbody: 'upperbody scene',
};

export interface ComicCutCharacter extends ShotCharacterFields {
  action: string;
  accessories?: string;
  look?: string;
  source: string;
  target: string;
  mutual: string;
  costume: string;
  wear_state?: WearState;
  underwear?: string;
  bubble: string;
  text: string;
  center_x: number | null;
  center_y: number | null;
  /** 구도: how much of them this cut shows (character/frame.ts). Absent, the cut kind alone decides. */
  frame?: string;
}

export interface ComicCut {
  cut_kind: ComicCutKind;
  /** Registered name for a cutaway detail, independent of the caption slots. */
  refs?: string[];
  base: string;
  natural?: string;
  characters: ComicCutCharacter[];
}

export interface ComicSlot extends ComicCutCharacter {
  cut_kind: ComicCutKind;
  frame?: string;
  /** The cut's own base: what an older close-up cut closes in on is said there (`2::close-up::, woman, chest`). */
  cut_base?: string;
}

export interface ComicPage {
  shot_index: number | null;
  koma: number;
  location: string;
  aspect: string;
  coords: 'position' | 'ai_choice' | '';
  cuts: ComicCut[];
  /** Synthesised from cut bases (`cut 1 is scene. …`) — the main prompt's panel order. */
  layout: string;
  /** Cut order, at most six captions plus one optional viewer per cut. */
  slots: ComicSlot[];
}

function readCutCharacter(row: ShotCharacter): ComicCutCharacter {
  const { frame, wear_state, underwear, ...actor } = row;
  const state = parseWearState(wear_state ?? row.nude);
  const inner = parseUnderwear(underwear);
  return {
    ...actor,
    action: cleanText(row.action, 800),
    source: cleanText(row.source, 400),
    target: cleanText(row.target, 400),
    mutual: cleanText(row.mutual, 400),
    costume: cleanText(row.costume, 4000),
    ...(state ? { wear_state: state } : {}),
    ...(inner ? { underwear: inner } : {}),
    bubble: cleanText(row.bubble ?? row.balloon, 40).toLowerCase() || 'speech',
    text: cleanText(row.text ?? row.speech ?? row.dialogue, 400),
    center_x: readNaiCoord(row.center_x),
    center_y: readNaiCoord(row.center_y),
    ...(frame ? { frame: cleanText(frame, 120) } : {}),
  };
}

function readCut(raw: unknown): ComicCut | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const cut_kind = normalizeComicCutKind(row.cut_kind ?? row.kind ?? row.type);
  const base = cleanText(row.base || [row.place ?? row.scene, row.camera, row.situation].filter(Boolean).join(', '), 2000)
    .replace(/\b2::\s*(upper(?:_|\s+)?body)\s*::/gi, '$1');
  const refs = new Set<string>();
  const input = row.characters ?? row.slots;
  let actors = Array.isArray(input) ? input : [input];
  if (cut_kind === 'cross_section') {
    // Keep references through re-parsing. Legacy actors with actions or dialogue still own a caption.
    const add = (name: unknown) => {
      const text = typeof name === 'string' ? cleanText(name, 200) : '';
      if (text) refs.add(text);
    };
    add(row.ref);
    if (Array.isArray(row.refs)) row.refs.forEach(add);
    actors = actors.filter(actor => {
      if (typeof actor === 'string') { add(actor); return false; }
      if (!actor || typeof actor !== 'object' || !actor.name) return true;
      if (Object.entries(actor).some(([key, value]) => key !== 'name' && value != null && value !== '')) return true;
      add(actor.name);
      return false;
    });
  }
  const characters = cut_kind === 'background' || cut_kind === 'object'
    ? [] : shotCharacters(actors).map(readCutCharacter);
  const natural = cleanText(row.natural, 2000);
  if (!base && !natural && !characters.length) return null;
  return { cut_kind, base, ...(refs.size ? { refs: [...refs] } : {}), ...(natural ? { natural } : {}), characters };
}

export function synthesizeLayout(cuts: readonly ComicCut[], withNatural = false): string {
  const parts: string[] = [];
  for (let i = 0; i < cuts.length; i += 1) {
    const cut = cuts[i]!;
    const label = CUT_LABELS[cut.cut_kind] || 'scene';
    const description = withNatural ? cleanText(cut.natural, 2000) : '';
    const heading = `cut ${i + 1} is ${label}`;
    const body = [cut.base, description].filter(Boolean).join('. ');
    parts.push(body ? `${heading}. ${body}` : heading);
  }
  return parts.length ? `${parts.join(', ')}.` : '';
}

export function parseComicPages(raw: unknown): ComicPage[] {
  const root = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? raw as Record<string, unknown>
    : {};
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(root.pages)
      ? root.pages
      : root.page || root.cuts
        ? [root.page ?? root]
        : [];
  const pages: ComicPage[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const cutsRaw = Array.isArray(row.cuts) ? row.cuts : [];
    const cuts: ComicCut[] = [];
    for (const c of cutsRaw) {
      const cut = readCut(c);
      if (cut) cuts.push(cut);
      if (cuts.length >= COMIC_CUT_MAX) break;
    }
    if (!cuts.length) continue;
    const slots: ComicSlot[] = [];
    let remaining = COMIC_SLOT_MAX;
    for (const cut of cuts) {
      // Keep the cut and the flattened cast in lockstep. A viewer uses no caption.
      cut.characters = oneViewpoint(cut.characters, !overShoulder(cut.base))
        .filter(ch => {
          if (isViewpoint(ch)) return true;
          if (!remaining) return false;
          remaining--;
          return true;
        });
      for (const ch of cut.characters) {
        slots.push({ ...ch, cut_kind: cut.cut_kind, ...(cut.base ? { cut_base: cut.base } : {}) });
      }
    }
    const idx = Math.floor(Number(row.shot_index ?? row.shot ?? row.index));
    pages.push({
      shot_index: Number.isFinite(idx) ? idx : null,
      koma: cuts.length,
      location: cleanText(row.location, 800),
      aspect: cleanText(row.aspect, 40) || 'portrait',
      coords: normalizeComicPageCoords(row.coords ?? row.use_coords),
      cuts,
      layout: cleanText(synthesizeLayout(cuts), 2000),
      slots,
    });
  }
  return pages;
}

export function comicSlotToCharacter(slot: ComicSlot): ShotCharacter {
  const { text, center_x, center_y, ...actor } = slot;
  return {
    ...actor,
    speech: text,
    speech_lang: slot.speech_lang || (text ? 'korean' : ''),
    center_x: center_x ?? undefined,
    center_y: center_y ?? undefined,
  };
}

function seedWearByName(chars: readonly ShotCharacter[] | null | undefined): Map<string, WearState> {
  const running = new Map<string, WearState>();
  for (const ch of chars || []) {
    const name = cleanText(ch?.name, 200);
    const wear = parseWearState(ch?.wear_state) || parseWearState(ch?.nude);
    if (name && wear) running.set(name.toLowerCase(), wear);
  }
  return running;
}

/** Explicit wardrobe wins; omitted costume/state inherit the cast or earlier slot. */
function slotsWithInheritedWear(
  prevChars: readonly ShotCharacter[] | null | undefined,
  slots: readonly ComicSlot[],
): ComicSlot[] {
  const running = seedWearByName(prevChars);
  const first = new Map<string, string>();
  const costumes = new Map<string, string>();
  for (const ch of prevChars || []) {
    const name = cleanText(ch.name, 200).toLowerCase(), costume = cleanText(ch.costume, 4000);
    if (name && costume) costumes.set(name, costume);
    if (name && ch.underwear) first.set(name, ch.underwear);
  }
  return slots.map((slot) => {
    const key = cleanText(slot.name, 200).toLowerCase();
    if (!slot.underwear && first.has(key)) slot = { ...slot, underwear: first.get(key) };
    first.delete(key);
    const costume = cleanText(slot.costume, 4000) || costumes.get(key) || '';
    if (key && costume) costumes.set(key, costume);
    const parsed = parseWearState(slot.wear_state);
    if (parsed) {
      if (key) running.set(key, parsed);
      return { ...slot, costume, wear_state: parsed };
    }
    const prev = key ? running.get(key) : undefined;
    return { ...slot, costume, ...(prev ? { wear_state: prev } : {}) };
  });
}

function comicShotIndexes(shots: readonly TaggedShot[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < shots.length; i += 1) {
    if (normalizeShotKind(shots[i]?.kind) === 'comic') out.push(i);
  }
  return out;
}

/** Match page.shot_index to a comic shot; leftover pages fill remaining comics in order. */
export function assignComicPagesToShots(shots: TaggedShot[], pages: readonly ComicPage[], comicIdx = comicShotIndexes(shots)): Set<number> {
  const assigned = new Set<number>();
  const usedPages = new Set<number>();

  const tryIndex = (raw: number): number | null => {
    if (comicIdx.includes(raw) && !assigned.has(raw)) return raw;
    const asOne = raw - 1;
    if (comicIdx.includes(asOne) && !assigned.has(asOne)) return asOne;
    return null;
  };

  for (let p = 0; p < pages.length; p += 1) {
    const page = pages[p]!;
    if (page.shot_index == null) continue;
    const hit = tryIndex(page.shot_index);
    if (hit == null) continue;
    attachPage(shots[hit]!, page);
    assigned.add(hit);
    usedPages.add(p);
  }
  const leftover = comicIdx.filter((i) => !assigned.has(i));
  let li = 0;
  for (let p = 0; p < pages.length && li < leftover.length; p += 1) {
    if (usedPages.has(p)) continue;
    const hit = leftover[li++]!;
    attachPage(shots[hit]!, pages[p]!);
    assigned.add(hit);
  }
  return assigned;
}

function attachPage(shot: TaggedShot, page: ComicPage): void {
  const aspect = resolveShotAspect(shot.aspect);
  shot.aspect = aspect;
  const slots = slotsWithInheritedWear(shot.characters, page.slots);
  shot.comic_page = { ...page, aspect, slots };
  shot.characters = slots.map(comicSlotToCharacter);
  if (page.location) shot.location = page.location;
}

/** Nested `comic_page` only — never treat shot.characters as slots. */
export function readComicPageFromShot(shot: unknown): ComicPage | null {
  if (!shot || typeof shot !== 'object' || Array.isArray(shot)) return null;
  const nested = (shot as Record<string, unknown>).comic_page;
  if (!nested || typeof nested !== 'object' || Array.isArray(nested)) return null;
  return parseComicPages({ pages: [nested] })[0] || null;
}

/** Cast already comes from `comic_page.cuts` — do not name-merge or apply character_max. */
export function shotKeepsComicSlots(shot: unknown): boolean {
  return readComicPageFromShot(shot) != null;
}

export function attachInlineComicPages(shots: TaggedShot[]): Set<number> {
  const assigned = new Set<number>();
  for (let i = 0; i < shots.length; i += 1) {
    const shot = shots[i];
    if (!shot || normalizeShotKind(shot.kind) !== 'comic') continue;
    const page = readComicPageFromShot(shot);
    if (!page) continue;
    attachPage(shot, page);
    assigned.add(i);
  }
  return assigned;
}
