// Only test commands lower their own priority. Leave Risu, games and the user's shell alone.
import { availableParallelism, constants, cpus, freemem, getPriority, setPriority, totalmem } from 'node:os';
import { execFile } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

export function background() {
  try {
    const low = constants.priority.PRIORITY_BELOW_NORMAL;
    if (getPriority() < low) setPriority(0, low);
  } catch { /* Restricted hosts still use the queue. */ }
  // A single bundler may otherwise use every logical CPU on its own.
  process.env.GOMAXPROCS ||= '2';
  process.env.RAYON_NUM_THREADS ||= '2';
}

function counters() {
  let total = 0, idle = 0;
  for (const { times } of cpus()) {
    idle += times.idle;
    total += times.user + times.nice + times.sys + times.idle + times.irq;
  }
  return { total, idle };
}

export function cpuPercent(before, after) {
  const delta = after.total - before.total;
  if (delta <= 0 || after.idle < before.idle) return null;
  return Math.max(0, Math.min(100, 100 * (1 - (after.idle - before.idle) / delta)));
}

// Detect a running game, ignoring the launcher. Only query this executable while a
// queue can still grow. No resident monitor or polling once the queue empties.
function playing() {
  if (process.platform !== 'win32') return false;
  const game = 'League of Legends.exe';
  return new Promise(resolve => execFile('tasklist.exe', ['/FI', 'IMAGENAME eq ' + game, '/NH', '/FO', 'CSV'],
    { windowsHide: true, timeout: 1500 }, (error, out) => resolve(!error && out.toLowerCase().includes(game.toLowerCase()))));
}

function monitor(max) {
  let previous = counters(), first = true;
  return async () => {
    const [game] = await Promise.all([max > 1 && playing(), first && sleep(200)]);
    first = false;
    const now = counters(), cpu = cpuPercent(previous, now);
    previous = now;
    return { cpu, memory: 100 * (1 - freemem() / totalmem()), game };
  };
}

export function adjust({ limit, quiet }, { cpu, memory, game }, max) {
  if (cpu >= 85) return { limit: 0, quiet: 0 };
  if (game || memory >= 85 || !Number.isFinite(cpu)) return { limit: 1, quiet: 0 };
  if (cpu >= 70) return { limit: Math.max(1, limit - 1), quiet: 0 };
  if (cpu < 50 && limit > 0 && limit < max) {
    return quiet ? { limit: limit + 1, quiet: 0 } : { limit, quiet: 1 };
  }
  return { limit: Math.max(1, limit), quiet: 0 };
}

// Adjust admission, never kill or repeat a running test. A slot finishing
// wakes the queue immediately, even between CPU samples.
function reportLimit(limit, { cpu, memory, game }) {
  console.log('[test-load] ' + (limit ? 'limit ' + limit : 'paused') +
    ' (CPU ' + Math.round(cpu) + '%, RAM ' + Math.round(memory) + '%' + (game ? ', League of Legends' : '') + ')');
}

export async function schedule(items, work, options = {}) {
  const queue = [...items];
  const capacity = options.capacity ?? Math.min(availableParallelism() - 2, Number(process.env.OMNI_TEST_JOBS) || 4);
  const max = Math.max(1, Math.floor(Math.min(4, capacity, Number(options.max) || 4, queue.length)));
  const { browser = () => false, sample = monitor(max), interval = 3000, signal, change = reportLimit } = options;
  let state = { limit: 1, quiet: 0 }, active = 0, browsers = 0, next = 0, wake, failure;
  let reported = 0;
  const notify = () => wake?.();
  signal?.addEventListener('abort', notify);
  try {
    while (queue.length || active) {
      if (!failure && !signal?.aborted && queue.length && performance.now() >= next) {
        const load = await sample();
        const updated = adjust(state, load, max);
        // A prolonged pause is intentional. Keep the parent watchdog informed.
        if (updated.limit !== state.limit || (!next && load.game) || (!updated.limit && performance.now() - reported >= 30_000)) {
          change(updated.limit, load);
          reported = performance.now();
        }
        state = updated;
        next = performance.now() + interval;
      }
      while (!failure && !signal?.aborted && active < state.limit && queue.length) {
        const i = browsers < 2 ? 0 : queue.findIndex(item => !browser(item));
        if (i < 0) break;
        const [item] = queue.splice(i, 1), heavy = browser(item);
        active++;
        if (heavy) browsers++;
        Promise.resolve().then(() => work(item)).catch(error => { failure = error; }).finally(() => {
          active--;
          if (heavy) browsers--;
          notify();
        });
      }
      if (!active) {
        if (failure) throw failure;
        signal?.throwIfAborted();
        if (!queue.length) break;
      }
      await new Promise(resolve => {
        const timer = queue.length && !signal?.aborted && !failure ? setTimeout(resolve, Math.max(1, next - performance.now())) : null;
        wake = () => { clearTimeout(timer); resolve(); };
      });
    }
  } finally { signal?.removeEventListener('abort', notify); }
  if (failure) throw failure;
  signal?.throwIfAborted();
}
