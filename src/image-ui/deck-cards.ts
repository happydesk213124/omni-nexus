import { dbg } from '../core/debug';
import { risuHost } from '../core/host';
import type { CharacterRecord, StylePreset } from '../core/types';
import { unifiedSessionIdForCharacter } from '../core/util/text';
import { readingReply } from '../domain/viewer/reply-at';
import { getCharRefAssetBytes } from '../services/char-ref-module';
import { listCharacters, upsertCharacter } from '../services/characters';
import { getConfig, getPresetLookPreviewUrl, onConfigChange } from '../services/context';
import { deckCard, deckCards, deckSlots, onDeck } from '../services/sound-deck';
import { currentTtsContext } from '../services/tts-context';
import { chatCovered } from '../services/viewer-presence';
import { chatView } from '../viewer/chat-screen';
import { quiet, release, unwrap } from '../viewer/safe-dom';
import { blobOf, deckThumb } from './deck-thumbs';

/**
 * Two cards of the floating viewer's deck, painted into the slot the deck hands over (services/sound-deck.ts):
 *  - 설정 (under the deck's own − + row): the styles as picture tiles, the one in use outlined and a tap applying
 *    another; how much of the pictures are comics; the way to the style list and this chat's note.
 *  - 인물: this bot's people and the shared ones as picture tiles, with a box to look for a name. A person tapped
 *    shows their costumes as tiles under the list; a tap puts one on. 캐릭터 고치기 opens that person's sheet.
 * Pictures are small copies made once (deck-thumbs.ts), so the card stays light however long the lists are.
 * What changes is saved the way the settings window saves it (the frozen UI's own save, so it keeps one copy).
 * Nothing is read from Risu's page until a card is open, and a tap is looked at only while one is.
 */
interface HostPoint { clientX: number; clientY: number }
type Box = { left: number; top: number; right: number; bottom: number };
type Actions = { save?: (patch: Record<string, unknown>) => Promise<void> };
type Costume = { name?: string; image_hash?: string };
type Person = { scope: string; row: CharacterRecord };

const GLOBAL = '__global__';
const SHARES: [number, string][] = [[0, '끔'], [25, '가끔'], [50, '반반'], [75, '자주'], [100, '전부']];
/** Tiles shown before 더 보기: a long list is a few rows, not a wall. */
const FIRST = 12;
const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
const actions = (): Actions | undefined => Reflect.get(globalThis, '__OMNI_SETTINGS_ACTIONS__') as Actions | undefined;
const LABEL = 'font-size:11px;color:var(--nx-mute);margin:8px 2px 5px';
const GRID = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px';
const chip = (act: string, label: string, on = false, grow = false): string =>
  `<button type="button" data-dk="${esc(act)}" style="${grow ? 'flex:1 1 0;' : ''}min-height:32px;padding:0 10px;border:0;border-radius:10px;font:600 12px/1 system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;cursor:pointer;background:${on ? 'var(--nx-accent-soft)' : 'var(--nx-panel2)'};color:${on ? 'var(--nx-accent-text)' : 'var(--nx-text)'}">${esc(label)}</button>`;
/** A picture tile, as the 1.x session note's tiles: the picture fills it, the name sits on a shade at its foot. */
function tile(act: string, picture: string, label: string, on: boolean, tall: boolean, badge = ''): string {
  const face = picture
    ? `<img src="${esc(picture)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none">`
    : `<span style="position:absolute;inset:0;display:grid;place-items:center;font:700 20px/1 system-ui,sans-serif;color:var(--nx-mute)">${esc([...label][0] || '·')}</span>`;
  return `<button type="button" data-dk="${esc(act)}" style="position:relative;display:block;width:100%;aspect-ratio:${tall ? '3/4' : '1/1'};padding:0;overflow:hidden;border:0;border-radius:10px;cursor:pointer;background:linear-gradient(160deg,var(--nx-panel2),var(--nx-panel));${on ? 'outline:2px solid var(--nx-accent);outline-offset:-2px;' : ''}">${face}`
    + (badge ? `<span style="position:absolute;top:4px;left:4px;padding:1px 6px;border-radius:999px;background:var(--nx-accent);color:var(--nx-accent-ink,#201704);font:700 10px/16px system-ui,sans-serif">${esc(badge)}</span>` : '')
    + `<span style="position:absolute;left:0;right:0;bottom:0;padding:14px 4px 4px;background:linear-gradient(transparent,rgba(0,0,0,.82));color:#fff;font:600 11px/1.2 system-ui,sans-serif;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 2px #000">${esc(label)}</span></button>`;
}

let installed = false, doc: SafeDocument | null = null, clickId = '';
let painted = '', paintedHead = '', paintedOn: SafeElement | null = null, acts: string[] = [], said = '', sayTimer: ReturnType<typeof setTimeout> | undefined;
let cast: Person[] = [], castFor = '', castAsked = 0;
let ticking = false, rerun = false;
/** 인물: the person tapped (scope + id), and what is typed in the box. 더 보기 per card. */
let chosen = '', words = '', allStyles = false, allPeople = false;
let finder: ReturnType<typeof setInterval> | undefined;

function say(text: string): void {
  said = text;
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => { said = ''; run(); }, 3200);
  run();
}
const saidHtml = (): string => (said ? `<div style="${LABEL};color:var(--nx-accent-text)">${esc(said)}</div>` : '');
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

function quickHtml(): string {
  askLooks();
  const card = getConfig().card as Record<string, unknown>;
  const presets = (Array.isArray(card.presets) ? card.presets : []) as StylePreset[], active = String(card.active_preset_id || ''), second = String(card.secondary_preset_id || '');
  const share = card.comic_gen === 'off' || card.comic_gen === false ? 0 : Number(card.comic_gen_ratio ?? 50);
  const near = SHARES.reduce((best, [value]) => (Math.abs(value - share) < Math.abs(best - share) ? value : best), 0);
  // The one in use first, so it is in sight with the list folded.
  const ordered = [...presets.filter(preset => String(preset.id) === active), ...presets.filter(preset => String(preset.id) !== active)];
  const shown = allStyles ? ordered : ordered.slice(0, FIRST);
  acts = [...shown.map(preset => `style:${preset.id}`), ...(shown.length < ordered.length ? ['more:style'] : []), ...SHARES.map(([value]) => `comic:${value}`), 'preset', 'note'];
  const tiles = shown.map(preset => {
    const look = lookOf(preset), id = String(preset.id);
    const picture = look ? deckThumb(`style:${id}:${look.length}:${look.slice(-24)}`, () => blobOf(look), run) : '';
    return tile(`style:${id}`, picture, preset.name || '이름 없음', id === active, false, id === active ? '1순위' : id === second ? '2순위' : '');
  }).join('');
  return `<div style="${LABEL}">스타일</div><div style="${GRID}">${tiles}</div>${more('more:style', ordered.length - shown.length)}`
    + `<div style="${LABEL}">그림 중 만화</div><div style="display:flex;gap:4px">${SHARES.map(([value, label]) => chip(`comic:${value}`, label, value === near, true)).join('')}</div>`
    + `<div style="display:flex;gap:4px;margin-top:10px">${chip('preset', '스타일 고치기', false, true)}${chip('note', '이 채팅 노트', false, true)}</div>${saidHtml()}`;
}

/** This bot's people, then the shared ones: read when 인물 opens, and again after a costume is put on. */
async function readCast(force = false): Promise<void> {
  const context = await currentTtsContext({ chatOnly: true }).catch(() => null), bot = String(context?.characterId || '');
  if (!force && bot === castFor && Date.now() - castAsked < 4000) return;
  castFor = bot; castAsked = Date.now();
  const session = bot ? unifiedSessionIdForCharacter(bot) : '';
  const [own, shared] = await Promise.all([session ? listCharacters(session).catch(() => []) : Promise.resolve([]), listCharacters(GLOBAL).catch(() => [])]);
  cast = [...own.map(row => ({ scope: session, row })), ...shared.map(row => ({ scope: GLOBAL, row }))].filter(one => one.row?.name);
}
const costumesOf = (row: CharacterRecord): Costume[] => (Array.isArray(row.costumes) && row.costumes.length ? row.costumes : [{ name: 'default' }]) as Costume[];
const keyOf = (one: Person): string => `${one.scope}\u0000${String(one.row.id)}`;
const costumeName = (costume: Costume | undefined, index: number): string => (index === 0 && (!costume?.name || costume.name === 'default') ? '기본' : String(costume?.name || `옷 ${index + 1}`));
/** A picture of the roster by its hash, small. */
const pictureBy = (hash: string, shape: 'person' | 'square'): string => (hash ? deckThumb(`char:${hash}`, async () => { const bytes = await getCharRefAssetBytes(hash); return bytes?.byteLength ? new Blob([bytes]) : null; }, run, shape) : '');
function facesOf(row: CharacterRecord): string {
  const extra = row as CharacterRecord & { ref_hash?: string; example_hash?: string };
  const worn = costumesOf(row)[Math.min(costumesOf(row).length - 1, Number(row.active_costume) || 0)];
  return String(worn?.image_hash || extra.example_hash || extra.ref_hash || '');
}

/** The box to look for a name: Risu's own page takes the typing, and what is typed is read from it (see `watchFinder`). */
const castHead = (): string => `<div style="display:flex;align-items:center;gap:6px;margin:8px 0 6px;padding:0 10px;min-height:34px;border-radius:10px;background:var(--nx-panel2);color:var(--nx-mute)">`
  + `<span style="flex:none;font-size:12px">찾기</span><div data-dk-find="1" contenteditable="true" role="searchbox" aria-label="이름 찾기" style="flex:1;min-width:0;min-height:20px;outline:none;color:var(--nx-text);font:13px/20px system-ui,sans-serif;white-space:nowrap;overflow:hidden;user-select:text;-webkit-user-select:text"></div></div>`;
function castBody(): string {
  acts = [];
  const wanted = words.trim().toLowerCase();
  const found = !wanted ? cast : cast.filter(({ row }) => [row.name, row.given_name, ...(row.aliases || [])].some(name => String(name || '').toLowerCase().includes(wanted)));
  const shown = allPeople || wanted ? found.slice(0, 60) : found.slice(0, FIRST);
  if (chosen && !cast.some(one => keyOf(one) === chosen)) chosen = '';
  const tiles = shown.map(one => { acts.push(`who:${cast.indexOf(one)}`); return tile(`who:${cast.indexOf(one)}`, pictureBy(facesOf(one.row), 'person'), one.row.name, keyOf(one) === chosen, true, one.scope === GLOBAL ? '전역' : ''); }).join('');
  if (shown.length < found.length) acts.push('more:people');
  const picked = cast.find(one => keyOf(one) === chosen);
  let wear = '';
  if (picked) {
    const at = cast.indexOf(picked), costumes = costumesOf(picked.row), worn = Math.min(costumes.length - 1, Number(picked.row.active_costume) || 0);
    const costumeTiles = costumes.map((costume, index) => { acts.push(`wear:${at}:${index}`); return tile(`wear:${at}:${index}`, pictureBy(String(costume.image_hash || (index === 0 ? facesOf({ ...picked.row, active_costume: 0 } as CharacterRecord) : '')), 'person'), costumeName(costume, index), index === worn, true); }).join('');
    wear = `<div style="${LABEL}">${esc(picked.row.name)}의 옷${costumes.length > 1 ? ' · 눌러서 갈아입기' : ''}</div><div style="${GRID}">${costumeTiles}</div>`;
  }
  acts.push('char');
  const empty = cast.length ? '찾는 이름이 없어요.' : '등록된 캐릭터가 없어요.';
  return `${tiles ? `<div style="${GRID}">${tiles}</div>` : `<div style="color:var(--nx-mute);padding:4px 2px">${empty}</div>`}${more('more:people', found.length - shown.length)}${wear}`
    + `<div style="display:flex;margin-top:10px">${chip('char', picked ? `「${picked.row.name}」 고치기` : '캐릭터 고치기', false, true)}</div>${saidHtml()}`;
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
  if (act === 'more:style') { allStyles = true; run(); return; }
  if (act === 'more:people') { allPeople = true; run(); return; }
  if (act.startsWith('who:')) { const one = cast[Number(act.slice(4))]; chosen = one && keyOf(one) !== chosen ? keyOf(one) : ''; run(); return; }
  if (act === 'char') {
    // The person picked opens on their 옷 tab in the 2.0 window; with nobody picked, the list.
    const picked = cast.find(one => keyOf(one) === chosen), open = Reflect.get(globalThis, '__OMNI_UI2_OPEN__');
    if (typeof open === 'function' && await (open as (spec: { place: string; person?: string; tab?: number }) => Promise<boolean>)(picked ? { place: 'chars', person: picked.row.name, tab: 1 } : { place: 'chars' })) return;
    await messageAction('char');
    return;
  }
  if (act === 'preset' || act === 'note') { await messageAction(act); return; }
  const save = actions()?.save;
  if (act.startsWith('style:')) {
    const card = getConfig().card as Record<string, unknown>, id = act.slice(6);
    const preset = ((Array.isArray(card.presets) ? card.presets : []) as StylePreset[]).find(one => String(one.id) === id);
    if (!preset || !save) { say('아직 준비되지 않았어요.'); return; }
    // The applied style's tags go with it: generation falls back to them (as the style list saves it).
    await save({ card: { active_preset_id: id, custom_pos: preset.positive || '', custom_neg: preset.negative || '' } });
    say(`「${preset.name || '이름 없음'}」 스타일로 그려요`);
    return;
  }
  if (act.startsWith('comic:')) {
    const share = Number(act.slice(6));
    if (!save) { say('아직 준비되지 않았어요.'); return; }
    await save({ card: share > 0 ? { comic_gen: 'on', comic_gen_ratio: share } : { comic_gen: 'off' } });
    say(share > 0 ? `그림 중 만화 ${share}%` : '만화는 그리지 않아요');
    return;
  }
  if (act.startsWith('wear:')) {
    const [, at, index] = act.split(':'), one = cast[Number(at)];
    if (!one) return;
    await upsertCharacter(one.scope, { id: one.row.id, name: one.row.name, active_costume: Number(index) });
    await readCast(true);
    say(`${one.row.name} · ${costumeName(costumesOf(one.row)[Number(index)], Number(index))}${Number(index) === 0 ? ' 옷' : ''}으로 그려요`);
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

async function step(): Promise<void> {
  const slots = deckSlots(), panel = slots?.panel ?? null, kind = deckCard();
  if (!panel || (kind !== 'quick' && kind !== 'cast')) {
    if (painted && paintedOn) await quiet(paintedOn.setInnerHTML(''));
    painted = ''; paintedHead = ''; paintedOn = panel; words = ''; chosen = ''; allStyles = false; allPeople = false;
    watchFinder(false);
    return;
  }
  if (!doc) {
    doc = await risuHost()?.getRootDocument?.() ?? null;
    if (!doc) return;
    clickId = String(await doc.addEventListener('click', (point: HostPoint) => { void onClick(point).catch(error => dbg('deck.cards.press', { message: String(error) }, 'warn')); }));
  }
  if (kind === 'cast') {
    await readCast();
    const head = castHead(), body = castBody();
    // The box is drawn once per opening, so what is being typed (and where) is never wiped: only the list under it changes.
    if (paintedHead === head && panel === paintedOn) {
      if (body === painted) return;
      const list = await panel.querySelector('[data-dk-body]');
      if (list) { try { await list.setInnerHTML(body); } finally { await release(list); } painted = body; slots?.resized(); return; }
    }
    await panel.setInnerHTML(`${head}<div data-dk-body="1">${body}</div>`);
    painted = body; paintedHead = head; paintedOn = panel;
    watchFinder(true);
    slots?.resized();
    return;
  }
  watchFinder(false);
  const html = quickHtml();
  if (html === painted && panel === paintedOn && !paintedHead) return;
  await panel.setInnerHTML(html);
  painted = html; paintedHead = ''; paintedOn = panel;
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
