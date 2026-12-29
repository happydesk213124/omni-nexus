import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// 이 채팅 노트 › 인물, with what it reads stubbed: who is asked for what, and in which order.
const calls = [];
globalThis.__noteStub = { calls, people: [], readOutfits: null };
const stubs = {
  'chat-outfits': `export { outfitInner } from './src/image-ui/chat-outfits.ts'; export const readOutfits = () => globalThis.__noteStub.readOutfits(); export const setOutfit = (...args) => globalThis.__noteStub.save(...args); export const wearLabel = () => '';`,
  'char-ref-module': `export const getCharRefAssetBytes = async hash => { globalThis.__noteStub.calls.push('picture ' + hash); return null; };`,
  'sprite-pictures': `export const spritePicture = () => ''; export const tileSprite = (who, at) => globalThis.__noteStub.face?.(who, at) || '';`,
};
const built = await build({
  stdin: { contents: "export * from './src/ui2/note-outfits'; export { readOutfits, setOutfit } from './src/image-ui/chat-outfits.ts';", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, write: false, format: 'esm', platform: 'node',
  plugins: [{ name: 'stubs', setup(b) {
    b.onResolve({ filter: /(chat-outfits|char-ref-module|sprite-pictures)$/ }, args => ({ path: args.path.split('/').pop(), namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, args => ({ contents: stubs[args.path], loader: 'js', resolveDir: process.cwd() }));
  } }],
});
const note = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

const person = (id, name, picture) => ({ id, name, picture, tileImages: { base: picture }, costume: '', costumes: [{ name: 'default', picture: '' }], wear: '', global: id === 'c' });
const later = () => { let done; const promise = new Promise(resolve => { done = resolve; }); return { promise, done }; };
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

test('인물: the reply\'s names are asked for first, and no picture is read until they are in; then only the named', async () => {
  const outfits = later(), names = later();
  globalThis.__noteStub.readOutfits = () => { calls.push('people'); return outfits.promise; };
  note.notePeopleFrom(() => { calls.push('names'); return names.promise; });
  void note.loadNoteOutfits(() => {});
  assert.deepEqual(calls.slice(0, 2), ['names', 'people'], 'the names asked for as the tab comes up, not after the list is drawn');
  outfits.done({ sid: 's', people: [person('a', 'Alice', 'h1'), person('b', 'Bob', 'h2'), person('c', 'Carol', 'h3')] });
  await flush();
  const field = {};
  // The list is up while the names are being found: everyone, with no picture asked for.
  const before = note.noteOutfitsBody(field);
  assert.ok(before.includes('Alice') && before.includes('Carol'), 'the list shows meanwhile');
  await flush();
  assert.deepEqual(calls.filter(call => call.startsWith('picture')), [], 'no picture read before the names');
  // Typed in meanwhile: the pictures of who it finds are read at once.
  assert.ok(note.noteOutfitsBody({ [note.NOTE_FIND_FIELD]: 'Bob' }).includes('Bob'));
  await flush();
  assert.deepEqual(calls.filter(call => call.startsWith('picture')), ['picture h2']);
  calls.length = 0;
  names.done(['Alice']);
  await flush();
  const after = note.noteOutfitsBody(field);
  assert.equal(field[note.NOTE_FIND_FIELD], 'Alice');
  assert.ok(after.includes('Alice') && !after.includes('Carol'));
  await flush();
  assert.deepEqual(calls, ['picture h1'], 'the names in: only the one they leave');
  note.forgetNoteOutfits();
});

test('인물: a reply naming nobody shows everyone, pictures and all', async () => {
  calls.length = 0;
  globalThis.__noteStub.readOutfits = async () => ({ sid: 's', people: [person('a', 'Alice', 'h4'), person('b', 'Bob', 'h5')] });
  note.notePeopleFrom(async () => []);
  await note.loadNoteOutfits(() => {});
  await flush();
  const field = {};
  note.noteOutfitsBody(field);
  await flush();
  assert.deepEqual(calls.filter(call => call.startsWith('picture')).sort(), ['picture h4', 'picture h5']);
  note.forgetNoteOutfits();
});

test('인물 searches roster spellings, aliases and either full name order', async t => {
  globalThis.__OMNI_SETTINGS_ACTIONS__ = {
    characterTarget: () => ({ session_id: 's' }),
    request: async path => path.startsWith('/v1/characters?') ? {
      characters: [{ id: 'bom', name: '보민이', surname: '한', surname_variants: ['Han'],
        given_name: '보민이', given_name_variants: ['Bomin', '보민'], aliases: ['봄봄'] }],
      global: [{ id: 'kim', name: '기준', given_name_variants: ['Gijun'] }],
    } : {},
  };
  t.after(() => { delete globalThis.__OMNI_SETTINGS_ACTIONS__; });
  globalThis.__noteStub.readOutfits = note.readOutfits;
  note.notePeopleFrom(async () => []);
  note.forgetNoteOutfits();
  await note.loadNoteOutfits(() => {});
  await flush();
  const search = q => note.noteOutfitsBody({ [note.NOTE_FIND_FIELD]: q });
  for (const q of ['Bomin', 'bOmI', '한보민', 'Han Bomin', 'Bomin Han', '기타, 봄봄']) {
    assert.ok(search(q).includes('data-act="노트 인물 · bom"'), q);
  }
  assert.ok(search('gijun').includes('data-act="노트 인물 · kim"'));
  assert.ok(!search('gijun').includes('data-act="노트 인물 · bom"'));
});

test('위 and 아래 keep separate tear selections when saved and reopened', async t => {
  let wear = {};
  globalThis.__OMNI_SETTINGS_ACTIONS__ = {
    characterTarget: () => ({ session_id: 's' }),
    request: async (path, body) => {
      if (path.startsWith('/v1/characters?')) return {characters:[{id:'a', name:'Alice',age:'24'}]};
      if (body) wear = body.wear;
      return {wear};
    },
  };
  t.after(() => { delete globalThis.__OMNI_SETTINGS_ACTIONS__; delete globalThis.__noteStub.save; });
  globalThis.__noteStub.readOutfits = note.readOutfits;
  globalThis.__noteStub.save = note.setOutfit;
  note.forgetNoteOutfits();
  note.notePeopleFrom(async () => []);
  await note.loadNoteOutfits(() => {});
  const tap = name => note.noteOutfitsAct(name, {toast() {}});
  tap('노트 인물 · a');
  for (const [button, expected] of [['위 · torn','top_torn'], ['아래 · half','top_torn_bottom_half'], ['아래 · torn','torn'], ['위 · on','bottom_torn']]) {
    tap('노트 ' + button);
    await flush();
    assert.equal(wear.a.wear, expected);
    assert.equal((await note.readOutfits()).people[0].wear, expected);
  }
  const html = note.noteOutfitsBody({});
  assert.match(html,/data-act="노트 위 · on" aria-pressed="true"/);
  assert.match(html,/data-act="노트 아래 · torn" aria-pressed="true"/);
});

test('옷/속옷 switches in place and edits only registered pieces of the selected person', async t => {
  let wear = { b:{name:'Bob',wear:'bottom_half',underwear:'bottom_torn'} };
  const characters = [
    {id:'a',name:'Alice',age:'24',underwear_top:'red bra',underwear_bottom:'white panties'},
    {id:'b',name:'Bob',age:'30',underwear_bottom:'shorts'}, {id:'c',name:'C',age:'26'},
  ];
  globalThis.__OMNI_SETTINGS_ACTIONS__ = {
    characterTarget: () => ({ session_id:'s' }),
    request: async (path, body) => {
      if (path.startsWith('/v1/characters?')) return {characters};
      if (body) wear = body.wear;
      return {wear};
    },
  };
  t.after(() => { delete globalThis.__OMNI_SETTINGS_ACTIONS__; delete globalThis.__noteStub.save; });
  globalThis.__noteStub.readOutfits = note.readOutfits;
  globalThis.__noteStub.save = note.setOutfit;
  note.forgetNoteOutfits();
  note.notePeopleFrom(async () => []);
  await note.loadNoteOutfits(() => {});
  const tap = name => note.noteOutfitsAct('노트 ' + name, {toast() {}});
  const render = () => note.noteOutfitsBody({underwearEnabled:true});
  tap('인물 · a');
  assert.doesNotMatch(note.noteOutfitsBody({}), /노트 전환/);
  const toggle = /<button [^>]*data-act="노트 전환"[^>]*aria-checked="(true|false)"/;
  assert.equal(render().match(toggle)?.[1], 'false');
  assert.equal(render().match(/data-act="노트 전환/g)?.length, 1);
  tap('전환');
  assert.equal(render().match(toggle)?.[1], 'true');
  tap('위 · torn'); await flush();
  tap('아래 · half'); await flush();
  assert.equal(wear.a.underwear,'top_torn,bottom_half');
  assert.equal(wear.a.wear,'clothed');
  tap('전환');
  assert.equal(render().match(toggle)?.[1], 'false');
  tap('위 · off'); await flush();
  assert.equal(wear.a.wear,'topless');
  assert.equal(wear.a.underwear,'top_torn,bottom_half');
  assert.equal(wear.b.underwear,'bottom_torn');
  tap('전환');
  assert.match(render(),/노트 위 · torn" aria-pressed="true"/);
  tap('인물 · b'); render(); tap('전환');
  assert.match(render(), /노트 위 · on"[^>]*disabled/);
  tap('위 · half'); await flush();
  assert.equal(wear.b.underwear,'bottom_torn');
  tap('인물 · c');
  assert.doesNotMatch(render(), /노트 전환/);
});

test('인물 switches underwear controls with the chat costume immediately and after reopening', async t => {
  const saved = {};
  const characters = [
    { id:'a', name:'Alice', age:'24', costumes:[
      { name:'default' },
      { name:'second', underwear_top:'camisole', underwear_bottom:'briefs' },
      { name:'third', underwear_top:'[base]', underwear_bottom:'[second]' },
    ] },
    { id:'b', name:'Bob', age:'30', underwear_bottom:'briefs', costumes:[
      { name:'default' }, { name:'empty', underwear_bottom:'' },
    ] },
  ];
  globalThis.__OMNI_SETTINGS_ACTIONS__ = {
    characterTarget: () => ({ session_id:'s' }),
    request: async (path, body) => {
      if (path.startsWith('/v1/characters?')) return { characters };
      if (body) Object.assign(saved, body);
      return saved;
    },
  };
  t.after(() => { note.forgetNoteOutfits(); delete globalThis.__OMNI_SETTINGS_ACTIONS__; delete globalThis.__noteStub.save; });
  globalThis.__noteStub.readOutfits = note.readOutfits;
  globalThis.__noteStub.save = note.setOutfit;
  const tap = name => note.noteOutfitsAct('노트 ' + name, { toast() {} });
  const render = () => note.noteOutfitsBody({ underwearEnabled:true });
  const open = async () => {
    note.forgetNoteOutfits();
    note.notePeopleFrom(async () => []);
    await note.loadNoteOutfits(() => {});
    tap('인물 · a');
  };
  await open();
  assert.ok(!render().includes('노트 전환'));
  tap('옷 · 1');
  assert.ok(render().includes('노트 전환'), 'show controls on selection before the save returns');
  await flush();
  assert.ok(render().includes('노트 전환'), 'keep controls after the save');
  tap('전환');
  assert.match(render(), /노트 위 · on" aria-pressed="true"/);
  tap('아래 · half'); await flush();
  tap('옷 · 2');
  assert.match(render(), /노트 위 · on"[^>]*disabled/);
  await flush();
  await open();
  assert.ok(render().includes('노트 전환'));
  tap('전환');
  assert.match(render(), /노트 위 · on"[^>]*disabled/);
  assert.match(render(), /노트 아래 · half" aria-pressed="true"/);
  tap('옷 · 0');
  assert.ok(!render().includes('노트 전환'));
  await flush();
  assert.ok(!render().includes('노트 전환'));
  assert.equal(saved.wear.a.underwear, 'top,bottom_half');
  tap('인물 · b');
  assert.ok(render().includes('노트 전환'));
  tap('옷 · 1'); await flush();
  assert.ok(!render().includes('노트 전환'), 'explicit empty overrides the default');
});

test('this chat state field is below the name and saves only the selected person, including clearing it', async t => {
  const writes = [];
  globalThis.__OMNI_SETTINGS_ACTIONS__ = {
    characterTarget: () => ({ session_id: 's' }),
    request: async (path,body) => {
      if (path.startsWith('/v1/characters?')) return {characters:[{id:'a',name:'Alice',age:'24'}]};
      if (body) writes.push(body);
      return {states:{a:{name:'Alice',text:'ponytail, red & blue'}}};
    },
  };
  t.after(()=>{delete globalThis.__OMNI_SETTINGS_ACTIONS__; delete globalThis.__noteStub.save; note.forgetNoteOutfits();});
  globalThis.__noteStub.readOutfits = note.readOutfits;
  globalThis.__noteStub.save = note.setOutfit;
  note.forgetNoteOutfits();
  note.notePeopleFrom(async()=>[]);
  await note.loadNoteOutfits(()=>{});
  note.noteOutfitsAct('노트 인물 · a',{toast(){}});
  const render=stateMemory=>note.noteOutfitsBody({stateMemory});
  assert.doesNotMatch(render(false),/noteState:/);
  assert.match(render(true),/nbacts[\s\S]*noteState:a[\s\S]*ponytail, red &amp; blue[\s\S]*nbpick/);
  note.noteOutfitsChange('noteState:a','bun， tanned',assert.fail);
  note.noteOutfitsChange('noteState:a','',assert.fail);
  assert.deepEqual(writes.map(v=>v.character_state.text),['bun, tanned','']);
  assert.ok(writes.every(v=>v.session_id==='s' && v.character_state.id==='a' && !v.wear));
});
