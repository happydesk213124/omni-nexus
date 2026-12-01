import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { build } from 'esbuild';

const built = readFileSync(new URL('../dist/omninexus.js', import.meta.url), 'utf8');
function section(start, end) {
  const a = built.indexOf(start), b = built.indexOf(end, a);
  assert.ok(a >= 0 && b > a, 'shipped helper boundaries must exist');
  return built.slice(a, b);
}
const helpers = section('  function nxToastAnchor()', '  function nxToastPos(');
const runtime = section('  const nxProgress =', '  /** risutts-style one-shot host toast');
assert.equal(runtime.trim(), readFileSync(new URL('../tools/vendor-patches/progress-toast-runtime.js', import.meta.url), 'utf8').trim(), 'build must include the current toast runtime');
const core = await build({ entryPoints: ['src/ui-contract/viewer-core.ts'], bundle: true, write: false, format: 'iife', globalName: 'ViewerCore' });
// The toast lane as it ships: it sets globalThis.__OMNI_TOASTS__ when loaded.
const lane = await build({ entryPoints: ['src/services/host-toasts.ts'], bundle: true, write: false, format: 'iife' });

/**
 * Every notice of ours is a card of one lane (src/services/host-toasts.ts): the frozen UI's progress card here, through
 * Risu's restricted SafeElement and DOMPurify, beside a voice card and a note, in one column at one corner.
 */
test('the progress card and every other notice are one lane: one element, one look, passing taps through, on a phone and a desktop', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    for (const width of [320, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 800 } });
      await page.setContent('<body style="margin:0;background:#161922"><button id="behind" style="position:fixed;inset:0;width:100%;height:100%">Chat</button></body>');
      await page.addScriptTag({ content: readFileSync(new URL('../node_modules/dompurify/dist/purify.min.js', import.meta.url), 'utf8') });
      await page.addScriptTag({ content: core.outputFiles[0].text });
      await page.evaluate(() => {
        const writes = { html: 0, style: 0, attrs: [] };
        // Risu's public SafeElement operations, with its restriction to x-* attributes (apiV3/v3.svelte.ts).
        class SafeElement {
          #node;
          constructor(node) { this.#node = node; }
          async setAttribute(key, value) { if (!key.startsWith('x-')) throw Error('Unsupported SafeElement attribute: ' + key); writes.attrs.push(key); this.#node.setAttribute(key, value); }
          async setStyleAttribute(css) { writes.style++; this.#node.style.cssText = css; }
          async setInnerHTML(html) { writes.html++; this.#node.innerHTML = DOMPurify.sanitize(html); }
          async setTextContent(text) { this.#node.textContent = text; }
          async querySelector(selector) { const node = selector === 'body' ? document.body : document.querySelector(selector); return node ? new SafeElement(node) : null; }
          async appendChild(child) { this.#node.appendChild(child.#node); }
          async remove() { this.#node.remove(); }
        }
        const doc = { createElement: async tag => new SafeElement(document.createElement(tag)), querySelector: async selector => (selector === 'body' ? new SafeElement(document.body) : null) };
        globalThis.risuai = { getRootDocument: async () => doc };
        globalThis.__writes = writes;
        globalThis.__INLAY_VIEWER_CORE__ = ViewerCore;
      });
      await page.addScriptTag({ content: lane.outputFiles[0].text });
      const result = await page.evaluate(async ({ runtime, helpers }) => {
        const writes = globalThis.__writes;
        const t = { backendSettings: { card: { progress_toast: true, toast_anchor: 'tc' } } };
        let now = 1000, timerId = 0;
        const timers = new Map();
        const api = new Function('t', 'Pe', 'Date', 'setTimeout', 'clearTimeout', helpers + runtime + ';return {sync:syncProgressToast,dispose:nxDisposeProgressToast,prepare:nxWithScenePreparation};')(
          t, (_label, error) => { throw error; }, { now: () => now },
          (fn, ms) => { timers.set(++timerId, { fn, ms }); return timerId; }, id => timers.delete(id),
        );
        const settle = () => new Promise(resolve => setTimeout(resolve, 30));
        const laneNode = () => document.querySelector('[x-omni-toasts]');
        let finish;
        const preparation = api.prepare(() => new Promise(resolve => { finish = resolve; }));
        await api.sync(); await settle();
        const immediate = !!laneNode() && getComputedStyle(laneNode()).display !== 'none' && laneNode().textContent.includes('장면 정리 중');
        t.jobProgress = { jobId: 'first', state: 'generating', shot_count: 4, shot_done: 1, shot_index: 1 };
        await api.sync(); finish(); await preparation; await api.sync(); await settle();
        // A voice card and a note beside it: the same lane, the same look.
        await globalThis.__OMNI_TOASTS__.show('tts', { title: '대사 목소리 만드는 중', detail: '지금 2줄', tone: 'busy' });
        await globalThis.__OMNI_TOASTS__.show('note', { title: '저장했어요', tone: 'ok' }, 5000);
        await settle();
        const root = laneNode(), rect = root.getBoundingClientRect();
        const cards = [...root.querySelectorAll('[data-omni-toast]')];
        const initial = { text: root.textContent, order: cards.map(card => card.getAttribute('data-omni-toast')), width: rect.width, left: rect.left, right: rect.right,
          sameLook: new Set(cards.map(card => getComputedStyle(card).backgroundColor)).size === 1, status: cards.every(card => card.getAttribute('role') === 'status'),
          passesInput: document.elementFromPoint(rect.x + rect.width / 2, rect.y + 10)?.id === 'behind', lanes: document.querySelectorAll('[x-omni-toasts]').length };
        const before = JSON.stringify(writes);
        for (let i = 0; i < 20; i++) await api.sync();
        await settle();
        const unchanged = JSON.stringify(writes) === before;
        t.jobProgress = { ...t.jobProgress, state: 'error', message: '<img src=x onerror=alert(1)>키 확인' };
        await api.sync(); await settle();
        const safeError = root.textContent.includes('<img src=x onerror=alert(1)>키 확인') && !root.querySelector('img');
        t.jobProgress = null; await api.sync(); await settle();
        const retained = root.textContent.includes('생성 실패');
        now += 6000; await api.sync(); await settle();
        const jobGone = !root.textContent.includes('생성 실패') && timers.size === 0;
        await globalThis.__OMNI_TOASTS__.hide('tts'); await globalThis.__OMNI_TOASTS__.hide('note'); await settle();
        const hidden = getComputedStyle(root).display === 'none';
        await api.dispose(); await globalThis.__OMNI_TOASTS__.dispose();
        return { initial, immediate, unchanged, safeError, retained, jobGone, hidden, removed: !root.isConnected, attrs: writes.attrs };
      }, { runtime, helpers });
      assert.match(result.initial.text, /이미지 생성 중/);
      assert.match(result.initial.text, /4장 중 2번째/);
      assert.deepEqual(result.initial.order, ['job', 'tts', 'note'], 'the work first, then what was said');
      assert.equal(result.initial.lanes, 1, 'one element for every notice');
      assert.ok(result.initial.width > 0 && result.initial.left >= 0 && result.initial.right <= width, JSON.stringify(result.initial));
      for (const key of ['sameLook', 'status', 'passesInput']) assert.equal(result.initial[key], true, key);
      for (const key of ['immediate', 'unchanged', 'safeError', 'retained', 'jobGone', 'hidden', 'removed']) assert.equal(result[key], true, key);
      assert.deepEqual(result.attrs, ['x-omni-toasts']);
      await page.close();
    }
  } finally { await browser.close(); }
});
