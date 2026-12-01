import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampPovByRatio, normalizePovRatio, povShareHowTo, shotIsPov } from '../.test-build/pov-share.mjs';

const pov = () => ({ characters: [{ name: 'me', frame: 'hands, pov' }, { name: 'her', frame: 'upper' }] });
const plain = () => ({ characters: [{ name: 'her', frame: 'full' }] });

test('내 시점 share: kept whole within 0–100, anything else is 100 (POV on as it always was)', () => {
  assert.equal(normalizePovRatio(25), 25);
  assert.equal(normalizePovRatio('50'), 50);
  assert.equal(normalizePovRatio(250), 100);
  assert.equal(normalizePovRatio(-3), 0);
  assert.equal(normalizePovRatio('lots'), 100);
  assert.equal(normalizePovRatio(undefined), 100);
});

test('past the share the later POV shots lose their pov; at 100 nothing changes', () => {
  const four = [pov(), pov(), plain(), pov()];
  clampPovByRatio(four, 25);
  assert.deepEqual(four.map(shotIsPov), [true, false, false, false], '25% of four is one: the first keeps it');
  assert.equal(four[1].characters[0].frame, 'hands', 'its framing keeps the rest');
  const all = [pov(), pov()];
  clampPovByRatio(all, 100);
  assert.deepEqual(all.map(shotIsPov), [true, true]);
  const none = [pov(), { characters: [{ name: 'me', pov: 'attire' }] }];
  clampPovByRatio(none, 0);
  assert.deepEqual(none.map(shotIsPov), [false, false], 'the older pov list goes too');
});

test('the tagger hears of the share only below 100', () => {
  assert.equal(povShareHowTo(100), '');
  assert.match(povShareHowTo(50), /50%/);
});
