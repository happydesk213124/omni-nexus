import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePovRatio, povThisReply } from '../.test-build/pov-share.mjs';

test('내 시점 share: kept whole within 0–100, anything else is 100 (POV on as it always was)', () => {
  assert.equal(normalizePovRatio(25), 25);
  assert.equal(normalizePovRatio('50'), 50);
  assert.equal(normalizePovRatio(250), 100);
  assert.equal(normalizePovRatio(-3), 0);
  assert.equal(normalizePovRatio('lots'), 100);
  assert.equal(normalizePovRatio(undefined), 100);
});

test('the share is of replies, decided before the tagger writes: always at 100, never with POV off, else by chance', () => {
  assert.equal(povThisReply({ pov_mode: true, pov_ratio: 100 }, () => 0.99), true);
  assert.equal(povThisReply({ pov_mode: true }, () => 0.99), true, 'no share saved: as 1.x, every reply');
  assert.equal(povThisReply({ pov_mode: false, pov_ratio: 100 }, () => 0), false);
  assert.equal(povThisReply({ pov_mode: true, pov_ratio: 0 }, () => 0), false);
  assert.equal(povThisReply({ pov_mode: true, pov_ratio: 25 }, () => 0.2), true);
  assert.equal(povThisReply({ pov_mode: true, pov_ratio: 25 }, () => 0.3), false);
  let given = 0;
  for (let i = 0; i < 1000; i++) if (povThisReply({ pov_mode: true, pov_ratio: 25 }, () => i / 1000)) given++;
  assert.equal(given, 250, 'a quarter of replies at 25%');
});
