import type { TtsSegment } from '../../core/tts-types';
import { voiceTagSource } from './voice-tags';

const VOICE_TAGS = new RegExp(voiceTagSource('ja'), 'gu');

/** `text` is the rendered line; `span` is everything since the previous control. */
export interface TtsAnchorText { kind: 'dialogue' | 'narration'; text: string; span?: string }

// Rendered lines end at these; everything before belongs to an earlier line.
const LINE_BREAK = /<(?:br|hr|\/?(?:p|div|li|ul|ol|dl|dt|dd|h[1-6]|blockquote|section|article|header|footer|main|nav|aside|figure|figcaption|table|thead|tbody|tr|td|th|pre|details|summary))\b[^>]*>|\n/gi;
const ANCHOR = /<button\b[^>]*\bdata-omnitts-kind="(dialogue|narration)"[^>]*>/gi;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

function decode(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (all, name: string) => {
    if (name[0] === '#') { const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1)); return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : all; }
    return ENTITIES[name.toLowerCase()] ?? all;
  });
}

/** Visible text of each rendered line that ends in a TTS control, in DOM order. */
export function ttsAnchorTexts(html: string): TtsAnchorText[] {
  const result: TtsAnchorText[] = [];
  let last = 0;
  for (const match of html.matchAll(ANCHOR)) {
    const whole = html.slice(last, match.index);
    let cut = 0;
    for (const boundary of whole.matchAll(LINE_BREAK)) cut = boundary.index! + boundary[0].length;
    const visible = (value: string) => decode(value.replace(/<[^>]*>/g, '')).trim();
    result.push({ kind: match[1]!.toLowerCase() as TtsAnchorText['kind'], text: visible(whole.slice(cut)), span: visible(whole) });
    last = match.index! + match[0].length;
  }
  return result;
}

const NUMBER = /\bdata-omni-n="([dnb]\d{1,6}|s\d{1,3}-\d{1,6})"/;
const SOUND = /<button\b[^>]*\bdata-omni-(bgm|sfx)="1"[^>]*>/gi;
/**
 * The number Risu's rule gave each control (inray-display.ts `buttonNumber`), in the order of `ttsAnchorTexts`; ''
 * where it has none (an older module, a host that does not count: the text is then the count as written).
 */
export function ttsAnchorNumbers(html: string): string[] {
  return [...html.matchAll(ANCHOR)].map(match => NUMBER.exec(match[0])?.[1] ?? '');
}
/** The ♪ and ▶ of a rendered message in DOM order, each with its number ('' where it has none). */
export function soundAnchors(html: string): { kind: 'bgm' | 'sfx'; n: string }[] {
  return [...html.matchAll(SOUND)].map(match => ({ kind: match[1]!.toLowerCase() as 'bgm' | 'sfx', n: NUMBER.exec(match[0])?.[1] ?? '' }));
}
/** A number as the rules write it, counted: never the count's own text, which a host that does not count leaves. */
export function isButtonNumber(value: string): boolean { return /^(?:[dnb]\d{1,6}|s\d{1,3}-\d{1,6})$/.test(value); }
/** Every button of the message has a number and no two share one: only then is a button found by its number. */
export function numberedAll(numbers: readonly string[]): boolean {
  return numbers.every(Boolean) && new Set(numbers).size === numbers.length;
}

// Only letters and digits are compared. Everything else differs between source and
// display as bots' regexes redraw it: markdown emphasis, quote marks, spacing; ♡ drawn
// as a picture or another emoji; … written as .. (… is ... after NFKC). A line that
// differed only there found no control and was hidden. None of it is read aloud.
// 대사 중간 감정 태그 ([sobbing]) are not shown in the chat, so they are out of both sides.
export function ttsComparable(value: string): string {
  return value.normalize('NFKC').replace(VOICE_TAGS, '').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
}

/**
 * Pairs rendered controls with parsed source segments. Display rules may drop
 * or restyle lines, so a control only binds to a segment whose text it shows.
 * Order is preferred; a later control never claims an earlier unused match
 * unless nothing ahead fits (modules can move blocks).
 */
export function matchTtsAnchors(anchors: readonly TtsAnchorText[], segments: readonly Pick<TtsSegment, 'kind' | 'text'>[]): number[] {
  const keys = segments.map(s => s.kind === 'bgm' || s.kind === 'sfx' ? '' : ttsComparable(s.text)), used = new Set<number>();
  const fits = (anchor: string, index: number, exact: boolean): boolean => {
    const key = keys[index]!;
    if (!key || used.has(index)) return false;
    if (exact) return segments[index]!.kind === 'dialogue' ? anchor.endsWith(key) : anchor === key;
    return anchor.includes(key) || (segments[index]!.kind !== 'dialogue' && key.includes(anchor) && anchor.length >= Math.min(4, key.length));
  };
  let cursor = 0, run = '';
  return anchors.map(row => {
    const anchor = ttsComparable(row.text);
    const span = ttsComparable(row.span ?? row.text);
    const search = (from: number, to: number, exact: boolean) => { for (let i = from; i < to; i++) if (fits(anchor, i, exact)) return i; return -1; };
    let found = anchor ? search(cursor, segments.length, true) : -1;
    if (found < 0 && anchor) found = search(cursor, segments.length, false);
    if (found < 0 && anchor) found = search(0, cursor, true);
    if (found < 0 && anchor) found = search(0, cursor, false);
    // Quote-box modules can split one spoken line into several boxes (inner
    // 'quotes' become their own blocks). Only the box that ends the line binds,
    // and only when the text since the last bound control holds the whole line.
    if (found < 0 && anchor.length >= 2) {
      const joined = run + span;
      for (let i = cursor; i < segments.length && found < 0; i++) {
        const key = keys[i]!;
        if (segments[i]!.kind === 'dialogue' && key && !used.has(i) && key.endsWith(anchor) && joined.includes(key)) found = i;
      }
    }
    if (found < 0) { run += span; return -1; }
    used.add(found); cursor = found + 1; run = '';
    return found;
  });
}
