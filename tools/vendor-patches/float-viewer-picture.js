// 그림 창 (card.picture_window): the picture without the deck around it. 'alone': the Omni window is the picture
// itself, its buttons in its corners only while it is hovered or tapped, the rest behind ⋯, a card it opens beside it.
// 'with': the Omni window is its deck as when 그림 is off, and the picture hangs beside it as a panel of its own, which
// 그림 (or its −) folds away. 'off': the window as it always was. Mock: .claude/picture-only-mock.html.
//
// It is the same window: the stage (the picture, ‹ ›, its chips) is laid out differently, so painting, the scan, the
// actions and the drag stay the viewer's own. Its parts are x-nx-float-pv* nodes inside the stage.
let nxFloatPv = null, nxFloatPvOpen = false, nxFloatPvW = 0, nxFloatPvSide = 'left', nxFloatPicBounds = null;
// The picture's height over its width (832×1216 until one is read): the frame follows it, so no band is left empty.
let nxFloatAspect = 1216 / 832;
const NX_FLOAT_PV_KEY = 'pictureWindow';
const NX_FLOAT_PV_MENU = [["shot", "샷 태그"], ["voice", "대사"], ["music", "음악"], ["char", "인물"], ["counts", "설정"], ["tag", "태그 생성"], ["regen", "전부 리롤"], ["stop", "중지"]];
const NX_FLOAT_PV_IC = {
  fav: 'M12 4l2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z', single: 'M20 11a8 8 0 1 0-2.3 6 M20 4v7h-7',
  shot: 'M4 4h8l8 8-8 8-8-8z M8 8h.01', full: 'M14 4h6v6 M10 20H4v-6 M20 4l-6 6 M4 20l6-6', more: 'M6 12h.01 M12 12h.01 M18 12h.01',
};
function nxFloatPicMode() {
  const value = String(t.backendSettings?.card?.picture_window || 'off');
  return value === 'alone' || value === 'with' ? value : 'off';
}
// A phone's screen: a card or the picture panel goes above, the screen's width, rather than beside.
function nxFloatNarrow() { return nxFloatViewport().w < 640; }
function nxFloatPvGlyph(name, size = 18) {
  const path = NX_FLOAT_PV_IC[name] || NX_FLOAT_IC[name] || '';
  const fill = name === 'more';
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${fill ? 3.2 : 1.9}" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
}
async function nxFloatPvLoad() {
  try { const kept = typeof Kt === 'function' ? await Kt(NX_FLOAT_PV_KEY) : null; const w = Math.round(Number(kept?.w)); nxFloatPvW = w >= 160 && w <= 2400 ? w : 0; }
  catch { nxFloatPvW = 0; }
}
function nxFloatPvSave() {
  if (typeof Jt !== 'function') return;
  void Promise.resolve(Jt(NX_FLOAT_PV_KEY, {w: Math.round(nxFloatPvW)})).catch(error => nxFloatLog('pv.save', String(error)));
}
/** The picture's shape, from what was painted: a new one lays the frame out again. */
function nxFloatSetAspect(ratio) {
  const next = Number(ratio);
  if (!(next > 0.2 && next < 5) || Math.abs(next - nxFloatAspect) < 0.005) return;
  nxFloatAspect = next;
  if (nxFloatPicMode() !== 'off') void nxFloatApply();
}
function nxFloatCardAspect(card) {
  const w = Number(card?.width), h = Number(card?.height);
  return w > 0 && h > 0 ? h / w : 0;
}
// The picture's nodes, made once with the viewer and laid into the stage over the picture.
// Its buttons go by `pv-<kind>` (the deck's own kinds behind them: nxFloatPvClick), so a deck button and its double
// here are never one name. A build of a few rounds of the bridge, as the viewer's own: every node is made at once,
// then each container takes its children, all containers at once (the ⋯ list in rows of two, so no chain is long).
async function nxFloatPvBuild(doc, stage) {
  const make = async (tag, props, attrs = [], html = '') => {
    const node = await H(doc, tag, props);
    await Promise.all([...attrs.map(([n, v]) => node.setAttribute(n, v)), html ? node.setInnerHTML(html) : null]);
    return node;
  };
  const STOP = '<svg width="10" height="10" viewBox="0 0 10 10"><rect x="1" y="1" width="8" height="8" rx="1.5" fill="currentColor"/></svg>';
  // (Risu lets a node take x- attributes only: no aria-label. What each icon is: 접기 · 즐겨찾기 · 이 그림 리롤 · 샷 태그
  // 수정 · 크게 보기 · 더 보기 · 이전 · 다음 · 중지.)
  const corner = [['fold', nxFloatGlyph('min', 16)], ...(t.backendSettings?.card?.picture_favorites ? [['fav', nxFloatPvGlyph('fav')]] : []), ['single', nxFloatPvGlyph('single')], ['shot', nxFloatPvGlyph('shot')],
    ['full', nxFloatPvGlyph('full')], ['menu', nxFloatPvGlyph('more')], ['prev', nxFloatGlyph('prev', 18)], ['next', nxFloatGlyph('next', 18)], ['stop', STOP]];
  const rows = [0, 2, 4, 6];
  const [ui, tl, handle, count, tr, bl, br, prev, next, menu, busy, busyText, dots, resize, mark, ...rest] = await Promise.all([
    make('div', {}, [['x-nx-float-pvui', '1']]),
    make('div', {}, [['x-nx-float-pvc', 'tl']]), make('span', {}, [['x-nx-float-pvhandle', '1']]), make('span', {}, [['x-nx-float-pvcount', '1']]),
    make('div', {}, [['x-nx-float-pvc', 'tr']]), make('div', {}, [['x-nx-float-pvc', 'bl']]), make('div', {}, [['x-nx-float-pvc', 'br']]),
    make('div', {}, [['x-nx-float-pvedge', 'prev']]), make('div', {}, [['x-nx-float-pvedge', 'next']]),
    make('div', {style: 'display:none;'}, [['x-nx-float-pvmenu', '1']]),
    make('div', {style: 'display:none;'}, [['x-nx-float-pvbusy', '1']]), make('span', {}, [['x-nx-float-pvbusytext', '1']]),
    make('span', {}, [['x-nx-float-pvdots', '1']]),
    make('div', {style: 'display:none;'}, [['x-nx-float-pvresize', '1']]),
    make('span', {}, [['x-nx-float-pvmark', '1']], nxFloatMark(16)),
    // Four rows for the ⋯ list and three groups for the layer's parts (display:contents: they only shorten the chains).
    ...[...rows, 0, 0, 0].map(() => make('div', {}, [['x-nx-float-pvrow', '1']])),
    ...corner.map(([kind, html]) => make('button', {}, [['x-nx-float-btn', 'pv-' + kind]], html)),
    ...NX_FLOAT_PV_MENU.map(([kind, label]) => make('button', {}, [['x-nx-float-btn', 'pv-' + kind]], nxFloatPvGlyph(kind, 16) + '<span>' + label + '</span>')),
  ]);
  const groupsAt = rows.length + 3;
  const menuRows = rest.slice(0, rows.length), groups = rest.slice(rows.length, groupsAt), cornerBtns = rest.slice(groupsAt, groupsAt + corner.length), itemBtns = rest.slice(groupsAt + corner.length);
  const btns = Object.fromEntries(corner.map(([kind], i) => [kind, cornerBtns[i]])), items = Object.fromEntries(NX_FLOAT_PV_MENU.map(([kind], i) => [kind, itemBtns[i]]));
  const chain = async (parent, kids) => { for (const kid of kids) await parent.appendChild(kid); };
  await Promise.all([
    chain(handle, [mark, count]), chain(tl, [handle]), chain(tr, [btns.fold]), chain(bl, [btns.fav, btns.single, btns.shot].filter(Boolean)), chain(br, [btns.full, btns.menu]),
    chain(prev, [btns.prev]), chain(next, [btns.next]), chain(busy, [busyText, btns.stop]),
    ...menuRows.map((row, r) => chain(row, itemBtns.slice(rows[r], rows[r] + 2))), chain(menu, menuRows),
    chain(groups[0], [tl, tr, prev]), chain(groups[1], [next, bl, br]), chain(groups[2], [menu]), chain(ui, groups),
    // 그리는 중 stays on whether the buttons are up or not: it is the stage's, not the faded layer's.
    chain(stage, [dots, ui, busy, resize]),
  ]);
  for (const [kind, node] of [...Object.entries(btns), ...Object.entries(items)]) nxFloatButtons.push({kind: 'pv-' + kind, node});
  await omniRelease(mark);
  nxFloatPv = {stage, ui, tl, handle, count, tr, bl, br, prev, next, menu, menuRows: [...menuRows, ...groups], busy, busyText, dots, resize, btns, items};
}
async function nxFloatPvDispose() {
  const pv = nxFloatPv; nxFloatPv = null; nxFloatPvOpen = false; nxFloatPicBounds = null;
  if (!pv) return;
  for (const node of [pv.ui, pv.tl, pv.handle, pv.count, pv.tr, pv.bl, pv.br, pv.prev, pv.next, pv.menu, ...pv.menuRows, pv.busy, pv.busyText, pv.dots, pv.resize]) await omniRelease(node);
}
function nxFloatOnPic(x, y) { return nxFloatContains(nxFloatPicBounds, x, y); }
// 'alone': the frame is the picture, as wide as kept and as tall as the picture is for that width (no taller than the
// screen: then as wide as that height allows).
function nxFloatPvFrame(geo, vp) {
  let w = Math.min(vp.w - 16, Math.max(160, Math.round(geo.w || 320)));
  let h = Math.round(w * nxFloatAspect);
  if (h > vp.h - 16) { h = vp.h - 16; w = Math.max(120, Math.round(h / nxFloatAspect)); }
  return {w, h};
}
// 'with': where the picture hangs off the deck, in the screen's pixels and against the deck. PC: to the deck's left
// (its right if there is no room), bottoms level. Phone: above it (below if there is no room).
function nxFloatPvPlace(f) {
  const vp = nxFloatViewport(), narrow = nxFloatNarrow();
  let w = Math.round(nxFloatPvW || (narrow ? 220 : 320));
  w = Math.min(w, vp.w - 16);
  let h = Math.round(w * nxFloatAspect);
  if (h > vp.h - 16) { h = vp.h - 16; w = Math.round(h / nxFloatAspect); }
  const clampX = x => Math.min(Math.max(8, x), Math.max(8, vp.w - w - 8)), clampY = y => Math.min(Math.max(8, y), Math.max(8, vp.h - h - 8));
  let x, y, side;
  if (!narrow) {
    side = f.left - 12 - w >= 8 ? 'left' : f.left + f.w + 12 + w <= vp.w - 8 ? 'right' : 'above';
    if (side !== 'above') { x = side === 'left' ? f.left - 12 - w : f.left + f.w + 12; y = clampY(f.top + f.h - h); }
  } else side = f.top - 10 - h >= 8 ? 'above' : 'below';
  if (side === 'above' || side === 'below') { x = clampX(f.left + f.w - w); y = side === 'above' ? f.top - 10 - h : clampY(f.top + f.h + 10); }
  return {x, y, w, h, side, rx: x - f.left, ry: y - f.top};
}
function nxFloatPvStageCss(state, f) {
  if (state.pic === 'alone') return 'display:flex;flex:1;min-height:0;align-items:center;justify-content:center;border-radius:17px;';
  const p = nxFloatPvPlace(f);
  nxFloatPvSide = p.side;
  return `display:flex;align-items:center;justify-content:center;position:absolute;left:${p.rx}px;top:${p.ry}px;width:${p.w}px;height:${p.h}px;border-radius:18px;border:1px solid var(--nx-line);box-shadow:0 10px 30px rgba(0,0,0,.35);background:#000;z-index:1;`;
}
// Where a card goes with the picture window on: 'alone', beside the picture (as the picture panel hangs off the deck);
// 'with', above or below the deck as when 그림 is off, below on a phone while the picture is up there.
function nxFloatPvCardPlace(state, f) {
  const vp = nxFloatViewport(), narrow = nxFloatNarrow();
  if (state.pic === 'with') {
    const above = f.top - 8, below = vp.h - (f.top + f.h) - 8;
    const where = narrow && state.picShown ? (below >= 150 ? 'below' : 'above') : (above >= 170 || above >= below ? 'above' : 'below');
    return {where, max: Math.max(120, Math.min(where === 'above' ? above : below, Math.round(vp.h * .6)))};
  }
  if (narrow) {
    const w = vp.w - 24, rx = 12 - f.left, above = f.top - 18, below = vp.h - (f.top + f.h) - 18;
    return above >= 170 || above >= below ? {where: 'at', css: `left:${rx}px;width:${w}px;bottom:calc(100% + 10px);`, max: Math.max(120, Math.min(above, 420))}
      : {where: 'at', css: `left:${rx}px;width:${w}px;top:calc(100% + 10px);`, max: Math.max(120, Math.min(below, 420))};
  }
  const w = 310, left = f.left - 12 - w >= 8, right = f.left + f.w + 12 + w <= vp.w - 8;
  const rx = left ? -12 - w : right ? f.w + 12 : Math.round((f.w - w) / 2);
  return {where: 'at', css: `left:${rx}px;width:${w}px;bottom:-1px;`, max: Math.max(160, Math.min(f.top + f.h - 8, Math.round(vp.h * .72)))};
}
// The picture's own parts: which show (by the mode, the window's width, what is on) and what they say.
let nxFloatPvModeSeen = 'off';
async function nxFloatPvPaint(state, f) {
  const pv = nxFloatPv;
  if (!pv) return;
  // Switched on over a picture painted with it off, whose card has no size: its shape was never read. The picture on
  // show is copied in again at the next scan, which reads it.
  if (state.pic !== nxFloatPvModeSeen) {
    const was = nxFloatPvModeSeen; nxFloatPvModeSeen = state.pic;
    if (was === 'off' && state.pic !== 'off' && nxFloatShownKey && !nxFloatCardAspect(nxFloatSelectedCard)) { nxFloatShownKey = ''; nxFloatScheduleScan(); }
  }
  const on = state.pic !== 'off' && (state.pic === 'alone' ? !state.iconfold && !state.compact : state.picShown);
  const writes = [];
  const show = (el, css) => writes.push(nxFloatStyle(el, css));
  show(pv.ui, on ? 'display:block;' : 'display:none;');
  show(pv.dots, on ? 'display:flex;' : 'display:none;');
  if (!on) { nxFloatPicBounds = null; if (nxFloatPvOpen) nxFloatPvOpen = false; show(pv.menu, 'display:none;'); show(pv.resize, 'display:none;'); await Promise.all(writes); return; }
  const sound = nxFloatSound(), many = nxFloatNavIds.length > 1, width = state.pic === 'alone' ? f.w : nxFloatPvPlace(f).w, slim = width < 240;
  // 'with' has no ⋯ (the deck holds all of it), so 샷 태그 stays in its corner however narrow the picture is.
  const menu = state.pic === 'alone';
  show(pv.btns.menu, menu ? '' : 'display:none;');
  show(pv.btns.shot, menu && slim ? 'display:none;' : '');
  show(pv.count, slim ? 'display:none;' : '');
  show(pv.prev, many ? '' : 'display:none;'); show(pv.next, many ? '' : 'display:none;');
  show(pv.menu, menu && nxFloatPvOpen ? 'display:grid;' : 'display:none;');
  for (const [kind] of NX_FLOAT_PV_MENU) {
    const shown = kind === 'shot' ? slim : kind === 'voice' ? !!sound.voice : kind === 'music' ? !!sound.music : true;
    show(pv.items[kind], shown ? '' : 'display:none;');
    const lit = kind === 'voice' ? nxFloatCard === 'voice' : kind === 'music' ? nxFloatCard === 'music' : kind === 'counts' ? nxFloatCard === 'quick' : kind === 'char' ? nxFloatCard === 'cast' : false;
    const value = lit ? 'true' : 'false', key = 'pv:' + kind;
    if (nxFloatLit.get(key) !== value) { nxFloatLit.set(key, value); writes.push(pv.items[kind].setAttribute('x-nx-float-active', value)); }
  }
  // The resize corner: 'alone' uses the frame's own; 'with', the picture's corner away from the deck.
  const corner = nxFloatPvSide === 'right' ? 'right:0;top:0;' : nxFloatPvSide === 'below' ? 'left:0;bottom:0;' : 'left:0;top:0;';
  show(pv.resize, state.pic === 'with' ? `display:block;${corner}` : 'display:none;');
  const open = nxFloatPvOpen ? 'true' : 'false';
  if (nxFloatLit.get('pv:open') !== open) { nxFloatLit.set('pv:open', open); writes.push(pv.stage.setAttribute('x-nx-float-pvopen', open)); }
  await Promise.all(writes);
  if (state.pic === 'with') { const p = nxFloatPvPlace(f); nxFloatPicBounds = {left: p.x, top: p.y, right: p.x + p.w, bottom: p.y + p.h, width: p.w, height: p.h}; }
  else nxFloatPicBounds = null;
}
async function nxFloatPvNav(count, dots) {
  const pv = nxFloatPv;
  if (!pv) return;
  await Promise.all([nxFloatText(pv.count, count ? count.replace('/', ' / ') : ''), nxFloatHtml(pv.dots, dots ? [...dots].map(d => `<i${d === '●' ? ' x-on="1"' : ''}></i>`).join('') : '')]);
}
async function nxFloatPvJob(text) {
  const pv = nxFloatPv;
  if (!pv) return;
  await Promise.all([nxFloatText(pv.busyText, text), nxFloatStyle(pv.busy, text && nxFloatPicMode() !== 'off' ? 'display:flex;' : 'display:none;')]);
}
// − on the picture: 'alone' folds the window to its mark; 'with' folds the picture away (그림 goes off with it).
// Every other button of it is the deck's own (★ · 리롤 · 샷 태그 · 크게 · ‹ › · 중지, and the ⋯ list): done as that, the
// list put away first.
async function nxFloatPvClick(kind) {
  if (!String(kind).startsWith('pv-')) return false;
  const own = String(kind).slice(3);
  if (own === 'menu') { nxFloatPvOpen = !nxFloatPvOpen; await nxFloatApply(); return true; }
  if (nxFloatPvOpen) { nxFloatPvOpen = false; void nxFloatApply(); }
  if (own === 'fold') { if (nxFloatPicMode() === 'with') await nxFloatSetCollapsed(true); else await nxFloatSetTucked(true); return true; }
  await nxFloatClick(own);
  return true;
}
