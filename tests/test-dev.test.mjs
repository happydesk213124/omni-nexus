import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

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
  for (const file of ['test-dev.mjs', 'test-inputs.mjs', 'test-entries.mjs', 'run-tests.mjs', 'shared-browser.mjs', 'test-load.mjs', 'test-times.json'])
    copyFileSync('tools/' + file, join(cwd, 'tools', file));
  execFileSync('git', ['init', '-q'], {cwd});
  const modules=dirname(dirname(createRequire(import.meta.url).resolve('esbuild/package.json')));
  const env = {...process.env, CI:'', NODE_PATH:modules};
  delete env.NODE_TEST_CONTEXT;
  const run = (status, ...args) => {
    const p = spawnSync(process.execPath, ['tools/test-dev.mjs', 'feature', 'probe', ...args], {cwd, encoding:'utf8', env});
    assert.equal(p.status, status, p.stdout + p.stderr);
    return p.stdout;
  };
  const input = join(cwd, 'src', 'sample.mjs');
  const probe = join(cwd, 'tests', 'probe.test.mjs');
  const other=join(cwd,'src','other.mjs');
  writeFileSync(other,'export default 1;');
  writeFileSync(input, 'export default true;');
  writeFileSync(join(cwd,'src','entry.mjs'),"export {default} from './sample.mjs';");
  writeFileSync(probe, "import test from 'node:test'; import assert from 'node:assert/strict'; import ok from '../src/entry.mjs'; test('probe', () => assert.ok(ok && !process.env.PROBE_FAIL));");
  assert.match(run(0), /run 1, cached 0/);
  assert.match(run(0), /run 0, cached 1/);
  writeFileSync(other,'export default 2;');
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

test('focus lists direct coverage without replacing the broader related run',()=>{
  const list=(...flags)=>execFileSync(process.execPath,['tools/test-related.mjs','--list',...flags,
    'src/domain/character/costume.ts','tests/original-works.test.mjs'],{encoding:'utf8'}).split('tests: ').at(-1).trim().split(/\s+/);
  const focused=list('--focus'), all=list();
  assert(focused.includes('tests/original-works.test.mjs'));
  assert(all.includes('tests/stream-services.test.mjs'));
  assert(!focused.includes('tests/stream-services.test.mjs'));
  assert(focused.length>0&&focused.length<all.length);
  for(const file of focused)assert(all.includes(file));
});
