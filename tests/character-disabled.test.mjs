import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// 비활성화: kept in the roster, left out of tagging. And the roster command's reply parser.
const bundle = await build({
  stdin: { contents: `export {upsertCharacter,upsertCharacters,replaceCharacters,listCharacters,mergeRosterFromTagged,loadTaggerRoster} from './src/services/characters';
export {mutateCharacterRoster} from './src/storage/character-roster';
export {parseRosterCommandReply,rosterAddsInstruction} from './src/domain/character/roster-command';`, resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, write: false, format: 'esm', platform: 'node', loader: { '.txt': 'text' },
  define: { __PLUGIN_ID__: '"omni-nexus"', __PLUGIN_VERSION__: '"test"' },
});
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
let bots;
beforeEach(() => {
  bots = [{ chaId: 'a', globalLore: [], chats: [] }];
  globalThis.risuai = {
    pluginStorage: { getItem: async () => null, setItem: async () => {} },
    getDatabase: async () => ({ characters: structuredClone(bots) }),
    getCharacterFromIndex: async i => structuredClone(bots[i]),
    setCharacterToIndex: async (i, value) => { bots[i] = structuredClone(value); },
  };
});
const seed = async () => {
  await api.replaceCharacters('a', [
    { id: 'harin', name: '하린', aliases: ['Harin'], appearance: 'girl, black hair', attire: 'school uniform' },
    { id: 'minji', name: '민지', aliases: ['Minji'], appearance: 'girl, blue hair', attire: 'hoodie' },
  ], { prune: true });
  await api.mutateCharacterRoster('a', rows => rows.map(row => row.id === 'minji' ? { ...row, disabled: true } : row));
};

test('비활성화 survives a form save that never sends it, and an explicit enable clears it', async () => {
  await seed();
  // The settings form saves fields it knows; `disabled` is not one of them.
  await api.replaceCharacters('a', [{ id: 'harin', name: '하린', appearance: 'girl, black hair' }, { id: 'minji', name: '민지', appearance: 'girl, blue hair, smile' }]);
  let minji = (await api.listCharacters('a')).find(row => row.id === 'minji');
  assert.equal(minji.disabled, true);
  assert.match(minji.appearance, /smile/, 'the edit itself still saves');
  await api.upsertCharacter('a', { id: 'minji', name: '민지', disabled: false });
  minji = (await api.listCharacters('a')).find(row => row.id === 'minji');
  assert.equal(minji.disabled, undefined);
});

test('the tagger never sees a disabled character, and its results never write to one', async () => {
  await seed();
  const offered = await api.loadTaggerRoster({ sessionId: 'a', characterId: 'a' });
  assert.deepEqual(offered.map(row => row.name), ['하린'], 'left out of what the tagger is offered');
  const before = (await api.listCharacters('a')).find(row => row.id === 'minji');
  // An empty-looks row is the one tagging would otherwise fill in.
  await api.upsertCharacter('a', { id: 'jisu', name: '지수', aliases: ['Jisu'], appearance: '', disabled: true });
  const roster = await api.mergeRosterFromTagged({ sessionId: 'a', characterId: 'a',
    tagged: { new_characters: [{ name: '민지', appearance: 'boy, red hair', attire: 'armor' }, { name: '지수', appearance: 'girl, green hair', attire: 'dress' }], scenes: [] },
    shotChars: [{ name: 'Minji', appearance: 'boy, red hair' }, { name: 'Jisu', appearance: 'girl, green hair' }] });
  const rows = await api.listCharacters('a');
  assert.equal(rows.filter(row => row.name === '민지').length, 1, 'no second 민지 is made');
  const after = rows.find(row => row.id === 'minji');
  assert.equal(after.appearance, before.appearance, 'her saved looks are untouched');
  assert.equal(after.attire, before.attire);
  const jisu = rows.filter(row => row.name === '지수');
  assert.equal(jisu.length, 1);
  assert.equal(jisu[0].appearance, '', 'an empty disabled row is not filled by tagging');
  assert.ok(!roster.some(row => row.id === 'minji' || row.id === 'jisu'), 'the roster images are drawn from leaves them out');
});

test('a roster command reply keeps only listed ids; a delete beats an edit of the same person', () => {
  const listed = new Set(['harin', 'minji']);
  const reply = api.parseRosterCommandReply({
    edit: [{ id: 'harin', deltas: { remove_costumes: ['school'] } }, { id: 'ghost', deltas: { appearance: { add: ['x'] } } }, { id: 'minji', deltas: {} }, { id: 'harin', deltas: {} }],
    delete: ['minji', 'ghost', { id: 'minji' }],
    add: [{ name: '지수', description: '파란 단발' }, { name: '지수' }, { description: 'nameless' }],
  }, listed);
  assert.deepEqual(reply.edits, [{ id: 'harin', deltas: { remove_costumes: ['school'] } }]);
  assert.deepEqual(reply.deletes, ['minji']);
  assert.deepEqual(reply.adds, [{ name: '지수', description: '파란 단발' }]);
  assert.equal(api.rosterAddsInstruction(reply.adds), '지수 파란 단발');
  assert.throws(() => api.parseRosterCommandReply('not json', listed), /JSON/);
});

const globalScope = '__global__';
function sharedRoster() {
  let modules = [{id:'inlay-inray-display',namespace:'inlay.inray_display',regex:[],lorebook:[]}];
  const get = risuai.getDatabase;
  risuai.getDatabase = async () => ({...await get(), modules:structuredClone(modules)});
  risuai.setDatabase = async db => { modules = structuredClone(db.modules); };
}
const globalActive = async () => (await api.loadTaggerRoster({sessionId:'a',characterId:'a'})).map(c=>c.id);
const persona = (id, hair, attire) => ({id, name:'유나', given_name:'유나', given_name_variants:['Yuna'], appearance:hair, attire});

test('duplicating a local or global character never switches off the original or a previous copy', async () => {
  sharedRoster();
  for (const scope of ['a', globalScope]) {
    const source = await api.upsertCharacter(scope, {
      ...persona('first','blue hair','coat'), surname:'김', surname_variants:['Kim'], aliases:['별명'],
    });
    for (const id of ['copy1','copy2']) await api.upsertCharacter(scope, {...source,id}, {duplicate:true});
    const rows = await api.listCharacters(scope);
    assert.equal(rows.length,3);
    assert.ok(rows.every(row => !row.disabled));
    assert.deepEqual(rows.find(row => row.id==='first').aliases,source.aliases);
    for (const [id,suffix] of [['copy1','복제'],['copy2','복제 2']]) {
      const copy = rows.find(row => row.id===id);
      assert.equal(copy.name,'유나 '+suffix);
      assert.equal(copy.given_name,copy.name);
      assert.ok(copy.given_name_variants.includes('Yuna '+suffix));
      assert.ok(copy.aliases.includes('별명 '+suffix));
      assert.ok(!copy.aliases.includes('유나'));
      assert.equal(copy.attire,'coat');
    }
  }
});

test('global namesakes survive editor autosave, switch by id and never donate their looks or costumes', async () => {
  sharedRoster();
  await api.upsertCharacter(globalScope, persona('first','blue hair','coat'));
  await api.upsertCharacter(globalScope, {id:'draft',name:'New Character'});
  const saved = await api.upsertCharacter(globalScope, persona('draft','pink hair','dress'));
  assert.equal(saved.id,'draft');
  assert.equal(saved.disabled,true);
  assert.deepEqual(await globalActive(),['first']);
  await api.upsertCharacter(globalScope, {id:'draft',name:'유나',hair_style:'bob cut'});
  await api.upsertCharacter(globalScope, {id:'draft',name:'유나',disabled:false});
  assert.deepEqual(await globalActive(),['draft']);
  await api.upsertCharacter(globalScope,{id:'draft',name:'유나',eye_color:'green eyes'});
  assert.deepEqual(await globalActive(),['draft'],'editing the active persona keeps it selected');
  const roster = await api.mergeRosterFromTagged({sessionId:'a',characterId:'a',tagged:{new_characters:[],scenes:[]},shotChars:[{name:'유나'}]});
  assert.deepEqual(roster.map(c=>[c.id,c.appearance]),[['draft','pink hair']]);
  const people = await api.listCharacters(globalScope);
  assert.equal(people.length,2);
  assert.deepEqual(people.find(c=>c.id==='first').costumes.map(c=>c.attire),['coat']);
  assert.deepEqual(people.find(c=>c.id==='draft').costumes.map(c=>c.attire),['dress']);
  await api.replaceCharacters(globalScope,people.reverse(),{prune:true});
  assert.deepEqual(await globalActive(),['draft']);
  await api.upsertCharacter(globalScope, {id:'first',name:'유나',disabled:false});
  assert.deepEqual(await globalActive(),['first']);
  await api.upsertCharacter(globalScope, {id:'first',name:'유나',disabled:true});
  assert.deepEqual(await globalActive(),[]);
  await api.mergeRosterFromTagged({sessionId:'a',characterId:'a',tagged:{new_characters:[persona('third','red hair','suit')],scenes:[]},shotChars:[{name:'유나',appearance:'red hair'}]});
  const local=await api.listCharacters('a');
  assert.deepEqual(local.map(c=>[c.name,c.appearance]),[['유나','red hair']]);
  assert.ok((await api.listCharacters(globalScope)).every(c=>c.disabled));
});

test('global imports keep namesakes separate, aliases alone do not switch them off', async () => {
  sharedRoster();
  const rows = await api.upsertCharacters(globalScope,[
    {id:'a1',name:'Alex',aliases:['A']}, {id:'a2',name:'ALEX'}, {id:'b',name:'Bea',aliases:['A']},
    persona('c','brown hair','coat'),{id:'d',name:'다른 페소',given_name_variants:['YUNA']},
  ]);
  assert.deepEqual(rows.map(c=>c.disabled===true),[false,true,false,false,true]);
  assert.deepEqual((await globalActive()).sort(),['a1','b','c']);
  const snapshot = await api.listCharacters(globalScope);
  await api.replaceCharacters(globalScope,[],{prune:true});
  await api.replaceCharacters(globalScope,snapshot.reverse(),{prune:true});
  assert.equal((await api.listCharacters(globalScope)).length,5);
  assert.deepEqual((await globalActive()).sort(),['a1','b','c']);
});

test('global rows without ids get independent ids and an all-off group stays off', async () => {
  sharedRoster();
  const first = await api.upsertCharacter(globalScope,{name:'민지',disabled:true,attire:'shirt'});
  const other = await api.upsertCharacter(globalScope,{name:'민지',attire:'jacket'});
  assert.notEqual(other.id,first.id);
  assert.equal(other.disabled,true);
  assert.equal((await api.listCharacters(globalScope)).length,2);
  await api.upsertCharacter(globalScope,{id:first.id,name:'민지',disabled:false});
  await api.replaceCharacters(globalScope,[{id:'replacement',name:'민지'}],{prune:true});
  assert.deepEqual(await globalActive(),['replacement']);
});
