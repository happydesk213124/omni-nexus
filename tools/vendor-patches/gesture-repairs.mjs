/** SafeDOM hit tests may finish after release; physical pointer state owns timers. */
export function repairGestures(source) {
  let out=source;
  const once=(needle,value)=>{
    if(out.split(needle).length!==2)throw Error('[gestures] drift: '+needle.slice(0,100));
    out=out.replace(needle,()=>value);
  };
  once('    let pointerGesture = null, mobilePress = null,', '    let nxPhysical=null,nxInspectOpeningPointer=null,nxPointerWork=Promise.resolve();\n    let pointerGesture = null, mobilePress = null,');
  once('    }, p = async (f) => {', `    }, p = f => {
      if(!nxPhysical || !nxPhysical.held.size) {
        if(nxPhysical)nxPhysical.cancelled=true;
        cancelMobilePress();
        nxPhysical={held:new Set(),starts:new Map(),cancelled:false,at:f.nxDownAt??Date.now(),x:f.clientX,y:f.clientY,movement:0};
        // A double or triple tap is counted as each finger lands: a tap's own (slow, host-bound) resolve is cancelled
        // by the next tap before it is counted, so counting there lost the first taps and the gesture never fired.
        // A tap on the open 크게 보기 (the one that closes it, too) is no tap toward opening it again.
        if(typeof inspectOpen!=='undefined' && inspectOpen) t._nxTapTrail=[];
        else {
          const nxTrail=(t._nxTapTrail||[]).filter(tap=>nxPhysical.at-tap.at<=1500);
          nxTrail.push({at:nxPhysical.at,x:f.clientX,y:f.clientY});
          t._nxTapTrail=nxTrail.slice(-4);
        }
        nxPhysical.trail=(t._nxTapTrail||[]).slice();
      }
      const physical=nxPhysical;physical.held.add(f.pointerId??0);physical.starts.set(f.pointerId??0,{x:f.clientX,y:f.clientY});
      nxPointerWork=nxPointerWork.catch(()=>{}).then(()=>resolvePointerDown(f,physical));
      return nxPointerWork;
    }, resolvePointerDown = async (f,physical) => {
      if(physical.cancelled || physical!==nxPhysical)return;`);
  once('    }, l = async (f) => {', `    }, l = async (f) => {
      if(nxPhysical?.held.size && !nxPhysical.cancelled && typeof f.clientX==='number' && typeof f.clientY==='number') {
        const origin=nxPhysical.starts.get(f.pointerId??0)||nxPhysical;
        nxPhysical.movement=Math.max(nxPhysical.movement,Math.hypot(f.clientX-origin.x,f.clientY-origin.y));
        if(nxPhysical.movement>10){nxPhysical.cancelled=true;cancelMobilePress();}
      }`);
  once('    }, onPointerUp = async (f) => {', `    }, onPointerUp = async (f) => {
      const physical=nxPhysical;
      physical?.held.delete(f.pointerId??0);
      if(mobilePress?.timer){clearTimeout(mobilePress.timer);mobilePress.timer=null;}
      await nxPointerWork.catch(()=>{});
      if(physical!==nxPhysical)return;
      if(physical?.cancelled){cancelMobilePress();return;}`);
  const a=out.indexOf('    }, onPointerCancel = (f) => {'),b=out.indexOf('    }, m = async () => {',a);
  if(a<0||b<0)throw Error('[gestures] cancel drift');
  out=out.slice(0,a)+`    }, onPointerCancel = () => {
      if(nxPhysical){nxPhysical.cancelled=true;nxPhysical.held.clear();}
      cancelMobilePress();pointerGesture=null;pinClick=null;pendingSheetHit=null;t._msgChipPress=null;
`+out.slice(b);
  once('      const onActive = () => {\n        if (t.uiOpen) return;', '      const onActive = () => {\n        if(nxPhysical){nxPhysical.cancelled=true;nxPhysical.held.clear();}cancelMobilePress();\n        if (t.uiOpen) return;');
  once('    const PRESS_MS = 420;', '    const PRESS_MS = 550;');
  // A host style assignment is an RPC even if the style has not changed.
  // A release can also land while the first animation style is still mounting.
  once('    const hidePressFill = async () => {', `    let nxRingVisible = false, nxRingToken = 0;
    const hidePressFill = async () => {
      ++nxRingToken;
      if (!nxRingVisible) return;
      nxRingVisible = false;`);
  once('      await ensurePressFillAnim();', `      if (!nxPhysical?.held.size || nxPhysical.cancelled) return;
      const token = ++nxRingToken;
      await ensurePressFillAnim();
      if (token !== nxRingToken || !nxPhysical?.held.size || nxPhysical.cancelled) return;
      nxRingVisible = true;`);
  once('        await pressFill.setInnerHTML(', '        if (token !== nxRingToken) return;\n        await pressFill.setInnerHTML(');
  once('if (!F || F.timer || F.long || !nxInspectAllowed()) return;', 'if (!F || F.timer || F.long || physical.cancelled || !physical.held.size || physical!==nxPhysical || !nxInspectAllowed()) return;');
  once('if (mobilePress !== F || !nxInspectAllowed()) return;', 'if (mobilePress !== F || physical.cancelled || !physical.held.size || physical!==nxPhysical || !nxInspectAllowed()) return;');
  once('        }, PRESS_MS);', '        }, Math.max(0,PRESS_MS-(Date.now()-physical.at)));');
  once('if (mobilePress === F) F.long = !0;', 'if (mobilePress === F && !physical.cancelled && physical.held.size && physical===nxPhysical) F.long = !0;');
  once('          if (mobilePress !== F) return;\n          F.long = !0;', '          if (mobilePress !== F || physical.cancelled || !physical.held.size || physical!==nxPhysical) return;\n          F.long = !0;');
  // The button can cease to be :active before the host responds to the query.
  once(`  const nodes=await nxUnwrapSafeNodes(await doc.querySelectorAll('[data-omni-action]:is(:active,:focus-visible),[x-omni-action]:is(:active,:focus-visible)'));`, `  const footers=await nxUnwrapSafeNodes(await doc.querySelectorAll('[data-omni-footer]'));
  const nodes=[];
  for(const footer of footers)if(await hitEl(footer,x,y))nodes.push(...await nxUnwrapSafeNodes(await footer.querySelectorAll('[data-omni-action],[x-omni-action]')));`);
  for(const name of ['fs','refresh'])once(`:is([x-inray-${name}],[data-inray-${name}]):active`,`:is([x-inray-${name}],[data-inray-${name}])`);
  // The opener runs on pointerdown (or its hold timer), but SafeDOM forwards
  // the following click to the newly opened surface too. Remember the whole
  // physical gesture: a timeout fails on slow release, and swallowing the
  // next click blindly would eat a real click when the opener was cancelled.
  once('inspectGuardUntil = Date.now() + 400;', 'inspectGuardUntil = 0; nxInspectOpeningPointer = nxPhysical;');
  once('      const gen = t._inspectGen, card = actionCard;', `      if (nxPhysical && nxPhysical === nxInspectOpeningPointer) return;
      const gen = t._inspectGen, card = actionCard;`);
  // Freshly generated images need not already belong to the settings gallery cache.
  const card='const card = (t.gallery || []).find((c) => String(c?.id || "") === String(cardId || ""));';
  if(out.split(card).length!==3)throw Error('[gestures] inline card drift');
  out=out.split(card).join(card.slice(0,-1)+' || (cardId && !cardId.startsWith("pending_") ? {id:cardId} : null);');
  once('            if (await nxFireTap(card, node)) return;', '            if(physical.cancelled || physical!==nxPhysical)return;\n            void omniHistoryPressed(node,card.id).catch(error=>y("warn","image.history",String(error)));\n            if (await nxFireTap(card, node)) return;');
  once('              await nxOpenAssetInspect(card, fsAsset, node);', '              if(physical.cancelled || physical!==nxPhysical)return;\n              await nxOpenAssetInspect(card, fsAsset, node);');
  return out;
}
