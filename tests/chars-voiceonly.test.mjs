import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// 목소리만: a voice card with nobody of its name in the roster is a tile of 캐릭터 (ui2/chars-voiceonly.ts).
const built = await build({ stdin: { contents: "export * from './src/ui2/chars-voiceonly';export {loadTtsData,ttsData} from './src/storage/tts-store';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const api = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

const card = (scope, name, more = {}) => ({ id: `c-${scope}-${name}`, scope, name, surname: '', givenName: '', surnameAliases: [], givenAliases: [], triggers: [], tags: [], gender: 'unknown', voiceKey: '', fishId: '', fixed: false, gain: 0, ...more });
async function world(cards, enabled = true) {
  const saved = new Map();
  globalThis.risuai = { pluginStorage: { getItem: async k => saved.get(k), setItem: async (k, v) => { saved.set(k, v); } } };
  const data = await api.loadTtsData();
  data.settings.enabled = enabled;
  data.characters = [...data.characters.filter(c => c.role), ...cards];
  return data;
}

test('a card nobody in the roster answers to is a row of its own place; one whose name someone has is theirs', async () => {
  await world([card('bot:b', '하린', { gender: 'female', triggers: ['Harin'] }), card('bot:b', '민수', { gender: 'male' }), card('bot:b', '유나'), card('global', '세라'), card('bot:other', '지호')]);
  const people = [{ id: 'p1', name: '김민수', given_name: '민수' }, { id: 'p2', name: 'Yuna', aliases: ['유 나'] }];
  const rows = api.voiceOnlyRows('bot:b', people);
  assert.deepEqual(rows.map(row => [row.id, row.name, row.gender, row.aliases]), [['voice:c-bot:b-하린', '하린', 'girl', ['Harin']]], '민수 (a given name) and 유나 (an alias, spacing aside) are roster people; another bot\'s and the shared cards are not this list\'s');
  assert.deepEqual(api.voiceOnlyRows('global', people).map(row => row.name), ['세라']);
  assert.deepEqual(api.voiceOnlyRows('bot:b', [...people, { id: 'p3', name: 'harin' }]), [], 'a trigger of the card is a name too, case aside');
  assert.equal(api.voiceOnlyCard(rows[0].id).name, '하린');
  assert.equal(api.pinnedCard(rows[0]).id, 'c-bot:b-하린', 'the row names its card outright');
  assert.equal(api.pinnedCard({ name: '하린' }), null, 'a roster person names none');
  assert.equal(api.isVoiceOnly(rows[0].id), true); assert.equal(api.isVoiceOnly('p1'), false);
});

test('the narrator and monologue cards are nobody, and with TTS off there are no such rows', async () => {
  await world([card('global', '세라')]);
  assert.deepEqual(api.voiceOnlyRows('global', []).map(row => row.name), ['세라'], 'role cards are left out');
  await world([card('global', '세라')], false);
  assert.deepEqual(api.voiceOnlyRows('global', []), []);
});

test('its name and other names are the card\'s; a name someone has, or another card of the place has, is refused', async () => {
  const data = await world([card('bot:b', '하린'), card('bot:b', '민수'), card('global', '민수')]);
  const id = 'voice:c-bot:b-하린', people = [{ id: 'p1', name: '세라' }];
  await api.editVoiceOnly(id, { name: ' 하린이 ' }, people);
  await api.editVoiceOnly(id, { aliases: ['Harin', 'Harin', ' '] }, people);
  const mine = data.characters.find(c => c.id === 'c-bot:b-하린');
  assert.deepEqual([mine.name, mine.triggers], ['하린이', ['Harin']]);
  await assert.rejects(api.editVoiceOnly(id, { name: '세라' }, people), /캐릭터가 이미 있어요/);
  await assert.rejects(api.editVoiceOnly(id, { aliases: ['민수'] }, people), /목소리 카드가 이미 있어요/);
  await assert.rejects(api.editVoiceOnly(id, { name: ' ' }, people), /비울 수 없어요/);
  assert.deepEqual([mine.name, mine.triggers], ['하린이', ['Harin']], 'a refused change leaves it as it was');
  // The shared 민수 is another place's card: only the bot's own is in the way.
  await api.editVoiceOnly('voice:c-global-민수', { aliases: ['Minsu'] }, people);
});

test('캐릭터로 만들기 saves the names the card knows and no looks; deleting takes the cards alone', async () => {
  const data = await world([card('bot:b', '하린', { gender: 'female', triggers: ['Harin'], surname: '한', givenName: '하린', givenAliases: ['Harin'] }), card('bot:b', '민수')]);
  assert.deepEqual(api.personOf(data.characters.find(c => c.name === '하린')), { name: '하린', aliases: ['Harin'], gender: 'girl', surname: '한', given_name: '하린', given_name_variants: ['Harin'], appearance: '', attire: '', bottoms: '', accessories: '' });
  assert.equal(await api.deleteVoiceOnly(['voice:c-bot:b-민수', 'voice:nobody', 'p1']), 1);
  assert.deepEqual(data.characters.filter(c => !c.role).map(c => c.name), ['하린']);
});
