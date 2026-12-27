import { gunzipSync,strFromU8 } from 'fflate/browser';
import { base64ToBytes } from '../../core/util/bytes';
import pack from './work-slots.json';
import { classify,type Person,type Slot } from './works';

let lookup:Map<string,Slot>|undefined;
function slots(){
  if(!lookup){
    if(!pack.license.includes('StoryAura'))throw Error('분류표 출처를 확인하세요.');
    const raw=JSON.parse(strFromU8(gunzipSync(base64ToBytes(pack.slots)))) as Record<string,Slot>;
    lookup=new Map(Object.entries(raw));
  }
  return lookup;
}
export const identityKeys=['hair_color','hair_style','eye_color'] as const;
const looks=['appearance','face','upper_body','lower_body','breast_size',...identityKeys];
const clothes=['attire','bottoms','shoes'];
export function missingFields(data:Record<string,string>){
  return [!looks.some(k=>data[k])?'외형':'',!clothes.some(k=>data[k])?'의상':''].filter(Boolean).join(' · ');
}
export function storedLooks(p:Person,uw:boolean){
  return classify(p,slots(),uw);
}
const transient=/\b(?:holding|looking|focus|background|smile|blush|open mouth|closed mouth|close-up|from above|from below|motion blur|sitting|standing|lying|weapon|solo|cosplay|undressing|partially|torn|wet|lifted|pull|removed|unbuttoned|wind lift|closed eyes)\b/;
const attire=new Set(['attire','bottoms','shoes','hands','accessories','underwear_top','underwear_bottom']);
// Wardrobe tags must co-occur in one post. Pick the outfit with the most support, not a union of variants.
export function commonPostLooks(p:Person,posts:readonly string[][],uw:boolean){
  const table=slots(),freq=new Map<string,number>();
  const sets=posts.slice(0,30).map(tags=>{
    const known=new Set<string>();
    for(const t of tags){
      const cat=table.get(t);
      if(!cat||cat==='omit'||(transient.test(t)&&t!=='bow (weapon)')||known.has(t))continue;
      known.add(t);freq.set(t,(freq.get(t)||0)+1);
    }
    return known;
  });
  const score=(set:Set<string>)=>{
    let total=0;
    for(const t of set)if(attire.has(table.get(t)!))total+=(freq.get(t)!/sets.length)**2;
    return total;
  };
  const best=sets.sort((a,b)=>score(b)-score(a))[0];
  const body:string[]=[],outfit:string[]=[];
  const used=new Set<string>();
  for(const [tag,n] of [...freq].sort((a,b)=>b[1]-a[1])){
    const slot=table.get(tag)!;
    if(n<Math.ceil(sets.length*.3))continue;
    if(attire.has(slot)){
      if(best.has(tag))outfit.push(tag);
    }else{
      if((slot==='hair_color'||slot==='eye_color')&&used.has(slot))continue;
      body.push(tag);used.add(slot);
    }
  }
  const specific=(tags:string[])=>tags.filter(t=>!tags.some(x=>x.endsWith(' '+t))).join(', ');
  return classify([p[0],p[1],p[2],specific(body),specific(outfit),p[5]],table,uw);
}
export function fillFromPosts(p:Person,base:Record<string,string>,posts:readonly string[][],uw:boolean){
  const extra=commonPostLooks(p,posts,uw);
  const dressed=clothes.some(k=>base[k]);
  for(const [key,value] of Object.entries(extra)){
    if(!value||(dressed&&attire.has(key)))continue;
    if(!base[key])base[key]=value;
    else if(key==='appearance'||key==='accessories')base[key]=[...new Set((base[key]+', '+value).split(', '))].join(', ');
  }
  return base;
}
