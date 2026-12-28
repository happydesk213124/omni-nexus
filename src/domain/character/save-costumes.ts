import type { CharacterCostume, CharacterRecord } from '../../core/types';
import { cleanText } from '../../core/util/text';
import type { CharacterInput } from './identity';
import { ensureCostumes } from './costume';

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
