import { advanceLayer, hasUnderwear } from '../domain/character/underwear';
import { upscaleImage } from './image-upscale';
import { Mutex } from '../core/util/async';
import { pictureStoreIsInlay } from '../storage/shot-inlay';
import { offerPictureFile } from '../storage/picture-downloads';
import { imageDimensions } from '../domain/nai/image-output';
import { bytesToDataUrlAsync, sniffImageMime } from '../core/util/bytes';
import { analysisBody } from '../domain/prompt/message-body';
import { streamLineRange, streamLineImageLimits } from '../domain/prompt/stream-lines';
import { hideJobControls } from './wait-controls';
import { registerStreamJob, streamJob, closeStreamJob, cancelStreamJob, streamOwnsMessage, runStreamImageTask } from './stream-jobs';
export { commitStreamOutput } from './stream-jobs';
import { resolveCostumeWear, reuseCreatedCostumePicks } from '../domain/character/costume';
import { applyOutfitChoices, type OutfitChoice } from '../domain/character/generated-outfits';
import { writeJobSpinners, finishJobSpinners, writeWaitImage, writeWaitImages } from './chat-bake';
import { dropInlineWait, dropInlineWaits, putInlineWaits } from '../storage/inline-wait-store';
import { keepWaitPicture, lookupWaitPicture } from './wait-pictures';
import { earlierRosterWrites, outfitsFromRequest, recordStreamBlock, replyOutfitChoices, rosterWritten, streamLocation, streamOutfitsBefore, streamReplyOutfitsToSave } from './stream-continuity';
import { risuHost } from '../core/host';
/**
 * The generation job engine.
 *
 * A job turns one chat message into N illustrated cards: tag the scene with an
 * LLM, reconcile the character roster, then generate and store one image per
 * shot. Two properties dominate the design:
 *
 * **Supersession.** The user can edit or reroll a message while its job is still
 * running. Results from the old run must never appear. Each target message has
 * an epoch (`jobEpochByKey`); starting a job bumps it, and the running job
 * re-checks `isJobCurrent` at every await boundary. A superseded job deletes any
 * cards it already published and marks itself cancelled. In-flight NovelAI
 * requests are deliberately allowed to finish rather than aborted — the image is
 * already paid for in Anlas, and discarding after the fact is simpler than
 * unwinding a partial HTTP read. As soon as a shot's PNG exists, publish +
 * spinner→image run immediately (and in parallel across shots). Card-row
 * idb can trail that reveal while the next NovelAI request is already in flight.
 *
 * **Progress without I/O.** Progress ticks every few seconds for potentially
 * minutes. Persisting a full jobs snapshot per tick is what made 1.x stall
 * during NovelAI calls, so `generating`→`generating` transitions stay in memory
 * (`persist: false`) and only state changes reach disk. Payloads are also kept
 * small: `tagged`, `appearance` and data URLs are stripped before storage
 * because they run to megabytes and would block the storage RPC.
 */

import { ASSISTANT_PREVIEW_LIMIT } from '../core/constants';
import { normalizeAssetNaiTagsMode } from '../config/schema';
import {
  dbg,
  dbgSpan,
  holdStallMonitor,
  eventsForJob,
  getFocusStage,
  getJobContext,
  getLastError,
  getLastStage,
  setJobContext,
} from '../core/debug';
import type { ApiResult, JobRequest, JobState, TaggedShot, TaggerResult } from '../core/types';
import { cleanText, toInt, uuid, writeSessionId } from '../core/util/text';
import { preprocessPrompt } from '../domain/tagging/preprocess';
import { parseJsonLoose, TAGGER_JSON_RETRY_FAIL_MESSAGE } from '../core/util/object';
import {
  forceFinishNaiBody,
  getNaiBodyBytesExpected,
  getNaiBodyBytesReceived,
  getNaiInflight,
  getNaiLastByteAt,
  hasNaiBodyControl,
} from '../providers/nai/http';
import { allUniqueNaiTokens, naiHasAnyToken, tokensForFamily } from '../domain/nai/keys';
import { imageBackendKind, imageGenTokens } from '../providers/comfy/client';
import { aspectFromCanvas, canvasDimsForShot, resolveShotAspect } from '../domain/nai-meta/aspect';
import {
  cardFlagOn,
  isNaiQuotaError,
  isNaiRetryableKeyError,
  modelForFamily,
  pickPresetForFamily,
  type ShotNaiRoute,
} from '../domain/nai/routing';
import { callLlm } from './llm-call';
import { resolveLlmRole } from '../domain/llm/roles';
import { inlineShotTagged, parseShotResult } from '../domain/prompt/inline-shots';
import { repairInlineShot } from './inline-repair';
import { applyComicAspect } from '../domain/comic/aspect';
import { normalizeComicSchedule } from '../domain/comic/params';
import { pickNextReadyShot } from '../domain/comic/schedule';
import { characterHasAppearance, characterMaxLimit, applyWearContinuityToShots, applyCostumeContinuityToShots, applyCreatedCostumesToShots, collectCostumePairs, createdCostumeWearByName, ensureCostumes } from '../domain/character/tags';
import { slimCardCharacters } from '../domain/gallery/slim-cast';
import { stripStoredCardMeta } from '../domain/gallery/strip-stored-meta';
import { dedupeShotCharacters, resolveCharacter } from '../domain/character/roster';
import { makeMissingLooks, peopleWithoutLooks } from './shot-looks';
import { publishImage, resolveImageUrl } from '../storage/image-urls';
import { idbGet, idbPut, rememberSessionAlias } from '../storage/stores';
import { getConfig, jobEpochByKey, jobRunMeta, jobLlmControllers, requestMessageRerollStop } from './context';
import { mergeRosterFromTagged } from './characters';
import { ensureCastIds } from './cast-ids';
import { applyLocationContinuityToShots } from '../domain/tagging/location';
import { holdChatNote, releaseChatNote } from '../storage/chat-session-store';
import { holdShotAssets, releaseShotAssets } from '../storage/shot-character';
import { holdBotScope, holdReplyBot, lingerReplyBot, replyBotBusy } from '../storage/current-bot';
import { rememberReplyPlace } from '../storage/viewer-places';
import { effectivePresetIdFor } from './preset-bindings';
import { cardWithPreset } from '../domain/style-presets/binding';
import { chatNoteSessionId, getSessionAuthorNote, persistSessionLocation, sessionOutfitRevision, rosterWithSessionOutfits, persistSessionOutfits } from './session-author-note';
import { parseWearState } from '../domain/character/wear-state';
import { shotKeepsComicSlots } from '../domain/comic/page';
import { directShot, liteCaptions } from '../domain/prompt/lite';
import { fillComicPagesForShots } from './comic';
import { buildComicGenerationForShot, buildGenerationForShot, buildImageLocation, cardMetaFromLocation, generateImage, isComicShot, keepsOriginalPng, comfyOriginal, previewsWebp, omitsImageData, readImageLocation } from './generation';
import { buildCharacterLooksMessages, buildTaggerMessages, collectGenerationAssets, flattenShots, taggerTextIndex } from './tagger';
import { TAGGER_REFERENCE_LIMIT } from '../domain/tagging/limits';
import {
  applyLorefilter,
  ensureLorefilter,
  fetchHostLorebookEntries,
} from './lorefilter';
import { collectTriggeredLoreKeys } from '../domain/lore/assemble';
import { characterImageInput } from './character-image-input';

import { deleteCard, rebindCardsHash } from './gallery';
import { ACTIVE_JOB_STATES, busyReplyForRequest, jobKey } from './job-locks';
import { getPrompt } from './settings';
import {
  canRetargetJobSaveHash,
  jobMatchesMessageIdentity,
} from '../ui-contract/viewer-core';
import { stripBakeTokens } from '../domain/chat-bake';
import { readFolders, rosterWithFolderLooksNow } from './folders';
import {
  bakeCardsIntoChatMessage,
  jobChatTarget,
  persistChatImagesOn,
  readStoredMessageBody,
} from './chat-bake';

export { canRetargetJobSaveHash, jobMatchesMessageIdentity };


/** Progress heartbeat period while waiting on NovelAI. */
const HEARTBEAT_MS = 5000;

let bakeWriteChain: Promise<void> = Promise.resolve();
function enqueueBakeWrite<T>(work: () => Promise<T>): Promise<T> {
  const next = bakeWriteChain.then(work, work);
  bakeWriteChain = next.then(() => undefined, () => undefined);
  return next;
}

/**
 * Mid-job streaming can rebind earlier shots to a newer message hash while later
 * shots are still generating. Prefer (1) an explicit save-hash retarget on the
 * running job, then (2) a sibling card's rebound hash, so the rest of the job
 * lands on the same message. Lock key / request.content_hash stay untouched.
 */
async function resolveJobContentHash(
  jobId: string,
  requestHash: string,
): Promise<{ contentHash: string; assistantPreview: string }> {
  const fallback = cleanText(requestHash || '', 128);
  const meta = jobRunMeta.get(jobId);
  const saveHash = cleanText(meta?.saveContentHash || '', 128);
  if (streamJob(jobId)?.committed) return {contentHash:saveHash || fallback, assistantPreview:cleanText(meta?.saveAssistantPreview || '', ASSISTANT_PREVIEW_LIMIT)};
  if (saveHash && fallback && saveHash !== fallback) {
    return {
      contentHash: saveHash,
      assistantPreview: cleanText(meta?.saveAssistantPreview || '', ASSISTANT_PREVIEW_LIMIT),
    };
  }
  const published = meta?.publishedIds || [];
  for (const id of published) {
    try {
      const loc = await readImageLocation(id);
      const h = cleanText(loc?.content_hash || '', 128);
      if (h && fallback && h !== fallback) {
        return {
          contentHash: h,
          assistantPreview: cleanText(loc?.assistant_preview || '', ASSISTANT_PREVIEW_LIMIT),
        };
      }
    } catch {
      /* try next sibling */
    }
  }
  return { contentHash: fallback, assistantPreview: '' };
}

/**
 * True when any active job targets the same char/chat/msg/role (hash ignored).
 * Lets the UI skip Ka while tagging/generating under a streaming hash.
 */
export async function busyJobForMessage(args: {
  session_id?: string;
  character_id?: string;
  chat_id?: string;
  message_index?: unknown;
  role?: string;
} = {}): Promise<ApiResult> {
  const identity = {
    sessionId: cleanText(args.session_id || '', 200),
    characterId: cleanText(args.character_id || '', 200),
    chatId: cleanText(args.chat_id || '', 200),
    messageIndex: toInt(args.message_index, -1),
    role: args.role || '',
  };
  if (!identity.characterId || identity.messageIndex < 0) {
    return { ok: true, busy: false };
  }
  for (const [jobId, meta] of jobRunMeta.entries()) {
    if (!jobMatchesMessageIdentity(meta, identity)) continue;
    const row = await idbGet('jobs', jobId);
    const state = String(row?.state || '');
    if (!ACTIVE_JOB_STATES.includes(state)) continue;
    return {
      ok: true,
      busy: true,
      job_id: jobId,
      state,
      content_hash: cleanText(meta.saveContentHash || '', 128),
    };
  }
  return { ok: true, busy: false };
}

/**
 * While a job is still running, point later card saves at the finished message
 * hash — only when identity matches and text is ≥60% similar to the job-start
 * preview. Does not change the busy/lock key (still the original hash).
 */
export async function retargetJobSaveHash(args: {
  session_id?: string;
  character_id?: string;
  chat_id?: string;
  message_index?: unknown;
  role?: string;
  to_hash?: string;
  assistant_text?: string;
  assistant_preview?: string;
  host_message_id?: string;
} = {}): Promise<ApiResult> {
  const toHash = cleanText(args.to_hash || '', 128);
  const text = cleanText(args.assistant_preview || args.assistant_text || '', ASSISTANT_PREVIEW_LIMIT);
  const identity = {
    toHash,
    text,
    sessionId: cleanText(args.session_id || '', 200),
    characterId: cleanText(args.character_id || '', 200),
    chatId: cleanText(args.chat_id || '', 200),
    messageIndex: toInt(args.message_index, -1),
    role: args.role || '',
    hostMessageId: cleanText(args.host_message_id || '', 160),
  };
  if (!toHash || !text || !identity.characterId || identity.messageIndex < 0) {
    return { ok: false, error: { code: 'bad_request', message: 'to_hash, text, character_id, message_index required' }, retargeted: false };
  }
  for (const [jobId, meta] of jobRunMeta.entries()) {
    if (!canRetargetJobSaveHash(meta, identity)) continue;
    const row = await idbGet('jobs', jobId);
    const state = String(row?.state || '');
    if (!ACTIVE_JOB_STATES.includes(state)) continue;
    meta.saveContentHash = toHash;
    meta.saveAssistantPreview = text;
    let rebound = 0;
    if (meta.publishedIds?.length) {
      try {
        const res = await rebindCardsHash({
          session_id: identity.sessionId || meta.sessionId,
          card_ids: [...meta.publishedIds],
          to_hash: toHash,
          assistant_preview: text,
        });
        rebound = Number((res as { rebound?: unknown })?.rebound || 0);
      } catch {
        /* save-hash still updated; published cards may catch up on next rebind */
      }
    }
    dbg('job.retarget', {
      job_id: jobId,
      to: toHash.slice(0, 8),
      msg: identity.messageIndex,
      rebound,
      focus: true,
    });
    return { ok: true, retargeted: true, job_id: jobId, content_hash: toHash, rebound };
  }
  return { ok: true, retargeted: false, job_id: '', content_hash: toHash };
}


/**
 * NovelAI occasionally delivers the whole ZIP then never closes the stream. Once
 * bytes have arrived and gone quiet this long, treat the body as complete.
 */
const NAI_IDLE_FINISH_MS = 2500;
const NAI_MIN_BODY_BYTES = 64;

/** A request as it arrives from the UI: `session_id` is filled in by `createJob`. */
type IncomingRequest = Partial<JobRequest> & Record<string, unknown>;

// ── target identity and epochs ──────────────────────────────────────────────

const lastGeneratingReady = new Set<string>();
const lastGeneratingWaiters = new Map<string, () => void>();

function resetLastGeneratingPoll(jobId: string): void {
  lastGeneratingReady.delete(jobId);
  lastGeneratingWaiters.delete(jobId);
}

/** A job still running in this page (its runtime is let go when it ends). */
export function jobRunning(jobId: string): boolean {
  return jobRunMeta.has(jobId);
}

/** A spinner (`jobId_shot`) whose job is still running in this page. */
export function spinnerJobRunning(spinnerId: string): boolean {
  return jobRunMeta.has(spinnerId.replace(/_\d+$/, ''));
}

function releaseJobRuntime(jobId: string): void {
  const meta = jobRunMeta.get(jobId);
  // A replacement may already own this message while the old run finishes.
  if (meta && jobEpochByKey.get(meta.key)?.jobId === jobId) jobEpochByKey.delete(meta.key);
  jobRunMeta.delete(jobId);
  resetLastGeneratingPoll(jobId);
  closeStreamJob(jobId);
}

function noteLastGeneratingPoll(
  jobId: string,
  state: string,
  result: Record<string, unknown> | null,
): void {
  if (state !== 'generating' || !result || !jobRunMeta.has(jobId)) return;
  const shotDone = Number(result.shot_done);
  const shotCount = Number(result.shot_count);
  if (!(shotCount > 0) || shotDone !== shotCount) return;
  lastGeneratingReady.add(jobId);
  const release = lastGeneratingWaiters.get(jobId);
  if (release) {
    lastGeneratingWaiters.delete(jobId);
    release();
  }
}

function waitForLastGeneratingPoll(jobId: string, timeoutMs = 1500): Promise<void> {
  if (lastGeneratingReady.has(jobId)) {
    lastGeneratingReady.delete(jobId);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      lastGeneratingWaiters.delete(jobId);
      resolve();
    }, timeoutMs);
    lastGeneratingWaiters.set(jobId, () => {
      clearTimeout(timer);
      lastGeneratingReady.delete(jobId);
      resolve();
    });
  });
}

function beginJobEpoch(jobId: string, request: IncomingRequest, sessionId: string): { key: string; epoch: number } {
  const key = jobKey(request, sessionId);
  const prev = jobEpochByKey.get(key);
  const epoch = (prev?.epoch || 0) + 1;
  // Deliberately does not cancel a running job for the same key; callers must
  // busy-check first, so that a queued duplicate is rejected rather than
  // silently replacing work the user is already waiting on.
  jobEpochByKey.set(key, { epoch, jobId });
  resetLastGeneratingPoll(jobId);
  const hostMessageId = cleanText(request.host_message_id || '', 160);
  // ID-bearing requests never need a second copy of the starting prose for
  // fuzzy matching. The request itself still supplies the tagger's input.
  const preview = hostMessageId ? '' : cleanText(request.assistant_text || '', ASSISTANT_PREVIEW_LIMIT);
  const hash = cleanText(request.content_hash || '', 128);
  jobRunMeta.set(jobId, {
    key,
    epoch,
    cancelRequested: false,
    publishedIds: [],
    saveContentHash: hash,
    saveAssistantPreview: preview,
    sourcePreview: preview,
    hostMessageId,
    sessionId,
    characterId: cleanText(request.character_id || '', 200),
    chatId: cleanText(request.chat_id || '', 200),
    messageIndex: toInt(request.message_index, -1),
    messageRole: cleanText(request.message_role || request.role || '', 40).toLowerCase(),
  });
  return { key, epoch };
}

function isJobCurrent(jobId: string): boolean {
  const meta = jobRunMeta.get(jobId);
  if (!meta || meta.cancelRequested) return false;
  const cur = jobEpochByKey.get(meta.key);
  return Boolean(cur && cur.jobId === jobId && cur.epoch === meta.epoch);
}

/** Removes cards a now-superseded run already published. */
async function discardJobPublished(jobId: string): Promise<number> {
  const meta = jobRunMeta.get(jobId);
  const ids = meta?.publishedIds ? [...meta.publishedIds] : [];
  if (meta) meta.publishedIds = [];
  for (const id of ids) {
    try {
      await deleteCard(id);
    } catch {
      /* a card the user already deleted is not an error here */
    }
  }
  return ids.length;
}

/** Returns true when the job was stale and has now been cancelled. */
async function cancelJobIfStale(jobId: string, note = 'interrupted'): Promise<boolean> {
  if (isJobCurrent(jobId)) return false;
  const meta = jobRunMeta.get(jobId);
  // User soft-stop: keep published cards (already paid / already shown).
  if (meta?.userStop) {
    await finishUserStoppedJob(jobId, note);
    return true;
  }
  const dropped = await discardJobPublished(jobId);
  await setJob(
    jobId,
    'cancelled',
    {
      phase: 'cancelled',
      progress: 0,
      message: `${note}${dropped ? ` · discarded ${dropped}` : ''}`,
      shot_count: 0,
      shot_done: 0,
    },
    null,
  );
  dbg('job.cancelled', { job_id: jobId, message: note, discarded: dropped, focus: true });
  return true;
}

/** Soft-stop terminal: cancelled UI, no card discard. */
async function finishUserStoppedJob(jobId: string, note = '사용자 중단'): Promise<void> {
  const meta = jobRunMeta.get(jobId);
  const n = meta?.publishedIds?.length || 0;
  await setJob(
    jobId,
    'cancelled',
    {
      phase: 'cancelled',
      progress: 100,
      message: `${note}${n ? ` · 유지 ${n}장` : ''}`,
      shot_count: n,
      shot_done: n,
    },
    null,
  );
  dbg('job.user_stop', { job_id: jobId, message: note, kept: n, focus: true });
}

/**
 * Stop each job's cancellable LLM calls; let paid NAI finish and keep saved cards.
 */
export async function requestJobStop(args: { session_id?: string } = {}): Promise<ApiResult> {
  // Soft-stop message-level reroll batches / UI live loops (do not abort in-flight NAI).
  requestMessageRerollStop();
  const sid = cleanText(args.session_id || '', 200);
  const stopped: string[] = [];
  for (const [jobId, meta] of jobRunMeta.entries()) {
    const liveSid = chatNoteSessionId('', { characterId: meta.characterId, chatId: meta.chatId });
    if (sid && meta.sessionId !== sid && liveSid !== sid) continue;
    const row = await idbGet('jobs', jobId);
    const state = String(row?.state || '');
    if (!ACTIVE_JOB_STATES.includes(state)) continue;
    cancelStreamJob(jobId);
    meta.cancelRequested = true;
    meta.userStop = true;
    jobLlmControllers.get(jobId)?.abort();
    const prev = (row?.result_json && (() => {
      try {
        return JSON.parse(String(row.result_json));
      } catch {
        return null;
      }
    })()) as Record<string, unknown> | null;
    const shotDone = toInt(prev?.shot_done, meta.publishedIds?.length || 0);
    const shotCount = toInt(prev?.shot_count, Math.max(shotDone, meta.publishedIds?.length || 0));
    await setJob(
      jobId,
      'cancelled',
      {
        phase: 'cancelled',
        progress: Number(prev?.progress) || Math.round((shotDone / Math.max(1, shotCount || 1)) * 100) || 0,
        message: '사용자 중단',
        shot_count: shotCount,
        shot_done: shotDone,
      },
      null,
    );
    stopped.push(jobId);
    dbg('job.stop_requested', { job_id: jobId, session: (sid || meta.sessionId || '').slice(-8), focus: true });
  }
  return {
    ok: true,
    stopped: stopped.length,
    job_ids: stopped,
    reroll_stop: true,
  };
}

// ── progress and state ─────────────────────────────────────────────────────

type PendingInlineRow = {
  shot_index: number;
  line: number;
  /** Streaming tag block this slot replaces. */
  inline_block?: number;
  waitBody?: string;
  aspect?: string;
  width?: number;
  height?: number;
  kind?: 'comic';
};

interface ProgressExtra {
  shot_count?: number;
  shot_index?: number;
  shot_done?: number;
  progress?: number;
  phase?: string;
  message?: string;
  cards_so_far?: number;
  /** Known line slots for bubble inline placeholders (spinner until image ready). */
  pending_inline?: PendingInlineRow[];
  /** Message index the pending rows belong to — UI must not paint them on other turns. */
  pending_message_index?: number;
}

/** Small by design: a progress row must never carry the tagged scene. */
function progressPayload(extra: ProgressExtra = {}): Record<string, unknown> {
  return {
    shot_count: extra.shot_count ?? 0,
    shot_index: extra.shot_index ?? 0,
    shot_done: extra.shot_done ?? 0,
    progress: extra.progress ?? 0,
    phase: extra.phase || 'generating',
    message: extra.message || '',
    cards_so_far: extra.cards_so_far,
    pending_inline: Array.isArray(extra.pending_inline) ? extra.pending_inline : undefined,
    pending_message_index: Number.isFinite(Number(extra.pending_message_index))
      ? Number(extra.pending_message_index)
      : undefined,
    debug_stage: getFocusStage() || getLastStage(),
    debug_error: getLastError()?.message || '',
  };
}

/** Strips payload fields that must never reach storage. */
function slimResultForStorage(result: unknown): unknown {
  if (!result || typeof result !== 'object') return result;
  return JSON.parse(
    JSON.stringify(result, (key, val: unknown) => {
      if (key === 'image_url' && typeof val === 'string' && val.startsWith('data:')) return '';
      if (key === 'tagged' || key === 'appearance' || key === 'debug_tail') return undefined;
      return val;
    }),
  );
}

async function setJob(
  jobId: string,
  state: JobState,
  result: unknown = null,
  error: string | null = null,
): Promise<void> {
  const meta = jobRunMeta.get(jobId);
  // After optimistic user-stop, ignore non-terminal progress (heartbeat / mid-shot).
  if (
    meta?.userStop
    && state !== 'cancelled'
    && state !== 'error'
    && state !== 'done'
  ) {
    return;
  }
  const row = await idbGet('jobs', jobId);
  if (!row) return;
  const next: Record<string, unknown> = { ...(row as unknown as Record<string, unknown>), state };
  const stored = slimResultForStorage(result) as Record<string, unknown> | null;
  if (stored && streamJob(jobId) && !streamJob(jobId)!.committed) {
    delete stored.pending_inline; delete stored.pending_message_index;
  }
  next.result_json = stored != null ? JSON.stringify(stored) : null;
  next.error = error;
  next.updated_at = Date.now() / 1000;
  const persistDisk = false;
  await idbPut('jobs', next, {persist:false});
  dbg('job.set', {
    message: `${state}${error ? ' ERR' : ''}${persistDisk ? '' : ' (mem)'}`,
    job_id: jobId,
    state,
    persist: persistDisk,
    err: error ? String(error).slice(0, 160) : '',
    background: state === 'generating',
    focus: state !== 'generating',
  });
}

// ── public API ─────────────────────────────────────────────────────────────

export async function createJob(request: IncomingRequest): Promise<ApiResult> {
  // 폴더 공통 태그 are read once here: the job itself joins them without waiting (its streaming blocks take turns).
  await readFolders().catch(() => undefined);
  const card = getConfig().card || {};
  if (card.power === false) throw new Error('Power가 OFF 상태입니다.');
  if (card.illustration_enabled === false) throw new Error('삽화가 꺼져 있어요.');
  const nai = getConfig().nai;
  const paid = request.inline_wait ? await lookupWaitPicture(request) : undefined;
  if (!paid?.card && imageBackendKind(nai) === 'nightmare' && !nai.nightmare_api_key?.trim()) {
    return { ok: false, accepted: false, error: { code: 'no_nightmare_key', message: 'API 연결에서 Nightmare 앱의 API 토큰을 입력해 주세요.' } };
  }
  if (!paid?.card && imageBackendKind(nai) === 'nai' && !naiHasAnyToken(nai)) {
    return {
      ok: false,
      accepted: false,
      error: {
        code: 'no_nai_key',
        message: 'NovelAI API 키를 먼저 입력하세요. 모델 설정에서 키를 넣어 주세요.',
      },
    };
  }
  const sessionId = writeSessionId({
    sessionId: request.session_id,
    characterId: request.character_id,
    unifiedSessionId: request.unified_session_id,
  }) || `sess_${uuid().replace(/-/g, '').slice(0, 12)}`;
  const foldChar = cleanText(request.character_id, 200);
  const liveSid = cleanText(request.session_id, 200);
  if (foldChar) {
    if (liveSid) {
      await rememberSessionAlias(liveSid, foldChar, {
        character_name: request.character_name,
        chat_id: request.chat_id,
        chat_name: request.chat_name,
        char_index: request.char_index,
        chat_index: request.chat_index,
      });
    }
  }
  const payload: JobRequest = { ...request, session_id: sessionId, unified_session_id: sessionId };
  if(payload.stream_park && payload.defer_attachment && !payload.stream_slots) {
    payload.stream_line_start=1;
    payload.stream_line_end=analysisBody(payload.assistant_text).split('\n').filter(Boolean).length;
  }
  const range=streamLineRange(payload);
  const group = payload.stream_slots;
  if(group && (!Array.isArray(group) || !range || !payload.defer_attachment || !group.length || group.length>20 ||
      group[0]?.n!==payload.inline_block || group.some(s=>!s || !Number.isInteger(s.n) || s.n<1 || s.n>999 ||
        !Number.isInteger(s.line) || s.line<range.start || s.line>range.end || typeof s.marker!=='string' || s.marker.length>60) ||
      new Set(group.map(s=>s.n)).size!==group.length))
    return {ok:false,error:{code:'bad_request',message:'그림 자리와 본문 범위를 확인해 주세요.'}};
  if (payload.stream_line_start!=null || payload.stream_line_end!=null) {
    // A tapped waiting slot is one line too, but placed at once rather than deferred.
    const lineCount = analysisBody(payload.assistant_text).split('\n').filter(Boolean).length;
    // A reply containing only a shot has a slot but no prose to count.
    const blockOnly = !lineCount && payload.inline_tagged && (Number.isInteger(payload.inline_block) || payload.inline_wait);
    if(!range || (!payload.defer_attachment && !payload.inline_wait) || (blockOnly ? 1 : lineCount)!==range.end)
      return {ok:false,error:{code:'bad_request',message:'선행 생성 줄 범위가 올바르지 않습니다.'}};
  }
  if (payload.defer_attachment) payload.force = false;
  if (payload.defer_attachment && (!payload.stream_id || !payload.host_message_id || !payload.character_id || !payload.chat_id)) return {ok:false,error:{code:'bad_request',message:'선행 생성 대상 ID가 필요합니다.'}};
  const occupied = streamOwnsMessage(payload);
  if (occupied) return {ok:false,busy:true,job_id:occupied};
  const busy = await busyReplyForRequest(payload, sessionId);
  const streamOwner = streamOwnsMessage(payload);
  if (streamOwner) return {ok:false,busy:true,job_id:streamOwner};
  if (busy) {
    dbg('job.busy', { message: busy.error.message || 'busy', key: jobKey(payload, sessionId), focus: true }, 'warn');
    return busy;
  }
  const jobId = uuid();
  const now = Date.now() / 1000;
  beginJobEpoch(jobId, payload, sessionId);
  registerStreamJob(jobId, payload);
  recordStreamBlock(payload);
  // Baked tokens own placement. Retagging must not scan/unlink gallery assets.
  try {
    await idbPut('jobs', {
      id: jobId,
      session_id: sessionId,
      state: 'queued',
      request_json: JSON.stringify(payload),
      result_json: null,
      error: null,
      created_at: now,
      updated_at: now,
    });
  } catch (error) {
    releaseJobRuntime(jobId);
    throw error;
  }
  // Intentionally not awaited: the UI polls `getJob`, so createJob returns as
  // soon as the job is durable.
  const restoreControls = hideJobControls(jobId, payload);
  runJob(jobId, paid).catch(async (err: unknown) => {
    console.error('[Inlay Nexus] job crashed', jobId, err);
    try {
      await setJob(jobId, 'error', null, String((err as Error)?.message || err).slice(0, 1500));
    } catch {
      /* the job row is already gone */
    }
  }).finally(() => { restoreControls(); releaseJobRuntime(jobId); });
  return { ok: true, accepted: true, job_id: jobId, session_id: sessionId, job_state: 'queued' };
}

export async function getJob(jobId: string): Promise<ApiResult> {
  const row = await idbGet('jobs', jobId);
  if (!row) return { ok: false, error: { code: 'not_found', message: 'job not found' } };
  const result = row.result_json ? (JSON.parse(row.result_json) as Record<string, unknown> | null) : null;
  const progress: Record<string, unknown> = {};
  if (result && typeof result === 'object') {
    for (const key of [
      'shot_count',
      'shot_index',
      'shot_done',
      'progress',
      'phase',
      'message',
      'cards_so_far',
      'pending_inline',
      'pending_message_index',
      'debug_stage',
      'debug_error',
    ]) {
      if (key in result) progress[key] = result[key];
    }
  }
  noteLastGeneratingPoll(jobId, row.state, result);
  const lineProgress=streamJob(jobId)?.lineAttachments?.stats() || result?.line_group;
  if(lineProgress)progress.line_group=lineProgress;
  // Result cards carry no display URL (see gallery.ts). Encoding here is what
  // once left the toast on generating N/N; attaching from cache was retention
  // the UI's own `resolveImageUrl` lookup makes redundant.
  return {
    ok: true,
    job_id: row.id,
    session_id: row.session_id,
    state: row.state,
    error: row.error,
    result,
    progress,
    debug: {
      last_stage: getLastStage(),
      last_error: getLastError(),
      // Leave room for slot, storage and bake diagnostics in the final result
      // without pushing the tagger setup out of a one-shot trace or growing live polls.
      events: eventsForJob(jobId, row.state === 'done' || row.state === 'error' || row.state === 'cancelled' ? 48 : 40),
    },
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

// ── the run loop ───────────────────────────────────────────────────────────

async function runJob(jobId: string, paid: Awaited<ReturnType<typeof lookupWaitPicture>>): Promise<void> {
  const row = await idbGet('jobs', jobId);
  if (!row) return;
  const deferred = streamJob(jobId);
  const request = deferred?.request ?? JSON.parse(row.request_json ?? '{}') as JobRequest;
  const lineRange=streamLineRange(request);
  // A streaming-tag block is one shot the chat model already wrote: no tagger, no line budget.
  // A broken block is asked to be fixed first (repairInlineShot); one still broken
  // becomes a pink slot, and only a tap on it lets the tagger draw that one shot.
  const inlineBlock = lineRange && request.defer_attachment && Number.isInteger(request.inline_block) ? request.inline_block! : null;
  const inlineWait = lineRange && !request.defer_attachment && typeof request.inline_wait === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(request.inline_wait) ? request.inline_wait : '';
  const slots = request.stream_slots;
  const park = !!deferred && request.stream_park === true;
  const oneSlot = !slots && (inlineBlock !== null || !!inlineWait);
  // Batch generation runs one slot after another and writes them all at its end (inline-waits).
  const deferWait = !!inlineWait && request.inline_wait_defer === true;
  // Keep the normal job lock and progress contract. A batch owns one final
  // write, so return the original card to it without touching the message here.
  if (inlineWait && paid?.card) {
    const cardId = paid.card;
    if (await cancelJobIfStale(jobId)) return;
    if (!deferWait) {
      const saved = await enqueueBakeWrite(() => writeWaitImage({ ...jobChatTarget(request),
        waitId: inlineWait, cardId, block: request.inline_wait_block }));
      if (!saved) {
        await setJob(jobId, 'error', null, '그림을 채팅에 저장하지 못했어요. 기존 그림으로 다시 시도할 수 있어요.');
        return;
      }
      await dropInlineWait(inlineWait).catch(err => dbg('job.wait.drop.fail', { message: String(err) }, 'warn'));
    }
    await setJob(jobId, 'done', { cards: [{ id: cardId, shot_index: 0 }], message_index: request.message_index,
      shot_count: 1, shot_done: 1, progress: 100, phase: 'done', message: '저장된 그림을 사용했어요.' });
    return;
  }
  let inline = oneSlot && request.inline_tagged && typeof request.inline_tagged === 'object' ? request.inline_tagged : null;
  const inlineRaw = oneSlot && !inline && typeof request.inline_raw === 'string' ? request.inline_raw.slice(0, 12000) : '';
  if (inlineRaw) {
    inline = inlineShotTagged(inlineRaw, lineRange?.end || 1);
    if (inline && inlineBlock !== null) recordStreamBlock(request, inline);
  }
  // The block's JSON as the chat model wrote it, for its waiting block when no image comes;
  // without it (an older client), the shot itself, written back as JSON.
  const blockBody = (shot: TaggerResult | null): string => typeof request.inline_body === 'string' && request.inline_body.trim() ? request.inline_body.slice(0, 12000)
    : inlineRaw || (shot ? JSON.stringify({ place: shot.scenes?.[0]?.place || '', ...(shot.scenes?.[0]?.shots?.[0] || {}), line: undefined, paragraph: undefined }) : '');
  const lineLimits=slots ? {min:slots.length,max:slots.length} : park ? {min:Number(getConfig().card.image_min)||1,max:Number(getConfig().card.image_max)||3} : oneSlot ? {min:1,max:1} : lineRange ? streamLineImageLimits(getConfig().card) : null;
  request.analysis_lines = true;
  const sessionId = String(row.session_id ?? '');
  const noteSessionId = chatNoteSessionId(request.session_id, request);
  // 봇·세션 프리셋: looked up once, so every shot of the job draws with the same one.
  const presetId = await effectivePresetIdFor(request.character_id, noteSessionId);
  const outfitRevision = sessionOutfitRevision(noteSessionId);
  const llmController = new AbortController();
  jobLlmControllers.set(jobId, llmController);
  const llmOptions = { signal: llmController.signal, tagging: true };
  const prevCtx = getJobContext();
  setJobContext(jobId);
  // While this job runs, the note changes it makes wait for its bake (chat-session-store),
  // and its shots register together with that bake, not one character write per image.
  holdChatNote(noteSessionId);
  holdShotAssets();
  // And the bot it reads is read once per write, not once per question (current-bot).
  const releaseBot = [holdBotScope(sessionId), holdBotScope(noteSessionId)];
  // A picture of a reply still being written: the reply holds the bot to its end, so its next picture and the work
  // its end starts read it no more (current-bot's holdReplyBot). Any other job only says the reply's work goes on.
  const replyBot = cleanText(request.character_id || '', 200);
  if (request.defer_attachment) holdReplyBot(replyBot); else replyBotBusy(replyBot);
  // Freezes of Risu's page are looked for while a job is at work (core/debug), not all session long.
  const releaseStalls = holdStallMonitor();
  const jobSpan = dbgSpan('job.run');
  dbg('job.start', {
    job_id: jobId,
    session_id: sessionId,
    message_index: request.message_index,
    text_len: String(request.assistant_text || '').length,
    // Report the path that actually ran, even if settings changed after the request.
    mode: inlineWait ? (deferWait ? 'wait-all' : 'wait-one')
      : deferred ? (inlineBlock !== null && !slots ? 'stream-main' : 'stream-aux') : 'after',
    trigger: inlineWait || request.force === true ? 'manual'
      : deferred || request.force === false ? 'auto' : 'unknown',
  });
  // Background shot saves (publish/hash/card row). Hoisted so catch can drain.
  let pendingShotSave: Promise<void> = Promise.resolve();
  let shotSaveFailed: unknown = null;
  let durableSpinners = false;
  let streamCardsRebound = false;
  const completedSpinnerCards = new Map<number,string>();
  const bakedSpinnerShots = new Set<number>();
  let waitBakeAttempted = false;
  let refreshComicRetries: (() => Promise<void>) | undefined;
  // Each spinner's shot, kept (inline-wait-store) from the moment it is written: one
  // that never gets its image (NovelAI busy with another app, a reload) becomes a pink
  // slot a double tap draws from this shot, with no tagger call. Keyed `jobId_shot`.
  const keptSpinners = new Map<string, number>();
  const failedShots = new Map<number, unknown>();
  // A message's own tag job writes its slots pink from the start (`jobId_shot`): one it
  // cannot draw stays a pink slot with no write. Other jobs keep the spinner frame.
  const pinkSlots = !deferred && !inlineWait;
  const requestMainTagger = async (messages: Parameters<typeof callLlm>[1]): Promise<string | null> => {
    const invoke = () => callLlm(resolveLlmRole(getConfig(), 'main'), messages, llmOptions);
    const retryEnabled = () => getConfig().card?.llm_json_retry === true;
    const isAbort = (error: unknown) => (error as { name?: unknown })?.name === 'AbortError';
    const runOnce = async (): Promise<string> => {
      const text = await invoke();
      if (!cleanText(text)) throw new Error('메인 태거가 빈 응답을 반환했습니다.');
      return text;
    };
    try {
      return await runOnce();
    } catch (firstError) {
      if (isAbort(firstError) || !retryEnabled()) throw firstError;
      if (await cancelJobIfStale(jobId, 'superseded after tagger request error')) return null;
      const detail = String((firstError as Error)?.message || firstError).slice(0, 800);
      dbg('job.tagger.request_fail', { err: detail.slice(0, 160), retry: true }, 'warn');
      await setJob(jobId, 'tagging', {
        phase: 'tagging', progress: 0.28, message: '태거 요청 오류 → 재시도 중…',
        shot_count: 0, shot_done: 0, debug_stage: 'job.tagger_request_retry',
      });
      try {
        return await runOnce();
      } catch (retryError) {
        if (isAbort(retryError)) throw retryError;
        throw new Error(`메인 태거 요청 재시도 실패 · ${String((retryError as Error)?.message || retryError).slice(0, 400)} (첫 오류: ${detail.slice(0, 240)})`);
      }
    }
  };
  /**
   * The job ended: slots still without their image are pink already and keep their
   * shot; the shots of the drawn ones are let go. A job another run has replaced lets
   * all of them go (that run lays its own slots out).
   */
  async function settleKeptSpinners(): Promise<void> {
    const meta = jobRunMeta.get(jobId), current = meta && jobEpochByKey.get(meta.key);
    const owns = !!meta && current?.jobId === jobId && current.epoch === meta.epoch;
    const unfinished = [...keptSpinners].filter(([, shot]) => !bakedSpinnerShots.has(shot)).map(([id]) => id);
    if (owns && unfinished.length) await refreshComicRetries?.();
    await dropInlineWaits([...keptSpinners.keys()].filter(id => !owns || !unfinished.includes(id)));
  }
  async function finishCompletedSpinners(): Promise<boolean> {
    if(deferred?.lineAttachments)return false;
    if (deferred && (!deferred.committed || deferred.cancelled)) return false;
    if (waitBakeAttempted || !durableSpinners || !completedSpinnerCards.size) return false;
    return enqueueBakeWrite(async () => {
      const meta = jobRunMeta.get(jobId);
      const current = meta && jobEpochByKey.get(meta.key);
      // A user stop keeps paid shots only while this epoch owns the message.
      if (!meta || current?.jobId !== jobId || current.epoch !== meta.epoch ||
          (meta.cancelRequested && !meta.userStop)) return false;
      const cards = [...completedSpinnerCards].filter(([shot])=>!bakedSpinnerShots.has(shot)).sort((a, b) => a[0] - b[0])
        .map(([shot, cardId]) => ({ shot, cardId }));
      if(cards.length) {
        // Stop remounting previews before the one final message write. Existing
        // preview DOM stays visible until Risu replaces that message. A deferred slot
        // keeps its preview until the run's own write.
        const closePreview = Reflect.get(globalThis, '__OMNI_CLEAR_SPINNER_PREVIEW__');
        if (!deferWait && typeof closePreview === 'function') await closePreview(jobId);
        // A tapped slot never became a spinner: its image replaces the slot itself, in one write.
        if (deferWait) { /* shown in its slot; the run writes it with the others */ }
        else if (inlineWait) {
          waitBakeAttempted = true;
          const saved = await writeWaitImage({ ...jobChatTarget(request), waitId: inlineWait,
            cardId: cards[0]!.cardId, ...(request.inline_wait_block ? { block: String(request.inline_wait_block) } : {}) });
          if (!saved) throw new Error('채팅에 그림을 저장하지 못했어요. 분홍 칸의 태그는 유지해요.');
        }
        else if (pinkSlots) {
          waitBakeAttempted = true;
          const written = new Set(await writeWaitImages(jobChatTarget(request), cards.map(card => ({ waitId: `${jobId}_${card.shot}`, cardId: card.cardId }))));
          if (!written.size) throw new Error('Slots missing');
          for (const card of cards) if (written.has(`${jobId}_${card.shot}`)) bakedSpinnerShots.add(card.shot);
        }
        else if(!await finishJobSpinners({...jobChatTarget(request),jobId,cards})) throw new Error('Spinner slots missing');
        if (!pinkSlots && !deferWait) for(const card of cards) bakedSpinnerShots.add(card.shot);
        meta.publishedIds=(meta.publishedIds || []).filter(id=>!cards.some(card=>card.cardId===id));
      }
      return cards.length > 0;
    });
  }
  try {
    if (await cancelJobIfStale(jobId, 'superseded before start')) return;
    // Canonical source: the stored Risu message body, so tagger L-numbers
    // and spinner placement address the same lines. Only when no stored
    // message is reachable (unified view, out-of-range index) does the
    // request text stand in — there is no stored original there at all.
    const storedBody = deferred ? null : await readStoredMessageBody(request.char_index, request.chat_index, request.message_index);
    request.assistant_text = analysisBody(stripBakeTokens(storedBody ?? request.assistant_text));
    if (await cancelJobIfStale(jobId, 'superseded before tagging')) return;
    if (inlineRaw && !inline) {
      // The model's own block, broken: one short request fixes its syntax; the scene stays the writer's.
      await setJob(jobId, 'tagging', { phase: 'tagging', progress: 0, message: '스트리밍 태그 블록 고치는 중…', shot_count: 0, shot_done: 0, debug_stage: 'job.inline_repair' });
      const lines = String(request.assistant_text || '').split('\n').filter(Boolean);
      inline = await repairInlineShot(inlineRaw, lines.at(-1) || '', lineRange?.end || lines.length || 1, llmOptions)
        .catch(error => { dbg('job.inline_repair.fail', { message: String((error as Error)?.message || error).slice(0, 200) }, 'warn'); return null; });
      dbg('job.inline_repair', { fixed: !!inline });
      if (inline && inlineBlock !== null) recordStreamBlock(request, inline);
      if (await cancelJobIfStale(jobId, 'superseded after block repair')) return;
      // Still broken: a pink slot at the block, so a tap can try again (a tap's own job falls back to the tagger).
      if (!inline && inlineBlock !== null && lineRange) {
        const retry = { tagged: null, raw: inlineRaw, line: lineRange.end, characterId: String(request.character_id || ''), chatId: String(request.chat_id || ''), body: blockBody(null) };
        deferred?.lineAttachments?.plan(jobId, { jobId, shots: [{ shot_index: 0, line: lineRange.end, inline_block: inlineBlock, width: 832, height: 1216 }], completed: completedSpinnerCards, retry });
        deferred?.lineAttachments?.settle(jobId);
        const failed = { cards: [], shot_count: 1, shot_done: 0, shot_failed: 1, progress: 100, phase: 'error', message: '블록 JSON을 고치지 못했습니다 · 대기 칸에서 다시 생성할 수 있어요', message_index: request.message_index ?? -1 };
        if (deferred && !deferred.committed && !deferred.cancelled) { await setJob(jobId, 'generating', { ...failed, phase: 'waiting_output', message: '블록 고치기 실패 · 응답 완료 대기…' }); await deferred.ready; }
        if (await cancelJobIfStale(jobId)) return;
        if (deferred?.committed) await deferred.lineAttachments?.waitFinished().catch(err => dbg('job.group.bake.fail', { message: String(err) }, 'warn'));
        await setJob(jobId, 'error', failed, failed.message);
        jobSpan.end({ message: 'inline block unrepaired', cards: 0 });
        return;
      }
    }
    await setJob(jobId, 'tagging', {
      phase: 'tagging',
      progress: 0,
      message: '장면 태깅 중…',
      shot_count: 0,
      shot_done: 0,
      debug_stage: 'job.tagging',
    });

    const unifiedSessionId = cleanText(request.unified_session_id || '', 200);
    const characterId = cleanText(request.character_id || '', 200);
    const sourceSessionIds = Array.isArray(request.source_session_ids)
      ? request.source_session_ids.map((s) => cleanText(s, 200)).filter(Boolean)
      : [];

    // Lorefilter: whitelist character lore before assets/tagger (fail-open).
    if (characterId && !inline && getConfig().card?.lorebook !== false) {
      try {
        const hostLore = await fetchHostLorebookEntries();
        const book = hostLore.length
          ? hostLore
          : Array.isArray(request.lorebook)
            ? request.lorebook
            : [];
        if (book.length) {
          const selected = await ensureLorefilter(characterId, book);
          const filtered = applyLorefilter(book, selected);
          request.lorebook = filtered;
          request.lore_trigger_keys = collectTriggeredLoreKeys(
            filtered,
            cleanText(request.assistant_text || '', TAGGER_REFERENCE_LIMIT),
          );
          dbg('job.lorefilter', {
            character_id: characterId,
            selected: selected.length,
            in: book.length,
            out: filtered.length,
            focus: true,
          });
        }
      } catch (err) {
        dbg(
          'job.lorefilter.fail',
          { message: String((err as Error)?.message || err) },
          'warn',
        );
      }
    }

    // Asset references use one collector; only the receiving tagger differs by mode.
    const assetMode = normalizeAssetNaiTagsMode(getConfig().card?.asset_nai_tags);
    let skipAssetInject = false;
    if (assetMode === 'prepass' && !inline) {
      const { collected: assetCollected, images } = await collectGenerationAssets(request);
      if (assetCollected?.block || images.length) {
        await setJob(jobId, 'tagging', {
          phase: 'tagging',
          progress: 0.05,
          message: '에셋 캐릭터 룩 태깅 중…',
          shot_count: 0,
          shot_done: 0,
          debug_stage: 'job.char_looks',
        });
        if (await cancelJobIfStale(jobId, 'superseded before char looks')) return;
        try {
          const lookAssetNames = (assetCollected?.packed.groups || []).flatMap((g) => g.assets.map((a) => a.name));
          const lookMessages = await buildCharacterLooksMessages(
            request,
            assetCollected?.block || '',
            lookAssetNames,
            [],
          );
          lookMessages.push(...await characterImageInput(images, getConfig().card.image_analysis_separate === true, {
            continueOnAnalysisFailure: true, ...llmOptions,
          }));
          dbg('job.char_looks.messages', {
            mode: assetMode,
            msgs: lookMessages.length,
            assets: lookAssetNames,
            groups: (assetCollected?.packed.groups || []).map((g) => g.trigger),
            previews: (assetCollected?.previews || []).map((p) => p.name),
          });
          const lookRaw = await callLlm(resolveLlmRole(getConfig(), 'asset_char'), lookMessages, llmOptions);
          if (await cancelJobIfStale(jobId, 'superseded after char looks')) return;
          const lookTagged = parseJsonLoose(lookRaw) as TaggerResult;
          if (!Array.isArray(lookTagged?.new_characters)) {
            throw new Error('응답에 new_characters 배열이 없습니다.');
          }
          const newChars = lookTagged.new_characters;
          if (newChars.length) {
            await mergeRosterFromTagged({
              sessionId,
              tagged: { new_characters: newChars, scenes: [] },
              shotChars: [],
              unifiedSessionId,
              characterId,
              sourceSessionIds,
              assetLooks: true,
              originalHints: assetCollected?.originalHints || {},
              bufferWrites: true,
            });
          }
          const filledLooks = newChars.filter((c) => characterHasAppearance(c)).length;
          skipAssetInject = true;
          dbg('job.char_looks.done', {
            mode: assetMode,
            new_characters: newChars.length,
            filled_looks: filledLooks,
            raw_len: String(lookRaw || '').length,
          });
        } catch (err) {
          skipAssetInject = false;
          dbg(
            'job.char_looks.fail',
            { mode: assetMode, message: String((err as Error)?.message || err) },
            'warn',
          );
          // A failed prepass must not silently turn into another paid main
          // request with asset injection, hiding which response was broken.
          if ((err as Error)?.name === 'AbortError') throw err;
          throw new Error(`에셋 태거 실패 · ${String((err as Error)?.message || err)}`);
        }
      }
      // The prepass owns all asset references even when none were found.
      skipAssetInject = true;
    }

    await setJob(jobId, 'tagging', {
      phase: 'tagging',
      progress: 10,
      message: '장면 태깅 중…',
      shot_count: 0,
      shot_done: 0,
      debug_stage: 'job.tagging',
    });

    if (slots) {
      await earlierRosterWrites(request,120_000);
      if (await cancelJobIfStale(jobId)) return;
    }
    // Keep the rules identical even on a short final batch. Exact targets come last.
    const promptLimits=slots ? {min:1,max:getConfig().card.stream_batch_size || 2} : lineLimits;
    const messages = inline ? [] : await buildTaggerMessages(request, { skipAssetInject, ...llmOptions, ...(promptLimits ? {lineImageLimits:promptLimits} : {}) });
    dbg('job.tagger.messages', { msgs: messages.length, skip_asset_inject: skipAssetInject, inline: !!inline });
    if (!inline && getConfig().card?.preprocessing) {
      const card = getConfig().card;
      const pre = preprocessPrompt(await getPrompt('preprocess'), lineLimits?.min ?? card.image_min, lineLimits?.max ?? card.image_max,!!lineLimits);
      if (pre) {
        // The message to tag: last, but for a batch of lines, where what changes with the batch follows it (tagger.ts).
        const textAt = taggerTextIndex(messages), where = textAt >= 0 && textAt < messages.length - 1 ? 'above' : 'below';
        const preMessages = [{ role: 'system', content: pre }, messages[textAt < 0 ? messages.length - 1 : textAt]!];
        const summary = await requestMainTagger(preMessages);
        if (summary === null) return;
        if (await cancelJobIfStale(jobId, 'superseded during preprocess')) return;
        // Before the last turn either way: the message itself, or (a batch) the line naming the batch's lines.
        messages.splice(messages.length - 1, 0, {
          role: where === 'above' ? 'user' : 'system', // after the reply (a batch): a user turn, as all that follows it there (tagger.ts)
          content: `## Preprocess reference\nThis draft may contain mistakes. Verify it against the original message ${where}. Keep the original L line numbers; follow the tagging rules and author's notes when they conflict with this draft.\n${summary}`,
        });
      }
    }
    // Keep existing images until their replacement slots are ready. Cleanup
    // shares the spinner write so the host never renders a cleared-only message.
    const taggedRaw0 = inline ? JSON.stringify(inline) : await requestMainTagger(messages);
    if (taggedRaw0 === null) return;
    if (await cancelJobIfStale(jobId, 'superseded after tagging')) return;
    let taggedRaw = taggedRaw0;
    const readMainTagger = (raw: string): { tagged: TaggerResult; shots: TaggedShot[] } => {
      const tagged = parseShotResult(raw);
      if(slots) {
        const rows=(tagged.scenes || []).flatMap(scene=>scene.shots || []);
        if(rows.length!==slots.length)throw new Error('그림 자리 '+slots.length+'개에 맞춰 장면을 하나씩 작성해 주세요.');
        rows.forEach((shot,i)=>{
          const slot=slots[i]!;
          shot.line=slot.line;
          shot.kind=slot.comic?'comic':'illustration';
          if(slot.aspect!=='fixed')shot.aspect=slot.aspect;
        });
      }
      const shots = flattenShots(tagged, request.assistant_text);
      const range=streamLineRange(request);
      if(range && shots.some(shot=>Number(shot.line)<range.start || Number(shot.line)>range.end))
        throw new Error(`선행 생성은 L${range.start}~L${range.end}에서만 장면을 선택해야 합니다.`);
      if (!shots.length && !(lineLimits?.min===0 && Array.isArray(tagged.scenes) && tagged.scenes.every(scene=>Array.isArray(scene.shots) && scene.shots.length===0)))
        throw new Error('태거가 shot을 반환하지 않았습니다.');
      if (lineLimits && shots.length<lineLimits.min)throw new Error(`이 구간은 최소 ${lineLimits.min}개 이미지가 필요합니다.`);
      return { tagged, shots };
    };
    let tagged: TaggerResult;
    let shots: TaggedShot[];
    try {
      ({ tagged, shots } = readMainTagger(taggedRaw));
    } catch (parseErr) {
      const errMsg = String((parseErr as Error)?.message || parseErr).slice(0, 800);
      // The model's own block has no tagger conversation to retry in.
      if (inline) throw new Error(`스트리밍 태그 블록 오류 · ${errMsg}`);
      const retryOn = getConfig().card?.llm_json_retry === true;
      dbg('job.tagger.json_fail', {
        err: errMsg.slice(0, 160),
        raw_len: String(taggedRaw || '').length,
        retry: retryOn,
      }, 'warn');
      if (!retryOn) throw new Error(`메인 태거 실패 · ${errMsg}`);
      if (await cancelJobIfStale(jobId, 'superseded before json retry')) return;
      dbg('job.tagger.json_retry', { err: errMsg.slice(0, 160), raw_len: String(taggedRaw || '').length }, 'warn');
      await setJob(jobId, 'tagging', {
        phase: 'tagging',
        progress: 0.28,
        message: '태거 JSON 오류 → 재시도 중…',
        shot_count: 0,
        shot_done: 0,
        debug_stage: 'job.tagger_json_retry',
      });
      messages.push(
        { role: 'assistant', content: String(taggedRaw || '').slice(0, 12000) },
        {
          role: 'user',
          content:
            `이전 응답 JSON 파싱 실패:\n${errMsg}\nformat 스키마에 맞는 JSON 객체 하나만 다시 출력하세요. scenes[].shots에 컷을 넣으세요.`,
        },
      );
      taggedRaw = await callLlm(resolveLlmRole(getConfig(), 'main'), messages, llmOptions);
      if (await cancelJobIfStale(jobId, 'superseded after json retry')) return;
      try {
        ({ tagged, shots } = readMainTagger(taggedRaw));
      } catch (retryErr) {
        throw new Error(`메인 태거 · ${TAGGER_JSON_RETRY_FAIL_MESSAGE} · ${String((retryErr as Error)?.message || retryErr).slice(0, 400)}`);
      }
    }
    dbg('job.tagger.done', { shots: shots.length, raw_len: String(taggedRaw || '').length });
    const card = getConfig().card || {};
    const imageMin = lineLimits?.min ?? Math.max(1, Number(card.image_min ?? 1));
    const imageMax = lineLimits?.max ?? Math.max(imageMin, Number(card.image_max ?? 3));
    shots = shots.slice(0, imageMax);
    if (!shots.length && lineLimits) {
      deferred?.lineAttachments?.plan(jobId,{jobId,shots:[],completed:completedSpinnerCards});
      deferred?.lineAttachments?.settle(jobId);
      const result={cards:[],shot_count:0,shot_done:0,progress:100,phase:'done',message:'구간 이미지 생략',message_index:request.message_index ?? -1};
      if(deferred && !deferred.committed && !deferred.cancelled) {
        await setJob(jobId,'generating',{...result,phase:'waiting_output',message:'이미지 생략 · 응답 완료 대기…'});
        await deferred.ready;
      }
      if(await cancelJobIfStale(jobId))return;
      if(deferred?.committed)await deferred.lineAttachments?.waitFinished();
      await setJob(jobId,'done',{...result,message_index:request.message_index ?? -1});
      jobSpan.end({message:'line batch skipped',cards:0});return;
    }
    shots = applyComicAspect(shots, card.comic_aspect);

    const charMax = characterMaxLimit(card);
    const allChars = shots.flatMap(shot => directShot(shot) ? liteCaptions(shot, charMax) : shot.characters || []);
    // A streaming block reads the roster after the reply's earlier blocks wrote theirs:
    // someone block 1 registered is then known by name in block 2, even when both close at once.
    if (!slots && inlineBlock !== null) await earlierRosterWrites(request);
    const outfitChoices: OutfitChoice[] = [];
    let roster = await mergeRosterFromTagged({
      sessionId, noteSessionId,
      tagged,
      shotChars: allChars, outfitChoices,
      unifiedSessionId,
      characterId,
      sourceSessionIds,
      // People it registers go out with its bake's character write (character-roster).
      bufferWrites: true,
    });
    // 외형 없는 인물은 보조 모델로 채우기 (card.stream_fill_looks): someone this block draws who is registered nowhere and
    // whose looks it did not write is made by the character LLM first, as the Omni viewer's 외형 없음 · 눌러서 만들기 makes
    // one. Only this block waits for it: the reply's other blocks are jobs of their own and go on to be drawn.
    if (inlineBlock !== null && card.stream_fill_looks !== false) {
      const lookless = peopleWithoutLooks(allChars, roster);
      if (lookless.length) {
        await setJob(jobId, 'tagging', { phase: 'tagging', progress: 0, message: `외형 만드는 중… ${lookless.map(char => cleanText(char.name, 40)).join(', ')}`, shot_count: shots.length, shot_done: 0, debug_stage: 'job.fill_looks' });
        const made = await makeMissingLooks({ characterId, sessionId: noteSessionId, people: lookless, story: request.assistant_text });
        // Saved as this job saves everyone: buffered, out with its bake (never a character write mid-reply).
        if (made.length) roster = await mergeRosterFromTagged({ sessionId, noteSessionId, tagged: { new_characters: made, scenes: [] } as unknown as TaggerResult, shotChars: [], unifiedSessionId, characterId, sourceSessionIds, bufferWrites: true });
        if (await cancelJobIfStale(jobId)) return;
      }
    }
    const choices = replyOutfitChoices(request,outfitChoices);
    const updateChoices = (shot: TaggedShot) => {
      if (!choices.length) return;
      applyOutfitChoices(shot.characters || [], choices);
      const page = shot.comic_page as Partial<import('../domain/comic/page').ComicPage> | undefined;
      if (Array.isArray(page?.slots)) applyOutfitChoices(page.slots,choices);
      if (Array.isArray(page?.cuts)) for (const cut of page.cuts) {
        if (Array.isArray(cut?.characters)) applyOutfitChoices(cut.characters,choices);
      }
    };
    if (!slots && inlineBlock !== null) {
      if (choices.length) {
        shots.forEach(updateChoices);
        recordStreamBlock(request, {...tagged, scenes:[{shots}]});
      }
      rosterWritten(request);
    }
    roster = rosterWithSessionOutfits(roster, await getSessionAuthorNote(noteSessionId));
    // 폴더 공통 태그: joined here, on the copy every shot of this job resolves its people from (never saved back).
    roster = rosterWithFolderLooksNow(roster, characterId);
    const successfulOutfitShots = new Map<number, TaggedShot>();
    dbg('job.roster', { roster: roster.length });
    for (const shot of shots) {
      // Lite pages have one entry per appearance and no comic_page wrapper.
      if (directShot(shot) || shotKeepsComicSlots(shot)) continue;
      shot.characters = dedupeShotCharacters(shot.characters || [], roster, charMax, true);
    }    // Session-remembered outfits (id-keyed, from prior generations in this
    // chat). Roster first, then the note, then the clothed default inside
    // applyWearContinuityToShots.
    const noteWearById = new Map<string, string>();
    const noteWearByName = new Map<string, string>();
    try {
      const remembered = ((await getSessionAuthorNote(noteSessionId)) as unknown as Record<string, unknown>).wear;
      if (Array.isArray(remembered)) {
        for (const entry of remembered) {
          const rec = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : null;
          const wear = parseWearState(rec?.wear);
          if (!wear) continue;
          const id = cleanText(rec?.id, 200);
          const nm = cleanText(rec?.name, 200).toLowerCase();
          if (id) noteWearById.set(id, wear);
          if (nm) noteWearByName.set(nm, wear);
        }
      }
    } catch { /* no session note yet */ }
    // Earlier blocks of this streaming reply (or of a tapped slot's message) come
    // first: the note only learns them when the reply ends.
    // Folded by who they are, so an alias in one block and the name in the next agree.
    const priorKey = (name: string): string => {
      const rec = resolveCharacter(name, roster);
      return rec?.id ? 'id:' + rec.id : 'name:' + String(name || '').toLowerCase();
    };
    const previousLayers = new Map<string, ReturnType<typeof advanceLayer>>();
    const priorWear = new Map<string, string>(), priorCostume = new Map<string, unknown>();
    const layerOwner = (name: string, costume: unknown) => {
      const row = resolveCharacter(name, roster);
      return row && card.lite_mode && card.costume ? { ...row, ...resolveCostumeWear(row, costume) } : row;
    };
    for (const list of inlineBlock !== null ? streamOutfitsBefore(request) : outfitsFromRequest(request.inline_prior)) {
      for (const row of list) {
        const key = priorKey(row.name);
        if (card.underwear_enabled) {
          const person = layerOwner(row.name, row.costume ?? priorCostume.get(key));
          if (hasUnderwear(person)) previousLayers.set(key, advanceLayer(person, previousLayers.get(key), row.wear, row.underwear));
        }
        if (row.wear) priorWear.set(key, row.wear);
        if (row.costume !== undefined) priorCostume.set(key, row.costume);
      }
    }
    const wearPrev = (name: string): unknown => {
      const rec = resolveCharacter(name, roster);
      return (priorWear.size ? priorWear.get(priorKey(name)) : undefined)
        ?? rec?.wear_state
        ?? (rec?.id ? noteWearById.get(String(rec.id)) : undefined)
        ?? noteWearByName.get(String(name || '').toLowerCase());
    };
    applyCreatedCostumesToShots(
      shots,
      createdCostumeWearByName(collectCostumePairs({
        new_costumes: (tagged as { new_costumes?: unknown }).new_costumes,
        new_characters: tagged.new_characters,
        shots,
      })),
    );
    shots.forEach(updateChoices);
    reuseCreatedCostumePicks(shots, collectCostumePairs({new_costumes: tagged.new_costumes, new_characters: tagged.new_characters, shots}), roster);
    applyCostumeContinuityToShots(shots, (name) => {
      const stated = priorCostume.size ? priorCostume.get(priorKey(name)) : undefined;
      if (stated !== undefined) return stated;
      const rec = resolveCharacter(name, roster);
      if (!rec) return undefined;
      const { costumes, active_costume } = ensureCostumes(rec);
      return costumes[active_costume]?.name ?? active_costume;
    });
    // A provisional outfit must not become an explicit change on a later illustration.
    const pendingPage = shots.findIndex(shot => isComicShot(shot) && !shotKeepsComicSlots(shot));
    const wearPreview = shots.map((shot, i) => pendingPage >= 0 && i >= pendingPage
      ? { ...shot, characters: shot.characters?.map(ch => ({ ...ch })) }
      : shot);
    const inheritOutfits = (list: TaggedShot[]) => {
      applyWearContinuityToShots(list, wearPrev);
      if (!card.underwear_enabled) return;
      const running = new Map(previousLayers);
      for (const shot of list) for (const ch of shot.characters || []) {
        const name = cleanText(ch?.name, 200);
        const person = name && layerOwner(name, ch.costume);
        if (!person || !hasUnderwear(person)) continue;
        const key = priorKey(name);
        const next = advanceLayer(person, running.get(key), ch.wear_state, ch.underwear);
        ch.underwear = next.underwear;
        running.set(key, next);
      }
    };
    inheritOutfits(wearPreview);
    let sessionLocation = '';
    try {
      sessionLocation = cleanText((await getSessionAuthorNote(noteSessionId) as { location?: unknown }).location, 800);
    } catch { /* no session note yet */ }
    const noteLocation = sessionLocation;
    // The place an earlier block of this reply (or of a tapped slot's message) states comes first.
    const priorLocation = inlineBlock !== null ? streamLocation(request) : cleanText(request.inline_prior_location, 800);
    sessionLocation = applyLocationContinuityToShots(shots, priorLocation || sessionLocation);
    // 옴니 뷰어 stages the reply in its first picture's place, when its cast block named none.
    const pictured = shots.map(shot => cleanText(shot.location, 400)).find(Boolean);
    if (pictured && request.host_message_id) void rememberReplyPlace(cleanText(request.character_id, 200), cleanText(request.chat_id, 200), cleanText(request.host_message_id, 200), pictured, inlineBlock !== null ? Math.max(1, Number(inlineBlock) || 1) : 1).catch(error => dbg('job.place', { message: String(error) }, 'warn'));
    // A streaming reply saves the last place any of its blocks states, whichever block finishes last.
    const locationToSave = (): string => inlineBlock !== null ? streamLocation(request, false) || noteLocation : sessionLocation;
    // A slot tapped on an older reply draws in that reply's state, but never moves the
    // chat's current place or outfits back to it.
    let newest: Promise<boolean> | undefined;
    const savesSessionState = (): Promise<boolean> => newest ??= (async () => {
      if (!inlineWait) return true;
      const chat = await Promise.resolve(risuHost()?.getChatFromIndex?.(Number(request.char_index), Number(request.chat_index))).catch(() => null) as { message?: Array<{ role?: unknown }> } | null;
      const messages = Array.isArray(chat?.message) ? chat!.message : [];
      let last = messages.length - 1;
      while (last >= 0 && !['char', 'assistant', 'bot'].includes(String(messages[last]?.role))) last--;
      return last === Number(request.message_index);
    })();
    if ((!deferred || deferred.committed) && await savesSessionState()) await persistSessionLocation(noteSessionId, locationToSave());

    const ready = new Set<number>();
    const done = new Set<number>();
    const inflight = new Set<number>();
    const order = shots.map((_, i) => i);
    const waitingForWear: number[] = [];
    for (let i = 0; i < shots.length; i += 1) {
      const shot = shots[i]!;
      if (isComicShot(shot)) continue;
      // Overlap independent illustrations with layout. A missing state may depend on its final cut.
      if (pendingPage >= 0 && i > pendingPage && shot.characters?.some(ch => !parseWearState(ch?.wear_state) ||
        (card.underwear_enabled && !ch.underwear && hasUnderwear(resolveCharacter(cleanText(ch.name, 200), roster))))) {
        waitingForWear.push(i);
      } else ready.add(i);
    }
    let comicFinished = !shots.some((s) => isComicShot(s));
    let releaseComic: () => void = () => {};
    const comicGate = new Promise<void>((resolve) => { releaseComic = resolve; });
    const runComicLayout = async (): Promise<void> => {
      if (comicFinished) {
        releaseComic();
        return;
      }
      try {
        await setJob(jobId, 'tagging', {
          phase: 'tagging',
          progress: 0.48,
          message: '만화 레이아웃 중…',
          shot_count: shots.length,
          shot_done: 0,
          debug_stage: 'job.comic_layout',
        });
        if (await cancelJobIfStale(jobId, 'superseded during comic layout')) return;
        const assigned = await fillComicPagesForShots({
          shots, wearPreview,
          roster,
          assistantText: request.assistant_text,
          sessionId,
          chatSessionId: noteSessionId,
          signal: llmController.signal,
        });
        for (const idx of assigned) updateChoices(shots[idx]!);
        sessionLocation = applyLocationContinuityToShots(shots, sessionLocation);
        if ((!deferred || deferred.committed) && await savesSessionState()) await persistSessionLocation(noteSessionId, locationToSave());
        for (const idx of assigned) ready.add(idx);
        dbg('job.comic.done', { assigned: assigned.size, comics: shots.filter((s) => isComicShot(s)).length });
      } catch (err) {
        if (llmController.signal.aborted) return;
        dbg('job.comic.fail', { message: String((err as Error)?.message || err) }, 'warn');
      } finally {
        // Even a failed layout must release illustrations with the best available state.
        if (pendingPage >= 0) {
          inheritOutfits(shots);
          for (const i of waitingForWear) ready.add(i);
        }
        comicFinished = true;
        releaseComic();
      }
    };
    if (lineRange || normalizeComicSchedule(card.comic_schedule) === 'wait_taggers') {
      await runComicLayout();
    } else {
      void runComicLayout();
    }

    if (await cancelJobIfStale(jobId, 'superseded before generate')) return;
    const pendingMessageIndex =
      request.message_index != null ? toInt(request.message_index, -1) : -1;
    if(slots) {
      recordStreamBlock(request,{...tagged,scenes:shots.map(shot=>({place:shot.place,shots:[shot]}))});
      rosterWritten(request);
    }
    const pendingInline: PendingInlineRow[] = [];
    const nai = getConfig().nai;
    shots.forEach((shot, i) => {
      const requestedLine = Math.floor(Number((shot as { line?: unknown }).line));
      const line = Number.isFinite(requestedLine) && requestedLine >= 1 ? requestedLine : Number.MAX_SAFE_INTEGER;
      const canvas = canvasDimsForShot(
        shot.aspect,
        nai,
        Boolean(card.auto_aspect),
        isComicShot(shot),
      );
      pendingInline.push({
        shot_index: i,
        line,
        ...(inlineBlock !== null ? { inline_block: slots?.[i]?.n ?? inlineBlock } : {}),
        ...(park || slots ? {waitBody:JSON.stringify({...shot,paragraph:undefined,line:undefined})} : {}),
        aspect: resolveShotAspect(shot.aspect),
        width: canvas.width,
        height: canvas.height,
        ...(isComicShot(shot) ? { kind: 'comic' as const } : {}),
      });
    });
    // A block's slot that ends without its image turns pink with this shot, so a tap retries exactly it.
    const retry = !slots && inlineBlock !== null && lineRange ? { tagged: inline ?? tagged, raw: inlineRaw, line: lineRange.end, characterId: String(request.character_id || ''), chatId: String(request.chat_id || ''), body: blockBody(inline ?? tagged) } : undefined;
    let attachment: Promise<void> = Promise.resolve();
    // Line batches wait for their slots to be written; a streaming-tag block is
    // already a slot on screen (the module draws it), so its image shows at once.
    const previewSlot = (index:number) => inlineBlock !== null ? { inlineSlot: slots?.[index]?.n ?? inlineBlock } : inlineWait ? { waitSlot: inlineWait } : { deferPaint: !!deferred?.lineAttachments && !deferred.lineAttachments.inserted };
    deferred?.lineAttachments?.plan(jobId,{jobId,parked:park,shots:pendingInline,completed:completedSpinnerCards,...(retry ? { retry } : {})});
    const attach = () => attachment = attachment.catch(() => {}).then(async () => {
      if (deferred?.cancelled || !isJobCurrent(jobId)) return;
      if(deferred?.lineAttachments)durableSpinners=deferred.lineAttachments.inserted && pendingInline.length>0;
      else if (!durableSpinners) durableSpinners = await enqueueJobSpinners();
      await finishCompletedSpinners();
      if (deferred?.committed && (!deferred.lineAttachments || deferred.lineAttachments.stats().settled===deferred.lineAttachments.stats().batches)) await persistReplyState();
    });
    // The reply's place and outfits, queued for the session note (chat-session-store). Run
    // right before each placement write as well, so that write carries them.
    async function persistReplyState(): Promise<void> {
      if (!deferred?.committed || deferred.cancelled) return;
      await persistSessionLocation(noteSessionId, locationToSave());
      // A streaming reply saves what all its blocks state, in block order and image
      // or not, once: blocks finishing out of order once let an earlier one overwrite.
      const replyOutfits = inlineBlock !== null ? streamReplyOutfitsToSave(request) : undefined;
      if (replyOutfits) await persistSessionOutfits(noteSessionId, replyOutfits, roster, outfitRevision);
      else if (inlineBlock === null) await persistSessionOutfits(noteSessionId, [...successfulOutfitShots].sort((a,b)=>a[0]-b[0]).map(([,shot])=>shot), roster, outfitRevision);
    }
    deferred?.lineAttachments?.onBeforeWrite(persistReplyState);
    if (park && deferred) {
      deferred.lineAttachments?.settle(jobId);
      await setJob(jobId,'generating',{phase:'waiting_output',message:'태그 완성 · 답장 완료 대기',shot_count:shots.length,shot_done:0});
      await deferred.ready;
      if (await cancelJobIfStale(jobId)) return;
      if(deferred.committed)await deferred.lineAttachments?.waitFinished();
      await setJob(jobId,'done',{phase:'done',progress:100,cards:[],message:'그림 대기 · 한 장 또는 이 답장 모두 생성',shot_count:shots.length,shot_done:0,message_index:request.message_index ?? -1});
      jobSpan.end({message:'shots parked',cards:0});return;
    }
    if (deferred) deferred.attach = attach;
    if (!deferred || deferred.committed) await attach();
    async function enqueueJobSpinners() {
      // A tapped slot is not written while it is drawn: the toast shows progress, and the
      // finished image replaces the slot in one write (finishCompletedSpinners).
      if (inlineWait) return true;
      let written: { messageId: string; chatId: string } | undefined;
      let ok = false;
      try {
        ok = await enqueueBakeWrite(() => writeJobSpinners({...jobChatTarget(request),jobId,shots:pendingInline,pink:pinkSlots,onMessage:ids=>{written=ids;},...(deferred && streamLineRange(request) ? {preserveJobIds:[...deferred.siblings]} : {})}));
      } finally {
        dbg('job.slots', { total: pendingInline.length, ok, pink: pinkSlots, background: true }, ok ? 'info' : 'warn');
      }
      if (ok && !deferred) await keepSpinnerShots(written).catch(err => dbg('job.spinner.keep.fail', { message: String(err) }, 'warn'));
      return ok;
    }
    async function keepSpinnerShots(written: { messageId: string; chatId: string } | undefined): Promise<void> {
      // Parallel layout may finish after the initial parking write.
      const waitingPages = new Set<number>();
      const rows = pendingInline.flatMap(slot => {
        const shot = shots[slot.shot_index];
        if (!shot) return [];
        if (isComicShot(shot) && !shot.comic_page) waitingPages.add(slot.shot_index);
        const { place, line: _line, paragraph: _paragraph, ...rest } = shot as TaggedShot & { place?: unknown; paragraph?: unknown };
        const id = `${jobId}_${slot.shot_index}`;
        keptSpinners.set(id, slot.shot_index);
        return [{ id, tagged: { scenes: [{ place: cleanText(place, 800), shots: [rest] }] } as TaggerResult, line: Math.max(1, Number(slot.line) || 1),
          characterId: String(request.character_id || ''), chatId: String(request.chat_id || written?.chatId || ''),
          hostMessageId: String(request.host_message_id || written?.messageId || ''), createdAt: Date.now() }];
      });
      if (waitingPages.size) refreshComicRetries = async () => {
        const completed = rows.flatMap(row => {
          const i = keptSpinners.get(row.id)!;
          const shot = shots[i];
          if (!waitingPages.has(i) || bakedSpinnerShots.has(i) || !shot?.comic_page) return [];
          const { place, line: _line, paragraph: _paragraph, ...rest } = shot as TaggedShot & { place?: unknown; paragraph?: unknown };
          return [{ ...row, tagged: { scenes: [{ place: cleanText(place, 800), shots: [rest] }] } }];
        });
        if (completed.length) await putInlineWaits(completed);
      };
      if (rows.length) await putInlineWaits(rows);
    }
    await setJob(
      jobId,
      'generating',
      progressPayload({
        shot_count: shots.length,
        shot_index: 0,
        shot_done: 0,
        progress: 0,
        phase: 'generating',
        message: `이미지 1/${shots.length} 생성 준비`,
        pending_inline: pendingInline,
        pending_message_index: pendingMessageIndex,
      }),
    );

    const cards: Array<Record<string, unknown> | undefined> = new Array(shots.length);

    // After unzip, reveal (publish + spinner→image) starts immediately and in
    // parallel across shots — do not serialize behind an earlier shot's idb.
    // Next NAI still overlaps those reveals. Drain before done/cancel/discard.
    const shotSaveTasks: Promise<void>[] = [];
    const upscaleWarnings: string[] = [];
    const inlayUpscale = card.nai_auto_upscale === true && imageBackendKind(nai) === 'nai' && await pictureStoreIsInlay();
    const downloadQueue = new Mutex();
    let downloadCount = 0;
    shotSaveFailed = null;
    const drainSaves = async (): Promise<void> => {
      pendingShotSave = Promise.allSettled(shotSaveTasks).then(results => {
        const failed = results.find(result => result.status === 'rejected');
        if (failed?.status === 'rejected') throw failed.reason;
      });
      await pendingShotSave;
    };
    const cardsDone = (): number => cards.reduce((n, c) => n + (c ? 1 : 0), 0);

    const naiTokens = imageBackendKind(nai) === 'nightmare' ? [] : allUniqueNaiTokens(getConfig().nai);
    const workerTokens = naiTokens.length ? naiTokens : [''];
    const runShot = async (idx: number, workerToken: string): Promise<void> => {
      if (shotSaveFailed) throw shotSaveFailed;
      // Prior saves must finish before discard so publishedIds is complete.
      if (!isJobCurrent(jobId)) {
        await drainSaves();
        if (await cancelJobIfStale(jobId, `superseded before shot ${idx + 1}`)) return;
      }
      const shot = shots[idx];
      if (isComicShot(shot) && !shot.comic_page) return;
      const built = isComicShot(shot)
        ? await buildComicGenerationForShot({ shot, roster, sessionId, presetId })
        : await buildGenerationForShot({ shot, roster, sessionId, presetId });
      let { main, neg, captions, meta, route, use_coords, cfg } = built;
      const cardId = uuid();
      const now = Date.now() / 1000;
      // Resolve hash at reveal time (below) so mid-job retarget/sibling rebind is fresh.
      const yPercent = null;

      dbg('job.shot.prepare', {
        shot: idx,
        card_id: cardId,
        model: route.model,
        family: route.family,
        complexity: cleanText(shot.complexity, 20),
        nai5_first: cardFlagOn(card.nai5_first, false),
        nai5_only: cardFlagOn(card.nai5_only, false),
        nai4_only: cardFlagOn(card.nai4_only, false),
        nai4_fallback: cardFlagOn(card.nai4_fallback, false),
        nai_model: cleanText(getConfig().nai?.model, 80),
        prompt_len: String(main || '').length,
        captions: (captions || []).length,
      });
      await setJob(
        jobId,
        'generating',
        progressPayload({
          shot_count: shots.length,
          shot_index: idx,
          shot_done: cardsDone(),
          progress: Math.round((idx / Math.max(1, shots.length)) * 1000) / 10,
          phase: 'generating',
          message: `NovelAI 요청 중 ${idx + 1}/${shots.length}… [${getFocusStage()}]`,
          pending_inline: pendingInline,
        pending_message_index: pendingMessageIndex,
        }),
      );

      let hbTicks = 0;
      const hb = setInterval(() => {
        hbTicks += HEARTBEAT_MS / 1000;
        const lastByteAt = getNaiLastByteAt();
        if (
          getNaiInflight() <= 1 &&
          hasNaiBodyControl() &&
          getNaiBodyBytesReceived() >= NAI_MIN_BODY_BYTES &&
          lastByteAt &&
          Date.now() - lastByteAt >= NAI_IDLE_FINISH_MS
        ) {
          forceFinishNaiBody('heartbeat-idle');
        }
        const kb = getNaiBodyBytesReceived() || getNaiBodyBytesExpected();
        setJob(
          jobId,
          'generating',
          progressPayload({
            shot_count: shots.length,
            shot_index: idx,
            shot_done: cardsDone(),
            progress: Math.round((idx / Math.max(1, shots.length)) * 1000) / 10,
            phase: 'generating',
            message: `NovelAI 대기 ${idx + 1}/${shots.length} (${hbTicks}s) · ${getFocusStage()}${
              kb ? ` ${Math.round(kb / 1024)}KB` : ''
            }`,
            pending_inline: pendingInline,
        pending_message_index: pendingMessageIndex,
          }),
        ).catch(() => {});
      }, HEARTBEAT_MS);

      let raw: ArrayBuffer | undefined;
      let recipe: import('../providers/nai/payload').T2iRequest | undefined;
      let seed = 0;
      let generatedToken = '';
      try {
        // Not cancelled mid-flight on purpose: the image is already being paid
        // for, so let it land and discard afterwards if the job went stale.
        const uniqueTokens = (list: string[]): string[] =>
          list.map((t) => cleanText(t)).filter((t, i, arr) => t && arr.indexOf(t) === i);
        const tryKeys = imageGenTokens(
          imageBackendKind(getConfig().nai),
          [workerToken, ...tokensForFamily(getConfig().nai, route.family)],
        );
        let lastErr: unknown;
        let sawQuota = false;
        const runGenerate = (token: string) => runStreamImageTask(jobId,token,()=>generateImage(
          {
            main,
            neg,
            captions,
            minor: built.minor,
            characters: meta.characters,
            sourceCharacterId: characterId,
            token,
            model: route.model,
            preset: route.preset,
            use_coords,
            cfg,
          },
          shot.aspect,
          { useShotAspect: isComicShot(shot) },
        ));
        for (const token of tryKeys) {
          try {
            ({ bytes: raw, seed, recipe } = await runGenerate(token));
            generatedToken = token;
            lastErr = null;
            break;
          } catch (err) {
            lastErr = err;
            if (isNaiQuotaError(err)) sawQuota = true;
            if (!isNaiRetryableKeyError(err)) throw err;
          }
        }
        const canFallback = imageBackendKind(nai) === 'nai' && cardFlagOn(card.nai4_fallback, false)
          && route.family === 'v5'
          && !isComicShot(shot)
          && sawQuota;
        if (lastErr && canFallback) {
          dbg('job.shot.nai4_fallback', {
            shot: idx,
            from: route.model,
            to: modelForFamily(getConfig().nai, 'v4'),
            message: String((lastErr as Error)?.message || lastErr),
          }, 'warn');
          const v4Route: ShotNaiRoute = {
            family: 'v4',
            model: modelForFamily(getConfig().nai, 'v4'),
            preset: pickPresetForFamily(cardWithPreset(card, presetId), 'v4'),
            useV5Natural: false,
            useSpeech: false,
          };
          const rebuilt = await buildGenerationForShot({ shot, roster, sessionId, route: v4Route, presetId });
          main = rebuilt.main;
          neg = rebuilt.neg;
          captions = rebuilt.captions;
          meta = rebuilt.meta;
          route = rebuilt.route;
          use_coords = rebuilt.use_coords;
          const v4Keys = uniqueTokens([
            workerToken,
            ...tokensForFamily(getConfig().nai, 'v4'),
          ]);
          lastErr = null;
          for (const token of v4Keys) {
            try {
              ({ bytes: raw, seed, recipe } = await runGenerate(token));
              generatedToken = token;
              lastErr = null;
              break;
            } catch (err) {
              lastErr = err;
              if (!isNaiRetryableKeyError(err)) throw err;
            }
          }
        }
        if (lastErr) throw lastErr;
        if (!raw) {
          throw new Error(
            imageBackendKind(getConfig().nai) !== 'nai'
              ? '그림 서버의 생성 결과가 비어 있습니다.'
              : 'NAI api_key가 설정되지 않았습니다.',
          );
        }
      } finally {
        clearInterval(hb);
      }
      dbg('job.shot.nai_done', { shot: idx, bytes: raw?.byteLength || 0, seed });

      // Supersession: drop without saving. User soft-stop: save this paid shot, then exit.
      {
        const metaAfterNai = jobRunMeta.get(jobId);
        if (!isJobCurrent(jobId) && !metaAfterNai?.userStop) {
          await drainSaves();
          if (await cancelJobIfStale(jobId, `superseded after shot ${idx + 1} nai`)) return;
        }
      }

      // Reveal as soon as PNG bytes exist — do not wait on another shot's persist.
      // Next loop iteration may already be on NovelAI while this runs.
      const saveP = (async () => {
        let upscaledDims: { width:number; height:number } | null = null;
        if (card.nai_auto_upscale === true && imageBackendKind(nai) === 'nai' && !jobRunMeta.get(jobId)?.userStop) {
          const preview = Reflect.get(globalThis, '__OMNI_SPINNER_PREVIEW__');
          if (typeof preview === 'function' && isJobCurrent(jobId)) {
            try { await preview({ jobId, shot:idx, cardId, characterId:request.character_id, chatId:request.chat_id,
              messageIndex:request.message_index, url:await bytesToDataUrlAsync(raw!, sniffImageMime(raw!)),
              ...previewSlot(idx) }); }
            catch { dbg('job.preview.fail', {shot:idx}, 'warn'); }
          }
          await setJob(jobId, 'generating', progressPayload({ shot_count:shots.length, shot_index:idx, shot_done:cardsDone(),
            phase:'upscaling', message:`업스케일 중… ${idx + 1}/${shots.length}`, pending_inline:pendingInline, pending_message_index:pendingMessageIndex }));
          try {
            if (inlayUpscale) {
              // The host downsizes inlays. Never replace the original bytes,
              // dimensions or recipe with those of the separate download.
              await downloadQueue.run(async () => {
                if (!isJobCurrent(jobId) || jobRunMeta.get(jobId)?.userStop) return;
                offerPictureFile(await upscaleImage(raw!, generatedToken), 'upscale', idx + 1);
                downloadCount++;
              });
            } else {
              raw = await upscaleImage(raw!, generatedToken);
              upscaledDims = imageDimensions(raw);
              if (recipe && upscaledDims) recipe = { ...recipe, ...upscaledDims };
            }
          } catch (err) {
            // Keep the already paid generation. Never rerun generation on upscale failure.
            upscaleWarnings.push(`${idx + 1}번 이미지: ${String((err as Error)?.message || err)}`);
            dbg('job.upscale.fail', { shot:idx, message:String((err as Error)?.message || err) }, 'warn');
            await setJob(jobId, 'generating', progressPayload({ phase:'upscale_failed', message:`업스케일 실패 · 원본 저장: ${String((err as Error)?.message || err)}` }));
          }
        }
        if (!isJobCurrent(jobId) && !jobRunMeta.get(jobId)?.userStop) return;
        await setJob(
          jobId,
          'generating',
          progressPayload({
            shot_count: shots.length,
            shot_index: idx,
            shot_done: cardsDone(),
            progress: Math.round(((idx + 0.5) / Math.max(1, shots.length)) * 1000) / 10,
            phase: 'generating',
            message: `이미지 반영 중 ${idx + 1}/${shots.length}… [${getFocusStage()}]`,
            pending_inline: pendingInline,
            pending_message_index: pendingMessageIndex,
          }),
        );
        const inherited = await resolveJobContentHash(jobId, cleanText(request.content_hash || ''));
        const contentHash = inherited.contentHash;
        const assistantPreview =
          inherited.assistantPreview || cleanText(request.assistant_text || '', ASSISTANT_PREVIEW_LIMIT);
        const location = buildImageLocation({
          imageId: cardId,
          sessionId,
          request,
          shotIndex: idx,
          paragraph: shot.paragraph,
          yPercent,
          line: (() => {
            const n = Math.floor(Number((shot as { line?: unknown }).line));
            return Number.isFinite(n) && n >= 1 ? n : null;
          })(),
          contentHash,
          assistantPreview,
        });
        // One cached data URL paints the reserved slot until the final bake.
        // Cast ids ride the location into the asset filename (memory-only).
        const castWants = new Map<string, Array<{ id?: unknown; name?: unknown }>>();
        for (const c of meta.characters || []) {
          const s = String((c as { scope?: unknown }).scope || sessionId);
          const list = castWants.get(s) ?? [];
          list.push({ id: (c as { id?: unknown }).id, name: (c as { name?: unknown }).name });
          castWants.set(s, list);
        }
        const castIds: string[] = [];
        for (const [castScope, wants] of castWants) {
          const issued = await ensureCastIds(castScope, wants, { buffer: true });
          for (const w of wants) {
            const got = issued[String(w.id || '')];
            if (got && !castIds.includes(got)) castIds.push(got);
          }
        }
        if (castIds.length) location.cast_ids = castIds;
        await publishImage(cardId, raw, location, {
          qualityPercent: card.image_webp_quality,
          original: keepsOriginalPng(),
          ensureData: comfyOriginal(),
          inlayMetadata: card.image_webp_metadata === true,
          webpPreview: previewsWebp(),
          withoutData: omitsImageData(),
          warmUrl: true,
          recipe,
          characters:(meta.characters || []).map(c=>({scope:String(c.scope || ''),id:String(c.id || ''),name:String(c.name || ''),
            ...(c.raw.costume ? {costume:String(c.raw.costume)} : {}),
            ...(c.raw.wear_state ? {wear_state:String(c.raw.wear_state)} : {})})),
          generatedAt:Date.now(),
          ...(durableSpinners || deferred?.lineAttachments ? { onPreview: async (url: string) => {
            if (!isJobCurrent(jobId)) return;
            // 옴니 뷰어 shows the picture as the chat does, before the reply is baked. A batch's last picture too:
            // it skips the chat's preview (its bake writes it next), which is the cost saved; the viewer is only
            // handed the picture in hand, and without this it showed "그리는 중" until the reply was read again.
            const viewer = Reflect.get(globalThis, '__OMNI_VIEWER_PREVIEW__');
            if (typeof viewer === 'function') try { viewer({ messageIndex: request.message_index, url, jobId, shot: idx, ...previewSlot(idx) }); } catch { /* the viewer's own */ }
            if (request.inline_wait_preview === false) return;
            const preview = Reflect.get(globalThis, '__OMNI_SPINNER_PREVIEW__');
            if (typeof preview !== 'function') {
              dbg('job.preview.unavailable', { shot: idx }, 'warn');
              return;
            }
            try { await preview({jobId, shot:idx, cardId, characterId:request.character_id, chatId:request.chat_id, messageIndex:request.message_index, url,...previewSlot(idx)}); }
            catch { dbg('job.preview.fail', {shot:idx}, 'warn'); }
          }} : {}),
        });
        const runMeta = jobRunMeta.get(jobId);
        if (runMeta) runMeta.publishedIds.push(cardId);
        const canvas = upscaledDims || (imageBackendKind(nai) === 'nightmare' && recipe) || canvasDimsForShot(
          shot.aspect,
          nai,
          Boolean(card.auto_aspect),
          isComicShot(shot),
        );
        const canvasAspect = aspectFromCanvas(canvas.width, canvas.height);
        const cardMeta = {
          ...cardMetaFromLocation(meta, location, raw?.byteLength || 0),
          assistant_preview: assistantPreview,
          aspect: canvasAspect,
          width: canvas.width,
          height: canvas.height,
          kind: isComicShot(shot) ? 'comic' : 'illustration',
          characters: slimCardCharacters(meta.characters || []),
          ...(cleanText(shot.complexity, 20) ? { complexity: cleanText(shot.complexity, 20) } : {}),
        };
        cards[idx] = {
          id: cardId,
          shot_index: idx,
          paragraph: location.paragraph,
          y_percent: location.y_percent,
          line: location.line,
          message_index: location.message_index ?? -1,
          message_role: location.message_role || '',
          content_hash: location.content_hash || '',
          ...(location.host_message_id ? { host_message_id: location.host_message_id } : {}),
          character_id: location.character_id || '',
          chat_id: location.chat_id || '',
          character_name: location.character_name || '',
          chat_name: location.chat_name || '',
          char_index: location.char_index ?? -1,
          chat_index: location.chat_index ?? -1,
          assistant_preview: assistantPreview,
          aspect: canvasAspect,
          width: canvas.width,
          height: canvas.height,
          main_prompt: main,
          negative_prompt: neg,
          characters: slimCardCharacters(meta.characters || []),
          seed,
          storage: 'indexeddb',
          png_bytes: raw?.byteLength || 0,
        };
        dbg('job.shot.revealed', { shot: idx, card_id: cardId, has_url: Boolean(resolveImageUrl(cardId)) });
        await idbPut('cards', {
          id: cardId,
          job_id: jobId,
          session_id: sessionId,
          shot_index: idx,
          paragraph: Number(shot.paragraph || 0),
          main_prompt: '',
          negative_prompt: '',
          // Cast / prompt / hash / preview are not stored: no gallery, no
          // chips, no legacy rebind. The response object above keeps the live
          // values for this session; only the persisted row is stripped.
          characters_json: '[]',
          seed,
          meta_json: JSON.stringify(stripStoredCardMeta(cardMeta)),
          created_at: now,
        });
        const pinkId = pinkSlots && keptSpinners.has(`${jobId}_${idx}`) ? `${jobId}_${idx}` : undefined;
        await keepWaitPicture(request, cardId, paid?.slot, pinkId, pendingInline[idx]?.inline_block,
          slots?.[idx]?.marker ?? retry?.body).catch(err => dbg('wait.picture.keep.fail', { message: String(err) }, 'warn'));
        completedSpinnerCards.set(idx,cardId);
        if (deferred?.committed && durableSpinners) await finishCompletedSpinners();
        successfulOutfitShots.set(idx, shot);
        if (isJobCurrent(jobId) && !deferred?.lineAttachments && (!deferred || deferred.committed) && await savesSessionState()) await persistSessionOutfits(noteSessionId, [...successfulOutfitShots].sort((a,b)=>a[0]-b[0]).map(([,value])=>value), roster, outfitRevision);
        dbg('job.shot.saved', { shot: idx, card_id: cardId });
        // Count persisted cards separately: the poller treats N/N as a terminal event.
        const savedCount = completedSpinnerCards.size;
        const awaitingBake = durableSpinners && (inlineWait || pinkSlots) && savedCount === shots.length;
        const done = awaitingBake ? savedCount - 1 : savedCount;
        await setJob(
          jobId,
          'generating',
          progressPayload({
            shot_count: shots.length,
            shot_index: idx,
            shot_done: done,
            progress: awaitingBake ? 99 : Math.round((done / Math.max(1, shots.length)) * 1000) / 10,
            phase: 'generating',
            message: awaitingBake ? '채팅에 그림 저장 준비 중…' : `이미지 ${idx + 1}/${shots.length} 완료`,
            cards_so_far: savedCount,
            pending_inline: pendingInline,
            pending_message_index: pendingMessageIndex,
          }),
        );
      })().catch((err) => {
        shotSaveFailed = err;
        throw err;
      });
      shotSaveTasks.push(saveP);
      pendingShotSave = Promise.allSettled(shotSaveTasks).then(results => {
        const failed = results.find(result => result.status === 'rejected');
        if (failed?.status === 'rejected') throw failed.reason;
      });

      // Do not accumulate a full reply of original PNGs behind the download queue.
      if (inlayUpscale) await saveP;
      // Soft-stop / supersession after queueing this paid save: flush then exit.
      if (!isJobCurrent(jobId)) {
        await drainSaves();
        if (await cancelJobIfStale(jobId, `superseded after shot ${idx + 1} save`)) return;
      }
    };
    const workers = await Promise.allSettled(workerTokens.map(async (token) => {
      for (;;) {
        if (shotSaveFailed || !isJobCurrent(jobId)) return;
        const idx = pickNextReadyShot({ order, done, inflight, ready });
        if (idx == null) {
          if (!comicFinished) {
            await Promise.race([
              comicGate,
              new Promise((resolve) => setTimeout(resolve, 80)),
            ]);
            continue;
          }
          return;
        }
        inflight.add(idx);
        ready.delete(idx);
        try {
          await runShot(idx, token);
          done.add(idx);
        } catch (error) {
          // A shot NovelAI refused (busy drawing for another app on the same key, a
          // timeout) does not stop the rest. Its spinner turns pink when the job ends.
          if (!keptSpinners.size || shotSaveFailed || !isJobCurrent(jobId) || (error as { name?: unknown })?.name === 'AbortError') throw error;
          failedShots.set(idx, error);
          done.add(idx);
          dbg('job.shot.failed', { shot: idx, message: String((error as Error)?.message || error).slice(0, 200) }, 'warn');
        } finally {
          inflight.delete(idx);
        }
      }
    }));
    await drainSaves();
    const failedWorker = workers.find((worker) => worker.status === 'rejected');
    if (failedWorker?.status === 'rejected') throw failedWorker.reason;
    if (shotSaveFailed) throw shotSaveFailed;
    if (await cancelJobIfStale(jobId, 'superseded before done')) return;
    const finalCards = cards.filter((c): c is Record<string, unknown> => Boolean(c));
    // Nothing drawn at all: the job failed (its spinners still turn pink, below).
    if (failedShots.size && !finalCards.length) throw failedShots.values().next().value;
    deferred?.lineAttachments?.settle(jobId);
    const completionMessage = (count: number) => `이미지 ${count}/${shots.length} 완료${shots.length - count ? ` · ${shots.length - count}장은 분홍 칸으로 남김` : ''}${upscaleWarnings.length ? ` · 업스케일 실패 ${upscaleWarnings.length}장 원본 저장` : ""}${downloadCount ? ` · 확대본 ${downloadCount}장 다운로드 요청 · 갤러리 ⋯에서 다시 받기` : ''}`;
    const result = {
      cards: finalCards,
      message_index: request.message_index != null ? Number(request.message_index) : -1,
      shot_count: shots.length,
      shot_done: shots.length - failedShots.size,
      ...(failedShots.size ? { shot_failed: failedShots.size } : {}),
      progress: 100,
      phase: 'done',
      ...(deferred?.lineAttachments ? {line_group:deferred.lineAttachments.stats()} : {}),
      message: completionMessage(shots.length - failedShots.size),
      ...(upscaleWarnings.length ? { warnings:upscaleWarnings } : {}),
      // Done = no spinners. Leaving pending_inline here kept circles on finished bubbles.
    };
    if (deferred && !deferred.committed && !deferred.cancelled) {
      await setJob(jobId, 'generating', {...result, phase:'waiting_output', message:'응답 완료 대기…'});
      await deferred.ready;
    }
    if (await cancelJobIfStale(jobId)) return;
    if(deferred?.committed && deferred.lineAttachments){await deferred.lineAttachments.waitFinished();result.line_group=deferred.lineAttachments.stats();}
    if (deferred?.committed) {
      await deferred.attach?.();
      await rebindCardsHash({session_id:sessionId,card_ids:finalCards.map(c=>String(c.id)),to_hash:request.content_hash || '',assistant_preview:jobRunMeta.get(jobId)?.saveAssistantPreview || ''});
      for (const card of finalCards) { card.content_hash = request.content_hash; card.message_index = request.message_index; }
      result.message_index = request.message_index ?? -1;
      streamCardsRebound = true;
    }
    // Last shot needs one generating poll tick, same as shots 1..N-1, before
    // done. 2.5.8 skips painting on done on purpose.
    if (!durableSpinners) await waitForLastGeneratingPoll(jobId);
    if (inlineWait && !finalCards.length) throw new Error('그림을 만들지 못했어요. 분홍 칸에서 다시 시도해 주세요.');
    if(durableSpinners) await finishCompletedSpinners();
    if (inlineWait && !deferWait && !bakedSpinnerShots.size) throw new Error('채팅에 그림을 저장하지 못했어요.');
    if (pinkSlots && durableSpinners && bakedSpinnerShots.size < shots.length) {
      if (!bakedSpinnerShots.size) throw new Error('채팅에 저장한 그림이 없어요. 분홍 칸에서 다시 시도해 주세요.');
      result.shot_done = bakedSpinnerShots.size;
      result.shot_failed = shots.length - bakedSpinnerShots.size;
      result.message = completionMessage(result.shot_done);
    }
    if (persistChatImagesOn() && !durableSpinners) {
      try {
        await enqueueBakeWrite(async () => {
          await bakeCardsIntoChatMessage({
            ...jobChatTarget(request),
            cards: finalCards,
          });
        });
      } catch (err) {
        dbg('job.bake.fail', { message: String((err as Error)?.message || err) }, 'warn');
      }
    }
    await setJob(jobId, 'done', result);
    // The run succeeded, so its cards are the user's now and must survive any
    // later supersession of this job id.
    const doneMeta = jobRunMeta.get(jobId);
    if (doneMeta) doneMeta.publishedIds = [];
    jobSpan.end({ message: 'done', cards: finalCards.length });
  } catch (exc) {
    try {
      await pendingShotSave;
    } catch {
      /* prefer the primary error below */
    }
    if (llmController.signal.aborted && await cancelJobIfStale(jobId, '사용자 중단')) return;
    deferred?.lineAttachments?.settle(jobId);
    // A terminal error toast must follow the shared final save, including paid shots.
    if(deferred?.committed)await deferred.lineAttachments?.waitFinished().catch(err=>dbg('job.group.bake.fail',{message:String(err)},'warn'));
    jobSpan.fail(exc);
    const err = exc as Error;
    const errText = `${err?.message || exc}\n${err?.stack || ''}`.slice(-1500);
    await setJob(
      jobId,
      'error',
      {
        phase: 'error',
        ...(deferred?.lineAttachments ? {line_group:deferred.lineAttachments.stats()} : {}),
        message: String(err?.message || exc).slice(0, 240),
        debug_stage: getLastStage(),
        debug_tail: eventsForJob(jobId, 12),
      },
      errText,
    );
  } finally {
    // Never leave a later block waiting on this one, however this job ended.
    if (inlineBlock !== null) rosterWritten(request);
    llmController.abort();
    jobLlmControllers.delete(jobId);
    deferred?.lineAttachments?.settle(jobId);
    try {
      // A later shot may fail after earlier paid shots finished. Their attachment
      // still belongs to the committed output, even when the job is already error.
      if (deferred && !deferred.committed && !deferred.cancelled && completedSpinnerCards.size) await deferred.ready;
      if(deferred?.committed)await deferred.lineAttachments?.waitFinished().catch(err=>dbg('job.group.bake.fail',{message:String(err)},'warn'));
      if (deferred?.committed && !deferred.cancelled) {
        await deferred.attach?.().catch(err => dbg('job.partial.attach.fail', {message:String(err)}, 'warn'));
        if (!streamCardsRebound) await rebindCardsHash({session_id:sessionId,card_ids:[...completedSpinnerCards.values()],to_hash:request.content_hash || '',assistant_preview:jobRunMeta.get(jobId)?.saveAssistantPreview || ''});
      }
      if (!deferWait) await finishCompletedSpinners().catch(err => dbg('job.partial.bake.fail', { message: String(err) }, 'warn'));
      if (keptSpinners.size) await settleKeptSpinners().catch(err => dbg('job.spinner.park.fail', { message: String(err) }, 'warn'));
      // A slot that got its image is done; one that did not was never written: it is still the pink slot.
      if (inlineWait && !deferWait && bakedSpinnerShots.size) await dropInlineWait(inlineWait).catch(err => dbg('job.wait.drop.fail', { message: String(err) }, 'warn'));
      // Unfinished frames remain retryable; successful frames are permanent.
      const endScroll=Reflect.get(globalThis,"__OMNI_END_SCROLL__");
      if(typeof endScroll==="function") try {await endScroll(jobId);} catch(error) {dbg("scroll.end.fail",{message:String(error)},"warn");}
      const clearPreview=Reflect.get(globalThis,"__OMNI_CLEAR_SPINNER_PREVIEW__");
      if(typeof clearPreview==='function' && !deferWait) await clearPreview(jobId);
    } finally {
      closeStreamJob(jobId);
      setJobContext(prevCtx);
      // Its bakes are done: what they did not carry is written now, unless another job holds the chat.
      releaseShotAssets();
      releaseChatNote(noteSessionId);
      // What the job's end starts (its cards bound, its note saved) still reads the bot the reply holds.
      if (request.defer_attachment) lingerReplyBot(replyBot); else replyBotBusy(replyBot);
      for (const release of releaseBot) release();
      releaseStalls();
    }
  }
}
