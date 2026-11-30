/**
 * The shell's lists (스타일, 캐릭터, 음악 …) drawn from what the plugin really holds. The shell draws every list the same
 * way; a `Provider` says what one list's items are and what its buttons do. A list with no provider yet still shows its
 * 1.x screen inside the frame (app.ts `OLD`).
 */
/** A tile: its name, the line under it, a badge ('' for none, '!…' for a warning), its id, and a picture if it has one. */
export type Item = [name: string, sub: string, tag: string, id: string, img?: string];
export interface Query { key: string; find: string; scope: number }

export interface ListTools {
  toast: (text: string) => void;
  redraw: () => void;
  /** Asks in the shell's small sheet; `run` only after a yes. */
  confirm: (question: string, run: () => Promise<void>) => void;
  /** The ids ticked while 여러 개 is on. */
  chosen: () => string[];
  /** Ends 여러 개 and forgets what was picked. */
  clear: () => void;
  /** Closes the sheet on top. */
  close: () => void;
  /** Saves text as a file on the reader's device. */
  save: (text: string, name: string) => void;
  /** Lets the reader pick one file. */
  file: (accept: string) => Promise<File | null>;
}

export interface Provider {
  items: (query: Query) => Item[];
  /** A tile was tapped: true when the list handled it itself (a folder was entered). */
  pick?: (id: string) => boolean;
  /** The edit sheet is opening for this id (or for the list's "새 …" label). */
  open?: (id: string) => void;
  /** A button under the list (`<id> · 듣기`), in its ⋯ menu, or in the 여러 개 bar. */
  act: (name: string, tools: ListTools) => boolean;
  /** A button of the edit sheet. */
  sheetAct?: (name: string, tools: ListTools) => boolean;
  title?: () => string;
  foot?: () => [string, string?][];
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
