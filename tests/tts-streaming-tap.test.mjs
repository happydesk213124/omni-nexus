import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

/**
 * A reply streaming in is drawn again with every chunk, each button a new node. A tap on one scanned the whole chat
 * (every message read, every button asked) before it played, and the mark on the line being read went with its node
 * at the next chunk. The buttons carry the number Risu counts for them: a tap reads its own message alone, and the
 * line read is lit by one rule outside the chat that names it by message and number.
 */
for (const mode of ['element','legacy','surface']) test(mode+' SafeDOM: a streaming click reads only its reply and keeps the playing line lit across redraws', { timeout: 90000 }, async () => {
  const direct=mode!=='legacy';
  const built = await build({ stdin: { contents: `import {installHostInput} from './src/services/host-input';window.installHostInput=installHostInput;import {installTtsHost} from './src/tts-ui/host-chat';import {omniTts} from './src/services/tts-runtime';import {loadTtsData,ttsData,updateTtsSettings} from './src/storage/tts-store';import {noteStreamText} from './src/services/tts-context';import {TTS_MODULE_CSS} from './src/domain/tts/module';Object.assign(window,{installTtsHost,omniTts,loadTtsData,ttsData,updateTtsSettings,noteStreamText,TTS_MODULE_CSS});`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'iife' });
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const page = await browser.newPage(), errors = [];
    page.setDefaultTimeout(12000); page.on('pageerror', e => errors.push(e.message));
    await page.route('https://tts.test/', r => r.fulfill({ contentType: 'text/html', body: '<body></body>' })); await page.goto('https://tts.test/');
    await page.addScriptTag({ content: readFileSync('node_modules/dompurify/dist/purify.min.js', 'utf8') });
    const blockedSource = readFileSync('tools/vendor-patches/float-viewer.js', 'utf8').match(/globalThis\.__OMNI_TTS_HOST_BLOCKED__ = (.*);/)[1];
    await page.evaluate(([blockedSource,direct]) => {
      window.hostScreenState = {}; window.__OMNI_TTS_HOST_BLOCKED__ = new Function('t', 'return ' + blockedSource)(window.hostScreenState);
      const saved = new Map([['omnisound.data', '{}']]), local = new Map(), hostUUID = crypto.randomUUID.bind(crypto);
      window.outerReads = 0; window.attributeWrites = 0; window.asks = 0; window.contents = 0; window.lineClicks=0;
      class Safe {
        constructor(node){this.node=node;this.listeners=new Map();}
        ask(){if(this.node.nodeType===1&&this.node.matches('[data-omnitts-kind]'))window.asks++;}
        async querySelector(s){const n=this.node.querySelector(s);return n?new Safe(n):null;}
        async querySelectorAll(s){return [...this.node.querySelectorAll(s)].map(n=>new Safe(n));}
        async getParent(){return this.node.parentElement?new Safe(this.node.parentElement):null;}
        async matches(s){this.ask();return this.node.nodeType===1&&this.node.matches(s);}
        async getAttribute(k){if(!k.startsWith('x-'))throw Error('Forbidden attribute read '+k);this.ask();return this.node.getAttribute(k);}
        async setAttribute(k,v){if(!k.startsWith('x-'))throw Error('Forbidden attribute write '+k);window.attributeWrites++;this.node.setAttribute(k,v);}
        async setTextContent(v){this.node.textContent=v;}
        async getOuterHTML(){window.outerReads++;return this.node.outerHTML;}
        async setInnerHTML(v){this.node.innerHTML=DOMPurify.sanitize(v);}
        async setStyle(k,v){this.node.style[k]=v;}
        async setStyleAttribute(v){this.node.style.cssText=v;}
        async appendChild(child){this.node.append(child.node);}
        async remove(){this.node.remove();}
        async scrollIntoView(o){this.node.scrollIntoView(o);}
        async clientHeight(){return this.node.clientHeight;}
        async clientWidth(){return this.node.clientWidth;}
        async getBoundingClientRect(){this.ask();return this.node.getBoundingClientRect().toJSON();}
        async addEventListener(type,fn,options){if(!['click','pointerenter','pointerleave','pointerover','pointerdown','pointermove','pointerup','pointercancel','mouseover','keydown','scroll'].includes(type))throw Error('Unsupported host event '+type);const id=hostUUID();const cb=e=>fn({clientX:e.clientX,clientY:e.clientY,button:e.button,buttons:e.buttons,key:e.key});this.listeners.set(id,[type,cb,options]);if(type==='click'&&this.node.closest('#live')&&this.node.matches('[data-omnitts-kind]'))window.lineClicks++;
          (direct?this.node:document).addEventListener(type,cb,options);return id;}
        async removeEventListener(type,id){const x=this.listeners.get(id);if(x){(direct?this.node:document).removeEventListener(type,x[1],x[2]);this.listeners.delete(id);}}
        async createElement(tag){if(!['div','button','style'].includes(tag))throw Error('Unsupported host element '+tag);return new Safe(document.createElement(tag));}
      }
      window.calls = [];
      // Twelve older replies on screen, each with a line of its own, and the reply being written.
      window.chat = { id: 'chat', isStreaming: true, message: [...Array.from({ length: 24 }, (_, i) => ({ role: i % 2 ? 'char' : 'user', chatId: 'old' + i, data: '옛 이야기 ' + i + ' 줄이다.' })), { role: 'char', chatId: 'm0', data: '' }] };
      window.last = () => window.chat.message[window.chat.message.length - 1];
      // As the module's rules draw a control, the number Risu counts in it: each kind on its own count.
      const tail = (kind, n) => `<button data-omnitts-kind="${kind}" title="재생" data-omni-n="${kind[0]}${n}"></button>`;
      const draw = (text, extra = '') => { const count = { dialogue: 0, narration: 0 }; return text.split('\n').filter(Boolean).map(line => { const kind = line.includes('"') ? 'dialogue' : 'narration'; return '<p>' + DOMPurify.sanitize(line) + tail(kind, ++count[kind]) + '</p>'; }).join('') + (extra ? '<p>' + extra + tail('narration', ++count.narration) + '</p>' : ''); };
      // What the module draws for the reply as it stands: a control after every line, the unfinished one too. `panel`:
      // a line another module drew, which no line of the reply answers for.
      window.write = text => {
        window.last().data = text;
        document.querySelector('#live').innerHTML = '<div class="risu-chat" data-chat-index="24">' + draw(text, window.panel || '') + '</div>';
      };
      document.body.innerHTML = '<div class="default-chat-screen"><div id="old">' + window.chat.message.slice(0, 24).map((m, i) => m.role === 'char' ? `<div class="risu-chat" data-chat-index="${i}">${draw(m.data)}</div>` : '').join('') + '</div><div id="live"></div></div>';
      const style = document.createElement('style'); document.head.append(style); window.moduleStyle = style;
      window.risuai = { pluginStorage: { getItem: async k => saved.get(k), setItem: async (k, v) => saved.set(k, v) }, getLocalPluginStorage: async () => ({ getItem: async k => local.get(k), setItem: async (k, v) => local.set(k, v), removeItem: async k => local.delete(k) }), getDatabase: async () => ({ modules: [], enabledModules: [] }), setDatabase: async () => {}, requestPluginPermission: async () => true, getRootDocument: async () => new Safe(document.documentElement), unwarpSafeArray: async a => { const result = []; for (let i = 0, n = await a.length(); i < n; i++) result.push(await a.at(i)); return result; },
        createMutationObserver: async fn => { const observer = new MutationObserver(rows => fn(rows.map(row => ({ getTarget: async () => new Safe(row.target) })))); return { observe: async (target, options) => {if(target.node.matches('.default-chat-screen')&&options.subtree)window.contents++;observer.observe(target.node, options);}, disconnect: async () => observer.disconnect() }; }, addRisuChatListener: async (mode, fn) => { if (mode === 'output') window.output = async arg => { await fn(arg); await window.__OMNI_CHAT_OUTPUT__?.settled(); }; }, getCurrentCharacterIndex: async () => 0, getCurrentChatIndex: async () => 0, removeRisuChatListener: async () => {}, onUnload: async () => {},
        getCharacter: async () => ({ chaId: 'c', chatPage: 0, chats: [window.chat] }),
        nativeFetch: async (url, options) => { const body = JSON.parse(options.body); window.calls.push({ url: String(url), text: body.text ?? body.input }); return { ok: true, arrayBuffer: async () => new Uint8Array(32).buffer }; } };
      window.Audio = class { src = ''; currentTime = 0; duration = 1; async play() {} pause() {} load() {} removeAttribute() {} };
      window.AudioContext = class { state = 'running'; destination = {}; async resume() {} createGain() { return { gain: { value: 1 }, connect() { return this; } }; } createMediaElementSource() { return { connect(node) { return node; } }; } };
    }, [blockedSource,direct]);
    await page.evaluate(() => { window.crypto.randomUUID = undefined; });
    await page.addScriptTag({ content: built.outputFiles[0].text });
    if(mode==='surface')await page.evaluate(()=>{
      const screen=document.querySelector('.default-chat-screen');
      screen.classList.add('flex-col-reverse');
      screen.style.cssText='height:340px;overflow:auto;display:flex;flex-direction:column-reverse';
    });
    if(direct)await page.evaluate(()=>window.installHostInput(false));
    await page.evaluate(async () => {
      window.moduleStyle.textContent = window.TTS_MODULE_CSS;
      await window.loadTtsData(); const d = window.ttsData(), v = d.voices[0];
      Object.assign(d.settings, { enabled: true, autoAssign: false, continuous: false, clickPlay: true, hoverPlay: false, prefetch: 0, narration: true, narrationVoice: v.key }); d.settings.translation.provider = 'off'; d.settings.fish.key = 'fish-key';
      const person = name => ({ id: name, scope: 'global', name, surname: '', givenName: name, surnameAliases: [], givenAliases: [], triggers: [name], tags: [], gender: 'female', voiceKey: v.key, fishId: v.fishId, fixed: false, gain: 0 });
      d.characters = [person('미야'), person('리나'), person('하나')];
      if (window.installHostInput && window.__OMNI_INPUT__) window.chat.isStreaming = false;
      await window.installTtsHost(); await window.omniTts.player.unlock();
    });
    const chunk = more => page.evaluate(more => { const text = window.last().data + more; window.chat.isStreaming=true; window.noteStreamText(text); window.write(text); }, more);
    const reads = () => page.evaluate(() => window.outerReads);
    const current = () => page.evaluate(() => window.omniTts.current?.segment.text || '');
    const lit = n => page.evaluate(n => { const node = document.querySelector(`#live [data-omni-n="${n}"]`); const style = getComputedStyle(node); return [style.backgroundColor, style.animationName, getComputedStyle(node, '::before').animationName, node.getAttribute('x-omnitts-state')]; }, n);

    if(mode==='surface'){
      await page.waitForTimeout(400);
      assert.equal(await page.evaluate(()=>window.contents),0,'no message observer');
      assert.equal(await reads(),0,'no startup reading list');
      await page.evaluate(()=>{const old=document.querySelector('#old');old.innerHTML=old.innerHTML;});
      await page.waitForTimeout(400);
      assert.equal(await reads(),0,'no scanning recycled replies');
      await chunk('미야: "첫 줄이야"\n리나는 고개를 끄덕였다.\n하나: "둘째 줄"\n');
      await page.waitForTimeout(400);
      assert.equal(await reads(),0,'no stream scan with prefetch off');
      await page.locator('#live [data-omni-n="d2"]').click();
      await page.waitForFunction(()=>window.omniTts.current?.segment.text?.includes('둘째 줄'));
      assert.ok(await reads()<=2,'only the button and its own message');
      await chunk('미야: "새 줄"\n');
      await page.locator('#live [data-omni-n="d3"]').click();
      await page.waitForFunction(()=>window.omniTts.current?.segment.text?.includes('새 줄'));
      assert.equal(await page.evaluate(()=>window.lineClicks),0);
      assert.deepEqual(errors,[]);
      return;
    }
    await page.waitForFunction(() => document.querySelectorAll('#old [x-omnitts-bound]').length === 12);
    await chunk('미야: "첫 줄이야"\n리나는 고개를 끄덕였다.\n하나: "둘째 줄"\n미야는 ');
    // Only the container is held during streaming, even if streaming began after loading the chat.
    await page.waitForTimeout(1600);
    assert.equal(await page.evaluate(() => document.querySelectorAll('#live [x-omnitts-bound]').length), 0, 'no node of the reply being written is marked as held');
    assert.equal(await page.evaluate(() => document.querySelectorAll('#old [x-omnitts-bound]').length), 12, 'the settled replies keep theirs');

    assert.equal(await page.evaluate(()=>window.contents),1,'one content observer for TTS and button bindings');
    assert.equal(await page.evaluate(()=>window.lineClicks),0,'streaming buttons share a single reply listener');
    // A line of the reply comes to its end: the reply's markup is read, once, and no button is asked anything, the
    // twelve settled messages' least of all (every scan, one a second, asked each of them three things).
    let asked = await page.evaluate(() => window.asks), read = await reads();
    await chunk('창가에 섰다.\n'); await page.waitForTimeout(900);
    assert.equal(await page.evaluate(() => window.asks) - asked, 0, 'no button was asked whether it is held, folded or where it is');
    assert.equal(await reads() - read, 1, 'the reply alone was read, not the thirteen messages');
    // Chunks that end no line read nothing at all.
    read = await reads();
    for (const more of ['하', '나', '는 ', '잠', '깐 ']) { await chunk(more); await page.waitForTimeout(120); }
    await page.waitForTimeout(700);
    assert.equal(await reads() - read, 0, 'a chunk in the middle of a line asks for no scan');
    assert.equal(await page.evaluate(() => window.asks) - asked, 0);
    await chunk('멈췄다.\n'); await page.waitForTimeout(600);

    // Drawn again, and tapped at once: no scan has seen these nodes.
    await chunk('웃');
    let before = await reads();
    await page.locator('#live [data-omni-n="d2"]').click();
    await page.waitForFunction(() => window.omniTts.current?.segment.text?.includes('둘째 줄'));
    let cost = await reads() - before;
    assert.ok(cost <= 2, `a tap read ${cost} tags: the button and its message, not the thirteen messages on screen`);
    await page.waitForFunction(() => [...document.querySelectorAll('body > style')].some(s => s.textContent.includes('.risu-chat[data-chat-index="24"] [data-omni-n="d2"]')));
    assert.deepEqual(await lit('d2'), ['rgb(113, 50, 245)', 'none', 'none', null], 'lit, still, with no mark on the node itself');

    // The next chunk draws every button of the reply again: the line read is lit from its first frame.
    await chunk('었다.\n리나: "셋째 줄"\n');
    assert.deepEqual(await lit('d2'), ['rgb(113, 50, 245)', 'none', 'none', null], 'a new node, lit all the same');
    assert.notEqual((await lit('d1'))[0], 'rgb(113, 50, 245)', 'no other line is');

    // A tap that focuses nothing (WebKit: every iPhone browser): the point is asked of the reply's buttons alone.
    await page.waitForTimeout(1600); await chunk('하나는 ');
    before = await reads();
    await page.evaluate(() => { document.activeElement?.blur?.(); const node = document.querySelector('#live [data-omni-n="n1"]'), box = node.getBoundingClientRect(); node.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 })); });
    await page.waitForFunction(() => window.omniTts.current?.segment.text?.includes('고개를 끄덕였다'));
    cost = await reads() - before;
    assert.ok(cost <= 2, `an unfocused tap read ${cost} tags, not the chat`);
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#live [data-omni-n="n1"]')).backgroundColor === 'rgb(37, 99, 235)');
    assert.equal(await current(), '리나는 고개를 끄덕였다.');

    // A tap anywhere else on the page while the reply streams reads nothing.
    await chunk('창밖을 ');
    before = await reads();
    await page.evaluate(() => document.querySelector('#old').dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 2, clientY: 2 })));
    await page.waitForTimeout(300);
    assert.equal(await reads() - before, 0, 'a tap on nothing of ours scans nothing');

    // A control with no line to read (a panel another module drew) is hidden by rule: gone on the node drawn next too.
    await page.evaluate(() => { window.panel = 'HP 10 / MP 3'; });
    await chunk('봤다.\n');
    await page.waitForFunction(() => {
      const node = [...document.querySelectorAll('#live [data-omnitts-kind="narration"]')].at(-1);
      return node && getComputedStyle(node).display === 'none';
    }, null, { timeout: 1600 });
    const panel = () => page.evaluate(() => { const node = [...document.querySelectorAll('#live [data-omnitts-kind="narration"]')].at(-1); return [getComputedStyle(node).display, node.style.display]; });
    assert.deepEqual(await panel(), ['none', ''], 'hidden, and not on the node');
    await chunk('미야: "넷째 줄"\n');
    assert.deepEqual(await panel(), ['none', ''], 'the node drawn next is hidden from its first frame');

    // The reply is saved: its buttons are held like any other reply's.
    await page.evaluate(async () => { window.chat.isStreaming = false; window.write(window.last().data + '하나: "끝 줄"'); await window.output({ char: { chaId: 'c' }, chat: { id: 'chat' }, messageIndex: 24 }); });
    await page.waitForFunction(() => document.querySelectorAll('#live [x-omnitts-bound]').length === document.querySelectorAll('#live [data-omnitts-kind]').length);
    await page.waitForFunction(() => [...document.querySelectorAll('#live [data-omnitts-kind="narration"]')].at(-1).style.display === 'none');
    if(direct){
      await page.waitForFunction(()=>document.querySelector('#live [data-omni-n="d1"][x-omnitts-click]'));
      assert.equal(await page.evaluate(()=>document.querySelector('#live').getAttribute('x-omnitts-stream')||''),'','the temporary click handler retires on save');
      // A one-chunk reply can be saved before the first scheduled streaming scan.
      await page.evaluate(async()=>{
        const data='미야: "짧은 답장"';
        window.panel='';window.chat.isStreaming=true;window.noteStreamText(data);window.write(data);
        await new Promise(resolve=>setTimeout(resolve,110));
        window.chat.isStreaming=false;
        await window.output({char:{chaId:'c'},chat:{id:'chat'},messageIndex:24});
      });
      await page.waitForFunction(()=>document.querySelector('#live [data-omni-n="d1"][x-omnitts-click]'),null,{timeout:1800});
      await page.locator('#live [data-omni-n="d1"]').click();
      await page.waitForFunction(()=>window.omniTts.current?.segment.text?.includes('짧은 답장'));
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
