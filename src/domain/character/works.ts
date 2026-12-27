import { settleBodyLooks } from './body-llm';

export type Work = [tag: string, labels: string, count: number, first: number, last: number];
export type Person = [tag: string, work: string, aliases: string, looks: string, outfit: string, posts: number];
export const slug = (s: string): string => s.trim().toLowerCase().replace(/\s+/g, '_');
export const compact = (s: string): string => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
export const terms = (s: string): string[] => [...new Set(s.split(/[,，、\n]/).map(slug).filter(Boolean))];
export function worksOf(raw: unknown): string[] {
  if(!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((v):v is string=>typeof v==='string' && v.length<=180 && !/[\x00-\x1f<>{},]/.test(v)).map(slug).filter(Boolean))].slice(0,500);
}
export function workFields(raw: unknown): { original_works?: string[] } {
  const tags=worksOf(raw);
  return tags.length?{original_works:tags}:{};
}
export function workInstruction(raw: unknown): string {
  const works=worksOf(raw);
  return works.length?'Series hints for new_characters only: '+works.slice(0,12).join(', ')+'. Keep story names. Use the exact Danbooru original for recognizable cast; leave original empty for incidental extras. For canon CHAR tags, omit unspecified hair color, hairstyle and eye color.':'';
}
export const aliases = (p: Person): string[] => p[2].split(/[,，]/).map(x=>x.trim()).filter(Boolean);
// Reverse only a two-part name. Series and outfit qualifiers stay attached in order.
export function reversedName(input:string):string {
  const m=/^([\p{L}\p{N}'-]+)_([\p{L}\p{N}'-]+)((?:_\([^()]+\))*)$/u.exec(slug(input));
  return m ? m[2]+'_'+m[1]+m[3] : '';
}
export const titleOf = (p: Person): string => aliases(p).find(x=>/^[가-힣][가-힣 ·]{0,29}$/.test(x)) || p[0].replace(/_\([^()]+\)$/,'').replaceAll('_',' ');
export function matchScore(p: Person,q: string,reverse=reversedName(q)): number {
  if(!q)return 1;
  if(slug(q)===p[0]) return 5;
  const target=compact(q);
  if(!target)return 0;
  const raw=[p[0].replace(/_\([^()]+\)$/,''),...aliases(p)];
  if(reverse&&(p[0]===reverse||raw.some(s=>slug(s)===reverse)))return 4;
  const names=raw.map(compact);
  return names.includes(target)?4:names.some(x=>x.startsWith(target))?3:names.some(x=>x.includes(target))?2:0;
}
export function nearestTitles(vector: number[], bytes: Int8Array, start: number, top: [number,number][]):void {
  for(let offset=0;offset<bytes.length;offset+=256){
    let score=0, len=0;
    for(let j=0;j<256;j++){const n=bytes[offset+j];score+=vector[j]*n;len+=n*n;}
    if(!len)continue;
    score/=Math.sqrt(len);
    if(top.length===8 && score<=top[7][0])continue;
    top.push([score,start+offset/256]);
    top.sort((a,b)=>b[0]-a[0]);
    if(top.length>8)top.pop();
  }
}

export const slots = ['attire','bottoms','shoes','hands','accessories','appearance','hair_color','hair_style','eye_color','face','upper_body','lower_body','underwear_top','underwear_bottom','omit'] as const;
export type Slot=typeof slots[number];
export function defaultSlot(tag:string, outfit:boolean):Slot {
  if(/^(?:\d+(?:girls?|boys?)|solo|multiple girls|looking at viewer|smile|blush|open mouth|closed eyes|standing|sitting)$/.test(tag))return 'omit';
  if(/\b(bra|brassiere)$/.test(tag))return 'underwear_top';
  if(/\b(briefs|panties|boxers|underpants)$/.test(tag))return 'underwear_bottom';
  if(/\b(boots?|shoes?|heels|sandals|sneakers|socks|loafers)$/.test(tag))return 'shoes';
  if(/\b(gloves?|rings?|mittens?)$/.test(tag))return 'hands';
  if(/\b(skirt|pants|trousers|shorts|jeans|thighhighs|legwear|leggings|pantyhose|stockings|tights|hakama|belt)$/.test(tag))return 'bottoms';
  if(/\b(shirt|jacket|uniform|dress|serafuku|sleeves|swimsuit|sweater|blouse|coat|hoodie|armor|suit|cape|collar|vest|kimono)$/.test(tag))return 'attire';
  if(/\b(ornament|ribbon|necklace|choker|hairband|headband|bow|hat|glasses|earrings?|hairclip|bag|tie|scarf|cap|headphones)$/.test(tag))return 'accessories';
  if(/^(?:black|brown|green|white|grey|gray|silver|red|blue|purple|pink|orange|yellow|aqua|blonde|multicolored|two-tone|colored inner|gradient|light \w+|dark \w+) hair$/.test(tag))return 'hair_color';
  if(/\b(hair|bangs|twintails|braid|ponytail|ahoge|hair bun)\b/.test(tag))return 'hair_style';
  if(/ eyes$/.test(tag))return 'eye_color';
  if(/\b(breasts|skin|ears|tail|halo|wings|thighs|navel|cleavage|collarbone)\b/.test(tag))return 'appearance';
  return outfit?'accessories':'appearance';
}
export const tagsOf=(s:string):string[]=>[...new Set(s.split(',').map(x=>x.trim().replaceAll('_',' ')).filter(Boolean))];
export function classify(p: Person, choices: ReadonlyMap<string,Slot>, underwear:boolean):Record<string,string> {
  const data:Record<string,string>={};
  const put=(slot:string,t:string)=>{data[slot]=[data[slot],t].filter(Boolean).join(', ');};
  const clothes=new Set(tagsOf(p[4]));
  for(const t of new Set([...tagsOf(p[3]),...clothes])){
    const fallback=defaultSlot(t,clothes.has(t));
    if(fallback==='omit')continue;
    const cat=choices.get(t)??fallback;
    if(cat==='omit')continue;
    const dest=!underwear&&cat==='underwear_top'?'attire':!underwear&&cat==='underwear_bottom'?'bottoms':cat;
    put(dest,t);
    if((dest==='bottoms'||dest==='shoes')&&/\b(pantyhose|stockings|tights|thighhighs)$/.test(t))put(dest==='bottoms'?'shoes':'bottoms',t);
  }
  if(/\b1girl\b/.test(p[3]))data.gender='girl';
  else if(/\b1boy\b/.test(p[3]))data.gender='boy';
  return settleBodyLooks(data);
}
