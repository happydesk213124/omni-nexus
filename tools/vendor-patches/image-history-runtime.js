const omniHistoryCache = new Map();
let omniHistoryHoverBusy = false, omniHistoryTimer = null, omniHistoryStart = null;
const omniTouchMedia=globalThis.matchMedia?.('(hover: none)');
let omniTouchImage = null, omniTouchWork = Promise.resolve();
function omniHistoryTouch(event) {
  if (!omniTouchMedia?.matches) return Promise.resolve(false);
  // SafeDOM callbacks omit pointerType/target. Touch-only capability and
  // coordinates own the hit; one retained image handle owns the hide timer.
  const task = omniTouchWork.catch(()=>{}).then(async()=>{
    const doc=t.hostDoc || await ue();if(!doc || t.unloading)return false;
    let nodes=[];
    try {
      nodes=await nxUnwrapSafeNodes(await doc.querySelectorAll('[data-inray-history-host]'));
      for(const el of nodes) {
        if(!await hitEl(el,event.clientX,event.clientY))continue;
        const shown=await el.getAttribute('x-inray-touch')==='1';
        await omniHistoryTouchHide();
        await el.setAttribute('x-inray-touch','1');
        const row=omniTouchImage={el,timer:null};
        nodes=nodes.filter(node=>node!==el);
        row.timer=setTimeout(()=>{
          omniTouchWork=omniTouchWork.catch(()=>{}).then(()=>omniHistoryTouchHide(row));
          void omniTouchWork.catch(error=>y('warn','image.touch.hide',String(error)));
        },2000);
        const parent=await el.getParent();
        try {
          const id=await omniHistoryAttr(parent,'inlay-inline-shot');
          if(id && typeof omniPaintFavoriteIn==='function')await omniPaintFavoriteIn(el,id).catch(error=>y('warn','image.favorite',String(error)));
          if(id)void omniHistoryRows(id).then(rows=>{
            omniTouchWork=omniTouchWork.catch(()=>{}).then(()=>omniTouchImage===row?omniHistoryPaint(el,id,rows):null);
            return omniTouchWork;
          }).catch(error=>y('warn','image.touch.history',String(error)));
        } finally {await omniRelease(parent);}
        // Consume hidden control hits, but keep image taps in the existing
        // double/triple-tap fullscreen gesture rather than dropping its first tap.
        if(!shown) {
          const controls=await nxUnwrapSafeNodes(await el.querySelectorAll('[data-inray-toolbar],[data-inray-history-layer] button,[data-inray-del]'));
          try {return (await Promise.all(controls.map(control=>hitEl(control,event.clientX,event.clientY)))).some(Boolean);}
          finally {for(const control of controls)await omniRelease(control);}
        }
        return false;
      }
      await omniHistoryTouchHide();return false;
    } finally {for(const el of nodes)await omniRelease(el);}
  });
  omniTouchWork=task;return task;
}
async function omniHistoryTouchHide(expected=omniTouchImage) {
  if(!expected || omniTouchImage!==expected)return;
  omniTouchImage=null;clearTimeout(expected.timer);
  try {await expected.el.setAttribute('x-inray-touch','0');}
  finally {await omniRelease(expected.el);}
}
function omniHistoryCore() { return globalThis.__INLAY_VIEWER_CORE__; }
async function omniHistoryAttr(el, name) {
  return await el.getAttribute('x-' + name) || nxFloatHtmlAttr(await el.getOuterHTML(), 'data-' + name);
}
async function omniHistoryRows(id) {
  const root = String(id).replace(/_[rs]\d+$/, '');
  const cached = omniHistoryCache.get(root);
  if (cached?.rows?.some(row => row.id === id)) return cached.rows;
  if (cached?.pending) return cached.pending;
  const entry = {};
  entry.pending = K('/v1/cards/' + encodeURIComponent(id) + '/history').then(result => {
    if (result?.ok === false) throw new Error(result.error?.message || '기록을 읽지 못했습니다.');
    entry.rows = (result?.cards || []).slice().reverse();
    return entry.rows;
  }).finally(() => { entry.pending = null; });
  omniHistoryCache.set(root, entry);
  if (omniHistoryCache.size > 40) omniHistoryCache.delete(omniHistoryCache.keys().next().value);
  return entry.pending;
}
async function omniHistoryPaint(wrap, id, rows, inline = false) {
  const index = Math.max(0, rows.findIndex(row => row.id === id));
  const dots = await wrap.querySelector('[data-inray-history-dots],[x-inray-history-dots]');
  try { if (dots) await dots.setInnerHTML(omniHistoryCore().imageHistoryIndicators(rows.length, index, rows.filter(row=>/_r\d+$/.test(row.id)).length, inline)); }
  finally { await omniRelease(dots); }
  const arrows = await nxUnwrapSafeNodes(await wrap.querySelectorAll('[data-inray-history="prev"],[data-inray-history="next"],[x-inray-history="prev"],[x-inray-history="next"]'));
  try { for (const arrow of arrows) {
    const prev = await omniHistoryAttr(arrow,'inray-history') === 'prev';
    await arrow.setAttribute('x-inray-history-edge', (prev ? index <= 0 : index >= rows.length - 1) ? '1' : '0');
    if (inline) await arrow.setStyle('color', (prev ? index <= 0 : index >= rows.length - 1) ? 'rgba(255,255,255,.3)' : 'white');
  } } finally { for (const arrow of arrows) await omniRelease(arrow); }
  await wrap.setAttribute('x-inray-history-ready', '1');
}
let omniHistoryPending = false;
async function omniHistoryHover() {
  if (omniTouchMedia?.matches || t._nxHostInspectOpen || t.uiOpen || t.unloading) return;
  // Query the final :hover even when the cursor stops during a slow host call.
  // A slow sweep still reveals controls without polling every 150 ms.
  const now = Date.now();
  omniHistoryStart ??= now;
  clearTimeout(omniHistoryTimer);
  omniHistoryTimer = setTimeout(() => {
    omniHistoryStart = null;
    if (omniHistoryHoverBusy) { omniHistoryPending = true; return; }
    void omniHistoryProbe().catch(error=>y("warn","image.history",String(error)));
  }, Math.max(0, Math.min(100, 600 - (now - omniHistoryStart))));
}
async function omniHistoryProbe() {
  if (t._nxHostInspectOpen || t.uiOpen || t.unloading) return;
  omniHistoryHoverBusy = true;
  let nodes = [];
  try {
    const doc = t.hostDoc || await ue(); if (!doc) return;
    nodes = await nxUnwrapSafeNodes(await doc.querySelectorAll('[data-inray-bake]:hover:not([x-inray-history-ready]),[x-inray-bake]:hover:not([x-inray-history-ready])'));
    for (const node of nodes || []) {
    const id = await omniHistoryAttr(node,'inlay-inline-shot');
    if (id) {
      // The ⭐ lights when the picture is a favourite already (chat-image-actions.js rides beside this file).
      if (typeof omniPaintFavoriteIn === 'function') await omniPaintFavoriteIn(node, id).catch(error => y('warn', 'image.favorite', String(error)));
      const rows = await omniHistoryRows(id);
      if (await omniHistoryAttr(node,'inlay-inline-shot') === id) await omniHistoryPaint(node, id, rows);
    }
    }
  } finally {
    for (const node of nodes || []) await omniRelease(node);
    omniHistoryHoverBusy = false;
    if (omniHistoryPending) { omniHistoryPending = false; await omniHistoryHover(); }
  }
}

// :active can disappear before a SafeDOM query returns; coordinates own the hit.
async function omniHistoryHit(root, event, focused = false) {
  if (!root || t._nxHostInspectOpen) return false;
  let nodes = [];
  if (!focused) {
    const bars = await nxUnwrapSafeNodes(await root.querySelectorAll('[data-inray-toolbar]'));
    try { for (const bar of bars) if (await hitEl(bar,event.clientX,event.clientY)) {
      nodes = await nxUnwrapSafeNodes(await bar.querySelectorAll('[data-inray-history],[x-inray-history]'));
      if (!nodes.length || !await hitEl(nodes[0],event.clientX,event.clientY)) {
        for (const node of nodes) await omniRelease(node);
        return false;
      }
      break;
    } } finally { for (const bar of bars) await omniRelease(bar); }
  }
  if (!focused && !nodes.length) {
    const hovered = await nxUnwrapSafeNodes(await root.querySelectorAll('[data-inray-bake]:hover,[x-inray-bake]:hover'));
    try { for (const wrap of hovered) if (await hitEl(wrap, event.clientX, event.clientY)) {
      nodes = await nxUnwrapSafeNodes(await wrap.querySelectorAll('[data-inray-history],[x-inray-history]'));
      break;
    } } finally { for (const wrap of hovered) await omniRelease(wrap); }
  }
  if (!nodes.length) nodes = await nxUnwrapSafeNodes(await root.querySelectorAll(focused
    ? '[x-inray-history]:focus,[data-inray-history]:focus' : '[x-inray-history],[data-inray-history]'));
  try {
    for (const button of nodes) {
      if (!focused && !await hitEl(button, event.clientX, event.clientY)) continue;
      const action = await omniHistoryAttr(button,'inray-history');
      let wrap = await button.getParent();
      const parents = [];
      try {
        for (let depth = 0; wrap && depth < 5; depth++) {
          parents.push(wrap);
          const id = await omniHistoryAttr(wrap,'inlay-inline-shot');
          if (!id) { wrap = await wrap.getParent(); continue; }
          const current = await wrap.getAttribute('x-inray-history-current') || id;
          if (action === 'pin') {
            const result = await K('/v1/cards/' + encodeURIComponent(current) + '/pin', { method: 'POST', body: {} });
            if (result?.ok === false) throw new Error(result.error?.message || '고정 실패');
          } else {
            const cards = await omniHistoryRows(current);
            const index = cards.findIndex(row => row.id === current);
            const next = cards[Math.max(0, Math.min(cards.length - 1, index + (action === 'prev' ? -1 : 1)))];
            if (next && next.id !== current) {
              const src = await globalThis.__INLAY_NATIVE__.ensureImageUrl(next.id);
              if (!src) throw new Error('이미지를 읽지 못했습니다.');
              const img = await wrap.querySelector('img');
              try {
                if (img) {
                  const safeSrc = src.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
                  await img.setOuterHTML((await img.getOuterHTML()).replace(/\bsrc\s*=\s*["'][^"']*["']/i, 'src="' + safeSrc + '"'));
                }
              } finally { await omniRelease(img); }
              await wrap.setAttribute('x-inray-history-current', next.id);
              await wrap.setAttribute('x-inlay-inline-shot', next.id);
              await wrap.setAttribute('x-inray-asset', next.asset_name);
              // Actions follow the preview; the wrapper identity continues to own the slot.
              for (const attr of ['fs', 'refresh', 'fav']) {
                const controls = await nxUnwrapSafeNodes(await wrap.querySelectorAll('[x-inray-' + attr + '],[data-inray-' + attr + ']'));
                try { for (const control of controls) await control.setAttribute('x-inray-' + attr, next.id); }
                finally { for (const control of controls) await omniRelease(control); }
              }
              await omniHistoryPaint(wrap, next.id, cards);
              if (typeof omniPaintFavoriteIn === 'function') await omniPaintFavoriteIn(wrap, next.id);
            }
          }
          return true;
        }
      } finally { for (const parent of parents) await omniRelease(parent); }
    }
    return false;
  } catch (error) { Pe('이미지 기록', error); return true; }
  finally { for (const node of nodes) await omniRelease(node); }
}

// 크게보기's own use of the history (its count, its message's other pictures) is in inspect-pictures.js: it reads the
// surface's state, which is seen only from inside the function that holds it.

let omniChatScaleApplied, omniChatScaleRequested, omniChatScalePainting;
async function omniApplyChatScale() {
  omniChatScaleRequested = Math.max(25, Math.min(200, Number(t.backendSettings?.card?.inline_chat_scale_pct) || 100));
  if (omniChatScalePainting) return omniChatScalePainting;
  omniChatScalePainting = (async () => {
    while (omniChatScaleApplied !== omniChatScaleRequested) {
      const scale = omniChatScaleRequested;
      if (!await omniPaintChatScale(scale)) return;
      omniChatScaleApplied = scale;
    }
  })().finally(() => { omniChatScalePainting = null; });
  return omniChatScalePainting;
}
async function omniPaintChatScale(scale) {
  const doc = t.hostDoc || await ue(); if (!doc) return false;
  const nodes = await nxUnwrapSafeNodes(await doc.querySelectorAll('[data-inray-bake],[x-inray-bake],.omni-spinner,[data-inray-spinner],[data-inlay-inline-stack]'));
  try {
    for (const node of nodes) {
      const clip = await node.querySelector('[data-inray-history-host],.inray-clip,.x-risu-inray-clip');
      try {
        // SafeElement rejects ordinary attributes and does not wrap SVG nodes.
        const html = await node.getOuterHTML();
        const image = html.match(/<img\b[^>]*>/i)?.[0] || html.match(/<svg\b[^>]*x-inray-spinner-wheel[^>]*>/i)?.[0] || '';
        const width = Number(nxFloatHtmlAttr(image, 'width'));
        const height = Number(nxFloatHtmlAttr(image, 'height'));
        if (!width || !height) continue;
        const frame = clip || node;
        // SafeElement.setStyle assigns style[property], which cannot set CSS variables.
        const style = (await frame.getStyleAttribute()).replace(/(?:^|;)\s*(?:width|max-width|max-height|--inray-native-width)\s*:[^;]*/g,'');
        await frame.setStyleAttribute(`${style};width:min(${Math.min(100,scale)}%,var(--inray-desktop-width,100%));--inray-native-width:${Math.min(width,640,780*width/height)*scale/100}px;max-width:100%;max-height:none`);
      } finally { await omniRelease(clip); }
    }
    return true;
  } finally { for (const node of nodes) await omniRelease(node); }
}
