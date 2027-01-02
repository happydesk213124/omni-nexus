// Older installs keep the stock 180 s in their shared LLM profile. Resolve it
// for image tagging only, so connection checks and voice features keep theirs.
export function taggingTimeoutSeconds(saved?: number): number {
  const seconds = Number(saved);
  return Number.isFinite(seconds) && seconds > 0 && seconds !== 180 ? seconds : 1_200;
}

export const TAGGING_IDLE_SECONDS = 180;
export const INLAY_SAVE_SECONDS = 120;
// Shared by the roster and asset lookups before a main chat request can proceed.
export const INLINE_STATE_BUDGET_MS = 30_000;
export const ROSTER_WRITE_WAIT_MS = 300_000;
export const IMAGE_IDLE_MS = 60_000;
export const BAKE_ATTEMPTS = 10;
