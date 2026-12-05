import { bytesToBase64, sniffImageMime } from '../core/util/bytes';
import { outlineLayer } from '../domain/emotion/outline';

/**
 * A sprite or a background goes to Risu's screen as a data URL (a blob URL the plugin
 * makes is its own, and Risu's sanitizer strips it), so every byte crosses the bridge
 * and is checked and decoded there: a 2 MB PNG per face made each new face a stall.
 * It goes at the size it is seen at, as WebP with its alpha (a tenth of the bytes or
 * less); where WebP cannot be written (Safari), a smaller PNG; never larger than the
 * original. Kept per file for the session.
 *
 * `outline` (a standing figure, 뷰어 › 테두리): its line is drawn in here, under the picture, once (see
 * domain/emotion/outline.ts); kept per file and line, so turning it another way makes it again.
 */
const made = new Map<string, string>();
const KEEP = 60;
export async function screenImage(path: string, bytes: Uint8Array, box: { width: number; height: number; quality: number }, outline = ''): Promise<string> {
  const slot = outline ? `${path}|${outline}` : path, hit = made.get(slot);
  if (hit) return hit;
  let url = '';
  try {
    if (typeof createImageBitmap === 'function' && typeof OffscreenCanvas === 'function') {
      const bitmap = await createImageBitmap(new Blob([bytes.slice()]));
      const scale = Math.min(1, box.width / bitmap.width, box.height / bitmap.height);
      const width = Math.max(1, Math.round(bitmap.width * scale)), height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = new OffscreenCanvas(width, height), context = canvas.getContext('2d');
      if (context) {
        context.drawImage(bitmap, 0, 0, width, height);
        const lined = outline ? outlineLayer(context.getImageData(0, 0, width, height).data, width, height, outline) : null;
        // The line under the picture, on a canvas its margin larger: put in as it is, the picture drawn over it in its place.
        let out = canvas;
        if (lined) {
          out = new OffscreenCanvas(lined.width, lined.height);
          const under = out.getContext('2d');
          if (under) { under.putImageData(new ImageData(lined.layer, lined.width, lined.height), 0, 0); under.drawImage(bitmap, lined.pad, lined.pad, width, height); }
          else out = canvas;
        }
        const blob = await out.convertToBlob({ type: 'image/webp', quality: box.quality });
        if (out !== canvas) { out.width = 0; out.height = 0; }
        // With its line it goes even when larger: the original has none.
        if (blob.size < bytes.byteLength || lined) url = `data:${blob.type || 'image/png'};base64,${bytesToBase64(new Uint8Array(await blob.arrayBuffer()))}`;
      }
      bitmap.close();
    }
  } catch { url = ''; }
  if (!url) url = `data:${sniffImageMime(bytes) || 'image/png'};base64,${bytesToBase64(bytes)}`;
  made.set(slot, url);
  while (made.size > KEEP) made.delete(made.keys().next().value!);
  return url;
}
/** The picture as made already for the screen (its file need not be read again); undefined when it never was, or was let go. */
export const screenImageKept = (path: string, outline = ''): string | undefined => made.get(outline ? `${path}|${outline}` : path);
/** A picture read from its file (its reply too old for the chat to draw it): enough for full screen on a phone. */
export const PICTURE_BOX = { width: 1080, height: 1600, quality: 0.86 };
/** A standing figure fills at most the stage's height: this much is enough on a phone's dense screen. */
export const SPRITE_BOX = { width: 700, height: 1000, quality: 0.86 };
/** A background is blurred behind the cast: small and lighter still. */
export const BACKGROUND_BOX = { width: 960, height: 660, quality: 0.7 };
