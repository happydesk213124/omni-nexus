// Only modules created by Omni. Other plugins' enabled IDs must survive every transition.
const ours = new Set(['omni-tts','omni-bgm','omni-sfx','omni-place',
  'omni-inline-tags','omni-nexus-helper','inlay-char-ref','inlay.char_ref',
  'inlay-gallery','inlay.gallery','inlay-inray-display','inlay.inray_display']);
export type RunMode = 'off'|'no-art'|'on';
type Switches = { power?: unknown; illustration_enabled?: unknown };
export function runMode(card?: Switches): RunMode {
  return card?.power === false ? 'off' : card?.illustration_enabled === false ? 'no-art' : 'on';
}
export function illustrationsOn(card: Switches): boolean { return runMode(card) === 'on'; }
let mode: RunMode = 'on';
export function setRunMode(next:RunMode):void { mode=next; }
export function blockedModule(id:unknown, current=mode):boolean {
  // The display module also renders saved pictures. Only its toolbar rules change.
  if (current === 'no-art') return id === 'omni-inline-tags' || id === 'omni-nexus-helper';
  return current==='off' && typeof id==='string' && ours.has(id);
}
export function allowedPatch(patch:Record<string,unknown>):Record<string,unknown> {
  if(mode==='on'||!Array.isArray(patch.enabledModules))return patch;
  return {...patch,enabledModules:patch.enabledModules.filter(id=>!blockedModule(id))};
}
