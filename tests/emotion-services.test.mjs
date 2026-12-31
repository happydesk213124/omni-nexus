import test from 'node:test';
import assert from 'node:assert/strict';
import { installHost } from '../tools/parity/host.mjs';
import { sessionIdHash, unifiedSessionIdForCharacter } from '../.test-build/text-util.mjs';

let instance = 0;
let previousDevice;
const misun = { id: 't-misun', scope: 'global', name: '오미선', surname: '오', givenName: '미선', surnameAliases: ['Oh'], givenAliases: ['Misun'], triggers: [], tags: [], gender: 'female', voiceKey: '', fishId: '', fixed: false, gain: 0 };
async function fixture(assets = []) {
  // installHost replaces the global Risu bridge. Drain the old device's queued
  // sprite registrations before they can write to the next device's bot.
  await previousDevice?.registerMadeSprites();
  const host = installHost({ promptsDir: 'prompts' });
  const api = await import(`../.test-build/emotion-services.mjs?instance=${++instance}`);
  previousDevice = api;
  await api.openDb();
  const config = api.getConfig();
  config.nai = { ...config.nai, api_key: 'test', model: 'nai-diffusion-4-5-full' };
  api.setConfig(config);
  await risuai.setCharacterToIndex(0, { chaId: 'bot', name: 'Bot', additionalAssets: assets, emotionImages: [['Misun happy', 'assets/emotion-happy.png']], globalLore: [], chats: [{ id: 'chat', message: [] }] });
  await api.loadTtsData();
  api.ttsData().characters.push({ ...misun });
  await api.loadEmotionData();
  api.emotionData().settings.family = 'v4';
  const bot = await api.currentEmotionBot();
  return { api, host, bot, person: api.ttsData().characters.at(-1) };
}

test("the bot's own images are found under any of the person's names; Omni's own sprite comes first", async () => {
  const f = await fixture([['미선_sad', 'assets/sad.png', 'png'], ['하린_sad', 'assets/harin.png', 'png']]);
  assert.equal(f.bot.id, 'bot');
  assert.deepEqual(await f.api.findSprite(f.person, 'sad', f.bot), { face: 'sad', name: '미선_sad', path: 'assets/sad.png', source: 'bot' });
  assert.equal((await f.api.findSprite(f.person, 'happy', f.bot))?.path, 'assets/emotion-happy.png', 'Risu emotion images count too');
  assert.equal(await f.api.findSprite(f.person, 'angry', f.bot), null);
  f.api.emotionData().settings.useExisting = false;
  assert.equal(await f.api.findSprite(f.person, 'sad', f.bot), null, 'off: the bot\'s images are not used');
  f.api.emotionData().made.push({ bot: 'bot', person: 't-misun', face: 'sad', name: 'omni_오미선_sad.png', path: 'assets/mine.png', registered: true, at: 1 });
  assert.equal((await f.api.findSprite(f.person, 'sad', f.bot))?.source, 'omni');
});

test('a sprite is drawn from the roster looks with fixed tags, saved, and registered only once no reply streams', async () => {
  const f = await fixture([['오미선_sad.png', 'assets/old.png', 'png']]);
  await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', aliases: ['미선', 'Misun'], gender: 'girl', appearance: 'girl, black hair, short hair, blue eyes, nipples, 1.2::penis::, large breasts' });
  let streaming = true;
  globalThis.__OMNI_REPLY_STREAMING__ = () => streaming;
  try {
    const before = f.host.naiRequests.length, llmBefore = f.host.llmRequests.length;
    const sprite = await f.api.makeSprite(f.person, 'sad', f.bot);
    assert.equal(sprite.name, 'omni_오미선_sad.png');
    assert.equal(f.host.naiRequests.length - before, 1, 'one NovelAI call');
    assert.equal(f.host.llmRequests.length - llmBefore, 0, 'no LLM');
    const prompt = JSON.stringify(f.host.naiRequests.at(-1).body);
    assert.match(prompt, /black hair, short hair, blue eyes/);
    assert.match(prompt, /2::sad::, frown, downcast eyes/);
    assert.match(prompt, /2::cowboy shot::/);
    const sent = f.host.naiRequests.at(-1).body, body = typeof sent === 'string' ? JSON.parse(sent) : sent;
    assert.doesNotMatch(String(body.input || ''), /penis/, 'the default list keeps the male anatomy words out of a portrait shown on every line (a girl\'s nipples are the user\'s to list)');
    assert.doesNotMatch(JSON.stringify(f.host.naiRequests.at(-1).body), /nude, naked, nipples, penis/, 'the negative is the preset\'s alone');
    const listed = async () => (await risuai.getCharacterFromIndex(0)).additionalAssets;
    await new Promise(r => setTimeout(r, 2000));
    assert.deepEqual((await listed()).map(a => a[1]), ['assets/old.png'], 'not while a reply streams');
    streaming = false;
    for (let i = 0; i < 40 && !(await listed()).some(a => a[1] === sprite.path); i++) await new Promise(r => setTimeout(r, 100));
    const rows = await listed();
    // Omni's picture is `omni_…`: the bot's own asset of that face stays as it was, beside it.
    assert.deepEqual(rows.map(a => a.slice(0, 2)), [['오미선_sad.png', 'assets/old.png'], ['omni_오미선_sad.png', sprite.path]]);
    assert.equal(f.api.emotionData().made.at(-1).registered, true);
  } finally { delete globalThis.__OMNI_REPLY_STREAMING__; }
});

test('자동 누끼: a face drawn on white (V4.5) is read to take its white; one drawn transparent (V5) is saved as it comes, never read', async () => {
  const f = await fixture();
  await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', aliases: ['미선'], gender: 'girl', appearance: 'girl, black hair' });
  let reads = 0;
  // Decoding a picture starts here; a host with none leaves the picture as it was (it is saved all the same).
  globalThis.createImageBitmap = async () => { reads++; throw new Error('no decoder in this host'); };
  try {
    await f.api.makeSprite(f.person, 'sad', f.bot, true);
    assert.equal(reads, 1, 'V4.5: read once, for its white');
    f.api.emotionData().settings.family = 'v5';
    await f.api.makeSprite(f.person, 'happy', f.bot, true);
    assert.equal(reads, 1, 'V5 transparent: not read at all');
    assert.match(JSON.stringify(f.host.naiRequests.at(-1).body), /transparent background/);
    // 투명 배경 off: drawn on white, so read; 자동 누끼 off: never read.
    f.api.emotionData().settings.transparent = false;
    await f.api.makeSprite(f.person, 'angry', f.bot, true);
    assert.equal(reads, 2);
    f.api.emotionData().settings.autoCutout = false;
    await f.api.makeSprite(f.person, 'cry', f.bot, true);
    assert.equal(reads, 2, '자동 누끼 off');
    assert.equal(f.api.emotionData().made.length, 4, 'every face saved');
  } finally { delete globalThis.createImageBitmap; }
});

test('faces asked together wait in one line, in order: the first is drawn, the rest know their place, and one asked again is not drawn twice', async () => {
  const f = await fixture();
  await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', aliases: ['미선'], gender: 'girl', appearance: 'girl, black hair' });
  const key = face => f.api.spriteJobKey('bot', f.person.id, face);
  const before = f.host.naiRequests.length;
  const runs = ['sad', 'happy', 'angry'].map(face => f.api.makeSprite(f.person, face, f.bot, true));
  assert.deepEqual(['sad', 'happy', 'angry', 'cry'].map(face => f.api.spriteJobPlace(key(face))), [0, 1, 2, -1], 'drawn now, one before it, two before it, not asked');
  assert.equal(f.api.makeSprite(f.person, 'happy', f.bot, true), runs[1], 'asked again while it waits: the same draw');
  await runs[0];
  assert.equal(f.api.spriteJobPlace(key('happy')), 0, 'the next one up');
  const made = await Promise.all(runs);
  assert.equal(f.host.naiRequests.length - before, 3, 'three faces, three drawings');
  assert.equal(f.api.spriteJobPlace(key('angry')), -1);
  // Their registration on the bot runs behind: waited out here (by this module's own records: a path is a counter the
  // fake host starts again for each test, so an earlier test's late registration may have put the same paths here).
  for (let i = 0; i < 80 && !f.api.emotionData().made.every(m => m.registered); i++) await new Promise(r => setTimeout(r, 100));
});

test('a person deleted from the roster: every face Omni drew of them goes from the records and the bot\'s assets; another person\'s and the bot\'s own stay', async () => {
  const f = await fixture([['오미선_sad.png', 'assets/own-sad.png', 'png']]);
  await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', aliases: ['미선'], gender: 'girl', appearance: 'girl, black hair' });
  const made = [await f.api.makeSprite(f.person, 'happy', f.bot, true), await f.api.makeSprite(f.person, 'angry', f.bot, true)];
  f.api.emotionData().made.push({ bot: 'bot', person: 'char:other', face: 'happy', name: 'omni_다른_happy.png', path: 'assets/other.png', registered: true, at: 1 });
  f.api.emotionData().seen[f.person.id] = ['happy'];
  const listed = async () => (await risuai.getCharacterFromIndex(0)).additionalAssets.map(a => a[0]);
  for (let i = 0; i < 80 && !f.api.emotionData().made.every(m => m.registered); i++) await new Promise(r => setTimeout(r, 100));
  assert.equal(await f.api.deleteFacesOf([f.person.id, 'char:nobody'], f.bot), 2, 'both of theirs');
  const rows = await listed();
  assert.ok(made.every(one => !rows.includes(one.name)), 'out of the bot\'s assets: ' + rows);
  assert.ok(rows.includes('오미선_sad.png'), 'the bot\'s own picture stays');
  assert.deepEqual(f.api.emotionData().made.map(m => m.person), ['char:other'], 'another person\'s faces stay');
  assert.equal(f.api.emotionData().seen[f.person.id], undefined, 'and what was seen of them is forgotten');
  assert.equal(await f.api.deleteFacesOf([f.person.id], f.bot), 0, 'nothing left of theirs');
});

test('지우기: Omni\'s picture of one face goes from the records and the bot\'s assets; the bot\'s own picture of it is the face again', async () => {
  const f = await fixture([['오미선_sad.png', 'assets/old.png', 'png']]);
  await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', aliases: ['미선'], gender: 'girl', appearance: 'girl, black hair' });
  const made = await f.api.makeSprite(f.person, 'sad', f.bot, true);
  const listed = async () => (await risuai.getCharacterFromIndex(0)).additionalAssets.map(a => a[0]);
  for (let i = 0; i < 40 && !(await listed()).includes(made.name); i++) await new Promise(r => setTimeout(r, 100));
  assert.equal((await f.api.findSprite(f.person, 'sad', f.bot)).source, 'omni');
  assert.equal(await f.api.deleteSprite(f.person, 'sad', f.bot), true);
  const rows = await listed();
  assert.ok(!rows.includes(made.name) && rows.includes('오미선_sad.png'), "Omni's row went, the bot's own stays: " + rows);
  assert.equal(f.api.emotionData().made.some(m => m.face === 'sad'), false);
  const now = await f.api.findSprite(f.person, 'sad', f.bot);
  assert.deepEqual([now.source, now.path], ['bot', 'assets/old.png'], "the bot's own picture again");
  assert.equal(await f.api.deleteSprite(f.person, 'sad', f.bot), false, 'nothing of Omni\'s left to take');
});

test('a failed draw is tried again after a wait (not on every redraw, not never); 만들기 tries at once', async () => {
  const f = await fixture();
  await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', aliases: ['미선'], gender: 'girl', appearance: 'girl, black hair, blue eyes' });
  const config = f.api.getConfig(), key = config.nai.api_key;
  f.api.setConfig({ ...config, nai: { ...config.nai, api_key: '' } });
  await assert.rejects(f.api.makeSprite(f.person, 'happy', f.bot), /API 키/);
  assert.deepEqual(f.api.spriteStatus('bot', f.person.id, 'happy'), { state: 'failed', message: 'NovelAI API 키를 먼저 넣어 주세요.' }, 'the viewer can say why');
  f.api.setConfig({ ...f.api.getConfig(), nai: { ...f.api.getConfig().nai, api_key: key } });
  const before = f.host.naiRequests.length;
  await assert.rejects(f.api.makeSprite(f.person, 'happy', f.bot), /API 키/, 'within the wait: the last failure, nothing asked');
  assert.equal(f.host.naiRequests.length, before);
  const sprite = await f.api.makeSprite(f.person, 'happy', f.bot, true);
  assert.equal(f.host.naiRequests.length, before + 1, '만들기: drawn at once');
  assert.equal(f.api.spriteStatus('bot', f.person.id, 'happy').state, '', 'done: no failure left');
  // A picture that cannot be read back is forgotten, so it is drawn again.
  assert.ok(await f.api.findSprite(f.person, 'happy', f.bot));
  await f.api.forgetMade('bot', f.person.id, 'happy');
  assert.equal((await f.api.findSprite(f.person, 'happy', f.bot))?.path === sprite.path, false);
});

test('a place background: V5 at medium effort, nobody in it, the place tags', async () => {
  const f = await fixture();
  const before = f.host.naiRequests.length;
  await f.api.makeBackground('cafe, window, afternoon', f.bot);
  assert.equal(f.host.naiRequests.length, before + 1);
  const sent = f.host.naiRequests.at(-1).body, body = typeof sent === 'string' ? JSON.parse(sent) : sent;
  assert.match(String(body.input), /2::no humans::/);
  assert.match(String(body.input), /cafe, window, afternoon/);
  assert.match(String(body.model), /^nai-diffusion-5.*medium/, `the cheaper pass: ${body.model}`);
  assert.ok(await f.api.findBackground('cafe, window, afternoon', f.bot));
});

test('a background is saved as WebP at 50 (it is blurred behind the cast)', async () => {
  const f = await fixture();
  // A stand-in canvas: it "encodes" a small WebP and keeps the quality it was asked for.
  const asked = [], webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 4, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);
  const was = { createImageBitmap: globalThis.createImageBitmap, OffscreenCanvas: globalThis.OffscreenCanvas };
  globalThis.createImageBitmap = async () => ({ width: 1216, height: 832, close() {} });
  globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return { drawImage() {} }; } async convertToBlob(o) { asked.push(o); return new Blob([webp], { type: 'image/webp' }); } };
  try {
    const made = await f.api.makeBackground('library, night', f.bot);
    assert.match(made.name, /\.webp$/);
    assert.deepEqual(asked, [{ type: 'image/webp', quality: 0.5 }]);
  } finally { Object.assign(globalThis, was); }
});

test('a background is found again: after a reload (a long place), its tags in any order, by its asset name on the bot', async () => {
  const f = await fixture([['bg_park, bench, night', 'assets/bg-park.png', 'png']]);
  const long = 'cafe, indoor, window, afternoon, wooden table, sunlight, potted plant';
  const made = await f.api.makeBackground(long, f.bot);
  assert.equal(made.name, `omni_bg_${long}.${made.name.split('.').pop()}`, 'named by its tags, omni_ first');
  // A reload: the record comes back from storage, its whole place kept (it was cut to 40 characters, and never matched).
  await new Promise(r => setTimeout(r, 50));
  f.api.resetEmotionStore(); await f.api.loadEmotionData();
  assert.equal(f.api.emotionData().made.find(m => m.person === '__place__')?.face, long, 'the whole place, as saved');
  assert.equal((await f.api.findBackground(long, f.bot))?.path, made.path);
  assert.equal((await f.api.findBackground('potted plant, sunlight, Cafe, indoor, window, afternoon, wooden table', f.bot))?.path, made.path, 'the same tags in another order');
  // A record saved before the fix holds the first 40 characters: it is still that place's.
  const legacy = 'street, night, neon lights, rain, puddle, umbrella';
  f.api.emotionData().made.push({ bot: f.bot.id, person: '__place__', face: legacy.slice(0, 40), name: 'bg_0123456789ab.png', path: 'assets/bg-legacy.png', registered: true, at: 1 });
  assert.equal((await f.api.findBackground(legacy, f.bot))?.path, 'assets/bg-legacy.png');
  // Not in Omni's records at all: the bot's asset named by its tags.
  const bot = await f.api.findBackground('night, park, bench', f.bot);
  assert.equal(bot?.source, 'bot'); assert.equal(bot?.name, 'bg_park, bench, night');
  assert.equal(await f.api.findBackground('park, bench', f.bot), null, 'fewer tags is another place');
});

test('without looks no image is drawn, and faces seen in replies are remembered per TTS character', async () => {
  const f = await fixture();
  const before = f.host.naiRequests.length;
  await assert.rejects(f.api.makeSprite(f.person, 'happy', f.bot), /외형 태그가 없습니다/);
  assert.equal(f.host.naiRequests.length, before);
  const found = f.api.collectFaces(['오미선 (cheerful, whispering): "안녕!"\n미선 (sobbing): "흑흑, 미안해"\n누군가 (angry): "누구?"'], 'chat');
  assert.deepEqual([...found.get('t-misun')].sort(), ['cry', 'happy']);
  assert.deepEqual(f.api.emotionData().seen['t-misun'].sort(), ['cry', 'happy']);
});

test('외형 없음 · 눌러서 만들기: the character LLM makes them from their voice card and lines, into the bot roster, and every failed face of theirs goes again at once', async () => {
  const f = await fixture();
  f.person.tags = ['20대', '밝은'];
  await assert.rejects(f.api.makeSprite(f.person, 'happy', f.bot), /외형 태그가 없습니다/);
  await assert.rejects(f.api.makeSprite(f.person, 'sad', f.bot), /외형 태그가 없습니다/);
  assert.equal(f.api.spriteStatus('bot', f.person.id, 'happy').noLooks, true, 'failed for want of looks, and the viewer can tell');
  f.host.setLlmReply(JSON.stringify({ new_characters: [{ name: '오미선', aliases: ['미선', 'Misun'], gender: 'girl', appearance: 'girl, black hair, short hair, blue eyes', attire: 'white blouse' }] }));
  const before = f.host.llmRequests.length;
  await f.api.makeSpeakerLooks(f.person, f.bot, { said: ['안녕, 오늘도 왔네?'], story: ['카페 문이 열리고 단발머리 여자가 들어왔다.'] });
  const asked = JSON.stringify(f.host.llmRequests.slice(before));
  assert.equal(f.host.llmRequests.length - before, 1, 'one call');
  assert.match(asked, /Create exactly one character, \\"오미선\\"/);
  assert.match(asked, /gender female; tags 20대, 밝은/);
  assert.match(asked, /안녕, 오늘도 왔네\?/);
  assert.match(asked, /단발머리 여자가 들어왔다/);
  const saved = (await f.api.listCharacters(unifiedSessionIdForCharacter('bot'))).find(c => c.name === '오미선');
  assert.match(saved?.appearance || '', /black hair/, 'in the roster their faces are looked for in');
  assert.deepEqual(['happy', 'sad'].map(face => f.api.spriteStatus('bot', f.person.id, face).state), ['', ''], 'no failure left to wait out');
  const naiBefore = f.host.naiRequests.length;
  assert.equal((await f.api.makeSprite(f.person, 'sad', f.bot)).name, 'omni_오미선_sad.png');
  assert.equal(f.host.naiRequests.length - naiBefore, 1);
  assert.match(JSON.stringify(f.host.naiRequests.at(-1).body), /black hair, short hair, blue eyes/);
});

test('외형 없음 · 눌러서 만들기: someone made under another name is not taken for them', async () => {
  const f = await fixture();
  await assert.rejects(f.api.makeSprite(f.person, 'happy', f.bot), /외형 태그가 없습니다/);
  f.host.setLlmReply(JSON.stringify({ new_characters: [{ name: 'Gym Referee', gender: 'boy', appearance: 'boy, short hair, whistle' }] }));
  await assert.rejects(f.api.makeSpeakerLooks(f.person, f.bot, {}), /오미선\(으\)로 이어지지 않았습니다/);
  assert.equal(f.api.spriteStatus('bot', f.person.id, 'happy').noLooks, true, 'their face still waits for looks');
});

test('a sample place is drawn once for every chat: kept in the 참고이미지 module, found from another bot, drawn again, deleted', async () => {
  const f = await fixture();
  const sample = 'cafe, indoors, window, daytime';
  const made = await f.api.makeBackground(sample, null);
  assert.equal(made.shared, true, 'no bot needed');
  assert.equal(f.api.emotionData().made.at(-1).bot, '*');
  await f.api.registerMadeSprites();
  const shared = async () => ((await risuai.getDatabase(['modules'])).modules.find(m => m.id === 'inlay-char-ref')?.assets || []).filter(a => /^omni_bg_/.test(a[0]));
  assert.deepEqual((await shared()).map(a => a.slice(0, 2)), [[made.name, made.path]]);
  assert.ok((await risuai.getDatabase(['enabledModules'])).enabledModules.includes('inlay-char-ref'));
  assert.deepEqual((await risuai.getCharacterFromIndex(0)).additionalAssets.filter(a => /omni_bg_/.test(a[0])), [], 'not in any bot');
  assert.deepEqual(await f.api.backgroundPlaces(await f.api.currentEmotionBot()), [], "nor listed as the bot's own (its enabled module lists it among the bot's images)");
  assert.deepEqual(await f.api.sharedBackgroundPlaces(), [sample]);
  // Another bot (another chat): the same background, its tags in any order.
  const other = { ...f.bot, id: 'other-bot' };
  assert.equal((await f.api.findBackground('window, cafe, indoors, daytime', other))?.path, made.path);
  // Omni's record gone (another device) and the module switched off: its row still finds it.
  f.api.emotionData().made = f.api.emotionData().made.filter(m => m.bot !== '*'); f.api.resetSharedBackgrounds(); f.api.forgetEmotionPool();
  const enabled = (await risuai.getDatabase(['enabledModules'])).enabledModules;
  await risuai.setDatabase({ enabledModules: enabled.filter(id => id !== 'inlay-char-ref') });
  assert.equal((await f.api.findBackground(sample, other))?.path, made.path);
  assert.equal(await f.api.findBackground('cafe, indoors', other), null, 'another place is not it');
  // Drawn again: the new picture under the same name, one row. Deleted: gone for every chat.
  const again = await f.api.redrawBackground(sample, null, true);
  await f.api.registerMadeSprites();
  assert.deepEqual((await shared()).map(a => a[1]), [again.path]);
  await f.api.deleteBackground(sample, null, true);
  assert.deepEqual(await shared(), []);
  f.api.resetSharedBackgrounds();
  assert.equal(await f.api.findBackground(sample, other), null);
});

test("a bot's own background: drawn again it replaces the old one; deleted it leaves the bot's assets", async () => {
  const f = await fixture();
  const place = 'library, indoors, night';
  const first = await f.api.makeBackground(place, f.bot);
  assert.equal(first.shared, false);
  await f.api.registerMadeSprites();
  const listed = async () => (await risuai.getCharacterFromIndex(0)).additionalAssets.filter(a => /^omni_bg_/.test(a[0])).map(a => a[1]);
  assert.deepEqual(await listed(), [first.path]);
  const again = await f.api.redrawBackground(place, f.bot, false);
  await f.api.registerMadeSprites();
  assert.deepEqual(await listed(), [again.path]);
  await f.api.deleteBackground(place, f.bot, false);
  assert.deepEqual(await listed(), []);
  assert.equal(await f.api.findBackground(place, f.bot), null);
  assert.equal(f.api.emotionData().made.some(m => m.person === '__place__'), false);
});

test('the 참고이미지 module sent without its list (PocketRisu): a shared background is not written over it', { timeout: 30000 }, async () => {
  const f = await fixture();
  // The module as PocketRisu sends it when its list failed to load: a descriptor, no assets.
  const db = await risuai.getDatabase(['modules', 'enabledModules']);
  await risuai.setDatabase({ modules: [...db.modules, { id: 'inlay-char-ref', namespace: 'inlay.char_ref', name: '⚛️Omni Nexus 참고이미지', assetManifest: { id: 'm1', count: 12 } }], enabledModules: db.enabledModules });
  await f.api.makeBackground('beach, outdoors, ocean, sunset', null);
  await f.api.registerMadeSprites();
  const mod = (await risuai.getDatabase(['modules'])).modules.find(m => m.id === 'inlay-char-ref');
  assert.equal('assets' in mod, false, 'its twelve reference images were not traded for one background');
  assert.deepEqual(mod.assetManifest, { id: 'm1', count: 12 });
  assert.equal(f.api.emotionData().made.find(m => m.bot === '*').registered, false, 'left to register once the list reads');
});

test("the bot's images are read once, then again behind: a lookup never waits on the re-read", async () => {
  const f = await fixture([['미선_sad', 'assets/sad.png', 'png']]);
  assert.equal(f.api.spriteNow(f.person, 'sad', f.bot), undefined, 'never read yet: not known');
  assert.equal((await f.api.findSprite(f.person, 'sad', f.bot))?.path, 'assets/sad.png');
  assert.equal(f.api.spriteNow(f.person, 'sad', f.bot)?.path, 'assets/sad.png', 'read once: known with no wait');
  // Five minutes on, the bot's assets changed and their read stalled: the old list answers at once, the new one comes behind.
  const realNow = Date.now, read = risuai.getDatabase;
  let stalled = 0, release = () => {};
  risuai.getDatabase = async (...args) => { stalled++; await new Promise(r => { release = r; }); return read.apply(risuai, args); };
  Date.now = () => realNow() + 6 * 60_000;
  try {
    f.bot.character.additionalAssets = [['미선_sad', 'assets/sad2.png', 'png']];
    const found = await Promise.race([f.api.findSprite(f.person, 'sad', f.bot), new Promise(r => setTimeout(() => r('waited'), 1000))]);
    assert.equal(found?.path, 'assets/sad.png', 'the list known answers: no wait on the re-read');
    assert.equal(f.api.spriteNow(f.person, 'sad', f.bot)?.path, 'assets/sad.png');
    assert.equal(stalled, 1, 'read again behind, once for both lookups');
    release();
    await new Promise(r => setTimeout(r, 50));
    assert.equal(f.api.spriteNow(f.person, 'sad', f.bot)?.path, 'assets/sad2.png', 'and the new list serves from then on');
  } finally { Date.now = realNow; risuai.getDatabase = read; }
});

test('a sprite wears the default costume, whichever one the roster has on', async () => {
  const f = await fixture();
  await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', aliases: ['미선'], gender: 'girl', appearance: 'girl, black hair', costumes: [{ name: 'default', attire: 'school uniform, pleated skirt' }, { name: 'swim', attire: 'red bikini' }], active_costume: 1 });
  globalThis.__OMNI_REPLY_STREAMING__ = () => false;
  try {
    await f.api.makeSprite(f.person, 'happy', f.bot);
    const prompt = JSON.stringify(f.host.naiRequests.at(-1).body);
    assert.match(prompt, /school uniform, pleated skirt/);
    assert.doesNotMatch(prompt, /bikini/, "the costume on now is not the face's");
  } finally { delete globalThis.__OMNI_REPLY_STREAMING__; }
});

test('a cue naming a costume by its name (미선_melony_form): its number read from the illustration character, and nobody new made of it', async () => {
  const f = await fixture();
  await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', aliases: ['미선'], gender: 'girl', appearance: 'girl, black hair', costumes: [{ name: 'default', attire: 'school uniform' }, { name: 'melony_form', attire: 'melon dress, leaf hair ornament' }] });
  await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '메타몽', gender: 'girl', appearance: 'pink hair', costumes: [{ name: 'default', attire: 'pink dress' }, { name: 'melony_form', attire: 'melon dress' }] });
  await f.api.refreshCostumeNames('bot', 'bot:bot');
  const worn = f.api.costumesOf('bot:bot', 'bot');
  assert.deepEqual(worn('오미선'), ['default', 'melony_form']);
  assert.deepEqual(worn('미선'), ['default', 'melony_form'], 'by any of her names');
  assert.equal(worn('유나'), undefined, 'no one');
  assert.deepEqual(worn('메타몽'), ['default', 'melony_form'], 'one who speaks before they are a TTS character: their illustration character says who');
  // TTS: with the names known, the cue is 오미선 and no "미선_Melony Form" is added to the roster.
  const tts = f.api.ttsData();
  tts.settings.enabled = true; tts.settings.autoAssign = true; f.person.fishId = '4e118bfbb83e401c84699c09b5f08257';
  // A TTS character made of such a cue before (as TTS once did) does not stand in the way.
  tts.characters.push({ ...misun, id: 't-made', name: '오미선_melony_form', surname: '', givenName: '', surnameAliases: [], givenAliases: [], triggers: ['오미선_melony_form'], gender: 'unknown', fishId: '' });
  const before = tts.characters.length;
  await f.api.ensureTtsSpeakers({ scope: 'emo', rosterScope: 'bot:bot', characterId: 'bot', chatId: 'chat', sessionId: 's', character: {}, chat: {}, messages: [] }, ['오미선_melony_form'], () => true);
  assert.equal(tts.characters.length, before, 'no voice chosen for it, and nobody new');
  await f.api.ensureTtsSpeakers({ scope: 'emo', rosterScope: 'bot:bot', characterId: 'bot', chatId: 'chat', sessionId: 's', character: {}, chat: {}, messages: [] }, ['미선_Melony Form'], () => true);
  assert.equal(tts.characters.length, before);
});

test('a cast block registers an outfit worn in this reply before its first line, and its name is a costume at once', async () => {
  const f = await fixture();
  await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', aliases: ['미선'], gender: 'girl', appearance: 'girl, black hair', costumes: [{ name: 'default', attire: 'school uniform' }] });
  await f.api.refreshCostumeNames('bot', 'bot:bot');
  assert.deepEqual(f.api.costumesOf('bot:bot', 'bot')('오미선'), ['default']);
  const res = await f.api.registerInlineCast({ character_id: 'bot', chat_id: 'chat', stream_id: 's1', host_message_id: 'm1', body: JSON.stringify({ place: 'stage', new_characters: [], new_costumes: [{ name: '오미선', costumes: [{ name: 'idol_dress', note: 'stage idol outfit', attire: 'idol dress, frills' }] }] }) });
  assert.equal(res.ok, true);
  assert.deepEqual(res.costumes, ['오미선']);
  assert.deepEqual((await f.api.spriteCostumes(f.person, f.bot)).map(c => c.name), ['default', 'idol_dress'], 'her costume list has it, mid-reply (the write is buffered, the roster reads it)');
  await f.api.refreshCostumeNames('bot', 'bot:bot');
  assert.deepEqual(f.api.costumesOf('bot:bot', 'bot')('오미선'), ['default', 'idol_dress'], 'read again at once, not 30 s later');
});

test('a saved person a new chat\'s cast block writes as new keeps the saved looks: no second costume, nothing rewritten', async () => {
  const f = await fixture();
  const scope = unifiedSessionIdForCharacter('bot');
  await f.api.upsertCharacter(scope, { name: '오미선', aliases: ['미선'], gender: 'girl', appearance: 'girl, black hair', costumes: [{ name: 'default', attire: 'school uniform' }] });
  // The chat model was told only this chat's people, so it met her as a stranger and made up her looks and outfit.
  const res = await f.api.registerInlineCast({ character_id: 'bot', chat_id: 'chat2', stream_id: 's2', host_message_id: 'm1', body: JSON.stringify({ place: 'park', new_characters: [{ name: '미선', appearance: 'girl, red hair', attire: 'maid outfit' }, { name: '민수', gender: 'boy', appearance: 'boy, brown hair', attire: 'hoodie' }], new_costumes: [{ name: '미선', costumes: [{ name: 'maid', attire: 'maid outfit' }] }] }) });
  assert.equal(res.ok, true);
  assert.deepEqual((await f.api.spriteCostumes(f.person, f.bot)).map(c => c.name), ['default'], 'no 오미선_default, no maid');
  const roster = await f.api.loadTaggerRoster({ sessionId: scope, unifiedSessionId: scope, characterId: 'bot' });
  assert.match(roster.find(c => c.name === '오미선').appearance, /black hair/);
  assert.doesNotMatch(roster.find(c => c.name === '오미선').appearance, /red hair/);
  assert.ok(roster.some(c => c.name === '민수'), 'a stranger is still registered');
});

test('a costume named in a cue (이름_2) has its own sprites: drawn in that costume, saved and found apart from the default ones', async () => {
  const f = await fixture();
  await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', aliases: ['미선'], gender: 'girl', appearance: 'girl, black hair', costumes: [{ name: 'default', attire: 'school uniform, pleated skirt' }, { name: 'swim', attire: 'red bikini' }] });
  globalThis.__OMNI_REPLY_STREAMING__ = () => false;
  try {
    assert.deepEqual((await f.api.spriteCostumes(f.person, f.bot)).map(c => [c.index, c.name]), [[0, 'default'], [1, 'swim']]);
    const swim = await f.api.makeSprite(f.person, 'happy', f.bot, true, 1);
    assert.equal(swim.name, 'omni_c1_오미선_happy.png');
    assert.equal(swim.costume, 1);
    const prompt = JSON.stringify(f.host.naiRequests.at(-1).body);
    assert.match(prompt, /red bikini/);
    assert.doesNotMatch(prompt, /school uniform/);
    assert.equal((await f.api.findSprite(f.person, 'happy', f.bot))?.path, 'assets/emotion-happy.png', "the default costume's face is the bot's own, not the swimsuit's");
    assert.equal((await f.api.findSprite(f.person, 'happy', f.bot, 1))?.path, swim.path);
    assert.equal(f.api.emotionData().made.at(-1).costume, 1);
    await f.api.makeSprite(f.person, 'happy', f.bot, true);
    assert.match(JSON.stringify(f.host.naiRequests.at(-1).body), /school uniform/);
    assert.notEqual((await f.api.findSprite(f.person, 'happy', f.bot))?.path, swim.path);
    assert.equal(f.api.spriteJobKey('bot', 't-misun', 'happy'), 'bot\u0000t-misun\u0000happy', "the default costume's job as ever");
    await assert.rejects(f.api.makeSprite(f.person, 'happy', f.bot, true, 5), /5번 코스튬이 없습니다/);
  } finally { delete globalThis.__OMNI_REPLY_STREAMING__; }
});

test('고아 메모 정리: records of a bot gone from Risu or a person gone from TTS 캐릭터 go, never the files; a shared background and a place stay', async () => {
  const f = await fixture();
  const made = (bot, person, face, name) => ({ bot, person, face, name, path: `assets/${name}.png`, registered: true, at: 1 });
  f.api.emotionData().made.push(made('bot', 't-misun', 'happy', 'kept'), made('bot', 't-gone', 'sad', 'person-gone'), made('gone-bot', 't-misun', 'happy', 'bot-gone'),
    made('bot', '__place__', 'cafe', 'place'), made('*', '__place__', 'park', 'shared'));
  const found = await f.api.orphanMade();
  assert.deepEqual(found.records.map(m => m.name).sort(), ['bot-gone', 'person-gone']);
  assert.deepEqual([found.bots, found.people], [1, 1]);
  assert.ok(found.bytes > 50, 'its size, to be told before');
  assert.equal(await f.api.forgetOrphans(found.records), 2);
  assert.deepEqual(f.api.emotionData().made.map(m => m.name), ['kept', 'place', 'shared']);
  // Risu's bot list unreadable: nothing counts as gone.
  risuai.getDatabase = async () => { throw new Error('busy'); };
  assert.equal(await f.api.orphanMade(), null);
});

test('no voice card: a roster person draws, finds and lists their faces by their own id (char:<id>), and the bot\'s pictures by their names', async () => {
  const f = await fixture([['하린_happy', 'assets/harin-happy.png', 'png']]);
  const harin = await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '한하린', aliases: ['하린'], gender: 'girl', appearance: 'girl, red hair, twintails', costumes: [{ name: 'default' }, { name: 'coat', attire: 'long coat' }] });
  assert.ok(!f.api.ttsData().characters.some(c => c.name === '한하린'), 'no voice card for her');
  const card = f.api.rosterFaceCard(harin, 'bot:bot');
  assert.equal(card.id, `char:${harin.id}`);
  assert.equal(f.api.rosterIdOf(card.id), harin.id);
  assert.equal(f.api.rosterIdOf('t-misun'), '', "a voice card's id names no roster person");
  globalThis.__OMNI_REPLY_STREAMING__ = () => false;
  try {
    assert.equal((await f.api.findSprite(card, 'happy', f.bot))?.path, 'assets/harin-happy.png', "the bot's own picture, by her names");
    assert.deepEqual((await f.api.spriteCostumes(card, f.bot)).map(c => c.name), ['default', 'coat'], 'her costumes, found by her id');
    const sad = await f.api.makeSprite(card, 'sad', f.bot, true);
    assert.match(JSON.stringify(f.host.naiRequests.at(-1).body), /red hair, twintails/, 'drawn from her own looks');
    assert.equal(f.api.emotionData().made.at(-1).person, card.id);
    assert.equal((await f.api.findSprite(card, 'sad', f.bot))?.path, sad.path);
    assert.equal(await f.api.findSprite(f.person, 'sad', f.bot), null, "another person's card does not see her faces");
    assert.equal(await f.api.deleteSprite(card, 'sad', f.bot), true);
    assert.equal(await f.api.findSprite(card, 'sad', f.bot), null);
  } finally { delete globalThis.__OMNI_REPLY_STREAMING__; }
});

test('a voice card made later finds the faces drawn before it under its roster person\'s id; its own newer face comes first', async () => {
  const f = await fixture();
  const misunRecord = await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', aliases: ['미선', 'Misun'], gender: 'girl', appearance: 'girl, black hair' });
  const made = (person, face, path, at) => ({ bot: 'bot', person, face, name: `omni_오미선_${face}.png`, path, registered: true, at });
  f.api.emotionData().made.push(made(`char:${misunRecord.id}`, 'angry', 'assets/before.png', 1));
  assert.equal((await f.api.findSprite(f.person, 'angry', f.bot))?.path, 'assets/before.png', 'drawn with no card, found with one');
  assert.equal(f.api.spriteNow(f.person, 'angry', f.bot)?.path, 'assets/before.png', 'and with no wait once linked');
  f.api.emotionData().made.push(made('t-misun', 'angry', 'assets/card.png', 2));
  assert.equal((await f.api.findSprite(f.person, 'angry', f.bot))?.path, 'assets/card.png', 'the newest first');
  assert.equal(await f.api.deleteSprite(f.person, 'angry', f.bot), true);
  assert.equal(await f.api.findSprite(f.person, 'angry', f.bot), null, 'both owners\' records of that face go');
});

test('고아 메모 정리: a roster person\'s own faces (char:<id>) stay while that bot\'s roster has them; deleted or never there, they go', async () => {
  const f = await fixture();
  const kept = await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '한하린', aliases: ['하린'], appearance: 'girl' });
  const gone = await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '강도윤', aliases: ['도윤'], appearance: 'boy' });
  const made = (person, name) => ({ bot: 'bot', person, face: 'happy', name, path: `assets/${name}.png`, registered: true, at: 1 });
  f.api.emotionData().made.push(made(`char:${kept.id}`, 'mine'), made(`char:${gone.id}`, 'deleted'), made('char:nobody', 'never'));
  await f.api.deleteCharacter(unifiedSessionIdForCharacter('bot'), gone.id);
  const found = await f.api.orphanMade();
  assert.deepEqual(found.records.map(m => m.name).sort(), ['deleted', 'never']);
  assert.equal(found.people, 2);
});

// 감정 에셋 and 배경 drew with Omni's preset (스타일 프리셋) whatever the bot or its session was bound to: they draw with
// the one rule now, the session's choice, else the bot's, else Omni's; a background every bot shares, with Omni's.
test('감정 에셋 and a bot\'s background draw with the session\'s preset, else the bot\'s, else Omni\'s; a shared background with Omni\'s', async () => {
  const f = await fixture();
  await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', aliases: ['미선', 'Misun'], gender: 'girl', appearance: 'girl, black hair, short hair, blue eyes' });
  const config = f.api.getConfig();
  config.card = { ...config.card, active_preset_id: 'p-omni', presets: [{ id: 'p-omni', name: 'Omni', positive: 'omnistyle, 0.5::artist:meme50 ::' }, { id: 'p-bot', name: 'Bot', positive: 'botstyle' }, { id: 'p-session', name: 'Session', positive: 'sessionstyle' }] };
  f.api.setConfig(config);
  const drawn = () => JSON.stringify(f.host.naiRequests.at(-1).body);
  await f.api.makeSprite(f.person, 'sad', f.bot, true);
  assert.match(drawn(), /0\.5::artist:meme50 ::/);
  assert.match(drawn(), /omnistyle/, 'no binding: Omni\'s');
  assert.equal((await f.api.savePresetBindings({ character_id: 'bot', character: 'p-bot' })).ok, true);
  await f.api.makeSprite(f.person, 'happy', f.bot, true);
  assert.match(drawn(), /botstyle/, 'the bot\'s (이 캐릭터)');
  assert.doesNotMatch(drawn(), /omnistyle/);
  // The session of the chat open in the bot (세션 작가 노트's own): first.
  const session = `risu_${sessionIdHash('bot|chat')}`;
  assert.equal((await f.api.savePresetBindings({ session_id: session, session: 'p-session' })).ok, true);
  await f.api.makeSprite(f.person, 'angry', f.bot, true);
  assert.match(drawn(), /sessionstyle/, 'the session\'s first');
  await f.api.makeBackground('library, indoors', f.bot, true);
  assert.match(drawn(), /sessionstyle/, 'the bot\'s own background too');
  await f.api.makeBackground('cafe, indoors, window, daytime', null, true);
  assert.match(drawn(), /0\.5::artist:meme50 ::/);
  assert.match(drawn(), /omnistyle/, 'one every bot shares: Omni\'s');
});

// 감정 에셋 비우기: to draw them again in another style, every face Omni made for the bot's people goes from the
// records and the bot's assets; the bot's own pictures and the backgrounds stay.
test('감정 에셋 비우기: Omni\'s faces of the bot go from the records and from its assets, so they are drawn again; its own pictures and backgrounds stay', async () => {
  const f = await fixture([['미선_sad', 'assets/own-sad.png', 'png']]);
  await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', aliases: ['미선', 'Misun'], gender: 'girl', appearance: 'girl, black hair, short hair, blue eyes' });
  const made = await f.api.makeSprite(f.person, 'happy', f.bot, true);
  await f.api.makeBackground('library, indoors', f.bot, true);
  const listed = async () => (await risuai.getCharacterFromIndex(0)).additionalAssets.map(a => a[1]), names = async () => (await risuai.getCharacterFromIndex(0)).additionalAssets.map(a => a[0]);
  for (let i = 0; i < 80 && !f.api.emotionData().made.every(m => m.registered); i++) await new Promise(r => setTimeout(r, 100));
  assert.ok((await names()).includes(made.name), 'registered on the bot first (by name: the fake host numbers paths anew for each test)');
  assert.equal(await f.api.madeSpriteCount('bot'), 1, 'one face (the background is no face)');
  assert.equal(await f.api.clearMadeSprites(await f.api.currentEmotionBot()), 1);
  assert.equal(await f.api.madeSpriteCount('bot'), 0);
  assert.ok(!(await names()).includes(made.name), 'out of the bot\'s assets');
  assert.ok((await listed()).includes('assets/own-sad.png'), 'the bot\'s own picture stays');
  assert.equal((await f.api.findSprite(f.person, 'happy', f.bot))?.source, 'bot', 'happy is no longer Omni\'s');
  assert.ok(f.api.emotionData().made.some(m => m.person === f.api.PLACE_PERSON), 'the background stays');
  // Drawn again on asking, as a new one.
  const again = await f.api.makeSprite(f.person, 'happy', f.bot, true);
  assert.notEqual(again.path, made.path);
});

test('이 태그가 들어가면 빼기 sweeps the preset and the looks, never the user\'s own 선행 and 후행', async () => {
  const f = await fixture([]);
  await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', gender: 'girl', appearance: 'girl, black hair, blue eyes, nipples, 1.2::huge penis::' });
  Object.assign(f.api.getConfig().card, { presets: [{ id: 'style', name: 'style', positive: 'masterpiece, uncensored', negative: 'lowres' }], active_preset_id: 'style' });
  const input = async (face) => {
    await f.api.makeSprite(f.person, face, f.bot);
    const sent = f.host.naiRequests.at(-1).body, body = typeof sent === 'string' ? JSON.parse(sent) : sent;
    return String(body.input || '');
  };
  // The sweep itself, with a list of the user's (the first value holds only the male anatomy words).
  await f.api.updateEmotionSettings({ prefix: 'nude', suffix: '3::uncensored::', excludeTags: '*uncensored, *nipples, *penis' });
  const swept = await input('sad');
  assert.match(swept, /^nude, /, 'written in 선행: it stays');
  assert.match(swept, /3::uncensored::/, 'and in 후행');
  assert.match(swept, /masterpiece/, 'the rest of the preset stays');
  assert.equal(swept.match(/uncensored/g).length, 1, 'the preset\'s own is gone');
  assert.doesNotMatch(swept, /nipples|penis/);
  await f.api.updateEmotionSettings({ excludeTags: 'black hair, *penis' });
  const mine = await input('happy');
  assert.match(mine, /nipples/, 'the list is the user\'s: what they took out comes back');
  assert.doesNotMatch(mine, /black hair|penis/);
  await f.api.updateEmotionSettings({ excludeTags: '' });
  assert.match(await input('angry'), /black hair, blue eyes, nipples, 1\.2::huge penis::/, 'empty: nothing is taken out');
});

test('기본 nude: an adult\'s nude face is the default looks undressed, plus completely nude past 이 태그가 들어가면 빼기; kept apart', async () => {
  const f = await fixture([['오미선_nude_happy', 'assets/bot-nude.png', 'png']]);
  await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', aliases: ['미선'], gender: 'girl', age: '24', appearance: 'girl, black hair',
    costumes: [{ name: 'default', attire: 'school uniform', bottoms: 'pleated skirt', accessories: 'katana' }, { name: 'swim', attire: 'red bikini' }] });
  globalThis.__OMNI_REPLY_STREAMING__ = () => false;
  try {
    assert.deepEqual((await f.api.spriteCostumes(f.person, f.bot)).map(c => c.index), [0, 1], 'off: no nude one');
    await f.api.updateEmotionSettings({ nude: true });
    assert.deepEqual((await f.api.spriteCostumes(f.person, f.bot)).map(c => [c.index, c.name]), [[0, 'default'], [1, 'swim'], [100, 'nude']]);
    assert.equal(await f.api.findSprite(f.person, 'happy', f.bot, 100), null, "a bot's picture so named is never used");
    const nude = await f.api.makeSprite(f.person, 'happy', f.bot, true, 100);
    assert.equal(nude.name, 'omni_nude_오미선_happy.png');
    const sent = f.host.naiRequests.at(-1).body, input = String((typeof sent === 'string' ? JSON.parse(sent) : sent).input || '');
    assert.match(input, /black hair/);
    assert.match(input, /24yo/);
    // A girl's nude wear is a shot's `completely` (nipples, pussy) and nsfw, after the sweep; her looks' 1.2::penis:: is still swept.
    assert.match(input, /2::completely nude::, nipples, pussy, nsfw/);
    assert.doesNotMatch(input, /penis/);
    assert.equal(f.api.nudeWear({ gender: 'boy', costumes: [{ name: 'default', penis_size: 'huge penis', accessories: 'sword, 1.2::erection::' }] }), '2.5::completely nude::, huge penis, penis, nsfw',
      'a man: his 자지 크기; a sword in 무기/기타 stays out');
    const typed = f.api.nudeWear({ gender: 'other', age: '24', costumes: [{ name: 'default', penis_size: 'veiny penis, foreskin' }] });
    assert.match(typed, /penis, veiny penis, foreskin, nsfw/);
    assert.equal(typed.split(', ').filter(tag => tag === 'penis').length, 1);
    assert.equal(f.api.nudeWear({ gender: 'boy', costumes: [{ name: 'default' }] }), '2.5::completely nude::, penis, nsfw');
    assert.equal(f.api.nudeWear({ gender: 'girl', costumes: [{ name: 'default', accessories: 'pierced nipples, katana' }] }), '2::completely nude::, nipples, pussy, pierced nipples, nsfw');
    assert.doesNotMatch(input, /school uniform|skirt|katana|bikini/, 'no clothes, no 무기/기타');
    assert.equal(f.api.emotionData().made.at(-1).costume, 100);
    assert.equal((await f.api.findSprite(f.person, 'happy', f.bot, 100))?.path, nude.path);
    assert.notEqual((await f.api.findSprite(f.person, 'happy', f.bot))?.path, nude.path, "never the default costume's face");
    await f.api.refreshCostumeNames('bot', 'bot:bot', true);
    assert.equal(f.api.nudeAllowedFor('bot', 't-misun'), true);
    await f.api.updateEmotionSettings({ nude: false, nudeAll: true });
    assert.deepEqual((await f.api.spriteCostumes(f.person, f.bot)).map(c => c.index), [0, 1, 100], '천박모드 alone has it too');
  } finally { delete globalThis.__OMNI_REPLY_STREAMING__; await f.api.updateEmotionSettings({ nude: false, nudeAll: false }); }
});

// ╔══════════════════════════════════════════════════════════════════════════╗
// ║ [여기부터] 절대 빼거나 약하게 바꾸지 말 것: 나이 제한에 걸리는 캐릭터는 nude 그림을 만들지도 보여 주지도 않는다 (AGENTS.md 8번).
// ╚══════════════════════════════════════════════════════════════════════════╝
// 엘프처럼 설정 100살·코스튬 하나가 15살인 캐릭터: nude 탭이 안 생기고, nude 그림을 그리라고 하면 거절하며 NovelAI에 아무것도 안 보낸다.
// 뷰어도 그 캐릭터를 nude로 안 보여 준다. 삽화 캐릭터가 없는 사람도 거절. 19살은 된다. 옛 저장에 남은 나이 제한 값으로 15살이 풀리지 않는다.
test('기본 nude · 천박모드: nobody under 18 in any costume is drawn or shown nude, nor anyone unknown; no saved setting loosens it', async () => {
  const f = await fixture();
  await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', aliases: ['미선'], gender: 'girl', age: '100', appearance: 'girl, elf, black hair',
    costumes: [{ name: 'default', attire: 'dress' }, { name: 'young', age: '15' }] });
  globalThis.__OMNI_REPLY_STREAMING__ = () => false;
  try {
    await f.api.updateEmotionSettings({ nude: true, nudeAll: true });
    assert.deepEqual((await f.api.spriteCostumes(f.person, f.bot)).map(c => c.index), [0, 1], 'no nude one: a costume of hers is written as 15');
    const before = f.host.naiRequests.length;
    await assert.rejects(f.api.makeSprite(f.person, 'sad', f.bot, true, 100), /나이 제한/);
    assert.equal(f.host.naiRequests.length, before, 'nothing is sent');
    await f.api.refreshCostumeNames('bot', 'bot:bot', true);
    assert.equal(f.api.nudeAllowedFor('bot', 't-misun'), false, 'the viewer keeps her dressed');
    assert.equal(f.api.nudeAllowedFor('bot', 't-nobody'), false, 'nobody read: no');
    // An old save still holding 나이 제한 (off, age 10) frees nobody: the 15-year-old costume keeps her clothed.
    Object.assign(f.api.getConfig().card, { underage_strict: false, underage_age: 10, underage_tags: '' });
    assert.deepEqual((await f.api.spriteCostumes(f.person, f.bot)).map(c => c.index), [0, 1], 'still no nude one');
    await assert.rejects(f.api.makeSprite(f.person, 'sad', f.bot, true, 100), /나이 제한/);
    for (const key of ['underage_strict', 'underage_age', 'underage_tags']) delete f.api.getConfig().card[key];
    const g = await fixture();
    await g.api.updateEmotionSettings({ nude: true });
    await assert.rejects(g.api.makeSprite(g.person, 'sad', g.bot, true, 100), /나이 제한|삽화 캐릭터/, 'no illustration character: nothing known of her age');
    await g.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', aliases: ['미선'], gender: 'girl', age: '19', appearance: 'girl, black hair' });
    assert.deepEqual((await g.api.spriteCostumes(g.person, g.bot)).map(c => c.index), [0, 100], '19: at 18 she may be');
  } finally { delete globalThis.__OMNI_REPLY_STREAMING__; await f.api.updateEmotionSettings({ nude: false, nudeAll: false }); }
});

// 15살 캐릭터 외형에 nipples, 옷 칸에 nude를 적고 「이 태그가 들어가면 빼기」를 비워도, 표정 그림 태그에 노출 태그가 없어야 한다.
test('a portrait of someone under 18 never carries exposure tags, whatever the looks say or the sweep is set to', async () => {
  const f = await fixture();
  await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', gender: 'girl', age: '15', appearance: 'girl, black hair, nipples', attire: 'nude' });
  await f.api.updateEmotionSettings({ excludeTags: '' });
  try {
    const looks = await f.api.spriteLooks(f.person, f.bot);
    assert.match(looks, /black hair/);
    assert.doesNotMatch(looks, /nipples|nude/);
  } finally { await f.api.updateEmotionSettings({ excludeTags: f.api.emotionDefaults().excludeTags }); }
});
// ╔══════════════════════════════════════════════════════════════════════════╗
// ║ [여기까지] 위 테스트는 절대 빼거나 약하게 바꾸지 말 것.
// ╚══════════════════════════════════════════════════════════════════════════╝

test('무기/기타 태그 빼기 keeps the accessories out of a sprite, of the default costume and any other', async () => {
  const f = await fixture([]);
  await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', gender: 'girl', appearance: 'girl, black hair', attire: 'white shirt', accessories: 'katana',
    costumes: [{ name: 'default', attire: 'white shirt', accessories: 'katana' }, { name: 'armor', note: '갑옷', attire: 'plate armor', accessories: 'great sword' }] });
  assert.match(await f.api.spriteLooks(f.person, f.bot), /white shirt, katana/, 'off: as ever');
  await f.api.updateEmotionSettings({ dropAccessories: true });
  const looks = await f.api.spriteLooks(f.person, f.bot);
  assert.match(looks, /black hair/);
  assert.match(looks, /white shirt/, 'clothes stay');
  assert.doesNotMatch(looks, /katana/);
  assert.doesNotMatch(await f.api.spriteLooks(f.person, f.bot, 1), /great sword/);
  await f.api.updateEmotionSettings({ dropAccessories: false });
});

// 캐릭터 ⋯ › 파일로: a person with their voice card, the faces Omni made for the bot and their 대표 그림, written to one
// file and read back on another device (a fresh host), where nothing of theirs was.
test('a character file carries the voice card, the faces and the pictures, and brings them back whole on another device', async () => {
  const png = (seed) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...Array.from({ length: 120 }, (_, i) => (i * seed) & 255)]);
  const f = await fixture();
  globalThis.__OMNI_REPLY_STREAMING__ = () => false;
  try {
    const ref = await f.api.putCharRefAsset(png(7));
    const misun = await f.api.upsertCharacter(unifiedSessionIdForCharacter('bot'), { name: '오미선', aliases: ['미선', 'Misun'], gender: 'girl', appearance: 'girl, black hair', ref_hash: ref.hash });
    await f.api.replaceSprite(f.person, 'happy', f.bot, png(3));
    // A face drawn before her card was made, under her own id: it goes too.
    await f.api.replaceSprite(f.api.rosterFaceCard(misun, 'bot:bot'), 'sad', f.bot, png(5));
    assert.deepEqual(await f.api.countBundle([misun], 'bot'), { voices: 1, faces: 2, pictures: 1 });
    const { json, count, missing } = await f.api.writeBundle([misun], 'session', { id: 'bot', name: 'Bot' }, { voices: true, faces: true, pictures: true });
    assert.deepEqual([count, missing], [{ voices: 1, faces: 2, pictures: 1 }, 0]);
    const doc = JSON.parse(json);
    assert.equal(doc.format, 'inlay-nexus-characters');
    assert.deepEqual(doc.session.map(row => row.name), ['오미선'], 'the rows where version 1 had them: an older Omni reads the people');
    const none = await f.api.writeBundle([misun], 'session', { id: 'bot', name: 'Bot' }, { voices: false, faces: false, pictures: false });
    assert.deepEqual(none.count, { voices: 0, faces: 0, pictures: 0 }, 'switched off, nothing of theirs goes');

    // Another device: a fresh host, no card for her, no faces, no picture.
    const g = await fixture();
    g.api.ttsData().characters.length = 0;
    const bundle = g.api.readBundle(json, 'session');
    assert.deepEqual(g.api.bundleHas(bundle, misun.id), { voice: true, faces: 2, pictures: 1 });
    assert.equal(await g.api.getCharRefAssetBytes(ref.hash), null, 'her picture is not here yet');
    const done = await g.api.readIntoRoster(bundle, new Set([misun.id]), { voices: true, faces: true, pictures: true }, { scope: 'session', sessionId: unifiedSessionIdForCharacter('bot'), bot: g.bot });
    assert.deepEqual([done.people, done.voices, done.faces, done.pictures, done.failed], [1, 1, 2, 1, []]);
    const back = (await g.api.listCharacters(unifiedSessionIdForCharacter('bot'))).find(row => row.name === '오미선');
    assert.equal(back.id, misun.id);
    assert.ok((await g.api.getCharRefAssetBytes(back.ref_hash))?.byteLength, 'her 대표 그림 is readable by the hash her row names');
    const card = g.api.ttsData().characters.find(row => row.id === f.person.id);
    assert.equal(card?.scope, 'global', 'a shared card stays shared');
    assert.equal((await g.api.findSprite(card, 'happy', g.bot))?.source, 'omni');
    assert.equal((await g.api.findSprite(card, 'sad', g.bot))?.source, 'omni', 'the face drawn without a card, found by the card brought with it');
    // Read again: written over, not doubled (by id, or by name when the bot was loaded again and ids changed).
    await g.api.readIntoRoster(bundle, new Set([misun.id]), { voices: true, faces: false, pictures: false }, { scope: 'session', sessionId: unifiedSessionIdForCharacter('bot'), bot: g.bot });
    assert.equal((await g.api.listCharacters(unifiedSessionIdForCharacter('bot'))).filter(row => row.name === '오미선').length, 1);
    assert.equal(g.api.ttsData().characters.filter(row => row.id === f.person.id).length, 1);
    // 1.x's file: the rows alone, read the same way.
    assert.deepEqual(g.api.readBundle(JSON.stringify({ characters: [{ name: '하린' }] }), 'session').characters.map(row => row.name), ['하린']);
    assert.throws(() => g.api.readBundle('{"characters":[]}', 'session'), /캐릭터 목록이 없어요/);
  } finally { delete globalThis.__OMNI_REPLY_STREAMING__; }
});

test('a file of many people is read in with one write of each part, and says how far it is', async () => {
  const png = (seed) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...Array.from({ length: 120 }, (_, i) => (i * seed) & 255)]);
  const f = await fixture();
  globalThis.__OMNI_REPLY_STREAMING__ = () => false;
  try {
    const scope = unifiedSessionIdForCharacter('bot'), people = [];
    for (let i = 1; i <= 6; i++) {
      const ref = await f.api.putCharRefAsset(png(10 + i));
      const row = await f.api.upsertCharacter(scope, { name: `사람${i}`, gender: 'girl', appearance: 'girl', ref_hash: ref.hash });
      await f.api.replaceSprite(f.api.rosterFaceCard(row, 'bot:bot'), 'happy', f.bot, png(30 + i));
      people.push(row);
    }
    const { json } = await f.api.writeBundle(people, 'session', { id: 'bot', name: 'Bot' }, { voices: true, faces: true, pictures: true });

    // Another device. What it writes while the file is read in is counted: the modules (the pictures) and the bot (the roster).
    const g = await fixture();
    const wrote = { modules: 0, bot: 0 }, setDb = risuai.setDatabase, setChar = risuai.setCharacterToIndex;
    risuai.setDatabase = async (...args) => { wrote.modules += 1; return setDb.apply(risuai, args); };
    risuai.setCharacterToIndex = async (...args) => { wrote.bot += 1; return setChar.apply(risuai, args); };
    const said = [];
    const done = await g.api.readIntoRoster(g.api.readBundle(json, 'session'), new Set(people.map(row => row.id)), { voices: true, faces: true, pictures: true }, { scope: 'session', sessionId: scope, bot: g.bot, say: text => said.push(text) });
    assert.deepEqual([done.people, done.faces, done.pictures, done.failed], [6, 6, 6, []]);
    // Six people: the modules written twice (made ready for pictures, then all six put in) and the bot once (all six rows).
    // One at a time it was a write of the modules for every picture and a write of the bot for every person.
    assert.deepEqual(wrote, { modules: 2, bot: 1 });
    const back = await g.api.listCharacters(scope);
    for (const row of people) {
      const here = back.find(one => one.id === row.id);
      assert.equal(here?.name, row.name);
      assert.equal(here.ref_hash, row.ref_hash, 'the picture is kept as it was, under the hash it had: not encoded again');
      assert.ok((await g.api.getCharRefAssetBytes(here.ref_hash))?.byteLength);
      assert.equal((await g.api.findSprite(g.api.rosterFaceCard(here, 'bot:bot'), 'happy', g.bot))?.source, 'omni');
    }
    for (const step of ['그림 저장 중 · 6/6', '캐릭터 6명 저장 중…', '감정 그림 저장 중 · 6/6']) assert.ok(said.includes(step), step);
  } finally { delete globalThis.__OMNI_REPLY_STREAMING__; }
});

test('findSpriteKnown: a face known without the bot read (Omni\'s own, the bot\'s pictures as listed); undefined while they must be listed', async () => {
  const f = await fixture([['미선_sad', 'assets/sad.png', 'png']]);
  f.api.forgetEmotionPool();
  const light = { id: f.bot.id, index: f.bot.index };
  assert.equal(await f.api.findSpriteKnown(f.person, 'sad', light), undefined, 'the bot\'s pictures never listed: findSprite must read it');
  await f.api.findSprite(f.person, 'sad', f.bot);
  const getChar = risuai.getCharacterFromIndex;
  let reads = 0;
  risuai.getCharacterFromIndex = async index => { reads++; return getChar(index); };
  try {
    assert.equal((await f.api.findSpriteKnown(f.person, 'sad', light))?.path, 'assets/sad.png', 'listed once: known');
    f.api.emotionData().made.push({ bot: 'bot', person: 't-misun', face: 'angry', name: 'omni_오미선_angry.png', path: 'assets/mine.png', registered: true, at: 1 });
    assert.equal((await f.api.findSpriteKnown(f.person, 'angry', light))?.source, 'omni');
    assert.equal(reads, 0, 'the bot not read');
  } finally { risuai.getCharacterFromIndex = getChar; }
});
