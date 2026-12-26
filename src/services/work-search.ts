import { compact, slug, matchScore, nearestTitles, terms, type Person, type Work } from '../domain/character/works';
import { vectorBlock, workIndex, workPeople, likelyShards } from '../storage/works';
import { voyageQueries } from '../providers/works';
import { loadSoundData } from '../storage/sound-store';

function score(w:Work,q:string){
  if(q===w[0])return 4;
  const names=[w[0],...w[1].split('|')].map(compact);
  const t=compact(q);
  return !t?0:names.includes(t)?3:names.some(s=>s.startsWith(t))?2:names.some(s=>s.includes(t))?1:0;
}
const tick=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
export async function searchWorks(text:string,signal:AbortSignal):Promise<{rows:Work[];notice:string}>{
  const index=await workIndex();
  const words=terms(text);
  if(words.length>32)throw Error('검색은 한 번에 32개까지 할 수 있어요.');
  if(!words.length)return {rows:index.filter(w=>w[0]).sort((a,b)=>b[2]-a[2]).slice(0,60),notice:''};
  const hits=new Set<Work>(),unknown:string[]=[];
  for(const word of words){
    signal.throwIfAborted();
    const list=index.map(w=>({w,n:w[0]?score(w,word):0})).filter(r=>r.n).sort((a,b)=>b.n-a.n||b.w[2]-a.w[2]);
    if((list[0]?.n||0)<3)unknown.push(word);
    list.slice(0,(list[0]?.n||0)>=3?1:6).forEach(({w})=>hits.add(w));
    await tick();
  }
  let notice='';
  if(unknown.length){
    const {embed}= (await loadSoundData()).settings;
    if(embed.provider==='voyage'&&embed.key.trim()){
      try{
        const vectors=await voyageQueries(embed.key,embed.model,unknown,signal);
        const best=vectors.map((): [number,number][]=>[]);
        for(let i=0;i<13;i++){
          signal.throwIfAborted();
          const bytes=await vectorBlock(i);
          vectors.forEach((v,j)=>nearestTitles(v,bytes,i*2048,best[j]));
          await tick();
        }
        for(const list of best)for(const [,i] of list)if(index[i]?.[0])hits.add(index[i]);
        notice='비슷한 작품까지 포함했어요. 작품명을 확인하세요.';
      }catch{signal.throwIfAborted();notice='임베딩 검색 실패 · Voyage 키와 연결을 확인하세요.';}
    }else notice='비슷한 작품도 찾으려면 API 연결에서 Voyage 임베딩 키를 설정하세요.';
  }
  return {rows:[...hits],notice};
}
export function filterWorks(index:Work[],labels:string[]):Work[]{
  const want=new Set(labels.map(compact).filter(Boolean));
  return index.filter(w=>want.has(compact(w[0]))||w[1].split('|').some(s=>want.has(compact(s))));
}
function blocks(works:Work[]){
  const all=new Set<number>();
  for(const w of works)for(let i=w[3];i<=w[4];i++)all.add(i);
  return all;
}
export async function searchPeople(works:string[],name:string,signal:AbortSignal,progress:(s:string)=>void){
  const index=await workIndex(), words=terms(name);
  if(words.length>32)throw Error('한 번에 32개까지 검색할 수 있어요.');
  const refs=works.length?filterWorks(index,works):index;
  if(!refs.length)throw Error('작품 태그가 맞는지 확인하세요.');
  if(!works.length&&!words.length)throw Error('작품이나 인물 이름을 먼저 입력하세요.');
  const allowed=new Set(refs.map(w=>w[0])), scores=new Map<string,{p:Person;n:number}>();
  const parts=blocks(refs);
  let n=0;
  for(const i of parts){
    signal.throwIfAborted();
    if(parts.size>1)progress('인물 검색 중 · '+(++n)+' / '+parts.size);
    for(const p of await workPeople(i)){
      if(!allowed.has(p[1]))continue;
      let best=words.length?0:1;
      for(const word of words)best=Math.max(best,matchScore(p,word));
      if(best)scores.set(p[0],{p,n:best});
    }
    if(parts.size>1)await tick();
  }
  return [...scores.values()].sort((a,b)=>b.n-a.n||b.p[5]-a.p[5]).map(r=>r.p);
}
// No approximate substitutions in automatic registration. Exact aliases require one unambiguous hit.
export async function originalPerson(original:string,name:string,works:string[]):Promise<Person|undefined>{
  const tag=slug(original.replace(/^[\d.]+::|::$/g,'').replace(/\\([()])/g,'$1'));
  const series=tag.match(/_\(([^()]+)\)$/)?.[1];
  for(const part of await likelyShards(tag)){
    const exact=(await workPeople(part)).find(p=>p[0]===tag);
    if(exact&&(series||!works.length||works.includes(exact[1])))return exact;
  }
  const scoped=series||works.length?filterWorks(await workIndex(),series?[series]:works):[];
  if(!scoped.length)return;
  const allowed=new Set(scoped.map(w=>w[0]));
  const matches:Person[]=[];
  const short=tag.replace(/_\([^()]+\)$/,'');
  for(const i of blocks(scoped)){
    for(const p of await workPeople(i)){
      if(p[0]===tag&&(series||!works.length||allowed.has(p[1])))return p;
      if(allowed.has(p[1])&&(matchScore(p,short)>=4||matchScore(p,name)>=4)){
        matches.push(p);
        if(matches.length>1)return;
      }
    }
    await tick();
  }
  return matches.length===1?matches[0]:undefined;
}
