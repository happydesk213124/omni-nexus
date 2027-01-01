import { splitTagTokens } from '../../core/util/text';

export function normalizePovWeight(raw: unknown): number {
  const n = typeof raw === 'number' || (typeof raw === 'string' && raw.trim()) ? Number(raw) : NaN;
  return Number.isFinite(n) ? Math.min(5, Math.max(0.1, Math.round(n * 10) / 10)) : 2;
}

/** Apply once to the complete isolated-parts phrase. Keep explicit emphasis and other cues intact. */
export function weightOnlyPov(tags: string, raw: unknown): string {
  const weight = normalizePovWeight(raw);
  if (weight === 1 || !/only[ _]/i.test(tags)) return tags;
  return splitTagTokens(tags).map(tag => /^only[ _]+.+[ _]+pov$/i.test(tag)
    ? weight + '::' + tag + '::' : tag).join(', ');
}

export function normalizePovRatio(raw: unknown): number {
  const value = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
  if (!Number.isFinite(value)) return 100;
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function activePovShare(card: { pov_mode?: boolean; pov_ratio?: unknown }): number {
  return card.pov_mode === true ? normalizePovRatio(card.pov_ratio) : 0;
}

export function povShareRule(share: number): string {
  if (!share) return '';
  return share === 100
    ? 'POV: use first person for every shot and comic cut.'
    : `POV: ~${share}% of scenes. Choose suitable shots or individual comic cuts.`;
}
