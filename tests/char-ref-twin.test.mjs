import { png } from './fixtures/upscale-image.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { installHost } from '../tools/parity/host.mjs';

// One person on both rosters, the 대표 그림 on the chat's copy: the roster a picture is drawn from keeps the shared copy
// (mergeSessionAndGlobalRoster), and that person went with no reference while the others had theirs (src/services/nai-assets.ts castRefChoice).
let serial = 0;
async function fixture() {
  installHost({ promptsDir: 'prompts' });
  const api = await import('../.test-build/history-services.mjs?twin=' + ++serial);
  await api.openDb();
  await risuai.setCharacterToIndex(0, { chaId: 'owner', name: 'Owner', chats: [{ id: 'chat', message: [] }] });
  // The shared roster lives in Omni's display module (character-roster.ts readShared): installed, as Risu has it.
  await risuai.setDatabase({ modules: [{ id: 'inlay-inray-display', name: 'Omni', lorebook: [] }], enabledModules: ['inlay-inray-display'] });
  const looks = { appearance: 'boy, blue hair', attire: 'coat' };
  const here = await api.upsertCharacter('owner', { name: '두리', ...looks });
  const shared = await api.upsertCharacter('__global__', { name: '두리', ...looks });
  const ref = await api.putCharRefAsset(png(64, 64));
  await api.idbPut('characters', { ...(await api.idbGet('characters', { scope: here.scope, id: here.id })), ref_hash: ref.hash });
  return { api, here, shared, ref };
}

test('a person on both rosters is drawn from the shared copy, and the 대표 그림 on the chat\'s copy still goes', async () => {
  const { api, here, shared, ref } = await fixture();
  const drawn = (await api.rosterForSession('chat', '', 'owner')).filter(row => row.name === '두리');
  assert.equal(drawn.length, 1, 'one 두리 in the roster a picture is drawn from');
  assert.equal(drawn[0].scope, '__global__', 'and it is the shared copy (the one with no picture)');
  assert.equal(await api.charRefChoice('__global__', shared.id), null, 'the shared copy alone has no reference: this was the bug');
  const choice = await api.castRefChoice('__global__', shared.id, '두리', 'owner');
  assert.equal(choice?.hash, ref.hash, 'the chat copy\'s 대표 그림 is found for the shared copy');
  assert.equal((await api.castRefChoice(here.scope, here.id, '두리', 'owner'))?.hash, ref.hash, 'drawn from the chat copy, it is its own');
});

test('ComfyUI is given the picture NovelAI would be: the namesake\'s, the worn costume\'s first, none when switched off, with the character\'s own 세기 · 충실도', async () => {
  const { api, here, shared, ref } = await fixture();
  const config = api.getConfig();
  config.nai = { ...config.nai, comfy_workflow_json: '{"1":{"inputs":{"image":"[[char1_ref]]"}},"2":{"inputs":{"image":"[[ref]]"}}}', image_reference: 'none' };
  config.card = { ...config.card, char_ref_mode: 'off', char_ref_strength: 0.7, char_ref_fidelity: 0.9 };
  api.setConfig(config);
  const sources = cast => api.comfyRegionImageSources(api.getConfig().nai, { characters: cast, sourceCharacterId: 'owner' }, '');
  const bytesOf = async hash => Buffer.from(await api.getCharRefAssetBytes(hash));
  // Drawn from the shared copy, which has no picture: the chat copy's 대표 그림, at the settings' numbers. 캐릭터마다
  // 참고 그림 쓰기 is 안 씀: the workflow's own [[char1_ref]] is the asking.
  let out = await sources([{ id: shared.id, scope: '__global__', name: '두리' }]);
  assert.deepEqual(Buffer.from(out.charRefs[0]), await bytesOf(ref.hash));
  assert.deepEqual(out.charRefOptions[0], { strength: undefined, fidelity: undefined, vibe: false });
  assert.deepEqual([out.refWeight, out.refFidelity], [0.7, 0.9]);
  assert.equal(out.all ?? null, null, '모든 그림에 › 안 씀: nothing is read for [[ref]]');
  // The costume worn has a picture of its own, and the character their own numbers and Vibe.
  const worn = await api.putCharRefAsset(png(48, 80));
  const row = await api.idbGet('characters', { scope: here.scope, id: here.id });
  await api.idbPut('characters', { ...row, ref_strength: 2, ref_fidelity: 0.5, ref_use: 'vibe', costumes: [{ name: '코트', attire: 'coat', image_hash: worn.hash }], active_costume: 0 });
  out = await sources([{ id: here.id, scope: here.scope, name: '두리' }]);
  assert.deepEqual(Buffer.from(out.charRefs[0]), await bytesOf(worn.hash), 'the costume\'s picture before the 대표 그림');
  assert.deepEqual(out.charRefOptions[0], { strength: 2, fidelity: 0.5, vibe: true });
  // 이 캐릭터 닮게 › 안 씀: no picture (the workflow gets the black stand-in and 0).
  await api.idbPut('characters', { ...(await api.idbGet('characters', { scope: here.scope, id: here.id })), ref_use: 'off' });
  out = await sources([{ id: here.id, scope: here.scope, name: '두리' }]);
  assert.deepEqual([out.charRefs[0], out.charRefOptions[0]], [null, null]);
  // 모든 그림에 › 정밀 참고 with a picture stored: read for [[ref]].
  const one = png(64, 64);
  await api.setReferenceImage(one.buffer.slice(one.byteOffset, one.byteOffset + one.byteLength));
  const set = nai => { const next = api.getConfig(); next.nai = { ...next.nai, ...nai }; api.setConfig(next); };
  set({ image_reference: 'none' });
  assert.equal((await sources([])).all ?? null, null, 'stored, and 안 씀: not sent');
  set({ image_reference: 'on', image_reference_strength: 1.2, image_reference_fidelity: 0.3 });
  out = await sources([]);
  assert.ok(out.all?.byteLength > 0); assert.deepEqual([out.allStrength, out.allFidelity], [1.2, 0.3]);
});

test('switched off on the copy drawn from, no namesake is asked; a picture of its own wins', async () => {
  const { api, shared } = await fixture();
  const row = await api.idbGet('characters', { scope: '__global__', id: shared.id });
  // 기록 says why, in the settings' words (generation.ts nai.char_ref.cast).
  assert.equal(await api.charRefWhyNot('__global__', shared.id), '대표 그림 없음(전역)');
  assert.equal(await api.charRefWhyNot('__global__', 'nobody'), '목록에서 못 찾음(__global__)');
  await api.idbPut('characters', { ...row, ref_use: 'off' });
  assert.equal(await api.castRefChoice('__global__', shared.id, '두리', 'owner'), null, '안 씀 stays 안 씀');
  assert.equal(await api.charRefWhyNot('__global__', shared.id), '이 캐릭터 닮게 · 안 씀');
  const own = await api.putCharRefAsset(png(32, 48));
  await api.idbPut('characters', { ...row, ref_use: '', ref_hash: own.hash });
  assert.equal((await api.castRefChoice('__global__', shared.id, '두리', 'owner'))?.hash, own.hash, 'the shared copy\'s own picture first');
});
