/**
 * Test files run in the order chosen here: the slowest first.
 *
 * A slow file late in the alphabet can keep the stage open long after all other files finish.
 * Start the slowest first as system load permits. How long each file took
 * is written to .test-times.json after a run (yours, not committed); tools/test-times.json (committed: the files
 * that take two seconds or more) stands in on a fresh checkout. A file neither has timed is taken for five
 * seconds: after the slow ones, where a slow newcomer is not left to finish alone, and ahead of the quick.
 *
 *   node tools/run-tests.mjs --skip=SafeDOM                    every file, the tests named SafeDOM left out
 *   node tools/run-tests.mjs --only=SafeDOM                    the tests named SafeDOM
 *   node tools/run-tests.mjs tests/a.test.mjs tests/b.test.mjs  these files
 *
 * Compatible files share a browser (tools/shared-browser.mjs: a launch is seconds, and most tests made their
 * own); --own-browsers gives each test its own again.
 *
 * --only=NAME also leaves out every file that does not contain NAME. Each file is a process of its own, and most
 * of the SafeDOM stage was 220 of them starting up (many building a bundle first) to find none of their tests
 * wanted. A test named NAME is in a file that contains NAME, so none is lost.
 */
import { run } from 'node:test';
import { spec } from 'node:test/reporters';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { background, schedule } from './test-load.mjs';

background();

const flags = Object.fromEntries(process.argv.slice(2).filter(arg => arg.startsWith('--')).map(arg => { const [key, value = ''] = arg.slice(2).split('='); return [key, value]; }));
const named = process.argv.slice(2).filter(arg => !arg.startsWith('--'));
const only = flags.only || '', skip = flags.skip || '';
const stage = only ? `only:${only}` : skip ? `skip:${skip}` : 'all';

let files = named.length ? named : readdirSync('tests').filter(name => name.endsWith('.test.mjs')).map(name => `tests/${name}`);
if (only) files = files.filter(file => readFileSync(file, 'utf8').includes(only));
// A stage with nothing in it would pass: a mistyped name must not look like green tests.
if (!files.length) { console.error(`[run-tests] ${stage}: no test file to run`); process.exit(1); }

const LOCAL = '.test-times.json', SHIPPED = 'tools/test-times.json';
const read = path => { try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return {}; } };
const known = { ...(read(SHIPPED)[stage] || {}), ...(read(LOCAL)[stage] || {}) };
// Never timed: taken for five seconds (see above).
const seconds = file => known[basename(file)] ?? 5;
files.sort((a, b) => seconds(b) - seconds(a) || a.localeCompare(b));

const took = {}, open = new Set(), failures = new Set();
let ran = 0, heard = Date.now();
const timeout = Number(flags.timeout) || 120_000;
const stop = new AbortController();
const browsers = new Set(files.filter(f => readFileSync(f, 'utf8').includes('playwright')));
let server, launch;
async function startBrowser() {
  const { chromium } = await import('playwright');
  server = await chromium.launchServer({ host: '127.0.0.1', headless: true, ...(process.platform === 'win32' ? {channel:'msedge'} : {}) });
  process.env.OMNI_TEST_BROWSER = server.wsEndpoint();
  console.log('[run-tests] one shared Chromium launch for ' + stage);
}

// Node fixes concurrency when run() starts. Admit each isolated file separately
// so that changes in load take effect without restarting any tests.
async function runFile(file) {
  open.add(file);
  heard = Date.now();
  const started = performance.now();
  try {
    if (!('own-browsers' in flags) && browsers.size > 1 && browsers.has(file)) {
      await (launch ??= startBrowser());
    }
    const stream = run({
      files: [resolve(file)], concurrency: 1, timeout, signal: stop.signal,
      ...(flags['own-browsers'] === undefined ? { execArgv: ['--import', pathToFileURL(resolve('tools/shared-browser.mjs')).href] } : {}),
      ...(only ? { testNamePatterns: [only] } : {}),
      ...(skip ? { testSkipPatterns: [skip] } : {}),
    });
    stream.on('test:fail', () => { failures.add(file); heard = Date.now(); });
    stream.on('test:pass', test => { heard = Date.now(); if (test.name !== test.file && !test.skip) ran++; });
    stream.on('test:dequeue', () => { heard = Date.now(); });
    stream.on('test:complete', () => { heard = Date.now(); });
    for await (const chunk of stream.compose(spec)) process.stdout.write(chunk);
  } finally {
    open.delete(file);
    took[basename(file)] = Math.round((performance.now() - started) / 100) / 10;
  }
}
// A test is stopped at its timeout, a file is not: one whose process never ends (a browser left open) held the
// whole run, silent, until the step's own quarter of an hour was up. No test starting or ending for a timeout and
// a minute more means just that: the files still open are named and stopped.
const watch = setInterval(() => {
  if (!open.size || Date.now() - heard < timeout + 60_000) return;
  console.error(`\n[run-tests] ${stage}: nothing has started or ended for ${Math.round((Date.now() - heard) / 1000)} s; stopped with these still open: ${[...open].map(file => basename(file)).join(', ') || 'none'}`);
  stop.abort();
  setTimeout(() => process.exit(1), 5_000).unref();
}, 5_000);
watch.unref();
try {
  await schedule(files, runFile, {
    max: Math.min(Number(flags.concurrency) || 4, only === 'SafeDOM' ? 2 : 4),
    browser: file => browsers.has(file), signal: stop.signal,
  });
} finally {
  clearInterval(watch);
  if (server) await server.close();
}
function summarize() {
  const all = read(LOCAL);
  all[stage] = { ...(all[stage] || {}), ...took };
  // A file that is gone takes its time with it.
  if (!named.length) for (const name of Object.keys(all[stage])) if (!existsSync(`tests/${name}`)) delete all[stage][name];
  try { writeFileSync(LOCAL, JSON.stringify(all, null, 1) + '\n'); } catch { /* a read-only checkout still tests */ }
  const slowest = Object.entries(took).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, s]) => `${name.replace('.test.mjs', '')} ${s}s`).join(', ');
  console.log(`[run-tests] ${stage}: ${Object.keys(took).length} file(s), ${ran} passed; slowest ${slowest || 'none'}`);
  // An explicit feature must run a test. A filtered stage may have only tests of the opposite kind.
  const empty = !ran && (!named.length || (!only && !skip));
  if (failures.size) console.error(`[run-tests] ${stage}: failed files: ${[...failures].join(', ')}`);
  else if (empty) console.error(`[run-tests] ${stage}: no test ran`);
  process.exitCode = failures.size || empty ? 1 : 0;
}
summarize();
