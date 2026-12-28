import { aliases, slug, titleOf, type Person } from '../domain/character/works';
import type { CharacterCostume } from '../core/types';
import { costumeKey } from '../domain/character/costume';
import { linkWorkOutfit, matchWorkOutfit } from '../domain/character/work-outfit-match';
import { storedLooks,identityKeys,missingFields,fillFromPosts } from '../domain/character/work-fields';
import { psGet, psSet } from '../storage/device-store';
import { readCharacterMainNote } from './character-note';
import { getSessionAuthorNote } from './session-author-note';
import { originalPerson, originalWardrobe } from './work-search';
import { workPosts } from '../providers/works';
import { dbg } from '../core/debug';

export async function originalWorks(session:string,bot:string):Promise<string[]>{
  const [chat,card]=await Promise.all([session?getSessionAuthorNote(session).catch(()=>null):null,bot?readCharacterMainNote(bot).catch(()=>null):null]);
  return [...new Set([...((chat as {original_works?:string[]})?.original_works||[]),...(card?.original_works||[])])];
}
export const useAutoWorks=async()=>await psGet('omni.works.auto')!==false;
export const setAutoWorks=(on:boolean)=>psSet('omni.works.auto',on);
export const useAutoPosts=async()=>await psGet('omni.works.posts')===true;
export const setAutoPosts=(on:boolean)=>psSet('omni.works.posts',on);

/** Lazy and scoped to one roster merge, including the inline cast and later shot fallback. */
export function autoOutfits(session:string,bot:string,uw:boolean){
  let scope:Promise<string[]>|undefined;
  const cache=new Map<string,Person[]>();
  return async (original:string|undefined,saved:CharacterCostume[],incoming:CharacterCostume[])=>{
    if(!original||!incoming.length)return incoming;
    const tag=slug(original.replace(/^[\d.]+::|::$/g,'').replace(/\\([()])/g,'$1'));
    const existing=new Map(saved.map(c=>[costumeKey(c.name),c]));
    // A second design can share the same source tag. Compare designs after
    // linking, preserving the concrete garments the model provided.
    const keep=incoming.map(c=>{
      const tag=existing.get(costumeKey(c.name))?.work_tag;
      return tag && !c.work_tag ? {...c,work_tag:tag} : c;
    });
    const fresh=keep.filter(c=>!existing.has(costumeKey(c.name))&&costumeKey(c.name)!=='default');
    if(!tag||!fresh.length)return keep;
    try{
      scope??=useAutoWorks().then(on=>on?originalWorks(session,bot):[]);
      const works=await scope;
      if(!works.length)return keep;
      let choices=cache.get(tag);
      if(!choices){
        choices=await originalWardrobe(tag,works);
        cache.set(tag,choices);
      }
      if(!choices.length)return keep;
      const used=new Set(saved.map(c=>c.work_tag));
      return keep.flatMap(row=>{
        if(existing.has(costumeKey(row.name)))return [row];
        const p=matchWorkOutfit(row,choices,uw);
        if(!p)return [row];
        if(used.has(p[0]))return [{...row,work_tag:p[0]}];
        used.add(p[0]);
        return [linkWorkOutfit(row,p,uw)];
      });
    }catch{
      cache.set(tag,[]);
      dbg('works.wardrobe.skip',{message:'Original wardrobe unavailable'},'warn');
      return keep;
    }
  };
}
export function personFields(p:Person){
  const name=titleOf(p);
  return {name,original:p[0].replaceAll('_',' '),aliases:[...new Set([name,p[0].replace(/_\([^()]+\)$/,'').replaceAll('_',' '),...aliases(p).filter(s=>s.length<60)])]};
}
type Entry=Record<string,unknown>;
const wardrobe=new Set(['attire','bottoms','shoes','hands','accessories','underwear_top','underwear_bottom']);
function cleanIdentity(row:Entry,base?:Record<string,string>){
  for(const key of identityKeys){
    if(base)row[key]=base[key]||'';
    else delete row[key];
  }
  // A generated record can repeat a guessed colour inside a free-form appearance field.
  for(const key of ['appearance','face'])if(typeof row[key]==='string'){
    row[key]=row[key].split(',').filter(t=>!/\b(?:hair|eyes|bangs|ponytail|twintails|braids?|bob cut|ahoge)\b/i.test(t)).join(',');
  }
}
export async function enrichNewCast(records:Entry[],session:string,bot:string,underwear:boolean){
  if(!records.length||!await useAutoWorks())return;
  const works=await originalWorks(session,bot);
  if(!works.length)return;
  const online=await useAutoPosts();
  for(const row of records){
    const tag=String(row.original||row.original_tag||row.copyright||'').trim();
    const name=String(row.name||'').trim();
    if(!name||tag.length>200)continue;
    try{
      const p=await originalPerson(tag,name,works);
      if(!p){
        if(tag){row.original='';delete row.original_tag;delete row.copyright;}
        continue;
      }
      const fields=storedLooks(p,underwear);
      const identity=personFields(p);
      row.original=identity.original;
      row.aliases=[...new Set([...(Array.isArray(row.aliases)?row.aliases:typeof row.aliases==='string'?row.aliases.split(','):[]),identity.name])];
      const dressed=!!(row.attire||row.bottoms||row.shoes||(Array.isArray(row.costumes)&&row.costumes.length));
      if(online&&missingFields(fields).split(' · ').some(k=>k==='외형'||(k==='의상'&&!dressed))){
        const posts=await workPosts(p[0],new AbortController().signal).catch(()=>[]);
        fillFromPosts(p,fields,posts.map(r=>r.tags),underwear);
      }
      // Apply identity once, after the post lookup has filled any absent colours.
      cleanIdentity(row,fields);
      if(Array.isArray(row.costumes))for(const [index,c] of row.costumes.entries()){
        if(c&&typeof c==='object')cleanIdentity(c,index===0?fields:undefined);
      }
      for(const [key,value] of Object.entries(fields)){
        if(identityKeys.some(k=>k===key)||dressed&&wardrobe.has(key))continue;
        if(!String(row[key]??'').trim())row[key]=value;
      }
    }catch{
      // One offline reply can contain many new names. Do not retry a failed download per name.
      dbg('works.auto.skip',{message:'Original data unavailable'},'warn');
      break;
    }
  }
}
