import type { StylePreset } from '../core/types';
import { openImagePeek } from '../char-command/peek';
import { extractNaiMetadata, naiMetaHasPrompt } from '../domain/nai-meta/index';
import { getPresetLookPreviewUrl, getPresetVibePreviewUrl } from '../services/context';
import { savePresetFolders } from '../services/folders';
import { peekFolderData } from '../storage/folder-data';
import type { AssetJob } from './assets';
import { deleteAsk, placed, type Item, type ListTools, type Provider, type Query } from './lists';
import { actions, addStore, read, writeMany } from './store';

/**
 * 스타일: the style presets (`card.presets`) as a shell list. Tapping a style applies it, as in 1.x (a second tap,
 * or 수정, opens it). The applied style's tags are also kept in `card.custom_pos` / `custom_neg`, which generation
 * falls back to, so every write that changes which style is applied, or the applied style's tags, writes those too.
 */
const FOLDER = 'folder:';
let inside = '';
let editing = '';
/** Styles whose 참고컷 is being drawn: pressed again meanwhile, it is not asked for twice. */
const drawing = new Set<string>();

const presets = (): StylePreset[] => (Array.isArray(read('card.presets')) ? read('card.presets') as StylePreset[] : []);
const byId = (id: string): StylePreset | undefined => presets().find(preset => String(preset.id) === id);
const active = (): string => String(read('card.active_preset_id') || '');
const second = (): string => String(read('card.secondary_preset_id') || '');
const folders = () => peekFolderData()?.presets || [];

/** A style's 참고컷: the one the settings carry, else the one read from the device (a save sends the settings without it). */
export const lookOf = (preset: StylePreset): string => picture(preset.look_preview_url || getPresetLookPreviewUrl(String(preset.id)));
/** A preview is a data URL in the settings: it is turned into an object URL once, so a redraw does not parse it again. */
const pictures = new Map<string, string>();
function picture(data: string | undefined): string {
  if (!data) return '';
  if (!data.startsWith('data:')) return data;
  const kept = pictures.get(data);
  if (kept) return kept;
  try {
    const [head, body] = data.split(',');
    const bytes = Uint8Array.from(atob(body || ''), char => char.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: /data:([^;]+)/.exec(head || '')?.[1] || 'image/webp' }));
    pictures.set(data, url);
    return url;
  } catch { return ''; }
}

/**
 * The 참고컷 of the styles are read from the device when they are first shown (the 1.x style tab asked for them as it
 * opened): until then the settings carry none, and every tile would show its first letter.
 */
let looksAsked = false, looksRead: (() => void) | null = null;
/** Told when the 참고컷 have been read, so the tiles are drawn again with them. */
export function onStyleLooks(listener: () => void): void { looksRead = listener; }
export function askStyleLooks(): void {
  if (looksAsked) return;
  looksAsked = true;
  const native = Reflect.get(globalThis, '__INLAY_NATIVE__') as { hydrateSettingsPreviews?: (tab: string, each?: () => void) => Promise<boolean> } | undefined;
  // Each 참고컷 shows as it is read (a draw at most once a frame), not all of them after the last one.
  let queued = false;
  const each = (): void => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; looksRead?.(); }); };
  void Promise.resolve(native?.hydrateSettingsPreviews?.('style_presets', each))
    .then(first => { if (first) looksRead?.(); })
    .catch(() => { looksAsked = false; });
}

function items(query: Query): Item[] {
  askStyleLooks();
  const words = query.find.trim().toLowerCase();
  const tile = (preset: StylePreset): Item => [
    // The model as a chip at the top right (V5 in the theme's colour, V4.5 in its opposite).
    preset.name || '이름 없음', '',
    String(preset.id) === active() ? '1순위' : String(preset.id) === second() ? '2순위' : '', String(preset.id), lookOf(preset), preset.model_family === 'v5' ? 'V5' : 'V4.5',
  ];
  if (words) return presets().filter(preset => `${preset.name} ${preset.positive}`.toLowerCase().includes(words)).map(tile);
  if (inside) {
    const members = new Set(folders().find(folder => folder.id === inside)?.members || []);
    return [['‹ 전체', folders().find(folder => folder.id === inside)?.name || '', '', FOLDER], ...presets().filter(preset => members.has(String(preset.id))).map(tile)];
  }
  const filed = new Set(folders().flatMap(folder => folder.members));
  return [...folders().map((folder): Item => [`📁 ${folder.name}`, `${folder.members.length}개`, '', FOLDER + folder.id]), ...presets().filter(preset => !filed.has(String(preset.id))).map(tile)];
}

/** One save for the list and whatever goes with it; the frozen UI reloads so its own copy of the presets follows. */
async function save(next: StylePreset[], more: Record<string, unknown> = {}): Promise<void> {
  // The applied style's tags, kept beside it for generation's fallback.
  const applied = String(more['card.active_preset_id'] ?? active());
  const now = next.find(preset => String(preset.id) === applied);
  // The previews are pictures the backend adds for showing: they are not sent back with every save.
  const bare = next.map(({ look_preview_url: _look, vibe_preview_url: _vibe, ...preset }) => { void _look; void _vibe; return preset; });
  await writeMany({ 'card.presets': bare, ...more, ...(now ? { 'card.custom_pos': now.positive || '', 'card.custom_neg': now.negative || '' } : {}) });
}
const apply = (id: string): Promise<void> => save(presets(), { 'card.active_preset_id': id });

async function remove(ids: string[]): Promise<void> {
  const gone = new Set(ids), all = presets(), left = all.filter(preset => !gone.has(String(preset.id)));
  if (!left.length) throw new Error('스타일은 하나 이상 남겨야 해요');
  // The applied one, if deleted, passes to the nearest one left after it.
  const was = all.findIndex(preset => String(preset.id) === active());
  const next = gone.has(active()) ? all.slice(Math.max(0, was)).find(preset => !gone.has(String(preset.id))) || left[left.length - 1]! : left.find(preset => String(preset.id) === active()) || left[0]!;
  await save(left, { 'card.active_preset_id': String(next.id), 'card.secondary_preset_id': gone.has(second()) ? '' : second() });
  for (const id of ids) void actions()?.request?.('/v1/nai/vibe/clear', { preset_id: id }).catch(() => { /* a style with no vibe picture has none to clear */ });
}

async function duplicate(id: string): Promise<void> {
  const all = presets(), at = all.findIndex(preset => String(preset.id) === id);
  if (at < 0) return;
  // Its own id and no 참고컷: a look is kept by the preset's id, and the copy has drawn none.
  const { look_hash: _hash, look_preview_url: _url, look_configured: _configured, ...rest } = structuredClone(all[at]!) as StylePreset & Record<string, unknown>;
  void _hash; void _url; void _configured;
  const copy = { ...rest, id: `preset_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, name: `${String(all[at]!.name || '프리셋')} 복사` } as StylePreset;
  await save([...all.slice(0, at + 1), copy, ...all.slice(at + 1)]);
}

const blank = (value: unknown): string => (value === null || value === undefined ? '' : String(value));
const number = (value: unknown): number | null => (String(value ?? '').trim() === '' || !Number.isFinite(Number(value)) ? null : Number(value));

addStore('sty', {
  get: () => {
    const preset = byId(editing);
    if (!preset) return undefined;
    return {
      name: preset.name || '', family: preset.model_family === 'v5' ? 'v5' : 'v4', order: editing === active() ? '1' : editing === second() ? '2' : '0',
      positive: preset.positive || '', negative: preset.negative || '',
      steps: blank(preset.steps), sampler: blank(preset.sampler), scheduler: blank(preset.scheduler), cfg_scale: blank(preset.cfg_scale), cfg_rescale: blank(preset.cfg_rescale),
    };
  },
  set: async patch => {
    const preset = byId(editing);
    if (!preset) return;
    const more: Record<string, unknown> = {};
    if (typeof patch.order === 'string') {
      if (patch.order === '1') more['card.active_preset_id'] = editing;
      else if (editing === active()) throw new Error('1순위는 다른 스타일을 고르면 바뀌어요');
      else more['card.secondary_preset_id'] = patch.order === '2' ? editing : second() === editing ? '' : second();
    }
    const next: StylePreset = {
      ...preset,
      ...(typeof patch.name === 'string' ? { name: patch.name } : {}),
      ...(typeof patch.family === 'string' ? { model_family: patch.family === 'v5' ? 'v5' as const : 'v4' as const } : {}),
      ...(typeof patch.positive === 'string' ? { positive: patch.positive } : {}),
      ...(typeof patch.negative === 'string' ? { negative: patch.negative } : {}),
      // Blank means "as the 그림 settings say": stored as null.
      ...('steps' in patch ? { steps: number(patch.steps) } : {}),
      ...('sampler' in patch ? { sampler: String(patch.sampler || '') || null } : {}),
      ...('scheduler' in patch ? { scheduler: String(patch.scheduler || '') || null } : {}),
      ...('cfg_scale' in patch ? { cfg_scale: number(patch.cfg_scale) } : {}),
      ...('cfg_rescale' in patch ? { cfg_rescale: number(patch.cfg_rescale) } : {}),
    };
    await save(presets().map(row => (String(row.id) === editing ? next : row)), more);
  },
});

/** A style's 참고컷 by its id (이 채팅 노트's style tiles), read from the device the first time any is asked for. */
export function styleLookById(id: string): string {
  askStyleLooks();
  const preset = byId(id);
  return preset ? lookOf(preset) : '';
}

/** The picture a row of the style sheet shows: its 참고컷 or its own Vibe picture. */
export function stylePicture(row: string): string {
  const preset = byId(editing);
  if (!preset) return '';
  return row === '예시 그림' ? lookOf(preset) : row === 'Vibe 그림' || row === '그림체 그림' ? picture(preset.vibe_preview_url || getPresetVibePreviewUrl(String(preset.id))) : '';
}

const base64 = async (file: Blob): Promise<string> => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text = '';
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
};

/**
 * A NovelAI picture's own settings (its artist and quality tags, its negative, its guidance) become a new style, and
 * the picture becomes its 참고컷, as 1.x's 이미지 프리셋 로드 does. The style is not applied until it is tapped.
 */
export async function styleFromPicture(file: File, name: string): Promise<string> {
  const image_b64 = await base64(file);
  const filter_tags = read('card.preset_from_image_filter') !== false;
  const fields = await actions()?.request?.('/v1/presets/from-image', { image_b64, filter_tags }, 60000) as { ok?: boolean; error?: { message?: string }; model_family?: string } & Partial<StylePreset> | undefined;
  if (!fields || fields.ok === false) throw new Error(fields?.error?.message || '그림에서 스타일을 읽지 못했어요');
  const title = name.trim().slice(0, 40) || `새 스타일 ${presets().length + 1}`;
  const made: StylePreset = { id: `preset_${Date.now()}`, name: title, positive: fields.positive || '', negative: fields.negative || '', model_family: fields.model_family === 'v5' ? 'v5' : 'v4',
    ...(fields.steps != null ? { steps: fields.steps } : {}),
    ...(fields.sampler ? { sampler: fields.sampler } : {}),
    ...(fields.scheduler ? { scheduler: fields.scheduler } : {}),
    ...(fields.cfg_scale != null ? { cfg_scale: fields.cfg_scale } : {}), ...(fields.cfg_rescale != null ? { cfg_rescale: fields.cfg_rescale } : {}) };
  await save([...presets(), made]);
  // The picture itself as the style's 참고컷: a style without one is still a style.
  await actions()?.request?.('/v1/presets/look', { preset_id: made.id, image_b64 }, 60000).then(() => actions()?.reload?.(), () => { /* no 참고컷: it can be put in from the style's sheet */ });
  return title;
}
/** Whether a picture holds NovelAI's recipe with a prompt (in its text chunks or its alpha channel). */
async function hasRecipe(blob: Blob): Promise<boolean> {
  try { const meta = await extractNaiMetadata(new Uint8Array(await blob.arrayBuffer())); return !!meta && naiMetaHasPrompt(meta); } catch { return false; }
}
/** 스타일 ⋯ › 봇 · 모듈에서 가져오기: the asset tapped becomes a style, named after the asset. */
export const STYLE_ASSETS: AssetJob = {
  hint: '만들기를 누르면 그림 속 설정으로 스타일을 만들어요',
  usable: hasRecipe,
  pick: async (asset, blob) => {
    if (!await hasRecipe(blob)) throw new Error(`「${asset.name}」에는 NovelAI 정보(텍스트 · 알파값)가 없어요`);
    return `「${await styleFromPicture(new File([blob], asset.name, { type: blob.type || 'image/png' }), asset.name)}」 스타일을 만들었어요`;
  },
};

export const STYLE_LIST: Provider = {
  items,
  pick(id) {
    if (id.startsWith(FOLDER)) { inside = id.slice(FOLDER.length); return true; }
    // A tap applies the style, as in 1.x; the shell then shows its buttons, and a second tap opens it.
    if (id !== active() && byId(id)) void apply(id);
    return false;
  },
  open(id) {
    if (byId(id)) { editing = id; return; }
    // 새 스타일: made at once and edited in place (every row saves as it changes). It is not applied until it is tapped.
    const made: StylePreset = { id: `preset_${Date.now()}`, name: `새 스타일 ${presets().length + 1}`, positive: '', negative: '' };
    editing = made.id;
    void save([...presets(), made]);
  },
  act(name, tools: ListTools) {
    const fail = (error: unknown): void => tools.toast(String((error as Error)?.message || error).slice(0, 140));
    const cut = name.lastIndexOf(' · ');
    const id = cut > 0 ? name.slice(0, cut) : '', what = cut > 0 ? name.slice(cut + 3) : name;
    if (id && byId(id)) {
      // The bar's 🔍: the style's 참고컷 large at once, without opening the style and its picture row.
      if (what === '크게 보기') {
        const look = lookOf(byId(id)!);
        if (look) openImagePeek(look, null, { closeBelow: true }); else tools.toast('참고컷이 아직 없어요 · 참고컷 생성부터 눌러 주세요');
        return true;
      }
      if (what === '참고컷 생성') {
        tools.toast('참고컷을 그리는 중…');
        void actions()?.request?.('/v1/presets/look/generate', { preset_id: id }, 180000).then(async () => { await actions()?.reload?.(); tools.toast('참고컷을 그렸어요'); tools.redraw(); }, fail);
        return true;
      }
      if (what === '참고컷을 Vibe로') {
        // The style's 참고컷 becomes its own Vibe picture, as 캐릭터's 예시 그림을 Vibe로 (the bar's Vibe컷 생성 did nothing).
        const look = lookOf(byId(id)!);
        if (!look) { tools.toast('참고컷이 아직 없어요 · 참고컷 생성부터 눌러 주세요'); return true; }
        void (async () => {
          const image_b64 = await base64(await (await fetch(look)).blob());
          await actions()?.request?.('/v1/nai/vibe', { preset_id: id, image_b64 }, 120000);
          await actions()?.reload?.();
          tools.toast('참고컷을 Vibe 그림으로 넣었어요'); tools.redraw();
        })().catch(fail);
        return true;
      }
      // The bar under the list does what the style's sheet foot does, for the style picked.
      if (what === '복제') { void duplicate(id).then(() => { tools.toast('복제했어요'); tools.redraw(); }, fail); return true; }
      if (what === '삭제') {
        tools.confirm(`「${byId(id)!.name}」 스타일 지우기`, async () => { await remove([id]); tools.toast('지웠어요'); tools.redraw(); });
        return true;
      }
      if (what === '2순위로') { void writeMany({ 'card.secondary_preset_id': second() === id ? '' : id }).then(() => tools.redraw()); return true; }
    }
    // A NovelAI picture's own settings (its artist and quality tags, its negative, its guidance) become a new style.
    if (name === '그림 파일에서 스타일 읽기') {
      void tools.file('image/*').then(async file => {
        if (!file) return;
        tools.toast('그림에서 스타일을 읽는 중…');
        const title = await styleFromPicture(file, file.name.slice(0, file.name.lastIndexOf(".") > 0 ? file.name.lastIndexOf(".") : undefined));
        tools.close(); tools.toast(`「${title}」 스타일을 만들었어요`); tools.redraw();
      }).catch(fail);
      return true;
    }
    if (name === '고른 것 삭제') {
      const gone = tools.ticked(), boxes = tools.tickedFolders();
      if (!gone.length && !boxes.length) { tools.toast('고른 것이 없어요'); return true; }
      tools.confirm(deleteAsk('스타일', gone.length, boxes.length), async () => {
        if (gone.length) await remove(gone);
        if (boxes.length) await STYLE_LIST.dropFolders!(boxes);
        tools.clear(); tools.toast('지웠어요'); tools.redraw();
      });
      return true;
    }
    const ids = tools.chosen();
    if (name === '고른 것 내보내기') {
      const chosen = new Set(ids);
      const rows = presets().filter(preset => chosen.has(String(preset.id))).map(preset => ({ id: String(preset.id || ''), name: String(preset.name || ''), positive: String(preset.positive || ''), negative: String(preset.negative || '') }));
      if (!rows.length) { tools.toast('고른 것이 없어요'); return true; }
      tools.save(JSON.stringify({ presets: rows, active_preset_id: rows.some(row => row.id === active()) ? active() : rows[0]!.id }, null, 2), `inlay-nexus-presets-${new Date().toISOString().slice(0, 10)}.json`);
      return true;
    }
    return false;
  },
  sheetAct(name, tools) {
    const fail = (error: unknown): void => tools.toast(String((error as Error)?.message || error).slice(0, 140));
    const preset = byId(editing);
    if (!preset) return false;
    if (name === '복제') { void duplicate(editing).then(() => { tools.close(); tools.toast('복제했어요'); tools.redraw(); }, fail); return true; }
    if (name === '삭제') {
      tools.confirm(`「${preset.name}」 스타일 지우기`, async () => { await remove([editing]); tools.close(); tools.toast('지웠어요'); tools.redraw(); });
      return true;
    }
    // The style's own picture (Vibe 그림 on NAI4.5, 그림체 그림 on NAI5: one stored picture) taken out.
    if (name === 'Vibe 그림 지우기' || name === '그림체 그림 지우기') {
      void actions()?.request?.('/v1/nai/vibe/clear', { preset_id: editing }, 60000).then(async () => { await actions()?.reload?.(); tools.toast('그림을 뺐어요'); tools.redraw(); }, fail);
      return true;
    }
    // 예시 그림 › 생성: the list bar's 참고컷 생성, for the style that is open (its picture row had only 고르기).
    if (name === '예시 그림 생성') {
      const id = editing;
      if (drawing.has(id)) { tools.toast('참고컷을 그리는 중이에요', true); return true; }
      drawing.add(id); tools.toast('참고컷을 그리는 중…', true);
      void Promise.resolve(actions()?.request?.('/v1/presets/look/generate', { preset_id: id }, 180000)).then(async () => { await actions()?.reload?.(); tools.toast('참고컷을 그렸어요'); tools.redraw(); }, fail).finally(() => drawing.delete(id));
      return true;
    }
    // 예시 그림 › 빼기: the 참고컷 taken out (the button was drawn and did nothing).
    if (name === '예시 그림 지우기') {
      void Promise.resolve(actions()?.request?.('/v1/presets/look/clear', { preset_id: editing }, 60000)).then(async () => { await actions()?.reload?.(); tools.toast('그림을 뺐어요'); tools.redraw(); }, fail);
      return true;
    }
    // The two pictures of a style: 고르기 on the 예시 그림 row puts a 참고컷 in, on the Vibe 그림 (그림체 그림) row the style's own picture.
    const picked = /^(예시 그림|Vibe 그림|그림체 그림) 고르기$/.exec(name);
    if (picked) {
      void tools.file('image/*').then(async file => {
        if (!file) return;
        const image_b64 = await base64(file);
        if (picked[1] === '예시 그림') await actions()?.request?.('/v1/presets/look', { preset_id: editing, image_b64 }, 60000);
        else await actions()?.request?.('/v1/nai/vibe', { preset_id: editing, image_b64 }, 120000);
        await actions()?.reload?.();
        tools.toast('그림을 넣었어요'); tools.redraw();
      }).catch(fail);
      return true;
    }
    return false;
  },
  title: () => byId(editing)?.name || '스타일',
  folders: () => folders().map((folder): [string, string] => [folder.id, folder.name]),
  // The presets' own order is the order (1.x's tile drag): the one dragged takes the place of the one it is set down on.
  reorder: async (ids, onto) => {
    const next = placed(presets(), preset => String(preset.id), ids, onto);
    if (next) await save(next);
  },
  within: folder => { const here = new Set(presets().map(preset => String(preset.id))); return (folders().find(row => row.id === folder)?.members || []).map(String).filter(id => here.has(id)); },
  dropFolders: async gone => { if (gone.includes(inside)) inside = ''; await savePresetFolders(folders().filter(row => !gone.includes(row.id))); },
  // A style sits in one folder at most: moving takes it out of the others first.
  move: async (ids, folder) => { const moved = new Set(ids); await savePresetFolders(folders().map(row => ({ ...row, members: [...row.members.filter(id => !moved.has(id)), ...(row.id === folder ? ids : [])] }))); },
  addFolder: async name => {
    const title = name.trim().slice(0, 80);
    if (!title) throw new Error('폴더 이름을 적어 주세요');
    const made = await savePresetFolders([...folders(), { id: `folder_${Date.now().toString(36)}`, name: title, members: [] }]);
    return made.find(row => row.name === title)?.id || '';
  },
};
