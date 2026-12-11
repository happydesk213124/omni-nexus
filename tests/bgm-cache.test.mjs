import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const built = await build({ stdin: { contents: `export {bgmDeviceCache} from './src/storage/bgm-cache';export {audioOf,prefetchAudio,downloadAudio,forgetAudio} from './src/services/sound-clips';export {loadSoundData} from './src/storage/sound-store';`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', loader: { '.txt': 'text' } });
const api = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));
const mp3 = n => { const b = new Uint8Array(n); b.set([0x49, 0x44, 0x33, 3]); return b; };

test('BGM is kept on this device: a refresh plays it without fetching; oldest go past the limit; nothing ever lists the store', async () => {
  const local = new Map(), fetched = []; let listed = 0;
  globalThis.risuai = {
    pluginStorage: { getItem: async () => null, setItem: async () => {} },
    getLocalPluginStorage: async () => ({ getItem: async k => local.get(k) ?? null, setItem: async (k, v) => { local.set(k, structuredClone(v)); }, removeItem: async k => { local.delete(k); }, keys: async () => { listed++; return [...local.keys()]; } }),
    nativeFetch: async url => { fetched.push(url); return { ok: true, status: 200, data: mp3(1000) }; },
  };
  try {
    await api.loadSoundData();
    const track = n => ({ key: 'k' + n, kind: 'bgm', name: 'T' + n, tags: [], folder: '', source: 'url', url: `https://snd.test/${n}.mp3` });
    await api.bgmDeviceCache.configure(1);
    assert.equal(await api.prefetchAudio(track(1)), true, 'fetched ahead');
    assert.equal(await api.prefetchAudio(track(1)), false, 'kept: not fetched twice');
    assert.deepEqual(fetched, ['https://snd.test/1.mp3']);
    assert.ok([...local.keys()].some(k => k.startsWith('omnisound.bgm.') && k !== 'omnisound.bgm.index'), 'the bytes are in the device store');
    // A refresh: memory is empty, the device still has it.
    const played = await api.audioOf(track(1));
    assert.equal(played.bytes.byteLength, 1000);assert.equal(fetched.length, 1, 'played from the device, not fetched again');
    // Heard once, kept for next time.
    await api.audioOf(track(2)); await new Promise(r => setTimeout(r, 30));
    assert.equal(await api.bgmDeviceCache.has('https://snd.test/2.mp3'), true);
    // Past the limit the least recently played go first.
    await api.bgmDeviceCache.configure(1000 * 4 / 3 * 2.5 / 1048576);
    await api.prefetchAudio(track(3));
    assert.equal(await api.bgmDeviceCache.has('https://snd.test/1.mp3'), false, 'the oldest went');
    assert.equal(await api.bgmDeviceCache.has('https://snd.test/3.mp3'), true);
    // 0 keeps nothing.
    await api.bgmDeviceCache.configure(0);
    assert.equal(api.bgmDeviceCache.count, 0);assert.equal(await api.prefetchAudio(track(4)), true);assert.equal(api.bgmDeviceCache.count, 0, 'limit 0: fetched but not kept');
    await api.bgmDeviceCache.configure(1); await api.prefetchAudio(track(5));
    await api.bgmDeviceCache.clear();
    assert.equal(api.bgmDeviceCache.count, 0);assert.equal([...local.keys()].filter(k => k.startsWith('omnisound.bgm.') && k !== 'omnisound.bgm.index').length, 0, 'cleared through the index');
    assert.equal(listed, 0, 'the whole store is never listed (that walk reads every value)');
  } finally { delete globalThis.risuai; }
});

test('a song is megabytes: asked for twice at once it is fetched once, and it is written to the device once, after the reply being written has ended', async () => {
  // The device store is one per plugin and remembers its host: this test has a plugin of its own.
  const api = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text + '\n// a second plugin').toString('base64'));
  const local = new Map(), fetched = [], written = []; let live = true;
  globalThis.__OMNI_REPLY_STREAMING__ = () => live;
  globalThis.risuai = {
    pluginStorage: { getItem: async () => null, setItem: async () => {} },
    getLocalPluginStorage: async () => ({ getItem: async k => local.get(k) ?? null, setItem: async (k, v) => { if (k !== 'omnisound.bgm.index') written.push(k); local.set(k, structuredClone(v)); }, removeItem: async k => { local.delete(k); } }),
    nativeFetch: async url => { fetched.push(url); await new Promise(r => setTimeout(r, 20)); return { ok: true, status: 200, data: mp3(1000) }; },
  };
  try {
    await api.loadSoundData();
    await api.bgmDeviceCache.configure(1);
    const track = n => ({ key: 'k' + n, kind: 'bgm', name: 'T' + n, tags: [], folder: '', source: 'url', url: `https://snd.test/${n}.mp3` });
    const twice = await Promise.all([api.downloadAudio('https://snd.test/20.mp3'), api.downloadAudio('https://snd.test/20.mp3')]);
    assert.equal(fetched.length, 1, 'one link, asked for twice at once: fetched once');
    assert.equal(twice[0].bytes, twice[1].bytes);
    // A reply's end: the song it picked is played, and fetched ahead for the cue now on screen, at the same moment.
    const ahead = api.prefetchAudio(track(21)), played = await api.audioOf(track(21));
    assert.equal(played.bytes.byteLength, 1000);
    await new Promise(r => setTimeout(r, 80));
    assert.deepEqual(fetched.slice(1), ['https://snd.test/21.mp3'], 'the song came once');
    assert.deepEqual(written, [], 'nothing is written while the reply is being written');
    assert.equal(await api.bgmDeviceCache.has('https://snd.test/21.mp3'), true, 'it counts as kept meanwhile');
    // Memory let go (a long session): it is played from what waits to be written, not fetched again.
    api.forgetAudio('k21');
    assert.equal((await api.audioOf(track(21))).bytes.byteLength, 1000);
    assert.equal(fetched.length, 2, 'not fetched again');
    live = false;
    assert.equal(await ahead, false, 'fetching ahead found it already come');
    for (let i = 0; i < 40 && !written.length; i++) await new Promise(r => setTimeout(r, 100));
    await new Promise(r => setTimeout(r, 100));
    assert.equal(written.length, 1, 'written once, after the reply ended');
    assert.equal(fetched.length, 2);
    assert.equal(local.get(written[0]).base64, Buffer.from(mp3(1000)).toString('base64'), 'the same text as before');
  } finally { delete globalThis.risuai; delete globalThis.__OMNI_REPLY_STREAMING__; }
});
