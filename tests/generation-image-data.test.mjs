import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const built = await build({ stdin: { contents: `export * from './src/domain/nai-meta/generation-data.ts';
export * from './src/domain/nai-meta/encode-generation.ts'; export * from './src/domain/nai-meta/index.ts';`,
  resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const api = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
// A real 1x1 WebP; no alpha-based metadata is needed by the round trip.
const webp = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
const metadata = { version: 1, recipe: { Comment: { prompt: 'scene', uc: 'bad', seed: 123,
  v4_prompt: { caption: { base_caption: 'scene', char_captions: [{ char_caption: 'first' }, { char_caption: 'second' }] } } } },
characters: [{ scope: 'chat-a', id: '2', name: '동일' }, { scope: '__global__', id: '1', name: '동일' }], generatedAt: 1700000000123 };

test('Risu inlay WebP restores the PNG text map from EXIF UserComment after flattening alpha', async () => {
  // Little-endian TIFF with an ExifIFD pointer at 8 and UserComment at 26.
  const text = JSON.stringify(metadata).replace(/[^\x20-\x7e]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
  const comment = Buffer.from('ASCII\0\0\0'+JSON.stringify({omni_nexus:text}),'ascii');
  const head = Buffer.from('49492a0008000000010069870400010000001a00000000000000010086920700000000002c00000000000000','hex');
  head.writeUInt32LE(comment.length,32);
  const chunk = Buffer.alloc(8);
  chunk.write('EXIF');
  chunk.writeUInt32LE(head.length+comment.length,4);
  const image = Buffer.concat([webp,chunk,head,comment,Buffer.alloc(comment.length%2)]);
  image.writeUInt32LE(image.length-8,4);
  assert.deepEqual(api.readGenerationImageData(image),metadata);
  assert.deepEqual(await api.extractNaiMetadata(image),metadata.recipe);
});

test('recipe, ordered scoped associations, timestamp and image chunks survive round trip', async () => {
  const out = api.writeGenerationImageData(webp, metadata);
  assert.deepEqual(api.readGenerationImageData(out), metadata);
  assert.deepEqual(await api.extractNaiMetadata(out), metadata.recipe);
  assert.deepEqual(new Uint8Array(out).slice(12, webp.length), new Uint8Array(webp).slice(12));
  assert.equal(new DataView(out).getUint32(4, true), out.byteLength - 8);
  assert.equal(out.byteLength % 2, 0);
});

test('image associations retain costume and clothing state without a half-mode snapshot', async () => {
  const wardrobe = { ...metadata, characters: [{ ...metadata.characters[0], costume: 'school', wear_state: 'completely' }] };
  for (const bytes of [webp, png]) {
    const out = api.writeGenerationImageData(bytes, wardrobe);
    assert.deepEqual(api.readGenerationImageData(out), wardrobe);
    assert.deepEqual(Object.keys(api.readGenerationImageData(out).characters[0]).sort(), ['costume', 'id', 'name', 'scope', 'wear_state']);
  }
});

test('reattachment replaces one owned chunk; existing WebP wrapper preserves association order', async () => {
  const first = api.writeGenerationImageData(webp, metadata);
  const second = await api.encodeGenerationWebp(first);
  assert.deepEqual(new Uint8Array(second), new Uint8Array(first));
  const changed = api.writeGenerationImageData(second, { ...metadata, generatedAt: 42 });
  assert.equal(api.readGenerationImageData(changed).generatedAt, 42);
  assert.equal(Buffer.from(changed).toString().split('onxD').length - 1, 1);
});

test('preserveImageMetadata hydrates cast from original and supports explicit overrides', async () => {
  const original = api.writeGenerationImageData(webp, metadata);
  const saved = await api.preserveImageMetadata(original, webp);
  assert.deepEqual(api.readGenerationImageData(saved), metadata);
  const cleared = await api.preserveImageMetadata(original, webp, { characters: [], generatedAt: null });
  assert.deepEqual(api.readGenerationImageData(cleared), { ...metadata, characters: [], generatedAt: null });
});

test('corrupt chunk lengths and invalid schema are rejected', () => {
  const corrupt = Buffer.from(webp); corrupt.writeUInt32LE(0xffffffff, 16);
  assert.throws(() => api.readGenerationImageData(corrupt), /Truncated/);
  assert.throws(() => api.writeGenerationImageData(webp, { ...metadata, generatedAt: NaN }), /schema/);
  assert.throws(() => api.writeGenerationImageData(webp, { ...metadata, characters: [{ name: 'missing identity' }] }), /schema/);
  const future = Buffer.from(api.writeGenerationImageData(webp, metadata));
  const offset = future.indexOf('"version":1'); future[offset + 10] = 50;
  assert.throws(() => api.readGenerationImageData(future), /schema/);
});

test('wrapper encodes at 0.9 and attaches metadata after canvas alpha is lost', async () => {
  const prevBitmap = globalThis.createImageBitmap, prevCanvas = globalThis.OffscreenCanvas;
  let quality;
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
  globalThis.OffscreenCanvas = class { getContext() { return { drawImage() {} }; }
    async convertToBlob(opts) { quality = opts.quality; return new Blob([webp], { type: 'image/webp' }); } };
  try {
    const source = png;
    const out = await api.encodeGenerationWebp(source, metadata);
    assert.equal(quality, 0.9);
    assert.deepEqual(api.readGenerationImageData(out), metadata);
    for (const value of [1, 73, 100]) {
      const adjusted = await api.encodeGenerationWebp(source, { ...metadata, qualityPercent:value });
      assert.equal(quality, value / 100);
      assert.deepEqual(api.readGenerationImageData(adjusted), metadata);
    }
  } finally { globalThis.createImageBitmap = prevBitmap; globalThis.OffscreenCanvas = prevCanvas; }
});


test('WebP 메타데이터 쓰기 off: the same WebP at the same quality, with no Omni data in it', async () => {
  const prevBitmap = globalThis.createImageBitmap, prevCanvas = globalThis.OffscreenCanvas;
  let quality;
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
  globalThis.OffscreenCanvas = class { getContext() { return { drawImage() {} }; }
    async convertToBlob(opts) { quality = opts.quality; return new Blob([webp], { type: 'image/webp' }); } };
  try {
    const out = await api.encodeGenerationWebp(png, { ...metadata, qualityPercent: 73, withoutData: true });
    assert.equal(quality, 0.73);
    assert.deepEqual(Buffer.from(out), webp, 'exactly the encoder\'s WebP');
    assert.equal(api.readGenerationImageData(out), null);
  } finally { globalThis.createImageBitmap = prevBitmap; globalThis.OffscreenCanvas = prevCanvas; }
  // No encoder at all: the delivered file is kept as it came, not wrapped.
  globalThis.createImageBitmap = undefined;
  try { assert.deepEqual(Buffer.from(await api.encodeGenerationWebp(png, { ...metadata, withoutData: true })), png); }
  finally { globalThis.createImageBitmap = prevBitmap; }
});

for (const mode of ["blob", "empty", "wrong-format", "throw", "missing", "both-fail"]) {
  test("DOM WebP encoding releases pixels and preserves metadata: " + mode, async () => {
    const previous = { document: globalThis.document, bitmap: globalThis.createImageBitmap, canvas: globalThis.OffscreenCanvas };
    let closed = 0, blobCalls = 0, dataCalls = 0;
    const canvas = { width: 0, height: 0,
      getContext() { return { drawImage() { assert.equal(closed, 0); } }; },
      toBlob(callback, type, quality) {
        blobCalls++; assert.equal(closed, 1); assert.equal(type, "image/webp"); assert.equal(quality, 0.9);
        if (mode === "throw" || mode === "both-fail") throw Error("host refused Blob");
        callback(mode === "empty" ? null : new Blob([mode === "wrong-format" ? png : webp], { type: "image/webp" }));
      },
      toDataURL(type, quality) {
        dataCalls++; assert.equal(closed, 1); assert.equal(type, "image/webp"); assert.equal(quality, 0.9);
        if (mode === "blob" || mode === "both-fail") throw Error("unexpected Base64");
        return "data:image/webp;base64," + webp.toString("base64");
      }
    };
    if (mode === "missing") delete canvas.toBlob;
    globalThis.OffscreenCanvas = undefined;
    globalThis.createImageBitmap = async () => ({ width: 1024, height: 1536, close() { closed++; } });
    globalThis.document = { createElement() { return canvas; } };
    try {
      const result = await api.encodeGenerationWebp(png, metadata);
      assert.deepEqual(api.readGenerationImageData(result), metadata);
      assert.equal(Buffer.from(result).subarray(0, 4).toString(), mode === "both-fail" ? png.subarray(0, 4).toString() : "RIFF");
      assert.equal(blobCalls, mode === "missing" ? 0 : 1);
      assert.equal(dataCalls, mode === "blob" ? 0 : 1);
      assert.equal(closed, 1);
      assert.equal(canvas.width, 0); assert.equal(canvas.height, 0);
    } finally {
      globalThis.document = previous.document; globalThis.createImageBitmap = previous.bitmap; globalThis.OffscreenCanvas = previous.canvas;
    }
  });
}

test("Offscreen encoding failure still releases bitmap and canvas", async () => {
  const previous = { bitmap: globalThis.createImageBitmap, canvas: globalThis.OffscreenCanvas };
  let closed = 0, canvas;
  globalThis.createImageBitmap = async () => ({ width: 1024, height: 1536, close() { closed++; } });
  globalThis.OffscreenCanvas = class {
    constructor(w, h) { this.width = w; this.height = h; canvas = this; }
    getContext() { return { drawImage() {} }; }
    async convertToBlob() { assert.equal(closed, 1); throw Error("encode rejected"); }
  };
  try {
    assert.deepEqual(api.readGenerationImageData(await api.encodeGenerationWebp(png, metadata)), metadata);
    assert.equal(closed, 1); assert.equal(canvas.width, 0); assert.equal(canvas.height, 0);
  } finally { globalThis.createImageBitmap = previous.bitmap; globalThis.OffscreenCanvas = previous.canvas; }
});
test('strict replay preserves explicit flags and rejects missing recipe values', () => {
  const request = { prompt: 'scene', negative_prompt: '', width: 832, height: 1216,
    steps: 28, cfg_scale: 5, cfg_rescale: 0, sampler: 'k_euler', scheduler: 'native',
    model: 'nai-diffusion-4-5-full', var_plus: true, use_coords: false,
    characters: [{ prompt: 'first', uc: '', center_x: 0.2, center_y: 0.5 }] };
  const scene = api.requireNaiReplayScene(request);
  const replay = api.t2iRequestFromScene(scene, 42);
  assert.equal(replay.var_plus, true); assert.equal(replay.use_coords, false);
  assert.equal(replay.characters[0].prompt, 'first'); assert.equal(replay.seed, 42);
  for (const key of ['width', 'steps', 'cfg_scale', 'sampler', 'scheduler', 'model', 'negative_prompt']) {
    const incomplete = { ...request }; delete incomplete[key];
    assert.throws(() => api.requireNaiReplayScene(incomplete), /Incomplete NAI recipe/, key);
  }
  const wire = { input: request.prompt, model: request.model, parameters: { ...request, scale: 5, noise_schedule: 'native' } };
  assert.equal(api.requireNaiReplayScene(wire).var_plus, true);
  assert.throws(() => api.requireNaiReplayScene({ workflow: {} }), /Incomplete NAI recipe/);
  const legacy = { ...request }; delete legacy.var_plus; delete legacy.use_coords; delete legacy.cfg_rescale;
  const legacyScene = api.requireNaiReplayScene(legacy);
  assert.equal(legacyScene.var_plus, false); assert.equal(legacyScene.cfg_rescale, 0);
  // NAI's own metadata says variety+ only through skip_cfg_above_sigma.
  const comment = { ...legacy, scale: 5, noise_schedule: 'native', uc: '' };
  assert.equal(api.requireNaiReplayScene({ Comment: { ...comment, skip_cfg_above_sigma: 58 } }).var_plus, true);
  assert.equal(api.requireNaiReplayScene({ Comment: { ...comment, skip_cfg_above_sigma: null } }).var_plus, false);
});

// 원본으로 저장 keeps NAI's PNG, so a reroll reads NAI's own Comment. V5 medium is sent
// (and so recorded) with no negative character slots; that once failed as char_captions[0].
test('strict replay reads a V5 medium PNG whose negative has no character slots', () => {
  const comment = { prompt: 'scene, girl', uc: '', width: 832, height: 1216, steps: 14, scale: 5, cfg_rescale: 0,
    sampler: 'k_euler_ancestral', noise_schedule: 'karras', skip_cfg_above_sigma: null, use_coords: true,
    v4_prompt: { caption: { base_caption: 'scene', char_captions: [{ char_caption: 'girl', centers: [{ x: 0.3, y: 0.5 }] }] }, use_coords: true, use_order: true },
    v4_negative_prompt: { caption: { base_caption: '', char_captions: [] }, legacy_uc: false } };
  const scene = api.requireNaiReplayScene({ Comment: comment, Source: 'NovelAI Diffusion V5 Medium' });
  assert.equal(scene.characters.length, 1);
  assert.equal(scene.characters[0].prompt, 'girl');
  assert.equal(scene.characters[0].uc, '');
  // A slot that is there but broken is still refused: only "none at all" means medium.
  const broken = { ...comment, v4_negative_prompt: { caption: { base_caption: '', char_captions: [{}] }, legacy_uc: false } };
  assert.throws(() => api.requireNaiReplayScene({ Comment: broken, Source: 'NovelAI Diffusion V5 Medium' }), /char_captions\[0\]/);
});

test('PNG fallback preserves associations without canvas and detects corrupted metadata CRC', async () => {
  const prev = globalThis.createImageBitmap;
  globalThis.createImageBitmap = undefined;
  try {
    const out = await api.encodeGenerationWebp(png, metadata);
    assert.deepEqual(api.readGenerationImageData(out), metadata);
    assert.deepEqual(await api.extractNaiMetadata(out), metadata.recipe);
    const buffer = Buffer.from(out);
    const start = buffer.indexOf('onXd') - 4;
    assert.deepEqual(buffer.subarray(0, start), png.subarray(0, png.length - 12));
    assert.deepEqual(buffer.subarray(buffer.length - 12), png.subarray(png.length - 12));
    const again = await api.encodeGenerationWebp(out);
    assert.deepEqual(Buffer.from(again), buffer);
    buffer[start + 8] ^= 1;
    assert.throws(() => api.readGenerationImageData(buffer), /CRC mismatch/);
    globalThis.createImageBitmap = async () => { throw new Error('decode rejected'); };
    assert.deepEqual(api.readGenerationImageData(await api.encodeGenerationWebp(png, metadata)), metadata);
  } finally { globalThis.createImageBitmap = prev; }
});

test('explicit requests cannot copy secret, pixel or workflow fields into metadata', async () => {
  const recipe = { prompt: 'scene', seed: 12, api_key: 'SECRET', image: 'PIXELS', workflow: { nodes: 'WORKFLOW' },
    parameters: { steps: 28, headers: { authorization: 'SECRET' }, reference_image: 'PIXELS' },
    v4_prompt: { caption: { base_caption: 'scene', char_captions: [{ char_caption: 'first', password: 'SECRET' }] } } };
  const out = await api.preserveImageMetadata(png, png, { recipe, characters: metadata.characters });
  const saved = api.readGenerationImageData(out);
  assert.deepEqual(saved.recipe, { prompt: 'scene', seed: 12, parameters: { steps: 28 },
    v4_prompt: { caption: { base_caption: 'scene', char_captions: [{ char_caption: 'first' }] } } });
  assert.doesNotMatch(JSON.stringify(saved), /SECRET|PIXELS|WORKFLOW/);
});

// Files exactly as ComfyUI saved them (SaveImage, SaveAnimatedWEBP) for a request whose extra_pnginfo carried
// omni_nexus: a PNG tEXt chunk named by the key, and in the WebP an EXIF string "omni_nexus:{json}".
const comfyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAznRFWHRwcm9tcHQAeyIxIjogeyJjbGFzc190eXBlIjogIkVtcHR5SW1hZ2UiLCAiaW5wdXRzIjogeyJ3aWR0aCI6IDgsICJoZWlnaHQiOiA4LCAiYmF0Y2hfc2l6ZSI6IDEsICJjb2xvciI6IDB9fSwgIjIiOiB7ImNsYXNzX3R5cGUiOiAiU2F2ZUltYWdlIiwgImlucHV0cyI6IHsiaW1hZ2VzIjogWyIxIiwgMF0sICJmaWxlbmFtZV9wcmVmaXgiOiAicHJvYmUtcG5nIn19fSWoOS8AAADxdEVYdG9tbmlfbmV4dXMAeyJ2ZXJzaW9uIjogMSwgInJlY2lwZSI6IHsicHJvbXB0IjogIlx1YWQ1MFx1YzJlNCwgc3Vuc2V0IiwgIm5lZ2F0aXZlX3Byb21wdCI6ICJsb3dyZXMiLCAic2VlZCI6IDc3LCAid2lkdGgiOiA2NCwgImhlaWdodCI6IDY0fSwgImNoYXJhY3RlcnMiOiBbeyJzY29wZSI6ICJjaGF0LWEiLCAiaWQiOiAiMiIsICJuYW1lIjogIlx1ZDU1OFx1YjliMCJ9XSwgImdlbmVyYXRlZEF0IjogMTcwMDAwMDAwMDEyM30WtOOLAAAADElEQVR4XmNgGB4AAADIAAFUheOTAAAAAElFTkSuQmCC', 'base64');
const comfyWebp = Buffer.from('UklGRnICAABXRUJQVlA4WAoAAAAIAAAABwAABwAAVlA4IBgAAAAwAQCdASoIAAgAAQAcJaQAA3AA/v4G0ABFWElGNAIAAE1NACoAAAAIAAIBDwACAAAA8gAAACYBEAACAAABGwAAARgAAAAAb21uaV9uZXh1czp7InZlcnNpb24iOiAxLCAicmVjaXBlIjogeyJwcm9tcHQiOiAiXHVhZDUwXHVjMmU0LCBzdW5zZXQiLCAibmVnYXRpdmVfcHJvbXB0IjogImxvd3JlcyIsICJzZWVkIjogNzcsICJ3aWR0aCI6IDY0LCAiaGVpZ2h0IjogNjR9LCAiY2hhcmFjdGVycyI6IFt7InNjb3BlIjogImNoYXQtYSIsICJpZCI6ICIyIiwgIm5hbWUiOiAiXHVkNTU4XHViOWIwIn1dLCAiZ2VuZXJhdGVkQXQiOiAxNzAwMDAwMDAwMTIzfQBwcm9tcHQ6eyIxIjogeyJjbGFzc190eXBlIjogIkVtcHR5SW1hZ2UiLCAiaW5wdXRzIjogeyJ3aWR0aCI6IDgsICJoZWlnaHQiOiA4LCAiYmF0Y2hfc2l6ZSI6IDEsICJjb2xvciI6IDB9fSwgIjIiOiB7ImNsYXNzX3R5cGUiOiAiU2F2ZUFuaW1hdGVkV0VCUCIsICJpbnB1dHMiOiB7ImltYWdlcyI6IFsiMSIsIDBdLCAiZmlsZW5hbWVfcHJlZml4IjogInByb2JlLWF3ZWJwIiwgImZwcyI6IDYuMCwgImxvc3NsZXNzIjogZmFsc2UsICJxdWFsaXR5IjogODUsICJtZXRob2QiOiAiZGVmYXVsdCJ9fX0AAA==', 'base64');
const comfyData = { version: 1, recipe: { prompt: '교실, sunset', negative_prompt: 'lowres', seed: 77, width: 64, height: 64 },
  characters: [{ scope: 'chat-a', id: '2', name: '하린' }], generatedAt: 1700000000123 };

test('the data ComfyUI wrote into its own file is read from that file as delivered, PNG and WebP', async () => {
  for (const bytes of [comfyPng, comfyWebp]) {
    assert.deepEqual(api.readGenerationImageData(bytes), comfyData);
    assert.deepEqual(await api.extractNaiMetadata(bytes), comfyData.recipe);
  }
  // Omni's own chunk, once written, is the one read: an edit's new recipe wins over ComfyUI's first one.
  const edited = api.writeGenerationImageData(comfyPng, { ...comfyData, recipe: { prompt: 'edited', seed: 5 } });
  assert.equal(api.readGenerationImageData(edited).recipe.prompt, 'edited');
  // Another program's text under the key that is not this data is no data, never an error.
  const odd = Buffer.from(comfyPng); odd[odd.indexOf('"version": 1') + 11] = 0x39;
  assert.equal(api.readGenerationImageData(odd), null);
  assert.equal(api.readGenerationImageData(png), null);
});
