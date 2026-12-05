import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const built = await build({ stdin: { contents: "export * from './src/storage/chat-append';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const { appendUserMessage } = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

function host(messages) {
  const writes = [];
  globalThis.risuai = {
    getCurrentCharacterIndex: async () => 2, getCurrentChatIndex: async () => 1,
    getChatFromIndex: async (c, h) => (c === 2 && h === 1 ? { id: 'chat', message: structuredClone(messages) } : null),
    setChatToIndex: async (c, h, chat) => { writes.push({ c, h, chat }); messages = chat.message; },
  };
  return writes;
}

test('a blocked choice goes in as the user\'s message at the open chat\'s end, as Risu\'s own send writes it', async () => {
  const writes = host([{ role: 'char', data: '어떻게 할래?' }]);
  assert.equal(await appendUserMessage('창가에 앉는다'), true);
  assert.equal(writes.length, 1);
  assert.deepEqual([writes[0].c, writes[0].h, writes[0].chat.id], [2, 1, 'chat'], 'the open chat, the rest of it kept');
  const last = writes[0].chat.message.at(-1);
  assert.deepEqual([last.role, last.data, typeof last.time], ['user', '창가에 앉는다', 'number']);
  // A second tap before the send: it is there already, written once.
  assert.equal(await appendUserMessage('창가에 앉는다'), true);
  assert.equal(writes.length, 1);
});

test('no chat open, or a Risu that cannot write chats: nothing written, false', async () => {
  globalThis.risuai = { getCurrentCharacterIndex: async () => -1, getCurrentChatIndex: async () => 0, getChatFromIndex: async () => null, setChatToIndex: async () => { throw new Error('no write'); } };
  assert.equal(await appendUserMessage('x'), false);
  globalThis.risuai = {};
  assert.equal(await appendUserMessage('x'), false);
  delete globalThis.risuai;
});
