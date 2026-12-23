// Host writes are ordered, but bridge acknowledgements must not pace dragging.
let nxFloatDragListeners = [], nxFloatDragStarting = false, nxFloatPointer = null;
let nxFloatMovePainting = null, nxFloatMoveDirty = false, nxFloatSuppressClick = 0;
const nxFloatMoveWrites = new Set();
let nxFloatMoveDone = null;
// A transparent page cover under the viewer while it moves: a fast pointer that
// leaves the header crosses no chat element, so hover work never competes.
let nxFloatShield = null, nxFloatShielded = false;
async function nxFloatCover(on) {
  if (nxFloatShielded === on || !nxFloatDoc || !nxFloatChatRoot) return;
  nxFloatShielded = on;
  // TTS defers its chat scans while any floating viewer is dragged.
  globalThis.__OMNI_VIEWER_DRAGGING__ = on;
  // Bursty bridge input: glide between moves while dragging; cleared before commit.
  if (nxFloatRoot) void nxFloatRoot.setStyle('transition', on ? 'transform 8ms linear' : '').catch(() => {});
  try {
    if (!nxFloatShield) {
      nxFloatShield = await H(nxFloatDoc, 'div', {style:'position:fixed;inset:0;z-index:939;display:none;background:transparent;cursor:grabbing;touch-action:none;'});
      await nxFloatShield.setAttribute('x-nx-float-shield', '1');
      await nxFloatChatRoot.appendChild(nxFloatShield);
    }
    await nxFloatShield.setStyle('display', nxFloatShielded ? 'block' : 'none');
  } catch (e) { nxFloatLog('drag', String(e)); }
}
async function nxFloatDropShield() {
  nxFloatShielded = false;
  const shield = nxFloatShield; nxFloatShield = null;
  try { await shield?.remove(); } catch {}
  await omniRelease(shield);
}
function nxFloatEvPos(ev) {
  const x = ev?.clientX ?? ev?.pageX, y = ev?.clientY ?? ev?.pageY;
  return Number.isFinite(x) && Number.isFinite(y) ? {x, y} : null;
}
function nxFloatMoveDrag(ev) {
  const p = nxFloatEvPos(ev), d = nxFloatDrag;
  // Exactly 0,0 far from where the drag began is no finger: a cancelled touch, or a release Risu could not place. Taken,
  // it threw the viewer to the top-left corner.
  if (p && p.x === 0 && p.y === 0 && d && Math.hypot(d.sx, d.sy) > 40) return;
  if (p && nxFloatPointer) nxFloatPointer.pos = p;
  if (!p || !d || d.ending) return;
  if (Math.hypot(p.x-d.sx,p.y-d.sy)>4) d.moved=true;
  if (!d.moved) return;
  void nxFloatCover(true);
  d.pos=p; nxFloatMoveDirty=true;
  void nxFloatPaintMove();
}
function nxFloatPaintMove() {
  if(nxFloatMoveDirty && nxFloatDrag && nxFloatMoveWrites.size<16) {
    // A hidden iframe cannot use rAF, and mobile browsers throttle its timers.
    // Send on the input callback; retain only the latest position if the host stalls.
    if(!nxFloatMovePainting)nxFloatMovePainting=new Promise(resolve=>{nxFloatMoveDone=resolve;});
    nxFloatMoveDirty=false;
    const d=nxFloatDrag,p=d.pos,dx=p.x-d.sx,dy=p.y-d.sy,vp=nxFloatViewport();
    let work;
    if(d.kind==='pic-resize') {
      // 그림 창 'with': the picture's corner away from the deck; its height follows its width.
      nxFloatPvW=Math.min(vp.w-16,Math.max(160,Math.round(d.pw+(d.side==='right'?dx:-dx))));
      const state=nxFloatState();
      work=nxFloatStyle(nxFloatStage,nxFloatPvStageCss(state,nxFloatFrame(state)));
    } else if(d.kind==='resize' && nxFloatPicMode()==='alone') {
      // 그림 창만: the frame is the picture, as tall as its width makes it.
      const {w,h}=nxFloatPvFrame({w:Math.min(vp.w-d.left,Math.max(160,d.w+dx))},vp);
      nxFloatGeo={...d.geo,w,h};
      work=Promise.all([nxFloatRoot.setStyle('width',w+'px'),nxFloatRoot.setStyle('height',h+'px')]);
    } else if(d.kind==='resize') {
      nxFloatGeo={...d.geo,w:Math.min(vp.w-d.left,Math.max(240,d.w+dx)),h:Math.min(vp.h-d.top,Math.max(320,d.h+dy))};
      work=Promise.all([nxFloatRoot.setStyle('width',nxFloatGeo.w+'px'),nxFloatRoot.setStyle('height',nxFloatGeo.h+'px')]);
    } else {
      const left=Math.max(0,Math.min(vp.w-d.visibleW,d.left+dx));
      const top=Math.max(0,Math.min(vp.h-d.visibleH,d.top+dy));
      if(d.kind==='bubble-move')nxFloatIconGeo={left,top};
      else nxFloatGeo={...d.geo,left,top};
      work=nxFloatRoot.setStyle('transform',`translate3d(${left-d.left}px,${top-d.top}px,0)`);
    }
    const write=Promise.resolve(work).catch(e=>nxFloatLog('drag',String(e))).finally(()=>{
      nxFloatMoveWrites.delete(write);
      if(nxFloatMoveDirty && nxFloatDrag)nxFloatPaintMove();
      if(!nxFloatMoveWrites.size) {
        const done=nxFloatMoveDone;
        nxFloatMovePainting=null;nxFloatMoveDone=null;done?.();
      }
    });
    nxFloatMoveWrites.add(write);
  }
  return nxFloatMovePainting || Promise.resolve();
}
async function nxFloatMaybeDrag(ev, kind, pointer=nxFloatPointer) {
  if (!nxFloatRoot || nxFloatBlocked() || nxFloatHidden || nxFloatDrag || nxFloatDragStarting || (ev?.button != null && ev.button !== 0)) return;
  const pos=nxFloatEvPos(ev); if(!pos)return;
  nxFloatDragStarting=true;
  try {
    // A press on a button is the button's, never a drag: told from the layout read with no call, so the drag starts
    // at once; asked of Risu (every button measured) only while no reading stands.
    // The resize corner lies over the corner of a deck button: pressed there, it is the corner's (no button is asked).
    const known=globalThis.__OMNI_INPUT__?'':kind==='resize'||kind==='pic-resize'?(nxFloatHitsFresh()?'':undefined):nxFloatButtonAt(pos.x,pos.y);
    if(known) return;
    if(known===undefined) await nxFloatPainting;
    if(known===null) {
      const refs=omniDomScope();
      try {
        const buttons=await refs.all(await nxFloatRoot.querySelectorAll('[x-nx-float-btn]'));
        if((await Promise.all(buttons.map(button=>hitEl(button,pos.x,pos.y)))).some(Boolean))return;
      } finally {await refs.close();}
      // With no layout read, a render under way may still move the frame: its bounds are waited for.
      await nxFloatPainting;
    }
    // With one read, the drag starts now: a render still queued behind other work (a stream's) leaves the frame to the
    // drag (nxFloatRender), and waiting for it lost the drag whenever the finger lifted first.
    const rect=nxFloatBounds || await nxFloatRoot.getBoundingClientRect();
    if(!pointer?.held || pointer!==nxFloatPointer || nxFloatBlocked())return;
    const saved=nxFloatGeo || {left:60,top:60,w:360,h:560};
    // A resize holds the corner it does not drag where the frame is drawn. The saved place can lie lower than that (the
    // frame is lifted to fit the screen when the place plus its height runs past the bottom): resized from the saved
    // place, the frame dropped toward it with every change of height, a jump across the screen when it was far.
    const geo=kind==='resize'?{...saved,left:rect.left,top:rect.top}:saved;
    // A picture resize starts from the picture as drawn, on the side it hangs.
    const pv=kind==='pic-resize'?nxFloatPvPlace(nxFloatFrame(nxFloatState())):null;
    nxFloatDrag={kind,sx:pos.x,sy:pos.y,left:rect.left,top:rect.top,w:geo.w,h:geo.h,geo,visibleW:rect.width,visibleH:rect.height,moved:false,pos,pw:pv?.w,side:pv?.side};
    nxFloatMoveListener?.(true);
    // From the grab on, the whole screen is the handle (the cover sits just
    // under the viewer), so outrunning the frame never drops onto the chat.
    void nxFloatCover(true);
    clearTimeout(nxFloatIdleTimer);
    nxFloatMoveDrag({clientX:pointer.pos.x,clientY:pointer.pos.y});
  } finally {nxFloatDragStarting=false;}
}
async function nxFloatEndDrag(cancel=false) {
  void nxFloatMoveListener?.(false);
  const d=nxFloatDrag; if(!d)return;
  if(d.ending)return d.ending;
  return d.ending=(async()=>{
    if(d.moved)nxFloatMoveDirty=true;
    await nxFloatPaintMove();
    nxFloatDrag=null;nxFloatMoveDirty=false;
    void nxFloatCover(false);
    if(d.moved)nxFloatSuppressClick=Date.now()+400;
    nxFloatStyleCache.delete(nxFloatRoot); // Commit left/top after all transforms have reached the host.
    await nxFloatApply();
    if(nxFloatDirty)nxFloatScheduleScan();
    if(!cancel) {
      if(d.kind==='bubble-move') {
        if(!d.moved)await nxFloatSetTucked(false);
        else nxFloatIconGeo=await saveViewerIconGeo(nxFloatIconGeo);
      } else if(d.kind==='pic-resize') { if(d.moved)nxFloatPvSave(); }
      else if(d.moved)await qt(nxFloatGeo);
    }
    nxFloatArmIdle();
  })();
}
