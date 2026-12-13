import { risuHost } from '../core/host';
import { readPicture } from '../storage/shot-inlay';
import { rankedReferenceAssets } from '../domain/nai-meta/reference-search';
import { parseRisuAssetRows, type RisuNamedAsset } from '../domain/nai-meta/risu-asset-list';
import { imageBlob } from '../settings-ux/asset-dialog';
import { MODULE_ASSET_RETRIES, moduleAssetManifest, moduleAssetsMissing, refillModuleAssets } from '../storage/module-assets';
import { addStore } from './store';

/**
 * The sheet that picks one of Risu's pictures: the open bot's assets, or those of a module that is on (1.x's
 * 에셋에서 · 모듈에서 dialog, settings-ux/asset-dialog.ts). The one tapped is handed to whoever opened the sheet (a
 * style read from it, a character's looks read from it). Tiles come a page at a time, and a tile's picture is read
 * only once it is on show, three at a time: a module can hold thousands.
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

const PAGE = 48;
const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char));

let job: AssetJob | null = null, from: 'character' | 'module' = 'character', only = false;
let own: RisuNamedAsset[] = [], modules: Module[] = [], moduleAt = '', assets: RisuNamedAsset[] = [];
let status = '', showing = PAGE, busy = false, ticket = 0, lastFind = '';
// 코스튬으로 추가 (a tick on each tile, in the order picked) and 고급 명령 (the reader's words for the reading).
let many = false, adv = false, note = '', chosen: string[] = [];
/** A ticked picture by its key: it may be ticked in the bot's list and the window then turned to a module's. */
const picks = new Map<string, RisuNamedAsset>();
let tell: () => void = () => { /* nobody is looking yet */ };
let paint: (key: string, url: string) => void = () => { /* no window yet */ };
const thumbs = new Map<string, string>(), asked = new Set<string>(), verdicts = new Map<string, boolean>();
let queue: RisuNamedAsset[] = [], active = 0, scanning = false;

const read = async (asset: RisuNamedAsset): Promise<Blob | null> => imageBlob(await readPicture(asset.key));
function forget(): void {
  for (const url of thumbs.values()) URL.revokeObjectURL(url);
  thumbs.clear(); asked.clear(); queue = []; showing = PAGE;
}

/** Says what the sheet is being opened for; the sheet itself is opened by the caller. */
export function openAssets(next: AssetJob): void { job = next; from = 'character'; only = false; moduleAt = ''; assets = []; own = []; modules = []; status = ''; many = false; chosen = []; picks.clear(); forget(); }
/** Whether this job takes several pictures and words for the reading (the 코스튬으로 추가 and 고급 명령 rows show). */
export const assetsHasOptions = (): boolean => !!job?.many;
/** What the search starts with for this job. */
export const assetsSearch = (): string => job?.search?.() || '';
const said = (): string => (adv ? note.trim() : '');
export const assetsOpen = (): boolean => !!job;
/** Whether a picked picture goes back to the sheet below rather than closing them all. */
export const assetsGoBack = (): boolean => !!job?.back;
export function closeAssets(): void { job = null; ticket++; forget(); }

/** Reads the open bot's assets and the modules that are on (for the bot, its chat, or everywhere). */
export async function loadAssets(changed: () => void, painted: (key: string, url: string) => void): Promise<void> {
  tell = changed; paint = painted;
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
    if (typeof patch.only === 'boolean') { only = patch.only; showing = PAGE; }
  },
});
export const assetModules = (): [string, string][] => [['', modules.length ? '모듈을 골라 주세요' : '켜 둔 모듈이 없어요'], ...modules.map((mod, at): [string, string] => [String(at), String(mod.name || mod.id || `모듈 ${at + 1}`)])];
/** Whether this job can tell a usable picture from another (the "그런 그림만" switch shows). */
export const assetsCanCheck = (): boolean => !!job?.usable;

const terms = (find: string): string[] => find.toLocaleLowerCase().split(',').map(word => word.trim()).filter(Boolean);
const matched = (find: string): RisuNamedAsset[] => rankedReferenceAssets(assets, terms(find));

function pump(): void {
  while (job && active < 3 && queue.length) {
    const asset = queue.shift()!, mine = ticket;
    active++;
    void read(asset).then(blob => {
      if (!blob || mine !== ticket || !job) return;
      const url = URL.createObjectURL(blob);
      thumbs.set(asset.key, url);
      paint(asset.key, url);
    }, () => { /* a picture that cannot be read keeps its blank tile */ }).finally(() => { active--; pump(); });
  }
}

/** "그런 그림만": every matching picture is opened once to look (two at a time), then the tiles are drawn again. */
function scan(list: RisuNamedAsset[]): void {
  const todo = list.filter(asset => !verdicts.has(asset.key));
  if (scanning || !todo.length || !job?.usable) return;
  const mine = ticket, usable = job.usable, total = list.length;
  scanning = true;
  const next = async (): Promise<void> => {
    for (let asset = todo.shift(); asset; asset = todo.shift()) {
      if (mine !== ticket || !only) return;
      const blob = await read(asset).catch(() => null);
      verdicts.set(asset.key, !!blob && await usable(blob).catch(() => false));
      const left = todo.length;
      if (mine === ticket && left % 8 === 0) { status = `그림을 하나씩 열어 보는 중… ${total - left} / ${total}`; tell(); }
    }
  };
  void Promise.all([next(), next()]).finally(() => { scanning = false; if (mine === ticket) { status = ''; tell(); } });
}

/** What the sheet shows under its rows: the search, a line, the tiles of this page, and 더 보기. */
export function assetsBelow(find: string): string {
  if (!job) return '';
  if (find !== lastFind) { lastFind = find; showing = PAGE; }
  const all = matched(find), list = only ? all.filter(asset => verdicts.get(asset.key) === true) : all;
  if (only) scan(all);
  const shown = list.slice(0, showing);
  for (const asset of shown) if (!thumbs.has(asset.key) && !asked.has(asset.key)) { asked.add(asset.key); queue.push(asset); }
  queueMicrotask(pump);
  const waiting = from === 'module' && !moduleAt;
  const line = status || (busy ? '그림을 읽는 중…' : waiting ? (modules.length ? '모듈을 골라 주세요.' : '켜 둔 모듈이 없어요.') : list.length ? `${list.length}개 · ${job.hint}` : assets.length ? '맞는 에셋이 없어요.' : '에셋이 없어요.');
  const ticking = many && !!job.many;
  const tiles = shown.map(asset => {
    const url = thumbs.get(asset.key), at = chosen.indexOf(asset.key);
    // Ticking, a tap picks or unpicks; the number is the order the costumes are added in.
    const act = ticking ? `에셋 고르기 · ${asset.key}` : `에셋 · ${asset.key}`;
    return `<button class="item${at >= 0 ? ' on' : ''}" data-act="${esc(act)}" data-asset="${esc(asset.key)}" title="${esc(asset.name)}"><span class="pic"${url ? ` style="background-image:url('${esc(url)}')"` : ''}></span>${ticking ? `<i class="check">${at >= 0 ? at + 1 : ''}</i>` : ''}<b>${esc(asset.name)}</b></button>`;
  }).join('');
  const bar = ticking ? `<div class="pickbar"><span>${chosen.length ? `${chosen.length}장 골랐어요` : '코스튬으로 만들 그림을 골라 주세요'}</span>${chosen.length ? '<button class="btn sm" data-act="에셋 고른 것 풀기">풀기</button>' : ''}<button class="btn sm pri" data-act="에셋 코스튬으로"${chosen.length && !busy ? '' : ' disabled'}>${chosen.length ? `코스튬 ${chosen.length}벌 더하기` : '코스튬으로 더하기'}</button></div>` : '';
  return `<label class="find box"><input placeholder="에셋 이름 · 쉼표로 여러 낱말" data-in="find:assets" value="${esc(find)}"><button class="wipe" data-wipe aria-label="찾기 비우기">×</button></label><p class="hint">${esc(ticking && !status && !busy && list.length ? `${list.length}개 · 누르면 골라져요. 한 장마다 새 코스튬이 되고, 그 그림에서 외형을 읽어요` : line)}</p>`
    + bar
    + (tiles ? `<div class="grid picks">${tiles}</div>` : '')
    + (list.length > shown.length ? `<button class="btn more" data-act="에셋 더 보기">더 보기 · ${shown.length} / ${list.length}</button>` : '');
}

/** A button of the sheet. `done` is told what to say once a picture was taken (the caller closes the sheet). */
export function assetsAct(name: string, done: (said: string) => void): boolean {
  if (!job) return false;
  if (name === '에셋 더 보기') { showing += PAGE; tell(); return true; }
  if (name === '에셋 고른 것 풀기') { chosen = []; picks.clear(); tell(); return true; }
  if (name.startsWith('에셋 고르기 · ')) {
    const key = name.slice('에셋 고르기 · '.length), asset = assets.find(one => one.key === key);
    if (!busy && chosen.includes(key)) { chosen = chosen.filter(one => one !== key); picks.delete(key); }
    else if (!busy && asset) { chosen = [...chosen, key]; picks.set(key, asset); }
    tell();
    return true;
  }
  if (name === '에셋 코스튬으로') {
    const now = job, take = now.many, keys = [...chosen];
    if (!take || !keys.length || busy) return true;
    busy = true; status = ''; tell();
    void (async () => {
      // Kept from every list it was ticked in (the bot's, a module's): read now, one by one.
      const picked: Array<{ asset: RisuNamedAsset; blob: Blob }> = [];
      for (const key of keys) {
        const asset = picks.get(key) || assets.find(one => one.key === key);
        const blob = asset ? await read(asset) : null;
        if (!asset || !blob) throw new Error(`에셋 그림을 읽지 못했어요 · ${asset?.name || key}`);
        picked.push({ asset, blob });
      }
      return take(picked, said(), text => { if (job === now) { status = text; tell(); } });
    })().then(text => { busy = false; chosen = []; if (job === now) done(text); }, error => { busy = false; status = String((error as Error)?.message || error).slice(0, 160); tell(); });
    return true;
  }
  if (!name.startsWith('에셋 · ')) return false;
  const key = name.slice('에셋 · '.length), asset = assets.find(one => one.key === key), now = job;
  if (!asset || busy) return true;
  busy = true; status = ''; tell();
  void (async () => {
    const blob = await read(asset);
    if (!blob) throw new Error('에셋 그림을 읽지 못했어요');
    return now.pick(asset, blob, said());
  })().then(said => { busy = false; if (job === now) done(said); }, error => { busy = false; status = String((error as Error)?.message || error).slice(0, 160); tell(); });
  return true;
}
