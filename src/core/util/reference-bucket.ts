/**
 * The size NAI V5 takes a Precise Reference image at: about a megapixel, sides in multiples of 64, at the shape
 * nearest the picture's own (256×4096 … 1024×1024 … 4096×256). The picture is cut to fill it, where V4.5's three
 * canvases are padded. Read from open clients that follow NovelAI's site (see domain/nai/reference.ts); not
 * confirmed against the live API here.
 */
const PIXELS = 1024 * 1024;
const BUCKETS: ReadonlyArray<{ w: number; h: number }> = (() => {
  const seen = new Map<string, { w: number; h: number }>();
  for (let side = 256; side <= 4096; side += 64) {
    const other = Math.floor(PIXELS / side / 64) * 64;
    if (other < 256) continue;
    for (const [w, h] of [[side, other], [other, side]] as const) seen.set(`${w}x${h}`, { w, h });
  }
  return [...seen.values()];
})();

export function referenceBucket(width: unknown, height: unknown): { w: number; h: number } {
  const w = Number(width), h = Number(height);
  const shape = w > 0 && h > 0 ? Math.log(w / h) : 0;
  let best = BUCKETS[0]!, gap = Infinity;
  for (const bucket of BUCKETS) {
    const d = Math.abs(Math.log(bucket.w / bucket.h) - shape);
    // Of two equally near, the one with more pixels.
    if (d < gap - 1e-9 || (Math.abs(d - gap) <= 1e-9 && bucket.w * bucket.h > best.w * best.h)) { best = bucket; gap = d; }
  }
  return { w: best.w, h: best.h };
}
