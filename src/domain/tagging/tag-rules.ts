import { splitTagTokens } from '../../core/util/text';
import { excludeTags } from '../emotion/emotions';
import { classifyGenderFromTags } from '../character/tags';
import { wearOf, type WearState } from '../character/wear-state';

export const WEAR_FILTERS = ['clothed','top_half','bottom_half','top_torn','bottom_torn','topless','bottomless','completely'] as const;
export type WearFilter = typeof WEAR_FILTERS[number];
export interface RuleContext { gender?: 'm' | 'f' | null; wear?: WearState }

function matchesWear(state: WearState, filter: WearFilter): boolean {
  if (filter === 'clothed' || filter === 'completely') return state === filter;
  const half = filter.startsWith('top') ? 'top' : 'bottom';
  return wearOf(state)[half] === wearOf(filter)[half];
}

// Missing options retain the original whole-picture, any-match behavior.
export interface TagRule {
  id: string; when: string; add: string; drop: string; off?: boolean;
  title?: string; scope?: 'main' | 'character'; gender?: 'm' | 'f'; all?: boolean;
  remove?: string; otherwise?: string; wear?: WearFilter[];
}

const TEXT_MAX = 600;
export const TAG_RULES_VERSION = 8;
// Leave room for all seven defaults alongside a full pre-update list.
export const RULES_MAX = 27;
const text = (value: unknown): string => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, TEXT_MAX);

// Keep factory and restored rules in the same serialized form.
export const TAG_RULES_DEFAULT: readonly TagRule[] = normalizeTagRules([
  { id: 'nsfw', when: '*penis, *nipples, *pussy, *vagina, *anus, *testicles, *clitoris, nude, completely nude, sex', add: 'nsfw', drop: '' },
  { id: 'maleBulge', title: '남성 하의 반탈의', scope: 'character', gender: 'm', wear: ['bottom_half'],
    when: '*bulge', remove: '*bulge', add: '', drop: '' },
  { id: 'halfBottom', title: '하의 반탈의', scope: 'character', wear: ['bottom_half'],
    when: 'partially bottomless', add: 'bottomless', drop: '' },
  { id: 'halfBottomMain', title: '하의 반탈의 · 메인', scope: 'main',
    when: 'partially bottomless', add: 'bottomless', drop: '' },
  { id: 'bodyCrop', title: '목 아래 전신', scope: 'character', all: true,
    when: 'torso, waist, hips, legs', add: '3::out of frame, head out of frame::', drop: '' },
  { id: 'torsoCrop', title: '가슴 확대', scope: 'character',
    when: 'chest focus', add: 'out of frame', drop: '' },
  { id: 'bellyCrop', title: '배 확대', scope: 'character',
    when: 'midriff focus', add: '2::out of frame::', drop: '' },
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
    if (rule.scope === 'character' && Array.isArray(row.wear)) {
      const selected = row.wear;
      const wear = WEAR_FILTERS.filter(key => selected.includes(key));
      if (wear.length) rule.wear = wear;
    }
    if (row.off === true) rule.off = true;
    if (row.all === true) rule.all = true;
    for (const key of ['title', 'remove', 'otherwise'] as const) if (text(row[key])) rule[key] = text(row[key]);
    out.push(rule);
  }
  return out;
}

export function migrateTagRules(raw: unknown, version: unknown): TagRule[] {
  const defaults = () => TAG_RULES_DEFAULT.map(rule => ({ ...rule }));
  if (!Array.isArray(raw)) return defaults();
  const list = normalizeTagRules(raw);
  if (Number(version) >= TAG_RULES_VERSION) return list;
  const body = list.find(rule => rule.id === 'bodyCrop');
  if (body) {
    const current = TAG_RULES_DEFAULT.find(rule => rule.id === 'bodyCrop')!;
    const previous = ['out of frame, 3::head out of frame, no head::', '3::out of frame::, 3::head out of frame, no head::',
      '3::out of frame, head out of frame::, no head'];
    if (body.title === current.title && previous.includes(body.add)
      && ruleSignature(body) === ruleSignature({ ...current, add: body.add })) body.add = current.add;
  }
  if (Number(version) >= 5) return list;
  // Version 4 already filled missing defaults. Split the unchanged pair in place only.
  const shared = list.findIndex(rule => rule.id === 'torsoCrop' && rule.title === '가슴 · 배 확대'
    && ruleSignature(rule) === ruleSignature({id:'torsoCrop', when:'chest focus, midriff focus',
      add:'out of frame', drop:'', scope:'character'}));
  if (shared >= 0 && !list.some(rule => rule.id === 'bellyCrop') && list.length < RULES_MAX) {
    const disabled = list[shared]!.off;
    const crops = TAG_RULES_DEFAULT.filter(rule => rule.id === 'torsoCrop' || rule.id === 'bellyCrop');
    list.splice(shared, 1, ...crops.map(rule => disabled ? { ...rule, off:true } : { ...rule }));
  }
  if (Number(version) >= 4) return list;
  const legacy = { id: 'maleBulge', when: '*bulge, *partially bottomless', add: '', drop: '',
    scope: 'character', gender: 'm', all: true, title: '남성 하의 반탈의', remove: '*bulge' };
  const upgraded = Number(version) >= 2 ? list : list.map(rule => JSON.stringify(rule) === JSON.stringify(legacy) ? { ...TAG_RULES_DEFAULT[1]! } : rule);
  return [...upgraded, ...missingDefaultRules(upgraded)].slice(0, RULES_MAX);
}

export function ruleSignature(rule: TagRule): string {
  const { id, title, off, ...content } = rule;
  return JSON.stringify(content);
}

export function missingDefaultRules(list: TagRule[]): TagRule[] {
  const signatures = new Set(list.map(ruleSignature));
  return TAG_RULES_DEFAULT.filter(rule =>
    !list.some(row => row.id === rule.id) && !signatures.has(ruleSignature(rule))
  ).map(rule => ({ ...rule }));
}

// A rule no tag can match: swept by it, a line comes back as it would with nothing taken out.
const NOTHING = '\u0001';
/** Whether a line holds a tag the patterns name. */
function has(line: string, patterns: string): boolean {
  return !!line && excludeTags(line, patterns) !== excludeTags(line, NOTHING);
}
/** A tag to add, as the pattern that is that tag and no other. */
const exactly = (tag: string): string => tag.replace(/^[*\s]+/, '').replace(/,/g, ' ');

// speechCaptionTag can weight the bubble alone or the entire line. Commas after
// the language marker belong to dialogue, including in saved captions on reroll.
const dialogueStart = /(?:^|,\s*)(?:\d+(?:\.\d+)?::)?(?:(?:speech\s*bubble|thought bubble|narration box)(?:::)?(?:,\s*|\s+)(?:(?:\d+(?:\.\d+)?::)?huge text(?:::)?,\s*)?)?(?:korean|english|japanese) text:/i;

export interface RuledPrompt { main: string; captions: string[]; changed: boolean }
/** The lines of one picture with every rule applied, in order (a later rule sees what an earlier one did). */
export function applyTagRules(rules: readonly TagRule[] | null | undefined, main: unknown, captions: readonly unknown[] = [], contexts: readonly RuleContext[] = []): RuledPrompt {
  const before = [String(main ?? ''), ...captions.map(line => String(line ?? ''))];
  const tags = before.map(line => {
    const start = line.search(dialogueStart);
    return start < 0 ? line : line.slice(0, start);
  });
  const lines = tags.slice();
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
      const missing = splitTagTokens(add).filter(tag => exactly(tag) && !contains(exactly(tag))
        && !group.some(i => splitTagTokens(lines[i]).includes(tag)));
      if (!missing.length) return;
      const target = group[0]!;
      const base = lines[target]!.replace(/[,\s]+$/, '');
      lines[target] = base ? `${base}, ${missing.join(', ')}` : missing.join(', ');
    };
    if (rule.scope === 'character') {
      for (let i = 1; i < lines.length; i++) {
        const context = contexts[i - 1];
        const wear = context?.wear;
        if (rule.wear?.length && (!wear || !rule.wear.some(filter => matchesWear(wear, filter)))) continue;
        if (rule.gender && (context?.gender ?? classifyGenderFromTags(tags[i])) !== rule.gender) continue;
        apply([i]);
      }
    } else apply(rule.scope === 'main' ? [0] : indices);
  }
  const result = lines.map((line, i) => {
    const original = before[i]!, prefix = tags[i]!;
    if (line === prefix) return original;
    const speech = original.slice(prefix.length).replace(/^,\s*/, '');
    return line && speech ? line + ', ' + speech : line || speech;
  });
  return { main: result[0]!, captions: result.slice(1), changed: result.some((line, i) => line !== before[i]) };
}

/** A rule in a line, for the list of them: 「*penis, *nipples → nsfw」. */
export function tagRuleSummary(rule: TagRule): string {
  const parts = [rule.add && `있으면 + ${rule.add}`, rule.remove && `있으면 − ${rule.remove}`, rule.otherwise && `없으면 + ${rule.otherwise}`, rule.drop && `없으면 − ${rule.drop}`].filter(Boolean);
  return `${rule.when || '찾을 태그 없음'}${parts.length ? ` → ${parts.join(' · ')}` : ''}`;
}
