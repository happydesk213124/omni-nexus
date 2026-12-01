/**
 * Small pictures for the floating viewer's cards (styles, people, costumes). The cards are painted into Risu's page
 * through its bridge, so a picture goes there as a data URL: each is made once, shrunk to a tile's size (a few KB, not
 * the hundreds a 참고컷 weighs), and kept. They are made two at a time, and the card is told when some are ready, so a
 * long list never waits for all of them nor sends them all whole.
 */
const made = new Map<string, string>();
const waiting: Array<() => Promise<void>> = [];
const asked = new Set<string>();
let busy = 0, told: ReturnType<typeof setTimeout> | undefined;

function next(): void {
  while (busy < 2 && waiting.length) {
    const job = waiting.shift()!;
    busy++;
    void job().finally(() => { busy--; next(); });
  }
}

/** A blob shrunk to w × h, cropped to fill it: from the top for people (their faces), from the middle otherwise. */
async function shrink(blob: Blob, w: number, h: number, fromTop: boolean): Promise<string> {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const scale = Math.max(w / bitmap.width, h / bitmap.height), dw = bitmap.width * scale, dh = bitmap.height * scale;
    canvas.getContext('2d')?.drawImage(bitmap, (w - dw) / 2, fromTop ? 0 : (h - dh) / 2, dw, dh);
    return canvas.toDataURL('image/webp', 0.72);
  } finally { bitmap.close(); }
}

/**
 * The small picture kept under `key`, or '' while it is being made (or when there is none). `source` gives the
 * picture itself; `ready` is told, once for a burst, when pictures asked for here have been made.
 */
export function deckThumb(key: string, source: () => Promise<Blob | null>, ready: () => void, shape: 'person' | 'square' = 'square'): string {
  if (!key) return '';
  const kept = made.get(key);
  if (kept !== undefined) return kept;
  if (!asked.has(key)) {
    asked.add(key);
    waiting.push(async () => {
      try { const blob = await source(); made.set(key, blob && blob.size ? await shrink(blob, 120, shape === 'person' ? 160 : 120, shape === 'person') : ''); }
      catch { made.set(key, ''); }
      finally { asked.delete(key); clearTimeout(told); told = setTimeout(ready, 120); }
    });
    next();
  }
  return '';
}

/** A data URL (or any URL this context can read) as a blob. A data URL is read here: a host's page rules may not let it be fetched. */
export async function blobOf(url: string): Promise<Blob | null> {
  if (!url) return null;
  if (url.startsWith('data:')) {
    const [head, body] = url.split(',');
    return new Blob([Uint8Array.from(atob(body || ''), char => char.charCodeAt(0))], { type: /data:([^;,]+)/.exec(head || '')?.[1] || 'image/png' });
  }
  const answer = await fetch(url);
  return answer.ok ? answer.blob() : null;
}
