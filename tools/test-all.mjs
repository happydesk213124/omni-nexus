/**
 * npm test runs uncached. Use a single adaptive queue per phase so the build,
 * typecheck and browser tests cannot each spend the same free CPU capacity.
 * SafeDOM timing tests stay separate. Per-step logs go to .test-build/logs/.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { background, schedule } from './test-load.mjs';

background();
const settings = JSON.parse(readFileSync('package.json', 'utf8')).scripts['test:settings-ux'].split(' && ').filter(cmd => !cmd.includes('extract-preview-ux'));
const checks = [['audit', 'npm run audit'], ['smoke', 'npm run smoke'], ...settings.map(cmd => [cmd.replace(/^node tools\//, '').replace(/\.mjs$/, ''), cmd])];

// A step that never ends held `npm test` silent for two hours: smoke and audit end only once nothing the bundle
// started is still running, and the bundle had kept a timer.
const STEP_TIMEOUT_MS = Number(process.env.TEST_STEP_TIMEOUT_MS) || 15 * 60_000;

/** The step's shell and all it started: stopping only the shell leaves its node and browsers running. */
function stopTree(pid) {
  if (process.platform === 'win32') { spawnSync('taskkill', ['/T', '/F', '/PID', String(pid)], { stdio: 'ignore' }); return; }
  for (const kid of spawnSync('pgrep', ['-P', String(pid)], { encoding: 'utf8' }).stdout?.split(/\s+/).filter(Boolean) ?? []) stopTree(Number(kid));
  try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ }
}

const results = [];
const logName = name => `.test-build/logs/${name.replace(/[^a-zA-Z0-9.-]+/g, '_')}.log`;
function run(name, cmd) {
  const started = Date.now();
  return new Promise(resolve => {
    const child = spawn(cmd, { shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const out = [];
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      out.push(Buffer.from(`\n[test-all] ${name} still running after ${STEP_TIMEOUT_MS / 1000}s: stopped, with everything it started\n`));
      stopTree(child.pid);
      // Something that outlived the stop must not keep the pipes, and so the step, open.
      child.stdout.destroy(); child.stderr.destroy();
    }, STEP_TIMEOUT_MS);
    child.stdout.on('data', chunk => {
      out.push(chunk);
      // With one worker or a long game, wall time can exceed 15 minutes.
      // Keep explicit timeouts absolute and retain the runner's hung-file watchdog.
      if (cmd.startsWith('node tools/run-tests.mjs') || name === 'build-tests') {
        if (!Number(process.env.TEST_STEP_TIMEOUT_MS)) timer.refresh();
        for (const line of chunk.toString().split('\n')) if (line.startsWith('[test-load]')) console.log(line);
      }
    });
    child.stderr.on('data', chunk => out.push(chunk));
    child.on('close', code => {
      clearTimeout(timer);
      const row = { name, ok: code === 0 && !timedOut, ms: Date.now() - started, log: Buffer.concat(out).toString('utf8') };
      results.push(row);
      console.log(`${row.ok ? '✔' : '✖'} ${(row.ms / 1000).toFixed(1).padStart(6)}s  ${name}`);
      if (!row.ok) console.log(row.log.split('\n').slice(-40).map(line => `    ${line}`).join('\n'));
      resolve(row);
    });
  });
}
const pool = tasks => schedule(tasks, ([name, cmd]) => run(name, cmd), { max: 2 });
const t0 = Date.now();
await run('build-tests', 'node tools/build-tests.mjs');
await pool([
  ['build', 'npx vite build'],
  ['typecheck', 'npx tsc --noEmit'],
  ['parity', 'npm run parity'],
  ['bench', 'npm run bench'],
  ['reads', 'npm run reads'],
]);
if (results.find(row => row.name === 'build')?.ok) await pool(checks);
await run('tests', 'node tools/run-tests.mjs --skip=SafeDOM --timeout=120000');
await run('SafeDOM tests', 'node tools/run-tests.mjs --only=SafeDOM --timeout=120000');

mkdirSync('.test-build/logs', { recursive: true });
for (const r of results) writeFileSync(logName(r.name), r.log);
const failed = results.filter(r => !r.ok);
console.log(`\n${failed.length ? `✖ ${failed.length} step(s) failed: ${failed.map(r => r.name).join(', ')}` : '✔ all steps passed'} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
process.exit(failed.length ? 1 : 0);
