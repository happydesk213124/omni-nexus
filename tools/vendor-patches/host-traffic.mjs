/**
 * Host traffic repairs, applied to the finished UI bundle (after every other
 * patch), so each needle is exactly the code that runs.
 *
 * Every SafeDOM call is a postMessage round trip. Older V3 hosts also attach
 * element listeners to the document. On a slow
 * bridge (RisuNest) the pieces below were pure background cost: they served the
 * retired sticky pins, repeated a document listener, or re-read a whole
 * character to learn that nothing had changed.
 */
import { readFileSync } from 'node:fs';
export function repairHostTraffic(source) {
  let out = source;
  const replace = (needle, patch) => {
    const found = out.split(needle).length - 1;
    if (found !== 1) throw new Error(`[host traffic] expected 1, got ${found}: ${needle.slice(0, 100)}`);
    out = out.replace(needle, () => patch);
  };
  const pinsOff = 't.backendSettings?.card?.overlay_markers === !1';

  // Only callers which need a live chat (never a full character or an override)
  // opt in. Unknown scopes still go through the original host lookup.
  replace('  async function Z(e = {}) {', `  async function Z(e = {}) {
    if (e.chatOnly && e.useOverride === false) {
      const scope = await globalThis.__OMNI_LIVE_CHAT__?.readKnownChat().catch(() => null);
      if (scope) return scope;
    }`);
  // Rebinding the gallery and locating a message only use the parsed rows.
  // Don't expose a scope with fabricated character ids to these readers.
  replace('  async function Za() {', '  async function Za(messagesOnly = false) {');
  replace('o = e >= 0 ? await D("getCharacterFromIndex", () => k.getCharacterFromIndex?.(e), null) : null, a = e >= 0',
    'o = !messagesOnly && e >= 0 ? await D("getCharacterFromIndex", () => k.getCharacterFromIndex?.(e), null) : null, a = e >= 0');
  replace('    return {\n      charIndex: e,\n      chatIndex: n,\n      character: o,\n      chat: a,',
    '    if (messagesOnly) return { messages: p };\n    return {\n      charIndex: e,\n      chatIndex: n,\n      character: o,\n      chat: a,');
  for (const call of ['const scope = await Za();\n          const rebound = VC.rebindGalleryMessageIndexes',
    'msgs = (await Za())?.messages || [];', 'return (await Za()).messages;',
    'const a = await Za().catch(() => null);\n    let r = -1;']) {
    replace(call, call.replace('Za()', 'Za(true)'));
  }

  // The unified scope already includes this bot's chat list. Only a scope
  // without it needs the catalog, which also contains every other bot.
  replace('    for (const s of n?.chats || []) {\n      const c = w(s.id || `chat_${s.index}`);',
    '    const chats = Array.isArray(e.character?.chats) ? e.character.chats : n?.chats || [];\n' +
    '    for (const [index, s] of chats.entries()) {\n      const c = w(s?.id || s?.chatId || `chat_${index}`);');
  replace('      await ia();\n    } catch {\n    }\n    const o = rootChatSessionIds(e);',
    '      if (!Array.isArray(e.character?.chats)) await ia();\n    } catch {\n    }\n    const o = rootChatSessionIds(e);');

  // 1. Pins bound scroll + scrollend on the chat and 7 ancestors: 16 more
  //    document listeners, i.e. 16 extra messages per scroll event.
  replace('  async function Ha(e) {\n    const n = t.overlayUi;\n    if (!n?.onStickyScroll || !e) return;\n    await zt();\n',
    '  async function Ha(e) {\n    const n = t.overlayUi;\n    if (!n?.onStickyScroll || !e) return;\n    await zt();\n' +
    '    // Pin-only; the document scroll listener already sees every scroll.\n' +
    `    if (${pinsOff}) { n.extraScrollBindings = []; return; }\n`);

  // 2. The pin segment watch ticked every 400ms forever and re-read the whole
  //    character every ~10s; scope changes are caught by pointer/scroll events.
  replace('  function Gt() {\n    const e = t.overlayUi;\n',
    `  function Gt() {\n    if (${pinsOff}) return;\n    const e = t.overlayUi;\n`);

  // 3. Scroll settle re-read the message list and rects only to hand them to a
  //    scroll selection that returns at once (Da ignores source "scroll").
  replace('        settleScrollTrackNow();\n        nxScheduleStickyScrollSnap("settle");\n      };',
    `        if (${pinsOff}) return;\n        settleScrollTrackNow();\n        nxScheduleStickyScrollSnap("settle");\n      };`);

  // 4. A second document scroll listener for the same handler.
  replace('b = await fe(n, "scroll", u, !0), C = await fe(e, "scroll", u, !0)',
    'b = null, C = await fe(e, "scroll", u, !0)');

  // 5. Session bookkeeping. A failed character/chat read used to invent ids
  //    (char_<index>, chat_<index>): a fake session switch that cleared the
  //    selection and reloaded the gallery. A click selection also writes the live
  //    chat into lastScope, so the unified UI session is compared on its own.
  replace('    }, S = t.lastScope?.sessionId || "";\n    if (e.useOverride === !1) return C;\n',
    '    }, S = t._uiSessionId || "";\n' +
    '    if ((o >= 0 && !s) || (!unified && o >= 0 && a >= 0 && !c)) {\n' +
    '      if (t.lastScope?.sessionId) return y("warn", "session.skip", "host read failed · keep " + String(t.lastScope.sessionId).slice(-8)), t.lastScope;\n' +
    '    }\n' +
    '    if (r && s) globalThis.__OMNI_LIVE_CHAT__?.rememberLiveBot(s, o);\n' +
    '    if (e.useOverride === !1) return C;\n');
  replace('      if (t.pendingSessionCount >= 2) return t.pendingSessionId = "", t.pendingSessionCount = 0, t.lastScope = C, await oa(S, b),',
    '      if (t.pendingSessionCount >= 2) return t.pendingSessionId = "", t.pendingSessionCount = 0, t._uiSessionId = b, t.lastScope = C, await oa(S, b),');
  replace('    return t.pendingSessionId = "", t.pendingSessionCount = 0, t.lastScope = C, C;\n  }',
    '    return t.pendingSessionId = "", t.pendingSessionCount = 0, t._uiSessionId = b, t.lastScope = C, C;\n  }');

  // The settings session groups chats by character. The floating viewer instead
  // needs the live chat, even when only the chat within the same bot changed.
  replace('    if (t._nxScopeFromScroll && typeof nxScrollDbg == "function") nxScrollDbg("scopeCheck", "Z() host index (from scroll)");\n    Z().catch(() => {});\n  }',
    `    const pinned = t.scopeOverride && t.scopeOverride.charIndex != null && t.scopeOverride.charIndex !== "live";
    const live = omniScope.scope;
    Promise.all([k.getCurrentCharacterIndex?.(), k.getCurrentChatIndex?.()]).then(async ([ci, ti]) => {
      if (t.unloading || !(Number(ci) >= 0 && Number(ti) >= 0)) return;
      if ((!pinned && Number(ci) !== Number(t.lastScope?.charIndex)) || t.pendingSessionId) await Z();
      if (!live || Number(ci) !== live.charIndex || Number(ti) !== live.chatIndex) {
        omniScope.at = 0;
        if (nxFloatRoot && !nxFloatBlocked()) await nxFloatEnsure();
      }
    }).catch(() => {});
  }`);
  // SafeDocument proxies expose arbitrary names as functions even when the
  // host has no implementation. Use the existing geometry fallback directly.
  const section = (start, end) => {
    const i = out.indexOf(start), j = out.indexOf(end, i + start.length);
    if (i < 0 || j < 0 || out.indexOf(start, i + 1) >= 0) throw Error('[host traffic] missing or ambiguous ' + start);
    return out.slice(i, j);
  };
  replace(section('  async function Oa(e, n, o, a) {', '  async function Ra(e, n, o) {'), '');
  replace('    let r = await Oa(e, n, o, a);\n    return r === -2 ? !1 : (r < 0 && (r = await Ra(n, o, a)), r < 0 ?',
    '    const r = await Ra(n, o, a);\n    return (r < 0 ?');
  replace('      let r = await Oa(e, x, I, a);\n      if (r === -2) return;\n      r < 0 && (r = await Ra(x, I, a));',
    '      const r = await Ra(x, I, a);');
  replace('    if (!(pick >= 0)) pick = await Oa(doc, px, py, els);\n', '');
  replace(section('    try {\n      let a = await e.elementFromPoint(n, o);', '    return !1;\n  }\n  function scrollTrackEnabled()'),
    `    let ignored = [];
    try {
      ignored = await nxUnwrapSafeNodes(await e.querySelectorAll('[x-inlay-ignore="true"]'));
      for (const node of ignored) if (await hitEl(node, n, o)) return !0;
    } catch {
    } finally {
      for (const node of ignored || []) await omniRelease(node);
    }
`);
  if (out.includes('.elementFromPoint(')) throw Error('[host traffic] unsupported SafeDOM hit test');

  // Touch scroll cancellation must be armed at once. On a mouse, the release
  // coordinates also cover a drag completed before the first hit test answers.
  replace('      nxPointerWork=nxPointerWork.catch(()=>{}).then(()=>resolvePointerDown(f,physical));',
    `      physical.direct = !!f.nxNode;
      physical.defer = !physical.direct && nxDesktopPointer() && !inspectOpen && !t._nxHostInspectOpen && messageSelectGesture() === "off";
      physical.controls = false;
      nxPointerWork=nxPointerWork.catch(()=>{}).then(()=>resolvePointerDown(f,physical));`);
  replace('      physical?.held.delete(f.pointerId??0);',
    `      physical?.held.delete(f.pointerId??0);
      if (physical?.defer && Number.isFinite(f.clientX) && Number.isFinite(f.clientY))
        physical.movement = Math.hypot(f.clientX-physical.x, f.clientY-physical.y);`);
  replace('    const j = await fe(e, "pointermove", l), d = await fe(e, "pointerdown", p)',
    `    const moveGate = nxInputGate(e, 'pointermove', l);
    const syncMove = () => {
      const held = !!nxPhysical?.held.size && !nxPhysical.defer;
      const pins = t.backendSettings?.card?.overlay_markers === true;
      moveGate(held || (!omniTouchMedia?.matches && (!!t._nxHostInspectOpen || pins)));
      // Scroll hold runs around writes. The chat gesture only needs the first
      // scroll during a press. The expanded picture owns a separate subscriber.
      scrollGate(held || pins);
      endGate(pins);
    };
    const trackPress = handler => event => {
      const result = handler(event);
      syncMove();
      return result;
    };
    const stopNav = globalThis.__OMNI_CHAT_SCREEN__?.navigation?.(nxScopeAfterInput);
    const localInput = globalThis.__OMNI_INPUT__;
    const stopButtons = localInput && nxBindChatControls(localInput,e,trackPress(p),trackPress(onPointerUp),trackPress(onPointerCancel));
    // Prebuild the inspector once per binding, never on each press.
    const warmSheet = typeof nxEnsureInspectSheet === 'function' && setTimeout(() => {
      if (!t.unloading) nxEnsureInspectSheet().catch(() => {});
    }, 5000);
    t._nxSyncMove = syncMove;
    syncMove();
    const j = () => {
      stopNav?.();
      if(stopButtons)void stopButtons();
      if (warmSheet) clearTimeout(warmSheet);
      clearTimeout(nxScopeClickTimer);
      if (t._nxSyncMove === syncMove) t._nxSyncMove = null;
      return moveGate(false);
    }, d = localInput ? null : await fe(e, "pointerdown", trackPress(p))`);
  replace('clickId = await fe(e, "click", onClick), ctxId = await fe(e, "contextmenu", onContextMenu)',
    'clickId = localInput ? null : await fe(e, "click", onClick), ctxId = localInput ? null : await fe(e, "contextmenu", onContextMenu)');
  replace('upId = await fe(e, "pointerup", onPointerUp), cancelId = await fe(e, "pointercancel", onPointerCancel)',
    'upId = localInput ? null : await fe(e, "pointerup", trackPress(onPointerUp)), cancelId = localInput ? null : await fe(e, "pointercancel", trackPress(onPointerCancel))');
  replace('t._nxHostInspectOpen = true;', 't._nxHostInspectOpen = true; t._nxSyncMove?.();');
  replace('t._nxHostInspectOpen = false;', 't._nxHostInspectOpen = false; t._nxSyncMove?.();');
  replace('if(nxPhysical){nxPhysical.cancelled=true;nxPhysical.held.clear();}cancelMobilePress();',
    'if(nxPhysical?.held.size){nxPhysical.cancelled=true;nxPhysical.held.clear();t._nxSyncMove?.();}cancelMobilePress();');
  replace('await de(e.doc, "pointermove", e.moveId)', 'await D("rmListen:pointermove", () => e.moveId?.(), null)');

  // The floating picture follows the same capture events as gesture cancellation.
  // Do not bind a third copy to the chat element underneath the document.
  replace('C = await fe(e, "scroll", u, !0), S = await fe(e, "scrollend", onScrollEnd, !0)',
    `scrollGate = nxInputGate(e, 'scroll', u), endGate = nxInputGate(e, 'scrollend', onScrollEnd),
      C = () => scrollGate(false), S = () => endGate(false)`);
  replace('await de(e.doc, "scroll", e.scrollId), await de(e.doc, "scrollend", e.scrollEndId)',
    'await D("rmListen:scroll", () => e.scrollId?.(), null), await D("rmListen:scrollend", () => e.scrollEndId?.(), null)');
  replace('n.chatScrollId = await fe(e, "scroll", n.onStickyScroll, !0)',
    'n.chatScrollId = n.scrollId ? null : await fe(e, "scroll", n.onStickyScroll, !0)');
  // A direct listener already knows its element. Only compatibility mode
  // needs the native selector and the coordinate/focus checks.
  const picture = section('      // Msg chips: same coord hit-test', '      // Sticky always-image:');
  let dispatch=picture.slice(picture.indexOf('\n')+1);
  for(const [name,kind] of Object.entries({Fold:'fold',Fs:'fs',Act:'refresh',Inline:'image'})){
    const nodes=name.toLowerCase()+'Nodes';
    const raw='const raw'+name+' = ',array='const '+nodes+' = ';
    if(!dispatch.includes(raw)||!dispatch.includes(array))throw Error('[host traffic] missing '+kind);
    dispatch=dispatch.replace(raw,raw+'f.nxNode ? null : ')
      .replace(array,array+'f.nxNode ? (f.nxKind === "'+kind+'" ? [f.nxNode] : []) : ');
  }
  dispatch=dispatch.replace('if (!inspectOpen && (nxMsgAct()', 'if (!f.nxNode && !inspectOpen && (nxMsgAct()')
    .replaceAll('if (!node || !await hitEl(node, x, I)) continue;', 'if (!node || (!f.nxNode && !await hitEl(node, x, I))) continue;')
    .replaceAll('if (!await nxPressedOn(node)) return;', 'if (!f.nxNode && !await nxPressedOn(node)) return;')
    .replace('if (await omniChatImageAction(e, f))','if (!f.nxNode && await omniChatImageAction(e, f))')
    .replace('if (await omniHistoryHit(e, f))','if (!f.nxNode && await omniHistoryHit(e, f))');
  replace('      if (await nxFloatHitSurface(x, I)) return;', '      if (!f.nxNode && await nxFloatHitSurface(x, I)) return;');
  replace('      if (await omniHistoryTouch(f)) {','      if ((!f.nxNode || f.nxKind === "image") && await omniHistoryTouch(f)) {');
  replace(picture, `      // Msg chips: share the negative hit test with inline shots.
      physical.controls = !!f.nxNode || await nxMayHitPicture(e);
      if (physical.cancelled || physical !== nxPhysical) return;
      if (physical.controls && physical.defer) {
        if (physical.movement > 10) { physical.cancelled = true; return; }
        physical.defer = false;
        t._nxSyncMove?.();
      }
      if (physical.controls) {
${dispatch}      }
      if(f.nxNode)return;
`);
  replace('if ((!chip || !chip.kind) && typeof xUp', 'if (!physical?.direct && physical?.controls !== false && (!chip || !chip.kind) && typeof xUp');
  replace('      if (Nt() && !inspectOpen) {\n        const stickyPins',
    '      if (overlayVisualOn() && Nt() && !inspectOpen) {\n        const stickyPins');
  replace('      const R = t.overlayUi?.markers || [];\n      for (const g of R) if (await c(g, x, I)) {',
    '      const R = overlayVisualOn() ? t.overlayUi?.markers || [] : [];\n      for (const g of R) if (await c(g, x, I)) {');
  // A stationary click cannot select by dragging. Defer both exclusion tests
  // until we know a selection was made; keep the down check for click modes.
  replace('      if (await excludedMessageTarget(e, x, I)) {\n        pointerGesture = null;',
    '      if (messageSelectGesture() !== "off" && await excludedMessageTarget(e, x, I)) {\n        pointerGesture = null;');
  replace('if (gest && !gest.marker && gest.forText) {',
    `if (gest && !gest.marker && gest.forText && physical?.defer) gest.movement = physical.movement;
      if (gest && !gest.marker && gest.forText && (gest.movement || 0) > 8) {`);
  replace('          if (!(await excludedMessageTarget(e, x, I))) {\n            t._lastPointerGesture',
    '          if (!(await excludedMessageTarget(e, gest.x, gest.y)) && !(await excludedMessageTarget(e, x, I))) {\n            t._lastPointerGesture');
  replace('  function nxScopeCheckSoon() {',
    readFileSync(new URL('./direct-input.js',import.meta.url),'utf8')+'\n'+`  function nxDesktopPointer() {
    return !globalThis.navigator?.maxTouchPoints && !!globalThis.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches;
  }
  async function nxMayHitPicture(doc) {
    if (!nxDesktopPointer() || !doc?.querySelector) return true;
    try {
      const node = await doc.querySelector(':is([x-inlay-inline-shot],[data-inlay-inline-shot],[x-omni-action],[data-omni-action],[data-inray-toolbar],[x-inray-history],[data-inray-history],[x-inray-fs],[data-inray-fs],[x-inray-refresh],[data-inray-refresh],[x-inray-fav],[data-inray-fav],[x-inray-del],[data-inray-del],[title="접기 / 펼치기"],[aria-label="접기 / 펼치기"]):is(:hover,:active,:focus-visible)');
      if (node) void omniRelease(node);
      return !!node;
    } catch { return true; }
  }
  async function nxNavigationClick(doc, event) {
    const screen = globalThis.__OMNI_CHAT_SCREEN__;
    const x = event.clientX, y = event.clientY;
    if (!screen?.outside?.(x, y) || await nxFloatHitSurface(x, y)) return;
    if (nxDesktopPointer() && doc?.querySelector) {
      try {
        const hit = await doc.querySelector(':is(button,a,[role="button"],[role="tab"],[role="option"],[tabindex],.cursor-pointer,[draggable="true"]):is(:hover,:active)');
        if (!hit) return;
        void omniRelease(hit);
      } catch { /* Older hosts still need the navigation check. */ }
    }
    screen.soon?.();
    nxScopeAfterInput();
  }
  let nxScopeClickTimer;
  function nxScopeAfterInput() {
    clearTimeout(nxScopeClickTimer);
    nxScopeClickTimer = setTimeout(() => {
      if (t.unloading) return;
      nxScopeCheckSoon();
      nxScopeClickTimer = setTimeout(() => {
        if (!t.unloading && t.pendingSessionId) nxScopeCheckSoon();
      }, 800);
    }, Math.max(100, 710 - (Date.now() - (t._scopeCheckAt || 0))));
  }
  function nxScopeCheckSoon() {`);
  replace('      const x = f.clientX, I = f.clientY, R = t._lastPointerGesture || pointerGesture;',
    '      void nxNavigationClick(e, f).catch(() => {});\n      const x = f.clientX, I = f.clientY, R = t._lastPointerGesture || pointerGesture;');
  replace('keyId = await fe(e, "keydown", async (f) => {',
    'keyId = await fe(e, "keydown", async (f) => {\n      if (f.ctrlKey || f.altKey || f.metaKey || ["Enter","Escape","Tab"," "].includes(f.key)) nxScopeAfterInput();');
  replace('      nxScopeCheckSoon();\n      if (pointerGesture', '      if (pointerGesture');
  replace(section('          // Window capture sees the pointer after a roster click', '          if (t.backendSettings?.card?.inline_chat_images'), '');
  replace('      t._nxScopeFromScroll = !0;\n      nxScopeCheckSoon();\n      t._nxScopeFromScroll = !1;\n','');
  replace(' → nxScopeCheckSoon + onScrollSample',' → onScrollSample');
  replace('n._scopeTick % 24 === 0 && nxScopeCheckSoon(), !!t.selectedMessage','!!t.selectedMessage');
  replace('  omniStreamOutput();','  omniStreamOutput();\n  nxScopeAfterInput();');
  replace('      heard = !0, t._chatScreenGone = !present;',
    '      heard = !0, t._chatScreenGone = !present;\n      if (present && !t.unloading) nxScopeAfterInput();');
  // Cursor tracking only needs the latest point. Gestures still see every move.
  {
    const raf = 't._inlineStickyPtrRaf = typeof requestAnimationFrame == "function" ? requestAnimationFrame(kick) : (kick(), 0);';
    if (out.split(raf).length !== 3) throw Error('[host traffic] expected two pointer schedulers');
    out = out.replaceAll(raf, `t._inlineStickyPtrRaf = setTimeout(() => {
            if (t.unloading || t.uiOpen || t._scrollPhaseBus?.pendingSettle) {
              t._inlineStickyPtrRaf = 0;
              return;
            }
            kick();
          }, 100);`);
  }
  return out;
}
