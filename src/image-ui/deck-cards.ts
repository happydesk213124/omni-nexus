import { dbg } from '../core/debug';
import { directInput, listenAt } from '../services/host-input';
import { risuHost } from '../core/host';
import type { StylePreset } from '../core/types';
import { readingReply } from '../domain/viewer/reply-at';
import { getCharRefAssetBytes } from '../services/char-ref-module';
import { getConfig, getPresetLookPreviewUrl, onConfigChange } from '../services/context';
import { deckCard, deckCards, deckSlots, onDeck } from '../services/sound-deck';
import { currentTtsContext } from '../services/tts-context';
import { chatCovered, viewerCovering } from '../services/viewer-presence';
import { chatView } from '../viewer/chat-screen';
import { quiet, release, unwrap } from '../viewer/safe-dom';
import { readOutfits, setOutfit, wearChoices, wearLabel, type OutfitPerson } from './chat-outfits';
import { blobOf, deckThumb } from './deck-thumbs';
import { wearOf, type WearHalf } from '../domain/character/wear-state';

/**
 * Two cards of the floating viewer's deck, painted into the slot the deck hands over (services/sound-deck.ts):
 *  - 설정 (under the deck's own − n + ~ − m + row): one size always. The style in use as a button that opens the
 *    styles as a popup of picture tiles (a tap applies one and closes it); the shares of comics and of POV; the note.
 *  - 인물: a popup of one size (the deck keeps it as tall as it can be). This chat's people as picture tiles (what
 *    each wears here under the name), with a box to look for a name.
 *    A person tapped is shown on their own: their costumes as tiles and their state of dress, each a tap, for this
 *    chat (kept in its note, as 1.x's 세션 작가의 노트 kept them), and 캐릭터 고치기 for their sheet.
 * Pictures are small copies made once (deck-thumbs.ts), so the card stays light however long the lists are.
 * What changes is saved the way the settings window saves it (the frozen UI's own save, so it keeps one copy).
 * Nothing is read from Risu's page until a card is open, and a tap is looked at only while one is.
 */
interface HostPoint { clientX: number; clientY: number }
type Box = { left: number; top: number; right: number; bottom: number };
type Actions = {
  save?: (patch: Record<string, unknown>) => Promise<void>;
  request?: (path: string, body?: unknown) => Promise<unknown>;
  characterTarget?: () => { session_id?: string; character_id?: string };
};

/** 그림 중 만화 and 내 시점 (POV): a share of a reply's pictures, as 2.0's settings show them. */
const SHARES: [number, string][] = [[0, '끔'], [25, '25%'], [50, '50%'], [75, '75%'], [100, '전부']];
/** Tiles shown before 더 보기: a long list is a few rows, not a wall. */
const FIRST = 12;
const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
const actions = (): Actions | undefined => Reflect.get(globalThis, '__OMNI_SETTINGS_ACTIONS__') as Actions | undefined;
const LABEL = 'font-size:11px;color:var(--nx-mute);margin:8px 2px 5px';
const GRID = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px';
const chip = (act: string, label: string, on = false, grow = false): string =>
  `<button type="button" data-dk="${esc(act)}" style="${grow ? 'flex:1 1 0;min-width:0;' : ''}min-height:32px;padding:0 ${/^(comic|pov):/.test(act) ? 2 : 10}px;border:0;border-radius:10px;font:600 12px/1 system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;cursor:pointer;background:${on ? 'var(--nx-accent-soft)' : 'var(--nx-panel2)'};color:${on ? 'var(--nx-accent-text)' : 'var(--nx-text)'}">${esc(label)}</button>`;
/** A picture tile, as the 1.x session note's tiles: the picture fills it, the name sits on a shade at its foot. */
function tile(act: string, picture: string, label: string, on: boolean, tall: boolean, badge = '', word = ''): string {
  const face = picture
    ? `<img src="${esc(picture)}" alt="" loading="lazy" decoding="async" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none">`
    : word
      ? `<span style="position:absolute;inset:0 0 18px;display:grid;place-items:center;font:700 13px/1.2 system-ui,sans-serif;color:var(--nx-text)">${esc(word)}</span>`
      : `<span style="position:absolute;inset:0;display:grid;place-items:center;font:700 20px/1 system-ui,sans-serif;color:var(--nx-mute)">${esc([...label][0] || '·')}</span>`;
  return `<button type="button" data-dk="${esc(act)}" style="position:relative;display:block;width:100%;aspect-ratio:${tall ? '3/4' : '1/1'};padding:0;overflow:hidden;border:0;border-radius:10px;cursor:pointer;background:linear-gradient(160deg,var(--nx-panel2),var(--nx-panel));${on ? 'outline:2px solid var(--nx-accent);outline-offset:-2px;' : ''}">${face}`
    + (badge ? `<span style="position:absolute;top:4px;left:4px;padding:1px 6px;border-radius:999px;background:var(--nx-accent);color:var(--nx-accent-ink,#201704);font:700 10px/16px system-ui,sans-serif">${esc(badge)}</span>` : '')
    + `<span style="position:absolute;left:0;right:0;bottom:0;padding:14px 4px 4px;background:linear-gradient(transparent,rgba(0,0,0,.82));color:#fff;font:600 11px/1.2 system-ui,sans-serif;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 2px #000">${esc(label)}</span></button>`;
}

let installed = false, doc: SafeDocument | null = null, clickId = '';
let painted = '', paintedHead = '', paintedOn: SafeElement | null = null, acts: string[] = [], said = '', sayTimer: ReturnType<typeof setTimeout> | undefined;
let cast: OutfitPerson[] = [], castFor = '', castAsked = 0;
let ticking = false, rerun = false;
/** 인물: the person tapped (scope + id), and what is typed in the box. 더 보기 per card. */
let chosen = '', words = '', allPeople = false;
let finder: ReturnType<typeof setInterval> | undefined;

function say(text: string): void {
  said = text;
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => { said = ''; run(); }, 3200);
  run();
}
const more = (act: string, left: number): string => (left > 0 ? `<div style="display:flex;margin-top:6px">${chip(act, `더 보기 · ${left}개`, false, true)}</div>` : '');

/** The 참고컷 of the styles are read from the device the first time 설정 opens (the settings carry none until then). */
let looksAsked = false;
function askLooks(): void {
  if (looksAsked) return;
  looksAsked = true;
  const native = Reflect.get(globalThis, '__INLAY_NATIVE__') as { hydrateSettingsPreviews?: (tab: string) => Promise<boolean> } | undefined;
  void Promise.resolve(native?.hydrateSettingsPreviews?.('style_presets')).then(() => run(), () => { looksAsked = false; });
}
const lookOf = (preset: StylePreset): string => String(preset.look_preview_url || getPresetLookPreviewUrl(String(preset.id)) || '');

/**
 * 설정 stays one size: the style in use as one button, the shares of comics and of POV, the note. The styles are a
 * popup over it (the picker): the deck makes the card as tall as it can be while it is up, the list scrolling inside.
 * The styles as tiles in the card made it grow and shrink with the list.
 */
let picking = false;
const tall = (on: boolean): void => { try { deckSlots()?.tall?.(on); } catch { /* an older deck: the card just grows */ } };
/** The head of a popup: it stays in sight while the list under it scrolls (the card is the scroller). */
const STICKY = 'position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:8px;margin:0 -10px 6px;padding:8px 10px;background:var(--nx-panel);border-bottom:1px solid var(--nx-line)';
const nearest = (share: number): number => SHARES.reduce((best, [value]) => (Math.abs(value - share) < Math.abs(best - share) ? value : best), 0);
/** What a press said, on a line that is always there (a line that came and went moved the card). */
const saidLine = (): string => `<div style="min-height:16px;margin-top:6px;font-size:11px;line-height:16px;color:var(--nx-accent-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(said)}</div>`;

function quickHtml(): string {
  const card = getConfig().card as Record<string, unknown>;
  const presets = (Array.isArray(card.presets) ? card.presets : []) as StylePreset[], active = String(card.active_preset_id || ''), second = String(card.secondary_preset_id || '');
  if (picking) return pickerHtml(presets, active, second);
  const comic = card.comic_gen === 'off' || card.comic_gen === false ? 0 : Number(card.comic_gen_ratio ?? 50);
  // The same share 2.0's 그림 › 내 시점 shows (POV off is 0).
  const pov = card.pov_mode === true ? Number(card.pov_ratio ?? 100) : 0;
  // The style that draws in this chat (its own, its bot's, or the 전역 one), read once per chat.
  const chatNow = chatTarget().session_id;
  if (bindingsFor !== chatNow) { bindingsFor = chatNow; void readBindings().then(run); }
  const now = styleNow(presets, active), current = now.preset;
  acts =['pick:style', ...SHARES.map(([value]) => `comic:${value}`), ...SHARES.map(([value]) => `pov:${value}`), 'note'];
  const row = (kind: string, share: number): string => `<div style="display:flex;gap:4px">${SHARES.map(([value, label]) => chip(`${kind}:${value}`, label, value === nearest(share), true)).join('')}</div>`;
  return `<div style="${LABEL}">스타일</div><div style="display:flex">${chip('pick:style', `${current?.name || '고르지 않음'}${now.whose ? ` · ${now.whose}` : ''}  ›`, false, true)}</div>`
    + `<div style="${LABEL}">그림 중 만화</div>${row('comic', comic)}`
    + `<div style="${LABEL}">내 시점 (pov)</div>${row('pov', pov)}`
    + `<div style="display:flex;margin-top:10px">${chip('note', '이 채팅 노트', false, true)}</div>${saidLine()}`;
}
/**
 * The picker: every style as a picture tile, the one in use first; a tap puts it on and closes the picker. All of them
 * at once, scrolled through: a "더 보기 · 25개" button added rows that were gone again the next time, and the popup is as
 * tall as its tiles (the deck's `tall`), so it is never longer than the list. Pictures load as they scroll into sight.
 */
function pickerHtml(presets: StylePreset[], active: string, second: string): string {
  askLooks();
  // In 이 채팅 / 이 캐릭터 the tile on is what that one is bound to; following the one above is a tile of its own.
  const picked = pickScope === 'all' ? active : pickScope === 'chat' ? bound.chat : bound.bot;
  const follows: [string, string, string][] = pickScope === 'chat' ? [['', '캐릭터대로', '캐릭터'], ['omni', '전역대로', '전역']] : pickScope === 'bot' ? [['', '전역대로', '전역']] : [];
  const shown = [...presets.filter(preset => String(preset.id) === active), ...presets.filter(preset => String(preset.id) !== active)];
  const scopes: [PickScope, string][] = [['all', '전역'], ['chat', '이 채팅'], ['bot', '이 캐릭터']];
  acts = [...scopes.map(([scope]) => `scope:${scope}`), 'pick:close', ...follows.map(([value]) => `follow:${value}`), ...shown.map(preset => `style:${preset.id}`)];
  const tiles = follows.map(([value, label, word]) => tile(`follow:${value}`, '', label, bound.read && picked === value, false, '', word)).join('') + shown.map(preset => {
    const look = lookOf(preset), id = String(preset.id);
    const picture = look ? deckThumb(`style:${id}:${look.length}:${look.slice(-24)}`, () => blobOf(look), run) : '';
    const badge = pickScope === 'all' ? (id === active ? '1순위' : id === second ? '2순위' : '') : '';
    return tile(`style:${id}`, picture, preset.name || '이름 없음', (pickScope === 'all' || bound.read) && id === picked, false, badge);
  }).join('');
  // The head: whose style is being chosen (the words "스타일 고르기" took the room these need), and 닫기.
  return `<div style="${STICKY}"><div style="flex:1;min-width:0;display:flex;gap:4px">${scopes.map(([scope, label]) => chip(`scope:${scope}`, label, scope === pickScope, true)).join('')}</div>${chip('pick:close', '닫기')}</div>`
    + (tiles ? `<div style="${GRID}">${tiles}</div>` : '<div style="color:var(--nx-mute);padding:4px 2px">스타일이 없어요. 2.0 설정 › 스타일에서 만들어요.</div>');
}

/**
 * Whose style the picker chooses: 전역 (the style in use everywhere), 이 채팅 (this chat only) or 이 캐릭터 (this bot in
 * every chat): the bindings 이 채팅 노트 had them in (`/v1/preset-bindings`; a chat follows its bot, a bot the 전역 one).
 * It opens on the one that decides now.
 */
type PickScope = 'all' | 'chat' | 'bot';
let pickScope: PickScope = 'all';
let bound = { chat: '', bot: '', read: false }, bindingsFor: string | null = null;
const chatTarget = (): { session_id: string; character_id: string } => { const target = actions()?.characterTarget?.(); return { session_id: String(target?.session_id || ''), character_id: String(target?.character_id || '') }; };
async function readBindings(): Promise<void> {
  const request = actions()?.request, target = chatTarget(), t = encodeURIComponent;
  bound = { chat: '', bot: '', read: false };
  if (!request) return;
  const reply = await request(`/v1/preset-bindings?character_id=${t(target.character_id)}&session_id=${t(target.session_id)}`).catch(() => null) as { session?: string; character?: string } | null;
  bound = { chat: String(reply?.session || ''), bot: String(reply?.character || ''), read: true };
  pickScope = bound.chat ? 'chat' : bound.bot ? 'bot' : 'all';
}
/** The style that draws in this chat now, and whose choice it is. */
function styleNow(presets: StylePreset[], active: string): { preset: StylePreset | undefined; whose: string } {
  const byId = (id: string) => presets.find(preset => String(preset.id) === id);
  if (bound.chat && bound.chat !== 'omni' && byId(bound.chat)) return { preset: byId(bound.chat), whose: '이 채팅' };
  if (bound.chat !== 'omni' && bound.bot && byId(bound.bot)) return { preset: byId(bound.bot), whose: '이 캐릭터' };
  return { preset: byId(active), whose: '' };
}
/** A binding chosen in the picker: '' follows the one above, 'omni' (a chat) the 전역 one. */
async function bind(scope: 'chat' | 'bot', value: string, said: string): Promise<void> {
  const request = actions()?.request, target = chatTarget();
  if (!request) { say('아직 준비되지 않았어요.'); return; }
  if (scope === 'chat' ? !target.session_id : !target.character_id) { say('봇과의 채팅을 연 뒤에 정할 수 있어요'); return; }
  const reply = await request('/v1/preset-bindings', { character_id: target.character_id, session_id: target.session_id, [scope === 'chat' ? 'session' : 'character']: value }).catch(error => ({ ok: false, error: { message: String((error as Error)?.message || error) } })) as { ok?: boolean; error?: { message?: string } } | null;
  if (reply?.ok === false) { say(`정하지 못했어요 · ${String(reply.error?.message || '').slice(0, 80)}`); return; }
  bound = { ...bound, [scope]: value };
  picking = false; tall(false);
  say(said);
}

/** The open chat's people and what they wear in it: read when 인물 opens, and again after something is changed. */
async function readCast(force = false): Promise<void> {
  const context = await currentTtsContext({ chatOnly: true }).catch(() => null), chat = String(context?.chatId ?? context?.characterId ?? '');
  if (!force && chat === castFor && Date.now() - castAsked < 4000) return;
  castFor = chat; castAsked = Date.now();
  cast = (await readOutfits().catch(() => ({ sid: '', people: [] as OutfitPerson[] }))).people;
}
const costumeName = (name: string, index: number): string => (index === 0 && (!name || name === 'default') ? '기본' : name || `옷 ${index + 1}`);
/** A picture of the roster by its hash, small. */
const pictureBy = (hash: string, shape: 'person' | 'square'): string => (hash ? deckThumb(`char:${hash}`, async () => { const bytes = await getCharRefAssetBytes(hash); return bytes?.byteLength ? new Blob([bytes]) : null; }, run, shape) : '');

/** The box to look for a name: Risu's own page takes the typing, and what is typed is read from it (see `watchFinder`). */
// 인물 is a popup (the deck keeps it as tall as it can be): its head, the box and 닫기, stays in sight over the list.
const castHead = (): string => `<div style="${STICKY}"><div style="flex:1;display:flex;align-items:center;gap:6px;padding:0 10px;min-height:32px;border-radius:10px;background:var(--nx-panel2);color:var(--nx-mute)">`
  + `<span style="flex:none;font-size:12px">찾기</span><div data-dk-find="1" contenteditable="true" role="searchbox" aria-label="이름 찾기" style="flex:1;min-width:0;min-height:20px;outline:none;color:var(--nx-text);font:13px/20px system-ui,sans-serif;white-space:nowrap;overflow:hidden;user-select:text;-webkit-user-select:text"></div></div>`
  + `${chip('close', '닫기')}</div>`;
function castBody(): string {
  if (chosen && !cast.some(one => one.id === chosen)) chosen = '';
  const picked = cast.find(one => one.id === chosen);
  // The list's head (drawn above the body) holds 닫기, the first button of the card.
  acts = picked ? [] : ['close'];
  return picked ? personBody(picked) : listBody();
}
/** Everybody, as tiles: what each wears in this chat is the line under the name. */
function listBody(): string {
  const wanted = words.trim().toLowerCase();
  const found = !wanted ? cast : cast.filter(one => one.name.toLowerCase().includes(wanted));
  const shown = allPeople || wanted ? found.slice(0, 60) : found.slice(0, FIRST);
  const tiles = shown.map(one => {
    acts.push(`who:${one.id}`);
    const at = Math.max(0, one.costumes.findIndex(look => look.name === one.costume));
    return `<div style="min-width:0">${tile(`who:${one.id}`, pictureBy(one.picture, 'person'), one.name, false, true, one.global ? '전역' : '')}<div style="margin-top:3px;font-size:10.5px;line-height:1.3;color:var(--nx-mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(costumeName(one.costume, at))} · ${esc(wearLabel(one.wear))}</div></div>`;
  }).join('');
  if (shown.length < found.length) acts.push('more:people');
  acts.push('char');
  const empty = cast.length ? '찾는 이름이 없어요.' : '이 채팅에 등록된 캐릭터가 없어요.';
  return `${tiles ? `<div style="${GRID}">${tiles}</div>` : `<div style="color:var(--nx-mute);padding:4px 2px">${empty}</div>`}${more('more:people', found.length - shown.length)}`
    + `<div style="display:flex;margin-top:10px">${chip('char', '캐릭터 고치기', false, true)}</div>${saidLine()}`;
}
/** One person: back, their costumes in a row of tiles, their state of dress, their sheet. Nothing below the fold. */
function personBody(one: OutfitPerson): string {
  const half = wearChoices(one), now = wearOf(one.wear);
  acts.push('back', 'close');
  const head = `<div style="${STICKY}">${chip('back', '‹ 인물')}<b style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(one.name)}</b><span style="font-size:11px;color:var(--nx-mute)">${one.global ? '전역' : '이 봇'}</span>${chip('close', '닫기')}</div>`;
  const looks = one.costumes.map((look, index) => {
    acts.push(`look:${index}`);
    return `<div style="flex:0 0 76px">${tile(`look:${index}`, pictureBy(look.picture, 'person'), costumeName(look.name, index), look.name === one.costume, true)}</div>`;
  }).join('');
  const side = (label: string, part: 'top' | 'bottom'): string => {
    const options: [WearHalf, string][] = [['on', '입음'], ...(half.half ? [['half', '풀어짐'] as [WearHalf, string]] : []), ...(half.off ? [['off', '벗음'] as [WearHalf, string]] : []), ['torn', '찢어짐']];
    return `<div style="display:flex;align-items:center;gap:4px;margin-top:4px"><span style="flex:0 0 34px;font-size:11px;color:var(--nx-mute)">${label}</span>${options.map(([value, name]) => { acts.push(`half:${part}:${value}`); return chip(`half:${part}:${value}`, name, now[part] === value, true); }).join('')}</div>`;
  };
  const dress = side('위', 'top') + side('아래', 'bottom');
  acts.push('char');
  return head
    + `<div style="${LABEL}">옷 · 이 채팅에서</div><div style="display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;overscroll-behavior:contain">${looks}</div>`
    + `<div style="${LABEL}">옷 상태 · ${esc(wearLabel(one.wear))}</div>${dress}`
    + `<div style="display:flex;margin-top:10px">${chip('char', `「${one.name}」 고치기`, false, true)}</div>${saidLine()}`;
}

async function messageAction(kind: string): Promise<void> {
  const go = Reflect.get(globalThis, '__OMNI_MESSAGE_ACTION__');
  if (typeof go !== 'function') { say('Omni가 아직 준비되지 않았어요.'); return; }
  // The note is the chat's and the lists are the bot's: only the note looks for the reply being read.
  let index = -1;
  if (kind === 'note') {
    const [context, view] = await Promise.all([currentTtsContext({ chatOnly: true }), doc ? chatView(doc) : null]);
    index = readingReply(context.messages.map(message => message?.role), view ?? { center: -1, atBottom: true });
  }
  const result = await go(kind, index);
  if (result !== true && typeof result === 'string' && result.trim()) say(result.trim().slice(0, 120));
}

async function press(act: string): Promise<void> {
  if (act === 'more:people') { allPeople = true; run(); return; }
  if (act.startsWith('who:')) { chosen = act.slice(4); run(); return; }
  if (act === 'back') { chosen = ''; run(); return; }
  if (act === 'close') { deckSlots()?.toggle('cast'); return; }
  if (act === 'pick:style') { picking = true; tall(true); run(); void readBindings().then(run); return; }
  if (act.startsWith('scope:')) { pickScope = act.slice(6) as PickScope; run(); return; }
  if (act.startsWith('follow:')) {
    const value = act.slice(7);
    if (pickScope === 'chat') await bind('chat', value, value === 'omni' ? '이 채팅은 전역 스타일로 그려요' : '이 채팅은 이 캐릭터의 스타일을 따라요');
    else if (pickScope === 'bot') await bind('bot', '', '이 캐릭터는 전역 스타일을 따라요');
    return;
  }
  if (act === 'pick:close') { picking = false; tall(false); run(); return; }
  if (act === 'char') {
    // The person picked opens on their 옷 tab in the 2.0 window; with nobody picked, the list.
    const picked = cast.find(one => one.id === chosen), open = Reflect.get(globalThis, '__OMNI_UI2_OPEN__');
    if (typeof open === 'function' && await (open as (spec: { place: string; person?: string; tab?: number }) => Promise<boolean>)(picked ? { place: 'chars', person: picked.name, tab: 1 } : { place: 'chars' })) return;
    await messageAction('char');
    return;
  }
  if (act === 'preset' || act === 'note') { await messageAction(act); return; }
  const save = actions()?.save;
  if (act.startsWith('style:')) {
    const card = getConfig().card as Record<string, unknown>, id = act.slice(6);
    const preset = ((Array.isArray(card.presets) ? card.presets : []) as StylePreset[]).find(one => String(one.id) === id);
    if (preset && pickScope !== 'all') { await bind(pickScope, id, `「${preset.name || '이름 없음'}」 스타일 · ${pickScope === 'chat' ? '이 채팅에서만' : '이 캐릭터의 채팅마다'}`); return; }
    if (!preset || !save) { say('아직 준비되지 않았어요.'); return; }
    // The applied style's tags go with it: generation falls back to them (as the style list saves it).
    await save({ card: { active_preset_id: id, custom_pos: preset.positive || '', custom_neg: preset.negative || '' } });
    // Picked: the popup goes, and 설정 says what is on now.
    picking = false; tall(false);
    // 전역 changed while this chat has a style of its own: say so, or the picture keeps the other look with no word why.
    const own = styleNow((Array.isArray(card.presets) ? card.presets : []) as StylePreset[], id);
    say(own.whose ? `전역은 「${preset.name || '이름 없음'}」 · 여기는 ${own.whose} 스타일 「${own.preset?.name || ''}」` : `「${preset.name || '이름 없음'}」 스타일로 그려요`);
    return;
  }
  if (act.startsWith('comic:')) {
    const share = Number(act.slice(6));
    if (!save) { say('아직 준비되지 않았어요.'); return; }
    await save({ card: share > 0 ? { comic_gen: 'on', comic_gen_ratio: share } : { comic_gen: 'off' } });
    say(share >= 100 ? '모든 그림을 만화로 그려요' : share > 0 ? `전체 그림 중 약 ${share}%를 만화로 그려요` : '만화는 그리지 않아요');
    return;
  }
  if (act.startsWith('pov:')) {
    const share = Number(act.slice(4));
    if (!save) { say('아직 준비되지 않았어요.'); return; }
    // As 2.0's 내 시점 saves it: POV on with its share, or off (the share kept for next time).
    await save({ card: share > 0 ? { pov_mode: true, pov_ratio: share } : { pov_mode: false } });
    say(share >= 100 ? '모든 장면을 내 시점으로 그려요' : share > 0 ? `전체 장면 중 약 ${share}%를 내 시점으로 그려요` : '내 시점(POV)은 쓰지 않아요');
    return;
  }
  // 옷 · 옷 상태: for this chat, saved at once; the card is read again so it says what is kept.
  const one = cast.find(person => person.id === chosen);
  if (!one) return;
  if (act.startsWith('look:')) {
    const look = one.costumes[Number(act.slice(5))];
    if (!look || look.name === one.costume) return;
    await setOutfit(one, { costume: look.name });
    await readCast(true);
    say(`${one.name} · ${costumeName(look.name, Number(act.slice(5)))}${look.name === 'default' ? ' 옷' : ''}으로 그려요`);
    return;
  }
  if (act.startsWith('half:')) {
    const [, part, value] = act.split(':') as [string, 'top' | 'bottom', WearHalf];
    await setOutfit(one, { wear: { [part]: value } });
    await readCast(true);
    return;
  }
}

const box = (rect: Box): Box => ({ left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom });
const inside = (point: HostPoint, rect: Box): boolean => point.clientX >= rect.left && point.clientX <= rect.right && point.clientY >= rect.top && point.clientY <= rect.bottom;

/** A tap: looked at only while a card of ours is open and the tap is on it. The card scrolls, so its buttons are read now. */
async function onClick(point: HostPoint): Promise<void> {
  const panel = paintedOn, kind = deckCard();
  if (!panel || !painted || (kind !== 'quick' && kind !== 'cast') || !Number.isFinite(point?.clientX) || !Number.isFinite(point?.clientY)) return;
  if (!inside(point, box(await panel.getBoundingClientRect()))) return;
  const nodes = await unwrap(await panel.querySelectorAll('[data-dk]'));
  let hit = '';
  try {
    const rects = await Promise.all(nodes.map(node => node.getBoundingClientRect()));
    const at = rects.findIndex(rect => rect.width > 0 && inside(point, box(rect)));
    if (at >= 0) hit = acts[at] || '';
  } finally { for (const node of nodes) await release(node); }
  if (hit) await press(hit);
}

/** While 인물 is open, what is typed in its box is read twice a second (one call); a change draws the list again. */
function watchFinder(on: boolean): void {
  if (!on) { clearInterval(finder); finder = undefined; return; }
  if (finder) return;
  finder = setInterval(() => {
    const panel = paintedOn;
    if (!panel || deckCard() !== 'cast') { watchFinder(false); return; }
    void (async () => {
      const box = await panel.querySelector('[data-dk-find]');
      if (!box) return;
      try {
        const typed = String(await box.textContent() || '');
        if (typed !== words) { words = typed; run(); }
      } finally { await release(box); }
    })().catch(() => {});
  }, 500);
}

let buttonStops:Array<()=>Promise<void>>=[];
async function wirePanel(panel?:SafeElement) {
  if(!directInput())return;
  await Promise.allSettled(buttonStops.splice(0).map(stop=>stop()));
  if(!panel)return;
  const commands=acts.slice();
  const buttons=await unwrap(await panel.querySelectorAll('[data-dk]'));
  await Promise.all(buttons.map(async(node,index)=>{
    const command=commands[index];
    if(!command){await release(node);return;}
    const stop=await listenAt(node,'click',()=>{
      if(panel===paintedOn && painted && !viewerCovering())return press(command);
    });
    buttonStops.push(async()=>{await stop();await release(node);});
  }));
}
async function step(): Promise<void> {
  const slots = deckSlots(), panel = slots?.panel ?? null, kind = deckCard();
  if (!panel || (kind !== 'quick' && kind !== 'cast')) {
    await wirePanel();
    if (painted && paintedOn) await quiet(paintedOn.setInnerHTML(''));
    painted = ''; paintedHead = ''; paintedOn = panel; words = ''; chosen = ''; allPeople = false; picking = false; bindingsFor = null;
    watchFinder(false);
    return;
  }
  if (!doc) {
    doc = await risuHost()?.getRootDocument?.() ?? null;
    if (!doc) return;
    if(!directInput())clickId = String(await doc.addEventListener('click', (point: HostPoint) => { void onClick(point).catch(error => dbg('deck.cards.press', { message: String(error) }, 'warn')); }));
  }
  if (kind === 'cast') {
    await readCast();
    const head = chosen ? '' : castHead(), body = castBody();
    // The box is drawn once per opening, so what is being typed (and where) is never wiped: only the list under it changes.
    if (paintedHead === head && panel === paintedOn) {
      if (body === painted) return;
      const list = await panel.querySelector('[data-dk-body]');
      if (list) { try { await list.setInnerHTML(body); } finally { await release(list); } painted = body; await wirePanel(panel); slots?.resized(); return; }
    }
    await panel.setInnerHTML(`${head}<div data-dk-body="1">${body}</div>`);
    painted = body; paintedHead = head; paintedOn = panel;
    await wirePanel(panel);
    watchFinder(true);
    slots?.resized();
    return;
  }
  watchFinder(false);
  // 인물 opened over 설정 and back: the deck forgot the picker was up (it is tall again only while it is).
  if (picking) tall(true);
  const html = quickHtml();
  if (html === painted && panel === paintedOn && !paintedHead) return;
  await panel.setInnerHTML(html);
  painted = html; paintedHead = ''; paintedOn = panel;
  await wirePanel(panel);
  // The card is as tall as what it holds: the deck reads where it is again.
  slots?.resized();
}

/** A step now; asked for while one is under way, one more as it ends. */
function run(): void {
  if (ticking) { rerun = true; return; }
  ticking = true; rerun = false;
  void step().catch(error => dbg('deck.cards.paint', { message: String(error) }, 'warn')).finally(() => { ticking = false; if (rerun) run(); });
}

export function installDeckCards(): void {
  if (installed) return;
  installed = true;
  // 옴니 뷰어 answers this once it is up; until then (or on a host without its button) the shared check does.
  if (typeof Reflect.get(globalThis, '__OMNI_VIEWER_COVERS__') !== 'function') Reflect.set(globalThis, '__OMNI_VIEWER_COVERS__', chatCovered);
  onDeck(run);
  onConfigChange(run);
  deckCards(true);
  void clickId;
}
