import { dropFramePov, frameOf } from './frame';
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

export function withoutPovTags(tags: unknown): string {
  return splitTagTokens(tags).filter(t => !/^(?:[\d.]+::)?(?:pov\b|first[-_ ]person\b)/i.test(t.trim())).join(', ');
}

// If the tagger missed a mandatory first-person camera, never guess which character to hide.
export function firstPersonCamera(tags: string, viewerTags: string): string {
  const camera = splitTagTokens(tags).filter(tag => !overShoulder(tag)).join(', ');
  return viewerTags || /\b(?:pov|first[-_ ]person)\b/i.test(camera) ? camera : ['pov', camera].filter(Boolean).join(', ');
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

/** POV switched off: a `pov` a model sent anyway must change nothing. */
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
