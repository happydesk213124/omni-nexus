import { base64ToBytes, bytesToBase64, sha256Hex } from '../core/util/bytes';
import { fileGet as psGet,filePut as psSet,fileRemove as psRemove } from './work-local';

const prefix='omni.works.names.1.';
const headerHash='7ffb6940a003d900a1d455736ddb18d6707a932ff714c25cb8a88cf995e64324';
type Header={parts:[string,number,string][]};
let header:Promise<Header|null>|undefined, changing=false;
const blocks=new Map<string,Promise<Uint8Array>>();
async function parse(bytes:Uint8Array){
  if(await sha256Hex(bytes)!==headerHash)throw Error('이름 DB 버전을 확인하세요.');
  return JSON.parse(new TextDecoder().decode(bytes)) as Header;
}
function installed(){
  return header??=psGet(prefix+'header').then(raw=>typeof raw==='string'?parse(base64ToBytes(raw)):null)
    .catch(e=>{header=undefined;throw e;});
}
export async function hasNames(){return !!await installed();}
async function save(key:string,data:Uint8Array){
  if(!await psSet(prefix+key,bytesToBase64(data)))throw Error('이름 DB를 저장할 공간을 확인하세요.');
}
export async function installNames(file:Blob,progress:(n:number)=>void){
  if(changing)throw Error('이름 DB를 변경하고 있어요.');
  if(file.size!==71999476)throw Error('OmniWorks-Names-v1.bin 파일을 선택하세요.');
  changing=true;
  try{
    const n=new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0,true);
    if(n!==27300)throw Error('이름 DB 헤더를 확인하세요.');
    const raw=new Uint8Array(await file.slice(4,4+n).arrayBuffer()),h=await parse(raw);
    let pos=4+n;
    const fresh=!await installed();
    try{
      for(const [key,len,digest] of h.parts){
        const data=new Uint8Array(await file.slice(pos,pos+len).arrayBuffer());
        if(await sha256Hex(data)!==digest)throw Error('이름 DB가 손상됐어요.');
        await save(key,data);pos+=len;progress(Math.floor(100*pos/file.size));
      }
      await save('header',raw);blocks.clear();header=Promise.resolve(h);
    }catch(e){
      if(fresh)for(const [key] of h.parts)await psRemove(prefix+key);
      throw e;
    }
  }finally{changing=false;}
}
export async function removeNames(){
  if(changing)throw Error('이름 DB를 변경하고 있어요.');
  changing=true;
  try{
    const h=await installed();
    if(!h)return;
    await psRemove(prefix+'header');header=undefined;blocks.clear();
    for(const [key] of h.parts)await psRemove(prefix+key);
  }finally{changing=false;}
}
async function bytes(key:string){
  let block=blocks.get(key);
  if(block)blocks.delete(key);
  else block=psGet(prefix+key).then(raw=>{
    if(typeof raw!=='string')throw Error('이름 DB를 다시 불러오세요.');
    return base64ToBytes(raw);
  }).catch(e=>{blocks.delete(key);throw e;});
  blocks.set(key,block);
  if(blocks.size>6)blocks.delete(blocks.keys().next().value!);
  return block;
}
export async function nameIds(shard:number){
  const raw=await bytes('c'+shard);
  return new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
}
// Each name is embedded once, even if several works share it. Read only pages containing hits.
export async function visitNames(ids:number[]|undefined,signal:AbortSignal,visit:(id:number,data:Int8Array,offset:number)=>void){
  const h=await installed();
  if(!h)return;
  ids?.sort((a,b)=>a-b);
  let i=0;
  for(const [key,len] of h.parts){
    if(ids&&i>=ids.length)break;
    if(key[0]!=='v')continue;
    const start=Number(key.slice(1)),end=start+len/256;
    if(ids&&ids[i]>=end)continue;
    signal.throwIfAborted();
    const raw=await bytes(key), data=new Int8Array(raw.buffer,raw.byteOffset,raw.byteLength);
    if(data.length!==len)throw Error('이름 DB가 손상됐어요.');
    if(!ids){
      for(let id=start;id<end;id++)visit(id,data,(id-start)*256);
    }else while(i<ids.length&&ids[i]<end){
      const id=ids[i++];visit(id,data,(id-start)*256);
    }
    await new Promise(resolve=>setTimeout(resolve,0));
  }
}
