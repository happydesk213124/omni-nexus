/**
 * 빼고 읽을 정규식 (소리 › 읽지 않을 것): the reader's own patterns, taken out of (or replaced in) every line of a reply
 * before it is split into dialogue and narration. For marks another module leaves in the text and draws away only on
 * screen, such as a volume module's `SD(18):진짜`: left in, they were read aloud, the chat's ▶ could not find its line
 * (the screen no longer has them), and the viewer's captions showed them. Taken out where the lines are parsed, the
 * voice, the ▶ and the captions all see the same words.
 *
 * One rule a line: `pattern` takes what matches out, `pattern => replacement` replaces it (`$1` and the like work, as
 * in String.replace). Every match on the line is taken (the `g` flag). A pattern that is not a valid regular
 * expression is left out rather than failing the whole list.
 */
export interface LineRule { find: RegExp; to: string }

/** The rules a text holds, the broken ones left out. */
export function parseLineRules(text: string): LineRule[] {
  const rules: LineRule[] = [];
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const arrow = line.indexOf(' => ');
    const pattern = (arrow < 0 ? line : line.slice(0, arrow)).trim(), to = arrow < 0 ? '' : line.slice(arrow + 4).trim();
    if (!pattern) continue;
    try { rules.push({ find: new RegExp(pattern, 'g'), to }); } catch { /* not a regular expression: skipped */ }
  }
  return rules;
}

// The settings' rules, compiled once per change (tts-store sets them whenever the settings are read or saved): the line
// parser runs over every reply, many times, and is called from places that do not hold the settings.
let rules: LineRule[] = [], held = '';
export function setTtsLineRules(text: string): void {
  if (text === held) return;
  held = text;
  rules = parseLineRules(text);
}
/** The rules in force, as written: what a result kept of the line parser was made under (segment.ts). */
export const ttsLineRulesText = (): string => held;
/** A line with the rules applied. A rule never makes two lines of one: a line break it puts in becomes a space. */
export function applyTtsLineRules(line: string, list: readonly LineRule[] = rules): string {
  if (!list.length || !line) return line;
  let out = line;
  for (const rule of list) { rule.find.lastIndex = 0; out = out.replace(rule.find, rule.to); }
  return out.includes('\n') ? out.replace(/\n/g, ' ') : out;
}
