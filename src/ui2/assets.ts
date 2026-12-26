import { risuHost } from '../core/host';
import { readPicture } from '../storage/shot-inlay';
import { rankedReferenceAssets } from '../domain/nai-meta/reference-search';
import { parseRisuAssetRows, type RisuNamedAsset } from '../domain/nai-meta/risu-asset-list';
import { imageBlob } from '../settings-ux/asset-dialog';
import { MODULE_ASSET_RETRIES, moduleAssetManifest, moduleAssetsMissing, refillModuleAssets } from '../storage/module-assets';
import { assetCaption, groupAssets, type AssetGroup } from '../domain/nai-meta/asset-groups';
import { AssetGrid } from './asset-grid';
import { addStore } from './store';

/**
 * The sheet that picks one of Risu's pictures: the open bot's assets, or those of a module that is on (1.x's
 * 에셋에서 · 모듈에서 dialog, settings-ux/asset-dialog.ts). Only confirmation runs the caller's job.
 */
export interface AssetJob {
  /** The line over the tiles. */
  hint: string;
  /** Whether a picture is one this job can use (it holds NovelAI's recipe): offers "그런 그림만". */
  usable?: (blob: Blob) => Promise<boolean>;
  /** The tapped picture. Resolves with what to say; the sheet then closes. A throw is shown and the sheet stays.
   *  `note` is what the reader wrote under 고급 명령 (blank when it is off). */
  pick: (asset: RisuNamedAsset, blob: Blob, note: string) => Promise<string>;
  /** What the search starts with (a character's name and the names they go by, as 1.x's dialog did). */
  search?: () => string;
  /** 코스튬으로 추가: several pictures picked with a tick, handed over together. Its presence shows the switch. */
  many?: (picked: Array<{ asset: RisuNamedAsset; blob: Blob }>, note: string, progress: (text: string) => void) => Promise<string>;
  /** The bot's pictures this job offers, when not its assets alone (a face also among its Risu emotion images). */
  rows?: (character: Record<string, unknown> | undefined) => RisuNamedAsset[];
  /** Picked, the sheet goes back to the one it was opened from instead of closing every sheet. */
  back?: boolean;
}
type Module = Record<string, unknown> & { assets?: unknown };

const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char));

let sessionId = 0;
let job: AssetJob | null = null, from: 'character' | 'module' = 'character', only = false;
let own: RisuNamedAsset[] = [], modules: Module[] = [], moduleAt = '', assets: RisuNamedAsset[] = [];
let status = '', busy = false, ticket = 0, lastFind = '';
// 코스튬으로 추가 (a tick on each tile, in the order picked) and 고급 명령 (the reader's words for the reading).
let many = false, adv = false, note = '', chosen: string[] = [];
/** A ticked picture by its key: it may be ticked in the bot's list and the window then turned to a module's. */
const picks = new Map<string, RisuNamedAsset>();
let tell: () => void = () => { /* nobody is looking yet */ };
const verdicts = new Map<string, boolean>();
let scanning = false;
const read = async (asset: RisuNamedAsset): Promise<Blob | null> => imageBlob(await readPicture(asset.key));
const grid = new AssetGrid(read);
let advanced = false, person = '', outfit = '', separator = '';
let groups: AssetGroup[] = [];
const folded = new Set<string>();
let grouped: { source: RisuNamedAsset[]; separator: string; groups: AssetGroup[] } | undefined;
function deselect(): void { chosen = []; picks.clear(); }
function resetFilters(): void { person = outfit = ''; folded.clear(); grid.reset(); }
function forget(): void {
  grid.clear(); grouped = undefined; groups = []; resetFilters();
  if (!many) deselect();
}

/** Says what the sheet is being opened for; the sheet itself is opened by the caller. */
export function openAssets(next: AssetJob): void {
  sessionId++; ticket++; busy = false; job = next; from = 'character'; only = false; moduleAt = ''; assets = []; own = []; modules = []; status = ''; many = false; verdicts.clear(); forget();
}
/** Whether this job takes several pictures and words for the reading (the 코스튬으로 추가 and 고급 명령 rows show). */
export const assetsHasOptions = (): boolean => !!job?.many;
/** What the search starts with for this job. */
export const assetsSearch = (): string => job?.search?.() || '';
const said = (): string => (adv ? note.trim() : '');
export const assetsOpen = (): boolean => !!job;
/** Whether a picked picture goes back to the sheet below rather than closing them all. */
export const assetsGoBack = (): boolean => !!job?.back;
export function closeAssets(): void { sessionId++; panel = undefined; job = null; ticket++; many = false; assets = own = []; modules = []; verdicts.clear(); forget(); }

/** Reads the open bot's assets and the modules that are on (for the bot, its chat, or everywhere). */
export async function loadAssets(changed: () => void): Promise<void> {
  tell = changed;
  const mine = ++ticket, host = risuHost();
  status = '에셋을 읽는 중…'; changed();
  try {
    const index = Number(await host?.getCurrentCharacterIndex?.()), direct = typeof host?.getCharacterFromIndex === 'function';
    const [picked, db] = await Promise.all([
      direct ? host?.getCharacterFromIndex?.(index) : Promise.resolve(undefined),
      host?.getDatabase?.(direct ? ['modules', 'enabledModules'] : ['characters', 'modules', 'enabledModules']),
    ]);
    if (mine !== ticket) return;
    const character = (direct ? picked : db?.characters?.[index]) as Record<string, unknown> | undefined;
    own = job?.rows ? job.rows(character) : parseRisuAssetRows(character?.additionalAssets);
    const enabled = new Set<string>([...(db?.enabledModules || []).map(String), ...(Array.isArray(character?.modules) ? character.modules.map(String) : [])]);
    const chats = Array.isArray(character?.chats) ? character.chats as Record<string, unknown>[] : [], chat = chats[Number(character?.chatPage) || 0];
    if (Array.isArray(chat?.modules)) for (const id of chat.modules) enabled.add(String(id));
    const seen = new Set<string>();
    modules = ((db?.modules || []) as unknown as Module[]).filter(mod => {
      const id = String(mod.id || mod.namespace || '');
      if (!id || seen.has(id) || (!enabled.has(id) && !enabled.has(String(mod.namespace || '')))) return false;
      seen.add(id); return true;
    });
    status = '';
    if (from === 'character') assets = own;
  } catch (error) { if (mine === ticket) status = `에셋을 읽지 못했어요 · ${String((error as Error)?.message || error)}`; }
  if (mine === ticket) changed();
}

/** The chosen module's pictures. PocketRisu can hand a module over without its list: it is asked again a few times. */
async function useModule(at: string): Promise<void> {
  const mine = ++ticket, mod = at === '' ? undefined : modules[Number(at)];
  moduleAt = at; assets = []; forget();
  if (mod && moduleAssetsMissing(mod)) {
    const filled = await refillModuleAssets(mod, attempt => { if (mine === ticket) { status = `PocketRisu에서 모듈 에셋 목록을 받는 중… (${attempt}/${MODULE_ASSET_RETRIES})`; tell(); } }, () => mine !== ticket);
    if (mine !== ticket) return;
    if (!filled) { status = `PocketRisu가 이 모듈의 에셋 목록(${moduleAssetManifest(mod)?.count ?? '?'}개)을 넘겨주지 못했어요. 잠시 뒤 다시 열어 주세요.`; tell(); return; }
    mod.assets = filled;
  }
  status = '';
  assets = mod ? parseRisuAssetRows(mod.assets) : [];
  tell();
}

addStore('ast', {
  get: () => ({ from, module: moduleAt, only, many, adv, note }),
  // The sheet's own choices: nothing is saved (the words for the reading stay until the window is closed, for the next picture).
  set: async patch => {
    if (typeof patch.many === 'boolean') { many = patch.many; chosen = []; picks.clear(); }
    if (typeof patch.adv === 'boolean') adv = patch.adv;
    if (typeof patch.note === 'string') note = patch.note;
    if (patch.from === 'character' || patch.from === 'module') {
      from = patch.from; ticket++; status = ''; forget();
      assets = from === 'character' ? own : [];
      if (from === 'module' && moduleAt) void useModule(moduleAt);
    }
    if (typeof patch.module === 'string') void useModule(patch.module);
    if (typeof patch.only === 'boolean') { only = patch.only; resetFilters(); if (!many) deselect(); }
  },
});
export const assetModules = (): [string, string][] => [['', modules.length ? '모듈을 골라 주세요' : '켜 둔 모듈이 없어요'], ...modules.map((mod, at): [string, string] => [String(at), String(mod.name || mod.id || `모듈 ${at + 1}`)])];
/** Whether this job can tell a usable picture from another (the "그런 그림만" switch shows). */
export const assetsCanCheck = (): boolean => !!job?.usable;

const terms = (find: string): string[] => find.toLocaleLowerCase().split(',').map(word => word.trim()).filter(Boolean);
const matched = (find: string): RisuNamedAsset[] => rankedReferenceAssets(assets, terms(find));

/** "그런 그림만": every matching picture is opened once to look (two at a time), then the tiles are drawn again. */
function scan(list: RisuNamedAsset[]): void {
  if (scanning || !job?.usable) return;
  const todo = list.filter(asset => !verdicts.has(asset.key));
  if (!todo.length) return;
  const mine = ticket, usable = job.usable, total = list.length;
  scanning = true;
  let cursor = 0, completed = total - todo.length;
  const next = async (): Promise<void> => {
    while (cursor < todo.length) {
      const asset = todo[cursor++]!;
      if (mine !== ticket || !only) return;
      const blob = await read(asset).catch(() => null);
      const ok = !!blob && await usable(blob).catch(() => false);
      if (mine !== ticket) return;
      verdicts.set(asset.key, ok);
      if (++completed % 32 === 0 && only) { status = `그림을 하나씩 열어 보는 중… ${completed} / ${total}`; tell(); }
    }
  };
  void Promise.all([next(), next()]).finally(() => { scanning = false; if (mine === ticket) status = ''; if (job && (only || mine === ticket)) tell(); });
}

function filters(list: RisuNamedAsset[]): string {
  if (!advanced) {
    groups = [{ person: '', outfit: '', items: list }];
    return '';
  }
  // Infer from the whole source, so typing a search does not change the detected names.
  if (grouped?.source !== assets || grouped.separator !== separator) {
    grouped = { source: assets, separator, groups: groupAssets(assets, separator) };
  }
  const visible = new Set(list);
  const matches = grouped.groups.map(g => ({ ...g, items: g.items.filter(a => visible.has(a)) })).filter(g => g.items.length);
  const people = new Set(matches.map(g => g.person));
  if (!people.has(person)) person = '';
  const selected = person ? matches.filter(g => g.person === person) : matches;
  const outfits = new Set(selected.map(g => g.outfit || '기본'));
  if (!outfits.has(outfit)) outfit = '';
  groups = outfit ? selected.filter(g => (g.outfit || '기본') === outfit) : selected;
  function select(key: string, title: string, choices: Iterable<string>, current: string): string {
    return `<select class="field" aria-label="${title}" data-filter="${key}"><option value="">${title}</option>`
      + Array.from(choices, value => `<option value="${esc(value)}"${value === current ? ' selected' : ''}>${esc(value === ' ' ? '공백' : value)}</option>`).join('') + '</select>';
  }
  return '<div class="asset-filters">' + select('person', '전체 인물', people, person)
    + select('outfit', '전체 복장', outfits, outfit) + select('separator', '구분 자동', ['_', '-', '.', ' ', '|'], separator) + '</div>';
}

const multi = () => many && !!job?.many;
function tile(asset: RisuNamedAsset, group: AssetGroup): string {
  const at = chosen.indexOf(asset.key);
  return `<button class="item${at >= 0 ? ' on' : ''}" aria-pressed="${at >= 0}" data-act="에셋 고르기 · ${esc(asset.key)}" data-asset="${esc(asset.key)}" title="${esc(asset.name)}">
    <span class="pic"></span><i class="check">${at >= 0 ? multi() ? at + 1 : '✓' : ''}</i><b>${esc(assetCaption(asset.name, group, separator))}</b></button>`;
}
function selection(): string {
  const total = chosen.length;
  const label = multi() ? total + '장 선택' : picks.get(chosen[0] || '')?.name || '그림을 골라 주세요';
  return `<span title="${esc(label)}">${esc(label)}</span><button class="btn sm" data-act="에셋 고른 것 풀기"${busy || !total ? ' disabled' : ''}>취소</button>
    <button class="btn sm pri" data-act="에셋 만들기"${busy || !total ? ' disabled' : ''}>${multi() ? '코스튬 만들기' : job?.many || job?.usable ? '만들기' : '적용'}</button>`;
}
let panel: HTMLElement | undefined;
export function mountAssets(sheet?: HTMLElement): void {
  panel = sheet;
  const port = sheet?.querySelector<HTMLElement>('.asset-window');
  if (!port) { grid.detach(); return; }
  for (const filter of sheet!.querySelectorAll<HTMLSelectElement>('[data-filter]')) filter.onchange = () => {
    if (filter.dataset.filter === 'person') { person = filter.value; outfit = ''; }
    else if (filter.dataset.filter === 'outfit') outfit = filter.value;
    else { separator = filter.value; resetFilters(); }
    folded.clear(); grid.reset(); if (!multi()) deselect(); tell();
  };
  grid.mount(port, { groups, folded, tile, fold: name => {
    if (folded.has(name)) folded.delete(name); else folded.add(name);
    tell();
  } });
}
function refreshSelection(): void {
  if (!panel) return;
  for (const item of panel.querySelectorAll<HTMLElement>('[data-asset]')) {
    const at = chosen.indexOf(item.dataset.asset!);
    item.classList.toggle('on', at >= 0);
    item.setAttribute('aria-pressed', String(at >= 0));
    item.querySelector('.check')!.textContent = at >= 0 ? multi() ? String(at + 1) : '✓' : '';
  }
  const bar = panel.querySelector('.pickbar');
  if (bar) bar.innerHTML = selection();
}

export function assetsBelow(find: string): string {
  if (!job) return '';
  if (find !== lastFind) { lastFind = find; resetFilters(); if (!multi()) deselect(); }
  const all = matched(find), list = only ? all.filter(asset => verdicts.get(asset.key) === true) : all;
  if (only) scan(all);
  const options = filters(list);
  const count = groups.reduce((sum,g) => sum + g.items.length, 0);
  const waiting = from === 'module' && !moduleAt;
  const line = status || (busy ? '그림을 읽는 중…' : waiting ? (modules.length ? '모듈을 골라 주세요.' : '켜 둔 모듈이 없어요.') : count ? `${count}개 · ${multi() ? '선택한 순서로 한 장씩 새 코스튬을 만들어요.' : job.hint}` : assets.length ? '맞는 에셋이 없어요.' : '에셋이 없어요.');
  return `<div class="asset-search"><label class="find"><input placeholder="에셋 이름 · 쉼표로 여러 낱말" data-in="find:assets" value="${esc(find)}"><button class="wipe" data-wipe aria-label="찾기 비우기">×</button></label>
    <button class="btn sm${advanced ? ' pri' : ''}" data-act="에셋 고급 정렬" aria-pressed="${advanced}">고급 정렬</button></div>
    ${options}<p class="hint">${esc(line)}</p>
    <div class="asset-window" tabindex="0" aria-label="에셋 목록"><div></div></div>
    <div class="pickbar">${selection()}</div>`;
}

/** A button of the sheet. `done` is told what to say once a picture was taken (the caller closes the sheet). */
export function assetsAct(name: string, done: (said: string) => void): boolean {
  if (!job) return false;
  if (name === '에셋 고급 정렬') { advanced = !advanced; resetFilters(); tell(); return true; }
  if (name === '에셋 고른 것 풀기') { if (!busy) { deselect(); refreshSelection(); } return true; }
  if (name.startsWith('에셋 고르기 · ')) {
    const key = name.slice('에셋 고르기 · '.length), asset = assets.find(one => one.key === key);
    if (!busy && asset) {
      if (!multi()) deselect();
      if (picks.has(key)) { chosen = chosen.filter(one => one !== key); picks.delete(key); }
      else { chosen.push(key); picks.set(key, asset); }
      refreshSelection();
    }
    return true;
  }
  if (name !== '에셋 만들기') return false;
  if (!chosen.length || busy) return true;
  const now = job, selected = chosen.map(key => picks.get(key)!), take = multi() ? job.many : undefined, words = said();
  const session = sessionId;
  busy = true; status = ''; tell();
  void (async () => {
    const picked: Array<{ asset: RisuNamedAsset; blob: Blob }> = [];
    for (const asset of selected) {
      const blob = await read(asset);
      if (!blob) throw new Error(`에셋 그림을 읽지 못했어요 · ${asset.name}`);
      picked.push({ asset, blob });
    }
    if (take) return take(picked, words, text => { if (sessionId === session) { status = text; tell(); } });
    return now.pick(picked[0]!.asset, picked[0]!.blob, words);
  })().then(text => {
    if (sessionId !== session) return;
    busy = false; deselect(); done(text);
  }, error => {
    if (sessionId !== session) return;
    busy = false; status = String((error as Error)?.message || error).slice(0, 160); tell();
  });
  return true;
}
