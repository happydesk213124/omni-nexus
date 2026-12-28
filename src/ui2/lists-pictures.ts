import type { BackupShot } from '../services/gallery-backup';
import { galleryBusy, galleryTransfer } from './gallery-transfer';
import { inlayIdOfAssetPath } from '../domain/gallery/shot-assets';
import { deleteCards, galleryFavoriteVersion } from '../services/gallery';
import { characterDirectory } from '../storage/character-directory';
import { showBotAvatars } from './bot-avatars';
import { openImagePeek } from '../char-command/peek';
import { PLACE_SAMPLES } from '../config/place-samples';
import { readPicture } from '../storage/shot-inlay';
import { placeKey } from '../domain/viewer/place';
import {
  backgroundPlaces, currentEmotionBot, deleteBackground, findBackground, findSharedBackground, makeBackground, redrawBackground,
  sharedBackgroundPlaces, type EmotionBot,
} from '../services/emotion-assets';
import { ensureExplorerThumbUrl, resolveExplorerThumbUrl } from '../storage/explorer-thumbs';
import { openTagStudio } from '../tag-studio/mount';
import { closeShotView, openShotView } from './shot-view';
import type { Item, ListTools, Provider, Query } from './lists';
import { actions } from './store';

/**
 * 배경 and 갤러리: the two lists of pictures. Neither can be read in one go like a settings list: the places and the
 * gallery rows come from the host (asked once per visit and kept here), and a tile's picture is a file read of its
 * own, so pictures arrive after the tiles and the list is redrawn as they do (`changed`, a few at a time).
 */
let changed: () => void = () => {};
let pending = 0;
/** Several pictures arriving together cause one redraw. */
function later(): void {
  if (pending) return;
  pending = window.setTimeout(() => { pending = 0; changed(); }, 180);
}
export function onPictures(redraw: () => void): void { changed = redraw; }
const fail = (tools: ListTools) => (error: unknown): void => tools.toast(String((error as Error)?.message || error).slice(0, 160));
const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, mark => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[mark]!));

// ── 배경 ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
// A background is only its place: the tag string is its id, its name and the argument of everything done to it.
let bot: EmotionBot | null = null;
let mine: string[] = [], shared: string[] = [];
let asked = false;
const files = new Map<string, string>();
const reading = new Set<string>();
const busy = new Set<string>();

/** Reads the two lists again (this bot's, and the shared ones): on a visit, and after a picture is drawn or deleted. */
export async function loadPlaces(): Promise<void> {
  asked = true;
  try {
    bot = await currentEmotionBot();
    [mine, shared] = await Promise.all([bot ? backgroundPlaces(bot) : Promise.resolve([]), sharedBackgroundPlaces()]);
  } catch { /* the lists stay as they were */ }
  later();
}

/** A place's picture, as an object URL: the file is read once and kept (the 1.x list kept 80 the same way). */
function placePicture(place: string, isShared: boolean): string {
  const key = `${isShared ? '*' : bot?.id || ''}|${place}`;
  const kept = files.get(key);
  if (kept !== undefined) return kept;
  if (reading.has(key)) return '';
  reading.add(key);
  void (async () => {
    const sprite = isShared ? await findSharedBackground(place) : bot ? await findBackground(place, bot) : null;
    const raw = sprite ? await readPicture(sprite.path) : null;
    const bytes = raw instanceof Uint8Array ? raw : raw instanceof ArrayBuffer ? new Uint8Array(raw) : null;
    files.set(key, bytes?.byteLength ? URL.createObjectURL(new Blob([bytes.slice()])) : '');
    if (files.size > 80) { const [first, old] = files.entries().next().value!; files.delete(first); if (old) URL.revokeObjectURL(old); }
  })().catch(() => { files.set(key, ''); }).finally(() => { reading.delete(key); later(); });
  return '';
}
const forget = (place: string, isShared: boolean): void => { const key = `${isShared ? '*' : bot?.id || ''}|${place}`; const old = files.get(key); if (old) URL.revokeObjectURL(old); files.delete(key); };

/** Which list the reader is looking at: 이 봇 (0) or 공용 (1). Kept from the last draw for the buttons under the list. */
let sharedNow = false;
function placeItems(query: Query): Item[] {
  if (!asked) void loadPlaces();
  sharedNow = query.scope === 1;
  const words = query.find.trim().toLowerCase();
  return (sharedNow ? shared : mine).filter(place => !words || place.includes(words))
    .map((place): Item => [place, busy.has(place) ? '그리는 중…' : '', '', place, placePicture(place, sharedNow)]);
}

const NEW_PLACE = 'ui-new-place';
/** The two small sheets of 배경: a place to draw by its tags, and the sample places. */
export function placeBody(which: string, typed: unknown): string | undefined {
  if (which === 'bg+') {
    return `<section><h2>새 배경</h2><div class="card"><div class="row col"><div class="name"><span>장소 태그</span><span class="say on">${bot ? '이 봇의 배경으로 그려요. 그림 한 장을 그리는 만큼 써요.' : '봇과의 채팅을 연 뒤에 그릴 수 있어요.'}</span></div>`
      + `<div class="ctl"><input class="field" data-in="${NEW_PLACE}" placeholder="cafe, indoors, window, daytime" value="${esc(typed)}"><button class="btn sm pri" data-act="배경 그리기">그리기</button></div></div></div></section>`;
  }
  if (which === 'bg-samples') {
    const have = new Set(shared);
    return `<section><h2>샘플 장소</h2><div class="card">${PLACE_SAMPLES.map(sample => { const key = placeKey(sample), done = have.has(key) || busy.has(key); return `<div class="row${done ? ' gated' : ' tap'}" data-act="샘플:${esc(sample)}"><div class="name"><span>${esc(sample)}</span>${done ? `<em>${busy.has(key) ? '그리는 중' : '있음'}</em>` : ''}</div></div>`; }).join('')}</div></section>`;
  }
  return undefined;
}
export const NEW_PLACE_FIELD = NEW_PLACE;

function draw(place: string, owner: EmotionBot | null, force: boolean, tools: ListTools): void {
  const key = placeKey(place);
  if (!key) { tools.toast('장소 태그를 적어 주세요'); return; }
  busy.add(key); tools.toast('배경을 그리는 중…'); tools.redraw();
  void makeBackground(key, owner, force).then(() => tools.toast('배경을 그렸어요'), fail(tools)).finally(() => { busy.delete(key); void loadPlaces(); });
}

export const PLACE_LIST: Provider = {
  items: placeItems,
  act(name, tools) {
    const cut = name.lastIndexOf(' · ');
    const place = cut > 0 ? name.slice(0, cut) : '', what = cut > 0 ? name.slice(cut + 3) : name;
    const isShared = sharedNow;
    if (place && what === '크게 보기') { const url = placePicture(place, isShared); if (url) openImagePeek(url, null, { closeBelow: true }); else tools.toast('그림을 읽는 중이에요'); return true; }
    if (place && what === '다시 그리기') {
      tools.confirm(`「${place}」 다시 그리기 (그림 한 장을 그려요)`, async () => {
        busy.add(place); tools.redraw();
        try { await redrawBackground(place, isShared ? null : bot, isShared); forget(place, isShared); tools.toast('다시 그렸어요'); }
        finally { busy.delete(place); await loadPlaces(); }
      });
      return true;
    }
    const remove = (places: string[]): void => tools.confirm(`배경 ${places.length}개 지우기 (${isShared ? '모든 채팅에서 빠져요' : '이 봇의 에셋에서 빠져요'})`, async () => {
      for (const one of places) { await deleteBackground(one, isShared ? null : bot, isShared); forget(one, isShared); }
      tools.clear(); tools.close(); tools.toast('지웠어요'); await loadPlaces();
    });
    if (name === '고른 것 삭제') { const picked = tools.chosen(); if (!picked.length) tools.toast('고른 것이 없어요'); else remove(picked); return true; }
    if (name === '샘플 장소로 그리기' || name === '새 배경') return false;
    if (name === '배경 그리기') { tools.close(); draw(String(tools.typed(NEW_PLACE)), bot, false, tools); return true; }
    // A sample place is always a shared one: it is drawn with no bot's style and shows in every chat.
    if (name.startsWith('샘플:')) { tools.close(); draw(name.slice(3), bot, true, tools); return true; }
    return false;
  },
  /** The ⋯ of one background: only deleting (a background has no folder and cannot be copied). */
  itemAct(name, id, tools) {
    if (name !== '삭제') return false;
    const isShared = sharedNow;
    tools.confirm(`「${id}」 지우기 (${isShared ? '모든 채팅에서 빠져요' : '이 봇의 에셋에서 빠져요'})`, async () => { await deleteBackground(id, isShared ? null : bot, isShared); forget(id, isShared); tools.close(); tools.toast('지웠어요'); await loadPlaces(); });
    return true;
  },
};

// ── 갤러리 ───────────────────────────────────────────────────────────────────────────────────────────────────────────
interface Shot extends BackupShot { session_id?: string; folder_key: string; character_id: string; character_name: string; chat_name: string; asset_name: string; asset_order: number; character_order: number }
interface Folder { key: string; character_id: string; character_name: string; chat_name: string; count: number }
let shots: Shot[] = [], folders: Folder[] = [];
let stars = new Set<string>(), starVersion = -1;
async function syncStars(change?: Record<string,unknown>) {
  const data = await actions()?.request?.('/v1/gallery/favorites',change) as {ids?:string[]};
  if (!Array.isArray(data?.ids)) throw Error('즐겨찾기를 읽지 못했어요.');
  stars = new Set(data.ids);
  starVersion = galleryFavoriteVersion();
  if (change) {
    const notify = Reflect.get(globalThis, '__OMNI_GALLERY_STARS__');
    if (typeof notify === 'function') notify(data.ids);
  }
}
let galleryAvatars = new Map<string, string>();
let listedAt = 0;
let listing = false;
/** Where the reader is: '' the people, `c:<character>` that person's chats, `f:<folder key>` one chat's pictures, `*` everything. */
let at = '';
/** How many pictures of the place being looked at are drawn: a gallery can hold thousands, and each tile is a file read. */
let shown = 60;
const STEP = 60;
const FOLDER = 'folder:', MORE = 'more:';
/** The pictures of the list as it is drawn, in its order (all of them, not only the tiles drawn so far): what 크게 보기 steps through. */
let listed: string[] = [];
const groups = new Map<string, string[]>();
export function gallerySelection(id?: string): string[] {
  return id === undefined ? listed : groups.get(id) ?? (id.startsWith(FOLDER) || id === MORE ? [] : [id]);
}

/** Lists the gallery again. The listing walks every bot's assets, so it is asked for on a visit, not on every draw. */
export async function loadGallery(force = false): Promise<void> {
  if (listing) return;
  if (!force && Date.now() - listedAt < 30000) {
    if (starVersion !== galleryFavoriteVersion()) {
      listing = true;
      try { await syncStars(); later(); } finally { listing=false; }
    }
    return;
  }
  listing = true;
  try {
    const [directory, list] = await Promise.all([characterDirectory().catch(() => null), actions()?.request?.('/v1/gallery/explore?limit=0', undefined, 120000), syncStars()]);
    galleryAvatars = new Map((directory || []).map(row => [FOLDER + 'c:' + (row.chaId || row.id), typeof row.image === 'string' ? row.image : '']));
    shots = ((list as { items?: Shot[] } | undefined)?.items || []);
    folders = ((list as { folders?: Folder[] } | undefined)?.folders || []);
    listedAt = Date.now();
  } catch { /* the gallery stays as it was */ } finally { listing = false; later(); }
}

function shotPicture(id: string): string {
  const kept = resolveExplorerThumbUrl(id);
  // Only pictures in the last listing are asked for: for an unknown id the reader would fall back to decoding the image row.
  if (!kept) void ensureExplorerThumbUrl(id).then(later, () => {});
  return kept;
}
const personOf = (row: { character_id: string; character_name: string }): string => row.character_id || row.character_name;

function shotItems(query: Query): Item[] {
  void loadGallery();
  const words = query.find.trim().toLowerCase();
  groups.clear();
  const rows = shots.filter(shot => (query.scope !== 2 || stars.has(shot.id)) &&
    (words ? `${shot.character_name} ${shot.chat_name}`.toLowerCase().includes(words)
      : at.startsWith('f:') ? shot.folder_key === at.slice(2) : !at.startsWith('c:') || personOf(shot) === at.slice(2)));
  listed = rows.map(shot => shot.id);
  groups.set(FOLDER + '*', listed);
  for (const row of rows) {
    for (const key of [FOLDER + 'c:' + personOf(row), FOLDER + 'f:' + row.folder_key]) {
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(row.id);
    }
  }
  const tile = (shot: Shot): Item => [shot.chat_name || '', shot.character_name || '', stars.has(shot.id) ? '★' : '', shot.id, shotPicture(shot.id)];
  // 최신 · 오래된 are the order pictures were added in, per bot (the listing has no dates); ★만 keeps the starred ones.
  const order = (rows: Shot[]): Shot[] => [...rows].sort((a, b) => a.character_order - b.character_order || (query.scope === 1 ? a.asset_order - b.asset_order : b.asset_order - a.asset_order));
  const pick = (rows: Shot[]): Item[] => {
    const kept = order(rows);
    listed = kept.map(shot => shot.id);
    // The last tile is taken by itself when the list is scrolled near it (the shell's autoMore): no press needed.
    return [...kept.slice(0, shown).map(tile), ...(kept.length > shown ? [[`${kept.length - shown}장 더`, '불러오는 중…', '', MORE] as Item] : [])];
  };
  if (words) return pick(rows);
  if (at === '*') return [['‹ 전체', '모든 그림', '', FOLDER], ...pick(rows)];
  if (at.startsWith('f:')) { const key = at.slice(2), folder = folders.find(row => row.key === key); return [['‹ 뒤로', folder?.chat_name || '', '', `${FOLDER}c:${folder ? personOf(folder) : ''}`], ...pick(rows)]; }
  if (at.startsWith('c:')) {
    const who = at.slice(2);
    return [['‹ 전체', folders.find(row => personOf(row) === who)?.character_name || '', '', FOLDER], ...folders.filter(row => personOf(row) === who && groups.has(FOLDER + 'f:' + row.key)).map((row): Item => [`📁 ${row.chat_name}`, `${groups.get(FOLDER + 'f:' + row.key)!.length}장`, '', `${FOLDER}f:${row.key}`])];
  }
  const people = new Map<string, { name: string; count: number }>();
  for (const row of rows) { const who = personOf(row), now = people.get(who) || { name: row.character_name, count: 0 }; now.count++; people.set(who, now); }
  showBotAvatars(galleryAvatars);
  return [[`📁 전체`, `${rows.length}장`, '', `${FOLDER}*`], ...[...people].map(([who, row]): Item => [`📁 ${row.name}`, `${row.count}장`, '', `${FOLDER}c:${who}`])];
}

function download(url: string, name: string): void {
  const link = document.createElement('a');
  link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
}

const fileName = (shot: Shot): string => `${shot.character_name || 'inlay'}_${shot.asset_name || shot.id}`.replace(/[<>:"/\\|?*]/g, '_').replace(/(\.webp|\.png)?$/i, match => match || '.webp');

let deleting = false;
function removeShots(ids: string[], tools: ListTools) {
  const wanted = new Set(ids);
  const inlays = shots.filter(row => wanted.has(row.id) && inlayIdOfAssetPath(row.asset_path)).length;
  const warning = inlays ? ` 인레이 ${inlays}장은 목록에서만 빠지고 리스 원본은 남아요.` : '';
  tools.confirm(`${warning.trim()} 봇 에셋은 채팅에서도 안 보일 수 있어요. 선택한 ${ids.length}장을 지울까요`, async () => {
    if (galleryBusy() || deleting) { tools.toast('진행 중인 작업이 끝나면 다시 시도해 주세요'); return; }
    deleting = true;
    tools.toast(`그림 ${ids.length}장 정리 중…`);
    try {
      const reply = await deleteCards(ids) as { ok: boolean; ids: string[] };
      if (!reply.ok) throw new Error('그림 삭제에 실패했어요');
      tools.clear();
      if (reply.ids.some(id => stars.has(id))) {
        for (const id of reply.ids) stars.delete(id);
        await syncStars({ remove: reply.ids });
      }
      tools.toast(`갤러리에서 ${reply.ids.length}장 삭제 · ${ids.length - reply.ids.length}장 건너뜀`);
    } finally {
      deleting = false;
      await loadGallery(true);
      tools.redraw();
    }
  });
}

export const SHOT_LIST: Provider = {
  items: shotItems,
  pick(id) {
    if (id === MORE) { shown += STEP; return true; }
    if (!id.startsWith(FOLDER)) return false;
    at = id.slice(FOLDER.length); shown = STEP;
    return true;
  },
  act(name, tools) {
    const cut = name.lastIndexOf(' · ');
    const id = cut > 0 ? name.slice(0, cut) : '', what = cut > 0 ? name.slice(cut + 3) : name;
    const shot = shots.find(row => row.id === id);
    if (shot && what === '크게 보기') {
      // The list as drawn is what ◀ ▶ step through; a picture not in it (the list moved on) is shown alone.
      const ids = listed.includes(id) ? listed : [id], row = (one: string): Shot | undefined => shots.find(item => item.id === one);
      openShotView({
        ids, at: ids.indexOf(id),
        picture: one => ensureExplorerThumbUrl(one),
        label: one => [row(one)?.character_name, row(one)?.chat_name].filter(Boolean).join(' · '),
        starred: one => stars.has(one),
        star: async one => { try { await syncStars({toggle:one}); tools.redraw(); } catch (err) { fail(tools)(err); } },
        save: (one, url) => { const item = row(one); if (item) download(url, fileName(item)); },
        // 샷 태그 수정: the picture's own tag window (what 크게보기's 🔮 opens in a chat), over the settings window.
        tags: (one, url) => { const item = row(one); if (!item) return; closeShotView(); void openTagStudio({ id: one, session_id: item.session_id || '', character_id: item.character_id, image_url: url }).catch(fail(tools)); },
      });
      return true;
    }
    if (shot && what === '저장') { void ensureExplorerThumbUrl(id).then(url => download(url, fileName(shot)), fail(tools)); return true; }
    if (shot && what === '즐겨찾기') {
      void syncStars({toggle:id}).then(() => tools.redraw(), fail(tools));
      return true;
    }
    if (name === '갤러리 ZIP 불러오기') {
      tools.close();
      if (deleting || galleryBusy()) tools.toast('갤러리 작업 중이에요');
      else void galleryTransfer(tools).then(() => loadGallery(true));
      return true;
    }
    if (name === '고른 것 삭제' || name === '고른 것 내보내기' || name === '고른 그림 ZIP으로') {
      if (deleting || galleryBusy()) { tools.toast('갤러리 작업 중이에요'); return true; }
      const wanted = new Set(tools.chosen());
      const rows = shots.filter(row => wanted.delete(row.id));
      if (!rows.length) { tools.toast('「선택 모드」로 그림을 먼저 골라 주세요'); return true; }
      if (name === '고른 것 삭제') removeShots(rows.map(row => row.id), tools);
      else {
        if (name === '고른 그림 ZIP으로') tools.close();
        void galleryTransfer(tools, rows);
      }
      return true;
    }
    return false;
  },
  itemAct(name, id, tools) {
    if (name !== '삭제') return false;
    removeShots([id], tools);
    return true;
  },
};
