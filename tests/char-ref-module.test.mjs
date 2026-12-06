import assert from 'node:assert/strict';
import test from 'node:test';

import {
  charRefHashesHere,
  clearAllCharRefModuleAssets,
  getCharRefAssetBytes,
  putCharRefAsset,
  putCharRefAssets,
  refreshCharRefAssetIndex,
  resetCharRefModuleState,
  setKnownCharRefCount,
} from '../.test-build/char-ref-module.mjs';

const webpBytes = Uint8Array.from([
  0x52, 0x49, 0x46, 0x46, 0x20, 0x00, 0x00, 0x00,
  0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
  0x14, 0x00, 0x00, 0x00, 0x2f, 0x00, 0x00, 0x00,
  0x10, 0x07, 0x10, 0x11, 0x11, 0x88, 0x88, 0xfe,
  0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
]);
const secondWebpBytes = Uint8Array.from([...webpBytes.slice(0, -1), 0x01]);

function createHost({ readback = true } = {}) {
  const stored = new Map();
  const host = {
    savedPath: '',
    saveAssetArgumentCounts: [],
    saveAssetCalls: 0,
    setDatabaseCalls: [],
    db: {
      modules: [{
        id: 'inlay-char-ref',
        name: 'Inlay 참고이미지',
        namespace: 'inlay.char_ref',
        hideIcon: true,
        lorebook: [],
        assets: [],
      }],
      enabledModules: [],
    },
    async requestPluginPermission() {},
    async getDatabase() {
      return structuredClone(host.db);
    },
    async setDatabase(next) {
      host.setDatabaseCalls.push(structuredClone(next));
      host.db = structuredClone(next);
    },
    async saveAsset(bytes) {
      host.saveAssetArgumentCounts.push(arguments.length);
      host.saveAssetCalls += 1;
      host.savedPath = `assets/risu-generated-${host.saveAssetCalls}.webp`;
      // RisuNest's native store calls data.subarray, which an ArrayBuffer lacks.
      stored.set(host.savedPath, Uint8Array.from(bytes.subarray(0)));
      return host.savedPath;
    },
    async readImage(path) {
      if (!readback || !stored.has(path)) throw new Error('missing asset');
      return Uint8Array.from(stored.get(path));
    },
  };
  return host;
}

// PocketRisu 1.11 loads module assets lazily. If a read hands back an empty
// list for a module the roster says holds references, committing our one new
// tuple replaces every existing one — the way AssetGod users lost their assets.
test('char ref module keeps the new path but does not commit an unloaded list', async () => {
  const host = createHost();
  globalThis.risuai = host;
  setKnownCharRefCount(() => 4);
  try {
    const saved = await putCharRefAsset(webpBytes);

    assert.ok(saved.path);
    assert.deepEqual(host.setDatabaseCalls, [], 'the empty list must not be written back');
    assert.deepEqual(host.db.modules[0].assets, []);
    // The roster gets a usable hash either way, resolved from memory this session.
    await refreshCharRefAssetIndex();
    const bytes = await getCharRefAssetBytes(saved.hash);
    assert.deepEqual(new Uint8Array(bytes), webpBytes);
  } finally {
    resetCharRefModuleState();
  }
});

test('char ref module refuses to clear a list it could not read', async () => {
  const host = createHost();
  globalThis.risuai = host;
  setKnownCharRefCount(() => 4);
  try {
    assert.equal(await clearAllCharRefModuleAssets(), 0);
    assert.deepEqual(host.setDatabaseCalls, []);
  } finally {
    resetCharRefModuleState();
  }
});

// A character file read in: its pictures go in with one read and one write of the modules, however many there are
// (one at a time read and wrote every module for each picture).
test('several pictures are put in with one write of the module', async () => {
  const host = createHost();
  globalThis.risuai = host;
  const first = await putCharRefAsset(webpBytes);
  let reads = 0;
  const read = host.getDatabase;
  host.getDatabase = async () => { reads += 1; return read(); };
  host.setDatabaseCalls.length = 0;
  const savedBefore = host.saveAssetCalls, steps = [];
  const third = Uint8Array.from([...webpBytes.slice(0, -1), 0x02]);
  const out = await putCharRefAssets([{ bytes: webpBytes, hash: first.hash }, { bytes: secondWebpBytes }, { bytes: third }, { bytes: new Uint8Array(0) }, { bytes: third }], done => steps.push(done));

  assert.equal(host.setDatabaseCalls.length, 1, 'one write for all of them');
  assert.equal(reads, 1, 'and one read');
  assert.equal(host.saveAssetCalls - savedBefore, 2, 'the one already here is not saved again, nor the same bytes twice in one run');
  assert.deepEqual([out[0].hash, out[0].path], [first.hash, first.path]);
  assert.ok(out[3] instanceof Error, 'an empty picture is an Error in its place, and stops none of the others');
  assert.deepEqual([out[4].hash, out[4].path], [out[2].hash, out[2].path]);
  assert.deepEqual(steps, [1, 2, 3, 4, 5], 'told after each');
  assert.equal(host.db.modules[0].assets.length, 3);
  assert.deepEqual([...await charRefHashesHere()].sort(), [out[0].hash, out[1].hash, out[2].hash].sort());
  assert.deepEqual(new Uint8Array(await getCharRefAssetBytes(out[2].hash)), third);
});

test('char ref module records the exact Risu v3 returned path', async () => {
  const host = createHost();
  globalThis.risuai = host;

  const saved = await putCharRefAsset(webpBytes);

  assert.deepEqual(host.saveAssetArgumentCounts, [1]);
  assert.equal(saved.path, host.savedPath);
  assert.deepEqual(host.db.modules[0].assets[0], [
    `inxref_${saved.hash}.webp`,
    host.savedPath,
    `inxref_${saved.hash}.webp`,
  ]);
  assert.deepEqual(new Uint8Array(await getCharRefAssetBytes(saved.hash)), webpBytes);
});

test('char ref module re-enables an existing asset without saving it again', async () => {
  const host = createHost();
  globalThis.risuai = host;
  const first = await putCharRefAsset(webpBytes);
  const saveCalls = host.saveAssetCalls;
  host.db.enabledModules = [];
  host.setDatabaseCalls = [];

  const existing = await putCharRefAsset(webpBytes);

  assert.equal(existing.path, first.path);
  assert.equal(host.saveAssetCalls, saveCalls);
  assert.deepEqual(host.db.enabledModules, ['inlay-char-ref']);
  assert.equal(host.setDatabaseCalls.length, 1);
});

test('char ref module rejects failed readback before publishing metadata', async () => {
  const host = createHost({ readback: false });
  globalThis.risuai = host;

  await assert.rejects(
    () => putCharRefAsset(webpBytes),
    /저장한 참고 이미지를 다시 읽지 못했습니다/,
  );
  assert.equal(host.db.modules[0].assets.length, 0);
});

test('char ref module reload resolves bytes from the database asset tuple', async () => {
  const host = createHost();
  globalThis.risuai = host;
  const saved = await putCharRefAsset(webpBytes);

  const reloaded = await import(`../.test-build/char-ref-module.mjs?reload=${Date.now()}`);
  assert.deepEqual(new Uint8Array(await reloaded.getCharRefAssetBytes(saved.hash)), webpBytes);
});

test('char ref module replaces a stale same-hash tuple after successful re-upload', async () => {
  const host = createHost();
  globalThis.risuai = host;
  const first = await putCharRefAsset(webpBytes);
  const name = `inxref_${first.hash}.webp`;
  host.db.modules[0].assets = [[name, 'assets/dead.webp', name]];

  const replaced = await putCharRefAsset(webpBytes);

  assert.notEqual(replaced.path, 'assets/dead.webp');
  assert.deepEqual(host.db.modules[0].assets, [[name, replaced.path, name]]);
  assert.deepEqual(new Uint8Array(await getCharRefAssetBytes(first.hash)), webpBytes);
});

test('char ref module preserves complete tuple filenames across a second write', async () => {
  const host = createHost();
  globalThis.risuai = host;
  const first = await putCharRefAsset(webpBytes);
  const second = await putCharRefAsset(secondWebpBytes);

  assert.equal(host.db.modules[0].assets.length, 2);
  assert.deepEqual(
    host.db.modules[0].assets.map(([name, , fileName]) => fileName),
    [`inxref_${first.hash}.webp`, `inxref_${second.hash}.webp`],
  );
});

test('char ref module logs bounded diagnostics when module asset read throws', async () => {
  const host = createHost({ readback: false });
  const hash = 'd'.repeat(64);
  const name = `inxref_${hash}.webp`;
  host.db.modules[0].assets = [[name, `assets/${'x'.repeat(900)}.webp`, name]];
  globalThis.risuai = host;
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);
  try {
    assert.equal(await getCharRefAssetBytes(hash), null);
  } finally {
    console.warn = originalWarn;
  }

  const [line, detail] = warnings.find(([text]) => String(text).includes('char_ref.module.read.fail')) || [];
  assert.match(String(line), /missing asset/);
  assert.ok(String(detail?.path || '').length <= 220);
  assert.match(String(detail?.path), /^assets\//);
});
