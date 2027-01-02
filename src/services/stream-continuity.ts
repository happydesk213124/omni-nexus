import { stateChanges } from '../domain/character/state-memory';
import { ROSTER_WRITE_WAIT_MS } from '../domain/jobs/timeouts';
import { parseUnderwear } from '../domain/character/underwear';
import type { JobRequest, TaggerResult } from '../core/types';
import { cleanText } from '../core/util/text';
import { parseWearState, type WearState } from '../domain/character/wear-state';
import { costumePickReadable } from '../domain/character/costume';
import type { OutfitChoice } from '../domain/character/generated-outfits';
import { comicSlotToCharacter, readComicPageFromShot } from '../domain/comic/page';
import { cleanLocationTags } from '../domain/tagging/location';

/**
 * Streaming-tag blocks of one reply are separate jobs but one story: a block that
 * leaves out wear_state, costume or location keeps what an earlier block of the same reply
 * set, as the shots of one tagger call do. Each block used to read only the
 * session note, which is written when the reply ends, so between blocks the clothes
 * came back and went again.
 *
 * Memory only, a few rows per reply: no chat or note write while Risu streams (a
 * whole-chat write mid-reply can put back an older text). Blocks are recorded when
 * their jobs are created and read by block number, never in the order images finish.
 */
export interface StreamOutfit { name: string; state?: string[]; wear?: WearState; underwear?: string; costume?: unknown }
/** A block's roster write: later blocks read the roster only once it is done. */
type Gate = { creates: boolean; done: Promise<void>; open: () => void };
type Reply = { blocks: Map<number, StreamOutfit[]>; choices: Map<number,OutfitChoice[]>; places: Map<number, string>; scenes: Map<number,string>; gates: Map<number, Gate>; saved: string };
const replies = new Map<string, Reply>();
/** Replies kept: a regenerated reply has a new stream id, so old ones only age out. */
const KEEP = 16;

function replyKey(request: Partial<JobRequest>): string {
  // The host may assign a new message id at completion while the final batch is still tagging.
  const parts = [request.stream_id, request.character_id, request.chat_id, request.stream_slots ? 'positions' : request.host_message_id].map(v => cleanText(v, 200));
  return parts[0] && parts[3] && Number.isInteger(request.inline_block) ? parts.join('\u0000') : '';
}

/** The outfit each character of a shot states outright; left-out fields stay out. */
export function statedOutfits(tagged: TaggerResult | null | undefined): StreamOutfit[] {
  const shot = tagged?.scenes?.[0]?.shots?.[0];
  const cast = Array.isArray(shot?.characters) ? shot.characters : [];
  // Apply the page cast first, then each explicit change in panel order. An omitted state never resets it.
  const page = readComicPageFromShot(shot);
  const chars = page ? [...cast, ...page.slots.map(comicSlotToCharacter)] : cast;
  const out: StreamOutfit[] = [];
  for (const ch of chars) {
    const name = cleanText(ch?.name, 200);
    if (!name) continue;
    // Legacy `nude` 0–3 counts as stated, exactly as resolveWearState reads it.
    const legacy = ch && Object.prototype.hasOwnProperty.call(ch, 'nude') && ch.nude != null && ch.nude !== '';
    const wear = parseWearState(ch.wear_state) || (legacy ? parseWearState(ch.nude) || 'clothed' : null);
    const underwear = parseUnderwear(ch.underwear);
    const costume = costumePickReadable(ch.costume) ? ch.costume : undefined;
    const state = stateChanges(ch.state);
    if (state.length || wear || underwear || costume !== undefined) out.push({ name, ...(state.length ? { state } : {}), ...(underwear ? { underwear } : {}), ...(wear ? { wear } : {}), ...(costume !== undefined ? { costume } : {}) });
  }
  return out;
}

/** The location a shot states outright, cleaned; '' when it leaves it out. */
export function statedLocation(tagged: TaggerResult | null | undefined): string {
  return cleanLocationTags((tagged?.scenes?.[0]?.shots?.[0] as { location?: unknown } | undefined)?.location);
}

/** A block's stated outfits and location, again after a broken block is repaired. */
export function recordStreamBlock(request: Partial<JobRequest>, tagged?: TaggerResult | null): void {
  const key = replyKey(request);
  if (!key) return;
  let reply = replies.get(key);
  if (!reply) {
    reply = { blocks: new Map(), choices:new Map(), places: new Map(), scenes:new Map(), gates: new Map(), saved: '' };
    replies.set(key, reply);
    while (replies.size > KEEP) replies.delete(replies.keys().next().value!);
  }
  const entries = request.stream_slots && tagged ? (tagged.scenes || []).flatMap(scene=>
    (scene.shots || []).map(shot=>({scenes:[{place:scene.place,shots:[shot]}]}))) : [tagged ?? request.inline_tagged];
  reply.blocks.set(request.inline_block!, entries.flatMap(statedOutfits));
  reply.places.set(request.inline_block!, entries.map(statedLocation).filter(Boolean).pop() || '');
  if(request.stream_slots && tagged) {
    const last=entries.at(-1)?.scenes?.[0], shot=last?.shots?.[0];
    reply.scenes.set(request.inline_block!,cleanText([last?.place,shot?.situation,shot?.natural,shot?.main].filter(Boolean).join(', '),900));
  }
  // Later blocks need newly registered outfits just as much as the people wearing them.
  const shot = tagged ?? request.inline_tagged;
  const creates = !shot || !!shot.new_characters?.length || !!shot.new_costumes?.length;
  const gate = reply.gates.get(request.inline_block!);
  if (gate) gate.creates = creates;
  else { let open!: () => void; const done = new Promise<void>(resolve => { open = resolve; }); reply.gates.set(request.inline_block!, { creates, done, open }); }
}

/**
 * Waits until every earlier block of the reply that registers people has written
 * the roster, so a person block 1 introduced is known by name in block 2. Blocks
 * that register no one are not waited for; a stuck one is given up after limitMs.
 */
export async function earlierRosterWrites(request: Partial<JobRequest>, limitMs = ROSTER_WRITE_WAIT_MS): Promise<void> {
  const reply = replies.get(replyKey(request));
  if (!reply) return;
  const waits = [...reply.gates].filter(([n, gate]) => n < request.inline_block! && gate.creates).map(([, gate]) => gate.done);
  if (!waits.length) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([Promise.all(waits), new Promise<void>(resolve => { timer = setTimeout(resolve, limitMs); })]);
  clearTimeout(timer);
}

/** This block's roster write is done (or the job ended without one). Safe to call twice. */
export function rosterWritten(request: Partial<JobRequest>): void {
  replies.get(replyKey(request))?.gates.get(request.inline_block!)?.open();
}

/** A later block may still use the name the model gave a variant in the opening cast. */
export function replyOutfitChoices(request: Partial<JobRequest>, added: OutfitChoice[]): OutfitChoice[] {
  const reply = replies.get(replyKey(request));
  if (!reply) return added;
  if (added.length) reply.choices.set(request.inline_block!,added);
  return [...reply.choices].filter(([block])=>block<=request.inline_block!)
    .sort(([a],[b])=>a-b).flatMap(([,choices])=>choices);
}

/** The last location the reply's blocks state, before block N or (no N) in all of it; '' when none does. */
export function priorStreamScene(request: Partial<JobRequest>): string {
  const reply = replies.get(replyKey(request));
  if(!reply)return '';
  return [...reply.scenes].filter(([n])=>n<request.inline_block!).sort(([a],[b])=>b-a)[0]?.[1] || '';
}

export function streamLocation(request: Partial<JobRequest>, before = true): string {
  const reply = replies.get(replyKey(request));
  if (!reply) return '';
  let last = '';
  for (const [n, place] of [...reply.places].sort((a, b) => a[0] - b[0])) if (place && (!before || n < request.inline_block!)) last = place;
  return last;
}

/** A tap's earlier blocks as sent in the request: only well-formed rows survive. */
export function outfitsFromRequest(raw: unknown): StreamOutfit[][] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 50).map(list => (Array.isArray(list) ? list : []).flatMap((row: unknown) => {
    const r = row && typeof row === 'object' ? row as Record<string, unknown> : null;
    const name = cleanText(r?.name, 200), wear = parseWearState(r?.wear);
    const underwear = parseUnderwear(r?.underwear);
    const costume = costumePickReadable(r?.costume) ? r!.costume : undefined;
    const state = stateChanges(r?.state);
    return name && (state.length || wear || underwear || costume !== undefined) ? [{ name, ...(state.length ? { state } : {}), ...(underwear ? { underwear } : {}), ...(wear ? { wear } : {}), ...(costume !== undefined ? { costume } : {}) }] : [];
  }));
}

/** What the reply's earlier blocks stated, in block order; empty outside a streaming reply. */
export function streamOutfitsBefore(request: Partial<JobRequest>): StreamOutfit[][] {
  const reply = replies.get(replyKey(request));
  if (!reply) return [];
  return [...reply.blocks].filter(([n]) => n < request.inline_block!).sort((a, b) => a[0] - b[0]).map(([, list]) => list);
}

/**
 * Every block of the reply in block order, as shots for the one note write. Null
 * when this exact state is already saved, so later blocks of the reply skip the
 * chat read and write.
 */
export function streamReplyOutfitsToSave(request: Partial<JobRequest>): Array<{ characters: StreamOutfit[] }> | null {
  const reply = replies.get(replyKey(request));
  if (!reply) return null;
  const shots = [...reply.blocks].sort((a, b) => a[0] - b[0]).map(([, characters]) => ({ characters: characters.map(row => ({ ...row, ...(row.wear ? { wear_state: row.wear } : {}) })) }));
  const signature = JSON.stringify(shots);
  if (signature === reply.saved) return null;
  reply.saved = signature;
  return shots;
}

/** For tests: forget every reply. */
export function resetStreamContinuity(): void { replies.clear(); }
