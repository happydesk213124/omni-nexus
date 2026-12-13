import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { installHost } from '../tools/parity/host.mjs';

// 저장하는 곳 › 캐릭터 정보: a bot's TTS characters (목소리 배정) go where its people go. In the bot's lorebook entry
// every new speaker is the whole bot written again; in plugin storage it is one key, and the bot is not opened.
let copy = 0;
async function fixture() {
  installHost({ promptsDir: 'prompts' });
  const built = await build({ stdin: { contents: [
    'export * from "./src/storage/tts-roster.ts";',
    'export { loadFolderData, saveFolderData } from "./src/storage/folder-data.ts";',
    'export { setRosterStoreMode, rosterStoreMode, orphanReport, cleanOrphans } from "./src/services/roster-store.ts";',
    'export { inlayShotRows } from "./src/storage/shot-inlay.ts";',
  ].join('\n'), resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', define: { __PLUGIN_ID__: '"omni-nexus"', __PLUGIN_VERSION__: '"t"' } });
  const api = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text + `\n// tts ${++copy}`).toString('base64'));
  const voice = (id, extra = {}) => ({ id, scope: 'bot:bot1', name: id.toUpperCase(), surname: '', givenName: '', voiceKey: 'v-' + id, fishId: '', triggers: [id], tags: [], surnameAliases: [], givenAliases: [], gender: 'female', fixed: false, gain: 1, ...extra });
  const entry = characters => ({ comment: 'omni.nexus.tts', key: '', secondkey: '', alwaysActive: false, selective: false, mode: 'normal', insertorder: 0, content: JSON.stringify({ version: 1, characterId: 'bot1', characters }) });
  await risuai.setCharacterToIndex(0, { chaId: 'bot1', name: 'Bot one', chats: [{ id: 'chat', message: [] }], globalLore: [entry([voice('a'), voice('b')])] });
  await risuai.setCharacterToIndex(1, { chaId: 'bot2', name: 'Bot two', chats: [{ id: 'chat', message: [] }], globalLore: [] });
  const lore = async (index = 0) => JSON.parse((await risuai.getCharacterFromIndex(index)).globalLore.find(e => e.comment === 'omni.nexus.tts')?.content ?? '{"characters":[]}').characters.map(row => row.id);
  const kept = async (bot = 'bot1') => (await risuai.pluginStorage.getItem('onx_tts_roster_' + bot))?.value?.characters?.map(row => row.id) ?? null;
  const botWrites = [], botReads = [], setChar = risuai.setCharacterToIndex, getChar = risuai.getCharacterFromIndex;
  risuai.setCharacterToIndex = async (index, char) => { botWrites.push(index); return setChar(index, char); };
  risuai.getCharacterFromIndex = async index => { botReads.push(index); return getChar(index); };
  const read = async (bot = 'bot1') => (await api.readBotTtsCharacters(bot))?.map(row => row.id) ?? null;
  return { api, voice, lore, kept, read, botWrites, botReads };
}

test('봇 로어북 (the default): a new speaker is written into the bot, nothing in plugin storage', async () => {
  const f = await fixture();
  await f.api.writeBotTtsCharacters('bot1', [f.voice('a'), f.voice('b'), f.voice('c')]);
  assert.deepEqual(await f.lore(), ['a', 'b', 'c']);
  assert.deepEqual(f.botWrites, [0], 'one write of the bot');
  assert.equal(await f.kept(), null);
  assert.equal(await risuai.pluginStorage.getItem('onx_tts_roster'), null);
});

test('플러그인 저장소: the move copies a bot that has voices, and from then on the bot is neither written nor read for them', async () => {
  const f = await fixture();
  const steps = [];
  const result = await f.api.setRosterStoreMode('plugin', { after: (name, error) => { steps.push([name, error]); } });
  assert.deepEqual(result.failed, []);
  assert.deepEqual(steps.filter(([name]) => name.includes('목소리 배정')), [['Bot one · 목소리 배정', null]], 'the bot with voices is said, the one with none is passed over');
  assert.deepEqual(await f.kept(), ['a', 'b'], 'copied to plugin storage');
  assert.deepEqual(await f.lore(), ['a', 'b'], 'and still in the bot: nothing was deleted');
  assert.equal(await f.kept('bot2'), null, 'a bot with no voices has nothing kept');
  assert.deepEqual((await risuai.pluginStorage.getItem('onx_tts_roster')).bots, ['bot1']);

  f.botWrites.length = 0; f.botReads.length = 0;
  await f.api.writeBotTtsCharacters('bot1', [f.voice('a'), f.voice('c')]);
  assert.deepEqual(f.botWrites, [], 'no write of the bot');
  assert.deepEqual(await f.read(), ['a', 'c'], 'the new speaker and the one taken out');
  assert.deepEqual(f.botReads, [], 'and the bot was not opened to read them');
  assert.deepEqual(await f.lore(), ['a', 'b'], 'the bot as it was: its old copy is not read back');
  // A bot that came after the move: its first save goes to plugin storage, its lorebook untouched.
  f.botWrites.length = 0;
  await f.api.writeBotTtsCharacters('bot2', [f.voice('z', { scope: 'bot:bot2' })]);
  assert.deepEqual(f.botWrites, []);
  assert.deepEqual(await f.kept('bot2'), ['z']);
  // Emptied, the list stays a list: the lorebook's old copy does not come back.
  await f.api.writeBotTtsCharacters('bot1', []);
  assert.deepEqual(await f.read(), []);
});

test('back to 봇 로어북: the bot gets the voices as they now are, and plugin storage lets them go', async () => {
  const f = await fixture();
  await f.api.setRosterStoreMode('plugin');
  await f.api.writeBotTtsCharacters('bot1', [f.voice('a'), f.voice('c')]);
  const result = await f.api.setRosterStoreMode('lorebook');
  assert.deepEqual(result.failed, []);
  assert.deepEqual(await f.lore(), ['a', 'c'], 'written into the bot');
  assert.equal(await f.kept(), null, 'and deleted from plugin storage');
  assert.equal(await risuai.pluginStorage.getItem('onx_tts_roster'), null);
  assert.deepEqual(await f.read(), ['a', 'c']);
});

test('a bot that cannot be written keeps its voices in plugin storage', async () => {
  const f = await fixture();
  await f.api.setRosterStoreMode('plugin');
  await f.api.writeBotTtsCharacters('bot1', [f.voice('a'), f.voice('c')]);
  const setChar = risuai.setCharacterToIndex;
  risuai.setCharacterToIndex = async () => { throw new Error('Character lorebook writing unavailable'); };
  const result = await f.api.setRosterStoreMode('lorebook');
  risuai.setCharacterToIndex = setChar;
  assert.ok(result.failed.some(row => row.name.includes('목소리 배정')), JSON.stringify(result.failed));
  assert.deepEqual(await f.kept(), ['a', 'c'], 'nothing was deleted');
  assert.deepEqual(await f.read(), ['a', 'c'], 'and they are read from where they are');
  assert.deepEqual(await f.lore(), ['a', 'b'], 'the bot as it was');
});

test('안 쓰는 기억 정리: a gone bot\'s voices and its list of inlay pictures are offered and cleared; a bot that is there keeps its own', async () => {
  const f = await fixture();
  await f.api.setRosterStoreMode('plugin');
  await f.api.writeBotTtsCharacters('gone', [f.voice('x', { scope: 'bot:gone' }), f.voice('y', { scope: 'bot:gone' })]);
  const name = 'inxshot_card_1.srisu_abc.i3f2a1b4c-0d9e-4a7b-8c6d-112233445566.webp';
  for (const bot of ['gone', 'bot1']) await risuai.pluginStorage.setItem('onx_inlay_shots_' + bot, { version: 1, value: [[name, '3f2a1b4c-0d9e-4a7b-8c6d-112233445566']] });
  await risuai.pluginStorage.setItem('onx_inlay_shots', { version: 1, bots: ['gone', 'bot1'] });

  const report = await f.api.orphanReport();
  assert.equal(report.listed, true);
  const mine = report.items.filter(item => item.kind === 'voices' || item.kind === 'shots').map(item => [item.kind, item.botId, item.count, item.people || null]);
  assert.deepEqual(mine, [['voices', 'gone', 2, ['X', 'Y']], ['shots', 'gone', 1, null]], 'only the gone bot\'s');
  // Asked for a bot that is there too (it came back meanwhile): left alone.
  const cleared = [];
  const done = await f.api.cleanOrphans([{ kind: 'voices', botId: 'gone' }, { kind: 'shots', botId: 'gone' }, { kind: 'voices', botId: 'bot1' }, { kind: 'shots', botId: 'bot1' }], (item, ok) => { cleared.push([item.kind, item.botId, ok]); });
  assert.equal(done, 2);
  assert.deepEqual(cleared, [['voices', 'gone', true], ['shots', 'gone', true], ['voices', 'bot1', false], ['shots', 'bot1', false]]);
  assert.equal(await f.kept('gone'), null);
  assert.deepEqual(await f.kept(), ['a', 'b'], 'the bot that is there keeps its voices');
  assert.deepEqual(await f.api.inlayShotRows('gone'), []);
  assert.equal((await f.api.inlayShotRows('bot1')).length, 1, 'and its pictures');
  assert.deepEqual((await f.api.orphanReport()).items.filter(item => item.kind === 'voices' || item.kind === 'shots'), []);
});
