import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../dist/omninexus.js',import.meta.url),'utf8');
function section(a,b){const start=source.indexOf(a),end=source.indexOf(b,start);assert.ok(start>=0&&end>start);return source.slice(start,end);}
const down=section('p = f => {','    }, resolvePointerDown = async')+'}';
const arm=section('      const nxArmInspect = (F) => {','      // Msg chips:');
const up=section('onPointerUp = async (f) => {','      if (t.uiOpen || t._hostChromeBlocked)')+'}';
const cancel=section('onPointerCancel = () => {','    }, m = async')+'}';
const drain=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};

test('ordinary desktop clicks skip all image, footer, marker and selection scans',async()=>{
  const reads=[];
  const doc={querySelector:async selector=>{reads.push('candidate');return null;},
    querySelectorAll:async()=>{reads.push('scan');return [];},getSelection:async()=>{reads.push('selection');return null;}};
  const run=new Function('e','reads',`
    const t={backendSettings:{card:{overlay_markers:false}},overlayUi:{markers:[{active:true,el:{},thumb:{}}]}};
    const inspectOpen=false, nxFloatHitSurface=async()=>false, omniHistoryTouch=async()=>false;
    const overlayVisualOn=()=>false,Nt=()=>true, nxMsgAct=()=>'on',nxMsgFan=()=>true;
    const hitMsgChipAt=async()=>{reads.push('footer');return null;};
    const hitEl=async()=>{reads.push('rect');return false;},c=hitEl;
    const cancelMobilePress=()=>{}, messageSelectGesture=()=>'off', clickTrackEnabled=()=>true, textDragSelectEnabled=()=>true;
    const hasTextSelection=()=>e.getSelection(),excludedMessageTarget=async()=>{reads.push('exclude');return false;};
    const setTimeout=()=>reads.push('timer'), nxDesktopPointer=()=>true;
    let nxPhysical=null,nxPointerWork=Promise.resolve(),mobilePress=null,pointerGesture=null,pinClick=null,pendingSheetHit=null;
    ${section('  async function nxMayHitPicture(', '  async function nxNavigationClick(')}
    const ${section('p = f => {','    }, onClick = async (f) => {')}};
    const ${section('onPointerUp = async (f) => {','    }, onPointerCancel = () => {')}};
    return async event=>{await p(event);await onPointerUp(event);};
  `)(doc,reads);
  for(let i=0;i<20;i++)await run({clientX:50,clientY:80+i,button:0,pointerId:1});
  assert.deepEqual(reads,Array(20).fill('candidate'));
});

test('SafeDOM: desktop candidate check recognizes image contents, nested buttons and empty space',async()=>{
  const {chromium}=await import('playwright');
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage();
    await page.setContent('<div data-inlay-inline-shot="a"><span>image</span></div><button x-inray-fs="a"><b>open</b></button><button data-omni-action="char">cast</button><p>space</p>');
    const code=section('  function nxDesktopPointer()', '  async function nxNavigationClick(');
    await page.evaluate(code=>{window.check=new Function('omniRelease',code+';return nxMayHitPicture;')(()=>{});},code);
    for (const target of ['span','b','[data-omni-action]','p']) {
      await page.locator(target).hover();
      assert.equal(await page.evaluate(()=>window.check(document)),target!=='p',target);
    }
    assert.equal(await page.evaluate(()=>window.check({querySelector(){throw Error('unsupported');}})),true);
  } finally {await browser.close();}
});

test('the press ring stays at the initial point and only a visible ring needs a host hide',async()=>{
  const ring=section('    let nxRingVisible = false, nxRingToken = 0;', '    }, nxEnsureInspectSurface = async () => {')+'    };';
  const run=async code=>{
    const writes=[];
    const {showPressFill,hidePressFill}=new Function('writes',`
      const t={_nxPressFillAnim:true}, nxPhysical={held:new Set([1])}, PRESS_MS=550;
      const pressFill={setStyleAttribute:async s=>writes.push(s),setInnerHTML:async()=>{}};
      ${code}
      return {showPressFill,hidePressFill};
    `)(writes);
    for(let i=0;i<100;i++)await hidePressFill();
    await showPressFill(null,100,120);
    for(let i=0;i<100;i++)await hidePressFill();
    const pending=showPressFill(null,150,200);
    await hidePressFill();
    await pending;
    return writes;
  };
  const writes=await run(ring);
  assert.equal(writes.length,2);
  assert.match(writes[0],/left:82px;top:102px/);
  assert.match(writes[1],/display:none/);
  assert.ok((await run(ring.replace('if (!nxRingVisible) return;',''))).length>200);
});

test('chat subscribes through a press only, sharing scroll with the expanded picture',async()=>{
  const bindings=section('const nxDocumentBindings =','async function nxFloatListen');
  const gates=section("scrollGate = nxInputGate(e, 'scroll', u)",'    let E = !1;');
  const setup=section('    const moveGate = nxInputGate(e,','    }, d = localInput ? null : await fe(e, "pointerdown", trackPress(p))')+'    };';
  const active=new Map();
  const doc={
    async addEventListener(kind,fn){assert.ok(!active.has(kind));active.set(kind,fn);return kind;},
    async removeEventListener(kind,id){assert.equal(kind,id);active.delete(kind);}
  };
  const api=new Function('e',`
    const t={},omniTouchMedia={matches:false},nxPhysical={held:new Set()};
    const l=()=>{},onScrollEnd=()=>{},u=()=>{nxPhysical.held.clear();t._nxSyncMove();};
    ${bindings}
    const ${gates}
    ${setup}
    return {down:trackPress(id=>nxPhysical.held.add(id)),up:trackPress(id=>nxPhysical.held.delete(id)),
      defer(value){nxPhysical.defer=value;t._nxSyncMove();},
      inspect(on){t._nxHostInspectOpen=on;t._nxSyncMove();},
      picture:()=>nxListenDocument(e,'scroll',()=>{})};
  `)(doc);
  assert.equal(active.size,0);
  api.defer(true);api.down(7);
  assert.equal(active.size,0,'a desktop press awaiting the control check binds nothing');
  api.up(7);api.defer(false);
  api.down(1);api.down(2);api.up(1);
  assert.deepEqual([...active.keys()].sort(),['pointermove','scroll']);
  api.up(2);await drain();
  assert.equal(active.size,0);
  const fold=await api.picture();
  api.down(3);active.get('scroll')();await drain();
  assert.deepEqual([...active.keys()],['scroll']);
  await fold();
  api.inspect(true);
  assert.deepEqual([...active.keys()],['pointermove']);
  api.inspect(false);await drain();
  assert.equal(active.size,0);
});

function harness(armSource=arm){
  let now=0,id=0,release;
  const timers=new Map(),opened=[];
  let gate=Promise.resolve();
  const deps={Date:{now:()=>now},setTimeout:(fn,ms)=>{timers.set(++id,{fn,at:now+ms});return id;},clearTimeout:id=>timers.delete(id),
    wait:()=>gate,nxInspectAllowed:()=>true,nxAssetNameOf:async()=>'',nxOpenAssetInspect:async card=>opened.push(card.id)};
  const api=new Function(...Object.keys(deps),`
    let nxPhysical=null,nxPointerWork=Promise.resolve(),mobilePress=null,pointerGesture=null,pinClick=null,pendingSheetHit=null;
    const t={},PRESS_MS=550, nxDesktopPointer=()=>false;
    const cancelMobilePress=()=>{if(mobilePress?.timer)clearTimeout(mobilePress.timer);mobilePress=null;};
    const resolvePointerDown=async(f,physical)=>{
      await wait();const F={card:{id:'a'},thumb:{}};mobilePress=F;
      ${armSource}
      nxArmInspect(F);
    };
    const ${down};const ${up};const ${cancel};
    return {down:p,up:onPointerUp,cancel:onPointerCancel};
  `)(...Object.values(deps));
  return {...api,opened,pause:()=>{gate=new Promise(r=>release=r);},release:()=>release(),tick:async ms=>{now+=ms;for(const [id,v]of [...timers])if(v.at<=now){timers.delete(id);v.fn();}await drain();}};
}

test('release before SafeDOM hit resolution never arms a phantom long press',async()=>{
  const h=harness();h.pause();
  const down=h.down({pointerId:1,clientX:10,clientY:10});
  const up=h.up({pointerId:1});
  await h.tick(900);h.release();await Promise.all([down,up]);await h.tick(900);
  assert.deepEqual(h.opened,[]);
});
test('a held pointer opens once at 550ms; cancel prevents it',async()=>{
  const h=harness();await h.down({pointerId:1,clientX:10,clientY:10});
  await h.tick(549);assert.deepEqual(h.opened,[]);
  await h.tick(1);assert.deepEqual(h.opened,['a']);
  await h.up({pointerId:1});await h.tick(1000);assert.deepEqual(h.opened,['a']);
  await h.down({pointerId:2,clientX:10,clientY:10});h.cancel();await h.tick(1000);assert.deepEqual(h.opened,['a']);
});
test('late-hit regression test rejects removing physical pointer guards',async()=>{
  const broken=arm.replaceAll('physical.cancelled || !physical.held.size || physical!==nxPhysical || ','');
  assert.notEqual(broken,arm);
  const h=harness(broken);h.pause();const down=h.down({pointerId:1}),up=h.up({pointerId:1});
  h.release();await Promise.all([down,up]);await h.tick(900);
  assert.notDeepEqual(h.opened,[],'the control mutation must reproduce the phantom hold');
});
