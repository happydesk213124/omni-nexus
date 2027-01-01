import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const built = await build({ stdin: { contents: "import {installOmniViewer,viewerOpen} from './src/viewer/omni-viewer';import {loadTtsData,ttsData} from './src/storage/tts-store';import {loadEmotionData,emotionData} from './src/storage/emotion-store';import {saveViewerPrefs} from './src/storage/viewer-prefs';import {idbPut} from './src/storage/stores';import {takeSoundFocus} from './src/sound-ui/page';Object.assign(window,{installOmniViewer,viewerOpen,loadTtsData,ttsData,loadEmotionData,emotionData,saveViewerPrefs,idbPut,takeSoundFocus});", resolveDir: process.cwd() }, bundle: true, write: false, format: 'iife' });

/**
 * The viewer open on a chat of two replies, the newest one `lines` (a picture among them as
 * `[[@inray::card9::inxshot_pic::832::1216]]`, the chat showing it at portrait size). `files`: cards whose
 * picture only their file holds (card id → asset path), as an older reply's that the chat does not draw.
 * `older`: the reply before it.
 */
async function viewerOn(browser, lines, files = {}, older = '하린: "어제는 비가 왔지."') {
  const page = await browser.newPage({ viewport: { width: 400, height: 900 } }), errors = [];
  page.setDefaultTimeout(8000); page.on('pageerror', e => errors.push(e.message));
  await page.route('https://vn.test/', r => r.fulfill({ contentType: 'text/html', body: '<html><head></head><body style="margin:0"></body></html>' })); await page.goto('https://vn.test/');
  await page.addScriptTag({ content: readFileSync('node_modules/dompurify/dist/purify.min.js', 'utf8') });
  await page.evaluate(({ lines, files, older }) => {
    // A picture as large as NovelAI's portrait (832×1216): the photo covers most of the stage.
    const canvas = document.createElement('canvas'); canvas.width = 832; canvas.height = 1216;
    const g = canvas.getContext('2d'); g.fillStyle = '#7aa'; g.fillRect(0, 0, 832, 1216);
    const picture = canvas.toDataURL('image/png');
    class Safe {
      listeners = new Map();
      constructor(node) { this.node = node; }
      release() {}
      async querySelector(s) { const n = this.node.querySelector(s); return n ? new Safe(n) : null; }
      async querySelectorAll(s) { return [...this.node.querySelectorAll(s)].map(n => new Safe(n)); }
      async setAttribute(k, v) { this.node.setAttribute(k, v); }
      async getAttribute(k) { return this.node.getAttribute(k); }
      async setTextContent(v) { this.node.textContent = v; }
      async innerText() { return this.node.innerText; }
      async setInnerHTML(v) { this.node.innerHTML = DOMPurify.sanitize(v); }
      async setStyleAttribute(v) { this.node.style.cssText = v; }
      async appendChild(child) { this.node.append(child.node); }
      async remove() { this.node.remove(); }
      async cloneNode(deep) { return new Safe(this.node.cloneNode(deep)); }
      async scrollIntoView(o) { this.node.scrollIntoView(o); }
      async getBoundingClientRect() { return this.node.getBoundingClientRect().toJSON(); }
      async addEventListener(type, fn) { const cb = e => fn({ clientX: e.clientX, clientY: e.clientY, key: e.key, repeat: e.repeat }); const id = String(Math.random()); this.listeners.set(id, cb); document.addEventListener(type, cb); return id; }
      async removeEventListener(type, id) { document.removeEventListener(type, this.listeners.get(id)); this.listeners.delete(id); }
      async createElement(tag) { return new Safe(document.createElement(tag)); }
    }
    const newest = lines.join('\n');
    const drawn = lines.map(line => /^\[\[@inray::/.test(line) ? `<div data-inray-asset="inxshot_pic"><img src="${picture}"></div>` : `<p>${line}</p>`).join('');
    document.body.innerHTML = `<div class="default-chat-screen" style="position:fixed;inset:0;display:flex;flex-direction:column-reverse"><div style="height:90px">입력창</div><div class="flex-col-reverse">`
      + `<div class="chat-message-container"><div class="risu-chat" data-chat-index="2"><div class="chattext">${drawn}</div></div></div>`
      + `<div class="chat-message-container"><div class="risu-chat" data-chat-index="1"><div class="chattext">응</div></div></div>`
      + `<div class="chat-message-container"><div class="risu-chat" data-chat-index="0"><div class="chattext"><p>${older}</p></div></div></div></div></div>`;
    const bot = { chaId: 'bot', name: 'Bot', additionalAssets: [], chats: [{ id: 'chat', message: [{ role: 'char', chatId: 'm0', data: older }, { role: 'user', chatId: 'u0', data: '응' }, { role: 'char', chatId: 'm1', data: newest }] }], chatPage: 0 };
    const saved = new Map(), local = new Map(); window.buttons = {}; window.cardFiles = files;
    window.risuai = { pluginStorage: { getItem: async k => saved.get(k), setItem: async (k, v) => saved.set(k, v) }, getLocalPluginStorage: async () => ({ getItem: async k => local.get(k), setItem: async (k, v) => local.set(k, v), removeItem: async k => local.delete(k) }),
      getDatabase: async () => ({ modules: [], enabledModules: [] }), getCurrentCharacterIndex: async () => 0, getCharacterFromIndex: async () => structuredClone(bot), getCharacter: async () => structuredClone(bot),
      readImage: async path => Object.values(files).includes(path) ? Uint8Array.from(atob(picture.split(',')[1]), c => c.charCodeAt(0)) : null, getRootDocument: async () => new Safe(document), registerButton: async (arg, fn) => { window.buttons[arg.id] = fn; return { id: arg.id }; } };
  }, { lines, files, older });
  await page.evaluate(() => { window.crypto.randomUUID = undefined; });
  await page.addScriptTag({ content: built.outputFiles[0].text });
  await page.evaluate(async () => {
    for (const [id, path] of Object.entries(window.cardFiles || {})) await window.idbPut('images', { id, location: { asset_path: path } });
    await window.loadTtsData(); const d = window.ttsData(); d.settings.enabled = false;
    for (const [id, name] of [['t-harin', '하린'], ['t-misun', '오미선']]) d.characters.push({ id, scope: 'global', name, surname: '', givenName: name, surnameAliases: [], givenAliases: [], triggers: [], tags: [], gender: 'female', voiceKey: '', fishId: '', fixed: false, gain: 0 });
    await window.loadEmotionData(); window.emotionData().settings.enabled = false;
    await window.installOmniViewer();
    window.buttons['omni-viewer-chat']();
  });
  const text = () => page.evaluate(() => document.querySelector('[x-omni-vn] [data-vn-text]')?.textContent || '');
  const shows = re => page.waitForFunction(source => new RegExp(source).test(document.querySelector('[x-omni-vn] [data-vn-text]')?.textContent || ''), re.source);
  /** The picture as it shows: big (open or shown again), folded, or none. */
  const picture = () => page.evaluate(() => { const img = document.querySelector('[x-omni-vn] img[x-vn-cg]'); if (!img || getComputedStyle(img).display === 'none') return 'none'; return img.getBoundingClientRect().height > 200 ? 'big' : 'folded'; });
  const pictureIs = state => page.waitForFunction(state => { const img = document.querySelector('[x-omni-vn] img[x-vn-cg]'); const now = !img || getComputedStyle(img).display === 'none' ? 'none' : img.getBoundingClientRect().height > 200 ? 'big' : 'folded'; return now === state; }, state);
  const rect = selector => page.locator(selector).boundingBox();
  const press = async act => { const b = await rect(`[x-omni-vn] [data-vn-act="${act}"]`); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };
  const lineBox = () => page.evaluate(() => getComputedStyle(document.querySelector('[x-omni-vn] [data-vn-box]')).opacity);
  await page.waitForFunction(() => (document.querySelector('[x-omni-vn] [data-vn-text]')?.textContent || '').length > 2);
  const frame = await rect('[x-omni-vn]');
  /** Taps on (towards the top of the stage: never the folded picture) until `done`. */
  const tapUntil = async done => { for (let i = 0; i < 8 && !await done(); i++) { await page.waitForTimeout(650); await page.mouse.click(frame.x + frame.width / 2, frame.y + frame.height * 0.3); } };
  /**
   * What is drawn on top at the middle of the picture: 'picture', or the name of the person over it. The stage's
   * layers take no pointer, so for the look they are made to.
   */
  const onTopOfPicture = () => page.evaluate(() => {
    const probe = document.createElement('style');
    probe.textContent = '[x-omni-vn] :is([data-vn-cast],[data-vn-cg]),[x-omni-vn] :is([data-vn-cast],[data-vn-cg]) *{pointer-events:auto!important}';
    document.head.append(probe);
    try {
      const r = document.querySelector('[x-omni-vn] img[x-vn-cg]').getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return hit?.closest('[x-vn-cg]') ? 'picture' : hit?.closest('[x-vn-p]')?.querySelector('b')?.textContent || hit?.tagName || '';
    } finally { probe.remove(); }
  });
  return { page, errors, text, shows, picture, pictureIs, rect, press, lineBox, frame, tapUntil, onTopOfPicture };
}

test('NVL keeps a fixed name column across narration and dialogue, restores the mode and leaves ADV intact', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const v = await viewerOn(browser, ['오미선: "일찍 왔네."', '밖에는 비가 내렸다.', '하린: "우산은 가져왔지?"', '오미선: "물론이지."']);
    const p = v.page, names = p.locator('[data-nvl-name]'), body = p.locator('[data-nvl-body]');
    await v.shows(/일찍 왔네/);
    assert.equal(await v.rect('[data-vn-act="nvlnames"]'), null);
    await v.press('nvl');
    await p.waitForSelector('[data-nvl-name]');
    await v.press('next'); await v.shows(/밖에는/);
    await v.press('next'); await v.shows(/우산은/);
    assert.deepEqual(await names.allTextContents(), ['오미선', '하린']);
    assert.equal(await p.locator('[data-nvl-colon]').count(), 2);
    const xs = await body.evaluateAll(nodes => nodes.map(el => el.getBoundingClientRect().left));
    assert.equal(xs.length, 3); assert.equal(new Set(xs).size, 1);
    assert.equal(await p.locator('[data-vn-menu]').evaluate(el => getComputedStyle(el, '::before').content), '"3 / 4"');
    await p.evaluate(() => { window.asked = []; window.__OMNI_UI2_OPEN__ = spec => { window.asked.push(spec); return true; }; });
    await names.first().click();
    await p.waitForFunction(() => getComputedStyle(document.querySelector('[data-nvl-name]')).outlineStyle === 'solid');
    assert.equal(await p.evaluate(() => window.asked.length), 0);
    await names.first().click();
    await p.waitForFunction(() => window.asked.length === 1);
    assert.equal(await p.evaluate(() => window.asked[0].person), '오미선');
    await p.evaluate(() => window.__OMNI_SETTINGS_CLOSED__?.());
    await v.press('nvlnames');
    await p.waitForFunction(() => !document.querySelector('[data-nvl-name]'));
    assert.ok((await body.first().boundingBox()).x < xs[0] - 40);
    await v.press('sprites');
    await p.waitForFunction(() => getComputedStyle(document.querySelector('[data-vn-cast]')).display === 'none');
    await v.press('close'); await p.waitForFunction(() => !window.viewerOpen());
    await p.evaluate(() => window.buttons['omni-viewer-chat']());
    await p.waitForSelector('[data-nvl-page]');
    assert.equal(await names.count(), 0);
    assert.equal(await p.locator('[data-vn-cast]').evaluate(el => getComputedStyle(el).display), 'none');
    await v.press('nvl'); await p.waitForSelector('[data-vn-name]');
    assert.equal(await body.count(), 0);
    assert.equal(await v.rect('[data-vn-act="nvlnames"]'), null);
    await v.press('sprites');
    await p.waitForFunction(() => getComputedStyle(document.querySelector('[data-vn-cast]')).display !== 'none');
    assert.deepEqual(v.errors, []);
  } finally { await browser.close(); }
});

test('NVL continuous reading follows the center across a picture, and live settings share the toolbar state', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const v = await viewerOn(browser, ['하린: "기다렸어?"', '[[@inray::card9::inxshot_pic::832::1216]]', '오미선: "이제 막 도착했어."', '아직 안 읽은 문장.', '하린: "' + '아주 긴 대사입니다. '.repeat(150) + '"']);
    const p = v.page, set = patch => p.evaluate(patch => window.saveViewerPrefs(patch), patch);
    const font = () => p.locator('[data-vn-text]').evaluate(el => getComputedStyle(el).fontFamily);
    await p.addStyleTag({ content: ':root{--risu-font-family:Arial,sans-serif} *{font-family:var(--risu-font-family)}' });
    assert.match(await font(), /^Arial/);
    await set({ textFont: 'serif' });
    assert.match(await font(), /Gowun Batang/);
    await set({ textFont: 'sans' });
    assert.match(await font(), /system-ui/);
    await set({ nvl: true, nvlPaged: false, nvlPreview: false, nvlMotion: true, textFont: 'custom', fontName: '나의 글꼴', showCast: false });
    await p.waitForSelector('[data-nvl-current]');
    assert.match(await font(), /나의 글꼴/);
    assert.equal(await v.rect('[data-vn-cast]'), null);
    await v.press('next'); await v.pictureIs('big');
    await v.press('next'); await v.shows(/도착했어/);
    const history = p.locator('[data-nvl-history]');
    assert.match(await history.innerText(), /기다렸어/);
    assert.doesNotMatch(await p.locator('[data-nvl-page]').innerText(), /아직 안/);
    assert.equal(await history.evaluate(el => el.closest('[data-nvl-page]').getAnimations({ subtree:true })
      .some(a => a.animationName === 'vn-history-rise' && a.effect.target.contains(el))), true);
    await p.waitForFunction(() => !document.querySelector('[data-nvl-page]').getAnimations({ subtree: true }).some(a => a.playState === 'running'));
    const now = await v.rect('[data-nvl-current]'), frame = await v.rect('[x-omni-vn]');
    assert.ok(Math.abs(now.y + now.height / 2 - frame.y - frame.height / 2) < 1);
    assert.equal((await v.rect('[data-nvl-history] [data-nvl-body]')).height, now.height);
    await set({ nvlMotion: false, nvlNames: false });
    await p.waitForSelector('[data-nvl-name]', { state: 'detached' });
    assert.equal(await history.evaluate(el => getComputedStyle(el).animationName), 'none');
    await v.press('last'); await v.shows(/긴 대사/);
    assert.ok(await p.locator('[data-nvl-current]').evaluate(el => {
      el.scrollTop = el.scrollHeight;
      return el.scrollTop > 0 && el.getBoundingClientRect().bottom < document.querySelector('[data-vn-menu]').getBoundingClientRect().top;
    }));
    await set({ nvl: false, showCast: true, textFont: 'risu' });
    await p.waitForSelector('[data-vn-name]');
    assert.match(await font(), /^Arial/);
    assert.ok(await v.rect('[data-vn-cast]'));
    assert.deepEqual(v.errors, []);
  } finally { await browser.close(); }
});

test('NVL previews two dim lines, brings the next into focus by letter and hides spoilers on request', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const v = await viewerOn(browser, ['하린: "첫 줄이야."', '오미선: "우산 챙겼어? 👩‍🚀"', '빗소리가 들렸다.', '하린: "응, 챙겼지."']);
    const p = v.page, set = patch => p.evaluate(patch => window.saveViewerPrefs(patch), patch);
    await set({ nvl: true, nvlPaged: false, nvlMotion: true, speed: 'slow' });
    const root = p.locator('[data-nvl-page]'), ahead = root.locator('[data-nvl-future] [data-nvl-row]');
    await p.waitForSelector('[data-nvl-current]');
    assert.equal(await ahead.count(), 2);
    assert.match(await ahead.first().innerText(), /우산/);
    assert.doesNotMatch(await root.textContent(), /챙겼지/);
    const dim = await ahead.evaluateAll(rows => rows.map(row => Number(getComputedStyle(row).opacity)));
    assert.deepEqual(dim, [.15, .15]);
    const previews = () => ahead.locator('[data-nvl-body]').evaluateAll(nodes => nodes.map(node => {
      const style = getComputedStyle(node);
      return [style.color, style.textShadow];
    }));
    assert.deepEqual(await previews(), Array(2).fill(['rgba(0, 0, 0, 0)', 'rgb(170, 170, 170) 0px 0px 12px']));
    assert.doesNotMatch(await root.locator('[data-nvl-future]').textContent(), /오미선|:/);
    const start = await root.locator('[data-nvl-current] [data-nvl-body]').boundingBox();
    assert.equal((await ahead.first().locator('[data-nvl-body]').boundingBox()).x, start.x);
    const before = await ahead.first().boundingBox();
    await v.press('next'); await v.shows(/우산/);
    const current = root.locator('[data-nvl-current]');
    assert.equal(await current.locator('[data-nvl-name]').textContent(), '오미선');
    assert.equal(await current.locator('[data-nvl-colon]').textContent(), ':');
    const filters = await root.evaluate(el => el.getAnimations({ subtree: true })
      .filter(a => a.effect.getKeyframes().some(frame => 'filter' in frame)).map(a => a.animationName));
    assert.deepEqual(filters, []);
    const letters = await current.locator('[data-vn-text] span').evaluateAll(nodes =>
      nodes.map(el => [el.textContent, parseFloat(getComputedStyle(el).animationDelay)]));
    assert.ok(letters.length > 4 && letters.at(-1)[1] > letters[0][1]);
    assert.ok(letters.some(([t]) => t === '👩‍🚀'));
    await p.mouse.click(v.frame.x + v.frame.width / 2, v.frame.y + v.frame.height / 2);
    assert.match(await v.text(), /우산/);
    await p.waitForFunction(() => !document.querySelector('[data-nvl-page]').getAnimations({ subtree: true }).some(a => a.playState === 'running'));
    assert.ok((await current.boundingBox()).y < before.y);
    assert.ok(await root.locator('[data-nvl-history]').evaluate(el =>
      [el, ...el.querySelectorAll('*')].every(node => getComputedStyle(node).filter === 'none')));
    await set({ nvlBlur: 2, nvlOpacity: 32 });
    await p.waitForFunction(() => getComputedStyle(document.querySelector('[data-nvl-future] [data-nvl-row]')).opacity === '0.32');
    assert.deepEqual(await ahead.evaluateAll(rows => rows.map(row => [getComputedStyle(row).opacity, getComputedStyle(row).filter])),
      Array(2).fill(['0.32', 'none']));
    assert.deepEqual(await previews(), Array(2).fill(['rgba(0, 0, 0, 0)', 'rgb(170, 170, 170) 0px 0px 4px']));
    assert.ok(await current.evaluate(el => getComputedStyle(el).opacity === '1' && getComputedStyle(el).filter === 'none'));
    await set({ nvlPreview: false });
    await p.waitForFunction(() => !document.querySelector('[data-nvl-future]'));
    assert.doesNotMatch(await root.textContent(), /빗소리|챙겼지/);
    await set({ nvlPreview: true, speed: 'instant' });
    await v.press('next'); await v.shows(/빗소리/);
    assert.equal(await current.locator('[data-vn-text] span').count(), 0);
    assert.equal(await ahead.count(), 1);
    await v.press('last'); await v.shows(/챙겼지/);
    assert.equal(await ahead.count(), 0);
    assert.deepEqual(v.errors, []);
  } finally { await browser.close(); }
});

test('NVL moves lines without changing text size and finishes the lettering at the center', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const v = await viewerOn(browser, ['하린: "잠깐만."', '오미선: "다음에 만날 때도 오늘처럼 날씨가 좋으면 좋겠어."', '하린: "그러게."']);
    const p = v.page;
    await p.evaluate(() => window.saveViewerPrefs({ nvl: true, nvlPaged: false, nvlMotion: true, speed: 'normal' }));
    await p.waitForSelector('[data-nvl-current]');
    await p.addStyleTag({ content: '[x-omni-vn] [data-nvl-page] *{animation-play-state:paused!important}' });
    const upcoming = await v.rect('[data-nvl-future] [data-nvl-row]:first-child [data-nvl-body]');
    await v.press('next'); await v.shows(/날씨/);
    const [start, middle, end] = await p.locator('[data-nvl-current]').evaluate(row => {
      const text = row.querySelector('[data-vn-text]'), page = row.closest('[data-nvl-page]');
      const animations = page.getAnimations({ subtree: true });
      const lines = [...page.querySelectorAll('[data-nvl-body]')];
      const duration = animations.find(a => a.animationName === 'vn-history-rise').effect.getTiming().duration;
      return [0, .5, 1].map(t => {
        for (const animation of animations) animation.currentTime = duration * t;
        return { y: row.getBoundingClientRect().y, widths: lines.map(line => line.getBoundingClientRect().width),
          first: Number(getComputedStyle(text.firstElementChild).opacity),
          last: Number(getComputedStyle(text.lastElementChild).opacity),
          haze: Number(getComputedStyle(row.querySelector('[data-nvl-haze]') ?? row).opacity) };
      });
    });
    assert.ok(Math.abs(upcoming.y - start.y) < 1, JSON.stringify({ upcoming, start }));
    assert.ok(start.y > middle.y && middle.y > end.y);
    assert.equal(start.widths.length, 3);
    for (const point of [start, middle, end]) {
      assert.deepEqual(point.widths, Array(3).fill(end.widths[1]));
    }
    assert.ok(middle.first < .9 && middle.first > middle.last && middle.last > .1, JSON.stringify(middle));
    assert.ok(start.haze === .15 && middle.haze > 0 && middle.haze < start.haze && end.haze === 0);
    assert.equal(end.last, 1);
    for (const preview of [true, false]) {
      await p.evaluate(nvlPreview => window.saveViewerPrefs({ nvlPreview }), preview);
      await p.waitForFunction(show => !!document.querySelector('[data-nvl-future]') === show, preview);
      const old = await v.rect('[data-nvl-history] [data-nvl-body]');
      const label = await v.rect('[data-nvl-current] [data-nvl-name]');
      const colon = await v.rect('[data-nvl-current] [data-nvl-colon]');
      const color = await p.locator('[data-nvl-current] [data-nvl-name]').evaluate(el => getComputedStyle(el).color);
      await v.press('prev'); await v.shows(/잠깐만/);
      const leaving = p.locator('[data-nvl-spacer]');
      assert.equal(await leaving.textContent(), '오미선:');
      const samples = await leaving.evaluate(el => {
        const animations = el.closest('[data-nvl-page]').getAnimations({ subtree: true });
        const duration = animations.find(a => a.animationName === 'vn-history-rise').effect.getTiming().duration;
        const frames = [0, 100, duration / 2, duration].map(ms => {
          for (const a of animations) a.currentTime = ms;
          const [name, colon] = el.children;
          return { alpha: Number(getComputedStyle(el).opacity), color: getComputedStyle(name).color,
            pos: [name, colon].map(item => { const { x, y } = item.getBoundingClientRect(); return { x, y }; }) };
        });
        for (const a of animations) a.currentTime = 0;
        return frames;
      });
      assert.equal(samples[0].color, color);
      for (const [i, before] of [label, colon].entries()) {
        assert.ok(Math.abs(samples[0].pos[i].x - before.x) < 1 && Math.abs(samples[0].pos[i].y - before.y) < 1);
        assert.ok(samples[1].pos[i].y > before.y);
      }
      assert.ok(samples[1].alpha > .85 && samples[1].alpha < 1);
      assert.ok(samples[2].alpha > 0 && samples[2].alpha < samples[1].alpha);
      assert.equal(samples[3].alpha, 0);
      const back = await p.locator('[data-nvl-current]').evaluate(row => {
        const animations = row.closest('[data-nvl-page]').getAnimations({ subtree: true });
        return [0, .5, 1].map(t => {
          const step = animations.find(a => a.animationName === 'vn-history-rise').effect.getTiming().duration;
          for (const a of animations) a.currentTime = step * t;
          const letters = [...row.querySelectorAll('[data-vn-text] span')];
          return { y: row.getBoundingClientRect().y, letters: letters.map(el => Number(getComputedStyle(el).opacity)) };
        });
      });
      assert.ok(Math.abs(back[0].y - old.y) < 1, JSON.stringify({ old, back }));
      assert.ok(back[0].y < back[1].y && back[1].y < back[2].y);
      assert.ok(back[0].letters.length > 1);
      assert.ok(back[0].letters.every(alpha => alpha === .52));
      assert.ok(back[1].letters[0] > back[1].letters.at(-1) && back[1].letters.at(-1) > .52);
      assert.ok(back[2].letters.every(alpha => alpha === 1));
      if (preview) {
        await v.press('next'); await v.shows(/날씨/);
        await p.evaluate(() => document.querySelector('[data-nvl-page]').getAnimations({ subtree: true }).forEach(a => a.finish()));
      }
    }
  } finally { await browser.close(); }
});

test('NVL turns a full page in either direction without revealing future lines', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const v = await viewerOn(browser, Array.from({ length: 32 }, (_, i) => '하린: "문장 ' + (i + 1) + '입니다."'));
    await v.press('nvl');
    const lines = v.page.locator('[data-nvl-body]');
    await v.page.waitForSelector('[data-nvl-page]');
    assert.equal(await lines.count(), 1);
    await v.press('last'); await v.shows(/32입니다/);
    const last = await lines.allTextContents();
    assert.ok(last.length > 1 && last.length < 32);
    assert.ok(await v.page.locator('[data-nvl-page]').evaluate(el => el.scrollHeight <= el.clientHeight + 1));
    await v.press('prev'); await v.shows(/31입니다/);
    assert.deepEqual(await lines.allTextContents(), last.slice(0, -1));
    await v.press('first'); await v.shows(/문장 1입니다/);
    assert.equal(await lines.count(), 1);
    assert.deepEqual(v.errors, []);
  } finally { await browser.close(); }
});

test('NVL dialogue stays over a centered size 4 illustration, with a bare stage on demand', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const v = await viewerOn(browser, ['하린: "사진이야."', '[[@inray::card9::inxshot_pic::832::1216]]', '오미선: "마음에 들어."', '한참 사진을 바라봤다.', '오미선: "고마워."', '하린: "다행이야."']);
    const p = v.page;
    await v.shows(/사진이야/);
    await p.evaluate(() => window.saveViewerPrefs({ cgSize: 4 }));
    await v.press('nvl'); await p.waitForSelector('[data-nvl-page]');
    await v.press('next'); await v.pictureIs('big');
    await p.waitForSelector('[data-nvl-page]', { state: 'hidden' });
    await v.press('next'); await v.shows(/마음에/);
    await v.press('next'); await v.shows(/한참/);
    await v.press('next'); await v.shows(/고마워/);
    await p.waitForTimeout(550);
    const img = await v.rect('[x-vn-cg]'), line = await v.rect('[data-nvl-current] [data-nvl-body]');
    assert.ok(img.width > v.frame.width * .8);
    const x = v.frame.x + v.frame.width / 2, y = Math.max(line.y + line.height / 2, img.y + 1);
    assert.ok(y < line.y + line.height && y < img.y + img.height);
    assert.ok(await p.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-nvl-body]'), [x, y]));
    await v.press('hidebox'); await p.waitForSelector('[data-nvl-page]', { state: 'hidden' });
    await v.pictureIs('big');
    await v.press('hidebox'); await p.waitForSelector('[data-nvl-page]');
    await p.mouse.click(x, y); await v.shows(/다행이야/);
    assert.deepEqual(v.errors, []);
  } finally { await browser.close(); }
});

test('옴니 뷰어 over a restricted SafeDOM: risu64 난독 — off, a [base64] word shows as written; on, as its word, and its line is kept though the chat shows it hidden', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const v = await viewerOn(browser, ['하린: "[7IKs6rO8] 먹을래?"', '오미선: "응, 하나만."']);
    await v.shows(/\[7IKs6rO8\] 먹을래/);
    await v.page.evaluate(() => window.saveViewerPrefs({ revealBase64: true }));
    await v.page.waitForTimeout(300); await v.press('msgs'); await v.page.waitForTimeout(450); await v.press('newest');
    // Matched against the chat as drawn ([7IKs6rO8]) first: revealed before that, the line was no line the chat shows.
    await v.shows(/사과 먹을래/);
    await v.page.waitForTimeout(300); await v.page.keyboard.press('ArrowRight');
    await v.shows(/하나만/);
    assert.deepEqual(v.errors, []);
  } finally { await browser.close(); }
});

test('옴니 뷰어 over a restricted SafeDOM: a reply that ends on its picture can still be left — the picture folds on a tap, ◀ and a swipe go back, ✕ closes', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const v = await viewerOn(browser, ['하린: "이거 봐, 오늘 찍었어."', '오미선: "와, 예쁘다."', '[[@inray::card9::inxshot_pic::832::1216]]']);
    await v.shows(/이거 봐/);
    const toPicture = async () => { await v.tapUntil(async () => await v.picture() === 'big'); await v.pictureIs('big'); await v.page.waitForTimeout(600); };
    await toPicture();
    assert.equal(await v.page.locator('[x-omni-vn] [data-vn-end]').count(), 1, 'the end of the story so far: its cue under the picture');
    // The two who spoke stand dimmed behind it: the picture is drawn over them (a person once stood over it).
    assert.equal(await v.page.locator('[x-omni-vn] [x-vn-p]').evaluateAll(n => n.filter(p => getComputedStyle(p).display !== 'none').length), 2);
    assert.equal(await v.onTopOfPicture(), 'picture');
    // A tap on the picture that ends the story so far folds it (there is no next scene to go on to).
    await v.page.mouse.click(v.frame.x + v.frame.width / 2, v.frame.y + v.frame.height * 0.4);
    await v.pictureIs('folded');
    // Folded, its thumb at the top is over the people too (a head stood over it).
    await v.page.waitForTimeout(400);
    assert.equal(await v.onTopOfPicture(), 'picture', 'the folded thumb over the people');
    // ◀ goes back to the line before it.
    await v.page.waitForTimeout(400);
    await v.press('prev');
    await v.shows(/와, 예쁘다/);
    // On to the picture again (it opens big as the reply ends on it): a swipe down goes back, also one that starts
    // low, over the box a picture hides (a drag there selects only a shown line).
    await toPicture();
    const box = await v.rect('[x-omni-vn] [data-vn-box]');
    const x = box.x + box.width / 2, from = box.y + 14;
    await v.page.mouse.move(x, from); await v.page.mouse.down();
    await v.page.mouse.move(x, from + 60, { steps: 4 }); await v.page.mouse.move(x, from + 110, { steps: 4 }); await v.page.mouse.up();
    await v.shows(/와, 예쁘다|이거 봐/);
    // And ✕ closes, from the picture too.
    await toPicture();
    await v.press('close');
    await v.page.waitForFunction(() => !window.viewerOpen());
    assert.equal(await v.page.locator('[x-omni-vn]').count(), 0);
    assert.deepEqual(v.errors, []);
  } finally { await browser.close(); }
});

test('옴니 뷰어 over a restricted SafeDOM: from any picture ◀ and ← go back — a picture shown big folds away with the step, and the full-screen sheet once shown takes no tap meant for ◀', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const v = await viewerOn(browser, ['하린: "첫 줄이야."', '[[@inray::card9::inxshot_pic::832::1216]]', '오미선: "그림 다음 줄."', '하린: "마지막 줄."']);
    await v.shows(/첫 줄/);
    // Past the picture to the last line: it waits folded at the top.
    await v.tapUntil(async () => /마지막 줄/.test(await v.text()));
    await v.pictureIs('folded');
    // Shown big again from its thumb, then ◀: the line before, with the picture folded away (not still over it).
    const thumb = async () => { await v.page.waitForTimeout(600); const r = await v.rect('[x-omni-vn] img[x-vn-cg]'); await v.page.mouse.click(r.x + r.width / 2, r.y + r.height / 2); await v.pictureIs('big'); await v.page.waitForTimeout(400); };
    await thumb();
    await v.press('prev');
    await v.shows(/그림 다음 줄/);
    await v.pictureIs('folded');
    // The line is in sight (the box fades back in).
    await v.page.waitForFunction(() => getComputedStyle(document.querySelector('[x-omni-vn] [data-vn-box]')).opacity === '1');
    // Shown big again, then ←: back too (it once only folded the picture), here onto the picture's own scene.
    await thumb();
    await v.page.keyboard.press('ArrowLeft');
    await v.page.waitForFunction(() => /^"2 \//.test(getComputedStyle(document.querySelector('[x-omni-vn] [data-vn-box]'), '::after').content));
    await v.pictureIs('big');
    // ← from the picture's own scene: the line before it.
    await v.page.waitForTimeout(400);
    await v.page.keyboard.press('ArrowLeft');
    await v.shows(/첫 줄/);
    await v.pictureIs('none');
    // The full-screen sheet (◀ 🔍 ▶ 닫기, without Omni's 크게보기), shown and closed: afterwards the menu's ◀ is ◀ again.
    await v.tapUntil(async () => /마지막 줄/.test(await v.text()));
    await thumb();
    await v.press('cgfull');
    await v.page.waitForFunction(() => getComputedStyle(document.querySelector('[x-omni-vn] [data-vn-dock]')).display === 'grid');
    // Left by a tap on the picture (it folds straight away): the sheet's buttons were last where ◀ is.
    await v.page.waitForTimeout(300);
    await v.page.mouse.click(v.frame.x + v.frame.width / 2, v.frame.y + v.frame.height * 0.3);
    await v.page.waitForFunction(() => getComputedStyle(document.querySelector('[x-omni-vn] [data-vn-dock]')).display === 'none');
    await v.pictureIs('folded');
    await v.page.waitForTimeout(400);
    await v.press('prev');
    await v.shows(/그림 다음 줄/);
    await v.pictureIs('folded');
    assert.deepEqual(v.errors, []);
  } finally { await browser.close(); }
});

test('옴니 뷰어 over a restricted SafeDOM: a picture the chat does not show is passed over the way the reader goes — ◀ from the last picture gets past it', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    // Two pictures end the reply; the chat draws only the last (the first has no image there to show).
    const v = await viewerOn(browser, ['하린: "앞 줄이야."', '[[@inray::card8::inxshot_gone::832::1216]]', '[[@inray::card9::inxshot_pic::832::1216]]']);
    await v.shows(/앞 줄/);
    await v.tapUntil(async () => await v.picture() === 'big');
    await v.page.waitForFunction(() => /^"3 \/ 3"/.test(getComputedStyle(document.querySelector('[x-omni-vn] [data-vn-box]'), '::after').content));
    await v.page.waitForTimeout(600);
    // ◀: past the picture it cannot show, back to the line (it bounced forward to the last picture, for good).
    await v.press('prev');
    await v.shows(/앞 줄/);
    await v.page.waitForFunction(() => /^"1 \/ 3"/.test(getComputedStyle(document.querySelector('[x-omni-vn] [data-vn-box]'), '::after').content));
    // And ← from the last picture too.
    await v.tapUntil(async () => await v.picture() === 'big');
    await v.page.waitForTimeout(600);
    await v.page.keyboard.press('ArrowLeft');
    await v.page.waitForFunction(() => /^"1 \/ 3"/.test(getComputedStyle(document.querySelector('[x-omni-vn] [data-vn-box]'), '::after').content));
    assert.deepEqual(v.errors, []);
  } finally { await browser.close(); }
});

test('옴니 뷰어 over a restricted SafeDOM: the stage — one quiet longer than 말한 뒤 남는 줄 (three lines unless set) steps off, nobody stands ahead of their line, and where people overlap the last to speak stands in front', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const v = await viewerOn(browser, ['오미선: "왔어?"', '하린: "응, 방금 왔어."', '문이 열렸다.', '바람이 불었다.', '창밖이 어두워졌다.', '비가 내리기 시작했다.', '하린: "벌써 이렇게 늦었네."']);
    /** Who stands, by name, with how far forward (z-index). */
    const standing = () => v.page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[x-omni-vn] [x-vn-p]')].filter(n => getComputedStyle(n).display !== 'none').map(n => [n.querySelector('b')?.textContent, Number(getComputedStyle(n).zIndex)])));
    const step = async re => { await v.tapUntil(async () => re.test(await v.text())); await v.shows(re); await v.page.waitForTimeout(150); };
    await v.shows(/왔어/);
    assert.deepEqual(Object.keys(await standing()), ['오미선']);
    await step(/방금 왔어/);
    assert.deepEqual(await standing(), { 오미선: 2, 하린: 3 }, 'the speaker in front');
    await step(/문이 열렸다/);
    assert.deepEqual(await standing(), { 오미선: 2, 하린: 3 }, 'narration: who spoke last stays in front');
    await step(/바람이 불었다/);
    assert.deepEqual(await standing(), { 오미선: 2, 하린: 3 }, 'three lines by default: 오미선, quiet three lines, still stands');
    await step(/창밖이/);
    assert.deepEqual(Object.keys(await standing()), ['하린'], '오미선, quiet four lines: off; 하린 spoke three lines ago');
    await step(/비가 내리기/);
    assert.deepEqual(await standing(), {}, '하린 speaks next, and is not there before it (that told who would speak)');
    await step(/벌써 이렇게/);
    assert.deepEqual(await standing(), { 하린: 3 }, 'back with her line');
    // 뷰어 설정's 말한 뒤 남는 줄: one line, and 하린 is off three lines after hers; 답장 끝까지, and nobody steps off.
    await v.page.evaluate(() => window.saveViewerPrefs({ stageReach: 1 }));
    for (const back of [/비가 내리기/, /창밖이/]) { await v.page.waitForTimeout(300); await v.page.keyboard.press('ArrowLeft'); await v.shows(back); }
    await v.page.waitForTimeout(150);
    assert.deepEqual(await standing(), {}, 'one line: nobody within it');
    await v.page.evaluate(() => window.saveViewerPrefs({ stageReach: 0 }));
    await step(/비가 내리기/);
    assert.deepEqual(await standing(), { 오미선: 2, 하린: 3 }, '답장 끝까지: everyone who spoke stays');
    assert.deepEqual(v.errors, []);
  } finally { await browser.close(); }
});

test('옴니 뷰어 over a restricted SafeDOM: a picture as it first comes up has its bar too — ▲ 접기 goes on, full screen goes back to it', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const v = await viewerOn(browser, ['하린: "첫 줄이야."', '[[@inray::card9::inxshot_pic::832::1216]]', '오미선: "그림 다음 줄."', '하린: "마지막 줄."']);
    const count = () => v.page.evaluate(() => getComputedStyle(document.querySelector('[x-omni-vn] [data-vn-box]'), '::after').content);
    const barUp = () => v.page.evaluate(() => ['cgfull', 'cgroll', 'cgtags', 'cgclose'].map(act => getComputedStyle(document.querySelector(`[x-omni-vn] [data-vn-act="${act}"]`)).display !== 'none'));
    await v.shows(/첫 줄/);
    await v.tapUntil(async () => await v.picture() === 'big');
    assert.match(await count(), /^"2 \//, "the picture's own scene");
    assert.deepEqual(await barUp(), [true, true, true, true], '⛶ 🎲 🔮 ▲ as it first comes up, not only shown again from its thumb');
    // ⛶ (the viewer's own full screen, without Omni's 크게보기) and back: its own scene again, big, the bar up.
    await v.page.waitForTimeout(500);
    await v.press('cgfull');
    await v.page.waitForFunction(() => getComputedStyle(document.querySelector('[x-omni-vn] [data-vn-dock]')).display === 'grid');
    await v.page.waitForTimeout(300);
    await v.press('cgback');
    await v.page.waitForFunction(() => getComputedStyle(document.querySelector('[x-omni-vn] [data-vn-dock]')).display === 'none');
    await v.pictureIs('big');
    assert.match(await count(), /^"2 \//);
    assert.deepEqual(await barUp(), [true, true, true, true]);
    // Left by a tap on it, full screen goes back there too (folded, the box would show the line before it).
    await v.page.waitForTimeout(300);
    await v.press('cgfull');
    await v.page.waitForFunction(() => getComputedStyle(document.querySelector('[x-omni-vn] [data-vn-dock]')).display === 'grid');
    await v.page.waitForTimeout(300);
    await v.page.mouse.click(v.frame.x + v.frame.width / 2, v.frame.y + v.frame.height * 0.3);
    await v.page.waitForFunction(() => getComputedStyle(document.querySelector('[x-omni-vn] [data-vn-dock]')).display === 'none');
    await v.pictureIs('big');
    assert.match(await count(), /^"2 \//);
    // Omni's own 크게보기 (stubbed), opened there and closed: back to the same scene, big.
    await v.page.evaluate(() => { window.__OMNI_INSPECT_SHOT__ = async () => { window.inspecting = true; return true; }; window.__OMNI_INSPECT_OPEN__ = () => window.inspecting === true; });
    await v.page.waitForTimeout(300);
    await v.press('cgfull');
    await v.page.waitForFunction(() => window.inspecting === true);
    await v.page.waitForTimeout(400);
    await v.page.evaluate(() => { window.inspecting = false; });
    await v.page.waitForTimeout(900);
    await v.pictureIs('big');
    assert.match(await count(), /^"2 \//);
    // ▲ 접기 there folds it as a tap does: the reading goes on, the picture at the top.
    await v.page.waitForTimeout(500);
    await v.press('cgclose');
    await v.shows(/그림 다음 줄/);
    await v.pictureIs('folded');
    assert.deepEqual(v.errors, []);
  } finally { await browser.close(); }
});

test('옴니 뷰어 over a restricted SafeDOM: a picture the chat does not draw (an older reply) is read from its own file, once', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    // card7's picture is in no chat image (Risu draws only the newest messages): only its file has it.
    const v = await viewerOn(browser, ['하린: "옛날 그림이야."', '[[@inray::card7::inxshot_old::832::1216]]', '하린: "그 다음 줄."'], { card7: 'assets/old.png' });
    await v.shows(/옛날 그림/);
    await v.tapUntil(async () => await v.picture() === 'big');
    assert.match(await v.page.evaluate(() => document.querySelector('[x-omni-vn] img[x-vn-cg]').getAttribute('src')), /^data:image\//, 'the file, fitted and sent once');
    await v.page.waitForTimeout(500);
    await v.tapUntil(async () => /그 다음 줄/.test(await v.text()));
    await v.pictureIs('folded');
    assert.equal(await v.page.locator('[x-omni-vn] img[x-vn-cg]').count(), 1, 'read once: the same picture folds');
    assert.deepEqual(v.errors, []);
  } finally { await browser.close(); }
});

test('옴니 뷰어 over a restricted SafeDOM: the top bar keeps the clock of the line on screen — a time skip once passed, and an earlier reply\'s own when turned back to', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const v = await viewerOn(browser, ['[3월 2일 ◆ 오후 4시 ◆ 카페]', '오미선: "왔어? 오늘은 일찍 왔네."', '[오후 9시 ◆ 집]', '하린: "벌써 밤이네, 들어가자."'], {},
      '[3월 1일 ◆ 밤 ◆ 집]\n하린: "어제는 비가 왔지."');
    const clockIs = want => v.page.waitForFunction(want => (document.querySelector('[x-omni-vn] [data-vn-clock]')?.textContent || '') === want, want);
    await v.shows(/일찍 왔네/);
    await clockIs('3월 2일 · 오후 4시 · 카페');
    await v.tapUntil(async () => /들어가자/.test(await v.text()));
    await clockIs('오후 9시 · 집');
    await v.page.waitForTimeout(400);
    await v.press('prev');
    await v.shows(/일찍 왔네/);
    await clockIs('3월 2일 · 오후 4시 · 카페');
    // ◀ from the reply's first line: the reply before, with its own clock (it was the one shown at opening, once).
    await v.page.waitForTimeout(400);
    await v.press('prev');
    await v.shows(/비가 왔지/);
    await clockIs('3월 1일 · 밤 · 집');
    assert.equal(await v.page.evaluate(() => /\[오후 9시/.test(document.querySelector('[x-omni-vn] [data-vn-log]')?.textContent || '')), false, 'a clock line is never a scene');
    assert.deepEqual(v.errors, []);
  } finally { await browser.close(); }
});

test('옴니 뷰어 over a restricted SafeDOM: a second tap on the selected name over a line opens that person\'s TTS 캐릭터 sheet — the spinner until it is up; the viewer stays open beneath it, on the same line', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const v = await viewerOn(browser, ['오미선: "왔어? 오늘은 일찍 왔네."', '하린: "응, 수업이 빨리 끝났어."']);
    // The settings window as the frozen UI makes it: opened on a tab, its flag, its ✕. Its mount takes the ask a moment later.
    await v.page.evaluate(() => {
      window.settingsUp = false; window.asked = [];
      window.__OMNI_TTS_SETTINGS_OPEN__ = () => window.settingsUp;
      window.__OMNI_OPEN_TTS__ = async () => {
        window.settingsUp = true;
        setTimeout(() => { const ask = window.takeSoundFocus(); window.asked.push(ask); ask?.shown?.(); }, 900);
      };
      // Its ✕ tells the viewer it closed, as the frozen UI's settings close does (__OMNI_SETTINGS_CLOSED__).
      const close = document.createElement('button'); close.id = 'nx-close'; close.onclick = () => { window.settingsUp = false; window.__OMNI_SETTINGS_CLOSED__?.(); }; document.body.append(close);
      // The window is Risu's plugin frame over the viewer: the viewer is never closed and opened again for it.
      window.everClosed = false; setInterval(() => { if (!window.viewerOpen()) window.everClosed = true; }, 20);
    });
    const tapName = async () => { const r = await v.rect('[x-omni-vn] [data-vn-name]'); await v.page.mouse.click(r.x + r.width / 2, r.y + r.height / 2); };
    await v.shows(/일찍 왔네/);
    await v.page.waitForTimeout(500);
    await tapName();
    await v.page.waitForTimeout(120);
    assert.equal(await v.page.evaluate(() => window.settingsUp), false);
    assert.equal(await v.page.locator('[data-vn-name]').evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
    await tapName();
    await v.page.waitForFunction(() => getComputedStyle(document.querySelector('[x-omni-vn] [data-vn-busy]')).display !== 'none', null, { timeout: 800 });
    assert.equal(await v.page.evaluate(() => window.viewerOpen()), true, 'the viewer stays up, its spinner turning, until the sheet is');
    await v.page.waitForFunction(() => window.asked.length === 1);
    const ask = await v.page.evaluate(() => { const { panel, search, sheet } = window.asked[0]; return { panel, search, sheet }; });
    assert.deepEqual(ask, { panel: 'tts-characters', search: '오미선', sheet: { id: 't-misun', name: '오미선' } });
    // The sheet closed for good: the window goes as by its ✕, and the viewer is where it was.
    await v.page.evaluate(() => window.asked[0].done());
    await v.page.waitForFunction(() => !window.settingsUp);
    assert.equal(await v.page.evaluate(() => window.viewerOpen() && /일찍 왔네/.test(document.querySelector('[x-omni-vn] [data-vn-text]')?.textContent || '')), true, 'the settings window closed with it, the viewer on the same line');
    // The window closed instead (its ✕): the same.
    await v.page.waitForTimeout(700);
    await tapName();
    await tapName();
    await v.page.waitForFunction(() => window.asked.length === 2);
    await v.page.evaluate(() => document.getElementById('nx-close').click());
    assert.equal(await v.page.evaluate(() => window.viewerOpen() && /일찍 왔네/.test(document.querySelector('[x-omni-vn] [data-vn-text]')?.textContent || '')), true);
    assert.equal(await v.page.evaluate(() => window.everClosed), false, 'never closed for the window (that re-picked the BGM and dropped the stream\'s pictures)');
    // Off the name, a tap still turns the line.
    await v.page.waitForTimeout(700);
    await v.tapUntil(async () => /수업이/.test(await v.text()));
    assert.equal(await v.page.evaluate(() => window.asked.length), 2);
    assert.deepEqual(v.errors, []);
  } finally { await browser.close(); }
});

test('옴니 뷰어 over a restricted SafeDOM: 삽화\'s list holds all ten pictures and scrolls, and a tile tapped after it has is the one under the finger', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    // Ten: the list once stopped at six, and the rest looked cut off below.
    const shots = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap(n => [`하린: "${n}번째 줄."`, `[[@inray::card${n}::inxshot_${n}::832::1216]]`]);
    const v = await viewerOn(browser, [...shots, '오미선: "끝."']);
    await v.shows(/번째 줄|끝/);
    await v.press('strip');
    await v.page.waitForFunction(() => document.querySelectorAll('[x-omni-vn] [data-vn-strip] [x-vn-thumb]').length === 10);
    await v.page.waitForTimeout(500);
    const strip = await v.rect('[x-omni-vn] [data-vn-strip]');
    assert.ok(await v.page.evaluate(() => { const n = document.querySelector('[x-omni-vn] [data-vn-strip]'); return n.scrollHeight > n.clientHeight + 20; }), 'more tiles than the panel shows');
    await v.page.mouse.move(strip.x + strip.width / 2, strip.y + strip.height / 2);
    await v.page.mouse.wheel(0, 3000);
    const atEnd = () => v.page.waitForFunction(() => { const n = document.querySelector('[x-omni-vn] [data-vn-strip]'); return n.scrollTop > 0 && n.scrollTop + n.clientHeight >= n.scrollHeight - 1; });
    await atEnd();
    // A finger too: the browser's own touch scrolling, on a page that also listens for taps.
    const cdp = await v.page.context().newCDPSession(v.page);
    const swipe = async direction => {
      const x = strip.x + strip.width / 2, from = strip.y + strip.height / 2, finger = y => [{ x, y, id: 1 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: finger(from) });
      for (let moved = 12; moved <= 240; moved += 12) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: finger(from + direction * moved) }); await v.page.waitForTimeout(16); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    // A long list takes more than one swipe each way.
    const scrollTop = () => v.page.evaluate(() => document.querySelector('[x-omni-vn] [data-vn-strip]').scrollTop);
    const bottom = () => v.page.evaluate(() => { const n = document.querySelector('[x-omni-vn] [data-vn-strip]'); return n.scrollTop + n.clientHeight >= n.scrollHeight - 1; });
    for (let i = 0; i < 8 && await scrollTop() > 0; i++) { await swipe(1); await v.page.waitForTimeout(250); }
    assert.equal(await scrollTop(), 0, 'a finger brings it back to the top');
    for (let i = 0; i < 8 && !await bottom(); i++) { await swipe(-1); await v.page.waitForTimeout(250); }
    await atEnd();
    await v.page.waitForTimeout(300);
    assert.match(await v.page.evaluate(() => (document.querySelector('[x-omni-vn-style="scene"]')?.textContent || '').includes('[data-vn-strip]{translate:0 0}') ? 'open' : 'closed'), /open/, 'a swipe on the list is no tap: it stays open');
    const last = await v.page.locator('[x-omni-vn] [data-vn-strip] [x-vn-thumb]').last().boundingBox();
    await v.page.mouse.click(last.x + last.width / 2, last.y + last.height / 2);
    await v.page.waitForFunction(() => !/\[data-vn-strip\]\{translate:0 0/.test(document.querySelector('[x-omni-vn-style="scene"]')?.textContent || ''));
    // The tenth picture's place: the twentieth scene, not that of the tile that stood there before the scroll.
    await v.page.waitForFunction(() => /^"20 \//.test(getComputedStyle(document.querySelector('[x-omni-vn] [data-vn-box]'), '::after').content));
    assert.deepEqual(v.errors, []);
  } finally { await browser.close(); }
});

test('옴니 뷰어 over a restricted SafeDOM: a long line shows whole and grows the box until all of it shows (it was cut off below, out of reach); the next short one takes it back, and the name rides on top', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const long = '야청이 오른손에 쥐고 있던 파란색 무늬의 수퍼볼을 입술 가까이 가져다 대며 윙크하더니, 유려한 투구 폼으로 코트 한가운데를 향해 힘차게 던져 올렸다.';
    const v = await viewerOn(browser, [`하린: "${long} ${long}"`, `${long} ${long}`, '오미선: "와, 높다."']);
    await v.page.evaluate(() => {
      window.settingsUp = false; window.asked = [];
      window.__OMNI_TTS_SETTINGS_OPEN__ = () => window.settingsUp;
      window.__OMNI_OPEN_TTS__ = async () => { window.settingsUp = true; setTimeout(() => { const ask = window.takeSoundFocus(); window.asked.push(ask); ask?.shown?.(); }, 300); };
    });
    /** Once the line has come in: all of it inside the box's text, nothing left below it. */
    const whole = () => v.page.waitForFunction(() => {
      const text = document.querySelector('[x-omni-vn] [data-vn-text]');
      return !!text?.textContent && getComputedStyle(text).opacity === '1';
    }).then(() => v.page.evaluate(() => {
      const text = document.querySelector('[x-omni-vn] [data-vn-text]'), area = text.getBoundingClientRect(), all = document.createRange();
      all.selectNodeContents(text);
      const last = all.getBoundingClientRect();
      return { fits: text.scrollHeight <= text.clientHeight + 1 && last.bottom <= area.bottom + 1, box: Math.round(document.querySelector('[x-omni-vn] [data-vn-box]').getBoundingClientRect().height) };
    }));
    await v.shows(/야청이/);
    const spoken = await whole();
    assert.equal(spoken.fits, true, 'the long line whole in its box');
    // The name rose with the box's top: a tap on it, where it is now, opens that person's sheet.
    await v.page.waitForTimeout(600);
    const plate = await v.rect('[x-omni-vn] [data-vn-name]');
    await v.page.mouse.click(plate.x + plate.width / 2, plate.y + plate.height / 2);
    await v.page.mouse.click(plate.x + plate.width / 2, plate.y + plate.height / 2);
    await v.page.waitForFunction(() => window.asked.length === 1);
    assert.equal(await v.page.evaluate(() => window.asked[0].sheet.name), '하린');
    await v.page.evaluate(() => window.asked[0].done());
    await v.page.waitForFunction(() => window.viewerOpen() && /야청이/.test(document.querySelector('[x-omni-vn] [data-vn-text]')?.textContent || ''));
    await v.page.waitForTimeout(600);
    await v.tapUntil(async () => !/하린/.test(await v.page.evaluate(() => document.querySelector('[x-omni-vn] [data-vn-name]')?.textContent || '')) && /야청이/.test(await v.text()));
    assert.equal((await whole()).fits, true, 'the long narration whole too');
    await v.page.waitForTimeout(600);
    await v.tapUntil(async () => /높다/.test(await v.text()));
    const short = await whole();
    assert.ok(short.box < spoken.box, `a short line takes the box back: ${short.box} < ${spoken.box}`);
    await v.page.waitForTimeout(600);
    const back = await v.rect('[x-omni-vn] [data-vn-name]');
    assert.ok(back.y > plate.y + 40, 'its name sits lower again');
    await v.page.mouse.click(back.x + back.width / 2, back.y + back.height / 2);
    await v.page.mouse.click(back.x + back.width / 2, back.y + back.height / 2);
    await v.page.waitForFunction(() => window.asked.length === 2);
    assert.equal(await v.page.evaluate(() => window.asked[1].sheet.name), '오미선', 'and opens after selection there');
    assert.deepEqual(v.errors, []);
  } finally { await browser.close(); }
});

// 이전 버튼 타일 (뷰어 설정): on a phone the next line is a tap anywhere, the one before a small ◀ at the box's foot. A
// floating 이전 tile on the stage is a step back too, dragged anywhere; its place is kept.
test('옴니 뷰어 over a restricted SafeDOM: 이전 버튼 타일 — off, none; on, a tile on the stage: a tap goes a line back, a drag moves it (no step), its place kept', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const v = await viewerOn(browser, ['하린: "첫째 줄이야."', '오미선: "둘째 줄이야."', '하린: "셋째 줄이야."']);
    const tile = '[x-omni-vn] [data-vn-act="back"]';
    const shown = () => v.page.evaluate(s => getComputedStyle(document.querySelector(s)).display !== 'none', tile);
    await v.shows(/첫째/);
    assert.equal(await shown(), false, 'off: no tile');
    // Switched on: up with the next line, saying 이전.
    await v.page.evaluate(() => window.saveViewerPrefs({ backTile: true }));
    await v.page.waitForTimeout(300); await v.page.keyboard.press('ArrowRight');
    await v.shows(/둘째/);
    await v.page.waitForFunction(s => getComputedStyle(document.querySelector(s)).display !== 'none', tile);
    assert.match(await v.page.locator(tile).textContent(), /이전/);
    await v.page.waitForTimeout(400);
    // A tap: a line back.
    await v.press('back');
    await v.shows(/첫째/);
    // A drag moves it, and is no step; dropped, it stays there (the settings place it now, its own px let go).
    await v.page.waitForTimeout(400); await v.page.keyboard.press('ArrowRight');
    await v.shows(/둘째/);
    await v.page.waitForTimeout(400);
    const b0 = await v.rect(tile);
    await v.page.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2); await v.page.mouse.down();
    await v.page.mouse.move(b0.x + b0.width / 2 + 45, b0.y + b0.height / 2 - 60, { steps: 5 });
    await v.page.mouse.move(b0.x + b0.width / 2 + 90, b0.y + b0.height / 2 - 120, { steps: 5 }); await v.page.mouse.up();
    await v.page.waitForTimeout(700);
    const b1 = await v.rect(tile);
    assert.ok(Math.abs(b1.x - b0.x - 90) < 8 && Math.abs(b1.y - b0.y + 120) < 8, `moved with the drag: ${JSON.stringify([b0, b1])}`);
    assert.match(await v.text(), /둘째/, 'the drag was no step back');
    assert.equal(await v.page.evaluate(s => document.querySelector(s).getAttribute('style') || '', tile), '', 'placed by the settings, not its own px');
    // A tap where it is now still goes back.
    await v.press('back');
    await v.shows(/첫째/);
    assert.deepEqual(v.errors, []);
  } finally { await browser.close(); }
});
