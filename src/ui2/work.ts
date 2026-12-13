import type { Ui } from './sheets';

/**
 * The small sheet for a job that touches many things at once (moving the rosters, clearing what nobody uses): it asks
 * first, saying what will and will not happen; on a yes it shows the job as it goes (a bar, what it is on now, each
 * thing done or not, as a line), and at the end what came of it. Between steps the job yields to the page, so the
 * window draws and stays usable however long the job is. Closing the sheet does not stop a job: its end is a toast.
 */
export interface WorkLog {
  /** Before the `at`th of `total` steps, on `now`: the bar moves and the page draws before the step runs. */
  step: (at: number, total: number, now: string) => Promise<void>;
  ok: (text: string) => void;
  bad: (text: string) => void;
}
export interface WorkSpec {
  title: string;
  question: string;
  /** What will and will not happen, a line each. */
  lines: string[];
  /** The yes button's words; the job's tone (a delete is `bad`). */
  go: string;
  tone?: 'pri' | 'bad';
  /** The job; its answer is the sentence said at the end. */
  run: (log: WorkLog) => Promise<string>;
  /** After the job, whatever came of it (a list read again). */
  then?: () => void;
  /** The button already said what to do (and `undo` takes it back): the job starts with no question first. */
  straight?: boolean;
  /** A way back beside 닫기 once the job is done, offered while `ready` (the job changed something). */
  undo?: { go: string; ready: () => boolean; run: () => Promise<string> };
  /** Opened over a sheet the job belongs to: 닫기 goes back to that sheet, not out of every sheet. */
  over?: boolean;
  /** Once the sheet is closed (닫기, or 취소 before it began): what was waiting behind this job is asked next. */
  after?: () => void;
  /**
   * A second yes beside the first, for the change without the long part of it (the place changed, nothing moved):
   * done at once with the sheet closed, and its answer said in a toast.
   */
  skip?: { go: string; run: () => Promise<string> };
}
type State = 'ask' | 'run' | 'done';
interface Job { spec: WorkSpec; state: State; at: number; total: number; now: string; log: Array<{ ok: boolean; text: string }>; end: string }

let job: Job | null = null;
let ui: Ui | null = null;
const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
// A short wait, not an animation frame: a hidden window gets no frames, and the job must still go on.
const breathe = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 16));

export function askWork(on: Ui, spec: WorkSpec): void {
  if (job?.state === 'run') { on.toast('하던 일이 끝난 뒤에 해 주세요'); return; }
  ui = on;
  job = { spec, state: 'ask', at: 0, total: 0, now: '', log: [], end: '' };
  on.openSheet('work', spec.title);
  if (spec.straight) void start(job, on);
}

export function workBody(): string {
  if (!job) return '';
  const { spec, state, at, total, now, log, end } = job;
  if (state === 'ask') return `<p class="workq">${esc(spec.question)}</p><div class="card lines worklines">${spec.lines.map(line => `<div class="hit">${esc(line)}</div>`).join('')}</div>`;
  const share = total ? Math.round((Math.min(at, total) / total) * 100) : 0;
  const head = state === 'run' ? `<p class="workq">${esc(now || '준비하는 중…')}</p>` : `<p class="workq">${esc(end)}</p>`;
  const bar = `<div class="workbar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${Math.min(at, total)}"><i style="width:${state === 'done' ? 100 : share}%"></i></div><p class="hint">${state === 'done' ? '끝났어요' : `${Math.min(at, total)} / ${total}`}</p>`;
  // Newest first: what just happened is where the eye is, however long the list.
  const lines = log.length ? `<div class="card lines worklog">${log.slice().reverse().slice(0, 200).map(row => `<div class="hit${row.ok ? '' : ' bad'}"><b>${row.ok ? '✓' : '✕'}</b>${esc(row.text)}</div>`).join('')}</div>` : '';
  return head + bar + lines;
}
export function workFoot(): [string, string?][] | undefined {
  if (!job) return undefined;
  if (job.state === 'ask') return [['취소'], ...(job.spec.skip ? [[job.spec.skip.go] as [string]] : []), [job.spec.go, job.spec.tone || 'pri']];
  if (job.state === 'done') return job.spec.undo?.ready() ? [[job.spec.undo.go], ['닫기', 'pri']] : [['닫기', 'pri']];
  return [];
}

/** A button of the sheet: 취소, the yes, 닫기. */
export function workAct(name: string): boolean {
  if (!job || !ui) return false;
  // `after` once the sheet is gone: it may open the next one, which must not be closed with this.
  const next = (spec: WorkSpec): void => { if (spec.after) setTimeout(spec.after, 0); };
  if (name === '취소' && job.state === 'ask') { const spec = job.spec; job = null; ui.closeLayer('back'); next(spec); return true; }
  const close = (on: Ui, spec: WorkSpec): void => on.closeLayer(spec.over ? 'back' : 'sheet');
  if (name === '닫기') { const spec = job.spec; close(ui, spec); next(spec); return true; }
  if (job.state === 'done' && job.spec.undo && name === job.spec.undo.go && job.spec.undo.ready()) {
    const on = ui, spec = job.spec;
    void spec.undo!.run().then(said => { close(on, spec); on.toast(said); on.redraw(); }, error => on.toast(String((error as Error)?.message || error).slice(0, 140)));
    return true;
  }
  if (job.state === 'ask' && job.spec.skip && name === job.spec.skip.go) {
    const on = ui, spec = job.spec;
    job = null; on.closeLayer('back');
    void spec.skip!.run().then(said => { on.toast(said); try { spec.then?.(); } catch { /* read again on the next visit */ } next(spec); },
      error => { on.toast(String((error as Error)?.message || error).slice(0, 140)); next(spec); });
    return true;
  }
  if (name === job.spec.go && job.state === 'ask') { void start(job, ui); return true; }
  return false;
}

async function start(mine: Job, on: Ui): Promise<void> {
  mine.state = 'run';
  on.redraw();
  const log: WorkLog = {
    step: async (at, total, now) => { mine.at = at; mine.total = total; mine.now = now; on.redraw(); await breathe(); },
    ok: text => { mine.log.push({ ok: true, text }); },
    bad: text => { mine.log.push({ ok: false, text }); },
  };
  try { mine.end = await mine.spec.run(log); }
  catch (error) { mine.end = `멈췄어요 · ${String((error as Error)?.message || error).slice(0, 120)}`; mine.log.push({ ok: false, text: mine.end }); }
  mine.at = mine.total; mine.state = 'done';
  try { mine.spec.then?.(); } catch { /* the list is read again on its next visit */ }
  on.redraw();
  // The sheet may have been closed meanwhile: the end is said anyway.
  on.toast(mine.end);
}
