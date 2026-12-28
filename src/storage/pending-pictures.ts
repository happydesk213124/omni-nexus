import { dbg } from '../core/debug';
import { sessionIdHash } from '../core/util/text';
import { psGet, psSet } from './device-store';

// Only references live here. Images stay in their normal store and a new reply
// must never inherit b1 from a different message, even at the same list index.
const KEY = 'omniinline.pendingPictures';
const LIMIT = 300;
export type PictureSlot = { room: string; message: string; slot: string; tags: string };
type Entry = PictureSlot & { card: string };
let loaded: Promise<Map<string, Entry>> | undefined;
let tail = Promise.resolve();

export function pictureSlot(character: unknown, chat: unknown, message: unknown, slot: string, raw: string): PictureSlot | undefined {
  if (!character || !chat || !message || !slot || !raw) return;
  let normalized = raw.trim();
  try { normalized = JSON.stringify(JSON.parse(normalized)); } catch { /* position marker or broken block */ }
  const tags = sessionIdHash(normalized);
  return { room: JSON.stringify([String(character), String(chat)]), message: String(message), slot, tags };
}

const same = (a: PictureSlot, b: PictureSlot) => a.room === b.room && a.message === b.message && a.slot === b.slot;
function entries() {
  return loaded ??= psGet(KEY).then(raw => {
    const rows = new Map<string, Entry>();
    for (const row of Array.isArray(raw) ? raw.slice(-LIMIT) : []) {
      if (row && [row.card,row.room,row.message,row.slot,row.tags].every(v=>typeof v === 'string' && v)) rows.set(row.card, row);
    }
    return rows;
  }).catch(error => { loaded = undefined; throw error; });
}

export async function pendingPicture(slot: PictureSlot): Promise<string | undefined> {
  const rows = await entries();
  for (const row of rows.values()) if (same(row, slot) && row.tags === slot.tags) return row.card;
}

// Parallel image saves can finish out of order. A failed bookkeeping write
// must not prevent the original chat write or discard the in-memory retry.
function edit(change: (rows: Map<string, Entry>) => boolean): Promise<void> {
  return tail = tail.then(async () => {
    const rows = await entries();
    if (change(rows) && !await psSet(KEY, [...rows.values()])) throw Error('대기 그림 기록 저장 실패');
  }).catch(error => { dbg('wait.picture.save.fail', { message: String(error) }, 'warn'); });
}

export function rememberPicture(slot: PictureSlot, card: string): Promise<void> {
  return edit(rows => {
    for (const row of rows.values()) if (same(row, slot)) rows.delete(row.card);
    rows.set(card, { ...slot, card });
    if (rows.size > LIMIT) rows.delete(rows.keys().next().value!);
    return true;
  });
}

// Risu may change the streaming message ID when it completes the reply.
// Only move the exact cards of the validated reply, never all its neighbours.
export function settlePictures(cards: readonly string[], placed: ReadonlySet<string>, message?: string): Promise<void> {
  if (!cards.length) return Promise.resolve();
  return edit(rows => {
    let changed = false;
    for (const card of cards) {
      const row = rows.get(card);
      if (!row) continue;
      if (placed.has(card)) { rows.delete(card); changed = true; }
      else if (message && row.message !== message) { rows.set(card, { ...row, message }); changed = true; }
    }
    return changed;
  });
}
