import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const built = await build({ stdin: { contents: `export * from './src/domain/character/save-record';export * from './src/domain/character/generated-outfits';`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm' });
const api = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

// The list from a real roster: one person merged again and again.
const costume = (name, note) => ({ name, note, attire: name, accessories: '' });
const messy = [
  costume('default', '래그 · 기본 외형·의상'),
  costume('hostage', 'tied up hostage with ropes and red bandana gag'),
  costume('bomb_hostage', 'transparent dome helmet with large ticking time bomb backpack'),
  costume('Lag_default', 'Lag · 기본 외형·의상'),
  ...Array.from({ length: 8 }, (_, i) => costume(`Lag_default_${i + 2}`, 'Lag · 기본 외형·의상')),
  costume('래그_default', '래그 · 기본 외형·의상'),
  costume('래그_hostage', '래그 · tied up hostage with ropes and red bandana gag'),
  costume('래그_bomb_hostage', '래그 · transparent dome helmet with large ticking time bomb backpack'),
  costume('붉은래그_default', '붉은래그 · 기본 외형·의상'),
];

test('a manual save keeps legacy descriptions, active positions, numeric references and blank notes',()=>{
  const costumes=[...messy,costume('extra',''),{...costume('borrowed',''),attire:'[13], scarf'}];
  const names=costumes.map(c=>c.name);
  for (const active_costume of [0,8,13,17]) {
    const row={id:'lag',name:'래그',costumes,active_costume};
    const {saved}=api.prepareCharacterUpsert('a',{id:'lag',name:'래그',age:'25'},[row],42);
    assert.deepEqual(saved.costumes.map(c=>c.name),names);
    assert.equal(saved.active_costume,active_costume);
    assert.equal(saved.costumes.at(-1).attire,'[13], scarf');
  }
});

test('a repeated form is reused by actual looks and a different look keeps its own name',()=>{
  const live={name:'래그',costumes:messy.slice(0,4)};
  const variants=[{name:'default',note:'',attire:'red dress',accessories:''}];
  const incoming=api.namesakeOutfits({name:'Lag',attire:'red dress'},variants);
  const choices=[];
  const costumes=api.appendGeneratedCostumes(live,incoming,choices,'Lag');
  assert.equal(costumes.length,5);
  assert.equal(costumes[4].name,'Lag_default_2');
  assert.equal(api.appendGeneratedCostumes({...live,costumes},incoming,choices,'Lag'),null);
  assert.equal(choices[1].to,'Lag_default_2');
});
