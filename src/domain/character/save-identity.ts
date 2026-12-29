import type { CharacterRecord } from '../../core/types';
import type { CharacterInput, MigratedCharacter } from './identity';

const key = (value: string): string => value.normalize('NFKC').toLowerCase().replace(/\s+/g, '');

/** UI name fields accept comma-separated spellings, including inside legacy arrays. */
function names(value: unknown): string[] {
  const seen = new Set<string>();
  return (Array.isArray(value) ? value : [value])
    .flatMap(item => String(item ?? '').split(/[,/\n]/))
    .map(item => item.trim())
    .filter(item => {
      const token = key(item);
      if (!token || seen.has(token)) return false;
      seen.add(token);
      return true;
    });
}

/** Keep Korean and English UI fields separate while retaining every merged spelling. */
export function mergedGivenNames(rows: CharacterInput[]): Pick<CharacterInput, 'given_name' | 'given_name_variants'> {
  return {
    given_name: names(rows.map(row => row.given_name)).join(', '),
    given_name_variants: names(rows.flatMap(row => names(row.given_name_variants))),
  };
}

// Only real name fields contribute to identity. Aliases remain valid as shot
// triggers, but a title or nickname must not transfer a saved identity.
function identity(row: CharacterInput) {
  const display = key(String(row.name ?? ''));
  const surnames = names([row.surname, ...names(row.surname_variants)]).map(key);
  const given = names([row.given_name, ...names(row.given_name_variants)]).map(key);
  if (!given.length && display) {
    // Some older records have a surname and display name but no split given name.
    const prefix = surnames.find(s => display.startsWith(s) && display.length > s.length);
    given.push(prefix ? display.slice(prefix.length) : display);
  }
  return { display, surnames, given };
}

type Parts = ReturnType<typeof identity>;
type Evidence = 'complete' | 'partial' | 'different' | 'conflict';
const script = (s: string) => /[가-힣]/.test(s) ? 'ko' : /[a-z]/.test(s) ? 'en' : 'other';
const common = (a: string[], b: string[]) => a.filter(token => b.includes(token));
const conflicts = (a: string[], b: string[]) => a.some(token =>
  b.some(other => script(token) === script(other)) &&
  !a.some(other => script(token) === script(other) && b.includes(other)));

function compare(a: Parts, b: Parts): Evidence {
  const given = common(a.given, b.given);
  const family = common(a.surnames, b.surnames);
  // A complete pair in either language outweighs a transliteration mismatch.
  if (family.some(s => given.some(g => script(g) === script(s)))) return 'complete';
  const both = a.surnames.length && b.surnames.length;
  if (both && !family.length) return 'different';
  const fullDisplay = (left: Parts, right: Parts) => left.surnames.some(s =>
    left.given.some(g => s + g === right.display || g + s === right.display));
  if (!both && (fullDisplay(a, b) || fullDisplay(b, a))) return 'complete';
  if (!given.length) return 'different';
  if (conflicts(a.surnames, b.surnames) || conflicts(a.given, b.given)) {
    // A shared Korean given name cannot override two distinct English full names.
    if (family.some(s => [a, b].every(p => p.given.some(g => script(g) === script(s))))) return 'different';
    return 'conflict';
  }
  if (!!a.surnames.length !== !!b.surnames.length) return 'partial';
  return 'complete';
}

/** Cache for one roster read only. In particular, do not cache edited names across saves. */
export function savedNameMatcher() {
  const parts = new WeakMap<CharacterInput, Parts>();
  function get(row: CharacterInput): Parts {
    let value = parts.get(row);
    if (!value) parts.set(row, value = identity(row));
    return value;
  }
  return (left: CharacterInput, right: CharacterInput) => compare(get(left), get(right)) === 'complete';
}

/** Allocate under the roster write lock. Changing just the tile label still
 * leaves the original's Korean and English names eligible for persona switching. */
export function duplicateIdentity(source: MigratedCharacter, rows: readonly CharacterRecord[]): MigratedCharacter {
  const matches = savedNameMatcher();
  const occupied = new Set(rows.map(row => key(row.name)));
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? ' 복제' : ' 복제 ' + n;
    const rename = (s: string) => s.slice(0, 200 - suffix.length).trimEnd() + suffix;
    const name = rename(source.name);
    if (occupied.has(key(name))) continue;
    const copy = {
      ...source, name,
      given_name: names(source.given_name).map(rename).join(', '),
      given_name_variants: names(source.given_name_variants).map(rename),
      aliases: [...new Set([name, ...source.aliases.map(rename)])],
    };
    if (!rows.some(row => matches(copy, row))) return copy;
  }
}

/** Fill only missing name fields. A second spelling in an already known
 * language could become a bridge to an unrelated person on the next turn. */
export function missingNameParts(incoming: CharacterInput, saved: CharacterInput): CharacterInput {
  const patch: CharacterInput = {};
  for (const [base, variants] of [['surname','surname_variants'], ['given_name','given_name_variants']] as const) {
    const before = names([saved[base], ...names(saved[variants])]);
    const known = new Set(before.map(s => script(key(s))));
    const added = names([incoming[base], ...names(incoming[variants])]).filter(s => !known.has(script(key(s))));
    if (!saved[base] && incoming[base] && (!before.length || before.includes(incoming[base]))) patch[base] = incoming[base];
    const extra = added.filter(s => s !== patch[base]);
    if (extra.length) patch[variants] = names([...names(saved[variants]), ...extra]);
  }
  return patch;
}

/** undefined means not present, null means do not write. Never resolve a tie
 * by roster order. A complete name wins over a given-name-only candidate. */
export function registrationMatch(person: CharacterInput, rows: CharacterRecord[]): CharacterRecord | null | undefined {
  const incoming = identity(person);
  const complete: CharacterRecord[] = [], partial: CharacterRecord[] = [];
  let uncertain = false;
  for (const row of rows) {
    if (row.disabled) continue;
    const saved = identity(row);
    const match = compare(incoming, saved);
    if (match === 'complete') complete.push(row);
    else if (match === 'partial') partial.push(row);
    else if (match === 'conflict') uncertain = true;
    else if (saved.display === incoming.display && (!saved.surnames.length || !incoming.surnames.length)) uncertain = true;
  }
  if (complete.length) return complete.length === 1 && (incoming.surnames.length || !partial.length) ? complete[0] : null;
  if (uncertain || partial.length > 1) return null;
  return partial[0];
}

/** One write switches exact namesakes without transferring their data.
 * Global additions yield to the saved persona. A new local draft wins. */
export function selectPersona(
  others: CharacterRecord[], saved: CharacterRecord, previous: CharacterRecord | undefined,
  explicitEnable: boolean, restoring: boolean, global: boolean,
): CharacterRecord[] {
  if (saved.disabled) return [...others, saved];
  const incoming = identity(saved);
  const prior = previous && identity(previous);
  const explicit = explicitEnable && previous?.disabled;
  let disableNew = false;
  const next = others.map(other => {
    const peer = identity(other);
    if (compare(incoming, peer) !== 'complete') return other;
    if (explicit || (!global && !restoring)) return other.disabled ? other : { ...other, disabled: true };
    if (!other.disabled || (!restoring && (!prior || compare(prior, peer) !== 'complete'))) disableNew = true;
    return other;
  });
  return [...next, disableNew ? { ...saved, disabled: true } : saved];
}
