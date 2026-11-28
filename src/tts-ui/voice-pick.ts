/**
 * Choosing tiles in an engine's voice list (Gemini, ElevenLabs), as 음성 목록 and Irodori's presets are chosen: a click
 * picks one, Ctrl/⌘, the tile's checkbox or 다중선택 adds or takes one, Shift takes the run from the tile clicked
 * before to this one (added to what is chosen; a second Shift+click stretches the same run).
 */
export interface VoicePick { selected: Set<string>; multi: boolean; anchor: string }

export const newVoicePick = (): VoicePick => ({ selected: new Set<string>(), multi: false, anchor: '' });

/**
 * One click (or Enter/Space) on a tile. True when it fell on the only one chosen and changed nothing: the caller's
 * to act on (a card choosing its voice takes it).
 */
export function pickVoiceTile(pick: VoicePick, key: string, visible: readonly { key: string }[], event: MouseEvent | KeyboardEvent): boolean {
  const from = event.shiftKey ? visible.findIndex(v => v.key === pick.anchor) : -1, to = visible.findIndex(v => v.key === key);
  if (from >= 0 && to >= 0) {
    for (const v of visible.slice(Math.min(from, to), Math.max(from, to) + 1)) pick.selected.add(v.key);
    return false;
  }
  // Shift with no tile clicked before: this one joins, and the next Shift+click runs from it.
  if (event.shiftKey) pick.selected.add(key);
  else if (pick.multi || event.ctrlKey || event.metaKey || event.target instanceof HTMLInputElement) { if (!pick.selected.delete(key)) pick.selected.add(key); }
  else if (pick.selected.size === 1 && pick.selected.has(key)) return true;
  else { pick.selected.clear(); pick.selected.add(key); }
  pick.anchor = key;
  return false;
}

/** Shift+click would also stretch the page's text selection over the tiles between. */
export function keepShiftClickFromSelectingText(list: HTMLElement | null): void {
  list?.addEventListener('mousedown', event => { if (event.shiftKey) event.preventDefault(); });
}
