// Risu callbacks carry coordinates, not native event targets. All host reads
// go through SafeElement methods; only the selected image's URL is inspected.
let nxFloatInputs = [], nxFloatScanTimer = 0, nxFloatScanning = null;
let nxFloatScanAgain = false;
let nxFloatObserver = null, nxFloatWatchRoot=null, nxFloatDirty = true;
let nxFloatReadingIndex=-1, nxFloatStructureDirty=true;
let nxFloatTouchReveal=false;
const nxFloatTouchMedia=globalThis.matchMedia?.('(hover: none)');
function nxFloatTouchOnly(){return !!nxFloatTouchMedia?.matches;}
async function nxFloatWatchChat(h) {
  const existing=await h.root.querySelector('[x-nx-float-watch]');
  if(existing){await omniRelease(existing);return;}
  await nxFloatObserver?.disconnect();
  await omniRelease(nxFloatObserver);await omniRelease(nxFloatWatchRoot);
  // Bottom origin for Risu's reverse scroller, independent of the input bar
  // and older messages. The marker must never take a flex slot.
  const marker = await H(h.doc, 'span', {style:'position:absolute;bottom:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none'});
  await marker.setAttribute('x-nx-float-watch', '1');
  await h.root.appendChild(marker);
  await omniRelease(marker);
  nxFloatWatchRoot=h.root;
  nxFloatObserver = await k.createMutationObserver(records => {void omniRelease(records);nxFloatStructureDirty=true;nxFloatScheduleScan();});
  await nxFloatObserver.observe(h.root, {childList:true});
  nxFloatDirty = true;
}
// Both surfaces use the host document. SafeDOM can return a different proxy for
// the same document, so keep the original for removal and share the pending bind.
const nxDocumentBindings = new Map();
async function nxListenDocument(doc, kind, fn) {
  if (!nxDocumentBindings.has(kind)) {
    const handlers = new Set(), options = true;
    const dispatch = event => {
      for (const handler of handlers) {
        try { handler(event)?.catch?.(error => y('warn',kind,String(error))); }
        catch (error) { y('warn',kind,String(error)); }
      }
    };
    nxDocumentBindings.set(kind,{doc, handlers, options, ready:doc.addEventListener(kind, dispatch, options)});
  }
  const binding = nxDocumentBindings.get(kind);
  binding.handlers.add(fn);
  let id;
  try {
    id = await binding.ready;
    if (id == null) throw Error(kind+' registration failed');
  } catch (error) {
    if (nxDocumentBindings.get(kind) === binding) nxDocumentBindings.delete(kind);
    throw error;
  }
  return async () => {
    if (!binding.handlers.delete(fn) || binding.handlers.size) return;
    if (nxDocumentBindings.get(kind) === binding) nxDocumentBindings.delete(kind);
    await binding.doc.removeEventListener(kind, id, binding.options);
  };
}
// The press may end before SafeDOM returns its listener ID. Each stop owns
// only its registration, including when a second press has already started.
function nxInputGate(doc, kind, fn) {
  let pending;
  return on => {
    if (on && !pending) {
      const task = nxListenDocument(doc, kind, event => { if (pending === task) return fn(event); });
      pending = task;
      task.catch(error => {
        if (pending === task) pending = null;
        y('warn',kind+'.listen',String(error));
      });
    } else if (!on && pending) {
      const task = pending;
      pending = null;
      return task.then(stop => stop()).catch(error => y('warn',kind+'.stop',String(error)));
    }
  };
}
async function nxFloatListen(node, kind, fn, options = {}) {
  const id = await node.addEventListener(kind, fn, options);
  nxFloatInputs.push({node, kind, id, options});
}
async function nxFloatBindInputs(h) {
  nxFloatDoc = h.doc;
  nxFloatChatRoot = h.body;
  const input=globalThis.__OMNI_INPUT__;
  let pressedButton=false;
  const wait = [];
  if(input){
    for(const {node,kind} of nxFloatButtons){
      wait.push(input.listen(node,'pointerdown',()=>{pressedButton=true;}).then(stop=>nxFloatInputs.push({stop})));
      wait.push(input.listen(node,'click',async()=>{
        if(Date.now()<nxFloatSuppressClick)return;
        if(nxFloatTouchReveal){nxFloatTouchReveal=false;return;}
        nxFloatLastTap=null;
        await nxFloatClick(kind);
      }).then(stop=>nxFloatInputs.push({stop})));
    }
    wait.push(input.listen(nxFloatImage,'click',async e=>{
      const pos=nxFloatEvPos(e);
      if(!pos||Date.now()<nxFloatSuppressClick||nxFloatBlocked()||nxFloatHidden)return;
      const doubled=nxFloatDoubleTap(pos);
      nxFloatTouchReveal=false;
      if(nxFloatPvOpen){nxFloatPvOpen=false;await nxFloatApply();return;}
      if(doubled&&!nxFloatCollapsed&&!nxFloatCompact)await nxFloatRevealCurrent();
    }).then(stop=>nxFloatInputs.push({stop})));
  } else wait.push(nxFloatListen(h.body, 'click', async e => {
    const pos = nxFloatEvPos(e);
    if (!pos || Date.now()<nxFloatSuppressClick || !await nxFloatHitSurface(pos.x,pos.y)) return;
    // The tap that only woke the faded controls still counts as a double tap's first.
    const doubled=nxFloatDoubleTap(pos);
    if(nxFloatTouchReveal){nxFloatTouchReveal=false;return;}
    // The button under the tap, from the layout read (no call); asked of Risu only while none stands.
    const known=nxFloatButtonAt(pos.x,pos.y);
    if(known!==null){
      if(known){nxFloatLastTap=null;await nxFloatClick(known);return;}
      // A tap off its buttons puts the picture window's ⋯ list away.
      if(nxFloatPvOpen){nxFloatPvOpen=false;await nxFloatApply();return;}
      // Two taps on the picture: the chat goes to where it is.
      if(doubled && !nxFloatCollapsed && !nxFloatCompact && nxFloatStage && !nxFloatOnCard(pos.x,pos.y) && nxFloatContains(nxFloatHitCache.handles.stage,pos.x,pos.y))await nxFloatRevealCurrent();
      return;
    }
    const refs=omniDomScope();
    try {
    const buttons = await refs.all(await nxFloatRoot.querySelectorAll('[x-nx-float-btn]'));
    const hits=await Promise.all(buttons.map(button=>hitEl(button,pos.x,pos.y)));
    const button=buttons[hits.indexOf(true)];
    if(button){
      const kind=await button.getAttribute('x-nx-float-btn');
      // A card lies over the picture: what is under it is not pressed.
      if(nxFloatOnCard(pos.x,pos.y) && !NX_FLOAT_QUICK_KINDS.includes(kind))return;
      nxFloatLastTap=null;await nxFloatClick(kind);return;
    }
    // Two taps on the picture: the chat goes to where it is.
    if(doubled && !nxFloatCollapsed && !nxFloatCompact && nxFloatStage && !nxFloatOnCard(pos.x,pos.y) && await hitEl(nxFloatStage,pos.x,pos.y))await nxFloatRevealCurrent();
    } finally {await refs.close();}
  }));
  const down=async e => {
    const button=pressedButton;pressedButton=false;
    const pos = nxFloatEvPos(e);
    const pointer=nxFloatPointer={held:true,pos};
    const slack=12,near=nxFloatBounds&&{left:nxFloatBounds.left-slack,right:nxFloatBounds.right+slack,top:nxFloatBounds.top-slack,bottom:nxFloatBounds.bottom+slack,width:nxFloatBounds.width,height:nxFloatBounds.height};
    // The picture window's panel hangs outside the frame ('with'): a press on it is the viewer's too.
    const onPic=!!pos && nxFloatOnPic(pos.x,pos.y);
    if (!pos || t._nxHostInspectOpen || nxFloatBlocked() || nxFloatHidden || (!nxFloatContains(near,pos.x,pos.y) && !onPic)) return;
    if(nxFloatTouchOnly()) {
      nxFloatTouchReveal=nxFloatIdle;nxFloatHovered=false;nxFloatNudgeIdle();
    }
    // A press on a card is the card's (a slider, a list): it never moves the deck.
    if(button||nxFloatOnCard(pos.x,pos.y))return;
    // The picture window's resize corner and handle come before the picture they lie on (a press there moves it).
    const handles=[[nxFloatPv?.resize,'pic-resize'],[nxFloatPv?.handle,'move'],[nxFloatResize,'resize'],[nxFloatIcon,'bubble-move'],[nxFloatHead,'move'],[nxFloatFoldGrip,'move'],[nxFloatStage,'move']];
    // Which handle, from the layout read (no call; the drag starts at once); asked of Risu only while none stands.
    const cached=nxFloatHitsFresh()?nxFloatHitCache.handles:null;
    const hits=cached?[cached.pvresize,cached.pvhandle,cached.resize,cached.icon,cached.head,cached.foldGrip,cached.stage].map(r=>nxFloatContains(r,pos.x,pos.y)):await Promise.all(handles.map(([handle])=>handle?hitEl(handle,pos.x,pos.y):false));
    // Just outside the frame (a fast grab that misses by a few px) still moves it.
    const outside=!nxFloatContains(nxFloatBounds,pos.x,pos.y) && !onPic;
    const edgeX=Math.min(Math.max(pos.x,nxFloatBounds.left),nxFloatBounds.right),edgeY=Math.min(Math.max(pos.y,nxFloatBounds.top),nxFloatBounds.bottom);
    const onIcon=()=>cached?nxFloatContains(cached.icon,edgeX,edgeY):!!nxFloatIcon&&hitEl(nxFloatIcon,edgeX,edgeY);
    // Missed by a few px at the resize corner, it is a resize: as a move, pulling it out to make it bigger dragged the
    // whole viewer instead.
    // (The edge point is on the frame's outer edge; the corner sits inside its border: a few px are allowed.)
    const grow=r=>r&&{left:r.left-4,top:r.top-4,right:r.right+4,bottom:r.bottom+4,width:r.width+8,height:r.height+8};
    const onCorner=()=>cached?nxFloatContains(grow(cached.resize),edgeX,edgeY):!!nxFloatResize&&hitEl(nxFloatResize,edgeX-3,edgeY-3);
    const found=handles[hits.indexOf(true)] || (outside ? [null, await onIcon() ? 'bubble-move' : await onCorner() ? 'resize' : 'move'] : undefined);
    if(found)await nxFloatMaybeDrag(e,found[1],pointer);
  };
  nxFloatMoveListener = nxInputGate(h.doc,'pointermove',nxFloatMoveDrag);
  // Current Risu hosts target the element. On document-only hosts CSS still
  // reveals the deck; entering the page elsewhere must not wake it.
  if (!nxFloatTouchOnly()) for (const kind of ['pointerenter','pointerleave']) {
    wait.push(nxFloatListen(nxFloatRoot,kind,e=>{
      if (kind==='pointerleave') {
        if (nxFloatHovered) { nxFloatHovered=false; nxFloatArmIdle(); }
        return;
      }
      const pos=nxFloatEvPos(e);
      if (!pos || t._nxHostInspectOpen || nxFloatBlocked() || nxFloatHidden) return;
      if(nxFloatContains(nxFloatBounds,pos.x,pos.y) || nxFloatOnCard(pos.x,pos.y) || nxFloatOnPic(pos.x,pos.y)) {
        nxFloatHovered=true; nxFloatNudgeIdle();
      }
    }).catch(error=>nxFloatLog('hover',String(error))));
  }
  const lift=kind=>e=>{
    if(nxFloatPointer)nxFloatPointer.held=false;
    if(nxFloatTouchOnly()) {
      nxFloatHovered=false;
      if(nxFloatPointer?.pos && (nxFloatContains(nxFloatBounds,nxFloatPointer.pos.x,nxFloatPointer.pos.y) || nxFloatOnPic(nxFloatPointer.pos.x,nxFloatPointer.pos.y)))nxFloatArmIdle();
      if(kind==='pointercancel')nxFloatTouchReveal=false;
    }
    // A cancel (the browser taking a fast swipe for itself) says nowhere: its point is often 0,0, and taken as the
    // finger's last place it threw the viewer to the top-left corner (or a resize to its smallest). The drag ends
    // where the last real move left it, and that is kept.
    if(kind==='pointerup')nxFloatMoveDrag(e);
    void nxFloatEndDrag(false);
  };
  if(input)wait.push(input.press(h.doc,nxFloatRoot,down,lift('pointerup'),lift('pointercancel')).then(stop=>nxFloatInputs.push({stop})));
  else {
    wait.push(nxFloatListen(h.body,'pointerdown',down));
    for(const kind of ['pointerup','pointercancel'])wait.push(nxFloatListen(h.body,kind,lift(kind),{capture:true}));
  }
  await Promise.all(wait);
}
function nxFloatTracksPicture() {
  if (!nxFloatRoot || nxFloatHidden || nxFloatBlocked()) return false;
  const state = nxFloatState();
  return state.picShown || (!state.compact && !state.collapsed);
}
let nxFloatScrollStops = null, nxFloatDropping = null;
async function nxFloatStopTracking() {
  clearTimeout(nxFloatScanTimer); nxFloatScanTimer = 0;
  nxFloatScanAgain = false;
  nxFloatDirty = true;
  const stops = nxFloatScrollStops;
  nxFloatScrollStops = null;
  if (!stops) return nxFloatDropping;
  // Finish a pending scan before releasing the SafeDOM handles it owns.
  // Reopening waits for this teardown so the old view cannot drop the new list.
  const pending = nxFloatScanning;
  nxFloatDropping = (async () => {
    await pending?.catch(() => {});
    await Promise.allSettled(stops.map(async stop => (await stop)()));
    await nxFloatDropPosition();
  })().finally(() => { nxFloatDropping = null; });
  return nxFloatDropping;
}
async function nxFloatTrackPicture() {
  if (nxFloatDropping) await nxFloatDropping;
  if (!nxFloatTracksPicture()) return nxFloatStopTracking();
  if (nxFloatScrollStops) return;
  nxFloatShotsStale = nxFloatStructureDirty = nxFloatDirty = true;
  nxFloatNavHold = null;
  const stops = nxFloatScrollStops = [];
  stops.push(nxFloatStartTracking(stops));
  await Promise.allSettled(stops);
}
let nxFloatSignal = null;
const NX_FLOAT_BOX_CSS = 'position:fixed;top:0;left:0;width:2px;height:2px;overflow:hidden;opacity:0;pointer-events:none;scroll-snap-type:y mandatory;overflow-anchor:none;contain:strict';
async function nxFloatStartTracking(stops) {
  const doc = nxFloatDoc, body = nxFloatChatRoot;
  const active = () => nxFloatScrollStops === stops;
  // A legacy SafeElement routes even an element listener to the document.
  if (globalThis.__OMNI_INPUT__?.accept?.() && globalThis.CSS?.supports('animation-timeline: view()')
      && CSS.supports('animation-range: 0px 100px')
      && CSS.supports('view-timeline: --nx-pic block') && CSS.supports('view-timeline-inset: 0px 0px')
      && CSS.supports('timeline-scope: --nx-pic') && CSS.supports('scroll-snap-type: y mandatory')) {
    // CSS moves the box only at picture boundaries. Do not capture the chat's
    // own scroll frames if an older SafeElement redirects listeners to document.
    const supportsEnd = 'onscrollend' in globalThis;
    const options = {capture:!supportsEnd};
    let box, style, id, legacyId;
    const dispose = async () => {
      if (nxFloatSignal?.box === box) nxFloatSignal = null;
      if (id != null) await box.removeEventListener('scroll', id, options).catch(() => {});
      if (legacyId != null) await style.removeEventListener('scrollend', legacyId, true).catch(() => {});
      for (const node of [box,style]) if (node) {
        await node.remove().catch(() => {});
        await omniRelease(node);
      }
    };
    try {
      style = await doc.createElement('style');
      box = await doc.createElement('div');
      await box.setAttribute('x-nx-float-signal','');
      await box.setStyleAttribute(NX_FLOAT_BOX_CSS);
      const onBoundary = () => {
        if (active()) nxFloatScheduleScan(true);
      };
      id = await box.addEventListener('scroll', onBoundary, options);
      if (id == null) throw Error('picture signal registration failed');
      // A style node never scrolls. Only a host redirecting this listener to
      // document will call it, once the non-bubbling scroll gesture ends.
      if (supportsEnd) legacyId = await style.addEventListener('scrollend', onBoundary, true).catch(() => null);
      await body.appendChild(style);
      await body.appendChild(box);
      if (active()) nxFloatSignal = {box,style,dispose,stops};
      return dispose;
    } catch (error) {
      await dispose();
      nxFloatLog('picture.signal', String(error));
    }
  }
  return nxFloatLegacyScroll(stops);
}
async function nxFloatLegacyScroll(stops) {
  if (nxFloatScrollStops !== stops) return async () => {};
  const doc = nxFloatDoc;
  const legacy = await Promise.allSettled([
    nxListenDocument(doc,'scroll',() => nxFloatScheduleScan()),
    nxListenDocument(doc,'scrollend',() => nxFloatScrollEnded())
  ]);
  return async () => { await Promise.allSettled(legacy.filter(r => r.status === 'fulfilled').map(r => r.value())); };
}
function nxFloatScheduleScan(immediate = false) {
  nxFloatDirty = true;
  if (immediate) {
    void nxFloatScan().catch(e => nxFloatLog('scan', String(e)));
    return;
  }
  if (nxFloatScanTimer || !nxFloatScrollStops || !nxFloatTracksPicture()) return;
  nxFloatScanTimer = setTimeout(() => {
    nxFloatScanTimer = 0;
    void nxFloatScan().catch(e => nxFloatLog('scan', String(e)));
  }, 150);
}
async function nxFloatUnbindInputs() {
  await nxFloatStopTracking();
  if(nxFloatPointer)nxFloatPointer.held=false;
  await nxFloatEndDrag(true);
  await nxFloatDropShield();
  nxFloatPointer=null;
  await nxFloatObserver?.disconnect();await omniRelease(nxFloatObserver);nxFloatObserver = null;
  await nxFloatDropPosition();
  await omniRelease(nxFloatWatchRoot);nxFloatWatchRoot=null;
  if (nxFloatDoc) {
    const refs=omniDomScope();
    try {for (const node of await refs.all(await nxFloatDoc.querySelectorAll('[x-nx-float-watch],[x-nx-float-shield]'))) await node.remove();}finally{await refs.close();}
  }
  await nxFloatMoveListener?.(false);
  for (const {node, kind, id, options,stop} of nxFloatInputs.splice(0)) {
    if(stop){await stop();continue;}
    try { await node.removeEventListener(kind, id, options); } catch {}
  }
  await omniRelease(nxFloatChatRoot);
  nxFloatMoveListener = null; nxFloatChatRoot = null; nxFloatDoc = null;
}
async function nxFloatScan() {
  if(!nxFloatScrollStops || !nxFloatTracksPicture())return;
  // A direct read (e.g. pressing a viewer action) consumes the queued scroll
  // read too. Keeping its timer caused a second pass after the button reacted.
  clearTimeout(nxFloatScanTimer);nxFloatScanTimer=0;
  if (nxFloatScanning) { if(nxFloatDirty)nxFloatScanAgain = true; return nxFloatScanning; }
  nxFloatScanning = nxFloatReadPosition().finally(() => {
    nxFloatScanning = null;
    if (nxFloatScanAgain) { nxFloatScanAgain = false;if(nxFloatDirty)nxFloatScheduleScan(!!nxFloatSignal); }
  });
  return nxFloatScanning;
}
function nxFloatHtmlAttr(html, name) {
  const match = new RegExp('(?:^|\\s)' + name + '=["\']([^"\']*)["\']', 'i').exec(html);
  return (match?.[1] || '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
