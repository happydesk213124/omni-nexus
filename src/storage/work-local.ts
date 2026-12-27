import { risuHost } from '../core/host';
import { psGet,psRemove } from './device-store';

let store:Promise<SafeLocalPluginStorage>|undefined;
export function workDevice():Promise<SafeLocalPluginStorage>{
  const host=risuHost();
  if(!host?.getLocalPluginStorage)throw Error('기기 저장소를 지원하는 리스에서 열어 주세요.');
  return store??=Promise.resolve(host.getLocalPluginStorage()).catch(e=>{store=undefined;throw e;});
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
