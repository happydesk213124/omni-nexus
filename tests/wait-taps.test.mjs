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

test('one click generates the selected slot only, with no pointer tracking', async () => {
  const kv = new Map(), listeners = new Map();
  globalThis.generated = []; globalThis.tracked = [];
  const chat = node('<div class="risu-chat" data-chat-index="2" data-chat-id="m2">…</div>', { left: 0, top: 0, right: 500, bottom: 500, width: 500, height: 500 }, null, ['risu-chat']);
  const wrap = node('<div class="x-risu-wrap">', { left: 0, top: 0, right: 500, bottom: 500, width: 500, height: 500 }, chat);
  const slot = node('<button data-inray-make="one" data-inray-target="w123">', { left: 100, top: 100, right: 300, bottom: 400, width: 200, height: 300 }, wrap);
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
  assert.deepEqual([...listeners.values()].map(l => l.type).sort(), ['click'], 'only clicks are heard, no pointer listeners');
  const click = async (x, y) => { for (const { type, fn } of listeners.values()) if (type === 'click') fn({ clientX: x, clientY: y }); await new Promise(r => setTimeout(r, 20)); };
  await click(10, 10); await click(10, 10);
  assert.equal(globalThis.generated.length, 0, 'clicks beside the slot do nothing');
  await click(150, 200);
  assert.equal(globalThis.generated.length, 1, 'one button click makes it');
  assert.deepEqual({ ...globalThis.generated[0] }, { wait_id: 'w123', session_id: 'risu_s', character_id: 'c', chat_id: 'chat', char_index: 4, chat_index: 1, host_message_id: 'm2', message_index: 2 });
  assert.deepEqual(globalThis.tracked, [['risu_s', 'job-1']], 'the frozen UI follows the job with its usual toast');
  await api.dropInlineWait('w123');
  await api.syncWaitTaps();
  assert.equal(listeners.size, 0, 'the last slot drawn: the listener goes away');
  assert.equal(queries, 3, 'only the three clicks looked for buttons');
  // A waiting block lives in the message, from this session or an earlier one: with
  // streaming tags on, clicks are watched from the start, store or no store.
  api.getConfig().card.stream_inline_tags = true;
  await api.syncWaitTaps();
  assert.equal(listeners.size, 1, 'streaming tags on: a block slot is tappable after a restart');
  slot.html = '<button data-inray-make="one" data-inray-target="b3">';
  await click(150, 200);
  assert.equal(globalThis.generated.at(-1).wait_id, 'b3', 'a click on block 3 generates block 3');
  api.getConfig().card.stream_inline_tags = false;
  await api.syncWaitTaps();
  assert.equal(listeners.size, 0, 'off again: nothing listens');
});

test('the lower button draws the entire message, scrolling never starts a run', async () => {
  const kv = new Map(), listeners = new Map(), toasts = [];
  globalThis.generated = []; globalThis.tracked = []; globalThis.bulk = [];
  const chat = node('<div class="risu-chat" data-chat-index="2">', { left: 0, top: 0, right: 500, bottom: 500, width: 500, height: 500 }, null, ['risu-chat']);
  const slot = node('<button data-inray-make="one" data-inray-target="w123">', { left: 100, top: 100, right: 300, bottom: 400, width: 200, height: 300 }, chat);
  slot.html = '<button data-inray-make="all" data-inray-target="w123">';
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
  fire('pointerdown');fire('pointercancel');fire('pointerup');
  await sleep(30);
  assert.equal(looks,0);
  assert.equal(toasts.length,0);
  assert.equal(globalThis.bulk.length,0);
  fire('click');await sleep(60);
  assert.equal(globalThis.bulk.length,1,'one click starts exactly one run');
  assert.deepEqual({ ...globalThis.bulk[0] }, { wait_id: 'w123', session_id: 'risu_s', character_id: 'c', chat_id: 'chat', char_index: 4, chat_index: 1, host_message_id: 'm2', message_index: 2 });
  assert.deepEqual(globalThis.tracked, [['risu_s', 'job-a'], ['risu_s', 'job-b']], 'each slot\'s job gets the usual progress toast');
  assert.equal(toasts.length, 1, 'one lane for every notice');
  const notice = toasts[0];
  // Steps that come faster than the lane paints are folded into the last one (here the run is instant).
  await sleep(50);
  assert.match(shown(), /분홍 칸 2개를 다 그렸어요/, 'the run\'s last word stays, not a "starting" card after it: ' + notice.texts.join(' | '));
  assert.equal(globalThis.generated.length,0,'the batch click does not also request a single shot');
  await fresh.dropInlineWait('w123'); await fresh.syncWaitTaps();
});

// A tap is a point only, true of a slot beneath a panel too. Where taps focus what they land on, the focused slot is
// the one pressed and no other; where they never focus (an iPhone), the point is all there is.
test('a click counts for the slot the browser focused; where taps focus, a slot under something else is not pressed', async () => {
  const kv = new Map(), listeners = new Map();
  globalThis.generated = []; globalThis.tracked = [];
  delete globalThis.__OMNI_FOCUS_TAPS__;
  const chat = node('<div class="risu-chat" data-chat-index="2">', { left: 0, top: 0, right: 500, bottom: 900, width: 500, height: 900 }, null, ['risu-chat']);
  const slot = node('<button data-inray-make="one" data-inray-target="w123">', { left: 100, top: 100, right: 300, bottom: 400, width: 200, height: 300 }, chat);
  const spinner = node('<button data-inray-make="one" data-inray-target="k7">', { left: 100, top: 500, right: 300, bottom: 800, width: 200, height: 300 }, chat);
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
  const click = async (x,y) => {for(const l of listeners.values())if(l.type==='click')l.fn({clientX:x,clientY:y});await new Promise(r=>setTimeout(r,25));};
  // Nothing focused yet, nothing learned: the point decides, as on an iPhone.
  await click(150, 200);
  assert.deepEqual(globalThis.generated.map(g => g.wait_id), ['w123'], 'no focus seen: the slot under the point');
  // A stale focused action outside the click must not spend a request.
  focused = spinner;
  await click(150, 200);
  assert.equal(globalThis.generated.length,1);
  await click(150, 550);
  assert.deepEqual(globalThis.generated.map(g => g.wait_id), ['w123', 'k7'], 'the focused slot is the one pressed');
  assert.equal(globalThis.__OMNI_FOCUS_TAPS__, true, 'and taps here are known to focus');
  // Then a double tap on a panel over the pink slot: the point is inside the slot, the focus is not on it.
  focused = null;
  await click(150, 200);
  assert.equal(globalThis.generated.length, 2, 'a slot under something else is not pressed');
  // One of Omni's own windows up: no tap reaches the chat at all.
  focused = slot; globalThis.__OMNI_TTS_HOST_BLOCKED__ = () => true;
  await click(150, 200);
  delete globalThis.__OMNI_TTS_HOST_BLOCKED__;
  assert.equal(globalThis.generated.length, 2, 'Omni\'s settings over the chat: no slot is pressed');
  delete globalThis.__OMNI_FOCUS_TAPS__;
  await fresh.dropInlineWait('w123'); await fresh.syncWaitTaps();
});
