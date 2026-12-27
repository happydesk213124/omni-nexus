import { compact, slug, matchScore, nearestTitles, reversedName, terms, type Person, type Work } from '../domain/character/works';
import { similarPacked,textParts } from './work-directory';
import {groupPeople,outfitScore,type WorkGroup} from '../domain/character/work-costumes';
import { worksReady, vectorBlock, workIndex, workPeople } from '../storage/works';
import { packIndex } from '../storage/work-packs';
import { hasNames,nameIds,visitNames } from '../storage/work-names';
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
  const raw=new Set(labels.map(slug).filter(Boolean));
  const exact=index.filter(w=>raw.has(w[0]));
  for(const w of exact)raw.delete(w[0]);
  if(!raw.size)return exact;
  const want=new Set([...raw].map(compact).filter(Boolean));
  return [...new Set([...exact,...index.filter(w=>want.has(compact(w[0]))||w[1].split('|').some(s=>want.has(compact(s))))])];
}
function blocks(works:Work[]){
  const all=new Set<number>();
  for(const w of works)for(let i=w[3];i<=w[4];i++)all.add(i);
  return all;
}
type Hit={p:Person;n:number};
type Progress=(s:string)=>void;
const AUTO_MIN=0.45;
async function similar(refs:Work[],words:string[],signal:AbortSignal,progress:Progress,auto:boolean,global=false):Promise<Hit[]>{
  if(!words.length)return [];
  const legacy=await worksReady();
  const {embed}=(await loadSoundData()).settings;
  if(embed.provider!=='voyage'||!embed.key.trim())return [];
  signal.throwIfAborted();
  progress('비슷한 이름 검색 중…');
  const vectors=await voyageQueries(embed.key,embed.model,words,signal);
  const allowed=new Set(refs.map(w=>w[0]));

  if(!legacy||!await hasNames()){
    // A legacy installation without the optional 72 MB file can use its existing
    // title vectors. Only the smaller v2 index is needed to translate shard numbers.
    const scoped=legacy&&!global?(await packIndex()).filter(w=>allowed.has(w[0])):refs;
    return similarPacked(vectors,allowed,global?null:blocks(scoped),auto?AUTO_MIN:0.25,signal,progress);
  }
  const top:{id:number;n:number}[][]=vectors.map(()=>[]);
  const norm=vectors.map(v=>Math.sqrt(v.reduce((s,x)=>s+x*x,0)));
  // A global search scans the vector file once. Never re-read every vector page per work shard.
  const parts=blocks(refs);
  const ids=global?undefined:new Set<number>();
  if(ids)for(const part of parts){
    signal.throwIfAborted();
    const rows=await workPeople(part),map=await nameIds(part);
    rows.forEach((p,i)=>{if(allowed.has(p[1]))ids.add(map.getUint32(i*4,true));});
  }
  await visitNames(ids?[...ids]:undefined,signal,(id,data,offset)=>{
    let sq=0;
    for(let j=0;j<256;j++)sq+=data[offset+j]**2;
    if(!sq)return;
    vectors.forEach((v,k)=>{
      let dot=0;
      for(let j=0;j<256;j++)dot+=v[j]*data[offset+j];
      const score=dot/(norm[k]*Math.sqrt(sq)),best=top[k];
      if(score<(auto?AUTO_MIN:0.25)||best.length===8&&score<best[7].n)return;
      best.push({id,n:score});
      best.sort((a,b)=>b.n-a.n);
      if(best.length>8)best.pop();
    });
  });
  const scores=new Map<number,number>();
  for(const {id,n} of top.flat())scores.set(id,Math.max(n,scores.get(id)??0));
  const hits:Hit[]=[];
  if(scores.size)for(const part of parts){
    signal.throwIfAborted();
    const map=await nameIds(part);
    let rows:Person[]|undefined;
    for(let offset=0;offset<map.byteLength;offset+=4){
      const n=scores.get(map.getUint32(offset,true));
      if(n===undefined)continue;
      rows??=await workPeople(part);
      const p=rows[offset/4];
      if(allowed.has(p[1]))hits.push({p,n});
    }
  }
  return hits.sort((a,b)=>b.n-a.n||b.p[5]-a.p[5]);
}
export async function searchPeople(works:string[],name:string,signal:AbortSignal,progress:Progress,notice?:Progress,groups?:Map<string,WorkGroup>,known?:Set<string>){
  const index=await workIndex(), words=terms(name);
  if(words.length>32)throw Error('한 번에 32개까지 검색할 수 있어요.');
  const refs=works.length?filterWorks(index,works):index;
  if(!refs.length)throw Error('작품 태그가 맞는지 확인하세요.');
  if(!works.length&&!words.length)throw Error('작품이나 인물 이름을 먼저 입력하세요.');
  const allowed=new Set(refs.map(w=>w[0])), scores=new Map<string,Hit>(),exact=new Set<string>();
  const parts=!works.length&&!await worksReady()?await textParts(words,signal,progress,notice,groups?allowed:undefined):blocks(refs);
  const pool:Person[]=[];
  const reversed=words.map(reversedName);
  const queries=[...words,...reversed.filter(Boolean)].map(compact);
  let n=0;
  for(const i of parts){
    signal.throwIfAborted();
    if(parts.size>1)progress('인물 검색 중 · '+(++n)+' / '+parts.size);
    for(const p of await workPeople(i)){
      if(!allowed.has(p[1]))continue;
      if(known&&works.length)known.add(p[0]);
      let best=words.length?0:1;
      for(const [j,word] of words.entries()){
        const value=outfitScore(p,word,reversed[j]);
        if(value>=4)exact.add(word);
        best=Math.max(best,value);
      }
      if(best)scores.set(p[0],{p,n:best});
      // Keep siblings for a filtered wardrobe without retaining a global offline DB.
      if(groups&&words.length&&!best&&(works.length||queries.some(q=>q.startsWith(compact(p[0].split('_(')[0])))))pool.push(p);
    }
    if(parts.size>1)await tick();
  }
  try{
    const extra=await similar(refs,words.filter(s=>!exact.has(s)),signal,progress,false,!works.length);
    for(const {p,n} of extra){
      const weight=2+n;
      if((scores.get(p[0])?.n??0)<weight)scores.set(p[0],{p,n:weight});
    }
    if(extra.length)notice?.('비슷한 이름도 포함했어요. 작품과 인물을 확인하세요.');
  }catch{signal.throwIfAborted();notice?.('임베딩 조회 실패 · 이름과 별칭으로 검색했어요.');}
  const hits=[...scores.values()].sort((a,b)=>b.n-a.n||b.p[5]-a.p[5]).map(r=>r.p);
  if(!groups)return hits;
  for(const [key,g] of groupPeople(hits,pool)){
    if(known&&!works.length){
      known.add(key);
      for(const costume of g.variants)known.add(costume[0]);
    }
    // Prefer the base unless a more precise query matched the outfit.
    if((scores.get(key)?.n??0)>=(scores.get(g.preview[0])?.n??0))g.preview=g.base;
    groups.set(key,g);
  }
  return [...groups.values()].map(g=>g.base);
}

// Search only the owner's family in the selected works, never the global name directory.
export async function originalWardrobe(original:string,works:string[]):Promise<Person[]>{
  if(!works.length)return [];
  const refs=filterWorks(await workIndex(),works);
  const allowed=new Set(refs.map(w=>w[0])),reverse=reversedName(original);
  const stems=[original,reverse].filter(Boolean).map(t=>t.split('_(')[0]+'_(');
  const rows:Person[]=[];
  for(const i of blocks(refs)){
    for(const p of await workPeople(i)){
      if(allowed.has(p[1])&&(p[0]===original||p[0]===reverse||stems.some(s=>p[0].startsWith(s))))rows.push(p);
    }
  }
  const groups=groupPeople(rows);
  return (groups.get(original)??groups.get(reverse))?.variants??[];
}

// The story name is the query. A guessed tag can disambiguate names but cannot override the note's scope.
export async function originalPerson(original:string,name:string,works:string[]):Promise<Person|undefined>{
  if(!works.length||!compact(name))return;
  const refs=filterWorks(await workIndex(),works);
  if(!refs.length)return;
  const allowed=new Set(refs.map(w=>w[0]));
  const tag=slug(original.replace(/^[\d.]+::|::$/g,'').replace(/\\([()])/g,'$1'));
  const matches:Person[]=[],reverse=reversedName(name),reverseTag=reversedName(tag);
  let tagged:Person|undefined;
  for(const i of blocks(refs)){
    for(const p of await workPeople(i)){
      if(!allowed.has(p[1]))continue;
      if(p[0]===tag||(!tagged&&p[0]===reverseTag))tagged=p;
      if(matchScore(p,name,reverse)>=4)matches.push(p);
    }
  }
  if(matches.length){
    // Reversed spellings and shared aliases must not turn one wardrobe into several people.
    const exact=matches.find(p=>p[0]===slug(name));
    if(exact)return exact;
    const families=groupPeople(matches);
    if(families.size===1)return [...families.values()][0]!.base;
    return matches.find(p=>p===tagged);
  }
  const canEmbed=await loadSoundData().then(({settings:{embed}})=>embed.provider==='voyage'&&!!embed.key.trim());
  if(!canEmbed)return tagged;
  const hits=await similar(refs,[name],new AbortController().signal,()=>{},true);
  if(!hits.length)return;
  const best=hits.filter(h=>h.n===hits[0].n);
  return best.length===1?best[0].p:best.find(h=>h.p===tagged)?.p;
}
