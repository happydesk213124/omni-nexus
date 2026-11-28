import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { runRules } from './support/risu-rules.mjs';

// 스트리밍 태그 괄호: a block's tags in [[ ]], ⟦ ⟧, %% %%, $$ $$ or @@ @@. Every pair is read, drawn and kept out of
// requests and speech; the setting chooses what the model is told to write and what a slot is put back as.
const bundle = await build({ stdin: { contents: `export * from './src/domain/prompt/inline-shot-pattern';
  export * from './src/domain/prompt/inline-shots';
  export * from './src/domain/inray-display';
  export { excerptText } from './src/domain/tts/excerpts';
  export { analysisBody } from './src/domain/prompt/message-body';
  export { blockRules } from './src/services/inline-tagging';
  export { migrateSettings } from './src/config/schema';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const api = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

const NAMES = ['square', 'math', 'percent', 'dollar', 'at'];
const JSON_BODY = '{"place":"cave, outdoor","aspect":"portrait","natural":"costs $1, $& and $$","characters":[{"name":"남허진","action":"laugh"}]}';
const block = (name, n = 8, body = JSON_BODY) => api.inlineTag(name, `inx${n}`) + body + api.inlineTag(name, `/inx${n}`);
const reply = name => `첫 문단.\n\n${block(name)}\n\n둘째 문단.\n\n[MRS|체력 100]`;
// The Lua rule that started this (a bot's "candidate block" hider): `[word 8]`, and everything after it.
const CANDIDATE = /\n*(?<!\[)\[\s*[^\d\[\]\n|]+\s*\d+\s*\][\s\S]*/, LUA_AS_WRITTEN = /\n*\[\s*[^\d\[\]\n|]+\s*\d+\s*\][\s\S]*/;

test('the five pairs, and what an unknown name falls back to', () => {
  assert.deepEqual(Object.keys(api.INLINE_BRACKETS), NAMES);
  assert.deepEqual(NAMES.map(name => api.inlineTag(name, 'inx8')), ['[[inx8]]', '⟦inx8⟧', '%%inx8%%', '$$inx8$$', '@@inx8@@']);
  for (const value of [undefined, '', 'curly', 'toString', 'constructor']) assert.equal(api.inlineBracket(value), 'square');
  assert.equal(api.inlineBracket('math'), 'math');
});

test('a block is read in every pair: its number, its JSON, where it stands', () => {
  for (const name of NAMES) {
    const text = reply(name), blocks = api.inlineShotBlocks(text);
    assert.equal(blocks.length, 1, name);
    assert.equal(blocks[0].n, 8);
    assert.equal(blocks[0].body, JSON_BODY);
    assert.equal(text.slice(blocks[0].start, blocks[0].end), block(name));
    assert.equal(api.stripInlineShotBlocks(text), '첫 문단.\n\n둘째 문단.\n\n[MRS|체력 100]', name);
    assert.equal(api.waitingBlock(text, 8).body, JSON_BODY);
    // One still open at the end goes; a closed one stays.
    assert.equal(api.stripOpenInlineShotBlock(`글.\n${api.inlineTag(name, 'inx2')}{"place":"x`), '글.', name);
    assert.equal(api.stripOpenInlineShotBlock(text), text);
    // The cast block: read, and gone with the reply's last save.
    const cast = `${api.inlineTag(name, 'inxc')}{"new_characters":[{"name":"하루"}]}${api.inlineTag(name, '/inxc')}\n이야기.`;
    assert.deepEqual(api.inlineCastCharacters(api.inlineCastBlock(cast).body).map(row => row.name), ['하루']);
    assert.equal(api.stripInlineCastBlocks(cast), '이야기.');
    // Nothing of a block is read aloud or counted as a line of the story.
    assert.equal(api.excerptText(text).includes('cave'), false, name);
    assert.equal(api.analysisBody(text).includes('cave'), false, name);
  }
});

test('only [[ ]] is what the other module takes for its own label', () => {
  assert.equal(reply('square').replace(LUA_AS_WRITTEN, ''), '첫 문단.\n\n[', 'the report: one bracket left, the rest gone');
  for (const name of NAMES.slice(1)) assert.equal(reply(name).replace(LUA_AS_WRITTEN, ''), reply(name), name + ': nothing of it is taken');
  assert.equal(reply('square').replace(CANDIDATE, ''), reply('square'), 'the module-side fix leaves it alone too');
  // A waiting slot and a closing tag are the same shape: the reason a slot is put back in the pair chosen.
  assert.equal(LUA_AS_WRITTEN.test('[[inxw3]]'), true); assert.equal(LUA_AS_WRITTEN.test('[[/inx8]]'), true);
  for (const name of NAMES.slice(1)) assert.equal(LUA_AS_WRITTEN.test(api.inlineTag(name, 'inxw3') + api.inlineTag(name, '/inx8')), false, name);
});

test('Risu draws a block of any pair as its slot, and no request carries one', () => {
  const display = [...api.inlineShotDisplayScripts(100, false), ...api.waitBlockDisplayScripts(100), ...api.tokenGuardScripts()].map(api.moduleRule);
  const request = [api.inlineShotRequestScript(), api.waitBlockRequestScript(), api.inlineCastRequestScript()];
  for (const name of NAMES) {
    const shown = runRules(reply(name), display, { mode: 'editdisplay', index: 3, role: 'char' });
    assert.match(shown, /data-inx-slot="8"/, name);
    assert.equal(shown.includes('cave'), false, name + ': the JSON is not on screen');
    assert.match(shown, /둘째 문단\.\n\n\[MRS\|체력 100\]$/, name + ': the story after it stays');
    const landscape = runRules(block(name, 2, '{"aspect":"landscape"}'), display, { mode: 'editdisplay', index: 3, role: 'char' });
    assert.match(landscape, /data-inx-slot="2"/); assert.match(landscape, /1216/);
    const wait = api.inlineTag(name, 'inxw3') + '{"aspect":"square"}' + api.inlineTag(name, '/inxw3');
    assert.match(runRules(wait, display, { mode: 'editdisplay', index: 3, role: 'char' }), /data-inray-wait="b3"/, name);
    const cast = `${api.inlineTag(name, 'inxc')}{"new_characters":[]}${api.inlineTag(name, '/inxc')}\n`;
    assert.equal(runRules(cast + reply(name) + '\n' + wait, request, { mode: 'editprocess', index: 3, role: 'char' }), '첫 문단.\n\n\n둘째 문단.\n\n[MRS|체력 100]\n', name);
    // A draft inside the thoughts is never a slot.
    assert.equal(runRules(`<Thoughts>${block(name, 1)}</Thoughts>`, display, { mode: 'editdisplay', index: 3, role: 'char' }), '<Thoughts></Thoughts>', name);
  }
});

test('the model is told the pair chosen; [[ ]] reads as it always did', () => {
  const plain = api.blockRules(1, 3, true, true);
  assert.equal(api.blockRules(1, 3, true, true, 'square'), plain);
  assert.match(plain, /\[\[inx1\]\]\{\.\.\.\}\[\[\/inx1\]\]/); assert.match(plain, /\[\[inxc\]\]\{"place"/);
  assert.equal(plain.includes('never with'), false, 'no extra rule for the default');
  for (const name of NAMES.slice(1)) {
    const rules = api.blockRules(1, 3, true, true, name), [open, close] = api.INLINE_BRACKETS[name];
    for (const tag of ['inx1', '/inx1', 'inx2', '/inx2', '/inxN', 'inxc', '/inxc']) assert.ok(rules.includes(open + tag + close), `${name} ${tag}`);
    assert.equal(/\[\[\/?inx/.test(rules), false, name + ': no square tag left in the rules');
    assert.ok(rules.includes(`- The tags are written with ${open} and ${close} exactly as shown, never with [[ ]].`), name);
  }
});

test('a slot left in a reply is put in the pair chosen, its JSON untouched', () => {
  for (const from of NAMES) for (const to of NAMES) {
    const wait = api.inlineTag(from, 'inxw3') + JSON_BODY + api.inlineTag(from, '/inxw3');
    assert.equal(api.rebracketInlineBlocks(`${reply(from)}\n${wait}`, to), `${reply(to)}\n${api.inlineTag(to, 'inxw3')}${JSON_BODY}${api.inlineTag(to, '/inxw3')}`, `${from} → ${to}`);
  }
  const mine = reply('math');
  assert.equal(api.rebracketInlineBlocks(mine, 'math'), mine);
  assert.equal(api.rebracketInlineBlocks('블록 없는 글 [MRS|1] [[@inray::c::inxshot_a::832::1216]]', 'at'), '블록 없는 글 [MRS|1] [[@inray::c::inxshot_a::832::1216]]');
  assert.equal(api.waitingInlineBlock(4, JSON_BODY), `[[inx4]]${JSON_BODY}[[/inx4]]`);
  assert.equal(api.waitingInlineBlock(4, JSON_BODY, 'dollar'), `$$inx4$$${JSON_BODY}$$/inx4$$`);
  // Put back into a reply in place of the block it was.
  assert.equal(api.replaceInlineShotBlock(reply('square'), 8, api.waitingInlineBlock(8, JSON_BODY, 'dollar')), reply('dollar'));
});

test('the setting: [[ ]] unless one of the others is named', () => {
  const card = value => api.migrateSettings({ card: { stream_tag_bracket: value } }).card.stream_tag_bracket;
  assert.equal(api.migrateSettings({}).card.stream_tag_bracket, 'square');
  for (const name of NAMES) assert.equal(card(name), name);
  for (const value of ['curly', '', null, 3, 'toString']) assert.equal(card(value), 'square');
});
