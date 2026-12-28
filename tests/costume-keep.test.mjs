import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// The tagger never rewrites a saved costume by drawing in it. Clothes on a shot are that picture's.
const bundle = await build({
  stdin: { contents: `export {replaceCharacters,listCharacters,mergeRosterFromTagged} from './src/services/characters';
export {getConfig} from './src/services/context';
export {registerInlineCast} from './src/services/inline-cast';
export {characterPrompt} from './src/services/character-prompt';
export {resolveCostumeWear} from './src/domain/character/costume';`, resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, write: false, format: 'esm', platform: 'node', loader: { '.txt': 'text' },
  define: { __PLUGIN_ID__: '"omni-nexus"', __PLUGIN_VERSION__: '"test"' },
});
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const MAID = { name: 'maid', note: 'maid outfit', attire: 'maid dress, white apron', bottoms: 'black skirt', accessories: 'tray' };
let bots;
beforeEach(async () => {
  bots = [{ chaId: 'a', globalLore: [], chats: [] }];
  globalThis.risuai = {
    pluginStorage: { getItem: async () => null, setItem: async () => {} },
    getDatabase: async () => ({ characters: structuredClone(bots) }),
    getCharacterFromIndex: async i => structuredClone(bots[i]),
    setCharacterToIndex: async (i, value) => { bots[i] = structuredClone(value); },
  };
  await api.replaceCharacters('a', [{
    id: 'hana', name: 'Hana', appearance: 'girl, black hair', attire: 'school uniform', bottoms: 'pleated skirt',
    costumes: [{ name: 'default', attire: 'school uniform', bottoms: 'pleated skirt', accessories: '' }, MAID],
  }], { prune: true });
});
const merge = (tagged, shotChars = []) => api.mergeRosterFromTagged({ sessionId: 'a', characterId: 'a', tagged: { new_characters: [], scenes: [], ...tagged }, shotChars });
const saved = async name => {
  const [row] = await api.listCharacters('a');
  const costume = row.costumes.find(c => c.name === name);
  return costume && [costume.attire, costume.bottoms, costume.accessories];
};
const untouched = [MAID.attire, MAID.bottoms, MAID.accessories];

test('clothes written on a shot leave the saved costume as it is, however the shot picks it', async () => {
  for (const costume of ['maid', 'Maid', 'maid[1]', '1', 1, { name: 'maid', attire: 'bikini' }]) {
    await merge({}, [{ name: 'Hana', costume, bottoms: 'torn black skirt' }]);
    assert.deepEqual(await saved('maid'), untouched, `picked as ${JSON.stringify(costume)}`);
  }
  await merge({}, [{ name: 'Hana', costume: 'maid', attire: '', bottoms: '', accessories: '' }]);
  await merge({}, [{ name: 'Hana', costume: 'maid', age: '20' }]);
  await merge({}, [{ name: 'Hana', costume: 'maid', attire: '[base], ribbon' }]);
  assert.deepEqual(await saved('maid'), untouched, 'blank, look-only and added clothes alike');
  const [row] = await api.listCharacters('a');
  assert.deepEqual(row.costumes.map(c => c.name), ['default', 'maid'], 'and no second costume from a pick by index');
});

test('a costume nobody has is still registered from a shot, the first shot saying what it is', async () => {
  await merge({}, [
    { name: 'Hana', costume: 'bikini', attire: 'white bikini', bottoms: 'bikini bottom', accessories: 'phone' },
    { name: 'Hana', costume: 'bikini', attire: 'torn bikini' },
  ]);
  assert.deepEqual(await saved('bikini'), ['white bikini', 'bikini bottom', '']);
});

test('automatic registration can only append, even when old costumes share tags', async () => {
  const [hana] = await api.listCharacters('a');
  await api.replaceCharacters('a',[{...hana,active_costume:2,costumes:[...hana.costumes,
    {...MAID,name:'other',note:'a separate saved look'}]}],{prune:true});
  const [before] = await api.listCharacters('a');
  assert.equal(before.costumes.length,3);
  await merge({new_costumes:[{name:'Hana',costumes:[
    {name:'maid',attire:'[base], ribbon'}, {name:'Other',bottoms:'long skirt'},
    {name:'default',attire:'wrong'}, {name:'maid[1]',attire:'wrong'}, {name:'winter',attire:'coat'}, {name:'winter',attire:'wrong'},
  ]}]});
  const [after] = await api.listCharacters('a');
  assert.deepEqual(after.costumes.slice(0,3),before.costumes);
  assert.equal(after.active_costume,2);
  assert.deepEqual(after.costumes.slice(3).map(c=>[c.name,c.attire]),[['winter','coat']]);
});

test('filling a missing appearance does not dress over the selected costume',async()=>{
  await api.replaceCharacters('a',[{id:'hana',name:'Hana',appearance:'',costumes:[
    {name:'default',attire:'uniform'},MAID],active_costume:1}],{prune:true});
  await merge({new_characters:[{name:'Hana',appearance:'black hair',attire:'shirt',bottoms:'jeans'}]});
  assert.deepEqual(await saved('maid'),untouched);
  assert.equal((await api.listCharacters('a'))[0].active_costume,1);
});

test('simultaneous new outfits both survive, while a repeated name is appended once',async()=>{
  await Promise.all(['work','travel','work'].map(name=>merge({new_costumes:[
    {name:'Hana',costumes:[{name,attire:name+' shirt'}]}]})));
  assert.deepEqual((await api.listCharacters('a'))[0].costumes.map(c=>c.name).sort(),['default','maid','travel','work']);
});

test('opening cast accepts just costumes, direct fields, place only and an empty object',async()=>{
  const ids={character_id:'a',chat_id:'chat',session_id:'a'};
  const outfits={new_costumes:[{name:'Hana',costumes:[{name:'work',attire:'blazer'}]}]};
  for(const input of [{body:JSON.stringify(outfits)},outfits,{body:'{"place":"office"}'},{body:'{}'}]){
    const result=await api.registerInlineCast({...ids,...input});
    assert.equal(result.ok,true,JSON.stringify(result));
    assert.deepEqual(result.registered,[]);
  }
  assert.deepEqual(await saved('work'),['blazer','','']);
  assert.equal((await api.registerInlineCast({...ids,body:'{"new_characters":'})).ok,false);
});

test('AI outfits inherit physical traits only, while explicit references and old records still work',async()=>{
  const card=api.getConfig().card;
  const previous={lite_mode:card.lite_mode,underwear_enabled:card.underwear_enabled};
  try {
    card.underwear_enabled=true;
    const base={name:'default',hair_color:'black hair',attire:'uniform',hands:'gloves',shoes:'boots',underwear_top:'white bra',underwear_bottom:'briefs'};
    await api.replaceCharacters('a',[{id:'hana',name:'Hana',appearance:'girl',costumes:[base,{name:'old',attire:'shirt'}]}],{prune:true});
    for(const lite of [false,true]){
      card.lite_mode=lite;
      const name=lite?'Mira':'Hana';
      const costumes=[{name:'dress',attire:'red dress'}, {name:'linked',attire:'[dress], scarf',hands:'[base]',shoes:'[base]',underwear_top:'[base]',hair_color:''}];
      await merge(lite?{new_characters:[{...base,name,appearance:'girl',costumes}]}:{new_costumes:[{name,costumes}]});
      const row=(await api.listCharacters('a')).find(c=>c.name===name);
      const dress=api.resolveCostumeWear(row,'dress'),linked=api.resolveCostumeWear(row,'linked');
      assert.equal(dress.hair_color,'black hair');
      for(const key of ['hands','shoes','underwear_top','underwear_bottom']) assert.equal(dress[key],'',key);
      assert.equal(linked.hair_color,'');
      assert.equal(linked.attire,'red dress, scarf');
      assert.equal(linked.shoes,'boots');
      assert.equal(linked.hands,'gloves');
      assert.equal(linked.underwear_top,'white bra');
      if(!lite) assert.equal(api.resolveCostumeWear(row,'old').shoes,'boots');
    }
  } finally {Object.assign(card,previous);}
});

test('new_costumes in the same reply wins over a shot wearing it', async () => {
  await merge(
    { new_costumes: [{ name: 'Hana', costumes: [{ name: 'idol', attire: 'idol dress', bottoms: 'frilled skirt' }] }] },
    [{ name: 'Hana', costume: 'idol', bottoms: 'torn skirt' }],
  );
  assert.deepEqual(await saved('idol'), ['idol dress', 'frilled skirt', '']);
});

test('underwear registration instructions only accompany enabled character and costume creation', async () => {
  const card = api.getConfig().card;
  for (const enabled of [true, false]) {
    card.underwear_enabled = enabled;
    for (const shape of ['scene', 'batch', 'single']) {
      const prompt = await api.characterPrompt(shape);
      for (const field of ['underwear_top','underwear_bottom']) assert.equal(prompt.includes(field), enabled && shape !== 'single');
      assert.equal(prompt.includes('bra strap') && prompt.includes('visible through clothes'), enabled && shape !== 'single');
      if (enabled && shape === 'scene') assert.match(prompt, /new_costumes/);
    }
  }
});

test('a new outfit keeps its own underwear and leaves the character default intact', async () => {
  const card = api.getConfig().card;
  card.underwear_enabled = true;
  try {
    await merge({new_characters:[{name:'Mina', appearance:'black hair', attire:'blouse', underwear_top:'white bra', underwear_bottom:'white briefs'}]});
    await merge({new_costumes:[{name:'Mina',costumes:[{name:'work',attire:'shirt',underwear_top:'blue bra',underwear_bottom:'[base]'}]}]});
    const mina = (await api.listCharacters('a')).find(c => c.name === 'Mina');
    assert.equal(mina.underwear_top, 'white bra');
    const work = {...mina,...api.resolveCostumeWear(mina,'work')};
    assert.equal(work.underwear_top, 'blue bra');
    assert.equal(work.underwear_bottom, 'white briefs');
    assert.equal(work.attire, 'shirt');
    card.underwear_enabled = false;
    await merge({new_costumes:[{name:'Mina',costumes:[{name:'run',attire:'tank top',underwear_top:'sports bra'}]}]});
    const next = (await api.listCharacters('a')).find(c => c.name === 'Mina');
    assert.equal(next.costumes.find(c => c.name === 'work').underwear_top, 'blue bra');
    assert.ok(!next.costumes.find(c => c.name === 'run').underwear_top);
  } finally { card.underwear_enabled = false; }
});
