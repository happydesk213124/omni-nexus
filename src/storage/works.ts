import { removeNames } from './work-names';
import { gunzipSync, strFromU8 } from 'fflate/browser';
import { bytesToBase64, base64ToBytes, sha256Hex } from '../core/util/bytes';
import { fileGet as psGet,filePut as psSet,fileRemove as psRemove } from './work-local';
import { castPack, clearPacks, packTitles, titleVector } from './work-packs';
import type { Work, Person } from '../domain/character/works';

const prefix='omni.works.1.';
const manifestHash='441be873151097353056a61a5e0501f1a842cb8cebf4fb820a30e044a0125bea';
type Manifest={version:string;vectors:number;parts:[string,number,string][]};
let ready:Promise<boolean>|undefined;
let index:Promise<Work[]>|undefined, lookup:Promise<Uint16Array>|undefined;
let changing=false;
const shards=new Map<number,Promise<Person[]>>();
function reset(){ready=undefined;index=undefined;lookup=undefined;shards.clear();}
export function worksReady(): Promise<boolean>{
  return ready??=psGet(prefix+'ready').then(v=>v===manifestHash).catch(()=>{ready=undefined;return false;});
}
export async function installWorks(file:Blob,progress:(n:number)=>void):Promise<void>{
  if(changing)throw Error('작품 DB를 변경하고 있어요.');
  if(file.size!==14643623)throw Error('OmniWorks-v1.omnidb 파일을 선택하세요.');
  changing=true;
  try{
    const n=new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0,true);
    if(n>16384)throw Error('파일 헤더가 올바르지 않아요.');
    const head=await file.slice(4,4+n).arrayBuffer();
    if(await sha256Hex(head)!==manifestHash)throw Error('다른 버전의 작품 DB예요.');
    const manifest:Manifest=JSON.parse(new TextDecoder().decode(head));
    let start=4+n;
    // Identical blocks can replace an existing copy without invalidating its index.
    for(const [key,len,hash] of manifest.parts){
      const bytes=new Uint8Array(await file.slice(start,start+len).arrayBuffer());
      if(await sha256Hex(bytes)!==hash)throw Error('손상된 데이터 파일이에요.');
      await psSet(prefix+key,bytesToBase64(bytes));
      start+=len;progress(Math.floor(start/file.size*100));
    }
    await psSet(prefix+'ready',manifestHash);
    reset();
  }finally{changing=false;}
}
export async function removeWorks():Promise<void>{
  if(changing)throw Error('작품 DB를 변경하고 있어요.');
  changing=true;
  try{
    await clearPacks();
    if(!await worksReady())return;
    await removeNames();await psRemove(prefix+'ready');reset();
    for(const k of ['license','index','lookup',...Array.from({length:38},(_,i)=>'c'+i),...Array.from({length:13},(_,i)=>'v'+i)])await psRemove(prefix+k);
  }finally{changing=false;}
}
async function bytes(name:string):Promise<Uint8Array>{
  const data=await psGet(prefix+name);
  if(typeof data!=='string'||!data)throw Error('작품 DB를 다시 불러와 주세요.');
  return base64ToBytes(data);
}
export async function workIndex():Promise<Work[]>{
  if(!await worksReady())return packTitles();
  return index??=bytes('index').then(b=>JSON.parse(strFromU8(gunzipSync(b)))).catch(e=>{index=undefined;throw e;});
}
export async function vectorBlock(i:number):Promise<Int8Array>{
  if(!await worksReady())return titleVector(i);
  return new Int8Array((await bytes('v'+i)).buffer);
}
export async function likelyShards(tag:string):Promise<Set<number>>{
  let h=0;
  for(let i=0;i<tag.length;i++)h=(Math.imul(h,31)+tag.charCodeAt(i))|0;
  const table=await (lookup??=bytes('lookup').then(b=>new Uint16Array(gunzipSync(b).buffer)).catch(e=>{lookup=undefined;throw e;}));
  const parts=new Set<number>();
  for(let i=h&(table.length-1);table[i];i=(i+1)&(table.length-1))parts.add(table[i]-1);
  return parts;
}
export async function workPeople(i:number):Promise<Person[]>{
  if(!await worksReady())return (await castPack(i)).rows;
  const hit=shards.get(i);
  if(hit){shards.delete(i);shards.set(i,hit);return hit;}
  const pending=bytes('c'+i).then(b=>JSON.parse(strFromU8(gunzipSync(b))) as Person[]).catch(e=>{shards.delete(i);throw e;});
  shards.set(i,pending);
  if(shards.size>3)shards.delete(shards.keys().next().value!);
  return pending;
}
