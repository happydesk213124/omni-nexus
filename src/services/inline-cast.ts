import type { ApiResult, JobRequest } from '../core/types';
import { dbg, traceCast } from '../core/debug';
import { cleanText, sessionIdHash, writeSessionId } from '../core/util/text';
import { inlineCastCharacters, inlineCastCostumes, inlineCastPlace } from '../domain/prompt/inline-shots';
import type { TaggerResult } from '../core/types';
import { rememberReplyPlace } from '../storage/viewer-places';
import { flushShotAssets, inlineReplyActive, shotsHeld } from '../storage/shot-character';
import { holdBotScope } from '../storage/current-bot';
import { mergeRosterFromTagged } from './characters';
import { recordStreamBlock, replyOutfitChoices, rosterWritten } from './stream-continuity';
import type { OutfitChoice } from '../domain/character/generated-outfits';
import { refreshCostumeNames } from './costume-names';
import { ttsBotScope } from '../storage/tts-roster';

/**
 * 「새 캐릭터를 맨 앞에 쓰기」: the streaming runtime sends the reply's
 * `[[inxc]]{"new_characters":[…]}[[/inxc]]` the moment it closes, before any
 * of the story is written. It is the reply's block 0: shot blocks wait for its
 * roster write like they wait for an earlier block's (stream-continuity), so a
 * person it registers is known by name in block 1 even when both close at once.
 * Its `new_costumes` too: an outfit worn in this reply is someone's costume before
 * the first line that wears it (`하루키_idol_dress`), not only once a picture shows it.
 */
export async function registerInlineCast(body: Record<string, unknown>): Promise<ApiResult> {
  const characterId = cleanText(body.character_id, 200), chatId = cleanText(body.chat_id, 200);
  // The roster finds its bot only by this id (bot|chat hashed), the one a job of this chat uses.
  const sessionId = characterId && chatId ? writeSessionId({ sessionId: body.session_id || `risu_${sessionIdHash(`${characterId}|${chatId}`)}`, characterId }) : '';
  if (!characterId || !chatId || !sessionId) {
    traceCast('invalid','봇·채팅·세션 ID 누락',true);
    return { ok: false, error: { code: 'bad_request', message: '캐릭터와 채팅 ID가 필요합니다.' } };
  }
  const people = inlineCastCharacters(Array.isArray(body.new_characters) || body.body === undefined ? body : body.body);
  if (!people) {
    traceCast('invalid','JSON 또는 new_characters 형식 오류',true);
    return { ok: false, error: { code: 'bad_json', message: '캐스트 블록 JSON을 읽지 못했습니다.' } };
  }
  const costumes = Array.isArray(body.new_costumes) ? inlineCastCostumes({ new_costumes: body.new_costumes }) : inlineCastCostumes(body.body);
  const outfits = costumes.reduce((sum,row)=>sum+(row.costumes?.length ?? 0),0);
  traceCast('parse',`읽은 인물 ${people.length}명 · 의상 ${outfits}벌`);
  // Where the reply opens: the shot blocks after it keep it until one moves (stream-continuity), and the viewer stages it.
  const place = body.place !== undefined ? cleanText(body.place, 400) : inlineCastPlace(body.body);
  const hostMessageId = cleanText(body.host_message_id, 200);
  const request: Partial<JobRequest> = {
    stream_id: cleanText(body.stream_id, 200), character_id: characterId, chat_id: chatId,
    host_message_id: hostMessageId, inline_block: 0,
    inline_tagged: { new_characters: people, ...(costumes.length ? { new_costumes: costumes } : {}), scenes: place ? [{ place, shots: [{ location: place }] }] : [] } as unknown as TaggerResult,
  };
  recordStreamBlock(request);
  // The bot is held as a job holds it (jobs.ts): each person registered read it whole three times over and every
  // module once, with nothing to answer them from, in the middle of a reply being written.
  const release = holdBotScope(sessionId);
  try {
    if (people.length || costumes.length) {
      const outfitChoices: OutfitChoice[] = [];
      await mergeRosterFromTagged({
        sessionId, noteSessionId: `risu_${sessionIdHash(`${characterId}|${chatId}`)}`, tagged: { new_characters: people, ...(costumes.length ? { new_costumes: costumes } : {}), scenes: [] }, shotChars: [],
        unifiedSessionId: sessionId, characterId, sourceSessionIds: [],
        // Never a character write mid-reply: it goes out with the reply's bake, or after the reply ends.
        bufferWrites: true, outfitChoices, castTrace: traceCast,
      });
      replyOutfitChoices(request, outfitChoices);
      flushWhenReplyEnds();
      // The buffered rows are what the roster reads: the names a cue may wear are read again now, not in 30 s.
      if (costumes.length) void refreshCostumeNames(characterId, ttsBotScope(characterId), true);
    }
  } catch (error) {
    traceCast('merge','목록 반영 실패 · '+(error instanceof Error ? error.name : '오류'),true);
    throw error;
  } finally {
    release();
    rosterWritten(request);
  }
  if (place) await rememberReplyPlace(characterId, chatId, hostMessageId, place).catch(error => dbg('inline-cast.place', { message: String(error) }, 'warn'));
  dbg('inline-cast.registered', { message: people.map(p => cleanText(p.name, 80)).join(', '), count: people.length, costumes: costumes.length, place });
  return { ok: true, session_id: sessionId, registered: people.map(p => cleanText(p.name, 120)), place, ...(costumes.length ? { costumes: costumes.map(c => cleanText(c.name, 120)) } : {}) };
}

/**
 * A reply with a cast block and no image block has no bake to carry the buffered
 * roster write, so it goes once the reply stops streaming. A bake that runs first
 * flushes it anyway; flushing an empty buffer writes nothing.
 */
const POLL_MS = 1500, GIVE_UP_MS = 15 * 60_000;
let flushTimer: ReturnType<typeof setTimeout> | undefined;
function replyStreaming(): boolean {
  const live = Reflect.get(globalThis, '__OMNI_REPLY_STREAMING__');
  return typeof live === 'function' && !!live();
}
export function flushWhenReplyEnds(startedAt = Date.now()): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = undefined;
    if ((inlineReplyActive() || shotsHeld() || replyStreaming()) && Date.now() - startedAt < GIVE_UP_MS) {
      flushWhenReplyEnds(startedAt);
      return;
    }
    void flushShotAssets().catch(error => dbg('inline-cast.flush', { message: String((error as Error)?.message || error) }, 'warn'));
  }, POLL_MS);
}
