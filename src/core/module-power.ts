// Display renders pictures already saved in chat. Neither its ID nor its legacy
// namespace belongs in the suspend list, even when restoring an older snapshot.
const switched = new Set(['omni-tts','omni-bgm','omni-sfx','omni-place',
  'omni-inline-tags','omni-nexus-helper','inlay-char-ref','inlay.char_ref',
  'inlay-gallery','inlay.gallery']);
export type RunMode = 'off'|'no-art'|'on';
type Switches = { power?: unknown; illustration_enabled?: unknown };
export function runMode(card?: Switches): RunMode {
  return card?.power === false ? 'off' : card?.illustration_enabled === false ? 'no-art' : 'on';
}
export function illustrationsOn(card: Switches): boolean { return runMode(card) === 'on'; }
let mode: RunMode = 'on';
export function powerOff(): boolean { return mode === 'off'; }
export function setRunMode(next:RunMode):void { mode=next; }
export function blockedModule(id:unknown, current=mode):boolean {
  // The display module also renders saved pictures. Only its toolbar rules change.
  if (current === 'no-art') return id === 'omni-inline-tags' || id === 'omni-nexus-helper';
  return current==='off' && typeof id==='string' && switched.has(id);
}
export function allowedPatch(patch:Record<string,unknown>):Record<string,unknown> {
  if(mode==='on'||!Array.isArray(patch.enabledModules))return patch;
  return {...patch,enabledModules:patch.enabledModules.filter(id=>!blockedModule(id))};
}
