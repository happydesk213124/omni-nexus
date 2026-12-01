import { dbg } from '../core/debug';
import { risuHost } from '../core/host';
import type { CharacterRecord, StylePreset } from '../core/types';
import { unifiedSessionIdForCharacter } from '../core/util/text';
import { readingReply } from '../domain/viewer/reply-at';
import { listCharacters, upsertCharacter } from '../services/characters';
import { getConfig, onConfigChange } from '../services/context';
import { deckCard, deckCards, deckSlots, onDeck } from '../services/sound-deck';
import { currentTtsContext } from '../services/tts-context';
import { chatCovered } from '../services/viewer-presence';
import { chatView } from '../viewer/chat-screen';
import { quiet, release, unwrap } from '../viewer/safe-dom';

/**
 * Two cards of the floating viewer's deck, painted into the slot the deck hands over (services/sound-deck.ts):
 *  - 설정 (under the deck's own − + row): the style in use, picked right there; how much of the pictures are comics;
 *    and the way to the style list and this chat's note.
 *  - 인물: this bot's people and the shared ones, each with the costumes they have; a tap puts one on.
 * What changes is saved the way the settings window saves it (the frozen UI's own save, so it keeps one copy).
 * Nothing is read from Risu's page until a card is open, and a tap is looked at only while one is.
 */
interface HostPoint { clientX: number; clientY: number }
type Box = { left: number; top: number; right: number; bottom: number };
type Actions = { save?: (patch: Record<string, unknown>) => Promise<void> };
type Costume = { name?: string };

const GLOBAL = '__global__';
const SHARES: [number, string][] = [[0, '끔'], [25, '가끔'], [50, '반반'], [75, '자주'], [100, '전부']];
const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
const actions = (): Actions | undefined => Reflect.get(globalThis, '__OMNI_SETTINGS_ACTIONS__') as Actions | undefined;
const LABEL = 'font-size:11px;color:var(--nx-mute);margin:8px 2px 4px';
const WRAP = 'display:flex;flex-wrap:wrap;gap:4px';
const chip = (act: string, label: string, on = false, grow = false): string =>
  `<button type="button" data-dk="${esc(act)}" style="${grow ? 'flex:1 1 0;' : ''}min-height:32px;padding:0 10px;border:0;border-radius:10px;font:600 12px/1 system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;cursor:pointer;background:${on ? 'var(--nx-accent-soft)' : 'var(--nx-panel2)'};color:${on ? 'var(--nx-accent-text)' : 'var(--nx-text)'}">${esc(label)}</button>`;

let installed = false, doc: SafeDocument | null = null, clickId = '';
let painted = '', paintedOn: SafeElement | null = null, acts: string[] = [], said = '', sayTimer: ReturnType<typeof setTimeout> | undefined;
let cast: Array<{ scope: string; row: CharacterRecord }> = [], castFor = '', castAsked = 0;
let ticking = false, rerun = false;

function say(text: string): void {
  said = text;
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => { said = ''; run(); }, 3200);
  run();
}

function quickHtml(): string {
  const card = getConfig().card as Record<string, unknown>;
  const presets = (Array.isArray(card.presets) ? card.presets : []) as StylePreset[], active = String(card.active_preset_id || '');
  const share = card.comic_gen === 'off' || card.comic_gen === false ? 0 : Number(card.comic_gen_ratio ?? 50);
  const near = SHARES.reduce((best, [value]) => (Math.abs(value - share) < Math.abs(best - share) ? value : best), 0);
  acts = [...presets.map(preset => `style:${preset.id}`), ...SHARES.map(([value]) => `comic:${value}`), 'preset', 'note'];
  return `<div style="${LABEL}">스타일</div><div style="${WRAP}">${presets.map(preset => chip(`style:${preset.id}`, preset.name || '이름 없음', String(preset.id) === active)).join('')}</div>`
    + `<div style="${LABEL}">그림 중 만화</div><div style="display:flex;gap:4px">${SHARES.map(([value, label]) => chip(`comic:${value}`, label, value === near, true)).join('')}</div>`
    + `<div style="display:flex;gap:4px;margin-top:10px">${chip('preset', '스타일 고치기', false, true)}${chip('note', '이 채팅 노트', false, true)}</div>`
    + (said ? `<div style="${LABEL};color:var(--nx-accent-text)">${esc(said)}</div>` : '');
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

function castHtml(): string {
  acts = [];
  const rows = cast.slice(0, 24).map(({ scope, row }, at) => {
    const costumes = (Array.isArray(row.costumes) && row.costumes.length ? row.costumes : [{ name: 'default' }]) as Costume[], worn = Math.min(costumes.length - 1, Number(row.active_costume) || 0);
    const chips = costumes.length > 1 ? costumes.map((costume, index) => { acts.push(`wear:${at}:${index}`); return chip(`wear:${at}:${index}`, index === 0 && (!costume.name || costume.name === 'default') ? '기본' : String(costume.name || `옷 ${index + 1}`), index === worn); }).join('') : '';
    return `<div style="padding:6px 2px;${at ? 'border-top:1px solid var(--nx-line);' : ''}"><div style="font-weight:700">${esc(row.name)}<span style="font-weight:400;color:var(--nx-mute);margin-left:6px">${scope === GLOBAL ? '전역' : '이 봇'}${chips ? '' : ' · 옷 하나'}</span></div>${chips ? `<div style="${WRAP};margin-top:5px">${chips}</div>` : ''}</div>`;
  }).join('');
  acts.push('char');
  return `<div style="padding-top:8px">${rows || `<div style="color:var(--nx-mute);padding:4px 2px">등록된 캐릭터가 없어요.</div>`}`
    + `<div style="display:flex;margin-top:8px">${chip('char', '캐릭터 고치기', false, true)}</div>`
    + (said ? `<div style="${LABEL};color:var(--nx-accent-text)">${esc(said)}</div>` : '') + `</div>`;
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
  if (act === 'preset' || act === 'note' || act === 'char') { await messageAction(act); return; }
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
    const costume = ((one.row.costumes || []) as Costume[])[Number(index)];
    say(`${one.row.name} · ${Number(index) === 0 ? '기본 옷' : String(costume?.name || '옷')}으로 그려요`);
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

async function step(): Promise<void> {
  const slots = deckSlots(), panel = slots?.panel ?? null, kind = deckCard();
  if (!panel || (kind !== 'quick' && kind !== 'cast')) {
    if (painted && paintedOn) await quiet(paintedOn.setInnerHTML(''));
    painted = ''; paintedOn = panel;
    return;
  }
  if (!doc) {
    doc = await risuHost()?.getRootDocument?.() ?? null;
    if (!doc) return;
    clickId = String(await doc.addEventListener('click', (point: HostPoint) => { void onClick(point).catch(error => dbg('deck.cards.press', { message: String(error) }, 'warn')); }));
  }
  if (kind === 'cast') await readCast();
  const html = kind === 'quick' ? quickHtml() : castHtml();
  if (html === painted && panel === paintedOn) return;
  await panel.setInnerHTML(html);
  painted = html; paintedOn = panel;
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
