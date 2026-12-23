import { joinTags, splitTagTokens } from '../../core/util/text';
import { cleanLocationTags } from '../tagging/location';
import { stripCharacterEmphasis } from './character-weight';

export function normalizeLocationWeight(value: unknown): number {
  const n = value == null || String(value).trim() === '' ? 1 : Number(value);
  return Number.isFinite(n) ? Math.min(5, Math.max(0, n)) : 1;
}

/** Merge before weighting. A weighted group is opaque to the final MAIN join. */
export function sceneLocation(location: unknown, place: unknown, weight: unknown) {
  const n = normalizeLocationWeight(weight);
  const keys = new Set<string>();
  const plainKeys = (tag: string) => splitTagTokens(stripCharacterEmphasis(tag).toLowerCase());
  const fresh = (tag: string) => {
    const parts = plainKeys(tag);
    if (parts.every(key => keys.has(key))) return false;
    for (const key of parts) keys.add(key);
    return true;
  };
  const merged = joinTags(cleanLocationTags(location), cleanLocationTags(place));
  const body = splitTagTokens(n === 1 ? merged : stripCharacterEmphasis(merged)).filter(fresh).join(', ');
  return {
    weighted: !body || n === 1 ? body : `${n}::${body}::`,
    // Old setups and panel bases can repeat scene tags. Preserve unrelated groups intact.
    withoutSharedTags: (tags: string) => !keys.size ? tags : splitTagTokens(tags)
      .filter(tag => !plainKeys(tag).every(key => keys.has(key))).join(', '),
  };
}

export function weightLocationTags(value: unknown, weight: unknown): string {
  return sceneLocation(value, '', weight).weighted;
}
