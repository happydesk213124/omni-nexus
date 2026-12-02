import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const built = await build({ stdin: { contents: "export * from './src/domain/tts/line-rules';export {parseTtsMessage} from './src/domain/tts/segment';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const api = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

// The volume module's marks (SD(18):, TO(8~26):, NV(3):, its {…} speech), as its users would write the two rules.
const VOLUME = [
  '(?<![A-Za-z])(?:NV\\(\\d+\\):)?(?:SD\\(\\d+\\)|TO\\(\\d+~\\d+\\)|NV\\(\\d+\\)):\\{([^}\\n]*)\\} => "$1"',
  '(?<![A-Za-z])(?:SD\\(\\d+\\)|TO\\(\\d+~\\d+\\)|NV\\(\\d+\\)):',
].join('\n');

test('빼고 읽을 정규식: a pattern takes out, `=>` replaces, a broken line is skipped', () => {
  const rules = api.parseLineRules(`${VOLUME}\n\n(unclosed\nSH:\\*([^*]*)\\* => $1`);
  assert.equal(rules.length, 3, 'the broken pattern is left out, the blank line too');
  assert.equal(api.applyTtsLineRules('SD(18):진짜 TO(8~26):문장', rules), '진짜 문장');
  assert.equal(api.applyTtsLineRules('NV(3):SD(6):{무, 무서워...}', rules), '"무, 무서워..."');
  assert.equal(api.applyTtsLineRules('USD(10): 환율', rules), 'USD(10): 환율', 'a word ending in SD is not a mark');
  assert.equal(api.applyTtsLineRules('SH:*속삭임*', rules), '속삭임');
});

test('the parser reads the lines with the marks out, offsets still counting the source', () => {
  const source = '하린 (angry): SD(18):"진짜 싫어!"\nTO(8~26):바람이 불었다.\n민수: NV(3):SD(6):{무, 무서워...}';
  api.setTtsLineRules('');
  const before = api.parseTtsMessage(source);
  assert.ok(before.some(s => /SD|TO/.test(s.text)), 'without rules the marks are read');
  api.setTtsLineRules(VOLUME);
  try {
    const after = api.parseTtsMessage(source);
    assert.deepEqual(after.map(s => [s.kind, s.speaker, s.text]), [
      ['dialogue', '하린', '진짜 싫어!'],
      ['narration', '', '바람이 불었다.'],
      ['dialogue', '민수', '무, 무서워...'],
    ]);
    // Each segment still spans its whole line of the source (the chat's line key and the cache are taken from it).
    const lines = source.split('\n');
    let at = 0;
    after.forEach((segment, i) => { assert.deepEqual([segment.start, segment.end], [at, at + lines[i].length]); at += lines[i].length + 1; });
  } finally { api.setTtsLineRules(''); }
});
