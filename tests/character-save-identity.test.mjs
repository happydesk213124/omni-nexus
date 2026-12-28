import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

const bundle = await build({
  stdin: { contents: `export {upsertCharacter,replaceCharacters,listCharacters,mergeRosterFromTagged} from './src/services/characters'; export {mutateCharacterRoster} from './src/storage/character-roster';`, resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, write: false, format: 'esm', platform: 'node', loader: { '.txt': 'text' },
  define: { __PLUGIN_ID__: '"omni-nexus"', __PLUGIN_VERSION__: '"test"' },
  plugins: process.env.BREAK_COSTUME_SAVE_GUARD ? [{ name:'break-costume-preservation', setup(builder) {
    builder.onLoad({filter:/domain[\\/]character[\\/]save-record\.ts$/}, args=>({loader:'ts',contents:readFileSync(args.path,'utf8').replace('return { saved, replacedIds };', 'saved.ref_hash = ""; return { saved, replacedIds };')}));
  }}] : [],
});
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
let bots;
beforeEach(() => {
  bots = ['a','b'].map(chaId => ({ chaId, globalLore: [], chats: [] }));
  globalThis.risuai = {
    pluginStorage: { getItem: async () => null, setItem: async () => {} },
    getDatabase: async () => ({ characters: structuredClone(bots) }),
    getCharacterFromIndex: async i => structuredClone(bots[i]),
    setCharacterToIndex: async (i, value) => { bots[i] = structuredClone(value); },
  };
});
const row = (id, given_name, given_name_variants = []) => ({ id, name: id, given_name, given_name_variants, aliases: ['shared trigger'], surname: '김', appearance: 'blue eyes' });

test('a 120-person import commits the full roster only once and preserves unrelated bot data', async () => {
  bots[0].globalLore.push({comment:'user lore', content:'keep this'});
  bots[0].chats.push({id:'chat', message:[{role:'char', data:'keep this too'}]});
  const before = structuredClone(bots[0]);
  let writes = 0;
  const write = risuai.setCharacterToIndex;
  risuai.setCharacterToIndex = async (...args) => { writes++; await write(...args); };
  const people = Array.from({length:120}, (_,i)=>({...row('person-'+i, 'given-'+i), costumes:[{name:'default',attire:'shirt'},{name:'winter',attire:'coat'}]}));
  const saved = await api.replaceCharacters('a', people, {prune:true});
  assert.equal(saved.length,120);
  assert.equal(writes,1,'an import must not write the full bot once per person');
  assert.deepEqual(bots[0].chats,before.chats);
  assert.deepEqual(bots[0].globalLore[0],before.globalLore[0]);
  assert.ok(saved.every(person=>person.costumes.length===2));
});

test('edits queued during a slow save fold against the last committed record', async () => {
  await api.upsertCharacter('a',row('one','유나'));
  let started, release;
  const writing = new Promise(resolve=>{started=resolve;});
  const held = new Promise(resolve=>{release=resolve;});
  const write = risuai.setCharacterToIndex;
  let writes = 0;
  risuai.setCharacterToIndex = async (...args) => {
    if (++writes===1) { started(); await held; }
    await write(...args);
  };
  const first = api.upsertCharacter('a',{id:'one',name:'one',appearance:'green eyes'});
  await writing;
  const second = api.upsertCharacter('a',{id:'one',name:'one',attire:'coat'});
  // Let the second request reach the storage queue before the old save completes.
  await new Promise(resolve=>setImmediate(resolve));
  release();
  await Promise.all([first,second]);
  const saved=(await api.listCharacters('a'))[0];
  assert.equal(saved.appearance,'green eyes','a later clothing edit cannot restore an old appearance');
  assert.equal(saved.attire,'coat');
});

test('a failed roster import leaves every prior person intact', async () => {
  await api.replaceCharacters('a',[row('old','유나')],{prune:true});
  const before=structuredClone(bots[0]);
  // The host rejects the one complete write, rather than leaving a partial import.
  risuai.setCharacterToIndex=async()=>{throw new Error('host save failed');};
  await assert.rejects(()=>api.replaceCharacters('a',[row('new','민아'),row('next','지호')],{prune:true}),/host save failed/);
  assert.deepEqual(bots[0],before);
});

test('batch responses use stored roster fields and single edits preserve other legacy records', async () => {
  const legacy={id:'legacy',name:'Legacy',appearance:'boy',costumes:[{name:'default',attire:'shirt'}]};
  await api.mutateCharacterRoster('a',()=>[legacy,row('one','유나')]);
  await api.upsertCharacter('a',{...row('one','유나'),appearance:'green eyes'});
  const stored=JSON.parse(bots[0].globalLore.find(entry=>entry.comment==='omni.nexus.data.global').content).roster;
  assert.deepEqual(stored.find(person=>person.id==='legacy'),legacy,'editing one person cannot materialize defaults on every other person');
  const saved=await api.replaceCharacters('a',[{...row('one','유나'),wear_state:'nude'}]);
  assert.equal(saved[0].wear_state,undefined,'batch responses retain the existing scene/roster boundary');
});

test('new tagger character preserves identity in the default costume used by the editor', async () => {
  const looks = { appearance: 'boy, pale skin', hair_color: 'silver hair, white hair', hair_style: 'short hair, messy hair, bangs', eye_color: 'orange eyes, amber eyes' };
  for (const costumes of [undefined, [{ name: 'default', attire: 'white shirt', bottoms: 'black pants' }], [{ name: 'uniform', attire: 'white shirt' }]]) {
    await api.mutateCharacterRoster('a', () => []);
    await api.mergeRosterFromTagged({ sessionId: 'a', characterId: 'a', tagged: { new_characters: [{ name: '윤지호', given_name: '지호', gender: 'boy', ...looks, attire: 'white shirt', costumes }] }, shotChars: [] });
    const saved = (await api.listCharacters('a'))[0];
    assert.ok(saved);
    for (const [key, value] of Object.entries(looks)) {
      assert.equal(saved[key], value, key);
      assert.equal(saved.costumes[0][key], value, `editor default ${key}`);
    }
  }
});

test('reading legacy costumes inherits missing look slots but preserves explicit empty slots', async () => {
  for (const explicitEmpty of [false, true]) {
    await api.mutateCharacterRoster('a', () => [{ id: 'legacy', name: 'Legacy', hair_color: 'silver hair', appearance: 'boy', costumes: [{ name: 'default', attire: 'shirt', ...(explicitEmpty ? { hair_color: '' } : {}) }] }]);
    const saved = (await api.listCharacters('a'))[0];
    assert.equal(saved.costumes[0].hair_color, explicitEmpty ? '' : 'silver hair');
  }
});

const tag = (person, more = {}, shotChars = []) => api.mergeRosterFromTagged({
  sessionId:'a',characterId:'a',keepSavedLooks:true,tagged:{new_characters:[person], ...more},shotChars,
});
const kim = {...row('kim','유나',['Yuna']),name:'김유나',surname_variants:['Kim'],original:'yuna',attire:'coat'};

test('either Korean or English full name can identify one active owner, regardless of the source tag', async () => {
  for (const rec of [
    {...kim, name:'Yuna', given_name_variants:['Yoona']},
    {...kim, name:'김윤아', given_name:'윤아', given_name_variants:['YU NA']},
    {...kim, name:'Kim Yoona', given_name:'윤아', given_name_variants:['Yoona,Yuna']},
    {...kim, name:'유나', given_name:'윤아, 유나', given_name_variants:[]},
    {name:'유나'}, {name:'Kim Yuna'},
  ]) {
    await api.replaceCharacters('a',[kim],{prune:true});
    const shot = {name:rec.name,appearance:'green eyes'};
    await tag({...rec,id:'ignored',original:'another',appearance:'green eyes'},{
      new_costumes:[{name:rec.name,costumes:[{name:'winter',attire:'jacket'}]}],
    },[shot]);
    const people=await api.listCharacters('a');
    assert.equal(people.length,1,rec.name);
    assert.equal(shot.name,'김유나');
    assert.equal(people[0].id,'kim');
    assert.equal(people[0].appearance,'blue eyes');
    assert.equal(people[0].original,'yuna');
    assert.deepEqual(people[0].costumes.map(c=>c.attire),['coat','jacket']);
  }
});

test('different surnames stay separate, including when only English surnames distinguish identical Korean given names', async () => {
  for (const lang of ['en','ko']) {
    await api.replaceCharacters('a',[{...kim,name:'유나',id:'유나',surname:lang==='en'?'':'김'}],{prune:true});
    await tag({...kim,name:'유나',surname:lang==='en'?'':'박',surname_variants:['Park'],appearance:'green eyes'});
    const people=await api.listCharacters('a');
    assert.equal(people.length,2);
    assert.equal(new Set(people.map(c=>c.id)).size,2);
    assert.ok(people.every(c=>!c.disabled));
    assert.deepEqual(people.map(c=>c.appearance).sort(),['blue eyes','green eyes']);
  }
});

test('a bare name cannot pick between two families, even through fallback shots or new outfits',async()=>{
  const park={...kim,id:'park',name:'박유나',surname:'박',surname_variants:['Park']};
  await api.replaceCharacters('a',[kim,park],{prune:true});
  const before=await api.listCharacters('a');
  await tag({name:'유나',given_name:'유나',appearance:'green eyes'},{
    new_costumes:[{name:'유나',costumes:[{name:'winter',attire:'jacket'}]}],
  },[{name:'유나',appearance:'brown eyes',costume:'summer',attire:'shirt'}]);
  assert.deepEqual(await api.listCharacters('a'),before);
});

test('a unique bare name can gain a surname and fill empty looks without replacing user clothing', async()=>{
  await api.upsertCharacter('a',{name:'유나',given_name:'유나',attire:'coat'});
  await tag({...kim,attire:'dress'});
  const people=await api.listCharacters('a');
  assert.equal(people.length,1);
  assert.equal(people[0].surname,'김');
  assert.equal(people[0].attire,'coat');
  assert.equal(people[0].appearance,'blue eyes');
});

test('disabled local namesakes cannot hide the selected one from tagging or steal a new outfit',async()=>{
  await api.upsertCharacter('a',kim);
  await api.upsertCharacter('a',{...kim,id:'second',appearance:'green eyes'});
  const roster=await tag(kim,{new_costumes:[{name:kim.name,costumes:[{name:'summer',attire:'tee'}]}]});
  assert.deepEqual(roster.map(c=>c.id),['second']);
  const rows=await api.listCharacters('a');
  assert.deepEqual(rows.find(c=>c.id==='kim').costumes.map(c=>c.attire),['coat']);
  assert.deepEqual(rows.find(c=>c.id==='second').costumes.map(c=>c.attire),['coat','tee']);
  await tag(kim,{new_costumes:[{name:kim.name,costumes:[{name:'summer',attire:'wrong guess'}]}]});
  const active=(await api.listCharacters('a')).find(c=>!c.disabled);
  assert.deepEqual(active.costumes.map(c=>c.attire),['coat','tee']);
});

test('a later English spelling cannot turn one exact Korean match into an unrelated future match',async()=>{
  await api.upsertCharacter('a',kim);
  await tag({...kim,surname_variants:['Park'],given_name_variants:['Hana']});
  const [saved]=await api.listCharacters('a');
  assert.ok(!saved.surname_variants.includes('Park'));
  assert.ok(!saved.given_name_variants.includes('Hana'));
  await tag({name:'Hana Park',surname:'Park',given_name:'Hana',appearance:'blonde hair'});
  assert.equal((await api.listCharacters('a')).length,2);
});

test('simultaneous automatic registrations create one record, and a repeated post-reply guess is not a costume',async()=>{
  const rec={name:'민지',given_name:'민지',appearance:'blue eyes',attire:'dress'};
  await Promise.all([tag(rec),tag(rec)]);
  await api.mergeRosterFromTagged({sessionId:'a',characterId:'a',tagged:{new_characters:[{...rec,appearance:'red eyes',attire:'coat'}]},shotChars:[]});
  const people=await api.listCharacters('a');
  assert.equal(people.length,1);
  assert.equal(people[0].appearance,'blue eyes');
  assert.deepEqual(people[0].costumes.map(c=>c.attire),['dress']);
});

test('triggers, display names and surnames alone never merge; scopes stay separate', async () => {
  await api.replaceCharacters('a', [row('one',''), { ...row('two',''), name: 'one' }, row('three','민아'), row('four','유나')], { prune: true });
  assert.equal((await api.listCharacters('a')).length, 4);
  await api.upsertCharacter('b', row('other','유나'));
  assert.equal((await api.listCharacters('a')).length, 4);
  assert.equal((await api.listCharacters('b')).length, 1);
});

test('editing or restoring a name bridge never transfers other people’s designs',async()=>{
  const people=[row('a','',['Yuna']), row('c','',['Yoona']), row('b','',['Yuna','Yoona'])];
  const restored=await api.replaceCharacters('a',people,{prune:true});
  assert.equal(restored.length,3);
  await api.upsertCharacter('a',{...row('a','',['YUNA']),appearance:'green eyes',attire:'coat'});
  const saved=await api.listCharacters('a');
  assert.equal(saved.length,3);
  assert.equal(saved.find(c=>c.id==='a').appearance,'green eyes');
  assert.ok(saved.filter(c=>c.id!=='a').every(c=>c.appearance==='blue eyes' && c.attire!=='coat'));
  assert.deepEqual(saved.filter(c=>!c.disabled).map(c=>c.id).sort(),['a','c']);
});

test('same-row edits can remove a spelling without resurrecting it', async () => {
  await api.upsertCharacter('a', row('a','유나',['Yuna','Yoona']));
  await api.upsertCharacter('a', row('a','유나',['Yuna']));
  assert.deepEqual((await api.listCharacters('a'))[0].given_name_variants, ['Yuna']);
});

test('empty given-name fields never fall back to an uppercase display name', async () => {
  await api.replaceCharacters('a', [
    {...row('a',''), name:'HAN YUNA'}, {...row('b',''), name:'HAN YUNA'},
  ], {prune:true});
  const saved = await api.listCharacters('a');
  assert.equal(saved.length, 2);
  assert.ok(saved.every(row=>row.given_name === '' && row.given_name_variants.length === 0));
});

test('local manual namesakes switch by id and preserve the selected row across reordered restore', async () => {
  const original=await api.upsertCharacter('a',kim);
  const other=await api.upsertCharacter('a',{...kim,id:'other',appearance:'green eyes'});
  assert.equal(other.disabled,undefined);
  const people=await api.listCharacters('a');
  assert.deepEqual(people.filter(c=>!c.disabled).map(c=>c.id),['other']);
  await api.replaceCharacters('a',people.reverse(),{prune:true});
  assert.deepEqual((await api.listCharacters('a')).filter(c=>!c.disabled).map(c=>c.id),['other']);
  await api.upsertCharacter('a',{id:original.id,name:original.name,disabled:false});
  assert.deepEqual((await api.listCharacters('a')).filter(c=>!c.disabled).map(c=>c.id),['kim']);
  await api.upsertCharacter('a',{name:'유나',given_name:'유나'});
  assert.equal((await api.listCharacters('a')).filter(c=>!c.disabled).length,2);
});

test('same given name preserves existing names, triggers, looks, images and selection', async () => {
  const old={id:'kim',name:'김지수',surname:'김',given_name:'지수',given_name_variants:['Jisu'],aliases:['지수','Kim Jisu'],gender:'girl',appearance:'girl, pale skin',hair_color:'black hair',hair_style:'long hair',eye_color:'blue eyes',age:'21',height:'160',attire:'shirt',bottoms:'skirt',accessories:'bag',ref_hash:'abc123',example_hash:'def456',cast_id:'a1b2',costumes:[{name:'default',note:'직접 적은 설명',attire:'shirt',bottoms:'skirt',accessories:'bag'},{name:'school',note:'기존 교복',attire:'uniform',bottoms:'skirt',accessories:''}],active_costume:1};
  await api.upsertCharacter('a',old);
  const before=(await api.listCharacters('a'))[0];
  assert.equal(before.cast_id,'a1b2');assert.equal(before.ref_hash,'abc123');assert.equal(before.example_hash,'def456');
  const incoming={id:'han',name:'한지수',surname:'한',given_name:'지수',given_name_variants:['Han Jisu'],aliases:['한지수','Han'],gender:'boy',appearance:'boy',hair_color:'red hair',hair_style:'short hair',eye_color:'green eyes',age:'30',attire:'coat',bottoms:'pants',accessories:'',ref_hash:'abcdef',example_hash:'012345',cast_id:'c3d4',costumes:[{name:'default',attire:'coat',bottoms:'pants',accessories:''},{name:'school',note:'교복',appearance:'[base]',hair_color:'[base]',hair_style:'[base]',eye_color:'[base]',age:'[base]',attire:'uniform',bottoms:'pants',accessories:''}]};
  await api.upsertCharacter('a',incoming);
  const saved=(await api.listCharacters('a'))[0];
  for(const key of ['id','name','surname','given_name','given_name_variants','aliases','appearance','hair_color','hair_style','eye_color','age','height','attire','bottoms','accessories','gender','ref_hash','example_hash','cast_id','active_costume']) assert.deepEqual(saved[key],before[key],key);
  assert.deepEqual(saved.costumes.slice(0,before.costumes.length),before.costumes);
  const rows=await api.listCharacters('a');
  assert.equal(rows.length,2);
  assert.ok(rows.every(c=>!c.disabled));
  assert.deepEqual(saved.costumes,before.costumes);
  const han=rows.find(c=>c.id==='han');
  assert.equal(han.hair_color,'red hair');
  assert.equal(han.ref_hash,'abcdef');
  assert.equal(han.cast_id,'c3d4');
  assert.deepEqual(han.costumes.map(c=>c.attire),['coat','uniform']);
  await api.upsertCharacter('a',incoming);
  assert.deepEqual((await api.listCharacters('a')).find(c=>c.id==='han').costumes,han.costumes);
});

test('an independent row never inherits the other character images or cast id',async()=>{
  await api.upsertCharacter('a',{id:'kim',name:'김지수',given_name:'지수',appearance:'girl, pale skin'});
  await api.upsertCharacter('a',{id:'han',name:'한지수',given_name:'지수',appearance:'girl, dark skin',ref_hash:'abcdef',example_hash:'012345',cast_id:'c3d4'});
  const saved=(await api.listCharacters('a'))[0];
  assert.equal(saved.id,'kim');assert.ok(!saved.ref_hash);assert.ok(!saved.example_hash);assert.ok(!saved.cast_id);
});

test('default descriptions use the full name without asking the LLM', async () => {
  await api.upsertCharacter('a',{id:'kim',name:'지수',surname:'김',given_name:'지수',appearance:'girl'});
  assert.match((await api.listCharacters('a'))[0].costumes[0].note,/^김지수 · /);
  await api.mutateCharacterRoster('a',()=>[{id:'legacy',name:'한지수',given_name:'지수',appearance:'girl',costumes:[{name:'default',note:'',attire:'shirt',accessories:''}]}]);
  assert.match((await api.listCharacters('a'))[0].costumes[0].note,/^한지수 · /);
  await api.mutateCharacterRoster('a',()=>[]);
  await api.upsertCharacter('a',{id:'manual',name:'New Character'});
  await api.upsertCharacter('a',{id:'manual',name:'김한영',surname:'김',given_name:'한영'});
  assert.match((await api.listCharacters('a'))[0].costumes[0].note,/^김한영 · /);
});

test('given names require full equality, not substrings: 한영 never matches 한', async () => {
  await api.upsertCharacter('a',{id:'lee',name:'이한',surname:'이',given_name:'한',appearance:'boy'});
  await api.upsertCharacter('a',{id:'kim',name:'김한영',surname:'김',given_name:'한영',appearance:'boy'});
  assert.equal((await api.listCharacters('a')).length,2);
});

test('tagger character imports cannot overwrite an existing named costume in a second merge pass', async () => {
  await api.upsertCharacter('a',{id:'kim',name:'김지수',surname:'김',given_name:'지수',appearance:'girl, pale skin',costumes:[{name:'default',attire:'shirt'},{name:'school',note:'원래 교복',attire:'blue uniform'}]});
  const before=(await api.listCharacters('a'))[0];
  await api.mergeRosterFromTagged({sessionId:'a',characterId:'a',tagged:{new_characters:[{name:'김지수',given_name:'지수',appearance:'girl, dark skin',costumes:[{name:'school',note:'새 교복',attire:'red uniform'}]}]},shotChars:[]});
  const after=(await api.listCharacters('a'))[0];
  assert.deepEqual(after.costumes.slice(0,before.costumes.length),before.costumes);
  assert.equal(after.costumes.length,before.costumes.length+1);
  assert.equal(after.costumes.at(-1).name,'school_2');
  assert.ok(after.costumes.some(costume=>costume.note.startsWith('김지수 · ') && costume.attire==='red uniform'));
});

test('a later registration fills only missing size slots on the base costume without changing the selected outfit',async()=>{
  await api.replaceCharacters('a',[{...kim,age:25,breast_size:'small breasts',costumes:[
    {name:'default',attire:'coat',breast_size:'small breasts',penis_size:''},
    {name:'summer',attire:'dress',penis_size:'[base]',breast_size:'[base]'}],active_costume:1}],{prune:true});
  await tag({name:'김유나',penis_size:'huge penis',breast_size:'medium breasts',appearance:'green eyes'});
  const [one]=await api.listCharacters('a');
  assert.equal(one.penis_size,'huge penis');
  assert.equal(one.costumes[0].penis_size,'huge penis');
  assert.equal(one.breast_size,'small breasts');
  assert.equal(one.costumes[1].penis_size,'[base]');
  assert.equal(one.active_costume,1);
  assert.equal(one.appearance,'blue eyes');
  await tag({name:'김유나',penis_size:'small penis'});
  assert.equal((await api.listCharacters('a'))[0].penis_size,'huge penis');
  await api.replaceCharacters('a',[{...kim,id:'new-kim',age:25}],{prune:true});
  assert.ok(!(await api.listCharacters('a'))[0].breast_size);
  await tag({name:'김유나',breast_size:'medium breasts'});
  assert.equal((await api.listCharacters('a'))[0].costumes[0].breast_size,'medium breasts');
});
