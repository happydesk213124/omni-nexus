import { dbg } from '../core/debug';
import { sleep } from '../core/util/async';
import { BAKE_ATTEMPTS } from '../domain/jobs/timeouts';
import { insertAtAnalysisLine, analysisBody } from '../domain/prompt/message-body';
import { rebracketInlineBlocks, replaceInlineShotBlock, stripInlineCastBlocks, stripOpenInlineShotBlock } from '../domain/prompt/inline-shots';
import { inlineBracket, inlineTag } from '../domain/prompt/inline-shot-pattern';
import { streamLineRange } from '../domain/prompt/stream-lines';
import { measureWrite } from '../core/write-metrics';
/**
 * Write / strip `[[@inray::cardId::inxshot_…]]` on one Risu chat message.
 */
import { pendingNotesForChat, serializeSessionStorage } from '../storage/chat-session-store';
import { flushShotAssets } from '../storage/shot-character';
import { settlePictures } from '../storage/pending-pictures';
import { noteChatWritten } from '../storage/current-bot';
import { characterDirectory, directoryWarm } from '../storage/character-directory';
import { risuHost } from '../core/host';
import { toInt } from '../core/util/text';
import { appendBakeRevision, bakeTokenForCard, waitToken, bakeDimensions, spinnerDimensions, spinnerToken, attachBakeToSpinner, stripBakedReferences, parkSpinners, removeJobSpinners, replaceBakeTokenCard, replaceWaitToken, takeBakeTokenOutForCard, stripBakeTokens, stripBakeTokensExceptJobs, stripWaitSlots, waitSlotBlock, waitTokenDimensions } from '../domain/chat-bake';
import { isShotAssetName, shotAssetName } from '../domain/gallery/shot-assets';
import { normalizeInlineChatTextSide } from '../domain/inline-chat';
import { applyBakeTokensToBody, insertSnippetAtStrippedLine, chatBodyLineCount, probeDataUrlPixelSize } from '../ui-contract/viewer-core';
import { getConfig } from './context';
import { messageBaked } from './bake-events';
import type { BakeDimensions } from '../domain/chat-bake';
import { withInlayRefs } from '../domain/chat-bake';
import type { TaggerResult } from '../core/types';
import { imageAssetRef, imageMeta, imagePng, idbGet } from '../storage/stores';
import { ensureInrayDisplayModule } from '../storage/inray-display-module';
import { messageControlsOf } from '../domain/message-controls';

export type BakeCardRow = {
  id?: unknown;
  line?: unknown;
  width?: number;
  height?: number;
};

type BakeIssue = 'no_asset' | 'no_slot' | 'slot_changed' | 'target_changed' | 'write_failed' | 'unconfirmed' | 'partial';

/** Only counts from the existing write/readback. Never inspect chat again just for diagnostics. */
export function traceBake(mode: 'wait' | 'inline' | 'direct' | 'spinner', total: number, placed: number,
  issue: BakeIssue = 'partial', attempts?: number): void {
  if (!total) return;
  const ok = placed === total;
  dbg('chat.bake', { mode, total, placed, reason: ok ? 'ok' : issue, attempts, background: true }, ok ? 'info' : 'warn');
}

/** Completion uses metadata only; explicit bake/reroll may hydrate an asset after reload. */
async function dimensionsForCard(cardId: string, supplied?: Partial<BakeDimensions>, readImage = false): Promise<BakeDimensions | undefined> {
  const explicit = bakeDimensions(supplied?.width, supplied?.height);
  if (explicit) return explicit;
  const card = await idbGet('cards', cardId);
  let meta: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(String(card?.meta_json || '{}'));
    if (parsed && typeof parsed === 'object') meta = parsed as Record<string, unknown>;
  } catch { /* Older cards may have no generation metadata. */ }
  const runtime = bakeDimensions(meta.width, meta.height) || bakeDimensions(card?.width, card?.height);
  if (runtime) return runtime;
  const image = await imageMeta(cardId);
  const indexed = bakeDimensions(image?.location.width, image?.location.height);
  if (indexed || !readImage) return indexed;
  const pixels = await imagePng(cardId);
  if (!pixels) return undefined;
  // Reuse the existing PNG/JPEG/WebP probe; encode only its bounded header, not the image.
  const header = new Uint8Array(pixels, 0, Math.min(512, pixels.byteLength));
  const size = probeDataUrlPixelSize('data:image/png;base64,' + btoa(String.fromCharCode(...header)));
  if (size) return bakeDimensions(size.w, size.h);
  // Hydration may restore recipe dimensions even when the bounded header cannot find JPEG SOF.
  return dimensionsForCard(cardId);

}

function chatMessageList(chat: Record<string, unknown>): Record<string, unknown>[] {
  const raw = chat.message ?? chat.messages;
  return Array.isArray(raw) ? raw.filter((row) => row && typeof row === 'object') as Record<string, unknown>[] : [];
}

function messageBody(msg: Record<string, unknown>): string {
  if (typeof msg.data === 'string') return msg.data;
  if (typeof msg.saying === 'string') return msg.saying;
  return '';
}

function setMessageBody(msg: Record<string, unknown>, text: string): void {
  if (typeof msg.data === 'string' || !('saying' in msg)) msg.data = text;
  else msg.saying = text;
}

async function loadTargetChat(
  charIndex: number,
  chatIndex: number,
  snapshot?: Record<string, unknown>,
): Promise<{ host: NonNullable<ReturnType<typeof risuHost>>; chat: Record<string, unknown> } | null> {
  const host = risuHost();
  if (!host || typeof host.getChatFromIndex !== 'function' || typeof host.setChatToIndex !== 'function') {
    return null;
  }
  if (charIndex < 0 || chatIndex < 0) return null;
  const chat = snapshot ?? await host.getChatFromIndex(charIndex, chatIndex);
  if (!chat || typeof chat !== 'object') return null;
  return { host, chat: chat as Record<string, unknown> };
}

async function writeChat(
  host: NonNullable<ReturnType<typeof risuHost>>,
  charIndex: number,
  chatIndex: number,
  chat: Record<string, unknown>,
  opts: { refreshAssets?: boolean; messageIndex: number; previousBody: string; scrollSlot?: { waitId: string; cardId: string }; flush?: boolean },
): Promise<void> {
  // The tokens this write bakes name shots that must be registered first: the
  // waiting ones go out now, in one character write. Only this bot's registration can fail this bake.
  // `flush: false`: a write that bakes no token (a job's spinners put up or taken down). It wrote the bot there and
  // then, for the people the job had just registered, and again at the bake: two whole-bot writes, and the bot the
  // job held was let go by the first. What waits goes out with the bake, or when the job ends.
  if (opts.flush !== false) await flushShotAssets(charIndex);
  const work = async () => {
    // Character asset registration refreshes host lookup without toggling modules.
    await serializeSessionStorage(async () => {
      const fresh = await host.getChatFromIndex!(charIndex, chatIndex) as Record<string, unknown>;
      if (!fresh || (chat.id && fresh.id !== chat.id)) throw new Error('Chat changed during bake');
      const messages = chatMessageList(fresh);
      const target = messages[opts.messageIndex];
      if (!target || messageBody(target) !== opts.previousBody) throw new Error('Message changed during bake');
      const original = chatMessageList(chat)[opts.messageIndex];
      if (String(original?.chatId || original?.id || '') !== String(target.chatId || target.id || '')) throw new Error('Message identity changed during bake');
      setMessageBody(target, messageBody(chatMessageList(chat)[opts.messageIndex]));
      if (Array.isArray(fresh.message)) fresh.message = messages;
      else fresh.messages = messages;
      // The inlay pictures this chat's tokens name, said in a chat variable the way Risu reads them (withInlayRefs).
      const vars = withInlayRefs(fresh.scriptstate, messages.map(messageBody));
      if (vars) fresh.scriptstate = vars;
      // The session note's waiting changes ride this write: one chat write, one redraw.
      const note = pendingNotesForChat(fresh, charIndex);
      if (note) fresh.localLore = note.localLore;
      await measureWrite('chat','image-tokens',()=>host.setChatToIndex!(charIndex, chatIndex, fresh));
      // A bot a job holds was read before this write: its copy of the chat is this one now (its note with it), or a
      // later block of the reply would read the note as it was and write an earlier block's outfits away.
      noteChatWritten(charIndex, chatIndex, fresh);
      note?.done();
    });
  };
  const bridge = (globalThis as typeof globalThis & {
    __INLAY_SCROLL_HOLD__?: (work: () => Promise<void>, options?: {requireMutation:boolean; slot?: {index:number; waitId:string; cardId:string}}) => Promise<void>;
  }).__INLAY_SCROLL_HOLD__;
  // A tapped slot holds its own place: the image that replaces it stays where the reader looked.
  const slot = opts.scrollSlot ? { slot: { index: opts.messageIndex, ...opts.scrollSlot } } : {};
  if (getConfig().card?.scroll_hold && typeof bridge === 'function') await bridge(work,{requireMutation:true,...slot});
  else await work();
  messageBaked({ charIndex, chatIndex, messageIndex: opts.messageIndex });
  const repaint = Reflect.get(globalThis, '__OMNI_REPAINT_FANS__');
  if (typeof repaint === 'function') void Promise.resolve(repaint()).catch(() => {});
}

export async function bakeCardsIntoChatMessage(opts: {
  charIndex: number;
  chatIndex: number;
  messageIndex: number;
  cards: BakeCardRow[];
  analysisLines?: boolean;
  hostMessageId?: string;
  expectedPrefix?: string;
}): Promise<boolean> {
  const missed = () => { traceBake('direct', opts.cards.length, 0, 'target_changed'); return false; };
  const loaded = await loadTargetChat(opts.charIndex, opts.chatIndex);
  if (!loaded) return missed();
  await ensureInrayDisplayModule(getConfig().card?.persist_chat_images_folded === true, getConfig().card?.inline_chat_scale_pct, messageControlsOf(getConfig().card, getConfig().nai));
  const messages = chatMessageList(loaded.chat);
  const idx = Math.floor(Number(opts.messageIndex));
  if (!Number.isFinite(idx) || idx < 0 || idx >= messages.length) return missed();
  const msg = messages[idx]!;
  if (opts.hostMessageId && String(msg.chatId || msg.id || '') !== opts.hostMessageId) return missed();
  if (opts.expectedPrefix && !analysisBody(messageBody(msg)).startsWith(opts.expectedPrefix)) return missed();
  const side = normalizeInlineChatTextSide(getConfig().card?.inline_chat_text_side);
  const placements: Array<{ line: number; cardId: string; assetName: string; dimensions?: BakeDimensions }> = [];
  for (const card of opts.cards) {
    const cardId = String(card?.id || '');
    const line = Math.floor(Number(card?.line));
    if (!cardId || !Number.isFinite(line) || line < 1) continue;
    const asset = await imageAssetRef(cardId);
    if (!asset?.path) continue;
    const assetName = isShotAssetName(asset.name) ? asset.name : shotAssetName(cardId, 'webp');
    if (!assetName) continue;
    placements.push({ line, cardId, assetName, dimensions: await dimensionsForCard(cardId, card, true) });
  }
  const previousBody = messageBody(msg);
  let next = opts.analysisLines ? stripBakeTokens(previousBody) : applyBakeTokensToBody(previousBody, placements, side);
  if (opts.analysisLines) for (const row of placements.slice().sort((a,b)=>b.line-a.line)) {
    next = insertAtAnalysisLine(next, row.line, side, bakeTokenForCard(row.cardId,row.assetName,row.dimensions));
  }
  for (const row of placements) {
    if (row.dimensions) next = replaceBakeTokenCard(next, row.cardId, row.cardId, row.assetName, row.dimensions);
  }
  if (next === messageBody(msg)) {
    traceBake('direct', opts.cards.length, placements.length);
    return placements.length > 0;
  }
  setMessageBody(msg, next);
  messages[idx] = msg;
  if (Array.isArray(loaded.chat.message)) loaded.chat.message = messages;
  else loaded.chat.messages = messages;
  await writeChat(loaded.host, opts.charIndex, opts.chatIndex, loaded.chat, { refreshAssets: true, messageIndex: idx, previousBody });
  traceBake('direct', opts.cards.length, placements.length);
  return true;
}

export async function stripBakedImagesFromChatMessage(opts: {
  charIndex: number;
  chatIndex: number;
  messageIndex: number;
}): Promise<boolean> {
  const loaded = await loadTargetChat(opts.charIndex, opts.chatIndex);
  if (!loaded) return false;
  const messages = chatMessageList(loaded.chat);
  const idx = Math.floor(Number(opts.messageIndex));
  if (!Number.isFinite(idx) || idx < 0 || idx >= messages.length) return false;
  const msg = messages[idx]!;
  const prev = messageBody(msg);
  const next = stripBakedReferences(prev).replace(/\[\[@inrayspinner::[^\]]+\]\]/g, '');
  if (next === prev) return false;
  setMessageBody(msg, next);
  messages[idx] = msg;
  if (Array.isArray(loaded.chat.message)) loaded.chat.message = messages;
  else loaded.chat.messages = messages;
  await writeChat(loaded.host, opts.charIndex, opts.chatIndex, loaded.chat, { messageIndex: idx, previousBody: prev });
  return true;
}

/** ✕ on a picture in the chat: that one picture out of its message (takeBakeTokenOutForCard). false when it is not there. */
export async function removeBakedCardFromChatMessage(opts: { charIndex: number; chatIndex: number; messageIndex: number; cardId: string }): Promise<boolean> {
  const loaded = await loadTargetChat(opts.charIndex, opts.chatIndex);
  if (!loaded) return false;
  const messages = chatMessageList(loaded.chat);
  const idx = Math.floor(Number(opts.messageIndex));
  if (!Number.isFinite(idx) || idx < 0 || idx >= messages.length) return false;
  const msg = messages[idx]!;
  const prev = messageBody(msg);
  const next = takeBakeTokenOutForCard(prev, opts.cardId);
  if (next === prev) return false;
  setMessageBody(msg, next);
  messages[idx] = msg;
  if (Array.isArray(loaded.chat.message)) loaded.chat.message = messages;
  else loaded.chat.messages = messages;
  await writeChat(loaded.host, opts.charIndex, opts.chatIndex, loaded.chat, { messageIndex: idx, previousBody: prev });
  return true;
}

export async function rewriteBakedCardInChatMessage(opts: {
  charIndex: number;
  chatIndex: number;
  messageIndex: number;
  prevCardId: string;
  nextCardId: string;
  history?: boolean;
  pin?: boolean;
  replaceLatest?: boolean;
  characterId?: string;
  chatId?: string;
  width?: number;
  height?: number;
}): Promise<boolean> {
  if (opts.characterId && opts.chatId) {
    const find=async(fresh:boolean)=>(await characterDirectory({fresh}) || []).flatMap(row=> {
      if((row.chaId || row.id)!==opts.characterId)return [];
      return row.chats.flatMap(chat=>(chat.id || chat.chatId)===opts.chatId?[{ci:row.index,ti:chat.index}]:[]);
    });
    const warm=directoryWarm();
    let matches=await find(false);
    if(matches.length!==1 && warm)matches=await find(true);
    if(matches.length!==1)throw new Error('박제 이미지를 교체할 채팅을 찾을 수 없습니다.');
    opts={...opts,charIndex:matches[0].ci,chatIndex:matches[0].ti};
  }
  const loaded = await loadTargetChat(opts.charIndex, opts.chatIndex);
  if (!loaded) return false;
  const messages = chatMessageList(loaded.chat);
  const tokenMatches=messages.map((msg,i)=>replaceBakeTokenCard(messageBody(msg),opts.prevCardId,opts.nextCardId,'inxshot_probe.webp')!==messageBody(msg)?i:-1).filter(i=>i>=0);
  if(tokenMatches.length>1)throw new Error('중복 박제 토큰 때문에 교체 대상을 확정할 수 없습니다.');
  const idx = tokenMatches[0] ?? Math.floor(Number(opts.messageIndex));
  if (!Number.isFinite(idx) || idx < 0 || idx >= messages.length) return false;
  const msg = messages[idx]!;
  const prev = messageBody(msg);
  const asset = await imageAssetRef(opts.nextCardId);
  if(!asset?.path)throw new Error('새 이미지 에셋이 저장되지 않았습니다.');
  const assetName = asset && isShotAssetName(asset.name) ? asset.name : shotAssetName(opts.nextCardId, 'webp');
  const dimensions = await dimensionsForCard(opts.nextCardId, opts, true);
  const next = opts.history || opts.pin || opts.replaceLatest
    ? appendBakeRevision(prev, opts.prevCardId, opts.nextCardId, assetName, dimensions, opts.pin, opts.replaceLatest)
    : replaceBakeTokenCard(prev, opts.prevCardId, opts.nextCardId, assetName, dimensions);
  if (next === prev) return false;
  setMessageBody(msg, next);
  messages[idx] = msg;
  if (Array.isArray(loaded.chat.message)) loaded.chat.message = messages;
  else loaded.chat.messages = messages;
  await writeChat(loaded.host, opts.charIndex, opts.chatIndex, loaded.chat, { refreshAssets: true, messageIndex: idx, previousBody: prev });
  return true;
}

export function persistChatImagesOn(): boolean {
  return getConfig().card?.persist_chat_images !== false;
}

export function jobChatTarget(request: {
  char_index?: unknown;
  chat_index?: unknown;
  message_index?: unknown;
  analysis_lines?: boolean;
  host_message_id?: string;
  defer_attachment?: boolean;
  assistant_text?: string;
  stream_line_start?: unknown;
  stream_line_end?: unknown;
}): MessageTarget & { analysisLines?: boolean; expectedPrefix?: string } {
  return {
    analysisLines: request.analysis_lines === true,
    hostMessageId: request.host_message_id,
    expectedPrefix: request.defer_attachment && !streamLineRange(request) ? request.assistant_text : undefined,
    charIndex: toInt(request.char_index, -1),
    chatIndex: toInt(request.chat_index, -1),
    messageIndex: toInt(request.message_index, -1),
  };
}


/** Canonical tagger source: the stored Risu message body. Null when unreachable. */
export async function readStoredMessageBody(
  charIndex: unknown,
  chatIndex: unknown,
  messageIndex: unknown,
): Promise<string | null> {
  try {
    const ci = toInt(charIndex, -1), ti = toInt(chatIndex, -1), mi = toInt(messageIndex, -1);
    if (ci < 0 || ti < 0 || mi < 0) return null;
    const loaded = await loadTargetChat(ci, ti);
    if (!loaded) return null;
    const msg = chatMessageList(loaded.chat)[mi];
    if (!msg) return null;
    const body = messageBody(msg);
    return body || null;
  } catch {
    return null;
  }
}

/** One durable placeholder per job/shot; completion never recomputes its paragraph. */
export type LineBakeBatch = {
  jobId: string;
  shots: Array<{line?:unknown;shot_index:number;width?:number;height?:number;inline_block?:number;waitBody?:string}>;
  parked?: boolean;
  completed: Map<number,string>;
  /** A streaming-tag block: its slot turns into a pink (tap to retry) slot when no image came. */
  retry?: { tagged: TaggerResult | null; raw: string; line: number; characterId: string; chatId: string; body: string };
};

/** A line reply has one initial placement and one final save, across all jobs. */
export async function writeLineGroupSlots(target: ReturnType<typeof jobChatTarget>, batches: LineBakeBatch[], final=false): Promise<void> {
  if(!batches.some(batch=>batch.shots.length))return;
  const loaded=await loadTargetChat(target.charIndex,target.chatIndex);if(!loaded)throw new Error('Chat unavailable');
  const msg=chatMessageList(loaded.chat)[target.messageIndex];if(!msg)throw new Error('Message unavailable');
  if(target.hostMessageId && String(msg.chatId || msg.id || '')!==target.hostMessageId)throw new Error('Message identity changed');
  const previousBody=messageBody(msg);
  if(target.expectedPrefix && !analysisBody(previousBody).startsWith(target.expectedPrefix))throw new Error('Message body changed');
  if(!final)await ensureInrayDisplayModule(getConfig().card.persist_chat_images_folded===true,getConfig().card.inline_chat_scale_pct,messageControlsOf(getConfig().card, getConfig().nai));
  // A streaming-tag slot replaced its block on the first placement: that frame is
  // the only record of where the image goes, so later placements keep it.
  const inlineJobs=batches.filter(batch=>batch.shots.some(shot=>Number.isInteger(shot.inline_block))).map(batch=>batch.jobId);
  let next=final ? previousBody : stripBakeTokensExceptJobs(previousBody,inlineJobs);
  const groups=new Map<number,string[]>(),lines=chatBodyLineCount(next);
  for(const batch of batches) {
    for(const shot of batch.shots) {
      const cardId=batch.completed.get(shot.shot_index);
      let token=spinnerToken(batch.jobId,shot.shot_index,shot.width,shot.height);
      if(batch.parked && shot.waitBody) {
        const bracket=inlineBracket(getConfig().card.stream_tag_bracket);
        const id='inxw'+(shot.shot_index+1);
        token=inlineTag(bracket,id)+shot.waitBody+inlineTag(bracket,'/'+id);
      }
      if(cardId) {
        const asset=await imageAssetRef(cardId);if(!asset?.path)throw new Error('Shot asset missing');
        token=bakeTokenForCard(cardId,asset.name,await dimensionsForCard(cardId) || bakeDimensions(shot.width,shot.height));
        if(!token)throw new Error('Invalid shot asset');
      }
      if(final) {
        if(cardId) {
          const replaced=attachBakeToSpinner(next,batch.jobId,shot.shot_index,token);
          if(replaced===next && !next.includes(token))throw new Error('Spinner slot changed');
          next=replaced;
        }
      } else if(Number.isInteger(shot.inline_block)) {
        if(spinnerDimensions(next,batch.jobId,shot.shot_index))continue;
        next=replaceInlineShotBlock(next,shot.inline_block!,cardId ? spinnerToken(batch.jobId,shot.shot_index,shot.width,shot.height)+token : token);
      } else {
        const line=Math.floor(Number(shot.line)||lines),list=groups.get(line)||[];
        // The frame is also the reroll-history anchor; an attached image hides loading.
        list.push(cardId ? spinnerToken(batch.jobId,shot.shot_index,shot.width,shot.height)+token : token);groups.set(line,list);
      }
    }
    if(final)next=removeJobSpinners(next,batch.jobId);
  }
  if(!final)for(const [line,tokens] of [...groups].sort((a,b)=>b[0]-a[0]))next=insertAtAnalysisLine(next,line,normalizeInlineChatTextSide(getConfig().card.inline_chat_text_side),tokens.join(''));
  // A block no job placed (broken, cancelled) stays as a pink slot; only one cut off mid-JSON goes.
  // The cast block only registered people; it goes with the reply's last write.
  // A slot left in the reply is kept in the marks chosen (스트리밍 태그 괄호).
  if(final)next=rebracketInlineBlocks(stripInlineCastBlocks(stripOpenInlineShotBlock(next)),inlineBracket(getConfig().card?.stream_tag_bracket));
  if(next!==previousBody) {
    setMessageBody(msg,next);
    await writeChat(loaded.host,target.charIndex,target.chatIndex,loaded.chat,{messageIndex:target.messageIndex,previousBody});
  }
  if (final) {
    const total = batches.reduce((sum, batch) => sum + batch.completed.size, 0);
    traceBake('spinner', total, total);
  }
}

export async function writeJobSpinners(opts: ReturnType<typeof jobChatTarget> & {jobId:string;preserveJobIds?:string[];shots:Array<{line?:unknown;shot_index:number;width?:number;height?:number}>;onMessage?:(ids:{messageId:string;chatId:string})=>void;pink?:boolean}):Promise<boolean> {
  const loaded=await loadTargetChat(opts.charIndex,opts.chatIndex);if(!loaded)return false;
  await ensureInrayDisplayModule(getConfig().card?.persist_chat_images_folded === true, getConfig().card?.inline_chat_scale_pct, messageControlsOf(getConfig().card, getConfig().nai));
  const msg=chatMessageList(loaded.chat)[opts.messageIndex];if(!msg)return false;
  if (opts.hostMessageId && String(msg.chatId || msg.id || '') !== opts.hostMessageId) throw new Error('Message identity changed');
  if (opts.expectedPrefix && !analysisBody(messageBody(msg)).startsWith(opts.expectedPrefix)) throw new Error('Message body changed');
  const previousBody=messageBody(msg);
  const side=normalizeInlineChatTextSide(getConfig().card?.inline_chat_text_side);
  const groups=new Map<number,string[]>();
  // All generation modes replace old marks atomically, using the same clean
  // prose as tagging so previous slot positions cannot override the new shots.
  // Laid out afresh (태그 재생성 and every other whole-message tag): the pink waiting
  // slots go with the old spinners and baked images. A line batch keeps them.
  let next=opts.preserveJobIds ? stripBakeTokensExceptJobs(previousBody,opts.preserveJobIds.filter(id=>id!==opts.jobId)) : stripBakeTokens(stripWaitSlots(previousBody));
  const lines=chatBodyLineCount(next);
  for(const shot of opts.shots) {
    const requested=Math.floor(Number(shot.line)||lines);
    const line=opts.analysisLines ? requested : Math.max(1,Math.min(lines,requested));
    // pink: the slot is the waiting slot from the start (`jobId_shot`, its shot kept); a
    // job that ends without its image leaves it as it is, with nothing more to write.
    const token=opts.pink ? waitToken(`${opts.jobId}_${shot.shot_index}`,Number(shot.width)||1024,Number(shot.height)||1024) : spinnerToken(opts.jobId,shot.shot_index,shot.width,shot.height);
    const list=groups.get(line)||[];list.push(token);groups.set(line,list);
  }
  // Lines above are stripped-basis (same as the tagger's L-numbers); map back
  // to raw lines on insert so token-only rows cannot shift the slot.
  for(const [line,tokens] of [...groups].sort((a,b)=>b[0]-a[0])) next=opts.analysisLines
    ? insertAtAnalysisLine(next,line,side,tokens.join('')) : insertSnippetAtStrippedLine(next,line,side,tokens.join(''));
  setMessageBody(msg,next);
  await writeChat(loaded.host,opts.charIndex,opts.chatIndex,loaded.chat,{messageIndex:opts.messageIndex,previousBody,flush:false});
  opts.onMessage?.({messageId:String(msg.chatId || msg.id || ''),chatId:String((loaded.chat as {id?:unknown;chatId?:unknown}).id || (loaded.chat as {chatId?:unknown}).chatId || '')});
  return true;
}
export async function finishJobSpinner(opts: ReturnType<typeof jobChatTarget> & {jobId:string;shot:number;cardId:string;width?:number;height?:number}):Promise<boolean> {
  const asset=await imageAssetRef(opts.cardId);if(!asset?.path)throw new Error('Shot asset missing');
  const loaded=await loadTargetChat(opts.charIndex,opts.chatIndex);if(!loaded)return false;
  const msg=chatMessageList(loaded.chat)[opts.messageIndex];if(!msg)return false;
  if (opts.hostMessageId && String(msg.chatId || msg.id || '') !== opts.hostMessageId) throw new Error('Message identity changed');
  if (opts.expectedPrefix && !analysisBody(messageBody(msg)).startsWith(opts.expectedPrefix)) throw new Error('Message body changed');
  const previousBody=messageBody(msg);
  const token=bakeTokenForCard(opts.cardId,asset.name, await dimensionsForCard(opts.cardId, opts) || spinnerDimensions(previousBody,opts.jobId,opts.shot));
  if(!token)throw new Error('Invalid shot asset');
  const next=attachBakeToSpinner(previousBody,opts.jobId,opts.shot,token);
  if(next===previousBody) return false;
  setMessageBody(msg,next);
  await writeChat(loaded.host,opts.charIndex,opts.chatIndex,loaded.chat,{refreshAssets:true,messageIndex:opts.messageIndex,previousBody});return true;
}
export async function finishJobSpinners(opts: ReturnType<typeof jobChatTarget> & {jobId:string;cards:Array<{shot:number;cardId:string;width?:number;height?:number}>}):Promise<boolean> {
  const replacements:Array<{shot:number;cardId:string;assetName:string;dimensions?:BakeDimensions}>=[];
  for(const card of opts.cards) {
    const asset=await imageAssetRef(card.cardId);if(!asset?.path)throw new Error('Shot asset missing');
    const token=bakeTokenForCard(card.cardId,asset.name);if(!token)throw new Error('Invalid shot asset');
    replacements.push({shot:card.shot,cardId:card.cardId,assetName:asset.name,dimensions:await dimensionsForCard(card.cardId,card)});
  }
  const loaded=await loadTargetChat(opts.charIndex,opts.chatIndex);if(!loaded)return false;
  const msg=chatMessageList(loaded.chat)[opts.messageIndex];if(!msg)return false;
  if (opts.hostMessageId && String(msg.chatId || msg.id || '') !== opts.hostMessageId) throw new Error('Message identity changed');
  if (opts.expectedPrefix && !analysisBody(messageBody(msg)).startsWith(opts.expectedPrefix)) throw new Error('Message body changed');
  const previousBody=messageBody(msg);
  let next=previousBody;
  for(const replacement of replacements) {
    const token=bakeTokenForCard(replacement.cardId,replacement.assetName,replacement.dimensions || spinnerDimensions(previousBody,opts.jobId,replacement.shot));
    const replaced=attachBakeToSpinner(next,opts.jobId,replacement.shot,token);
    if(replaced===next && !spinnerDimensions(next,opts.jobId,replacement.shot))throw new Error(`Spinner token missing at completion: ${replacement.shot}`);
    next=replaced;
  }
  if(next===previousBody && !replacements.length)return false;
  if(next!==previousBody) {
    setMessageBody(msg,next);
    await writeChat(loaded.host,opts.charIndex,opts.chatIndex,loaded.chat,{messageIndex:opts.messageIndex,previousBody});
  }
  traceBake('spinner', opts.cards.length, replacements.length);
  return true;
}
export async function clearJobSpinners(opts:ReturnType<typeof jobChatTarget> & {jobId:string}):Promise<void> {
  const loaded=await loadTargetChat(opts.charIndex,opts.chatIndex);if(!loaded)return;
  const msg=chatMessageList(loaded.chat)[opts.messageIndex];if(!msg)return;
  const previousBody=messageBody(msg),next=removeJobSpinners(previousBody,opts.jobId);
  if(next===previousBody)return;
  setMessageBody(msg,next);
  await writeChat(loaded.host,opts.charIndex,opts.chatIndex,loaded.chat,{messageIndex:opts.messageIndex,previousBody,flush:false});
}


type MessageTarget = {
  charIndex: number; chatIndex: number; messageIndex: number; hostMessageId?: string;
  pinnedChatId?: string;
  inlineReply?: { chatId: string; savedBody: string; outputChat?: Record<string, unknown>; bind: (id: string, index: number) => void };
};
// Back off only after a missed write, outside the host's write lock.
const waitBeforeRetry = (attempt: number) => sleep(Math.min(attempt * 80, 320));

function pinReply(target: MessageTarget, chat: Record<string, unknown>, msg: Record<string, unknown>): void {
  const chatId = String(chat.id || chat.chatId || '');
  const messageId = String(msg.chatId || msg.id || '');
  if (target.pinnedChatId && target.pinnedChatId !== chatId) throw new Error('Chat identity changed');
  if (target.hostMessageId && target.hostMessageId !== messageId) throw new Error('Message identity changed');
  if (chatId) target.pinnedChatId = chatId;
  if (messageId) target.hostMessageId = messageId;
}
async function rewriteMessage(target: MessageTarget, change: (body: string) => string, expected?: string, scrollSlot?: { waitId: string; cardId: string }): Promise<boolean> {
  const loaded = await loadTargetChat(target.charIndex, target.chatIndex); if (!loaded) return false;
  const msg = chatMessageList(loaded.chat)[target.messageIndex]; if (!msg) return false;
  pinReply(target, loaded.chat, msg);
  const previousBody = messageBody(msg);
  if (expected !== undefined && previousBody !== expected) throw new Error('Message body changed');
  const next = change(previousBody);
  if (next === previousBody) return true;
  setMessageBody(msg, next);
  await writeChat(loaded.host, target.charIndex, target.chatIndex, loaded.chat, { messageIndex: target.messageIndex, previousBody, scrollSlot });
  return true;
}

// Stable IDs survive edits and shifted indices. A newly assigned ID must still
// identify the unique saved reply at its known position, never just the last row.
function locateReply(target: MessageTarget, chat: Record<string, unknown>) {
  const rows = chatMessageList(chat);
  const idOf = (row: Record<string, unknown>) => String(row.chatId || row.id || '');
  const binding = target.inlineReply;
  let index = target.hostMessageId ? rows.findIndex(row => idOf(row) === target.hostMessageId) : target.messageIndex;
  if (!binding) return rows[index] ? { index, msg: rows[index] } : undefined;
  if (String(chat.id || chat.chatId || '') !== binding.chatId) return;
  if (index < 0) {
    index = target.messageIndex;
    if (!binding.savedBody || !rows[index] || messageBody(rows[index]) !== binding.savedBody ||
        rows.some((row, i) => i !== index && messageBody(row) === binding.savedBody)) return;
  }
  const row = rows[index];
  if (!row || !idOf(row) || !['char','assistant','bot'].includes(String(row.role))) return;
  if (target.hostMessageId !== idOf(row) || target.messageIndex !== index) {
    target.hostMessageId = idOf(row);
    target.messageIndex = index;
    binding.bind(target.hostMessageId, index);
  }
  return { index, msg: row };
}

/** Retry a concurrent edit with a fresh read. `change` must be safe to run twice. */
export async function rewriteMessageById(target: MessageTarget, change: (body: string) => string, confirmed?: (body: string) => void): Promise<boolean> {
  for (let attempt = 1; ; attempt++) {
    // Reuse the completion read once. writeChat still checks live data before
    // saving; retries, post-write checks and the final placement read afresh.
    const snapshot = target.inlineReply?.outputChat;
    if (target.inlineReply) delete target.inlineReply.outputChat;
    const loaded = await loadTargetChat(target.charIndex, target.chatIndex, snapshot); if (!loaded) return false;
    const match = locateReply(target, loaded.chat); if (!match) return false;
    const { index, msg } = match;
    pinReply(target, loaded.chat, msg);
    const previousBody = messageBody(msg), next = change(previousBody);
    if (target.inlineReply) target.inlineReply.savedBody = previousBody;
    if (next === previousBody) { confirmed?.(previousBody); return true; }
    setMessageBody(msg, next);
    try {
      await writeChat(loaded.host, target.charIndex, target.chatIndex, loaded.chat, { messageIndex: index, previousBody });
    } catch (error) {
      if (attempt >= BAKE_ATTEMPTS || !/changed during bake/.test(String((error as Error)?.message))) throw error;
      await waitBeforeRetry(attempt);
      continue;
    }
    if (!target.inlineReply) return true;
    target.inlineReply.savedBody = next;
    const saved = await loadTargetChat(target.charIndex, target.chatIndex);
    const actual = saved && locateReply(target, saved.chat);
    if (actual) confirmed?.(messageBody(actual.msg));
    return !!actual;
  }
}
/** One finished shot's bake token; empty when its asset is not there yet. */
export async function shotBakeToken(cardId: string, width?: number, height?: number): Promise<string> {
  const asset = await imageAssetRef(cardId); if (!asset?.path) return '';
  return bakeTokenForCard(cardId, asset.name, await dimensionsForCard(cardId) || bakeDimensions(width, height)) || '';
}

type WaitImage = { waitId: string; cardId: string; block?: string };

/**
 * A tapped slot's one write: its finished image, in place of the slot. Nothing is
 * written while it is drawn (the toast shows that), so a run that fails leaves the
 * slot exactly as it was and needs no write at all.
 */
export async function writeWaitImage(target: MessageTarget & WaitImage): Promise<boolean> {
  return (await writeWaitImages(target, [target], true)).length === 1;
}

/** Reuse the already paid cards on a transient host failure. Only a confirmed
 * replacement owns the right to discard a slot's retry information. */
export async function writeWaitImages(target: MessageTarget, slots: readonly WaitImage[], single = false): Promise<string[]> {
  target = { ...target };
  const tokens: { waitId: string; token: string; block?: string }[] = [];
  try {
    for (const {waitId,cardId,block} of slots) {
      const token = await shotBakeToken(cardId);
      if (token) tokens.push({waitId, token, block});
    }
  } catch (error) {
    traceBake('wait', slots.length, 0, 'no_asset', 0);
    throw error;
  }
  if (!tokens.length) {
    traceBake('wait', slots.length, 0, 'no_asset', 0);
    return [];
  }
  const scroll = single ? slots[0] : undefined;
  const written = new Set<string>();
  let issue: BakeIssue = 'unconfirmed', attempts = 0;
  for (let attempt=0; attempt<BAKE_ATTEMPTS; attempt++) {
    if (attempt) await waitBeforeRetry(attempt);
    attempts++;
    let changed = false;
    try {
      await rewriteMessage(target, body => {
        let next = body;
        for (const {waitId,token,block} of tokens) {
          if (written.has(waitId)) continue;
          if (!waitTokenDimensions(next, waitId)) { issue = 'no_slot'; continue; }
          // b1, b2 etc. can be reused when the user edits or replaces the reply.
          if (block && waitSlotBlock(next,waitId)?.text !== block) { issue = 'slot_changed'; continue; }
          next = replaceWaitToken(next,waitId,token);
        }
        changed = next !== body;
        return next;
      }, undefined, scroll && {waitId:scroll.waitId, cardId:scroll.cardId});
      const loaded = await loadTargetChat(target.charIndex,target.chatIndex);
      const msg = loaded && chatMessageList(loaded.chat)[target.messageIndex];
      if (!loaded || !msg) {
        issue = 'target_changed';
        break;
      }
      pinReply(target, loaded.chat, msg);
      const actual = messageBody(msg);
      for (const {waitId,token} of tokens) {
        if (actual.includes(token) && !waitTokenDimensions(actual,waitId)) written.add(waitId);
      }
      if (!changed || written.size === tokens.length) break;
    } catch (error) {
      const reason = String((error as Error)?.message);
      issue = /^(Message|Chat) .*changed/.test(reason) ? 'target_changed' : 'write_failed';
      const terminal = /^(Message|Chat) identity changed|^Chat changed during bake/.test(reason) || attempts === BAKE_ATTEMPTS;
      if (terminal && !written.size) {
        traceBake('wait', slots.length, 0, issue, attempts);
        throw error;
      }
      if (terminal) break;
      dbg('wait.bake.retry', {message:String(error)}, 'warn');
    }
  }
  traceBake('wait', slots.length, written.size, tokens.length < slots.length ? 'no_asset' : issue, attempts);
  const placed = slots.filter(slot => written.has(slot.waitId)).map(slot => slot.cardId);
  settlePictures(placed, new Set(placed));
  return [...written];
}

/** A job's spinners that never got their image become pink waiting slots, in one write. */
export async function parkJobSpinners(target: MessageTarget, ids: readonly string[]): Promise<boolean> {
  if (!ids.length) return false;
  const named = new Set(ids);
  return rewriteMessage(target, body => parkSpinners(body, named));
}
