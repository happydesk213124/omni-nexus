import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { installHost } from '../tools/parity/host.mjs';

// 캐릭터 목록 저장 위치: a bot's people in its lorebook entry, or in plugin storage. Whatever is chosen, changed
// half-way or failed, nobody may be lost or shown twice.
let copy = 0;
async function fixture(withUi = false) {
  installHost({ promptsDir: 'prompts' });
  const built = await build({ stdin: { contents: [
    withUi ? 'import "./src/ui2/lists-chars.ts"; export { read as readSetting } from "./src/ui2/store.ts";' : '',
    'export { writeBotTtsCharacters } from "./src/storage/tts-roster.ts";',
    'export * from "./src/storage/character-roster.ts";',
    'export { flushShotAssets } from "./src/storage/shot-character.ts";',
    'export { loadFolderData, saveFolderData } from "./src/storage/folder-data.ts";',
    'export * from "./src/services/roster-store.ts";',
    'export { saveCharacterFolders, fileNewCharacter } from "./src/services/folders.ts";',
  ].join('\n'), resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', define: { __PLUGIN_ID__: '"omni-nexus"', __PLUGIN_VERSION__: '"t"' } });
  // Its own copy of the modules each time: nothing read for the last host is held.
  const api = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text + `\n// ${++copy}`).toString('base64'));
  const person = (id, extra = {}) => ({ id, name: id.toUpperCase(), aliases: [id], appearance: 'girl', schema_version: 2, ...extra });
  const entry = roster => ({ comment: 'omni.nexus.data.global', key: '', secondkey: '', alwaysActive: false, selective: false, mode: 'normal', insertorder: 0, content: JSON.stringify({ version: 1, characterId: 'bot1', roster }) });
  await risuai.setCharacterToIndex(0, { chaId: 'bot1', name: 'Bot one', chats: [{ id: 'chat', message: [] }], globalLore: [entry([person('a'), person('b'), person('c')])] });
  await risuai.setCharacterToIndex(1, { chaId: 'bot2', name: 'Bot two', chats: [{ id: 'chat', message: [] }], globalLore: [] });
  const lore = async (index = 0) => JSON.parse((await risuai.getCharacterFromIndex(index)).globalLore.find(e => e.comment === 'omni.nexus.data.global')?.content ?? '{"roster":[]}').roster;
  const kept = async (bot = 'bot1') => await risuai.pluginStorage.getItem('onx_roster_store_' + bot);
  const read = async (scope = 'bot1') => (await api.readCharacterRoster(scope)).map(row => [row.id, row.appearance]).sort();
  // Every write of a bot from here on.
  const botWrites = [], setChar = risuai.setCharacterToIndex;
  risuai.setCharacterToIndex = async (index, char) => { botWrites.push(index); return setChar(index, char); };
  const edit = (id, appearance, opts) => api.mutateCharacterRoster('bot1', rows => rows.map(row => row.id === id ? { ...row, appearance } : row), opts);
  return { api, person, lore, kept, read, botWrites, edit };
}
const ids = rows => rows.map(row => row.id).sort();

test('로어북 (the default): written into the bot as before, nothing in plugin storage', async () => {
  const f = await fixture();
  await f.api.mutateCharacterRoster('bot1', rows => [...rows, f.person('d')]);
  assert.deepEqual(ids(await f.lore()), ['a', 'b', 'c', 'd']);
  assert.deepEqual(f.botWrites, [0], 'one write of the bot');
  assert.equal(await risuai.pluginStorage.getItem('onx_roster_store'), null);
  assert.equal(await f.kept(), null);
  // The order written is the order read, checked exactly as it always was.
  assert.deepEqual((await f.api.readCharacterRoster('bot1')).map(row => row.id), ['a', 'b', 'c', 'd']);
});

test('플러그인 저장소: a conversion copies every bot once and deletes nothing; from then on the bot is never written', async () => {
  const f = await fixture();
  const result = await f.api.setRosterStoreMode('plugin');
  assert.deepEqual(result.failed, []);
  assert.equal(await f.api.rosterStoreMode(), 'plugin');
  assert.deepEqual(ids((await f.kept()).rows), ['a', 'b', 'c'], 'copied to plugin storage');
  assert.equal((await f.kept()).whole, true, 'as the whole roster: the bot\'s entry is not read from here on');
  assert.deepEqual(ids(await f.lore()), ['a', 'b', 'c'], 'and still in the bot: nothing was deleted');
  assert.equal(await f.kept('bot2'), null, 'a bot with nobody has nothing kept');
  assert.deepEqual(await f.read(), [['a', 'girl'], ['b', 'girl'], ['c', 'girl']], 'each person once');
  f.botWrites.length = 0;
  await f.edit('a', 'girl, red hair');
  await f.api.mutateCharacterRoster('bot1', rows => [...rows.filter(row => row.id !== 'b'), f.person('d')]);
  assert.deepEqual(f.botWrites, [], 'no write of the bot');
  assert.deepEqual(await f.read(), [['a', 'girl, red hair'], ['c', 'girl'], ['d', 'girl']], 'the edit, the delete and the new person');
  assert.deepEqual(ids(await f.lore()), ['a', 'b', 'c'], 'the bot as it was: its old copy of someone deleted is not read back');
  // A job sees its additions immediately but the store gets just the final roster.
  const writes = [], set = risuai.pluginStorage.setItem;
  risuai.pluginStorage.setItem = async (key, value) => {
    if (key === 'onx_roster_store_bot1') writes.push(key);
    return set(key, value);
  };
  await f.api.mutateCharacterRoster('bot1', rows => [...rows, f.person('e')], { buffer: true });
  await f.edit('e', 'girl, green eyes', { buffer: true });
  await f.edit('a', 'girl, glasses', { buffer: true });
  globalThis.__OMNI_INLINE_ACTIVE__ = () => true;
  try { await f.api.flushShotAssets(); }
  finally { delete globalThis.__OMNI_INLINE_ACTIVE__; }
  assert.equal(writes.length, 0);
  assert.deepEqual(ids((await f.kept()).rows), ['a', 'c', 'd']);
  assert.equal((await f.read()).find(([id])=>id==='e')[1], 'girl, green eyes');
  await f.api.flushShotAssets(0);
  assert.equal(writes.length, 1);
  assert.deepEqual(f.botWrites, []);
  assert.equal((await f.kept()).rows.find(row=>row.id==='e').appearance, 'girl, green eyes');
  assert.deepEqual((await f.kept()).rows.map(row=>row.id), ['a', 'c', 'd', 'e'], 'editing a person keeps their place');
  assert.deepEqual(ids((await f.kept()).rows), ['a', 'c', 'd', 'e']);
  assert.deepEqual(f.api.bufferedRosterTargets(), []);
  // Deleted, then made again under the same id: no longer gone.
  await f.api.mutateCharacterRoster('bot1', rows => [...rows, f.person('b', { appearance: 'boy' })]);
  assert.deepEqual((await f.kept()).gone, []);
  assert.deepEqual((await f.read()).find(row => row[0] === 'b'), ['b', 'boy'], 'the new one, not the bot\'s old copy');
  // 고아 메모리 정리 never touches a lorebook: what the entry still holds is the bot's own copy, and stays.
  const lore = await f.lore();
  const report = await f.api.orphanReport();
  assert.deepEqual(report.items, [], 'nothing in plugin storage is anyone\'s orphan');
  assert.equal(await f.api.cleanOrphans([{ kind: 'copies', botId: 'bot1' }]), 0, 'and no kind of line deletes the lorebook copy');
  assert.deepEqual(await f.lore(), lore);
  assert.deepEqual(ids((await f.api.readCharacterRoster('bot1'))), ['a', 'b', 'c', 'd', 'e']);
});

test('플러그인 저장소: a converted bot is read from plugin storage alone, its lorebook entry never opened', async () => {
  const f = await fixture();
  await f.api.mutateCharacterRoster('bot2', rows => [...rows, f.person('p')]);
  await f.api.setRosterStoreMode('plugin');
  assert.equal((await f.kept('bot2')).whole, true);
  // An entry nobody could read: a read that opened it would throw.
  const broke = async index => { const char = await risuai.getCharacterFromIndex(index); await risuai.setCharacterToIndex(index, { ...char, globalLore: char.globalLore.map(e => e.comment === 'omni.nexus.data.global' ? { ...e, content: 'broken{' } : e) }); };
  await broke(0); await broke(1);
  f.botWrites.length = 0;
  const fetched = [], getChar = risuai.getCharacterFromIndex;
  risuai.getCharacterFromIndex = async index => { fetched.push(index); return getChar(index); };
  assert.deepEqual(await f.read(), [['a', 'girl'], ['b', 'girl'], ['c', 'girl']]);
  assert.deepEqual(await f.read('bot2'), [['p', 'girl']]);
  await f.api.mutateCharacterRoster('bot2', rows => [...rows, f.person('q')]);
  await f.api.mutateCharacterRoster('bot2', rows => [...rows, f.person('r')], { buffer: true });
  assert.deepEqual(ids(await f.api.allCharacterRosters()).filter(id => id.length === 1), ['a', 'b', 'c', 'p', 'q', 'r']);
  await f.api.flushShotAssets(1);
  assert.deepEqual(ids((await f.kept('bot2')).rows), ['p','q','r']);
  assert.deepEqual(fetched.filter(index => index === 1), [], 'the bot that is not open is not fetched at all, to read or to write');
  assert.deepEqual(f.botWrites, []);
  risuai.getCharacterFromIndex = getChar;
});

test('플러그인 저장소: the open bot is read once to know it; after that its roster comes from plugin storage, the bot not read again', async () => {
  const f = await fixture();
  await f.api.setRosterStoreMode('plugin');
  const fetched = [], getChar = risuai.getCharacterFromIndex;
  risuai.getCharacterFromIndex = async index => { fetched.push(index); return getChar(index); };
  await f.read();
  const first = fetched.length;
  assert.ok(first <= 1, `at most one read of the bot to learn whose roster it is: ${first}`);
  for (let i = 0; i < 3; i++) assert.deepEqual(await f.read(), [['a', 'girl'], ['b', 'girl'], ['c', 'girl']]);
  assert.equal(fetched.length, first, 'every read after it: the bot not read (it is every chat of it)');
  // What plugin storage holds is the roster: an edit is read back with no read of the bot.
  await f.edit('a', 'girl, red hair');
  fetched.length = 0;
  assert.deepEqual((await f.read()).find(row => row[0] === 'a'), ['a', 'girl, red hair']);
  assert.deepEqual(fetched, []);
  risuai.getCharacterFromIndex = getChar;
});

test('플러그인 저장소: a bot that came after the conversion is read from its entry until its first write takes it whole', async () => {
  const f = await fixture();
  await f.api.setRosterStoreMode('plugin');
  const entry = { comment: 'omni.nexus.data.global', key: '', secondkey: '', alwaysActive: false, selective: false, mode: 'normal', insertorder: 0, content: JSON.stringify({ version: 1, characterId: 'elsewhere', roster: [f.person('z')] }) };
  await risuai.setCharacterToIndex(1, { chaId: 'bot2', name: 'Bot two', chats: [{ id: 'chat', message: [] }], globalLore: [entry] });
  f.botWrites.length = 0;
  assert.equal(await f.kept('bot2'), null);
  assert.deepEqual(await f.read('bot2'), [['z', 'girl']], 'its people show');
  await f.api.mutateCharacterRoster('bot2', rows => [...rows, f.person('y')], { buffer: true });
  assert.equal(await f.kept('bot2'), null);
  await f.api.flushShotAssets(1);
  assert.deepEqual(ids((await f.kept('bot2')).rows), ['y', 'z'], 'everyone, the entry\'s people too');
  assert.equal((await f.kept('bot2')).whole, true);
  assert.deepEqual(f.botWrites, [], 'and the bot was not written');
  assert.deepEqual(f.api.bufferedRosterTargets(), []);
  assert.deepEqual(ids(await f.lore(1)), ['z'], 'nothing deleted');
});

test('back to 로어북: the bot gets everyone as they now are, and what plugin storage held is deleted there', async () => {
  const f = await fixture();
  await f.api.setRosterStoreMode('plugin');
  await f.edit('a', 'girl, red hair');
  await f.api.mutateCharacterRoster('bot1', rows => [...rows.filter(row => row.id !== 'b'), f.person('d')]);
  const result = await f.api.setRosterStoreMode('lorebook');
  assert.deepEqual(result.failed, []);
  assert.deepEqual((await f.lore()).map(row => [row.id, row.appearance]).sort(), [['a', 'girl, red hair'], ['c', 'girl'], ['d', 'girl']], 'the edit, without the deleted, with the new');
  assert.equal(await f.kept(), null, 'plugin storage holds nothing for the bot: the move took its data with it');
  assert.equal(await risuai.pluginStorage.getItem('onx_roster_store'), null);
  assert.deepEqual(await f.read(), [['a', 'girl, red hair'], ['c', 'girl'], ['d', 'girl']]);
  assert.deepEqual((await f.api.orphanReport()).items, [], 'nothing left over to clean');
});

test('rows an older version kept aside in plugin storage are offered, named by their people, and cleared there alone', async () => {
  const f = await fixture();
  const lore = await f.lore();
  await risuai.pluginStorage.setItem('onx_roster_store_bot1', { rows: [], gone: [], old: [f.person('a'), f.person('c')] });
  await risuai.pluginStorage.setItem('onx_roster_store', { bots: ['bot1'] });
  const report = await f.api.orphanReport();
  assert.deepEqual(report.items.map(item => [item.kind, item.botId, item.count, item.people]), [['old', 'bot1', 2, ['A', 'C']]]);
  const told = [];
  assert.equal(await f.api.cleanOrphans(report.items, (item, cleared) => { told.push([item.kind, cleared]); }), 1);
  assert.deepEqual(told, [['old', true]], 'each line is told as it is done');
  assert.equal(await f.kept(), null);
  assert.deepEqual(await f.lore(), lore, 'the bot lorebook untouched');
});

test('a conversion that fails loses nobody: the rows are read from where they are', async () => {
  const f = await fixture();
  await f.api.setRosterStoreMode('plugin');
  await f.edit('a', 'girl, red hair');
  const setChar = risuai.setCharacterToIndex;
  risuai.setCharacterToIndex = async () => { throw new Error('host refused'); };
  const result = await f.api.setRosterStoreMode('lorebook');
  risuai.setCharacterToIndex = setChar;
  assert.equal(result.failed.length, 1);
  assert.match(result.failed[0].message, /host refused/);
  assert.equal(result.failed[0].name, 'Bot one');
  assert.deepEqual(await f.read(), [['a', 'girl, red hair'], ['b', 'girl'], ['c', 'girl']], 'still everyone, the edit included');
  // The next write of the roster finishes what the conversion could not.
  await f.edit('c', 'girl, tall');
  assert.deepEqual((await f.lore()).map(row => [row.id, row.appearance]).sort(), [['a', 'girl, red hair'], ['b', 'girl'], ['c', 'girl, tall']]);
  assert.equal((await f.kept())?.rows?.length ?? 0, 0);
});

test('a folder kept in plugin storage (대시보드 on 로어북): its people are written there, the others into the bot', async () => {
  const f = await fixture();
  const folders = store => [{ id: 'f1', name: '엑스트라', members: ['c'], ...(store ? { store: 'plugin' } : {}) }];
  await f.api.saveCharacterFolders('bot1', 'bot1', folders(true));
  assert.deepEqual(ids((await f.kept()).rows), ['c'], 'filed there: written to plugin storage');
  assert.deepEqual(ids(await f.lore()), ['a', 'b', 'c'], 'the bot not touched: its old copy stays');
  assert.deepEqual(f.botWrites, []);
  await f.edit('c', 'girl, tall');
  assert.deepEqual(f.botWrites, [], 'an edit of someone in the folder writes no bot');
  await f.edit('a', 'girl, red hair');
  assert.deepEqual(f.botWrites, [0], 'an edit of someone else writes the bot');
  assert.deepEqual(await f.read(), [['a', 'girl, red hair'], ['b', 'girl'], ['c', 'girl, tall']]);
  assert.deepEqual((await f.lore()).find(row => row.id === 'c').appearance, 'girl', 'the bot\'s old copy is left as it was');
  // 고아 메모리 정리 leaves the bot's old copy in its lorebook: a lorebook is never cleaned from here.
  assert.deepEqual((await f.api.orphanReport()).items, []);
  assert.deepEqual(ids(await f.lore()), ['a', 'b', 'c']);
  assert.deepEqual(await f.read(), [['a', 'girl, red hair'], ['b', 'girl'], ['c', 'girl, tall']], 'nobody gone');
  // The bake routes the new person using the folder chosen after registration.
  f.botWrites.length = 0;
  await f.api.mutateCharacterRoster('bot1', rows => [...rows, f.person('x')], { buffer: true });
  assert.deepEqual(f.api.bufferedRosterTargets().map(t => t.id), ['bot1'], 'waiting for the bake');
  const data = await f.api.loadFolderData();
  data.characters.bot1[0].memo = '지나가는 사람';
  await f.api.saveFolderData();
  await f.api.fileNewCharacter('bot1', 'bot1', 'x', '엑스트라');
  assert.deepEqual(ids((await f.kept()).rows), ['c']);
  await f.api.flushShotAssets(0);
  assert.deepEqual(ids((await f.kept()).rows), ['c', 'x']);
  assert.deepEqual(f.api.bufferedRosterTargets(), [], 'nothing left for the bake to write');
  assert.deepEqual(f.botWrites, []);
  // The folder's choice taken back: its people are written into the bot as they now are.
  await f.api.saveCharacterFolders('bot1', 'bot1', [{ id: 'f1', name: '엑스트라', members: ['c', 'x'] }]);
  assert.deepEqual((await f.lore()).map(row => [row.id, row.appearance]).sort(), [['a', 'girl, red hair'], ['b', 'girl'], ['c', 'girl, tall'], ['x', 'girl']]);
  assert.equal(await f.kept(), null, 'and plugin storage holds nobody');
  assert.deepEqual(await f.read(), [['a', 'girl, red hair'], ['b', 'girl'], ['c', 'girl, tall'], ['x', 'girl']]);
});

test('shared changes are available to later shots and wait for the bake too', async () => {
  const f = await fixture();
  await f.api.setRosterStoreMode('plugin');
  await f.api.mutateCharacterRoster('__global__', rows => [...rows, f.person('g')], {buffer:true});
  assert.deepEqual(await f.read('__global__'), [['g','girl']]);
  assert.deepEqual((await f.kept('__global__'))?.rows ?? [], []);
  await f.api.flushShotAssets(0);
  assert.deepEqual(ids((await f.kept('__global__')).rows), ['g']);
});

for (const failedKey of ['onx_roster_store_bot2','onx_roster_store']) test('a refused roster write stays pending until retry: '+failedKey, async () => {
  const f = await fixture();
  await f.api.setRosterStoreMode('plugin');
  await f.api.mutateCharacterRoster('bot2', rows=>[...rows,f.person('z')], {buffer:true});
  const set = risuai.pluginStorage.setItem;
  risuai.pluginStorage.setItem = async (key,value) => key === failedKey ? false : set(key,value);
  await assert.rejects(f.api.flushShotAssets(1), /storage|roster/i);
  assert.deepEqual(f.api.bufferedRosterTargets().map(t=>t.id), ['bot2']);
  assert.deepEqual(await f.read('bot2'), [['z','girl']]);
  risuai.pluginStorage.setItem = set;
  await f.api.flushShotAssets(1);
  assert.deepEqual(f.api.bufferedRosterTargets(), []);
  assert.deepEqual(ids((await f.kept('bot2')).rows), ['z']);
  assert.ok((await risuai.pluginStorage.getItem('onx_roster_store')).bots.includes('bot2'));
});

test('고아 메모리 정리: what is kept for a bot that is gone, only when the list of bots can say so', async () => {
  const f = await fixture();
  await f.api.setRosterStoreMode('plugin');
  await f.api.saveCharacterFolders('bot1', 'bot1', [{ id: 'f1', name: '학교', members: ['a'] }]);
  // The bot is deleted: another stands at its index.
  await risuai.setCharacterToIndex(0, { chaId: 'other', name: 'Other', chats: [], globalLore: [] });
  const getDatabase = risuai.getDatabase;
  risuai.getDatabase = async () => null;
  assert.deepEqual(await f.api.orphanReport(), { items: [], listed: false }, 'a list that cannot be read says nobody is gone');
  assert.equal(await f.api.cleanOrphans([{ kind: 'bot', botId: 'bot1' }, { kind: 'folders', botId: 'bot1' }]), 0, 'and nothing is deleted on its word');
  risuai.getDatabase = getDatabase;
  const report = await f.api.orphanReport();
  assert.equal(report.listed, true);
  assert.deepEqual(report.items.map(item => [item.kind, item.botId, item.count]), [['bot', 'bot1', 3], ['folders', 'bot1', 1]]);
  assert.deepEqual(report.items[0].people, ['A', 'B', 'C'], 'a gone bot is named by its people: the sheet has no bot name to show');
  // Back before the cleaning (a backup restored): it keeps its own.
  await risuai.setCharacterToIndex(2, { chaId: 'bot1', name: 'Bot one', chats: [], globalLore: [] });
  assert.equal(await f.api.cleanOrphans(report.items), 0);
  assert.deepEqual(ids((await f.kept()).rows), ['a', 'b', 'c']);
  await risuai.setCharacterToIndex(2, { chaId: 'x2', name: 'X', chats: [], globalLore: [] });
  assert.equal(await f.api.cleanOrphans(report.items), 2);
  assert.equal(await f.kept(), null);
  assert.equal((await f.api.loadFolderData()).characters.bot1, undefined);
});

test('전역 캐릭터 go along: copied to plugin storage, read and written with no module read; back to 로어북 into the module, the plugin copy deleted', async () => {
  const f = await fixture();
  const shared = roster => ({ comment: 'omni.nexus.data.globalcharacter', key: '', secondkey: '', alwaysActive: false, selective: false, mode: 'normal', insertorder: 0, content: JSON.stringify({ version: 1, roster }) });
  await risuai.setDatabase({ modules: [{ id: 'inlay-inray-display', name: 'Omni', lorebook: [shared([f.person('me', { appearance: 'boy' }), f.person('rin')])] }] });
  const inModule = async () => JSON.parse((await risuai.getDatabase(['modules'])).modules[0].lorebook.find(e => e.comment === 'omni.nexus.data.globalcharacter')?.content ?? '{"roster":[]}').roster;
  assert.deepEqual((await f.api.setRosterStoreMode('plugin')).failed, []);
  assert.deepEqual(ids((await f.kept('__global__')).rows), ['me', 'rin'], 'copied to plugin storage');
  assert.equal((await f.kept('__global__')).whole, true);
  // From here on the shared roster asks for no module: not to read it, not to write it.
  const getDatabase = risuai.getDatabase, setDatabase = risuai.setDatabase;
  let moduleReads = 0, moduleWrites = 0;
  risuai.getDatabase = async keys => { if (keys?.includes?.('modules')) moduleReads++; return getDatabase(keys); };
  risuai.setDatabase = async next => { if (next?.modules) moduleWrites++; return setDatabase(next); };
  assert.deepEqual(await f.read('__global__'), [['me', 'boy'], ['rin', 'girl']]);
  await f.api.mutateCharacterRoster('__global__', rows => [...rows.map(row => row.id === 'rin' ? { ...row, appearance: 'girl, twintails' } : row), f.person('yuna')]);
  assert.deepEqual(await f.read('__global__'), [['me', 'boy'], ['rin', 'girl, twintails'], ['yuna', 'girl']]);
  assert.deepEqual([moduleReads, moduleWrites], [0, 0], 'the module is not read nor written');
  risuai.getDatabase = getDatabase; risuai.setDatabase = setDatabase;
  assert.deepEqual(ids(await inModule()), ['me', 'rin'], 'the module as it was: an old copy');
  // 고아 메모리 정리: the module's copy is the module's own and is not offered; the shared roster is never a gone bot.
  assert.deepEqual((await f.api.orphanReport()).items.filter(item => item.botId === '__global__'), []);
  assert.equal(await f.api.cleanOrphans([{ kind: 'bot', botId: '__global__' }]), 0, 'the shared roster is never deleted as a gone bot');
  assert.deepEqual(ids(await inModule()), ['me', 'rin'], 'the module entry stays');
  // Back to 로어북: everyone as they now are, into the module; what plugin storage held is deleted there.
  assert.deepEqual((await f.api.setRosterStoreMode('lorebook')).failed, []);
  assert.deepEqual(ids(await inModule()), ['me', 'rin', 'yuna']);
  assert.equal(await f.kept('__global__'), null, 'no plugin copy left behind');
  assert.deepEqual(await f.read('__global__'), [['me', 'boy'], ['rin', 'girl, twintails'], ['yuna', 'girl']]);
});

test('settings show the saved choice without opening the character tab', async () => {
  const { api } = await fixture(true);
  await risuai.pluginStorage.setItem('onx_folders', { version:1, rosterStore:'plugin' });
  assert.equal(api.readSetting('rst:place'), '');
  await api.loadFolderData();
  assert.equal(api.readSetting('rst:place'), 'plugin');
});

test('failed location reads block character and voice writes until the saved location is available', async () => {
  const f = await fixture();
  const store = risuai.pluginStorage, get = store.getItem.bind(store);
  await store.setItem('onx_folders', { version:1, rosterStore:'plugin' });
  store.getItem = async key => {
    if (key === 'onx_folders') throw new Error('unavailable');
    return get(key);
  };
  await assert.rejects(f.edit('a','changed'), /unavailable/);
  await assert.rejects(f.api.writeBotTtsCharacters('bot1', [{name:'A'}]), /unavailable/);
  assert.deepEqual(f.botWrites, []);
  store.getItem = get;
  assert.equal(await f.api.rosterStoreMode(), 'plugin');
  await f.edit('a','changed');
  assert.deepEqual(f.botWrites, []);
  assert.equal((await f.kept()).rows.find(row => row.id === 'a').appearance, 'changed');
});

test('a damaged storage choice cannot silently authorize a lorebook write', async () => {
  const f = await fixture();
  await risuai.pluginStorage.setItem('onx_folders', { version:1, rosterStore:'invalid' });
  await assert.rejects(f.edit('a','changed'), /저장 위치/);
  assert.deepEqual(f.botWrites, []);
});

test('no storage API is not an empty store and cannot authorize writes', async () => {
  const f = await fixture();
  delete risuai.pluginStorage;
  delete risuai.getLocalPluginStorage;
  await assert.rejects(f.edit('a','changed'), /pluginStorage/);
  await assert.rejects(f.api.writeBotTtsCharacters('bot1', [{name:'A'}]), /pluginStorage/);
  assert.deepEqual(f.botWrites, []);
});
