import { POSITION_SOURCE, INLINE_CAST_MASK_SOURCE, INLINE_SHOT_MASK_SOURCE, INLINE_WAIT_BLOCK_SOURCE } from './inline-shot-pattern';

// Streaming-tag blocks are image positions, never prose: masked like baked tokens.
// A cast block is registration only, so it is no line either.
const BODY_TOKEN_SOURCE = String.raw`<\/?(?:thoughts|think)\b[^>]*>|\[\[imgstart\]\]|\[\[@inray(?:spinner|wait)?::[^\]]+\]\]|\{\{#asset::inxbake_[^}]+\}\}|` + POSITION_SOURCE + '|' + INLINE_WAIT_BLOCK_SOURCE + '|' + INLINE_CAST_MASK_SOURCE + '|' + INLINE_SHOT_MASK_SOURCE;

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

const blank = (s: string) => s.replace(/[^\n]/g, ' ');

// Ignore drafts before pairing markers. An unfinished example can otherwise consume
// the real closing marker outside the thought. Keep offsets for baking and TTS.
export function maskThoughts(text: string, live = false): string {
  return transformParts(text, live, part => part, blank);
}

// Baking changes only the story. Leave reasoning (even unfinished tag examples) verbatim.
export function editVisible(text: string, edit: (part: string) => string): string {
  return transformParts(text, false, edit, part => part);
}

function transformParts(text: string, live: boolean, story: (s: string) => string, draft: (s: string) => string): string {
  if (!text.includes('<')) return story(text);
  let at = 0, result = '';
  for (const [from, to] of thoughtRanges(text, live).sort((a, b) => a[0] - b[0])) {
    if (to <= at) continue;
    result += story(text.slice(at, from)) + draft(text.slice(Math.max(at, from), to));
    at = to;
  }
  return result + story(text.slice(at));
}

/** Analysis projection. Keep original nonempty-line indices for durable placement. */
export function projectMessageBody(value: unknown, keepMarker = false, preserveUnclosedThoughts = true): { text: string; sourceLines: number[]; ranges: Array<[number, number]> } {
  const raw = String(value ?? '').replace(/\r\n/g, '\n');
  const token = new RegExp(BODY_TOKEN_SOURCE, 'gi');
  let masked = maskThoughts(raw, !preserveUnclosedThoughts).replace(token, tag =>
    keepMarker && tag.toLowerCase() === '[[imgstart]]' ? tag : blank(tag));
  // A split opening tag is not prose yet; do not let a partial delimiter leak.
  const open = masked.lastIndexOf('<');
  if (open >= 0 && !masked.slice(open).includes('>')) {
    const partial = masked.slice(open).toLowerCase();
    if (['<thoughts', '<think', '</thoughts', '</think'].some(tag => tag.startsWith(partial) || partial.startsWith(tag))) masked = masked.slice(0, open);
  }
  const originals = raw.split('\n'), visible = masked.split('\n');
  const lines: string[] = [], sourceLines: number[] = [];
  const ranges: Array<[number, number]> = [];
  let source = 0, offset = 0;
  originals.forEach((line, i) => {
    if (line.trim()) source++;
    const text = (visible[i] || '').trim();
    if (text) {
      lines.push(text); sourceLines.push(source);
      const visibleLine = visible[i]!;
      ranges.push([offset + visibleLine.search(/\S/), offset + visibleLine.trimEnd().length]);
    }
    offset += line.length + 1;
  });
  return { text: lines.join('\n'), sourceLines, ranges };
}

/** L-numbers address source prose, not rendered HTML lines or thought-tag rows. */
export function insertAtAnalysisLine(value: unknown, line: number, side: 'before' | 'after', snippet: string): string {
  const raw = String(value ?? '').replace(/\r\n/g, '\n');
  const {ranges} = projectMessageBody(raw);
  const range = ranges[line - 1] ?? ranges.at(-1);
  if (!range) return raw;
  const at = side === 'before' ? range[0] : range[1];
  const insert = side === 'before' ? snippet + '\n' : '\n' + snippet;
  return raw.slice(0, at) + insert + raw.slice(at);
}

export const analysisBody = (value: unknown): string => projectMessageBody(value).text;

/** A live thought block may still close later, so its contents cannot be signals. */
export function findStreamSignal(value: unknown, keywords: readonly string[]): { text: string; signal: string } | null {
  const marker = '[[imgstart]]';
  const body = projectMessageBody(value, true, false).text;
  const lower = body.toLowerCase();
  let at = lower.indexOf(marker.toLowerCase()), signal = '[[imgstart]]';
  for (const key of keywords) {
    if (!key.trim()) continue;
    const index = lower.indexOf(key.toLowerCase());
    if (index >= 0 && (at < 0 || index < at)) { at = index; signal = key; }
  }
  return at < 0 ? null : { text: body.slice(0, at).trim(), signal };
}

/** Only remove the exact retired shipped requirement/example, never arbitrary user prose. */
export function withoutLegacyPercentPrompt(text: string): string {
  return text.replace(/Every shot MUST include `y_percent` \(0–100\), increasing with roughly even gaps across the full message\. No duplicates, all-under-40 clustering or gaps under ~15 unless one shot\./g, '')
    .replace(/"y_percent"\s*:\s*50\s*,\s*/g, '');
}
