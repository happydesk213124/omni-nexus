import { dropFramePov, frameOf, povShowsTrunk } from './frame';
import { splitTagTokens } from '../../core/util/text';
import { wearOf, type WearState } from './wear-state.ts';

/** What of the viewpoint person a pov shot may show. The tagger names them; nothing else of theirs is sent. */
export type PovPart = 'attire' | 'bottoms' | 'accessories' | 'penis';
const PARTS: readonly PovPart[] = ['attire', 'bottoms', 'accessories', 'penis'];

/**
 * A shot character's `pov`: a list of parts, or `none` when none of them shows. null: not the viewpoint person.
 * An empty string is an unset field, never "nothing shows": a model that leaves keys blank must not lose someone's looks.
 */
export function povParts(value: unknown): Set<PovPart> | null {
  if (value === true) return new Set();
  const words = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  const tokens = words.map(word => String(word).trim().toLowerCase()).filter(Boolean);
  if (!tokens.length) return null;
  return new Set(PARTS.filter(part => tokens.includes(part)));
}

type ViewActor = { frame?: unknown; pov?: unknown; action?: string };

export function isViewpoint(char: ViewActor | null | undefined): boolean {
  if (!char) return false;
  const frame = frameOf(char.frame);
  return !frame?.back && (frame?.pov === true || povParts(char.pov) !== null);
}

export function overShoulder(camera: unknown): boolean {
  return /\bover[-_ ](?:the[-_ ])?shoulder\b/i.test(String(camera ?? ''));
}

// Keep other members of a weighted tag group when removing a camera cue or a
// redundant viewer label. Preserve the original text when no edit is needed.
function filterTags(text: string, drop: RegExp): string {
  const parts = splitTagTokens(text);
  let changed = false;
  const kept = parts.map(tag => {
    const group = /^(-?[\d.]+::)([\s\S]*)::$/.exec(tag);
    if (group) {
      const inner = filterTags(group[2]!, drop);
      if (inner === group[2]) return tag;
      changed = true;
      return inner ? group[1] + inner + '::' : '';
    }
    if (!drop.test(tag.replace(/[{}[\]]/g, '').replace(/_/g, ' ').trim())) return tag;
    changed = true;
    return '';
  });
  return changed ? kept.filter(Boolean).join(', ') : text;
}

export function withoutPovTags(tags: string, viewer = false): string {
  if (!/pov|first[-_ ]person/i.test(tags) && !(viewer && /head[ _]out[ _]of[ _]frame/i.test(tags))) return tags;
  return filterTags(tags, viewer ? /^(?:pov\b.*|first[- ]person\b.*|[^.!?]*\bpov|head out of frame)$/i
    : /^(?:pov\b.*|first[- ]person\b.*|[^.!?]*\bpov)$/i);
}

export function cleanViewerCaption(tags: string): string {
  const parts = filterTags(tags, /^(?:pov|\d*\+?(?:girl|boy)s?|head out of frame)$/i).trim();
  // A camera alone is not a visible viewer. Lite skips these before allocating slots.
  if (!parts || /^(?:boy|girl)['’]s pov$/i.test(parts)) return parts;
  return 'pov, ' + parts;
}

// A detail can share the lower-body frame code without showing the waist.
// Strip displaced clothing cues before the default rules expand them into MAIN.
export function viewerWearInFrame(tags: string, frame: unknown): string {
  if (!/bottomless|(?:removed|torn)[ _]bottom/i.test(tags)) return tags;
  if (povShowsTrunk(frame, 'lower')) return tags;
  if (!frameOf(frame)?.names.length) {
    // Lite often supplies only the final phrase. Keep ambiguous or wider views.
    const text = tags.replace(/_/g, ' ').replace(/\bupper body\b/gi, 'torso');
    if (/\b(?:hips?|crotch|groin|body|lowerbody|fullbody|waist down|ass|buttocks|cowboy shot)\b/i.test(text)
      || !/\b(?:penis|hands?|torso|upperbody|chest|breasts?|feet|foot|mouth|tongue|disembodied legs?)\b/i.test(text)) return tags;
  }
  return filterTags(tags, /^(?:(?:partially )?bottomless|partially removed bottoms?|torn bottoms?)$/i);
}

/** The first marked person owns this camera. Other people retain their own framing. */
export function oneViewpoint<T extends ViewActor>(cast: T[], enabled: boolean): T[] {
  let taken = !enabled;
  return cast.map(char => {
    if (!isViewpoint(char)) return char;
    if (!taken) { taken = true; return char; }
    const other = { ...char };
    dropPov([other]);
    dropFramePov([other]);
    if (other.action) other.action = withoutPovTags(other.action);
    return other;
  });
}

/** Clear a redundant viewer marking on a second character. */
export function dropPov(characters: Array<{ pov?: unknown }> | null | undefined): void {
  for (const character of characters || []) delete character.pov;
}

/** Worn clothes of the viewpoint person, less what their state has off. `nude` keeps them, as it does for anyone. */
export function povWorn(part: 'attire' | 'bottoms', tags: string, state: WearState): string {
  const halves = wearOf(state);
  if (part === 'attire' && halves.top === 'off') return '';
  if (part === 'bottoms' && halves.bottom === 'off') return '';
  return tags;
}
