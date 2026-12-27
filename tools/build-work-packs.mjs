// node tools/build-work-packs.mjs OmniWorks-v1.omnidb OmniWorks-Names-v1.bin output-directory
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';

const [, ,dbPath,embeddingPath,out]=process.argv;
const hash=b=>createHash('sha256').update(b).digest('hex');
const gzip=x=>gzipSync(Buffer.from(JSON.stringify(x)));
function read(path,digest){
  const b=readFileSync(path),parts={};
  let pos=4+b.readUInt32LE();
  const raw=b.subarray(4,pos);
  assert.equal(hash(raw),digest);
  for(const [key,len,sha] of JSON.parse(raw).parts){
    const part=b.subarray(pos,pos+len);
    assert.equal(hash(part),sha);parts[key]=part;pos+=len;
  }
  assert.equal(pos,b.length);
  return parts;
}
const db=read(dbPath,'441be873151097353056a61a5e0501f1a842cb8cebf4fb820a30e044a0125bea');
const names=read(embeddingPath,'7ffb6940a003d900a1d455736ddb18d6707a932ff714c25cb8a88cf995e64324');
const vectors=Buffer.concat(Object.keys(names).filter(k=>k.startsWith('v')).map(k=>names[k]));
mkdirSync(out,{recursive:true});
assert(!readdirSync(out).length,'Use an empty output directory');
const parts={};
function emit(k,b){
  assert(b.length<=524288,k+' block too large');
  parts[k]=[b.length,hash(b)];
  const sub=/^(cast|titles|find)-/.exec(k)?.[1]??'';
  if(sub)mkdirSync(join(out,sub),{recursive:true});
  writeFileSync(join(out,sub,k),b);
}
const index=JSON.parse(gunzipSync(db.index)),groups=new Map();
for(let s=0;s<38;s++){
  const rows=JSON.parse(gunzipSync(db['c'+s])),ids=names['c'+s];
  assert.equal(rows.length*4,ids.length);
  for(const [i,p] of rows.entries()){
    const pos=ids.readUInt32LE(i*4)*256;
    assert(pos+256<=vectors.length);
    if(!groups.has(p[1]))groups.set(p[1],[]);
    groups.get(p[1]).push([p,vectors.subarray(pos,pos+256)]);
  }
}
function binary(rows,vecs){
  const meta=gzip(rows),b=Buffer.alloc(4);
  b.writeUInt32LE(meta.length);
  return Buffer.concat([b,meta,...vecs]);
}
let packs=0,lookups=0,total=0;
let pending=[],weight=0,lookup=[],sketch=[];
function dumpLookup(){
  if(!lookup.length)return;
  emit('find-'+(lookups++)+'.bin',binary(lookup,sketch));
  lookup=[];sketch=[];
}
function dump(rows){
  if(!rows.length)return;
  const block=binary(rows.map(r=>r[0]),rows.map(r=>r[1]));
  if(block.length>524288){
    const middle=rows.length>>>1;
    assert(middle>0);
    dump(rows.slice(0,middle));dump(rows.slice(middle));return;
  }
  emit('cast-'+packs+'.bin',block);
  for(const [p,v,ref] of rows){
    if(ref[3]<0)ref[3]=packs;
    ref[4]=packs;
    // Global search alone needs the name directory. A short sign sketch narrows fuzzy
    // searches to likely shards; ranking always uses the original 256-d vectors.
    lookup.push([p[0],p[2],packs,p[5]]);
    const bits=Buffer.alloc(16);
    for(let j=0;j<128;j++)if(v[j]<128)bits[j>>3]|=1<<(j&7);
    sketch.push(bits);total++;
    if(lookup.length===8000)dumpLookup();
  }
  packs++;
}
function flush(){dump(pending);pending=[];weight=0;}
for(const ref of index){
  const rows=groups.get(ref[0]);
  assert.equal(rows.length,ref[2]);
  ref[3]=ref[4]=-1;
  const cost=rows.reduce((s,[p])=>s+256+Buffer.byteLength(JSON.stringify(p))*.4,0);
  if(weight+cost>490000||!ref[0])flush();
  for(const [p,v] of rows)pending.push([p,v,ref]);
  weight+=cost;
  if(!ref[0]||cost>490000)flush();
}
flush();dumpLookup();
assert.equal(total,329747);
assert(index.every(row=>row[3]>=0&&row[4]>=row[3]));
emit('index.bin',gzip(index));
for(let i=0;i<13;i++)emit('titles-'+i+'.bin',db['v'+i]);
emit('LICENSE.txt',db.license);
const manifest=Buffer.from(JSON.stringify({version:2,packs,lookups,parts}));
writeFileSync(join(out,'manifest.json'),manifest);
console.log({digest:hash(manifest),packs,lookups,total,bytes:Object.values(parts).reduce((s,[n])=>s+n,0)});
