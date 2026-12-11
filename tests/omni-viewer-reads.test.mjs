import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const built = await build({ stdin: { contents: "import {installOmniViewer} from './src/viewer/omni-viewer';import {loadTtsData,ttsData} from './src/storage/tts-store';import {loadEmotionData,emotionData} from './src/storage/emotion-store';import {messageBaked} from './src/services/bake-events';import {forgetBots} from './src/storage/current-bot';Object.assign(window,{installOmniViewer,loadTtsData,ttsData,loadEmotionData,emotionData,messageBaked,forgetBots});", resolveDir: process.cwd() }, bundle: true, write: false, format: 'iife' });

/**
 * A read of the bot is every chat it has, copied over Risu's bridge. 옴니 뷰어 read it at every turn of the chat
 * behind it: the reader's message come, the reply's end, each picture baked into the reply. Only the open chat had
 * changed each time. This counts what is asked of Risu: the bot once, as the viewer opens, and the open chat after.
 */
test('옴니 뷰어 over a restricted SafeDOM reads the bot once: a message come, a reply ended and a picture baked each read the open chat alone, and a write of the bot reads it anew', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 420, height: 860 } }), errors = [];
    page.setDefaultTimeout(8000); page.on('pageerror', e => errors.push(e.message));
    await page.route('https://vn.test/', r => r.fulfill({ contentType: 'text/html', body: '<html><head></head><body style="margin:0"></body></html>' })); await page.goto('https://vn.test/');
    await page.addScriptTag({ content: readFileSync('node_modules/dompurify/dist/purify.min.js', 'utf8') });
    await page.evaluate(({ png }) => {
      window.buttons = {}; window.reads = { bot: 0, chat: 0 };
      const node = n => n === document ? document.documentElement : n;
      class Safe {
        constructor(n) { this.node = n; }
        release() {}
        async querySelector(s) { const n = this.node.querySelector(s); return n ? new Safe(n) : null; }
        async querySelectorAll(s) { return [...this.node.querySelectorAll(s)].map(n => new Safe(n)); }
        async setAttribute(k, v) { if (!k.startsWith('x-')) throw Error('Forbidden attribute write ' + k); this.node.setAttribute(k, v); }
        async getAttribute(k) { if (!k.startsWith('x-')) throw Error('Forbidden attribute read ' + k); return this.node.getAttribute(k); }
        async setTextContent(v) { this.node.textContent = v; }
        async getOuterHTML() { return this.node.outerHTML; }
        async innerText() { return this.node.innerText; }
        async scrollIntoView(o) { node(this.node).scrollIntoView(o); }
        async setInnerHTML(v) { this.node.innerHTML = DOMPurify.sanitize(v); }
        async setStyleAttribute(v) { this.node.style.cssText = v; }
        async appendChild(child) { this.node.append(child.node); }
        async remove() { this.node.remove(); }
        async cloneNode(deep) { return new Safe(this.node.cloneNode(deep)); }
        async getBoundingClientRect() { return node(this.node).getBoundingClientRect().toJSON(); }
        async addEventListener(type, fn) { const cb = e => fn({ clientX: e.clientX, clientY: e.clientY, key: e.key, repeat: e.repeat }); document.addEventListener(type, cb); return String(Math.random()); }
        async removeEventListener() {}
        async createElement(tag) { return new Safe(document.createElement(tag)); }
      }
      const messages = [{ role: 'user', chatId: 'u0', data: '시작하자.' }, { role: 'char', chatId: 'r0', data: '하린: "옛 답장이야."' }];
      // Another chat of the bot's, as a bot played long has: every read of the bot carries it too.
      const bot = { chaId: 'bot', name: 'Bot', additionalAssets: [['하린_neutral', 'assets/h.png', 'png']], chats: [{ id: 'chat', message: messages }, { id: 'other', message: [{ role: 'char', chatId: 'o0', data: '다른 채팅.' }] }], chatPage: 0 };
      window.bot = bot;
      const line = l => /^\[\[@inray::[^:]+::([^:\]]+)/.test(l) ? `<div data-inray-asset="${/^\[\[@inray::[^:]+::([^:\]]+)/.exec(l)[1]}"><img src="data:image/png;base64,${png}"></div>` : /^\[\[inx/.test(l) ? '' : `<p>${l}</p>`;
      const row = (m, i) => `<div class="chat-message-container"><div class="risu-chat" data-chat-index="${i}"><div class="chattext">${m.data.split('\n').map(line).join('')}</div></div></div>`;
      // As Risu draws: a message come is one more container in the list, the others left as they are.
      window.renderChat = () => { const list = document.querySelector('.flex-col-reverse'), rows = bot.chats[bot.chatPage].message; while (list.children.length > rows.length) list.firstElementChild.remove(); [...list.children].reverse().forEach((el, i) => { el.outerHTML = row(rows[i], i); }); for (let i = list.children.length; i < rows.length; i++) list.insertAdjacentHTML('afterbegin', row(rows[i], i)); };
      document.body.innerHTML = `<div class="default-chat-screen" style="position:absolute;left:0;top:0;width:100%;height:100vh;overflow:auto;display:flex;flex-direction:column-reverse"><div style="height:90px;flex:none"><textarea id="risu-input"></textarea></div><div class="flex-col-reverse" style="display:flex;flex-direction:column-reverse"></div></div>`;
      window.renderChat();
      const saved = new Map(), local = new Map(), bytes = Uint8Array.from(atob(png), c => c.charCodeAt(0));
      window.risuai = { pluginStorage: { getItem: async k => saved.get(k), setItem: async (k, v) => saved.set(k, v) }, getLocalPluginStorage: async () => ({ getItem: async k => local.get(k), setItem: async (k, v) => local.set(k, v), removeItem: async k => local.delete(k) }),
        getDatabase: async () => ({ characters: [structuredClone(bot)], modules: [], enabledModules: [] }), getCurrentCharacterIndex: async () => 0, getCurrentChatIndex: async () => bot.chatPage,
        getCharacterFromIndex: async () => { window.reads.bot++; return structuredClone(bot); }, getCharacter: async () => { window.reads.bot++; return structuredClone(bot); },
        getChatFromIndex: async (c, i) => { window.reads.chat++; return structuredClone(bot.chats[i]); },
        createMutationObserver: async fn => { const observer = new MutationObserver(rows => fn(rows.map(r => ({ getTarget: async () => new Safe(r.target) })))); return { observe: async (target, options) => observer.observe(target.node, options), disconnect: async () => observer.disconnect() }; },
        readImage: async () => bytes, getRootDocument: async () => new Safe(document), registerButton: async (arg, fn) => { window.buttons[arg.id] = fn; return { id: arg.id }; },
        addRisuChatListener: async (mode, fn) => { if (mode === 'output') window.output = async index => { await fn({ char: structuredClone(bot), chat: structuredClone(bot.chats[bot.chatPage]), characterIndex: 0, chatIndex: bot.chatPage, messageIndex: index }); await window.__OMNI_CHAT_OUTPUT__?.settled(); }; } };
    }, { png: PNG });
    await page.evaluate(() => { window.crypto.randomUUID = undefined; });
    await page.addScriptTag({ content: built.outputFiles[0].text });
    await page.evaluate(async () => {
      await window.loadTtsData(); const d = window.ttsData(); d.settings.enabled = false;
      d.characters.push({ id: 't-harin', scope: 'global', name: '하린', surname: '', givenName: '하린', surnameAliases: [], givenAliases: [], triggers: [], tags: [], gender: 'female', voiceKey: '', fishId: '', fixed: false, gain: 0 });
      await window.loadEmotionData(); window.emotionData().settings.autoGenerate = false;
      await window.installOmniViewer();
      await window.buttons['omni-viewer-chat']();
    });
    const shows = re => page.waitForFunction(source => new RegExp(source).test(document.querySelector('[x-omni-vn] [data-vn-text]')?.textContent || ''), re.source);
    const reads = () => page.evaluate(() => ({ ...window.reads }));
    await shows(/옛 답장이야/);
    await page.waitForTimeout(700);
    const opened = await reads();
    assert.equal(opened.bot, 1, 'opening reads the bot, once');

    // The reader's message, written into the chat with no stream (Risu draws its container): the chat alone.
    await page.evaluate(() => { window.bot.chats[0].message.push({ role: 'user', chatId: 'u1', data: '계속해 줘.' }); window.renderChat(); });
    await page.waitForFunction(was => window.reads.chat > was, opened.chat);
    await page.waitForTimeout(400);
    assert.equal((await reads()).bot, 1, 'a message come reads the open chat, not the bot');

    // A reply streams in and is saved: its end reads the chat alone, and the saved reply is what the viewer shows.
    const streamed = '하린: "새 답장 첫 줄."\n하린: "새 답장 둘째 줄."\n';
    await page.evaluate(t => window.__OMNI_STREAM_TICK__(t), streamed);
    await shows(/새 답장 첫 줄/);
    const before = await reads();
    await page.evaluate(t => { window.bot.chats[0].message.push({ role: 'char', chatId: 'r1', data: t + '하린: "저장된 셋째 줄."' }); window.renderChat(); return window.output(3); }, streamed);
    for (let i = 0; i < 6; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(350); }
    await shows(/저장된 셋째 줄/);
    const ended = await reads();
    assert.equal(ended.bot, 1, "a reply's end reads the open chat, not the bot");
    assert.ok(ended.chat > before.chat, 'the saved reply was read from Risu (not taken from what streamed)');

    // A picture baked into the reply (and a line the bake left after it): read again, the chat alone.
    await page.evaluate(() => {
      const m = window.bot.chats[0].message[3];
      m.data += '\n[[@inray::card1::inxshot_abc::832::1216]]\n하린: "구운 뒤 넷째 줄."';
      window.renderChat();
      window.messageBaked({ charIndex: 0, chatIndex: 0, messageIndex: 3 });
    });
    await page.waitForFunction(was => window.reads.chat > was, ended.chat);
    await page.waitForTimeout(900);
    for (let i = 0; i < 4; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(350); }
    await shows(/구운 뒤 넷째 줄/);
    assert.equal((await reads()).bot, 1, 'a bake reads the open chat, not the bot');

    // The bot written (a face registered into it, a roster saved): what was read before the write is not built on.
    await page.evaluate(() => { window.forgetBots(); window.bot.chats[0].message.push({ role: 'user', chatId: 'u2', data: '하나 더.' }); window.renderChat(); });
    await page.waitForFunction(() => window.reads.bot === 2);
    assert.equal((await reads()).bot, 2, 'after a write of the bot it is read anew, once');

    // Another chat of the bot opened behind the viewer, one the bot as read does not have: the bot is read.
    await page.waitForTimeout(900);
    await page.evaluate(() => { window.bot.chats.push({ id: 'made-now', message: [{ role: 'user', chatId: 'n0', data: '새 채팅.' }, { role: 'char', chatId: 'n1', data: '하린: "새 채팅의 답장."' }, { role: 'user', chatId: 'n2', data: '응.' }, { role: 'char', chatId: 'n3', data: '하린: "하나 더."' }, { role: 'user', chatId: 'n4', data: '응.' }, { role: 'user', chatId: 'n5', data: '응.' }] }); window.bot.chatPage = 2; window.renderChat(); });
    await page.waitForFunction(() => window.reads.bot === 3);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
