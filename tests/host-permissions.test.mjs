import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// Risu 권한 (core/host.ts HOST_PERMISSIONS · ui2/perms.ts): all of them asked as the plugin starts, one after another,
// and again from 홈 › Risu 권한, which says what is missing and where to reset it.
const bundle = await build({ stdin: { contents: `
  export * from './src/core/host';
  export { loadPerms, permsBody, permsChip } from './src/ui2/perms';
`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

afterEach(() => { delete globalThis.risuai; });
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

test('every permission the plugin works by is asked once, in order, one at a time', async () => {
  const asked = [];
  let open = 0, most = 0;
  globalThis.risuai = {
    createInlay: async () => 'id',
    requestPluginPermission: async name => { asked.push(name); open++; most = Math.max(most, open); await settle(); open--; return name !== 'inlay'; },
  };
  // The start asks for the data permission at once, and the rest follow it without asking for that one twice.
  void api.askDataPermission();
  const states = await api.askHostPermissions();
  assert.deepEqual(asked, ['db', 'dbWrite', 'mainDom', 'replacer', 'inlay']);
  assert.equal(most, 1, 'never two questions at once');
  assert.deepEqual([...states], [['db', 'yes'], ['dbWrite', 'yes'], ['mainDom', 'yes'], ['replacer', 'yes'], ['inlay', 'no']]);
  assert.equal(api.hostPermissionMissing(), true);
  assert.deepEqual(api.permsChip(), { bad: true });
  assert.equal(api.hostPermissionAsking(), null);
  // 홈 › Risu 권한: the refused one is named, with what is lost and where it is given back.
  const body = api.permsBody();
  assert.match(body, /안 된 권한이 1개 있어요/);
  assert.match(body, /Risu 설정 › 플러그인<\/b>에서 Omni Nexus의 권한을 재설정/);
  assert.match(body, /permrow bad"><span>인레이 저장소<em>[^<]*봇 에셋으로 저장돼요<\/em><\/span><b>✕ 안 됨<\/b>/);
  assert.equal((body.match(/✓ 허용됨/g) || []).length, 4);
});

test('다시 검사 asks them all again and the lines fill in as Risu answers', async () => {
  const answers = { inlay: false };
  let release = () => {}, hold = false;
  globalThis.risuai = {
    createInlay: async () => 'id',
    requestPluginPermission: async name => { if (hold && name === 'replacer') await new Promise(resolve => { release = resolve; }); return answers[name] !== false; },
  };
  await api.askHostPermissions();
  assert.equal(api.hostPermissionMissing(), true);
  // The user reset the permissions in Risu's plugin window and allows it this time; one question stays open a while.
  answers.inlay = true; hold = true;
  let drawn = 0;
  api.loadPerms(() => { drawn++; });
  await settle(); await settle();
  assert.equal(api.hostPermissionAsking(), 'replacer');
  const waiting = api.permsBody();
  assert.match(waiting, /hint busy/);
  assert.match(waiting, /permrow wait"><span>요청 · 답장 살펴보기<em>[^<]*<\/em><\/span><b>묻는 중…<\/b>/);
  assert.match(waiting, /permrow wait"><span>인레이 저장소<em>[^<]*<\/em><\/span><b>대기<\/b>/);
  release();
  await settle(); await settle(); await settle();
  assert.equal(api.hostPermissionAsking(), null);
  assert.equal(api.hostPermissionMissing(), false);
  assert.match(api.permsBody(), /전부 허용되어 있어요/);
  assert.ok(drawn >= 5, `redrawn as it went: ${drawn}`);
});

test('a Risu with nothing to ask, or with no inlay storage, says so and is never marked as missing one', async () => {
  globalThis.risuai = {};
  assert.deepEqual([...await api.askHostPermissions()].map(([, state]) => state), ['none', 'none', 'none', 'none', 'none']);
  assert.equal(api.hostPermissionMissing(), false);
  const asked = [];
  globalThis.risuai = { requestPluginPermission: async name => { asked.push(name); return true; } };
  const states = await api.askHostPermissions();
  assert.deepEqual(asked, ['db', 'dbWrite', 'mainDom', 'replacer'], 'the inlay permission is not asked of a Risu that cannot keep one');
  assert.equal(states.get('inlay'), 'none');
  assert.match(api.permsBody(), /이 Risu에는 인레이 저장소가 없어요/);
  // A question Risu fails to ask counts as not given, and the rest are still asked.
  globalThis.risuai = { requestPluginPermission: async name => { if (name === 'dbWrite') throw new Error('x'); return true; } };
  assert.deepEqual([...await api.askHostPermissions()].map(([, state]) => state), ['yes', 'no', 'yes', 'yes', 'none']);
});
