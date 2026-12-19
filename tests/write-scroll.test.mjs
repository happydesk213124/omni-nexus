import test from 'node:test';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../tools/vendor-patches/scroll-runtime.js',import.meta.url),'utf8');
const browserDoc={createElement:()=>({scrollIntoView:options=>options.container})};
const load=(t,hold,scope,k,doc=browserDoc)=>new Function('document','t','nxScrollHoldOn','nxScrollContext','nxUnwrapSafeNodes','k','y',source+';return {hold:omniWithScrollWrite,track:omniStreamScrollTrack,end:omniStreamScrollEnd};')(doc,t,hold,scope,async a=>a,k,()=>{});
// Risu's SafeElement accepts only these and throws for anything else (apiV3/v3.svelte.ts).
const RISU_EVENTS=new Set(['click','dblclick','contextmenu','mousedown','mouseup','mousemove','mouseover','mouseleave','pointercancel','pointerdown',
 'pointerenter','pointerleave','pointermove','pointerout','pointerover','pointerup','scroll','scrollend','keydown','keyup','keypress']);
const refused=[];
// As PocketRisu does it (apiV3/v3.svelte.ts): every listener goes on the document.
// A scroll does not bubble, so a listener that does not capture never hears the
// chat scroll; and one is removed only with the same capture flag, else it stays.
const capturing=options=>typeof options==='boolean'?options:!!options?.capture;
const listening=handlers=>({addEventListener:async(kind,fn,options)=>{if(!RISU_EVENTS.has(kind)&&refused.push(kind))throw Error(`Event listener of type '${kind}' is not allowed for security reasons.`);
  const id=String(handlers.size+Math.random()),deaf=kind==='scroll'&&!capturing(options);
  handlers.set(id,{kind,fn:deaf?()=>{}:fn,capture:capturing(options)});return id;},
 removeEventListener:async(kind,id,options)=>{const h=handlers.get(id);assert.equal(h?.kind,kind);if(h.capture===capturing(options))handlers.delete(id);}});
for(const mode of ['replace','manual','host-scroll','wheel','chat-switch','failure'])test('write-scoped scroll: '+mode,async()=>{
 let top=20,scope='a',corrections=0,disconnected=0;
 const handlers=new Map(),docHandlers=new Map();let mutated;
 const rect=()=>({top,bottom:top+40,height:40});
 const paragraph={textContent:async()=> 'same paragraph',getBoundingClientRect:async()=>rect(),getStyleAttribute:async()=> 'color:red',setStyle:async(k,v)=>{assert.equal(k,'scrollMarginTop');paragraph.margin=Number.parseFloat(v);},setStyleAttribute:async value=>assert.equal(value,'color:red'),scrollIntoView:async()=>{top=paragraph.margin;corrections++;}};
 const body={querySelectorAll:async sel=>sel==='p'?[paragraph]:[]};
 const bubble={getBoundingClientRect:async()=>rect(),getOuterHTML:async()=>'<div data-chat-index="3"></div>',querySelector:async()=>body};
 const screen={getBoundingClientRect:async()=>({top:0,bottom:800,height:800}),querySelectorAll:async()=>[bubble],querySelector:async()=>bubble,...listening(handlers)};
 // Upstream Risu (#1610): the focused input box sends keys to the document, never to the chat.
 const doc={querySelector:async()=>screen,...listening(docHandlers)};
 const {hold:run}=load({hostDoc:doc},()=>true,async()=>scope,{createMutationObserver:async cb=>{mutated=cb;return{observe:async()=>{},disconnect:async()=>{disconnected++;}};}});
 const work=async()=>{
   top=400;mutated();
   if(mode==='manual')for(const {kind,fn} of docHandlers.values())if(kind==='keydown')fn({key:'PageDown'});
   // The chat changing scrolls the view with it, right after the change: not the reader.
   if(mode==='host-scroll'){mutated();for(const {kind,fn} of [...handlers.values()])if(kind==='scroll')fn({});}
   // A wheel (Risu forwards none) is a scroll with nothing changed just before it.
   if(mode==='wheel'){await new Promise(r=>setTimeout(r,100));for(const {kind,fn} of [...handlers.values()])if(kind==='scroll')fn({});}
   if(mode==='chat-switch')scope='b';
   if(mode==='failure')throw Error('failed write');
   return 'saved';
 };
 if(mode==='failure')await assert.rejects(()=>run(work),/failed write/);else assert.equal(await run(work),'saved');
 if(mode==='replace' || mode==='host-scroll'){assert.equal(top,20);assert.equal(corrections,1);}else assert.equal(corrections,0);
 assert.equal(handlers.size,0);assert.equal(docHandlers.size,0,'the document listener is removed too');assert.equal(disconnected,1);
});

test('a tapped slot anchors its own image while it is baked, not a paragraph below it',async()=>{
 let written=false,imageTop=0,corrected='',mutated;
 const handlers=new Map();
 // The slot sits at 100px; once baked the message is drawn again and its image lands at 300px.
 const slotEl={getBoundingClientRect:async()=>({top:100,bottom:400,height:300})};
 const image={getBoundingClientRect:async()=>({top:imageTop,bottom:imageTop+300,height:300}),getStyleAttribute:async()=>'',
  setStyle:async(k,v)=>{assert.equal(k,'scrollMarginTop');image.margin=Number.parseFloat(v);},setStyleAttribute:async()=>{},
  scrollIntoView:async()=>{imageTop=image.margin;corrected+='image ';}};
 const paragraph={textContent:async()=>'a line below the slot',getBoundingClientRect:async()=>({top:420,bottom:460,height:40}),getStyleAttribute:async()=>'',
  setStyle:async()=>{},setStyleAttribute:async()=>{},scrollIntoView:async()=>{corrected+='paragraph ';}};
 const body={querySelectorAll:async sel=>sel==='p'?[paragraph]:[]};
 const bubble={getBoundingClientRect:async()=>({top:50,bottom:700,height:650}),getOuterHTML:async()=>'<div data-chat-index="3"></div>',
  querySelector:async sel=>sel==='[data-inray-wait="b2"]'?(written?null:slotEl):sel==='[data-inlay-inline-shot="card-1"]'?(written?image:null):sel==='.chattext'?body:null};
 const screen={getBoundingClientRect:async()=>({top:0,bottom:800,height:800}),querySelectorAll:async()=>[bubble],
  querySelector:async sel=>sel==='.risu-chat[data-chat-index="3"]'?bubble:null,...listening(handlers)};
 const doc={querySelector:async()=>screen};
 const {hold:run}=load({hostDoc:doc},()=>true,async()=>'a',{createMutationObserver:async cb=>{mutated=cb;return{observe:async()=>{},disconnect:async()=>{}};}});
 await run(async()=>{written=true;imageTop=300;mutated();},{requireMutation:true,slot:{index:3,waitId:'b2',cardId:'card-1'}});
 assert.equal(imageTop,100,'the image is where the slot was');
 assert.equal(corrected.trim(),'image','the paragraph below was never the anchor');
});

// A chat screen with one bubble of many paragraphs and a baked picture, counting
// what each hold costs on the bridge.
function screenFixture({paragraphCount=12,shotTop=null}={}) {
 const reads={text:0,outer:0,shallow:0,lookups:0},handlers=new Map();let mutated,shift=0;
 const paragraphs=Array.from({length:paragraphCount},(_,i)=>{
  const p={top:()=>60+i*50+shift,textContent:async()=>{reads.text++;return 'paragraph '+i;},
   getBoundingClientRect:async()=>({top:p.top(),bottom:p.top()+40,height:40}),getStyleAttribute:async()=>'',setStyle:async(_k,v)=>{p.margin=Number.parseFloat(v);},
   setStyleAttribute:async()=>{},scrollIntoView:async()=>{shift-=p.top()-p.margin;}};
  return p;
 });
 const shot=shotTop==null?null:{getBoundingClientRect:async()=>({top:shotTop+shift,bottom:shotTop+shift+500,height:500}),getOuterHTML:async()=>{reads.outer++;return '<div class="inray-shot" data-inlay-inline-shot="card-9"><img src="data:image/png;base64,AAAA"></div>';},
  getStyleAttribute:async()=>'',setStyle:async(_k,v)=>{shot.margin=Number.parseFloat(v);},setStyleAttribute:async()=>{},scrollIntoView:async()=>{shift-=shotTop+shift-shot.margin;}};
 const body={querySelectorAll:async sel=>sel==='p'?paragraphs:sel.startsWith('.inray-shot')&&shot?[shot]:[]};
 const bubble={getBoundingClientRect:async()=>({top:0,bottom:4000,height:4000}),
  // The full bubble carries megabytes of pictures; the shallow copy is the opening tag.
  getOuterHTML:async()=>{throw Error('read the whole bubble');},
  cloneNode:async deep=>{assert.equal(deep,false);reads.shallow++;return {getOuterHTML:async()=>'<div class="risu-chat" data-chat-index="5"></div>'};},
  querySelector:async sel=>{reads.lookups++;return sel==='.chattext'?body:sel==='.inray-shot[data-inlay-inline-shot="card-9"]'?shot:null;}};
 const screen={getBoundingClientRect:async()=>({top:0,bottom:800,height:800}),querySelectorAll:async()=>[bubble],
  querySelector:async sel=>sel==='.risu-chat[data-chat-index="5"]'?bubble:null,...listening(handlers)};
 const k={createMutationObserver:async cb=>{mutated=cb;return{observe:async()=>{},disconnect:async()=>{}};}};
 return {reads,handlers,paragraphs,shot,screen,k,doc:{querySelector:async()=>screen},move:px=>{shift+=px;mutated?.();},get shift(){return shift;}};
}

test('the anchor reads positions first: text of one paragraph, and the bubble opening tag only',async()=>{
 const f=screenFixture();
 const {hold}=load({hostDoc:f.doc},()=>true,async()=>'a',f.k);
 await hold(async()=>f.move(300),{requireMutation:true});
 assert.equal(f.shift,0,'the paragraph at the top is put back');
 assert.equal(f.reads.shallow,1,'the bubble index comes from a shallow copy, once');
 assert.ok(f.reads.text<=3,`text of the winning paragraph only, not all twelve (read ${f.reads.text})`);
});

test('the hold measures the node it found instead of looking it up every frame',async()=>{
 const f=screenFixture();
 const {hold}=load({hostDoc:f.doc},()=>true,async()=>'a',f.k);
 await hold(async()=>f.move(300),{requireMutation:true});
 // Read the anchor (1) + first locate (1); the settled frames after it measure only.
 assert.ok(f.reads.lookups<=3,`bubble lookups during the hold: ${f.reads.lookups}`);
});

test('a picture across the top of the screen is the anchor, read by its opening tag',async()=>{
 const f=screenFixture({shotTop:-30});
 const {hold}=load({hostDoc:f.doc},()=>true,async()=>'a',f.k);
 await hold(async()=>f.move(250),{requireMutation:true});
 assert.equal(f.shift,0,'the picture is put back where it was');
 assert.equal(f.shot.margin,-30,'the picture, not the paragraph under it, was scrolled to');
});

test('a short chat never passes leftover scroll to the page',async()=>{
 const f=screenFixture();
 // Without nearest containment the browser would move Risu's page by what was left over.
 let page=0;const pageMoves=[];
 for(const p of f.paragraphs){const scroll=p.scrollIntoView;p.scrollIntoView=async o=>{await scroll(o);if(o.container!=='nearest')page=-150;};}
 f.doc.getBoundingClientRect=async()=>({top:page,left:0});
 f.doc.scrollIntoView=async o=>{pageMoves.push(o);page=0;};
 const {hold}=load({hostDoc:f.doc},()=>true,async()=>'a',f.k);
 await hold(async()=>f.move(300),{requireMutation:true});
 assert.deepEqual(pageMoves,[],'never move the outer page, even to compensate');
 assert.equal(page,0);
});

test('while 옴니 뷰어 covers the chat the hold rests: nobody reads the chat behind it',async()=>{
 const f=screenFixture();
 globalThis.__OMNI_VIEWER_COVERING__=()=>true;
 try {
   const {hold}=load({hostDoc:f.doc},()=>true,async()=>'a',f.k);
   assert.equal(await hold(async()=>{f.move(300);return 'saved';},{requireMutation:true}),'saved');
   assert.equal(f.shift,300,'the chat is left where the write put it');
 } finally {delete globalThis.__OMNI_VIEWER_COVERING__;}
});

// Scrolling while pictures were being made threw the view to the newest line: the hold gave up the moment the reader
// moved, and Risu's redraw came after that with nobody holding.
for(const hand of ['finger','wheel'])test('write-scoped scroll: a reader scrolling ('+hand+') as the write lands is followed, and the redraw that throws the view is put back where they were',async()=>{
 let top=20,corrections=0;
 const handlers=new Map(),docHandlers=new Map();let mutated;
 const rect=()=>({top,bottom:top+40,height:40});
 const paragraph={textContent:async()=> 'same paragraph',getBoundingClientRect:async()=>rect(),getStyleAttribute:async()=> '',setStyle:async(_k,v)=>{paragraph.margin=Number.parseFloat(v);},setStyleAttribute:async()=>{},scrollIntoView:async()=>{top=paragraph.margin;corrections++;}};
 const body={querySelectorAll:async sel=>sel==='p'?[paragraph]:[]};
 const bubble={getBoundingClientRect:async()=>rect(),getOuterHTML:async()=>'<div data-chat-index="3"></div>',querySelector:async()=>body};
 const screen={getBoundingClientRect:async()=>({top:0,bottom:800,height:800}),querySelectorAll:async()=>[bubble],querySelector:async()=>bubble,...listening(handlers)};
 const doc={querySelector:async()=>screen,...listening(docHandlers)};
 const {hold:run}=load({hostDoc:doc},()=>true,async()=>'a',{createMutationObserver:async cb=>{mutated=cb;return{observe:async()=>{},disconnect:async()=>{}};}});
 const fire=kind=>{for(const h of [...handlers.values()])if(h.kind===kind)h.fn({});};
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 // As a bake holds: until Risu has drawn the message again (requireMutation).
 const held=run(async()=>'saved',{requireMutation:true});
 await pause(150);
 // The reader moves the view 100px, a little at a time.
 if(hand==='finger')fire('pointerdown');
 for(const at of [45,70,95,120]){top=at;if(hand==='finger')fire('pointermove');fire('scroll');await pause(40);}
 await pause(120);
 // Risu draws the message anew: the view is thrown far (most of a screen), and scrolls with it.
 top=700;mutated();fire('scroll');
 assert.equal(await held,'saved');
 assert.equal(top,120,'back where the reader had scrolled to: not where they began, not where Risu threw it');
 assert.equal(corrections,1);
 assert.equal(handlers.size,0);
});

test('a hold marks the scroll busy for the TTS scan until it ends',async()=>{
 const f=screenFixture();
 const {hold}=load({hostDoc:f.doc},()=>true,async()=>'a',f.k);
 let during;
 await hold(async()=>{during=globalThis.__OMNI_SCROLL_BUSY__();f.move(300);},{requireMutation:true});
 assert.equal(during,true);assert.equal(globalThis.__OMNI_SCROLL_BUSY__(),false);
});

// The streaming bubble grows below. Chunks come while it streams, the last one just
// before the end; then Risu takes the bubble out and draws a new one, the view lands
// on the start of the message, and only after that does the end notice come.
function streamFixture() {
 const handlers=new Map();let mutated,view=0,ends=0,starts=0,reads=0,markReads=0;
 const fire=kind=>{for(const h of [...handlers.values()])if(h.kind===kind)h.fn({});};
 const reply={top:()=>200-view,height:1400,getBoundingClientRect:async()=>{reads++;return {top:reply.top(),bottom:reply.top()+reply.height,height:reply.height};},
  getStyleAttribute:async()=>'',setStyle:async(_k,v)=>{reply.margin=Number.parseFloat(v);},setStyleAttribute:async()=>{},
  scrollIntoView:async opts=>{if(opts.block==='end'){ends++;view+=reply.top()+reply.height-800;}else{starts++;view+=reply.top()-reply.margin;}}};
 const paragraph={textContent:async()=>'an earlier paragraph of the reply',getBoundingClientRect:async()=>({top:paragraph.getTop(),bottom:paragraph.getTop()+40,height:40}),getStyleAttribute:async()=>'',
  setStyle:async(_k,v)=>{paragraph.margin=Number.parseFloat(v);},setStyleAttribute:async()=>{},scrollIntoView:async()=>{view+=paragraph.getTop()-paragraph.margin;}};
 paragraph.getTop=()=>reply.top()+300;
 const body={querySelectorAll:async sel=>sel==='p'?[paragraph]:[]};
 Object.assign(reply,{cloneNode:async()=>({getOuterHTML:async()=>'<div data-chat-index="7">'}),querySelector:async sel=>sel==='.chattext'?body:null,querySelectorAll:async sel=>sel==='.chattext p'?[paragraph]:[]});
 // The message before it, which the reader may be reading instead.
 const older={getBoundingClientRect:async()=>({top:-600-view,bottom:150-view,height:750}),cloneNode:async()=>({getOuterHTML:async()=>'<div data-chat-index="6">'})};
 const olderParagraph={textContent:async()=>'a line of the message before',getBoundingClientRect:async()=>({top:olderParagraph.getTop(),bottom:olderParagraph.getTop()+40,height:40}),getStyleAttribute:async()=>'',
  setStyle:async(_k,v)=>{olderParagraph.margin=Number.parseFloat(v);},setStyleAttribute:async()=>{},scrollIntoView:async()=>{view+=olderParagraph.getTop()-olderParagraph.margin;}};
 olderParagraph.getTop=()=>-200-view;
 const olderBody={querySelectorAll:async sel=>sel==='p'?[olderParagraph]:[]};
 older.querySelector=async sel=>sel==='.chattext'?olderBody:null;
 const screen={getBoundingClientRect:async()=>({top:0,bottom:800,height:800}),querySelectorAll:async()=>{markReads++;return [reply,older];},
  querySelector:async sel=>sel==='.risu-chat'||sel==='.risu-chat[data-chat-index="7"]'?reply:sel==='.risu-chat[data-chat-index="6"]'?older:null,...listening(handlers)};
 const t={hostDoc:{querySelector:async()=>screen},backendSettings:{card:{scroll_hold:true,stream_scroll_hold:true}}};
 const observers=new Set();mutated=()=>{for(const cb of [...observers])cb([]);};
 const k={createMutationObserver:async cb=>{const o={observe:async()=>{observers.add(cb);},disconnect:async()=>{observers.delete(cb);}};return o;}};
 const api=load(t,()=>t.backendSettings.card.scroll_hold,async()=>'chat',k);
 return {t,api,handlers,screen,reply,
  // The reader's scroll: a finger down, the view moving, the finger up.
  scrollTo:v=>{fire('pointerdown');view=v;fire('scroll');fire('pointerup');},
  // A scroll with no hand on it that is still the reader's place: Risu moving to a new reply, a wheel.
  moveTo:v=>{view=v;fire('scroll');},
  // A mouse wheel or the scroll bar: no pointer event at all (Risu forwards no wheel), scroll after scroll.
  wheelTo:async v=>{const from=view;for(let i=1;i<=5;i++){view=from+(v-from)*i/5;fire('scroll');await new Promise(r=>setTimeout(r,25));}},
  // A chunk of the reply: the stream goes on.
  chunk:()=>{api.track();},
  // Risu takes the bubble out and draws a new one; the view lands elsewhere.
  redraw:v=>{view=v;mutated?.();fire('scroll');},
  get view(){return view;},get ends(){return ends;},get starts(){return starts;},get reads(){return reads;},get markReads(){return markReads;}};
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const SETTLE=900;   // the reader stopped: past a mark and past the hand's 0.8 s
const start=async f=>{f.chunk();await f.api.track();};

test('streaming scroll hold: following the bottom, the end of the reply goes back to the bottom',async()=>{
 const f=streamFixture();await start(f);
 f.scrollTo(800);await wait(SETTLE);        // the reader follows the newest line
 f.chunk();                                  // the last chunk, then Risu draws the reply anew
 const done=f.api.end();await wait(60);f.redraw(0);
 await done;
 assert.equal(f.view,800,'the bottom of the reply is on screen again');
 assert.ok(f.ends>=1);
});

test('streaming scroll hold: reading higher up, the paragraph across the middle returns where it was',async()=>{
 const f=streamFixture();await start(f);
 f.scrollTo(400);await wait(SETTLE);
 f.chunk();
 const done=f.api.end();await wait(60);f.redraw(0);
 await done;
 assert.equal(f.view,400);
 assert.equal(f.ends,0,'not pushed to the bottom');
});

test('streaming scroll hold: a place reached with no hand on the screen is still the reader\'s',async()=>{
 const f=streamFixture();await start(f);
 f.moveTo(400);await wait(SETTLE);
 f.chunk();f.redraw(0);
 await f.api.end();
 assert.equal(f.view,400);
});

test('streaming scroll hold: scrolled up by wheel after the last chunk, the reader is not put back at the bottom they had been following',async()=>{
 const f=streamFixture();await start(f);
 f.scrollTo(800);await wait(SETTLE);        // following the newest line
 f.chunk();await wait(250);                 // the last chunk; Risu takes seconds to end the reply
 await f.wheelTo(400);await wait(SETTLE);   // meanwhile the reader goes back up to read
 const done=f.api.end();await wait(60);f.redraw(0);
 await done;
 assert.equal(f.view,400,'where the reader scrolled to');
 assert.equal(f.ends,0,'never pushed to the bottom');
});

test('streaming scroll hold: reading an earlier message, that message comes back',async()=>{
 const f=streamFixture();await start(f);
 f.scrollTo(-500);await wait(SETTLE);
 f.chunk();f.redraw(0);
 await f.api.end();
 assert.equal(f.view,-500,'the earlier message is where it was');
 assert.equal(f.ends,0);
});

test('streaming scroll hold: chunks do not read the screen, only a moving view does',async()=>{
 const f=streamFixture();await start(f);
 const before=f.reads;
 for(let i=0;i<50;i++)f.chunk();
 await wait(20);
 assert.equal(f.reads,before,'fifty chunks, no reads');
 await f.api.end();
});

test('streaming scroll hold: a moving view is read at most every half second',async()=>{
 const f=streamFixture();await start(f);
 const before=f.markReads;
 for(let i=0;i<30;i++){f.moveTo(300+i);await wait(10);}
 await wait(SETTLE);
 assert.ok(f.markReads-before<=2,`marks while scrolling: ${f.markReads-before}`);
 f.chunk();f.redraw(0);
 await f.api.end();
 assert.equal(f.view,329,'the mark after the view stopped');
});

test('streaming scroll hold: a reply output once (not streamed), or the setting off, does nothing',async()=>{
 const once=streamFixture();
 once.chunk();await once.api.end();
 assert.equal(once.reads,0);
 const disabled=streamFixture();disabled.t.backendSettings.card.scroll_hold=false;
 await start(disabled);disabled.redraw(0);await disabled.api.end();
 assert.equal(disabled.reads,0);assert.equal(disabled.handlers.size,0);
 const off=streamFixture();off.t.backendSettings.card.stream_scroll_hold=false;
 await start(off);off.redraw(0);await off.api.end();
 assert.equal(off.reads,0);assert.equal(off.handlers.size,0);
});

// Risu takes the finished reply out and draws a new bubble, which throws the view,
// and tells plugins the reply ended only after that: on a phone, a good while after.
for (const late of [false, true])
test(`streaming scroll hold: the view after Risu draws the reply anew is never the mark (${late ? 'end a while after it' : 'end right after it'})`,async()=>{
 const f=streamFixture();await start(f);
 f.scrollTo(400);await wait(SETTLE);        // the reader stops in the middle of the reply
 f.chunk();                                  // the last chunk
 f.redraw(0);                                // Risu: new bubble, view at the message start
 if(late)await wait(SETTLE);                 // marked again: the jump, after the last chunk
 await f.api.end();
 assert.equal(f.view,400,'back where the reader was, not where the redraw threw the view');
});

// The phone bug: a picture going in mid-stream draws the bubble anew too. That once
// switched the marks to "every chunk resets", and the end's jump became the mark.
test('streaming scroll hold: a bubble drawn anew mid-stream does not let the end\'s jump become the mark',async()=>{
 const f=streamFixture();await start(f);
 f.redraw(-50);f.chunk();                    // a picture went in; the stream goes on
 f.scrollTo(400);await wait(SETTLE);        // the reader settles in the middle
 f.chunk();f.chunk();                        // more chunks, the last one
 f.redraw(800);                              // the end's redraw throws the view to the bottom
 await wait(SETTLE);                         // the end notice comes late, after a mark of the jump
 await f.api.end();
 assert.equal(f.view,400,'the reader\'s place, not the bottom the redraw left');
});

test('streaming scroll hold: in Risu\'s 끄기 mode, a new bubble every chunk, the marks go on',async()=>{
 const f=streamFixture();await start(f);
 for(let i=0;i<3;i++){f.redraw(400);f.chunk();await wait(100);}
 f.moveTo(300);await wait(SETTLE);
 f.chunk();f.redraw(0);
 await f.api.end();
 assert.equal(f.view,300,'the last place the reader stopped while it streamed');
});

// People read while slowly scrolling: the hand is rarely still. Risu's redraw throws
// the view far, a reading hand moves it a little; only the far jump is undone.
test('streaming scroll hold: a finger on the screen at the end does not keep the jump Risu made',async()=>{
 const f=streamFixture();await start(f);
 f.scrollTo(400);await wait(SETTLE);
 f.chunk();
 for(const h of [...f.handlers.values()])if(h.kind==='pointerdown')h.fn({});
 f.redraw(1400);                             // thrown to the newest line under the finger
 await f.api.end();
 assert.equal(f.view,400);
});
test('streaming scroll hold: a hand scrolling slowly on is not pulled back the little it moved',async()=>{
 const f=streamFixture();await start(f);
 f.scrollTo(400);await wait(SETTLE);
 f.chunk();
 for(const h of [...f.handlers.values()])if(h.kind==='pointerdown')h.fn({});
 f.moveTo(450);                              // reading on, no redraw jump
 await f.api.end();
 assert.equal(f.view,450,"the reader's own 50px stay");
});

// Seen on a phone over a remote link: the redraw's own scroll crosses Risu's bridge late
// and reaches the end's hold the moment it starts listening, before any change it could
// blame it on. With no hand on the screen it is not the reader, and the place comes back.
test('streaming scroll hold: the redraw late scroll, heard as the end starts, is not the reader',async()=>{
 const f=streamFixture();await start(f);
 f.scrollTo(400);await wait(SETTLE);
 f.chunk();
 f.redraw(0);
 const done=f.api.end();
 f.moveTo(0);                                // the redraw's scroll crossing the bridge late
 await done;
 assert.equal(f.view,400,'back where the reader was');
});

// Risu swaps the reply's wrapper in the message list when it redraws it, and on a phone
// announces the end seconds later. Heard on the list, the place comes back at once.
function watchedList(f) {
 const q=f.screen.querySelector,list={},wrapper={getParent:async()=>list},bubble={getParent:async()=>wrapper};
 f.screen.querySelector=async sel=>sel==='[x-hashed] > .risu-chat'?bubble:q(sel);
}
test('streaming scroll hold: a reply redrawn in a new wrapper comes back at once, before the end is announced',async()=>{
 const f=streamFixture();watchedList(f);await start(f);
 f.scrollTo(400);await wait(SETTLE);
 f.chunk();
 f.redraw(0);                                // the swap: the view falls to the bottom
 await wait(300);
 assert.equal(f.view,400,'back before any end notice');
 await f.api.end();
 assert.equal(f.view,400);
});
// From a phone: the end put the place back and it still ended at the bottom. After the
// end Risu draws the reply again when a picture or a spinner is written into it.
test('streaming scroll hold: a redraw after the end is put back too, and the watch then ends',async()=>{
 const f=streamFixture();watchedList(f);await start(f);
 f.scrollTo(400);await wait(SETTLE);
 f.chunk();f.redraw(0);await wait(300);
 await f.api.end();
 f.redraw(1400);await wait(400);             // a spinner written in: drawn again
 assert.equal(f.view,400,'back again after the second redraw');
 await wait(6000);
 assert.equal(f.handlers.size,0,'no listener outlives the watch after the end');
});
test('streaming scroll hold: after the end, the place a hand moves to is the one kept',async()=>{
 const f=streamFixture();watchedList(f);await start(f);
 f.scrollTo(400);await wait(SETTLE);
 f.chunk();
 await f.api.end();
 f.scrollTo(600);await wait(400);            // the reader reads on
 f.redraw(1400);await wait(400);
 assert.equal(f.view,600,"the reader's new place, not the one at the end");
});
// Redrawn, the reply is empty a moment before its text comes back: the place is found
// once it has filled again, not in the blank.
test('streaming scroll hold: a swapped reply blank for a moment is placed once its text is back',async()=>{
 const f=streamFixture();watchedList(f);await start(f);
 f.scrollTo(400);await wait(SETTLE);
 f.chunk();
 f.reply.height=0;f.redraw(0);
 setTimeout(()=>{f.reply.height=1400;},400);
 await wait(1000);
 assert.equal(f.view,400,'back before any end notice, after the text returned');
 await f.api.end();
});
test('streaming scroll hold: following the newest line, a swap leaves the view where Risu put it',async()=>{
 const f=streamFixture();watchedList(f);await start(f);
 f.scrollTo(800);await wait(SETTLE);
 f.chunk();
 f.redraw(800);await wait(300);
 assert.equal(f.ends,0,'nothing pulled while following');
 await f.api.end();
});
test('streaming scroll hold: a finger on the screen as the reply is swapped gets its place back at once',async()=>{
 const f=streamFixture();watchedList(f);await start(f);
 f.scrollTo(400);await wait(SETTLE);
 f.chunk();
 for(const h of [...f.handlers.values()])if(h.kind==='pointerdown')h.fn({});
 f.redraw(1400);await wait(300);
 assert.equal(f.view,400,"the jump was Risu's, not the hand's");
 await f.api.end();
 assert.equal(f.view,400);
});

// From a phone's trace (디버그 > 스크롤): reading the screen took seconds there, marks
// piled up eight at once, and one measured after the end's redraw carried an earlier
// chunk's number, so the end sent the reader to that redraw's view.
function slowScreen(f, ms) {
 const q=f.reply.getBoundingClientRect;let inflight=0;const state={max:0,get inflight(){return inflight;}};
 f.reply.getBoundingClientRect=async()=>{inflight++;state.max=Math.max(state.max,inflight);try{await wait(ms);return await q();}finally{inflight--;}};
 return state;
}
test('streaming scroll hold: a slow screen is read one mark at a time, never piled up',async()=>{
 const f=streamFixture();await start(f);
 const slow=slowScreen(f,900);
 for(let i=0;i<20;i++){f.moveTo(400+i);await wait(100);}
 await wait(2000);
 assert.equal(slow.max,1,'marks overlapped: '+slow.max);
 f.chunk();await f.api.end();
});
test('streaming scroll hold: a mark still being read when the reply is redrawn is not taken as the place before it',async()=>{
 const f=streamFixture();await start(f);
 f.scrollTo(400);await wait(SETTLE);          // a good mark of the reader's place
 const slow=slowScreen(f,400);
 f.moveTo(401);                              // a mark starts, reading slowly
 for(let i=0;i<40 && !slow.inflight;i++)await wait(20);
 f.chunk();f.redraw(0);                      // the last chunk and the redraw, mid-read
 await wait(900);
 await f.api.end();
 assert.equal(f.view,400,'the reader\'s place, not the redraw\'s view the slow mark measured');
});
test('streaming scroll hold: a place already restored at the swap is not pulled again when the end comes late',async()=>{
 const f=streamFixture();watchedList(f);await start(f);
 f.scrollTo(400);await wait(SETTLE);
 f.chunk();f.redraw(0);await wait(300);
 assert.equal(f.view,400);
 f.scrollTo(300);await wait(SETTLE);        // the reader reads on, by hand
 await f.api.end();
 assert.equal(f.view,300,'the end leaves the reader where they went');
 assert.match(globalThis.__OMNI_SCROLL_TRACE__.lines().join(' | '),/갈아끼울 때 이미 복원함/);
});

// From a phone: the redrawn reply differed above the reader and the reply's top edge
// lay 6,000px off screen. The paragraph the reader was at is what comes back.
test('streaming scroll hold: a reply redrawn taller above the reader brings back the paragraph, not the top edge',async()=>{
 const f=streamFixture();watchedList(f);await start(f);
 const [paragraph]=await f.reply.querySelectorAll('.chattext p');
 f.scrollTo(400);await wait(SETTLE);          // the paragraph 100px below the screen top
 f.chunk();
 const top=paragraph.getTop;paragraph.getTop=()=>top()+1400;   // a status block drawn above it
 f.redraw(0);await wait(400);
 assert.equal(Math.round(paragraph.getTop()),100,'the paragraph where the reader had it');
 assert.match(globalThis.__OMNI_SCROLL_TRACE__.lines().join(' | '),/문단 기준/);
 await f.api.end();
});
test('streaming scroll hold: the paragraph is found by halving, a few reads, not one per paragraph',async()=>{
 const f=streamFixture();watchedList(f);
 let reads=0;
 const lines=Array.from({length:200},(_,i)=>{
  const p={getTop:()=>f.reply.top()+i*50,textContent:async()=>'line '+i+' of a long reply',
   getBoundingClientRect:async()=>{reads++;return {top:p.getTop(),bottom:p.getTop()+40,height:40};},
   getStyleAttribute:async()=>'',setStyle:async(_k,v)=>{p.margin=Number.parseFloat(v);},setStyleAttribute:async()=>{},
   // A line moves the view by its own place in the reply.
   scrollIntoView:async()=>{f.reply.margin=p.margin-i*50;await f.reply.scrollIntoView({block:'start'});}};
  return p;});
 f.reply.querySelectorAll=async sel=>sel==='.chattext p'?lines:[];
 f.reply.height=200*50;
 await start(f);
 reads=0;
 f.scrollTo(4000);await wait(SETTLE);
 assert.ok(reads<=14,'paragraph reads for one mark: '+reads);
 assert.match(globalThis.__OMNI_SCROLL_TRACE__.lines().join(' | '),/77번째 문단/);
 f.chunk();f.redraw(0);await wait(400);
 assert.equal(f.view,4000,'back at that line');
 await f.api.end();
});
// 디버그 > 스크롤 reads a phone's runs from this trace: what was marked, what was decided.
test('streaming scroll hold: the trace says what it marked, restored, and why it skipped',async()=>{
 globalThis.__OMNI_SCROLL_TRACE__?.clear();
 let f=streamFixture();watchedList(f);await start(f);
 f.scrollTo(400);await wait(SETTLE);
 f.chunk();f.redraw(0);await wait(300);
 await f.api.end();
 let lines=globalThis.__OMNI_SCROLL_TRACE__.lines().join(' | ');
 for(const want of ['추적 시작','표시 (조각','목록 감시 켜짐','갈아끼움 → 복원 시도: 답변 윗변 -200px · 1번째 문단','갈아끼움 복원 결과: 맞춤','문단 기준','끝 알림','손가락 닿음','손가락 뗌'])
  assert.ok(lines.includes(want),want+' missing in: '+lines);
 globalThis.__OMNI_SCROLL_TRACE__.clear();
 f=streamFixture();watchedList(f);await start(f);
 f.scrollTo(400);await wait(SETTLE);f.chunk();
 for(const h of [...f.handlers.values()])if(h.kind==='pointerdown')h.fn({});
 f.redraw(1400);await wait(300);f.moveTo(430);await f.api.end();
 lines=globalThis.__OMNI_SCROLL_TRACE__.lines().join(' | ');
 assert.match(lines,/복원 시도: 답변 윗변 -200px · 1번째 문단 \(조각\d+\/\d+\) · 손가락 움직이는 중/);
 assert.match(lines,/건너뜀: 갈아끼울 때 이미 복원함/);
 assert.equal(f.view,430);
});

// Last: nothing above asked Risu for an event it refuses. A refused type once threw
// before the write it guarded, and no picture was baked.
test('every listener the scroll code adds is one Risu forwards',()=>{
 assert.deepEqual(refused,[]);
});

test('unsupported containment skips scroll correction but still writes the image',async()=>{
 const f=screenFixture();
 const legacy={createElement:()=>({scrollIntoView:()=>{}})};
 const {hold}=load({hostDoc:f.doc},()=>true,async()=>'a',f.k,legacy);
 let writes=0;
 await hold(async()=>{writes++;f.move(300);});
 assert.equal(writes,1);
 assert.equal(f.reads.lookups,0);
});

test('switching off the parent during a reply stops tracking without clearing the child choice',async()=>{
 const f=streamFixture();await start(f);
 assert.ok(f.handlers.size>0);
 f.t.backendSettings.card.scroll_hold=false;
 await f.api.track();await f.api.end();
 assert.equal(f.handlers.size,0);
 assert.equal(f.t.backendSettings.card.stream_scroll_hold,true);
});

test('RisuPost layout: chat scrolls inside a 48px header without shifting the shell or sidebar', async () => {
 const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
 try {
  const page=await browser.newPage();
  await page.setContent(`<style>body{margin:0}#shell{height:360px;overflow:hidden}
   header{height:48px}main{display:flex}aside{width:140px}
   .default-chat-screen{height:312px;overflow:auto;flex:1;display:flex;flex-direction:column-reverse}
   article{flex:none;height:940px}p{margin:400px 0 0;height:40px}footer{height:48px}</style>
   <div id="shell"><header></header><main><aside></aside><div class="default-chat-screen"><article><p>anchor</p></article></div></main><footer></footer></div>`);
  const result=await page.evaluate(async code=>{
   const shell=document.querySelector('#shell'),node=document.querySelector('p'),screen=document.querySelector('main div');
   const opts={behavior:'instant',block:'start',inline:'nearest'};
   node.scrollIntoView(opts);
   const baseline=shell.scrollTop;
   shell.scrollTop=0;screen.scrollTop=0;
   const into=new Function('nxScrollHoldOn','t',code+';return omniScrollInto;')(()=>true,{hostDoc:{getBoundingClientRect:async()=>document.documentElement.getBoundingClientRect()}});
   await into(node,opts);
   return {baseline,shift:shell.scrollTop,offset:node.getBoundingClientRect().top-screen.getBoundingClientRect().top};
  },source);
  assert.equal(result.baseline,48);
  assert.equal(result.shift,0);
  assert.equal(result.offset,0);
 } finally {await browser.close();}
});
