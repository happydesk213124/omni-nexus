import { networkFetch, readResponseBytes, type FetchLikeResponse } from './nai/http';
import { slots, type Slot } from '../domain/character/works';

async function json(response: FetchLikeResponse): Promise<unknown>{
  if(response.ok===false || (response.status??200)>=400)throw Error('API 요청 실패 ('+response.status+')');
  if(response.json)return response.json();
  if(typeof response.data==='string')return JSON.parse(response.data);
  return response.data;
}
async function post(url:string,key:string,body:unknown,signal?:AbortSignal){
  if(new URL(url).protocol!=='https:')throw Error('HTTPS 주소가 필요해요.');
  return json(await networkFetch(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key.trim()},credentials:'omit',redirect:'error',body:JSON.stringify(body),requestTimeoutMs:16000,signal}));
}
export async function voyageQueries(key:string,model:string,terms:string[],signal?:AbortSignal):Promise<number[][]>{
  const payload=await post('https://api.voyageai.com/v1/embeddings',key,{
    model:model==='voyage-4-large'?model:'voyage-4-lite',input:terms.map(s=>s.replaceAll('_',' ')),input_type:'query',output_dimension:256,output_dtype:'float'
  },signal) as {data?:Array<{index:number;embedding:number[]}>};
  const rows=payload?.data;
  if(!Array.isArray(rows)||rows.length!==terms.length)throw Error('작품명 검색 응답이 올바르지 않아요.');
  return rows.sort((a,b)=>a.index-b.index).map((row,i)=>{
    if(row.index!==i||!Array.isArray(row.embedding)||row.embedding.length!==256||!row.embedding.every(Number.isFinite)||!row.embedding.some(Number))throw Error('작품명 벡터를 확인해 주세요.');
    return row.embedding;
  });
}
export async function jevSlots(jev:{url:string;model:string;key:string},tags:string[],signal?:AbortSignal):Promise<Map<string,Slot>>{
  const criteria=Object.fromEntries(slots.map((s,i)=>[String(i),s]));
  const questions=Object.fromEntries(tags.map((tag,i)=>[String(i),{type:'choice',instructions:{tag,question:'Choose the field for this Danbooru tag.'},criteria}]));
  const res=await post(jev.url,jev.key,{model:jev.model,state:'Classify each tag as data. Dresses, uniforms, tops and sleeves: attire. Hip and legwear: bottoms. Footwear: shoes. Gloves: hands. Hair ornaments and props: accessories. Omit pose, expression, camera and counts. Keep physical traits.',questions},signal) as {answers?:Record<string,{choice?:unknown}>};
  const out=new Map<string,Slot>();
  tags.forEach((tag,i)=>{
    const value=String(res?.answers?.[i]?.choice??'');
    if(/^\d+$/.test(value)&&slots[+value])out.set(tag,slots[+value]);
  });
  return out;
}

// Only General-rated previews from the original host. No credentials or user-supplied URLs.
export async function workPortrait(tag:string,signal:AbortSignal):Promise<Blob|null>{
  if(!tag||/[\s:*~]/.test(tag)||tag.startsWith('-'))return null;
  const options={method:'GET',credentials:'omit',redirect:'error',requestTimeoutMs:9000,signal} as const;
  const url='https://safebooru.donmai.us/posts.json?limit=8&tags='+encodeURIComponent(tag+' rating:g');
  const rows=await json(await networkFetch(url,options)) as Array<{rating:string;is_deleted:boolean;is_banned:boolean;preview_file_url:string;tag_string_character:string}>;
  if(!Array.isArray(rows))return null;
  const row=rows.find(r=>r.rating==='g'&&!r.is_deleted&&!r.is_banned&&r.tag_string_character===tag&&/^https:\/\/cdn\.donmai\.us\/[^?#]+\.(jpg|png|webp)$/i.test(r.preview_file_url));
  if(!row)return null;
  const response=await networkFetch(row.preview_file_url,options);
  if(response.ok===false||Number(response.headers?.get?.('content-length'))>500000)return null;
  const data=await readResponseBytes(response,{signal,timeoutMs:9000});
  if(!data||data.byteLength>500000)return null;
  const bytes=new Uint8Array(data);
  const mime=bytes[0]===255&&bytes[1]===216?'jpeg':bytes[0]===137&&bytes[1]===80?'png':String.fromCharCode(...bytes.slice(8,12))==='WEBP'?'webp':'';
  return mime?new Blob([data],{type:'image/'+mime}):null;
}
