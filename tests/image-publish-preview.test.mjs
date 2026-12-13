import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// Execute the real delivery module; control only the codec and storage I/O so
// races can be held open without a paid generation or a live Risu database.
const bundle = await build({ entryPoints: ['src/storage/image-urls.ts'], bundle: true, write: false, format: 'esm',
  plugins: [{ name: 'publication-io', setup(b) {
    b.onResolve({ filter: /\/stores$/ }, () => ({ path: 'stores', namespace: 'probe' }));
    b.onResolve({ filter: /\/encode-generation$/ }, () => ({ path: 'codec', namespace: 'probe' }));
    // 저장하는 곳 › 채팅 그림: the answer alone, without Risu or plugin storage behind it.
    b.onResolve({ filter: /\/shot-inlay$/ }, () => ({ path: 'place', namespace: 'probe' }));
    b.onLoad({ filter: /.*/, namespace: 'probe' }, ({ path }) => ({ contents: path === 'place' ? `
      const state=globalThis.__imagePublishProbe;
      export const pictureStoreIsInlay=async()=>state.inlay===true;
    ` : path === 'codec' ? `
      const state=globalThis.__imagePublishProbe;
      export async function encodeGenerationWebp(bytes,options){state.encodes++;state.events.push('encode');state.options=options;await state.encodeGate;return state.fallback?bytes:state.webp;}
    ` : `
      const state=globalThis.__imagePublishProbe,cache=new Map();
      export const dropBlobUrl=id=>cache.delete(id),getBlobUrl=id=>cache.get(id),setBlobUrl=(id,url)=>cache.set(id,url);
      export const pinBlobUrls=()=>{},retainBlobUrls=()=>{};
      export async function idbGet(){state.reads++;return state.saved.at(-1);}
      export async function idbPut(store,row){state.events.push('store');state.saved.push(row);state.onStore?.();await state.storeGate;if(state.storeError)throw Error('store failed');return row.id;}
    ` }));
  } }],
});
let sequence = 0;
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
async function fixture(extra = {}) {
  const state = { reads: 0, encodes: 0, saved: [], events: [], webp: Uint8Array.from([82,73,70,70,16,0,0,0,87,69,66,80,86,80,56,32,4,0,0,0,0,0,0,0]).buffer, ...extra };
  globalThis.__imagePublishProbe = state;
  const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64') + '#' + sequence++);
  delete globalThis.__imagePublishProbe;
  return { api, state };
}
const png = Uint8Array.from([137,80,78,71,13,10,26,10,...new Array(1000).fill(0)]).buffer;

test('preview and saved asset share the one WebP encode and cached data URL', async () => {
  const { api, state } = await fixture();
  let preview;
  const recipe = { prompt: 'retained recipe' };
  const result = await api.publishImage('one', png, {}, { recipe, onPreview: async url => { preview = url; } });
  assert.match(preview, /^data:image\/webp;base64,/);
  assert.equal(result, preview);
  assert.deepEqual(Buffer.from(preview.split(',')[1], 'base64'), Buffer.from(state.saved[0].png));
  assert.equal(state.saved[0].png, state.webp);
  assert.equal(state.encodes, 1);
  assert.equal(state.options.recipe, recipe);
  assert.equal(await api.ensureBlobUrl('one'), preview);
  assert.equal(state.reads, 0);
  assert.equal(api.imageUrlStats().encodes, 1);
});

test('slow painting never blocks storage, and a slow owner/store lookup never blocks preview', async () => {
  const paintGate = deferred(), entered = deferred();
  const { api, state } = await fixture();
  const work = api.publishImage('slow-paint', png, {}, { onPreview: async () => { entered.resolve(); await paintGate.promise; } });
  await entered.promise;
  assert.equal(state.saved.length, 1, 'storage started while the painter is still blocked');
  paintGate.resolve();await work;

  const storeGate = deferred(), previewed = deferred();
  const other = await fixture({ storeGate: storeGate.promise });
  const saving = other.api.publishImage('slow-store', png, {}, { onPreview: async () => previewed.resolve() });
  await previewed.promise;
  assert.equal(other.state.saved.length, 1);
  storeGate.resolve();await saving;
});

test('viewer requests join publication encoding; conversion precedes all preview delivery', async () => {
  const encodeGate = deferred(), storing = deferred();
  const { api, state } = await fixture({ encodeGate: encodeGate.promise, onStore: storing.resolve });
  let previews = 0;
  const work = api.publishImage('join', png, {}, { onPreview: async () => { previews++; } });
  await Promise.resolve();
  assert.equal(previews, 0);
  assert.equal(state.saved.length, 0);
  encodeGate.resolve();await storing.promise;
  const joined = api.ensureBlobUrl('join');
  assert.equal(await joined, await work);
  assert.equal(state.reads, 0);
  assert.equal(api.imageUrlStats().encodes, 1);
});

test('PNG fallback still previews and saves; paint failures do not discard the saved image', async () => {
  const { api, state } = await fixture({ fallback: true });
  const url = await api.publishImage('fallback', png, {}, { onPreview: async () => { throw Error('host paint unavailable'); } });
  assert.match(url, /^data:image\/png;base64,/);
  assert.equal(state.saved[0].png, png);
  const failed = await fixture({ storeError: true });
  await assert.rejects(failed.api.publishImage('bad', png, {}, { onPreview: async () => {} }), /store failed/);
});

test('원본으로 저장: the PNG is stored and previewed as delivered, with no encode at all', async () => {
  const { api, state } = await fixture();
  let preview;
  const result = await api.publishImage('raw', png, {}, { original: true, recipe: { prompt: 'unused' }, onPreview: async url => { preview = url; } });
  assert.equal(state.encodes, 0, 'no decode, WebP or metadata step runs');
  assert.equal(state.saved[0].png, png, 'the delivered bytes themselves are stored');
  assert.equal(state.saved[0].mime, 'image/png');
  assert.match(preview, /^data:image\/png;base64,/);
  assert.deepEqual(Buffer.from(preview.split(',')[1], 'base64'), Buffer.from(png), 'the preview is that same PNG');
  assert.equal(result, preview);
});

test('박제는 PNG 원본: the PNG is stored as delivered, and only the preview is a WebP at the quality setting', async () => {
  const { api, state } = await fixture();
  let preview;
  const result = await api.publishImage('bake', png, {}, { original: true, webpPreview: true, qualityPercent: 50, recipe: { prompt: 'unused' }, onPreview: async url => { preview = url; } });
  assert.equal(state.saved[0].png, png, 'the PNG itself is stored and baked');
  assert.equal(state.saved[0].mime, 'image/png');
  assert.equal(state.encodes, 1, 'one encode, for the preview');
  assert.equal(state.options.qualityPercent, 50);
  assert.equal(state.options.withoutData, true, 'a preview is never stored, so it carries no data');
  assert.match(preview, /^data:image\/webp;base64,/);
  assert.deepEqual(Buffer.from(preview.split(',')[1], 'base64'), Buffer.from(state.webp));
  assert.equal(result, preview);
  assert.equal(await api.ensureBlobUrl('bake'), preview, 'this session keeps showing the light preview');
  assert.equal(state.reads, 0);
});

test('박제는 PNG 원본 without a painter still hands back the WebP; a failed encode previews the PNG', async () => {
  const { api, state } = await fixture();
  const url = await api.publishImage('warm', png, {}, { original: true, webpPreview: true });
  assert.match(url, /^data:image\/webp;base64,/);
  assert.equal(state.saved[0].png, png);
  const failed = await fixture({ fallback: true });
  const raw = await failed.api.publishImage('raw', png, {}, { original: true, webpPreview: true, onPreview: async () => {} });
  assert.match(raw, /^data:image\/png;base64,/);
  assert.equal(failed.state.saved[0].png, png);
});

test('인레이 저장소: Risu is handed the picture as delivered, whatever 저장 형식 says, and the preview is a light WebP', async () => {
  const { api, state } = await fixture({ inlay: true });
  let preview;
  const result = await api.publishImage('to-inlay', png, {}, { qualityPercent: 90, recipe: { prompt: 'p' }, onPreview: async url => { preview = url; } });
  assert.equal(state.saved[0].png, png, 'not encoded here first: Risu encodes it once');
  assert.equal(state.saved[0].mime, 'image/png');
  assert.equal(state.encodes, 1, 'only the preview is encoded');
  assert.equal(state.options.withoutData, true);
  assert.match(preview, /^data:image\/webp;base64,/);
  assert.equal(result, preview);

  // Chosen back (or a Risu without inlays): a WebP is what is stored, as before.
  const file = await fixture({ inlay: false });
  await file.api.publishImage('to-file', png, {}, { qualityPercent: 90 });
  assert.equal(file.state.saved[0].png, file.state.webp);
  assert.equal(file.state.saved[0].mime, 'image/webp');
});
