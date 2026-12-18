/**
 * Build a style-preset positive from a NovelAI main prompt:
 * keep artist:* (with emphasis), quality / illustration / collaboration / bad anatomy
 * tokens (with emphasis), drop everything else. Negative is kept separately as-is.
 */
import { optionalNaiSampler } from '../nai/samplers.ts';
import { stripPersonCountTags } from '../character/tags.ts';
import { joinTags } from '../../core/util/text.ts';
import { negativeFromNaiMetadata } from './from-metadata.ts';
import { expandTokenPlains, splitNaiPromptTokens } from './prompt-tags.ts';

/** Exact plains kept for style presets (lowercase). */
const KEEP_STYLE_PLAINS = new Set([
  'masterpiece',
  'newest',
  'hyper detail',
  'best quality',
  'amazing quality',
  'very aesthetic',
  'highres',
  'incredibly absurdres',
  'best illustration',
  'artist collaboration',
  'bad anatomy',
]);

function styleParts(token: string): string[] {
  const parts = expandTokenPlains(token);
  const kept = parts.filter(({ plain }) =>
    /^artist\s*:/i.test(plain) || /^year\s+\d{4}$/i.test(plain) || KEEP_STYLE_PLAINS.has(plain.toLowerCase()));
  // Keep intact groups verbatim, including deliberate spaces before the closing weight.
  if (kept.length && kept.length === parts.length) return [token];
  return kept.map(part => part.restore);
}

/** Filter main/prompt tags down to artist + quality-style tokens, preserving emphasis. */
export function filterStylePresetPositive(prompt: unknown): string {
  const kept: string[] = [];
  const seen = new Set<string>();
  for (const token of splitNaiPromptTokens(prompt).flatMap(styleParts)) {
    const key = token.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(token.trim());
  }
  return joinTags(...kept);
}

export interface StylePresetFromMeta {
  positive: string;
  negative: string;
  steps: number | null;
  sampler: string | null;
  scheduler: string | null;
  cfg_scale: number | null;
  cfg_rescale: number | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const t = value.trim();
  if (!t || (t[0] !== '{' && t[0] !== '[')) return value;
  try {
    return JSON.parse(t);
  } catch {
    return value;
  }
}

function numOrNull(value: unknown): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Pull uc/negative + CFG fields from a NAI metadata object.
 *  `positivePrompt` should already be base_caption-only (style import). */
export function styleFieldsFromNaiMetadata(
  meta: unknown,
  positivePrompt: string,
  opts?: { filterTags?: boolean },
): StylePresetFromMeta {
  const root = asRecord(parseMaybeJson(meta));
  const comment = asRecord(parseMaybeJson(root?.Comment ?? root?.comment));
  // A partial recipe must not inherit the replay parser's default steps or sampler.
  const data = { ...root, ...asRecord(root?.parameters), ...comment };
  const neg = negativeFromNaiMetadata(meta);
  const steps = numOrNull(data.steps);
  const schedule = String(data.noise_schedule ?? data.noiseSchedule ?? data.scheduler ?? '').trim();

  const filterTags = opts?.filterTags !== false;
  // Off still strips 1girl/1boy/solo so the card person-tag injector keeps working.
  const positive = filterTags
    ? filterStylePresetPositive(positivePrompt)
    : joinTags(...splitNaiPromptTokens(positivePrompt).map((token) => stripPersonCountTags(token)));
  return {
    positive,
    negative: neg,
    steps: steps != null && Number.isInteger(steps) && steps > 0 ? steps : null,
    sampler: optionalNaiSampler(data.sampler),
    scheduler: ['native', 'karras', 'exponential', 'polyexponential'].includes(schedule) ? schedule : null,
    cfg_scale: numOrNull(data.scale ?? data.cfg_scale ?? data.cfgScale),
    cfg_rescale: numOrNull(data.cfg_rescale ?? data.cfgRescale),
  };
}
