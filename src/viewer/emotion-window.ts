import { loadPortraitPlace, savePortraitPlace } from '../storage/portrait-place';
import { silhouette } from '../domain/emotion/silhouette';
import type { TtsCharacterGender } from '../core/tts-types';
import { addChatCover, viewerCovering, omniWindowUp } from '../services/viewer-presence';
import { quiet, release } from './safe-dom';
import { bindButtons, directInput, pressAt } from '../services/host-input';
import { hostMotion, type HostPoint } from '../tts-ui/host-utils';

export interface Portrait {
  name: string; face: string; gender?: TtsCharacterGender; src?: string;
  action: '외형 생성' | '감정 생성' | '리롤' | ''; message?: string;
}
type Action = 'make' | 'sheet' | 'close';
const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const clamp = (n: number, hi: number) => Math.max(0, Math.min(n, hi));
const heightOf = (width: number) => Math.round(width * 1.22);
type Box = { left: number; top: number; width: number; height: number };

export function resizePortrait(from: Box, area: Box, nw: boolean, dx: number, dy: number): Box {
  const right = from.left + from.width, bottom = from.top + from.height;
  const roomX = nw ? right - area.left : area.left + area.width - from.left;
  const roomY = nw ? bottom - area.top : area.top + area.height - from.top;
  const delta = (dx + dy * 1.22) / (1 + 1.22 ** 2);
  const width = Math.floor(Math.min(roomX, roomY / 1.22, Math.max(174, from.width + (nw ? -delta : delta))));
  const height = heightOf(width);
  return { left: nw ? right - width : from.left, top: nw ? bottom - height : from.top, width, height };
}

const grip = 'position:absolute;width:24px;height:24px;background:repeating-linear-gradient(135deg,transparent 0 4px,#fff 4px 6px);clip-path:polygon(100% 0,100% 100%,0 100%);filter:drop-shadow(0 1px 2px #000)';
const dark = 'background:#17161bdd;color:white;border-radius:18px;';
export function portraitHtml(p: Portrait, mini: boolean, full: boolean): string {
  const pic = p.src ? '<img alt="" draggable="false" style="width:100%;height:100%;object-fit:' + (mini ? 'cover;object-position:top' : 'contain') + '" src="' + escape(p.src) + '">' : silhouette(p.gender);
  if (mini) return pic;
  const roll = p.action === '리롤';
  return pic + '<div data-portrait-controls style="position:absolute;inset:0;opacity:var(--portrait-controls,1);transition:opacity .25s;pointer-events:none">' + (full ? '' : `<i style="${grip};top:8px;left:8px;transform:rotate(180deg)"></i><i style="${grip};bottom:8px;right:8px"></i>`)
    + `<div style="${dark}position:absolute;right:4px;top:4px;display:flex;font:20px/34px sans-serif;text-align:center">
      ${full ? '' : '<span data-portrait-button style="width:34px;pointer-events:auto;cursor:pointer">⌄</span>'}<span data-portrait-button style="width:34px;pointer-events:auto;cursor:pointer">${full ? '↙' : '⛶'}</span><span data-portrait-button style="width:34px;pointer-events:auto;cursor:pointer">×</span></div>
      <div data-portrait-character data-portrait-button style="pointer-events:auto;cursor:pointer;${dark}position:absolute;left:6px;bottom:8px;width:min(74px,32%);box-sizing:border-box;padding:6px;border-radius:10px;text-align:center;font:600 12px/18px sans-serif;overflow:hidden;white-space:nowrap;text-overflow:ellipsis"><span style="display:block;overflow:hidden;text-overflow:ellipsis">${escape(p.name)}</span><span style="display:block;overflow:hidden;text-overflow:ellipsis;color:#f2c370">${escape(p.face)} ›</span></div>`
    + (p.message ? `<div style="${dark}position:absolute;left:8%;width:84%;top:46%;padding:6px;box-sizing:border-box;text-align:center;font:13px/18px sans-serif">${escape(p.message)}</div>` : '')
    + (p.action ? `<div data-portrait-button style="pointer-events:auto;cursor:pointer;position:absolute;left:50%;bottom:6px;transform:translateX(-50%);color:white;text-shadow:0 1px 3px black;text-align:center;font:600 12px/18px sans-serif;white-space:nowrap"><div style="margin:auto;border-radius:50%;width:39px;font:24px/39px sans-serif;text-shadow:none;${roll ? 'background:#18161de0;color:#ffd16e' : 'background:#5add9b;color:#10291d'}">${roll ? '↻' : p.action === '외형 생성' ? '＋' : '✦'}</div>${p.action}</div>` : '') + '</div>';
}

// The host forwards coordinates, not event targets. Keep hit areas in the same CSS pixels as the markup.
export async function mountPortrait(doc: SafeDocument, action: (what: Action) => void) {
  const body = await doc.querySelector('body');
  if (!body) throw new Error('채팅 화면을 찾지 못했어요.');
  const root = await doc.createElement('div'), node = await doc.createElement('div');
  await root.setAttribute('x-omni-emotion', '1');
  const rootStyle = 'position:fixed;inset:0;z-index:44;pointer-events:none;overflow:hidden';
  await root.setStyleAttribute(rootStyle);
  await root.appendChild(node);
  await body.appendChild(root);
  await release(body);
  let area = await root.getBoundingClientRect();
  const saved = await loadPortraitPlace().catch(() => undefined);
  const width = Math.floor(saved ? Math.min(saved.width, area.width, area.height/1.22) : Math.min(320, area.width * .65, area.height * .55));
  const height = heightOf(width);
  // Fractions of the available travel keep a corner anchored across screen sizes.
  let normal = { width, height,
    left: saved ? Math.round(saved.x * (area.width-width)) : Math.max(0,area.width-width-12),
    top: saved ? Math.round(saved.y * (area.height-height)) : Math.max(0,area.height-height-96) };
  const remember = () => savePortraitPlace({
    x: clamp(normal.left / Math.max(1,area.width-normal.width),1),
    y: clamp(normal.top / Math.max(1,area.height-normal.height),1),
    width: normal.width,
  });
  let covered = false;
  let mini = false, full = false, bare = false, current: Portrait | undefined, dead = false;
  let drag: { from: Box; x: number; y: number; mode: string; moved: boolean } | undefined;
  let stopPress:(()=>Promise<void>)|undefined;
  const events: [string,string][] = [];
  const box = () => full ? area : mini ? { left:normal.left+normal.width-64, top:normal.top+normal.height-64, width:64, height:64 } : normal;
  const inside = (x:number,y:number) => {
    const b = box();
    return !dead && !covered && !!current && x>=b.left && y>=b.top && x<b.left+b.width && y<b.top+b.height;
  };
  const uncover = addChatCover(inside);
  let cursor = 'grab';
  let scheduled = false;
  const position = async () => {
    if (scheduled || dead) return;
    scheduled = true;
    try {
      let css = '';
      while (!dead) {
        const b = box();
        const next = `position:absolute;pointer-events:auto;touch-action:none;user-select:none;overflow:hidden;cursor:${cursor};left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px;border-radius:${mini?'50%':full?'0':'16px'};background-color:${bare?'transparent':'rgba(0,0,0,.35)'};--portrait-controls:${bare?0:1};transition:background-color .25s;filter:drop-shadow(0 4px 9px #0005)`;
        if (next === css) break;
        css = next;
        await node.setStyleAttribute(css);
      }
    } finally { scheduled = false; }
  };
  let button:string|undefined, stopButtons:(()=>Promise<void>)|undefined, paintWork=Promise.resolve();
  const paint = () => paintWork=paintWork.catch(()=>{}).then(async()=>{
    if (!current || dead) return;
    await stopButtons?.(); stopButtons=undefined;
    const names=[...(!full?['mini']:[]),'full','close','sheet',...(current.action?['make']:[])];
    await Promise.all([position(),node.setInnerHTML(portraitHtml(current,mini,full))]);
    if(directInput()&&!mini&&!dead)
      stopButtons=await bindButtons(node,'[data-portrait-button]',names,'pointerdown',name=>{button=name;});
  });
  // Keep the picture mounted through the fade. Only interaction restarts the clock.
  let idle: ReturnType<typeof setTimeout> | undefined;
  const reveal = () => {
    clearTimeout(idle);
    if (bare) {
      bare = false;
      void position().catch(()=>{});
    }
    if (!mini && !drag && !dead) idle = setTimeout(() => {
      if (dead || drag || mini) return;
      bare = true;
      void position().catch(()=>{});
    }, 3000);
  };
  const hit = (e: HostPoint) => {
    const b = box(), x = e.clientX-b.left, y = e.clientY-b.top, right=b.width-x, bottom=b.height-y;
    let mode = bare ? 'reveal' : 'art';
    if (!mini && !bare) {
      if (!full && x<42 && y<42) mode='nw';
      else if (!full && right<42 && bottom<42) mode='se';
      else if (y<42 && right<38) mode='close';
      else if (y<42 && right<72) mode='full';
      else if (!full && y<42 && right<106) mode='mini';
      else if (bottom>=8 && bottom<56 && x>=6 && x<6+Math.min(74,b.width*.32)) mode='sheet';
      else if (current?.action && bottom<70 && Math.abs(x-b.width/2)<32) mode='make';
    }
    return mode;
  };
  const hover = (e: HostPoint) => {
    const mode = hit(e);
    const next = mode === 'nw' || mode === 'se' ? 'nwse-resize'
      : mode === 'art' && !full && !mini ? 'grab' : 'pointer';
    if (cursor === next) return;
    cursor = next;
    void position().catch(()=>{});
  };
  const down = (e: HostPoint) => {
    const pressed=button; button=undefined;
    if (viewerCovering() || omniWindowUp() || !inside(e.clientX,e.clientY)) return;
    drag={from:{...box()},x:e.clientX,y:e.clientY,mode:(!bare && pressed) || hit(e),moved:false};
    motion(true);
    reveal();
  };
  const move = (e: HostPoint) => {
    if (!drag) {
      if (inside(e.clientX,e.clientY) && !viewerCovering() && !omniWindowUp()) {
        if (!mini) reveal();
        hover(e);
      } else void motion(false);
      return;
    }
    const {from,x,y,mode}=drag, dx=e.clientX-x, dy=e.clientY-y;
    if (!drag.moved && Math.hypot(dx,dy)<5) return;
    drag.moved=true;
    if (full) return;
    if (mode==='art'||mode==='reveal') cursor='grabbing';
    if (mode==='nw'||mode==='se') normal=resizePortrait(from,area,mode==='nw',dx,dy);
    else if (mode==='art'||mode==='reveal') {
      normal.left=clamp(from.left+dx,area.width-from.width)+from.width-normal.width;
      normal.top=clamp(from.top+dy,area.height-from.height)+from.height-normal.height;
    }
    void position().catch(()=>{});
  };
  const motion = hostMotion(doc,move);
  const enter = (e:HostPoint) => {
    if (drag || !inside(e.clientX,e.clientY) || viewerCovering() || omniWindowUp()) return;
    motion(true);
    move(e);
  };
  const up = (e:HostPoint) => {
    if (!drag) return;
    move(e);
    const {mode,moved}=drag;
    drag=undefined;
    if (!inside(e.clientX,e.clientY) || globalThis.matchMedia?.('(hover: none)').matches) void motion(false);
    if (dead) return;
    hover(e);
    if (moved && !full && ['art','reveal','nw','se'].includes(mode)) remember();
    if (moved || mode==='reveal' || !inside(e.clientX,e.clientY)) { reveal(); return; }
    if (mode==='make'||mode==='sheet'||mode==='close') { reveal(); action(mode); return; }
    if (mini) { mini=false; normal.left=clamp(normal.left,area.width-normal.width);normal.top=clamp(normal.top,area.height-normal.height); }
    else if (mode==='mini') mini=true;
    else if (mode==='full'||full) full=!full;
    else { reveal(); return; }
    reveal();
    hover(e);
    void paint().catch(()=>{});
  };
  let hoverId: string | undefined;
  const dispose = async () => {
    dead=true;clearTimeout(idle);uncover();
    await motion(false);
    await stopPress?.();
    await paintWork.catch(()=>{});await stopButtons?.();
    if (hoverId) await quiet(node.removeEventListener('mouseover',hoverId));
    await Promise.all(events.splice(0).map(([type,id])=>quiet(doc.removeEventListener(type,id))));
    await quiet(root.remove());await release(node);await release(root);
  };
  try {
    hoverId = await node.addEventListener('mouseover',enter);
    const cancel=()=>{void motion(false);if(drag){drag=undefined;reveal();}};
    if(directInput())stopPress=await pressAt(doc,node,down,up,cancel);
    else for (const [type,fn] of Object.entries({pointerdown:down,pointerup:up,pointercancel:cancel}))
      events.push([type,await doc.addEventListener(type,fn)]);
  } catch (error) { await dispose(); throw error; }
  const fit = async () => {
    const next = await root.getBoundingClientRect();
    if (dead || !next.width || !next.height) return;
    area=next;
    if (normal.width>area.width || normal.height>area.height) {
      normal.width = Math.floor(Math.min(area.width,area.height/1.22));
      normal.height = heightOf(normal.width);
    }
    if (!mini) {normal.left=clamp(normal.left,area.width-normal.width);normal.top=clamp(normal.top,area.height-normal.height);}
  };
  return { dispose, inside, async cover(on: boolean) {
    if (dead || covered === on) return;
    covered = on;
    if (on) { drag = undefined; await motion(false); }
    else { await fit(); await position(); }
    if (!dead) await root.setStyleAttribute(rootStyle + (covered ? ';visibility:hidden' : ''));
  }, async show(p: Portrait) {
    await fit();
    if (dead) return;
    if (!current) reveal();
    current=p;await paint();
  }};
}
