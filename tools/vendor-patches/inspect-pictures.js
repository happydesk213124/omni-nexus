// 크게보기's pictures: which draw of the picture this is (its history, counted at its head), and the other pictures of
// its message (a press on its left or right side, ← →).
// Spliced into the function that holds 크게보기's state, beside the surface's own code (inspect.mjs): actionCard,
// inspectOpen, nxInspectShell and the rest are that function's locals and are seen from nowhere else. This once rode
// with the chat's image history, outside that function, where every use of the state threw as it ran: the count never
// showed, and when the surface's click handler asked about the picture's side before anything else, every press
// threw there. No button of 크게보기 took a press, 닫기 neither, and Risu had to be started again.
// (tests/inspect-scope.test.mjs reads the built plugin for a use of the state from outside.)
omniInspectHistoryPaint = async (card, fullscreen, live) => {
  const shell = nxInspectShell;
  if (!shell || !card.id || !live()) return;
  if (!shell.historyLayer) {
    shell.historyBuild ||= (async () => {
      const layer = await H(nxInspectSurface.doc, 'div');
      // The count alone: no arrow is drawn on the picture.
      await layer.setInnerHTML(omniHistoryCore().imageHistoryControls(true,false));
      await layer.setStyleAttribute('position:absolute;inset:12px;pointer-events:none;');
      const dots = await layer.querySelector('[data-inray-history-dots]');
      // The side pressed lights for a moment and that is all (omniInspectMessageFlash). The light is the surface's own
      // child, not this layer's: the layer goes with the picture each time one is painted, and a light on it went out
      // as it was lit.
      const flash = await H(nxInspectSurface.doc, 'div', {style: 'display:none'});
      await nxInspectSurface.root.appendChild(flash);
      // Which of its message's pictures this is (2 / 3): at the picture's foot, shown when the count at its head is.
      const count = await H(nxInspectSurface.doc, 'div', {style: 'position:absolute;left:50%;bottom:8px;transform:translateX(-50%);padding:6px 9px;border-radius:16px;background:rgba(0,0,0,.38);color:white;font:11px/1 sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap;opacity:0;transition:opacity .16s;display:none'});
      await layer.appendChild(count);
      shell.messageFlash = flash; shell.messageCount = count; shell.messageCountText = '';
      shell.historyChrome = [dots, count].filter(Boolean);
      shell.historyLayer = layer;
    })().finally(() => {shell.historyBuild = null;});
    await shell.historyBuild;
  }
  if (!live()) return;
  await fullscreen.appendChild(shell.historyLayer);
  await omniInspectHistoryLayout(shell,fullscreen);
  shell.historyHover = !!shell.historyHover;
  for (const el of shell.historyChrome) await el.setStyle('opacity',shell.historyHover ? '1' : '0');
  // Which of the message's pictures this is, beside the history's own read: neither waits for the other.
  void omniInspectMessagePaint(shell, card.id, live).catch(error => y('warn', 'inspect.message', String(error)));
  const rows = await omniHistoryRows(card.id);
  if (live()) await omniHistoryPaint(shell.historyLayer, card.id, rows, true);
}, omniInspectHistoryLayout = async (shell, fullscreen) => {
  const gen = t._inspectGen;
  const image = await fullscreen.querySelector('img');
  try {
    if (!image) return null;
    const [rect, parent] = await Promise.all([image.getBoundingClientRect(),fullscreen.getBoundingClientRect()]);
    if (!inspectOpen || gen !== t._inspectGen || !rect.width || !rect.height) return null;
    const style = `position:absolute;left:${rect.left-parent.left}px;top:${rect.top-parent.top}px;width:${rect.width}px;height:${rect.height}px;pointer-events:none;`;
    // (The layer may not be built yet: a press can ask where the picture is before the first paint has made it.)
    if (shell.historyLayer && style !== shell.historyGeometry) { await shell.historyLayer.setStyleAttribute(style); shell.historyGeometry = style; }
    // Where the picture is, kept: a press on its side is told from this with nothing asked of the host first.
    shell.pictureRect = {left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width};
    return rect;
  } finally { await omniRelease(image); }
}, omniInspectHistoryHover = async (event) => {
  if(omniTouchMedia?.matches)return;
  const shell = nxInspectShell;
  if (!inspectOpen || t.uiOpen || !shell?.historyLayer || !Number.isFinite(event.clientX)) return;
  // Keep the final pointer position when events arrive faster than the bridge.
  shell.historyPointer = event;
  if (shell.historyHoverTimer || shell.historyHoverBusy) return;
  shell.historyHoverTimer = setTimeout(() => {
    shell.historyHoverTimer = null;
    void omniInspectHistoryHoverPaint(shell).catch(error=>y('warn','inspect.history.hover',String(error)));
  },60);
}, omniInspectHistoryHoverPaint = async (shell) => {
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
}, omniInspectHistoryTouch = async (event) => {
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
},
// A press on the picture's left or right side, and ← →: the pictures of the message this one is in, in the order they
// stand there, back and forth, and no further (the floating viewer's ‹ › go on into the next message; here the reader
// opened one message's picture).
// A step shows the other picture the way 크게보기 opened on this one, and the way the floating viewer shows a chat
// picture: the chat's own <img>, copied in. Nothing is read for it: not the chat (the whole character and every
// message across the host's bridge), and not the picture's file (megabytes read back and handed over as text, and a
// picture storage no longer holds never came at all).
// The message's pictures are read off its bubble, as Risu has drawn it, once when 크게보기 opens on one of them, and
// kept until it closes.
OMNI_INSPECT_SHOT = '[data-inlay-inline-shot]:not([data-inlay-inline-shot^="pending_"]),[x-inlay-inline-shot]:not([x-inlay-inline-shot^="pending_"])',
// Another draw of a picture (its history) is the same place in the message.
omniInspectRoot = value => String(value || '').replace(/_[rs]\d+$/, ''),
omniInspectMessageWhere = (message, id) => {
  const pos = message ? message.shots.findIndex(shot => omniInspectRoot(shot.id) === omniInspectRoot(id)) : -1;
  return pos >= 0 ? {row: message, pos} : null;
},
// The bubble that holds the picture, and the pictures in it: each one's tag off a shallow copy, never its HTML (a
// picture's HTML is its pixels). null when the picture is not in a message on screen.
omniInspectMessageRead = async (id) => {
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
},
// The message of the picture on show: what is kept when it holds the picture, else one read (the paints of one
// opening share it). A picture in no message on screen is a message of its own: nothing to step to, and not asked again.
omniInspectMessage = (shell, id) => {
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
},
// Whether a press fell on the picture. Sync: from the picture's last measure, nothing asked of the host.
omniInspectOnPicture = (x, y) => {
  const rect = nxInspectShell?.pictureRect;
  return !!rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
},
// -1 or 1 for a press on the picture's left or right side, 0 anywhere else.
omniInspectMessageSide = (x, y) => {
  const rect = nxInspectShell?.pictureRect;
  if (!omniInspectOnPicture(x, y)) return 0;
  const band = Math.max(44, Math.min(120, rect.width * .22));
  return x <= rect.left + band ? -1 : x >= rect.right - band ? 1 : 0;
},
// The side pressed lights at once and fades: the only thing a press shows there (no arrow is drawn on the picture).
omniInspectMessageFlash = (dir) => {
  const shell = nxInspectShell, rect = shell?.pictureRect, flash = shell?.messageFlash;
  if (!rect || !flash) return;
  const band = Math.max(44, Math.min(120, rect.width * .22)), turn = shell.messageFlashTurn = (shell.messageFlashTurn || 0) + 1;
  const place = 'position:fixed;top:' + rect.top + 'px;height:' + (rect.bottom - rect.top) + 'px;width:' + band + 'px;left:' + (dir < 0 ? rect.left : rect.right - band) + 'px;pointer-events:none;background:linear-gradient(' + (dir < 0 ? 90 : 270) + 'deg,rgba(255,255,255,.18),transparent);';
  void flash.setStyleAttribute(place + 'opacity:1;transition:none')
    .then(() => new Promise(done => setTimeout(done, 130)))
    .then(() => turn === shell.messageFlashTurn ? flash.setStyleAttribute(place + 'opacity:0;transition:opacity .22s') : null)
    .catch(() => {});
},
omniInspectMessageCount = async (shell, here) => {
  const total = here ? here.row.shots.length : 0, text = total > 1 ? (here.pos + 1) + ' / ' + total : '';
  if (text === shell.messageCountText) return;
  shell.messageCountText = text;
  await Promise.all([shell.messageCount.setTextContent(text), shell.messageCount.setStyle('display', text ? 'block' : 'none')]);
},
omniInspectMessagePaint = async (shell, id, live) => {
  const here = omniInspectMessageWhere(await omniInspectMessage(shell, id), id);
  if (live() && shell.messageCount) await omniInspectMessageCount(shell, here);
},
// A press on the surface, asked whether it is a step: true when it stepped. false when it is not one, and whatever
// goes wrong in the asking: the press then goes on to the buttons (an error here once left 닫기 itself dead).
omniInspectMessagePress = async (px, py) => {
  try {
    const shell = nxInspectShell;
    // A press that lands before the picture was first measured (just opened, the host slow to answer) has it
    // measured now: told from no measure, a press on its side was the picture's own and stepped nowhere.
    if (shell && !shell.pictureRect) await omniInspectHistoryLayout(shell, nxInspectSurface.fullscreen);
    const side = omniInspectMessageSide(px, py);
    return !!side && await omniInspectMessageStep(side);
  } catch (error) { y('error', 'inspect.message', String(error?.message || error)); return false; }
},
// Answered as the press lands: the side lights, the count turns and the surface is pointed at the other picture, none
// of them waiting on another. The message's pictures are known from the paint that showed this one, so nothing is
// asked of the host first.
omniInspectMessageStep = async (dir) => {
  const shell = nxInspectShell;
  if (!shell || !actionCard || !inspectOpen) return false;
  // Just opened, the message may not be read yet: the press waits for that one read.
  if (!omniInspectMessageWhere(shell.message, actionCard.id)) await omniInspectMessage(shell, actionCard.id);
  // From the picture on show now: a press that came while another was waiting steps on from where that one went.
  const card = actionCard;
  if (!card || !inspectOpen) return false;
  const here = omniInspectMessageWhere(shell.message, card.id);
  const next = here?.row.shots[here.pos + dir];
  if (!next) return false;
  omniInspectMessageFlash(dir);
  if (shell.messageCount) void omniInspectMessageCount(shell, {row: here.row, pos: here.pos + dir}).catch(() => {});
  const known = (t.gallery || []).find(row => String(row?.id || '') === next.id) || {};
  // The surface is pointed at the other picture, not closed and opened. _nxKeep: the one on show stays until the
  // other is copied in, with no ring between (showFullscreen).
  void Promise.resolve(t._nxInspectOpener({...known, id: next.id, _nxKeep: true}, next.asset, null)).catch(error => y('warn', 'inspect.message', String(error)));
  // The opener holds off the press that opened it (its lift lands on the surface). A step is not an opening: the
  // next press, however soon, is another step.
  inspectGuardUntil = 0;
  // A copy takes a few calls. When the host is slow to answer them, a ring turns in the picture's place meanwhile.
  const view = actionCard;
  setTimeout(() => {
    if (actionCard !== view || !inspectOpen || !view._nxKeep || !view._nxAssetLoading || view._nxImage || view._nxInspectError) return;
    view._nxKeep = false;
    void Promise.resolve(updateStickyInspect(view)).catch(() => {});
  }, 400);
  // Where the chat goes when 크게보기 closes (omniInspectMessageLeave).
  shell.messageLeft = {index: here.row.index, id: next.id};
  return true;
},
// The chat goes to the picture the reader stepped to, once, as 크게보기 closes: closed, they are at the picture they
// were looking at. Under 크게보기 the chat is not seen, and a scroll at each step had Risu draw messages for every
// picture passed. The floating viewer's own way there (float-viewer-nav.js): it puts back a page the scroll pushed.
omniInspectMessageLeave = (left) => {
  if (!left || typeof nxFloatReveal !== 'function') return;
  void Promise.resolve(nxFloatReveal(left.index, left.id)).catch(error => y('warn', 'inspect.message.reveal', String(error)));
},
omniInspectHistoryAction = async (action, card) => {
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
},
