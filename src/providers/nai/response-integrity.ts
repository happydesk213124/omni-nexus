import { isPngBytes, isWebpBytes } from '../../core/util/bytes';
import { findZipEocdOffset, readU16LE, readU32LE } from '../../core/util/zip';

// nativeFetch can expose either Headers or a plain object. With HTTP compression
// the header describes the wire bytes, not the decoded body returned by fetch.
export function responseLength(headers: unknown): number | null {
  if (!headers || typeof headers !== 'object') return null;
  const get = (name: string) => {
    const fields = headers as Record<string, unknown>;
    if (typeof fields.get === 'function') return fields.get(name.toLowerCase()) ?? fields.get(name);
    return fields[name.toLowerCase()] ?? fields[name];
  };
  try {
    const encoding = get('Content-Encoding');
    if (encoding && String(encoding).toLowerCase() !== 'identity') return null;
    const size = Number(get('Content-Length'));
    return Number.isSafeInteger(size) && size > 0 ? size : null;
  } catch { return null; }
}

// Only a positive format check may substitute for a missing stream close.
// Other binary responses (embeddings, DB files, etc.) need EOF or a byte count.
export function fileComplete(bytes: Uint8Array, ended = false): boolean | undefined {
  const size = bytes.length;
  if (isPngBytes(bytes)) {
    return size >= 20 && readU32LE(bytes,size-12) === 0 && readU32LE(bytes,size-8) === 0x444e4549
      && readU32LE(bytes,size-4) === 0x826042ae;
  }
  if (isWebpBytes(bytes)) return readU32LE(bytes,4) + 8 === size;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return bytes[size-2] === 0xff && bytes[size-1] === 0xd9;
  }
  if (size >= 4 && readU32LE(bytes,0) === 0x04034b50) {
    // The decoder also supports one local entry without a central directory.
    // Only accept it at EOF/declared length, never while waiting for more ZIP data.
    if (ended && size >= 30 && !(readU16LE(bytes,6) & 8)) {
      const dataStart = 30 + readU16LE(bytes,26) + readU16LE(bytes,28);
      const compressed = readU32LE(bytes,18);
      if (compressed > 0 && dataStart + compressed === size) return true;
    }
    const end = findZipEocdOffset(bytes);
    return end >= 0 && end + 22 + readU16LE(bytes,end+20) === size
      && readU32LE(bytes,end+16) + readU32LE(bytes,end+12) === end;
  }
  return undefined;
}
