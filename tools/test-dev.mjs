// Development runs only. The release runner never reads the pass cache.
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';

const [mode, ...args] = process.argv.slice(2);
const list = args.includes('--list'), fresh = args.includes('--fresh');
const names = args.filter(a => !['--list', '--fresh'].includes(a));
const all = readdirSync('tests').filter(f => f.endsWith('.test.mjs')).sort();
const times = JSON.parse(readFileSync('tools/test-times.json', 'utf8'));
const slow = file => (times['skip:SafeDOM'][file] ?? 0) >= 10 || /playwright|SafeDOM/.test(readFileSync('tests/' + file, 'utf8'));
function select() {
  if (mode === 'feature') {
    if (!names.length) throw Error('Specify test files, e.g. npm run test:feature -- frame comic');
    return [...new Set(names.map(name => {
      const file = name.endsWith('.test.mjs') ? basename(name) : name + '.test.mjs';
      if (!all.includes(file) || (name !== basename(name) && resolve(name) !== resolve('tests', file))) throw Error('Unknown test: ' + name);
      return file;
    }))];
  }
  if (names.length || !['fast', 'slow'].includes(mode)) throw Error('Use fast, slow or feature <names> [--fresh] [--list]');
  return all.filter(file => slow(file) === (mode === 'slow'));
}
const selected = select().map(name => 'tests/' + name);
if (!selected.length) throw Error('Empty test group');
if (list) { console.log(selected.join('\n')); process.exit(0); }

// Include runtime inputs used by inline esbuild bundles and by tests reading files
// directly. A broad miss is safer than trusting an incomplete import graph.
const cacheFile = '.test-passes.json';
const hash = value => createHash('sha256').update(value).digest('hex');
function snapshot() {
  const base = createHash('sha256').update(JSON.stringify([process.version, process.platform, process.arch,
    process.env.NODE_OPTIONS, process.env.TZ, process.env.LANG, process.env.CI]));
  const paths = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--',
    'src', 'tools', 'tests', 'vendor', 'dist', 'docs', 'package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts'], {encoding:'utf8'}).split('\0').filter(Boolean);
  for (const dir of ['prompts','reference']) if (existsSync(dir)) {
    for (const entry of readdirSync(dir, {withFileTypes:true})) if (entry.isFile()) paths.push(dir + '/' + entry.name);
  }
  // Worktrees may resolve packages from an ancestor of the checkout.
  for (let dir = process.cwd(); dir !== dirname(dir); dir = dirname(dir)) {
    const lock = resolve(dir, 'node_modules/.package-lock.json');
    if (existsSync(lock)) paths.push(lock);
  }
  for (const path of paths.sort()) {
    if (path.endsWith('.test.mjs') || !existsSync(path)) continue;
    base.update(path + '\0').update(hash(readFileSync(path)));
  }
  const common = base.digest('hex');
  return Object.fromEntries(selected.map(file => [file, hash(common + hash(readFileSync(file)))]));
}
function step(...argv) {
  const result = spawnSync(process.execPath, argv, {stdio:'inherit'});
  if (result.status !== 0) process.exit(result.status ?? 1);
}
if (process.env.CI) console.log('[test-dev] CI ignores local passes');
const before = snapshot();
let saved = {};
try { const data = JSON.parse(readFileSync(cacheFile, 'utf8')); if (data && typeof data === 'object' && !Array.isArray(data)) saved = data; } catch { /* cold or interrupted */ }
const files = selected.filter(file => {
  const entry = saved[file], age = Date.now() - entry?.at;
  return fresh || process.env.CI || entry?.key !== before[file] || !(age >= 0 && age < 3600000);
});
console.log('[test:' + mode + '] run ' + files.length + ', cached ' + (selected.length - files.length) + ' (--fresh to rerun)');
if (!files.length) process.exit(0);
// Invalidate before launching. A failed or interrupted fresh run must not revive an older pass.
for (const file of files) delete saved[file];
writeFileSync(cacheFile, JSON.stringify(saved));
const sources = files.map(file => readFileSync(file, 'utf8'));
if (sources.some(text => text.includes('.test-build/'))) step('tools/build-tests.mjs');
const safe = files.filter((_, i) => sources[i].includes('SafeDOM'));
if (safe.length && files.length > 1) {
  step('tools/run-tests.mjs', '--skip=SafeDOM', '--concurrency=4', ...files);
  step('tools/run-tests.mjs', '--only=SafeDOM', '--concurrency=3', ...safe);
} else step('tools/run-tests.mjs', '--concurrency=4', ...files);
const after = snapshot();
for (const file of files) if (!process.env.CI && before[file] === after[file]) saved[file] = {key: after[file], at: Date.now()};
writeFileSync(cacheFile, JSON.stringify(saved));
