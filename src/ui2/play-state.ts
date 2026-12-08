/**
 * What a list tile's ▶ shows while it is heard: a spinner while the sound is fetched or the voice is made (a press with
 * nothing to show for a second or two read as a press that did nothing), ■ while it plays. Keyed `<list>:<id>`.
 */
export type PlayState = '' | 'loading' | 'playing';
const busy = new Map<string, PlayState>();
let changed: () => void = () => {};

export function onPlayState(redraw: () => void): void { changed = redraw; }
export const playStateOf = (key: string): PlayState => busy.get(key) || '';
/**
 * One sound of a list at a time: a ▶ pressed takes over from the one before, whose mark must not go on turning as if
 * it were still coming (four voices tried in a row showed four spinners, and only the last could ever be heard).
 */
export function dropPlays(list: string): void { for (const key of [...busy.keys()]) if (key.startsWith(`${list}:`)) busy.delete(key); }

/**
 * `run` is heard as `key`: loading until `playingNow` says it plays (asked a few times a second), then playing, and
 * nothing once `run` is done (or failed: its error goes on to the caller).
 */
export async function trackPlay(key: string, run: () => Promise<unknown>, playingNow?: () => boolean): Promise<void> {
  busy.set(key, 'loading');
  changed();
  const watch = playingNow ? setInterval(() => { if (busy.get(key) === 'loading' && playingNow()) { busy.set(key, 'playing'); changed(); } }, 150) : undefined;
  try { await run(); }
  finally { clearInterval(watch); busy.delete(key); changed(); }
}
