import { illustrationsOn } from '../core/module-power';
import { activePovShare } from '../domain/character/pov-share';
import { underwearLabel, underwearPrompt } from '../domain/character/underwear';
import type { CharacterRecord } from '../core/types';
import { dbg } from '../core/debug';
import { risuHost } from '../core/host';
import { cleanText, sessionIdHash, stripCbs, writeSessionId } from '../core/util/text';
import { characterTriggers } from '../domain/character/roster';
import { liteImageCount, liteRoster } from '../domain/prompt/lite';
import { liteHistory, selectLiteCast } from './lite-cast';
import { propLabel, ensureCostumes } from '../domain/character/costume';
import { characterHasAppearance, formatWearStateForPrompt } from '../domain/character/tags';
import { comicGenOn } from '../domain/comic/kind';
import { effectiveComicLlmBatch, normalizeComicGenRatio } from '../domain/comic/params';
import { inlineBracket, inlineTag, INLINE_BRACKETS, type InlineBracket } from '../domain/prompt/inline-shot-pattern';
import { formatPrevLocationLine } from '../domain/tagging/location';
import { castInTexts, orderCast } from '../domain/tagging/recent-cast';
import { authorNoteSystemContent } from '../domain/tagging/session-note';
import { isOwnLlmRequest } from '../providers/llm/own-requests';
import { auditCues, lastCueAudit } from './cue-audit';
import { loadTaggerRoster } from './characters';
import { getConfig,onConfigChange } from './context';
import { loadEmotionData } from '../storage/emotion-store';
import { botReadEpoch, holdBot, holdReplyBot, keepBot, readOpenBot, type Bot } from '../storage/current-bot';
import { fetchHostLorebookEntries } from './lorefilter';
import { getPrompt } from './settings';
import { mainTaggerNotes } from './author-note-presets';
import { chatMainPicks, chatNoteSessionId, getSessionAuthorNote, rememberRecentCast, rosterWithSessionOutfits, sessionAuthorNoteLlmContent, sessionDrawnCast, sessionRecentCast } from './session-author-note';
import { collectAssetTagsForTagger, taggerRules, type TaggerArgs } from './tagger';
import { folderListForLlm, folderLooksReader } from './folders';
import { streamingFolderNote } from '../domain/character/create';

/**
 * Streaming tag generation (생성 옵션 → "Risu 메인 모델 메시지 스트리밍 중에 태그 생성").
 * The chat model writes `[[inxN]]{shot}[[/inxN]]` into its reply; this module
 * gives it the rules. Two parts, placed for prompt caching:
 *  - the rules, fixed until settings or prompts change, right after the first
 *    message (ahead of everything that varies per turn);
 *  - this chat's registered people: the bot's, and of the global ones only those this
 *    chat has (most recently named first, with their
 *    costumes and what they wear now) and previous place, before the last user turn.
 * Character descriptions and story lorebooks are not repeated: Risu already sends them.
 */
export const INLINE_RULES_MARK = '<OmniNexus type="rules">';
export const INLINE_STATE_MARK = '<OmniNexus type="state">';
const LEGACY_RULES_MARK = '# Omni Nexus · image shots in your reply';

function inlineSection(mark: typeof INLINE_RULES_MARK | typeof INLINE_STATE_MARK, body: string): string {
  return `${mark}\n${body}\n</OmniNexus>`;
}
// The people most recently named in this chat; the rest are far less likely in the next reply.
const ROSTER_LIMIT = 20;
// Replies read each turn for who was just named. Older ones live on in the remembered order.
const RECENT_REPLIES = 2;
// Messages, of either side, read for the global characters this chat has named.
const STORY_MESSAGES = 40;
// How long a chat request may wait for this chat's roster before going without it.
const STATE_BUDGET_MS = 2500;

export function inlineTagsOn(): boolean {
  const card = getConfig().card;
  return card?.stream_inline_tags === true && illustrationsOn(card);
}

function imageRange(): { min: number; max: number } {
  const card = getConfig().card;
  const min = Math.max(1, Number(card.image_min ?? 1) || 1);
  return { min, max: Math.max(min, Number(card.image_max ?? 3) || 3) };
}

/** `bracket`: the marks the tags are written in (card.stream_tag_bracket). `[[ ]]` gives the text as it always was. */
export function blockRules(min: number, max: number, castFirst = false, costumes = false, bracket: InlineBracket = 'square'): string {
  const count = min === max ? `exactly ${max}` : `between ${min} and ${max}`;
  const tag = (inner: string) => inlineTag(bracket, inner);
  return [
    // Sent with every chat request: each rule in as few words as it takes.
    'Write the story at its natural length and detail, independently of image count. Choose illustrations as appropriate for Omni Nexus:',
    `- Write ${count} blocks per reply. Each image is one block on its own line, right after the line it shows: ${tag('inx1')}{...}${tag('/inx1')}, numbered 1, 2, 3… per reply.`,
    // Models drop the closing tag now and then; an unclosed block is no block and never drawn.
    `- Always close every block with its own closing tag, same number, right after its JSON's final }: ${tag('inx2')}{...}${tag('/inx2')}. A block without its ${tag('/inxN')} is discarded and never drawn.`,
    // Another module in this chat reads square brackets as its own: a model that falls back to them loses the slot.
    ...bracket === 'square' ? [] : [`- The tags are written with ${INLINE_BRACKETS[bracket][0]} and ${INLINE_BRACKETS[bracket][1]} exactly as shown, never with [[ ]].`],
    '- A block is ONE shot as raw JSON: one scenes[].shots[] item from the format below plus "place" (its place tags). No "line" or "paragraph": the block\'s position is the image\'s.',
    // The cast block registers people before their first line is even streamed, so
    // their portraits and voices can be ready when they speak; it draws nothing.
    ...castFirst ? [`- Open every reply, before any story text, with ONE cast block on its own line: ${tag('inxc')}{"place":"...","new_characters":[...]${costumes ? ',"new_costumes":[...]' : ''}}${tag('/inxc')}. "place": where the reply opens, as a shot's place. "new_characters": anyone in this reply who is new (not registered below, or listed as missing looks); [] when nobody is.${costumes ? ' "new_costumes": any outfit or form someone puts on for the first time in this reply; omit it when there is none.' : ''} Whatever it registers is not registered again.`] : [],
    `- A person who is new, or listed below as missing looks, gets "new_characters" (and "new_costumes" when costumes are on) in the first block that shows them${castFirst ? ', unless the cast block already has them' : ''}. Registered people keep their exact names.`,
    '- Double-quoted JSON only, no markdown or comments. Never put a block inside dialogue quotes, code, a status panel or thinking. Never mention the blocks; the story stays exactly as it would be without them.',
    'The rules below were written for a separate tagging step returning one JSON object for a numbered message. Here they only describe what goes inside a block; anything about a single object, L numbers, line or paragraph does not apply.',
  ].join('\n');
}

/**
 * 감정 에셋's 코스튬별 에셋: a spoken cue names the costume its speaker wears, by the number the costume list gives
 * it (`이름_2`), for the viewer's faces and the voice; the default one is the plain name, as cues always were.
 */
export const COSTUME_CUE_RULE = '- In a spoken cue line (Name (delivery): "Dialogue"), a registered character wearing a costume other than [0] gets its number right after their usual name: Name_2 (delivery): "Dialogue" for the costume listed as [2]; in [0], the plain Name. A costume registered in this reply has no number yet: write its name, Name_idol_dress.';
/**
 * 감정 에셋's 기본 nude: a spoken cue names a speaker who is naked (`이름_nude`), for the viewer's nude faces. Whoever
 * written as under 18 (underage.ts) is shown dressed whatever the cue says (omni-viewer.ts, nudeForbidden).
 */
export const NUDE_CUE_RULE = '- In a spoken cue line, a character completely naked at that moment gets _nude right after the name instead of any costume number: Name_nude (delivery): "Dialogue". Only while fully naked; partly undressed or dressed again, the name as usual.';

/** The fixed part. Same settings and prompts give the same text, byte for byte. */
export async function inlineTagRules(mainNote: string | string[] | null = null): Promise<string> {
  const card = getConfig().card;
  const { min, max } = imageRange();
  const withMain = comicGenOn(card) && normalizeComicGenRatio(card.comic_gen_ratio) > 0 && effectiveComicLlmBatch(card) === 'with_main';
  const comicNote = withMain ? cleanText(card.comic_author_note, 8000) : '';
  // Spoken cues drive voice and viewer selection independently of the image prompt format.
  const emotion = (await loadEmotionData().catch(() => null))?.settings;
  const cues = [
    card.costume === true && emotion?.costumes === true ? COSTUME_CUE_RULE : '',
    emotion?.nude === true ? NUDE_CUE_RULE : '',
  ];
  const bracket = inlineBracket(card.stream_tag_bracket);
  const mark = (key: string) => inlineTag(bracket, key);
  const body = [
    card.lite_mode
      ? `Keep the story full length. Image count: ${liteImageCount(min,max)}. Put each on its own line after the moment shown. Number from 1: ${mark('inx1')}{shot JSON}${mark('/inx1')}. Match closing numbers. No markdown.`
      : blockRules(min, max, card.stream_inline_cast_first !== false, card.costume === true, bracket),
    ...cues,
    await taggerRules(card, { imageMin: min, imageMax: max, inline: true }),
    authorNoteSystemContent("Global Author's Note", await getPrompt('global_author_note')),
    // This chat's own pick of the main note's presets (or its bot's, read with the chat state), else 프롬프트's note.
    authorNoteSystemContent("Author's Note", mainNote ?? await mainTaggerNotes({}, {}, card.lite_mode)),
    !card.lite_mode && comicNote ? `# Priority: Comic author's note\n${comicNote}\nIf this conflicts with earlier rules, follow this note (except never emit comic/manga/hatching/thick outlines). Put the page on comic_page, not on the shot root.` : '',
  ].filter(Boolean).map(part => stripCbs(part)).join('\n\n');
  return inlineSection(INLINE_RULES_MARK, body);
}

export interface InlineScope { sessionId?: unknown; characterId?: unknown; chatId?: unknown; recent?: unknown; story?: unknown; user?: string }

const texts = (value: unknown): string[] => Array.isArray(value) ? value.map(text => String(text ?? '')) : [];

/**
 * Only this chat's people are listed: their name in the list is enough for the model to write them in, so a list of
 * everyone the bot ever met made every new chat the old story's cast again (and a global character, kept for any bot,
 * an extra in all of them). A person is this chat's once named in its last messages (the greeting too), drawn in it,
 * or in the order it remembers (named before its last messages); the active persona always belongs. Someone saved the model brings back unlisted is written as new, and keeps the saved looks
 * (mergeRosterFromTagged's keepSavedLooks): no second costume.
 */
function withoutAbsentCast(roster: CharacterRecord[], story: string[], note: unknown, remembered: readonly string[]): CharacterRecord[] {
  const named = new Set([...castInTexts([story.join('\n')], roster), ...remembered]), drawn = sessionDrawnCast(note);
  return roster.filter(char => {
    const id = cleanText(char.id || char.name, 200);
    return char.persona_active === true || named.has(id) || drawn.has(id);
  });
}

function rosterLine(char: CharacterRecord, withCostumes: boolean, uw: boolean): string {
  const aliases = characterTriggers(char).filter(name => name !== char.name).slice(0, 6);
  const head = `- ${cleanText(char.name, 120)}${aliases.length ? ` (also: ${aliases.join(', ')})` : ''}`;
  const label = underwearLabel(char, uw);
  if (!characterHasAppearance(char)) return [`${head} — looks missing: give full looks in new_characters`, label].filter(Boolean).join(' | ');
  const { costumes, active_costume } = ensureCostumes(char);
  const worn = costumes[active_costume], wear = formatWearStateForPrompt(char.wear_state);
  // Show only the equipment choices alongside each outfit, not the full looks.
  const catalog = withCostumes && costumes.length > 1 ? costumes.map((c, i) =>
    [`${c.name}[${i}]`, cleanText(c.note, 60), propLabel(c.accessories)].filter(Boolean).join(' ')).join('; ') : '';
  return [`${head} — ${char.persona_active ? "the user's persona, looks saved" : 'looks saved'}`, catalog ? `costumes: ${catalog}` : propLabel(worn?.accessories || char.accessories), label,
    withCostumes && worn && active_costume > 0 ? `wearing ${worn.name}[${active_costume}]` : '', wear !== 'clothed' ? `wear_state=${wear}` : ''].filter(Boolean).join(' | ');
}

/** The varying part for one chat: who is registered (most recently named first), where the last image was, this chat's note. */
export async function inlineTagState(scope: InlineScope): Promise<string> {
  const characterId = cleanText(scope.characterId, 200), chatId = cleanText(scope.chatId, 200);
  const sessionId = writeSessionId({ sessionId: scope.sessionId, characterId });
  if (!sessionId) return '';
  const noteId = chatNoteSessionId(sessionId, { character_id: characterId, chat_id: chatId });
  let roster = await loadTaggerRoster({ sessionId, unifiedSessionId: sessionId, characterId });
  const note = noteId ? await getSessionAuthorNote(noteId).catch(() => null) : null;
  if (note) roster = rosterWithSessionOutfits(roster, note);
  // 폴더 공통 태그: the streaming model writes its shots from these looks, so it sees what a shot will be drawn with.
  const folderLooks = await folderLooksReader(characterId);
  roster = folderLooks(roster);
  roster = roster.filter(char => cleanText(char.name, 200));
  const recent = texts(scope.recent);
  const card = getConfig().card;
  const location = formatPrevLocationLine((note as { location?: unknown } | null)?.location ?? '');
  if (card.lite_mode) {
    const listed = await selectLiteCast(roster, noteId, note, { user: scope.user, recent, story: texts(scope.story) }, '', card.stream_roster_all === true);
    const sessionNote = noteId ? await sessionAuthorNoteLlmContent(noteId, { roster, listed: listed.filter(char => characterHasAppearance(char)) }) : '';
    return [liteRoster(listed, card, '', folderLooks, sessionNote.includes('Series hints for new_characters only:')), location, sessionNote].filter(Boolean).join('\n');
  }
  const remembered = noteId ? await sessionRecentCast(noteId) : [];
  // 저장된 캐릭터 목록 전부 보내기 (card.stream_roster_all): everyone with saved looks is listed, whether this chat has
  // met them or not. The cost is known and the user's to take: a name in the list is a name the model writes in.
  const everyone = getConfig().card?.stream_roster_all === true;
  const present = withoutAbsentCast(roster, [...texts(scope.story), ...recent], note, remembered);
  roster = everyone ? roster.filter(char => present.includes(char) || characterHasAppearance(char)) : present;
  if (noteId) {
    const order = orderCast(roster, castInTexts(recent, roster), remembered);
    // Only this chat's people are remembered as its cast: with the whole saved list sent, the others are not made
    // part of the chat by having been listed (switching the option off again must give the short list back).
    const here = new Set(present.map(char => cleanText(char.id || char.name, 200)));
    rememberRecentCast(noteId, order.map(char => cleanText(char.id || char.name, 200)).filter(id => here.has(id)));
    roster = order;
  }
  // The user is in every chat, however long since anyone named them.
  roster = [...roster.filter(char => char.persona_active), ...roster.filter(char => !char.persona_active)];
  const withCostumes = getConfig().card?.costume === true;
  const uw = getConfig().card.underwear_enabled === true;
  const listed = roster.slice(0, ROSTER_LIMIT);
  const personas = listed.filter(char => char.persona_active);
  const viewerExample = activePovShare(getConfig().card) && personas.length === 1
    ? `User POV example (hands visible): ${JSON.stringify({ name: cleanText(personas[0]!.name, 120), frame: 'hands, pov' })}. Adapt frame to the scene.`
    : '';
  // This chat's outfits leave out whoever a line above already dresses (a line of missing looks dresses nobody).
  const sessionNote = noteId ? await sessionAuthorNoteLlmContent(noteId, { roster, listed: listed.filter(char => characterHasAppearance(char)) }) : '';
  const people = listed.map(char => rosterLine(char, withCostumes, uw));
  // 폴더 메모: the folders with one, so a person this reply registers can be filed. None, no line.
  const folders = await folderListForLlm(sessionId, characterId);
  if (!people.length && !location && !sessionNote && !folders.length) return '';
  return [
    people.length ? `Registered characters, most recently in the story first (reuse these exact names in "characters"; never repeat a saved one in new_characters; pick a listed costume instead of registering the same look again).${everyone ? ' The list is everyone saved, not who is present: bring one in only when the story itself does.' : ''} Unless a line says otherwise: ${withCostumes ? 'costume default[0], ' : ''}wear_state=clothed.\n${people.join('\n')}` : '',
    viewerExample,
    underwearPrompt(listed, uw),
    folders.length ? streamingFolderNote(folders) : '',
    location,
    sessionNote,
  ].filter(Boolean).join('\n\n');
}

/** The chat open in Risu now, with its last replies (newest first), and the bot it was read off. */
async function liveScope(): Promise<{ scope: InlineScope; bot: Bot } | null> {
  const host = risuHost();
  const [bot, rawChatIndex] = await Promise.all([readOpenBot(), typeof host?.getCurrentChatIndex === 'function' ? host.getCurrentChatIndex() : null]);
  if (!bot) return null;
  const character = bot.char as { name?: unknown; description?: unknown; desc?: unknown; personality?: unknown; chatPage?: unknown; chats?: unknown };
  const chats = Array.isArray(character.chats) ? character.chats as Array<{ id?: unknown; chatId?: unknown; name?: unknown; message?: unknown }> : [];
  const chatIndex = Number(rawChatIndex ?? character.chatPage) || 0;
  const chat = chats[chatIndex];
  const characterId = cleanText(bot.id, 200), chatId = cleanText(chat?.id || chat?.chatId, 200);
  if (!characterId || !chatId) return null;
  const messages = Array.isArray(chat?.message) ? chat!.message as Array<{ role?: unknown; data?: unknown }> : [];
  const history = getConfig().card.lite_mode ? liteHistory(messages) : {
    recent: messages.filter(m => m?.role === 'char').slice(-RECENT_REPLIES).reverse().map(m => String(m.data ?? '')),
    story: messages.slice(-STORY_MESSAGES).map(m => String(m.data ?? '')),
  };
  const sessionId = `risu_${sessionIdHash(`${characterId}|${chatId}`)}`;
  requested = { at: Date.now(), scope: { nextIndex:messages.length, sessionId, characterId, chatId, charIndex: bot.index, chatIndex,
    characterName: String(character.name ?? ''), chatName: String(chat?.name ?? ''),
    character: { name: String(character.name ?? ''), description: String(character.description ?? character.desc ?? ''), personality: String(character.personality ?? '') } } };
  return { scope: { sessionId, characterId, chatId, ...history }, bot };
}

let lastScope: InlineScope | null = null;
// Cache only the picks. Global drafts and shared presets can change without switching chat.
let state: { key: string; text: string; main: Awaited<ReturnType<typeof chatMainPicks>> | null } = { key: '', text: '', main: null };
let refreshing: Promise<void> | null = null;
const scopeKey = (scope: InlineScope) => JSON.stringify([!!getConfig().card.lite_mode, cleanText(scope.sessionId, 200), cleanText(scope.characterId, 200), cleanText(scope.chatId, 200)]);
/**
 * The chat a chat request was last built for, as the streaming runtime's reply address needs it (ids, indices, the
 * bot's name, description and personality, read for this very request): with it, finding the streaming reply reads
 * only that chat, not the whole bot again (stream-keyword-runtime's omniCaptureKeywordTarget). Half an hour at most.
 */
interface RequestScope {
  nextIndex?: number;
  sessionId: string; characterId: string; chatId: string; charIndex: number; chatIndex: number; characterName: string; chatName: string;
  character: { name: string; description: string; personality: string };
}
let requested: { at: number; scope: RequestScope } | null = null;
function requestScope(): RequestScope | null {
  return requested && Date.now() - requested.at < 30 * 60_000 ? requested.scope : null;
}

/**
 * Rebuilds the chat state, for the given chat or (null) the one open in Risu.
 * Every chat request waits for it within a budget, so it is read fresh each turn.
 */
export function refreshInlineTagState(scope: InlineScope | null = lastScope, user?: string): Promise<void> {
  if (!inlineTagsOn()) return Promise.resolve();
  const task = (refreshing ?? Promise.resolve()).catch(() => {}).then(async () => {
    const epoch = botReadEpoch();
    const live = scope ? null : await liveScope().catch(error => { dbg('inline-tags.chat', { message: String(error) }, 'warn'); return null; });
    const target = scope ?? live?.scope;
    if (!target) return;
    if (user && live) target.user = user;
    // A reply is about to be asked of this bot: the copy just read is the reply's, to its end (current-bot's
    // holdReplyBot). Its first picture read the whole bot again, and its end five times more.
    if (live) { holdReplyBot(live.bot.id); keepBot(live.bot, epoch); }
    lastScope = target;
    const key = scopeKey(target);
    // The bot just read, held while the state is built: its rosters and this chat's note are read off it, with no
    // directory of every bot and no second copy (each of them read the whole bot again before).
    // The main note's pick is read off the same bot (this chat's note, then the bot's own note).
    const noteId = chatNoteSessionId(target.sessionId, { character_id: cleanText(target.characterId, 200), chat_id: cleanText(target.chatId, 200) });
    const [text, main] = await holdBot(live?.bot ?? null, async () => [
      await inlineTagState(target).catch(error => { dbg('inline-tags.state', { message: String(error) }, 'warn'); return ''; }),
      await chatMainPicks(noteId, getConfig().card.lite_mode).catch(() => null),
    ] as const).catch(() => ['', null] as const);
    if (lastScope && scopeKey(lastScope) === key) state = { key, text, main };
  });
  refreshing = task;
  void task.finally(() => { if (refreshing === task) refreshing = null; });
  return task;
}

/**
 * 「에셋 메타데이터 참고」: the reply tagger reads the bot's asset NAI metadata for
 * people the roster has no looks for (`collectAssetTagsForTagger` keeps only those);
 * the streaming chat model gets the same block in its chat state. It is collected
 * beside the roster within the same budget; a read that runs over sends this bot's
 * last block instead and finishes for the next turn (asset tags are cached per asset).
 */
export const INLINE_ASSET_META_MARK = "# NovelAI asset looks";
export const inlineAssetMetaOn = (): boolean => getConfig().card?.stream_inline_asset_meta !== false;
const assetMeta = new Map<string, string>();
/** The reply tagger's own collector; tests swap it for a canned or slow block. */
export const inlineAssetMetaSource = { collect: async (request: TaggerArgs): Promise<string> => (await collectAssetTagsForTagger(request, { withPreviews: false }))?.block || '' };
let assetMetaTask: { key: string; done: Promise<string> } | null = null;
export function assetMetaText(block: string): string {
  return block ? `${INLINE_ASSET_META_MARK}\nNot registered with looks yet. When one of them appears, write their looks in new_characters from these tags (read from this bot's own images):\n${block}` : '';
}
function refreshAssetMeta(scope: InlineScope, text: string): Promise<string> {
  const characterId = cleanText(scope.characterId, 200), sessionId = writeSessionId({ sessionId: scope.sessionId, characterId });
  if (!characterId || !sessionId) return Promise.resolve('');
  const key = JSON.stringify([characterId, sessionId, text]);
  if (assetMetaTask?.key === key) return assetMetaTask.done;
  const done = (async () => {
    const lorebook = await fetchHostLorebookEntries();
    const request = { session_id: sessionId, unified_session_id: sessionId, character_id: characterId, lorebook, assistant_text: text } as TaggerArgs;
    const block = assetMetaText(cleanText(await inlineAssetMetaSource.collect(request), 12000));
    assetMeta.set(characterId, block);
    while (assetMeta.size > 8) assetMeta.delete(assetMeta.keys().next().value!);
    return block;
  })().catch(error => { dbg('inline-tags.asset-meta', { message: String((error as Error)?.message || error) }, 'warn'); return assetMeta.get(characterId) || ''; });
  assetMetaTask = { key, done };
  return done;
}
const lastUserText = (messages: OpenAIChat[]): string => {
  for (let i = messages.length - 1; i >= 0; i--) if (messages[i]?.role === 'user' && typeof messages[i]!.content === 'string') return messages[i]!.content as string;
  return '';
};

/** Pure placement: rules after the first message, state before the last user turn. */
export function placeInlineTagPrompts(messages: OpenAIChat[], rules: string, stateText: string): OpenAIChat[] {
  if (!rules || messages.some(row => typeof row?.content === 'string' &&
    (row.content.startsWith(INLINE_RULES_MARK) || row.content.startsWith(LEGACY_RULES_MARK)))) return messages;
  const out = [...messages];
  out.splice(Math.min(1, out.length), 0, { role: 'system', content: rules });
  if (stateText) {
    let last = -1;
    for (let i = out.length - 1; i >= 0; i--) if (out[i]!.role === 'user') { last = i; break; }
    // Asset looks can arrive after the roster, or be the only state available.
    out.splice(last >= 0 ? last : out.length, 0, { role: 'system', content: inlineSection(INLINE_STATE_MARK, stateText) });
  }
  return out;
}

/**
 * What the settings row shows under the switch: whether Risu accepted the hook,
 * and what the last request it called us for got. Without it a refused
 * permission and a skipped request look the same: nothing in the prompt.
 */
export interface InlineTagStatus { registered: 'yes' | 'no' | 'pending'; lastAt: number; last: string }
const status: InlineTagStatus = { registered: 'pending', lastAt: 0, last: '' };
export const inlineTagStatus = (): InlineTagStatus => ({ ...status });
function noteRequest(text: string): void {
  status.lastAt = Date.now(); status.last = text;
  dbg('inline-tags.request', { message: text });
}

// Original Risu keeps a plugin's request hooks across a plugin reload (it clears
// providers and edit hooks, not replacers), so an earlier instance of this plugin
// may still be called. Once unloaded it must step aside.
let disposed = false;
// Settings load lazily (the UI's first request boots the bridge). A chat request
// can come first; it must not read the defaults as the user's switch.
let settingsReady: () => Promise<unknown> = async () => {};

export function positionRules(): string {
  const card = getConfig().card, {min,max} = imageRange();
  const mark = (key:string) => inlineTag(inlineBracket(card.stream_tag_bracket),key);
  const ratio = comicGenOn(card) ? normalizeComicGenRatio(card.comic_gen_ratio) : 0;
  const comic = card.comic_aspect && card.comic_aspect !== 'llm' ? card.comic_aspect : 'portrait';
  const shot = mark('inx1:' + (card.auto_aspect ? 'portrait' : 'fixed'));
  const page = mark((ratio===100 ? 'inx1' : 'inx2') + ':comic:' + comic);
  return inlineSection(INLINE_RULES_MARK, [
    'Place '+(min===max ? min : min+'–'+max)+' illustration markers on separate lines immediately after the moments to draw. Number from 1 in story order. Keep the story length independent of image count.',
    ratio<100 ? 'Illustration: '+shot+(card.auto_aspect ? ' (choose portrait, square or landscape).' : ' (always fixed).') : '',
    ratio ? 'Comic pages: about '+ratio+'% of markers. Use '+page+(card.comic_aspect==='llm' ? ' (choose portrait, square or landscape).' : '.') : '',
    'Only these short marks in the story. Another model writes image tags. No JSON, closing marks or markers in reasoning.',
  ].filter(Boolean).join('\n'));
}

async function beforeRequest(messages: OpenAIChat[], mode: string): Promise<OpenAIChat[]> {
  try {
    if (disposed) return messages;
    await settingsReady().catch(() => {});
    if(getConfig().card.power===false)return messages;
    // The only hook that sees the chat model's prompt: also note which of our instructions made it in.
    if (mode === 'model' && Array.isArray(messages) && !isOwnLlmRequest(messages)) auditCues(messages);
    const card = getConfig().card;
    if (card.omni_helper_prompt && illustrationsOn(card) && mode==='model' && messages?.length && !isOwnLlmRequest(messages)) {
      const live = await liveScope().catch(()=>null);
      if (!illustrationsOn(getConfig().card) || !getConfig().card.omni_helper_prompt) return messages;
      const arm = Reflect.get(globalThis,'__OMNI_ARM_SLOTS__');
      if (typeof arm==='function') void Promise.resolve(arm(live ? requestScope()?.nextIndex : undefined,card)).catch(()=>{});
      return placeInlineTagPrompts(messages,positionRules(),'');
    }
    if (!inlineTagsOn()) {
      if (mode === 'model') noteRequest(!illustrationsOn(getConfig().card) ? 'off · illustrations' : `off · switch (${String(getConfig().card?.stream_inline_tags)})`);
      return messages;
    }
    // Only the chat model's own reply; never our tagger borrowing that model.
    const skip = mode !== 'model' ? `mode ${mode}` : !Array.isArray(messages) || !messages.length ? 'no messages' : isOwnLlmRequest(messages) ? 'own tagger call' : '';
    // A provider plugin that rebuilds the prompt from its own preset, or the
    // bot's own request trigger, can still drop what was inserted here.
    if (skip) { if (mode === 'model') noteRequest(`skipped · ${skip}`); return messages; }
    // Read this chat now: who is registered changes with every reply's blocks, and
    // the user may have switched chats. A slow host sends the rules without the state.
    const budget = new Promise<false>(r => setTimeout(() => r(false), STATE_BUDGET_MS));
    const live = await Promise.race([refreshInlineTagState(null, getConfig().card.lite_mode ? lastUserText(messages) : undefined).then(() => true), budget]);
    // The chat's own pick of the main note is the one last read for this chat, in time or not: with a slow host the
    // rules were written with 프롬프트's note for that one request, another text at the head of the request, and
    // the whole chat after it was read anew (and again at the next request, back to the chat's note).
    if (!inlineTagsOn()) return messages;
    const arm = Reflect.get(globalThis,'__OMNI_ARM_SLOTS__');
    if (typeof arm === 'function') void Promise.resolve(arm(live ? requestScope()?.nextIndex : undefined,getConfig().card))
      .catch(error=>dbg('inline.signal',{message:String(error)},'warn'));
    const known = lastScope && state.key === scopeKey(lastScope);
    const rules = await inlineTagRules(known && state.main ? await mainTaggerNotes(...state.main, getConfig().card.lite_mode) : null), stateText = live && lastScope && state.key === scopeKey(lastScope) ? state.text : '';
    // Who the user just named, and who the last replies named, decide which assets are read.
    let assetText = '';
    if (live && lastScope && inlineAssetMetaOn()) {
      const scope = lastScope, characterId = cleanText(scope.characterId, 200);
      const text = [lastUserText(messages), ...(Array.isArray(scope.recent) ? scope.recent.map(String) : [])].join('\n').slice(0, 16000);
      assetText = await Promise.race([refreshAssetMeta(scope, text), budget.then(() => assetMeta.get(characterId) || '')]);
    }
    if (!inlineTagsOn()) return messages;
    const placed = placeInlineTagPrompts(messages, rules, [stateText, assetText].filter(Boolean).join('\n\n'));
    noteRequest(placed === messages ? 'already present' : `inserted · rules ${rules.length} chars, chat state ${stateText.length} chars${assetText ? `, asset looks ${assetText.length} chars` : ''}${live ? '' : ' (chat not read in time)'}`);
    return placed;
  } catch (error) {
    dbg('inline-tags.request', { message: String((error as Error)?.message || error) }, 'warn');
    return messages;
  }
}

let installed = false;
export async function installInlineTags(opts: { ready?: () => Promise<unknown> } = {}): Promise<void> {
  if (installed) return;
  installed = true;
  if (opts.ready) settingsReady = opts.ready;
  // The frozen UI names the open chat here each time it looks it up again: about once a second while a reply is
  // written (every scroll of the chat following it asks). Each call rebuilt the whole chat state: the bot read whole
  // three times over, one after another, and the calls queued behind each other for as long as the reply took.
  // Nothing reads that state before the next request, which builds it itself (beforeRequest). So only a chat not
  // named before is looked at here.
  let hinted = '';
  const hint = (scope: InlineScope): void => { const key = scopeKey(scope); if (key === hinted) return; hinted = key; void refreshInlineTagState(scope); };
  Reflect.set(globalThis, '__OMNI_INLINE_TAGS__', { scope: hint, status: inlineTagStatus, cues: lastCueAudit, requestScope });
  const host = risuHost();
  if (typeof host?.addRisuReplacer !== 'function') { status.registered = 'no'; dbg('inline-tags.replacer', { message: 'unavailable on this Risu' }, 'warn'); return; }
  // Risu asks for the 'replacer' permission here; a refusal registers nothing and
  // says nothing. The call itself resolving is all we can observe.
  let attached=false, tail=Promise.resolve();
  const sync=()=>tail=tail.catch(()=>{}).then(async()=>{
    const wanted=!disposed && getConfig().card.power!==false;
    if(wanted===attached)return;
    if(wanted)await host.addRisuReplacer!('beforeRequest',beforeRequest);
    else if(host.removeRisuReplacer)await host.removeRisuReplacer('beforeRequest',beforeRequest);
    else return;
    attached=wanted;
    status.registered=attached?'yes':'no';
  });
  const stop=onConfigChange(()=>{void sync().catch(error=>dbg('inline.hook',{message:String(error)},'warn'));});
  await sync();
  if (typeof host.onUnload === 'function') await host.onUnload(() => { disposed=true;stop();return sync(); });
  dbg('inline-tags.replacer', { message: 'registered' });
}
