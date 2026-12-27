import { risuHost } from '../core/host';
import { bytesToBase64 } from '../core/util/bytes';
import { loadWorkAccess, type WorkAccess } from '../storage/work-local';
import { networkFetch, readResponseBytes, type FetchLikeResponse } from './nai/http';
import { danSearch, gelSearch, thumbnail, download } from './work-traffic';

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
  if(!Array.isArray(rows)||rows.length!==terms.length)throw Error('임베딩 응답이 올바르지 않아요.');
  return rows.sort((a,b)=>a.index-b.index).map((row,i)=>{
    if(row.index!==i||!Array.isArray(row.embedding)||row.embedding.length!==256||!row.embedding.every(Number.isFinite)||!row.embedding.some(Number))throw Error('임베딩 벡터를 확인해 주세요.');
    return row.embedding;
  });
}
export type WorkPost={preview:string;tags:string[];previewOnly?:boolean};
type Post={rating:string;score?:number;is_deleted:boolean;is_banned:boolean;preview_file_url:string;tag_string_character:string;tag_string_general:string};
type Family={base:string;variants:readonly string[]};
const options=(signal:AbortSignal)=>({method:'GET',credentials:'omit',redirect:'error',requestTimeoutMs:9000,signal} as const);
function validPreview(s:string){
  return typeof s==='string'&&/^https:\/\/(?:cdn\.donmai\.us|(?:img\d*|cdn|thumbs?)\.gelbooru\.com|gelbooru\.com)\/[a-zA-Z0-9_./%-]+\.(?:jpg|jpeg|png|webp)$/i.test(s);
}
function eligible(tags:string){
  return !/(?:^| )(?:multiple_(?:girls|boys)|(?:[2-9]|\d{2,})(?:girls|boys))(?: |$)/.test(tags)
    && !(/\b1girl\b/.test(tags)&&/\b1boy\b/.test(tags));
}
const words=(text:string)=>text.split(' ').filter(Boolean).map(t=>t.replaceAll('_',' '));
// A costume may illustrate the parent, but its clothes must not fill the parent's empty fields.
function portraitOnly(tag:string,tags:string[],family?:Family):{previewOnly?:boolean}{
  return family?.base===tag&&family.variants.some(v=>tags.includes(v))?{previewOnly:true}:{};
}
type Gel={rating:string;tags:string;preview_url:string;status?:string;deleted?:boolean};
// A fallback is display-only even if a caller forgets to filter previewOnly.
function fallback(url:string):WorkPost[]{
  return validPreview(url)?[{preview:url,tags:[],previewOnly:true}]:[];
}
async function gelPosts(tag:string,auth:WorkAccess,signal:AbortSignal,family?:Family,relaxed=false):Promise<WorkPost[]>{
  if(!/^\d+$/.test(auth.gelId)||!auth.gelKey)throw Error('Gelbooru 사용자 ID와 API 키를 확인하세요.');
  const params=new URLSearchParams({page:'dapi',s:'post',q:'index',json:'1',limit:'30',tags:tag+' rating:general '+(relaxed?'':'solo ')+'sort:score',
    user_id:auth.gelId,api_key:auth.gelKey});
  // Gelbooru requires query credentials. The shared fetch logger records URLs, so never pass this URL to it.
  const fetcher=risuHost()?.nativeFetch||globalThis.fetch;
  let data:unknown;
  try{
    const response=await gelSearch(signal,async()=>await fetcher('https://gelbooru.com/index.php?'+params,options(signal)) as FetchLikeResponse);
    if(response.status===429)throw Error('API 요청 실패 (429)');
    data=await json(response);
  }catch(e){
    signal.throwIfAborted();
    if(e instanceof Error&&e.message==='API 요청 실패 (429)')throw e;
    throw Error('Gelbooru 연결 실패 · 사용자 ID와 API 키를 확인하세요.');
  }
  const result=data as {post?:Gel[];'@attributes'?:{count?:number|string}};
  if(!Array.isArray(result?.post)){
    if(Number(result?.['@attributes']?.count)===0)return [];
    throw Error('Gelbooru 응답을 확인하세요.');
  }
  return result.post.slice(0,30).flatMap(r=>{
    if(!r||!['general','g'].includes(r.rating)||r.deleted||r.status&&r.status!=='active'||typeof r.tags!=='string')return [];
    const tags=r.tags.split(' ');
    if(!tags.includes(tag))return [];
    if(relaxed)return fallback(r.preview_url);
    if(!tags.includes('solo')||!eligible(r.tags))return [];
    return [{preview:validPreview(r.preview_url)?r.preview_url:'',tags:words(r.tags),...portraitOnly(tag,tags,family)}];
  });
}
async function danPosts(tag:string,auth:WorkAccess,signal:AbortSignal,family?:Family,includePhotos=false){
  const host=auth.site==='dan'?'danbooru.donmai.us':'safebooru.donmai.us';
  const headers:Record<string,string>={};
  if(auth.site==='dan'){
    if(!auth.danLogin||auth.danLogin.includes(':')||!auth.danKey)throw Error('Danbooru 로그인 이름과 API 키를 확인하세요.');
    headers.Authorization='Basic '+bytesToBase64(new TextEncoder().encode(auth.danLogin+':'+auth.danKey));
  }
  const url='https://'+host+'/posts.json?limit=30&tags='+encodeURIComponent(tag+' rating:g order:score')+
    '&only=rating,score,is_deleted,is_banned,tag_string_character,tag_string_general,preview_file_url';
  const rows=await json(await danSearch(signal,()=>networkFetch(url,{...options(signal),headers}))) as Post[];
  if(!Array.isArray(rows))throw Error('게시물 API 응답을 확인하세요.');
  const allowed=new Set([tag]);
  if(family?.base===tag)for(const v of family.variants)allowed.add(v);
  else if(family?.variants.includes(tag))allowed.add(family.base);
  const solo=(r:Post)=>Number(/\bsolo\b/.test(r.tag_string_general||'')&&eligible(r.tag_string_general));
  const result:WorkPost[]=[],other:WorkPost[]=[];
  const ranked=rows.slice(0,30).filter(r=>r?.rating==='g'&&!r.is_deleted&&!r.is_banned)
    .sort((a,b)=>solo(b)-solo(a)||(b.score??0)-(a.score??0));
  for(const r of ranked){
    const names=(r.tag_string_character||'').split(/\s+/).filter(Boolean);
    if(!names.includes(tag))continue;
    if(!eligible(r.tag_string_general||'')||!names.every(t=>allowed.has(t))){
      if(includePhotos)other.push(...fallback(r.preview_file_url));
      continue;
    }
    result.push({preview:validPreview(r.preview_file_url)?r.preview_file_url:'',tags:words(r.tag_string_general||''),
      ...portraitOnly(tag,names,family)});
  }
  return result.concat(other);
}
export async function workPosts(tag:string,signal:AbortSignal,family?:Family,includePhotos=false):Promise<WorkPost[]>{
  if(!tag||/[\s:*~]/.test(tag)||tag.startsWith('-'))return [];
  const auth=await loadWorkAccess();
  if(auth.site!=='gel')return danPosts(tag,auth,signal,family,includePhotos);
  const strict=await gelPosts(tag,auth,signal,family);
  if(!includePhotos||strict.some(p=>p.preview))return strict;
  return strict.concat(await gelPosts(tag,auth,signal,family,true));
}
export async function testWorkConnection(){
  const ac=new AbortController();
  await workPosts('hatsune_miku',ac.signal);
  return '연결 성공 · 게시물 응답을 확인했어요.';
}
export async function workPortrait(posts:WorkPost[],signal:AbortSignal):Promise<Blob|null>{
  const urls=new Set(posts.map(p=>p.preview).filter(validPreview));
  // Never cycle through alternate URLs on a blocked request or after the shared 429 cooldown.
  for(const url of [...urls].slice(0,3)){
    signal.throwIfAborted();
    const blob=await download(async()=>{
      const response=await thumbnail(signal,()=>networkFetch(url,options(signal)).catch(()=>({ok:false} as FetchLikeResponse)));
      if(response.status===403||response.status===429)throw Error('API 요청 실패 ('+response.status+')');
      return readPortrait(response,signal).catch(()=>null);
    });
    signal.throwIfAborted();
    if(blob)return blob;
  }
  if(urls.size)throw Error('사진 로딩 실패');
  return null;
}
async function readPortrait(response:FetchLikeResponse,signal:AbortSignal){
  if(response.ok===false||Number(response.headers?.get?.('content-length'))>500000)return null;
  const data=await readResponseBytes(response,{signal,timeoutMs:9000});
  if(!data||data.byteLength>500000)return null;
  const bytes=new Uint8Array(data);
  const mime=bytes[0]===255&&bytes[1]===216?'jpeg':bytes[0]===137&&bytes[1]===80?'png':bytes[0]===82&&String.fromCharCode(...bytes.slice(8,12))==='WEBP'?'webp':'';
  return mime?new Blob([data],{type:'image/'+mime}):null;
}
