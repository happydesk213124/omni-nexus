/**
 * The shell's lists (스타일, 캐릭터, 음악 …) drawn from what the plugin really holds. The shell draws every list the same
 * way; a `Provider` says what one list's items are and what its buttons do. A list with no provider yet still shows its
 * 1.x screen inside the frame (app.ts `OLD`).
 */
/** A tile: its name, the line under it, a badge ('' for none, '!…' for a warning), its id, and a picture if it has one. */
/** corner: a chip at the tile's top right (a style's model). blurb: words in a tile with no picture, in place of its letter (a song's feel). */
export type Item = [name: string, sub: string, tag: string, id: string, img?: string, corner?: string, blurb?: string];
export interface Query { key: string; find: string; scope: number }

export interface ListTools {
  toast: (text: string) => void;
  redraw: () => void;
  /** Asks in the shell's small sheet; `run` only after a yes. */
  confirm: (question: string, run: () => Promise<void>) => void;
  /** The ids ticked while 선택 모드 is on. */
  chosen: () => string[];
  /** Ends 선택 모드 and forgets what was picked. */
  clear: () => void;
  /** Closes the sheet on top. */
  close: () => void;
  /** Saves text as a file on the reader's device. */
  save: (text: string, name: string) => void;
  /** Lets the reader pick one file. */
  file: (accept: string) => Promise<File | null>;
  /** What is typed in a field the list drew itself (by the field's name). */
  typed: (field: string) => unknown;
  /** Turns the list to one of its tabs (전체 · 여 · 남 …), nothing picked. Optional: not every caller's lists have tabs. */
  scope?: (at: number) => void;
}

export interface Provider {
  items: (query: Query) => Item[];
  /** A tile was tapped: true when the list handled it itself (a folder was entered). */
  pick?: (id: string) => boolean;
  /** The edit sheet is opening for this id (or for the list's "새 …" label). */
  open?: (id: string) => void;
  /** A button under the list (`<id> · 듣기`), in its ⋯ menu, or in the 선택 모드 bar. */
  act: (name: string, tools: ListTools) => boolean;
  /** A button of the edit sheet. */
  sheetAct?: (name: string, tools: ListTools) => boolean;
  /** A button of one item's ⋯ sheet, for a list whose items have no folders to move to. */
  itemAct?: (name: string, id: string, tools: ListTools) => boolean;
  title?: () => string;
  foot?: () => [string, string?][];
  /** The folders an item can be moved to, as [id, name]. A list with folders has all three. */
  folders?: () => [string, string][];
  /** Puts the items in the folder ('' takes them out of every folder). */
  move?: (ids: string[], folder: string) => Promise<void>;
  /** Makes a folder and resolves with its id. */
  addFolder?: (name: string) => Promise<string>;
  /** A tile dragged onto another takes its place: a list whose order is its own (스타일). */
  reorder?: (id: string, onto: string) => Promise<void>;
  /** What a tile's ▶ shows: a spinner while it loads, ■ while it plays (play-state.ts). */
  playState?: (id: string) => '' | 'loading' | 'playing';
}

/** Where the name of a folder being made is typed (kept by the shell like any field). */
export const NEW_FOLDER = 'ui-new-folder';
const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, mark => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[mark]!));

/** The sheet that moves items: every folder as a row to tap, and a place to make one. */
export function moveBody(provider: Provider, typed: unknown, onlyNew = false): string {
  // 새 폴더 from the ⋯ menu: nothing is being moved, so only the name is asked.
  if (onlyNew) return `<section><h2>새 폴더</h2><div class="card"><div class="row col"><div class="name"><span>이름</span></div><div class="ctl"><input class="field" data-in="${NEW_FOLDER}" placeholder="폴더 이름" value="${esc(typed)}"><button class="btn sm pri" data-act="새 폴더 만들기">만들기</button></div></div></div></section>`;
  const rows: [string, string][] = [['', '폴더 밖으로'], ...(provider.folders?.() || [])];
  return `<section><h2>옮길 곳</h2><div class="card">${rows.map(([id, name]) => `<div class="row tap" data-act="폴더로:${esc(id)}"><div class="name"><span>${esc(name)}</span></div></div>`).join('')}</div></section>`
    + (provider.addFolder ? `<section><h2>새 폴더</h2><div class="card"><div class="row col"><div class="name"><span>이름</span></div><div class="ctl"><input class="field" data-in="${NEW_FOLDER}" placeholder="폴더 이름" value="${esc(typed)}"><button class="btn sm pri" data-act="새 폴더로">만들어 옮기기</button></div></div></div></section>` : '');
}

export function saveFile(text: string, name: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function pickFile(accept: string): Promise<File | null> {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = accept; input.style.display = 'none';
    input.addEventListener('change', () => { resolve(input.files?.[0] ?? null); input.remove(); });
    document.body.append(input); input.click();
  });
}
