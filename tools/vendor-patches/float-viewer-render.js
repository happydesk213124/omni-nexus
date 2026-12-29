// Where a card goes: over the picture's foot while the picture is up (the frame's height stands), else out of the
// frame, above the mini bar while there is room over it and under the rows when there is not. Either way the mini
// bar and the two rows stay exactly where they are.
function nxFloatCardPlace(state, top, height) {
  const vp = nxFloatViewport();
  if (!state.card || state.compact || state.iconfold) return null;
  if (state.pic !== 'off') return nxFloatPvCardPlace(state, nxFloatFrame(state));
  if (!state.collapsed) return {where: 'in', max: Math.max(120, height - NX_FLOAT_DECK_H - 8)};
  const above = top - 8, below = vp.h - (top + height) - 8;
  return above >= 170 || above >= below ? {where: 'above', max: Math.max(120, Math.min(above, Math.round(vp.h * .6)))} : {where: 'below', max: Math.max(120, Math.min(below, Math.round(vp.h * .6)))};
}
function nxFloatFrame(state) {
  // The frame's place and size for a state: what nxFloatRootCss writes and what the card is laid against.
  const vp = nxFloatViewport(), clamp = (value, max) => Math.min(Math.max(Math.round(value), 0), Math.max(0, max));
  if (state.iconfold) {
    const g = nxFloatIconGeo || { left: 120, top: 120 };
    return {left: clamp(g.left, vp.w - 52), top: clamp(g.top, vp.h - 52), w: 52, h: 52};
  }
  const geo = nxFloatGeo || { left: 60, top: 60, w: 360, h: 560 };
  if (state.compact) { const w = Math.min(220, vp.w - 16); return {left: clamp(geo.left, vp.w - w), top: clamp(geo.top, vp.h - 42), w, h: 42}; }
  // 그림 창만: the frame is the picture, its height the picture's for its width.
  if (state.pic === 'alone') { const {w, h} = nxFloatPvFrame(geo, vp); return {left: clamp(geo.left, vp.w - w), top: clamp(geo.top, vp.h - h), w, h}; }
  if (state.collapsed) { const w = Math.min(280, vp.w - 16), h = NX_FLOAT_DECK_H + 2; return {left: clamp(geo.left, vp.w - w), top: clamp(geo.top, vp.h - h), w, h}; }
  const w = Math.min(vp.w - 16, Math.max(240, Math.round(geo.w || 360))), h = Math.min(vp.h - 16, Math.max(320, Math.round(geo.h || 560)));
  return {left: clamp(geo.left, vp.w - w), top: clamp(geo.top, vp.h - h), w, h};
}
function nxFloatRootCss(state) {
  // Single builder for the root frame: geometry, the theme's tokens and the idle look.
  // (No classList on SafeElement, so every state goes inline.)
  // z-index 940 puts it over the chat and 옴니 뷰어 (45). It stays under Omni's settings (Risu's plugin frame, 1000) and
  // under 크게보기 (100001), so those cover it and it never has to hide for them. See nxFloatAway.
  const f = nxFloatFrame(state), theme = nxFloatTheme(), base = `position:fixed;left:${f.left}px;top:${f.top}px;z-index:940;pointer-events:auto;${theme}`;
  if (state.iconfold) return `${base}width:52px;height:52px;border-radius:50%;overflow:hidden;cursor:grab;display:flex;align-items:center;justify-content:center;`;
  // Idle with the picture up, only the picture is left; with it away the deck dims.
  // (With the picture hanging off the deck, nothing dims: the picture would dim with it.)
  const idle = !state.idle || state.picShown ? '' : !state.collapsed && !state.compact ? 'background:transparent;border-color:transparent;box-shadow:none;' : 'opacity:.4;';
  if (state.compact) return `${base}width:${f.w}px;display:flex;flex-direction:column;${idle}`;
  // 그림 창만: nothing around the picture, and it never dims (its buttons show on a hover or a tap instead).
  if (state.pic === 'alone') return `${base}width:${f.w}px;height:${f.h}px;display:flex;flex-direction:column;background:#000;`;
  const place = nxFloatCardPlace(state, f.top, f.h);
  // A card laid out of the frame is one panel with it: the corners between them are square.
  const radius = place?.where === 'above' ? 'border-radius:0 0 18px 18px;' : place?.where === 'below' ? 'border-radius:18px 18px 0 0;' : '';
  if (state.collapsed) return `${base}width:${f.w}px;display:flex;flex-direction:column;${radius}${idle}`;
  return `${base}width:${f.w}px;height:${f.h}px;max-height:calc(100vh - 20px);display:flex;flex-direction:column;${idle}`;
}
function nxFloatState(idle = nxFloatIdle) {
  const compact = !!nxFloatCompact, pic = nxFloatPicMode();
  // 그림 창: 'with' lays the frame out as the deck with the picture folded away (the picture hangs beside it while
  // 그림 is on); 'alone' always has the picture (− folds the window to its mark instead).
  const collapsed = pic === 'with' ? true : pic === 'alone' ? false : !!nxFloatCollapsed;
  const picShown = pic === 'with' ? !nxFloatCollapsed && !compact : pic === 'alone' ? !compact : false;
  return {collapsed, compact, iconfold: compact && nxFloatMode() === 'bubble', idle, card: nxFloatCard, pic, picShown};
}
// SafeElement calls cross Risu's bridge; unchanged chrome must cost no writes.
const nxFloatStyleCache = new WeakMap(), nxFloatTextCache = new WeakMap(), nxFloatHtmlCache = new WeakMap(), nxFloatOverlayCache = new WeakMap();
let nxFloatRenderDirty = false, nxFloatRenderPending = null, nxFloatBounds = null;
async function nxFloatStyle(el, css) {
  if (!el || nxFloatStyleCache.get(el) === css) return;
  nxFloatStyleCache.set(el, css);
  try { await el.setStyleAttribute(css); }
  catch(error) { nxFloatStyleCache.delete(el); throw error; }
}
async function nxFloatText(el, value) {
  if (!el || nxFloatTextCache.get(el) === value) return;
  nxFloatTextCache.set(el, value);
  try { await el.setTextContent(value); }
  catch(error) { nxFloatTextCache.delete(el); throw error; }
}
async function nxFloatHtml(el, value) {
  if (!el || nxFloatHtmlCache.get(el) === value) return;
  nxFloatHtmlCache.set(el, value);
  try { await el.setInnerHTML(value); }
  catch(error) { nxFloatHtmlCache.delete(el); throw error; }
}
function nxFloatContains(rect, x, y) {
  return !!rect && rect.width > 0 && rect.height > 0 && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}
function nxFloatApply() {
  nxFloatRenderDirty = true;
  if (!nxFloatRenderPending) {
    nxFloatRenderPending = nxFloatPainting.catch(()=>{}).then(async()=>{
      while (nxFloatRenderDirty) { nxFloatRenderDirty = false; await nxFloatRender(); }
    }).finally(()=>{nxFloatRenderPending=null;nxFloatScheduleHits();});
    nxFloatPainting = nxFloatRenderPending;
  }
  return nxFloatRenderPending;
}
// Where the viewer's buttons and handles are, read once its layout changes, never at a press: a press or a tap on it
// is told from this with no call. Each press measured every one of its 26-31 buttons before, a round trip each,
// some 50 before a drag could start (on a busy bridge the finger was up first and the drag never began), and a tap
// measured them all again. The idle fade moves nothing, so it is left out of the layout's key. Until the new layout
// is read (or with none read yet) a press asks Risu as before.
let nxFloatHitCache = null, nxFloatHitKey = '', nxFloatHitMeasuring = null, nxFloatHitTimer = 0;
// Read a moment after the last render of a burst, out of the way of a mount's own calls.
function nxFloatScheduleHits() {
  clearTimeout(nxFloatHitTimer);
  nxFloatHitTimer = setTimeout(() => { nxFloatHitTimer = 0; void nxFloatMeasureHits().catch(() => {}); }, 120);
}
function nxFloatLayoutKey() {
  if (!nxFloatRoot || nxFloatHidden || nxFloatBlocked()) return '';
  const sound = nxFloatSound();
  // ‹ › show or not (a count's width shifts them a few px only: no new reading for each picture).
  return JSON.stringify([nxFloatRootCss(nxFloatState(false)), nxFloatMode(), nxFloatCard, nxFloatCardRev, nxFloatNavIds.length > 1, !!sound.voice, !!sound.music,
    nxFloatViewportSize.w, nxFloatViewportSize.h, nxFloatPicMode(), nxFloatCollapsed, nxFloatPvOpen, nxFloatPvW, nxFloatAspect, !!nxFloatJobText()]);
}
function nxFloatHitsFresh() { const key = nxFloatLayoutKey(); return !!key && !!nxFloatHitCache && nxFloatHitKey === key; }
function nxFloatBox(r) { return r && r.width > 0 && r.height > 0 ? {left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height} : null; }
function nxFloatMeasureHits() {
  const key = nxFloatLayoutKey();
  if (!key || nxFloatDrag || (nxFloatHitCache && nxFloatHitKey === key)) return Promise.resolve();
  if (nxFloatHitMeasuring) return nxFloatHitMeasuring;
  nxFloatHitMeasuring = (async () => {
    const box = node => node ? Promise.resolve(node.getBoundingClientRect()).then(nxFloatBox, () => null) : Promise.resolve(null);
    const buttons = globalThis.__OMNI_INPUT__ ? [] : nxFloatButtons.slice(), handles = [nxFloatResize, nxFloatIcon, nxFloatHead, nxFloatFoldGrip, nxFloatStage, nxFloatPv?.handle, nxFloatPv?.resize];
    // All asked at once: one pass of the bridge, not one wait per button.
    const [rects, handleRects] = await Promise.all([Promise.all(buttons.map(b => box(b.node))), Promise.all(handles.map(box))]);
    // Laid out anew meanwhile (or moved): this reading is of no layout that still stands.
    if (key !== nxFloatLayoutKey() || nxFloatDrag) return;
    nxFloatHitCache = {buttons: buttons.map((b, i) => ({kind: b.kind, r: rects[i]})).filter(b => b.r), handles: {resize: handleRects[0], icon: handleRects[1], head: handleRects[2], foldGrip: handleRects[3], stage: handleRects[4], pvhandle: handleRects[5], pvresize: handleRects[6]}};
    nxFloatHitKey = key;
  })().finally(() => { nxFloatHitMeasuring = null; });
  return nxFloatHitMeasuring;
}
/** The button under a point, from the layout read: its kind, '' for none; null when no reading stands. */
function nxFloatButtonAt(x, y) {
  if (!nxFloatHitsFresh()) return null;
  // The resize corner lies over the corner of a deck button: there it is the corner that is pressed.
  if (nxFloatContains(nxFloatHitCache.handles.resize, x, y)) return '';
  // A card lies over the picture: what is under it is not pressed.
  const inCard = nxFloatOnCard(x, y);
  return nxFloatHitCache.buttons.find(b => nxFloatContains(b.r, x, y) && (!inCard || NX_FLOAT_QUICK_KINDS.includes(b.kind)))?.kind || '';
}
async function nxFloatRender() {
  if (!nxFloatRoot || nxFloatDrag) return;
  const hidden = nxFloatHidden || nxFloatAway();
  if (hidden) {
    nxFloatBounds = null; nxFloatCardBounds = null;
    await nxFloatStyle(nxFloatRoot,"position:fixed;left:0;top:0;width:0;height:0;opacity:0;pointer-events:none;visibility:hidden;overflow:hidden;");
    return;
  }
  // A sound switched off takes its button with it, and its card if that was the one open.
  const sound = nxFloatSound();
  if ((nxFloatCard === 'voice' && !sound.voice) || (nxFloatCard === 'music' && !sound.music)) {
    nxFloatCard = '';
    try { globalThis.__OMNI_SOUND_DECK__?.open?.(''); } catch {}
  }
  const state = nxFloatState();
  const css = nxFloatRootCss(state)+`--nx-float-touch-opacity:${nxFloatIdle?'0':'1'};--nx-float-touch-events:${nxFloatIdle?'none':'auto'};`;
  const overlay = (!state.collapsed && !state.compact) || state.picShown;
  if(nxFloatOverlayCache.get(nxFloatRoot)!==overlay) {
    await nxFloatRoot.setAttribute('x-nx-float-overlay',overlay?'true':'false');
    nxFloatOverlayCache.set(nxFloatRoot,overlay);
  }
  // A drag that began while this render waited owns the frame now: writing it would wipe the drag's transform and
  // the viewer would jump back for a moment (the drop renders it again).
  if (nxFloatDrag) return;
  const changed = nxFloatStyleCache.get(nxFloatRoot) !== css;
  await nxFloatStyle(nxFloatRoot,css);
  await nxFloatPaintChrome(state);
  await nxFloatPaintNav();
  await nxFloatPvPaint(state, nxFloatFrame(state));
  if(changed || !nxFloatBounds)nxFloatBounds = await nxFloatRoot.getBoundingClientRect();
  await nxFloatPaintCard(state);
  // A job running (started here or by a reply): the mini bar says what it is doing.
  await nxFloatPaintJob();
  if (nxFloatJobText()) nxFloatWatchJob();
}

// A card: 대사 and 음악 are painted by the sound side into its slot (src/tts-ui/host-viewer.ts), 설정 is the deck's own
// (how many pictures a reply gets, 스타일, 노트).
const NX_FLOAT_QUICK_KINDS = ['min-edit', 'max-edit', 'min-down', 'min-up', 'max-down', 'max-up', 'preset', 'note'];
let nxFloatCard = '', nxFloatCardNode = null, nxFloatSoundSlot = null, nxFloatQuick = null, nxFloatQuickRange = null, nxFloatPanel = null, nxFloatQuickMin = null, nxFloatQuickMax = null;
let nxFloatCardBounds = null, nxFloatCardKey = '', nxFloatCardRev = 0, nxFloatCountWrites = Promise.resolve();
// A list of the plugin's (인물, or 설정's style picker: src/image-ui/deck-cards.ts) is a popup over the card's own row.
// 인물 is as tall as it can be whatever it holds (its search narrows the list, which made the card jump). 설정's
// picker, while open (the plugin says so through the dock's `tall`), holds every style, so it is as tall as they need,
// up to the most it can be, the rest scrolling: a few styles were a short list in a tall empty card.
let nxFloatCardTall = false;
const nxFloatCardIsTall = () => nxFloatCard === 'cast' || (nxFloatCard === 'quick' && nxFloatCardTall);
const nxFloatLit = new Map();
function nxFloatOnCard(x, y) { return !!nxFloatCard && nxFloatContains(nxFloatCardBounds, x, y); }
async function nxFloatOpenCard(kind) {
  nxFloatCard = nxFloatCard === kind ? '' : kind;
  nxFloatCardTall = false;
  // Whoever paints a card draws it only while it is the one open.
  try { globalThis.__OMNI_SOUND_DECK__?.open?.(nxFloatCard); } catch {}
  await nxFloatApply();
}
// Risu's chat elements don't expose input.value. Use the plugin document only while editing.
let nxFloatCountDialog = null;
async function nxFloatEditCount(kind) {
  if (nxFloatCountDialog || t.uiOpen) return;
  const card = t.backendSettings?.card || {}, min = kind === 'min-edit';
  const current = Number((min ? card.image_min : card.image_max) || card.image_min || 1);
  const dialog = document.createElement('dialog');
  nxFloatCountDialog = dialog;
  dialog.style.cssText = nxFloatTheme() + 'width:min(290px,90vw);box-sizing:border-box;margin:auto;border:1px solid var(--nx-line);border-radius:18px;padding:16px;background:var(--nx-panel);color:var(--nx-text);font:14px/1.5 system-ui,sans-serif';
  dialog.innerHTML = `<form method="dialog">
    <label style="display:block;font-weight:600">한 답장에 그릴 ${min ? '최소' : '최대'} 장수
      <input autofocus required type="text" inputmode="numeric" pattern="[1-9][0-9]?" enterkeyhint="done" placeholder="1~99" autocomplete="off"
        style="box-sizing:border-box;display:block;width:100%;height:44px;margin:12px 0;padding:0 12px;border-radius:12px;background:var(--nx-panel2);color:inherit;border:1px solid var(--nx-line);font:16px system-ui;outline-color:var(--nx-accent)">
    </label><div style="display:flex;gap:6px"><button type="button">취소</button><button value="apply">적용</button></div>
  </form>`;
  const field = dialog.querySelector('input'), [cancel, apply] = dialog.querySelectorAll('button');
  field.value = String(current);
  const validate = () => { apply.disabled = !field.validity.valid; apply.style.opacity = apply.disabled ? '0.45' : ''; };
  field.oninput = validate;
  cancel.style.cssText = apply.style.cssText = 'flex:1;border:0;border-radius:12px;height:38px;cursor:pointer;background:var(--nx-panel2);color:var(--nx-text);font:inherit';
  apply.style.background = 'var(--nx-accent)';
  apply.style.color = 'var(--nx-accent-ink)';
  cancel.onclick = () => dialog.close();
  const shell = document.getElementById('nx-shell'), visibility = shell?.style.visibility;
  dialog.onclose = async () => {
    if (nxFloatCountDialog !== dialog) return;
    const value = Number(field.value);
    dialog.remove();
    nxFloatCountDialog = null;
    if (shell) shell.style.visibility = visibility;
    if (!t.uiOpen && !globalThis.__OMNI_TTS_SETTINGS_OPEN__?.()) {
      try { await k.hideContainer?.(); } catch { /* already hidden */ }
    }
    if (dialog.returnValue === 'apply' && value !== current && nxFloatRoot) {
      try { await nxFloatChangeCount(kind, value); } catch (error) { console.warn('장수 저장 실패',error); }
    }
  };
  document.body.append(dialog);
  try {
    if (shell) shell.style.visibility = 'hidden';
    await k.showContainer('fullscreen');
    if (!nxFloatRoot || t.uiOpen) { await dialog.onclose(); return; }
    dialog.showModal();
    field.select();
  } catch (error) { await dialog.onclose(); throw error; }
}
async function nxFloatChangeCount(kind, value) {
  // Each click reads the settings returned by the previous save, so fast
  // repeated clicks accumulate rather than writing the same value twice.
  nxFloatCountWrites = nxFloatCountWrites.catch(()=>{}).then(()=>omniChangeCount(kind, value));
  await nxFloatCountWrites;
  await nxFloatApply();
}
async function nxFloatPaintCard(state) {
  if (!nxFloatRoot || !nxFloatCardNode) return;
  const card=t.backendSettings?.card || {}, bounds=nxFloatBounds, frame=nxFloatFrame(state), place=nxFloatCardPlace(state, frame.top, frame.h);
  const cards=!!nxFloatSound().cards;
  const tall=nxFloatCardIsTall();
  const key=JSON.stringify([place,nxFloatCard,nxFloatCardRev,tall,cards,card.image_min,card.image_max,bounds?.left,bounds?.top,bounds?.width,bounds?.height]);
  if(key===nxFloatCardKey)return;
  if (!place) {
    nxFloatCardBounds=null;
    await nxFloatStyle(nxFloatCardNode,'display:none;');nxFloatCardKey=key;return;
  }
  // 'at' (그림 창만): a panel of its own beside the picture, placed in px against the frame (nxFloatPvCardPlace).
  const where = place.where === 'at' ? `${place.css}border-radius:18px;box-shadow:0 10px 30px rgba(0,0,0,.35);` : place.where === 'in' ? `left:-1px;right:-1px;bottom:${NX_FLOAT_DECK_H}px;border-width:1px 0 0;` : place.where === 'above' ? 'left:-1px;right:-1px;bottom:100%;border-bottom:0;border-radius:18px 18px 0 0;' : 'left:-1px;right:-1px;top:100%;border-top:0;border-radius:0 0 18px 18px;';
  const quick = nxFloatCard === 'quick', own = quick || nxFloatCard === 'cast';
  await Promise.all([
    nxFloatStyle(nxFloatCardNode,`position:absolute;${where}${nxFloatCard === 'cast' ? `height:${place.max}px;` : ''}max-height:${place.max}px;display:block;z-index:3;`),
    nxFloatStyle(nxFloatSoundSlot, own ? 'display:none;' : 'display:block;'),
    nxFloatStyle(nxFloatPanel, own && cards ? 'display:block;' : 'display:none;'),
    nxFloatCardNode.setAttribute('x-nx-float-cards', cards ? '1' : '0'),
    // The picker over 설정 is the card's whole: its own row waits under it.
    nxFloatStyle(nxFloatQuick, quick && !tall ? 'display:flex;' : 'display:none;'),
    quick ? nxFloatText(nxFloatQuickRange, Number(card.image_min || 1)+'~'+Number(card.image_max || card.image_min || 1)) : null,
    quick ? nxFloatText(nxFloatQuickMin, String(Number(card.image_min || 1))) : null,
    quick ? nxFloatText(nxFloatQuickMax, String(Number(card.image_max || card.image_min || 1))) : null,
  ]);
  nxFloatCardBounds=nxFloatBox(await nxFloatCardNode.getBoundingClientRect());
  nxFloatCardKey=key;
}
// ★ is lit while the picture shown is a favourite. Asked once a picture (the list is kept by chat-image-actions.js).
async function nxFloatPaintFav() {
  if (!nxFloatFavBtn || typeof omniFavoriteIds !== 'function') return;
  const id = String(nxFloatCardId || ''), on = !!id && (await omniFavoriteIds()).has(id);
  if (id !== String(nxFloatCardId || '') || !nxFloatFavBtn) return;
  const value = on ? 'true' : 'false';
  if (nxFloatLit.get('fav') !== value) { nxFloatLit.set('fav', value); await nxFloatFavBtn.setAttribute('x-nx-float-active', value);
    if(nxFloatPv?.btns.fav)await nxFloatPv.btns.fav.setAttribute('x-nx-float-active',value); }
}
// What is being drawn, on the mini bar: "장면 태깅", "이미지 생성 2/4". Read from the frozen UI's own job state
// (formatViewerJob) once a second while a job runs, and not at all otherwise: the look-out ends with the job.
function nxFloatJobText() {
  try {
    const job = typeof formatViewerJob === 'function' ? formatViewerJob(t.jobProgress) : null;
    return job?.busy ? [job.stage, job.shot].filter(Boolean).join(' ') : '';
  } catch { return ''; }
}
async function nxFloatPaintJob() {
  if (!nxFloatJob) return;
  const text = nxFloatJobText();
  // The picture window says it on the picture, with ■ to stop it (its deck may be hidden or far).
  await Promise.all([nxFloatText(nxFloatJob, text), nxFloatStyle(nxFloatJob, text ? 'display:block;' : 'display:none;'), nxFloatPvJob(text)]);
}
function nxFloatWatchJob() {
  if (nxFloatJobTimer) return;
  let quiet = 0;
  nxFloatJobTimer = setInterval(() => {
    // A job takes a moment to start after its button: a few quiet reads before the look-out ends.
    quiet = nxFloatJobText() ? 0 : quiet + 1;
    if (quiet > 4 || !nxFloatRoot) { clearInterval(nxFloatJobTimer); nxFloatJobTimer = 0; }
    if (nxFloatRoot && !nxFloatHidden && !nxFloatBlocked()) void nxFloatPaintJob().catch(() => {});
  }, 1000);
}
async function nxFloatHitSurface(x,y) {
  if (!nxFloatRoot || t._nxHostInspectOpen || nxFloatHidden || nxFloatBlocked()) return false;
  return nxFloatContains(nxFloatBounds,x,y) || nxFloatOnCard(x,y) || nxFloatOnPic(x,y);
}
async function nxFloatPaintChrome(state = nxFloatState()) {
  // Child visibility + idle fade. display/opacity are JS-owned (inline);
  // NX_FLOAT_CSS owns the rest.
  if (!nxFloatRoot) return;
  const {collapsed, compact, iconfold} = state, picture = !collapsed && !compact;
  // Idle with the picture up: the deck fades out and only the picture is left (the frame itself dims otherwise).
  const fade = nxFloatIdle && picture ? 'opacity:0;pointer-events:none;' : 'opacity:1;';
  const sound = nxFloatSound();
  const writes=[];
  const show=(el,css)=>writes.push(nxFloatStyle(el,css));
  writes.push(nxFloatHtml(nxFloatCompactBtn, nxFloatGlyph(compact ? 'plus' : 'min', 14)));
  const nav=nxFloatNav;
  const lit=(kind, on)=>{ const node=nxFloatDeckBtns[kind], value=on?'true':'false'; if(node && nxFloatLit.get(kind)!==value){nxFloatLit.set(kind,value);writes.push(node.setAttribute('x-nx-float-active',value));} };
  lit('pic', state.pic === 'with' ? state.picShown : picture); lit('voice', nxFloatCard === 'voice'); lit('music', nxFloatCard === 'music'); lit('counts', nxFloatCard === 'quick'); lit('char', nxFloatCard === 'cast');
  // 대사 and 음악 are in the row only while that sound is on; the others share the width.
  const row = NX_FLOAT_ROW1.filter(kind => kind === 'voice' ? !!sound.voice : kind === 'music' ? !!sound.music : true);
  for (const kind of NX_FLOAT_ROW1) show(nxFloatDeckBtns[kind], row.includes(kind) ? `grid-column:span ${60 / row.length};` : 'display:none;');
  // What is being read is the sound side's to write; with no voice on, the mini bar says who it is.
  show(nxFloatMiniLabel, sound.voice ? 'display:none;' : 'display:block;');
  show(nxFloatMini, sound.voice ? 'display:flex;' : 'display:none;');
  show(nxFloatIcon, iconfold ? 'display:grid;place-items:center;' : 'display:none;');
  if (iconfold) {
    // The bubble stays fully visible in idle (recovery handle).
    for (const node of [nxFloatStage, nxFloatResize, nxFloatFoldGrip, nxFloatFoldGrid, nav?.main]) show(node, 'display:none;');
    await Promise.all(writes); return;
  }
  // 그림 창: 'alone' is the picture and nothing else; 'with' is the deck, the picture hanging beside it while 그림 is on.
  // The old chips and ‹ n/m › on the picture give way to the picture window's own (float-viewer-picture.js).
  if (state.pic !== 'off') {
    const alone = state.pic === 'alone', f = nxFloatFrame(state);
    show(nxFloatFoldGrip, alone ? 'display:none;' : 'display:flex;opacity:1;');
    show(nxFloatFoldGrid, alone ? 'display:none;' : 'display:grid;opacity:1;');
    show(nav?.main, 'display:none;');
    show(nxFloatHead, 'display:none;');
    show(nxFloatStage, state.picShown ? nxFloatPvStageCss(state, f) : 'display:none;');
    show(nxFloatResize, alone ? 'display:block;' : 'display:none;');
    await Promise.all(writes); return;
  }
  // A line between the picture and the mini bar only: with the picture away the mini bar is the frame's top, and a
  // straight line there ran past the frame's rounded corners.
  show(nxFloatFoldGrip, `display:flex;${picture ? 'border-top:1px solid var(--nx-line);' : ''}${picture ? fade : 'opacity:1;'}`);
  show(nav?.main, picture ? 'display:flex;' : 'display:none;');
  show(nxFloatStage, picture ? 'display:flex;flex:1;min-height:0;align-items:center;justify-content:center;' : 'display:none;');
  show(nxFloatHead, picture ? 'display:block;' : 'display:none;');
  show(nxFloatResize, picture ? `display:block;${fade}` : 'display:none;');
  // Tucked away (−), the deck is its mini bar alone.
  show(nxFloatFoldGrid, compact ? 'display:none;' : `display:grid;${fade}`);
  await Promise.all(writes);
}
