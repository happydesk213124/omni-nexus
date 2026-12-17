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
  /** `stay`: kept on show until the next one (a step of something long). */
  toast: (text: string, stay?: boolean) => void;
  redraw: () => void;
  /** Asks in the shell's small sheet; `run` only after a yes. */
  confirm: (question: string, run: () => Promise<void>) => void;
  /** What 선택 모드 has ticked, as items: the ones ticked and everything in the folders ticked (each once). */
  chosen: () => string[];
  /** The items ticked themselves: what 삭제 removes (a ticked folder's own are not among them). */
  ticked: () => string[];
  /** The folders ticked (their ids, without `folder:`). */
  tickedFolders: () => string[];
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
  /** The sheet's foot, in place of its tab's own; undefined leaves the tab's. */
  foot?: () => [string, string?][] | undefined;
  /** The folders an item can be moved to, as [id, name]. A list with folders has all three. */
  folders?: () => [string, string][];
  /** Puts the items in the folder ('' takes them out of every folder). */
  move?: (ids: string[], folder: string) => Promise<void>;
  /** Makes a folder and resolves with its id. */
  addFolder?: (name: string) => Promise<string>;
  /** The other lists the items on show can be sent to, as [tab, what the row says] (캐릭터: 전역 캐릭터로 · 이 채팅으로): the first rows of the ⋯ sheet. */
  sendTo?: () => [number, string][];
  /** Whether a tile of the list on show may be set down on that tab (캐릭터: 전역 캐릭터 from a chat's, 이 채팅 from the shared ones). */
  tabTakes?: (scope: number) => boolean;
  /** Takes the items to that tab's list, and resolves with what to say. */
  toTab?: (ids: string[], scope: number) => Promise<string>;
  /** The tiles dragged onto another take its place, together and in the order they had: a list whose order is its own. */
  reorder?: (ids: string[], onto: string) => Promise<void>;
  /** The ids of the items in a folder: a list whose folders 선택 모드 can tick has this and `dropFolders`. */
  within?: (folder: string) => string[];
  /** Removes the folders themselves. What was in them is not removed: it comes out. */
  dropFolders?: (folders: string[]) => Promise<void>;
  /** 활성화: whether an item is in use (undefined for a tile with no such switch). A list with the switch has `setOn` too. */
  isOn?: (id: string) => boolean | undefined;
  setOn?: (ids: string[], on: boolean) => Promise<void>;
  /** What a tile's ▶ shows: a spinner while it loads, ■ while it plays (play-state.ts). */
  playState?: (id: string) => '' | 'loading' | 'playing';
}

/**
 * `all` with the rows named `ids` taken out and put back together where `onto` is: after it when they came from
 * before it, before it otherwise (a tile dragged takes the place of the one it is set down on). null when nothing moves.
 */
export function placed<T>(all: readonly T[], idOf: (row: T) => string, ids: readonly string[], onto: string): T[] | null {
  const moving = new Set(ids), to = all.findIndex(row => idOf(row) === onto), first = all.findIndex(row => moving.has(idOf(row)));
  if (to < 0 || first < 0 || moving.has(onto)) return null;
  const taken = all.filter(row => moving.has(idOf(row))), rest = all.filter(row => !moving.has(idOf(row)));
  const at = rest.findIndex(row => idOf(row) === onto) + (first < to ? 1 : 0);
  return [...rest.slice(0, at), ...taken, ...rest.slice(at)];
}
/** What 선택 모드's 삭제 asks: the items ticked are removed; a folder ticked is removed and what is in it comes out. */
export function deleteAsk(what: string, items: number, folders: number, unit = '개'): string {
  const out = '안의 것은 지우지 않고 밖으로 나와요';
  if (!folders) return `고른 ${what} ${items}${unit} 지우기`;
  if (!items) return `폴더 ${folders}개 지우기 (${out})`;
  return `고른 ${what} ${items}${unit}와 폴더 ${folders}개 지우기 (폴더 ${out})`;
}
/** Where the name of a folder being made is typed (kept by the shell like any field). */
export const NEW_FOLDER = 'ui-new-folder';
export const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, mark => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[mark]!));

/** The sheet that moves items: every folder as a row to tap, and a place to make one. */
/**
 * A pick sheet's head: what is picked and how many (markup, already escaped), with 전체 선택 at its right. ○ until
 * every one is ticked, ✓ then; a press ticks them all, or unticks them all when they all are (`act`: what it sends).
 */
export const pickHead = (hint: string, all: boolean, act: string): string => `<div class="pickhead"><p class="hint">${hint}</p><button class="btn sm${all ? ' pri' : ''}" data-act="${esc(act)}" aria-pressed="${all}">${all ? '✓' : '○'} 전체 선택</button></div>`;

export function moveBody(provider: Provider, typed: unknown, onlyNew = false): string {
  // 새 폴더 from the ⋯ menu: nothing is being moved, so only the name is asked.
  if (onlyNew) return `<section><h2>새 폴더</h2><div class="card"><div class="row col"><div class="name"><span>이름</span></div><div class="ctl"><input class="field" data-in="${NEW_FOLDER}" placeholder="폴더 이름" value="${esc(typed)}"><button class="btn sm pri" data-act="새 폴더 만들기">만들기</button></div></div></div></section>`;
  const rows: [string, string][] = [['', '폴더 밖으로'], ...(provider.folders?.() || [])];
  // A list that has another list to send to (캐릭터) names it first; the folders come under it.
  const lists = provider.toTab ? provider.sendTo?.() || [] : [];
  return (lists.length ? `<section><h2>다른 목록</h2><div class="card">${lists.map(([tab, name]) => `<div class="row tap" data-act="탭으로:${tab}"><div class="name"><span>${esc(name)}</span></div></div>`).join('')}</div></section>` : '')
    + `<section><h2>${lists.length ? '폴더' : '옮길 곳'}</h2><div class="card">${rows.map(([id, name]) => `<div class="row tap" data-act="폴더로:${esc(id)}"><div class="name"><span>${esc(name)}</span></div></div>`).join('')}</div></section>`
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
