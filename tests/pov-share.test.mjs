import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePovRatio, povShareRule } from '../.test-build/pov-share.mjs';

test('내 시점 share: kept whole within 0–100, anything else is 100 (POV on as it always was)', () => {
  assert.equal(normalizePovRatio(25), 25);
  assert.equal(normalizePovRatio('50'), 50);
  assert.equal(normalizePovRatio(250), 100);
  assert.equal(normalizePovRatio(-3), 0);
  assert.equal(normalizePovRatio('lots'), 100);
  assert.equal(normalizePovRatio(undefined), 100);
});

test('POV is a scene target, never a reply lottery', () => {
  assert.equal(povShareRule(0),'');
  for(const pct of [1,25,50,99]) assert.match(povShareRule(pct),new RegExp('~'+pct+'% of scenes'));
  assert.match(povShareRule(100),/every shot and comic cut/);
});
