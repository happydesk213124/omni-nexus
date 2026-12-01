import { dropFramePov, frameHasPov } from './frame.ts';
import { dropPov, povParts } from './pov.ts';

/**
 * 내 시점 (POV) as a share of a reply's pictures (`card.pov_ratio`, 0–100; 2.0's 그림 › 내 시점 and the deck's 설정).
 * 1.x had POV on or off only: on was every shot the tagger chose to see through someone's eyes, which is 100 here.
 */
export function normalizePovRatio(raw: unknown): number {
  const value = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
  if (!Number.isFinite(value)) return 100;
  return Math.min(100, Math.max(0, Math.round(value)));
}

type PovCharacter = { pov?: unknown; frame?: unknown };
/** A shot seen through someone's eyes: one of its people has `pov`, or a `frame` ending in pov. */
export function shotIsPov(shot: { characters?: PovCharacter[] | null }): boolean {
  return (shot.characters || []).some(character => povParts(character.pov) !== null || frameHasPov(character.frame));
}

/** How many of a reply's shots may be POV at this share (rounded, as the comic share is). */
export function povCapFromRatio(total: number, ratio: unknown): number {
  return Math.round(Math.max(0, total) * normalizePovRatio(ratio) / 100);
}

/**
 * Past the share, the later POV shots are drawn as ordinary shots: their pov is taken off as it is with POV off
 * (dropPov, dropFramePov), so the viewpoint person is drawn whole. The earlier ones keep it. At 100 nothing changes.
 */
export function clampPovByRatio<T extends { characters?: PovCharacter[] | null }>(shots: T[], ratio: unknown): T[] {
  if (normalizePovRatio(ratio) >= 100) return shots;
  let left = povCapFromRatio(shots.length, ratio);
  for (const shot of shots) {
    if (!shotIsPov(shot)) continue;
    if (left > 0) { left--; continue; }
    dropPov(shot.characters);
    dropFramePov(shot.characters);
  }
  return shots;
}

/** What the tagger is told of the share: nothing at 100 (it chooses, as it always did). */
export function povShareHowTo(ratio: unknown): string {
  const share = normalizePovRatio(ratio);
  if (share >= 100) return '';
  return `Only about ${share}% of a reply's shots (rounded) are seen through the viewpoint person's eyes; the rest are ordinary shots with no pov.`;
}
