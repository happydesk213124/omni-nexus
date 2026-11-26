import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { crc32, deflateSync } from 'node:zlib';

// A 1×1 PNG, with NovelAI's Comment text chunk or without one.
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body) >>> 0);
  return Buffer.concat([len, body, crc]);
};
const header = Buffer.alloc(13); header.writeUInt32BE(1, 0); header.writeUInt32BE(1, 4); header[8] = 8; header[9] = 6;
const png = comment => Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header),
  ...(comment ? [chunk('tEXt', Buffer.from('Comment\0' + comment, 'latin1'))] : []),
  chunk('IDAT', deflateSync(Buffer.from([0, 200, 80, 80, 255]))), chunk('IEND', Buffer.alloc(0))]).toString('base64');
const shots = {
  'assets/meta.png': png(JSON.stringify({ prompt: 'artist:testpainter, masterpiece, 1girl', uc: 'lowres', scale: 5, cfg_rescale: 0 })),
  'assets/plain.png': png(''),
};

// 스타일 프리셋 in the real settings bundle: NAI5/NAI4.5 marks, JSON 관리, 선택 모드
// (참고컷 생성 one by one, bulk delete) and the "참고컷 없는" search.
const full = await readFile('dist/omninexus.js', 'utf8');
const seam = '  await Qa();';
assert.equal(full.split(seam).length, 2, 'bundle boot seam must match exactly once');
const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
try {
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1280, height: 860 });
  page.on('dialog', dialog => dialog.accept());
  await page.goto('about:blank');
  await page.evaluate(shots => {
    const kv = new Map();
    globalThis.stored = key => structuredClone(kv.get(key));
    const character = { chaId: 'preset-bot', name: 'Preset', chats: [{ id: 'preset-chat', message: [] }], globalLore: [],
      additionalAssets: [['NAI shot', 'assets/meta.png', 'png'], ['Plain art', 'assets/plain.png', 'png']] };
    globalThis.risuai = {
      pluginStorage: { getItem: async k => kv.get(k), setItem: async (k, v) => kv.set(k, v), removeItem: async k => kv.delete(k) },
      getArgument: async () => '', getDatabase: async () => ({ characters: [structuredClone(character)], modules: [] }),
      setDatabase: async () => {}, getCharacterFromIndex: async () => structuredClone(character), setCharacterToIndex: async () => {},
      getChatFromIndex: async () => structuredClone(character.chats[0]), getCharacter: async () => structuredClone(character),
      getCurrentCharacterIndex: async () => 0, getCurrentChatIndex: async () => 0,
      readImage: async key => Uint8Array.from(atob(shots[key]), c => c.charCodeAt(0)),
    };
  }, shots);
  await page.addScriptTag({ type: 'module', content: full.replace(seam, 'await le();await ia();t.lastScope=await Z();globalThis.presetRuntime={t,paint:P,save:pe};') });
  await page.waitForFunction(() => !!globalThis.presetRuntime);
  // Four presets, two of each family, none with a reference shot yet.
  await page.evaluate(async () => {
    const { t } = presetRuntime;
    const presets = ['p1', 'p2', 'p3', 'p4'].map((id, i) => ({ id, name: 'Preset ' + (i + 1), positive: 'tag' + i, negative: '', model_family: i % 2 ? 'v5' : 'v4' }));
    await presetRuntime.save({ card: { ...t.backendSettings.card, presets, active_preset_id: 'p1', custom_pos: 'tag0', custom_neg: '' } });
    t.uiOpen = true; t.uiTab = 'style_presets';
    await presetRuntime.paint();
  });
  const tile = id => page.locator(`#nx-preset-chips [data-preset-select="${id}"]`);
  await tile('p4').waitFor();
  assert.deepEqual(await page.evaluate(() => ['p1', 'p2', 'p3', 'p4'].map(id => document.querySelector(`#nx-preset-chips [data-preset-select="${id}"] [data-preset-model]`)?.textContent)),
    ['NAI4.5', 'NAI5', 'NAI4.5', 'NAI5'], 'each tile marks its model in the corner');

  // JSON 관리: one dock button; export and file load inside the paste popup.
  for (const id of ['#nx-preset-export', '#nx-preset-file', '#nx-preset-import']) assert.equal(await page.locator(id).isVisible(), false, id + ' folds into JSON 관리');
  // The name row keeps what starts something; the rest is two named menus.
  for (const id of ['#nx-preset-pick', '#nx-preset-new', '#nx-preset-new-folder', '#nx-preset-more']) assert.equal(await page.locator(id).isVisible(), true, id + ' in the name row');
  const inMore = ['#nx-preset-second', '#nx-preset-dup', '#nx-preset-to-folder', '#nx-preset-look-act', '#nx-preset-look-gen', '#nx-preset-del'], inBring = ['#nx-preset-from-asset', '#nx-preset-from-module', '#nx-preset-json'];
  for (const id of [...inMore, ...inBring]) assert.equal(await page.locator(id).isVisible(), false, id + ' is in a menu, closed');
  await page.locator('#nx-preset-more').click();
  for (const id of inMore) assert.equal(await page.locator(id).isVisible(), true, id + ' in ⋯');
  assert.equal(await page.locator('#nx-preset-more-title').textContent(), await page.locator('#nx-preset-current').textContent(), 'the menu says whose it is');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#nx-preset-more-menu').isHidden(), true);
  assert.deepEqual(await page.locator('#style_presets .preset-dock > button').evaluateAll(buttons => buttons.filter(b => b.getClientRects().length).map(b => b.id)), ['nx-preset-bring', 'nx-preset-edit-btn'], 'the dock is the bring menu and the editor');
  await page.locator('#nx-preset-bring').click();
  for (const id of inBring) assert.equal(await page.locator(id).isVisible(), true, id + ' in 가져오기 · 내보내기');
  await page.locator('#nx-preset-json').click();
  assert.equal(await page.locator('#nx-preset-import-pop').isVisible(), true);
  for (const id of ['#nx-preset-json-export', '#nx-preset-json-file', '#nx-preset-import-text', '#nx-preset-import-ok']) assert.equal(await page.locator(id).isVisible(), true, id + ' in the popup');
  await page.locator('#nx-preset-import-cancel').click();
  assert.equal(await page.locator('#nx-preset-import-pop').isVisible(), false);

  // 참고컷 생성 over the picked: one after another, each drawn on its own tile.
  await page.evaluate(() => {
    const nat = globalThis.__INLAY_NATIVE__, real = nat.fetch.bind(nat);
    const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    globalThis.lookLog = [];
    nat.fetch = async (path, init, timeout) => {
      if (path === '/v1/presets/look/generate') {
        const id = init?.body?.preset_id;
        lookLog.push('gen ' + id); await new Promise(r => setTimeout(r, 200)); lookLog.push('done ' + id);
        return { ok: true, preset_id: id, configured: true, preview_url: PNG + '#' + id, look_hash: 'hash-' + id };
      }
      return real(path, init, timeout);
    };
  });
  const pick = page.locator('#nx-preset-pick');
  await pick.click();
  assert.equal(await page.locator('#nx-preset-pick-bar').isVisible(), true);
  assert.equal(await page.locator('#nx-preset-new-folder').isVisible(), false, 'the bar takes the row');
  await tile('p2').click();
  await tile('p3').click();
  assert.match(await page.locator('#nx-preset-pick-bar [data-sel-count]').textContent(), /2개 선택/);
  assert.equal(await page.locator('#nx-preset-sheet.open').count(), 0, 'a tap in selection mode never opens the editor');
  assert.equal(await page.evaluate(() => presetRuntime.t.backendSettings.card.active_preset_id), 'p1', 'nor applies the preset');
  await page.locator('#nx-preset-pick-bar [data-sel="look-gen"]').click();
  await page.waitForFunction(() => /참고컷 2개 완료/.test(document.querySelector('#nx-preset-pick-bar [data-sel-count]').textContent));
  assert.deepEqual(await page.evaluate(() => lookLog), ['gen p2', 'done p2', 'gen p3', 'done p3'], 'the next starts only after the last is done');

  // "참고컷 없는" keeps only the tiles without one; "참고컷 있는" the others.
  // The backend records each hash on the preset as it stores the shot; this page mocked that call, so it saves them itself.
  await page.evaluate(async () => {
    const { t } = presetRuntime;
    const presets = t.backendSettings.card.presets.map(row => row.id === 'p2' || row.id === 'p3' ? { ...row, look_hash: 'hash-' + row.id } : row);
    await presetRuntime.save({ card: { ...t.backendSettings.card, presets } });
    await presetRuntime.paint();
  });
  await tile('p4').waitFor();
  const shown = () => page.evaluate(() => [...document.querySelectorAll('#nx-preset-chips [data-preset-select]')].filter(t => !t.hidden).map(t => t.dataset.presetSelect));
  await page.locator('#nx-preset-search').fill('참고컷 없는');
  assert.deepEqual(await shown(), ['p1', 'p4'], '참고컷 없는: only those without a shot');
  await page.locator('#nx-preset-search').fill('참고컷 있는');
  assert.deepEqual(await shown(), ['p2', 'p3']);
  await page.locator('#nx-preset-search').fill('참고컷 없는, nai5');
  assert.deepEqual(await shown(), ['p4'], 'the filter holds beside text terms');
  await page.locator('#nx-preset-search').fill('');
  assert.equal((await shown()).length, 4);

  // Shift+click, as in a file window: the run from the applied preset (p1) to the clicked tile, 선택 turned on by it.
  const pickedIds = () => page.evaluate(() => [...document.querySelectorAll('#nx-preset-chips [data-preset-select].nx-picked')].map(t => t.dataset.presetSelect));
  await tile('p3').click({ modifiers: ['Shift'] });
  assert.equal(await page.locator('#nx-preset-pick-bar').isVisible(), true, 'Shift+click turns 선택 on');
  assert.deepEqual(await pickedIds(), ['p1', 'p2', 'p3'], 'the run from the applied preset to the clicked one');
  assert.equal(await page.evaluate(() => presetRuntime.t.backendSettings.card.active_preset_id), 'p1', 'and it applies nothing');
  // The run keeps its start: Shift again shrinks it. Ctrl+click adds one, and the next run starts from that one.
  await tile('p2').click({ modifiers: ['Shift'] });
  assert.deepEqual(await pickedIds(), ['p1', 'p2']);
  await tile('p4').click({ modifiers: ['Control'] });
  assert.deepEqual(await pickedIds(), ['p1', 'p2', 'p4'], 'Ctrl+click picks one more');
  await tile('p3').click({ modifiers: ['Shift'] });
  assert.deepEqual(await pickedIds(), ['p3', 'p4'], 'a run lets go of what lies outside it');
  await tile('p1').click({ modifiers: ['Control', 'Shift'] });
  assert.deepEqual(await pickedIds(), ['p1', 'p2', 'p3', 'p4'], 'with Ctrl as well the run is added');
  assert.match(await page.locator('#nx-preset-pick-bar [data-sel-count]').textContent(), /4개 선택/);
  await pick.click();
  assert.deepEqual(await pickedIds(), []);

  // 참고컷 크게보기 in a tile's menu (right-click, or held): only where there is one, and 닫기 at the foot of the screen.
  const menuRow = label => page.locator('.nx-button-menu button', { hasText: label });
  const peeked = () => page.evaluate(() => {
    const img = document.querySelector('[data-nx-peek] img'), shut = document.querySelector('[data-nx-peek-close]'), box = shut.getBoundingClientRect();
    return { src: img.src, label: shut.textContent, foot: innerHeight - box.bottom <= 24, wide: box.width >= 200,
      // The tallest the picture may get still ends above the button.
      clear: img.getBoundingClientRect().bottom <= box.top && 16 + parseFloat(getComputedStyle(img).maxHeight) <= box.top };
  });
  const tileSrc = id => page.evaluate(id => document.querySelector(`#nx-preset-chips [data-preset-select="${id}"] img`).src, id);
  await tile('p2').click({ button: 'right' });
  await menuRow('참고컷 크게보기').click();
  await page.locator('[data-nx-peek]').waitFor();
  assert.deepEqual(await peeked(), { src: await tileSrc('p2'), label: '닫기', foot: true, wide: true, clear: true }, 'the tile\'s picture, big, with 닫기 at the foot');
  assert.equal(await page.evaluate(() => presetRuntime.t.backendSettings.card.active_preset_id), 'p1', 'looking applies nothing');
  await page.locator('[data-nx-peek-close]').click();
  assert.equal(await page.locator('[data-nx-peek]').count(), 0, '닫기 closes it');
  // No reference cut, no row: another tile's menu, and the applied preset's ⋯.
  await tile('p4').click({ button: 'right' });
  assert.equal(await menuRow('참고컷 생성').count(), 1);
  assert.equal(await menuRow('참고컷 크게보기').count(), 0, 'nothing to show for a preset without one');
  await page.keyboard.press('Escape');
  await page.locator('#nx-preset-more').click();
  assert.equal(await page.locator('#nx-preset-look-view').isVisible(), false, 'nor in ⋯ for the applied preset');
  await page.keyboard.press('Escape');
  // The applied preset with a picture on its tile: ⋯ has the row, and it opens the same view.
  await page.evaluate(src => { const img = document.createElement('img'); img.src = src; img.dataset.probe = '1'; document.querySelector('#nx-preset-chips [data-preset-select="p1"]').prepend(img); }, await tileSrc('p3'));
  await page.locator('#nx-preset-more').click();
  await page.locator('#nx-preset-look-view').click();
  await page.locator('[data-nx-peek]').waitFor();
  assert.equal((await peeked()).src, await tileSrc('p3'));
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('[data-nx-peek]').count(), 0, 'Esc closes it too');
  await page.evaluate(() => document.querySelector('#nx-preset-chips [data-preset-select="p1"] img[data-probe]').remove());
  await pick.click();
  await tile('p2').click();
  await tile('p3').click();

  // 삭제: the picked go in one write; the applied one stays.
  await page.locator('#nx-preset-pick-bar [data-sel="delete"]').click();
  await page.waitForFunction(() => presetRuntime.t.backendSettings.card.presets.map(p => p.id).join() === 'p1,p4');
  await tile('p4').waitFor();
  assert.equal(await tile('p2').count(), 0);
  assert.equal(await page.evaluate(() => presetRuntime.t.backendSettings.card.active_preset_id), 'p1');
  assert.equal(await page.locator('#nx-preset-pick-bar').isHidden(), true, 'delete ends selection');

  // 에셋에서: a picture without NovelAI's data says so; "메타데이터 있는 것만" finds the one with it,
  // which then becomes a preset named after the asset.
  await page.locator('#nx-preset-bring').click();
  await page.locator('#nx-preset-from-asset').click();
  const dialog = page.locator('dialog[aria-label="캐릭터 에셋으로 스타일 프리셋"]');
  await dialog.locator('button[data-asset-key]').nth(1).waitFor();
  await dialog.locator('button[data-asset-key="assets/plain.png"]').click();
  await page.waitForFunction(() => /메타데이터\(텍스트·알파값\)가 없습니다/.test(document.querySelector('dialog [role="status"]')?.textContent || ''));
  await dialog.locator('input[data-preset-asset-meta]').check();
  await page.waitForFunction(() => /메타데이터 있는 그림 1개 \(2개 중\)/.test(document.querySelector('dialog [role="status"]')?.textContent || ''));
  assert.deepEqual(await dialog.locator('button[data-asset-key]').evaluateAll(tiles => tiles.map(t => t.dataset.assetKey)), ['assets/meta.png']);
  await dialog.locator('button[data-asset-key="assets/meta.png"]').click();
  await page.waitForFunction(() => presetRuntime.t.backendSettings.card.presets.some(p => p.name === 'NAI shot'));
  const made = await page.evaluate(() => presetRuntime.t.backendSettings.card.presets.find(p => p.name === 'NAI shot'));
  assert.match(made.positive, /artist:testpainter/);
  assert.equal(made.negative, 'lowres');
  await page.waitForFunction(() => !document.querySelector('dialog[aria-label="캐릭터 에셋으로 스타일 프리셋"]'));
  // 폴더: none until one is made; a tile dragged onto a folder is filed there and the presets themselves are not rewritten.
  assert.equal(await page.locator('#nx-preset-chips [data-ux-folder]').count(), 0);
  assert.equal(await page.locator('#nx-preset-folder-path .nx-folder-path:not([hidden])').count(), 0, 'no path bar before a folder exists');
  const order = () => page.evaluate(() => presetRuntime.t.backendSettings.card.presets.map(p => String(p.id)));
  const presetsBefore = await order();
  await page.locator('#nx-preset-new-folder').click();
  assert.equal(await page.locator('#nx-folder-pop [data-folder-field="attire"]').count(), 0, 'a preset folder has no looks');
  await page.locator('#nx-folder-pop [data-folder-field="name"]').fill('실사풍');
  await page.locator('#nx-folder-pop [data-folder-save]').click();
  const folder = page.locator('#nx-preset-chips [data-ux-folder]');
  await folder.waitFor();
  const first = page.locator('#nx-preset-chips [data-preset-select]').first(), firstId = await first.getAttribute('data-preset-select');
  await first.dragTo(page.locator('#nx-preset-chips [data-ux-folder]'));
  await page.waitForFunction(id => stored('onx_folders')?.presets?.[0]?.members?.includes(id), firstId);
  assert.deepEqual(await order(), presetsBefore, 'filing a preset reorders and rewrites none');
  assert.equal(await page.locator(`#nx-preset-chips [data-preset-select="${firstId}"]`).isVisible(), false, 'a filed preset leaves 전체');
  await page.locator('#nx-preset-chips [data-ux-folder]').click();
  assert.deepEqual(await page.locator('#nx-preset-chips [data-preset-select]').evaluateAll(tiles => tiles.filter(t => t.getClientRects().length).map(t => t.dataset.presetSelect)), [firstId]);
  await page.locator(`#nx-preset-chips [data-preset-select="${firstId}"]`).dragTo(page.locator('#nx-preset-folder-path [data-folder-crumb]'));
  await page.waitForFunction(() => stored('onx_folders').presets[0].members.length === 0);
  await page.locator('#nx-preset-folder-path [data-folder-crumb]').click();
  assert.equal(await page.locator(`#nx-preset-chips [data-preset-select="${firstId}"]`).isVisible(), true);
  // A held finger on a preset that is not the applied one: a menu that does not apply it by itself.
  const touch = (selector, wait, toSelector) => page.evaluate(async ([sel, ms, to]) => {
    const el = document.querySelector(sel), mid = node => { const r = node.getBoundingClientRect(); return { clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }; };
    const fire = (type, p, live = true) => el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: live ? [new Touch({ identifier: 1, target: el, ...p })] : [], changedTouches: [new Touch({ identifier: 1, target: el, ...p })] }));
    fire('touchstart', mid(el));
    await new Promise(done => setTimeout(done, ms));
    if (to) { const node = document.querySelector(to), r = node.getBoundingClientRect(), p = { clientX: r.x + r.width * .85, clientY: r.y + r.height / 2 }; fire('touchmove', p); fire('touchend', p, false); }
    else { fire('touchend', mid(el), false); el.click(); }
  }, [selector, wait, toSelector || '']);
  const ids = await order(), applied = await page.evaluate(() => String(presetRuntime.t.backendSettings.card.active_preset_id)), other = ids.find(id => id !== applied);
  await touch(`#nx-preset-chips [data-preset-select="${other}"]`, 1950);
  const menuRows = await page.locator('.nx-button-menu button').allTextContents();
  assert.deepEqual(menuRows.filter(row => row !== '참고컷 제거'), ['이 프리셋 적용', '2순위로 사용하기', '복제', '폴더로 이동…', '참고컷 생성', '삭제'], 'everything the ⋯ menu does, for a preset that is not applied');
  assert.equal(await page.evaluate(() => String(presetRuntime.t.backendSettings.card.active_preset_id)), applied, 'holding a preset applies nothing');
  // 복제 and 삭제 from that menu, the applied preset left alone.
  const count = () => page.evaluate(() => presetRuntime.t.backendSettings.card.presets.length), was = await count();
  await page.waitForTimeout(520);
  await page.locator('.nx-button-menu button', { hasText: '복제' }).click();
  await page.waitForFunction(n => presetRuntime.t.backendSettings.card.presets.length === n + 1, was);
  const copy = await page.evaluate(id => { const all = presetRuntime.t.backendSettings.card.presets, at = all.findIndex(p => String(p.id) === id); return { source: all[at].name, name: all[at + 1].name, id: String(all[at + 1].id), look: all[at + 1].look_hash || '' }; }, other);
  assert.equal(copy.name, copy.source + ' 복사', 'the copy stands right after its source');
  assert.ok(copy.id && copy.id !== other); assert.equal(copy.look, '', 'a copy has drawn no 참고컷');
  assert.equal(await page.evaluate(() => String(presetRuntime.t.backendSettings.card.active_preset_id)), applied);
  await page.locator(`#nx-preset-chips [data-preset-select="${copy.id}"]`).click({ button: 'right' });
  await page.locator('.nx-button-menu button', { hasText: '삭제' }).click();
  await page.waitForFunction(n => presetRuntime.t.backendSettings.card.presets.length === n, was);
  assert.equal(await page.evaluate(id => presetRuntime.t.backendSettings.card.presets.some(p => String(p.id) === id), copy.id), false);
  assert.equal(await page.evaluate(() => String(presetRuntime.t.backendSettings.card.active_preset_id)), applied, 'deleting another preset leaves the applied one applied');
  // On the applied one: its ⋯ menu.
  await touch(`#nx-preset-chips [data-preset-select="${applied}"]`, 1950);
  assert.equal(await page.locator('#nx-preset-more-menu').isVisible(), true);
  await page.keyboard.press('Escape');
  // A carried finger sets a preset down after another: the presets' own order, in one settings write.
  const [a, b] = ids;
  await touch(`#nx-preset-chips [data-preset-select="${a}"]`, 480, `#nx-preset-chips [data-preset-select="${b}"]`);
  await page.waitForFunction(([first, second]) => { const now = presetRuntime.t.backendSettings.card.presets.map(p => String(p.id)); return now.indexOf(second) < now.indexOf(first); }, [a, b]);
  assert.deepEqual([...(await order())].sort(), [...ids].sort(), 'reordered, none lost');
  // A mouse sets one down the same way, as in the 캐릭터 tab: our drag, with a bar on the side it would land. The bar is
  // drawn over the tile's picture (as an inset shadow it sat under a picture that fills the tile).
  {
    const [m1, m2] = await order(), sel = id => `#nx-preset-chips [data-preset-select="${id}"]`;
    // The copy of the tile set down just before is still flying into place.
    await page.waitForFunction(() => !document.querySelector('.nx-drag-ghost'));
    await page.waitForFunction(q => document.querySelector(q)?.draggable === false, sel(m2));
    const from = await page.locator(sel(m1)).boundingBox(), to = await page.locator(sel(m2)).boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width * .85, to.y + to.height / 2, { steps: 8 });
    assert.equal(await page.locator('.nx-drag-ghost').count(), 1, 'a mouse lifts the tile: our drag, not the browser\'s');
    const bar = await page.locator(sel(m2)).evaluate(el => { const b = getComputedStyle(el, '::before'), img = el.querySelector('img'); return { side: el.classList.contains('nx-insert-after'), position: b.position, width: b.width, right: b.right, over: Number(b.zIndex) > (Number(img && getComputedStyle(img).zIndex) || 0) }; });
    assert.deepEqual(bar, { side: true, position: 'absolute', width: '6px', right: '0px', over: true }, 'the bar stands on the side it lands, over the picture');
    await page.mouse.up();
    await page.waitForFunction(([first, second]) => { const now = presetRuntime.t.backendSettings.card.presets.map(p => String(p.id)); return now.indexOf(second) < now.indexOf(first); }, [m1, m2]);
    assert.deepEqual([...(await order())].sort(), [...ids].sort(), 'reordered by mouse, none lost');
    // The browser's own drag never starts on a preset tile, and upstream's reorder never hears of one: on an unfolded
    // Fold a held finger started it, which cancelled the touch before the menu could come.
    await page.waitForFunction(q => document.querySelector(q)?.draggable === false, sel(m2));
    const own = await page.locator(sel(m2)).evaluate(el => { const e = new DragEvent('dragstart', { bubbles: true, cancelable: true }); el.dispatchEvent(e); return { prevented: e.defaultPrevented, marked: el.classList.contains('dragging') }; });
    assert.deepEqual(own, { prevented: true, marked: false });
  }
  assert.equal(await page.evaluate(() => String(presetRuntime.t.backendSettings.card.active_preset_id)), applied);
  console.log('[preset select] PASS: NAI5/NAI4.5 marks, JSON 관리 popup, pick without applying, 참고컷 생성 one by one, 참고컷 없는/있는 search, bulk delete, 에셋에서 with the metadata-only search, folders by drag, a finger reorder and held menus');
} finally { await browser.close(); }
