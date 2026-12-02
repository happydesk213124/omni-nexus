import { png } from './fixtures/upscale-image.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { installHost, PNG_NAI_1X1, zipStore } from '../tools/parity/host.mjs';

// 캐릭터를 닮게 · 정밀 참고, the whole way a job goes: the shot's cast → the plan → the request NovelAI gets. Everyone
// of the shot with a 대표 그림 goes as a Precise Reference of their own (two people, two pictures: 5 Anlas each there).
// A report said only the first of two ever went; this is the path it would have broken on.
//
// Node cannot decode a picture, so the step that fits it to NovelAI's canvas is given a canvas that answers with a
// WebP header (only while a picture is drawn: storing a 대표 그림 must not go through it).
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20, 1, 2, 3, 4, 5, 6, 7, 8]);
function canvas(on) {
  if (!on) { delete globalThis.createImageBitmap; delete globalThis.OffscreenCanvas; return; }
  globalThis.createImageBitmap = async () => ({ width: 640, height: 960, close() {} });
  globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return { fillRect() {}, drawImage() {}, set fillStyle(_v) {} }; } async convertToBlob() { return new Blob([WEBP], { type: 'image/webp' }); } };
}
let serial = 0;
async function world(model = 'nai-diffusion-4-5-full') {
  installHost({ promptsDir: 'prompts' });
  const api = await import('../.test-build/history-services.mjs?refe2e=' + ++serial);
  await api.openDb();
  const config = api.getConfig();
  Object.assign(config.card, { active_preset_id: 'p', presets: [{ id: 'p', name: 'P', positive: 'style' }], nai5_only: false, nai5_first: false, char_ref_mode: 'image' });
  config.nai = { ...config.nai, api_key: 'test', backend: 'nai', model };
  api.setConfig(config);
  const bodies = [];
  const nativeFetch = risuai.nativeFetch;
  risuai.nativeFetch = async (url, options) => {
    if (String(url).includes('novelai.net') && String(url).includes('generate')) { bodies.push(JSON.parse(options.body)); return new Response(zipStore('image_0.png', PNG_NAI_1X1)); }
    return nativeFetch(url, options);
  };
  await risuai.setCharacterToIndex(0, { chaId: 'owner', name: 'Owner', chats: [{ id: 'chat', message: [] }] });
  await risuai.setDatabase({ modules: [{ id: 'inlay-inray-display', name: 'Omni', lorebook: [] }], enabledModules: ['inlay-inray-display'] });
  let size = 64;
  const give = async (scope, name, extra = {}) => {
    const row = await api.upsertCharacter(scope, { name, appearance: 'girl, hair', attire: 'dress' });
    const ref = await api.putCharRefAsset(png(size += 8, 64));
    await api.idbPut('characters', { ...(await api.idbGet('characters', { scope: row.scope, id: row.id })), ref_hash: ref.hash, ...extra });
    return row;
  };
  /** Draws a shot of these people as a job does, and says how many references the request carried. */
  const draw = async names => {
    const roster = await api.rosterForSession('chat', '', 'owner');
    const built = await api.buildGenerationForShot({ shot: { characters: names.map(name => ({ name, action: 'standing' })), scene: 'room' }, roster, sessionId: 'chat' });
    const at = bodies.length;
    canvas(true);
    try { await api.generateImage({ main: built.main, neg: built.neg, captions: built.captions, minor: built.minor, characters: built.meta.characters, sourceCharacterId: 'owner', model: built.route?.model, preset: built.route?.preset, use_coords: built.use_coords }); }
    finally { canvas(false); }
    const sent = bodies[at]?.parameters || {};
    return (sent.director_reference_images || []).length;
  };
  return { api, give, draw };
}

test('two people in a shot, each with a 대표 그림: two Precise References go, one each when alone (V4.5 and V5)', async () => {
  for (const model of ['nai-diffusion-4-5-full', 'nai-diffusion-5-full']) {
    const w = await world(model);
    await w.give('owner', '하나'); await w.give('owner', '두리');
    assert.equal(await w.draw(['하나']), 1, `${model}: the first alone`);
    assert.equal(await w.draw(['두리']), 1, `${model}: the second alone (not only whoever is first in the list)`);
    assert.equal(await w.draw(['하나', '두리']), 2, `${model}: both in one shot, both pictures`);
  }
});

test('one on the chat roster and one on the shared one: both still go', async () => {
  const w = await world();
  await w.give('owner', '하나'); await w.give('__global__', '두리');
  assert.equal(await w.draw(['두리']), 1);
  assert.equal(await w.draw(['하나', '두리']), 2);
});

test('who is switched off, or has no picture, stays out; the other still goes', async () => {
  const w = await world();
  await w.give('owner', '하나'); await w.give('owner', '두리', { ref_use: 'off' });
  await w.api.upsertCharacter('owner', { name: '세나', appearance: 'girl', attire: 'coat' });
  assert.equal(await w.draw(['하나', '두리']), 1, '이 캐릭터 닮게 · 안 씀');
  assert.equal(await w.draw(['하나', '세나']), 1, 'no 대표 그림');
  assert.equal(await w.draw(['두리']), 0);
});
