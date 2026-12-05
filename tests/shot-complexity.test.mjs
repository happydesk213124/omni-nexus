import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const built = await build({ stdin: { contents: "export { asksShotComplexity, withoutShotComplexity } from './src/domain/nai/routing';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const { asksShotComplexity, withoutShotComplexity } = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

test('simple · dynamic is asked only under LLM이 알아서 (NAI5 항상 wins over it)', () => {
  assert.equal(asksShotComplexity({ nai5_first: true, nai5_only: false }), true);
  assert.equal(asksShotComplexity({ nai5_first: false, nai5_only: false }), false, '안 씀');
  assert.equal(asksShotComplexity({ nai5_first: true, nai5_only: true }), false, 'NAI5 항상');
  assert.equal(asksShotComplexity({}), false);
});

test('the shipped tagger prompt and format lose the complexity line and key, and nothing else', () => {
  for (const file of ['prompts/tagger.txt', 'prompts/format.txt']) {
    const text = readFileSync(file, 'utf8');
    assert.match(text, /complexity/, `${file} still ships it (else this test says nothing)`);
    const out = withoutShotComplexity(text);
    assert.doesNotMatch(out, /complexity/i, file);
    assert.equal(text.split('\n').length - out.split('\n').length, file.endsWith('tagger.txt') ? 1 : 0, `${file}: one line gone at most`);
  }
  const fmt = withoutShotComplexity(readFileSync('prompts/format.txt', 'utf8'));
  assert.match(fmt, /"natural":"",\s*\n\s*"characters"/, 'the format stays well formed');
  assert.equal(withoutShotComplexity('{"natural":"","complexity":"simple|dynamic"}'), '{"natural":""}', 'a last key takes its comma with it');
});
