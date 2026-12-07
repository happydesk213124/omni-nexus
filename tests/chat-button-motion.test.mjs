import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const built = await build({ stdin: { contents: `export { TTS_MODULE_CSS } from './src/domain/tts/module'; export { SOUND_MODULE_CSS } from './src/domain/sound/module';`, resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
const { TTS_MODULE_CSS, SOUND_MODULE_CSS } = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);

const keyframes = (css, name) => {
  const start = css.indexOf(`@keyframes ${name}{`);
  assert.ok(start >= 0, `no ${name}`);
  let depth = 0;
  for (let at = css.indexOf('{', start); at < css.length; at++) {
    if (css[at] === '{') depth++;
    if (css[at] === '}' && --depth === 0) return css.slice(start, at + 1);
  }
  throw new Error(`${name} never closes`);
};

test('no chat button moves: one that pulsed, with bars that danced, kept Risu\'s page repainting for as long as a line was read', () => {
  for (const [css, name] of [[TTS_MODULE_CSS, 'tts'], [SOUND_MODULE_CSS.sfx, 'sfx'], [SOUND_MODULE_CSS.bgm, 'bgm']]) assert.doesNotMatch(css, /animation|transition/, name);
  assert.doesNotMatch(SOUND_MODULE_CSS.sfx + SOUND_MODULE_CSS.bgm, /@keyframes/);
  // The TTS window's waiting sign turns by these (host-viewer.ts); nothing in the chat uses them.
  assert.match(keyframes(TTS_MODULE_CSS, 'omnitts-spin'), /rotate/);
  assert.equal(TTS_MODULE_CSS.split('@keyframes').length, 2, 'that one alone');
});
