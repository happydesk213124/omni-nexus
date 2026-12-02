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
