// Where the chat's pictures are, read once and kept: a scroll asks Risu only where the list is now.
// Risu (DefaultChatScreen.svelte) scrolls .default-chat-screen; its message list (Chats.svelte, a div.flex-col-reverse)
// moves inside it, each message in its own div[x-hashed] that Risu swaps for a new one when the message changes
// (stream end, a bake, an edit). Read below the list's top, a picture's place holds while the chat scrolls and while
// a reply grows at the list's foot, so a scan is one pass (where the screen, the list and the picture on show are)
// and the rest is arithmetic. Every scan read the three messages around the middle before, a handle and a size each,
// five waits in a row. The pictures are read again, all in one pass, when the list changed and holds another number
// of them, when image history swaps one, or when the picture on show is not where it was read (older messages came
// in above it, a message grew).
let nxFloatListParent = null, nxFloatAnchor = null, nxFloatShots = null;
let nxFloatShotsDirty = false, nxFloatShotsStale = true, nxFloatListWatch = null, nxFloatShotWatch = null;
// Risu's sanitizer leaves a bake only its data- attributes; image history writes the picture it shows as x- ones.
const NX_FLOAT_SHOT = '[data-inlay-inline-shot]:not([data-inlay-inline-shot^="pending_"]),[x-inlay-inline-shot]:not([x-inlay-inline-shot^="pending_"])';
const NX_FLOAT_BUBBLE = '.risu-chat:has(' + NX_FLOAT_SHOT + ')';
async function nxFloatArrayLength(rows) {
  return Array.isArray(rows) ? rows.length : Number(await rows?.length?.()) || 0;
}
function nxFloatDropShots() {
  const shots = nxFloatShots; nxFloatShots = null;
  if (shots) for (const row of shots.rows) void omniRelease(row.node);
}
async function nxFloatDropPosition() {
  for (const watch of [nxFloatListWatch, nxFloatShotWatch]) if (watch) { await watch.disconnect(); await omniRelease(watch); }
  nxFloatListWatch = nxFloatShotWatch = null;
  nxFloatDropShots();
  await omniRelease(nxFloatAnchor); nxFloatAnchor = null;
  await omniRelease(nxFloatListParent); nxFloatListParent = null;
  nxFloatShotsStale = true; nxFloatShotsDirty = false;
}
// Legacy hosts only: recount on scrollend to recover a missed list change.
function nxFloatScrollEnded() { nxFloatShotsDirty = true; nxFloatScheduleScan(); }
// The list Risu draws messages into, heard for messages coming and going, and below it for image history's swaps.
async function nxFloatRefreshPosition(root) {
  await nxFloatDropPosition();
  // Asked together, so knowing the shape costs no extra round trip.
  const [first, wrapped] = await Promise.all([root.querySelector('.risu-chat'),
    Promise.resolve(root.querySelector('[x-hashed] > .risu-chat')).catch(() => null)]);
  await omniRelease(wrapped);
  let list = first ? await first.getParent?.() : null;
  // Risu (Chats.svelte) wraps each message in its own div[x-hashed] and swaps that
  // wrapper when the message changes (stream end, a bake). Watching the first
  // message's wrapper heard none of that; the list is the wrappers' parent.
  if (wrapped && list) {
    const wrapper = list;
    list = await wrapper.getParent?.();
    await omniRelease(wrapper);
  }
  nxFloatListParent = list || null;
  // Messages straight in the scrolled screen (no list of their own): the screen stays put, so places are read
  // against the first message, which scrolls with the rest.
  let flat = false;
  try { flat = !!list && !!await list.matches('.default-chat-screen'); } catch {}
  if (flat) nxFloatAnchor = first; else await omniRelease(first);
  nxFloatStructureDirty = false;
  if (!list) return;
  const epoch = nxFloatEpoch;
  nxFloatListWatch = await k.createMutationObserver(records => {
    void omniRelease(records);
    // Messages swapped may be another chat's: its two indices are read again, not taken from the last second.
    if (epoch === nxFloatEpoch) { nxFloatShotsDirty = true; omniScope.at = 0; nxFloatScheduleScan(); }
  });
  nxFloatShotWatch = await k.createMutationObserver(records => {
    void omniRelease(records);
    if (epoch === nxFloatEpoch) { nxFloatShotsStale = true; nxFloatScheduleScan(); }
  });
  // A message added, swapped or removed is the list's own children; a reply's text growing inside one is not heard.
  // Image history shows another picture by writing its x- attributes (image-history-runtime.js).
  await Promise.all([nxFloatListWatch.observe(list, {childList: true}),
    nxFloatShotWatch.observe(list, {subtree: true, attributes: true, attributeFilter: ['x-inlay-inline-shot', 'x-inray-asset']})]);
}
function nxFloatReadingGap(rect, y) { return Math.max(rect.top - y, y - rect.bottom, 0); }
// The message nearest the line y among `count` laid out in either order: a binary search reading only the rows it
// looks at, so a chat of hundreds costs a handful of calls.
async function nxFloatLocateReading(y, read, count) {
  const [first, last] = await Promise.all([read(0), read(count - 1)]);
  if (!first || !last) return null;
  const forward = first.rect.top <= last.rect.top;
  let lo = 0, hi = count - 1, best = first, gap = nxFloatReadingGap(first.rect, y);
  for (let steps = 0; lo <= hi && steps < 24; steps++) {
    const mid = Math.floor((lo + hi) / 2), row = await read(mid);
    if (!row) break;
    const distance = nxFloatReadingGap(row.rect, y);
    if (distance < gap) { best = row; gap = distance; }
    if (row.rect.height > 0 && distance === 0) return row;
    if (forward ? row.rect.bottom < y : row.rect.top > y) lo = mid + 1;
    else hi = mid - 1;
  }
  return best;
}
// Only a message's identity is kept, never its HTML or text.
function nxFloatBubbleTag(index, hostId) {
  return '<div data-chat-index="' + index + '" data-chat-id="' + String(hostId || '').replace(/"/g, '&quot;') + '">';
}
const nxFloatRectOf = node => node ? Promise.resolve(node.getBoundingClientRect()).catch(() => null) : Promise.resolve(null);
const nxFloatGone = r => !r || (!r.width && !r.height);
// Every picture Risu has drawn, in one pass: where it is below the anchor, which picture it is, and the message it
// is in (its number and id, which the viewer's actions and dots go by). Each one's tag is read off a shallow copy,
// never its HTML: image history's picture is a data URL (image-history-runtime.js).
async function nxFloatMeasureShots(root, anchor) {
  const refs = omniDomScope();
  try {
    const reverse = nxFloatSignal && CSS.supports('scroll-timeline: --nx-pic block');
    const [rawShots, rawBubbles, origin, reverseFlat] = await Promise.all([root.querySelectorAll(NX_FLOAT_SHOT), root.querySelectorAll(NX_FLOAT_BUBBLE),
      reverse ? root.querySelector(':scope.flex-col-reverse.relative > [x-nx-float-watch]') : null,
      reverse && nxFloatAnchor ? root.matches('.flex-col-reverse,[style*="column-reverse"]') : false]);
    refs.own(origin);
    const [nodes, bubbles] = await Promise.all([refs.all(rawShots), refs.all(rawBubbles)]);
    const [at, rects, tags, bubbleRects, bubbleTags, foot] = await Promise.all([nxFloatRectOf(anchor), Promise.all(nodes.map(nxFloatRectOf)),
      Promise.all(nodes.map(omniOpeningTag)), Promise.all(bubbles.map(nxFloatRectOf)), Promise.all(bubbles.map(omniOpeningTag)), nxFloatRectOf(origin)]);
    if (nxFloatGone(at)) return null;
    const messages = bubbles.map((_, i) => ({index: Number(nxFloatHtmlAttr(bubbleTags[i], 'data-chat-index') || -1),
      hostId: nxFloatHtmlAttr(bubbleTags[i], 'data-chat-id'), rect: bubbleRects[i], ids: []}));
    const rows = [];
    for (const [i, node] of nodes.entries()) {
      const r = rects[i], head = tags[i] || '';
      const id = nxFloatHtmlAttr(head, 'x-inlay-inline-shot') || nxFloatHtmlAttr(head, 'data-inlay-inline-shot');
      // Laid out with no height (folded away, hidden), it has no place to be shown at.
      if (!r?.height || !id || id.startsWith('pending_')) continue;
      const middle = (r.top + r.bottom) / 2;
      const message = messages.find(m => m.rect && middle >= m.rect.top && middle <= m.rect.bottom) || null;
      message?.ids.push(id);
      const asset = nxFloatHtmlAttr(head, 'x-inray-asset') || nxFloatHtmlAttr(head, 'data-inray-asset');
      rows.push({node: refs.keep(node), id, asset, key: id + '|' + asset, message, top: r.top - at.top, bottom: r.bottom - at.top});
    }
    // A flat reverse chat has no list wrapper. Its first message ends at the scroll origin.
    return {rows, count: nodes.length, at, foot:foot || (reverseFlat ? at : null)};
  } finally { await refs.close(); }
}
// The same pictures moved (a message above them grew, a line's control was shown or hidden): only where each one is
// now is read, one call each in one pass. false when one is gone or hidden: they are all read again then.
async function nxFloatReplaceShots(shots, anchor) {
  const [at, rects] = await Promise.all([nxFloatRectOf(anchor), Promise.all(shots.rows.map(row => nxFloatRectOf(row.node)))]);
  if (nxFloatGone(at) || rects.some(r => !r?.height)) return false;
  shots.rows.forEach((row, i) => { row.top = rects[i].top - at.top; row.bottom = rects[i].bottom - at.top; });
  shots.at = at;
  return true;
}
function nxFloatNearest(rows, at, top, bottom, y) {
  let best = null, distance = Infinity;
  for (const row of rows) {
    if (row.dead) continue;
    const shotTop = at.top + row.top, shotBottom = at.top + row.bottom;
    if (shotBottom <= top || shotTop >= bottom) continue;
    const d = Math.abs((shotTop + shotBottom) / 2 - y);
    if (d < distance) { best = row; distance = d; }
  }
  return best;
}
// A picture can win only while visible. Where neighbours overlap, hand over
// at their centre bisector, clamped to the overlap for very different heights.
// Coordinates are viewport bottoms measured from the list anchor.
function nxFloatPictureRanges(shots, h, initial) {
  const rows = shots.rows.filter(row => !row.dead).sort((a,b) => a.top - b.top);
  const values = new Map();
  if (initial) values.set(initial.key,0);
  const ranges = rows.map(row => {
    if (!values.has(row.key)) values.set(row.key,4*(values.size+(initial?0:1)));
    // Touching an edge without a visible pixel is still a miss in nxFloatNearest.
    return {row,lo:row.top+0.01,hi:row.bottom+h-0.01,value:values.get(row.key)};
  });
  for (let i=1;i<ranges.length;i++) {
    const a=ranges[i-1], b=ranges[i];
    if (b.lo >= a.hi) continue;
    const middle=(a.row.top+a.row.bottom+b.row.top+b.row.bottom)/4+h/2;
    a.hi=b.lo=Math.max(b.lo,Math.min(a.hi,middle+0.01));
  }
  return {ranges,values};
}
// The selected picture's own keyframe masks this write. In text-only gaps
// CSS falls back to the last selection, so neither direction wakes the host.
async function nxFloatRememberPicture(row) {
  const signal=nxFloatSignal, value=signal?.values?.get(row.key);
  if (value == null || signal.last === value) return;
  await signal.box.setStyleAttribute(NX_FLOAT_BOX_CSS+';--nx-last:'+value+'px');
  signal.last=value;
}
async function nxFloatSyncSignal(shots, sr, top, bottom) {
  const signal = nxFloatSignal;
  if (!signal || !nxFloatScrollStops || bottom <= top) return;
  const h=bottom-top, first=nxFloatNearest(shots.rows,shots.at,top,bottom,(top+bottom)/2)
    || shots.rows.find(row=>row.key===nxFloatShownKey);
  const {ranges,values}=nxFloatPictureRanges(shots,h,first);
  const groups=new Map(), rules=[], names=[], animations=[], spans=[], box='[x-nx-float-signal]';
  // Firefox view timelines can saturate in a reverse chat. Measure wheel
  // travel from the bottom marker on the chat's scroll timeline instead.
  if (shots.foot && ranges.length) {
    const zero=shots.foot.bottom-shots.at.top-(sr.bottom-bottom);
    const parts=ranges.reverse().map(({lo,hi,value})=>({lo:zero-hi,hi:zero-lo,value}));
    groups.set(shots,{parts});
  } else {
    // Use outer messages because a theme can clip the text around a picture.
    for (const part of ranges) {
      const row=part.row, m=row.message;
      const key=m?.index>=0 && m.rect?.height>0 ? m : row;
      if (!groups.has(key)) {
        const start=key===row ? row.top : m.rect.top-shots.at.top;
        const length=h+(key===row ? row.bottom-row.top : m.rect.height);
        const selector=key===row
          ? ':is([x-inlay-inline-shot="'+CSS.escape(row.id)+'"],[data-inlay-inline-shot="'+CSS.escape(row.id)+'"]:not([x-inlay-inline-shot]))'
          : '.risu-chat[data-chat-index="'+m.index+'"]';
        groups.set(key,{selector,start,length,parts:[]});
      }
      groups.get(key).parts.push(part);
    }
  }
  // Each message controls the same spacer only within its winning interval.
  // The underlying height takes over when no picture is visible.
  for (const {selector,start,length,parts} of groups.values()) {
    const lo=parts[0].lo, hi=parts[parts.length-1].hi;
    if (hi<=lo || (shots.foot && hi<=0)) continue;
    const name='nx-pic-'+names.length;
    names.push('--'+name);
    if (shots.foot) {
      rules.push('.default-chat-screen{scroll-timeline:--'+name+' block!important}');
      spans.push(lo+'px '+hi+'px');
    } else {
      const pct=x=>((x-start)*100/length).toFixed(7)+'%';
      rules.push('.default-chat-screen '+selector+'{view-timeline:--'+name+' block!important;view-timeline-inset:'+(top-sr.top)+'px '+(sr.bottom-bottom)+'px!important}');
      spans.push(pct(lo)+' '+pct(hi));
    }
    const frame=(x,v)=>((x-lo)*100/(hi-lo)).toFixed(7)+'%{height:'+v+'}';
    const keys=[];
    for (const [j,part] of parts.entries()) {
      keys.push(frame(part.lo,part.value+'px'));
      if (parts[j+1]?.lo>part.hi) keys.push(frame(part.hi,'var(--nx-last,0px)'));
    }
    keys.push(frame(hi,parts[parts.length-1].value+'px'));
    rules.push('@keyframes '+name+'{'+keys.join('')+'}');
    animations.push(name+' 1s steps(1,end)');
  }
  if (names.length) rules.push('body{timeline-scope:'+names.join(',')+'!important}',
    box+'>div{display:block!important;margin:0!important;padding:0!important;border:0!important}',
    box+'>div:first-child{height:var(--nx-last,0px);animation:'+animations.join(',')+'!important;animation-timeline:'+names.join(',')+'!important;animation-range:'+spans.join(',')+'!important}',
    box+'>div:last-child{height:2px!important;scroll-snap-align:start!important}');
  const css = rules.join('');
  signal.width = sr.width;
  signal.height = sr.height;
  signal.values=values;
  try {
    if (signal.css === undefined) {
      await signal.box.setInnerHTML('<div></div><div></div>');
      signal.last=0;
    }
    if (signal.last!==0) {
      await signal.box.setStyleAttribute(NX_FLOAT_BOX_CSS);
      signal.last=0;
    }
    if (signal.css === css) return;
    await signal.style.setTextContent(css);
    signal.css = css;
  } catch (error) {
    // A host can permit element listeners while rejecting style updates.
    nxFloatLog('picture.signal',String(error));
    await signal.dispose();
    signal.stops[0] = nxFloatLegacyScroll(signal.stops);
    await signal.stops[0];
  }
}
async function nxFloatReadPosition() {
  if (!nxFloatRoot || nxFloatBlocked() || nxFloatHidden || nxFloatDrag) return;
  nxFloatDirty = false;
  // Scrolling alone does not change chats. The list observer invalidates the
  // live scope on message replacement; remounts also require a fresh check.
  const scope = !nxFloatStructureDirty && omniScope.at && omniScope.scope?.sessionId === nxFloatSession
    ? omniScope.scope : await omniReadScope();
  if (!scope) return;
  // Another chat on the screen: the viewer is mounted on it afresh (its session, its pictures). A check of Risu's
  // settings every 3.2 s did that once, as it mounted the viewer again each time.
  if (scope.sessionId !== nxFloatSession) { if (scope.sessionId) void nxFloatEnsure().catch(() => {}); return; }
  omniPerf.viewerPasses++;
  const epoch = nxFloatEpoch, refs = omniDomScope();
  try {
    // The chat screen the viewer watches (nxFloatWatchChat); asked for only while it has none.
    let root = nxFloatWatchRoot;
    if (!root) { const h = await nxFloatChat(); if (!h) return; root = refs.own(h.root); refs.own(h.body); }
    if (nxFloatStructureDirty || !nxFloatListParent) await nxFloatRefreshPosition(root);
    const anchor = nxFloatAnchor || nxFloatListParent;
    if (!anchor || epoch !== nxFloatEpoch) return;
    // A replacement can keep the picture count but move the edges within each message.
    let shots = nxFloatShotsStale || (nxFloatSignal && nxFloatShotsDirty) ? null : nxFloatShots;
    const shown = shots?.rows.find(row => row.key === nxFloatShownKey) || null, recount = !!shots && nxFloatShotsDirty;
    nxFloatShotsDirty = false;
    // One pass: the screen, the anchor, the picture on show (still where it was read?) and, once the list changed,
    // how many pictures it holds now.
    const [sr, at, shownAt, rawShots] = await Promise.all([nxFloatRectOf(root), nxFloatRectOf(anchor), nxFloatRectOf(shown?.node),
      recount ? Promise.resolve(root.querySelectorAll(NX_FLOAT_SHOT)).catch(() => null) : null]);
    const count = rawShots ? await nxFloatArrayLength(rawShots) : -1;
    await omniRelease(rawShots);
    if (epoch !== nxFloatEpoch) return;
    // The screen was drawn anew (another chat): the viewer is mounted on it again; the list was swapped: read again.
    if (nxFloatGone(sr)) { nxFloatStructureDirty = nxFloatDirty = true; void nxFloatEnsure().catch(() => {}); return; }
    if (nxFloatGone(at)) { nxFloatStructureDirty = true; nxFloatScheduleScan(); return; }
    const reread = async () => {
      nxFloatDropShots();
      const next = nxFloatShots = await nxFloatMeasureShots(root, anchor);
      if (next) nxFloatShotsStale = false;
      return next;
    };
    // All read again when the list holds another number of pictures (or none was read yet); only where they are when
    // the one on show moved, unless one of them is gone.
    let fresh = false, now = at;
    const resized = nxFloatSignal && (nxFloatSignal.width !== sr.width || nxFloatSignal.height !== sr.height);
    const moved = resized || (!!shown && (!shownAt?.height || Math.abs(shownAt.top - at.top - shown.top) > 2
      || Math.abs(shownAt.height - (shown.bottom-shown.top)) > 2));
    if (!shots || (count >= 0 && count !== shots.count)) { shots = await reread(); fresh = true; }
    else if (moved) {
      // Message timelines need the new message bounds as well as the picture rects.
      if (nxFloatSignal || !await nxFloatReplaceShots(shots, anchor)) shots = await reread();
      fresh = true;
    }
    if (epoch !== nxFloatEpoch) return;
    if (!shots) { nxFloatStructureDirty = true; return; }
    if (fresh) now = shots.at;
    const vp = nxFloatViewport(), top = Math.max(0, sr.top), bottom = Math.min(vp.h, sr.bottom), y = (top + bottom) / 2;
    if (fresh && nxFloatSignal) await nxFloatSyncSignal(shots,sr,top,bottom);
    let best = nxFloatNearest(shots.rows, now, top, bottom, y);
    // A local miss keeps the existing pixels without painting or a wider search.
    if (!best || !nxFloatTracksPicture()) return;
    // ‹ › or a double tap just chose a picture: the scroll it caused must not
    // swap it for a neighbour that ended up nearer the middle.
    if (nxFloatNavHold && Date.now() < nxFloatNavHold.until && best.id !== nxFloatNavHold.id) return;
    const ids = nxFloatNavIds.join('|');
    if (best.id === nxFloatCardId && best.key === nxFloatShownKey) {
      nxFloatNavShots(best.message?.ids);
      if (nxFloatNavIds.join('|') !== ids) await nxFloatApply();
      return;
    }
    // Another picture to show: is it where the reading has it (one call; where they all are is read if not)?
    if (!fresh) {
      const [a, r] = await Promise.all([nxFloatRectOf(anchor), nxFloatRectOf(best.node)]);
      if (epoch !== nxFloatEpoch) return;
      if (nxFloatGone(a) || !r?.height || Math.abs(r.top - a.top - best.top) > 2) {
        if (nxFloatSignal || !await nxFloatReplaceShots(shots, anchor)) shots = await reread();
        if (epoch !== nxFloatEpoch) return;
        if (!shots) { nxFloatStructureDirty = true; return; }
        await nxFloatSyncSignal(shots,sr,top,bottom);
        best = nxFloatNearest(shots.rows, shots.at, top, bottom, y);
        if (!best || (nxFloatNavHold && Date.now() < nxFloatNavHold.until && best.id !== nxFloatNavHold.id)) return;
        if (best.id === nxFloatCardId && best.key === nxFloatShownKey) { nxFloatNavShots(best.message?.ids); return; }
      }
    }
    if (!nxFloatTracksPicture()) return;
    const message = best.message;
    if (!await nxFloatSelect(best.id, message ? nxFloatBubbleTag(message.index, message.hostId) : '', best.asset, best, scope)) return;
    await nxFloatRememberPicture(best);
    nxFloatNavShots(message?.ids);
    await nxFloatApply();
  } finally { await refs.close(); }
}
// The message at the chat's reading line, for an action that goes by it (태그·재생성·노트·인물, ‹ › from a message
// with no picture): asked of Risu then, never on a scroll. Every scan found it before, the three messages around
// the middle read each time.
async function nxFloatReadTarget() {
  if (!nxFloatTracksPicture()) omniScope.at = 0;
  const scope = await omniReadScope().catch(() => null);
  if (!scope || scope.sessionId !== nxFloatSession) return null;
  const epoch = nxFloatEpoch, refs = omniDomScope();
  try {
    const h = await nxFloatChat(); if (!h) return null;
    refs.own(h.root); refs.own(h.body);
    const [sr, list] = await Promise.all([h.root.getBoundingClientRect(), h.root.querySelectorAll('.risu-chat')]);
    refs.own(list);
    const count = await nxFloatArrayLength(list), vp = nxFloatViewport();
    const y = (Math.max(0, sr.top) + Math.min(vp.h, sr.bottom)) / 2;
    // Keep the host's array lazy: unwrapping it would create a proxy per message.
    const read = async slot => {
      if (slot < 0 || slot >= count) return null;
      const node = refs.own(Array.isArray(list) ? list[slot] : await list.at(slot));
      return node ? {slot, node, rect: await node.getBoundingClientRect()} : null;
    };
    const row = count ? await nxFloatLocateReading(y, read, count) : null;
    if (epoch !== nxFloatEpoch) return null;
    if (!row) { omniFooterTargets.delete(nxFloatKey); return null; }
    const tag = await omniOpeningTag(row.node);
    const index = Number(nxFloatHtmlAttr(tag, 'data-chat-index') || -1);
    nxFloatReadingIndex = index;
    await nxFloatSetTarget(null, nxFloatBubbleTag(index, nxFloatHtmlAttr(tag, 'data-chat-id')), () => epoch === nxFloatEpoch);
    return omniFooterTargets.get(nxFloatKey) || null;
  } finally { await refs.close(); }
}
