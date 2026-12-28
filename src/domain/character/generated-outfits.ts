import type { CharacterCostume, CharacterRecord } from '../../core/types';
import { cleanText, splitTagTokens } from '../../core/util/text';
import {
  costumeCatalog, costumeKey, costumeWearKey, isCatalogPick, normalizeCostume,
  resolveCostumeFields, resolveCostumeIndex,
} from './costume';
import { costumeOwnerName } from './save-costumes';
import { isClothingTag } from './tags';

export interface OutfitChoice { name: string; from: string; to: string; fallback?: boolean }

const norm = (s: unknown) => cleanText(s, 4000).toLowerCase().replaceAll('_',' ').trim();
const clothing = ['attire','bottoms','shoes','hands','accessories','underwear_top','underwear_bottom'] as const;
const tokens = (s: unknown) => splitTagTokens(s).map(norm).filter(Boolean);

/** More detail about an existing garment, or a temporary layer, isn't a new set. */
function distinctDesign(row: CharacterCostume, old: CharacterCostume, source: CharacterCostume) {
  if (row.work_tag && row.work_tag !== old.work_tag) return true;
  if (row.gender && old.gender && row.gender !== old.gender) return true;
  const changed = clothing.filter(k => {
    if (/\[[^\]]+\]/.test(source[k] || '')) return false;
    const a = tokens(row[k]), b = tokens(old[k]);
    return a.some(t => !b.includes(t)) && (!b.length || b.some(t => !a.includes(t)));
  });
  if (!row.note && old.attire && !row.attire && changed.length===1 && changed[0]==='bottoms') {
    const previous = tokens(old.bottoms).map(t=>t.split(' ').at(-1));
    if (tokens(row.bottoms).every(t=>previous.includes(t.split(' ').at(-1)))) return false;
  }
  return changed.length >= 2 || changed.some(k => tokens(row[k]).some(t => isClothingTag(t)
    && !tokens(old[k]).some(prev=>t.endsWith(' '+prev))))
    || (changed.length > 0 && !!row.note && norm(row.note) !== norm(old.note));
}

/** A lone hairstyle, expression or eye-color guess must not generate a namesake. */
export function distinctPerson(saved: CharacterRecord, next: Partial<CharacterRecord>): boolean {
  const old = costumeCatalog(saved).costumes[0]!;
  const differs = (a: unknown, b: unknown) => !!norm(a) && !!norm(b) && norm(a) !== norm(b);
  const hair = (row: Partial<CharacterRecord>) => row.hair_color || tokens(row.appearance).find(t=>/ hair$|^bald$/.test(t));
  const hairChanged = differs(old.hair_color || hair(saved), hair(next));
  const eyesChanged = differs(old.eye_color || saved.eye_color, next.eye_color);
  const other = differs(saved.gender,next.gender) || differs(old.face || saved.face,next.face);
  const outfitChanged = differs(old.attire,next.attire) || differs(old.bottoms,next.bottoms);
  return (hairChanged && (eyesChanged || other || outfitChanged)) || (other && (eyesChanged || outfitChanged));
}

/** Resolve links while the incoming person's own default is still slot zero. */
export function namesakeOutfits(person: Partial<CharacterRecord>, outfits: CharacterCostume[]): CharacterCostume[] {
  const first = outfits.find(c => costumeKey(c.name)==='default');
  const base = normalizeCostume({...person, name:'default', note:'', ...first})!;
  const list = [base,...outfits.filter(c=>c!==first)];
  return list.map(c=>({...c,...resolveCostumeFields(c,list)}));
}

function uniqueName(name: string, list: CharacterCostume[]) {
  const used = new Set(list.map(row=>costumeKey(row.name)));
  let id = name.slice(0,80);
  for (let n=2;used.has(costumeKey(id));n++) {
    const suffix = '_'+n;
    id = name.slice(0,80-suffix.length)+suffix;
  }
  return id;
}

/** The initial import merges the person's default fields. Don't let that merge two named designs. */
export function initialOutfits(rows: CharacterCostume[]) {
  const out: CharacterCostume[] = [];
  for (const row of rows) {
    const id = costumeKey(row.name);
    if (id === 'default' || !out.some(c => costumeKey(c.name) === id)) out.push(row);
    else if (!isCatalogPick(row) && !out.some(c => costumeWearKey(c) === costumeWearKey(row))) {
      out.push({...row, name:uniqueName(row.name, [...rows,...out])});
    }
  }
  return out;
}

/** Keep existing rows in their original order. Only new designs compete for a name. */
export function appendGeneratedCostumes(live: CharacterRecord, incoming: CharacterCostume[], choices: OutfitChoice[], donor?: string) {
  const {costumes:list} = costumeCatalog(live);
  const count = list.length;
  const resolved = (c: CharacterCostume) => ({...c,...resolveCostumeFields(c,list)});
  const known = new Map<string,CharacterCostume>();
  for (const c of list) {
    const key = costumeWearKey(resolved(c));
    if (!known.has(key)) known.set(key,c);
  }
  const owner = costumeOwnerName(live);
  for (const c of incoming) {
    const from = c.name;
    const isBase = costumeKey(from)==='default';
    if (!donor && (isBase || /^\d+$/.test(from))) continue;
    const saved = list[resolveCostumeIndex(list,from)];
    const variant = resolved(c);
    const key = costumeWearKey(variant);
    const original = c.work_tag && list.find(x=>x.work_tag===c.work_tag);
    let pick = saved && !donor && (saved===list[0] || isCatalogPick(c) || !distinctDesign(variant,resolved(saved),c))
      ? saved : known.get(key);
    if (!pick && original && !donor && !distinctDesign(variant,resolved(original),c)) pick = original;
    if (!pick) {
      const stem = donor ? normalizeCostume({name:donor+'_'+from},list.length)!.name : from;
      const name = uniqueName(stem,list);
      const note = c.note || name;
      pick = {...c,name,note:note.startsWith(owner+' · ') ? note : cleanText(owner+' · '+note,200)};
      list.push(pick);
      known.set(key,pick);
    }
    choices.push({name:live.name,from,to:pick.name,...(donor && isBase ? {fallback:true} : {})});
  }
  if (list.length===count) return null;
  return [...(live.costumes?.length ? live.costumes : list.slice(0,count)),...list.slice(count)];
}

/** Scope synthetic names to the reply that introduced them. Numbered picks stay explicit. */
export function applyOutfitChoices(chars: readonly {name?:unknown;costume?:unknown}[], choices: readonly OutfitChoice[]) {
  if (!choices.length) return;
  for (const ch of chars) {
    const raw = ch.costume;
    if (raw != null && typeof raw !== 'string') continue;
    const from = (raw || '').trim();
    if (/^\d+$|\[\d+\]$/.test(from)) continue;
    for (let i=choices.length-1;i>=0;i--) {
      const pick=choices[i]!;
      if (norm(pick.name) !== norm(ch.name)) continue;
      if (from ? costumeKey(from)===costumeKey(pick.from) : pick.fallback) {
        ch.costume=pick.to;
        break;
      }
    }
  }
}
