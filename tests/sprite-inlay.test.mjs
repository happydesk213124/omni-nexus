import { unifiedSessionIdForCharacter } from '../.test-build/text-util.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { installHost } from '../tools/parity/host.mjs';

// 관리 › 저장하는 곳 › 표정 · 배경: a face kept as a file must be named by its bot (the whole bot written again); one
// kept in Risu's inlay storage is named by nothing. Whichever is chosen, and moved either way, no face may be lost.
let instance = 0;
const misun = { id: 't-misun', scope: 'global', name: '오미선', surname: '오', givenName: '미선', surnameAliases: [], givenAliases: [], triggers: [], tags: [], gender: 'female', voiceKey: '', fishId: '', fixed: false, gain: 0 };
const picture = seed => Uint8Array.from({ length: 96 }, (_, i) => (i * 7 + seed) & 0xff);
async function fixture({ inlay = true } = {}) {
  const host = installHost({ promptsDir: 'prompts' });
  const api = await import(`../.test-build/emotion-services.mjs?sprite-inlay=${++instance}`);
  await api.openDb();
  await risuai.setCharacterToIndex(0, { chaId: 'bot', name: 'Bot', additionalAssets: [], emotionImages: [], globalLore: [], chats: [{ id: 'chat', message: [] }] });
  await api.loadTtsData();
  api.ttsData().characters.push({ ...misun });
  await api.loadEmotionData();
  const inlays = new Map(), calls = { create: 0, save: 0, botWrites: 0 };
  if (inlay) {
    risuai.createInlay = async (data, options) => { const id = `0000000${++calls.create}-aaaa-4bbb-8ccc-dddddddddddd`; inlays.set(id, { name: options?.name, bytes: Uint8Array.from(data) }); data.fill(0); return id; };
    risuai.readInlay = async id => inlays.has(id) ? { data: `data:image/png;base64,${Buffer.from(inlays.get(id).bytes).toString('base64')}`, ext: 'png', type: 'image' } : null;
  }
  const saveAsset = risuai.saveAsset, setChar = risuai.setCharacterToIndex;
  risuai.saveAsset = async data => { calls.save++; return saveAsset.call(risuai, data); };
  risuai.setCharacterToIndex = async (index, char) => { calls.botWrites++; return setChar.call(risuai, index, char); };
  const bot = await api.currentEmotionBot(), person = api.ttsData().characters.at(-1);
  const listed = async () => (await risuai.getCharacterFromIndex(0)).additionalAssets.map(a => a[0]);
  const made = face => api.emotionData().made.find(m => m.face === face);
  const bytesOf = async face => { const raw = await api.readPicture(made(face).path); return raw instanceof Uint8Array ? [...raw] : raw instanceof ArrayBuffer ? [...new Uint8Array(raw)] : null; };
  return { api, host, bot, person, inlays, calls, listed, made, bytesOf };
}

test('봇 에셋 (the default): a face is a file, and goes on the bot', async () => {
  const f = await fixture();
  const sprite = await f.api.replaceSprite(f.person, 'sad', f.bot, picture(1));
  assert.equal(await f.api.spriteStoreMode(), 'asset');
  assert.equal(f.calls.create, 0);
  assert.equal(f.calls.save, 1);
  await f.api.registerMadeSprites();
  assert.deepEqual(await f.listed(), [sprite.name]);
  assert.equal(f.calls.botWrites, 1);
});

test('인레이 저장소: a face is kept by Risu and its record alone says where; no bot is written, to save it or to delete it', async () => {
  const f = await fixture();
  assert.deepEqual(await f.api.setSpriteStoreMode('inlay'), { moved: 0, failed: [] });
  assert.equal(await f.api.spriteStoreMode(), 'inlay');
  const sprite = await f.api.replaceSprite(f.person, 'sad', f.bot, picture(2));
  assert.match(sprite.path, /^inlay:0000000/);
  assert.equal(f.calls.save, 0, 'no file');
  assert.equal(sprite.name, 'omni_오미선_sad.png');
  assert.equal(f.inlays.values().next().value.name, 'omni_오미선_default_sad__char-t-misun__bot-bot.png');
  f.inlays.values().next().value.name = 'omni.png'; // Legacy entries still resolve by ID.
  await f.api.registerMadeSprites();
  assert.equal(f.calls.botWrites, 0, 'nothing to put on the bot');
  assert.deepEqual(await f.listed(), []);
  assert.deepEqual(await f.bytesOf('sad'), [...picture(2)], 'read back by its record');
  assert.equal((await f.api.findSprite(f.person, 'sad', f.bot)).path, sprite.path);
  assert.equal(await f.api.deleteSprite(f.person, 'sad', f.bot), true);
  assert.equal(f.calls.botWrites, 0, 'nor to take off it');
  assert.equal(f.made('sad'), undefined);
});

test('옮기기: every face goes to the inlay storage with the bot untouched, and comes back as a file on the bot', async () => {
  const f = await fixture();
  const sad = await f.api.replaceSprite(f.person, 'sad', f.bot, picture(3));
  const happy = await f.api.replaceSprite(f.person, 'happy', f.bot, picture(4));
  await f.api.registerMadeSprites();
  assert.equal(await f.api.spritesToMove('inlay'), 2);
  f.calls.botWrites = 0;
  const steps = [];
  const there = await f.api.setSpriteStoreMode('inlay', { before: (at, total, name) => { steps.push([at, total, name]); } });
  assert.equal(f.inlays.values().next().value.name, 'omni_오미선_default_sad__char-t-misun__bot-bot.png');
  assert.deepEqual(there, { moved: 2, failed: [] });
  assert.deepEqual(steps, [[0, 2, sad.name], [1, 2, happy.name]]);
  assert.ok(f.made('sad').path.startsWith('inlay:') && f.made('happy').path.startsWith('inlay:'));
  assert.deepEqual(await f.bytesOf('sad'), [...picture(3)]);
  assert.deepEqual(await f.bytesOf('happy'), [...picture(4)]);
  assert.equal(f.calls.botWrites, 0, 'the bot is not written');
  assert.deepEqual((await f.listed()).sort(), [sad.name, happy.name].sort(), 'and its rows are left as they were');
  assert.equal(await f.api.spritesToMove('inlay'), 0);
  assert.equal(await f.api.spritesToMove('asset'), 2);
  // A face whose row is still on the bot is taken off it when deleted.
  assert.equal(await f.api.deleteSprite(f.person, 'happy', f.bot), true);
  assert.deepEqual(await f.listed(), [sad.name]);

  const saved = f.calls.save;
  const back = await f.api.setSpriteStoreMode('asset');
  assert.deepEqual(back, { moved: 1, failed: [] });
  assert.equal(await f.api.spriteStoreMode(), 'asset');
  assert.equal(f.calls.save - saved, 1, 'a file again');
  assert.ok(!f.made('sad').path.startsWith('inlay:'));
  assert.deepEqual(await f.bytesOf('sad'), [...picture(3)]);
  await f.api.registerMadeSprites();
  const rows = (await risuai.getCharacterFromIndex(0)).additionalAssets.filter(a => a[0] === sad.name);
  assert.deepEqual(rows.map(a => a[1]), [f.made('sad').path], 'the bot names the new file, once');
});

test('옮기기: a face that cannot be read stays where it is and is said so; the rest go', async () => {
  const f = await fixture();
  await f.api.replaceSprite(f.person, 'sad', f.bot, picture(5));
  await f.api.replaceSprite(f.person, 'happy', f.bot, picture(6));
  const lost = f.made('sad').path, readImage = risuai.readImage;
  risuai.readImage = async path => { if (path === lost) throw new Error('missing asset'); return readImage.call(risuai, path); };
  const result = await f.api.setSpriteStoreMode('inlay');
  assert.equal(result.moved, 1);
  assert.deepEqual(result.failed.map(row => row.name), [f.made('sad').name]);
  assert.equal(f.made('sad').path, lost, 'its record is as it was');
  assert.ok(f.made('happy').path.startsWith('inlay:'));
});

test('a Risu with no inlay storage: the choice cannot be made, and one made elsewhere still saves a file', async () => {
  const f = await fixture({ inlay: false });
  await assert.rejects(f.api.setSpriteStoreMode('inlay'), /인레이 저장소/);
  assert.equal(await f.api.spriteStoreMode(), 'asset');
  // The setting came with a backup from a Risu that could.
  (await f.api.loadFolderData()).spriteStore = 'inlay';
  const sprite = await f.api.replaceSprite(f.person, 'sad', f.bot, picture(7));
  assert.ok(!sprite.path.startsWith('inlay:'));
  assert.equal(f.calls.save, 1);
  await f.api.registerMadeSprites();
  assert.deepEqual(await f.listed(), [sprite.name]);
});

test('옮기지 않기: only the place changes; what was made is used from where it is, and the next one goes to the new place', async () => {
  const f = await fixture();
  const sad = await f.api.replaceSprite(f.person, 'sad', f.bot, picture(8));
  await f.api.registerMadeSprites();
  f.calls.botWrites = 0;
  assert.deepEqual(await f.api.setSpriteStoreMode('inlay', {}, { move: false }), { moved: 0, failed: [] });
  assert.equal(await f.api.spriteStoreMode(), 'inlay');
  assert.equal(f.calls.create, 0, 'nothing was copied');
  assert.equal(f.made('sad').path, sad.path, 'the record is as it was');
  assert.deepEqual(await f.bytesOf('sad'), [...picture(8)], 'and its picture is read from the file');
  assert.equal((await f.api.findSprite(f.person, 'sad', f.bot)).path, sad.path);
  const happy = await f.api.replaceSprite(f.person, 'happy', f.bot, picture(9));
  assert.ok(happy.path.startsWith('inlay:'), 'the next one is kept by Risu');
  await f.api.registerMadeSprites();
  assert.equal(f.calls.botWrites, 0);
  // The other way: the inlay one stays, the next is a file.
  assert.deepEqual(await f.api.setSpriteStoreMode('asset', {}, { move: false }), { moved: 0, failed: [] });
  assert.ok(f.made('happy').path.startsWith('inlay:'));
  assert.deepEqual(await f.bytesOf('happy'), [...picture(9)]);
  const angry = await f.api.replaceSprite(f.person, 'angry', f.bot, picture(10));
  assert.ok(!angry.path.startsWith('inlay:'));
});

test('옮기기: several pictures go at once, never more than six, and every one arrives', async () => {
  const f = await fixture();
  const faces = Array.from({ length: 15 }, (_, i) => 'face' + i);
  for (const [i, face] of faces.entries()) await f.api.replaceSprite(f.person, face, f.bot, picture(20 + i));
  let running = 0, most = 0;
  const create = risuai.createInlay;
  risuai.createInlay = async (data, options) => {
    most = Math.max(most, ++running);
    await new Promise(resolve => setTimeout(resolve, 15));
    try { return await create(data, options); } finally { running--; }
  };
  const result = await f.api.setSpriteStoreMode('inlay');
  assert.deepEqual(result, { moved: 15, failed: [] });
  assert.ok(most > 1 && most <= 6, 'at once: ' + most);
  for (const [i, face] of faces.entries()) {
    assert.ok(f.made(face).path.startsWith('inlay:'), face);
    assert.deepEqual(await f.bytesOf(face), [...picture(20 + i)], face + ' is its own picture');
  }
  assert.equal(new Set(faces.map(face => f.made(face).path)).size, 15, 'each has its own inlay');
});

test('generated and imported faces identify the costume and both owners in Risu', async () => {
  const f = await fixture();
  await f.api.setSpriteStoreMode('inlay');
  const config = f.api.getConfig();
  config.nai = { ...config.nai, api_key: 'test', model: 'nai-diffusion-4-5-full' };
  f.api.setConfig(config);
  f.api.emotionData().settings.family = 'v4';
  await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', gender: 'girl', appearance: 'black hair',
    costumes: [{ name: 'default', attire: 'shirt' }, { name: '교복', attire: 'school uniform' }] });
  await f.api.makeSprite(f.person, 'sad', f.bot, true, 1);
  await f.api.replaceSprites([{ card: f.person, face: 'happy', costume: 1, bytes: picture(5) }], f.bot);
  assert.deepEqual([...f.inlays.values()].map(x => x.name), [
    'omni_오미선_교복_sad__char-t-misun__bot-bot.png',
    'omni_오미선_교복_happy__char-t-misun__bot-bot.png',
  ]);
});

test('concurrent picture requests share one inlay read and release it after completion', async () => {
  const f = await fixture();
  await f.api.setSpriteStoreMode('inlay');
  const { path } = await f.api.replaceSprite(f.person, 'sad', f.bot, picture(9));
  let reads = 0;
  const read = risuai.readInlay;
  risuai.readInlay = id => { reads++; return read(id); };
  const [a, b] = await Promise.all([f.api.readPicture(path), f.api.readPicture(path)]);
  assert.equal(reads, 1);
  assert.deepEqual(a, b);
  assert.notEqual(a.buffer, b.buffer);
  await f.api.readPicture(path);
  assert.equal(reads, 2);
});
