import type { StudioState } from './model';

// Metadata imports allocate new tab IDs. Repeated comic appearances are distinct editors.
function characterKeys(state: StudioState) {
  const counts = new Map<string, number>();
  const keys = new Map<string, string>();
  for (const { id, kind } of state.tabs) {
    if (kind !== 'char') continue;
    const c = state.chars[id];
    if (!c) continue;
    const person = String(c.rosterId || c.slim.cast_id || c.charName || c.slim.name || '');
    const n = counts.get(person) ?? 0;
    counts.set(person, n + 1);
    keys.set(id, JSON.stringify([person, n]));
  }
  return keys;
}

export function rememberSelection(state: StudioState): () => void {
  const before = characterKeys(state);
  const active = state.active;
  const selected = state.selChar;
  return () => {
    const after = [...characterKeys(state)];
    const match = (id: string) => after.find(([, key]) => key === before.get(id))?.[0]
      ?? after[[...before.keys()].indexOf(id)]?.[0];
    if (before.has(active)) state.active = match(active) ?? 'main';
    state.selChar = match(active) ?? match(selected) ?? state.selChar;
  };
}

// Keep only layout, never a previous picture's text or controls.
export function createPanelMemory(state: StudioState) {
  const positions = new Map<string, number>();
  const sizes = new Map<string, string>();
  const folds = new Map<string, boolean>();
  let rendered = '';
  const field = (el: HTMLTextAreaElement) => el.dataset.c || el.dataset.m || el.dataset.l;
  return (panel: HTMLElement, html: string) => {
    if (rendered) {
      if (panel.clientHeight) positions.set(rendered, panel.scrollTop);
      for (const el of panel.querySelectorAll('textarea')) {
        if (field(el) && el.style.height) sizes.set(rendered + ':' + field(el), el.style.height);
      }
      for (const sec of panel.querySelectorAll<HTMLElement>('[data-sec]')) {
        folds.set(rendered + ':' + sec.dataset.sec, sec.classList.contains('fold'));
      }
    }
    rendered = characterKeys(state).get(state.active) ?? state.active;
    panel.innerHTML = html;
    for (const el of panel.querySelectorAll('textarea')) {
      const height = sizes.get(rendered + ':' + field(el));
      if (height) el.style.height = height;
    }
    for (const sec of panel.querySelectorAll<HTMLElement>('[data-sec]')) {
      const folded = folds.get(rendered + ':' + sec.dataset.sec);
      if (folded !== undefined && state.chars[state.active]) sec.classList.toggle('fold', folded);
    }
    panel.scrollTop = positions.get(rendered) ?? 0;
  };
}
