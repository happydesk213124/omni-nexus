/**
 * The marks a block's tag stands between. `[[ ]]` is what blocks were always written in. The others are for a chat
 * whose other modules read `[word 8]` as their own: a bot's Lua took the `[inx8]` inside `[[inx8]]` for one of its
 * candidate labels and hid the message from there to its end, and Lua runs before any rule of ours can mask a tag.
 * Reading takes every pair whatever the setting says (old chats, a model that wrote the old marks anyway); the
 * setting (`card.stream_tag_bracket`) only chooses what the model is told to write and what a block is put back as.
 */
export const INLINE_BRACKETS = { square: ['[[', ']]'], math: ['⟦', '⟧'], percent: ['%%', '%%'], dollar: ['$$', '$$'], at: ['@@', '@@'] } as const;
export type InlineBracket = keyof typeof INLINE_BRACKETS;
export const inlineBracket = (value: unknown): InlineBracket =>
  Object.prototype.hasOwnProperty.call(INLINE_BRACKETS, String(value)) ? String(value) as InlineBracket : 'square';
/** A tag as written in `bracket`: inlineTag('math', '/inx8') is ⟦/inx8⟧. */
export const inlineTag = (bracket: InlineBracket, inner: string): string => INLINE_BRACKETS[bracket][0] + inner + INLINE_BRACKETS[bracket][1];
const literal = (text: string): string => text.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&');
/** Any opening mark, any closing mark, as regex source without a capture. The two of one tag need not be a pair. */
export const INLINE_OPEN = '(?:' + Object.values(INLINE_BRACKETS).map(pair => literal(pair[0])).join('|') + ')';
export const INLINE_CLOSE = '(?:' + Object.values(INLINE_BRACKETS).map(pair => literal(pair[1])).join('|') + ')';
const O = INLINE_OPEN, C = INLINE_CLOSE;

/** `[[inxN]]{shot JSON}[[/inxN]]`, in any of the marks above. Kept apart so message-body and inline-shots share it without a cycle. */
// Named backreferences: these sources are joined into larger alternations, where \1 would count another group.
export const POSITION_SOURCE = String.raw`${O}inx(\d{1,3}):(comic:)?(portrait|landscape|square|fixed)${C}`;
export const INLINE_SHOT_CLOSED_SOURCE = String.raw`${O}inx(?<inx>\d{1,3})${C}([\s\S]{0,12000}?)${O}\/inx\k<inx>${C}`;
/**
 * A block with no image yet (failed, cancelled, or 「이미지 바로 생성」 off): the same
 * JSON, marked `inxw`. It stays in the message as the slot itself; the chat draws
 * it as a pink spinner, a tap generates it, and requests never carry it.
 */
export const INLINE_WAIT_BLOCK_SOURCE = String.raw`${O}inxw(?<inxw>\d{1,3})${C}([\s\S]{0,12000}?)${O}\/inxw\k<inxw>${C}`;
/** Closed blocks, or an opening still streaming (it runs to the end of the text). */
export const INLINE_SHOT_MASK_SOURCE = String.raw`${INLINE_SHOT_CLOSED_SOURCE}|${O}inx\d{1,3}${C}[\s\S]*$`;
/**
 * `[[inxc]]{"new_characters":[…]}[[/inxc]]`: the people a reply introduces, written
 * before its story so they are on the roster before their first line. Never a slot.
 */
export const INLINE_CAST_CLOSED_SOURCE = String.raw`${O}inxc${C}([\s\S]{0,12000}?)${O}\/inxc${C}`;
// Open (still streaming, or never closed): only its own line, so a model that forgets
// the closing tag cannot take the story below it off the screen.
export const INLINE_CAST_MASK_SOURCE = String.raw`${INLINE_CAST_CLOSED_SOURCE}|${O}inxc${C}[^\n]*`;
/** `[[place:cafe, indoors, window]]`: a scene's place on a line of its own (see domain/viewer/place). Never read, never a scene. */
export const PLACE_MARKER_SOURCE = String.raw`\[\[place:([^\]\n]{1,300})\]\]`;
