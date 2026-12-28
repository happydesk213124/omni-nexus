import { sessionIdHash } from '../core/util/text';

// A retry belongs to this plugin instance only. The picture itself stays in
// its normal store. Bound abandoned slots even if the chat is never reopened.
const LIMIT = 300;
export type PictureSlot = { room: string; message: string; slot: string; tags: string };
const pending = new Map<string, PictureSlot>();

export function pictureSlot(character: unknown, chat: unknown, message: unknown, slot: string, raw: string): PictureSlot | undefined {
  if (!character || !chat || !message || !slot || !raw) return;
  let normalized = raw.trim();
  try { normalized = JSON.stringify(JSON.parse(normalized)); } catch { /* position marker or broken block */ }
  const tags = sessionIdHash(normalized);
  return { room: JSON.stringify([String(character), String(chat)]), message: String(message), slot, tags };
}

const same = (a: PictureSlot, b: PictureSlot) => a.room === b.room && a.message === b.message && a.slot === b.slot;

export function pendingPicture(slot: PictureSlot): string | undefined {
  for (const [card, row] of pending) if (same(row, slot) && row.tags === slot.tags) return card;
}

export function rememberPicture(slot: PictureSlot, card: string): void {
  for (const [id, row] of pending) if (same(row, slot)) pending.delete(id);
  pending.set(card, slot);
  if (pending.size > LIMIT) pending.delete(pending.keys().next().value!);
}

// Risu may change the streaming message ID when it completes the reply.
// Only move the exact cards of the validated reply, never all its neighbours.
export function settlePictures(cards: readonly string[], placed: ReadonlySet<string>, message?: string): void {
  for (const card of cards) {
    if (placed.has(card)) pending.delete(card);
    else if (message) {
      const row = pending.get(card);
      if (row) row.message = message;
    }
  }
}
