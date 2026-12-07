import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';

// 갤러리 › 크게 보기 (src/ui2/shot-view.ts): the picture, and the ones beside it in the list by ◀ ▶, ← → and a swipe.
const built = await build({ entryPoints: ['src/ui2/shot-view.ts'], bundle: true, write: false, format: 'iife', globalName: 'ShotView' });
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

test('the gallery picture steps with ← → and its arrows, stops at the ends, and its buttons act on the one shown', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
    await page.addScriptTag({ content: built.outputFiles[0].text });
    await page.evaluate(pixel => {
      window.calls = [];
      window.stars = new Set(['b']);
      window.ShotView.openShotView({
        ids: ['a', 'b', 'c'], at: 1,
        picture: async id => `${pixel}#${id}`,
        label: id => `봇 · 채팅 ${id}`,
        starred: id => window.stars.has(id),
        star: id => { window.stars.has(id) ? window.stars.delete(id) : window.stars.add(id); window.calls.push(['star', id]); },
        save: (id, url) => window.calls.push(['save', id, url.endsWith(`#${id}`)]),
        tags: id => window.calls.push(['tags', id]),
      });
    }, PIXEL);
    const said = () => page.locator('[data-nx-shot-view] span').textContent();
    const shown = () => page.locator('[data-nx-shot-view] img').evaluate(img => img.src.split('#')[1]);
    await page.waitForFunction(() => document.querySelector('[data-nx-shot-view] img')?.src.endsWith('#b'));
    assert.equal(await said(), '2 / 3 · 봇 · 채팅 b', 'which one of how many, and whose');
    assert.equal(await page.locator('[data-act="star"]').textContent(), '★ 즐겨찾기', 'a favourite shows lit');

    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => document.querySelector('[data-nx-shot-view] img')?.src.endsWith('#c'));
    assert.equal(await said(), '3 / 3 · 봇 · 채팅 c');
    await page.keyboard.press('ArrowRight');
    assert.equal(await said(), '3 / 3 · 봇 · 채팅 c', 'the last one: → goes nowhere');
    assert.equal(await page.locator('[data-step="1"]').evaluate(node => node.style.pointerEvents), 'none', 'and its arrow takes no press');

    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.waitForFunction(() => document.querySelector('[data-nx-shot-view] img')?.src.endsWith('#a'));
    assert.equal(await said(), '1 / 3 · 봇 · 채팅 a');
    // The arrows show only while the mouse is over the picture, and a press on one steps.
    assert.equal(await page.locator('[data-step="1"]').evaluate(node => node.style.opacity), '0', 'no mouse over it: no arrow');
    await page.mouse.move(450, 300);
    await page.waitForFunction(() => document.querySelector('[data-nx-shot-view] [data-step="1"]').style.opacity === '0.95');
    assert.equal(await page.locator('[data-step="-1"]').evaluate(node => node.style.opacity), '0', 'nothing before the first: no ‹');
    await page.locator('[data-step="1"]').click();
    await page.waitForFunction(() => document.querySelector('[data-nx-shot-view] img')?.src.endsWith('#b'));
    assert.equal(await shown(), 'b');

    await page.locator('[data-act="star"]').click();
    await page.locator('[data-act="save"]').click();
    await page.locator('[data-act="tags"]').click();
    assert.deepEqual(await page.evaluate(() => window.calls), [['star', 'b'], ['save', 'b', true], ['tags', 'b']]);
    await page.waitForFunction(() => document.querySelector('[data-nx-shot-view] [data-act="star"]').textContent === '☆ 즐겨찾기');

    await page.keyboard.press('Escape');
    assert.equal(await page.locator('[data-nx-shot-view]').count(), 0, 'Esc closes it');
    assert.equal(await page.evaluate(() => window.ShotView.shotViewOpen()), false);
  } finally { await browser.close(); }
});

test('on a phone a swipe steps and the arrows stay, faint', async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
    await page.addScriptTag({ content: built.outputFiles[0].text });
    await page.evaluate(pixel => window.ShotView.openShotView({ ids: ['a', 'b'], at: 0, picture: async id => `${pixel}#${id}`, label: () => '', starred: () => false, star: () => {}, save: () => {} }), PIXEL);
    await page.waitForFunction(() => document.querySelector('[data-nx-shot-view] img')?.src.endsWith('#a'));
    assert.equal(await page.locator('[data-step="1"]').evaluate(node => node.style.opacity), '0.55', 'no hover on a phone: the arrow is always there');
    assert.equal(await page.locator('[data-act="tags"]').count(), 0, 'no 샷 태그 수정 when nothing opens it');
    // A finger dragged left across the picture: the next one.
    await page.evaluate(() => {
      const stage = document.querySelector('[data-nx-shot-view] img').parentElement, fire = (type, x) => stage.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: 300, pointerType: 'touch' }));
      fire('pointerdown', 300); fire('pointerup', 120);
    });
    await page.waitForFunction(() => document.querySelector('[data-nx-shot-view] img')?.src.endsWith('#b'));
    assert.equal(await page.locator('[data-nx-shot-view] span').textContent(), '2 / 2');
  } finally { await browser.close(); }
});
