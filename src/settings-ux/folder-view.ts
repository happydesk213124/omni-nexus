import { uuid } from '../core/util/text';
import { FOLDER_LOOK_FIELDS, folderOf, moveToFolder, reorderIds, type FolderLookField, type LookFolder } from '../domain/character/folders';
import { bindTileDrag } from './tile-drag';
import { bindMenu } from './menu';

/**
 * 폴더 over a grid of tiles (캐릭터, 스타일 프리셋), as in a file window: folders stand first in the grid and open on a
 * tap, a path bar leads back to 전체, and a tile is filed by dragging it onto a folder (or onto 전체, out of one).
 * Dragged between two tiles it is set down there instead: the order of the tiles, and of the folders, is the user's.
 * With no folder made, nothing of this shows: the grid is as it always was.
 */
export interface FolderViewOptions {
  /** Which list this is: the folder left open is remembered by it across repaints. */
  key: string;
  list: HTMLElement;
  /** The path bar's own element, above the list. */
  path: HTMLElement;
  tiles: () => HTMLElement[];
  idOf: (tile: HTMLElement) => string;
  nameOf: (tile: HTMLElement) => string;
  load: () => Promise<LookFolder[]>;
  save: (folders: LookFolder[]) => Promise<LookFolder[]>;
  /** A character folder: its sheet has the looks its members share. */
  looks: boolean;
  /** A search is on: it looks through every folder, and the folders step aside. */
  searching: () => boolean;
  /** Tiles picked in 선택 mode: dragging one of them moves them all. */
  picked?: () => string[];
  /** After every paint: what is shown changed (a folder opened, a tile filed). */
  painted?: () => void;
  /**
   * The tiles may be reordered. `css`: their order is ours to draw (`saved` ids first, the rest as the list has them);
   * otherwise the list's own order is the order, and `save` rewrites it.
   */
  order?: { css: boolean; saved: () => string[]; save: (ids: string[]) => Promise<void> };
  /** Somewhere else in the list a tile may be dropped (전역 로스터's folder in a chat's grid): what a drop there does. */
  dropInto?: { selector: string; drop: (ids: string[]) => void };
  /**
   * A bot's character folders: a folder may keep its people in plugin storage (`folder`: the sheet asks; `all`: the
   * 대시보드 already keeps everyone there, so the sheet only says so). Absent: no such choice (전역 로스터, presets).
   */
  storeChoice?: () => 'folder' | 'all';
  /** A tile's menu: a finger held it where it was. */
  itemMenu?: (tile: HTMLElement, x: number, y: number) => void;
  noun: string;
}
export interface FolderView {
  refresh(): Promise<void>;
  paint(): void;
  folders(): LookFolder[];
  /** The tiles shown now (not filtered out, not in another folder), in the order they are shown. */
  shown(): HTMLElement[];
  current(): string;
  open(id: string): void;
  move(ids: readonly string[], folderId: string): Promise<void>;
  create(): Promise<void>;
  /** Ask which folder (or 폴더 밖) and move there. */
  choose(ids: readonly string[]): Promise<void>;
  dispose(): void;
}
const opened = new Map<string, string>();
const LOOK_LABELS: Record<FolderLookField, string> = { appearance: '외형 태그', hair_color: '머리', hair_style: '스타일', eye_color: '눈색·눈 형태', height: '키', age: '나이', attire: '상의', bottoms: '하의', accessories: '무기·기타' };
const esc = (value: string): string => value.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export function mountFolderView(o: FolderViewOptions): FolderView {
  let folders: LookFolder[] = [], disposed = false;
  const current = () => opened.get(o.key) || '';
  const open = (id: string) => { opened.set(o.key, id); paint(); };
  const persist = async (next: LookFolder[]) => { folders = await o.save(next); paint(); };

  /** The tiles in the order they are shown: the saved order first where it is ours to draw, else as the list has them. */
  const ordered = (): HTMLElement[] => {
    const tiles = o.tiles();
    if (!o.order?.css) return tiles;
    const rank = new Map(o.order.saved().map((id, i) => [id, i]));
    return tiles.map((tile, i) => ({ tile, at: rank.get(o.idOf(tile)) ?? rank.size + i })).sort((a, b) => a.at - b.at).map(row => row.tile);
  };
  /** The scrolling box the list sits in: a repaint (folder tiles redrawn, the choice moved) must leave it where it was. */
  const scroller = (): HTMLElement | null => o.list.closest<HTMLElement>('.preset-mid') || o.list.parentElement;
  function paint(): void {
    if (disposed) return;
    const box = scroller(), top = box?.scrollTop ?? 0;
    try { draw(); } finally {
      if (box && box.scrollTop !== top) box.scrollTop = top;
      // Once more after layout: a tile the repaint chose may have been scrolled to.
      if (box) requestAnimationFrame(() => { if (box.isConnected && box.scrollTop !== top && !box.dataset.nxScrolling) box.scrollTop = top; });
    }
  }
  function draw(): void {
    for (const old of o.list.querySelectorAll('[data-ux-folder]')) old.remove();
    const tiles = o.tiles(), here = folders.find(f => f.id === current());
    if (current() && !here) opened.set(o.key, '');
    const searching = o.searching(), ids = new Set(tiles.map(o.idOf));
    for (const tile of tiles) {
      const home = folderOf(folders, o.idOf(tile));
      tile.classList.toggle('nx-folder-out', !searching && (here ? home?.id !== here.id : !!home));
      // Upstream draws the preset tiles draggable (its own reorder): every drag here is tile-drag's.
      if (tile.draggable) tile.draggable = false;
    }
    // Folders first, then the tiles as arranged: drawn by `order`, so no card is moved in the list.
    if (o.order?.css) ordered().forEach((tile, i) => { tile.style.order = String(i); });
    if (!here && !searching) {
      const first = o.list.firstChild;
      for (const [i, f] of folders.entries()) {
        const tile = document.createElement('button');
        tile.type = 'button'; tile.className = 'preset-tile nx-folder-tile'; tile.dataset.uxFolder = f.id;
        tile.style.order = String(-100000 + i);
        const count = f.members.filter(member => ids.has(member)).length;
        tile.title = `${f.name} · ${count}개${f.memo ? ` · 메모: ${f.memo}` : ''}`;
        if (f.memo) tile.dataset.folderMemo = '1';
        tile.innerHTML = `<i aria-hidden="true">📁</i><span data-folder-name>${esc(f.name)}</span><small>${count}개</small>`;
        o.list.insertBefore(tile, first);
      }
    }
    // No folder at all: the bar is not there, and the tab looks as it did before folders.
    o.path.hidden = !folders.length;
    o.path.innerHTML = searching
      ? '<span class="nx-folder-crumbs"><b>검색 결과</b><small>모든 폴더에서 찾습니다</small></span>'
      : `<span class="nx-folder-crumbs"><button type="button" data-folder-crumb="" ${here ? '' : 'aria-current="true"'}>📁 전체</button>${here ? `<i aria-hidden="true">›</i><b data-folder-current>${esc(here.name)}</b>` : ''}</span>`
        + (here ? `<span class="nx-folder-actions"><button type="button" class="btn-ghost" data-folder-edit>폴더 수정</button><button type="button" class="btn-ghost" data-folder-delete>폴더 삭제</button></span>` : '<small class="nx-folder-tip">끌어서 폴더에 넣거나 순서 바꾸기 · 길게 누르면 메뉴</small>')
        + (here && !here.members.some(member => ids.has(member)) ? `<small class="nx-folder-tip nx-folder-empty">빈 폴더입니다. 📁 전체에서 ${esc(o.noun)}를 끌어다 놓으세요.</small>` : '');
    o.painted?.();
  }
  async function refresh(): Promise<void> { folders = await o.load().catch(() => []); paint(); }
  async function move(ids: readonly string[], folderId: string): Promise<void> {
    if (ids.length) await persist(moveToFolder(folders, ids, folderId));
  }
  const blank = (): LookFolder => ({ id: `f_${uuid()}`, name: '', members: [] });
  const countIn = (f: LookFolder): number => { const ids = new Set(o.tiles().map(o.idOf)); return f.members.filter(member => ids.has(member)).length; };
  async function create(): Promise<void> {
    const made = await folderDialog(blank(), { looks: o.looks, fresh: true, noun: o.noun, count: 0, store: o.storeChoice?.() });
    if (made && made !== 'delete') await persist([...folders, made]);
  }
  async function remove(f: LookFolder): Promise<void> {
    if (!window.confirm(`「${f.name}」 폴더를 지울까요?\n안에 있던 ${o.noun}는 지워지지 않고 📁 전체로 나옵니다.`)) return;
    if (current() === f.id) opened.set(o.key, '');
    await persist(folders.filter(row => row.id !== f.id));
  }
  async function edit(f: LookFolder): Promise<void> {
    const next = await folderDialog(f, { looks: o.looks, fresh: false, noun: o.noun, count: countIn(f), store: o.storeChoice?.() });
    if (next === 'delete') await remove(f);
    else if (next) await persist(folders.map(row => row.id === next.id ? next : row));
  }
  async function choose(ids: readonly string[]): Promise<void> {
    if (!ids.length) return;
    const target = await folderPicker(folders, o.noun);
    if (target === null) return;
    if (target === NEW_FOLDER) { const made = await folderDialog(blank(), { looks: o.looks, fresh: true, noun: o.noun, count: ids.length, store: o.storeChoice?.() }); if (made && made !== 'delete') await persist(moveToFolder([...folders, made], ids, made.id)); return; }
    await move(ids, target);
  }

  // A folder's own menu (열기 · 폴더 수정 · 폴더 삭제): a right-click, or a finger held on it.
  const menu = document.createElement('div');
  menu.className = 'nx-menu nx-folder-menu'; menu.hidden = true; menu.setAttribute('role', 'menu');
  menu.innerHTML = '<small class="nx-menu-title" data-fm-title></small><button type="button" role="menuitem" data-fm="open">열기</button><button type="button" role="menuitem" data-fm="edit">폴더 수정</button><hr><button type="button" role="menuitem" class="danger" data-fm="delete">폴더 삭제</button>';
  document.body.append(menu);
  const folderMenu = bindMenu(menu);
  let menuFor = '';
  const openMenu = (id: string, x: number, y: number) => {
    const f = folders.find(row => row.id === id);
    if (!f) return;
    menuFor = id; menu.querySelector('[data-fm-title]')!.textContent = `📁 ${f.name}`;
    folderMenu.openAt(x, y);
  };
  menu.addEventListener('click', event => {
    const action = (event.target as Element).closest<HTMLElement>('[data-fm]')?.dataset.fm, f = folders.find(row => row.id === menuFor);
    if (!action || !f) return;
    if (action === 'open') open(f.id); else if (action === 'edit') void edit(f); else void remove(f);
  });
  const context = (event: Event) => {
    const folderTile = (event.target as Element).closest<HTMLElement>('[data-ux-folder]');
    if (!folderTile) return;
    event.preventDefault(); event.stopPropagation();
    openMenu(folderTile.dataset.uxFolder || '', (event as MouseEvent).clientX, (event as MouseEvent).clientY);
  };
  const click = (event: Event) => {
    const target = event.target as Element;
    const folderTile = target.closest<HTMLElement>('[data-ux-folder]');
    if (!folderTile) return;
    event.stopPropagation();
    open(folderTile.dataset.uxFolder || '');
  };
  const pathClick = (event: Event) => {
    const target = event.target as Element, here = folders.find(f => f.id === current());
    if (target.closest('[data-folder-crumb]')) open('');
    else if (here && target.closest('[data-folder-edit]')) void edit(here);
    else if (here && target.closest('[data-folder-delete]')) void remove(here);
  };
  o.list.addEventListener('click', click, true);
  o.list.addEventListener('contextmenu', context);
  o.path.addEventListener('click', pathClick);
  const isItem = (tile: HTMLElement | null): tile is HTMLElement => !!tile && o.tiles().includes(tile);
  const itemAt = (at: Element): HTMLElement | null => { const tile = at.closest<HTMLElement>('button, [draggable]'); return isItem(tile) ? tile : null; };
  /** The tiles that move with one: all the picked when it is one of them, else itself alone. */
  const group = (tile: HTMLElement): string[] => { const id = o.idOf(tile), picked = o.picked?.() || []; return picked.includes(id) ? picked : [id]; };
  const stopDrag = bindTileDrag({
    list: o.list,
    source: target => target.closest<HTMLElement>('[data-ux-folder]') || itemAt(target),
    count: tile => tile.dataset.uxFolder ? 1 : group(tile).length,
    companions: tile => { if (tile.dataset.uxFolder) return []; const ids = new Set(group(tile)); return o.tiles().filter(other => ids.has(o.idOf(other))); },
    place: (at, x, _y, tile) => {
      const folderDragged = !!tile.dataset.uxFolder;
      // A tile onto a folder (or 📁 전체) is filed; anything between two of its own kind is set down there.
      if (!folderDragged) { const into = at.closest<HTMLElement>('[data-ux-folder], [data-folder-crumb]') || (o.dropInto ? at.closest<HTMLElement>(o.dropInto.selector) : null); if (into) return { el: into }; }
      if (o.searching()) return null;
      const over = folderDragged ? at.closest<HTMLElement>('[data-ux-folder]') : itemAt(at);
      if (!over || over === tile) return null;
      if (!folderDragged) {
        if (!o.order || group(tile).includes(o.idOf(over))) return null;
      }
      const box = over.getBoundingClientRect();
      return { el: over, side: x < box.left + box.width / 2 ? 'before' : 'after' };
    },
    drop: (tile, to) => {
      if (tile.dataset.uxFolder) {
        if (!to.side) return;
        const ids = reorderIds(folders.map(row => row.id), [tile.dataset.uxFolder], to.el.dataset.uxFolder || '', to.side);
        void persist(ids.map(id => folders.find(row => row.id === id)!).filter(Boolean));
      } else if (to.side && o.order) {
        const next = reorderIds(ordered().map(o.idOf), group(tile), o.idOf(to.el), to.side);
        void o.order.save(next).then(paint);
      } else if (o.dropInto && to.el.matches(o.dropInto.selector)) o.dropInto.drop(group(tile));
      else void move(group(tile), to.el.dataset.uxFolder ?? '');
    },
    held: (tile, x, y) => { if (tile.dataset.uxFolder) openMenu(tile.dataset.uxFolder, x, y); else o.itemMenu?.(tile, x, y); },
  });
  return {
    refresh, paint, folders: () => folders, current, open, move, create, choose,
    shown: () => ordered().filter(tile => !tile.hidden && !tile.classList.contains('nx-folder-out')),
    dispose() {
      disposed = true; stopDrag(); folderMenu.close(); menu.remove();
      o.list.removeEventListener('click', click, true); o.list.removeEventListener('contextmenu', context);
      o.path.removeEventListener('click', pathClick);
    },
  };
}

const NEW_FOLDER = '\u0000new';
export function popup(html: string, onDismiss: () => void): { box: HTMLElement; close: () => void } {
  const bg = document.createElement('div'); bg.className = 'pop-bg on nx-folder-bg';
  const box = document.createElement('div'); box.className = 'pop on nx-folder-pop'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  box.innerHTML = html;
  document.body.append(bg, box);
  const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); onDismiss(); } };
  document.addEventListener('keydown', key, true);
  bg.addEventListener('click', onDismiss);
  return { box, close: () => { document.removeEventListener('keydown', key, true); bg.remove(); box.remove(); } };
}
/** Which folder to move to: a folder's id, '' for out of every folder, NEW_FOLDER, or null when closed. */
function folderPicker(folders: readonly LookFolder[], noun: string): Promise<string | null> {
  return new Promise(resolve => {
    const dismiss = () => { close(); resolve(null); };
    const { box, close } = popup(`<div class="nx-sheet-head"><b>어느 폴더로 옮길까요?</b><button type="button" class="nx-sheet-x" data-folder-cancel aria-label="닫기">✕</button></div>`
      + `<div class="nx-sheet-body nx-folder-choices">`
      + `<button type="button" data-folder-choice=""><i aria-hidden="true">↩</i><span>📁 전체 (폴더 밖)</span></button>`
      + folders.map(f => `<button type="button" data-folder-choice="${esc(f.id)}"><i aria-hidden="true">📁</i><span>${esc(f.name)}</span></button>`).join('')
      + `<button type="button" data-folder-choice-new><i aria-hidden="true">＋</i><span>새 폴더를 만들어 넣기</span></button></div>`, dismiss);
    box.id = 'nx-folder-pick'; box.setAttribute('aria-label', `${noun} 폴더 고르기`);
    box.addEventListener('click', event => {
      const target = event.target as Element, choice = target.closest<HTMLElement>('[data-folder-choice]');
      if (choice) { close(); resolve(choice.dataset.folderChoice ?? ''); }
      else if (target.closest('[data-folder-choice-new]')) { close(); resolve(NEW_FOLDER); }
      else if (target.closest('[data-folder-cancel]')) dismiss();
    });
  });
}
const LOOK_HINTS: Record<FolderLookField, string> = { appearance: '예: slim, friendly look', hair_color: 'brown hair', hair_style: 'low ponytail', eye_color: 'brown eyes', height: '170', age: '20s', attire: '예: black nail salon apron', bottoms: '예: black pants', accessories: '예: surgical mask' };
/**
 * A folder's sheet: its name, and for a character folder the looks its members share, grouped as the character
 * editor groups them. Resolves the folder to save, 'delete' (폴더 삭제, when editing), or null when closed.
 */
function folderDialog(f: LookFolder, o: { looks: boolean; fresh: boolean; noun: string; count: number; store?: 'folder' | 'all' }): Promise<LookFolder | 'delete' | null> {
  return new Promise(resolve => {
    const input = (name: FolderLookField) => `<label class="nx-folder-field"><span>${LOOK_LABELS[name]}</span><input data-folder-field="${name}" value="${esc(f[name] || '')}" placeholder="${LOOK_HINTS[name]}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>`;
    const area = (name: FolderLookField) => `<label class="nx-folder-field wide"><span>${LOOK_LABELS[name]}</span><textarea rows="2" data-folder-field="${name}" placeholder="${LOOK_HINTS[name]}" autocapitalize="off" spellcheck="false">${esc(f[name] || '')}</textarea></label>`;
    const dismiss = () => { close(); resolve(null); };
    const { box, close } = popup(
      `<div class="nx-sheet-head"><i aria-hidden="true">📁</i><b>${o.fresh ? '새 폴더' : '폴더 수정'}</b>${o.fresh ? '' : `<small>${esc(o.noun)} ${o.count}개</small>`}<button type="button" class="nx-sheet-x" data-folder-cancel aria-label="닫기">✕</button></div>`
      + `<div class="nx-sheet-body">`
      + `<label class="nx-folder-field name"><span>폴더 이름</span><input data-folder-field="name" maxlength="80" value="${esc(f.name)}" placeholder="예: 네일샵 직원" autocomplete="off"></label>`
      + (o.looks ? `<label class="nx-folder-field memo"><span>폴더 메모 <small>어떤 캐릭터를 이 폴더에 넣을지</small></span><textarea rows="2" data-folder-field="memo" maxlength="600" placeholder="예: 네일샵에서 일하는 직원들">${esc(f.memo || '')}</textarea><small class="nx-folder-hint">적어 두면 LLM이 새 캐릭터를 만들 때 이 메모를 읽고 맞는 폴더에 넣습니다. 비워 두면 이 폴더는 LLM에게 알리지 않습니다.</small></label>` : '')
      + (o.store ? `<label class="nx-folder-field store"><span>저장 위치</span><span><input type="checkbox" data-folder-store ${o.store === 'all' || f.store === 'plugin' ? 'checked' : ''} ${o.store === 'all' ? 'disabled' : ''}> 이 폴더의 캐릭터는 플러그인 저장소에 저장</span><small class="nx-folder-store-hint">${o.store === 'all' ? '대시보드에서 모든 캐릭터를 플러그인 저장소에 두도록 정해 두었습니다.' : '봇의 로어북에 넣지 않아, 엑스트라처럼 많이 쌓이는 캐릭터를 두기 좋습니다. 봇을 내보낼 때는 따라가지 않습니다.'}</small></label>` : '')
      + (o.looks ? `<section class="nx-folder-looks"><header><b>폴더 공통 태그</b><small>샷을 만들 때 이 폴더의 캐릭터에게 함께 들어갑니다. 캐릭터에 저장되지는 않습니다.</small></header>`
        + `<div class="nx-folder-group"><h4>외형 <small>캐릭터의 외형 태그와 합쳐집니다</small></h4>${area('appearance')}</div>`
        + `<div class="nx-folder-group"><h4>머리 · 눈 · 키 · 나이 <small>캐릭터의 그 칸이 비어 있을 때만 쓰입니다</small></h4><div class="nx-folder-grid">${(['hair_color', 'hair_style', 'eye_color', 'height', 'age'] as const).map(input).join('')}</div></div>`
        + `<div class="nx-folder-group"><h4>옷 · 소지품 <small>캐릭터의 그 칸이 비어 있을 때만 쓰입니다</small></h4>${(['attire', 'bottoms', 'accessories'] as const).map(area).join('')}</div></section>` : '')
      + `</div><div class="nx-sheet-foot">${o.fresh ? '' : '<button type="button" class="btn-ghost danger" data-folder-remove>폴더 삭제</button>'}<span></span><button type="button" class="btn-ghost" data-folder-cancel>취소</button><button type="button" class="btn" data-folder-save>${o.fresh ? '만들기' : '저장'}</button></div>`, dismiss);
    box.id = 'nx-folder-pop';
    const read = (name: string) => box.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[data-folder-field="${name}"]`)?.value.replace(/\s+/g, ' ').trim() || '';
    const nameInput = box.querySelector<HTMLInputElement>('[data-folder-field="name"]')!;
    const done = () => {
      const name = read('name');
      if (!name) { nameInput.focus(); nameInput.classList.add('nx-invalid'); return; }
      const next: LookFolder = { id: f.id, name, members: f.members };
      if (o.looks) for (const key of FOLDER_LOOK_FIELDS) { const value = read(key); if (value) next[key] = value; }
      const memo = o.looks ? read('memo') : '';
      if (memo) next.memo = memo;
      // With everyone kept there by the 대시보드 the box only says so: the folder's own choice stays as it was.
      if (o.store === 'all' ? f.store === 'plugin' : o.store === 'folder' && box.querySelector<HTMLInputElement>('[data-folder-store]')?.checked) next.store = 'plugin';
      close(); resolve(next);
    };
    box.addEventListener('click', event => {
      const target = event.target as Element;
      if (target.closest('[data-folder-save]')) done();
      else if (target.closest('[data-folder-remove]')) { close(); resolve('delete'); }
      else if (target.closest('[data-folder-cancel]')) dismiss();
    });
    nameInput.addEventListener('input', () => nameInput.classList.remove('nx-invalid'));
    nameInput.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); done(); } });
    // A new folder starts at its name; an old one opens without the keyboard jumping up on a phone.
    if (o.fresh) nameInput.focus();
  });
}
