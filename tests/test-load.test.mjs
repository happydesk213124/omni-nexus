import test from 'node:test';
import assert from 'node:assert/strict';
import { cpuPercent, adjust, schedule } from '../tools/test-load.mjs';

test('CPU time is measured over the last interval, not since boot', () => {
  assert.equal(cpuPercent({ total: 800, idle: 600 }, { total: 1000, idle: 650 }), 75);
  assert.equal(cpuPercent({ total: 800, idle: 600 }, { total: 800, idle: 600 }), null);
});

test('only consecutive quiet samples increase the limit, pressure lowers it immediately', () => {
  let state = { limit: 1, quiet: 0 };
  const tick = (cpu, memory = 30, game = false) => (state = adjust(state, {cpu, memory, game}, 4)).limit;
  assert.deepEqual([tick(20),tick(55),tick(20),tick(30),tick(32),tick(30)], [1,1,1,2,2,3]);
  assert.deepEqual([tick(70),tick(80),tick(85),tick(95),tick(61)], [2,1,0,0,1]);
  for (let i = 0; i < 12; i++) tick(5);
  assert.equal(state.limit, 4);
  assert.equal(tick(10, 85), 1);
  assert.equal(tick(10, 95), 1);
  assert.equal(tick(5, 20, true), 1);
  assert.equal(tick(2, 20, true), 1);
  assert.equal(tick(null), 1);
});

test('a busy PC defers admission and then runs every file once, at most two browser files', async () => {
  const seen = [], limits = [];
  let checks = 0, active = 0, peak = 0;
  const release = Promise.withResolvers();
  const files = Array.from({ length: 12 }, (_, i) => i);
  await schedule(files, async file => {
    assert.ok(checks >= 3);
    peak = Math.max(peak, ++active);
    await release.promise;
    seen.push(file);
    active--;
  }, {
    capacity: 4, browser: () => true, interval: 1,
    change: limit => limits.push(limit),
    sample() {
      if (++checks === 10) release.resolve();
      return { cpu: checks < 3 ? 98 : 5, memory: 20 };
    },
  });
  assert.deepEqual(limits, [0, 1, 2, 3, 4]);
  assert.equal(peak, 2);
  assert.deepEqual(seen.sort((a, b) => a - b), files);
});

test('a game starting mid-run drains active work without cancelling or overlapping the next file', async () => {
  const running = new Set(), release = Promise.withResolvers();
  let checks = 0, finished = 0;
  await schedule([1, 2, 3, 4], async file => {
    if (file > 2) assert.equal(running.size, 0);
    running.add(file);
    await release.promise;
    running.delete(file);
    finished++;
  }, {
    capacity: 4, interval: 1, change() {},
    sample() {
      if (++checks === 3) {
        assert.equal(running.size, 2);
        release.resolve();
      }
      return { cpu: 20, memory: 30, game: checks >= 3 };
    },
  });
  assert.equal(finished, 4);
});

test('a cancelled queue starts no more work and does not report a pass', async () => {
  const controller = new AbortController(), ran=[];
  await assert.rejects(schedule([1,2], async file => {
    ran.push(file); controller.abort();
  }, { signal:controller.signal, max:1, sample:async()=>({cpu:15,memory:20}) }), /abort/i);
  assert.deepEqual(ran,[1]);
});
