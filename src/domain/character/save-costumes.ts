import type { CharacterCostume, CharacterRecord } from '../../core/types';
import { cleanText, splitTagTokens } from '../../core/util/text';
import type { CharacterInput } from './identity';
import { WARDROBE_FIELDS, remapCostumeLinks, ensureCostumes, normalizeCostume, resolveCostumeFields, costumeCatalog, dedupeIdenticalCostumeTags, resolveCostumeIndex, unsavedCostumes } from './costume';

export function costumeOwnerName(row: CharacterInput): string {
  const name = cleanText(row.name, 160);
  const surname = cleanText(row.surname, 80).split(/[,/\n]/)[0]!.trim();
  const given = cleanText(row.given_name, 80).split(/[,/\n]/)[0]!.trim();
  if (surname && given && (!name || name === given)) {
    return /^[가-힣]+$/.test(surname + given) ? surname + given : `${given} ${surname}`;
  }
  return name || [surname, given].filter(Boolean).join(' ');
}

/** Owner text is added by code, so even a legacy default has a usable description. */
export function describeCharacterCostumes(row: CharacterInput, onlyMissing = false, previousOwner = ''): CharacterCostume[] {
  const owner = costumeOwnerName(row);
  return ensureCostumes(row as Partial<CharacterRecord>).costumes.map((costume, index) => {
    let note = cleanText(costume.note, 200);
    // Manual creation first persists "New Character"; its generated label must
    // follow the completed name without changing any user-authored description.
    if (index === 0 && previousOwner && previousOwner !== owner && note === `${previousOwner} · 기본 외형·의상`) note = '';
    if (!owner || (onlyMissing && note) || note.startsWith(`${owner} · `)) return costume;
    const detail = note || (costume.name === 'default' ? '기본 외형·의상' : costume.name);
    return { ...costume, note: cleanText(`${owner} · ${detail}`, 200) };
  });
}

/** Compare resolved looks, but never rewrite, reorder or deduplicate the saved prefix. */
export function appendGeneratedCostumes(live: CharacterRecord, incoming: CharacterCostume[]): CharacterCostume[] | null {
  const { costumes, active_costume } = costumeCatalog(live);
  const fresh = unsavedCostumes(costumes, incoming).filter(c =>
    resolveCostumeIndex(costumes, c.name) < 0 && (!c.work_tag || !costumes.some(old => old.work_tag === c.work_tag)));
  if (!fresh.length) return null;
  const unique = dedupeIdenticalCostumeTags([...costumes, ...fresh], active_costume, costumes.length).costumes;
  if (unique.length === costumes.length) return null;
  const additions = describeCharacterCostumes({ ...live, costumes: unique }, true).slice(costumes.length);
  return [...(live.costumes?.length ? live.costumes : costumes), ...additions];
}

/**
 * What a costume is, for telling two apart: its description, without this
 * character's own name in front (「래그 · 기본 외형·의상」 is 「기본 외형·의상」 for 래그).
 * Another owner's name stays, so 「붉은래그 · 기본 외형·의상」 is a different form. A
 * costume with no description has no key and is never merged.
 */
export function costumeDescriptionKey(costume: Pick<CharacterCostume, 'name' | 'note'>, owner: string): string {
  let note = cleanText(costume.note, 200);
  if (owner && note.startsWith(`${owner} · `)) note = note.slice(owner.length + 3);
  if (!note && costume.name === 'default') note = '기본 외형·의상';
  return note.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}
/**
 * Costumes that say the same thing become one: the first (lowest index, so the
 * default never moves) stays, the later ones go, and the active costume follows
 * to the one it became.
 */
export function collapseSameCostumes(costumes: readonly CharacterCostume[], owner: string, active = 0): { costumes: CharacterCostume[]; active_costume: number } {
  const kept: CharacterCostume[] = [], seen = new Map<string, number>(), moved: number[] = [];
  costumes.forEach((costume, index) => {
    const key = costumeDescriptionKey(costume, owner), hit = key ? seen.get(key) : undefined;
    if (hit != null) { moved[index] = hit; return; }
    if (key) seen.set(key, kept.length);
    moved[index] = kept.length; kept.push(costume);
  });
  return { costumes: kept.length === costumes.length ? kept : remapCostumeLinks(costumes, kept, moved), active_costume: moved[active] ?? 0 };
}

const lookKey = (costume: CharacterCostume): string => [...WARDROBE_FIELDS.map(field =>
  splitTagTokens(costume[field]).map(tag => tag.toLowerCase()).sort().join('\0'),
), costume.gender || ''].join('\n');

/** Resolve donor inheritance before appending; [base] must never change owners. */
export function appendDuplicateCostumes(survivor: CharacterInput, donors: CharacterInput[]): CharacterCostume[] {
  const out = describeCharacterCostumes(survivor, true);
  for (const donor of donors) {
    const catalog = describeCharacterCostumes(donor);
    for (const costume of catalog) {
      const next = normalizeCostume({ ...costume, ...resolveCostumeFields(costume, catalog) }, out.length);
      if (!next) continue;
      // Already there: the same looks, or the same description (another merge of the same person
      // once made Lag_default, Lag_default_2… each time their tags differed a little).
      const key = costumeDescriptionKey(next, costumeOwnerName(survivor));
      if (out.some(existing => (key && costumeDescriptionKey(existing, costumeOwnerName(survivor)) === key)
        || (lookKey({ ...existing, ...resolveCostumeFields(existing, out) }) === lookKey(next) && existing.note === next.note))) continue;
      const stem = normalizeCostume({ ...next, name: `${costumeOwnerName(donor)}_${costume.name}` }, out.length)!.name;
      next.name = stem;
      let suffix = 2;
      const names = new Set(out.map(item => item.name.toLowerCase()));
      while (names.has(next.name.toLowerCase())) next.name = `${stem.slice(0, 70)}_${suffix++}`;
      out.push(next);
    }
  }
  return out;
}
