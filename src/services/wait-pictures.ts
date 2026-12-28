import type { JobRequest } from '../core/types';
import { isBlockWaitId, waitSlotBlock } from '../domain/chat-bake';
import { getInlineWait } from '../storage/inline-wait-store';
import { pendingPicture, pictureSlot, rememberPicture, type PictureSlot } from '../storage/pending-pictures';
import { imageAssetRef } from '../storage/stores';

// Use the original input. A repair, an assigned line or a later costume change
// must not make the exact same pink slot look like a newly edited prompt.
async function slotFor(request: Partial<JobRequest>, id: string, source?: string) {
  if (isBlockWaitId(id)) {
    const raw = source ?? waitSlotBlock(request.inline_wait_block || '', id)?.body;
    return pictureSlot(request.character_id, request.chat_id, request.host_message_id, id, raw || '');
  }
  const saved = await getInlineWait(id);
  return pictureSlot(request.character_id || saved?.characterId, request.chat_id || saved?.chatId,
    request.host_message_id || saved?.hostMessageId, id, JSON.stringify([saved?.tagged, saved?.raw]));
}

export async function lookupWaitPicture(request: Partial<JobRequest>) {
  if (!request.inline_wait || request.defer_attachment) return;
  const slot = await slotFor(request, request.inline_wait);
  if (!slot) return;
  const card = await pendingPicture(slot);
  return { slot, card: card && await imageAssetRef(card) ? card : undefined };
}

export async function keepWaitPicture(request: JobRequest, card: string, wait: PictureSlot | undefined,
  pinkId: string | undefined, block: number | undefined, raw: string | undefined) {
  const slot = wait ?? (pinkId ? await slotFor(request, pinkId)
    : block ? await slotFor(request, 'b' + block, raw) : undefined);
  if (slot) await rememberPicture(slot, card);
}
