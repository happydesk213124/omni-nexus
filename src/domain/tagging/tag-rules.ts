import { splitTagTokens } from '../../core/util/text';
import { excludeTags } from '../emotion/emotions';
import { classifyGenderFromTags } from '../character/tags';

// Missing options retain the original whole-picture, any-match behavior.
export interface TagRule {
  id: string; when: string; add: string; drop: string; off?: boolean;
  title?: string; scope?: 'main' | 'character'; gender?: 'm' | 'f'; all?: boolean;
  remove?: string; otherwise?: string;
}

const TEXT_MAX = 600, RULES_MAX = 20;
const text = (value: unknown): string => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, TEXT_MAX);

// Keep factory and restored rules in the same serialized form.
export const TAG_RULES_DEFAULT: readonly TagRule[] = normalizeTagRules([
  { id: 'nsfw', when: '*penis, *nipples, *pussy, *vagina, *anus, *testicles, *clitoris, nude, completely nude, sex', add: 'nsfw', drop: '' },
  { id: 'maleBulge', title: '남성 하의 반탈의', scope: 'character', gender: 'm', all: true,
    when: '*bulge, *partially bottomless', remove: '*bulge', add: '', drop: '' },
] satisfies TagRule[]);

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
    const rule: TagRule = { id, when: text(row.when), add: text(row.add), drop: text(row.drop) };
    if (row.scope === 'character' || row.scope === 'main') rule.scope = row.scope;
    if (rule.scope === 'character' && (row.gender === 'm' || row.gender === 'f')) rule.gender = row.gender;
    if (row.off === true) rule.off = true;
    if (row.all === true) rule.all = true;
    for (const key of ['title', 'remove', 'otherwise'] as const) if (text(row[key])) rule[key] = text(row[key]);
    out.push(rule);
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
  const before = [String(main ?? ''), ...captions.map(line => String(line ?? ''))];
  const lines = before.slice();
  const indices = lines.map((_, i) => i);
  for (const rule of rules || []) {
    if (rule.off || !rule.when.trim()) continue;
    const patterns = rule.when.split(',').map(p => p.trim()).filter(p => p && p !== '*');
    if (!patterns.length) continue;
    const apply = (group: number[]) => {
      const contains = (pattern: string) => group.some(i => has(lines[i]!, pattern));
      const hit = rule.all ? patterns.every(contains) : contains(rule.when);
      const remove = hit ? rule.remove : rule.drop;
      if (remove) for (const i of group) if (has(lines[i]!, remove)) lines[i] = excludeTags(lines[i], remove);
      const add = hit ? rule.add : rule.otherwise;
      if (!add) return;
      const missing = splitTagTokens(add).filter(tag => exactly(tag) && !contains(exactly(tag)));
      if (!missing.length) return;
      const target = group[0]!;
      const base = lines[target]!.replace(/[,\s]+$/, '');
      lines[target] = base ? `${base}, ${missing.join(', ')}` : missing.join(', ');
    };
    if (rule.scope === 'character') {
      for (let i = 1; i < lines.length; i++) {
        if (!rule.gender || classifyGenderFromTags(before[i]) === rule.gender) apply([i]);
      }
    } else apply(rule.scope === 'main' ? [0] : indices);
  }
  return { main: lines[0]!, captions: lines.slice(1), changed: lines.some((line, i) => line !== before[i]) };
}

/** A rule in a line, for the list of them: 「*penis, *nipples → nsfw」. */
export function tagRuleSummary(rule: TagRule): string {
  const parts = [rule.add && `있으면 + ${rule.add}`, rule.remove && `있으면 − ${rule.remove}`, rule.otherwise && `없으면 + ${rule.otherwise}`, rule.drop && `없으면 − ${rule.drop}`].filter(Boolean);
  return `${rule.when || '찾을 태그 없음'}${parts.length ? ` → ${parts.join(' · ')}` : ''}`;
}
