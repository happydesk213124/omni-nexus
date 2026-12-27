import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

test('restricted SafeDOM host binds module buttons, honors five slots, stop interlock and cross-message cache',()=>exercise(false));
test('element SafeDOM plays a redrawn line immediately without triggering another control',()=>exercise(true));
async function exercise(direct){
  const built=await build({stdin:{contents:`import {installHostInput} from './src/services/host-input';window.installHostInput=installHostInput;import {installTtsHost} from './src/tts-ui/host-chat';import {ttsWindowAlone} from './src/tts-ui/host-viewer';ttsWindowAlone(true);import {cueLineKey} from './src/domain/tts/segment';import {TTS_MODULE_CSS} from './src/domain/tts/module';import {omniTts} from './src/services/tts-runtime';import {loadTtsData,ttsData,updateTtsSettings} from './src/storage/tts-store';import {omniSound} from './src/services/sound-runtime';import {soundData,updateSoundSettings} from './src/storage/sound-store';import {soundPage,soundFocus} from './src/sound-ui/page';import {soundDeck} from './src/services/sound-deck';import {updateEmotionSettings} from './src/storage/emotion-store';import {popupStorageHint,popupEnabled} from './src/services/emotion-popup-settings';import {loadFolderData} from './src/storage/folder-data';Object.assign(window,{updateEmotionSettings,popupStorageHint,popupEnabled,loadFolderData,soundDeck,soundPage,soundFocus,cueLineKey,TTS_MODULE_CSS,installTtsHost,omniTts,loadTtsData,ttsData,updateTtsSettings,omniSound,soundData,updateSoundSettings});`,resolveDir:process.cwd()},bundle:true,write:false,format:'iife'});
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try {
    const page=await browser.newPage(),errors=[];page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://tts.test/',r=>r.fulfill({contentType:'text/html',body:'<body></body>'}));await page.goto('https://tts.test/');
    await page.addScriptTag({content:readFileSync('node_modules/dompurify/dist/purify.min.js','utf8')});
    const floatSource=readFileSync('tools/vendor-patches/float-viewer.js','utf8'),blockedSource=floatSource.match(/globalThis\.__OMNI_TTS_HOST_BLOCKED__ = (.*);/)[1],goneSource=floatSource.match(/globalThis\.__OMNI_HOST_GONE__ = (.*);/)[1];
    await page.evaluate(([blockedSource,goneSource,direct])=>{
      window.hostScreenState={};window.__OMNI_TTS_HOST_BLOCKED__=new Function('t','return '+blockedSource)(window.hostScreenState);window.__OMNI_HOST_GONE__=new Function('t','return '+goneSource)(window.hostScreenState);
      // An existing save with empty sound lists, not a first run (which starts with the examples).
      const saved=new Map([['omnisound.data','{}']]),local=new Map(),hostUUID=crypto.randomUUID.bind(crypto);window.moduleWrites=0;window.requests=[];window.pending=[];window.played=[];window.apiEvents=[];window.liveListeners=new Set();let active=0;window.peak=0;
      class Safe {
        constructor(node){this.node=node;this.listeners=new Map();}
        async querySelector(s){const n=this.node.querySelector(s);return n?new Safe(n):null;}
        async querySelectorAll(s){return [...this.node.querySelectorAll(s)].map(n=>new Safe(n));}
        async getParent(){return this.node.parentElement?new Safe(this.node.parentElement):null;}
        async matches(s){return this.node.nodeType===1&&this.node.matches(s);}
        async getAttribute(k){if(!k.startsWith('x-'))throw Error('Forbidden attribute read '+k);return this.node.getAttribute(k);}
        async setAttribute(k,v){if(!k.startsWith('x-'))throw Error('Forbidden attribute write '+k);this.node.setAttribute(k,v);}
        async setTextContent(v){this.node.textContent=v;}
        async getOuterHTML(){window.outerReads=(window.outerReads||0)+1;return this.node.outerHTML;}
        async setInnerHTML(v){this.node.innerHTML=DOMPurify.sanitize(v);}
        async setStyle(k,v){this.node.style[k]=v;}
        async setStyleAttribute(v){this.node.style.cssText=v;}
        async appendChild(child){this.node.append(child.node);}
        async remove(){this.node.remove();}
        async scrollIntoView(o){window.scrolled=(window.scrolled||[]).concat(this.node.getAttribute('data-omnitts-kind')||this.node.tagName);this.node.scrollIntoView(o);}
        async clientHeight(){return this.node.clientHeight;}
        async clientWidth(){return this.node.clientWidth;}
        async getBoundingClientRect(){if(this.node.matches('[data-omnitts-kind]'))window.lineRects=(window.lineRects||0)+1;return this.node.getBoundingClientRect().toJSON();}
        async addEventListener(type,fn,options){if(!['click','pointerenter','pointerdown','pointermove','pointerup','pointercancel','mouseover','keydown','scroll'].includes(type))throw Error('Unsupported host event '+type);const id=hostUUID();const cb=e=>fn({clientX:e.clientX,clientY:e.clientY,button:e.button,buttons:e.buttons,key:e.key});this.listeners.set(id,[type,cb,options]);(direct?this.node:document).addEventListener(type,cb,options);window.apiEvents.push(type);window.liveListeners.add(id);return id;}
        async removeEventListener(type,id){const x=this.listeners.get(id);if(x){(direct?this.node:document).removeEventListener(type,x[1],x[2]);this.listeners.delete(id);window.liveListeners.delete(id);}}
        async createElement(tag){if(!['div','button','style'].includes(tag))throw Error('Unsupported host element '+tag);return new Safe(document.createElement(tag));}
      }
      const messages=Array.from({length:7},(_,i)=>({role:'char',chatId:'m'+i,data:`하린 (happy): "대사 ${i}."`}));messages.push({...messages[0],chatId:'duplicate'});
      window.messages=messages;window.contextReady=false;document.body.innerHTML='<div class="default-chat-screen">'+messages.map(m=>'<p>'+m.data+'</p>').join('')+'</div>';
      window.risuai={pluginStorage:{getItem:async k=>saved.get(k),setItem:async(k,v)=>saved.set(k,v)},getLocalPluginStorage:async()=>({getItem:async k=>local.get(k),setItem:async(k,v)=>local.set(k,v),removeItem:async k=>local.delete(k)}),getDatabase:async()=>({modules:[],enabledModules:[]}),setDatabase:async()=>{window.moduleWrites++;},requestPluginPermission:async()=>true,getRootDocument:async()=>new Safe(document.documentElement),unwarpSafeArray:async a=>{const result=[];for(let i=0,n=await a.length();i<n;i++)result.push(await a.at(i));return result;},
        createMutationObserver:async fn=>{const observer=new MutationObserver(rows=>fn(rows.map(row=>({getTarget:async()=>new Safe(row.target)}))));return {observe:async(target,options)=>observer.observe(target.node,options),disconnect:async()=>observer.disconnect()};},addRisuChatListener:async(_mode,fn)=>{window.output=async arg=>{await fn(arg);await window.__OMNI_CHAT_OUTPUT__?.settled();};},removeRisuChatListener:async()=>{window.output=null;},onUnload:async fn=>window.unload=fn,
        getCharacter:async()=>window.contextReady?({chaId:'c',chatPage:0,chats:[{id:'chat',message:messages}]}):{},
        nativeFetch:async(_url,options)=>{window.requests.push(JSON.parse(options.body));active++;window.peak=Math.max(window.peak,active);return new Promise(resolve=>window.pending.push(()=>{active--;resolve({ok:true,arrayBuffer:async()=>new Uint8Array(32).buffer});}));}};
      window.Audio=class{src='';currentTime=0;duration=1;async play(){window.played.push(this.src);}pause(){}load(){}removeAttribute(){this.src='';}};
      window.AudioContext=class{state='running';destination={};async resume(){}createGain(){return {gain:{value:1},connect(){return this;}};}createMediaElementSource(){return {connect(node){return node;}};}};
    },[blockedSource,goneSource,direct]);
    await page.evaluate(()=>{window.crypto.randomUUID=undefined;});
    await page.addScriptTag({content:built.outputFiles[0].text});
    if(direct)await page.evaluate(()=>window.installHostInput(false));
    await page.evaluate(async()=>{await window.loadTtsData();const d=window.ttsData();d.settings.translation.provider='off';d.settings.enabled=true;d.settings.autoAssign=false;d.settings.fish.key='test-key';d.settings.continuous=false;d.settings.inlineTags=false;d.characters=[{id:'h',scope:'global',name:'하린',surname:'',givenName:'하린',surnameAliases:[],givenAliases:[],triggers:['하린'],tags:[],gender:'female',voiceKey:d.voices[0].key,fishId:d.voices[0].fishId,fixed:false,gain:0}];await window.installTtsHost();await window.omniTts.player.unlock();window.played=[];});
    await page.evaluate(()=>window.contextReady=true);
    await page.locator('[x-omnitts-viewer]').waitFor();
    assert.equal(await page.evaluate(()=>window.apiEvents.includes('scroll')),false,'even with speech enabled no scroll handler crosses the bridge');
    assert.equal(await page.locator('[x-omnitts-viewer]').isVisible(),true,'existing chat works on startup without leaving and reopening it');
    assert.equal(await page.evaluate(()=>window.omniTts.notice),'','temporarily unavailable chat IDs are normal startup state');
    assert.equal(await page.locator('[x-omni-toasts] [data-omni-toast="tts"]').isVisible(),false,'no toast is shown before a real synthesis request');
    // Module output: no ids, only a zero-width control after each rendered line.
    const tail=kind=>`<button data-omnitts-kind="${kind}" title="재생"></button>`;
    await page.evaluate(([dialogue,narration])=>{const style=document.createElement('style');style.textContent=window.TTS_MODULE_CSS;document.head.append(style);document.querySelector('.default-chat-screen').innerHTML=DOMPurify.sanitize(window.messages.map((m,i)=>`<div class="risu-chat" data-chat-index="${i}" data-chat-id="${m.chatId}"><div class="regex-quote-block" style="height:50px">“${m.data.match(/"(.*)"/)[1]}”${dialogue}</div>${i===2?`<div>[상태] 체력 99${narration}</div>`:''}</div>`).join(''));},[tail('dialogue'),tail('narration')]);
    await page.waitForFunction(()=>document.querySelector('[data-chat-index="7"] [data-omnitts-kind]').hasAttribute('x-omnitts-bound'));
    await page.waitForFunction(()=>document.querySelector('[data-chat-index="2"] [data-omnitts-kind="narration"]').style.display==='none');
    assert.equal(await page.locator('[data-chat-index="2"] [data-omnitts-kind="narration"]').isVisible(),false,'a line without a source segment keeps no visible control');
    assert.equal(await page.evaluate(()=>[...document.querySelectorAll('[data-omnitts-kind="dialogue"]')].every(n=>n.getAttribute('x-omnitts-bound')&&n.style.display!=='none')),true,'every rendered cue binds to its own source line');
    const center=i=>page.evaluate(i=>{
      const chat=document.querySelector('.default-chat-screen');chat.style.transform='';
      const rect=document.querySelector('[data-chat-index="'+i+'"] [data-omnitts-kind]').getBoundingClientRect();
      chat.style.transform='translateY('+(innerHeight/2-rect.top-rect.height/2)+'px)';
      for(let n=0;n<20;n++)document.dispatchEvent(new Event('scroll'));
    },i);
    await center(3);
    await page.waitForTimeout(450);
    assert.deepEqual(await page.evaluate(()=>[window.lineRects||0,window.requests.length]),[0,0],'binding and scrolling never measure or synthesize old dialogue');
    const toggleList=page.locator('[data-tts-control="list"]');
    await toggleList.click();
    await page.waitForFunction(()=>window.omniTts.list[0]?.messageId==='m3');
    assert.equal(await page.evaluate(()=>window.requests.length),0,'opening a list selects without synthesizing');
    await toggleList.click();
    await page.waitForFunction(()=>window.ttsData().settings.panel==='');
    await center(5);
    await page.locator('[data-tts-control="play"]').click();
    await page.waitForFunction(()=>window.omniTts.player.status==='loading'&&window.requests.length===1);
    assert.equal(await page.evaluate(()=>window.omniTts.current.messageId),'m5','play locates the newly centered message');
    // A new reply still warms completed lines, with the foreground request sharing the same five slots.
    await page.evaluate(tail=>{
      const screen=document.querySelector('.default-chat-screen');screen.style.transform='';
      const lines=window.messages.slice(0,7).map(m=>m.data);
      window.messages.push({role:'char',chatId:'incoming',data:lines.join('\n')});
      const el=document.createElement('div');el.className='risu-chat';el.dataset.chatIndex='8';
      el.innerHTML=lines.map(line=>'<p>'+line+tail+'</p>').join('');screen.append(el);
    },tail('dialogue'));
    await page.waitForFunction(()=>window.requests.length===5,undefined,{timeout:12000});
    const controlsBefore=await page.evaluate(()=>({narration:window.ttsData().settings.narration,continuous:window.ttsData().settings.continuous,volume:window.ttsData().settings.volume,minimized:window.ttsData().settings.minimized}));
    await page.locator('[data-omnitts-kind="dialogue"]').nth(0).click();await page.locator('[data-omnitts-kind="dialogue"]').nth(1).click();
    await page.evaluate(()=>window.omniTts.stop());
    await page.evaluate(()=>{window.pending.splice(0).forEach(resolve=>resolve());});
    await page.waitForFunction(()=>window.requests.length>=7,undefined,{timeout:12000});
    await page.evaluate(()=>window.pending.splice(0).forEach(resolve=>resolve()));
    await page.waitForFunction(()=>window.omniTts.queue.status.active===0,undefined,{timeout:12000});
    assert.equal(await page.locator('[x-omni-toasts] [data-omni-toast="tts"]').isVisible(),false,'toast hides as soon as synthesis finishes');
    await page.evaluate(()=>window.omniTts.report(new Error('채팅 ID를 선택해 주세요.')));
    assert.equal(await page.locator('[x-omni-toasts] [data-omni-toast="tts"]').isVisible(),false,'setup notices must not become generation toasts');
    await page.evaluate(()=>window.omniTts.report(''));
    assert.equal(await page.evaluate(()=>window.peak),5);assert.deepEqual(await page.evaluate(()=>window.played),[]);
    await page.evaluate(()=>{window.messages.pop();document.querySelector('[data-chat-index="8"]').remove();});
    const before=await page.evaluate(()=>window.requests.length);
    await page.locator('[data-omnitts-kind="dialogue"]').nth(7).click();await page.waitForFunction(()=>window.played.length===1,undefined,{timeout:12000});
    assert.equal(await page.evaluate(()=>window.requests.length),before);
    assert.deepEqual(await page.evaluate(()=>({narration:window.ttsData().settings.narration,continuous:window.ttsData().settings.continuous,volume:window.ttsData().settings.volume,minimized:window.ttsData().settings.minimized})),controlsBefore,'chat clicks must not execute viewer controls registered on the document');
    // A press is a point only. Here taps focus what they land on, so a button under a panel is not pressed by a tap
    // on the panel, though the point is inside its box; a button drawn anew (as a streaming reply's are with every
    // chunk) is pressed at once, not at the next scan.
    await page.evaluate(()=>{window.omniTts.stop();const play=window.omniTts.play.bind(window.omniTts);window.plays=0;window.omniTts.play=(...a)=>{window.plays++;return play(...a);};});
    const pressed=page.locator('[data-chat-index="7"] [data-omnitts-kind="dialogue"]'),box=await pressed.boundingBox(),at=[box.x+box.width/2,box.y+box.height/2];
    await page.evaluate(b=>{const p=document.createElement('div');p.id='over';p.style.cssText=`position:fixed;left:${b.x-20}px;top:${b.y-20}px;width:${b.width+40}px;height:${b.height+40}px;z-index:2147483646;background:#0004`;document.body.append(p);},box);
    await page.mouse.click(...at);await page.waitForTimeout(500);
    assert.equal(await page.evaluate(()=>window.plays),0,'a tap on a panel over the button plays nothing');
    await page.evaluate(()=>document.getElementById('over').remove());
    await page.mouse.click(...at);await page.waitForFunction(()=>window.plays===1);
    // The scan the change would bring is held back (as a drag holds it): only the press itself can find the new button.
    await page.evaluate(()=>{window.omniTts.stop();window.__OMNI_VIEWER_DRAGGING__=true;const block=document.querySelector('[data-chat-index="7"] .regex-quote-block');block.innerHTML=block.innerHTML.replace(/ x-omnitts-[a-z]+="[^"]*"/g,'');});
    await page.mouse.click(...at);await page.waitForFunction(()=>window.plays===2,undefined,{timeout:3000});
    await page.evaluate(()=>{window.omniTts.stop();delete window.omniTts.play;window.__OMNI_VIEWER_DRAGGING__=false;});
    if(direct){
      assert.equal(await pressed.getAttribute('x-omnitts-click').then(Boolean),true);
      assert.equal(await page.evaluate(()=>window.plays),2);
      assert.deepEqual(errors,[]);
      return;
    }
    assert.ok(await page.evaluate(()=>window.apiEvents.length)<15,'listeners must not grow with dialogue count or viewer repaint');
    // The line's own delivery ([happy]) reaches Fish: 대사 중간 감정 태그 is switched off above for this.
    assert.equal(await page.evaluate(()=>window.requests.every(r=>r.text.startsWith('[happy]')&&r.reference_id&&r.prosody.speed===1)),true);
    // Enable a separate draggable surface after measuring the base viewer. No chat tap here.
    const listenersBefore=await page.evaluate(()=>window.liveListeners.size);
    await page.evaluate(async()=>{
      Object.assign(window.risuai,{createInlay:async()=>{},readInlay:async()=>{},getCurrentCharacterIndex:async()=>0,getCharacterFromIndex:window.risuai.getCharacter});
      Object.assign(await window.loadFolderData(),{rosterStore:'plugin',noteStore:'plugin',pictureStore:'inlay',spriteStore:'inlay'});
      await window.updateEmotionSettings({popup:true,autoGenerate:false});
    });
    const independent = await page.evaluate(async()=>{
      const runtime=window.omniTts, normal=runtime.current, old=runtime.reservePlayback();
      await runtime.play([normal],0,runtime.reservePlayback());
      await runtime.play([{...normal,messageId:'old-click',segment:{...normal.segment,text:'늦게 읽은 삽화'}}],0,old);
      const latest=runtime.current.messageId;
      await runtime.play([{...normal,messageId:'illustration',segment:{...normal.segment,kind:'illustration'}}],0);
      return {latest,normal:normal.messageId,list:runtime.list.map(r=>r.segment.kind),current:runtime.current.segment.kind};
    });
    await page.locator('[x-omni-emotion] [data-omni-sil="female"]').waitFor();
    await page.evaluate(()=>window.updateEmotionSettings({popup:false}));
    await page.locator('[x-omni-emotion]').waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>window.liveListeners.size),listenersBefore,'closing the portrait removes every extra pointer listener');
    assert.equal(independent.latest,independent.normal,'late metadata lookup cannot replace a newer click');
    assert.equal(independent.current,'illustration');assert.ok(independent.list.every(k=>k!=='illustration'),'illustration stays out of the message playlist');
    assert.equal(await page.evaluate(()=>window.requests.length),before);
    // A window of ours over it (settings in Risu's plugin frame at z-index 1000, 크게보기, a modal): the window sits
    // under it and stays drawn, never hidden and shown again, and a press there is the window's, not this one's.
    assert.ok(await page.evaluate(()=>Number(document.querySelector('[x-omnitts-viewer]').style.zIndex))<1000,'under Risu\'s plugin frame');
    for(const flag of ['uiOpen','_nxHostInspectOpen','_hostChromeBlocked','_viewerHiddenForModal']) {
      await page.evaluate(flag=>{window.hostScreenState[flag]=true;window.__OMNI_TTS_REFRESH_VISIBILITY__();},flag);
      await page.waitForTimeout(150);
      assert.equal(await page.evaluate(()=>document.querySelector('[x-omnitts-viewer]').style.display),'block',flag+': still drawn');
      const narration=await page.evaluate(()=>window.ttsData().settings.narration);
      await page.locator('[data-tts-control="narration"]').click();await page.waitForTimeout(200);
      assert.equal(await page.evaluate(()=>window.ttsData().settings.narration),narration,flag+': a press on the window over it is not one on this');
      await page.evaluate(flag=>{window.hostScreenState[flag]=false;window.__OMNI_TTS_REFRESH_VISIBILITY__();},flag);
    }
    // Risu draws its own settings in place of the chat: no chat to float over, so it hides, and comes back with it.
    await page.evaluate(()=>{window.hostScreenState._viewerHiddenForRisuSettings=true;window.__OMNI_TTS_REFRESH_VISIBILITY__();});
    await page.waitForFunction(()=>document.querySelector('[x-omnitts-viewer]').style.display==='none');
    await page.evaluate(()=>{window.hostScreenState._viewerHiddenForRisuSettings=false;window.__OMNI_TTS_REFRESH_VISIBILITY__();});
    await page.waitForFunction(()=>document.querySelector('[x-omnitts-viewer]').style.display==='block');
    assert.equal(await page.evaluate(()=>window.omniTts.notice),'','native observer arrays must not cause a repeated error toast');
    await page.waitForTimeout(700); // let pending chat scans settle before faking a long list
    await page.evaluate(()=>window.omniTts.stop());
    await page.locator('[data-tts-control="list"]').click();
    await page.waitForFunction(()=>window.ttsData().settings.panel==='list');
    await page.evaluate(()=>{const first=window.omniTts.list[0];window.omniTts.reading(Array.from({length:30},(_,i)=>({...first,segment:{...first.segment,id:String(i)}})));});
    await page.waitForFunction(()=>document.querySelectorAll('[data-tts-control^="line-"]').length===30);
    await page.waitForFunction(()=>!!document.querySelector('[data-tts-list-scroll]'));
    const beforeWheel=await page.locator('[data-tts-header]').boundingBox();
    const scroll=page.locator('[data-tts-list-scroll]');
    assert.equal(await scroll.evaluate(n=>n.scrollHeight>n.clientHeight&&getComputedStyle(n).overflowY==='auto'),true);
    const listBox=await scroll.boundingBox();await page.mouse.move(listBox.x+listBox.width/2,listBox.y+listBox.height/2);await page.mouse.wheel(0,300);
    await page.waitForFunction(()=>document.querySelector('[data-tts-list-scroll]').scrollTop>0);
    assert.deepEqual(await page.locator('[data-tts-header]').boundingBox(),beforeWheel,'list scrolling leaves the header in place');
    assert.equal(await page.locator('[x-omnitts-viewer]').evaluate(n=>n.scrollTop),0,'the viewer itself does not scroll with its list');
    assert.equal(await page.evaluate(()=>document.scrollingElement.scrollTop),0,'list wheel does not scroll chat');
    const scrolled=await scroll.evaluate(n=>n.scrollTop);
    await page.locator('[data-tts-list-scroll] [data-tts-control="line-12"]').click();
    await page.waitForFunction(()=>window.omniTts.current?.segment.id==='12');
    await page.waitForTimeout(150);
    assert.equal(await page.locator('[data-tts-list-scroll]').evaluate(n=>n.scrollTop),scrolled,'picking a line keeps the list where it was');
    assert.equal(await page.locator('[data-tts-control="line-12"]').evaluate(n=>getComputedStyle(n).backgroundColor),'rgba(113, 50, 245, 0.6)','the picked line is highlighted in place (its own window draws the fallback colour)');
    await page.evaluate(()=>window.omniTts.stop());
    await page.locator('[data-tts-control="list"]').click();
    // The list toggle repaints the viewer; measure once the new header is in place, not mid-repaint. Both boxes
    // are read in the same look that saw the header: read one call later, a second repaint had taken the header
    // away again (a null box, once in a loaded run).
    const {oldRect,header}=await (await page.waitForFunction(()=>{
      const head=document.querySelector('[data-tts-header]'),viewer=document.querySelector('[x-omnitts-viewer]');
      if(window.ttsData().settings.panel!==''||!head||!viewer)return null;
      const a=head.getBoundingClientRect(),b=viewer.getBoundingClientRect();
      return a.width>0?{header:{x:a.x,y:a.y},oldRect:{x:b.x,y:b.y}}:null;
    })).jsonValue();
    await page.mouse.move(header.x+10,header.y+18);await page.mouse.down();
    await page.waitForTimeout(80);await page.mouse.move(header.x-70,header.y-62,{steps:6});
    await page.mouse.up();
    await page.waitForFunction(()=>window.ttsData().settings.viewerAnchor!==null);
    const movedRect=await page.locator('[x-omnitts-viewer]').boundingBox();
    assert.ok(movedRect.x<oldRect.x-60&&movedRect.y<oldRect.y-60,'header drag moves the actual host viewer');
    const anchor=await page.evaluate(()=>window.ttsData().settings.viewerAnchor);
    await page.waitForTimeout(450);
    await page.locator('[data-tts-control="continuous"]').click();
    await page.waitForFunction(()=>window.ttsData().settings.continuous);
    assert.deepEqual(await page.evaluate(()=>window.ttsData().settings.viewerAnchor),anchor,'header controls do not drag the viewer');
    // A drag may start on a header button or a little outside the header; a still press stays a click.
    await page.waitForTimeout(450);const panelBefore=await page.evaluate(()=>window.ttsData().settings.panel);
    const listButton=await page.locator('[data-tts-control="list"]').boundingBox();
    await page.mouse.move(listButton.x+listButton.width/2,listButton.y+listButton.height/2);await page.mouse.down();await page.waitForTimeout(80);await page.mouse.move(listButton.x-30,listButton.y+40,{steps:6});await page.mouse.up();
    await page.waitForFunction(a=>JSON.stringify(window.ttsData().settings.viewerAnchor)!==JSON.stringify(a),anchor);
    await page.waitForTimeout(450);assert.equal(await page.evaluate(()=>window.ttsData().settings.panel),panelBefore,'dragging from a button does not also press it');
    const head=await page.locator('[data-tts-header]').boundingBox(),moved2=await page.evaluate(()=>window.ttsData().settings.viewerAnchor);
    await page.mouse.move(head.x+head.width/2,head.y-8);await page.mouse.down();await page.waitForTimeout(80);await page.mouse.move(head.x+head.width/2-40,head.y+30,{steps:6});await page.mouse.up();
    await page.waitForFunction(a=>JSON.stringify(window.ttsData().settings.viewerAnchor)!==JSON.stringify(a),moved2);
    // ◴ 캐시 작업 gave its place to 👨‍👩‍👧‍👦 (TTS 캐릭터, this message's people searched); what it showed sits under 배속·볼륨.
    assert.equal(await page.locator('[x-omnitts-viewer] [data-tts-control="cache"]').count(),0);
    await page.waitForTimeout(450);await page.locator('[data-tts-control="audio"]').click();
    await page.waitForFunction(()=>/생성 \d+\/\d+ · 대기 \d+ · 캐시 \d+개 · [\d.]+ MB/.test(document.querySelector('[x-omnitts-viewer]').textContent));
    await page.evaluate(()=>{window.__OMNI_OPEN_TTS__=()=>{window.ttsOpened={page:window.soundPage(),focus:window.soundFocus()};};});
    await page.waitForTimeout(450);await page.locator('[data-tts-control="people"]').click();
    await page.waitForFunction(()=>!!window.ttsOpened);
    assert.deepEqual(await page.evaluate(()=>window.ttsOpened),{page:'people',focus:{panel:'tts-characters',search:'하린'}});
    await page.waitForTimeout(450);await page.locator('[data-tts-control="audio"]').click();
    await page.waitForFunction(()=>window.ttsData().settings.panel==='');
    await page.waitForTimeout(450);await page.locator('[data-tts-control="minimize"]').click();
    await page.waitForFunction(()=>window.ttsData().settings.minimized);
    assert.equal(await page.locator('[x-omnitts-viewer] button').count(),1);
    await page.locator('[data-tts-control="minimize"]').click();
    await page.waitForFunction(()=>!window.ttsData().settings.minimized);
    // BGM bar: the header ♪ opens it above the header, which stays where it was.
    await page.waitForTimeout(450);
    const headBefore=await page.locator('[data-tts-header]').boundingBox();
    await page.locator('[data-tts-control="bgm"]').click();
    await page.waitForFunction(()=>window.soundData().settings.viewerBgm&&document.querySelector('[data-tts-bgm]'));
    const bar=await page.locator('[data-tts-bgm]').boundingBox(),headOpen=await page.locator('[data-tts-header]').boundingBox();
    assert.ok(Math.abs(headOpen.y-headBefore.y)<=2,'opening the BGM bar keeps the header in place');
    assert.ok(Math.abs(bar.y+bar.height-headOpen.y)<=2,'the bar sits right above the header');
    // BGM on/off is a setting: the bar has no ON button, and play takes its place at the right end.
    assert.equal(await page.locator('[data-tts-control="bgm-power"]').count(),0);
    const rowButtons=await page.locator('[data-tts-control="bgm-pick"]').evaluate(n=>[...n.parentElement.querySelectorAll('[data-tts-control]')].map(b=>b.dataset.ttsControl));
    assert.deepEqual(rowButtons,['bgm-play','bgm-pick','bgm-guess','bgm-follow'],'play, track, ⚡, then the follow-reading toggle');
    // 「자동」 is the settings page's 「TTS 읽는 위치의 BGM 자동 전환」.
    const follow=await page.evaluate(()=>window.soundData().settings.listBgm);
    await page.locator('[data-tts-control="bgm-follow"]').click();
    await page.waitForFunction(was=>window.soundData().settings.listBgm===!was,follow);
    await page.locator('[data-tts-control="bgm-follow"]').click();
    await page.waitForFunction(was=>window.soundData().settings.listBgm===was,follow);
    // Two levels, a row each (two to a row they were too small for a finger): BGM, and BGM while TTS speaks; a tap sets each.
    const slider=async id=>{const box=await page.locator(`[data-tts-control="${id}"]`).boundingBox();await page.mouse.click(box.x+box.width*0.75,box.y+box.height/2);};
    const [volume,duck]=await Promise.all(['bgm-volume','bgm-duck'].map(id=>page.locator(`[data-tts-control="${id}"]`).boundingBox()));
    assert.ok(duck.y>=volume.y+volume.height-1,'each level has its own row');
    assert.ok(volume.height>=24&&duck.height>=24,'each level is tall enough to tap');
    await slider('bgm-volume');await page.waitForFunction(()=>Math.abs(window.soundData().settings.bgmVolume-0.75)<0.06);
    await slider('bgm-duck');await page.waitForFunction(()=>Math.abs(window.soundData().settings.duck-0.75)<0.06);
    // A level follows a drag: pressed at a quarter, let go near the end, it ends near the end.
    {const box=await page.locator('[data-tts-control="bgm-volume"]').boundingBox(),y=box.y+box.height/2;
      await page.mouse.move(box.x+box.width*0.25,y);await page.mouse.down();
      await page.waitForFunction(()=>Math.abs(window.soundData().settings.bgmVolume-0.25)<0.06);
      await page.mouse.move(box.x+box.width*0.9,y,{steps:6});await page.mouse.up();
      await page.waitForFunction(()=>Math.abs(window.soundData().settings.bgmVolume-0.9)<0.06);
      await slider('bgm-volume');await page.waitForFunction(()=>Math.abs(window.soundData().settings.bgmVolume-0.75)<0.06);}
    assert.match(await page.locator('[data-tts-bgm]').textContent(),/BGM 7\d%[\s\S]*TTS 중 7\d%/,'the bar shows the levels it set');
    // While a track is fetched, play spins.
    await page.evaluate(()=>{window.omniSound.bgmLoading='x';window.omniSound.player.onChange();});
    await page.waitForFunction(()=>document.querySelector('[data-tts-control="bgm-play"] span[style*="omnitts-spin"]'));
    await page.evaluate(()=>{window.omniSound.bgmLoading='';window.omniSound.player.onChange();});
    await page.waitForFunction(()=>!document.querySelector('[data-tts-control="bgm-play"] span'));
    // On/off is the settings page's: set it there, then the bar repaints once before the next press.
    await page.evaluate(()=>window.updateSoundSettings({bgmEnabled:true}));
    await page.waitForFunction(()=>window.soundData().settings.bgmEnabled);await page.waitForTimeout(300);
    await page.evaluate(()=>{window.toggledBgm=0;window.omniSound.toggleBgm=async()=>{window.toggledBgm++;};});
    await page.locator('[data-tts-control="bgm-play"]').click();
    await page.waitForFunction(()=>window.toggledBgm===1);
    // The track name opens the BGM list by folder; a pick plays it and closes the list.
    await page.evaluate(()=>{const d=window.soundData();d.folders.bgm=['일상'];d.bgm.push({key:'cafe',kind:'bgm',name:'카페',tags:['calm','cafe'],folder:'일상',source:'url',url:'https://snd.test/cafe.mp3'},{key:'rain',kind:'bgm',name:'빗소리',tags:['rain'],folder:'',source:'url',url:'https://snd.test/rain.mp3'});
      window.omniSound.play=async item=>{window.pickedBgm=item.key;};});
    await page.locator('[data-tts-control="bgm-pick"]').click();
    await page.waitForFunction(()=>document.querySelectorAll('[data-tts-control^="bgm-item-"]').length===2);
    assert.match(await page.locator('[x-omnitts-viewer]').textContent(),/일상[\s\S]*카페[\s\S]*미분류[\s\S]*빗소리/,'by folder, then the unfiled ones');
    assert.equal(Math.abs((await page.locator('[data-tts-header]').boundingBox()).y-headOpen.y)<=2,true,'the list opens below the player, never moving it');
    await page.locator('[data-tts-control="bgm-item-1"]').click();
    await page.waitForFunction(()=>window.pickedBgm==='rain'&&!document.querySelector('[data-tts-control^="bgm-item-"]'));
    // The seek bar on top of the BGM bar moves the music like the voice bar.
    await page.evaluate(()=>{const p=window.omniSound.player;Object.defineProperty(p,'bgmProgress',{configurable:true,get:()=>({current:30,duration:120})});p.seekBgm=s=>{window.seekedBgm=s;};});
    const seekBar=await page.locator('[data-tts-control="bgm-seek"]').boundingBox();
    assert.ok(seekBar.y<(await page.locator('[data-tts-control="bgm-play"]').boundingBox()).y,'the time and seek bar sit on top');
    await page.mouse.click(seekBar.x+seekBar.width/2,seekBar.y+seekBar.height/2);
    await page.waitForFunction(()=>Math.abs((window.seekedBgm??-1)-60)<3);
    await page.evaluate(()=>{delete window.omniSound.player.bgmProgress;});
    // ⚡ beside ON hands the reply's text to the BGM picker; a failure shows in the toast.
    await page.evaluate(()=>{window.omniSound.guessBgm=async text=>{window.guessed=text;await new Promise(r=>setTimeout(r,150));return window.soundData().bgm[0];};});
    await page.locator('[data-tts-control="bgm-guess"]').click();
    await page.waitForFunction(()=>document.querySelector('[data-tts-control="bgm-guess"]')?.textContent==='…','⚡ shows that it is choosing');
    await page.waitForFunction(()=>window.guessed!==undefined&&document.querySelector('[data-tts-control="bgm-guess"]')?.textContent==='⚡');
    assert.ok(await page.evaluate(()=>window.messages.some(m=>m.data===window.guessed)),'the text of a reply in this chat');
    await page.evaluate(()=>{window.omniSound.guessBgm=async()=>{throw new Error('메시지에 맞는 곡을 고르지 못했습니다.');};});
    await page.locator('[data-tts-control="bgm-guess"]').click();
    await page.waitForFunction(()=>/고르지 못했습니다/.test(document.querySelector('[x-omni-toasts] [data-omni-toast="tts"]')?.textContent||''));
    // Dragging with the bar open stores the header's top, so the viewer does not creep upward.
    await page.waitForTimeout(450);
    const grab=await page.locator('[data-tts-header]').boundingBox(),anchorBefore=await page.evaluate(()=>window.ttsData().settings.viewerAnchor);
    await page.mouse.move(grab.x+grab.width/2,grab.y+grab.height/2);await page.mouse.down();await page.waitForTimeout(80);await page.mouse.move(grab.x+grab.width/2-20,grab.y+grab.height/2+40,{steps:6});await page.mouse.up();
    await page.waitForFunction(a=>JSON.stringify(window.ttsData().settings.viewerAnchor)!==JSON.stringify(a),anchorBefore);
    await page.waitForTimeout(150);
    const dropped=await page.locator('[data-tts-header]').boundingBox(),stored=await page.evaluate(()=>window.ttsData().settings.viewerAnchor);
    assert.ok(Math.abs(dropped.y-(grab.y+40))<=4,'the header lands where it was dropped');
    assert.ok(Math.abs(stored.top-dropped.y)<=3,'the stored anchor is the header top, not the bar top');
    await page.waitForTimeout(450);
    await page.locator('[data-tts-control="bgm"]').click();
    await page.waitForFunction(()=>!window.soundData().settings.viewerBgm&&!document.querySelector('[data-tts-bgm]'));
    assert.ok(Math.abs((await page.locator('[data-tts-header]').boundingBox()).y-dropped.y)<=2,'closing the bar keeps the header too');
    const moduleWrites=await page.evaluate(()=>window.moduleWrites);
    await page.evaluate(async tail=>{
      await window.updateTtsSettings({prefetch:0,narration:false,narrationVoice:window.ttsData().voices[0].key});
      const m={role:'char',chatId:'narration',data:'햇빛이 도서관을 비추었다.'};window.messages.push(m);
      const parent=document.createElement('div');parent.innerHTML=DOMPurify.sanitize(`<div class="risu-chat" data-chat-index="8"><p><em>햇빛이</em> 도서관을 비추었다.${tail}</p></div>`);
      document.querySelector('.default-chat-screen').append(parent);window.narrationNode=parent.querySelector('[data-omnitts-kind]');
    },tail('narration'));
    const narrationButton=page.locator('[data-chat-index="8"] [data-omnitts-kind="narration"]');
    const shown=()=>window.narrationNode.getAttribute('x-omnitts-bound')&&getComputedStyle(window.narrationNode).display!=='none';
    await page.waitForFunction(()=>window.narrationNode.getAttribute('x-omnitts-bound')&&getComputedStyle(window.narrationNode).display==='none');
    const narrationRules=()=>[...document.querySelectorAll('body > style')].filter(n=>n.textContent.includes('data-omnitts-kind="narration"')).length;
    assert.equal(await page.evaluate(narrationRules),1,'OFF is one plugin <style> outside the chat');
    assert.equal(await page.evaluate(()=>document.body.hasAttribute('x-omnitts-narration')),false,'not a module rule or a page attribute');
    assert.equal(await page.evaluate(()=>window.narrationNode.style.display),'','the control itself is left alone');
    assert.equal(await narrationButton.count(),1,'OFF retains the module button in DOM on its first scan');
    assert.equal(await page.evaluate(tail=>{
      // A streamed chunk redraws the line: the new button must be hidden before any scan can run.
      const p=document.createElement('p');p.innerHTML=DOMPurify.sanitize(`다음 줄.${tail}`);document.querySelector('[data-chat-index="8"]').append(p);
      const display=getComputedStyle(p.querySelector('[data-omnitts-kind]')).display;p.remove();return display;
    },tail('narration')),'none','a redrawn narration button never flashes');
    await page.evaluate(()=>window.updateTtsSettings({narration:true}));
    await page.waitForFunction(shown);
    assert.equal(await page.evaluate(narrationRules),0,'ON removes the rule');
    assert.equal(await narrationButton.evaluate(n=>n===window.narrationNode),true,'ON restores the same button without rerendering chat');
    await narrationButton.click();await page.waitForFunction(()=>window.omniTts.player.status==='loading');
    await page.evaluate(()=>window.updateTtsSettings({narration:false}));
    await page.waitForFunction(()=>getComputedStyle(window.narrationNode).display==='none'&&window.omniTts.player.status==='idle');
    const playedBefore=await page.evaluate(()=>window.played.length);
    await page.evaluate(()=>window.pending.splice(0).forEach(resolve=>resolve()));
    await page.waitForFunction(()=>window.omniTts.queue.status.active===0);
    assert.equal(await page.evaluate(()=>window.played.length),playedBefore,'OFF cancels narration waiting for Fish bytes');
    await page.evaluate(async()=>{await window.updateTtsSettings({narration:true});await window.updateTtsSettings({narration:false});await window.updateTtsSettings({narration:true});});
    await page.waitForFunction(shown);
    await narrationButton.click();await page.waitForFunction(()=>window.omniTts.player.status==='playing');
    await page.evaluate(()=>{window.scrolled=[];});await page.locator('[data-tts-control="locate"]').click();
    await page.waitForFunction(()=>window.scrolled.includes('narration'),undefined,{timeout:3000});
    assert.ok(await page.evaluate(()=>window.scrolled.includes('narration')),'⌖ also scrolls the chat to the line being read');
    assert.deepEqual(await page.evaluate(()=>[document.scrollingElement.scrollTop,document.scrollingElement.scrollLeft]),[0,0],'centering never leaves the whole page pushed');
    await page.waitForFunction(()=>window.narrationNode.getAttribute('x-omnitts-state')==='playing');
    assert.deepEqual(await page.evaluate(()=>{const s=getComputedStyle(window.narrationNode);return [s.backgroundColor,s.animationName];}),['rgb(37, 99, 235)','none'],'the line being read is lit, and still');
    await page.locator('[data-tts-control="narration"]').click();
    await page.waitForFunction(()=>getComputedStyle(window.narrationNode).display==='none'&&window.omniTts.player.status==='idle');
    await page.waitForFunction(()=>window.narrationNode.getAttribute('x-omnitts-state')==='');
    assert.equal(await page.locator('[data-omnitts-kind="dialogue"]').first().isVisible(),true,'dialogue controls stay visible');
    await page.evaluate(()=>window.updateTtsSettings({narration:true}));
    await page.waitForFunction(shown);
    assert.equal(await page.evaluate(()=>window.moduleWrites),moduleWrites,'narration toggles never write or reinstall the module');
    // Lines inside a folded <details> are off screen: not listed, not read on.
    await page.evaluate(async tail=>{
      const lines=['펼쳐진 첫 줄입니다.','접힌 둘째 줄입니다.','접힌 셋째 줄입니다.','펼쳐진 넷째 줄입니다.'];
      window.messages.push({role:'char',chatId:'folded',data:lines.join('\n')});
      const parent=document.createElement('div');
      parent.innerHTML=DOMPurify.sanitize(`<div class="risu-chat" data-chat-index="${window.messages.length-1}"><p>${lines[0]}${tail}</p><details><summary>접힘</summary><p>${lines[1]}${tail}</p><p>${lines[2]}${tail}</p></details><p>${lines[3]}${tail}</p></div>`);
      document.querySelector('.default-chat-screen').append(parent);
    },tail('narration'));
    const folded=page.locator('[data-chat-index="9"] [data-omnitts-kind]');
    await page.waitForFunction(()=>[...document.querySelectorAll('[data-chat-index="9"] [data-omnitts-kind]')].every(n=>n.getAttribute('x-omnitts-bound')));
    await folded.first().click();
    await page.waitForFunction(()=>window.omniTts.current?.segment.text==='펼쳐진 첫 줄입니다.');
    assert.deepEqual(await page.evaluate(()=>window.omniTts.list.map(r=>r.segment.text)),['펼쳐진 첫 줄입니다.','펼쳐진 넷째 줄입니다.'],'folded lines stay out of the list and continuous reading');
    await page.evaluate(()=>window.omniTts.stop());
    await page.locator('[data-chat-index="9"] summary').click();
    await page.waitForTimeout(700);
    await folded.first().click();
    await page.waitForFunction(()=>window.omniTts.list.length===4,undefined,{timeout:4000});
    // No chat scan competes with a viewer drag; the change is picked up on drop.
    await page.waitForTimeout(600);
    await page.evaluate(()=>{window.__OMNI_VIEWER_DRAGGING__=true;window.outerReads=0;const p=document.createElement('p');p.textContent='드래그 중 추가';document.querySelector('[data-chat-index="9"]').append(p);});
    await page.waitForTimeout(700);
    assert.equal(await page.evaluate(()=>window.outerReads),0,'chat changes during a drag wait');
    await page.evaluate(()=>{window.__OMNI_VIEWER_DRAGGING__=false;});
    await page.waitForFunction(()=>window.outerReads>0,undefined,{timeout:3000});
    assert.equal(await page.evaluate(()=>window.outerReads),1,'changing one message reads only that message on drop');
    // Nor with a scroll hold putting the view back; it is read once the hold ends.
    await page.waitForTimeout(600);
    await page.evaluate(()=>{window.scrollHeld=true;window.__OMNI_SCROLL_BUSY__=()=>window.scrollHeld;window.outerReads=0;const p=document.createElement('p');p.textContent='스크롤 붙잡는 중 추가';document.querySelector('[data-chat-index="9"]').append(p);});
    await page.waitForTimeout(700);
    assert.equal(await page.evaluate(()=>window.outerReads),0,'chat changes during a scroll hold wait');
    await page.evaluate(()=>{window.scrollHeld=false;});
    await page.waitForFunction(()=>window.outerReads>0,undefined,{timeout:3000});
    assert.equal(await page.evaluate(()=>window.outerReads),1,'changes during a hold are limited to their message');
    // A tap on the chat asks for no scan (a fold is heard by the watcher); scrolling is ignored even after it stops.
    await page.waitForTimeout(600);
    await page.evaluate(()=>{window.outerReads=0;});
    await page.mouse.click(3,3);
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(()=>window.outerReads),0,'a tap asks for no chat scan');
    await page.evaluate(async()=>{window.outerReads=0;for(let i=0;i<12;i++){document.dispatchEvent(new Event('scroll'));await new Promise(r=>setTimeout(r,100));}window.readsWhileScrolling=window.outerReads;});
    assert.equal(await page.evaluate(()=>window.readsWhileScrolling),0,'no chat scan while the chat scrolls');
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(()=>window.outerReads),0,'no delayed scan when scrolling stops');
    // The TTS window moved, its volume and speed changed: no line changes, so the chat is not read again.
    await page.waitForTimeout(600);
    await page.evaluate(async()=>{window.outerReads=0;await window.updateTtsSettings({viewerAnchor:{right:40,top:120}});await window.updateTtsSettings({volume:.5});await window.updateTtsSettings({rate:1.1});});
    await page.waitForTimeout(700);
    assert.equal(await page.evaluate(()=>window.outerReads),0,'window-only settings read no chat');
    await page.evaluate(()=>window.updateTtsSettings({skipChars:(window.ttsData().settings.skipChars||0)+1}));
    await page.waitForFunction(()=>window.outerReads>0,undefined,{timeout:3000});
    // The floating viewer's deck is up: the sound side paints into the deck's card and mini bar, its own window put away.
    await page.evaluate(async()=>{window.bgmWas=window.soundData().settings.bgmEnabled;await window.updateSoundSettings({bgmEnabled:false});});
    assert.deepEqual(await page.evaluate(()=>window.soundDeck.state()),{voice:true,music:false,cards:false},'대사 is a deck button while TTS is on; 음악 only while BGM is');
    await page.evaluate(async()=>{
      const doc=await window.risuai.getRootDocument(),card=await doc.createElement('div'),mini=await doc.createElement('div');
      card.node.id='deck-card';mini.node.id='deck-mini';mini.node.style.display='flex';document.body.append(card.node,mini.node);
      window.deckAsked=[];window.deckResized=0;
      window.soundDeck.dock({card,mini,toggle:kind=>window.deckAsked.push(kind),resized:()=>window.deckResized++});
    });
    await page.waitForFunction(()=>document.querySelector('[x-omnitts-viewer]').style.display==='none');
    assert.equal(await page.locator('#deck-card [data-tts-control]').count(),0,'no card is open: nothing is painted into the deck');
    await page.waitForFunction(()=>!!document.querySelector('#deck-mini [data-tts-control="mini-play"]'));
    const mini=page.locator('#deck-mini');
    assert.deepEqual(await mini.locator('button').evaluateAll(nodes=>nodes.map(n=>n.dataset.ttsControl)),['mini-play']);
    await mini.click();
    assert.deepEqual(await page.evaluate(()=>window.deckAsked),[],'the mini line only moves the viewer');
    await page.evaluate(()=>window.soundDeck.open('voice'));
    await page.waitForFunction(()=>!!document.querySelector('#deck-card [data-tts-control="play"]'));
    assert.equal(await page.locator('#deck-card [data-tts-control="minimize"],#deck-card [data-tts-control="bgm"]').count(),0,'docked, − and the BGM switch belong to the deck');
    assert.equal(await page.locator('#deck-card').evaluate(n=>n.style.position),'','the card has no frame of its own');
    assert.ok(await page.evaluate(()=>window.deckResized)>0,'the deck is told the card changed size');
    assert.equal(await page.locator('[x-omnitts-viewer]').isVisible(),false,'one window: its own is put away while docked');
    await mini.click();
    assert.deepEqual(await page.evaluate(()=>window.deckAsked),[],'the mini line does not close the voice panel either');
    await page.evaluate(()=>window.updateSoundSettings({bgmEnabled:true}));
    assert.deepEqual(await page.evaluate(()=>window.soundDeck.state()),{voice:true,music:true,cards:false});
    await page.evaluate(()=>window.soundDeck.open('music'));
    await page.waitForFunction(()=>!!document.querySelector('#deck-card [data-tts-bgm]')&&!document.querySelector('#deck-card [data-tts-control="play"]'));
    // The deck goes (플로팅 뷰어 off): the sound side has its own window again.
    await page.evaluate(()=>{window.soundDeck.dock(null);document.querySelector('#deck-card').remove();document.querySelector('#deck-mini').remove();});
    await page.waitForFunction(()=>document.querySelector('[x-omnitts-viewer]').style.display!=='none'&&!!document.querySelector('[x-omnitts-viewer] [data-tts-control="minimize"]'));
    await page.evaluate(()=>window.updateSoundSettings({bgmEnabled:window.bgmWas}));
    // A dialogue can be used for a portrait with voice playback completely off.
    const missing=await page.evaluate(async()=>{
      const data=await window.loadFolderData();
      const hints=['rosterStore','noteStore','pictureStore','spriteStore'].map(k=>window.popupStorageHint({...data,[k]:undefined}));
      await window.updateEmotionSettings({popup:true,autoGenerate:false});
      await window.updateTtsSettings({enabled:false});
      window.__OMNI_UI2_OPEN__=args=>{window.openedSheet=args;};
      return [window.popupEnabled(),...hints];
    });
    assert.equal(missing[0],true);
    for (const [i,label] of ['캐릭터·목소리','노트','채팅 그림','감정·배경 그림'].entries()) assert.ok(missing[i+1].includes(label));
    const countBefore=await page.evaluate(()=>window.requests.length);
    await page.locator('[data-chat-index="0"] [data-omnitts-kind="dialogue"]').click();
    const portrait=page.locator('[x-omni-emotion] > div');
    await portrait.locator('[data-omni-sil="female"]').waitFor();
    assert.match(await portrait.textContent(),/외형 생성/);
    assert.equal(await page.evaluate(()=>window.requests.length),countBefore);
    const rect=await portrait.boundingBox();
    const background=value=>page.waitForFunction(v=>getComputedStyle(document.querySelector('[x-omni-emotion] > div')).backgroundColor===v,value,{timeout:1500});
    await background('rgba(0, 0, 0, 0.35)');
    const controls=portrait.locator('[data-portrait-controls]');
    const opacity=value=>page.waitForFunction(v=>{
      const el=document.querySelector('[data-portrait-controls]');
      return el && getComputedStyle(el).opacity===v;
    },value,{timeout:5000});
    await opacity('0');
    await background('rgba(0, 0, 0, 0)');
    assert.equal(await portrait.locator('[data-omni-sil]').isVisible(),true);
    const previousControls=await controls.elementHandle();
    await page.locator('[data-chat-index="1"] [data-omnitts-kind="dialogue"]').click();
    await page.waitForFunction(el=>!el.isConnected,previousControls);
    assert.equal(await controls.evaluate(el=>getComputedStyle(el).opacity),'0');
    // A touch where the hidden close button sits just reveals the controls.
    await page.evaluate(({x,y,width})=>{
      for (const type of ['pointerdown','pointerup']) document.dispatchEvent(new PointerEvent(type,{clientX:x+width-15,clientY:y+15,pointerType:'touch'}));
    },rect);
    await opacity('1');
    await opacity('0');
    const checkCursor=async(x,y,cursor)=>{
      await page.mouse.move(rect.x+x,rect.y+y);
      await page.waitForFunction(expected=>getComputedStyle(document.querySelector('[x-omni-emotion] > div')).cursor===expected,cursor,{timeout:1800});
    };
    await checkCursor(90,100,'grab');
    await checkCursor(10,10,'nwse-resize');
    await checkCursor(28,rect.height-44,'pointer');
    await checkCursor(rect.width-16,16,'pointer');
    await checkCursor(rect.width-10,rect.height-10,'nwse-resize');
    await opacity('1');
    await page.mouse.move(rect.x+rect.width-10,rect.y+rect.height-10);
    await page.mouse.down();await page.mouse.move(rect.x+rect.width-50,rect.y+rect.height-60);await page.mouse.up();
    await page.waitForFunction(w=>document.querySelector('[x-omni-emotion] > div').offsetWidth<w,rect.width);
    const small=await portrait.boundingBox();
    assert.equal(await portrait.locator('[data-portrait-character]').count(),1);
    assert.doesNotMatch(await portrait.textContent(),/노트 ›/);
    for (const offset of [44,26]) {
      await page.evaluate(()=>{window.openedSheet=null;});
      await page.mouse.click(small.x+28,small.y+small.height-offset);
      await page.waitForFunction(()=>window.openedSheet?.sheet==='note');
      assert.deepEqual(await page.evaluate(async()=>{
        const s=window.openedSheet;
        return [s.place,s.tab,await s.people(),s.person,s.face,s.costume];
      }),['notes',1,['하린'],'하린','happy',0]);
    }
    await page.mouse.move(small.x+110,small.y+120);
    await page.mouse.down();await page.mouse.move(small.x+40,small.y+70);await page.mouse.up();
    const placed=await portrait.boundingBox();
    assert.equal(placed.x,small.x-70);
    const original=await portrait.elementHandle();
    for (const flag of ['uiOpen','_nxHostInspectOpen','_viewerHiddenForModal','_viewerHiddenForRisuSettings']) {
      const cover=on=>page.evaluate(([flag,on])=>{
        window.hostScreenState[flag]=on;
        window.__OMNI_HOST_SCREEN_CHANGED__();
      },[flag,on]);
      await cover(true);
      await portrait.waitFor({state:'hidden'});
      assert.ok(await original.evaluate(el=>el.isConnected),'a temporary screen must retain the portrait');
      await cover(false);
      await portrait.waitFor({state:'visible'});
      assert.deepEqual(await portrait.boundingBox(),placed);
      assert.match(await portrait.textContent(),/하린/);
    }
    await page.evaluate(()=>window.updateEmotionSettings({popup:false}));
    await portrait.waitFor({state:'detached'});
    await page.evaluate(()=>window.updateEmotionSettings({popup:true}));
    await page.locator('[data-chat-index="0"] [data-omnitts-kind="dialogue"]').click();
    await portrait.waitFor({state:'visible'});
    assert.deepEqual(await portrait.boundingBox(),placed,'reopening restores the moved and resized portrait');
    await page.evaluate(()=>window.updateEmotionSettings({popup:false}));
    await portrait.waitFor({state:'detached'});
    await page.evaluate(()=>{document.querySelector('.default-chat-screen').remove();});
    await page.waitForFunction(()=>document.querySelector('[x-omnitts-viewer]').style.display==='none');
    await page.evaluate(()=>window.updateTtsSettings({enabled:false}));await page.waitForFunction(()=>document.querySelector('[x-omnitts-viewer]').style.display==='none',undefined,{timeout:12000});
    await page.evaluate(()=>window.unload());
    assert.equal(await page.locator('[x-omnitts-viewer]').count(),0,'unload removes the viewer and its document listeners');
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}
