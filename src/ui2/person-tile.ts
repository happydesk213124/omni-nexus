import type { CharacterRecord } from '../core/types';
import { tileSprite } from './sprite-pictures';

type Photos = Pick<CharacterRecord, 'ref_hash' | 'ref_preview_url' | 'example_hash' | 'example_preview_url'>;

/** Only the two person lists use stand-ins. An empty string is a miss, undefined is still
 * loading. Stop there so one visible tile doesn't request every picture over the bridge. */
export function personTile(
  who: Parameters<typeof tileSprite>[0], index: number, photos: Photos,
  { current, base, pictures, byHash, changed, read = true }: {
    current: string; base: string; pictures: Map<string, string>;
    byHash: (hash: string) => string; changed: () => void; read?: boolean;
  },
): string {
  const photo = (hash = '', preview = ''): string | undefined => {
    if (hash && pictures.has(hash)) return pictures.get(hash);
    if (preview?.startsWith('data:image/')) {
      try {
        const [head, data] = preview.split(',');
        if (data) {
          if (!hash) return preview;
          const bytes = Uint8Array.from(atob(data), ch => ch.charCodeAt(0));
          const url = URL.createObjectURL(new Blob([bytes], {type: head!.slice(5).split(';')[0]}));
          pictures.set(hash, url);
          return url;
        }
      } catch { /* the original may still be available */ }
    }
    if (!hash || !read) return '';
    byHash(hash);
    return pictures.get(hash);
  };
  const sources = [
    () => photo(current),
    () => tileSprite(who, index, changed, read),
    () => photo(photos.ref_hash, photos.ref_preview_url),
    () => index ? photo(base) : '',
    () => index ? tileSprite(who, 0, changed, read) : '',
    () => photo(photos.example_hash, photos.example_preview_url),
  ];
  for (const source of sources) {
    const url = source();
    if (url !== '') return url ?? '';
  }
  return '';
}
