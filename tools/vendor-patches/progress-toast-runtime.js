  const nxProgress = { nodes: null, cache: {}, run: null, timer: null, pending: null, dirty: false, disposed: false };
  let nxScenePreparation = null, nxScenePreparationSequence = 0;
  async function nxWithScenePreparation(work, kind = 'scene') {
    if (nxProgress.disposed || t.unloading || t._nxHostInspectOpen) return work();
    const previous = t.jobProgress;
    // Keep an existing generation's actual progress visible on duplicate clicks.
    if (!nxScenePreparation && previous && ['queued', 'tagging', 'generating', 'running'].includes(previous.state)) return work();
    const preparation = nxScenePreparation || (nxScenePreparation = {
      previous, users: 0, job: { state: 'preparing', kind, toastRun: 'prepare:' + (++nxScenePreparationSequence) },
    });
    preparation.users++;
    // Start painting before scope/lore reads, without making the request wait
    // for SafeDOM. Nested floating-viewer/footer dispatch shares one toast.
    void syncProgressToast().catch(error => Pe('progress prepare', error));
    try { return await work(); }
    finally {
      if (--preparation.users === 0 && nxScenePreparation === preparation) {
        nxScenePreparation = null;
        // A rejected/stale click must not resurrect the previous completion.
        if (t.jobProgress === preparation.previous) t.jobProgress = null;
        void syncProgressToast().catch(error => Pe('progress prepare end', error));
      }
    }
  }
  function nxProgressWake(ms) {
    if (nxProgress.timer) clearTimeout(nxProgress.timer);
    nxProgress.timer = null;
    if (ms == null || nxProgress.disposed) return;
    nxProgress.timer = setTimeout(() => {
      nxProgress.timer = null;
      syncProgressToast().catch(error => Pe('progress toast', error));
    }, Math.max(1, ms));
  }
  // The card is one of the plugin's toast lane (src/services/host-toasts.ts): one column, one look, at the corner the
  // 진행 알림 › 자리 setting names, which the lane reads from here.
  globalThis.__OMNI_TOAST_ANCHOR__ = () => nxToastAnchor();
  const nxLane = () => globalThis.__OMNI_TOASTS__;
  async function destroyProgressToast() {
    nxProgressWake(null);
    const shown = nxProgress.nodes;
    nxProgress.nodes = null;
    nxProgress.cache = {};
    nxProgress.run = null;
    t._progressToastRoot = null;
    t._progressToastShown = false;
    if (shown) await nxLane()?.hide('job');
  }
  async function nxDisposeProgressToast() {
    nxProgress.disposed = true;
    nxProgressWake(null);
    try { await nxProgress.pending; } catch {}
    await destroyProgressToast();
  }
  async function nxProgressVisible(visible) {
    if (visible || !nxProgress.nodes) return;
    nxProgress.nodes = null;
    nxProgress.cache = {};
    t._progressToastShown = false;
    await nxLane()?.hide('job');
  }
  async function nxProgressRender(view) {
    const lane = nxLane();
    if (!lane || nxProgress.disposed) return;
    const tone = { busy: 'busy', success: 'ok', error: 'error', muted: 'info' }[view.tone] || 'info';
    // A bar only for counted work (an estimate showed a bar a quarter full that meant nothing).
    const card = { title: view.title, detail: view.detail, clock: view.clock, tone, ratio: view.showRail && view.measured ? view.ratio : null };
    const said = JSON.stringify(card);
    if (nxProgress.cache.card !== said) { nxProgress.cache.card = said; await lane.show('job', card); }
    nxProgress.nodes = true;
    t._progressToastShown = true;
  }
  async function nxProgressFlush() {
    nxProgressWake(null);
    const setting = t.backendSettings?.card?.progress_toast;
    if (![true, 1, 'true', '1'].includes(setting)) {
      if (nxProgress.nodes || nxProgress.run) await destroyProgressToast();
      return;
    }
    const now = Date.now();
    const job = nxScenePreparation && t.jobProgress === nxScenePreparation.previous ? nxScenePreparation.job : t.jobProgress;
    let run = nxProgress.run;
    if (job) {
      const key = String(job.toastRun || job.jobId || job.kind || 'job');
      const view = globalThis.__INLAY_VIEWER_CORE__.progressToastView(job);
      if (!run || run.key !== key || (run.terminal && !view.terminal)) {
        const handoff = run?.job?.state === 'preparing' && !view.terminal;
        run = nxProgress.run = { key, started: handoff ? run.started : now, terminal: false, until: 0,
          shown: handoff ? run.shown : false, immediate: job.state === 'preparing' || handoff, expired: false, job };
      }
      if (!run.terminal) run.job = { ...job };
      if (view.terminal && !run.terminal) {
        run.job = { ...job };
        run.terminal = true;
        run.until = now + (view.tone === 'error' ? 6000 : 1800);
        // Tiny operations should not flash a completion toast; errors always surface.
        if (!run.shown && now - run.started < 450 && view.tone !== 'error') run.expired = true;
      }
    } else if (run && !run.terminal) {
      nxProgress.run = run = null;
    }
    if (!run || run.expired || (run.terminal && now >= run.until)) {
      if (run) run.expired = true;
      await nxProgressVisible(false);
      return;
    }
    if (!run.terminal && !run.immediate && now - run.started < 450) {
      await nxProgressVisible(false);
      nxProgressWake(450 - (now - run.started));
      return;
    }
    const view = globalThis.__INLAY_VIEWER_CORE__.progressToastView(run.job, now - run.started);
    await nxProgressRender(view);
    run.shown = !!nxProgress.nodes;
    // This is the only toast timer. Idle has none; elapsed time changes every 5s.
    nxProgressWake(run.terminal ? run.until - Date.now() : 5000 - ((Date.now() - run.started) % 5000));
  }
  function syncProgressToast() {
    if (nxProgress.disposed) return Promise.resolve();
    nxProgress.dirty = true;
    if (!nxProgress.pending) {
      // Serialize SafeDOM writes and retain updates that arrive during an await.
      nxProgress.pending = Promise.resolve().then(async () => {
        while (nxProgress.dirty && !nxProgress.disposed) {
          nxProgress.dirty = false;
          await nxProgressFlush();
        }
      }).finally(() => { nxProgress.pending = null; });
    }
    return nxProgress.pending;
  }
