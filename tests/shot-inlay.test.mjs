import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  castFromShotAssetName, idFromShotAssetName, inlayAssetPath, inlayIdOfAssetPath, inlayIdOfShotAssetName,
  sessionFromShotAssetName, shotAssetName,
} from '../.test-build/shot-assets.mjs';
import {
  framedAssetDisplayRegexScript, historyDisplayRegexScript, inlayImageDisplayScript, inrayDisplayRegexScript,
} from '../.test-build/inray-display.mjs';
import { bakeTokenForCard, INLAY_REFS_VAR, inlayRefsOf, withInlayRefs } from '../.test-build/chat-bake.mjs';
import {
  removeCardImageRows, galleryVolumes, restoreGallery, findInspectAsset, flushImagePersist, flushPersist, idbDelete, idbPut, imageAssetRef, imagePng, inlayShotRows,
  inlaySaveLimit, resetFolderDataCache, resetShotInlayCache, resetStores,
} from '../.test-build/shot-inlay.mjs';

const UUID = '3f2a1b4c-0d9e-4a7b-8c6d-112233445566';
const png = Uint8Array.from({ length: 48 }, (_, i) => (i * 17) & 0xff);

test('an inlay id rides in the name, and every older name reads as it did', () => {
  const name = shotAssetName('card_1', 'webp', 'risu_abc', ['00aa', '11bb'], UUID);
  assert.equal(name, `inxshot_card_1.srisu_abc.c00aa-11bb.i${UUID}.webp`);
  assert.equal(inlayIdOfShotAssetName(name), UUID);
  assert.equal(idFromShotAssetName(name), 'card_1');
  assert.equal(sessionFromShotAssetName(name), 'risu_abc');
  assert.deepEqual(castFromShotAssetName(name), ['00aa', '11bb']);
  // A drawn-again picture keeps its revision last, where the old names have it.
  const again = shotAssetName('card_1_r2', 'webp', 'risu_abc', [], UUID);
  assert.equal(again, `inxshot_card_1.srisu_abc.i${UUID}_r2.webp`);
  assert.equal(idFromShotAssetName(again), 'card_1_r2');
  assert.equal(inlayIdOfShotAssetName(again), UUID);
  // With no room and no cast: the id alone.
  assert.equal(inlayIdOfShotAssetName(shotAssetName('c', 'webp', '', [], UUID)), UUID);
  // A file's name carries none, and a name is never given an id it could not carry.
  for (const old of ['inxshot_card_1.webp', 'inxshot_card_1.srisu_abc.webp', 'inxshot_card_1.srisu_abc.c00aa.png', 'inxshot_card_1.sidle.webp']) {
    assert.equal(inlayIdOfShotAssetName(old), '', old);
  }
  assert.equal(sessionFromShotAssetName('inxshot_card_1.sidle.webp'), 'idle');
  assert.equal(shotAssetName('c', 'webp', '', [], 'bad id::'), 'inxshot_c.webp');
  assert.equal(inlayAssetPath(UUID), `inlay:${UUID}`);
  assert.equal(inlayIdOfAssetPath(`inlay:${UUID}`), UUID);
  assert.equal(inlayIdOfAssetPath('assets/abc.webp'), '');
  assert.equal(inlayAssetPath('../x'), '');
});

/** A message as Risu's rules leave it: each rule in turn, as Risu runs them. */
const run = (text, rules) => rules.reduce((out, rule) => out.replace(new RegExp(rule.in, rule.flag.replace(/<[^>]*>/g, '')), rule.out), text);

test('an inlay picture is handed to Risu by its id; a file stays a file', () => {
  const inlayName = shotAssetName('card_1', 'webp', 'risu_abc', [], UUID), fileName = shotAssetName('card_2', 'webp', 'risu_abc');
  const inlayToken = bakeTokenForCard('card_1', inlayName, { width: 832, height: 1216 });
  const fileToken = bakeTokenForCard('card_2', fileName, { width: 832, height: 1216 });
  assert.ok(inlayToken.includes(`.i${UUID}.webp::832::1216]]`), inlayToken);
  const drawn = run(`앞 ${inlayToken} 가운데 ${fileToken} 뒤`, [inrayDisplayRegexScript(), inlayImageDisplayScript()]);
  // Risu draws the first from its own storage; the frame, the buttons and the asset name are as for any picture.
  assert.equal(drawn.split(`{{inlay::${UUID}}}`).length - 1, 1, drawn);
  assert.ok(!drawn.includes(`{{raw::${inlayName}}}`));
  assert.ok(drawn.includes(`data-inray-asset="${inlayName}"`));
  assert.ok(drawn.includes(`<div class="inray-image-plane" style="position:relative;width:100%;aspect-ratio:832/1216">{{inlay::${UUID}}}</div>`), drawn);
  assert.ok(drawn.includes(`data-inray-refresh="card_1"`));
  // The second is a file the bot names: untouched.
  assert.ok(drawn.includes(`src="{{raw::${fileName}}}"`));
  // The same after a spinner's frame, after earlier revisions, and for a drawn-again picture.
  const framed = run(`[[@inrayspinner::card_1::832::1216]]${inlayToken}`, [framedAssetDisplayRegexScript(), inlayImageDisplayScript()]);
  assert.ok(framed.includes(`{{inlay::${UUID}}}`) && !framed.includes('{{raw::'), framed);
  const second = '9c8b7a6d-5e4f-4a3b-9c2d-aabbccddeeff';
  const later = bakeTokenForCard('card_1_r2', shotAssetName('card_1_r2', 'webp', 'risu_abc', [], second), { width: 832, height: 1216 });
  const history = run(`${inlayToken}${later}`, [historyDisplayRegexScript(), inrayDisplayRegexScript(), inlayImageDisplayScript()]);
  assert.ok(history.includes(`{{inlay::${second}}}`) && !history.includes('{{raw::'), history);
  // A rule that matches nothing changes nothing.
  assert.equal(run('그림 없는 답장 <img src="x.png">', [inlayImageDisplayScript()]), '그림 없는 답장 <img src="x.png">');
});

test('a chat names its inlay pictures in one variable, the way Risu reads them', () => {
  const a = bakeTokenForCard('card_1', shotAssetName('card_1', 'webp', 's', [], UUID), { width: 8, height: 8 });
  const file = bakeTokenForCard('card_2', shotAssetName('card_2', 'webp', 's'), { width: 8, height: 8 });
  assert.equal(inlayRefsOf(['글', `${a} 그리고 ${file}`, `${a}`, null]), `{{inlay::${UUID}}}`);
  assert.equal(inlayRefsOf(['글', file]), '');
  // Risu counts a picture by this very pattern (its inlay gallery, server and browser).
  const risu = /\{\{(?:inlay|inlayed|inlayeddata)::(.+?)\}\}/g;
  assert.deepEqual([...inlayRefsOf([a]).matchAll(risu)].map(m => m[1]), [UUID]);
  // Written only when it changes; the chat's own variables stay; gone with the last picture.
  const first = withInlayRefs({ $hp: 3 }, [a]);
  assert.deepEqual(first, { $hp: 3, [INLAY_REFS_VAR]: `{{inlay::${UUID}}}` });
  assert.equal(withInlayRefs(first, [a]), null);
  assert.deepEqual(withInlayRefs(first, ['그림을 뺀 뒤']), { $hp: 3 });
  assert.equal(withInlayRefs(undefined, ['그림 없는 채팅']), null);
  assert.equal(withInlayRefs({ $hp: 3 }, [file]), null);
});

function createKv(seed = {}) {
  const map = new Map(Object.entries(seed));
  return { map, async getItem(key) { return map.has(key) ? map.get(key) : null; }, async setItem(key, value) { map.set(key, value); }, async removeItem(key) { map.delete(key); } };
}
/** A Risu with one bot. `inlay`: 'yes' keeps pictures, 'refuse' answers null (permission denied), 'none' has no such call. */
function installHost({ kv, inlay = 'yes' }) {
  const files = new Map(), inlays = new Map();
  const host = {
    botWrites: 0, saveAssetCalls: 0, createInlayCalls: 0, readInlayCalls: 0, inlays,
    db: { modules: [], enabledModules: [], characters: [{ chaId: 'bot', name: '봇', additionalAssets: [], chats: [{ id: 'chat-1', name: '첫 채팅' }] }] },
    async getCurrentChatIndex() { return 0; },
    async getCurrentCharacterIndex() { return 0; },
    async getCharacterFromIndex(i) { return structuredClone(host.db.characters[i]); },
    async setCharacterToIndex(i, c) { host.botWrites += 1; host.db.characters[i] = structuredClone(c); },
    async getLocalPluginStorage() { return kv; },
    pluginStorage: kv,
    async requestPluginPermission() {},
    async getDatabase() { return structuredClone(host.db); },
    async setDatabase(next) { host.db = { ...host.db, ...structuredClone(next) }; },
    async saveAsset(bytes) { host.saveAssetCalls += 1; const path = `assets/shot-${host.saveAssetCalls}.webp`; files.set(path, Uint8Array.from(bytes)); return path; },
    async readImage(path) { if (!files.has(path)) throw new Error('missing asset'); return files.get(path); },
  };
  if (inlay !== 'none') {
    host.createInlay = async (data, options) => {
      host.createInlayCalls += 1;
      if (inlay === 'refuse') return null;
      const id = `0000000${host.createInlayCalls}-aaaa-4bbb-8ccc-dddddddddddd`;
      // Risu takes the buffer it is given: what the caller still holds must be its own copy.
      inlays.set(id, { name: options?.name, bytes: Uint8Array.from(data) });
      data.fill(0);
      return id;
    };
    host.readInlay = async id => {
      host.readInlayCalls += 1;
      const kept = inlays.get(id);
      return kept ? { data: `data:image/webp;base64,${Buffer.from(kept.bytes).toString('base64')}`, ext: 'webp', type: 'image', name: kept.name } : null;
    };
  }
  globalThis.risuai = host;
  return host;
}
const reset = () => { resetStores(); resetFolderDataCache(); resetShotInlayCache(); };
afterEach(() => { reset(); delete globalThis.risuai; });
const CHOSEN = { onx_folders: { version: 1, characters: {}, presets: [], pictureStore: 'inlay' } };
const location = { character_id: 'bot', chat_id: 'chat-1', char_index: 0 };

test('인레이 저장소: a busy host can return the id after 119 seconds without duplicating a bot asset', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const host = installHost({ kv: createKv(CHOSEN) });
  const keep = host.createInlay;
  const started = Promise.withResolvers();
  host.createInlay = (...args) => {
    started.resolve();
    return new Promise(resolve => setTimeout(() => resolve(keep(...args)), 119000));
  };
  await idbPut('images', { id: 'card-slow', png: png.slice().buffer, location });
  await started.promise;
  t.mock.timers.tick(119000);
  await flushImagePersist(); await flushPersist();
  const ref = await imageAssetRef('card-slow');
  const [id] = host.inlays.keys();
  assert.ok(id);
  assert.equal(inlayIdOfShotAssetName(ref.name), id);
  assert.equal(host.saveAssetCalls, 0);
});

test('인레이 저장소: a picture is kept by Risu and listed in plugin storage; the bot is never written', async () => {
  reset();
  const kv = createKv(CHOSEN), host = installHost({ kv });
  await idbPut('images', { id: 'card-1', png: png.slice().buffer, location });
  await flushImagePersist(); await flushPersist();

  assert.equal(host.createInlayCalls, 1);
  assert.equal(host.readInlayCalls, 0, 'the picture is not brought back over to be looked at: an id is Risu saying it is kept');
  assert.equal(host.saveAssetCalls, 0);
  assert.equal(host.botWrites, 0);
  assert.deepEqual(host.db.characters[0].additionalAssets, []);
  const [id] = [...host.inlays.keys()];
  assert.deepEqual([...host.inlays.get(id).bytes], [...png], 'Risu was handed the whole picture');
  // The list: one key for this bot, and the list of bots that have one.
  const rows = await inlayShotRows('bot');
  assert.equal(rows.length, 1);
  assert.equal(rows[0][1], `inlay:${id}`);
  assert.equal(inlayIdOfShotAssetName(rows[0][0]), id);
  assert.equal(idFromShotAssetName(rows[0][0]), 'card-1');
  assert.deepEqual(kv.map.get('onx_inlay_shots'), { version: 1, bots: ['bot'] });
  assert.ok(kv.map.has('onx_inlay_shots_bot'));
  const ref = await imageAssetRef('card-1');
  assert.deepEqual(ref, { path: `inlay:${id}`, name: rows[0][0] });

  // After a restart the picture is read back from Risu's inlay storage, and found by its name alone too.
  reset();
  const back = await imagePng('card-1');
  assert.deepEqual([...new Uint8Array(back)], [...png]);
  assert.deepEqual(await findInspectAsset(rows[0][0]), { id: 'card-1', name: rows[0][0], path: `inlay:${id}`, session: sessionFromShotAssetName(rows[0][0]), location: (await findInspectAsset(rows[0][0])).location });
  kv.map.delete('onx_inlay_shots'); kv.map.delete('onx_inlay_shots_bot');
  reset();
  assert.deepEqual(await findInspectAsset(rows[0][0]), { name: rows[0][0], path: `inlay:${id}` });
  assert.equal(host.botWrites, 0);
});

test('인레이 저장소: deleting a picture takes it off the list without writing the bot', async () => {
  reset();
  const kv = createKv(CHOSEN), host = installHost({ kv });
  await idbPut('images', { id: 'card-1', png: png.slice().buffer, location });
  await idbPut('images', { id: 'card-2', png: png.slice().buffer, location });
  await flushImagePersist(); await flushPersist();
  assert.equal((await inlayShotRows('bot')).length, 2);

  await idbDelete('images', 'card-1');
  await flushPersist();
  assert.deepEqual((await inlayShotRows('bot')).map(row => idFromShotAssetName(row[0])), ['card-2']);
  await idbDelete('images', 'card-2');
  await flushPersist();
  assert.deepEqual(await inlayShotRows('bot'), []);
  assert.equal(kv.map.has('onx_inlay_shots'), false);
  assert.equal(kv.map.has('onx_inlay_shots_bot'), false);
  assert.equal(host.botWrites, 0);
});

test('gallery selection removes multiple assets in one bot write and keeps unrelated files', async () => {
  reset();
  const host = installHost({ kv: createKv(), inlay: 'none' });
  for (const id of ['a1', 'a2', 'a3']) await idbPut('images', { id, png:png.slice().buffer, location });
  await flushImagePersist();
  const before = host.botWrites;
  reset();
  assert.deepEqual(await removeCardImageRows(['a1','a2','a1']), ['a1','a2']);
  assert.equal(host.botWrites, before + 1);
  assert.deepEqual(host.db.characters[0].additionalAssets.map(v => idFromShotAssetName(v[0])), ['a3']);
});

test('gallery deletion reports a host that silently ignores an asset write', async () => {
  reset();
  const host = installHost({ kv: createKv(), inlay:'none' });
  await idbPut('images', { id:'keep1', png:png.slice().buffer, location });
  await flushImagePersist();
  host.setCharacterToIndex = async () => {};
  await assert.rejects(removeCardImageRows(['keep1']), /삭제를 확인/);
  assert.ok(await imageAssetRef('keep1'));
});

test('gallery restores independent ZIP volumes, deletes in bulk without fetching inlay pixels and checks CRC', async () => {
  reset();
  const kv = createKv(CHOSEN), host = installHost({ kv });
  const rows = [];
  for (const id of ['img1','img2','img3']) {
    const bytes = png.slice();
    bytes.set([137,80,78,71,13,10,26,10]);
    await idbPut('images', { id, png:bytes.buffer, location });
    rows.push({id, asset_path:(await imageAssetRef(id)).path, ...location});
  }
  const parts = [];
  for await (const part of galleryVolumes(rows, () => {}, png.length * 2)) parts.push(part);
  assert.deepEqual(parts.map(p => p.count), [2,1]);
  reset();
  const reads = host.readInlayCalls;
  const before = host.inlays.size;
  let writes = 0;
  const save = kv.setItem;
  kv.setItem = async (key,value) => { if (key === 'onx_inlay_shots_bot') writes++; await save(key,value); };
  assert.deepEqual(await removeCardImageRows(['img1','img2']), ['img1','img2']);
  assert.equal(writes,1);
  assert.equal(host.readInlayCalls,reads);
  assert.equal(host.inlays.size,before);
  assert.equal((await inlayShotRows('bot')).length,1);
  const damaged = new Uint8Array(await parts[1].blob.arrayBuffer());
  damaged[damaged.indexOf(137, 50)] ^= 1;
  await assert.rejects(restoreGallery([new Blob([damaged])], () => {}), /손상/);
  assert.equal(await restoreGallery(parts.map(p => p.blob), () => {}),3);
  assert.equal((await inlayShotRows('bot')).length,4);
});

test('a Risu that cannot keep inlays, or refuses, gets the file it always got', async () => {
  for (const inlay of ['none', 'refuse']) {
    reset();
    const kv = createKv(CHOSEN), host = installHost({ kv, inlay });
    await idbPut('images', { id: 'card-1', png: png.slice().buffer, location });
    await flushImagePersist(); await flushPersist();
    assert.equal(host.saveAssetCalls, 1, inlay);
    assert.equal(host.db.characters[0].additionalAssets.length, 1, inlay);
    assert.deepEqual(await inlayShotRows('bot'), [], inlay);
    assert.match((await imageAssetRef('card-1')).path, /^assets\//, inlay);
    delete globalThis.risuai;
  }
});

// Risu asks for its inlay permission inside the save itself (again after every plugin update), and the save has no
// end until the user answers: a reply's pictures never came, nor did a 태그 생성 pressed after it.
test('인레이 저장소: a save Risu does not answer in time becomes a file, and nothing waits behind it until Risu answers', async () => {
  reset();
  const kv = createKv(CHOSEN), host = installHost({ kv });
  const limit = inlaySaveLimit.ms, keep = host.createInlay;
  inlaySaveLimit.ms = 30;
  try {
    let answer = () => {};
    host.createInlay = () => { host.createInlayCalls += 1; return new Promise(resolve => { answer = () => resolve(null); }); };
    await idbPut('images', { id: 'card-1', png: png.slice().buffer, location });
    await flushImagePersist(); await flushPersist();
    assert.equal(host.createInlayCalls, 1);
    assert.equal(host.saveAssetCalls, 1, 'a file, once the limit has passed');
    assert.match((await imageAssetRef('card-1')).path, /^assets\//);
    assert.deepEqual(await inlayShotRows('bot'), []);
    // The next picture is not handed over to wait behind the same question.
    await idbPut('images', { id: 'card-2', png: png.slice().buffer, location });
    await flushImagePersist(); await flushPersist();
    assert.equal(host.createInlayCalls, 1);
    assert.equal(host.saveAssetCalls, 2);
    // Answered: the next one goes to the inlay storage again.
    host.createInlay = keep;
    answer();
    await new Promise(resolve => setTimeout(resolve, 5));
    await idbPut('images', { id: 'card-3', png: png.slice().buffer, location });
    await flushImagePersist(); await flushPersist();
    assert.equal(host.createInlayCalls, 2);
    assert.match((await imageAssetRef('card-3')).path, /^inlay:/);
  } finally { inlaySaveLimit.ms = limit; }
});

test('봇 에셋 (the choice not made): nothing is asked of the inlay storage', async () => {
  reset();
  const kv = createKv(), host = installHost({ kv });
  await idbPut('images', { id: 'card-1', png: png.slice().buffer, location });
  await flushImagePersist(); await flushPersist();
  assert.equal(host.createInlayCalls, 0);
  assert.equal(host.saveAssetCalls, 1);
  assert.equal(host.db.characters[0].additionalAssets.length, 1);
});
