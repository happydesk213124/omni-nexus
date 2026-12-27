import type { CharacterCostume } from '../../core/types';
import { costumeKey, COSTUME_LOOK_FIELDS, normalizeCostume } from './costume';
import { compact, matchScore, slug, type Person } from './works';

export type WorkGroup = {base:Person; variants:Person[]; preview:Person};

// A single suffix may identify the series itself. A costume needs a real parent in the same series.
export function variant(tag:string){
  const m=/^(.+?)_\(([^()]+)\)((?:_\([^()]+\))?)$/.exec(tag);
  return m ? {base:m[1]+m[3],name:m[2],series:m[3]} : undefined;
}
export function variantLabel(p:Person){
  return variant(p[0])?.name.replaceAll('_',' ') || p[0].replaceAll('_',' ');
}
export function outfitScore(p:Person,word:string,reverse?:string){
  const n=matchScore(p,word,reverse);
  if(n>=4||!p[0].includes('_('))return n;
  const q=compact(word);
  if(!q)return n;
  const full=compact(p[0]);
  return Math.max(n,full===q?5:full.startsWith(q)?3:0);
}
export function groupPeople(hits:Person[],pool:Iterable<Person>=hits){
  const all=new Map<string,Person>();
  for(const p of pool)all.set(p[0],p);
  for(const p of hits)all.set(p[0],p);
  const parents=new Map<string,Person>(),variants=new Map<string,Person[]>();
  for(const p of all.values()){
    const v=variant(p[0]);
    if(!p[1]||!v||(!v.series&&v.name===p[1]))continue;
    const base=all.get(v.base);
    if(!base||base[1]!==p[1])continue;
    parents.set(p[0],base);
    const list=variants.get(base[0])??[];
    list.push(p);variants.set(base[0],list);
  }
  const groups=new Map<string,WorkGroup>();
  for(const p of hits){
    const base=parents.get(p[0])??p;
    if(groups.has(base[0]))continue;
    const list=variants.get(base[0])??[];
    groups.set(base[0],{base,variants:list.sort((a,b)=>b[5]-a[5]),preview:p});
  }
  return groups;
}
export function hasOutfit(list:CharacterCostume[],p:Person){
  const name=costumeKey(variantLabel(p));
  return list.some(c=>c.work_tag?slug(c.work_tag)===p[0]:costumeKey(c.name)===name);
}
export function addOutfit(list:CharacterCostume[],p:Person,fields:Record<string,string>){
  if(hasOutfit(list,p))return false;
  const label=variantLabel(p);
  const c=normalizeCostume({shoes:'',hands:'',...fields,name:label.replaceAll(' ','_'),note:label,work_tag:p[0],
    image_hash:fields.example_hash},list.length)!;
  const name=c.name;
  for(let n=2;list.some(row=>costumeKey(row.name)===costumeKey(c.name));n++)c.name=name.slice(0,72)+'_'+n;
  for(const key of COSTUME_LOOK_FIELDS){
    if(key==='shoes'||key==='hands')continue;
    if(c[key]===list[0]?.[key]&&c[key])c[key]='[base]';
  }
  list.push(c);
  return true;
}
