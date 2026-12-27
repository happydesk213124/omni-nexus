import {compact,reversedName,type Person} from '../domain/character/works';
import {outfitScore,variant} from '../domain/character/work-costumes';
import {castPack,visitDirectory} from '../storage/work-packs';

type Progress=(s:string)=>void;
type Rank={part:number;score:number};
function keep(top:Rank[],part:number,score:number,limit:number){
  if(top.length===limit&&score<=top[limit-1].score)return;
  const found=top.find(x=>x.part===part);
  if(found)found.score=Math.max(found.score,score);
  else top.push({part,score});
  top.sort((a,b)=>b.score-a.score);
  if(top.length>limit)top.pop();
}

// An unrestricted lookup must not turn one click into a download of all character packs.
export async function textParts(words:string[],signal:AbortSignal,progress:Progress,notice?:Progress,series?:Set<string>){
  const best=words.map(()=>[] as Rank[]);
  const exact=words.map(()=>new Set<number>());
  const reversed=words.map(reversedName);
  const queries=[...words,...reversed.filter(Boolean)].map(compact);
  // The directory has pack numbers but no series column. Collect only possible siblings
  // of the typed tag, then verify their actual series after opening the candidate packs.
  const relatives=new Map<string,Set<number>>(),matched=new Set<string>();
  await visitDirectory(signal,progress,([tag,aliases,part,popularity])=>{
    const person:Person=[tag,'',aliases,'','',popularity];
    if(series){
      const v=variant(tag);
      const base=v&&(v.series||!series.has(v.name))?v.base:tag;
      const stem=compact(base.split('_(')[0]);
      if(stem&&queries.some(q=>q.startsWith(stem))){
        const packs=relatives.get(base)??new Set<number>();
        packs.add(part);relatives.set(base,packs);
        if(queries.includes(compact(tag)))matched.add(base);
      }
    }
    for(let i=0;i<words.length;i++){
      const score=outfitScore(person,words[i],reversed[i]);
      if(score>=4)exact[i].add(part);
      if(score)keep(best[i],part,score+Math.min(popularity,999999)/1e6,9);
    }
  });
  const out=new Set<number>();
  best.forEach((list,i)=>{
    if(!exact[i].size&&list.length>8)notice?.('일치하는 이름이 많아 일부만 표시해요. 작품을 선택해 범위를 좁혀 보세요.');
    if(exact[i].size)exact[i].forEach(p=>out.add(p));
    else list.slice(0,8).forEach(r=>out.add(r.part));
  });
  for(const base of matched){
    const packs=relatives.get(base);
    if(packs&&packs.size<=8)for(const part of packs)out.add(part);
  }
  return out;
}
async function nearParts(queries:number[][],signal:AbortSignal,progress:Progress){
  const best=queries.map(()=>[] as Rank[]),counts=new Uint8Array(256);
  for(let i=1;i<256;i++)counts[i]=counts[i>>1]+(i&1);
  const signs=queries.map(q=>{
    const bits=new Uint8Array(16);
    for(let j=0;j<128;j++)if(q[j]>=0)bits[j>>3]|=1<<(j&7);
    return bits;
  });
  await visitDirectory(signal,progress,(r,v,offset)=>{
    for(let k=0;k<signs.length;k++){
      let diff=0;
      for(let j=0;j<16;j++)diff+=counts[signs[k][j]^v[offset+j]];
      keep(best[k],r[2],128-diff,5);
    }
  });
  return new Set(best.flat().map(r=>r.part));
}
export async function similarPacked(queries:number[][],scope:Set<string>,parts:Set<number>|null,min:number,signal:AbortSignal,progress:Progress){
  const targets=parts??await nearParts(queries,signal,progress);
  const norm=queries.map(v=>Math.sqrt(v.reduce((s,x)=>s+x*x,0)));
  const best=queries.map(()=>[] as {p:Person;n:number}[]);
  for(const i of targets){
    signal.throwIfAborted();
    const {rows,vectors}=await castPack(i);
    rows.forEach((p,j)=>{
      if(!scope.has(p[1]))return;
      let sq=0;
      const start=j*256;
      for(let a=0;a<256;a++)sq+=vectors[start+a]**2;
      if(!sq)return;
      for(let k=0;k<queries.length;k++){
        let dot=0;
        for(let a=0;a<256;a++)dot+=queries[k][a]*vectors[start+a];
        const n=dot/(norm[k]*Math.sqrt(sq)),list=best[k];
        if(n<min||list.length>=8&&n<list[7].n)continue;
        list.push({p,n});list.sort((a,b)=>b.n-a.n||b.p[5]-a.p[5]);
        if(list.length>8)list.pop();
      }
    });
  }
  return best.flat().sort((a,b)=>b.n-a.n||b.p[5]-a.p[5]);
}
