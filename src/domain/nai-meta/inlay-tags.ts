import { gzipSync } from 'fflate/browser';
import { asU8, isWebpBytes, sniffImageMime, type BytesLike } from '../../core/util/bytes';
import { decodeImage, drawToCanvas } from '../../core/util/image';
import { webpQualityPercent } from '../nai/image-output';
import { COMFY_PNGINFO_KEY, type GenerationImageData } from './generation-data';
import { writeInlayText } from './png-generation-chunk';
import { writeStealthAlphaLsb } from './stealth';

function alphaPayload(recipe: unknown) {
  const encoder = new TextEncoder();
  const body = gzipSync(encoder.encode(JSON.stringify({Comment:recipe})), {level: 1});
  const magic = encoder.encode('stealth_pngcomp');
  const payload = new Uint8Array(magic.length + 4 + body.length);
  payload.set(magic);
  new DataView(payload.buffer).setUint32(magic.length, body.length * 8);
  payload.set(body, magic.length + 4);
  return payload;
}

/** Write alpha before the single canvas encode. A later resize would scramble
 * the column order, so match Risu's pixel budget when embedding a recipe. */
export async function encodeInlayImage(bytes: BytesLike, data?: GenerationImageData, webpQuality?: number): Promise<Uint8Array> {
  const src = asU8(bytes);
  const image = await decodeImage(src, sniffImageMime(src), true);
  if (!image) throw new Error('No image decoder');
  const scale = data ? Math.min(1, Math.sqrt(1024 * 1024 / (image.width * image.height))) : 1;
  const w = Math.floor(image.width * scale), h = Math.floor(image.height * scale);
  const drawn = (() => {
    try { return drawToCanvas(image, w, h, true); }
    finally { image.close(); }
  })();
  if (!drawn) throw new Error('No image canvas');
  try {
    const payload = data && alphaPayload(data.recipe);
    if (payload && payload.length * 8 <= w * h) {
      // The payload affects only the first few columns. Avoid an extra full-frame readback.
      const cols = Math.ceil(payload.length * 8 / h);
      const ctx = drawn.canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
      const pixels = ctx.getImageData(0, 0, cols, h);
      const rgba = new Uint8Array(pixels.data.buffer, pixels.data.byteOffset, pixels.data.byteLength);
      writeStealthAlphaLsb(rgba, cols, h, payload);
      ctx.putImageData(pixels, 0, 0);
    }
    const type = webpQuality === undefined ? 'image/png' : 'image/webp';
    const quality = webpQuality === undefined ? undefined : webpQualityPercent(webpQuality) / 100;
    const blob = drawn.kind === 'offscreen'
      ? await drawn.canvas.convertToBlob({type,quality})
      : await new Promise<Blob | null>(resolve => drawn.canvas.toBlob(resolve,type,quality));
    if (!blob?.size) throw new Error('No inlay image');
    const out = new Uint8Array(await blob.arrayBuffer());
    if (webpQuality !== undefined) {
      if (!isWebpBytes(out)) throw new Error('WebP encoding unavailable');
      return out;
    }
    if (!data) return out;
    // Risu can flatten the alpha plane for WebP. Its metadata preservation
    // option carries this same Comfy-compatible key through PNG or WebP EXIF.
    const json = JSON.stringify(data).replace(/[^\x20-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4,'0'));
    return writeInlayText(out, COMFY_PNGINFO_KEY, json);
  } finally {
    drawn.canvas.width = drawn.canvas.height = 0;
  }
}
