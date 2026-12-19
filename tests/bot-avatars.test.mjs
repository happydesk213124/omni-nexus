import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { build } from 'esbuild';

test('gallery and other-chat avatars share reads, load on approach and leave the back arrow intact', async () => {
  const bundle = await build({ entryPoints: ['src/ui2/bot-avatars.ts'], bundle: true, write: false, format: 'iife', globalName: 'avatars' });
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.evaluate(() => {
      window.calls = [];
      window.risuai = { readImage: async path => {
        calls.push(path);
        const canvas = document.createElement('canvas');
        canvas.width = 500;
        return (await (await fetch(canvas.toDataURL())).arrayBuffer());
      } };
      window.root = document.body.attachShadow({ mode: 'open' });
      root.innerHTML = '<style>.pic{display:block;height:80px;width:80px}</style>' +
        ['folder:', 'folder:c:one', 'other:bot:one', 'folder:c:two'].map((id, i) =>
          `<button style="display:block;margin-top:${i === 3 ? 2000 : 0}px" class="item" data-arg="${id}"><span class="pic">${i ? '📁' : '‹'}<i class="check">✓</i></span></button>`).join('');
      avatars.avatarRoot(root);
      window.paint = () => avatars.showBotAvatars(new Map([['folder:c:one', 'a'], ['other:bot:one', 'a'], ['folder:c:two', 'b']]));
      paint();
    });
    await page.waitForFunction(() => root.querySelectorAll('.pic[style]').length === 2);
    assert.deepEqual(await page.evaluate(() => [calls, root.querySelector('.pic').textContent, root.querySelectorAll('.check').length]), [['a'], '‹✓', 4]);
    await page.evaluate(() => { paint(); root.lastElementChild.scrollIntoView(); });
    await page.waitForFunction(() => root.lastElementChild.querySelector('.pic').style.backgroundImage);
    assert.deepEqual(await page.evaluate(() => calls), ['a', 'b']);
  } finally { await browser.close(); }
});
