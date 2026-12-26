import { risuHost } from '../core/host';
import { BlobUrlCache } from '../storage/blob-url-cache';

const cache = new BlobUrlCache(12 * 1024 * 1024);
const pending = new Map<string, Promise<string>>();
const paths = new WeakMap<HTMLElement, string>();
let root: ShadowRoot | undefined;
let observer: IntersectionObserver | undefined;
let generation = 0;
export function avatarRoot(value: ShadowRoot): void { root = value; }

export async function thumbnail(blob: Blob): Promise<Blob> {
  if (typeof createImageBitmap !== 'function') return blob;
  const image = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, 288 / Math.max(image.width, image.height));
    if (scale === 1) return blob;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return blob;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>(resolve => canvas.toBlob(b => resolve(b ?? blob), 'image/webp', 0.85));
  } finally { image.close(); }
}

async function load(path: string): Promise<string> {
  const raw = await risuHost()?.readImage?.(path);
  const bytes = raw instanceof Uint8Array ? raw : raw instanceof ArrayBuffer ? new Uint8Array(raw) : null;
  if (!bytes?.byteLength) return '';
  const blob = new Blob([bytes.slice()]);
  const small = await thumbnail(blob).catch(() => blob);
  const url = URL.createObjectURL(small);
  cache.set(path, url, Math.max(8192, small.size));
  return url;
}

const waiting = new Set<HTMLElement>();
let running = 0;
function drain(): void {
  while (running < 4 && waiting.size) {
    const pic = waiting.values().next().value!;
    waiting.delete(pic);
    const path = paths.get(pic);
    if (!pic.isConnected || !path) continue;
    const existing = cache.get(path);
    let task = pending.get(path);
    if (!task && !existing) {
      task = load(path).finally(() => pending.delete(path));
      pending.set(path, task);
    }
    running++;
    void (task ?? Promise.resolve(existing)).then(url => {
      if (!url || !pic.isConnected || paths.get(pic) !== path) return;
      pic.style.backgroundImage = `url("${url}")`;
      // Keep the shell's multi-selection controls.
      for (const node of [...pic.childNodes]) if (node.nodeType === 3) node.remove();
    }, () => {}).finally(() => { running--; drain(); });
  }
}

// Bind after the synchronous list render. A completed avatar updates only its tile.
export function showBotAvatars(images: Map<string, string>): void {
  const current = ++generation;
  queueMicrotask(() => {
    if (!root || current !== generation) return;
    observer?.disconnect();
    waiting.clear();
    observer = typeof IntersectionObserver === 'undefined' ? undefined : new IntersectionObserver(entries => {
      if (current !== generation) return;
      for (const entry of entries) {
        const pic = entry.target as HTMLElement;
        if (entry.isIntersecting) waiting.add(pic);
        else waiting.delete(pic);
      }
      drain();
    }, { rootMargin: '120px' });
    for (const tile of root.querySelectorAll<HTMLElement>('.item[data-arg]')) {
      const path = images.get(tile.dataset.arg || ''), pic = tile.querySelector<HTMLElement>('.pic');
      if (!path || !pic) continue;
      paths.set(pic, path);
      if (observer) observer.observe(pic);
      else waiting.add(pic);
    }
    drain();
  });
}
