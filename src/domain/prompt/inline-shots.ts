import { shotCharacters } from '../character/shot-input';
import { parseShotJson } from './shot-json';
import type { TaggerResult } from '../../core/types';
import { parseJsonLoose } from '../../core/util/object';
import { analysisBody } from './message-body';
import { POSITION_SOURCE, INLINE_CAST_CLOSED_SOURCE, INLINE_CAST_MASK_SOURCE, INLINE_CLOSE, INLINE_OPEN, INLINE_SHOT_CLOSED_SOURCE as CLOSED_SOURCE, INLINE_SHOT_MASK_SOURCE, INLINE_WAIT_BLOCK_SOURCE, inlineTag, type InlineBracket } from './inline-shot-pattern';

export { INLINE_SHOT_MASK_SOURCE };

/**
 * Streaming tag generation: the chat model writes each shot where its image
 * belongs, `[[inxN]]{one shot as JSON}[[/inxN]]`, so no separate tagger call is
 * needed. The block's position is the image position; it never becomes an L line.
 */
// A safety stop for a model that runs away with blocks. Users who illustrate long replies
// heavily reached 20, and every block past it stayed pink for a tap of its own.
export const INLINE_SHOT_MAX_BLOCKS = 100;

export interface InlineShotBlock { n: number; start: number; end: number; body: string; aspect?: string; comic?: boolean }

const THOUGHT_TAG = /<(\/)?(thoughts|think)\b[^>]*>/gi;
/**
 * Reasoning spans (`<Thoughts>`, `<think>`). A shot the model drafts while it
 * thinks is not in the story. `live`: the reply is still streaming, so an open
 * span counts too (it may close later). A finished reply that never closed its
 * tag keeps the analysis rule: only paired spans are reasoning.
 */
export function thoughtRanges(raw: unknown, live = false): Array<[number, number]> {
  const text = String(raw ?? ''), ranges: Array<[number, number]> = [], open: Array<{ name: string; at: number }> = [];
  for (const tag of text.matchAll(THOUGHT_TAG)) {
    const name = tag[2]!.toLowerCase();
    if (!tag[1]) { open.push({ name, at: tag.index! }); continue; }
    for (let i = open.length - 1; i >= 0; i--) {
      if (open[i]!.name !== name) continue;
      ranges.push([open[i]!.at, tag.index! + tag[0].length]);
      open.splice(i);
      break;
    }
  }
  if (live) for (const row of open) ranges.push([row.at, text.length]);
  return ranges;
}

export function inlineShotBlocks(raw: unknown, opts: { live?: boolean } = {}): InlineShotBlock[] {
  const text = String(raw ?? '');
  const found: InlineShotBlock[] = [], seen = new Set<number>();
  const thinking = thoughtRanges(text, opts.live === true);
  for (const hit of text.matchAll(new RegExp(CLOSED_SOURCE + '|' + POSITION_SOURCE, 'g'))) {
    // Before numbering: a draft in the thoughts must not take a story block's number.
    if (thinking.some(([from, to]) => hit.index! >= from && hit.index! < to)) continue;
    const n = Number(hit[1] ?? hit[3]);
    // A repeated number is the model restarting its count; the first one owns it.
    if (!n || seen.has(n)) continue;
    seen.add(n);
    found.push({ n, start: hit.index!, end: hit.index! + hit[0].length, body: hit[2] ?? hit[0], ...(hit[3] ? {aspect:hit[5], comic:!!hit[4]} : {}) });
    if (found.length >= INLINE_SHOT_MAX_BLOCKS) break;
  }
  return found;
}

/** Analysis lines before the block: the image follows the line it illustrates. */
export function inlineShotLine(raw: unknown, block: Pick<InlineShotBlock, 'start'>): number {
  return analysisBody(String(raw ?? '').slice(0, block.start)).split('\n').filter(Boolean).length;
}

const shotObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

const rows = (value: unknown) => (Array.isArray(value) ? value : [value]).filter(shotObject);

function normalizeShot(shot: Record<string, unknown>) {
  const page = shot.comic_page ?? (Array.isArray(shot.cuts) ? { cuts: shot.cuts } : undefined);
  return {
    ...shot,
    ...(page ? { kind: shot.kind || 'comic', comic_page: page } : {}),
    ...(shot.characters != null ? { characters: shotCharacters(shot.characters) } : {}),
  };
}

/** A tagger can omit either wrapper or send a single object in place of a list. */
export function parseShotResult(body: unknown): TaggerResult {
  const parsed = parseShotJson(body);
  const root = Array.isArray(parsed) ? (parsed.some(row => shotObject(row) && 'shots' in row) ? { scenes: parsed } : { shots: parsed }) : parsed;
  if (!shotObject(root)) throw new Error('태거 JSON 객체가 없습니다.');
  const { new_characters, new_costumes, scenes, ...compact } = root;
  const groups = scenes == null ? [compact] : rows(scenes);
  return {
    ...(scenes != null ? root : {}),
    new_characters: rows(new_characters),
    ...(new_costumes != null ? { new_costumes: rows(new_costumes) } : {}),
    scenes: groups.map(group => {
      const { place, shots, ...single } = group;
      const list = shots == null ? [single] : rows(shots);
      return { place: String(place ?? list[0]?.place ?? root.place ?? ''), shots: list.map(normalizeShot) };
    }),
  } as TaggerResult;
}

/** The block position owns one slot, even if the model returned only framing fields. */
export function inlineShotTagged(body: unknown, line: number): TaggerResult | null {
  let tagged: TaggerResult;
  try { tagged = parseShotResult(body); } catch { return null; }
  const scene = tagged.scenes?.find(row => row.shots?.length) ?? tagged.scenes?.[0];
  const shot = scene?.shots?.[0];
  return { ...tagged, scenes: [{ place: scene?.place ?? '', shots: [{ ...shot, line, paragraph: 0 }] }] } as TaggerResult;
}

/** The block's own line, with the line break that held it, becomes `replacement`. */
export function replaceInlineShotBlock(raw: unknown, n: number, replacement: string): string {
  const text = String(raw ?? '');
  const block = inlineShotBlocks(text).find(row => row.n === n);
  if (!block) return text;
  return text.slice(0, block.start) + replacement + text.slice(block.end);
}

/**
 * A block with no image yet, written back after a failed or cancelled run: the
 * same `[[inxN]]{json}[[/inxN]]` it was. Blocks are no longer renamed to `inxw`
 * once a reply ends — that extra chat write could land late or not at all in
 * Risu — so a block that has no image is itself the pink slot.
 */
export function waitingInlineBlock(n: number, body: string, bracket: InlineBracket = 'square'): string {
  return inlineTag(bracket, `inx${n}`) + body + inlineTag(bracket, `/inx${n}`);
}
/**
 * The closed blocks a reply still holds, written in `bracket`, their JSON untouched. A model told to write ⟦inx1⟧
 * that wrote [[inx1]] anyway leaves a slot the other module still eats, so the reply's last save puts it right.
 * A reply already written that way comes back as it was.
 */
export function rebracketInlineBlocks(raw: unknown, bracket: InlineBracket): string {
  const text = String(raw ?? '');
  // A function, not a string: a shot's JSON may hold `$&` or `$1`, and `$$` is one of the marks.
  return text.replace(new RegExp(`${CLOSED_SOURCE}|${INLINE_WAIT_BLOCK_SOURCE}`, 'g'), (_whole: string, n?: string, body?: string, wait?: string, waitBody?: string) => {
    const name = n !== undefined ? `inx${n}` : `inxw${wait}`;
    return inlineTag(bracket, name) + String((n !== undefined ? body : waitBody) ?? '') + inlineTag(bracket, `/${name}`);
  });
}
/** The slot of block n in a message: an older `inxw` block first, else the `inx` block itself. */
export function waitingBlock(raw: unknown, n: number): { text: string; body: string; start: number } | null {
  const text = String(raw ?? '');
  for (const hit of text.matchAll(new RegExp(INLINE_WAIT_BLOCK_SOURCE, 'g'))) if (Number(hit[1]) === n) return { text: hit[0], body: hit[2] ?? '', start: hit.index ?? 0 };
  const block = inlineShotBlocks(text).find(row => row.n === n);
  return block ? { text: text.slice(block.start, block.end), body: block.body, start: block.start } : null;
}
/** Only a block still open at the end (the reply stopped inside it): closed blocks are slots and stay. */
export function stripOpenInlineShotBlock(raw: unknown): string {
  const text = String(raw ?? ''), closed = inlineShotBlocks(text);
  const tail = closed.length ? closed[closed.length - 1]!.end : 0;
  const open = new RegExp(String.raw`${INLINE_OPEN}inx\d{1,3}${INLINE_CLOSE}`).exec(text.slice(tail));
  return open ? text.slice(0, tail + open.index).replace(/[ \t]*\n?$/, '').replace(/\n{3,}/g, '\n\n') : text;
}
/** The reply's cast block: the first closed one outside reasoning, or null. */
export function inlineCastBlock(raw: unknown, opts: { live?: boolean } = {}): { start: number; end: number; body: string } | null {
  const text = String(raw ?? ''), thinking = thoughtRanges(text, opts.live === true);
  for (const hit of text.matchAll(new RegExp(INLINE_CAST_CLOSED_SOURCE, 'g'))) {
    if (thinking.some(([from, to]) => hit.index! >= from && hit.index! < to)) continue;
    return { start: hit.index!, end: hit.index! + hit[0].length, body: hit[1]! };
  }
  return null;
}
/** A cast block's people (`{"new_characters":[…]}`, or the bare array); only named rows. Null when it is not JSON. */
export function inlineCastCharacters(body: unknown): NonNullable<TaggerResult['new_characters']> | null {
  // Already an object (the runtime sent the block's list itself): as it is. It was turned into text first, which no
  // JSON reads back, and the block was refused.
  let parsed: unknown = body;
  if (!shotObject(body) && !Array.isArray(body)) try { parsed = parseJsonLoose(String(body ?? '').trim()); } catch { return null; }
  if (shotObject(parsed) && !('new_characters' in parsed)) return [];
  const list = Array.isArray(parsed) ? parsed : shotObject(parsed) && Array.isArray(parsed.new_characters) ? parsed.new_characters : null;
  if (!list) return null;
  return list.filter((row): row is Record<string, unknown> => shotObject(row) && typeof row.name === 'string' && !!row.name.trim()) as NonNullable<TaggerResult['new_characters']>;
}
/**
 * A cast block's new outfits and forms (`"new_costumes":[{"name":…,"costumes":[…]}]`): registered before the story,
 * as its people are, so a cue can wear one from its first line. [] with none, or when it is not JSON.
 */
export function inlineCastCostumes(body: unknown): NonNullable<TaggerResult['new_costumes']> {
  let parsed: unknown = body;
  if (!shotObject(body)) try { parsed = parseJsonLoose(String(body ?? '').trim()); } catch { return []; }
  const list = shotObject(parsed) && Array.isArray(parsed.new_costumes) ? parsed.new_costumes : [];
  return list.filter((row): row is Record<string, unknown> => shotObject(row) && typeof row.name === 'string' && !!row.name.trim() && Array.isArray(row.costumes) && row.costumes.length > 0) as NonNullable<TaggerResult['new_costumes']>;
}
/** Where a cast block opens the reply (a shot's place tags); '' when it says nowhere. */
export function inlineCastPlace(body: unknown): string {
  let parsed: unknown;
  try { parsed = parseJsonLoose(String(body ?? '').trim()); } catch { return ''; }
  return shotObject(parsed) && typeof parsed.place === 'string' ? parsed.place.trim().slice(0, 400) : '';
}
/** A cast block only registers people: it leaves the reply when the reply is baked (an unclosed one too). */
export function stripInlineCastBlocks(raw: unknown): string {
  const text = String(raw ?? '');
  if (!text.includes('inxc')) return text;
  return text.replace(new RegExp(`(?:${INLINE_CAST_MASK_SOURCE})[ \\t]*\\n?`, 'g'), '').replace(/\n{3,}/g, '\n\n');
}
/** Removes every block (and a still-open one at the end), keeping the prose as written. */
export function stripInlineShotBlocks(raw: unknown): string {
  return String(raw ?? '')
    .replace(new RegExp(`(?:${INLINE_SHOT_MASK_SOURCE})[ \\t]*\\n?`, 'g'), '')
    .replace(/\n{3,}/g, '\n\n');
}
