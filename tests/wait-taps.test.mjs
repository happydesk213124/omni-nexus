import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// The tap watcher alone: services are stand-ins, the save store and host are fakes.
const stubs = { name: 'stubs', setup(b) {
  b.onResolve({ filter: /services\/(inline-waits|tts-context)$/ }, args => ({ path: args.path, namespace: 'stub' }));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, args => ({ loader: 'js', contents: args.path.endsWith('inline-waits')
    ? 'export async function generateInlineWait(body){globalThis.generated.push(body);return {ok:true,accepted:true,job_id:"job-1"};}'
      + 'export async function generateAllInlineWaits(body,progress){globalThis.bulk.push(body);progress({done:0,total:2,made:0,jobId:"job-a"});progress({done:2,total:2,made:2,jobId:"job-b",finished:true});return {ok:true,total:2,ids:["w123","w9"]};}'
    : 'export async function currentTtsContext(){return globalThis.ctx;}' }));
} };
const built = await build({ stdin: { contents: "export * from './src/image-ui/wait-taps';export {putInlineWaits,dropInlineWait} from './src/storage/inline-wait-store';export {getConfig} from './src/services/context';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'neutral', plugins: [stubs] });
const api = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

function node(html, box, parent = null, classes = []) {
  return { html, box, parent, classes,
    async getOuterHTML() { return this.html; }, async getParent() { return this.parent; },
    async matches(selector) { return selector === '.risu-chat' && this.classes.includes('risu-chat'); },
    async getBoundingClientRect() { return this.box; } };
}

test('a double tap on a pink slot generates that slot in its message; a single tap never does; nothing listens while no slot waits', async () => {
  const kv = new Map(), listeners = new Map();
  globalThis.generated = []; globalThis.tracked = [];
  const chat = node('<div class="risu-chat" data-chat-index="2" data-chat-id="m2">…</div>', { left: 0, top: 0, right: 500, bottom: 500, width: 500, height: 500 }, null, ['risu-chat']);
  const wrap = node('<div class="x-risu-wrap">', { left: 0, top: 0, right: 500, bottom: 500, width: 500, height: 500 }, chat);
  const slot = node('<div class="omni-spinner" data-inray-wait="w123" data-inray-preview-slot="wait_w123" role="button">', { left: 100, top: 100, right: 300, bottom: 400, width: 200, height: 300 }, wrap);
  let queries = 0;
  const doc = {
    async querySelectorAll() { queries++; return [slot]; },
    async querySelector() { return null; },
    async addEventListener(type, fn) { const id = 'l' + (listeners.size + 1); listeners.set(id, { type, fn }); return id; },
    async removeEventListener(_type, id) { listeners.delete(id); },
  };
  globalThis.risuai = { pluginStorage: { getItem: async k => kv.get(k), setItem: async (k, v) => kv.set(k, v) }, getRootDocument: async () => doc,
    getCurrentCharacterIndex: async () => 4, getCurrentChatIndex: async () => 1 };
  globalThis.ctx = { sessionId: 'risu_s', characterId: 'c', chatId: 'chat', messages: [{}, {}, { chatId: 'm2', data: 'reply' }] };
  globalThis.__OMNI_TRACK_JOB__ = (session, job) => globalThis.tracked.push([session, job]);
  api.installWaitTaps();
  await api.syncWaitTaps();
  assert.equal(listeners.size, 0, 'no waiting slot: chat clicks are not watched at all');
  await api.putInlineWaits([{ id: 'w123', tagged: null, line: 2, characterId: 'c', chatId: 'chat', hostMessageId: 'm2', createdAt: 1 }]);
  await api.syncWaitTaps();
  assert.deepEqual([...listeners.values()].map(l => l.type).sort(), ['click', 'pointercancel', 'pointerdown', 'pointerup'], 'a waiting slot: taps and presses are heard');
  const click = async (x, y) => { for (const { type, fn } of listeners.values()) if (type === 'click') fn({ clientX: x, clientY: y }); await new Promise(r => setTimeout(r, 20)); };
  await click(10, 10); await click(10, 10);
  assert.equal(globalThis.generated.length, 0, 'clicks beside the slot do nothing');
  await click(150, 200);
  assert.equal(globalThis.generated.length, 0, 'one tap is not enough: no stray request');
  await new Promise(r => setTimeout(r, api.DOUBLE_TAP_MS + 50)); await click(150, 200);
  assert.equal(globalThis.generated.length, 0, 'two taps too far apart are two single taps');
  await click(150, 200);
  assert.equal(globalThis.generated.length, 1, 'a double tap makes it');
  assert.deepEqual({ ...globalThis.generated[0] }, { wait_id: 'w123', session_id: 'risu_s', character_id: 'c', chat_id: 'chat', char_index: 4, chat_index: 1, host_message_id: 'm2', message_index: 2 });
  assert.deepEqual(globalThis.tracked, [['risu_s', 'job-1']], 'the frozen UI follows the job with its usual toast');
  await api.dropInlineWait('w123');
  await api.syncWaitTaps();
  assert.equal(listeners.size, 0, 'the last slot drawn: the listener goes away');
  // Five taps, two of them second taps of a double tap: a single tap looks at nothing on the page.
  assert.equal(queries, 2, 'slots are looked up only for the second tap of a double tap');
  // A waiting block lives in the message, from this session or an earlier one: with
  // streaming tags on, clicks are watched from the start, store or no store.
  api.getConfig().card.stream_inline_tags = true;
  await api.syncWaitTaps();
  assert.equal(listeners.size, 4, 'streaming tags on: a block slot is tappable after a restart');
  slot.html = '<div class="omni-spinner" data-inray-wait="b3" data-inray-preview-slot="wait_b3" role="button">';
  await click(150, 200); await click(150, 200);
  assert.equal(globalThis.generated.at(-1).wait_id, 'b3', 'a double tap on block 3 generates block 3');
  api.getConfig().card.stream_inline_tags = false;
  await api.syncWaitTaps();
  assert.equal(listeners.size, 0, 'off again: nothing listens');
});

// 꾹 누르기: held 1.5 s on a pink slot, every pink slot of the message is made, from that
// one down and then from the top; a notice shows at the top while it is held and runs.
test('a press held 1.5 s on a pink slot makes every pink slot of its message; a lift before that is a tap', async () => {
  const kv = new Map(), listeners = new Map(), toasts = [];
  globalThis.generated = []; globalThis.tracked = []; globalThis.bulk = [];
  const chat = node('<div class="risu-chat" data-chat-index="2">', { left: 0, top: 0, right: 500, bottom: 500, width: 500, height: 500 }, null, ['risu-chat']);
  const slot = node('<div class="omni-spinner" data-inray-wait="w123" role="button">', { left: 100, top: 100, right: 300, bottom: 400, width: 200, height: 300 }, chat);
  let looks = 0;
  const doc = {
    async querySelectorAll() { looks++; return [slot]; },
    async querySelector(selector) { return selector === 'body' ? { async appendChild(n) { n.attached = true; } } : null; },
    // The toast lane (services/host-toasts.ts): one element, painted whole; `texts` is what it read each time.
    async createElement() { const n = { removed: false, async setAttribute() {}, async setStyleAttribute(css) { n.css = css; }, async setInnerHTML(html) { n.texts.push(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()); }, async remove() { n.removed = true; }, texts: [] }; toasts.push(n); return n; },
    async addEventListener(type, fn) { const id = 'p' + (listeners.size + 1); listeners.set(id, { type, fn }); return id; },
    async removeEventListener(_type, id) { listeners.delete(id); },
  };
  globalThis.risuai = { pluginStorage: { getItem: async k => kv.get(k), setItem: async (k, v) => kv.set(k, v) }, getRootDocument: async () => doc,
    getCurrentCharacterIndex: async () => 4, getCurrentChatIndex: async () => 1 };
  const shown = () => toasts[0]?.texts.at(-1) || '';
  globalThis.ctx = { sessionId: 'risu_s', characterId: 'c', chatId: 'chat', messages: [{}, {}, { chatId: 'm2', data: 'reply' }] };
  globalThis.__OMNI_TRACK_JOB__ = (session, job) => globalThis.tracked.push([session, job]);
  // A fresh copy: the first test's watcher holds its own fake document.
  const fresh = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text + '\n//fresh').toString('base64'));
  fresh.installWaitTaps();
  await fresh.putInlineWaits([{ id: 'w123', tagged: null, line: 2, characterId: 'c', chatId: 'chat', hostMessageId: 'm2', createdAt: 1 }]);
  await fresh.syncWaitTaps();
  const fire = (type, x = 150, y = 200) => { for (const l of listeners.values()) if (l.type === type) l.fn({ clientX: x, clientY: y, button: 0 }); };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // A tap and a scroll start ask the page nothing: other gestures (double tap to full
  // screen) are not held up behind a lookup on every touch.
  fire('pointerdown'); await sleep(100); fire('pointerup'); await sleep(fresh.PRESS_LOOK_MS + 100);
  fire('pointerdown'); await sleep(150); fire('pointercancel'); await sleep(fresh.PRESS_LOOK_MS + 100);
  assert.equal(looks, 0, 'no slot lookup for a touch that did not stay');
  assert.equal(toasts.length, 0, 'and no notice');
  // While a reply streams its slots cannot be made: a press shows nothing and does nothing.
  globalThis.__OMNI_REPLY_STREAMING__ = () => true;
  fire('pointerdown'); await sleep(fresh.LONG_PRESS_MS + 150); fire('pointerup');
  delete globalThis.__OMNI_REPLY_STREAMING__;
  assert.equal(looks, 0, 'streaming: not even looked at');
  assert.equal(toasts.length, 0, 'streaming: no notice');
  assert.equal(globalThis.bulk.length, 0, 'streaming: no run');
  // Lifted after half a second: no run, the notice goes.
  fire('pointerdown'); await sleep(500); fire('pointerup'); await sleep(50);
  assert.equal(toasts.length, 1); assert.match(toasts[0].texts[0], /계속 누르면 이 답장의 분홍 칸을 다 그려요/);
  assert.equal(shown(), '', 'the notice goes with the finger');
  assert.match(toasts[0].css, /display:none/);
  await sleep(fresh.LONG_PRESS_MS); assert.equal(globalThis.bulk.length, 0, 'a short press makes nothing');
  // A scroll cancels the pointer: no run either.
  fire('pointerdown'); await sleep(300); fire('pointercancel'); await sleep(fresh.LONG_PRESS_MS);
  assert.equal(globalThis.bulk.length, 0, 'a press that became a scroll makes nothing');
  // Held: the whole message, from the pressed slot.
  fire('pointerdown'); await sleep(fresh.LONG_PRESS_MS + 150);
  assert.equal(globalThis.bulk.length, 1, 'held 1.5 s: every slot of the message');
  assert.deepEqual({ ...globalThis.bulk[0] }, { wait_id: 'w123', session_id: 'risu_s', character_id: 'c', chat_id: 'chat', char_index: 4, chat_index: 1, host_message_id: 'm2', message_index: 2 });
  assert.deepEqual(globalThis.tracked, [['risu_s', 'job-a'], ['risu_s', 'job-b']], 'each slot\'s job gets the usual progress toast');
  assert.equal(toasts.length, 1, 'one lane for every notice');
  const notice = toasts[0];
  // Steps that come faster than the lane paints are folded into the last one (here the run is instant).
  await sleep(50);
  assert.match(shown(), /분홍 칸 2개를 다 그렸어요/, 'the run\'s last word stays, not a "starting" card after it: ' + notice.texts.join(' | '));
  // The finger lifting after the run started is not a tap of its own.
  fire('pointerup'); fire('click'); await sleep(30); fire('click'); await sleep(30);
  assert.equal(globalThis.generated.length, 0, 'the lift after a press does not count as a double tap');
  await fresh.dropInlineWait('w123'); await fresh.syncWaitTaps();
});

// A tap is a point only, true of a slot beneath a panel too. Where taps focus what they land on, the focused slot is
// the one pressed and no other; where they never focus (an iPhone), the point is all there is.
test('a double tap counts for the slot the browser focused; where taps focus, a slot under something else is not pressed', async () => {
  const kv = new Map(), listeners = new Map();
  globalThis.generated = []; globalThis.tracked = [];
  delete globalThis.__OMNI_FOCUS_TAPS__;
  const chat = node('<div class="risu-chat" data-chat-index="2">', { left: 0, top: 0, right: 500, bottom: 900, width: 500, height: 900 }, null, ['risu-chat']);
  const slot = node('<div class="omni-spinner" data-inray-wait="w123" role="button" tabindex="0">', { left: 100, top: 100, right: 300, bottom: 400, width: 200, height: 300 }, chat);
  const spinner = node('<div class="omni-spinner" data-inray-spinner="k7" tabindex="-1">', { left: 100, top: 500, right: 300, bottom: 800, width: 200, height: 300 }, chat);
  let focused = null;
  const doc = {
    async querySelectorAll() { return [slot, spinner]; },
    async querySelector(selector) { return selector.includes(':focus') ? focused : null; },
    async addEventListener(type, fn) { const id = 'f' + (listeners.size + 1); listeners.set(id, { type, fn }); return id; },
    async removeEventListener(_type, id) { listeners.delete(id); },
  };
  globalThis.risuai = { pluginStorage: { getItem: async k => kv.get(k), setItem: async (k, v) => kv.set(k, v) }, getRootDocument: async () => doc,
    getCurrentCharacterIndex: async () => 4, getCurrentChatIndex: async () => 1 };
  globalThis.ctx = { sessionId: 'risu_s', characterId: 'c', chatId: 'chat', messages: [{}, {}, { chatId: 'm2', data: 'reply' }] };
  globalThis.__OMNI_TRACK_JOB__ = (session, job) => globalThis.tracked.push([session, job]);
  const fresh = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text + '\n//focus').toString('base64'));
  fresh.installWaitTaps();
  await fresh.putInlineWaits([{ id: 'w123', tagged: null, line: 2, characterId: 'c', chatId: 'chat', hostMessageId: 'm2', createdAt: 1 }]);
  await fresh.syncWaitTaps();
  const twice = async (x, y) => { for (let i = 0; i < 2; i++) { for (const l of listeners.values()) if (l.type === 'click') l.fn({ clientX: x, clientY: y }); await new Promise(r => setTimeout(r, 20)); } };
  const pause = () => new Promise(r => setTimeout(r, fresh.DOUBLE_TAP_MS + 50));
  // Nothing focused yet, nothing learned: the point decides, as on an iPhone.
  await twice(150, 200);
  assert.deepEqual(globalThis.generated.map(g => g.wait_id), ['w123'], 'no focus seen: the slot under the point');
  // The browser focused the spinner: that is the one, wherever the point fell.
  await pause(); focused = spinner;
  await twice(150, 200);
  assert.deepEqual(globalThis.generated.map(g => g.wait_id), ['w123', 'k7'], 'the focused slot is the one pressed');
  assert.equal(globalThis.__OMNI_FOCUS_TAPS__, true, 'and taps here are known to focus');
  // Then a double tap on a panel over the pink slot: the point is inside the slot, the focus is not on it.
  await pause(); focused = null;
  await twice(150, 200);
  assert.equal(globalThis.generated.length, 2, 'a slot under something else is not pressed');
  // One of Omni's own windows up: no tap reaches the chat at all.
  await pause(); focused = slot; globalThis.__OMNI_TTS_HOST_BLOCKED__ = () => true;
  await twice(150, 200);
  delete globalThis.__OMNI_TTS_HOST_BLOCKED__;
  assert.equal(globalThis.generated.length, 2, 'Omni\'s settings over the chat: no slot is pressed');
  delete globalThis.__OMNI_FOCUS_TAPS__;
  await fresh.dropInlineWait('w123'); await fresh.syncWaitTaps();
});
