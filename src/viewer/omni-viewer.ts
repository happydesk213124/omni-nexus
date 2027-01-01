import { bindButtons, directInput, listenAt, pressAt as bindPress } from '../services/host-input';
import type { TtsCharacter } from '../core/tts-types';
import { dbg } from '../core/debug';
import { risuHost } from '../core/host';
import { readPicture } from '../storage/shot-inlay';
import { DEFAULT_EXPRESSION, NUDE_COSTUME } from '../domain/emotion/emotions';
import { speakerCostume } from '../services/speaker-costume';
import { compactHash, cueLineKey, isSoundSegment, parseTtsMessage } from '../domain/tts/segment';
import { sfxHintOf, withSfxHint } from '../domain/sound/audio';
import { revealSegments } from '../domain/tts/base64-words';
import { namedCostumes } from '../domain/tts/costume-cue';
import { costumeNamesRead, costumesOf, refreshCostumeNames, rosterSpeaker } from '../services/costume-names';
import { ttsComparable } from '../domain/tts/anchors';
import { ttsExcludeTerms } from '../domain/tts/filter';
import type { TtsSegment } from '../core/tts-types';
import { omniSound } from '../services/sound-runtime';
import { soundData, soundReady, updateSoundSettings } from '../storage/sound-store';
import { quoteWithNarration, resolveTtsSpeaker, ttsWithNarration } from '../domain/tts/identity';
import { settledWhileStreaming } from '../domain/tts/streaming';
import { keptPlace } from '../domain/viewer/keep-place';
import { buildScenes, clockLines, lastClock, replyGist, replyImages, storyClock, type ClockMark, type ViewerScene } from '../domain/viewer/scenes';
import { stageAt, type StageLine } from '../domain/viewer/cast';
import { boxLeast, fitBoxHeight, type BoxGeometry } from '../domain/viewer/fit';
import { placeAt, placeMarkers, streamingPlace } from '../domain/viewer/place';
import { pickPlace, placeEngine } from '../services/place-backgrounds';
import { spriteLooks } from '../services/emotion-assets';
import { makeSpeakerLooks, makeUnlistedSpeaker } from '../services/speaker-looks';
import { onMessageBaked } from '../services/bake-events';
import { resolveCastNames } from '../services/cast-ids';
import { castFromShotAssetName } from '../domain/gallery/shot-assets';
import { pinkSlotIds } from '../domain/chat-bake';
import { MESSAGE_CONTROL_KINDS } from '../domain/message-controls';
import { makeMessageWaits } from '../image-ui/wait-taps';
import { backgroundStatus, currentEmotionBot, findBackground, findSprite, forgetMade, makeAhead, makeBackground, makeSprite, PLACE_PERSON, placeKey, SHARED_BOT, spriteNow, spriteStatus, subscribeSprites, type EmotionBot, type EmotionSprite } from '../services/emotion-assets';
import { loadViewerPrefs, saveViewerPrefs, skipWordList, SPEED_PACE, subscribeViewerPrefs, TEXT_SCALE, viewerPrefs, type ViewerPrefs, type CgSize } from '../storage/viewer-prefs';
import { closeSoundWindow, focusSoundPanel, setSoundPage, soundWindowOpen, takeSoundFocus, type SoundFocus, type SoundPage } from '../sound-ui/page';
import { withTtsAudio } from '../tts-ui/activation';
import { chatNoteSessionId, getSessionAuthorNote } from '../services/session-author-note';
import { replyPlace } from '../storage/viewer-places';
import { botFrom, botReadEpoch, heldBot, holdBot } from '../storage/current-bot';
import { currentTtsContext, replyStreamingNow, type TtsChatContext } from '../services/tts-context';
import { getConfig,onConfigChange } from '../services/context';
import { addChatOutputListener } from '../services/chat-output';
import { omniTts, type TtsRequest } from '../services/tts-runtime';
import { emotionData, loadEmotionData } from '../storage/emotion-store';
import { loadViewerMarks, saveViewerMarks } from '../storage/viewer-marks';
import { chatCovered, setViewerCovering } from '../services/viewer-presence';
import { loadTtsData, ttsData, ttsVolumeOf, updateTtsSettings } from '../storage/tts-store';
import { voiceTagMode } from '../domain/tts/voice-tags';
import { levelAt, levelText, levelWidth, SOUND_CONTROLS, soundPanelHtml, type SoundControl, type SoundLevel, type SoundLevels, type SoundSwitches } from './sound-panel';
import { nvlPage, upcoming, type NvlPage } from './nvl';
import { boxHtml, nextLinesHtml, CAST_CHIPS, COUNT_STEPS, FRAME, ovalBox, personHtml, STATIC_CSS, stageCss, type StageState } from './look';
import { centerIn, inSightNow, quiet, release, rowAt, unwrap } from './safe-dom';
import { backTileAttach, backTileBlocked, backTileDetach, backTileDown, backTileUp } from './back-tile';
import { chatWatchStart, chatWatchStop } from './chat-watch';
import { CHAT_LIST, chatArea, messageAtCenter } from './chat-screen';
import { replyAt } from '../domain/viewer/reply-at';
import { syncViewerShortcuts, type ViewerFrom } from './shortcuts';
import { BACKGROUND_BOX, PICTURE_BOX, screenImage, screenImageKept, SPRITE_BOX } from './shrink';
import { rested, touched } from '../core/util/quiet';
import { imageAssetRef } from '../storage/stores';
import { onSticker, choiceArmed, closeElementPop, disarmChoice, elementsAtEnd, elementsClick, elementsClose, elementsCss, elementsDown, elementsEditing, elementsForReply, elementsOpen, elementsPopOpen, elementsRelayLive, elementsShown, elementsSyncLive, elementsUp, toggleEdit, toggleElements } from './elements';

/**
 * 옴니 뷰어: the newest reply as a visual novel over the chat (Risu's own input stays
 * usable below). Everyone the reply has brought on stands there; whoever speaks
 * steps forward, lit, the rest wait dimmed. Built for a slow bridge: every
 * SafeElement call is a round trip, so the frame is made once and a scene is one
 * style text and one box. Pixels never go over twice: a chat image is cloned in
 * place, a sprite is sent once and then only shown or hidden, and taps are
 * hit-tested against rectangles measured once, so a tap itself costs nothing.
 */

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const key = (s: string) => compactHash(s).slice(0, 10);
const LIST = CHAT_LIST;
// More than three on a phone's stage hide each other; the three last to speak stay.
const MAX_CAST = 3;
// The frame's buttons in document order, read once from FRAME: measuring them reads no HTML.
const ACTS = [...FRAME.matchAll(/data-vn-act="([a-z0-9]+)"/g)].map(m => m[1]!);
const CG_ACTS = ACTS.filter(name => name.startsWith('cg'));
// In document order, as CG_ACTS are: the cast chips, the bar, the full-screen sheet.
const CG_CONTROLS = '[data-vn-cgchips] [data-vn-act],[data-vn-cgbar] [data-vn-act],[data-vn-dock] [data-vn-act]';
// A full-screen CG covers the frame: only its own sheet's buttons are under a finger then.
const DOCK = new Set(['cgprev', 'cgfit', 'cgnext', 'cgback']);
/** 전체화면 leaves these: the bottom row's arrows, and 전체화면 itself to come back. */
const BARE_ACTS = new Set(['first', 'prev', 'next', 'last', 'hidebox']);
// A shown CG's own bar and its cast chips (c1 …): there only while it is shown big.
const CHIP_ACTS = Array.from({ length: CAST_CHIPS }, (_, i) => `cgc${i + 1}`);
const CG_BAR = new Set(['cgfull', 'cgroll', 'cgtags', 'cgclose', ...CHIP_ACTS]);
// 태그's row: the chat's message controls, each `m` + its kind (look.ts), in its order.
const TAG_ACTS = MESSAGE_CONTROL_KINDS.map(([kind]) => `m${kind}`);
const TAG_BAR = new Set<string>(TAG_ACTS);
// Its 🔢's row under it (look.ts), in its order.
const COUNT_ACTS = COUNT_STEPS.map(([act]) => act);
const COUNT_BAR = new Set<string>(COUNT_ACTS);
// Behind the viewer only the newest messages stay laid out: Risu's re-render costs less. The newest six by their place
// in the list (newest first), whoever wrote them: the bot's reply, its status message, the reader's. The browser tells
// the place itself, so a message come in, a reroll or a delete the viewer never heard of (no stream: it reads the chat
// again only at a stream's end, 최신, a bake) is followed at once; numbered by the chat as read, the fold stayed where it
// was until the viewer was opened again. Only a drawn element is seen through (작동): an older one opens as a copy.
// A reply is read as drawn (innerText, which reads the bot-hidden lines too once nothing is drawn): the one streaming
// in is the newest, always kept.
// The floating TTS and image viewers stand above everything: hidden while this covers the
// chat — Omni's overlay too, except while its 크게보기 is open over the stepped-down viewer.
const FOLD_KEEP = 6;
const foldCss = (hideOmni: boolean) => `${LIST} > .chat-message-container:nth-child(n+${FOLD_KEEP + 1}){display:none!important}`
  + `[x-omnitts-viewer],[x-nx-float],[x-omni-tagfloat]${hideOmni ? ',.inlay-nx-overlay-root' : ''}{display:none!important}`;
let foldShown = '';
/** The fold as the chat now is (its newest char messages, 크게보기 or not): written only when it changed. */
async function syncFold(): Promise<void> {
  const next = foldCss(!away);
  if (!fold || next === foldShown) return;
  foldShown = next;
  await fold.setTextContent(next);
}

interface HostPoint { clientX: number; clientY: number }
let stopClicks:(()=>Promise<void>)|undefined, stopPress:(()=>Promise<void>)|undefined;
let doc: SafeDocument | null = null, root: SafeElement | null = null, dyn: SafeElement | null = null, fold: SafeElement | null = null;
let bgLayer: SafeElement | null = null, castLayer: SafeElement | null = null, cgLayer: SafeElement | null = null, box: SafeElement | null = null, logBox: SafeElement | null = null, stripEl: SafeElement | null = null, msgsEl: SafeElement | null = null, ratesEl: SafeElement | null = null;
// The right-hand strip: this reply's illustrations, each a way back to its scene.
interface StripItem { key: string; message: number; asset: string }
let stripOpen = false, stripItems: StripItem[] = [];
// 삽화's list holds every picture of the reply (it scrolls). Six were all it took: a reply with ten pictures showed the
// first six, the rest seemed cut off below, and there was nothing to scroll to. Its tiles are copied all at once, so
// more of them cost no more waiting; this only bounds a reply with an absurd number of pictures.
const STRIP_MAX = 60;
// The left-hand list: the replies around the one on stage, each a way to it; ▲ ▼ rows bring more.
let msgsOpen = false, msgsIn: Promise<void> = Promise.resolve(), msgsRect: DOMRect | null = null, msgRows: number[] = [], msgsSpan: [number, number] | null = null, msgsLoading: 'before' | 'after' | '' = '';
const MSGS_AROUND = 1, MSGS_MORE = 5, MORE_BEFORE = -1, MORE_AFTER = -2;
let open = false, rect = { left: 0, top: 0, width: 0, height: 0 }, controls: Array<{ act: string; r: DOMRect }> = [];
// The box the line is in: a drag there selects, no swipe.
let boxRect: DOMRect | null = null;
let context: TtsChatContext | null = null, bot: EmotionBot | null = null, messageIndex = -1, source = '', scenes: ViewerScene[] = [], at = 0;
let streaming = false, logOpen = false, autoTimer: ReturnType<typeof setTimeout> | undefined, positionTimer: ReturnType<typeof setInterval> | undefined;
/** Person key → their place on stage; `${person}|${path}` → the face sent into it; image id → cloned. */
const people = new Map<string, SafeElement>(), faces = new Map<string, string>(), clones = new Set<string>();
let bg = '', revealUntil = 0, epoch = 0, voiceKey = '', clickId = '';
/**
 * 효과음 먼저: a line's effect sounds first and its voice after it (both started together, the one ready later cut the
 * other: a voice was heard and then stopped by its own line's effect). `voiceTurn` counts the lines voiced; the one
 * waiting on its effect is `voiceHeld`, and `voiceSaid` is the turn whose voice has started.
 */
let voiceTurn = 0, voiceSaid = 0, voiceHeld = false;
/** How long a voice waits for its line's effect to start sounding (an unknown word is being looked up): then it speaks. */
const EFFECT_LEAD_MS = 1500;

/**
 * Risu's page itself pushed up, the chat screen with it: a scroll into view in a chat too short to scroll that far
 * (behind the viewer only its newest messages are laid out) moves the page instead, and Risu's page cannot be
 * scrolled back by hand. It is put back where it always sits, as the TTS reader does, rather than followed with the
 * frame. Not while something there takes typing: on a phone the keyboard moves the page on purpose.
 */
async function putPageBack(): Promise<boolean> {
  if (!doc) return false;
  try {
    const page = await doc.getBoundingClientRect();
    if (Math.abs(page.top) <= 1 && Math.abs(page.left) <= 1) return false;
    const typing = await doc.querySelector(':is(textarea,input,[contenteditable="true"]):focus');
    if (typing) { await release(typing); return false; }
    await doc.scrollIntoView({ block: 'start', inline: 'start' });
    return true;
  } catch { return false; }
}
async function measure(): Promise<void> {
  if (!doc || !root) return;
  const screen = await doc.querySelector('.default-chat-screen');
  let next = rect;
  try {
    if (screen) next = await chatArea(screen);
    // Read only when the chat screen went up since the last look (or above the window): a frame that stays put
    // costs no extra call.
    if (screen && (next.top < -1 || (rect.width > 0 && next.top < rect.top - 1)) && await putPageBack()) next = await chatArea(screen);
  } finally { await release(screen); }
  if (screen && next.width > 0) {
    if (JSON.stringify(next) !== JSON.stringify(rect)) await root.setStyleAttribute(`left:${next.left}px;top:${next.top}px;width:${next.width}px;height:${next.height}px`);
  } else {
    // No chat screen to cover (another layout): the frame keeps its fallback size; read where that is.
    const r = await root.getBoundingClientRect();
    next = { left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
  }
  if (JSON.stringify(next) === JSON.stringify(rect) && controls.length) return;
  const resized = rect.width > 0 && (next.width !== rect.width || next.height !== rect.height);
  rect = next;
  controls = await measureActs('[data-vn-act]', ACTS);
  boxRect = box ? await box.getBoundingClientRect() : null;
  if (resized && viewerPrefs().nvl) await redrawText();
  // The folded picture is sized by the frame: its corners (the + and 크게보기) are read again with it.
  if (lastCg && inPlace()) void measureCgThumb().catch(() => {});
  // The frame moved or took another size: 작동's windows (placed in it) and their holes go with it.
  void elementsRelayLive().catch(() => {});
}
async function measureActs(selector: string, names: readonly string[]): Promise<Array<{ act: string; r: DOMRect }>> {
  if (!root) return [];
  const found: Array<{ act: string; r: DOMRect }> = [], nodes = await unwrap(await root.querySelectorAll(selector));
  for (let i = 0; i < nodes.length; i++) {
    try { if (names[i]) found.push({ act: names[i]!, r: await nodes[i]!.getBoundingClientRect() }); } finally { await release(nodes[i]); }
  }
  return found;
}
/** A button that moves with what it opens (✎ 편집 steps out beside its panel): its rectangle read again. */
async function remeasure(name: string): Promise<void> {
  const [found] = await measureActs(`[data-vn-act="${name}"]`, [name]);
  if (found) controls = controls.map(c => c.act === name ? found : c);
}
/** A row of buttons that moved together (태그's, slid out): their rectangles read again. */
async function remeasureRow(selector: string, names: readonly string[]): Promise<void> {
  const found = await measureActs(selector, names);
  controls = controls.map(c => found.find(f => f.act === c.act) ?? c);
}
/**
 * A CG brings its own buttons (its bar, its full-screen sheet): only theirs are read
 * again. They stand above everything else, so they come first: a tap is the first hit.
 */
async function measureCgControls(): Promise<void> {
  const cg = await measureActs(CG_CONTROLS, CG_ACTS);
  controls = [...cg, ...controls.filter(c => !c.act.startsWith('cg'))];
}


/**
 * The bot read whole (every chat it has, every asset row: the dearest call the viewer makes), with how many writes
 * of a bot there had been when its read began: one read before a write is not built on after it.
 */
const readAt = new WeakMap<TtsChatContext, number>();
async function wholeContext(): Promise<TtsChatContext> {
  const epoch = botReadEpoch(), ctx = await currentTtsContext({ bot: true });
  readAt.set(ctx, epoch);
  return ctx;
}
/**
 * The viewer's bot as it read it, still good to read the chat under: no bot or chat was written since (a face made, a
 * picture baked, a roster saved: forgetBots), and not long ago (what the reader changed in Risu itself reaches the
 * stage late by this much at worst, as it reaches the voices: tts-context.ts).
 */
const BOT_KEPT_MS = 300_000;
let botEpoch = -1, botAt = 0, savedNow = false;
const botKept = (): boolean => !!bot && Array.isArray(bot.character.chats) && botEpoch === botReadEpoch() && Date.now() - botAt < BOT_KEPT_MS;
/**
 * The open chat alone, under the bot as the viewer read it. While the viewer is open the chat is read again and again
 * (a reader's message come, a reply's end, each picture baked into it), and each of those was the whole bot over
 * Risu's bridge again, every other chat of it too, though only the open chat had changed. Null when that bot does
 * not answer for the chat now open (another bot, a chat it did not have): then the bot is read. Where no chat-only
 * read was to be had (this Risu cannot, or who the bot is was forgotten) the bot came whole, and that read is it.
 */
async function openChatUnder(kept: EmotionBot): Promise<TtsChatContext | null> {
  // Risu just said the reply is saved: whoever of ours read the chat since (the chat's ▶ controls are told too) read
  // the saved one, and that read answers here (tts-context.ts `settled`), not one more copy of every message.
  const saved = savedNow; savedNow = false;
  const epoch = botReadEpoch(), ctx = await currentTtsContext({ chatOnly: true, settled: saved });
  if (Array.isArray(ctx.character.chats)) { readAt.set(ctx, epoch); return ctx; }
  const chats = kept.character.chats as unknown[];
  const place = chats.findIndex(chat => { const row = chat as { id?: unknown; chatId?: unknown } | null; return String(row?.id || row?.chatId || '') === ctx.chatId; });
  if (ctx.characterId !== kept.id || place < 0 || bot !== kept || !botKept()) return null;
  // Whoever reads this chat off the viewer's bot meanwhile (its note, its rosters) reads it as it is now.
  chats[place] = ctx.chat;
  return { ...ctx, character: kept.character };
}
/**
 * The chat, read: its context, and the bot (the character just read is the bot's, so only
 * its place in Risu's list is asked: a second read of it, every chat it has, was the
 * dearest call the viewer made). `fresh`: the bot itself read again (the viewer opening).
 */
async function readChat(ctx?: TtsChatContext, fresh = false): Promise<void> {
  const kept = !ctx && !fresh && bot && botKept() ? bot : null;
  const got = kept ? await openChatUnder(kept).catch(() => null) : null, light = got && !readAt.has(got) ? got : null;
  context = ctx ?? got ?? await wholeContext();
  shownText.clear(); chatReads++;
  const index = Number(await Promise.resolve(risuHost()?.getCurrentCharacterIndex?.()).catch(() => NaN));
  // Still that bot at that place in Risu's list: it stands, and its age with it.
  if (light && kept && bot === kept && index === kept.index) {
    await withViewerBot(() => refreshCostumeNames(kept.id, light.rosterScope));
    await syncFold();
    return;
  }
  // Another bot was opened while the chat was read: that one is read.
  if (light) context = await wholeContext();
  // A context may know the bot by name only (tts-context.ts): the viewer's bot is the character itself.
  const whole = Array.isArray(context.character.chats);
  bot = whole && Number.isInteger(index) && index >= 0 && context.characterId ? { id: context.characterId, index, character: context.character } : await currentEmotionBot().catch(() => null);
  botEpoch = whole ? readAt.get(context) ?? -1 : -1; botAt = Date.now();
  // The bot just read stands for every read of it while the costume names are worked out (the rosters they read).
  const read = bot, rosterScope = context.rosterScope;
  if (read) await withViewerBot(() => refreshCostumeNames(read.id, rosterScope));
  await syncFold();
}
/**
 * The viewer works off the chat as it read it (refreshed at a stream's end, a bake, 최신): reads of that bot meanwhile
 * (its rosters, this chat's note) are answered by the same read, not Risu again. A write of ours lets go at once.
 */
function withViewerBot<T>(job: () => Promise<T>): Promise<T> {
  return holdBot(bot ? botFrom(bot.character, bot.index) : null, job);
}
/** A cue that named a costume by its name (하린_melony_form): that person in that costume (costume-cue.ts). */
const named = (segments: TtsSegment[]): TtsSegment[] => context && bot ? namedCostumes(segments, costumesOf(context.rosterScope, bot.id)) : segments;
/**
 * The newest reply (or the one at/before `index`), from the chat data. Which of its
 * lines are scenes is what the chat shows of it: a status panel or summary the
 * bot's regex hides is in the source but never on screen, so it is no scene either.
 * The chat is read only when asked (`read`: the chat as just read, or 'fresh' for 최신, a
 * stream's end, a picture baked) or never yet: turning to another reply reads nothing.
 * Its background and stickers come after its first line.
 */
let elementsDue = false, elementsReady: Promise<void> = Promise.resolve();
async function load(index?: number, keepPlace = false, read: TtsChatContext | 'fresh' | null = null): Promise<void> {
  if (read || !context) await readChat(read && read !== 'fresh' ? read : undefined);
  const messages = context?.messages ?? [];
  let i = index ?? messages.length - 1;
  while (i >= 0 && messages[i]?.role !== 'char') i--;
  messageIndex = i;
  const shown = i >= 0 && !streaming ? await shownOf(i) : '';
  setSource(i >= 0 ? String(messages[i]!.data ?? '') : '', keepPlace, shown);
  carriedClock = clockMarks.length ? '' : clockBefore(i);
  // A reply loaded (again) asks its voices afresh: what is made already is cached and skipped.
  askedAhead = new Set(); askedFor = '';
  // Just streamed: the place its blocks said holds until the reply's own is stored.
  const said = keepPlace ? livePlace : '';
  if (!streaming) livePlace = '';
  basePlace = await readPlace(said);
  // A reply that says no place: its text picks one (JEV or embedding), once; meanwhile the stage stays as it was.
  if (!basePlace && !placeMarks.length && !streaming) askPlace();
  place = sceneWants(scenes[at]) || place;
  elementsDue = true;
  if (!streaming) makeForReply();
}
/** The reply's stickers and choices, once its first line is out; at the end of the newest reply the line waits for them. */
function elementsAfter(): void {
  if (!elementsDue) return;
  elementsDue = false;
  elementsReady = elementsForReply().catch(error => { dbg('viewer.elements', { message: String(error) }, 'warn'); });
}
/** Every face this reply shows and its place, asked for once it is on stage (not only after it arrived). */
function makeForReply(): void {
  if (!bot || !context) return;
  const who = bot, wants: Array<{ person: TtsCharacter; face: string; costume: number } | { place: string }> = [], seen = new Set<string>();
  for (const p of new Set([basePlace, ...placeMarks.map(mark => mark.place)].filter(Boolean))) wants.push({ place: p });
  for (const scene of viewerPrefs().showCast ? scenes : []) {
    if (scene.kind !== 'line' || !scene.speaker) continue;
    const person = faceOwner(scene.speaker, context.rosterScope, who.id), face = scene.face || DEFAULT_EXPRESSION, costume = dressOf(person, scene.costume);
    if (!person || seen.has(`${person.id}|${face}|${costume}`)) continue;
    seen.add(`${person.id}|${face}|${costume}`); wants.push({ person, face, costume });
  }
  void makeAhead(wants, who).catch(error => dbg('viewer.ahead', { message: String(error) }, 'warn'));
}
/**
 * The story clock in the top bar, as of the line on screen: the reply's latest clock line at
 * or before it (its first for the lines above that); a reply with none, the clock the nearest
 * earlier reply left. Written only when it changes, after the line.
 */
let clockMarks: ClockMark[] = [], carriedClock = '', clockShown = '', clockWanted = '';
// Kept while the viewer runs, over the chat read again: each read gave new strings for the same replies, and every
// one of them (forty back) had its clock worked out anew. Within one read a reply is itself; after another it is
// known again by its text (its length and a hash of all of it: an edit that changes one digit of a clock line
// changes the hash).
const clockCache = new Map<number, { read: number; size: number; hash: string; clock: string }>();
let chatReads = 0;
function clockAt(scene: ViewerScene | undefined): string {
  if (!clockMarks.length) return carriedClock;
  let clock = clockMarks[0]!.text;
  for (const mark of clockMarks) { if (scene && mark.start <= scene.start) clock = mark.text; else break; }
  return clock;
}
/** The clock the nearest earlier reply left: each reply read once (until the chat is read again), a few dozen back at most. */
function clockBefore(index: number): string {
  const messages = context?.messages ?? [];
  for (let i = Math.min(index, messages.length) - 1, looked = 0; i >= 0 && looked < 40; i--) {
    const message = messages[i];
    if (message?.role !== 'char') continue;
    looked++;
    const raw = String(message.data ?? '');
    let seen = clockCache.get(i);
    if (!seen || seen.read !== chatReads) {
      const hash = compactHash(raw);
      seen = seen && seen.size === raw.length && seen.hash === hash ? { ...seen, read: chatReads } : { read: chatReads, size: raw.length, hash, clock: lastClock(raw) };
      clockCache.set(i, seen);
    }
    if (seen.clock) return seen.clock;
  }
  return '';
}
async function showClock(clock: string): Promise<void> {
  clockWanted = clock;
  if (!root || clock === clockShown) return;
  clockShown = clock;
  const node = await root.querySelector('[data-vn-clock]');
  if (!node) return;
  // The latest asked for: a line turned meanwhile asked again.
  try { await node.setInnerHTML(clockWanted ? `<span>${esc(clockWanted)}</span>` : ''); } finally { await release(node); }
}
/** The reply as the chat draws it, read once per reply (and ahead, near a reply's edge: turning to the next waits on nothing). */
const shownText = new Map<number, Promise<string>>();
function shownOf(index: number): Promise<string> {
  let job = shownText.get(index);
  if (!job) { job = renderedText(index); shownText.set(index, job); }
  return job;
}
/** The reply as the chat draws it (innerText: what CSS hides is left out). '' when it is not on screen. */
async function renderedText(index: number): Promise<string> {
  if (!doc) return '';
  const node = await doc.querySelector(`.risu-chat[data-chat-index="${index}"] .chattext`);
  if (!node) return '';
  try { return String(await node.innerText() ?? ''); } catch { return ''; } finally { await release(node); }
}
/**
 * Where the stage is. A line under a `[[place:…]]` mark is there (the mark before it in
 * the reply); else the reply's own place (`basePlace`): stored when its cast block closed
 * or its first picture was drawn, or picked for it from its text; else what its blocks
 * say; else (no way to pick) the chat's last known place. None at all: the stage stays.
 * A background for a place is drawn the first time it is wanted.
 */
let place = '', basePlace = '', livePlace = '', bgFor = '', picking = false;
let placeMarks: Array<{ at: number; place: string }> = [];
const bgs = new Map<string, string>();
const sceneWants = (scene: ViewerScene | undefined): string => (scene ? placeAt(placeMarks, scene.start) : '') || basePlace || (placeMarks[0]?.place ?? '');
async function readPlace(said = ''): Promise<string> {
  if (!context) return '';
  const own = await replyPlace(context.characterId, context.chatId, messageId()).catch(() => '');
  if (own) return own;
  const written = said || streamingPlace(source);
  if (written) return written;
  // Picked from its text, when a way to pick is set: the chat's place is not this reply's.
  if (placeEngine(viewerPrefs().bgPick)) return '';
  const ctx = context;
  const note = await withViewerBot(() => getSessionAuthorNote(chatNoteSessionId(ctx.sessionId, { character_id: ctx.characterId, chat_id: ctx.chatId }))).catch(() => null) as { location?: unknown } | null;
  return typeof note?.location === 'string' ? note.location : '';
}
async function stagePlace(): Promise<void> {
  if (!place || !bot || !doc || !bgLayer || !emotionData().settings.placeBackgrounds) return;
  const made = await findBackground(place, bot);
  if (!made) {
    if (emotionData().settings.autoGenerate) void makeBackground(place, bot).catch(error => dbg('viewer.background', { message: `${placeKey(place)}: ${String((error as Error)?.message || error)}` }, 'warn'));
    return;
  }
  const wanted = place, id = bgs.get(made.path) ?? await sendBackground(made, bot);
  // The reading moved to another place meanwhile: that one is its turn.
  if (!id || place !== wanted) return;
  bgFor = wanted;
  // The same picture again: nothing to change (asked again, as after every picture made, it stays as it is).
  if (id === bg) return;
  // Another: it fades in over the one it replaces, which goes once it has (look.ts).
  if (bg) { bgPrev = bg; clearTimeout(bgPrevTimer); bgPrevTimer = setTimeout(() => { bgPrev = ''; if (open) void restyle().catch(() => {}); }, 900); }
  bg = id;
}
let bgPrev = '', bgPrevTimer: ReturnType<typeof setTimeout> | undefined;
/** A background's picture into its layer, once (asked again while on its way, the same trip). '' when unreadable. */
const bgSending = new Map<string, Promise<string>>();
function sendBackground(made: EmotionSprite, who: EmotionBot): Promise<string> {
  let job = bgSending.get(made.path);
  if (job) return job;
  const d = doc, layer = bgLayer, run = opened;
  job = (async () => {
    if (!d || !layer) return '';
    // Made for the screen already (the viewer opened before): its file is not read again for nothing.
    let src = screenImageKept(made.path);
    if (!src) {
      const raw = await readPicture(made.path).catch(() => null);
      const bytes = raw instanceof Uint8Array ? raw : raw instanceof ArrayBuffer ? new Uint8Array(raw) : null;
      if (!bytes?.byteLength) { dbg('viewer.background', { message: `${made.path}: unreadable, drawn again` }, 'warn'); void forgetMade(made.shared ? SHARED_BOT : who.id, PLACE_PERSON, made.face).catch(() => {}); return ''; }
      src = await screenImage(made.path, bytes, BACKGROUND_BOX);
    }
    const id = key(made.path), holder = await d.createElement('div');
    // Sent together: the bridge keeps their order.
    await Promise.all([holder.setAttribute('x-vn-bg', id), holder.setInnerHTML(`<img alt="" src="${src}">`), layer.appendChild(holder)]);
    await release(holder);
    if (run !== opened) return '';
    bgs.set(made.path, id);
    return id;
  })().finally(() => bgSending.delete(made.path));
  bgSending.set(made.path, job);
  return job;
}
/** A reply that says no place: one is picked from its text (once per message), and the stage goes there. */
function askPlace(): void {
  if (!context || !bot || messageIndex < 0 || !emotionData().settings.placeBackgrounds) return;
  const ids = { characterId: context.characterId, chatId: context.chatId, messageId: messageId() }, from = source, who = bot;
  picking = true;
  void pickPlace(from, ids, who, viewerPrefs().bgPick).then(async picked => {
    picking = false;
    // Still that reply on stage, and nothing nearer said where: the stage goes there.
    if (!open || source !== from || !picked) { if (open) await restyle(); return; }
    basePlace = picked;
    place = sceneWants(scenes[at]) || place;
    await stagePlace();
    await restyle();
  }).catch(error => { picking = false; dbg('viewer.place.pick', { message: String((error as Error)?.message || error) }, 'warn'); void restyle().catch(() => {}); });
}
/** Why there is no background, after the clock: '' when there is one (or backgrounds are off). */
function bgNote(): string {
  const s = emotionData().settings;
  if (bg || !s.placeBackgrounds) return '';
  if (picking) return '배경 고르는 중…';
  if (!placeKey(place)) return '배경: 장소 없음';
  if (!bot) return '';
  const status = backgroundStatus(place, bot);
  if (status.state === 'running') return '배경 그리는 중…';
  if (status.state === 'failed') return `배경 못 그림 · ${status.message.slice(0, 40)}`;
  return s.autoGenerate ? '배경 기다리는 중' : '배경 없음 · 자동 생성 꺼짐';
}
/** Effects play: the viewer's 효과음 and the sound settings' both on. */
const effectsOn = (): boolean => viewerPrefs().sfx && soundReady() && soundData().settings.sfxEnabled;
/** BGM tags and effect words in the reply, played where the reading reaches them. */
let cues: TtsSegment[] = [];
// By what the cue says and which of its kind it is, not by its id (its line's number): the saved reply puts its lines
// elsewhere than the stream did, and every cue it held played again at its end (the music picked anew, effects twice).
const fired = new Set<string>();
let cueKeys = new Map<string, string>();
function keyCues(list: readonly TtsSegment[]): Map<string, string> {
  const seen = new Map<string, number>(), out = new Map<string, string>();
  for (const cue of list) { const what = `${cue.kind}|${cue.text}`, n = seen.get(what) ?? 0; seen.set(what, n + 1); out.set(cue.id, `${what}|${n}`); }
  return out;
}
function soundCues() {
  if (!soundReady()) return undefined;
  const s = soundData().settings;
  return s.bgmEnabled || s.sfxEnabled ? { bgm: s.bgmEnabled, sfxRules: s.sfxEnabled ? s.sfxRules : [], storySpan: s.sfxStorySpan } : undefined;
}
function setSource(text: string, keepPlace: boolean, shown = ''): void {
  source = text;
  const settled = streaming ? text.slice(0, Math.max(0, text.lastIndexOf('\n'))) : text;
  // The voice's own filters (excluded text, short or symbol-only lines) apply to scenes too.
  const t = ttsData().settings;
  let segments = named(parseTtsMessage(settled, ttsExcludeTerms(t.excludeText), t.skipChars, t.skipSymbolOnly, soundCues()));
  if (streaming) segments = settledWhileStreaming(segments.map(segment => ({ segment })), settled + '\n').map(r => r.segment);
  // 뷰어 설정: lines holding any of these words are no scene (a status line, an OOC note).
  const skip = skipWordList(viewerPrefs().skipWords).map(word => word.toLowerCase());
  if (skip.length) segments = segments.filter(seg => isSoundSegment(seg) || !skip.some(word => seg.text.toLowerCase().includes(word)));
  const visible = ttsComparable(shown);
  if (visible) {
    const kept = segments.filter(s => isSoundSegment(s) || !ttsComparable(s.text) || visible.includes(ttsComparable(s.text)));
    // Drawn text that matches none of the reply is another row (or a bot that redraws everything): keep the reply whole.
    if (kept.some(s => !isSoundSegment(s))) segments = kept;
  }
  // risu64 난독: matched against the chat as it shows them, the hidden words are shown and read as words.
  if (viewerPrefs().revealBase64) segments = revealSegments(segments, true);
  cues = segments.filter(isSoundSegment); cueKeys = keyCues(cues);
  // Kept by what was read, not by its number or offset (keep-place.ts): the saved reply holds fewer scenes than the
  // stream did, and shorter text before them.
  const before = keepPlace ? scenes : [], was = at;
  // 대사 중간 감정 태그 are the voice's: the box shows the line as the chat does; the voice finds its segment by id.
  scenes = buildScenes(settled, segments, emotionData().settings.words, voiceTagMode(t));
  clockMarks = clockLines(settled);
  // The stage keeps its background until the new reply's place is up (or the reply says none).
  if (!keepPlace) { at = 0; fired.clear(); cuedScene = ''; lastCg = ''; lastCgAt = -1; cgView = 'none'; cgThumb = null; }
  else {
    const i = keptPlace(before, was, scenes), old = before[was];
    if (i >= 0) at = i;
    // The line on screen, found again in the saved reply under another id (its line's number moved): still the line
    // shown. Taken for a new one, its voice started over and its letters came in again.
    const now = scenes[at];
    if (i >= 0 && old && now && shownSig === `${old.id}|${old.text}` && old.kind === now.kind && old.text === now.text && (old.speaker ?? '') === (now.speaker ?? '')) shownSig = `${now.id}|${now.text}`;
  }
  placeMarks = placeMarkers(source);
  at = Math.max(0, Math.min(at, scenes.length - 1));
}
/**
 * BGM only pauses and plays on: switching it off rewrites Risu's sound module and
 * redraws the chat. Paused here, the reply's music cues wait; playing on picks up
 * the latest of them, else the music that was paused.
 */
let bgmHeld = false, heldTags: string[] | null = null, heldScene = '';
async function toggleMusic(): Promise<void> {
  if (omniSound.player.bgmPlaying) { omniSound.player.pauseBgm(); bgmHeld = true; return; }
  bgmHeld = false;
  const tags = heldTags; heldTags = null;
  if (tags) await omniSound.playBgmForTags(tags, heldScene); else await omniSound.toggleBgm();
}
/**
 * The scene whose cues were played last, by what it is (its kind, speaker and words: the saved reply numbers its
 * scenes otherwise than the stream did). Another one shown is the reader come to it; the same one is it drawn again.
 * Not the box's line: a picture shown between leaves the box as it was, and ◀ back from it found the line "the same".
 */
let cuedScene = '';
const sceneKey = (scene: ViewerScene): string => `${scene.kind}|${scene.speaker ?? ''}|${scene.text}`;
const cameTo = (scene: ViewerScene): boolean => sceneKey(scene) !== cuedScene;
/**
 * Cues up to this scene that have not played: the music changes and effects sound where they are written. `again`:
 * the reader came (back) to this line, not the same line drawn again (a streaming look, the saved reply): its own
 * effects sound once more (◀ to a line found it silent; 기록's jump forward played it). The music never plays twice:
 * back and forth, it would change each time.
 */
function playCues(scene: ViewerScene, again = false, giveWay?: () => boolean): Promise<void>[] {
  cuedScene = sceneKey(scene);
  const sounding: Promise<void>[] = [];
  // An effect is this line's when no line before it reaches it (the slack below is for one written just before).
  const before = scenes[scenes.indexOf(scene) - 1]?.end ?? -Infinity;
  for (const cue of cues) {
    const key = cueKeys.get(cue.id) ?? cue.id;
    if (cue.start > scene.end) continue;
    if (fired.has(key) && !(again && cue.kind === 'sfx' && cue.start > before)) continue;
    fired.add(key);
    const tags = (cue as TtsSegment & { tags?: string[] }).tags;
    if (cue.kind === 'bgm' && tags?.length) {
      if (bgmHeld) { heldTags = tags; heldScene = cue.context || ''; }
      // The music starts after the scene's style text went out: the BGM button catches up.
      else void omniSound.playBgmForTags(tags, cue.context || '').then(() => restyle()).catch(error => dbg('viewer.bgm', { message: String(error) }, 'warn'));
    }
    // Only an effect at this scene sounds: ones passed over by a jump are not replayed.
    // 효과음 off: passed over, never kept for later.
    // The scene is the effect's story here; the writer's description of the sound (sfxHintOf) goes with it.
    else if (cue.kind === 'sfx' && cue.start >= scene.start - 400 && viewerPrefs().sfx) sounding.push(playEffect(cue.text, withSfxHint(scene.text, sfxHintOf(cue.context || '').hint), giveWay));
  }
  return sounding;
}
/**
 * The effect word over the box's corner while its effect sounds (소리 › 글자 표시): it slides up as the effect starts
 * and down as it stops. Kept by which play showed it: the effect it cut stops just before it starts, and hid it then.
 */
let sfxNote = '', sfxNoteOn = false, sfxNoteTurn = 0, sfxShownTurn = 0;
/** Resolves when the effect is over (it ended or was cut), when none sounds, or when it has not started in time. */
function playEffect(word: string, context: string, giveWay?: () => boolean): Promise<void> {
  const turn = ++sfxNoteTurn;
  let over: () => void = () => {};
  const done = new Promise<void>(resolve => { over = resolve; });
  const late = setTimeout(over, EFFECT_LEAD_MS);
  void omniSound.playSfxWord(word, context, ended => {
    clearTimeout(late);
    void ended.then(over, over);
    if (!open) return;
    sfxShownTurn = turn;
    // 글자 표시 off, the word of the effect this one cut goes (its own end is no longer this one's to tell).
    if (viewerPrefs().sfxText) { sfxNote = word; sfxNoteOn = true; void restyle().catch(() => {}); }
    else if (sfxNoteOn) { sfxNoteOn = false; void restyle().catch(() => {}); }
    // A moment's grace: the next effect stops this one an instant before it starts, and the word would dip and rise.
    void ended.then(() => setTimeout(() => {
      if (sfxShownTurn !== turn || !sfxNoteOn) return;
      sfxNoteOn = false;
      if (open) void restyle().catch(() => {});
    }, 150));
  }, giveWay).then(sounded => { if (!sounded) { clearTimeout(late); over(); } }, () => { clearTimeout(late); over(); });
  return done;
}
const charIndexes = (): number[] => (context?.messages ?? []).flatMap((m, i) => m?.role === 'char' ? [i] : []);
/** The reply before or after this one; false when there is none that way. */
async function stepReply(dir: 1 | -1): Promise<boolean> {
  const list = charIndexes(), next = list[list.indexOf(messageIndex) + dir];
  if (next === undefined) return false;
  await load(next);
  if (dir < 0) at = Math.max(0, scenes.length - 1);
  return true;
}
/** The last scene of the newest reply: the story so far has ended, and the next message is the user's. */
const atEnd = (): boolean => !streaming && at === scenes.length - 1 && !charIndexes().some(i => i > messageIndex);

function messageId(): string {
  const message = context?.messages[messageIndex];
  return String(message?.chatId || message?.id || `${messageIndex}:${compactHash(source)}`);
}

/**
 * Where the reader left each chat: reopened, the viewer goes back to that very line.
 * A reply that came since (or the last one rerolled) opens instead, from its top:
 * that is what is unread. Kept on the device, the newest {@link MARKS_MAX} chats.
 */
const MARKS_MAX = 60;
interface ReadMark { message: string; hash: string; at: number; newest: string; t: number }
let marks: Record<string, ReadMark> | null = null, markTimer: ReturnType<typeof setTimeout> | undefined;
const idOf = (i: number): string => { const m = context?.messages[i]; return String(m?.chatId || m?.id || `${i}:${compactHash(String(m?.data ?? ''))}`); };
const chatKey = (ctx: TtsChatContext): string => `${ctx.characterId}|${ctx.chatId}`;
async function readMarks(): Promise<Record<string, ReadMark>> {
  if (!marks) {
    const raw = await loadViewerMarks().catch(() => null);
    marks = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, ReadMark> : {};
  }
  return marks;
}
/** Every scene shown notes where the reader is: a JS write now, the device a moment later. */
function noteMark(): void {
  if (!context || !marks || streaming || messageIndex < 0) return;
  const list = charIndexes(), newest = list[list.length - 1];
  marks[chatKey(context)] = { message: idOf(messageIndex), hash: compactHash(source), at, newest: newest === undefined ? '' : idOf(newest), t: Date.now() };
  clearTimeout(markTimer);
  markTimer = setTimeout(flushMarks, 1500);
}
function flushMarks(): void {
  clearTimeout(markTimer); markTimer = undefined;
  if (!marks) return;
  marks = Object.fromEntries(Object.entries(marks).sort((a, b) => (Number(b[1]?.t) || 0) - (Number(a[1]?.t) || 0)).slice(0, MARKS_MAX));
  void saveViewerMarks(marks).catch(() => {});
}
/** The reply and scene to open at: where the reader left this chat, or the first reply since. */
async function resume(): Promise<void> {
  const [ctx, all] = await Promise.all([wholeContext(), streaming ? null : readMarks()]), mark = all?.[chatKey(ctx)];
  context = ctx;
  void syncFold().catch(() => {});
  const list = charIndexes(), newest = list[list.length - 1];
  let target: number | undefined, resumeAt = 0;
  if (mark && typeof mark === 'object' && newest !== undefined) {
    if (mark.newest === idOf(newest)) {
      // Nothing new since: back to the very line, unless that reply's text changed (a reroll).
      target = list.find(i => idOf(i) === mark.message);
      if (target !== undefined && compactHash(String(ctx.messages[target]?.data ?? '')) === mark.hash) resumeAt = Math.max(0, Number(mark.at) || 0);
    } else {
      // Replies came since: the first of them, from its top.
      const seen = list.findIndex(i => idOf(i) === mark.newest);
      target = seen >= 0 ? list[seen + 1] : undefined;
    }
  }
  await load(target, false, ctx);
  if (resumeAt) at = Math.min(resumeAt, Math.max(0, scenes.length - 1));
}
let parsedFor = '', parsed: TtsSegment[] = [];
/** A scene's TTS request; null when it is not voiced (voice off, narration off, no segment). */
function requestOf(scene: ViewerScene): TtsRequest | null {
  if (!viewerPrefs().voice || !context || !scene.segmentId || !ttsData().settings.enabled) return null;
  if (withNarration(scene) && ttsData().settings.narration === false) return null;
  if (parsedFor !== source) { parsedFor = source; parsed = named(parseTtsMessage(source)); if (viewerPrefs().revealBase64) parsed = revealSegments(parsed); }
  const segment = parsed.find(s => s.id === scene.segmentId);
  return segment ? { context, messageId: messageId(), sourceKey: cueLineKey(source.slice(segment.start, segment.end)), segment } : null;
}
/**
 * Voices ahead, as the chat makes them: every voiced line left in this reply, nearest
 * first, then the next reply's first lines, as many as TTS 미리 생성 allows. The chat's
 * own voicing ahead waits while the viewer is open (it would cancel these for lines
 * hidden behind it). A step forward asks nothing new: what is left was asked already,
 * and asking again would put lines still waiting back in the queue.
 */
const NEXT_REPLY_LINES = 6;
let askedAhead = new Set<string>(), askedFor = '';
function voicesAhead(): void {
  if (!context) return;
  const limit = Math.max(0, ttsData().settings.prefetch || 0);
  if (!limit) return;
  const ahead: TtsRequest[] = [];
  for (let i = at + 1; i < scenes.length && ahead.length < limit; i++) { const request = requestOf(scenes[i]!); if (request) ahead.push(request); }
  // The next reply's opening, so turning to it starts at once.
  const next = charIndexes().find(i => i > messageIndex);
  if (next !== undefined && !streaming && ahead.length < limit) ahead.push(...nextReplyRequests(next, Math.min(NEXT_REPLY_LINES, limit - ahead.length)));
  if (!ahead.length) return;
  const keys = ahead.map(r => `${r.messageId}:${r.segment.id}`), owner = `${context.scope}|${messageId()}`;
  if (owner === askedFor && keys.every(k => askedAhead.has(k))) return;
  askedFor = owner; askedAhead = new Set(keys);
  void omniTts.prefetch(ahead).catch(error => dbg('viewer.voice.ahead', { message: String(error) }, 'warn'));
}
/** A later reply's first voiced lines, as its own requests (its text, its message id). */
function nextReplyRequests(index: number, count: number): TtsRequest[] {
  const message = context?.messages[index];
  if (!context || !message || count <= 0) return [];
  const text = String(message.data ?? ''), id = String(message.chatId || message.id || `${index}:${compactHash(text)}`), s = ttsData().settings;
  const out: TtsRequest[] = [];
  const lines = named(parseTtsMessage(text));
  for (const segment of viewerPrefs().revealBase64 ? revealSegments(lines) : lines) {
    if (out.length >= count) break;
    if (segment.kind !== 'dialogue' && segment.kind !== 'narration') continue;
    if (ttsWithNarration(segment, quoteWithNarration(s)) && s.narration === false) continue;
    out.push({ context, messageId: id, sourceKey: cueLineKey(text.slice(segment.start, segment.end)), segment });
  }
  return out;
}
/** The line's voice is being made or fetched (the player says loading, for this line): its spinner turns, a restyle each way. */
let voiceWaiting = false, voiceWaitTimer: ReturnType<typeof setTimeout> | undefined, unsubscribeVoice: (() => void) | undefined;
/** A voice in hand is 'loading' for an instant: its spinner would turn on and off, a restyle each way, on every line stepped. It turns only for a wait this long. */
const VOICE_WAIT_MS = 250;
const voiceLoading = (): boolean => { const c = omniTts.current; return !!voiceKey && omniTts.player.status === 'loading' && !!c && `${c.messageId}:${c.segment.id}` === voiceKey; };
function onVoiceChange(): void {
  if (!open) return;
  const now = voiceLoading();
  if (now) {
    if (!voiceWaiting) voiceWaitTimer ||= setTimeout(() => { voiceWaitTimer = undefined; if (!open || voiceWaiting || !voiceLoading()) return; voiceWaiting = true; void restyle().catch(() => {}); }, VOICE_WAIT_MS);
    return;
  }
  clearTimeout(voiceWaitTimer); voiceWaitTimer = undefined;
  if (!voiceWaiting) return;
  voiceWaiting = false;
  void restyle().catch(() => {});
}
/** The line's voice, and the next lines' made meanwhile. 나레이션 off: narration is shown, never voiced (its voice is not even made). */
function voice(scene: ViewerScene, effects: Promise<void>[] = [], turn = ++voiceTurn): void {
  voiceHeld = false;
  const request = requestOf(scene);
  if (!request) return;
  voiceKey = `${request.messageId}:${request.segment.id}`;
  // Lines being readied ahead that have not started are let go (asked again below, once the reader rests on a line):
  // none of them is in front of this line's voice.
  omniTts.holdAhead(); askedFor = '';
  const speak = (): void => {
    // Stepped on while it waited: the line it was for is not the one on show.
    if (turn !== voiceTurn) return;
    voiceHeld = false;
    // 음성 (or 나레이션) switched off, the viewer closed, or the reader gone on to a picture, meanwhile.
    const shown = scenes[at];
    if (!open || !requestOf(scene) || (shown && sceneKey(shown) !== sceneKey(scene))) return;
    voiceSaid = turn;
    void omniTts.play([request], 0).catch(error => dbg('viewer.voice', { message: String(error) }, 'warn'));
  };
  if (!effects.length) speak();
  else {
    // The line before may still be speaking: it stops now, not when the effect is ready.
    voiceHeld = true; omniTts.stop();
    void Promise.all(effects).then(speak, speak);
  }
  // The lines after it are made once the reader stays on one: stepped through, each step asked again for the window
  // moved on by a line, and what that set going (a voice made, kept in Risu's store) stood in the next step's way.
  clearTimeout(voicesAheadTimer);
  const here = at;
  voicesAheadTimer = setTimeout(() => { if (open && at === here && !stepping && !pendingSteps) { voicesAhead(); effectsAhead(); } }, AHEAD_PAUSE_MS);
}
/**
 * The effects of the next lines are matched and cut while the reader rests on one (the chat does this for what is on
 * screen; the viewer did it on the step itself: a word the glossary does not know asked JEV as its line came up).
 */
const EFFECT_LINES_AHEAD = 8;
function effectsAhead(): void {
  if (!viewerPrefs().sfx) return;
  const words: Array<{ text: string; context: string }> = [];
  for (const scene of scenes.slice(at + 1, at + 1 + EFFECT_LINES_AHEAD)) {
    for (const cue of cues) if (cue.kind === 'sfx' && cue.start >= scene.start - 400 && cue.start <= scene.end) words.push({ text: cue.text, context: withSfxHint(scene.text, sfxHintOf(cue.context || '').hint) });
  }
  if (words.length) void omniSound.prepareEffects(words).catch(error => dbg('viewer.sfx.ahead', { message: String(error) }, 'warn'));
}
/** How long the reader stays on a line before the lines after it are made (voices, faces): a pause, not a step. */
const AHEAD_PAUSE_MS = 450;
let voicesAheadTimer: ReturnType<typeof setTimeout> | undefined;

/** `front`: 0 spoke last (in front where people overlap), then on back. `costume`: the one their latest line names (0 the default). */
/**
 * Whose faces a speaker's are: their TTS card, else their illustration character (a stand-in card, face-owner.ts), so
 * faces drawn with no voice card stand on stage too. A speaker who is neither stays a silhouette.
 */
const faceOwner = (speaker: string, rosterScope: string, botId: string): TtsCharacter | null =>
  resolveTtsSpeaker(speaker, ttsData().characters, rosterScope) ?? (botId ? rosterSpeaker(botId, speaker) : null);
interface Member { key: string; name: string; person: TtsCharacter | null; face: string; costume: number; speaking: boolean; front: number }
/** A line's costume, as the stage dresses it: 감정 에셋's 코스튬별 에셋 off, everyone is in the default one. */
const costumeOf = (costume: number | undefined): number => costume && costume !== NUDE_COSTUME && emotionData().settings.costumes ? costume : 0;
/**
 * What someone wears on stage: 기본 nude dresses a cue's `이름_nude` in their nude one, 천박모드 every line of theirs (and
 * so no other costume's face is drawn). Only for whoever may be shown so (nudeAllowedFor): anyone else, as costumeOf.
 */
function dressOf(person: TtsCharacter | null, costume: number | undefined): number {
  return speakerCostume(person, bot?.id, costume);
}
/** The costume a line is in, by its name for the name plate (`멜론 · melony_form`): '' in the default one, as the stage. */
function costumeName(scene: ViewerScene): string {
  const costume = costumeOf(scene.costume);
  return costume && context && bot ? costumesOf(context.rosterScope, bot.id)(scene.speaker)?.[costume] ?? '' : '';
}
/** The reply's lines as the stage reads them (who speaks, with what face), worked out once per reply and roster. */
let staged: { scenes: ViewerScene[]; roster: readonly TtsCharacter[]; size: number; scope: string; read: number; lines: Array<StageLine | null>; who: Map<string, { name: string; person: TtsCharacter | null }> } | null = null;
function stageLines(): NonNullable<typeof staged> {
  const roster = ttsData().characters, scope = context?.rosterScope ?? '';
  const read = costumeNamesRead();
  if (staged && staged.scenes === scenes && staged.roster === roster && staged.size === roster.length && staged.scope === scope && staged.read === read) return staged;
  const who = new Map<string, { name: string; person: TtsCharacter | null }>();
  const lines = scenes.map((scene): StageLine | null => {
    if (scene.kind === 'cg') return null;
    if (scene.kind !== 'line' || !scene.speaker) return { who: '', face: null };
    const person = context ? faceOwner(scene.speaker, context.rosterScope, bot?.id || '') : null;
    const id = person ? `t${key(person.id)}` : `n${key(scene.speaker)}`;
    if (!who.has(id)) who.set(id, { name: person?.name || scene.speaker, person });
    return { who: id, face: scene.face, costume: scene.costume };
  });
  return staged = { scenes, roster, size: roster.length, scope, read, lines, who };
}
/**
 * Who stands on stage at scene `index` (`stageAt`): who spoke within 뷰어 설정's 말한 뒤
 * 남는 줄 (three lines by default), never ahead of their line, the latest three to speak,
 * left to right as they came into the reply, each with the face of their latest line. A
 * speaker without a TTS card still stands, as a silhouette.
 */
function castAt(index: number): Member[] {
  const { lines, who } = stageLines();
  return stageAt(lines, index, MAX_CAST, viewerPrefs().stageReach || Infinity).map(m => ({ key: m.who, ...who.get(m.who)!, face: m.face || DEFAULT_EXPRESSION, costume: dressOf(who.get(m.who)!.person, m.costume), speaking: m.speaking, front: m.front }));
}
/** The TTS characters this reply brings on, in the order they first speak. */
function replyPeople(): string[] {
  const names: string[] = [];
  for (const scene of scenes) {
    if (scene.kind !== 'line' || !scene.speaker || !context) continue;
    const person = resolveTtsSpeaker(scene.speaker, ttsData().characters, context.rosterScope);
    if (person && !names.includes(person.name)) names.push(person.name);
  }
  return names;
}
/** The settings window on the TTS · 감정 에셋 slot (its page chosen before). */
async function openSoundWindow(): Promise<boolean> {
  const openPage = Reflect.get(globalThis, '__OMNI_OPEN_TTS__');
  if (typeof openPage !== 'function') return false;
  try { await openPage(); return true; } catch (error) { dbg('viewer.settings', { message: String(error) }, 'warn'); return false; }
}
/**
 * A page of the settings window, from the viewer: typing never comes back from Risu's screen
 * layer, so what takes typing is there. The spinner turns from the tap until the page (or the
 * sheet asked for) is up. The viewer stays open under the window, which is Risu's plugin frame
 * at z-index 1000 over the viewer's 45. It used to close and open again where it was, and that
 * re-picked the BGM and dropped the stream's pictures. When the window closes (or that sheet),
 * the stage reads again what was changed there: a TTS card, a face.
 */
let toSettingsBusy = false, awaitingBack = false;
async function toSettings(page: SoundPage, focus: Omit<SoundFocus, 'shown'>): Promise<void> {
  if (toSettingsBusy) return;
  toSettingsBusy = true;
  try {
    let opened = false;
    await waitOn(async () => {
      const up = new Promise<void>(resolve => { focusSoundPanel(focus.panel, focus.search, { ...focus, shown: resolve }); setTimeout(resolve, 4000); });
      setSoundPage(page);
      opened = await openSoundWindow();
      if (opened) await up;
    });
    // No window to go to: nothing waits for a mount that will not come.
    if (!opened) { takeSoundFocus(); return; }
    awaitingBack = true;
  } finally { toSettingsBusy = false; }
}
/**
 * The 2.0 window on one of its places (and a person's sheet there), when that window is the one in use: 옴니 뷰어's own
 * settings are its 옴니 뷰어 place, a person's voice is the 목소리 tab of their character sheet.
 */
async function toWindow(spec: { place: string; person?: string; tab?: number }): Promise<boolean> {
  const open = Reflect.get(globalThis, '__OMNI_UI2_OPEN__');
  if (typeof open !== 'function' || !(await (open as (spec: unknown) => Promise<boolean>)(spec))) return false;
  awaitingBack = true;
  return true;
}
/** A person's sheet, by the name a line is spoken under: in the 2.0 window their character's 목소리, else their TTS 캐릭터 card (or a new one in that name). */
async function toSheetOf(speaker: string): Promise<void> {
  const person = context ? resolveTtsSpeaker(speaker, ttsData().characters, context.rosterScope) : null, name = person?.name || speaker;
  if (await toWindow({ place: 'chars', person: name, tab: 2 })) return;
  return toSettings('people', { panel: 'tts-characters', search: name, sheet: { id: person?.id ?? '', name }, done: () => void backToViewer(true) });
}
/** The settings window closed. Told by the window, so nothing polls for it. Only a window the viewer sent the reader to counts. */
function settingsClosed(): void {
  if (awaitingBack) void backToViewer(false).catch(error => dbg('viewer.back', { message: String(error) }, 'warn'));
}
async function backToViewer(closeWindow: boolean): Promise<void> {
  awaitingBack = false;
  if (closeWindow && soundWindowOpen()) closeSoundWindow();
  if (!open) { await openViewer('resume'); return; }
  // The roster is read by identity (stageLines), so a TTS card changed there is seen; a face drawn there, by bgFor.
  bgFor = '';
  await refreshStage();
}
/**
 * Narration, and a line nobody is named for: the stage lit as for narration (nobody to light, so nobody is dimmed),
 * and voiced only while 나레이션 is on (ttsWithNarration, by the scene).
 */
const unlit = (scene: ViewerScene | undefined): boolean => scene?.kind === 'narration' || (scene?.kind === 'line' && !scene.speaker);
/**
 * Voiced only while 나레이션 is on: those, but for a nameless extra's line (its emoji choose a voice of its own), and
 * for a quote nobody is named for while 이름 없는 큰따옴표 says 항상 읽기.
 */
const withNarration = (scene: ViewerScene | undefined): boolean => unlit(scene) && !scene?.extra && (scene?.kind === 'narration' || quoteWithNarration(ttsData().settings));
function resolveName(speaker: string): string {
  const person = context ? resolveTtsSpeaker(speaker, ttsData().characters, context.rosterScope) : null;
  return person?.name || speaker;
}

/** Under the name in a person's oval: the face, then whether its picture is being drawn, or why it could not be. */
function ovalLabel(m: Member): string {
  const making = looksMaking.get(m.person?.id ?? m.key);
  if (making) return `(${m.face})\n${making.state === 'running' ? '외형 만드는 중…' : `외형 못 만듦 · 눌러서 다시\n${making.message.slice(0, 22)}`}`;
  if (!m.person && offersLooks(m)) return '(' + m.face + ')\n외형 없음 · 눌러서 만들기';
  const status = m.person && bot && emotionData().settings.enabled ? spriteStatus(bot.id, m.person.id, m.face, m.costume) : { state: '', message: '' };
  return `(${m.face})${status.state === 'running' ? '\n그리는 중…' : status.state === 'failed' ? offersLooks(m) ? '\n외형 없음 · 눌러서 만들기' : `\n못 그림 · ${status.message.slice(0, 22)}` : ''}`;
}
/**
 * 외형 없음 · 눌러서 만들기: whose looks are being made from the oval (by the character LLM), or why that failed (the
 * oval says so until a tap tries again). A person made is dropped from it.
 */
const looksMaking = new Map<string, { state: 'running' | 'failed'; message: string }>();
/** A default-costume face that could not be drawn for want of looks (or making them failed): its oval makes them. */
function offersLooks(m: Member): boolean {
  if (!bot || !emotionData().settings.enabled) return false;
  if (!m.person) return looksMaking.get(m.key)?.state !== 'running';
  const making = looksMaking.get(m.person.id);
  if (spriteStatus(bot.id, m.person.id, m.face, m.costume).state === 'running') return false;
  return making ? making.state === 'failed' : (!emotionData().settings.autoGenerate || !!spriteStatus(bot.id, m.person.id, m.face, m.costume).noLooks);
}
/** What this reply shows of them, for the character LLM: their lines, and the narration right before each. */
function seenOf(person: Pick<TtsCharacter, 'id' | 'name'>): { said: string[]; story: string[] } {
  const said: string[] = [], story: string[] = [];
  scenes.forEach((scene, i) => {
    if (scene.kind !== 'line' || !scene.speaker || !context) return;
    if (scene.speaker !== person.name && resolveTtsSpeaker(scene.speaker, ttsData().characters, context.rosterScope)?.id !== person.id) return;
    said.push(scene.text);
    const before = scenes[i - 1];
    if (before?.kind === 'narration' && !story.includes(before.text)) story.push(before.text);
  });
  return { said, story };
}
/** Their illustration character made, then the face on stage drawn at once (no waiting out the failures before). */
async function makeLooksFor(m: Member): Promise<void> {
  const who = bot, key = m.person?.id ?? m.key;
  if (!who || !context || looksMaking.get(key)?.state === 'running') return;
  looksMaking.set(key, { state: 'running', message: '' });
  void refreshStage().catch(() => {});
  try {
    const seen = { ...seenOf(m.person ?? { name: m.name, id: key }), sessionId: context.sessionId };
    const person = m.person ?? await makeUnlistedSpeaker(m.name, who, context.rosterScope, seen);
    if (m.person && !await spriteLooks(person, who)) await makeSpeakerLooks(person, who, seen);
    looksMaking.delete(key);
    void makeSprite(person, m.face, who, true, m.costume).catch(() => {});
  } catch (error) {
    looksMaking.set(key, { state: 'failed', message: String((error as Error)?.message || error) });
    throw error;
  } finally {
    if (open) void refreshStage().catch(() => {});
  }
}
/** A person's place on stage, made once (asked again while on its way, the same trip; its three calls sent together). */
const placing = new Map<string, Promise<SafeElement | null>>();
function placeFor(m: Member): Promise<SafeElement | null> {
  const known = people.get(m.key);
  if (known) return Promise.resolve(known);
  if (!doc || !castLayer) return Promise.resolve(null);
  let job = placing.get(m.key);
  if (job) return job;
  const d = doc, layer = castLayer, run = opened;
  job = (async () => {
    const el = await d.createElement('div');
    await Promise.all([el.setAttribute('x-vn-p', m.key), el.setInnerHTML(personHtml(m.name, m.person?.gender)), layer.appendChild(el)]);
    // Closed and opened again meanwhile: that stage is gone.
    if (run !== opened) { await release(el); return null; }
    people.set(m.key, el);
    return el;
  })().finally(() => placing.delete(m.key));
  placing.set(m.key, job);
  return job;
}
/**
 * Where a member's picture is looked for, first to last: their face in their costume, the costume's plain face (the
 * clothes are what a sudden change shows most), then the default costume's face and plain face.
 */
function spriteTries(m: Member): Array<[face: string, costume: number]> {
  const tries: Array<[string, number]> = [[m.face, m.costume], [DEFAULT_EXPRESSION, m.costume]];
  if (m.costume) tries.push([m.face, 0], [DEFAULT_EXPRESSION, 0]);
  return tries.filter(([face, costume], i) => tries.findIndex(t => t[0] === face && t[1] === costume) === i);
}
/** Its own picture missing (another stands in), it is asked for. */
function askFor(m: Member, sprite: EmotionSprite | null): void {
  if (m.person && bot && emotionData().settings.autoGenerate && (sprite?.face !== m.face || (sprite.costume ?? 0) !== m.costume)) void makeSprite(m.person, m.face, bot, false, m.costume).catch(() => {});
}
/** The picture for a member's face, or null while they have none (it may be in the making: it is asked for). */
async function spriteFor(m: Member): Promise<EmotionSprite | null> {
  if (!m.person || !bot || !emotionData().settings.enabled) return null;
  let sprite: EmotionSprite | null = null;
  for (const [face, costume] of spriteTries(m)) if ((sprite = await findSprite(m.person, face, bot, costume))) break;
  askFor(m, sprite);
  return sprite;
}
/** spriteFor with no wait: undefined while the bot's pictures have never been read (spriteFor reads them). */
function spriteKnown(m: Member): EmotionSprite | null | undefined {
  if (!m.person || !bot || !emotionData().settings.enabled) return null;
  let sprite: EmotionSprite | null = null;
  for (const [face, costume] of spriteTries(m)) {
    const now = spriteNow(m.person, face, bot, costume);
    if (now === undefined) return undefined;
    if ((sprite = now)) break;
  }
  askFor(m, sprite);
  return sprite;
}
/**
 * A face's picture sent into its person's place, once (the bytes read, fitted, sent:
 * the dearest thing a scene does). Asked for twice at once, it is sent once.
 *
 * `still`: whether whoever asked still wants it. Its work runs on the page's own thread (the picture decoded, its line
 * drawn, encoded), and a line stepped past while it ran waited for all of it: the next Enter came late. So it gives
 * the keys their turn before each dear part, and stops there once nobody asking wants it any more (a line or a
 * look-ahead stepped past). What it made by then is kept (shrink.ts), so asked again it is quick.
 */
const sending = new Map<string, { job: Promise<void>; wants: Array<() => boolean> }>(), shownFace = new Map<string, string>();
let opened = 0;
/** A turn for what waits (a key from the page), before work that holds the thread. */
const yieldTurn = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0));
function sendFace(m: Member, place: SafeElement, sprite: EmotionSprite, still: () => boolean = () => true): Promise<void> {
  const slot = `${m.key}|${sprite.path}`, run = opened;
  const known = sending.get(slot);
  if (known) { known.wants.push(still); return known.job; }
  const wants = [still], wanted = (): boolean => wants.some(want => want());
  const job = (async () => {
    await yieldTurn();
    if (!wanted()) return;
    // Made for the screen already (the viewer opened before, with this line around it): its file is not read again.
    let src = screenImageKept(sprite.path, viewerPrefs().outline);
    if (!src) {
      const raw = await readPicture(sprite.path).catch(() => null);
      const bytes = raw instanceof Uint8Array ? raw : raw instanceof ArrayBuffer ? new Uint8Array(raw) : null;
      if (!bytes?.byteLength) { if (sprite.source === 'omni' && bot && m.person) void forgetMade(bot.id, m.person.id, sprite.face, sprite.costume ?? 0).catch(() => {}); return; }
      await yieldTurn();
      if (!wanted()) return;
      src = await screenImage(sprite.path, bytes, SPRITE_BOX, viewerPrefs().outline);
    }
    await yieldTurn();
    if (!doc || run !== opened || !wanted()) return;
    const id = key(sprite.path), holder = await doc.createElement('div');
    // Sent together: the bridge keeps their order.
    await Promise.all([holder.setAttribute('x-vn-sp', id), holder.setInnerHTML(`<img alt="" src="${src}">`), place.appendChild(holder)]);
    await release(holder);
    // Closed and opened again meanwhile: that place is gone, and so is this face.
    if (run === opened) faces.set(slot, id);
  })().catch(error => { dbg('viewer.face', { message: String(error) }, 'warn'); }).finally(() => sending.delete(slot));
  sending.set(slot, { job, wants });
  return job;
}
/** `makeLooks`: its oval shows, offering to make their looks (a tap there does, see looklessUnder). */
type CastEntry = { key: string; face: string; speaking: boolean; label?: string; bounce?: 'a' | 'b'; front?: number; makeLooks?: boolean };
/** Work a scene leaves for after its line: started only once the line has gone out, so no call of theirs is ahead of it. */
type Later = Array<() => Promise<unknown>>;
/**
 * Everyone on stage at a scene, as they can show now, with no call: a face already sent
 * shows. Whatever is missing (someone's place, a face not sent, the bot's pictures never
 * read) is work for after the line (`later`), and until it is done a person keeps the
 * face they last showed (someone new: the oval). The line never waits on a picture.
 */
function castNow(index: number, later: Later): CastEntry[] {
  if (!viewerPrefs().showCast) return [];
  const cast: CastEntry[] = [];
  // Wanted while the reader is on this scene (a streaming reply drawn again keeps it): a line stepped past drops it.
  const still = (): boolean => open && at === index;
  const send = (m: Member, sprite: EmotionSprite) => placeFor(m).then(place => place ? sendFace(m, place, sprite, still) : undefined);
  for (const m of castAt(index)) {
    if (!people.has(m.key)) later.push(() => placeFor(m));
    const sprite = spriteKnown(m);
    let face = '';
    if (sprite === undefined) later.push(() => spriteFor(m).then(found => found ? send(m, found) : undefined));
    else if (sprite && faces.has(`${m.key}|${sprite.path}`)) face = key(sprite.path);
    else if (sprite) { later.push(() => send(m, sprite)); face = shownFace.get(m.key) ?? ''; }
    if (face) shownFace.set(m.key, face);
    cast.push({ key: m.key, face, speaking: m.speaking, label: ovalLabel(m), bounce: springOf(m.key, face, m.speaking), front: m.front, ...(!face && offersLooks(m) ? { makeLooks: true } : {}) });
  }
  return cast;
}
/** A scene's left work, run (after its line), and the stage brought up to date once it is all done. */
function behind(mine: number, later: Later): void {
  if (!later.length) return;
  void Promise.allSettled(later.map(run => run())).then(() => restage(mine)).catch(error => dbg('viewer.behind', { message: String(error) }, 'warn'));
}
/**
 * The spring each person is on: it turns when they come in, show another face (a picture
 * arriving late too) or step forward to speak, and then plays once (see stageCss).
 */
const springs = new Map<string, { face: string; speaking: boolean; turn: 'a' | 'b' }>();
function springOf(key: string, face: string, speaking: boolean): 'a' | 'b' {
  const was = springs.get(key);
  const turn = !was ? 'a' : was.face !== face || (speaking && !was.speaking) ? (was.turn === 'a' ? 'b' : 'a') : was.turn;
  springs.set(key, { face, speaking, turn });
  return turn;
}
/**
 * What went over after a line (a place, faces, a background): the stage shows it, the box
 * stays as it is. What that brought to light (a face, once the bot's pictures were read)
 * comes the same way, a round or two at most.
 */
/** The stage again (faces, background), the box and the scene left as they are. */
async function refreshStage(): Promise<void> {
  const mine = epoch;
  if (place) await stagePlace();
  await restage(mine);
}
async function restage(mine: number, round = 0): Promise<void> {
  if (mine !== epoch || !open) return;
  const more: Later = [], cast = castNow(at, more);
  lastCast = cast;
  // A folded picture that was still being read when its line went up: here now, it folds in.
  if (!lastCg && scenes[at]?.kind !== 'cg') {
    let passedAt = -1;
    for (let i = at - 1; i >= 0; i--) if (scenes[i]!.kind === 'cg') { passedAt = i; break; }
    const id = passedAt >= 0 ? await cgFor(scenes[passedAt]!, false) : '';
    if (mine !== epoch || !open) return;
    if (id) { lastCg = id; lastCgAt = passedAt; cgThumb = null; if (cgView === 'none') cgView = 'fold'; setTimeout(() => void measureCgThumb().catch(() => {}), 450); }
  }
  await restyle();
  if (more.length && round < 2) void Promise.allSettled(more.map(run => run())).then(() => restage(mine, round + 1));
}
/**
 * The next two lines' faces, sent while this one is read: the step to them waits on
 * nothing. Near a reply's edge the reply beyond it is read too (its text as the chat
 * draws it), so turning to it waits on nothing either.
 */
function sendAhead(mine: number): void {
  setTimeout(() => void (async () => {
    for (let i = at + 1; viewerPrefs().showCast && i <= at + 2 && i < scenes.length; i++) {
      for (const m of castAt(i)) {
        // A step since: its own scene comes first.
        if (mine !== epoch || stepping || pendingSteps) return;
        const sprite = await spriteFor(m);
        if (!sprite || faces.has(`${m.key}|${sprite.path}`)) continue;
        const place = await placeFor(m);
        if (place) await sendFace(m, place, sprite, () => mine === epoch && !stepping && !pendingSteps);
      }
    }
    if (mine !== epoch || stepping || pendingSteps || streaming) return;
    const list = charIndexes(), here = list.indexOf(messageIndex);
    if (at >= scenes.length - 2 && list[here + 1] !== undefined) await shownOf(list[here + 1]!);
    if (at <= 1 && here > 0) await shownOf(list[here - 1]!);
  })().catch(error => dbg('viewer.ahead', { message: String(error) }, 'warn')), AHEAD_PAUSE_MS);
}
/**
 * A streaming reply's CG (its `[[inxN]]` slot) is a frame saying it is being drawn: the
 * chat paints a base64 preview there that changes until the image is done, and cloning
 * it again on every streamed chunk piled copies up. Once the reply holds the finished
 * image (baked), that is cloned, once. One frame serves every pending CG.
 */
const PENDING = 'pending';
let pendingMade = false, pendingTimer: ReturnType<typeof setInterval> | undefined, slotsShown = -1;
async function pendingFrame(): Promise<string> {
  if (!pendingMade && doc && cgLayer) {
    const frame = await doc.createElement('div');
    await frame.setAttribute('x-vn-cg', PENDING);
    await frame.setInnerHTML('<span>삽화 그리는 중…</span>');
    await cgLayer.appendChild(frame); await release(frame);
    pendingMade = true;
  }
  watchPending();
  return PENDING;
}
/**
 * The picture for a CG scene: baked, cloned from the chat (else read from its file); still being drawn, its
 * picture once done (else the frame); a pink slot, its picture or none. `wait` false: a file being read is
 * not waited on ('' meanwhile).
 */
const cgFor = (scene: ViewerScene, wait = true): Promise<string> => {
  const cg = scene.cg;
  if (cg?.kind === 'slot' || cg?.kind === 'spin') { const id = previewOf(cg); return id ? Promise.resolve(id) : pendingFrame(); }
  if (cg?.kind === 'wait') return Promise.resolve(previewOf(cg));
  return cloneImage(scene, cgLayer, 'x-vn-cg', wait);
};
/**
 * A streaming reply's pictures as they finish: the chat shows each in its slot (its
 * base64, before the reply is baked), and so does the viewer, once per picture.
 * Only for the reply they belong to: slot numbers start again in every reply.
 */
const previews = new Map<string, string>();
let previewMsg = -2;
/** Where a picture goes: a streaming block's slot, a pink slot, or a line batch's spinner. */
type PreviewSlot = { messageIndex?: unknown; url?: unknown; inlineSlot?: unknown; waitSlot?: unknown; jobId?: unknown; shot?: unknown };
const slotKey = (cg: ViewerScene['cg']): string => cg?.kind === 'slot' ? `inx:${cg.n}` : cg?.kind === 'wait' ? `wait:${cg.id}` : cg?.kind === 'spin' ? `spin:${cg.id}` : '';
function previewKey(p: PreviewSlot): string {
  if (Number.isInteger(Number(p?.inlineSlot)) && p?.inlineSlot !== undefined) return `inx:${Number(p.inlineSlot)}`;
  if (typeof p?.waitSlot === 'string' && p.waitSlot) return `wait:${p.waitSlot}`;
  return typeof p?.jobId === 'string' && p.jobId && Number.isInteger(Number(p?.shot)) ? `spin:${p.jobId}_${Number(p.shot)}` : '';
}
function previewOf(cg: ViewerScene['cg']): string {
  return streaming || previewMsg === messageIndex ? previews.get(slotKey(cg)) || '' : '';
}
async function onPreview(p: PreviewSlot): Promise<void> {
  const slot = previewKey(p), url = String(p?.url || ''), message = Number(p?.messageIndex);
  if (!open || !doc || !cgLayer || !slot || !url.startsWith('data:image/')) return;
  if (message !== previewMsg) { previews.clear(); previewMsg = message; }
  if (previews.has(slot)) return;
  // An <img> can only be made through markup: it is made in a holder, marked, and moved into the layer.
  const id = `pv${key(`${message}:${slot}`)}`, holder = await doc.createElement('div');
  await holder.setInnerHTML(`<img alt="" src="${url}">`);
  const img = await holder.querySelector('img');
  if (!img) { await release(holder); return; }
  await img.setAttribute('x-vn-cg', id);
  await cgLayer.appendChild(img); await release(img); await release(holder);
  if (!open) return;
  previews.set(slot, id);
  // The picture on show (or folded at the top) is that slot's frame: it becomes the picture.
  const shownAt = lastCgAt >= 0 ? scenes[lastCgAt] : undefined;
  if (lastCg === PENDING && slotKey(shownAt?.cg) === slot) { lastCg = id; cgThumb = null; await restyle(); }
}
/**
 * What the newest reply had while the viewer was open, kept when it closes (going to 설정 and back closes and opens
 * it too). The stream's pictures as they finished: each is handed over once, and a viewer opened again showed
 * "그리는 중" until the stream ended. The cues already played: opened again, the reply's music was picked anew from
 * a scene that had grown meanwhile and could change, and its effects sounded twice.
 */
const handed: PreviewSlot[] = [];
let kept: { head: string; fired: Set<string> } | null = null;
function hand(p: PreviewSlot): void {
  const slot = previewKey(p);
  if (!slot || !String(p?.url || '').startsWith('data:image/')) return;
  // Slot numbers start again in every reply: another reply's pictures go.
  if (handed.length && Number(handed[0]!.messageIndex) !== Number(p?.messageIndex)) handed.length = 0;
  const at = handed.findIndex(row => previewKey(row) === slot);
  if (at >= 0) handed[at] = p; else handed.push(p);
  if (handed.length > 16) handed.shift();
}
/** A reply known again by how it begins: the stream's text grows at its end, and the saved reply is the same text. */
const replyHead = (text: string): string => text.slice(0, 200);
function sameReply(a: string, b: string): boolean {
  return Math.min(a.length, b.length) >= 20 && (a.startsWith(b) || b.startsWith(a));
}
/** Opened again on the reply it was closed on: the cues it played stay played, and the stream's pictures are back. */
async function takeUpKept(): Promise<void> {
  if (kept && sameReply(replyHead(source), kept.head)) for (const cue of kept.fired) fired.add(cue);
  for (const p of handed) await onPreview(p).catch(error => dbg('viewer.preview', { message: String(error) }, 'warn'));
}
/**
 * While the reply on stage still has slots: a look every few seconds at how many the chat
 * shows (a JS timer, one call). When one is gone it was baked: the reply is read again.
 * During a stream nothing is looked at: its end reads the saved reply anyway.
 */
function watchPending(): void {
  if (pendingTimer) return;
  pendingTimer = setInterval(() => void (async () => {
    if (!open || !doc) { stopPending(); return; }
    if (streaming) return;
    if (!scenes.some(sc => sc.cg?.kind === 'slot' || sc.cg?.kind === 'spin')) { stopPending(); return; }
    const found = await doc.querySelectorAll(`.risu-chat[data-chat-index="${messageIndex}"] :is([data-inx-slot],[data-inray-spinner])`) as SafeClassArray<SafeElement> | SafeElement[];
    const count = Array.isArray(found) ? found.length : await found.length();
    const was = slotsShown; slotsShown = count;
    if (was < 0 || count >= was) return;
    // The bake itself says so (rereadBaked): one read of the reply for it, not this one too.
    if (bakedDue || Date.now() - bakedRead < 3000) return;
    await load(messageIndex, true, 'fresh');
    await render();
  })().catch(error => dbg('viewer.pending', { message: String(error) }, 'warn')), 2500);
}
function stopPending(): void { clearInterval(pendingTimer); pendingTimer = undefined; slotsShown = -1; }
/**
 * The reply on stage had its pictures baked into it (the stream's end reads it before that: its pictures were the
 * stream's previews, and 🎲 리롤 / 🔮 샷 태그 waited for them to be saved). Read again once Risu has drawn it; a few
 * bakes in a row are one read, after the last.
 */
let bakedTimer: ReturnType<typeof setTimeout> | undefined, bakedDue = false, bakedRead = 0;
function rereadBaked(): void {
  clearTimeout(bakedTimer);
  bakedDue = true;
  bakedTimer = setTimeout(() => {
    bakedDue = false;
    if (!open || streaming || messageIndex < 0) return;
    bakedRead = Date.now();
    void load(messageIndex, true, 'fresh').then(() => render()).catch(error => dbg('viewer.baked', { message: String(error) }, 'warn'));
  }, 600);
}
/** A chat image, cloned into a layer (its pixels never cross the bridge). '' when the chat does not show it. */
async function cloneImage(scene: ViewerScene, layer: SafeElement | null, attr: 'x-vn-bg' | 'x-vn-cg', wait = true): Promise<string> {
  if (!scene.cg || !doc || !layer) return '';
  const selector = scene.cg.kind === 'baked' ? `[data-inray-asset="${scene.cg.asset}"] img` : '';
  if (!selector) return '';
  const id = key(selector);
  if (clones.has(`${attr}:${id}`)) return id;
  const img = await doc.querySelector(`${LIST} ${selector}`);
  if (!img) {
    // Risu draws only the chat's newest messages: an older reply's picture is in no chat image to copy.
    if (scene.cg.kind !== 'baked' || attr !== 'x-vn-cg') return '';
    let job = fromFile.get(id);
    if (!job) { job = pictureFromFile(scene.cg.card, id, layer).catch(error => { dbg('viewer.picture', { message: String(error) }, 'warn'); return ''; }); fromFile.set(id, job); }
    return wait ? job : '';
  }
  try {
    const copy = await img.cloneNode(true);
    await copy.setAttribute(attr, id);
    await layer.appendChild(copy); await release(copy);
  } finally { await release(img); }
  clones.add(`${attr}:${id}`);
  return id;
}

/**
 * A picture the chat does not draw, from its own file: read, fitted to the screen and sent once (the dearest
 * way, so only where no chat image can be copied). '' when it has no file to read.
 */
const fromFile = new Map<string, Promise<string>>();
async function pictureFromFile(card: string, id: string, layer: SafeElement): Promise<string> {
  const run = opened, ref = await imageAssetRef(card).catch(() => null);
  const raw = ref?.path ? await readPicture(ref.path).catch(() => null) : null;
  const bytes = raw instanceof Uint8Array ? raw : raw instanceof ArrayBuffer ? new Uint8Array(raw) : null;
  if (!ref || !bytes?.byteLength || !doc || run !== opened) return '';
  const src = await screenImage(ref.path, bytes, PICTURE_BOX), holder = await doc.createElement('div');
  try {
    await holder.setInnerHTML(`<img alt="" src="${src}">`);
    const img = await holder.querySelector('img');
    if (!img || run !== opened) { await release(img); return ''; }
    // The chat's copy is an img with the attribute: so is this one, for the stage's rules are written for that.
    await img.setAttribute('x-vn-cg', id);
    await layer.appendChild(img); await release(img);
  } finally { await release(holder); }
  clones.add(`x-vn-cg:${id}`);
  return id;
}

/**
 * The last CG this reply showed (and its scene), and how it stands: none, coming in,
 * folded at the top, shown again, full screen.
 */
let lastCg = '', lastCgAt = -1, cgView: 'none' | 'open' | 'fold' | 'show' | 'full' = 'none', cgThumb: DOMRect | null = null, cgFill = false;
/** 전체화면 (the bottom row's): the line's box and the buttons hidden, the arrows left (look.ts, StageState.bare). */
let bare = false;
/**
 * The folded picture takes a tap (it opens big) only up at the right: at 4 it is big in the middle already, and the
 * line's box lies over its foot, so a tap there is the story's.
 */
/** The picture stands where it stays: folded, or coming in at 4 (look.ts flies it in there). */
const inPlace = (): boolean => cgView === 'fold' || (cgView === 'open' && viewerPrefs().cgSize === 4);
const onThumb = (p: HostPoint): boolean => cgView === 'fold' && !!cgThumb && viewerPrefs().cgSize !== 4 && inside(p, cgThumb) && !(viewerPrefs().nvl && underBox(p));
async function measureCgThumb(): Promise<void> {
  cgThumb = null;
  if (!cgLayer || !lastCg || !inPlace()) return;
  const id = lastCg, node = await cgLayer.querySelector(`img[x-vn-cg="${id}"]`);
  if (!node) return;
  const box = await node.getBoundingClientRect();
  await release(node);
  // Only the folded picture is the thumb: a key back to its scene meanwhile (it came up big)
  // made this the big one, and the thumb would never take a tap again.
  if (inPlace() && lastCg === id) cgThumb = box; else return;
  // Its + stands inside it, at its bottom-left corner: put there from this rectangle, then read where it is.
  await restyle();
  await remeasure('zoom');
  await remeasure('bigview');
}
/**
 * The cast of the picture shown big, by its file name (`.c<id-id>`, as 크게보기 reads it) and the roster: read once a
 * picture, its chips (c1·하쿠키 …) up once the names are in. None while it is folded or not saved.
 */
const castNames = new Map<string, string[]>(), castReading = new Set<string>();
function shownCast(): string[] | undefined {
  const cg = cgView === 'show' || cgView === 'open' ? scenes[lastCgAt]?.cg : undefined;
  if (cg?.kind !== 'baked' || !lastCg || lastCg === PENDING) return undefined;
  const asset = cg.asset, known = castNames.get(asset);
  if (known || castReading.has(asset)) return known;
  const ids = castFromShotAssetName(asset).slice(0, CAST_CHIPS);
  if (!ids.length) { castNames.set(asset, []); return []; }
  castReading.add(asset);
  void resolveCastNames(ids).catch(() => ({} as Record<string, string>)).then(async names => {
    castNames.set(asset, ids.map(id => names[id] ?? ''));
    castReading.delete(asset);
    // Still that picture, big: its chips come up, and are read for the taps.
    const now = cgView === 'show' || cgView === 'open' ? scenes[lastCgAt]?.cg : undefined;
    if (open && now?.kind === 'baked' && now.asset === asset) { await restyle(); await measureCgControls(); }
  }).catch(error => dbg('viewer.cast', { message: String(error) }, 'warn'));
  return undefined;
}
/** A cast chip: that person's tags (캐릭터 태그 수정), as 크게보기's chip opens them; a name unknown, the picture's own (🔮). */
async function castChip(index: number): Promise<void> {
  const cg = scenes[lastCgAt]?.cg;
  if (cg?.kind !== 'baked') return;
  const name = castNames.get(cg.asset)?.[index] ?? '', run = Reflect.get(globalThis, '__OMNI_SHOT_ACTION__');
  if (!name) { await shotAction('base'); return; }
  if (typeof run !== 'function') { sayShot('Omni가 아직 준비되지 않았어요.', 2600); return; }
  let done: unknown;
  try { done = await run('char', cg.card, { index, name }); } catch (error) { done = String((error as Error)?.message || error); }
  if (done !== true) sayShot(shotFailed(done, '캐릭터 태그 수정을 열지 못했습니다.'), 4500);
}
/**
 * 🎲 리롤 and 🔮 샷 태그 수정 on the picture on show, as 크게보기 has them. Not while the reply
 * streams (its pictures are still being baked into it) nor on a picture not saved yet. A
 * picture drawn again is taken from the chat again once the chat shows it.
 */
const shotLocked = (): boolean => streaming || scenes[lastCgAt]?.cg?.kind !== 'baked' || typeof Reflect.get(globalThis, '__OMNI_SHOT_ACTION__') !== 'function';
let shotWatch: ReturnType<typeof setInterval> | undefined;
/**
 * What 🎲 or 🔮 says over the picture (태그's buttons and 전체 생성 under the top bar): the redraw under way, or why
 * nothing happened. Omni's own toasts are in its window, under the viewer: a tap that failed there looked like a dead button.
 */
let shotNote = '', shotNoteTimer: ReturnType<typeof setTimeout> | undefined, rolling = false;
function sayShot(note: string, ms = 0): void {
  clearTimeout(shotNoteTimer); shotNote = note;
  if (ms) shotNoteTimer = setTimeout(() => { shotNote = ''; if (open) void restyle().catch(() => {}); }, ms);
  if (open) void restyle().catch(() => {});
}
const shotFailed = (done: unknown, fallback: string): string => typeof done === 'string' && done.trim() ? done.trim().slice(0, 120) : fallback;
async function shotAction(act: 'reroll' | 'base'): Promise<void> {
  const cg = scenes[lastCgAt]?.cg, run = Reflect.get(globalThis, '__OMNI_SHOT_ACTION__');
  if (rolling) return;
  if (shotLocked() || cg?.kind !== 'baked' || typeof run !== 'function') {
    sayShot(streaming ? '답장을 다 받은 뒤에 할 수 있어요.' : cg?.kind !== 'baked' ? '아직 저장되지 않은 삽화예요.' : 'Omni가 아직 준비되지 않았어요.', 2600);
    return;
  }
  if (act === 'reroll') {
    // One at a time: a second 🎲 while the first draws would pay for two pictures.
    rolling = true; sayShot('🎲 리롤 중… 다 그리면 바뀝니다');
    await waitOn(async () => {
      try {
        const done = await run('reroll', cg.card);
        if (done !== true) { sayShot(shotFailed(done, '리롤하지 못했습니다.'), 4500); return; }
        sayShot('');
        await pictureAgain(cg.asset, 8);
      } catch (error) { sayShot(shotFailed(String((error as Error)?.message || error), '리롤하지 못했습니다.'), 4500); }
      finally { rolling = false; }
    });
    return;
  }
  let done: unknown;
  try { done = await run('base', cg.card); } catch (error) { done = String((error as Error)?.message || error); }
  if (done !== true) { sayShot(shotFailed(done, '샷 태그 수정을 열지 못했습니다.'), 4500); return; }
  // The editor is Omni's window over everything: once it closes, the picture (drawn again or not) is read again.
  clearInterval(shotWatch);
  shotWatch = setInterval(() => {
    const up = Reflect.get(globalThis, '__OMNI_SHOT_TAGS_OPEN__');
    if (open && typeof up === 'function' && up() === true) return;
    clearInterval(shotWatch); shotWatch = undefined;
    if (open) void pictureAgain(cg.asset, 3).catch(error => dbg('viewer.shot', { message: String(error) }, 'warn'));
  }, 500);
}
/**
 * The reply read again until its picture is another one (`tries` reads, the chat given a moment between), then on
 * show once the chat shows it. A redraw stays where the picture was: it joins the picture's run (see replyImages).
 */
async function pictureAgain(was: string, tries: number): Promise<void> {
  // A reader gone to another reply meanwhile finds the new picture there when they come back: this one is not reread.
  const cgAt = lastCgAt, reply = messageIndex;
  let now = '';
  for (let i = 0; i < tries && open && !streaming && messageIndex === reply; i++) {
    if (i) await new Promise(resolve => setTimeout(resolve, 800));
    await load(messageIndex, true, 'fresh');
    const cg = scenes[cgAt]?.cg;
    now = cg?.kind === 'baked' ? cg.asset : '';
    if (now && now !== was) break;
  }
  if (!open || !now || now === was || messageIndex !== reply) return;
  const drawn = doc ? await doc.querySelector(`.risu-chat[data-chat-index="${reply}"]`) : null;
  await release(drawn);
  for (let i = 0; i < 20 && open && doc && drawn; i++) {
    const img = await doc.querySelector(`${LIST} [data-inray-asset="${now}"] img`);
    if (img) { await release(img); break; }
    await new Promise(resolve => setTimeout(resolve, 400));
  }
  if (open && messageIndex === reply) await render(true);
}
/** The reply's illustration before or after the one on show; -1 when there is none that way. */
function cgNeighbour(dir: 1 | -1): number {
  for (let i = lastCgAt + dir; i >= 0 && i < scenes.length; i += dir) if (scenes[i]!.kind === 'cg') return i;
  return -1;
}
/** ◀ ▶ under a full-screen CG: the reply's other illustrations, full screen too. Where the reading is stays. */
async function cgStep(dir: 1 | -1): Promise<void> {
  for (let i = lastCgAt + dir; i >= 0 && i < scenes.length; i += dir) {
    if (scenes[i]!.kind !== 'cg') continue;
    const id = await cloneImage(scenes[i]!, cgLayer, 'x-vn-cg');
    if (!id) continue;
    lastCg = id; lastCgAt = i; cgThumb = null; cgView = 'full';
    await restyle();
    return;
  }
}
/**
 * 전체화면 is Omni's own 크게보기 (⚛️ 🔃 🎲 🔮 🆙) for a baked illustration, as the
 * chat's ⛶ opens it: the viewer steps down under it, takes no taps, and comes back
 * when it closes. false when it cannot open (no such card, Omni not loaded): the
 * viewer's own full screen then.
 */
let away = false, awayTimer: ReturnType<typeof setInterval> | undefined;
/**
 * Where full screen goes back to: the picture's own scene, big (it was opened there, the line before it under the
 * hidden box), else the picture shown again over the line read, which folds.
 */
let fullFrom: 'open' | 'show' = 'show';
async function inspectCg(): Promise<boolean> {
  const scene = scenes[lastCgAt], shot = Reflect.get(globalThis, '__OMNI_INSPECT_SHOT__');
  if (scene?.cg?.kind !== 'baked' || typeof shot !== 'function') return false;
  let shown = false;
  try { shown = await shot(scene.cg.card, scene.cg.asset) === true; } catch (error) { dbg('viewer.inspect', { message: String(error) }, 'warn'); }
  if (!shown || !open) return false;
  away = true;
  await syncFold();
  await restyle();
  const since = Date.now();
  let seen = false;
  clearInterval(awayTimer);
  // Only a JS flag is read: watching costs Risu nothing.
  awayTimer = setInterval(() => {
    const showing = Reflect.get(globalThis, '__OMNI_INSPECT_OPEN__');
    if (typeof showing === 'function' && showing() === true) { seen = true; return; }
    // Never seen open (a slow phone, or it did not open): after a good while the viewer comes back, and closes
    // it first should it be there, unseen — left open under the viewer it held every chat button and the floating viewer.
    if (seen || Date.now() - since > 20_000) { if (!seen) closeInspect(); void comeBack().catch(error => dbg('viewer.inspect', { message: String(error) }, 'warn')); }
  }, 300);
  return true;
}
/** Omni's 크게보기 closed from here (when the viewer closes, or never saw it open). */
function closeInspect(): void {
  const close = Reflect.get(globalThis, '__OMNI_INSPECT_CLOSE__');
  if (typeof close === 'function') void Promise.resolve(close()).catch(() => {});
}
async function comeBack(): Promise<void> {
  clearInterval(awayTimer); awayTimer = undefined;
  if (!away) return;
  away = false;
  if (!open) return;
  await syncFold();
  cgView = lastCg ? fullFrom : 'none';
  await restyle();
  await measureCgControls();
}

const state = (cast: CastEntry[], extra: Partial<StageState> = {}): StageState => ({
  textFont: viewerPrefs().textFont, fontName: viewerPrefs().fontName,
  nvlOpacity: viewerPrefs().nvlOpacity, nvlBlur: viewerPrefs().nvlBlur,
  nvl: viewerPrefs().nvl, nvlNames: viewerPrefs().nvlNames, showCast: viewerPrefs().showCast,
  selectedName: pickedPlate && page ? page.plates.indexOf(pickedPlate) + 1 : 0,
  cgView: cgView === 'none' ? undefined : cgView, cgSize: viewerPrefs().cgSize, bare, cast, narration: false, bg, bgPrev, cg: cgView === 'none' ? '' : lastCg, revealed: revealedAt === at,
  zoomAt: cgView === 'fold' && cgThumb ? { left: cgThumb.left - rect.left, top: cgThumb.top + cgThumb.height - rect.top } : undefined,
  bigAt: inPlace() && cgThumb ? { left: cgThumb.left + cgThumb.width - rect.left, top: cgThumb.top - rect.top } : undefined, chips: shownCast(),
  rate: ttsData().settings.rate, rates: ratesOpen, tags: tagsOpen, counts: tagsOpen && countsOpen ? countRange || '…' : undefined, pink: pinkCount() > 0, pinkBusy: pinkRun, back: viewerPrefs().backTile ? { x: viewerPrefs().backX, y: viewerPrefs().backY } : undefined,
  log: logOpen, logSel: logOpen ? logSel : -1, bgNote: bgNote(), textScale: TEXT_SCALE[viewerPrefs().textSize], bgBlur: viewerPrefs().bgBlur, motion: { breathe: viewerPrefs().breathe, bounce: viewerPrefs().bounce }, strip: stripOpen, msgs: msgsOpen, sound: soundOpen, sfxNote: sfxNote ? { text: sfxNote, on: sfxNoteOn } : undefined, auto: viewerPrefs().auto, voice: viewerPrefs().voice, narrVoice: ttsData().settings.narration !== false,
  bgm: omniSound.player.bgmPlaying, sfx: effectsOn(), cgFill, cgPending: lastCg === PENDING, endCg: cgView === 'open' && scenes[at]?.kind === 'cg' && atEnd(), cgNav: cgView === 'full' ? { prev: cgNeighbour(-1) >= 0, next: cgNeighbour(1) >= 0 } : undefined,
  busy: busy > 0, msgsLoading, cgLocked: shotLocked(), cgRolling: rolling, cgNote: shotNote, voiceWait: voiceWaiting, boxHeight: boxFit,
  count: scenes.length ? `${at + 1} / ${scenes.length}${streaming ? ' · 받는 중' : ''}` : '', ...extra });

/**
 * Fills the strip, newest first: the chat's own images cloned (no pixels sent), a label
 * where the chat draws none. Every tile is looked up and copied at once, then put in
 * order, sent together: one item after another was six trips each.
 */
async function buildStrip(): Promise<void> {
  const d = doc, strip = stripEl;
  if (!d || !strip || !context) return;
  const items: StripItem[] = [];
  // This reply's illustrations only.
  for (const img of replyImages(source)) {
    if (img.cg.kind === 'baked' && items.length < STRIP_MAX) items.push({ key: key(`${messageIndex}|${img.cg.asset}`), message: messageIndex, asset: img.cg.asset });
  }
  const order = charIndexes();
  const [, ...found] = await Promise.all([strip.setInnerHTML(items.length ? '' : '<p style="font-size:12px;opacity:.7;margin:4px">이 답장에는 삽화가 없습니다.</p>'),
    ...items.map(item => d.querySelector(`.risu-chat[data-chat-index="${item.message}"] [data-inray-asset="${item.asset}"] img`))]);
  const nodes = await Promise.all(items.map(async (item, i) => {
    const img = found[i] as SafeElement | null;
    if (img) { try { return await img.cloneNode(true); } finally { await release(img); } }
    const label = await d.createElement('div');
    await label.setInnerHTML(`답장 ${order.indexOf(item.message) + 1} · 삽화`);
    return label;
  }));
  await Promise.all(nodes.flatMap((node, i) => [node.setAttribute('x-vn-thumb', items[i]!.key), strip.appendChild(node)]));
  for (const node of nodes) await release(node);
  stripItems = items;
}
/** The tile under a tap, read at the tap: the strip scrolls, and a tile scrolled out of it lies over nothing. */
async function thumbUnder(p: HostPoint): Promise<StripItem | undefined> {
  if (!stripEl || !inside(p, await stripEl.getBoundingClientRect())) return undefined;
  let under: StripItem | undefined;
  for (const node of await unwrap(await stripEl.querySelectorAll('[x-vn-thumb]'))) {
    if (!under && inside(p, await node.getBoundingClientRect())) {
      const id = await node.getAttribute('x-vn-thumb');
      under = stripItems.find(it => it.key === id);
    }
    await release(node);
  }
  return under;
}
async function jumpTo(item: StripItem): Promise<void> {
  stripOpen = false;
  await waitOn(async () => {
    await load(item.message);
    const index = scenes.findIndex(s => s.cg?.kind === 'baked' && s.cg.asset === item.asset);
    at = index >= 0 ? index : 0;
    await render();
  });
}
/**
 * Fills the message list: the reply on stage and one either side (every reply at once was
 * one write of hundreds of tiles, and a phone choked on it), each a tile with its number,
 * its story clock when it has one, and its first line; ▲ ▼ rows bring a few more at a
 * time. The reply on stage is in sight as it is: nothing is scrolled. A tap finds its tile
 * by a binary search, never by reading every tile.
 */
async function buildMsgs(): Promise<void> {
  if (!msgsEl || !context) return;
  const messages = context.messages, list = charIndexes(), here = Math.max(0, list.indexOf(messageIndex));
  const [from, to] = msgsSpan ??= [Math.max(0, here - MSGS_AROUND), Math.min(list.length, here + MSGS_AROUND + 1)];
  msgRows = [...(from > 0 ? [MORE_BEFORE] : []), ...list.slice(from, to), ...(to < list.length ? [MORE_AFTER] : [])];
  const more = (side: 'before' | 'after', n: number) => `<div data-vn-msg data-more="${side}">${side === 'before' ? '▲ 이전' : '▼ 다음'} 답장 ${n}개 더 보기</div>`;
  await msgsEl.setInnerHTML(msgRows.map(i => {
    if (i === MORE_BEFORE) return more('before', Math.min(MSGS_MORE, from));
    if (i === MORE_AFTER) return more('after', Math.min(MSGS_MORE, list.length - to));
    const raw = String(messages[i]?.data ?? ''), clock = storyClock(raw);
    return `<div data-vn-msg${i === messageIndex ? ' data-now' : ''}><b>#${i + 1}</b>${clock ? `<small>${esc(clock)}</small>` : ''}<span>${esc(replyGist(raw) || '…')}</span></div>`;
  }).join('') || '<p style="font-size:12px;opacity:.7;margin:4px">답장이 없습니다.</p>');
}
async function jumpFromMsgs(y: number): Promise<void> {
  if (!msgsEl || !msgRows.length) return;
  const found = await rowAt(msgsEl, '[data-vn-msg]', y), row = msgRows[found];
  if (found < 0 || row === undefined) return;
  if (row === MORE_BEFORE || row === MORE_AFTER) { await moreMsgs(row === MORE_BEFORE ? 'before' : 'after'); return; }
  msgsOpen = false; msgsRect = null;
  await waitOn(async () => { await load(row); await render(true); });
}
/** ▲ ▼ in 메시지: a few more replies that way; the row turns until they are in. */
async function moreMsgs(side: 'before' | 'after'): Promise<void> {
  if (!msgsSpan || msgsLoading) return;
  const total = charIndexes().length, [from, to] = msgsSpan;
  msgsLoading = side;
  await restyle();
  msgsSpan = side === 'before' ? [Math.max(0, from - MSGS_MORE), to] : [from, Math.min(total, to + MSGS_MORE)];
  try { await buildMsgs(); } finally { msgsLoading = ''; }
  await restyle();
  // Taller now: 최신 at its foot went down with it.
  await measureMsgs();
}
async function measureMsgs(): Promise<void> {
  // Its left edge on the frame's: where it slides to (최신 beside it is read only then).
  const list = await settled(() => msgsOpen ? msgsEl : null, box => box.left - rect.left);
  if (!list || !msgsOpen) return;
  msgsRect = list;
  await remeasure('newest');
}
let lastCast: CastEntry[] = [];

/**
 * One scene. The stage (one style text) is always brought up to date — a face may
 * have arrived — but the box and the voice only change when the scene does: a
 * streaming reply re-reads every second, and rewriting the box each time restarted
 * its letters over and over.
 *
 * A tap may come while a line is still being drawn (its people, its faces): it is
 * remembered for that drawing (`askReveal`), so the line comes in whole.
 */
let shownSig = '', shownEnd = false, drawing = -1, drawId = 0, askReveal = 0, revealedAt = -1;
const lineSig = (index: number): string => { const s = scenes[index]; return s ? `${s.id}|${s.text}` : ''; };
let page: NvlPage | undefined;

function lineBox(scene: ViewerScene, end: boolean, pace: number, advance = false) {
  const prefs = viewerPrefs();
  page = prefs.nvl ? nvlPage(scenes, at, rect, TEXT_SCALE[prefs.textSize], prefs.nvlNames, resolveName,
    !prefs.nvlPaged, prefs.nvlMotion, prefs.nvlPreview, page?.rows.at(-1)?.scene) : undefined;
  return boxHtml({ speaker: scene.kind === 'line' ? resolveName(scene.speaker) : '',
    costume: !page && scene.kind === 'line' ? costumeName(scene) : '', text: scene.text, narration: scene.kind !== 'line', end, pace, page, advance });
}

// A reading preference must not start the line's audio or AUTO clock over.
async function redrawText(): Promise<void> {
  selectPlate(null);
  const scene = scenes[at];
  if (!box || !scene || scene.kind === 'cg') {
    page = undefined;
    shownSig = '';
    await restyle();
    return;
  }
  boxFit = viewerPrefs().nvl ? 0 : fitBox(scene);
  revealUntil = 0;
  const { html } = lineBox(scene, atEnd(), 0);
  await Promise.all([box.setInnerHTML(html), restyle()]);
}

// The settings window and the viewer controls both write to the same device preferences.
async function onReadingChange(previous: ViewerPrefs): Promise<void> {
  if (!open || !box) return;
  const next = viewerPrefs();
  const castChanged = previous.showCast !== next.showCast;
  const previewChanged = next.nvl && !next.nvlPaged && next.nvlPreview &&
    (previous.nvlOpacity !== next.nvlOpacity || previous.nvlBlur !== next.nvlBlur);
  const layoutChanged = previous.nvl !== next.nvl || previous.textSize !== next.textSize ||
    previous.textFont !== next.textFont || previous.fontName !== next.fontName ||
    (next.nvl && (previous.nvlNames !== next.nvlNames || previous.nvlPaged !== next.nvlPaged || previous.nvlPreview !== next.nvlPreview || previous.nvlMotion !== next.nvlMotion));
  if (castChanged && !next.showCast) lastCast = [];
  if (layoutChanged) {
    await redrawText();
    if (previous.nvl && !next.nvl && box) {
      boxRect = await box.getBoundingClientRect();
      boxFit = fitBox(scenes[at]);
      await restyle();
    }
  }
  if (castChanged && next.showCast) await restage(epoch);
  else if ((castChanged || previewChanged) && !layoutChanged) await restyle();
}

// A streamed reply may gain another preview while AUTO is off. Keep the current
// text node, animation, scroll position and voice intact on these updates.
async function updatePreview(): Promise<void> {
  const shown = page;
  if (!shown?.preview || !box) return;
  const future = upcoming(scenes, at);
  if (future.length === shown.future.length && future.every((s, i) =>
    s.text === shown.future[i]?.text && s.kind === shown.future[i]?.kind && s.speaker === shown.future[i]?.speaker)) return;
  const slot = await box.querySelector('[data-nvl-future]');
  if (!slot) return;
  try {
    if (page !== shown) return;
    await slot.setInnerHTML(nextLinesHtml({ ...shown, future }));
    shown.future = future;
  } finally { await release(slot); }
}

async function render(force = false): Promise<void> {
  if (!open || !dyn || !box) return;
  const mine = ++epoch, scene = scenes[at];
  if (pickedPlate && page) pickedPlate = null;
  else if (pickedPlate && pickedPlate !== scene) selectPlate(null);
  // AUTO's step to come, if one was: the same line drawn again keeps it (below).
  const autoWas = autoDue;
  clearTimeout(autoTimer); autoDue = 0;
  if (!scene) {
    page = undefined;
    // The stage as it was, its spinner gone.
    boxFit = 0;
    await Promise.all([box.setInnerHTML(boxHtml({ speaker: '', text: streaming ? '…' : '이 답장에는 읽을 문장이 없습니다.', narration: true }).html), writeStage(state(lastCast)), showClock(clockAt(undefined))]);
    return;
  }
  noteMark();
  // The line's place (a mark before it moves the stage). A background finished since, or the
  // place moved: it goes up after the line, never in its way, and until it is up the old one
  // stays: a bare stage would flash.
  place = sceneWants(scene) || place;
  const later: Later = [];
  if (place && (!bg || bgFor !== place)) later.push(() => stagePlace());
  const clock = clockAt(scene);
  if (clock !== clockShown) later.push(() => showClock(clock));
  if (scene.kind === 'cg') {
    // The illustration is a photo over the dimmed stage; the stage itself stays the place.
    const cg = await cgFor(scene);
    if (mine !== epoch) return;
    // A picture the chat does not show is passed over the way the reader was going. Always passed
    // forward, ◀ from the scene after it landed on it and was sent straight back: it never got past.
    if (!cg) { queueStep(stepDir); return; }
    // Shown once; past it, it waits folded at the top, a tap away.
    // The same picture drawn again (a streaming reply's look each second) stays as the reader left it and keeps its
    // time: AUTO's step started over on every look, so a picture never got past while a reply streamed.
    const sig = `${lineSig(at)}|${cg}`, again = !force && sig === cgSig && cgView !== 'none';
    lastCg = cg; lastCgAt = at; revealedAt = -1;
    if (!again) { cgSig = sig; cgDue = Date.now() + CG_AUTO_MS; cgView = 'open'; }
    const end = atEnd(), endCue = end && !(shownSig === '' && shownEnd);
    if (endCue) { shownSig = ''; shownEnd = true; boxFit = 0; }
    if (end) { elementsAfter(); await elementsReady; }
    // The reply ends on this picture: the cue to write the next message comes with it. Its calls go out together.
    await Promise.all([elementsAtEnd(end), writeStage(state(lastCast, { cg, cgView: cgView === 'none' ? undefined : cgView })), endCue ? box.setInnerHTML(boxHtml({ speaker: '', text: '', narration: true, end: true }).html) : null]);
    void measureCgControls().catch(error => dbg('viewer.cg', { message: String(error) }, 'warn'));
    // Coming in at 4 it is where it stays: its corner (크게보기) read once it has flown in (vn-photo, .5s).
    if (inPlace() && !again) { cgThumb = null; setTimeout(() => void measureCgThumb().catch(() => {}), 600); }
    playCues(scene, cameTo(scene));
    elementsAfter();
    behind(mine, later);
    // A look that came meanwhile arms it itself: this one's step would find the epoch moved on and be lost.
    if (viewerPrefs().auto && cgDue > 0 && mine === epoch) armAuto(mine, Math.max(0, cgDue - Date.now()));
    return;
  }
  cgSig = ''; cgDue = 0;
  if (pendingSteps) return;
  const draw = ++drawId;
  drawing = at;
  try {
    // A folded CG stays at the top while the reply goes on: the reply's last CG before
    // this scene, also when a jump went straight past it. Back before it, it goes.
    if (cgView === 'open') cgView = 'fold';
    let passedAt = -1;
    for (let i = at - 1; i >= 0; i--) if (scenes[i]!.kind === 'cg') { passedAt = i; break; }
    const passedId = passedAt >= 0 ? await cgFor(scenes[passedAt]!, false) : '';
    // A picture read from its file comes after the line, never holding it up (restage folds it in).
    if (passedAt >= 0 && !passedId) { const scene = scenes[passedAt]!; later.push(() => cgFor(scene)); }
    if (passedId !== lastCg) { lastCg = passedId; cgThumb = null; }
    lastCgAt = passedId ? passedAt : -1;
    if (!lastCg) cgView = 'none'; else if (cgView === 'none') cgView = 'fold';
    const cast = castNow(at, later);
    if (mine !== epoch || pendingSteps) return;
    // The line itself, not which message holds it: a streaming reply becomes its saved self mid-scene.
    const sig = lineSig(at), end = atEnd(), same = !force && sig === shownSig && end === shownEnd;
    lastCast = cast;
    // Only the end cue is new (the reply finished streaming): the letters already shown stay shown.
    if (!same) revealedAt = askReveal === draw || (sig === shownSig && !force) ? at : -1;
    if (end) { elementsAfter(); await elementsReady; }
    // A long line's box grows with it in the same style text (look.ts): never a call of its own.
    if (!same) boxFit = viewerPrefs().nvl ? 0 : fitBox(scene);
    const stage = state(cast, { narration: unlit(scene) });
    // The folded picture's rect, also when the same line comes back (from its picture, a key back and on).
    if (cgView === 'fold' && !cgThumb) setTimeout(() => void measureCgThumb().catch(() => {}), 450);
    if (same) {
      // The same line drawn again (a streaming reply's look each second, its save at the end): AUTO's step keeps its
      // time. It was cleared on every look and never set again, so AUTO stopped while a reply streamed in.
      if (viewerPrefs().auto && autoWas > 0) armAuto(mine, Math.max(0, autoWas - Date.now()));
      // Back on it from a picture (the box kept it meanwhile): its effects sound again.
      if (cameTo(scene)) playCues(scene, true);
      await Promise.all([elementsAtEnd(end), writeStage(stage), updatePreview()]);
      elementsAfter();
      behind(mine, later);
      return;
    }
    const shownWas = shownSig;
    shownSig = sig; shownEnd = end;
    const { html, revealMs, readMs } = lineBox(scene, end, SPEED_PACE[viewerPrefs().speed], sig !== shownWas && revealedAt !== at);
    revealUntil = revealedAt === at ? 0 : Date.now() + revealMs;
    // The line and its stage go out first, together (the bridge keeps their order): all else follows them.
    const out = Promise.all([elementsAtEnd(end), box.setInnerHTML(html), writeStage(stage)]);
    // The voice and the music start as it goes: whatever they ask of Risu queues behind it. The same line again with
    // only the end cue new (the reply saved at its end) keeps the voice it has: asked again under the saved reply's
    // message id, it started over from the top.
    // 효과음 먼저: the line's effects are set off, and its voice waits for them. An effect that comes late to a line
    // already being spoken (its word was looked up for too long, or the reply was still being written) gives way.
    const speaks = sig !== shownWas || force, turn = speaks ? ++voiceTurn : voiceTurn;
    const effects = playCues(scene, cameTo(scene), () => voiceSaid === turn);
    if (speaks) voice(scene, effects, turn);
    await out;
    // A tap that came while the box went out: the line is complete now too.
    if (askReveal === draw && revealedAt !== at) await reveal();
    if (viewerPrefs().auto) armAuto(mine, readMs + 900 + scene.text.length * 30);
    elementsAfter();
    behind(mine, later);
    sendAhead(mine);
  } finally { if (drawId === draw) drawing = -1; }
}
/**
 * The box's height for the line in it (fit.ts), written with the stage: 0 while the line fits the box
 * as it is. Its top, where the name sits, is known from it, never read back.
 */
let boxFit = 0;
function boxGeometry(): BoxGeometry | null {
  if (!boxRect || !rect.height) return null;
  // The box spans the frame less 12px a side, or (a wide screen) sits centered and narrower.
  const wide = boxRect.width < rect.width - 30, size = 16.5 * (TEXT_SCALE[viewerPrefs().textSize] ?? 1);
  // A finger's screen gives the box's bottom more room (the buttons under the line); the plugin's frame is on the same device.
  const touch = typeof matchMedia === 'function' && matchMedia('(hover:none),(pointer:coarse)').matches;
  return { frameHeight: rect.height, boxWidth: boxRect.width, across: 18 * 2 + 2, down: 22 + (touch ? 58 : 46) + 2, size, lineHeight: size * 1.78, least: boxLeast(rect.height, wide) };
}
function fitBox(scene: ViewerScene | undefined): number {
  const g = boxGeometry();
  if (!g || !scene || scene.kind === 'cg') return 0;
  const height = fitBoxHeight(scene.kind === 'line' ? `“${scene.text}”` : scene.text, g);
  return height > g.least + 1 ? height : 0;
}
/** The box as it stands now: its measured sides, its top from its height. */
/** The point is on the line's box as it now stands (shown: not in 전체화면). */
function underBox(p: HostPoint): boolean { const now = boxNow(); return !bare && !!now && inside(p, now); }
function boxNow(): { left: number; top: number; width: number; height: number } | null {
  if (page && viewerPrefs().nvl && scenes[at]?.kind !== 'cg') return {
    left: rect.left + (rect.width - page.width) / 2, top: rect.top + (page.centered ? 80 : 64),
    width: page.width, height: rect.height - (page.centered ? 160 : 152),
  };
  if (!boxRect) return null;
  const height = boxFit || (boxGeometry()?.least ?? boxRect.height);
  return { left: boxRect.left, width: boxRect.width, height, top: rect.top + rect.height - 12 - height };
}
/** A tap while the line still fades in shows it at once (a double tap skips no line); the next tap moves on. */
async function reveal(): Promise<void> {
  if (!dyn) return;
  revealedAt = at; revealUntil = 0;
  await writeStage(state(lastCast, { narration: unlit(scenes[at]) }));
}
/**
 * 자동's step, due in `ms` (autoDue: when; 0, none pending): kept by name and time, so the same line drawn again (a
 * streaming reply's look) carries it over instead of losing it.
 */
let autoDue = 0;
/** The picture on stage and when AUTO leaves it (0: its step is taken): it outlives the timer each look clears. */
const CG_AUTO_MS = 2600;
let cgSig = '', cgDue = 0;
/** AUTO has no step to come on what is on stage: it goes on to a line that arrives. */
const autoSpent = (): boolean => autoDue === 0 && cgDue === 0;
function armAuto(mine: number, ms: number): void {
  clearTimeout(autoTimer);
  autoDue = Date.now() + ms;
  autoTimer = setTimeout(() => { autoDue = 0; void autoNext(mine); }, ms);
}
/** 자동: wait for the voice to end (when it speaks), then move on. */
async function autoNext(mine: number): Promise<void> {
  if (mine !== epoch || !viewerPrefs().auto) return;
  if ((['playing', 'loading'].includes(String(omniTts.player.status)) && voiceKey) || voiceHeld) { armAuto(mine, 500); return; }
  cgDue = 0;
  await go(1);
}
/**
 * Taps and swipes only count steps; one loop draws where they lead. Rapid taps
 * no longer each draw a scene in turn (a backlog of bridge calls): the scene at
 * the end of them is drawn once, a jump.
 */
let pendingSteps = 0, stepping = false, burstTimer: ReturnType<typeof setTimeout> | undefined;
/** Which way the reading last went (a picture that cannot show is passed over that way). */
let stepDir: 1 | -1 = 1;
/** `burst`: 광클. Those taps are gathered and drawn once they pause, so a burst is one jump. */
function queueStep(delta: number, burst = false): void {
  // What can wait (a voice written to the cache, a picture put on the bot, a store saved) waits for the hands to rest.
  touched();
  pendingSteps += delta;
  if (stepping) return;
  clearTimeout(burstTimer);
  const run = () => void runSteps().catch(error => dbg('viewer.step', { message: String(error) }, 'warn'));
  if (burst) burstTimer = setTimeout(run, 140); else run();
}
async function runSteps(): Promise<void> {
  stepping = true;
  try { while (pendingSteps) { const delta = pendingSteps; pendingSteps = 0; await go(delta); } }
  finally { stepping = false; }
}
/** Past either end of a reply the next or previous reply goes on; the newest reply's end stays. */
async function go(delta: number): Promise<void> {
  stepDir = delta < 0 ? -1 : 1;
  // A step moves the reading: a photo shown big over the line folds away, or the line it moved to stays under it.
  const folded = cgView === 'show' || cgView === 'full';
  if (folded) { cgView = 'fold'; cgThumb = null; }
  const next = at + delta;
  if (next >= 0 && next < scenes.length) { at = next; await render(); return; }
  // A long swipe stops at the reply's edge first; the next one crosses into the other reply.
  if (Math.abs(delta) > 1 && at !== (delta > 0 ? scenes.length - 1 : 0)) { at = delta > 0 ? scenes.length - 1 : 0; await render(); return; }
  // The story so far ends on its picture (or it is the last scene in yet): going on folds it, and the stage
  // and the end cue come back. It stood there for good, every tap a step to nowhere.
  const endsOnIt = delta > 0 && cgView === 'open' && scenes[at]?.kind === 'cg' && (streaming || !charIndexes().some(i => i > messageIndex));
  if (endsOnIt) { cgView = 'fold'; cgThumb = null; }
  else if (!streaming && await stepReply(delta > 0 ? 1 : -1)) { await render(); return; }
  // Nowhere to step: only the fold shows.
  if (endsOnIt || folded) { await restyle(); setTimeout(() => void measureCgThumb().catch(() => {}), 450); }
}

/**
 * 배속: the voice's speed, from TTS 설정's list, as the floating TTS viewer's 1× picks it (the player takes it at once,
 * the voice made already too). The list is drawn when it opens and its speeds read then: a tap on one costs no call.
 */
let ratesOpen = false, rateRows: Array<{ rate: number; r: DOMRect }> = [];
async function toggleRates(): Promise<void> {
  ratesOpen = !ratesOpen; rateRows = [];
  if (ratesOpen) { tagsOpen = false; stripOpen = false; msgsOpen = false; logOpen = false; }
  if (!ratesOpen || !ratesEl) { ratesOpen = false; await restyle(); return; }
  const { rate, rates } = ttsData().settings;
  // Not data-vn-act: every button by that is read in FRAME's order (measure), and these come and go.
  await ratesEl.setInnerHTML(rates.map(r => `<button type="button" data-vn-rate${r === rate ? ' data-on' : ''}>${r}×</button>`).join(''));
  await restyle();
  const found: typeof rateRows = [], rows = await unwrap(await ratesEl.querySelectorAll('button'));
  for (let i = 0; i < rows.length; i++) { try { if (rates[i] !== undefined) found.push({ rate: rates[i]!, r: await rows[i]!.getBoundingClientRect() }); } finally { await release(rows[i]); } }
  if (ratesOpen) rateRows = found;
}
async function pickRate(rate: number): Promise<void> {
  ratesOpen = false; rateRows = [];
  await updateTtsSettings({ rate });
  await restyle();
}
/**
 * 소리 (VOICE): Voice, 나레이션, BGM and 효과음, each its switch (the bottom row's, VOICE's old one) and its level (the
 * settings window's). It slides in under the top bar; its controls are read once it is in, and a tap or press is
 * found among them by where it is. A level is set where a bar is pressed and where the finger lets go, its fill
 * following the finger between (one listener for the moves, only while a bar is held).
 */
let soundOpen = false, soundEl: SafeElement | null = null, soundRows: Array<{ key: SoundControl; r: DOMRect }> = [], soundRect: DOMRect | null = null;
let soundIn: Promise<void> = Promise.resolve(), soundShown = '', soundDrop: { x: number; y: number; until: number } | null = null;
let barHeld: { key: SoundLevel; r: DOMRect; fill: SafeElement | null; figure: SafeElement | null; level: number; from: { x: number; y: number } } | null = null, barMoveId: Promise<string> | null = null;
function soundSwitches(): SoundSwitches {
  const ready = soundReady(), t = ttsData().settings;
  return { ready, voice: viewerPrefs().voice, narr: t.narration !== false, bgm: ready && omniSound.player.bgmPlaying, sfx: effectsOn(), sfxtext: viewerPrefs().sfxText };
}
function soundLevels(): SoundLevels {
  const t = ttsData().settings, s = soundReady() ? soundData().settings : null;
  return { voice: t.volume, narr: ttsVolumeOf(t, 'narration'), bgm: s?.bgmVolume ?? 0, duck: s?.duck ?? 0, sfx: s?.sfxVolume ?? 0 };
}
/** Drawn again only when what it shows changed (a switch, a level moved here or in the settings window, music started). */
async function syncSound(): Promise<void> {
  if (!soundOpen || !soundEl || barHeld) return;
  const switches = soundSwitches(), levels = soundLevels(), next = JSON.stringify([switches, levels]);
  if (next === soundShown) return;
  soundShown = next;
  await soundEl.setInnerHTML(soundPanelHtml(switches, levels));
}
async function toggleSound(): Promise<void> {
  soundOpen = !soundOpen; soundRows = []; soundRect = null; soundShown = '';
  if (soundOpen) { msgsOpen = false; msgsRect = null; stripOpen = false; logOpen = false; ratesOpen = false; rateRows = []; tagsOpen = false; countsOpen = false; }
  await Promise.all([restyle(), soundOpen ? syncSound() : null]);
  // Read once it has slid in (settled): a tap meanwhile waits for it.
  if (soundOpen) soundIn = measureSound().catch(() => {});
}
function closeSound(): void {
  soundOpen = false; soundRows = []; soundRect = null;
  void restyle().catch(() => {});
}
async function measureSound(): Promise<void> {
  // Its right edge on the frame's: where it slides to.
  const panel = await settled(() => soundOpen ? soundEl : null, box => box.left + box.width - (rect.left + rect.width));
  if (!panel || !soundEl) return;
  const found = await measureIn(soundEl, '[data-vn-snd]', SOUND_CONTROLS);
  if (soundOpen) { soundRect = panel; soundRows = found; }
}
/**
 * A panel's rectangle once it stands where it slides to (`off`: how far it still is from there, px). A timer is no
 * way to know: read on its way (a busy phone starts the slide late), every control in it was off by the rest of the
 * slide, and a tap on one missed it. Null when it went away meanwhile; where it last stood if it never got there
 * (the frame moved meanwhile, say): read as it is, rather than not at all.
 */
async function settled(panel: () => SafeElement | null, off: (box: DOMRect) => number): Promise<DOMRect | null> {
  let box: DOMRect | null = null;
  for (let i = 0; i < 20; i++) {
    const node = panel();
    if (!node) return null;
    box = await node.getBoundingClientRect();
    if (Math.abs(off(box)) <= 1) return box;
    await new Promise(done => setTimeout(done, 60));
  }
  return panel() ? box : null;
}
async function measureIn<K extends string>(within: SafeElement, selector: string, names: readonly K[]): Promise<Array<{ key: K; r: DOMRect }>> {
  const found: Array<{ key: K; r: DOMRect }> = [], nodes = await unwrap(await within.querySelectorAll(selector));
  for (let i = 0; i < nodes.length; i++) {
    try { if (names[i]) found.push({ key: names[i]!, r: await nodes[i]!.getBoundingClientRect() }); } finally { await release(nodes[i]); }
  }
  return found;
}
const soundAt = (p: HostPoint) => soundRows.find(row => inside(p, row.r));
/** A tap on 소리: a switch flips (the panel stays open, drawn as it now stands); anywhere else on it, nothing. */
async function soundTap(p: HostPoint): Promise<void> {
  await soundIn;
  if (!soundOpen) return;
  if (!soundRect || !inside(p, soundRect)) { closeSound(); return; }
  const key = soundAt(p)?.key;
  if (key === 'voice-mute') await toggleVoice();
  else if (key === 'narr-mute') await toggleNarration();
  else if (key === 'bgm-mute' && soundReady()) await toggleBgm();
  else if (key === 'sfx-mute' && soundReady()) await toggleEffects();
  else if (key === 'sfxtext-mute') {
    await saveViewerPrefs({ sfxText: !viewerPrefs().sfxText });
    if (!viewerPrefs().sfxText && sfxNoteOn) sfxNoteOn = false;
    await restyle();
  }
}
async function setLevel(key: SoundLevel, dragged: number): Promise<void> {
  // A whole percent, as the settings window shows it (a drag stops at a fraction like 0.42731).
  const level = Math.round(dragged * 100) / 100;
  if (key === 'voice') await updateTtsSettings({ volume: level });
  else if (key === 'narr') await updateTtsSettings({ narrationVolume: level });
  else if (!soundReady()) return;
  else await updateSoundSettings(key === 'bgm' ? { bgmVolume: level } : key === 'duck' ? { duck: level } : { sfxVolume: level });
}
/** A press on a bar: the level is set there at once, and the bar follows the finger until it lets go. */
function soundDown(p: HostPoint): void {
  const row = soundAt(p);
  if (!row?.key.endsWith('-bar') || !doc || !soundEl) return;
  const key = row.key.slice(0, -4) as SoundLevel, level = levelAt(p.clientX, row.r), within = soundEl;
  if (key !== 'voice' && key !== 'narr' && !soundReady()) return;
  barHeld = { key, r: row.r, fill: null, figure: null, level, from: { x: p.clientX, y: p.clientY } };
  void (async () => {
    const [fill, figure] = await Promise.all([within.querySelector(`[data-vn-snd="${row.key}"] span`), within.querySelector(`[data-vn-srow="${key}"] em`)]);
    if (barHeld?.key !== key) { await release(fill); await release(figure); return; }
    barHeld.fill = fill; barHeld.figure = figure;
    await paintBar();
  })().catch(() => {});
  barMoveId = doc.addEventListener('pointermove', (e: HostPoint) => { if (barHeld && Number.isFinite(e?.clientX)) { barHeld.level = levelAt(e.clientX, barHeld.r); void paintBar().catch(() => {}); } });
  void setLevel(key, level).catch(error => dbg('viewer.level', { message: String(error) }, 'warn'));
}
async function paintBar(): Promise<void> {
  const held = barHeld;
  if (!held) return;
  await Promise.all([held.fill?.setStyleAttribute(levelWidth(held.level)), held.figure?.setTextContent(levelText(held.level))]);
}
/** The finger let go: the level where it is now, kept; the click a drag ends with is no tap (off the panel, or a switch). */
async function soundUp(p: HostPoint): Promise<void> {
  const held = barHeld;
  if (!held) return;
  barHeld = null;
  if (Number.isFinite(p?.clientX)) {
    held.level = levelAt(p.clientX, held.r);
    if (Math.hypot(p.clientX - held.from.x, p.clientY - held.from.y) > DRAG_SLOP) soundDrop = { x: p.clientX, y: p.clientY, until: Date.now() + 450 };
  }
  await dropBarMove();
  await release(held.fill); await release(held.figure);
  await setLevel(held.key, held.level);
  await syncSound();
}
async function dropBarMove(): Promise<void> {
  const id = barMoveId; barMoveId = null;
  if (id && doc) { const resolved = await id.catch(() => ''); if (resolved) await quiet(doc.removeEventListener('pointermove', resolved)); }
}
/**
 * 태그: its row slides out over its tab (the other panels make room); its buttons are read once it is out. A phone busy
 * when it was pressed starts the slide late: read still on its way (its first button short of the frame's edge), it is
 * read again a moment later.
 */
let tagsOpen = false;
async function toggleTags(): Promise<void> {
  tagsOpen = !tagsOpen;
  countsOpen = false;
  if (tagsOpen) { ratesOpen = false; rateRows = []; stripOpen = false; msgsOpen = false; logOpen = false; }
  await restyle();
  const settle = async (tries: number): Promise<void> => {
    if (!tagsOpen) return;
    await remeasureRow('[data-vn-tagbar] [data-vn-act]', TAG_ACTS);
    const first = controls.find(c => c.act === TAG_ACTS[0]);
    if (tagsOpen && tries > 0 && first && first.r.left < rect.left) setTimeout(() => void settle(tries - 1).catch(() => {}), 200);
  };
  if (tagsOpen) setTimeout(() => void settle(3).catch(() => {}), 380);
}
/**
 * 태그's 🔢: not the settings window but a row under 태그's, − 1 + ~ − 3 + as the floating viewer has it, open with
 * the row it came from. The counts are the chat's own (__OMNI_IMAGE_COUNTS__, message-runtime.js): read as it opens,
 * and each step written as the chat's 🔢 writes it, so every count on screen and the settings show the same.
 */
let countsOpen = false, countRange = '';
async function toggleCounts(): Promise<void> {
  countsOpen = !countsOpen;
  if (countsOpen) await readCounts();
  await restyle();
  if (countsOpen) await remeasureRow('[data-vn-counts] [data-vn-act]', COUNT_ACTS);
}
async function readCounts(step?: string): Promise<boolean> {
  const counts = Reflect.get(globalThis, '__OMNI_IMAGE_COUNTS__');
  if (typeof counts !== 'function') { sayShot('Omni가 아직 준비되지 않았어요.', 2600); return false; }
  try {
    const { min, max } = await counts(step) as { min: number; max: number };
    countRange = `${min}~${max}`;
    return true;
  } catch (error) { sayShot(shotFailed(String((error as Error)?.message || error), '생성 장수를 바꾸지 못했습니다.'), 4500); return false; }
}
// cmindown → min-down: the chat's own name for the step.
async function stepCount(act: string): Promise<void> {
  if (await readCounts(`${act.slice(1, 4)}-${act.slice(4)}`)) await restyle();
}
/**
 * 태그's buttons: the chat's message controls (message-controls.ts) on the reply on stage, run in Omni's window as its
 * own row runs them (__OMNI_MESSAGE_ACTION__, tools/vendor-patches/message-runtime.js). What a button started, or why
 * not, is said over the stage (Omni's toasts are under the viewer); the pictures it makes come in as the reply is baked
 * (onMessageBaked). A window it opens (캐릭터, 프리셋, 작가 노트) is over the viewer; 🔢 opens its own row (toggleCounts).
 */
const MESSAGE_NOTES: Record<string, readonly [doing: string, done: string]> = {
  tag: ['⚛️ 태그 생성을 거는 중…', '⚛️ 태그 생성을 시작했어요 · 다 그리면 삽화가 나와요'],
  regen: ['🔃 전체 이미지 리롤 중… 다 그리면 바뀌어요', '🔃 전체 이미지 리롤을 마쳤어요'],
  stop: ['', '🟥 생성을 멈췄어요'],
};
let messageBusy = '';
async function messageAction(kind: string): Promise<void> {
  const run = Reflect.get(globalThis, '__OMNI_MESSAGE_ACTION__');
  if (typeof run !== 'function') { sayShot('Omni가 아직 준비되지 않았어요.', 2600); return; }
  // Tags, rerolls and the reply's note need it as saved; a stop, the settings and the roster do not.
  // The note opens on a chat with no reply yet too (its first message), but not while one streams in: the note is
  // written into the chat, and a chat write during streaming puts back the chat as it was before the reply.
  if ((kind === 'tag' || kind === 'regen') && (streaming || messageIndex < 0) || kind === 'note' && streaming) { sayShot('답장을 다 받은 뒤에 할 수 있어요.', 2600); return; }
  // One at a time (a stop aside): a second tap while the first is under way would pay for its pictures twice.
  if (messageBusy && kind !== 'stop') { sayShot(MESSAGE_NOTES[messageBusy]?.[0] || '이미 하고 있어요.', 2600); return; }
  const [doing, done] = MESSAGE_NOTES[kind] ?? ['', ''];
  if (doing) { messageBusy = kind; sayShot(doing); }
  let result: unknown;
  try { result = await run(kind, streaming ? -1 : messageIndex); } catch (error) { result = String((error as Error)?.message || error); }
  finally { if (messageBusy === kind) messageBusy = ''; }
  if (result !== true) sayShot(shotFailed(result, '하지 못했습니다.'), 4500);
  else if (done) sayShot(done, 3500);
  else if (doing) sayShot('');
}
/**
 * 전체 생성: every pink slot of the reply on stage made, from its first, as a press held on one makes them in the
 * chat (wait-taps.ts). How far it is is said over the stage (Omni's toasts are under the viewer); the pictures go
 * into the reply all at once at the end, and the reply is read again then (onMessageBaked).
 */
let pinkRun = false, pinkShown = false, pinkFor = '', pinkSlots = 0, backShown = false;
function pinkCount(): number {
  if (streaming || messageIndex < 0) return 0;
  if (pinkFor !== source) { pinkFor = source; pinkSlots = pinkSlotIds(source).length; }
  return pinkSlots;
}
async function makePinks(): Promise<void> {
  if (pinkRun) return;
  if (!pinkCount()) { sayShot('이 답장에는 분홍 칸이 없어요.', 2600); return; }
  pinkRun = true; sayShot('분홍 칸 만드는 중…');
  try {
    const result = await makeMessageWaits(messageIndex, state => {
      if (!state.finished) { sayShot(`분홍 칸 만드는 중 ${Math.min(state.done + 1, state.total)}/${state.total}`); return; }
      pinkRun = false;
      sayShot(state.stopped ? `분홍 칸 만들기 멈춤 · ${state.stopped} · ${state.made}/${state.total}개 저장` : `분홍 칸 ${state.made}/${state.total}개 저장${state.made < state.total ? " · 남은 칸은 다시 시도해 주세요" : ""}`, 4000);
    });
    if (!result?.ok) { pinkRun = false; sayShot(String(result?.error?.message || (result ? '분홍 칸을 만들지 못했습니다.' : '이 답장을 채팅에서 찾지 못했어요.')).slice(0, 120), 4000); }
  } catch (error) { pinkRun = false; sayShot(String((error as Error)?.message || error).slice(0, 120), 4000); }
}

/** The voice on or off: the viewer's own switch (소리 › Voice, VOICE's before it opened 소리). */
async function toggleVoice(): Promise<void> {
  await saveViewerPrefs({ voice: !viewerPrefs().voice });
  if (!viewerPrefs().voice) omniTts.stop();
  await restyle();
}
async function toggleNarration(): Promise<void> {
  // TTS 나레이션 itself: one style outside the chat, no module write (the TTS viewer's own switch).
  const on = ttsData().settings.narration === false;
  await updateTtsSettings({ narration: on });
  if (!on && withNarration(scenes[at])) omniTts.stop();
  parsedFor = '';
  if (on && !streaming && messageIndex >= 0) await load(messageIndex, true);
  await restyle();
  const scene = scenes[at];
  if (on && withNarration(scene)) voice(scene);
}
async function toggleBgm(): Promise<void> {
  await toggleMusic().catch(error => dbg('viewer.bgm', { message: String(error) }, 'warn'));
  await restyle();
}
async function toggleEffects(): Promise<void> {
  // The viewer's own switch, as VOICE is. Off in the sound settings, a press turns them on there
  // too (Risu's sound module is written once): the reader asked for effects.
  const on = !effectsOn(), saving = saveViewerPrefs({ sfx: on });
  if (!on) omniSound.player.stopSfx();
  else if (soundReady() && !soundData().settings.sfxEnabled) {
    await updateSoundSettings({ sfxEnabled: true });
    // The reply's effects are cues only with them on: read again (from the chat as read).
    if (messageIndex >= 0 && !streaming) await load(messageIndex, true);
  }
  await restyle();
  await saving;
}

async function act(name: string): Promise<void> {
  if (name === 'close') { await closeViewer(); return; }
  // Any other button puts 소리 away first, as it does 배속's list (VOICE itself opens and closes it).
  if (soundOpen && name !== 'voice') closeSound();
  // A button pressed while 배속's list or 태그's row is out puts it away (its own buttons are its business).
  if (ratesOpen && name !== 'rate') { ratesOpen = false; rateRows = []; void restyle().catch(() => {}); }
  if (tagsOpen && name !== 'tags' && !TAG_BAR.has(name) && !COUNT_BAR.has(name)) { tagsOpen = false; countsOpen = false; void restyle().catch(() => {}); }
  if (name === 'next') queueStep(1);
  // The floating 이전 tile is ◀ too.
  else if (name === 'prev' || name === 'back') queueStep(-1);
  // The reply's first and last line: steps to there, counted from where the steps already asked for lead.
  else if (name === 'first' || name === 'last') queueStep((name === 'first' ? 0 : scenes.length - 1) - (at + pendingSteps));
  else if (name === 'cgclose') { if (cgView === 'open') queueStep(1); else { cgView = lastCg ? 'fold' : 'none'; await restyle(); } }
  else if (name === 'cgfull') { fullFrom = cgView === 'open' ? 'open' : 'show'; if (!await inspectCg()) { cgView = 'full'; await restyle(); await measureCgControls(); } }
  else if (name === 'cgback') { cgView = fullFrom; await restyle(); await measureCgControls(); }
  else if (name === 'cgfit') { cgFill = !cgFill; await restyle(); }
  // The folded picture a size bigger (after the biggest, small again); it and the + in its corner are read again.
  // The + on it (a mouse over it) and the square up top (a tap, no hover needed) are the same four steps.
  else if (name === 'zoom' || name === 'picsize') { await saveViewerPrefs({ cgSize: (viewerPrefs().cgSize % 4 + 1) as CgSize }); cgThumb = null; await restyle(); await measureCgThumb(); }
  else if (name === 'hidebox') await setBare(!bare);
  else if (name === 'sprites') await saveViewerPrefs({ showCast: !viewerPrefs().showCast });
  else if (name === 'nvl') await saveViewerPrefs({ nvl: !viewerPrefs().nvl });
  else if (name === 'nvlnames' && viewerPrefs().nvl) await saveViewerPrefs({ nvlNames: !viewerPrefs().nvlNames });
  // 크게보기 from the folded picture's corner: the picture shown big here, as a tap on a small one does, with its bar
  // (its cast's chips, 리롤, 샷 태그, 전체화면). At 4 a tap on the picture is the story's, so this is the way there.
  else if (name === 'bigview') { cgView = 'show'; await restyle(); await measureCgControls(); }
  else if (name === 'cgroll' || name === 'cgtags') await shotAction(name === 'cgroll' ? 'reroll' : 'base');
  else if (CHIP_ACTS.includes(name)) await castChip(CHIP_ACTS.indexOf(name));
  else if (name === 'cgprev' || name === 'cgnext') await cgStep(name === 'cgnext' ? 1 : -1);
  else if (name === 'rate') await toggleRates();
  else if (name === 'tags') await toggleTags();
  // 🔢 and its steps keep 태그's row out: the counts are changed with it in sight.
  else if (name === 'mcounts') await toggleCounts();
  else if (COUNT_BAR.has(name)) await stepCount(name);
  else if (TAG_BAR.has(name)) { tagsOpen = false; countsOpen = false; await restyle(); await messageAction(name.slice(1)); }
  else if (name === 'pink') await makePinks();
  else if (name === 'auto') { await saveViewerPrefs({ auto: !viewerPrefs().auto }); await render(true); }
  // VOICE opens 소리: each sound's switch and level (its own old switch is Voice's there).
  else if (name === 'voice') await toggleSound();
  // Its settings live on a page of the settings window (감정 에셋 › 옴니 뷰어), see toSettings.
  else if (name === 'set') { if (!(await toWindow({ place: 'viewer' }))) await toSettings('asset', { panel: '', search: '' }); }
  else if (name === 'cast' && typeof Reflect.get(globalThis, '__OMNI_MESSAGE_ACTION__') === 'function') await messageAction('char');
  else if (name === 'cast') {
    // Legacy hosts without the message bridge can still open the voice list.
    const people = replyPeople();
    if (people.length === 1) await toSheetOf(people[0]!);
    else if (!(await toWindow({ place: 'chars' }))) await toSettings('people', { panel: 'tts-characters', search: people.join(', ') });
  }
  else if (name === 'narr') await toggleNarration();
  else if (name === 'bgm') await toggleBgm();
  else if (name === 'sfx') await toggleEffects();
  // 최신, beside 메시지's foot: the list stays while the newest reply is read in (the spinner turning), and goes with
  // it on stage.
  else if (name === 'newest') await waitOn(async () => { await load(undefined, false, 'fresh'); if (msgsOpen) { msgsOpen = false; msgsRect = null; } await render(); });
  else if (name === 'strip') {
    stripOpen = !stripOpen;
    if (stripOpen) { msgsOpen = false; logOpen = false; }
    // It slides in at once (its spinner turning), its tiles right behind it; they are measured once in.
    await Promise.all([restyle(), stripOpen ? buildStrip() : null]);
  }
  // 요소 편집 comes or goes in the top bar: it, and 전체 생성 left of it (moved by it), read again.
  else if (name === 'elems') { await toggleElements(); await remeasure('eledit'); if (pinkShown) await remeasure('pink'); }
  else if (name === 'eledit') {
    if (!elementsShown()) return;
    // 편집 is a panel too: the others make room.
    if (!elementsEditing()) { stripOpen = false; msgsOpen = false; logOpen = false; }
    await toggleEdit();
    await remeasure('eledit');
  }
  else if (name === 'msgs') {
    msgsOpen = !msgsOpen; msgsRect = null; msgsSpan = null; msgsLoading = '';
    if (msgsOpen) { stripOpen = false; logOpen = false; }
    // It slides in at once, its few tiles right behind it (sent together).
    await Promise.all([restyle(), msgsOpen ? buildMsgs() : null]);
    // Once it has slid in: its rectangle for the taps, and 최신's beside its foot (hidden while it is away).
    if (msgsOpen) msgsIn = measureMsgs().catch(() => {});
  }
  else if (name === 'log') {
    logOpen = !logOpen; logRows = []; logRect = null; logSel = -1;
    if (logOpen) { stripOpen = false; msgsOpen = false; }
    // Its lines and its showing go out together (the lines first: they pick the line lit).
    await Promise.all([logOpen ? buildLog() : null, restyle()]);
    if (logOpen && logBox) {
      // A real scroll area: the wheel and a finger scroll it. Opened at the line on screen.
      const now = await logBox.querySelector('[data-now]');
      if (now) { await centerIn(now); await release(now); }
      logRect = await logBox.getBoundingClientRect();
    }
  }
}
const inside = (p: HostPoint, r: { left: number; top: number; width: number; height: number }) => p.clientX >= r.left && p.clientX <= r.left + r.width && p.clientY >= r.top && p.clientY <= r.top + r.height;
/**
 * Completing a line goes first, on the press itself: the finger has not lifted
 * and the letters are already all there. 광클 (a third tap in a row and on) only
 * ever moves on, so it jumps.
 */
let lastTapAt = 0, tapRun = 0, pressAt = 0, pressRevealAt = 0;
function completeLine(now: number): boolean {
  tapRun = now - lastTapAt < 350 ? tapRun + 1 : 1;
  lastTapAt = now;
  if (tapRun >= 3 || pendingSteps || revealedAt === at) return false;
  // A new line being drawn comes in whole. The line already on screen drawn again (a
  // streaming tick, a face arriving) is not new: its letters are completed, or the tap moves on.
  if (drawing === at && lineSig(at) !== shownSig) { askReveal = drawId; return true; }
  if (now < revealUntil) { void reveal().catch(() => {}); return true; }
  return false;
}
/**
 * The button under a point, as the reader sees it: a panel's tab lies under its open
 * panel (there the tap is the panel's), a full-screen CG leaves only its own sheet,
 * and 편집 shows only with 요소.
 */
function liveHit(p: HostPoint): { act: string; r: DOMRect } | undefined {
  const editing = elementsEditing();
  // A CG's bar and full-screen sheet keep the rectangles they had when last shown: hidden, they take no tap
  // (the sheet's ▶ and 닫기 lay over the menu's ◀ and took its taps). The bar is up while the picture is big.
  return controls.find(c => inside(p, c.r) && (cgView !== 'full' || DOCK.has(c.act)) && !(DOCK.has(c.act) && cgView !== 'full') && !(CG_BAR.has(c.act) && ((cgView !== 'show' && cgView !== 'open') || inPlace())) && !(c.act === 'msgs' && msgsOpen) && !(c.act === 'newest' && !msgsOpen)
    && !((c.act === 'strip' || c.act === 'elems') && (stripOpen || editing)) && !(c.act === 'eledit' && !elementsShown()) && !(c.act === 'zoom' && (cgView !== 'fold' || !lastCg || !cgThumb)) && !(c.act === 'picsize' && (cgView !== 'fold' || !lastCg)) && !(c.act === 'bigview' && (!inPlace() || !lastCg || !cgThumb))
    // At 4 the − lies under the ADV box. NVL keeps the picture controls above its veil.
    && !(c.act === 'zoom' && !viewerPrefs().nvl && viewerPrefs().cgSize === 4 && underBox(p))
    && !(c.act === 'nvlnames' && !viewerPrefs().nvl)
    // 태그's row out: its buttons, over its tab; none of it while 편집 is open (on a phone ✎ 편집 steps out over the tab).
    // 전체 생성 only while it shows (it keeps the rectangle it had then).
    && !(TAG_BAR.has(c.act) && (!tagsOpen || editing)) && !(c.act === 'tags' && (tagsOpen || editing)) && !(c.act === 'pink' && !pinkShown)
    && !(COUNT_BAR.has(c.act) && (!tagsOpen || !countsOpen || editing)));
}
/**
 * The speaker whose name a tap is on, over the line in the box. The name's plate sits at the
 * box's corner (look.ts: 16px in, 15px above, its text 15px a letter, a wide one about half),
 * so it is laid out here from the box as it stands (boxNow) rather than measured: a tap costs no call.
 */
function inNameColumn(p: HostPoint): boolean {
  const bounds = boxNow();
  return !!(page?.plates.length && viewerPrefs().nvl && scenes[at]?.kind !== 'cg' && bounds &&
    inside(p, bounds) && p.clientX <= bounds.left + page.nameWidth);
}

function nameUnder(p: HostPoint): string {
  if (viewerPrefs().nvl) return '';
  const scene = scenes[at], now = boxNow();
  if (!now || scene?.kind !== 'line' || !scene.speaker || (cgView !== 'none' && cgView !== 'fold')) return '';
  const scale = TEXT_SCALE[viewerPrefs().textSize] ?? 1, dressed = costumeName(scene), name = dressed ? `${resolveName(scene.speaker)} · ${dressed}` : resolveName(scene.speaker);
  const width = Math.min(now.width * 0.62, 32 + [...name].reduce((w, ch) => w + (ch.codePointAt(0)! >= 0x1100 ? 15 : 8.5) * scale, 0));
  const left = now.left + 16, top = now.top - 15;
  return p.clientX >= left - 6 && p.clientX <= left + width + 6 && p.clientY >= top - 6 && p.clientY <= top + 29 * scale + 4 ? scene.speaker : '';
}
/** The person whose oval, offering to make their looks, a tap is on: the stage as last drawn, by its own numbers. */
function looklessUnder(p: HostPoint): Member | null {
  if (!viewerPrefs().showCast) return null;
  if (cgView !== 'none' && cgView !== 'fold') return null;
  // The line's box is over the stage: a tap there is the box's.
  const now = boxNow();
  if (now && inside(p, now)) return null;
  const shown = lastCast.slice(0, 3), hit = shown.find((entry, i) => entry.makeLooks && inside(p, ovalBox(rect, i, shown.length)));
  return hit ? castAt(at).find(m => m.key === hit.key) ?? null : null;
}
/** A picture shown big, left without a step: full screen opened on its own scene goes back there, else it folds. */
const leaveBig = (): 'open' | 'fold' => cgView === 'full' && fullFrom === 'open' ? 'open' : 'fold';
// A selection belongs to this line, never to the next speaker under the same coordinates.
let pickedPlate: ViewerScene | null = null;
function selectPlate(scene: ViewerScene | null): void {
  if (pickedPlate === scene) return;
  pickedPlate = scene;
  if (viewerPrefs().nvl) { void restyle().catch(() => {}); return; }
  void box?.setAttribute('x-vn-selected', scene ? '1' : '0').catch(() => {});
}
function tapPlate(scene: ViewerScene): void {
  if (pickedPlate !== scene) { selectPlate(scene); return; }
  selectPlate(null);
  void toSheetOf(scene.speaker).catch(error => dbg('viewer.sheet', { message: String(error) }, 'warn'));
}
// Only a tap in the name column needs a row lookup. No per-line listeners or DOM reads.
async function tapColumn(p: HostPoint): Promise<void> {
  if (!box || !page) return;
  const shown = page, index = at;
  const row = await rowAt(box, '[data-nvl-name]', p.clientY);
  if (!open || away || bare || shown !== page || index !== at) return;
  const scene = shown.plates[row];
  if (scene) tapPlate(scene);
  else tapText(p);
}
function onClick(p: HostPoint, button?:string): void {
  if (!open || away || !Number.isFinite(p?.clientX) || !inside(p, rect)) return;
  // Enter or Space on the button pressed last (it keeps the focus) clicks it again, at 0,0:
  // the key has acted already, and 0,0 would be whatever sits in the corner (⚙).
  if (p.clientX === 0 && p.clientY === 0) return;
  const hit = button ? {act:button} : liveHit(p);
  // The click a drag of the 이전 tile ended with: no step back.
  if (hit?.act === 'back' && backTileBlocked()) return;
  if (hit || bare || soundOpen || stripOpen || logOpen || msgsOpen) selectPlate(null);
  const report = (what: string) => (error: unknown) => dbg(what, { message: String(error) }, 'warn');
  // 전체화면 stays until 전체화면 is pressed again: the arrows work, and any other tap (not the end of a swipe, which
  // stepped) steps on at once. The line is hidden, so there are no letters to complete first: that tap would seem dead.
  if (bare) {
    const kept = button ? (BARE_ACTS.has(button) ? hit : undefined) : controls.find(c => BARE_ACTS.has(c.act) && inside(p, c.r));
    if (kept) { void act(kept.act).catch(report('viewer.tap')); return; }
    if (Date.now() < swipeUntil) return;
    const now = Date.now();
    tapRun = now - lastTapAt < 350 ? tapRun + 1 : 1; lastTapAt = now;
    queueStep(1, tapRun >= 3);
    return;
  }
  // 소리 lies over what is under it: a tap on it is its own, a tap off it puts it away and is only that, unless it
  // is on a button (which puts it away and does its own). The click a bar's drag ended with is neither.
  if (soundOpen && hit?.act !== 'voice') {
    // Only the click the drag ends with, where it let go (a browser sends none for some drags, so it is known by its
    // place: a switch tapped right after is a tap).
    const drop = soundDrop; soundDrop = null;
    if (drop && Date.now() < drop.until && Math.hypot(p.clientX - drop.x, p.clientY - drop.y) <= 2) return;
    if (!(soundRect && !inside(p, soundRect) && hit)) { void soundTap(p).catch(report('viewer.sound')); return; }
  }
  // 배속's list is over what it lies on (a big picture's bar): a speed in it is picked whatever is under it.
  const rateRow = ratesOpen ? rateRows.find(r => inside(p, r.r)) : undefined;
  if (rateRow) { void pickRate(rateRow.rate).catch(report('viewer.rate')); return; }
  // 요소 first: 편집 takes every tap but the buttons', and the end's choices take theirs.
  if (elementsClick(p, !!hit)) return;
  // The click a drag ends with is not a tap (buttons still work): a selection, a list moved by the mouse, a swipe.
  if (!hit && Date.now() < swipeUntil) return;
  // A picked choice: a tap anywhere but a button or the list lets it go, and is only that. An open panel's taps stay its own.
  if (!hit && choiceArmed() && !msgsOpen && !stripOpen && !logOpen) { void disarmChoice().catch(report('viewer.choice')); return; }
  // A tap off 배속's list (its speeds were taken above) or off 태그's row puts it away, and is only that.
  if (ratesOpen && !hit) { void toggleRates().catch(report('viewer.rate')); return; }
  if (tagsOpen && !hit) { void toggleTags().catch(report('viewer.tags')); return; }
  // An open panel takes the tap: a tile or row jumps to its place, anywhere else closes it.
  // Tapped while it still slides in: once it is read, the tap is a tile's, 최신's (beside it), or off it.
  if (msgsOpen && !hit) {
    void (async () => {
      if (!msgsRect) await msgsIn;
      if (!msgsOpen) return;
      if (liveHit(p)?.act === 'newest') await act('newest');
      else if (msgsRect && inside(p, msgsRect)) await jumpFromMsgs(p.clientY);
      else await act('msgs');
    })().catch(report('viewer.msgs'));
    return;
  }
  if (stripOpen && !hit) { void thumbUnder(p).then(tile => tile ? jumpTo(tile) : act('strip')).catch(report('viewer.strip')); return; }
  if (logOpen && !hit) { void (logRect && inside(p, logRect) ? jumpFromLog(p.clientY) : act('log')).catch(report('viewer.log')); return; }
  // A tap on the folded CG opens it; a tap on an open or full CG folds it again.
  if (!hit && onThumb(p)) { cgView = 'show'; void restyle().then(() => measureCgControls()).catch(() => {}); return; }
  if (!hit && (cgView === 'show' || cgView === 'full')) { cgView = leaveBig(); void restyle().then(() => cgView === 'open' ? measureCgControls() : undefined).catch(() => {}); return; }
  if (hit) { void act(hit.act).catch(report('viewer.tap')); return; }
  if (inNameColumn(p)) { void tapColumn(p).catch(report('viewer.name')); return; }
  if (nameUnder(p)) { tapPlate(scenes[at]!); return; }
  tapText(p);
}
function tapText(p: HostPoint): void {
  if (pickedPlate) { selectPlate(null); return; }
  // 외형 없음 · 눌러서 만들기: that oval makes their looks, and the tap is only that.
  const lookless = looklessUnder(p);
  if (lookless) { void makeLooksFor(lookless).catch(error => dbg('viewer.looks', { message: String(error) }, 'warn')); return; }
  const now = Date.now();
  // This tap's press already completed the line.
  if (now - pressRevealAt < 1500) { pressRevealAt = 0; return; }
  // A host that sends no press first: the click itself completes a line still coming in.
  if (now - pressAt > 1000 && completeLine(now)) return;
  queueStep(1, tapRun >= 3);
}

/** The scene's one style text: the stage's, then 요소's (its stickers, its panel, its choices). */
async function writeStage(s: StageState): Promise<void> {
  busyShown = !!s.busy;
  await dyn?.setTextContent(`${stageCss(s)}\n${elementsCss()}`);
  // 작동's windows go with what is over the stage (a panel opened, the picture big): written only when it changed.
  void elementsSyncLive().catch(() => {});
  // 전체 생성 comes and goes with the reply's pink slots: where it stands is read once it shows.
  if (!!s.pink !== pinkShown) { pinkShown = !!s.pink; if (pinkShown) void remeasure('pink').catch(() => {}); }
  // The 이전 tile up: its rectangle read once it shows (the frame's first read may have found it hidden).
  if (!!s.back !== backShown) { backShown = !!s.back; if (backShown) void remeasure('back').catch(() => {}); }
  // All other bottom controls have stable widths, even before the playback rate is drawn.
  if (s.nvl && !nvlShown) void remeasure('nvlnames').catch(() => {});
  nvlShown = !!s.nvl;
  // The top bar's right side is right-aligned: the size square, 요소 편집 or 전체 생성 coming or going moves those left
  // of it (전체 생성, the square), so all three are read again when one does.
  const hud = `${s.cg && s.cgView === 'fold' ? 1 : 0}${elementsShown() ? 1 : 0}${s.pink ? 1 : 0}`;
  if (hud !== hudShown) { hudShown = hud; void (async () => { for (const name of ['picsize', 'eledit', 'pink']) await remeasure(name); })().catch(() => {}); }
}
let hudShown = '', nvlShown = false;
/** 전체화면 on or off. Going bare puts away what is open (it would wait hidden, and take the keys). */
async function setBare(on: boolean): Promise<void> {
  if (on) {
    if (logOpen) await act('log');
    if (msgsOpen) await act('msgs');
    if (stripOpen) await act('strip');
    if (elementsEditing()) await act('eledit');
  }
  bare = on;
  await restyle();
}
/**
 * Work the reader waits on (another reply read in, the chat read again): the spinner turns
 * from the tap on, at once, and stops when it is done.
 */
let busy = 0, busyShown = false;
async function waitOn(work: () => Promise<void>): Promise<void> {
  busy++;
  if (!busyShown) void restyle().catch(() => {});
  try { await work(); }
  finally { busy--; if (!busy && busyShown && open) void restyle().catch(() => {}); }
}
/** Only the stage's style text: buttons' state, panels. */
async function restyle(): Promise<void> {
  await writeStage(state(lastCast, { narration: unlit(scenes[at]) }));
  // 소리 shows the switches and levels as they now stand (whatever flipped them: its own taps, the bottom row, music).
  if (soundOpen) await syncSound();
}
/**
 * The rows of the open 기록, in reading order (a binary search finds the tapped one in a few calls): a scene (a line,
 * a picture), or an effect word, listed before the scene it plays at.
 */
interface LogRow { at: number; sfx?: TtsSegment }
let logRows: LogRow[] = [], logRect: DOMRect | null = null, logSel = -1;
const sceneRow = (i: number): number => logRows.findIndex(row => row.at === i && !row.sfx);
/**
 * 기록: this reply's rows under its number and clock (as its tile shows them), the line on screen lit. Each scene is
 * numbered as the box counts it (3 / 51 is #3), a picture is 삽화 #1 … in its place, and an effect word sits where
 * it sounds: before the first scene that reaches it, as playCues plays it (one past the last scene never plays).
 */
function logRowsNow(): LogRow[] {
  const effects = cues.filter(cue => cue.kind === 'sfx'), rows: LogRow[] = [];
  let next = 0;
  scenes.forEach((scene, i) => {
    while (next < effects.length && effects[next]!.start <= scene.end) rows.push({ at: i, sfx: effects[next++]! });
    rows.push({ at: i });
  });
  return rows;
}
async function buildLog(): Promise<void> {
  if (!logBox) return;
  const clock = storyClock(source), pictures = new Map<number, number>();
  scenes.forEach((s, i) => { if (s.kind === 'cg') pictures.set(i, pictures.size + 1); });
  const head = messageIndex >= 0 ? `<h5>#${messageIndex + 1}${clock ? ` · ${esc(clock)}` : ''}</h5>` : '';
  logRows = logRowsNow();
  logSel = sceneRow(at);
  await logBox.setInnerHTML(head + (logRows.map(row => {
    if (row.sfx) return `<p data-sfx>🔊 ${esc(row.sfx.text)}</p>`;
    const i = row.at, s = scenes[i]!, n = `<i>#${i + 1}</i>`, now = i === at ? ' data-now' : '';
    if (s.kind === 'cg') return `<p data-cg${now}>${n}🖼 삽화 #${pictures.get(i)}</p>`;
    return `<p${now}>${n}${s.kind === 'line' && s.speaker ? `<b>${esc(resolveName(s.speaker))}</b>` : ''}${esc(s.kind === 'line' && !s.speaker ? `“${s.text}”` : s.text)}</p>`;
  }).join('') || '<p>기록이 없습니다.</p>'));
}
/** An effect word picked in 기록: heard again (기록 stays open), unless 효과음 is off. */
function playLogEffect(cue: TtsSegment): void {
  if (!effectsOn()) { sayShot('효과음이 꺼져 있어요.', 2200); return; }
  const scene = scenes[logRows.find(row => row.sfx === cue)?.at ?? -1];
  playEffect(cue.text, scene?.text ?? '');
}
/** ↑ ↓ in 기록: the line picked moves (lit by the style text), and scrolls into sight. */
async function moveLogSel(delta: number): Promise<void> {
  if (!logBox || !logRows.length) return;
  logSel = Math.max(0, Math.min(logRows.length - 1, (logSel < 0 ? sceneRow(at) : logSel) + delta));
  await restyle();
  const row = await logBox.querySelector(`p:nth-of-type(${logSel + 1})`);
  if (row) { await centerIn(row); await release(row); }
}
/** ← → in 기록: the reply before or after, its lines in the same place. */
async function logReply(dir: 1 | -1): Promise<void> {
  if (streaming || !await stepReply(dir)) return;
  at = dir > 0 ? 0 : Math.max(0, scenes.length - 1);
  await buildLog();
  await render(true);
  logRect = logBox ? await logBox.getBoundingClientRect() : null;
}
async function jumpFromLog(y: number): Promise<void> {
  if (!logBox || !logRows.length) return;
  const found = await rowAt(logBox, 'p', y), row = logRows[found];
  if (found < 0 || !row) return;
  await pickLogRow(row);
}
/** A row of 기록 picked (tapped, or Enter on it): an effect is heard again; a scene is gone to, and 기록 closes. */
async function pickLogRow(row: LogRow): Promise<void> {
  if (row.sfx) { playLogEffect(row.sfx); return; }
  at = row.at; logOpen = false; logRows = []; logRect = null; logSel = -1;
  await render(true);
}
/**
 * Keys, for a keyboard: → (or ↓) goes on, Enter too but completing a line still coming
 * in first (as a tap does), ← goes back, ↑ opens 기록. In 기록 ↑ ↓ pick a line, Enter goes
 * there, ← → turn to the reply before or after, Esc closes it. Only while the viewer is
 * what the reader last pressed on: a press anywhere else (Risu's input, to type) hands
 * the keys back, so Enter there sends the message and moves nothing here.
 */
let keysOn = false, keyId = '', keyStepAt = 0;
// Held, a key repeats some 30 times a second (Risu passes `repeat`): a line per beat.
const KEY_HOLD_MS = 140;
/**
 * A step by key. Held, one line per beat and none while one is still going out: never a
 * backlog that runs on after the key is let go, nor (as 광클 does for taps) a wait for it
 * to be let go. A single press always counts.
 */
function keyStep(delta: number, held: boolean): void {
  const now = Date.now();
  if (held && (stepping || now - keyStepAt < KEY_HOLD_MS)) return;
  keyStepAt = now;
  queueStep(delta);
}
/** ↑ ↓ in 기록, gathered while one is drawing (held, they jump: a list is for skimming). */
let logMove = 0, logMoving = false;
function queueLogMove(delta: number, report: (error: unknown) => void): void {
  logMove += delta;
  if (logMoving) return;
  logMoving = true;
  void (async () => { try { while (logMove) { const d = logMove; logMove = 0; await moveLogSel(d); } } finally { logMoving = false; } })().catch(report);
}
function onKey(event: { key?: unknown; repeat?: unknown }): void {
  if (!open || away || !keysOn) return;
  const key = String(event?.key || ''), held = event?.repeat === true, report = (error: unknown) => dbg('viewer.key', { message: String(error) }, 'warn');
  // 전체화면: the story's steps go on bare; Escape leaves it (as a full screen does), other keys (↑ for 기록) wait.
  if (bare && !['ArrowLeft', 'ArrowRight', 'ArrowDown', 'Enter'].includes(key)) { if (!held && key === 'Escape') void setBare(false).catch(report); return; }
  if (logOpen) {
    if (key === 'ArrowUp' || key === 'ArrowDown') queueLogMove(key === 'ArrowUp' ? -1 : 1, report);
    else if (held) return;
    else if (key === 'Enter' && logSel >= 0 && logRows[logSel]) void pickLogRow(logRows[logSel]!).catch(report);
    else if (key === 'ArrowLeft' || key === 'ArrowRight') void logReply(key === 'ArrowLeft' ? -1 : 1).catch(report);
    else if (key === 'Escape') void act('log').catch(report);
    return;
  }
  if (ratesOpen || tagsOpen) { if (key === 'Escape') void (ratesOpen ? toggleRates() : toggleTags()).catch(report); return; }
  if (soundOpen) { if (key === 'Escape') closeSound(); return; }
  if (msgsOpen || stripOpen || elementsEditing()) { if (key === 'Escape') void act(msgsOpen ? 'msgs' : stripOpen ? 'strip' : 'eledit').catch(report); return; }
  // 작동's popup: Escape folds it; the story's keys go on as ever.
  if (key === 'Escape' && elementsPopOpen()) { void closeElementPop().catch(report); return; }
  // A photo shown big: ← → step through the story as ever (the photo folds away with the step); the other keys fold it.
  if ((cgView === 'show' || cgView === 'full') && key !== 'ArrowLeft' && key !== 'ArrowRight') { if (!held && ['Enter', 'Escape', 'ArrowUp', 'ArrowDown'].includes(key)) { cgView = leaveBig(); void restyle().then(() => cgView === 'open' ? measureCgControls() : undefined).catch(report); } return; }
  // Enter is a tap: a line still coming in completes first. The arrows go on at once.
  if (key === 'Enter') { if (held || !completeLine(Date.now())) keyStep(1, held); }
  else if (key === 'ArrowRight' || key === 'ArrowDown') keyStep(1, held);
  else if (key === 'ArrowLeft') keyStep(-1, held);
  else if (key === 'ArrowUp' && !held) void act('log').catch(report);
}
/**
 * Swipes: Risu gives a plugin no wheel events, so dragging the stage is how to
 * run through it — up goes on, down goes back, a longer drag several scenes at
 * once. On the line itself a drag selects its letters, to copy them (and scrolls a
 * long one), never a swipe. The click any drag ends with is not a tap.
 */
let swipeFrom: { x: number; y: number } | null = null, pressFrom: { x: number; y: number } | null = null, swipeUntil = 0, downId = '', upId = '';
// A press that moved this far was a drag: a selection, a list moved by the mouse, a swipe.
const DRAG_SLOP = 8;
function onDown(p: HostPoint): void {
  swipeFrom = null; pressFrom = null;
  if (!open || away || !Number.isFinite(p?.clientY)) return;
  // The keys follow the last press: on the viewer they are its, anywhere else they are not.
  keysOn = inside(p, rect);
  if (!keysOn) return;
  pressFrom = { x: p.clientX, y: p.clientY };
  // The floating 이전 tile: a press on it is its own (a tap a step back, a drag moves it).
  if (backShown && backTileDown(p, controls.find(c => c.act === 'back')?.r ?? null)) return;
  // 소리 open: a press is only ever its bars' (no swipe, no line completed under it).
  if (soundOpen) { soundDown(p); return; }
  // 전체화면: a press is only ever a swipe's start (stickers and the line are hidden; the tap steps, onClick).
  if (bare) { swipeFrom = { x: p.clientX, y: p.clientY }; return; }
  if (elementsDown(p, !!liveHit(p)) || logOpen || stripOpen || msgsOpen) return;
  // (A picture up front hides the box, or leaves only the end cue there: no line to select, the swipe is the stage's.)
  const lineBox = boxNow();
  if ((page && !page.scroll) || !lineBox || !inside(p, lineBox) || cgView === 'open') swipeFrom = { x: p.clientX, y: p.clientY };
  if (liveHit(p) || onSticker(p) || cgView === 'show' || cgView === 'full' || onThumb(p)) return;
  const now = Date.now();
  pressAt = now;
  if (!pickedPlate && !inNameColumn(p) && !nameUnder(p) && completeLine(now)) pressRevealAt = now;
}
function onUp(p: HostPoint): void {
  const from = swipeFrom, press = pressFrom; swipeFrom = null; pressFrom = null;
  if (barHeld) { void soundUp(p).catch(error => dbg('viewer.level', { message: String(error) }, 'warn')); return; }
  if (open && !away && backTileUp(p)) return;
  if (open && !away && elementsUp(p)) return;
  if (!open || away || !Number.isFinite(p?.clientY)) return;
  // A drag ends in a click that is no tap: what it selected stays, to be copied.
  if (press && Math.hypot(p.clientX - press.x, p.clientY - press.y) > DRAG_SLOP) { swipeUntil = Date.now() + 450; pressRevealAt = 0; }
  if (!from) return;
  const dy = p.clientY - from.y, dx = p.clientX - from.x;
  if (Math.abs(dy) < 36 || Math.abs(dy) < Math.abs(dx)) return;
  swipeUntil = Date.now() + 450; pressRevealAt = 0;
  const steps = Math.min(12, Math.max(1, Math.round(Math.abs(dy) / 70)));
  queueStep(dy < 0 ? steps : -steps);
}

/** The streaming reply: a scene appears once its line has ended (the TTS rule). */
let tickTimer: ReturnType<typeof setTimeout> | undefined, lastTick = 0, pendingText = '';
function onStreamTick(text: string): void {
  if (!open) return;
  pendingText = text; lastTick = Date.now();
  if (tickTimer) return;
  tickTimer = setTimeout(() => {
    tickTimer = undefined;
    // A new reply is read from its first line: the place in the last one was carried over, and it opened on
    // whatever line had ended by its first look (its third or so). Its stage stays until its own place is up.
    // The same reply going on after the 4 s guess took its end early (the writer only paused) is no new reply: its
    // place stays, and the place it was read to is where it goes on from.
    const goesOn = !streaming && !!pausedHead && pendingText.startsWith(pausedHead);
    // Only AUTO goes on to a line that comes, and only once it is done with this one (its step taken at the newest
    // line, nowhere to go): still on it (its step to come, or the voice it waits for), it goes on itself when done.
    // Without AUTO the reader stays where they are (15/16), however the line came: they go on with a tap. A reader
    // at the newest line was taken on at once, before they had read it.
    const fresh = !streaming && !goesOn, waiting = !fresh && at >= scenes.length - 1 && viewerPrefs().auto && autoSpent();
    // Until its own clock line comes, the clock the last one left.
    if (!streaming) { streaming = true; messageIndex = -1; if (fresh) carriedClock = clockBefore(context?.messages.length ?? 0); }
    pausedHead = ''; streamHead = pendingText.slice(0, 200);
    setSource(pendingText, !fresh);
    // The reply's cast block (or its first picture's block) has closed: its place is the stage now.
    const said = streamingPlace(pendingText);
    if (said && said !== livePlace) { livePlace = said; basePlace = said; }
    if (waiting && at < scenes.length - 1) at++;
    void render();
    // No chunk for a while: the reply ended, if Risu has not said so already.
    setTimeout(() => { if (Date.now() - lastTick >= 4000) endStream(true); }, 4200);
    // A look a second: each one is the box, the stage and the chat read again over Risu's bridge, which the
    // reply's own picture blocks need too (where the reply goes, asked as they close).
  }, 1000);
}
/**
 * The reply ended (Risu says so once it is saved, else no chunk came for a while): the
 * saved one is read, its images baked by then or soon. A chunk still waiting to be drawn
 * is dropped: the saved reply holds it. `guessed`: only the silence said so, and the same
 * reply may yet go on (see onStreamTick); Risu saying it is saved settles it.
 */
let streamHead = '', pausedHead = '';
function endStream(guessed = false): void {
  pausedHead = guessed && streaming ? streamHead : '';
  if (!open || !streaming) return;
  clearTimeout(tickTimer); tickTimer = undefined;
  streaming = false; savedNow = !guessed;
  // AUTO waiting at the newest line (its step taken, nowhere to go): the saved reply's lines after it (the last one,
  // unfinished while it streamed) are gone on to.
  const autoWaiting = viewerPrefs().auto && autoSpent() && at >= scenes.length - 1;
  void load(undefined, true, 'fresh').then(() => { if (autoWaiting && at < scenes.length - 1) at++; return render(); }).catch(error => dbg('viewer.stream', { message: String(error) }, 'warn'));
}

// Until the chat screen is measured: the whole page above Risu's input bar.
const FALLBACK_RECT = 'left:0;top:0;width:100vw;height:calc(100dvh - 96px)';
let opening = false;
/** A failure the user can see: in the frame when there is one, else Risu's own alert. */
async function showError(error: unknown): Promise<void> {
  const message = String((error as Error)?.message || error).slice(0, 300);
  dbg('viewer.open', { message }, 'warn');
  if (box) { await quiet(dyn?.setTextContent('')); await quiet(box.setInnerHTML(boxHtml({ speaker: '옴니 뷰어', text: `열지 못했습니다: ${message}`, narration: false }).html)); return; }
  const alert = Reflect.get(risuHost() ?? {}, 'alertError');
  if (typeof alert === 'function') await Promise.resolve(alert.call(risuHost(), `[옴니 뷰어] ${message}`)).catch(() => {});
}
/** Opened at a chat message: its reply from the top (a message of the reader's: the reply after it, else the one before). */
async function openAt(index: number): Promise<void> {
  // The marks too: where the reader goes from here is noted as from anywhere.
  await Promise.all([readChat(undefined, true), readMarks()]);
  const target = replyAt((context?.messages ?? []).map(m => m?.role), index);
  await load(target >= 0 ? target : undefined);
}
/** `from`: 'resume' where the reader left this chat, 'center' at the message in the middle of the chat screen. */
export async function openViewer(from: ViewerFrom = 'resume'): Promise<void> {
  if(!viewerAllowed())return;
  const host = risuHost();
  if (open || opening || !host?.getRootDocument) return;
  opening = true;
  try {
    doc = await host.getRootDocument();
    if (!doc) throw new Error('Risu 화면에 접근할 수 없습니다. 플러그인 권한을 허용해 주세요.');
    await Promise.all([loadViewerPrefs(), loadEmotionData(), loadTtsData(), omniSound.init().catch(() => {})]);
    const centered = from === 'center' ? await messageAtCenter(doc).catch(() => -1) : -1;
    const body = await doc.querySelector('body');
    if (!body) throw new Error('Risu 화면을 찾지 못했습니다.');
    for (const old of await unwrap(await doc.querySelectorAll('[x-omni-vn],[x-omni-vn-style]'))) { await old.remove(); await release(old); }
    root = await doc.createElement('div'); await root.setAttribute('x-omni-vn', '1'); await root.setInnerHTML(FRAME);
    // The reader's own tint (설정 › 관리 › 색) is the viewer's accent: look.ts has a rule a tint.
    await root.setAttribute('x-vn-tint', String(getConfig().card?.ui_tint || 'gold'));
    await root.setStyleAttribute(FALLBACK_RECT);
    const css = await doc.createElement('style'); await css.setAttribute('x-omni-vn-style', 'static'); await css.setTextContent(STATIC_CSS);
    fold = await doc.createElement('style'); await fold.setAttribute('x-omni-vn-style', 'fold');
    foldShown = '';
    await syncFold();
    dyn = await doc.createElement('style'); await dyn.setAttribute('x-omni-vn-style', 'scene');
    // Until the first line: the spinner, so the frame never stands there blank.
    await dyn.setTextContent('[x-omni-vn] [data-vn-busy]{display:block}');
    for (const node of [css, fold, dyn, root]) await body.appendChild(node);
    await release(css); await release(body);
    [bgLayer, castLayer, cgLayer, box, logBox, stripEl, msgsEl, ratesEl, soundEl] = await Promise.all(['[data-vn-bg]', '[data-vn-cast]', '[data-vn-cg]', '[data-vn-box]', '[data-vn-log]', '[data-vn-strip]', '[data-vn-msgs]', '[data-vn-rates]', '[data-vn-sound]'].map(s => root!.querySelector(s)));
    await elementsOpen({ doc: () => doc, root: () => root, frame: () => rect, atEnd, restyle,
      reply: () => context && messageIndex >= 0 && !streaming ? { index: messageIndex, bot: context.characterId } : null,
      charAfter: (index, n) => charIndexes().filter(i => i > index)[n - 1] ?? -1,
      userAfter: index => {
        const all = context?.messages ?? [];
        for (let i = index + 1; i < all.length; i++) { if (all[i]?.role === 'char') return -1; if (all[i]?.role === 'user') return i; }
        return -1;
      },
      // What the fold keeps drawn, as far as the chat read knows (작동 opens the chat's own there): the newest six. A
      // message come in since moves one out unknown here, and is told by its size (none: a copy).
      drawn: index => index >= 0 && index >= (context?.messages.length ?? 0) - FOLD_KEEP,
      // 작동's element brought into sight in the chat behind, by the least move (only the chat, where the engine can say
      // so); a scroll that pushes Risu's page instead is put back.
      reveal: async target => {
        const node = doc ? await doc.querySelector(target) : null;
        if (!node) return;
        try { await inSightNow(node); } finally { await release(node); }
        await putPageBack();
      },
      // No hole is cut through what is over the stage: 작동's popup waits while a panel, the picture big or 크게보기 is up.
      hideLive: () => away || bare || (cgView !== 'none' && !inPlace()) || logOpen || msgsOpen || stripOpen || tagsOpen || ratesOpen || soundOpen,
      say: (text, ms) => sayShot(text, ms) });
    backTileAttach({ doc: () => doc, root: () => root, frame: () => rect, restyle, remeasure: () => remeasure('back') });
    stripOpen = false; stripItems = []; msgsOpen = false; msgsRect = null; msgRows = [];
    soundOpen = false; soundRows = []; soundRect = null; soundShown = ''; barHeld = null; sfxNote = ''; sfxNoteOn = false; sfxShownTurn = 0;
    ratesOpen = false; rateRows = []; tagsOpen = false; countsOpen = false; countRange = ''; pinkShown = false; backShown = false; hudShown = ''; bare = false; castNames.clear(); castReading.clear();
    page = undefined; nvlShown = false; pickedPlate = null;
    shownSig = ''; shownEnd = false; drawing = -1; askReveal = 0; revealedAt = -1; tapRun = 0; lastTapAt = 0; pressAt = 0; pressRevealAt = 0;
    away = false; cgFill = false; heldTags = null; bgmHeld = omniSound.player.bgmPaused; pendingMade = false; stopPending();
    open = true; rect = { left: 0, top: 0, width: 0, height: 0 }; boxRect = null; people.clear(); faces.clear(); clones.clear(); fromFile.clear(); bgs.clear(); bg = ''; place = ''; basePlace = ''; livePlace = ''; bgFor = ''; placeMarks = []; picking = false; lastCast = []; logOpen = false;
    opened++; sending.clear(); shownFace.clear(); previews.clear(); previewMsg = -2; askedAhead = new Set(); askedFor = ''; springs.clear();
    placing.clear(); bgSending.clear(); shownText.clear(); context = null; elementsDue = false; elementsReady = Promise.resolve(); busy = 0; busyShown = true;
    clockMarks = []; carriedClock = ''; clockShown = ''; clockWanted = ''; clockCache.clear(); boxFit = 0; bgPrev = ''; clearTimeout(bgPrevTimer);
    // Behind it the chat's TTS buttons and window go quiet until it closes.
    setViewerCovering(true);
    voiceWaiting = false; unsubscribeVoice?.(); unsubscribeVoice = omniTts.subscribe(onVoiceChange);
    omniTts.keepSlot(true);
    // Taps first: ✕ has to work even when the reply cannot be read. Only while open: closed, it costs Risu nothing.
    if(directInput()){
      let button:string|undefined;
      const stopButtons=await bindButtons(root,'[data-vn-act]',ACTS,'click',name=>{button=name;});
      const stopSurface=await listenAt(root,'click',p=>{
        const action=button; button=undefined;
        onClick(p,action);
      });
      stopClicks=async()=>{await Promise.all([stopButtons(),stopSurface()]);};
      stopPress=await bindPress(doc,root,onDown,onUp,()=>{swipeFrom=null;pressFrom=null;});
    }else clickId = await doc.addEventListener('click', (e: HostPoint) => onClick(e));
    keysOn = true; logSel = -1;
    keyId = await doc.addEventListener('keydown', (e: { key?: unknown; repeat?: unknown }) => onKey(e));
    if(!directInput())downId = await doc.addEventListener('pointerdown', (e: HostPoint) => onDown(e));
    if(!directInput())upId = await doc.addEventListener('pointerup', (e: HostPoint) => onUp(e));
    await measure().catch(error => dbg('viewer.measure', { message: String(error) }, 'warn'));
    // A message come or gone that no stream told of (a bot's Lua writing the reader's message on a panel's button):
    // the chat read again, and the reply's 요소 put up anew.
    void chatWatchStart({ doc: () => doc, known: () => context?.messages.length ?? 0, idle: () => !open || away || streaming || !context || replyStreamingNow() || Reflect.get(globalThis, '__OMNI_REPLY_STREAMING__')?.() === true,
      changed: async () => { await readChat(); elementsDue = true; await render(); } }).catch(error => dbg('viewer.watch', { message: String(error) }, 'warn'));
    clearInterval(positionTimer);
    // Never while the reader is tapping or a scene is going out: a tap's one call would queue behind these.
    positionTimer = setInterval(() => { if (open && !away && !stepping && !streaming && drawing < 0 && Date.now() - lastTapAt > 1500) void measure().catch(() => {}); }, 2000);
    streaming = Reflect.get(globalThis, '__OMNI_REPLY_STREAMING__')?.() === true;
    if (centered >= 0) await openAt(centered); else await resume();
    await takeUpKept();
    // The clock comes with the first line (see clockAt).
    await render();
    // The voice needs a press inside the plugin before it can sound: asked for now, so the first line speaks.
    if (viewerPrefs().voice && ttsData().settings.enabled && !omniTts.player.ready) void withTtsAudio(() => { const scene = scenes[at]; if (scene) voice(scene); }).catch(error => dbg('viewer.audio', { message: String(error) }, 'warn'));
  } catch (error) {
    await showError(error);
  } finally {
    opening = false;
  }
}
export async function closeViewer(): Promise<void> {
  if (!open) return;
  try { await takeDown(); }
  // Only once the frame is gone: the chat's TTS buttons and window catch up behind it.
  finally { setViewerCovering(false); }
}
async function takeDown(): Promise<void> {
  kept = source ? { head: replyHead(source), fired: new Set(fired) } : null;
  rested(); omniTts.keepSlot(false);
  open = false; epoch++; clearTimeout(autoTimer); autoDue = 0; clearInterval(positionTimer); clearInterval(awayTimer); if (away) closeInspect(); away = false; stopPending();
  clearInterval(shotWatch); shotWatch = undefined; unsubscribeVoice?.(); unsubscribeVoice = undefined;
  if (markTimer) flushMarks();
  await stopClicks?.();stopClicks=undefined;await stopPress?.();stopPress=undefined;
  if (doc && clickId) { await quiet(doc.removeEventListener('click', clickId)); clickId = ''; }
  if (doc && downId) { await quiet(doc.removeEventListener('pointerdown', downId)); downId = ''; }
  if (doc && upId) { await quiet(doc.removeEventListener('pointerup', upId)); upId = ''; }
  barHeld = null; await dropBarMove();
  if (doc && keyId) { await quiet(doc.removeEventListener('keydown', keyId)); keyId = ''; }
  for (const node of [root, dyn, fold]) if (node) { await quiet(node.remove()); await release(node); }
  if (doc) for (const old of await unwrap(await doc.querySelectorAll('[x-omni-vn-style]'))) { await old.remove(); await release(old); }
  await elementsClose().catch(() => {});
  await backTileDetach().catch(() => {});
  chatWatchStop();
  for (const place of people.values()) await release(place);
  people.clear(); placing.clear();
  page = undefined; pickedPlate = null;
  root = dyn = fold = bgLayer = castLayer = cgLayer = box = logBox = stripEl = msgsEl = ratesEl = soundEl = null;
}
export const viewerOpen = (): boolean => open;

/**
 * After a reply settles: its speakers' faces and its place, made ahead while
 * NovelAI idles (makeAhead keeps it to free generations and a few per reply).
 * Off (감정 에셋 or 자동 생성 off), nothing is read.
 */
let aheadTimer: ReturnType<typeof setTimeout> | undefined;
const viewerAllowed=()=>getConfig().card.power!==false;
function scheduleAhead(): void {
  if(!viewerAllowed())return;
  clearTimeout(aheadTimer);
  aheadTimer = setTimeout(() => void ahead().catch(error => dbg('viewer.ahead', { message: String(error) }, 'warn')), 5000);
}
async function ahead(): Promise<void> {
  if(!viewerAllowed())return;
  if (Reflect.get(globalThis, '__OMNI_REPLY_STREAMING__')?.() === true) { scheduleAhead(); return; }
  const settings = (await loadEmotionData()).settings;
  if (!settings.enabled || !settings.autoGenerate) return;
  await loadTtsData();
  const ctx = await currentTtsContext({ chatOnly: true });
  // The bot as the viewer holds it, else as the reply that just ended still does (current-bot.ts): read only when
  // neither has it. It is every chat of the bot, and this runs after every reply.
  const held = bot && bot.id === ctx.characterId && botKept() ? bot : null, lent = held ? null : heldBot(ctx.characterId);
  const who = held ?? (lent ? { id: lent.id, index: lent.index, character: lent.char } : await currentEmotionBot());
  if (!who) return;
  const index = ctx.messages.map(m => m?.role).lastIndexOf('char');
  if (index < 0) return;
  const text = String(ctx.messages[index]!.data ?? '');
  const wants: Array<{ person: TtsCharacter; face: string } | { place: string }> = [];
  const reply = String(ctx.messages[index]!.chatId || ctx.messages[index]!.id || '');
  const at = await replyPlace(ctx.characterId, ctx.chatId, reply).catch(() => '');
  for (const p of new Set([at, ...placeMarkers(text).map(mark => mark.place)].filter(Boolean))) wants.push({ place: p });
  if (!viewerPrefs().showCast) { await makeAhead(wants, who); return; }
  const seen = new Set<string>();
  await refreshCostumeNames(who.id, ctx.rosterScope);
  for (const scene of buildScenes(text, namedCostumes(parseTtsMessage(text), costumesOf(ctx.rosterScope, who.id)), settings.words)) {
    if (scene.kind !== 'line' || !scene.speaker) continue;
    const person = faceOwner(scene.speaker, ctx.rosterScope, who.id), face = scene.face || DEFAULT_EXPRESSION;
    if (!person || seen.has(person.id + face)) continue;
    seen.add(person.id + face); wants.push({ person, face });
  }
  await makeAhead(wants, who);
}

let installed = false;
export async function installOmniViewer(): Promise<void> {
  const host = risuHost();
  if (installed || !host?.registerButton || !host.getRootDocument) return;
  installed = true;
  const toggle = (from: ViewerFrom) => void (open ? closeViewer() : openViewer(from)).catch(error => dbg('viewer.toggle', { message: String(error) }, 'warn'));
  // 바로가기 (shortcuts.ts), each as its switch says; switched in 뷰어 settings, its button goes up or down at once.
  await loadViewerPrefs().catch(() => null);
  let allowed=viewerAllowed();
  await syncViewerShortcuts(host, toggle,allowed);
  subscribeViewerPrefs(previous => {
    void syncViewerShortcuts(host, toggle, allowed);
    void onReadingChange(previous).catch(error => dbg('viewer.reading', { message: String(error) }, 'warn'));
  });
  onConfigChange(()=>{
    if(allowed===viewerAllowed())return;
    allowed=viewerAllowed();
    void syncViewerShortcuts(host,toggle,allowed);
  });
  Reflect.set(globalThis, '__OMNI_STREAM_TICK__', onStreamTick);
  // Kept whether or not the viewer is open (hand): one opened during the stream shows what is done already.
  Reflect.set(globalThis, '__OMNI_VIEWER_PREVIEW__', (p: PreviewSlot) => { hand(p); void onPreview(p).catch(error => dbg('viewer.preview', { message: String(error) }, 'warn')); });
  // Taps on the viewer are not taps on the chat beneath (TTS lines, pink slots, message gestures, illustration presses),
  // nor are taps on Omni's controls floating over the chat (viewer-presence.ts).
  Reflect.set(globalThis, '__OMNI_VIEWER_COVERS__', (x: number, y: number) => (open && inside({ clientX: x, clientY: y }, rect)) || chatCovered(x, y));
  // A reply saved: its faces made ahead, and a viewer showing it as it streamed reads the saved one at once.
  await addChatOutputListener(() => { scheduleAhead(); endStream(); });
  // The reply on stage baked: read again, once (see rereadBaked).
  onMessageBaked(baked => { if (open && !streaming && baked.messageIndex === messageIndex) rereadBaked(); });
  // A sprite finished: the scene on screen may be waiting for it.
  // A picture finished (or a background drawn again): the scene may be waiting for it, and the stage looks again.
  // A picture made (or begun): the stage takes it up, faces and background. Only the stage: the whole scene
  // drawn again with it showed the picture up front anew, a blink at the reply's end where they are asked.
  subscribeSprites(() => { if (open) { bgFor = ''; void refreshStage().catch(error => dbg('viewer.sprites', { message: String(error) }, 'warn')); } });
  // The settings window closed (tools/vendor-patches: nx-close and the shell-gone watch): the stage reads what the
  // reader changed there, when the viewer sent them.
  Reflect.set(globalThis, '__OMNI_SETTINGS_CLOSED__', settingsClosed);
}
