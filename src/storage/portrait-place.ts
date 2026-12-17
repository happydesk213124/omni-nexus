import { risuHost } from '../core/host';

// The speaker and picture belong to the chat. Only the placement belongs to the device.
const KEY = 'omni.emotion.popup.place';
interface Place { x: number; y: number; width: number }
let last: Place | undefined;
let writing = Promise.resolve();

export async function loadPortraitPlace(): Promise<Place | undefined> {
  if (last) return last;
  const store = await risuHost()?.getLocalPluginStorage?.();
  const saved = await store?.getItem<Partial<Place>>(KEY);
  if (saved && typeof saved.x === 'number' && saved.x >= 0 && saved.x <= 1
    && typeof saved.y === 'number' && saved.y >= 0 && saved.y <= 1
    && typeof saved.width === 'number' && Number.isFinite(saved.width) && saved.width > 0) {
    last ??= { x: saved.x, y: saved.y, width: saved.width };
  }
  return last;
}

export function savePortraitPlace(place: Place): void {
  last = place;
  writing = writing.then(async () => {
    const store = await risuHost()?.getLocalPluginStorage?.();
    await store?.setItem(KEY, place);
  }).catch(error => console.warn('Omni emotion popup position', error));
}
