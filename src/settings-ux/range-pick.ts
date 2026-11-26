/**
 * Shift and Ctrl on a grid of tiles (캐릭터, 스타일 프리셋), as in a file window. Shift+click picks every tile shown from
 * the anchor to the clicked one and lets the rest go; with Ctrl (⌘) as well, that run is added to what is picked.
 * Ctrl+click picks or unpicks one tile. Either turns 선택 on when it is off, so a keyboard needs no trip to the button.
 *
 * The anchor is the tile last tapped or Ctrl-clicked while picking. With none yet, it is the tile the tab has chosen
 * (the open character, the applied preset): the one already marked, as a file window's selected file is.
 */
export interface RangePickOptions {
  /** One grid: its tiles are clicked here. */
  list: HTMLElement;
  tileAt(target: Element): HTMLElement | null;
  /** The tiles shown now (not filtered out, not in another folder), in the order they are shown. */
  shown(): HTMLElement[];
  selecting(): boolean;
  /** Turns 선택 on. */
  start(): void;
  isPicked(tile: HTMLElement): boolean;
  setPicked(tile: HTMLElement, on: boolean): void;
  chosen(): HTMLElement | null | undefined;
}

export function bindRangePick(o: RangePickOptions): () => void {
  let anchor: HTMLElement | null = null;
  const click = (event: MouseEvent) => {
    const tile = o.tileAt(event.target as Element);
    if (!tile) return;
    const range = event.shiftKey, more = event.ctrlKey || event.metaKey;
    // A plain tap is the tab's own (it picks while 선택 is on): the next run starts from it.
    if (!range && !more) { anchor = o.selecting() ? tile : null; return; }
    const shown = o.shown(), at = shown.indexOf(tile);
    if (at < 0) return;
    event.preventDefault(); event.stopImmediatePropagation();
    // Picking was off: whatever was tapped the last time it was on is no anchor now.
    if (!o.selecting()) { anchor = null; o.start(); }
    if (!range) { o.setPicked(tile, !o.isPicked(tile)); anchor = tile; return; }
    const chosen = o.chosen();
    const from = anchor && shown.includes(anchor) ? anchor : chosen && shown.includes(chosen) ? chosen : tile;
    const start = shown.indexOf(from), lo = Math.min(start, at), hi = Math.max(start, at);
    for (const [i, other] of shown.entries()) {
      const inside = i >= lo && i <= hi;
      if (inside ? !o.isPicked(other) : !more && o.isPicked(other)) o.setPicked(other, inside);
    }
    // The run's start stays the anchor: a second Shift+click stretches or shrinks the same run.
    anchor = from;
  };
  // Shift+click would also stretch the page's text selection over the tiles between.
  const down = (event: MouseEvent) => { if (event.shiftKey && o.tileAt(event.target as Element)) event.preventDefault(); };
  o.list.addEventListener('click', click, true);
  o.list.addEventListener('mousedown', down);
  return () => { o.list.removeEventListener('click', click, true); o.list.removeEventListener('mousedown', down); };
}
