import type { CharacterCostume } from '../../core/types.ts';
import { cleanText, joinTags, splitTagTokens } from '../../core/util/text.ts';
import { BODY_LOOK_FIELDS } from './body-fields.ts';

export const COSTUME_LOOK_FIELDS = ['appearance', 'hair_color', 'hair_style', 'eye_color', 'height', 'age', 'penis_size', ...BODY_LOOK_FIELDS] as const;
export const COSTUME_FIELDS = [...COSTUME_LOOK_FIELDS, 'attire', 'bottoms', 'accessories'] as const;
// Optional overrides stay out of the public costume catalog and legacy form fields.
export const UNDERWEAR_FIELDS = ['underwear_top', 'underwear_bottom'] as const;
export const WARDROBE_FIELDS = [...COSTUME_FIELDS, ...UNDERWEAR_FIELDS] as const;
export type CostumeField = typeof COSTUME_FIELDS[number];
/** A costume name as it is compared: no case, spaces, underscores, dots or dashes (also how a cue names one). */
export const costumeKey = (value: unknown): string =>
  cleanText(value, 120).normalize('NFKC').toLocaleLowerCase().replace(/[\s_.·•･-]+/g, '');

/** A model may call the same named outfit "Halloween outfit" or "할로윈 의상". */
export function outfitKey(value:unknown):string {
  const key=costumeKey(value).replace(/(?:costume|outfit|코스튬|의상)$/,'');
  const ordinal=/^(\d+)(?:st|nd|rd|th|번째|차)$/.exec(key);
  if(ordinal)return '#'+ordinal[1];
  if(key==='첫'||key==='첫번째')return '#1';
  if(key==='할로윈'||key==='핼러윈')return 'halloween';
  return key;
}

type Field = typeof WARDROBE_FIELDS[number];
type Row = Partial<CharacterCostume>;
type Catalog = readonly Row[];

// Only a whole token links. Unknown words in brackets are also valid NovelAI emphasis.
function link(token: string, rows: Catalog): number | undefined {
  if (token === '[base]') return 0;
  const id = /^\[([^\[\]]+)\]$/.exec(token)?.[1];
  if (!id) return;
  if (/^\d+$/.test(id)) return Number(id);
  const name = costumeKey(id);
  const i = name ? rows.findIndex(row => costumeKey(row.name) === name) : -1;
  return i < 0 ? undefined : i;
}

const rawField = (row: Row, field: Field, rows: Catalog) =>
  row[field] ?? (field === 'underwear_top' || field === 'underwear_bottom' ? rows[0]?.[field] : '');

export function costumeFieldInfo(rows: Catalog, index: number, field: Field, value: unknown = rawField(rows[index] || {}, field, rows)) {
  const sources = new Set<number>(), active = new Set([index]), memo = new Map<number, string>();
  let warning = '';
  function expand(raw: unknown, first: boolean): string {
    const text = cleanText(raw, 4000);
    if (!text.includes('[')) return text;
    let linked = false;
    const tags = splitTagTokens(text).map(token => {
      const i = link(token, rows);
      if (i === undefined) return token;
      linked = true;
      if (first) sources.add(i);
      if (!rows[i]) { warning = '없는 코스튬 번호예요'; return ''; }
      if (active.has(i)) { warning = '같은 칸을 다시 참조해요'; return ''; }
      if (active.size > 128) { warning = '참조가 너무 길어요'; return ''; }
      if (!memo.has(i)) {
        active.add(i);
        memo.set(i, expand(rawField(rows[i]!, field, rows), false));
        active.delete(i);
      }
      return memo.get(i)!;
    });
    return linked ? joinTags(...tags).slice(0, 4000) : text;
  }
  const text = expand(value, true);
  return { text, sources: [...sources], warning };
}

export function resolveCostumeFields(row: CharacterCostume, source: CharacterCostume[] | Row) {
  const rows = Array.isArray(source) ? source : [source];
  const i = rows.indexOf(row);
  const out = {} as Record<CostumeField, string> & Pick<CharacterCostume, typeof UNDERWEAR_FIELDS[number]>;
  for (const field of WARDROBE_FIELDS) {
    const value = rawField(row, field, rows);
    if (value != null) out[field] = String(value).includes('[') ? costumeFieldInfo(rows, i, field, value).text : cleanText(value, 4000);
    else if (field !== 'underwear_top' && field !== 'underwear_bottom') out[field] = '';
  }
  return out;
}

// A number belongs to the old list. Freeze only the value of a removed source.
export function remapCostumeLinks<T extends Row>(before: readonly T[], after: T[], moved: readonly (number | undefined)[]): T[] {
  return after.map(row => {
    let copy = row;
    for (const field of WARDROBE_FIELDS) {
      const value = row[field];
      if (typeof value !== 'string' || !value.includes('[')) continue;
      let changed = false;
      const tags = splitTagTokens(value).map(token => {
        const i = link(token, before);
        if (i === undefined || !before[i] || token === '[base]') return token;
        const pos = moved[i];
        if (pos === undefined || !after[pos]) {
          changed = true;
          return costumeFieldInfo(before, i, field).text;
        }
        const name = after[pos]!.name;
        if (pos === i && name === before[i]!.name) return token;
        changed = true;
        return /^\[\d+\]$/.test(token) || !name || name === 'base' || /^\d+$/.test(name) ? '[' + pos + ']' : '[' + name + ']';
      });
      if (changed) copy = { ...copy, [field]: tags.filter(Boolean).join(', ') };
    }
    return copy;
  });
}
