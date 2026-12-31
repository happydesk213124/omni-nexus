import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// 저장하는 곳 › 노트: a chat's note and a bot's note in their lorebooks (a chat write, a bot write), or in plugin
// storage (one key a bot, nothing else written). To plugin storage is a copy; back, they are written and deleted there.
const built = await build({ stdin: { contents: `
  export { readChatNote, writeChatNote, queueChatNote, holdChatNote, releaseChatNote, pendingNotesForChat } from './src/storage/chat-session-store';
  export { getCharacterAuthorNote, saveCharacterAuthorNote } from './src/services/character-note';
  export { setNoteStoreMode, notesToMove, noteStoreMode } from './src/services/note-store';
  export { orphanReport, cleanOrphans } from './src/services/roster-store';
  export { sessionIdHash } from './src/core/util/text';
`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error', define: { __PLUGIN_ID__: '"omni-nexus"', __PLUGIN_VERSION__: '"t"' } });
let copy = 0;
async function fixture() {
  // A module of its own each time: nothing read by the test before is remembered.
  const api = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text + `\n// notes ${++copy}`).toString('base64'));
  const chars = [
    { chaId: 'bot1', name: 'Bot one', globalLore: [], chats: [{ id: 'one', message: [{ data: 'hi' }], localLore: [] }, { id: 'two', message: [{ data: 'yo' }], localLore: [] }] },
    { chaId: 'bot2', name: 'Bot two', globalLore: [], chats: [{ id: 'solo', message: [{ data: 'hi' }], localLore: [] }] },
  ];
  const kept = new Map(), writes = { chat: 0, bot: 0 };
  globalThis.risuai = {
    pluginStorage: { getItem: async k => structuredClone(kept.get(k)), setItem: async (k, v) => { kept.set(k, structuredClone(v)); }, removeItem: async k => { kept.delete(k); } },
    getDatabase: async () => ({ characters: structuredClone(chars) }),
    getCharacterFromIndex: async i => structuredClone(chars[i]),
    setCharacterToIndex: async (i, v) => { writes.bot++; chars[i] = structuredClone(v); },
    getChatFromIndex: async (i, j) => structuredClone(chars[i]?.chats[j]),
    setChatToIndex: async (i, j, v) => { writes.chat++; chars[i].chats[j] = structuredClone(v); },
  };
  const sid = (bot, chat) => `risu_${api.sessionIdHash(`${bot}|${chat}`)}`;
  const inChat = (i, j) => { const entry = chars[i].chats[j].localLore.find(e => e.comment === 'omni.nexus.note'); return entry ? JSON.parse(entry.content).note : null; };
  const inBot = i => chars[i].globalLore.find(e => e.comment === 'omni.nexus.note.character')?.content ?? null;
  const stored = bot => kept.get('onx_notes_' + bot)?.value ?? null;
  // What a user had before the choice existed: a note in a chat of each bot, and bot one's own note.
  await api.writeChatNote(sid('bot1', 'one'), { prefix: 'rainy', location: 'cafe' });
  await api.writeChatNote(sid('bot2', 'solo'), { prefix: 'sunny' });
  assert.equal((await api.saveCharacterAuthorNote({ character_id: 'bot1', prefix: 'always smiling', suffix: '' })).ok, true);
  writes.chat = 0; writes.bot = 0;
  return { api, chars, kept, writes, sid, inChat, inBot, stored };
}

test('로어북 (the default): notes are written into the chat and the bot, nothing in plugin storage', async () => {
  const f = await fixture();
  assert.equal(await f.api.noteStoreMode(), 'lorebook');
  assert.equal(f.inChat(0, 0).prefix, 'rainy');
  assert.match(f.inBot(0), /always smiling/);
  await f.api.writeChatNote(f.sid('bot1', 'one'), { suffix: 'night' });
  assert.equal(f.writes.chat, 1, 'one write of the chat');
  assert.deepEqual([...f.kept.keys()].filter(key => key.startsWith('onx_notes')), []);
});

test('플러그인 저장소: the move copies every note, and from then on neither the chat nor the bot is written', async () => {
  const f = await fixture();
  assert.equal(await f.api.notesToMove('plugin'), 3, 'two chats\' notes and one bot\'s');
  const steps = [];
  const result = await f.api.setNoteStoreMode('plugin', { after: (name, error) => { steps.push([name, error]); } });
  assert.deepEqual(result, { bots: 3, failed: [] });
  assert.deepEqual(steps, [['Bot one', null], ['Bot two', null]]);
  assert.equal(await f.api.noteStoreMode(), 'plugin');
  assert.deepEqual(f.writes, { chat: 0, bot: 0 }, 'a copy: nothing written into Risu');
  assert.equal(f.stored('bot1').chats[f.sid('bot1', 'one')].location, 'cafe');
  assert.match(f.stored('bot1').bot, /always smiling/);
  assert.equal(f.inChat(0, 0).location, 'cafe', 'the chat keeps its own copy');
  assert.deepEqual(f.kept.get('onx_notes').bots.sort(), ['bot1', 'bot2']);

  // A user's edit, an automatic change while a job holds the chat, and the bot's note: all plugin storage's alone.
  await f.api.writeChatNote(f.sid('bot1', 'one'), { prefix: 'stormy' });
  f.api.holdChatNote(f.sid('bot1', 'one'));
  await f.api.queueChatNote(f.sid('bot1', 'one'), { location: 'harbor' });
  assert.equal(f.api.pendingNotesForChat(f.chars[0].chats[0], 0), null, 'a bake carries no note into the chat');
  f.api.releaseChatNote(f.sid('bot1', 'one'));
  assert.equal((await f.api.saveCharacterAuthorNote({ character_id: 'bot1', prefix: 'never smiling', suffix: '' })).prefix, 'never smiling');
  assert.deepEqual(f.writes, { chat: 0, bot: 0 });
  assert.deepEqual(await f.api.readChatNote(f.sid('bot1', 'one')), { prefix: 'stormy', location: 'harbor' });
  assert.equal((await f.api.getCharacterAuthorNote({ character_id: 'bot1' })).prefix, 'never smiling');
  assert.equal(f.inChat(0, 0).prefix, 'rainy', 'the chat\'s old copy is as it was, and is not read back');
  // A chat that never had a note: its first one goes to plugin storage too.
  await f.api.writeChatNote(f.sid('bot1', 'two'), { prefix: 'new' });
  assert.equal(f.inChat(0, 1), null);
  assert.equal(f.stored('bot1').chats[f.sid('bot1', 'two')].prefix, 'new');
  // A note emptied here stays the note: the bot's old copy does not come back.
  await f.api.saveCharacterAuthorNote({ character_id: 'bot1', prefix: '', suffix: '' });
  assert.equal((await f.api.getCharacterAuthorNote({ character_id: 'bot1' })).prefix, '');
});

test('복사하지 않기: notes are read from the lorebooks until each is changed, and only then kept in plugin storage', async () => {
  const f = await fixture();
  assert.deepEqual(await f.api.setNoteStoreMode('plugin', {}, { move: false }), { bots: 0, failed: [] });
  assert.equal(f.kept.has('onx_notes'), false);
  assert.deepEqual(await f.api.readChatNote(f.sid('bot1', 'one')), { prefix: 'rainy', location: 'cafe' });
  assert.equal((await f.api.getCharacterAuthorNote({ character_id: 'bot1' })).prefix, 'always smiling');
  await f.api.writeChatNote(f.sid('bot1', 'one'), { location: 'park' });
  assert.deepEqual(f.stored('bot1').chats[f.sid('bot1', 'one')], { prefix: 'rainy', location: 'park' }, 'the old fields came along');
  assert.deepEqual(f.writes, { chat: 0, bot: 0 });
  assert.equal(await f.api.notesToMove('plugin'), 2, 'the one already there is not counted again');
});

test('mixed notes use the plugin copy first, then just the requested chat for remaining lore',async()=>{
  const f=await fixture(), host=globalThis.risuai;
  host.getCurrentCharacterIndex=async()=>0;
  const first=f.sid('bot1','one'), second=f.sid('bot1','two');
  await f.api.writeChatNote(second,{prefix:'second'});
  await f.api.setNoteStoreMode('plugin', {}, {move:false});
  await f.api.writeChatNote(first,{prefix:'updated'});
  await f.api.readChatNote(first);
  const read=host.getCharacterFromIndex, chat=host.getChatFromIndex;
  let whole=0, chats=0;
  host.getCharacterFromIndex=async i=>{whole++;return read(i)};
  host.getChatFromIndex=async(i,j)=>{chats++;return chat(i,j)};
  assert.deepEqual(await f.api.readChatNote(first),{prefix:'updated',location:'cafe'});
  assert.equal(chats,0);
  assert.deepEqual(await f.api.readChatNote(second),{prefix:'second'});
  assert.deepEqual([whole,chats],[0,1]);
});

test('로어북으로 되돌리기: plugin storage\'s notes are written into the chats and the bot, then deleted there', async () => {
  const f = await fixture();
  await f.api.setNoteStoreMode('plugin');
  await f.api.writeChatNote(f.sid('bot1', 'one'), { prefix: 'stormy' });
  await f.api.saveCharacterAuthorNote({ character_id: 'bot1', prefix: 'never smiling', suffix: '' });
  assert.equal(await f.api.notesToMove('lorebook'), 3);
  const result = await f.api.setNoteStoreMode('lorebook');
  assert.deepEqual(result, { bots: 3, failed: [] });
  assert.equal(f.inChat(0, 0).prefix, 'stormy');
  assert.match(f.inBot(0), /never smiling/);
  assert.deepEqual([...f.kept.keys()].filter(key => key.startsWith('onx_notes')), [], 'nothing left in plugin storage');
  assert.deepEqual(f.writes, { chat: 1, bot: 1 }, 'only the notes that differed were written (bot two\'s chat held the same)');
  // 옮기지 않기 on the way back: read from plugin storage until changed, then moved into the chat.
  await f.api.setNoteStoreMode('plugin');
  await f.api.writeChatNote(f.sid('bot2', 'solo'), { prefix: 'cloudy' });
  await f.api.setNoteStoreMode('lorebook', {}, { move: false });
  assert.equal((await f.api.readChatNote(f.sid('bot2', 'solo'))).prefix, 'cloudy');
  await f.api.writeChatNote(f.sid('bot2', 'solo'), { suffix: 'dusk' });
  assert.deepEqual(f.inChat(1, 0), { prefix: 'cloudy', suffix: 'dusk' });
  assert.equal(f.stored('bot2')?.chats?.[f.sid('bot2', 'solo')], undefined, 'its copy in plugin storage is gone');
});

test('안 쓰는 기억: a gone bot\'s notes and a deleted chat\'s note are found and cleared; a living chat\'s note stays', async () => {
  const f = await fixture();
  await f.api.setNoteStoreMode('plugin');
  await f.api.writeChatNote(f.sid('bot1', 'two'), { prefix: 'second' });
  f.chars[0].chats.splice(0, 1);   // bot one's chat 'one' deleted
  f.chars.splice(1, 1);            // bot two deleted
  const report = await f.api.orphanReport();
  assert.deepEqual(report.items.filter(item => item.kind === 'notes' || item.kind === 'chatNotes').map(({ kind, botId, count }) => ({ kind, botId, count })),
    [{ kind: 'chatNotes', botId: 'bot1', count: 1 }, { kind: 'notes', botId: 'bot2', count: 1 }]);
  assert.equal(await f.api.cleanOrphans([{ kind: 'chatNotes', botId: 'bot1' }, { kind: 'notes', botId: 'bot2' }]), 2);
  assert.equal(f.kept.has('onx_notes_bot2'), false);
  assert.deepEqual(Object.keys(f.stored('bot1').chats), [f.sid('bot1', 'two')], 'the chat that is still there keeps its note');
  assert.match(f.stored('bot1').bot, /always smiling/);
  assert.deepEqual((await f.api.orphanReport()).items.filter(item => item.kind === 'notes' || item.kind === 'chatNotes'), []);
});
