// Only modules created by Omni. Other plugins' enabled IDs must survive every transition.
const audio = new Set(['omni-tts','omni-bgm','omni-sfx','omni-place']);
const ours = new Set([...audio,'omni-inline-tags','omni-nexus-helper','inlay-char-ref','inlay.char_ref',
  'inlay-gallery','inlay.gallery','inlay-inray-display','inlay.inray_display']);
export type RunMode = 'off'|'lite'|'full';
let mode: RunMode = 'full';
export function setRunMode(next:RunMode):void { mode=next; }
export function blockedModule(id:unknown, current=mode):boolean {
  return typeof id==='string' && (current==='off'?ours.has(id):current==='lite' && audio.has(id));
}
export function allowedPatch(patch:Record<string,unknown>):Record<string,unknown> {
  if(mode==='full'||!Array.isArray(patch.enabledModules))return patch;
  return {...patch,enabledModules:patch.enabledModules.filter(id=>!blockedModule(id))};
}
