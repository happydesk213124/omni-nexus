/**
 * Compiles the pure-logic modules to ESM so `tests/*.test.mjs` can import them.
 *
 * The unit tests are plain `.mjs` run by `node --test`, and the source is
 * TypeScript with extensionless imports that Node cannot resolve on its own.
 * Rather than teach Node to load TS, each module gets bundled to a
 * self-contained ESM file under `.test-build/`.
 *
 * The names on the left are the 1.x module names the tests were written
 * against, so the ported tests read the same as the originals even though the
 * code moved.
 */

import { MODULES } from './test-entries.mjs';
import { build } from 'esbuild';
import { rm, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { background, schedule } from './test-load.mjs';

background();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outdir = path.join(root, '.test-build');

const requested = process.argv.slice(2);
for (const name of requested) if (!Object.hasOwn(MODULES,name)) throw Error('Unknown bundle: '+name);
const entries = requested.length ? requested.map(name=>[name,MODULES[name]]) : Object.entries(MODULES);
if (!requested.length) await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });

/** Several modules in one bundle: a virtual entry that re-exports each. */
const barrelFor = (entries) => ({
  stdin: {
    contents: entries.map((e) => `export * from ${JSON.stringify(`./${e}`)};`).join('\n'),
    resolveDir: root,
    sourcefile: 'test-barrel.ts',
    loader: 'ts',
  },
});

await schedule(entries, ([name, entry]) => build({
  absWorkingDir: root,
  ...(Array.isArray(entry) ? barrelFor(entry) : { entryPoints: [entry] }),
  outfile: path.join(outdir, `${name}.mjs`),
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  // Keep names so assertions on `fn.name` and error messages stay readable.
  keepNames: true,
  logLevel: 'warning',
}), { max: 2 });

console.log(`[build-tests] ${entries.length} modules -> .test-build/`);
