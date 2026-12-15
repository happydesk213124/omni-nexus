/**
 * The tests a change can break, and only those: for a small fix this takes seconds where
 * `npm test` takes minutes. Use the uncached full run for releases and structural changes.
 *
 *   node tools/test-related.mjs                 the files changed since the last commit
 *   node tools/test-related.mjs src/viewer/look.ts tests/viewer-look.test.mjs
 *
 * A test is related when it is itself changed, when it names a changed module or any
 * module that imports one (followed through src/ to the top), or when a unit bundle it
 * loads (.test-build, see tools/build-tests.mjs) is built from one of those. The type
 * check runs first, the unit bundles are rebuilt when one is affected, and the tests
 * named SafeDOM run after the rest, three at a time (they time real taps).
 */
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const root = process.cwd(), norm = p => relative(root, resolve(p)).replace(/\\/g, '/');
const flags = process.argv.slice(2).filter(p => ['--fresh', '--list'].includes(p));
const asked = process.argv.slice(2).filter(p => !flags.includes(p));
for (const p of asked) if (!existsSync(p)) throw Error('Missing path: ' + p);
const gitPaths = (...args) => execFileSync('git', [...args, '-z'], {encoding:'utf8'}).split('\0').filter(Boolean);
const changed = (asked.length ? asked : [
  ...gitPaths('diff', '--name-only', '--no-renames', 'HEAD'),
  ...gitPaths('ls-files', '--others', '--exclude-standard'),
]).map(norm).filter(p => /^(src|tests|tools|prompts|vendor)\//.test(p) || ['vite.config.ts', 'package.json', 'tsconfig.json'].includes(p));

// Who imports whom in src/: each module's importers, to follow a change up to every entry a test bundles.
const walk = dir => readdirSync(dir).flatMap(name => { const p = join(dir, name); return statSync(p).isDirectory() ? walk(p) : /\.(ts|js|json|txt)$/.test(name) ? [norm(p)] : []; });
const sources = [...new Set([...walk('src'), ...changed.filter(p => p.startsWith('src/'))])], importers = new Map();
const resolveImport = (from, spec) => {
  const base = norm(join(dirname(from), spec));
  return [base, `${base}.ts`, `${base}.js`, `${base}/index.ts`].find(p => sources.includes(p));
};
for (const file of sources.filter(f => existsSync(f) && /\.(ts|js)$/.test(f))) {
  for (const m of readFileSync(file, 'utf8').matchAll(/(?:import|export)\s[^'"]*?from\s*['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)/g)) {
    const target = resolveImport(file, m[1] || m[2]);
    if (target) (importers.get(target) ?? importers.set(target, new Set()).get(target)).add(file);
  }
}
const touched = new Set(changed.filter(p => p.startsWith('src/')));
for (const queue = [...touched]; queue.length;) for (const up of importers.get(queue.pop()) ?? []) if (!touched.has(up)) { touched.add(up); queue.push(up); }
const named = [...touched].map(p => p.replace(/\.(ts|js)$/, ''));

// The unit bundles built from a touched module.
const bundles = [...readFileSync('tools/build-tests.mjs', 'utf8').matchAll(/^  '?([\w-]+)'?:\s*(\[[^\]]*\]|'[^']*')/gm)]
  .filter(([, , list]) => named.some(p => list.includes(`'${p}.ts'`) || list.includes(`'${p}.js'`))).map(([, name]) => name);

const tests = readdirSync('tests').filter(name => name.endsWith('.test.mjs')).map(name => `tests/${name}`).filter(test => {
  if (changed.includes(test)) return true;
  const text = readFileSync(test, 'utf8');
  return changed.some(p => text.includes("'" + p + "'") || text.includes('"' + p + '"')) || named.some(p => text.includes(`./${p}'`) || text.includes(`./${p}"`) || text.includes(`'${p}'`) || text.includes(`/${p}.ts`)) || bundles.some(b => text.includes(`.test-build/${b}.mjs`));
});
console.log(`changed: ${changed.join(', ') || '(nothing)'}\nreaching: ${touched.size} module(s); unit bundles: ${bundles.join(', ') || 'none'}\ntests: ${tests.join(' ') || 'none'}`);

if (flags.includes('--list')) process.exit(0);
function step(...args) {
  const result = spawnSync(process.execPath, args, {stdio:'inherit'});
  if (result.status !== 0) process.exit(result.status ?? 1);
}
console.log('[test:related] tsc --noEmit');
step(fileURLToPath(import.meta.resolve('typescript/bin/tsc')), '--noEmit');
if (tests.length) step('tools/test-dev.mjs', 'feature', ...flags, ...tests);
else if (changed.length) {
  console.error('No matching test. Select feature tests explicitly or use the build/full workflow.');
  process.exitCode = 1;
}
