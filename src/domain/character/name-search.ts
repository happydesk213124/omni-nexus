import type { CharacterRecord } from '../../core/types';

export type CharacterNames = Pick<CharacterRecord, 'name' | 'aliases' | 'surname' | 'surname_variants' | 'given_name' | 'given_name_variants'>;

export function characterNameSearch(query: string, exact = false): (row: CharacterNames) => boolean {
  const compact = query.toLowerCase().replace(/\s+/g, '');
  return row => {
    const surnames = [row.surname, ...(row.surname_variants || [])].filter(Boolean);
    const given = [row.given_name, ...(row.given_name_variants || [])].filter(Boolean);
    const names = [row.name, ...(row.aliases || []), ...surnames, ...given];
    const match = (name: string) => {
      const value = name.toLowerCase().replace(/\s+/g, '');
      return exact ? value === compact : value.includes(compact);
    };
    return names.some(name => name && match(name))
      || surnames.some(last => given.some(first => match(`${last}${first}`) || match(`${first}${last}`)));
  };
}
