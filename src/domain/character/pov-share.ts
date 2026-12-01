/**
 * 내 시점 (POV) as a share (`card.pov_ratio`, 0–100; 2.0's 그림 › 내 시점 and the deck's 설정). 1.x had POV on or
 * off only: on was every reply, which is 100 here.
 *
 * The share is of replies, decided before the tagger writes: a reply POV is given to has the POV rules and may see
 * through the viewpoint person's eyes; the others are tagged as with POV off. It is never decided after the shots are
 * written: a POV shot is composed without the viewpoint person's looks (only their hands) and with the others looking
 * at the viewer, so taking its pov off afterwards drew a person with no looks into a first-person picture.
 */
export function normalizePovRatio(raw: unknown): number {
  const value = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
  if (!Number.isFinite(value)) return 100;
  return Math.min(100, Math.max(0, Math.round(value)));
}

/** Whether this reply is given POV: always at 100 (as 1.x), never with POV off, else by the share's chance. */
export function povThisReply(card: { pov_mode?: unknown; pov_ratio?: unknown }, roll: () => number = Math.random): boolean {
  if (card.pov_mode !== true) return false;
  const share = normalizePovRatio(card.pov_ratio);
  return share >= 100 || (share > 0 && roll() * 100 < share);
}
