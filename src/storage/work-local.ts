import { risuHost } from '../core/host';
import { psGet,psRemove } from './device-store';
import { photoCacheMB,workPhotos } from './work-photo-cache';

let store:Promise<SafeLocalPluginStorage>|undefined;
export function workDevice():Promise<SafeLocalPluginStorage>{
  const host=risuHost();
  if(!host?.getLocalPluginStorage)throw Error('기기 저장소를 지원하는 리스에서 열어 주세요.');
  return store??=Promise.resolve(host.getLocalPluginStorage()).catch(e=>{store=undefined;throw e;});
}
// Only settings on this device control downloads or send credentials to a post API.
export type GlobalPolicy='ask'|'allow'|'block';
export type WorkSite='safe'|'dan'|'gel';
export type PickerPrefs={photo:boolean;copy:boolean;posts:boolean;fill:boolean;bot:boolean;chat:boolean};
export type WorkAccess={site:WorkSite;danLogin:string;danKey:string;gelId:string;gelKey:string;global:GlobalPolicy;photoCacheMB:number;picker:PickerPrefs};
const pref='omni.works.access.';
function parse(raw:Record<string,unknown>):WorkAccess{
  const text=(key:string)=>typeof raw[key]==='string'?raw[key].trim():'';
  const p=raw.picker as Partial<PickerPrefs>|undefined;
  return {site:raw.site==='dan'||raw.site==='gel'?raw.site:'safe',
    picker:{photo:p?.photo===true,copy:p?.copy===true,posts:p?.posts===true,fill:p?.fill===true,bot:p?.bot===true,chat:p?.chat===true},
    photoCacheMB:photoCacheMB(raw.photoCacheMB),
    danLogin:text('danLogin'),danKey:text('danKey'),gelId:text('gelId'),gelKey:text('gelKey'),
    global:raw.global==='allow'||raw.global==='block'?raw.global:'ask'};
}
let current:WorkAccess|undefined,pending:Promise<WorkAccess>|undefined;
export function accessNow(){return current;}
export function loadWorkAccess(){
  if(current)return Promise.resolve(current);
  return pending??=(async()=>{
    if(!risuHost()?.getLocalPluginStorage)return parse({});
    const api=await workDevice();
    const pairs=await Promise.all(Object.keys(parse({})).map(async k=>[k,await api.getItem(pref+k)]));
    current=parse(Object.fromEntries(pairs));
    workPhotos.resize(current.photoCacheMB);
    return current;
  })().finally(()=>{pending=undefined;});
}
let writing=Promise.resolve();
export function saveWorkAccess(patch:Record<string,unknown>){
  const save=writing.then(async()=>{
    const before=await loadWorkAccess(),next=parse({...before,...patch}),defaults=parse({});
    const api=await workDevice();
    for(const k of Object.keys(before) as (keyof WorkAccess)[]){
      if(before[k]===next[k])continue;
      if(k==='picker'&&JSON.stringify(before.picker)===JSON.stringify(next.picker))continue;
      if(next[k]!==defaults[k])await api.setItem(pref+k,next[k]);
      else await api.removeItem(pref+k);
      current={...(current??before),[k]:next[k]};
      if(k==='photoCacheMB')workPhotos.resize(next.photoCacheMB);
      if(k==='danLogin'||k==='danKey'||k==='gelId'||k==='gelKey')workPhotos.clear();
    }
  });
  writing=save.catch(()=>{});
  return save;
}
// Legacy files keep their original keys. Only explicit deletion touches an existing save copy.
export async function fileGet(key:string){
  const value=risuHost()?.getLocalPluginStorage?await (await workDevice()).getItem(key):null;
  return value??psGet(key);
}
export async function filePut(key:string,value:string){
  await (await workDevice()).setItem(key,value);
  return true;
}
export async function fileRemove(key:string){
  if(risuHost()?.getLocalPluginStorage)await (await workDevice()).removeItem(key);
  if(await psGet(key)!=null)await psRemove(key);
}
