import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { runInNewContext } from 'node:vm';

const built = await build({ stdin: { contents: `
  export { buildGenerationForShot, buildComicGenerationForShot } from './src/services/generation.ts';
  export { getConfig, setConfig } from './src/services/context.ts';
  export { normalizeLocationWeight, weightLocationTags } from './src/domain/prompt/location-weight.ts';
`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'iife', globalName: 'Subject' });
const ctx = { console, TextEncoder, TextDecoder, URL, setTimeout, clearTimeout,
  risuai: { pluginStorage: { getItem: async () => null, setItem: async () => {} } } };
runInNewContext(built.outputFiles[0].text, ctx);
const api = ctx.Subject;

test('location weight keeps neutral/empty tags and wraps decimal/zero weights without nesting', () => {
  for (const value of [undefined, null, '', 'invalid', Infinity]) assert.equal(api.normalizeLocationWeight(value), 1);
  assert.equal(api.normalizeLocationWeight(-1), 0);
  assert.equal(api.normalizeLocationWeight(8), 5);
  assert.equal(api.weightLocationTags('', 0.5), '');
  assert.equal(api.weightLocationTags('indoor, hotel, bed', 1), 'indoor, hotel, bed');
  assert.equal(api.weightLocationTags('indoor, 2::hotel::, {bed}', 0.5), '0.5::indoor, hotel, bed::');
  assert.equal(api.weightLocationTags('indoor, hotel, bed', 0), '0::indoor, hotel, bed::');
});

test('illustration and comic generation weight only the place while retaining location metadata', async () => {
  const initial = api.getConfig();
  try {
    for (const weight of [1, 0.5, 2, 0]) {
      api.setConfig({ ...initial, card: { ...initial.card, location_tag_weight: weight } });
      for (const comic of [false, true]) {
        const shot = { kind: comic ? 'comic' : 'illustration', location: 'indoor, hotel, bed',
          natural: 'Quiet room.', characters: [],
          ...(comic ? { comic_page: { koma: 2, layout: 'cut 1 is scene. window' } } : {}) };
        const buildPlan = comic ? api.buildComicGenerationForShot : api.buildGenerationForShot;
        const plan = await buildPlan({ shot, roster: [] });
        const expected = weight === 1 ? shot.location : `${weight}::${shot.location}::`;
        assert.ok(plan.main.includes(expected), `${comic ? 'comic' : 'illustration'} place weight ${weight}`);
        assert.equal(shot.location, 'indoor, hotel, bed');
        if (comic) assert.ok(plan.main.includes('2koma'));
      }
    }
  } finally { api.setConfig(initial); }
});

test('location and place share one weight across fresh shots, old setups and comic panels', async () => {
  const initial = api.getConfig();
  try {
    for (const weight of [0.6, 1, 0]) {
      api.setConfig({ ...initial, card: { ...initial.card, location_tag_weight: weight } });
      const shot = { location: 'hotel bedroom, white sheets, indoor', place: 'HOTEL BEDROOM, white sheets, warm light, indoor',
        camera: 'low angle', characters: [] };
      const comic = { ...shot, kind: 'comic', comic_page: { koma: 2, location: shot.location, cuts: [
        { cut_kind: 'normal', base: 'hotel bedroom, white sheets, low angle, window', characters: [] },
        { cut_kind: 'normal', base: 'warm light, side view, window', characters: [] },
      ] } };
      const before = JSON.stringify([shot, comic]);
      const merged = 'hotel bedroom, white sheets, indoor, warm light';
      const expected = weight === 1 ? merged : weight + '::' + merged + '::';
      const page = await api.buildComicGenerationForShot({shot: comic, roster: []});
      for (const plan of [page, await api.buildGenerationForShot({shot, roster: []}),
        await api.buildGenerationForShot({shot, roster: [], lockedSetup: 'low angle, ' + shot.place})]) {
        assert.ok(plan.main.includes(expected),plan.main);
        assert.doesNotMatch(plan.main.replace(expected,''),/hotel bedroom|white sheets|warm light|\bindoor\b/i);
        assert.match(plan.main,/low angle/);
      }
      assert.match(page.main,/cut 1 is scene.*window.*cut 2 is scene.*side view.*window/i);
      assert.equal(JSON.stringify([shot, comic]), before);
    }
  } finally { api.setConfig(initial); }
});

test('place alone gets the location weight and existing emphasis cannot duplicate the group', async () => {
  const initial=api.getConfig();
  try {
    api.setConfig({...initial,card:{...initial.card,location_tag_weight:0.6}});
    for (const build of [api.buildGenerationForShot,api.buildComicGenerationForShot]) {
      for (const location of ['', '2::hotel, bed::']) {
        const plan=await build({shot:{location,place:'hotel, bed, {bed}, window',characters:[]},roster:[]});
        assert.ok(plan.main.includes('0.6::hotel, bed, window::'),plan.main);
        assert.doesNotMatch(plan.main.replace('0.6::hotel, bed, window::',''),/\bhotel\b|\bbed\b|\bwindow\b/);
      }
    }
  } finally { api.setConfig(initial); }
});
