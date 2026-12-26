// Usage: node tools/build-works.mjs CSV-directory OmniWorks.bin output.omnidb [title-aliases.json]
import { readFileSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
const [dir,bin,dest,extra]=process.argv.slice(2);
const labels=extra?JSON.parse(readFileSync(extra,'utf8')):{};
const studentCouncil='seitokai_ni_mo_ana_wa_aru!';
labels[studentCouncil]=[labels[studentCouncil],'학생회에도 구멍이 있다'].filter(Boolean).join('|');
function csv(file, accept){
  const text=readFileSync(join(dir,'danbooru_character_'+file+'_corrected.csv'),'utf8');
  let row=[],v='',quoted=false,header=true;
  for(let i=0;i<=text.length;i++){
    const c=text[i]??'\n';
    if(c==='"'){if(quoted&&text[i+1]==='"'){v+='"';i++;}else quoted=!quoted;}
    else if(!quoted&&',\r\n'.includes(c)){
      row.push(v);v='';
      if(c!==','){if(row.length>1){if(!header)accept(row);header=false;}row=[];}
    }else v+=c;
  }
  if(quoted)throw Error('Invalid CSV');
}
const norm=s=>s.trim().toLowerCase().replace(/\s+/g,'_');
const looks=new Map(), groups=new Map();
csv('appearance',([name,,body,outfit,other])=>looks.set(norm(name),[body,outfit,other]));
csv('tags',([tag,alias,work,,count])=>{
  const w=norm(work),t=norm(tag);
  if(!t)return;
  const [body='',outfit='',other='']=looks.get(t)||[];
  const names=[...new Set((alias+','+other).split(/[,，]/).map(s=>s.trim()).filter(Boolean))].join(', ');
  if(!groups.has(w))groups.set(w,[]);
  groups.get(w).push([t,w,names,body,outfit,+count||0]);
});
const raw=readFileSync(bin), start=raw.readUInt32LE()+4;
const {titles,version}=JSON.parse(raw.subarray(4,start));
if(version!=='OmniWorks/1 voyage-4-large document int8 256'||titles.length*256!==raw.length-start||titles.some(t=>!groups.has(t)))throw Error('Wrong title index');
const titleSet=new Set(titles);
const sorted=[...titles,...[...groups.keys()].filter(t=>!titleSet.has(t))];
const pieces=[], index=[], buckets=new Uint16Array(1<<20);
let rows=[],n=0,people=0;
function flush(){ if(rows.length)pieces.push(gzipSync(JSON.stringify(rows)));rows=[];n=0; }
for(const w of sorted){
  const list=groups.get(w).sort((a,b)=>b[5]-a[5]);
  const first=pieces.length;
  for(const row of list){
    let h=0;
    for(let i=0;i<row[0].length;i++)h=(Math.imul(h,31)+row[0].charCodeAt(i))|0;
    // Collisions point to a short run of possible shards. Readers verify the full tag.
    const num=pieces.length+1;
    let k=h&(buckets.length-1);
    while(buckets[k]&&buckets[k]!==num)k=(k+1)&(buckets.length-1);
    buckets[k]=num;
    rows.push(row);people++;n+=Buffer.byteLength(JSON.stringify(row))+1;
    if(n>=800000)flush();
  }
  index.push([w,labels[w]||'',list.length,first,rows.length?pieces.length:pieces.length-1]);
}
flush();
const files={index:gzipSync(JSON.stringify(index)),lookup:gzipSync(Buffer.from(buckets.buffer)),license:Buffer.from(readFileSync(join(dir,'LICENSE'),'utf8'))};
pieces.forEach((bytes,i)=>files['c'+i]=bytes);
for(let i=start;i<raw.length;i+=524288)files['v'+(i-start)/524288]=raw.subarray(i,i+524288);
const manifest=Buffer.from(JSON.stringify({version:'OmniWorks-v1',vectors:titles.length,parts:Object.entries(files).map(([key,b])=>[key,b.length,createHash('sha256').update(b).digest('hex')])}));
const head=Buffer.alloc(4);head.writeUInt32LE(manifest.length);
writeFileSync(dest,Buffer.concat([head,manifest,...Object.values(files)]));
console.log({people,titles:titles.length,shards:pieces.length,manifest:createHash('sha256').update(manifest).digest('hex')});
