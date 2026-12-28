import { getConfig, onConfigChange } from './context';
import { requestJobStop } from './jobs';
import { omniSound } from './sound-runtime';
import { omniTts } from './tts-runtime';
import { closeViewer } from '../viewer/omni-viewer';
import { risuHost, writeHostDatabase } from '../core/host';
import { blockedModule, runMode } from '../core/module-power';
import { psGet, psSet } from '../storage/device-store';
import { serializeModuleWrite } from '../storage/module-write';
import { dbg } from '../core/debug';
import { powerChatInputs } from './host-input';
import { syncChatPower } from './chat-output';

const suspended='omni.power.suspended.v1';
async function syncModules():Promise<void>{
  const host=risuHost();
  if(!host?.getDatabase)return;
  const old=await psGet(suspended);
  const saved=Array.isArray(old)?old.filter((id):id is string=>typeof id==='string'&&blockedModule(id,'off')):[];
  const card=getConfig().card;
  // Older Lite versions also suspended sound modules. Restore their saved IDs on first powered startup.
  if(runMode(card)==='on' && !saved.length)return;
  const db=await host.getDatabase(['enabledModules']);
  if(!Array.isArray(db?.enabledModules))return;
  const before=db.enabledModules;
  // A user can change generation mode while illustrations are paused.
  const restore=saved.filter(id=>{
    if(id==='omni-inline-tags' && card.stream_inline_tags===false)return false;
    if(id==='omni-nexus-helper' && card.omni_helper_prompt===false)return false;
    return !before.includes(id);
  });
  const all=[...before,...restore];
  const next=all.filter(id=>!blockedModule(id));
  const held=all.filter(id=>blockedModule(id));
  // Keep a recovery record before touching the host. Never save a copy of unrelated module choices.
  if(held.length)await psSet(suspended,[...new Set([...saved,...held])]);
  if(JSON.stringify(before)!==JSON.stringify(next))await writeHostDatabase({enabledModules:next});
  await psSet(suspended,held);
}

export function installPower():void{
  let last='', previous='';
  const fail=(e:unknown)=>dbg('power.sync',{message:String(e)},'warn');
  const sync=()=>{
    const c=getConfig().card;
    const mode=runMode(c);
    const key=JSON.stringify([mode,c.stream_inline_tags,c.stream_inline_autogen,c.omni_helper_prompt,c.stream_keywords_enabled,c.stream_batch_size]);
    if(last===key)return;
    last=key;
    const hook=Reflect.get(globalThis,'__OMNI_SYNC_STREAM__');
    if(typeof hook==='function')void Promise.resolve(hook(c)).catch(fail);
    const taps=Reflect.get(globalThis,'__OMNI_WAIT_TAPS__');
    if(taps?.sync)void Promise.resolve(taps.sync()).catch(fail);
    if(mode===previous)return;
    if(previous==='on')void requestJobStop().catch(fail);
    (Reflect.get(globalThis,'__OMNI_DISPLAY_CSS__') as {sync?:()=>void}|undefined)?.sync?.();
    const powerChanged=!previous || (previous==='off') !== (mode==='off');
    previous=mode;
    if(powerChanged){
      powerChatInputs(mode!=='off');
      void syncChatPower().catch(fail);
      omniTts.refreshModule();
    }
    if(mode==='off'){
      omniTts.stop();
      omniSound.player.stopAll();
      void closeViewer().catch(fail);
    }
    void serializeModuleWrite(syncModules).catch(fail);
  };
  Reflect.set(globalThis,'__OMNI_CARD_NOW__',()=>getConfig().card);
  onConfigChange(sync);
  sync();
}
