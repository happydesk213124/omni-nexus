import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// NAI Precise Reference on V5 (2026-11-24): the three types V4.5 has, an Outfit type, "Prefer same outfit" for the two
// character types, Strength to 5, no Fidelity, and a picture cut to about a megapixel instead of padded.
const bundle = await build({ stdin: { contents: `
  export * from './src/domain/nai/reference';
  export { buildBaseParameters, supportsDirectorReference, supportsVibeTransfer } from './src/providers/nai/payload';
  export { effectiveCharacterReferenceMode } from './src/domain/nai/routing';
  export { migrateSettings } from './src/config/schema';
`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

const V5 = 'nai-diffusion-5-full', V45 = 'nai-diffusion-4-5-full';
const image = new Uint8Array([1, 2, 3]);
const request = (model, refs, extra = {}) => ({ prompt: 'a', negative_prompt: '', width: 832, height: 1216, seed: 1, steps: 28, cfg_scale: 5, cfg_rescale: 0, sampler: 'k_euler',
  scheduler: 'karras', model, characters: [], character_refs: refs, ...extra });
const captions = params => params.director_reference_descriptions.map(row => row.caption.base_caption);

test('the kinds a reference may be, and what an unknown one becomes', () => {
  assert.deepEqual([...api.REFERENCE_TYPES], ['character', 'character_mainoutfit', 'character&style', 'character&style_anyoutfit', 'style', 'costume']);
  for (const kind of api.REFERENCE_TYPES) assert.equal(api.normalizeReferenceType(kind), kind);
  assert.equal(api.normalizeReferenceType('Outfit'), 'costume');
  assert.equal(api.normalizeReferenceType('Character & Style'), 'character&style');
  for (const value of ['', null, undefined, 'vibe', 'toString', 7]) assert.equal(api.normalizeReferenceType(value), 'character&style');
  assert.equal(api.normalizeReferenceType('nonsense', 'style'), 'style');
});

test('each model is sent the kinds it knows: V5 all six, V4.5 its three', () => {
  for (const kind of api.REFERENCE_TYPES) assert.equal(api.referenceCaption(V5, kind), kind, 'V5 ' + kind);
  assert.equal(api.referenceCaption('nai-diffusion-5-curated', 'costume'), 'costume');
  assert.equal(api.referenceCaption(V45, 'character'), 'character');
  assert.equal(api.referenceCaption(V45, 'style'), 'style');
  assert.equal(api.referenceCaption(V45, 'character&style'), 'character&style');
  assert.equal(api.referenceCaption(V45, 'character_mainoutfit'), 'character', 'the outfit choice is V5 only');
  assert.equal(api.referenceCaption(V45, 'character&style_anyoutfit'), 'character&style');
  assert.equal(api.referenceCaption(V45, 'costume'), null, 'no Outfit type on V4.5');
  assert.equal(api.referenceStrengthMax(V5), 5); assert.equal(api.referenceStrengthMax(V45), 1);
  assert.equal(api.modelTakesReferences(V5), true); assert.equal(api.modelTakesReferences('nai-diffusion-4-full'), false);
});

test('a V5 request carries its references: caption by kind, Strength to 5, no Fidelity', () => {
  const refs = [{ image, type: 'costume', strength: 3.5, fidelity: 0.4 }, { image, type: 'character_mainoutfit', strength: 9, fidelity: 1 }, { image, type: 'style', strength: -2, fidelity: 0 }];
  const params = api.buildBaseParameters(request(V5, refs));
  assert.deepEqual(captions(params), ['costume', 'character_mainoutfit', 'style']);
  assert.deepEqual(params.director_reference_strength_values, [3.5, 5, 0]);
  assert.deepEqual(params.director_reference_secondary_strength_values, [0, 0, 0], 'V5 has no Fidelity');
  assert.deepEqual(params.director_reference_information_extracted, [1, 1, 1]);
  assert.equal(params.director_reference_images.length, 3);
  for (const row of params.director_reference_descriptions) { assert.deepEqual(row.caption.char_captions, []); assert.equal(row.legacy_uc, false); }
  // Vibe transfer is not on V5, with or without a reference.
  const vibes = [{ encoded: 'x', strength: 0.6, information_extracted: 1 }];
  assert.equal('reference_image_multiple' in api.buildBaseParameters(request(V5, [], { vibes })), false);
  assert.equal('reference_image_multiple' in api.buildBaseParameters(request(V5, refs, { vibes })), false);
  assert.equal('director_reference_images' in api.buildBaseParameters(request(V5, [])), false);
});

test('a V4.5 request is as it was: its three kinds, Strength to 1, Fidelity kept; an Outfit reference is left out', () => {
  const refs = [{ image, type: 'character&style', strength: 0.6, fidelity: 0.75 }, { image, type: 'costume', strength: 2, fidelity: 1 }, { image, type: 'character&style_anyoutfit', strength: 3, fidelity: 1 }];
  const params = api.buildBaseParameters(request(V45, refs));
  assert.deepEqual(captions(params), ['character&style', 'character&style']);
  assert.deepEqual(params.director_reference_strength_values, [0.6, 1]);
  assert.deepEqual(params.director_reference_secondary_strength_values, [0.25, 0]);
  assert.equal(params.director_reference_images.length, 2);
  // Only an Outfit reference: nothing of a reference goes, and a vibe is kept.
  const only = api.buildBaseParameters(request(V45, [{ image, type: 'costume', strength: 1, fidelity: 1 }], { vibes: [{ encoded: 'x', strength: 0.6, information_extracted: 1 }] }));
  assert.equal('director_reference_images' in only, false);
  assert.deepEqual(only.reference_image_multiple, ['x']);
  // V4 never took one.
  assert.equal('director_reference_images' in api.buildBaseParameters(request('nai-diffusion-4-full', refs)), false);
});

test('a V5 reference is cut to about a megapixel at its own shape, sides in 64s', () => {
  assert.deepEqual(api.referenceBucket(1024, 1024), { w: 1024, h: 1024 });
  assert.deepEqual(api.referenceBucket(400, 400), { w: 1024, h: 1024 });
  for (const [w, h] of [[832, 1216], [1216, 832], [400, 600], [1920, 1080], [300, 1200], [3000, 500], [1, 1], [0, 0], [NaN, 5]]) {
    const bucket = api.referenceBucket(w, h);
    assert.equal(bucket.w % 64, 0); assert.equal(bucket.h % 64, 0);
    assert.ok(bucket.w >= 256 && bucket.w <= 4096 && bucket.h >= 256 && bucket.h <= 4096, `${w}x${h} → ${bucket.w}x${bucket.h}`);
    assert.ok(bucket.w * bucket.h <= 1024 * 1024 && bucket.w * bucket.h >= 1024 * 1024 * 0.85, `${bucket.w}x${bucket.h} is about a megapixel`);
  }
  const tall = api.referenceBucket(832, 1216), wide = api.referenceBucket(1216, 832);
  assert.ok(tall.h > tall.w); assert.deepEqual(wide, { w: tall.h, h: tall.w });
  assert.ok(Math.abs(tall.w / tall.h - 832 / 1216) < 0.05, 'the nearest shape');
});

test('the settings take the new kinds and a Strength to 5; what was saved before stays', () => {
  const card = extra => api.migrateSettings({ card: extra }).card;
  assert.equal(card({}).char_ref_image_type, 'character&style');
  assert.equal(card({}).char_ref_strength, 0.6);
  for (const kind of api.REFERENCE_TYPES) assert.equal(card({ char_ref_image_type: kind }).char_ref_image_type, kind);
  assert.equal(card({ char_ref_image_type: 'outfit' }).char_ref_image_type, 'costume');
  assert.equal(card({ char_ref_image_type: 'bogus' }).char_ref_image_type, 'character&style');
  assert.equal(card({ char_ref_strength: 3 }).char_ref_strength, 3);
  assert.equal(card({ char_ref_strength: 9 }).char_ref_strength, 5);
  assert.equal(card({ char_ref_strength: 0 }).char_ref_strength, 0.01);
  assert.equal(card({ char_ref_strength: 'x' }).char_ref_strength, 0.6);
  assert.equal(card({ char_ref_fidelity: 3 }).char_ref_fidelity, 1);
});

test('the three switches (person, clothes, style) are the types: every mix but none, and the stored type reads back as its switches', () => {
  const type = (character, outfit, style) => api.referenceTypeOf({ character, outfit, style });
  assert.equal(type(true, false, false), 'character');
  assert.equal(type(true, true, false), 'character_mainoutfit');
  assert.equal(type(true, false, true), 'character&style_anyoutfit');
  assert.equal(type(true, true, true), 'character&style');
  assert.equal(type(false, false, true), 'style');
  assert.equal(type(false, true, false), 'costume');
  assert.equal(type(false, true, true), 'style+costume');
  assert.equal(type(false, false, false), null, 'none on is not a type');
  for (const kind of [...api.REFERENCE_TYPES, 'style+costume']) assert.equal(api.referenceTypeOf(api.referenceParts(kind)), kind, kind);
  assert.deepEqual(api.referenceParts('bogus'), { character: true, outfit: true, style: true }, 'the default is all three');
  assert.equal(api.migrateSettings({ card: { char_ref_image_type: 'style+costume' } }).card.char_ref_image_type, 'style+costume');
});

test('clothes and style without the person go as the same picture twice on V5, and as Style alone on V4.5', () => {
  const refs = [{ image, type: 'style+costume', strength: 2, fidelity: 1 }, { image, type: 'character', strength: 1, fidelity: 1 }];
  const v5 = api.buildBaseParameters(request(V5, refs));
  assert.deepEqual(captions(v5), ['style', 'costume', 'character']);
  assert.deepEqual(v5.director_reference_strength_values, [2, 2, 1]);
  assert.equal(v5.director_reference_images.length, 3);
  assert.equal(v5.director_reference_images[0], v5.director_reference_images[1]);
  assert.deepEqual(captions(api.buildBaseParameters(request(V45, refs))), ['style', 'character']);
});
