const omniHistoryCache = new Map();
let omniHistoryHoverBusy = false, omniHistoryHoverAt = 0;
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
async function omniHistoryHover() {
  if (omniTouchMedia?.matches || omniHistoryHoverBusy || t._nxHostInspectOpen || Date.now() - omniHistoryHoverAt < 150) return;
  omniHistoryHoverBusy = true; omniHistoryHoverAt = Date.now();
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
  } finally { for (const node of nodes || []) await omniRelease(node); omniHistoryHoverBusy = false; }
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

async function omniInspectHistoryPaint(card, fullscreen, live) {
  const shell = nxInspectShell;
  if (!shell || !card.id || !live()) return;
  if (!shell.historyLayer) {
    shell.historyBuild ||= (async () => {
      const layer = await H(nxInspectSurface.doc, 'div');
      await layer.setInnerHTML(omniHistoryCore().imageHistoryControls(true,false));
      await layer.setStyleAttribute('position:absolute;inset:12px;pointer-events:none;');
      const buttons = await nxUnwrapSafeNodes(await layer.querySelectorAll('[data-inray-history],[x-inray-history]'));
      const dots = await layer.querySelector('[data-inray-history-dots]');
      // The picture's left and right sides: a press there steps to the picture before or after this one in its message
      // (as ← → do: inspect-surface.js). Nothing is drawn on them, no arrow and no band: the side pressed lights for a
      // moment and that is all (omniInspectMessageFlash). The light is the surface's own child, not this layer's:
      // the layer goes with the picture each time one is painted, and a light on it went out as it was lit.
      const flash = await H(nxInspectSurface.doc, 'div', {style: 'display:none'});
      await nxInspectSurface.root.appendChild(flash);
      // Which of its message's pictures this is (2 / 3): at the picture's foot, shown when the count at its head is.
      const count = await H(nxInspectSurface.doc, 'div', {style: 'position:absolute;left:50%;bottom:8px;transform:translateX(-50%);padding:6px 9px;border-radius:16px;background:rgba(0,0,0,.38);color:white;font:11px/1 sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap;opacity:0;transition:opacity .16s;display:none'});
      await layer.appendChild(count);
      shell.messageFlash = flash; shell.messageCount = count; shell.messageCountText = '';
      shell.historyChrome = [...buttons, dots, count].filter(Boolean);
      shell.historyZones = await Promise.all(buttons.map(async el => ({ el, act:'history-' + await omniHistoryAttr(el,'inray-history'), charI:-1 })));
      shell.historyLayer = layer;
    })().finally(() => {shell.historyBuild = null;});
    await shell.historyBuild;
  }
  if (!live()) return;
  await fullscreen.appendChild(shell.historyLayer);
  await omniInspectHistoryLayout(shell,fullscreen);
  shell.historyHover = !!shell.historyHover;
  for (const el of shell.historyChrome) await el.setStyle('opacity',shell.historyHover ? '1' : '0');
  inspectZones = [...shell.zones, ...shell.charZones, ...shell.historyZones];
  // Which of the message's pictures this is, beside the history's own read: neither waits for the other.
  if (shell.messageCount) void omniInspectMessagePaint(shell, card.id, live).catch(error => y('warn', 'inspect.message', String(error)));
  const rows = await omniHistoryRows(card.id);
  if (live()) await omniHistoryPaint(shell.historyLayer, card.id, rows, true);
}
async function omniInspectHistoryLayout(shell, fullscreen) {
  const gen = t._inspectGen;
  const image = await fullscreen.querySelector('img');
  try {
    if (!image) return null;
    const [rect, parent] = await Promise.all([image.getBoundingClientRect(),fullscreen.getBoundingClientRect()]);
    if (!inspectOpen || gen !== t._inspectGen || !rect.width || !rect.height) return null;
    const style = `position:absolute;left:${rect.left-parent.left}px;top:${rect.top-parent.top}px;width:${rect.width}px;height:${rect.height}px;pointer-events:none;`;
    if (style !== shell.historyGeometry) { await shell.historyLayer.setStyleAttribute(style); shell.historyGeometry = style; }
    // Where the picture is, kept: a press on its side is told from this with nothing asked of the host first.
    shell.pictureRect = {left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width};
    return rect;
  } finally { await omniRelease(image); }
}
async function omniInspectHistoryHover(event) {
  if(omniTouchMedia?.matches)return;
  const shell = nxInspectShell;
  if (!inspectOpen || t.uiOpen || !shell?.historyZones || !Number.isFinite(event.clientX)) return;
  // Keep the final pointer position when events arrive faster than the bridge.
  shell.historyPointer = event;
  if (shell.historyHoverTimer || shell.historyHoverBusy) return;
  shell.historyHoverTimer = setTimeout(() => {
    shell.historyHoverTimer = null;
    void omniInspectHistoryHoverPaint(shell).catch(error=>y('warn','inspect.history.hover',String(error)));
  },60);
}
async function omniInspectHistoryHoverPaint(shell) {
  const event = shell.historyPointer;
  shell.historyPointer = null;
  if (!inspectOpen || t.uiOpen || !event) return;
  shell.historyHoverBusy = true;
  const gen = t._inspectGen;
  try {
    let action = null;
    if (await hitEl(shell.sheet,event.clientX,event.clientY)) {
      for (const zone of shell.zones) if (await hitEl(zone.el,event.clientX,event.clientY)) { action = zone.el; break; }
    }
    if (!inspectOpen || gen !== t._inspectGen) return;
    if (action !== shell.hoverAction) {
      // A lit ⭐ (a favourite, inspect-runtime.js) goes back to its own colour, not the plain one.
      if (shell.hoverAction) await shell.hoverAction.setStyle('background', shell.hoverAction === shell.favBtn && shell.favOn ? 'var(--nx-accent-soft,rgba(251,191,36,.3))' : 'transparent');
      if (action) await action.setStyle('background','var(--nx-panel2,rgba(65,55,90,.85))');
      shell.hoverAction = action;
    }
    const rect = await omniInspectHistoryLayout(shell,nxInspectSurface.fullscreen);
    const hovered = !!rect && event.clientX>=rect.left && event.clientX<=rect.right && event.clientY>=rect.top && event.clientY<=rect.bottom;
    if (!inspectOpen || gen !== t._inspectGen || hovered === shell.historyHover) return;
    shell.historyHover = hovered;
    for (const el of shell.historyChrome) await el.setStyle('opacity',hovered?'1':'0');
  } finally {
    shell.historyHoverBusy = false;
    if (shell.historyPointer) void omniInspectHistoryHover(shell.historyPointer);
  }
}
async function omniInspectHistoryTouch(event) {
  if(!omniTouchMedia?.matches || !nxInspectShell?.historyLayer)return false;
  const shell=nxInspectShell,gen=t._inspectGen;
  const rect=await omniInspectHistoryLayout(shell,nxInspectSurface.fullscreen);
  if(!inspectOpen || gen!==t._inspectGen || !rect || event.clientX<rect.left || event.clientX>rect.right || event.clientY<rect.top || event.clientY>rect.bottom)return false;
  // Join fullscreen's existing paint queue so an old touch timeout cannot
  // overwrite a newly opened image while SafeDOM writes are still in flight.
  const paint=nxInspectPaint.then(async()=>{
    if(!inspectOpen || gen!==t._inspectGen)return false;
    clearTimeout(shell.historyTouchTimer);shell.historyHover=true;
    await nxInspectSurface.fullscreen.setAttribute('x-inray-touch','1');
    await Promise.all(shell.historyChrome.map(el=>el.setStyle('opacity','1')));
    shell.historyTouchTimer=setTimeout(()=>{
      shell.historyTouchTimer=null;
      nxInspectPaint=nxInspectPaint.then(async()=>{
        if(!inspectOpen || gen!==t._inspectGen)return;
        shell.historyHover=false;
        await nxInspectSurface.fullscreen.setAttribute('x-inray-touch','0');
        await Promise.all(shell.historyChrome.map(el=>el.setStyle('opacity','0')));
      }).catch(error=>y('warn','inspect.touch.hide',String(error)));
    },2000);
    return true;
  });
  nxInspectPaint=paint.catch(()=>{});return paint;
}
// 크게보기, a press on the picture's left or right side and ← →: the pictures of the message this one is in, in the
// order they stand there, back and forth, and no further (the floating viewer's ‹ › go on into the next message; here
// the reader opened one message's picture).
// They are read off the message's own bubble, as Risu has drawn it, once when 크게보기 opens on one of them, and kept
// until it closes. The chat is never read for it: a read of the chat is the whole character and every message across
// the host's bridge (Z), and asked at each paint and each step it held Risu still: every button dead until Risu was
// started again.
const OMNI_INSPECT_SHOT = '[data-inlay-inline-shot]:not([data-inlay-inline-shot^="pending_"]),[x-inlay-inline-shot]:not([x-inlay-inline-shot^="pending_"])';
let omniInspectRevealTimer = 0;
function omniInspectOnTouch() { return !!omniTouchMedia?.matches; }
// Another draw of a picture (its history) is the same place in the message.
const omniInspectRoot = value => String(value || '').replace(/_[rs]\d+$/, '');
function omniInspectMessageWhere(message, id) {
  const pos = message ? message.shots.findIndex(shot => omniInspectRoot(shot.id) === omniInspectRoot(id)) : -1;
  return pos >= 0 ? {row: message, pos} : null;
}
// The bubble that holds the picture, and the pictures in it: each one's tag off a shallow copy, never its HTML (a
// picture's HTML is its pixels). null when the picture is not in a message on screen.
async function omniInspectMessageRead(id) {
  if (typeof omniOpeningTag !== 'function' || typeof omniDomScope !== 'function') return null;
  const ids = [...new Set([String(id || ''), omniInspectRoot(id)])].filter(one => /^[\w-]+$/.test(one));
  const doc = ids.length ? t.hostDoc || await ue() : null;
  if (!doc) return null;
  const refs = omniDomScope();
  try {
    const mine = ids.map(one => '[data-inlay-inline-shot="' + one + '"],[x-inlay-inline-shot="' + one + '"]').join(',');
    // One ask where the host's selectors know :has; else up from the picture, a tag at a time.
    let bubble = null;
    try { bubble = refs.own(await doc.querySelector('.risu-chat:has(' + mine + ')')); } catch {}
    if (!bubble) {
      let node = refs.own(await doc.querySelector(mine));
      for (let depth = 0; node && depth < 12; depth++) {
        if (/\sclass=["'][^"']*\brisu-chat\b/.test(await omniOpeningTag(node))) { bubble = node; break; }
        node = typeof node.getParent === 'function' ? refs.own(await node.getParent()) : null;
      }
    }
    if (!bubble) return null;
    const nodes = await refs.all(await bubble.querySelectorAll(OMNI_INSPECT_SHOT));
    const [head, tags] = await Promise.all([omniOpeningTag(bubble), Promise.all(nodes.map(omniOpeningTag))]);
    const shots = [], seen = new Set();
    for (const tag of tags) {
      const one = nxFloatHtmlAttr(tag, 'x-inlay-inline-shot') || nxFloatHtmlAttr(tag, 'data-inlay-inline-shot');
      if (!one || one.startsWith('pending_') || seen.has(omniInspectRoot(one))) continue;
      seen.add(omniInspectRoot(one));
      shots.push({id: one, asset: nxFloatHtmlAttr(tag, 'x-inray-asset') || nxFloatHtmlAttr(tag, 'data-inray-asset')});
    }
    const index = Number(nxFloatHtmlAttr(head, 'data-chat-index'));
    return {index: Number.isInteger(index) ? index : -1, shots};
  } finally { await refs.close(); }
}
// The message of the picture on show: what is kept when it holds the picture, else one read (the paints of one
// opening share it). A picture in no message on screen is a message of its own: nothing to step to, and not asked again.
function omniInspectMessage(shell, id) {
  if (omniInspectMessageWhere(shell.message, id)) return Promise.resolve(shell.message);
  const root = omniInspectRoot(id);
  if (shell.messageReading?.root !== root) {
    const reading = shell.messageReading = {root, task: omniInspectMessageRead(id).catch(() => null).then(read => {
      const message = omniInspectMessageWhere(read, id) ? read : {index: -1, shots: [{id: String(id), asset: ''}]};
      if (shell.messageReading === reading) { shell.messageReading = null; shell.message = message; }
      return message;
    })};
  }
  return shell.messageReading.task;
}
// The picture's address: itself when it is at hand, else a promise of it (it is being read).
function omniInspectMessageSrc(id) {
  const native = globalThis.__INLAY_NATIVE__;
  return (typeof native?.resolveImageUrl === 'function' && native.resolveImageUrl(id)) || native.ensureImageUrl(id);
}
// Whether a press fell on the picture. Sync: from the picture's last measure, nothing asked of the host.
function omniInspectOnPicture(x, y) {
  const rect = nxInspectShell?.pictureRect;
  return !!rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}
// -1 or 1 for a press on the picture's left or right side, 0 anywhere else.
function omniInspectMessageSide(x, y) {
  const rect = nxInspectShell?.pictureRect;
  if (!omniInspectOnPicture(x, y)) return 0;
  const band = Math.max(44, Math.min(120, rect.width * .22));
  return x <= rect.left + band ? -1 : x >= rect.right - band ? 1 : 0;
}
// The side pressed lights at once and fades: the only thing a press shows there (no arrow is drawn on the picture).
function omniInspectMessageFlash(dir) {
  const shell = nxInspectShell, rect = shell?.pictureRect, flash = shell?.messageFlash;
  if (!rect || !flash) return;
  const band = Math.max(44, Math.min(120, rect.width * .22)), turn = shell.messageFlashTurn = (shell.messageFlashTurn || 0) + 1;
  const place = 'position:fixed;top:' + rect.top + 'px;height:' + (rect.bottom - rect.top) + 'px;width:' + band + 'px;left:' + (dir < 0 ? rect.left : rect.right - band) + 'px;pointer-events:none;background:linear-gradient(' + (dir < 0 ? 90 : 270) + 'deg,rgba(255,255,255,.18),transparent);';
  void flash.setStyleAttribute(place + 'opacity:1;transition:none')
    .then(() => new Promise(done => setTimeout(done, 130)))
    .then(() => turn === shell.messageFlashTurn ? flash.setStyleAttribute(place + 'opacity:0;transition:opacity .22s') : null)
    .catch(() => {});
}
async function omniInspectMessageCount(shell, here) {
  const total = here ? here.row.shots.length : 0, text = total > 1 ? (here.pos + 1) + ' / ' + total : '';
  if (text === shell.messageCountText) return;
  shell.messageCountText = text;
  await Promise.all([shell.messageCount.setTextContent(text), shell.messageCount.setStyle('display', text ? 'block' : 'none')]);
}
async function omniInspectMessagePaint(shell, id, live) {
  const here = omniInspectMessageWhere(await omniInspectMessage(shell, id), id);
  if (!live() || !shell.messageCount) return;
  await omniInspectMessageCount(shell, here);
  // The ones beside it are read ahead, once for each picture shown: a step to one shows at once, with no ring.
  if (!here || shell.messageAhead === id) return;
  shell.messageAhead = id;
  for (const near of [here.row.shots[here.pos + 1], here.row.shots[here.pos - 1]]) if (near) void Promise.resolve(omniInspectMessageSrc(near.id)).catch(() => {});
}
// Answered as the press lands: the side lights, the count turns and the surface is pointed at the other picture (a
// ring turns in its place while its address is still being read), none of them waiting on another. The message's
// pictures are known from the paint that showed this one, so nothing is asked of the host first.
async function omniInspectMessageStep(dir, card) {
  const shell = nxInspectShell;
  if (!shell || !card || actionCard !== card || !inspectOpen) return false;
  const here = omniInspectMessageWhere(shell.message, card.id) || omniInspectMessageWhere(await omniInspectMessage(shell, card.id), card.id);
  const next = here?.row.shots[here.pos + dir];
  if (!next || actionCard !== card || !inspectOpen) return false;
  omniInspectMessageFlash(dir);
  if (shell.messageCount) void omniInspectMessageCount(shell, {row: here.row, pos: here.pos + dir}).catch(() => {});
  const known = (t.gallery || []).find(row => String(row?.id || '') === next.id) || {id: next.id};
  // The surface is pointed at the other picture, not closed and opened: as a step through a picture's history is.
  void Promise.resolve(t._nxInspectOpener({...known, _nxHistorySrc: omniInspectMessageSrc(next.id)}, next.asset, null)).catch(error => y('warn', 'inspect.message', String(error)));
  // The opener holds off the press that opened it (its lift lands on the surface). A step is not an opening: the
  // next press, however soon, is another step.
  inspectGuardUntil = 0;
  omniInspectMessageReveal(here.row.index, next.id, here.pos + dir);
  return true;
}
// The chat goes to the picture stepped to, under 크게보기: closed, the reader is at the picture they were looking at.
// Once the reader rests on a picture: stepped through quickly, a scroll for each one was Risu drawing messages for each.
function omniInspectMessageReveal(index, id, pos) {
  clearTimeout(omniInspectRevealTimer);
  omniInspectRevealTimer = setTimeout(() => { void omniInspectMessageScroll(index, id, pos).catch(error => y('warn', 'inspect.message.reveal', String(error))); }, 220);
}
async function omniInspectMessageScroll(index, id, pos) {
  if (typeof omniDomScope !== 'function') return;
  const doc = t.hostDoc || await ue();
  if (!doc) return;
  const refs = omniDomScope();
  try {
    let shot = /^[\w-]+$/.test(String(id || '')) ? refs.own(await doc.querySelector('[data-inlay-inline-shot="' + id + '"],[x-inlay-inline-shot="' + id + '"]')) : null;
    // Drawn again since it was read (another draw of it on show): the message's picture in that place, or the message.
    if (!shot && index >= 0) {
      const bubble = refs.own(await doc.querySelector('.risu-chat[data-chat-index="' + index + '"]'));
      if (bubble) shot = (await refs.all(await bubble.querySelectorAll(OMNI_INSPECT_SHOT)))[pos] || bubble;
    }
    if (!shot) return;
    // In a chat too short to scroll that far the page itself moves: omniScrollInto puts it back (scroll-runtime.js).
    if (typeof omniScrollInto === 'function') await omniScrollInto(shot, {block: 'center', inline: 'nearest'});
    else await shot.scrollIntoView({block: 'center', inline: 'nearest'});
  } finally { await refs.close(); }
}
async function omniInspectHistoryAction(action, card) {
  if (!card || actionCard !== card || !inspectOpen) return;
  if (action === 'pin') {
    const result = await K('/v1/cards/' + encodeURIComponent(card.id) + '/pin', {method:'POST',body:{}});
    if (result?.ok === false) throw new Error(result.error?.message || '고정 실패');
    return;
  }
  const rows = await omniHistoryRows(card.id), index = rows.findIndex(row => row.id === card.id);
  const next = rows[Math.max(0, Math.min(rows.length - 1, index + (action === 'prev' ? -1 : 1)))];
  if (!next || next.id === card.id || actionCard !== card || !inspectOpen) return;
  const src = await globalThis.__INLAY_NATIVE__.ensureImageUrl(next.id);
  if (!src || actionCard !== card || !inspectOpen) return;
  // The open image mirror is independent of the message; only pin writes chat.
  await t._nxInspectOpener({...card, id:next.id, _nxHistorySrc:src}, next.asset_name, null);
}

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
