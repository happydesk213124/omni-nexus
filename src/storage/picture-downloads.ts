import { sniffImageMime } from '../core/util/bytes';
import { imageDimensions } from '../domain/nai/image-output';

// A browser may silently decline an automatic download. Keep the paid bytes
// for a second user-initiated click, never another generation or host write.
const files = new Map<number, { blob: Blob; name: string; label: string; expires: number; url?: string }>();
const budget = 96 * 1024 * 1024;
const lifetime = 30 * 60_000;
let serial = 0;
let expiry: ReturnType<typeof setTimeout> | undefined;

function prune(): void {
  clearTimeout(expiry);
  let size = [...files.values()].reduce((sum, file) => sum + file.blob.size, 0);
  for (const [key, file] of files) {
    if (file.expires > Date.now() && (files.size === 1 || (files.size <= 32 && size <= budget))) {
      expiry = setTimeout(prune, Math.max(1, file.expires - Date.now()));
      return;
    }
    if (file.url) URL.revokeObjectURL(file.url);
    files.delete(key);
    size -= file.blob.size;
  }
}

export function recentPictureFiles(): Array<{ key: number; label: string }> {
  return [...files].reverse().map(([key, { label }]) => ({ key, label }));
}

export function clearPictureFiles(): void {
  clearTimeout(expiry);
  for (const file of files.values()) if (file.url) URL.revokeObjectURL(file.url);
  files.clear();
}

export function downloadPictureFile(key: number): boolean {
  const file = files.get(key);
  if (!file || file.expires <= Date.now()) return false;
  try {
    const link = document.createElement('a');
    const url = file.url ??= URL.createObjectURL(file.blob);
    try {
      link.href = url;
      link.download = file.name;
      document.body.append(link);
      link.click();
      return true;
    } finally {
      link.remove();
    }
  } catch { return false; }
}

export function offerPictureFile(bytes: ArrayBuffer, kind: 'original' | 'upscale', shot?: number) {
  const key = ++serial, now = new Date(Date.now()), dims = imageDimensions(bytes);
  const mime = sniffImageMime(bytes), ext = mime === 'image/webp' ? 'webp' : 'png';
  const time = now.toTimeString().slice(0, 8);
  const title = kind === 'original' ? 'PNG 원본' : '두 배 확대';
  const label = [time, shot ? shot + '번' : '', title, dims ? dims.width + '×' + dims.height : '', ext.toUpperCase()].filter(Boolean).join(' · ');
  const name = ['omni', kind, now.getTime(), shot, key].filter(Boolean).join('-') + '.' + ext;
  files.set(key, { name, label, blob: new Blob([bytes], { type: mime }), expires: now.getTime() + lifetime });
  prune();
  return { downloadOnly: true, requested: downloadPictureFile(key) };
}
