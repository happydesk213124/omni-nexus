import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

test('development groups cover each test exactly once', () => {
  const list = group => execFileSync(process.execPath, ['tools/test-dev.mjs', group, '--list'], {encoding:'utf8'}).trim().split(/\r?\n/);
  const fast = list('fast'), slow = list('slow');
  assert.ok(fast.length && slow.includes('tests/stream-services.test.mjs'));
  assert.deepEqual([...fast, ...slow].sort(), readdirSync('tests').filter(f => f.endsWith('.test.mjs')).map(f => 'tests/' + f).sort());
});

test('local passes expire on source changes and failed fresh runs cannot resurrect an older pass', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'omni-check-'));
  t.after(() => rmSync(cwd, {recursive:true, force:true}));
  for (const dir of ['tools','tests','src']) mkdirSync(join(cwd, dir));
  for (const file of ['test-dev.mjs', 'run-tests.mjs', 'shared-browser.mjs', 'test-times.json'])
    copyFileSync('tools/' + file, join(cwd, 'tools', file));
  execFileSync('git', ['init', '-q'], {cwd});
  const env = {...process.env, CI:''};
  delete env.NODE_TEST_CONTEXT;
  const run = (status, ...args) => {
    const p = spawnSync(process.execPath, ['tools/test-dev.mjs', 'feature', 'probe', ...args], {cwd, encoding:'utf8', env});
    assert.equal(p.status, status, p.stdout + p.stderr);
    return p.stdout;
  };
  const input = join(cwd, 'src', 'sample.mjs');
  const probe = join(cwd, 'tests', 'probe.test.mjs');
  writeFileSync(input, 'export default true;');
  writeFileSync(probe, "import test from 'node:test'; import assert from 'node:assert/strict'; import ok from '../src/sample.mjs'; test('probe', () => assert.ok(ok && !process.env.PROBE_FAIL));");
  assert.match(run(0), /run 1, cached 0/);
  assert.match(run(0), /run 0, cached 1/);
  env.PROBE_FAIL = '1';
  run(1, '--fresh');
  delete env.PROBE_FAIL;
  assert.match(run(0), /run 1, cached 0/);
  writeFileSync(input, 'export default false;');
  run(1);
  run(1);
  writeFileSync(probe, '// empty file');
  run(1);
});
