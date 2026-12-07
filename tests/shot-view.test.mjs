import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';

// 갤러리 › 크게 보기 (src/ui2/shot-view.ts): the picture, and the ones beside it in the list by a press on its side,
// ← → and a swipe. No arrow is drawn: a side shows nothing until it is pressed.
const built = await build({ entryPoints: ['src/ui2/shot-view.ts'], bundle: true, write: false, format: 'iife', globalName: 'ShotView' });
const PICTURE = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="100%" height="100%" fill="#725a91"/></svg>');
const launch = () => chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });

test('the gallery picture steps with ← → and a press on its side, stops at the ends, and its buttons act on the one shown', async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
    await page.addScriptTag({ content: built.outputFiles[0].text });
    await page.evaluate(picture => {
      window.calls = [];
      window.stars = new Set(['b']);
      window.ShotView.openShotView({
        ids: ['a', 'b', 'c'], at: 1,
        picture: async id => `${picture}#${id}`,
        label: id => `봇 · 채팅 ${id}`,
        starred: id => window.stars.has(id),
        star: id => { window.stars.has(id) ? window.stars.delete(id) : window.stars.add(id); window.calls.push(['star', id]); },
        save: (id, url) => window.calls.push(['save', id, url.endsWith(`#${id}`)]),
        tags: id => window.calls.push(['tags', id]),
      });
    }, PICTURE);
    const said = async () => [await page.locator('[data-nx-shot-view] header b').textContent(), await page.locator('[data-nx-shot-view] header em').textContent()];
    const shows = id => page.waitForFunction(want => { const img = document.querySelector('[data-nx-shot-view] img'); return img?.src.endsWith('#' + want) && img.complete && img.naturalWidth > 0; }, id);
    const side = by => page.locator(`[data-nx-shot-view] [data-step="${by}"]`);
    await shows('b');
    assert.deepEqual(await said(), ['봇 · 채팅 b', '2 / 3'], 'whose, and which one of how many');
    assert.equal(await page.locator('[data-act="star"]').textContent(), '★ 즐겨찾기', 'a favourite shows lit');

    await page.keyboard.press('ArrowRight');
    await shows('c');
    assert.deepEqual(await said(), ['봇 · 채팅 c', '3 / 3']);
    await page.keyboard.press('ArrowRight');
    assert.deepEqual(await said(), ['봇 · 채팅 c', '3 / 3'], 'the last one: → goes nowhere');
    assert.equal(await side(1).evaluate(node => getComputedStyle(node).display), 'none', 'and no side to press that way');

    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await shows('a');
    assert.deepEqual(await said(), ['봇 · 채팅 a', '1 / 3']);
    assert.equal(await side(-1).evaluate(node => getComputedStyle(node).display), 'none', 'nothing before the first');

    // The ground around the picture closes nothing: a press beside the first picture's left, with nothing that way.
    const picture = await page.locator('[data-nx-shot-view] img').boundingBox();
    await page.mouse.click(picture.x - 60, picture.y + picture.height / 2);
    await page.mouse.click(picture.x + picture.width / 2, picture.y + picture.height / 2);
    assert.equal(await page.locator('[data-nx-shot-view]').count(), 1, 'the ground and the picture close nothing');
    assert.deepEqual(await said(), ['봇 · 채팅 a', '1 / 3']);

    // The right side runs from the picture's own right edge out to the screen's edge, and shows nothing — no arrow,
    // no band — with the mouse over it or not. Its light lies on the picture's edge.
    const [zone, light] = await Promise.all([side(1).boundingBox(), side(1).locator('i').boundingBox()]);
    assert.ok(zone.x < picture.x + picture.width - 40 && Math.abs(zone.x + zone.width - 900) < 1, `from inside the picture's right edge to the screen's: ${JSON.stringify(zone)} / ${JSON.stringify(picture)}`);
    assert.ok(Math.abs(light.x + light.width - (picture.x + picture.width)) < 1 && Math.abs(light.y - picture.y) < 1 && Math.abs(light.height - picture.height) < 1, `the light on the picture's right edge: ${JSON.stringify(light)} / ${JSON.stringify(picture)}`);
    assert.equal(await side(1).textContent(), '', 'no arrow is written on it');
    // On the ground beside the picture, not on the picture: the press that used to close the view.
    await page.mouse.move(picture.x + picture.width + 60, picture.y + picture.height / 2);
    await page.waitForTimeout(300);
    assert.equal(await side(1).evaluate(node => getComputedStyle(node).opacity), '0', 'a mouse over it shows nothing');
    // Pressed, it lights; let go, it fades and the next picture is there.
    await page.mouse.down();
    assert.equal(await side(1).evaluate(node => getComputedStyle(node).opacity), '1', 'pressed: lit at once');
    await page.mouse.up();
    await shows('b');
    await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-nx-shot-view] [data-step="1"]')).opacity === '0');
    assert.deepEqual(await said(), ['봇 · 채팅 b', '2 / 3']);

    await page.locator('[data-act="star"]').click();
    await page.locator('[data-act="save"]').click();
    await page.locator('[data-act="tags"]').click();
    assert.deepEqual(await page.evaluate(() => window.calls), [['star', 'b'], ['save', 'b', true], ['tags', 'b']]);
    await page.waitForFunction(() => document.querySelector('[data-nx-shot-view] [data-act="star"]').textContent === '☆ 즐겨찾기');

    // 닫기 at the foot closes (✕ at the head and Esc do too: below).
    assert.equal(await page.locator('[data-nx-shot-view] footer [data-act="close"]').textContent(), '닫기');
    await page.locator('[data-nx-shot-view] footer [data-act="close"]').click();
    assert.equal(await page.locator('[data-nx-shot-view]').count(), 0, '닫기 closes it');
    assert.equal(await page.evaluate(() => window.ShotView.shotViewOpen()), false);
  } finally { await browser.close(); }
});

test('inside the settings window it is drawn in the shell\'s frame, in the theme\'s colours', async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
    await page.addScriptTag({ content: built.outputFiles[0].text });
    await page.evaluate(picture => {
      // The shell as app.ts mounts it: #nx-ui2, a shadow tree, .u2body; a theme whose colours are not the fallbacks.
      const host = document.createElement('div'); host.id = 'nx-ui2';
      host.attachShadow({ mode: 'open' }).innerHTML = '<style>:host{--bg:#ffffff;--text:#101010;--panel:#eeeeee;--panel-2:#dddddd;--line:#cccccc;--accent:#ff0000;--accent-ink:#00ff00;--mute:#777777}</style><div class="u2body"></div>';
      document.body.appendChild(host);
      window.ShotView.openShotView({ ids: ['a', 'b'], at: 0, picture: async id => `${picture}#${id}`, label: () => '', starred: id => id === 'a', star: () => {}, save: () => {} });
    }, PICTURE);
    const look = await page.evaluate(() => {
      const veil = document.getElementById('nx-ui2').shadowRoot.querySelector('.u2body > [data-nx-shot-view]'), css = node => getComputedStyle(node);
      return veil && { outside: document.querySelectorAll('body > [data-nx-shot-view]').length, tags: veil.querySelectorAll('[data-act="tags"]').length, ground: css(veil).backgroundColor, text: css(veil).color, name: veil.querySelector('header b').textContent,
        star: [css(veil.querySelector('[data-act="star"]')).backgroundColor, css(veil.querySelector('[data-act="star"]')).color], save: css(veil.querySelector('[data-act="save"]')).backgroundColor, line: css(veil.querySelector('footer')).borderTopColor };
    });
    // (No 샷 태그 수정 when nothing opens it.)
    assert.deepEqual(look, { outside: 0, tags: 0, ground: 'rgb(255, 255, 255)', text: 'rgb(16, 16, 16)', name: '크게 보기', star: ['rgb(255, 0, 0)', 'rgb(0, 255, 0)'], save: 'rgb(221, 221, 221)', line: 'rgb(204, 204, 204)' });
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.getElementById('nx-ui2').shadowRoot.querySelectorAll('[data-nx-shot-view]').length), 0, 'Esc closes it');
  } finally { await browser.close(); }
});

test('on a phone a swipe steps, and a side shows nothing until it is tapped', async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
    // A phone's page as Risu serves it: laid out at the screen's own width.
    await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1">');
    await page.addScriptTag({ content: built.outputFiles[0].text });
    await page.evaluate(picture => window.ShotView.openShotView({ ids: ['a', 'b'], at: 0, picture: async id => `${picture}#${id}`, label: () => '', starred: () => false, star: () => {}, save: () => {}, tags: () => {} }), PICTURE);
    const shows = id => page.waitForFunction(want => { const img = document.querySelector('[data-nx-shot-view] img'); return img?.src.endsWith('#' + want) && img.complete && img.naturalWidth > 0; }, id);
    await shows('a');
    assert.equal(await page.locator('[data-step="1"]').evaluate(node => getComputedStyle(node).opacity), '0', 'nothing drawn on the side');
    // A finger dragged left across the picture: the next one.
    await page.evaluate(() => {
      const stage = document.querySelector('[data-nx-shot-view] img').parentElement, fire = (type, x) => stage.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: 300, pointerType: 'touch' }));
      fire('pointerdown', 260); fire('pointerup', 80);
    });
    await shows('b');
    assert.equal(await page.locator('[data-nx-shot-view] header em').textContent(), '2 / 2');
    // A tap on the picture's left side: back.
    const zone = await page.locator('[data-step="-1"]').boundingBox();
    await page.touchscreen.tap(zone.x + zone.width / 2, zone.y + zone.height / 2);
    await shows('a');
    // All four buttons of the foot are inside a narrow screen, tall enough for a finger, their words whole.
    const buttons = await page.evaluate(() => [...document.querySelectorAll('[data-nx-shot-view] footer button')].map(b => ({ ...b.getBoundingClientRect().toJSON(), cut: b.scrollWidth > b.clientWidth + 1, text: b.textContent })));
    assert.deepEqual(buttons.map(b => b.text), ['☆ 즐겨찾기', '저장', '샷 태그 수정', '닫기']);
    for (const b of buttons) assert.ok(b.left >= 0 && b.right <= 320 && b.height >= 36 && !b.cut, JSON.stringify(b));
    // ✕ at the head closes, as a sheet's does.
    await page.locator('[data-nx-shot-view] header [data-act="close"]').tap();
    assert.equal(await page.locator('[data-nx-shot-view]').count(), 0, '✕ closes it');
  } finally { await browser.close(); }
});
