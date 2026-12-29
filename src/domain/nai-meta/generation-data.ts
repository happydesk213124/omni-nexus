import { asU8, isPngBytes, isWebpBytes, u8ToArrayBuffer, type BytesLike } from '../../core/util/bytes.ts';
import { pngChunks, PNG_GENERATION_CHUNK, writePngGenerationChunk } from './png-generation-chunk.ts';
import { safeGenerationRecipe } from './safe-recipe.ts';
import { webpExifTextMap } from './webp-exif.ts';

/** Array position corresponds to the generation recipe's character slot. */
export interface GenerationCharacterAssociation {
  scope: string; id: string; name: string;
  costume?: string;
  wear_state?: string;
}
export interface GenerationImageData {
  version: 1;
  recipe: unknown;
  characters: GenerationCharacterAssociation[];
  /** Unix milliseconds supplied by the generation caller, not the encode time. */
  generatedAt: number | null;
}
const tag = 'onxD';
/**
 * The same data as ComfyUI writes it for us: sent with the request as `extra_pnginfo`, its save nodes put every key
 * into the file they write (a PNG `tEXt` chunk named by the key; in a WebP, an EXIF string `key:json`). The file is
 * then stored exactly as ComfyUI delivered it and still carries its recipe.
 */
export const COMFY_PNGINFO_KEY = 'omni_nexus';
const latin1 = (bytes: Uint8Array): string => { let out = ''; for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return out; };
/** ComfyUI's copy, or null: written by another program, so anything odd in it is no data rather than an error. */
function readComfyWritten(src: Uint8Array): GenerationImageData | null {
  try {
    let json = '';
    if (isPngBytes(src)) {
      const head = `${COMFY_PNGINFO_KEY}\0`;
      const chunk = pngChunks(src).find(c => c.name === 'tEXt' && c.data.length > head.length && latin1(c.data.subarray(0, head.length)) === head);
      if (chunk) json = latin1(chunk.data.subarray(head.length));
    } else {
      const exif = chunks(src).find(c => c.name === 'EXIF');
      const text = exif ? latin1(exif.data) : '', at = text.indexOf(`${COMFY_PNGINFO_KEY}:{`);
      if (at >= 0) { const from = at + COMFY_PNGINFO_KEY.length + 1, end = text.indexOf('\0', from); json = text.slice(from, end < 0 ? undefined : end); }
      else if (exif && text.includes(COMFY_PNGINFO_KEY)) {
        const comment = webpExifTextMap(src).UserComment;
        const value = comment && JSON.parse(comment)?.[COMFY_PNGINFO_KEY];
        if (typeof value === 'string') json = value;
      }
    }
    return json && json.length <= maxPayload ? validate(JSON.parse(json)) : null;
  } catch { return null; }
}
const maxPayload = 16 * 1024 * 1024;
const decoder = new TextDecoder('utf-8', { fatal: true });
const encoder = new TextEncoder();

function chunks(bytes: Uint8Array): Array<{ name: string; start: number; end: number; data: Uint8Array }> {
  if (!isWebpBytes(bytes) || bytes.length < 12) throw new Error('Expected WebP RIFF');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(4, true) + 8 !== bytes.length) throw new Error('Invalid RIFF size');
  const result = [];
  let start = 12;
  while (start < bytes.length) {
    if (start + 8 > bytes.length) throw new Error('Truncated RIFF header');
    const size = view.getUint32(start + 4, true);
    const end = start + 8 + size + (size & 1);
    if (end > bytes.length) throw new Error('Truncated RIFF chunk');
    result.push({ name: String.fromCharCode(...bytes.subarray(start, start + 4)), start, end,
      data: bytes.subarray(start + 8, start + 8 + size) });
    start = end;
  }
  return result;
}

function validate(raw: unknown): GenerationImageData {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid generation metadata');
  const v = raw as GenerationImageData;
  if (v.version !== 1 || !Object.prototype.hasOwnProperty.call(v, 'recipe') || !Array.isArray(v.characters)
    || !(v.generatedAt === null || (Number.isFinite(v.generatedAt) && v.generatedAt >= 0))
    || v.characters.some(c => !c || typeof c.scope !== 'string' || typeof c.id !== 'string' || typeof c.name !== 'string'
      || (c.costume !== undefined && (typeof c.costume !== 'string' || c.costume.length > 4000))
      || (c.wear_state !== undefined && (typeof c.wear_state !== 'string' || c.wear_state.length > 40)))) {
    throw new Error('Invalid generation metadata schema');
  }
  return v;
}

/** Strict reader: malformed/unsupported owned chunks must not silently disappear. */
export function readGenerationImageData(bytes: BytesLike): GenerationImageData | null {
  const src = asU8(bytes);
  if (!isWebpBytes(src) && !isPngBytes(src)) return null;
  const found = isPngBytes(src) ? pngChunks(src).filter(c => c.name === PNG_GENERATION_CHUNK) : chunks(src).filter(c => c.name === tag);
  if (!found.length) return readComfyWritten(src);
  if (found.length !== 1 || found[0]!.data.length > maxPayload) throw new Error('Invalid generation chunk');
  return validate(JSON.parse(decoder.decode(found[0]!.data)));
}

/** The data as it is stored: the recipe's known fields only, each character's known fields only. */
export function storedGenerationImageData(metadata: GenerationImageData): GenerationImageData {
  return { version: 1, recipe: safeGenerationRecipe(metadata.recipe),
    characters: metadata.characters.map(({ scope, id, name, costume, wear_state }) => ({ scope, id, name,
      ...(costume !== undefined ? { costume } : {}), ...(wear_state !== undefined ? { wear_state } : {}) })), generatedAt: metadata.generatedAt };
}

/** WebP allows unknown RIFF chunks; image/EXIF/XMP chunks remain byte-identical.
 * https://developers.google.com/speed/webp/docs/riff_container#unknown_chunks
 */
export function writeGenerationImageData(bytes: BytesLike, metadata: GenerationImageData): ArrayBuffer {
  validate(metadata);
  const src = asU8(bytes);
  // Reject a future version instead of replacing data we do not understand.
  readGenerationImageData(src);
  metadata = storedGenerationImageData(metadata);
  const body = encoder.encode(JSON.stringify(metadata));
  if (body.length > maxPayload) throw new Error('Generation metadata too large');
  if (isPngBytes(src)) {
    const out = writePngGenerationChunk(src, body);
    if (JSON.stringify(readGenerationImageData(out)) !== JSON.stringify(metadata)) throw new Error('Metadata round-trip failed');
    return u8ToArrayBuffer(out);
  }
  const parsed = chunks(src);
  const keep = parsed.filter(c => c.name !== tag);
  const length = 12 + keep.reduce((n, c) => n + c.end - c.start, 0) + 8 + body.length + (body.length & 1);
  if (length > 0xfffffffe) throw new Error('WebP too large');
  const out = new Uint8Array(length);
  out.set(src.subarray(0, 12));
  const view = new DataView(out.buffer);
  view.setUint32(4, length - 8, true);
  let offset = 12;
  for (const c of keep) { out.set(src.subarray(c.start, c.end), offset); offset += c.end - c.start; }
  out.set(encoder.encode(tag), offset);
  view.setUint32(offset + 4, body.length, true);
  out.set(body, offset + 8);
  const verified = readGenerationImageData(out);
  if (JSON.stringify(verified) !== JSON.stringify(metadata)) throw new Error('Metadata round-trip failed');
  return u8ToArrayBuffer(out);
}
