import {risuHost} from '../core/host';
import {gunzipSync,strFromU8} from 'fflate/browser';
import {base64ToBytes,bytesToBase64,sha256Hex} from '../core/util/bytes';
import type {Person,Work} from '../domain/character/works';
import {downloadWorkFile} from '../providers/work-download';
import {workDevice} from './work-local';

const digest='f7d3670f71b0885cf6452bbe2aed7ca0e829be6af1825697569fbcc9bae25447';
const prefix='omni.works.cache.';
type Manifest={parts:Record<string,[number,string]>;lookups:number};
type Progress=(s:string)=>void;
type Group<T>={rows:T[];vectors:Int8Array};
export type DirectoryRow=[tag:string,aliases:string,pack:number,popularity:number];
let meta:Promise<Manifest>|undefined,base:Promise<Work[]>|undefined;
const opened=new Map<number,Promise<Group<Person>>>();
const loading=new Map<string,Promise<Uint8Array>>();
let controller:AbortController|undefined;
function currentSignal(){return (controller??=new AbortController()).signal;}

async function read(name:string,hash:string,size:number,signal:AbortSignal){
  const api=await workDevice(),key=prefix+hash;
  const cached=await api.getItem<string>(key);
  if(cached){
    try{
      const data=base64ToBytes(cached);
      if(await sha256Hex(data)===hash)return data;
    }catch{ /* A broken local entry can be restored from the pinned commit. */ }
  }
  signal.throwIfAborted();
  const data=await downloadWorkFile(name,size,signal);
  if(await sha256Hex(data)!==hash)throw Error('작품 DB 검증에 실패했어요. 다시 시도해 주세요.');
  signal.throwIfAborted();
  await api.setItem(key,bytesToBase64(data));
  return data;
}
function manifest(){
  return meta??=read('manifest.json',digest,65536,currentSignal())
    .then(b=>JSON.parse(strFromU8(b)) as Manifest).catch(e=>{meta=undefined;throw e;});
}
async function file(name:string){
  const [size,hash]=(await manifest()).parts[name];
  const running=loading.get(hash);
  if(running)return running;
  const job=read(name,hash,size,currentSignal()).finally(()=>loading.delete(hash));
  loading.set(hash,job);
  return job;
}
export async function packIndex():Promise<Work[]>{
  const index=await file('index.bin');
  return JSON.parse(strFromU8(gunzipSync(index))) as Work[];
}
export function packTitles(progress?:Progress){
  const signal=currentSignal();
  return base??=(async()=>{
    const index=await packIndex();
    let next=0,done=0;
    async function worker(){
      while(next<13){
        signal.throwIfAborted();
        await file('titles-'+(next++)+'.bin');
        progress?.('작품 목록 준비 중 · '+(++done)+' / 13');
      }
    }
    await Promise.all([worker(),worker(),worker()]);
    return index;
  })().catch(e=>{base=undefined;throw e;});
}
export async function titleVector(i:number){
  return new Int8Array((await file('titles-'+i+'.bin')).buffer);
}
async function group<T>(name:string):Promise<Group<T>>{
  const data=await file(name);
  const offset=4+new DataView(data.buffer,data.byteOffset).getUint32(0,true);
  return {rows:JSON.parse(strFromU8(gunzipSync(data.subarray(4,offset)))),vectors:new Int8Array(data.buffer,data.byteOffset+offset,data.length-offset)};
}
export function castPack(i:number){
  const hit=opened.get(i);
  if(hit){opened.delete(i);opened.set(i,hit);return hit;}
  const job=group<Person>('cast-'+i+'.bin').catch(e=>{opened.delete(i);throw e;});
  opened.set(i,job);
  if(opened.size>3)opened.delete(opened.keys().next().value!);
  return job;
}
export async function visitDirectory(signal:AbortSignal,progress:Progress,visit:(r:DirectoryRow,v:Int8Array,i:number)=>void){
  const {lookups}=await manifest();
  // At most three decoded pages in flight, even when searching all series on mobile.
  for(let n=0;n<lookups;n+=3){
    signal.throwIfAborted();
    progress('전체 이름 색인 · '+(n+1)+' / '+lookups);
    const pages=await Promise.all(Array.from({length:Math.min(3,lookups-n)},(_,i)=>group<DirectoryRow>('find-'+(n+i)+'.bin')));
    signal.throwIfAborted();
    for(const {rows,vectors} of pages)rows.forEach((row,i)=>visit(row,vectors,i*16));
  }
}
export async function clearPacks(){
  controller?.abort();
  await Promise.allSettled([base,meta,...loading.values()]);
  controller=undefined;meta=undefined;base=undefined;opened.clear();
  if(!risuHost()?.getLocalPluginStorage)return;
  const api=await workDevice();
  for(const key of await api.keys())if(key.startsWith(prefix))await api.removeItem(key);
}
