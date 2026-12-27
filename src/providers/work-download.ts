import { networkFetch, readResponseBytes } from './nai/http';

// Only public data at a fixed revision. The manifest digest and filename allowlist are bundled.
const root='https://raw.githubusercontent.com/happydesk213124/omniworks-db/28b5ef08cd1187f9627ed478f33ab9f5cc089c04/v2/';
export async function downloadWorkFile(name:string,size:number,signal:AbortSignal){
  if(!/^(?:manifest\.json|index\.bin|(?:cast|titles|find)-\d+\.bin)$/.test(name))throw Error('잘못된 작품 파일명이에요.');
  const folder=/^(cast|titles|find)-/.exec(name)?.[1];
  const response=await networkFetch(root+(folder?folder+'/':'')+name,{method:'GET',redirect:'error',credentials:'omit',signal,requestTimeoutMs:25000});
  if(response.ok===false||Number(response.status)>=400)throw Error('GitHub에서 작품 DB를 받지 못했어요. 연결을 확인해 주세요.');
  if(Number(response.headers?.get?.('content-length'))>size)throw Error('작품 파일 크기가 달라요.');
  const bytes=await readResponseBytes(response.data??response,{signal,timeoutMs:25000,idleMs:10000});
  if(bytes.byteLength>size)throw Error('작품 파일을 확인해 주세요.');
  return new Uint8Array(bytes);
}
