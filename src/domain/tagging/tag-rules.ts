import { splitTagTokens } from '../../core/util/text';
import { excludeTags } from '../emotion/emotions';

/**
 * 그림 › 조건 태그 (card.tag_rules): tags that follow other tags. A rule names the tags to look for (`when`), what
 * goes in with them (`add`), and what comes out when none of them is there (`drop`):
 *
 *   when `*penis, *nipples`   add `nsfw, oiled skin`   drop `nsfw`
 *
 * A picture with a penis or nipples in it gets nsfw and oiled skin; one with neither loses an nsfw the model wrote.
 * `when` and `drop` are read as 감정 에셋's 빼는 태그 are (emotions.ts `excludeTags`): `penis` is that tag and no
 * other, `*penis` every tag with that word in it; emphasis does not hide a tag.
 *
 * The whole picture is one thing to a rule: the main prompt and every character's caption are looked through
 * together. What is added goes to the end of the main prompt, and only what is not there already (so a rule run
 * twice, as on a picture drawn again from its saved prompt, changes nothing more). What is dropped is dropped from
 * every line.
 */
export interface TagRule { id: string; when: string; add: string; drop: string; off?: boolean }

const TEXT_MAX = 600, RULES_MAX = 20;
const text = (value: unknown): string => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, TEXT_MAX);

/** The rule a fresh install has: a picture that bares something is told so. */
export const TAG_RULES_DEFAULT: readonly TagRule[] = [
  { id: 'nsfw', when: '*penis, *nipples, *pussy, *vagina, *anus, *testicles, *clitoris, nude, completely nude, sex', add: 'nsfw', drop: '' },
];

/** Saved rules as they are kept: a rule that names nothing to look for is kept too (it is being typed). */
export function normalizeTagRules(raw: unknown): TagRule[] {
  if (!Array.isArray(raw)) return [];
  const out: TagRule[] = [], seen = new Set<string>();
  for (const [index, value] of raw.entries()) {
    if (!value || typeof value !== 'object' || out.length >= RULES_MAX) continue;
    const row = value as Record<string, unknown>;
    let id = text(row.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || `rule${index + 1}`;
    while (seen.has(id)) id += '_';
    seen.add(id);
    out.push({ id, when: text(row.when), add: text(row.add), drop: text(row.drop), ...(row.off === true ? { off: true as const } : {}) });
  }
  return out;
}

// A rule no tag can match: swept by it, a line comes back as it would with nothing taken out.
const NOTHING = '\u0001';
/** Whether a line holds a tag the patterns name. */
function has(line: string, patterns: string): boolean {
  return !!line && excludeTags(line, patterns) !== excludeTags(line, NOTHING);
}
/** A tag to add, as the pattern that is that tag and no other. */
const exactly = (tag: string): string => tag.replace(/^[*\s]+/, '').replace(/,/g, ' ');

export interface RuledPrompt { main: string; captions: string[]; changed: boolean }
/** The lines of one picture with every rule applied, in order (a later rule sees what an earlier one did). */
export function applyTagRules(rules: readonly TagRule[] | null | undefined, main: unknown, captions: readonly unknown[] = []): RuledPrompt {
  let lines = [String(main ?? ''), ...captions.map(line => String(line ?? ''))], changed = false;
  for (const rule of rules || []) {
    if (rule.off || !rule.when.trim()) continue;
    if (lines.some(line => has(line, rule.when))) {
      const missing = splitTagTokens(rule.add).filter(tag => exactly(tag) && !lines.some(line => has(line, exactly(tag))));
      if (!missing.length) continue;
      const base = lines[0]!.replace(/[,\s]+$/, '');
      lines = [base ? `${base}, ${missing.join(', ')}` : missing.join(', '), ...lines.slice(1)];
      changed = true;
    } else if (rule.drop.trim() && lines.some(line => has(line, rule.drop))) {
      lines = lines.map(line => (has(line, rule.drop) ? excludeTags(line, rule.drop) : line));
      changed = true;
    }
  }
  return { main: lines[0]!, captions: lines.slice(1), changed };
}

/** A rule in a line, for the list of them: 「*penis, *nipples → nsfw」. */
export function tagRuleSummary(rule: TagRule): string {
  const parts = [rule.add && `있으면 + ${rule.add}`, rule.drop && `없으면 − ${rule.drop}`].filter(Boolean);
  return `${rule.when || '찾을 태그 없음'}${parts.length ? ` → ${parts.join(' · ')}` : ''}`;
}
