import { aliases, classify, tagsOf, titleOf, type Person, type Slot } from '../domain/character/works';
import { loadTtsData } from '../storage/tts-store';
import { worksReady } from '../storage/works';
import { psGet, psSet } from '../storage/device-store';
import { readCharacterMainNote } from './character-note';
import { getSessionAuthorNote } from './session-author-note';
import { originalPerson } from './work-search';
import { jevSlots } from '../providers/works';
import { dbg } from '../core/debug';

export async function originalWorks(session:string,bot:string):Promise<string[]>{
  const [chat,card]=await Promise.all([session?getSessionAuthorNote(session).catch(()=>null):null,bot?readCharacterMainNote(bot).catch(()=>null):null]);
  return [...new Set([...((chat as {original_works?:string[]})?.original_works||[]),...(card?.original_works||[])])];
}
export const useAutoWorks=async():Promise<boolean>=>await psGet('omni.works.auto')===true;
export const setAutoWorks=(on:boolean)=>psSet('omni.works.auto',on);

export async function workLooks(people:Person[],underwear:boolean,signal?:AbortSignal){
  const tags=[...new Set(people.flatMap(p=>tagsOf(p[4])))];
  const choices=new Map<string,Slot>();
  if(tags.length){
    try{
      const {jev}=(await loadTtsData()).settings;
      if(jev.key.trim())for(let i=0;i<tags.length;i+=40){
        signal?.throwIfAborted();
        const map=await jevSlots(jev,tags.slice(i,i+40),signal);
        for(const [k,v] of map)choices.set(k,v);
      }
    }catch{signal?.throwIfAborted();dbg('works.jev.fallback',{message:'Using local tag categories'},'warn');}
  }
  const looks=people.map(p=>classify(p,choices,underwear));
  return {looks,local:choices.size<tags.length};
}
export function personFields(p:Person){
  const name=titleOf(p);
  return {name,original:p[0].replaceAll('_',' '),aliases:[...new Set([name,p[0].replace(/_\([^()]+\)$/,'').replaceAll('_',' '),...aliases(p).filter(s=>s.length<60).slice(0,6)])]};
}
export async function enrichNewCast(records:Record<string,unknown>[],session:string,bot:string,underwear:boolean){
  if(!records.length||!await worksReady()||!await useAutoWorks())return;
  const works=await originalWorks(session,bot);
  const found=new Map<Record<string,unknown>,Person>();
  for(const row of records){
    const tag=String(row.original||row.original_tag||row.copyright||'').trim();
    if(!tag||tag.length>200)continue;
    const person=await originalPerson(tag,String(row.name),works);
    if(person)found.set(row,person);
  }
  if(!found.size)return;
  const {looks}=await workLooks([...found.values()],underwear);
  let i=0;
  for(const [row,p] of found){
    const fields=looks[i++];
    // Keep what the story explicitly wears. A full alternative outfit must not
    // acquire pieces of a different costume from a popularity-based tag list.
    const dressed=!!(row.attire||row.bottoms||(Array.isArray(row.costumes)&&row.costumes.length));
    const identity=personFields(p);
    row.original=identity.original;
    row.aliases=[...new Set([...(Array.isArray(row.aliases)?row.aliases:typeof row.aliases==='string'?row.aliases.split(','):[]),identity.name])];
    for(const [key,value] of Object.entries(fields)){
      if(dressed&&['attire','bottoms','shoes','hands','accessories','underwear_top','underwear_bottom'].includes(key))continue;
      if(!String(row[key]??'').trim())row[key]=value;
    }
  }
}
