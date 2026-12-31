// Development runs only. The release runner never reads the pass cache.
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { testInputs, dependencyMap } from './test-inputs.mjs';
import { background } from './test-load.mjs';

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
background();

const inputs=new Map(selected.map(file=>[file,testInputs(file)]));
const dependencies=dependencyMap(inputs);
const cacheFile = '.test-passes.json';
const hash = value => createHash('sha256').update(value).digest('hex');
function snapshot() {
  const base = createHash('sha256').update(JSON.stringify([process.version, process.platform, process.arch,
    process.env.NODE_OPTIONS, process.env.TZ, process.env.LANG, process.env.CI,
    process.env.OMNI_WORKS_FILE,process.env.OMNI_NAMES_FILE,process.env.OMNI_PACKS_DIR]));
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
  const src=new Map(),artifacts=createHash('sha256');
  for (const path of paths.sort()) {
    if (path.endsWith('.test.mjs') || !existsSync(path)) continue;
    const digest=hash(readFileSync(path));
    if(path.startsWith('src/')){
      src.set(path,digest);
      base.update(path+'\0'); // New files may change extensionless resolution.
    }else if(/^(docs|dist)\//.test(path))artifacts.update(path+'\0').update(digest);
    else base.update(path + '\0').update(digest);
  }
  const common=base.digest('hex'), built=artifacts.digest('hex');
  const broad=hash(JSON.stringify([...src])+built);
  return Object.fromEntries(selected.map(file=>{
    const deps=dependencies.get(file), input=inputs.get(file);
    const key=createHash('sha256').update(common).update(readFileSync(file));
    if(!deps||[...deps].some(p=>!src.has(p)))key.update(broad);
    else {
      for(const p of [...deps].sort())key.update(p+'\0').update(src.get(p));
      if(/node:fs|\b(?:docs|dist)\//.test(input.text))key.update(built);
    }
    return [file,key.digest('hex')];
  }));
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
  const externalData=[...inputs.get(file).text.matchAll(/process\.env\.(OMNI_[A-Z_]+)/g)].some(m=>process.env[m[1]]);
  return fresh || process.env.CI || externalData || entry?.key !== before[file] || !(age >= 0 && age < 3600000);
});
console.log('[test:' + mode + '] run ' + files.length + ', cached ' + (selected.length - files.length) + ' (--fresh to rerun)');
if (!files.length) process.exit(0);
// Invalidate before launching. A failed or interrupted fresh run must not revive an older pass.
for (const file of files) delete saved[file];
writeFileSync(cacheFile, JSON.stringify(saved));
const selectedInputs=files.map(file=>inputs.get(file));
const sources = selectedInputs.map(input=>input.text);
const bundles=new Set(selectedInputs.flatMap(input=>[...input.bundles]));
if(selectedInputs.some(input=>input.dynamicBundle||input.broad&&input.text.includes('.test-build/')))step('tools/build-tests.mjs');
else if(bundles.size)step('tools/build-tests.mjs',...bundles);
const safe = files.filter((_, i) => sources[i].includes('SafeDOM'));
if (safe.length && files.length > 1) {
  step('tools/run-tests.mjs', '--skip=SafeDOM', ...files);
  step('tools/run-tests.mjs', '--only=SafeDOM', ...safe);
} else step('tools/run-tests.mjs', ...files);
const after = snapshot();
for (const file of files) if (!process.env.CI && before[file] === after[file]) saved[file] = {key: after[file], at: Date.now()};
writeFileSync(cacheFile, JSON.stringify(saved));
