import { risuHost } from '../core/host';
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
  /** The tapped picture. Resolves with what to say; the sheet then closes. A throw is shown and the sheet stays. */
  pick: (asset: RisuNamedAsset, blob: Blob) => Promise<string>;
}
type Module = Record<string, unknown> & { assets?: unknown };

const PAGE = 48;
const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char));

let job: AssetJob | null = null, from: 'character' | 'module' = 'character', only = false;
let own: RisuNamedAsset[] = [], modules: Module[] = [], moduleAt = '', assets: RisuNamedAsset[] = [];
let status = '', showing = PAGE, busy = false, ticket = 0, lastFind = '';
let tell: () => void = () => { /* nobody is looking yet */ };
let paint: (key: string, url: string) => void = () => { /* no window yet */ };
const thumbs = new Map<string, string>(), asked = new Set<string>(), verdicts = new Map<string, boolean>();
let queue: RisuNamedAsset[] = [], active = 0, scanning = false;

const read = async (asset: RisuNamedAsset): Promise<Blob | null> => imageBlob(await risuHost()?.readImage?.(asset.key));
function forget(): void {
  for (const url of thumbs.values()) URL.revokeObjectURL(url);
  thumbs.clear(); asked.clear(); queue = []; showing = PAGE;
}

/** Says what the sheet is being opened for; the sheet itself is opened by the caller. */
export function openAssets(next: AssetJob): void { job = next; from = 'character'; only = false; moduleAt = ''; assets = []; own = []; modules = []; status = ''; forget(); }
export const assetsOpen = (): boolean => !!job;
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
    own = parseRisuAssetRows(character?.additionalAssets);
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
  get: () => ({ from, module: moduleAt, only }),
  // The sheet's own choices: nothing is saved.
  set: async patch => {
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
  const tiles = shown.map(asset => {
    const url = thumbs.get(asset.key);
    return `<button class="item" data-act="에셋 · ${esc(asset.key)}" data-asset="${esc(asset.key)}" title="${esc(asset.name)}"><span class="pic"${url ? ` style="background-image:url('${esc(url)}')"` : ''}></span><b>${esc(asset.name)}</b></button>`;
  }).join('');
  return `<label class="find box"><input placeholder="에셋 이름 · 쉼표로 여러 낱말" data-in="find:assets" value="${esc(find)}"></label><p class="hint">${esc(line)}</p>`
    + (tiles ? `<div class="grid picks">${tiles}</div>` : '')
    + (list.length > shown.length ? `<button class="btn more" data-act="에셋 더 보기">더 보기 · ${shown.length} / ${list.length}</button>` : '');
}

/** A button of the sheet. `done` is told what to say once a picture was taken (the caller closes the sheet). */
export function assetsAct(name: string, done: (said: string) => void): boolean {
  if (!job) return false;
  if (name === '에셋 더 보기') { showing += PAGE; tell(); return true; }
  if (!name.startsWith('에셋 · ')) return false;
  const key = name.slice('에셋 · '.length), asset = assets.find(one => one.key === key), now = job;
  if (!asset || busy) return true;
  busy = true; status = ''; tell();
  void (async () => {
    const blob = await read(asset);
    if (!blob) throw new Error('에셋 그림을 읽지 못했어요');
    return now.pick(asset, blob);
  })().then(said => { busy = false; if (job === now) done(said); }, error => { busy = false; status = String((error as Error)?.message || error).slice(0, 160); tell(); });
  return true;
}
