import { personaGlobalRow } from '../services/persona-global';
import { exampleShotActions } from '../char-command/example-shot';
import { unifiedSessionIdForCharacter, uuid } from '../core/util/text';
import { readOpenBot } from '../storage/current-bot';
import { openRosterCommand, type RosterCommandActions } from './roster-command';
import { bindCharacterPaste, selectPasteCharacter } from './character-paste';
import type { CharacterRecord } from '../core/types';
import { mutateCharacterRoster } from '../storage/character-roster';
import { pickCharacterAsset } from './asset-picker';
import { lookFilterAllows, splitLookFilter } from './preset-tiles';
import { bindCostumeEditor } from './costume-editor';
import { loadCharacterPreviews } from './character-preview-loading';
import { connectCharacterImages, paintReferenceProgress, syncCharacterTilePreviews } from './reference-progress';
import { listCharacters, upsertCharacter, deleteCharacter } from '../services/characters';
import { linkedTts, openLinkedTts, ttsReady } from './linked-tts';
import { resetCharacterPreviewIndex, registerCharacterPreview, unregisterCharacterPreview, characterCardForTile } from './character-preview-index';
import { characterFolders, characterOrder, globalFolderHidden, onFoldersChange, saveCharacterFolders, saveCharacterOrder, setGlobalFolderHidden } from '../services/folders';
import { mountFolderView, type FolderView } from './folder-view';
import { bindMenu, openButtonMenu } from './menu';
import { bindRangePick } from './range-pick';
import { rosterStoreMode } from '../services/roster-store';
type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const isField = (element: Element): element is Field => element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement;
let selectedId = '';
const mountedFolders: FolderView[] = [];
const stopRangePicks: Array<() => void> = [];
let selectedScope = 'session';

/** Keep vendor cards intact so oe(), costume handlers and unified saves retain their context. */
export function bindCharacterSheet(): void {
  const sheet = document.getElementById('nx-char-edit-body');
  const bar = document.getElementById('nx-char-scope-bar');
  if (!sheet || !bar || sheet.dataset.nxBound) return;
  sheet.dataset.nxBound = '1';
  resetCharacterPreviewIndex();
  const previews = loadCharacterPreviews(sheet);
  bindCharacterPaste();
  // oe(scope) treats EVERY data-char-scope node as a record, including navigation buttons.
  bar.querySelectorAll<HTMLElement>('[data-char-scope]').forEach(button => {
    button.dataset.uxScope = button.getAttribute('data-char-scope') || '';
    button.removeAttribute('data-char-scope');
  });
  document.getElementById('nx-char-from-asset')?.addEventListener('click',()=>{if(current)void pickCharacterAsset(current).catch(error=>window.alert(String(error)));});
  const assetButton = document.getElementById('nx-char-from-asset');
  if (assetButton && !document.getElementById('nx-char-from-module')) {
    const moduleButton = document.createElement('button'); moduleButton.type = 'button';
    moduleButton.id = 'nx-char-from-module'; moduleButton.className = assetButton.className; moduleButton.textContent = '모듈에서';
    moduleButton.onclick = () => { if (current) void pickCharacterAsset(current, 'module').catch(error => window.alert(String(error))); };
    assetButton.after(moduleButton);
    if (assetButton.parentElement) { assetButton.parentElement.style.flexWrap = 'wrap'; assetButton.parentElement.style.minWidth = '0'; }
  }
  // 연결된 TTS, by 삭제: the TTS character this card is, their sheet on the TTS 캐릭터 page (greyed when none).
  const deleteButton = sheet.querySelector<HTMLElement>('[data-char-delete]');
  if (deleteButton && !document.getElementById('nx-char-to-tts')) {
    const ttsButton = document.createElement('button'); ttsButton.type = 'button';
    ttsButton.id = 'nx-char-to-tts'; ttsButton.className = deleteButton.className; ttsButton.textContent = '연결된 TTS';
    ttsButton.onclick = () => { void openLinkedTts(current).catch(error => window.alert(String((error as Error)?.message || error))); };
    deleteButton.after(ttsButton);
  }
  for (const field of sheet.querySelectorAll<HTMLElement>('[data-char-priority]')) field.closest('label')?.setAttribute('hidden','');
  for (const field of sheet.querySelectorAll<HTMLElement>('[data-char-eye-color]')) {
    const label = field.closest('label')?.querySelector('span'); if (label) label.textContent = '눈색·눈 형태';
  }
  let cards = [...document.querySelectorAll<HTMLElement>('.char-card[data-char-id]')];
  cards.forEach(bindCostumeEditor);
  sheet.querySelector<HTMLInputElement>('[data-char-age]')?.setAttribute('type', 'text');
  for (const penis of sheet.querySelectorAll<HTMLSelectElement>('[data-char-penis-size], [data-char-breast-size]')) {
    if (![...penis.options].some(o => o.value === '[base]')) penis.add(new Option('[base]', '[base]'));
  }
  let current: HTMLElement | undefined;
  // Filled in below, once tiles and deletion exist; tile clicks only read it.
  const selection = { on: false, toggle: (_card: HTMLElement, _tile: HTMLElement) => {}, clear: () => {}, ids: (): string[] => [] };
  const mirrors =[...sheet.querySelectorAll<HTMLElement>('*')].flatMap(element => {
    const attr = element.getAttributeNames().find(name => name.startsWith('data-char-'));
    return attr ? [{ element, selector: `[${attr}]` }] : [];
  });
  const refresh = () => {
    for (const { element, selector } of mirrors) {
      const source = current?.querySelector<HTMLElement>(selector);
      if (isField(element)) {
        element.disabled = !source;
        element.value = source && isField(source) ? source.value : '';
        if (element instanceof HTMLSelectElement && source instanceof HTMLSelectElement) {
          if (element.innerHTML !== source.innerHTML) element.innerHTML = source.innerHTML;
          element.value = source.value;
        }
        if (element instanceof HTMLInputElement && element.type === 'checkbox') element.checked = source instanceof HTMLInputElement && source.checked;
      } else if (element instanceof HTMLButtonElement) element.disabled = !source;
      else if (element.innerHTML !== (source?.innerHTML || '')) element.innerHTML = source?.innerHTML || '';
    }
    const name = current?.querySelector<HTMLInputElement>('[data-char-name]')?.value || '캐릭터 없음';
    for (const id of ['nx-char-current', 'nx-char-edit-title']) {
      const el = document.getElementById(id);
      if (el) el.textContent = name;
    }
    const warning = document.getElementById('nx-char-edit-empty');
    if (warning) warning.hidden = !!current?.querySelector<HTMLTextAreaElement>('[data-char-appearance]')?.value.trim();
    const tts = document.getElementById('nx-char-to-tts') as HTMLButtonElement | null, person = tts ? linkedTts(current) : null;
    if (tts) { tts.disabled = !person; tts.title = person ? `${person.name} · TTS 캐릭터 시트 열기` : '이 캐릭터와 이어진 TTS 캐릭터가 없습니다'; }
  };
  // The TTS data may not be read yet in a window opened before anything was voiced: once it is, the button knows.
  void ttsReady().then(() => refresh()).catch(() => {});
  for (const { element, selector } of mirrors) {
    for (const type of isField(element) ? ['input', 'change'] : ['click', 'dblclick']) {
      element.addEventListener(type, event => {
        event.stopImmediatePropagation();
        if (event instanceof InputEvent && event.isComposing) return;
        const source = current?.querySelector<HTMLElement>(selector);
        if (!source) return;
        if (selector === '[data-char-delete]') { void removeCharacters(current ? [current] : []); return; }
        if (isField(element) && isField(source)) {
          source.value = element.value;
          if (source instanceof HTMLInputElement && element instanceof HTMLInputElement) source.checked = element.checked;
        }
        source.dispatchEvent(type === 'click' || type === 'dblclick'
          ? new MouseEvent(type, { bubbles: true, cancelable: true }) : new Event(type, { bubbles: true }));
        // Costume selection updates other fields synchronously in the vendor handler.
        if (type === 'change' || type === 'click') refresh();
        if (selector === '[data-char-autotag]') {
          const status = sheet.querySelector<HTMLElement>('[data-autotag-status]');
          if (status) { status.textContent = '이미지 붙여넣기 대기 중'; status.style.cssText = 'padding:8px;border:1px solid #7132f5;border-radius:12px;color:var(--text)'; }
        }
      }, true);
    }
    if(isField(element)){
      element.addEventListener('compositionend',()=>element.dispatchEvent(new Event('input',{bubbles:true})));
    }
    if (element.matches('[data-char-costume-slot-save]')) element.hidden = true;
  }
  const choose = (card: HTMLElement | undefined) => {
    current = card;
    if (card) previews.request(card);
    selectPasteCharacter(card);
    sheet.dataset.selectedId = card?.dataset.charId || '';
    selectedId = card?.dataset.charId || '';
    document.querySelectorAll<HTMLElement>('[data-ux-character-tile]').forEach(tile => {
      const on = tile.dataset.uxCharacterTile === selectedId && tile.dataset.uxCharacterScope === selectedScope;
      tile.classList.toggle('on', on);
      tile.setAttribute('aria-pressed', String(on));
    });
    refresh();
  };
  const selectScope = (scope: string) => {
    if (scope !== selectedScope) selection.clear();
    selectedScope = scope;
    bar.dataset.uxSelectedScope = scope;
    bar.querySelectorAll<HTMLElement>('[data-ux-scope]').forEach(button => button.classList.toggle('on', button.dataset.uxScope === scope));
    for (const kind of ['session', 'global']) {
      const list = document.getElementById(`nx-char-${kind}-list`);
      if (list) list.hidden = kind !== scope;
      for (const id of [`nx-char-add-${kind}`, `nx-export-${kind}-chars`, `nx-import-${kind}-chars`]) {
        const el = document.getElementById(id);
        if (el) el.hidden = kind !== scope;
      }
    }
    const move = document.getElementById('nx-char-to-global');
    if (move) move.hidden = scope !== 'session';
    const back = document.getElementById('nx-char-to-session');
    if (back) back.hidden = scope !== 'global';
    choose(cards.find(card => card.dataset.charScope === scope && card.dataset.charId === selectedId)
      || cards.find(card => card.dataset.charScope === scope));
    document.getElementById('nx-char-search')?.dispatchEvent(new Event('input', { bubbles: true }));
    bar.dispatchEvent(new Event('omni-roster-scope'));
  };
  const registerCard = (card: HTMLElement) => {
    bindCostumeEditor(card);
    const observer = new MutationObserver(() => { if (current === card) refresh(); });
    const status = card.querySelector('[data-autotag-status]');
    if (status) observer.observe(status, {childList:true,characterData:true,subtree:true});
    const changed=()=>{if(current===card)refresh(); paintName(); syncCharacterTilePreviews(card);};
    card.addEventListener('omni-autotag',changed);
    card.addEventListener('omni-character-refresh',changed);
    card.hidden = true;
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'preset-tile';
    tile.dataset.uxCharacterTile = card.dataset.charId || '';
    tile.dataset.uxCharacterScope = card.dataset.charScope || '';
    const label=document.createElement('span');label.dataset.characterLabel='1';
    tile.append(label);
    const nameField = card.querySelector<HTMLInputElement>('[data-char-name]');
    const paintName = () => {
      const name = nameField?.value || '(이름 없음)';
      label.textContent = name;
      tile.title = name;
      tile.setAttribute('aria-label', name);
      if (current === card) {
        for (const id of ['nx-char-current', 'nx-char-edit-title']) {
          const title = document.getElementById(id);
          if (title) title.textContent = name;
        }
      }
    };
    nameField?.addEventListener('input', paintName);
    nameField?.addEventListener('change', paintName);
    paintName();
    tile.addEventListener('click', () => {
      // Selection mode: a tap picks or unpicks, it never opens the editor.
      if (selection.on) { selection.toggle(card, tile); return; }
      const again = current === card;
      choose(card);
      if (again && !document.getElementById('nx-char-sheet')?.classList.contains('open')) document.getElementById('nx-char-edit-btn')?.click();
    });
    card.before(tile);
    registerCharacterPreview(card, tile);
    previews.request(card);
  };
  cards.forEach(registerCard);
  syncCharacterTilePreviews();
  bar.addEventListener('click', event => {
    const button = (event.target as Element).closest<HTMLElement>('[data-ux-scope]');
    if (button) selectScope(button.dataset.uxScope || 'session');
  });
  for (const [id, selector] of Object.entries({
    'nx-char-del': '[data-char-delete]',
    'nx-char-look-act': '[data-char-ex-upload]', 'nx-char-look-gen': '[data-char-ex-gen]',
    'nx-char-head-look-gen': '[data-char-ex-gen]', 'nx-char-look-vibe': '[data-char-ex-vibe]',
  })) document.getElementById(id)?.addEventListener('click', event => {
    event.stopImmediatePropagation();
    if (selector === '[data-char-delete]') void removeCharacters(current ? [current] : []);
    else current?.querySelector<HTMLElement>(selector)?.click();
  }, true);
  document.getElementById('nx-char-dup')?.addEventListener('click', () => {
    if (!current) return;
    const copy = current.cloneNode(true) as HTMLElement;
    copy.dataset.charId = `new_${uuid()}`;
    copy.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    const sourceFields = [...current.querySelectorAll('input,textarea,select')].filter(isField);
    [...copy.querySelectorAll('input,textarea,select')].filter(isField).forEach((field, i) => {
      field.value = sourceFields[i].value;
      if (field instanceof HTMLInputElement && sourceFields[i] instanceof HTMLInputElement) field.checked = sourceFields[i].checked;
    });
    const name = copy.querySelector<HTMLInputElement>('[data-char-name]');
    if (name) name.value += ' 복사';
    current.after(copy);
    selectedId = copy.dataset.charId;
    document.getElementById(selectedScope === 'global' ? 'nx-save-global-chars' : 'nx-save-chars')?.click();
  });
  for (const kind of ['session', 'global']) {
    document.getElementById(`nx-char-add-${kind}`)?.addEventListener('click', event => {
      event.preventDefault(); event.stopImmediatePropagation();
      const bridge = globalThis as typeof globalThis & {
        __OMNI_QUEUE_CHARACTER_WRITE__?: (work: () => Promise<unknown>) => Promise<unknown>;
        __OMNI_BIND_NEW_CHARACTER_CARD__?: (card: HTMLElement) => void;
        __OMNI_RENDER_CHARACTER_CARD__?: (row: Record<string, unknown>, scope: string) => string;
        __OMNI_CHARACTER_SCOPE__?: () => string;
        __OMNI_RESTORE_CHARACTER_CACHE__?: (scope: string, rows: CharacterRecord[], target: string) => void;
      };
      const target = kind === 'global' ? '__global__' : bridge.__OMNI_CHARACTER_SCOPE__?.() || '';
      if (!target || !bridge.__OMNI_RENDER_CHARACTER_CARD__) return;
      const names = new Set(cards.map(c => c.querySelector<HTMLInputElement>('[data-char-name]')?.value));
      let nameIndex = 1;
      while (names.has(nameIndex === 1 ? 'New Character' : `New Character ${nameIndex}`)) nameIndex++;
      const row = { id: `new_${uuid()}`, name: nameIndex === 1 ? 'New Character' : `New Character ${nameIndex}`, aliases: [], appearance: '', attire: '', bottoms: '', accessories: '' };
      const template = document.createElement('template'); template.innerHTML = bridge.__OMNI_RENDER_CHARACTER_CARD__(row, kind);
      const card = template.content.querySelector<HTMLElement>('.char-card[data-char-id]');
      const list = document.getElementById(`nx-char-${kind}-list`);
      if (!card || !list) return;
      card.dataset.charRefScope = target;
      list.append(card); cards.push(card); registerCard(card);
      bridge.__OMNI_BIND_NEW_CHARACTER_CARD__?.(card);
      bridge.__OMNI_RESTORE_CHARACTER_CACHE__?.(kind, [row as unknown as CharacterRecord], target);
      selectScope(kind); choose(card);
      if (!document.getElementById('nx-char-sheet')?.classList.contains('open')) document.getElementById('nx-char-edit-btn')?.click();
      const name = sheet.querySelector<HTMLInputElement>('[data-char-name]'); name?.focus(); name?.select();
      const state = document.createElement('button'); state.type = 'button'; state.className = 'btn-ghost';
      state.textContent = '저장 중'; state.hidden = true;
      const tile = card.previousElementSibling; tile?.after(state);
      const persist = async () => {
        state.disabled = true;
        try {
          // Save only this record. Do not replace the UI with a stale response.
          const write = () => upsertCharacter(target, { id: row.id, name: card.querySelector<HTMLInputElement>('[data-char-name]')?.value || row.name });
          if (bridge.__OMNI_QUEUE_CHARACTER_WRITE__) await bridge.__OMNI_QUEUE_CHARACTER_WRITE__(write);
          else await write();
          state.remove();
        } catch (error) {
          state.hidden = false; state.textContent = '저장 실패 · 재시도'; state.title = String(error);
        } finally { state.disabled = false; }
      };
      state.onclick = () => { void persist(); }; void persist();
      document.getElementById('nx-char-search')?.dispatchEvent(new Event('input', {bubbles:true}));
    }, true);
  }
  const deleting = new Set<HTMLElement>();
  const removeCharacters = async (targets: HTMLElement[]) => {
    targets=targets.filter(card=>!deleting.has(card));
    if (!targets.length) return;
    const scope = targets[0]!.dataset.charScope || selectedScope;
    const scoped = cards.filter(card => card.dataset.charScope === scope);
    const index = Math.max(0, scoped.indexOf(current!));
    const ids = targets.map(card => card.dataset.charId || '');
    const remaining = scoped.filter(card => !targets.includes(card));
    const next = remaining[Math.min(index, remaining.length - 1)];
    const bridge = globalThis as typeof globalThis & {
      __OMNI_FLUSH_CHARACTERS__?:()=>Promise<void>;
      __OMNI_CHARACTER_SCOPE__?:()=>string;
      __OMNI_REMOVE_CHARACTER_CACHE__?:(scope:string, ids:string[], target:string)=>CharacterRecord[];
      __OMNI_FINISH_CHARACTER_DELETE__?:(target:string,ids:string[])=>void;
      __OMNI_RESTORE_CHARACTER_CACHE__?:(scope:string, rows:CharacterRecord[], target:string)=>void;
      __OMNI_REFRESH_CHARACTER_SCOPE__?:(target:string)=>Promise<void>;
    };
    const target = scope === 'global' ? '__global__' : targets[0]!.dataset.charRefScope || bridge.__OMNI_CHARACTER_SCOPE__?.() || '';
    if (!target || !bridge.__OMNI_REMOVE_CHARACTER_CACHE__) { window.alert('삭제 저장 연결을 찾을 수 없습니다.'); return; }
    targets.forEach(card=>deleting.add(card));
    const before = current;
    const restore = targets.map(card => ({card, parent:card.parentNode!, next:card.nextSibling,
      tile:[...document.querySelectorAll<HTMLElement>('[data-ux-character-tile]')].find(tile=>tile.dataset.uxCharacterScope===scope && tile.dataset.uxCharacterTile===card.dataset.charId)}));
    const flushing = bridge.__OMNI_FLUSH_CHARACTERS__?.();
    const removed = bridge.__OMNI_REMOVE_CHARACTER_CACHE__(scope, ids, target);
    for(const {card,tile} of restore){tile?.remove();card.remove();}
    cards = cards.filter(card=>!targets.includes(card));
    if(selectedScope===scope){choose(next);if(!next)document.getElementById('nx-char-sheet-close')?.click();}
    document.getElementById('nx-char-search')?.dispatchEvent(new Event('input', {bubbles:true}));
    try {
      await flushing;
      await mutateCharacterRoster(target, rows => rows.filter(row => !ids.includes(row.id)));
      targets.forEach(unregisterCharacterPreview);
      bridge.__OMNI_FINISH_CHARACTER_DELETE__?.(target,ids);
    } catch (error) {
      bridge.__OMNI_RESTORE_CHARACTER_CACHE__?.(scope, removed || [], target);
      if(sheet.isConnected) {
        for(const saved of restore.slice().reverse()) {
          saved.parent.insertBefore(saved.card, saved.next?.parentNode===saved.parent?saved.next:null);
          if(saved.tile)saved.card.before(saved.tile);
        }
        cards=[...document.querySelectorAll<HTMLElement>('.char-card[data-char-id]')];
        // Roll back only this deletion, never a later selection/edit or another bot.
        if(current===next && selectedScope===scope)choose(before);
        document.getElementById('nx-char-search')?.dispatchEvent(new Event('input', {bubbles:true}));
      } else await bridge.__OMNI_REFRESH_CHARACTER_SCOPE__?.(target);
      window.alert(String(error));
    } finally { targets.forEach(card=>deleting.delete(card)); }
  };
  // 전체삭제 is 선택 → 전체 선택 → 삭제 now.
  const empty = document.getElementById('nx-char-empty');
  if (empty) empty.hidden = cards.length > 0;
  selectScope(selectedScope);
  connectCharacterImages();
  paintReferenceProgress();
  bar.hidden = true;
  if (bar.parentElement?.id === 'nx-char-scope-slot') bar.parentElement.hidden = true;
  document.getElementById('nx-char-search')?.addEventListener('input', event=> {
    // Commas list several people, as in the session note's 옷 상태 search: any one matches.
    const {look,terms}=splitLookFilter((event.target as HTMLInputElement).value.toLocaleLowerCase().split(/[,，]/).map(term=>term.trim()).filter(Boolean));
    const rows=look ? (globalThis as typeof globalThis & {__OMNI_CHARACTER_ROWS__?:()=>{session:CharacterRecord[];global:CharacterRecord[]}}).__OMNI_CHARACTER_ROWS__?.() : undefined;
    let visible = 0;
    for(const tile of document.querySelectorAll<HTMLElement>('[data-ux-character-tile]')) {
      const card=characterCardForTile(tile);
      const text=terms.length ? [...(card?.querySelectorAll('input,textarea')||[])].filter(isField).map(f=>f.value).join(' ').toLocaleLowerCase() : '';
      // 참고컷 is the example shot (참고컷 생성); its picture loads lazily, so the saved hash decides.
      const row=look ? rows?.[tile.dataset.uxCharacterScope==='global'?'global':'session'].find(row=>row.id===tile.dataset.uxCharacterTile) : undefined;
      const hasLook=!!(row?.example_hash || card?.querySelector('[data-char-ex-preview] img'));
      tile.hidden=(terms.length>0 && !terms.some(term=>text.includes(term))) || !lookFilterAllows(look,hasLook);
      if (!tile.hidden && tile.dataset.uxCharacterScope === selectedScope) visible++;
    }
    if (empty) { empty.hidden = visible > 0; empty.classList.toggle('show', visible === 0); }
  });
  for (const [id, from, to] of [['nx-char-to-global', 'session', 'global'], ['nx-char-to-session', 'global', 'session']] as const) {
    const button = document.getElementById(id) as HTMLButtonElement | null;
    button?.addEventListener('click', async () => {
      if (!current || selectedScope !== from) return;
      button.disabled = true;
      try { await moveCharacters([selectedId], rosterOf(current, from), await moveTarget(to)); }
      catch (error) { window.alert(String(error)); }
      finally { button.disabled = false; }
    });
  }
  if(empty) empty.textContent='등록된 캐릭터가 없습니다.';
  // 폴더: one view per roster list (this bot's, 전역 로스터's), the shown one following the scope switch.
  const searchBox = document.getElementById('nx-char-search') as HTMLInputElement | null;
  const pathHost = document.getElementById('nx-char-folder-path');
  const views = new Map<string, FolderView>();
  // Each repaint binds anew: the views over the last lists let go of their listeners first.
  for (const old of mountedFolders.splice(0)) old.dispose();
  const rosterScope = (kind: string): string => kind === 'global' ? '__global__' : (globalThis as Bridge).__OMNI_CHARACTER_SCOPE__?.() || '';
  // A tile's menu, for a held finger or a right-click: the chosen character's ⋯, or in 선택 mode the bar's actions
  // for everyone picked (the held tile joins them first).
  let openMore: ((x: number, y: number) => void) | undefined;
  let paintGlobalPin: (() => void) | undefined;
  // 대시보드 › 캐릭터 목록 저장 위치, for the folder sheet: with everyone kept in plugin storage a folder has no choice of its own.
  let storeAll = false;
  void rosterStoreMode().then(mode => { storeAll = mode === 'plugin'; }).catch(() => undefined);
  const tileMenu = (tile: HTMLElement, x: number, y: number) => {
    const card = characterCardForTile(tile);
    if (!card) return;
    if (!selection.on) { choose(card); openMore?.(x, y); return; }
    if (!tile.classList.contains('nx-picked')) selection.toggle(card, tile);
    openButtonMenu(x, y, `${selection.ids().length}명 선택`, [...document.querySelectorAll<HTMLButtonElement>('#nx-char-select-bar [data-sel]:not([data-sel="all"])')]);
  };
  if (pathHost) for (const kind of ['session', 'global']) {
    const list = document.getElementById(`nx-char-${kind}-list`);
    if (!list) continue;
    const wrap = document.createElement('div'); wrap.className = 'nx-folder-wrap'; wrap.dataset.folderScope = kind;
    const path = document.createElement('div'); path.className = 'nx-folder-path'; path.hidden = true;
    wrap.append(path); pathHost.append(wrap);
    const tiles = () => [...list.querySelectorAll<HTMLElement>('[data-ux-character-tile]')];
    // The tiles as the user arranged them; nobody arranged, the roster's own order.
    let order: string[] = [];
    const view = mountFolderView({
      key: `character:${kind}:${rosterScope(kind)}`, list, path, tiles, looks: true, noun: '캐릭터',
      idOf: tile => tile.dataset.uxCharacterTile || '', nameOf: tile => tile.title,
      load: () => characterFolders(rosterScope(kind)), save: folders => saveCharacterFolders(rosterScope(kind), '', folders),
      searching: () => !!searchBox?.value.trim(), picked: () => selection.on ? selection.ids() : [],
      order: { css: true, saved: () => order, save: async ids => { order = await saveCharacterOrder(rosterScope(kind), '', ids); } },
      itemMenu: tileMenu,
      // A bot's folders may keep their people in plugin storage; 전역 로스터 is a module's, and has no such choice.
      ...(kind === 'session' ? { storeChoice: () => storeAll ? 'all' as const : 'folder' as const } : {}),
      // Dropped on 전역 로스터's folder, a chat's character moves there (as 전역 로스터로 does). A moment later: the move
      // ends by pressing 새로고침, and the drag swallows the one click that follows a mouse's release.
      ...(kind === 'session' ? { dropInto: { selector: '[data-ux-global-folder]', drop: (ids: string[]) => { window.setTimeout(() => { void moveCharacters(ids, rosterOf(cards.find(card => card.dataset.charScope === 'session'), 'session'), '__global__').catch(error => window.alert(String((error as Error)?.message || error))); }, 30); } } } : {}),
      // The chosen character is one that is shown: opening a folder moves the choice into it.
      painted: () => {
        // What is picked is what is seen: a tile filed away (or left behind in another folder) is let go.
        if (selection.on) for (const hiddenTile of list.querySelectorAll<HTMLElement>('[data-ux-character-tile].nx-picked.nx-folder-out')) { const card = characterCardForTile(hiddenTile); if (card) selection.toggle(card, hiddenTile); }
        paintGlobalPin?.();
        if (selectedScope !== kind) return;
        const shown = (tile: HTMLElement | undefined) => !!tile && !tile.hidden && !tile.classList.contains('nx-folder-out');
        if (current && shown(tileFor(current))) return;
        const next = tiles().find(shown);
        if (next || current) choose(next ? characterCardForTile(next) : undefined);
      },
    });
    views.set(kind, view); mountedFolders.push(view);
    // A tile added or removed (a new character, a delete) repaints; one made inside an open folder is filed there.
    new MutationObserver(records => {
      const added = records.flatMap(r => [...r.addedNodes]).filter((n): n is HTMLElement => n instanceof HTMLElement && !!n.dataset.uxCharacterTile);
      const removed = records.some(r => [...r.removedNodes].some(n => n instanceof HTMLElement && !!n.dataset.uxCharacterTile));
      if (!added.length && !removed) return;
      const fresh = added.map(tile => tile.dataset.uxCharacterTile || '').filter(id => id.startsWith('new_'));
      if (fresh.length && view.current()) void view.move(fresh, view.current()); else view.paint();
    }).observe(list, { childList: true });
    void characterOrder(rosterScope(kind)).then(ids => { order = ids; return view.refresh(); });
  }
  // 전역 로스터 as a folder, always first in this chat's grid: a tap is the scope switch (다른 봇's list has it too, as
  // before). 전역 로스터's own bar leads back, and can put the folder away for those who only want that list.
  const sessionList = document.getElementById('nx-char-session-list'), globalList = document.getElementById('nx-char-global-list');
  const globalWrap = pathHost?.querySelector<HTMLElement>('[data-folder-scope="global"]');
  if (sessionList && globalList && globalWrap) {
    const pin = document.createElement('button');
    pin.type = 'button'; pin.className = 'preset-tile nx-folder-tile'; pin.dataset.uxGlobalFolder = '1'; pin.style.order = '-200000';
    const barRow = document.createElement('div'); barRow.className = 'nx-global-bar';
    barRow.innerHTML = '<span class="nx-folder-actions"><button type="button" class="btn-ghost" data-global-back>↩ 현재 챗 캐릭터</button><button type="button" class="btn-ghost" data-global-pin></button></span>';
    const toggle = barRow.querySelector<HTMLButtonElement>('[data-global-pin]')!;
    pin.innerHTML = '<i aria-hidden="true">🌐</i><span data-folder-name>전역 로스터</span><small></small>';
    const countLabel = pin.querySelector('small')!;
    let putAway = false, painted = '';
    // Called after every paint of the grid: it writes only what changed, or each write would be another change to see.
    paintGlobalPin = () => {
      const count = globalList.querySelectorAll('[data-ux-character-tile]').length;
      // Where folders stand: at the top of the grid, and not among search results.
      const hide = putAway || !!views.get('session')?.current() || !!searchBox?.value.trim();
      const state = `${count}|${hide}|${putAway}`;
      if (state === painted) return;
      painted = state;
      countLabel.textContent = `${count}명`;
      pin.title = `전역 로스터 · ${count}명`;
      pin.hidden = hide;
      toggle.textContent = putAway ? '전역 로스터 폴더 보이기' : '전역 로스터 폴더 숨기기';
      toggle.setAttribute('aria-pressed', String(!putAway));
      toggle.title = putAway ? '현재 챗 캐릭터 목록 맨 앞에 전역 로스터 폴더를 다시 둡니다' : '현재 챗 캐릭터 목록 맨 앞의 전역 로스터 폴더를 치웁니다(「다른 봇」 목록의 전역 로스터는 그대로입니다)';
    };
    pin.addEventListener('click', event => { event.stopPropagation(); selectScope('global'); });
    barRow.addEventListener('click', event => {
      const at = event.target as Element;
      if (at.closest('[data-global-back]')) selectScope('session');
      else if (at.closest('[data-global-pin]')) { putAway = !putAway; paintGlobalPin?.(); void setGlobalFolderHidden(putAway).catch(error => window.alert(String((error as Error)?.message || error))); }
    });
    // Last in the list, first in the grid (`order`): the first tile in the list stays the first character.
    sessionList.append(pin); globalWrap.append(barRow);
    new MutationObserver(() => paintGlobalPin?.()).observe(globalList, { childList: true });
    searchBox?.addEventListener('input', () => paintGlobalPin?.());
    paintGlobalPin();
    void globalFolderHidden().then(hidden => { putAway = hidden; paintGlobalPin?.(); }).catch(() => undefined);
  }
  // Shift · Ctrl+click, as in a file window: a run of tiles, or one more, picked without the 선택 button.
  for (const stop of stopRangePicks.splice(0)) stop();
  for (const kind of ['session', 'global']) {
    const list = document.getElementById(`nx-char-${kind}-list`);
    if (!list) continue;
    stopRangePicks.push(bindRangePick({
      list, tileAt: target => target.closest<HTMLElement>('[data-ux-character-tile]'),
      shown: () => views.get(kind)?.shown() || [...list.querySelectorAll<HTMLElement>('[data-ux-character-tile]')].filter(tile => !tile.hidden),
      selecting: () => selection.on, start: () => document.getElementById('nx-char-select')?.click(),
      isPicked: tile => tile.classList.contains('nx-picked'),
      setPicked: (tile, on) => { const card = characterCardForTile(tile); if (card && tile.classList.contains('nx-picked') !== on) selection.toggle(card, tile); },
      chosen: () => current && selectedScope === kind ? tileFor(current) : null,
    }));
  }
  const view = () => views.get(selectedScope);
  const showFolderScope =() => { for (const wrap of pathHost?.querySelectorAll<HTMLElement>('[data-folder-scope]') || []) wrap.hidden = wrap.dataset.folderScope !== selectedScope; view()?.paint(); };
  bar.addEventListener('omni-roster-scope', showFolderScope);
  searchBox?.addEventListener('input', () => view()?.paint());
  // A person the LLM filed while this tab is open shows in its folder at once.
  const stopFolders = onFoldersChange(() => { if (!sheet.isConnected) { stopFolders(); return; } });
  document.getElementById('nx-char-new-folder')?.addEventListener('click', () => { void view()?.create(); });
  document.getElementById('nx-char-to-folder')?.addEventListener('click', () => { if (current) void view()?.choose([current.dataset.charId || '']); });
  showFolderScope();

  // ⋯: what is done to the chosen character, by name. The same menu opens on a tile's right-click (a long press on a phone).
  const moreMenu = document.getElementById('nx-char-more-menu'), moreButton = document.getElementById('nx-char-more');
  if (moreMenu) {
    const title = document.getElementById('nx-char-more-title');
    const more = bindMenu(moreMenu, moreButton, () => {
      const name = current?.querySelector<HTMLInputElement>('[data-char-name]')?.value || '';
      if (title) title.textContent = name || '캐릭터를 먼저 골라 주세요';
      for (const item of moreMenu.querySelectorAll<HTMLButtonElement>('button')) item.disabled = !current;
    });
    document.getElementById('nx-char-menu-edit')?.addEventListener('click', () => { if (!document.getElementById('nx-char-sheet')?.classList.contains('open')) document.getElementById('nx-char-edit-btn')?.click(); });
    for (const kind of ['session', 'global']) document.getElementById(`nx-char-${kind}-list`)?.addEventListener('contextmenu', event => {
      const tile = (event.target as Element).closest<HTMLElement>('[data-ux-character-tile]');
      if (!tile) return;
      event.preventDefault();
      tileMenu(tile, event.clientX, event.clientY);
    });
    openMore = (x, y) => more.openAt(x, y);
  }
  const bringMenu = document.getElementById('nx-char-bring-menu');
  if (bringMenu) bindMenu(bringMenu, document.getElementById('nx-char-bring'));
  bindSelection({ cards: () => cards, scope: () => selectedScope, removeCharacters, selection, toFolder: async ids => { await view()?.choose(ids); } });
  document.getElementById('nx-char-search')?.dispatchEvent(new Event('input', {bubbles:true}));
}

type Bridge = typeof globalThis & {
  __OMNI_FLUSH_CHARACTERS__?: () => Promise<void>;
  __OMNI_CHARACTER_SCOPE__?: () => string;
  __OMNI_SETTINGS_ACTIONS__?: RosterCommandActions;
};
const tileFor = (card: HTMLElement) => [...document.querySelectorAll<HTMLElement>('[data-ux-character-tile]')]
  .find(tile => tile.dataset.uxCharacterScope === card.dataset.charScope && tile.dataset.uxCharacterTile === card.dataset.charId);
/** The roster a card is saved in: the global one, or its bot's. */
const rosterOf = (card: HTMLElement | undefined, scope: string): string => scope === 'global'
  ? '__global__' : card?.dataset.charRefScope || (globalThis as Bridge).__OMNI_CHARACTER_SCOPE__?.() || '';

/** 현재 챗으로 means the bot open in Risu now, not the one the 캐릭터 tab was last showing. */
async function moveTarget(to: 'global' | 'session'): Promise<string> {
  if (to === 'global') return '__global__';
  const bot = await readOpenBot();
  return bot ? unifiedSessionIdForCharacter(bot.id) : '';
}

/** Moved, not copied: on one roster only, so the global row never overrides what is edited in the chat. */
async function moveCharacters(ids: readonly string[], from: string, to: string): Promise<void> {
  // Same roster: the upsert would land on the row the delete then removes.
  if (!to || to === from) throw new Error('보낼 챗을 찾을 수 없습니다. 채팅을 먼저 열어 주세요.');
  await (globalThis as Bridge).__OMNI_FLUSH_CHARACTERS__?.();
  const rows = await listCharacters(from);
  try {
    for (const id of ids) {
      const row = rows.find(r => r.id === id);
      if (!row) throw new Error('저장된 캐릭터를 찾을 수 없습니다.');
      await upsertCharacter(to, row);
      await deleteCharacter(from, row.id);
    }
  } finally {
    // Also after a failure part-way: those already moved show where they are.
    document.getElementById('nx-refresh-chars')?.click();
  }
}

/** 비활성화 shows on its tile: dimmed, and said in its title. */
async function paintDisabled(cards: HTMLElement[]): Promise<void> {
  for (const scope of ['session', 'global']) {
    const scoped = cards.filter(card => card.dataset.charScope === scope);
    const roster = rosterOf(scoped[0], scope);
    if (!roster) continue;
    const off = new Set((await listCharacters(roster).catch(() => [])).filter(row => row.disabled === true).map(row => row.id));
    for (const card of scoped) {
      const tile = tileFor(card), name = tile?.querySelector('[data-character-label]')?.textContent || '';
      tile?.classList.toggle('nx-off', off.has(card.dataset.charId || ''));
      if (tile) tile.title = off.has(card.dataset.charId || '') ? `${name} · 비활성화 (태깅에서 빠짐)` : name;
    }
  }
  await paintPersona(cards);
}

/** 전역 캐릭터는 현재 페르소나만: the chip on the one global tile that is the persona selected now. */
async function paintPersona(cards: HTMLElement[]): Promise<void> {
  const actions = Reflect.get(globalThis, '__OMNI_SETTINGS_ACTIONS__') as { config?: () => { card?: { user_info_persona_only?: unknown } } } | undefined;
  const on = actions?.config?.()?.card?.user_info_persona_only === true;
  const row = on ? await personaGlobalRow(await listCharacters('__global__').catch(() => [])) : null;
  for (const card of cards) {
    const tile = tileFor(card), mine = !!row && card.dataset.charScope === 'global' && card.dataset.charId === row.id;
    tile?.classList.toggle('nx-persona', mine);
    if (tile && mine) tile.title = `${tile.title} · 현재 페르소나`;
  }
}

/**
 * 선택 모드: tiles are picked by tapping, then one bar acts on all of them:
 * delete, 비활성화/활성화, an LLM command, or a move to the other roster.
 */
function bindSelection(ctx: {
  cards: () => HTMLElement[];
  scope: () => string;
  removeCharacters: (targets: HTMLElement[]) => Promise<void>;
  selection: { on: boolean; toggle: (card: HTMLElement, tile: HTMLElement) => void; clear: () => void; ids: () => string[] };
  /** 폴더로: asks which folder, then files the picked there. */
  toFolder: (ids: string[]) => Promise<void>;
}): void {
  // In the current character's row: when on, its own buttons give way to the bar, so no line is added.
  const toggleButton = document.getElementById('nx-char-select');
  const row = toggleButton?.parentElement;
  if (!toggleButton || !row || toggleButton.dataset.nxBound) return;
  toggleButton.dataset.nxBound = '1';
  const bar = document.createElement('div');
  bar.id = 'nx-char-select-bar'; bar.hidden = true; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', '고른 캐릭터');
  toggleButton.after(bar);
  const picked = new Set<HTMLElement>();
  // No 완료: turning 선택 off is how selection ends.
  bar.innerHTML = '<span data-sel-count></span><button type="button" class="dock-btn" data-sel="all">전체 선택</button>'
    + '<button type="button" class="dock-btn" data-sel="off">비활성화</button><button type="button" class="dock-btn" data-sel="on">활성화</button>'
    + '<button type="button" class="dock-btn" data-sel="folder">폴더로</button><button type="button" class="dock-btn" data-sel="llm">LLM 명령</button><button type="button" class="dock-btn" data-sel="look-gen">참고컷 생성</button>'
    + '<button type="button" class="dock-btn" data-sel="look-vibe">vibe레퍼로</button><button type="button" class="dock-btn" data-sel="to-global">전역 로스터로</button>'
    + '<button type="button" class="dock-btn" data-sel="to-session">현재 챗으로</button><button type="button" class="dock-btn" data-sel="delete">삭제</button>';
  const chosen = () => [...picked].filter(card => card.isConnected && card.dataset.charScope === ctx.scope());
  let note = '';
  const paint = () => {
    const n = chosen().length;
    bar.querySelector('[data-sel-count]')!.textContent = `${n}명 선택${note ? ' · ' + note : ''}`;
    // A run locks every button; this is also what unlocks them, 전체 선택 included.
    for (const button of bar.querySelectorAll<HTMLButtonElement>('[data-sel]')) {
      button.disabled = button.dataset.sel !== 'all' && n === 0;
    }
    // Only ever the other roster.
    for (const [action, shownOn] of [['to-global', 'session'], ['to-session', 'global']]) bar.querySelector<HTMLElement>(`[data-sel="${action}"]`)!.hidden = ctx.scope() !== shownOn;
    toggleButton.classList.toggle('on', ctx.selection.on);
    toggleButton.setAttribute('aria-pressed', String(ctx.selection.on));
  };
  const setTile = (card: HTMLElement, on: boolean) => {
    const tile = tileFor(card);
    tile?.classList.toggle('nx-picked', on);
    tile?.setAttribute('aria-checked', String(on));
  };
  ctx.selection.toggle = (card) => { const on = !picked.has(card); if (on) picked.add(card); else picked.delete(card); setTile(card, on); paint(); };
  ctx.selection.clear = () => { for (const card of picked) setTile(card, false); picked.clear(); paint(); };
  ctx.selection.ids = () => chosen().map(card => card.dataset.charId || '');
  const setMode = (on: boolean) => {
    ctx.selection.on = on; bar.hidden = !on;
    // A class, not hidden: the scope switch owns which of the row's buttons are hidden.
    row.classList.toggle('nx-selecting', on);
    if (!on) ctx.selection.clear();
    paint();
  };
  toggleButton.textContent = '선택';
  toggleButton.addEventListener('click', () => setMode(!ctx.selection.on));
  // The scope switch clears the selection before it changes scope: this is what paints the new one.
  document.getElementById('nx-char-scope-bar')?.addEventListener('omni-roster-scope', paint);
  const run = async (work: (cards: HTMLElement[]) => Promise<void>) => {
    const cards = chosen(); if (!cards.length) return;
    note = '';
    bar.querySelectorAll('button').forEach(button => { button.disabled = true; });
    try { await work(cards); } catch (error) { window.alert(String((error as Error)?.message || error)); }
    finally { paint(); }
  };
  bar.addEventListener('click', event => {
    const action = (event.target as Element).closest<HTMLElement>('[data-sel]')?.dataset.sel;
    if (!action) return;
    if (action === 'all') { for (const card of ctx.cards()) if (card.dataset.charScope === ctx.scope() && !tileFor(card)?.hidden) { picked.add(card); setTile(card, true); } paint(); return; }
    if (action === 'delete') void run(async cards => {
      if (!window.confirm(`고른 ${cards.length}명을 삭제할까요?`)) return;
      await ctx.removeCharacters(cards); for (const card of cards) picked.delete(card);
    });
    if (action === 'off' || action === 'on') void run(async cards => {
      const roster = rosterOf(cards[0], ctx.scope()), ids = new Set(cards.map(card => card.dataset.charId || ''));
      await (globalThis as Bridge).__OMNI_FLUSH_CHARACTERS__?.();
      await mutateCharacterRoster(roster, rows => rows.map(row => !ids.has(row.id) ? row
        : action === 'off' ? { ...row, disabled: true } : Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'disabled')) as CharacterRecord));
      await paintDisabled(ctx.cards());
    });
    if (action === 'to-global' || action === 'to-session') void run(async cards => {
      await moveCharacters(cards.map(card => card.dataset.charId || ''), rosterOf(cards[0], ctx.scope()), await moveTarget(action === 'to-global' ? 'global' : 'session'));
      for (const card of cards) picked.delete(card);
    });
    if (action === 'folder') void run(cards => ctx.toFolder(cards.map(card => card.dataset.charId || '')));
    if (action === 'llm') void run(async cards => {
      const actions = (globalThis as Bridge).__OMNI_SETTINGS_ACTIONS__;
      if (!actions?.characterTarget || !actions.request) throw new Error('설정 연결을 찾을 수 없습니다.');
      openRosterCommand(actions, rosterOf(cards[0], ctx.scope()), cards.map(card => card.dataset.charId || ''),
        cards.map(card => card.querySelector<HTMLInputElement>('[data-char-name]')?.value || ''));
    });
    // One card after another, in tile order: the next starts only when the last is done.
    if (action === 'look-gen' || action === 'look-vibe') void run(async cards => {
      const label = action === 'look-gen' ? '참고컷' : 'vibe';
      const ordered = ctx.cards().filter(card => cards.includes(card));
      let done = 0;
      for (const [i, card] of ordered.entries()) {
        note = `${label} ${i + 1}/${ordered.length}…`; paint();
        bar.querySelectorAll('button').forEach(button => { button.disabled = true; });
        const shot = exampleShotActions(card);
        if (shot && await (action === 'look-gen' ? shot.generate() : shot.toVibe())) done++;
      }
      note = done === ordered.length ? `${label} ${done}명 완료` : `${label} ${done}/${ordered.length}명 완료`;
    });
  });
  paint();
  void paintDisabled(ctx.cards());
}

/** Open the shared editor by stable identity, never by tile position. */
export function openCharacterEditor(target: {id?: string; name?: string; scope?: string; roster?: {id?: string; name?: string; scope?: string}}): boolean {
  target = { ...target.roster, ...Object.fromEntries(Object.entries(target).filter(([, value]) => value != null && value !== '')) };
  const rows=[...document.querySelectorAll<HTMLElement>('.char-card[data-char-id]')];
  const scope=target.scope === '__global__' || target.scope === 'global' ? 'global' : 'session';
  const row=rows.find(row=>row.dataset.charId===target.id && row.dataset.charScope===scope)
    || rows.find(row=>row.dataset.charScope===scope && row.querySelector<HTMLInputElement>('[data-char-name]')?.value===target.name);
  if (!row) return false;
  document.querySelector<HTMLElement>(`[data-ux-scope="${scope}"]`)?.click();
  document.querySelectorAll<HTMLElement>('[data-ux-character-tile]').forEach(tile=> {
    if (tile.dataset.uxCharacterTile===row.dataset.charId && tile.dataset.uxCharacterScope===scope) tile.click();
  });
  if (!document.getElementById('nx-char-sheet')?.classList.contains('open')) document.getElementById('nx-char-edit-btn')?.click();
  return true;
}
