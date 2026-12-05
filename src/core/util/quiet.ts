/**
 * The reader's hands. A step in 옴니 뷰어 (Enter, a tap) says so here, and work that can wait (a voice written to
 * the cache, a picture put on the bot, a store saved) waits for them to rest: on a phone the plugin shares one thread
 * and one line of host calls with the page, so a write landing between two steps is a step that comes late.
 * What waits is held in memory meanwhile, so the wait is always capped: it is never put off for good.
 */
let last = 0;

/** The reader just did something that must feel instant. */
export function touched(): void { last = Date.now(); }

/** The reader put it down (옴니 뷰어 closed): what waited may go at once. */
export function rested(): void { last = 0; }

/** Whether the reader has acted within `ms`. */
export const stepping = (ms = 1500): boolean => Date.now() - last < ms;

/** Resolves once the reader has left the keys alone for `ms`: at once when they have, and never later than `cap`. */
export async function quiet(ms = 1500, cap = 20_000): Promise<void> {
  const from = Date.now();
  for (;;) {
    const left = last + ms - Date.now();
    if (left <= 0 || Date.now() - from >= cap) return;
    await new Promise<void>(resolve => setTimeout(resolve, Math.min(left, 500)));
  }
}
