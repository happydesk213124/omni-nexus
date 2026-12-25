// Only modules created by Omni. Other plugins' enabled IDs must survive every transition.
const ours = new Set(['omni-tts','omni-bgm','omni-sfx','omni-place',
  'omni-inline-tags','omni-nexus-helper','inlay-char-ref','inlay.char_ref',
  'inlay-gallery','inlay.gallery','inlay-inray-display','inlay.inray_display']);
export type RunMode = 'off'|'on';
let mode: RunMode = 'on';
export function setRunMode(next:RunMode):void { mode=next; }
export function blockedModule(id:unknown, current=mode):boolean {
  return current==='off' && typeof id==='string' && ours.has(id);
}
export function allowedPatch(patch:Record<string,unknown>):Record<string,unknown> {
  if(mode==='on'||!Array.isArray(patch.enabledModules))return patch;
  return {...patch,enabledModules:patch.enabledModules.filter(id=>!blockedModule(id))};
}
