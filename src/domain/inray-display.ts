import { POSITION_SOURCE } from './prompt/inline-shot-pattern';
/**
 * Display-only rewrite for baked Inray tokens.
 * Stored chat stays `[[@inray::cardId::inxshot_…::width::height]]`; this regex is what the
 * user sees (center, fold / refresh / fullscreen). Size follows the image —
 * a forced 2:3 box made portraits taller than the chat.
 */
import { imageHistoryControls, imageHistoryCss } from './gallery/history-overlay';
import { INLINE_CLOSE as C, INLINE_OPEN as O } from './prompt/inline-shot-pattern';
import { ASPECT_ALIASES, ASPECT_SIZES, slotRestSize, type ShotAspect } from './nai-meta/aspect';
import { normalizeComicAspect } from './comic/aspect';
import type { NaiSettings } from '../core/types';
export const INRAY_DISPLAY_MODULE_ID = 'inlay-inray-display';
export const INRAY_DISPLAY_MODULE_NS = 'inlay.inray_display';
export const INRAY_DISPLAY_MODULE_NAME = '⚛️Omni Nexus 디스플레이';
export const INRAY_DISPLAY_SCRIPT_COMMENT = 'inray-shot-display';

/** Capture card id, asset name and optional intrinsic width/height (legacy compatible). */
// Generated token fields are bounded, and never cross another '[' while incomplete.
export const INRAY_DISPLAY_IN = '\\[\\[@inray::([^:\\[\\]]{1,256})::(inxshot_[^:\\[\\]]{1,2048})(?:::([0-9]{1,6})::([0-9]{1,6}))?(?:_[rs][0-9]{1,9})?(?:_pin)?\\]\\]';

/**
 * `$1` = card id, `$2` = gallery asset name, `$3`/`$4` = intrinsic width/height.
 * After regex, Risu CBS turns `{{raw::$2}}` into a file URL (official path form).
 * `folded` writes `checked` so the host starts collapsed (top peek, not hidden).
 */
export function chatImageSizeStyle(value: unknown = 100): string {
  const n = Math.round(Number(value));
  const scale = Math.max(25, Math.min(200, Number.isFinite(n) && n > 0 ? n : 100));
  return `width:min(${Math.min(100, scale)}%,var(--inray-desktop-width,100%));height:auto;max-width:100%;max-height:none`;
}

// Every frame that carries --inray-native-width must be listed: the waiting slot drops
// data-inray-spinner for data-inray-wait, and unlisted it filled the chat width on desktop.
export function chatImageResponsiveCss(): string {
  return '@media(min-width:601px){[data-inray-history-host],[data-inray-spinner],[data-inray-wait],[data-inlay-inline-stack]{--inray-desktop-width:var(--inray-native-width,100%)}}';
}

/** Identical capped frame for the loading SVG and the unloaded final image. */
export function chatImageFrameStyle(width: string, height: string, scalePct: unknown = 100): string {
  const scale = Math.max(25,Math.min(200,Number(scalePct)||100))/100;
  return chatImageSizeStyle(scalePct) + `;--inray-native-width:calc(min(${width}px,640px,calc(780px * ${width} / ${height})) * ${scale});aspect-ratio:${width}/${height}`;
}

/**
 * The one stylesheet every picture, spinner and waiting slot is drawn with.
 *
 * It used to ride in front of each of them, inside the message. Risu scopes a message's `<style>` every time it
 * draws the message (the CSS parsed, a selector parser run over each selector, the sheet written out again):
 * about 3 ms for this sheet on a PC, per picture, per draw, so a reply with four pictures cost 13 ms for the same
 * rules four times over, and every later rule's pass over the message walked the copies again. The rules in
 * `inrayDisplayOut` and its kin still say what a picture looks like (and the layout tests draw them so); the
 * module holds them without the sheet (`moduleRule`), the sheet once in its `backgroundEmbedding`, and the plugin
 * keeps a ready-scoped copy in the page (image-ui/display-css).
 */
export function chatDisplayCss(scalePct: unknown = 100): string {
  return [
    '.inray-shot[data-inlay-inline-shot]{position:relative;display:block;width:100%;max-width:100%;margin:10px auto;box-sizing:border-box;text-align:center;overflow-anchor:none;contain:layout}',
    `.inray-shot[data-inlay-inline-shot] img{display:block;${chatImageSizeStyle(scalePct)};margin:0 auto;object-fit:contain;border-radius:10px}`,
    '.inray-clip{position:relative;display:block;width:100%;max-width:100%;overflow:hidden;border-radius:10px;transition:max-height .42s cubic-bezier(.4,0,.2,1)}',
    '.inray-clip img{min-height:0}',
    // A picture Risu draws from its inlay storage (inlayImageDisplayScript): its own <img>, which fills the plane as
    // ours does. Risu's placeholder stands in the same plane while the picture is fetched.
    '.inray-shot[data-inlay-inline-shot] .inray-clip .inray-image-plane>img:not(.inray-shot-img){width:100%;height:auto;max-width:100%;max-height:none}',
    '.inray-image-plane>.risu-inlay-placeholder{position:absolute;inset:0;min-height:0!important;border-radius:10px}',
    '.inray-clip:has(img[width=""]){width:100%!important;max-width:100%!important;max-height:none!important;aspect-ratio:auto!important}',
    '.inray-shot[data-inlay-inline-shot] .inray-clip img[width]:not([width=""]){width:100%;height:auto;max-width:100%;max-height:none}',
    '.inray-fold-cb{position:absolute;width:0;height:0;opacity:0;pointer-events:none}',
    '.inray-shot .inray-fold-cb:checked~.inray-clip{max-height:4.5em!important}',
    '.inray-fold-cb:checked~.inray-clip::after{content:"";position:absolute;left:0;right:0;bottom:0;height:1.6em;pointer-events:none;background:linear-gradient(transparent,rgba(8,10,16,.45))}',
    '.inray-bar{position:absolute;top:8px;right:8px;z-index:3;display:flex;flex-wrap:wrap;max-width:calc(100% - 16px);gap:4px;opacity:0;transition:opacity .15s}',
    '.inray-shot[data-inlay-inline-shot]:hover .inray-bar,.inray-shot[data-inlay-inline-shot]:focus-within .inray-bar,.inray-fold-cb:checked~.inray-clip .inray-bar{opacity:1}',
    '.inray-fold,.inray-fs,.inray-refresh,.inray-fav,.inray-del{width:40px;height:40px;padding:0;border:1px solid rgba(255,255,255,.2);border-radius:10px;background:rgba(15,20,30,.65);color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:20px;line-height:1;box-shadow:none}',
    '.inray-fold:hover,.inray-fs:hover,.inray-refresh:hover,.inray-fav:hover,.inray-del:hover{background:rgba(65,55,90,.85)}',
    // ⭐ grey until the plugin has said it is a favourite (it reads the list on press).
    '.inray-fav{filter:grayscale(1)}.inray-fav[x-inray-fav-on="1"]{filter:none;background:rgba(251,191,36,.28);border-color:rgba(251,191,36,.6)}',
    '.inray-del{position:absolute;left:8px;bottom:8px;z-index:3;width:auto;min-width:40px;padding:0 10px;font-size:18px;opacity:0;transition:opacity .15s}.inray-del::before{content:"✕"}',
    '.inray-del[x-inray-del-armed="1"]{background:#b91c1c;border-color:#fca5a5;font-size:13px;font-weight:700}.inray-del[x-inray-del-armed="1"]::before{content:"✕ 한 번 더 누르면 채팅에서 빠져요"}',
    '.inray-shot[data-inlay-inline-shot]:hover .inray-del,.inray-shot[data-inlay-inline-shot]:focus-within .inray-del,.inray-del[x-inray-del-armed="1"]{opacity:1}',
    '[data-inray-toolbar]~[data-inray-history-layer] [data-inray-history-dots]{left:8px;transform:none}@media(hover:none){.inray-shot[data-inlay-inline-shot] .inray-bar,.inray-shot[data-inlay-inline-shot] .inray-del{opacity:0!important;pointer-events:none}[data-inray-history-host][x-inray-touch="1"] .inray-bar,[data-inray-history-host][x-inray-touch="1"] .inray-del,.inray-shot[data-inlay-inline-shot] .inray-del[x-inray-del-armed="1"]{opacity:1!important;pointer-events:auto}}',
    '.inray-fold::before{content:"▲"}',
    '.inray-fold-cb:checked~.inray-clip .inray-fold::before{content:"▼"}', imageHistoryCss(), chatImageResponsiveCss(),
  ].join('');
}

export function inrayDisplayOut(folded = false, scalePct: unknown = 100, favorites = false): string {
  const checked = folded ? ' checked' : '';
  return [
    '<style>', chatDisplayCss(scalePct), '</style>',
    '<br><div class="inray-shot" data-inray-bake="1" x-inray-bake="1" data-inlay-inline-shot="$1" x-inlay-inline-shot="$1" data-inray-asset="$2" x-inray-asset="$2">',
    `<input type="checkbox" class="inray-fold-cb" id="inray-fold-$1"${checked}>`,
    `<div class="inray-clip" data-inray-history-host="1" x-inray-history-host="1" style="${chatImageFrameStyle('$3', '$4', scalePct)};margin:0 auto"><div class="inray-image-plane" style="position:relative;width:100%;aspect-ratio:$3/$4"><img class="inray-shot-img" width="$3" height="$4" src="{{raw::$2}}" alt=""></div>`,
    '<div class="inray-bar" data-inray-toolbar="1">',
    favorites ? '<button type="button" class="inray-fav" data-inray-fav="$1" x-inray-fav="$1" aria-label="즐겨찾기" title="즐겨찾기 · 이미지 탐색">⭐</button>' : '',
    '<button type="button" class="inray-refresh" data-inray-refresh="$1" x-inray-refresh="$1" aria-label="리롤" title="리롤">🎲</button>',
    '<button type="button" class="inray-fs" data-inray-history="pin" x-inray-history="pin" title="이 이미지 고정" aria-label="이 이미지 고정">📌</button>',
    '<label class="inray-fold" for="inray-fold-$1" title="접기 / 펼치기" aria-label="접기 / 펼치기" style="margin-left:8px"></label>',
    '<button type="button" class="inray-fs" data-inray-fs="$1" x-inray-fs="$1" aria-label="전체화면" title="전체화면">⛶</button></div>',
    // ✕ takes the picture out of the message (pressed twice). The mark is CSS, so nothing in the line is read aloud.
    '<button type="button" class="inray-del" data-inray-del="$1" x-inray-del="$1" aria-label="채팅에서 빼기" title="채팅에서 빼기 · 두 번 누르기"></button>',
    imageHistoryControls(), '</div>',
    '</div><br>',
  ].join('');
}

export const INRAY_DISPLAY_OUT = inrayDisplayOut(false);

/**
 * A picture kept in Risu's inlay storage (storage/shot-inlay). The rules above draw every picture the same way,
 * with `{{raw::<name>}}` for its file; a name that carries an inlay id (`.i<id>.`) has no file a bot lists, so
 * this rule, after them, swaps that one <img> for `{{inlay::<id>}}`, which Risu draws from its own storage. The
 * frame, the buttons and the token in the chat stay as they are.
 */
export const INLAY_DISPLAY_COMMENT = 'omni-inlay-image-display';
export function inlayImageDisplayScript() {
  return {
    comment: INLAY_DISPLAY_COMMENT,
    in: '<img class="inray-shot-img"[^<>]{0,400}? src="\\{\\{raw::inxshot_[^"<>{}]{1,2048}?\\.i([a-zA-Z0-9-]{1,80})(?:_[rs][0-9]{1,9})?\\.[a-z0-9]{1,8}\\}\\}" alt="">',
    out: '{{inlay::$1}}',
    type: 'editdisplay' as const, ableFlag: true, flag: 'g',
  };
}

export function inrayDisplayRegexScript(folded = false, scalePct: unknown = 100, favorites = false): {
  comment: string;
  in: string;
  out: string;
  type: 'editdisplay';
  ableFlag: boolean;
  flag: string;
} {
  return {
    comment: INRAY_DISPLAY_SCRIPT_COMMENT,
    in: '(?<!\\[\\[@inrayspinner::[^\\[\\]]{1,2304}\\]\\]\\s{0,128})' + INRAY_DISPLAY_IN,
    out: inrayDisplayOut(folded, scalePct, favorites),
    type: 'editdisplay',
    ableFlag: true,
    flag: 'g',
  };
}


/**
 * Our chat tokens behind a mask while other modules run. A module with a broad
 * `\[\[(.+?)\]\]` rule (a wiki module's links) runs at the default order, before
 * our rules, and ate the brackets: `[[@inray::…]]` showed as a blue link instead
 * of the image. First of all, only our own tokens get private-use brackets no
 * other rule matches; after every default-order module, before our first rule,
 * they get their brackets back. Any other `[[…]]` is left to its module.
 * The same pair rides in every module of ours that draws a token: masking an
 * already masked text, or unmasking a plain one, does nothing.
 */
/**
 * A rule's flags with a mark Risu takes for an action it does not know, and so does nothing for, except this: a
 * rule with any action is tried against the message first (`reg.test`) and left alone when it does not match. A
 * rule with none is run through `replace` and then the whole message through Risu's CBS parser again, match or no
 * match: eleven such passes per message for the display module alone, most over text they never touch. With the
 * mark, a rule that matches nothing costs its own scan. Rules that already name an action need none.
 *
 * The name has none of a regular expression's flag letters (d g i m s u v y): a host too old to read `<...>` in
 * flags keeps whichever of its letters are flags, and `i` or `m` there would change what our rules match.
 */
export const QUIET_ACTION = 'onx';
export function quietFlag(flag: string): string {
  return /<[^>]*\b(?:onx|cbs|no_end_nl|inject|move_top|move_bottom|repeat_back)\b[^>]*>/.test(flag) ? flag : `${flag}<${QUIET_ACTION}>`;
}
/**
 * A rule as a module holds it: quiet (above), and without the stylesheet its drawing starts with, which rides
 * once in the module instead (`chatDisplayCss`).
 */
export function moduleRule<T extends { out: string; flag: string }>(rule: T): T {
  return { ...rule, ableFlag: true, flag: quietFlag(rule.flag), out: rule.out.replace(/<style>[\s\S]*?<\/style>/g, '') };
}

/**
 * The number Risu itself gives each chat button a rule draws: 1, 2, 3… down the message, in a rule's output. Risu
 * puts the output in and then reads the whole message for CBS once, left to right, its temporary variables new for
 * that reading (scripts.ts `executeScript`, parser `tempVar`): the first button reads an empty count and writes 1
 * (`calc` of `+1`), the next 2. A reply streaming in is drawn again with every chunk and the same line gets the same
 * number each time, so the plugin can find a button, and mark the one playing, with no node of its own to hold.
 * Where a host does not read the count, the attribute holds this text as written and nothing goes by it.
 */
export const BUTTON_NUMBER = 'data-omni-n';
export const buttonNumber = (prefix: string, counter: string): string =>
  ` ${BUTTON_NUMBER}="${prefix}{{settempvar::${counter}::{{calc::{{tempvar::${counter}}}+1}}}}{{tempvar::${counter}}}"`;
/** Declarations that hold against a module's own rules, whatever their selectors weigh. */
export const importantCss = (declarations: string): string => declarations.split(';').filter(Boolean).map(d => `${d}!important`).join(';');

export const TOKEN_GUARD_COMMENT = 'omni-token-guard';
export const TOKEN_UNGUARD_COMMENT = 'omni-token-unguard';
export const TOKEN_GUARD_ORDER = { guard: 10200, unguard: -10005 } as const;
const MASK_OPEN = '\uf8f2', MASK_CLOSE = '\uf8f3';
export function tokenGuardScripts() {
  return [
    { comment: TOKEN_GUARD_COMMENT, type: 'editdisplay' as const, ableFlag: true, flag: quietFlag(`gi<order ${TOKEN_GUARD_ORDER.guard}>`),
      in: '\\[\\[(@inray(?:spinner|wait)?::[^\\[\\]\\n]{1,4096}|\\/?inx(?:w?\\d{1,3}|c)|inx\\d{1,3}:(?:comic:)?(?:portrait|landscape|square|fixed)|imgstart|bgm:[^\\]\\n]{1,200})\\]\\]', out: `${MASK_OPEN}$1${MASK_CLOSE}` },
    { comment: TOKEN_UNGUARD_COMMENT, type: 'editdisplay' as const, ableFlag: true, flag: quietFlag(`g<order ${TOKEN_GUARD_ORDER.unguard}>`),
      in: `${MASK_OPEN}([^${MASK_OPEN}${MASK_CLOSE}\\n]{1,4300})${MASK_CLOSE}`, out: '[[$1]]' },
  ];
}
export const isTokenGuardComment = (comment: unknown): boolean => comment === TOKEN_GUARD_COMMENT || comment === TOKEN_UNGUARD_COMMENT;

export const REQUEST_MARKER_SCRIPT_COMMENT = 'omni-request-strip-markers';
/**
 * 「리퀘스트 데이터 수정」: image, spinner and wait markers never reach the model.
 * Risu applies editprocess to the copy it sends, so the stored chat, the display
 * and every bake/reroll path still see them. This replaces a lorebook that asked
 * the model not to imitate markers it could see.
 */
/**
 * A marker goes with the line breaks before it (after it, when it opens the message), so a reply sent back reads as
 * if no picture had ever been in it: 문단 / 문단. Taking the marker alone left 문단 / (blank lines) / 문단, and a
 * model reading its earlier replies that way copied the hole and wrote no block at all.
 */
const REQUEST_MARK = String.raw`\[\[@inray(?:spinner|wait)?::[^\[\]\n]{1,4096}\]\]`;
export function requestMarkerStripScript() {
  return { comment: REQUEST_MARKER_SCRIPT_COMMENT, type: 'editprocess' as const, ableFlag: true, flag: 'g',
    in: String.raw`^[ \t]*(?:${REQUEST_MARK}[ \t]*(?:\r?\n[ \t]*)*)+|(?:\r?\n[ \t]*)*${REQUEST_MARK}[ \t]*`, out: '' };
}

/**
 * ⚛️ omni 스트리밍태그 display: a closed `[[inxN]]…[[/inxN]]` is drawn as the
 * same spinner frame as a stored slot, sized by its aspect, and tagged with
 * `data-inx-slot="N"` so a streaming preview can paint into it before the
 * reply is saved. A block not closed (yet) shows as written: nothing after it is hidden.
 */
export const INLINE_SHOT_DISPLAY_COMMENT = 'omni-inline-shot-display';
// O, C: a tag's opening and closing marks, any of the pairs a block may be written in (inline-shot-pattern.ts).
const INLINE_BODY = String.raw`(?:(?!${O}\/?inx)[\s\S]){0,12000}?`;

/**
 * A block's `"key":"value"` field, as a lookahead from its opening tag. The picture's canvas is chosen by
 * normalizeShotAspect, which takes "Square", "1:1" or "1024x1024" as well as "square": read here by the same list,
 * or the slot stood portrait while a square picture was drawn into it. The quotes are read loosely too: a rule of
 * another module that ran before ours may have turned them into &quot; or wrapped the string in a <span>.
 */
const QUOTE = String.raw`(?:["'“”]|&quot;|&#34;)`, GAP = String.raw`(?:\s|<[^<>\n]{0,200}>)*`;
// No `i` flag: it would draw ⟦INX1⟧ as a slot, which nothing generates.
const anyCase = (word: string) => /^\d/.test(word) ? word.replace(/[x:]/g, mark => String.raw`\s*[${mark}${mark.toUpperCase()}]\s*`) : word.replace(/[a-z]/g, c => `[${c}${c.toUpperCase()}]`);
const fieldAhead = (key: string, values: readonly string[], prefix = INLINE_BODY) =>
  String.raw`(?=${prefix}${QUOTE}${key}${QUOTE}${GAP}:${GAP}${QUOTE}\s*(?:${values.map(anyCase).join('|')})\s*${QUOTE})`;
// Old replies may repeat aspect inside comic_page. Skip that object as one token,
// including cut/character objects and escaped braces, even when it precedes the shot aspect.
const pageStart = String.raw`${QUOTE}comic_page${QUOTE}${GAP}:${GAP}\{`;
const pageChar = String.raw`(?!(?:${O})\/?inx)(?:[^{}"]|"(?:[^"\\]|\\[\s\S])*")`;
const pageContent = [1,2,3].reduce(inner => String.raw`(?:${pageChar}|\{${inner}\})*`, String.raw`(?:${pageChar})*`);
const aspectPrefix = String.raw`(?:(?!${O}\/?inx|${pageStart})[\s\S]|${pageStart}${pageContent}\}){0,12000}?`;
const aspectAhead = (aspect: 'landscape' | 'square') => fieldAhead('aspect', ASPECT_ALIASES[aspect], aspectPrefix);
// normalizeShotKind's words for a comic page.
const COMIC_AHEAD = fieldAhead('kind', ['comic', 'manga', 'koma']);

export type SlotLayout = {
  rest?: {width:number; height:number};
  comic?: ShotAspect | 'fixed';
};
type FrameSettings = {auto_aspect?:unknown; comic_aspect?:unknown; lite_mode?:unknown};

export function slotLayout(card: FrameSettings, nai: Pick<NaiSettings,'width'|'height'>): SlotLayout {
  const rest = slotRestSize(nai, Boolean(card.auto_aspect));
  const mode = normalizeComicAspect(card.comic_aspect);
  // Lite direct captions use the fixed illustration canvas when auto aspect is off.
  return {rest, comic: rest && card.lite_mode ? 'fixed' : mode === 'llm' ? undefined : mode};
}

// A forced page must win before aspect matching. When only illustrations are
// fixed, even a portrait comic needs its own rule ahead of the fixed fallback.
function frameVariants({rest,comic}: SlotLayout) {
  const variants: {name:string; json:string; marker:string; width:number; height:number}[] = [];
  const any = '(?:portrait|landscape|square|fixed)';
  if (comic && comic !== 'fixed') {
    variants.push({name:'comic',json:COMIC_AHEAD,marker:'comic:'+any,...ASPECT_SIZES[comic]});
  }
  if (!rest || !comic) {
    const prefix = rest ? 'comic:' : '(?:comic:)?';
    for (const name of ['landscape','square','portrait'] as const) {
      const aspect = name==='portrait' ? '' : aspectAhead(name);
      variants.push({name,json:(rest ? COMIC_AHEAD : '')+aspect,
        marker:prefix+(name==='portrait' ? any : name),...ASPECT_SIZES[name]});
    }
  }
  if (rest) variants.push({name:'fixed',json:'',marker:'(?:comic:)?'+any,...rest});
  return variants;
}
/** The waiting slot: the spinner frame exactly, its center pink. Taps on it generate the shot. */
export const WAIT_CENTER = '#ec4899';
// Twice as thick as a loading wheel: at a glance it reads as a button, not a load still running.
const pink = (out: string) => out.replace('stroke="#7132f5" stroke-width="10"', `stroke="${WAIT_CENTER}" stroke-width="22"`);
export function waitDisplayRegexScript(scalePct: unknown = 100) {
  const out = pink(spinnerDisplayRegexScript(scalePct).out)
    .replace('data-inlay-inline-shot="pending_$1" data-shot="$1" data-inray-spinner="$1" data-inray-preview-slot="$1" tabindex="-1"', 'data-inray-wait="$1" data-inray-preview-slot="wait_$1" role="group" aria-label="이미지 대기"')
    .replace('aria-label="이미지 슬롯 · 다시 생성 가능"', 'aria-label="이미지 대기"')
    // A swipe across the actions should scroll without selecting the label.
    .replace('style="position:relative;display:block;', 'style="position:relative;display:block;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;');
  return { comment: 'omni-wait-display', in: '\\[\\[@inraywait::([a-zA-Z0-9_-]{1,64})::([0-9]{1,6})::([0-9]{1,6})\\]\\]', out, type: 'editdisplay' as const, ableFlag: true, flag: 'g' };
}

/** `pending`: 「이미지 바로 생성」 is off, so a closed block is a waiting (pink) slot. */
/**
 * A block is the pink slot from the start, whether or not 「이미지 바로 생성」 draws it
 * on its own: its buttons request one image or the whole reply (refused while the reply streams or its job runs),
 * and a streaming preview still paints into it by `data-inx-slot`. `_pending` is kept
 * for callers; both settings now draw the same.
 *
 * `rest` (slotRestSize): 「자동 비율 조절」 is off, so a picture is drawn at the size in the image settings whatever
 * its block says, and so is its slot. Only a comic page still follows its own aspect then, as its picture does.
 */
export function inlineShotDisplayScripts(scalePct: unknown = 100, _pending = false, rest?: SlotLayout['rest'], comic?: SlotLayout['comic']) {
  const frame = waitDisplayRegexScript(scalePct).out;
  const slot = (w: number, h: number) => frame.replaceAll('$2', String(w)).replaceAll('$3', String(h)).replaceAll('$1', 'b$1')
    .replace('data-inray-wait="b$1"', 'data-inray-wait="b$1" data-inx-slot="$1"');
  return [
    // A shot drafted inside <Thoughts>/<think> is never drawn: an opening reasoning
    // tag before it with no closing tag in between (closed later, or still streaming).
    // The literal opens the pattern so the lookbehind only runs at a block.
    { comment: `${INLINE_SHOT_DISPLAY_COMMENT}-thoughts`, type: 'editdisplay' as const, ableFlag: true, flag: 'gi<order -10040>',
      in: String.raw`${O}inx\d{1,3}${C}(?<=<(?:thoughts|think)\b[^>]*>(?:(?!<\/(?:thoughts|think)\s*>)[\s\S])*)(?:${INLINE_BODY}${O}\/inx\d{1,3}${C}|(?:(?!<\/(?:thoughts|think)\s*>)[\s\S]){0,12000})`, out: '' },
    ...frameVariants({rest,comic}).map(({name,json,width,height},i) => ({
      comment: `${INLINE_SHOT_DISPLAY_COMMENT}-${name}`, type: 'editdisplay' as const, ableFlag: true, flag: `g<order ${-10041-i}>`,
      in: String.raw`${O}inx(\d{1,3})${C}` + json + INLINE_BODY + String.raw`${O}\/inx\1${C}`,
      out: slot(width, height),
    })),
    // No rule hides an unclosed block any more: it hid everything from the block to
    // the end of the message, so a block the model forgot to close took the story
    // after it off the screen, and Risu ran that scan again on every streamed chunk.
    // A cast block is never drawn. Unclosed, only its own line goes (see INLINE_CAST_MASK_SOURCE).
    { comment: `${INLINE_SHOT_DISPLAY_COMMENT}-cast`, type: 'editdisplay' as const, ableFlag: true, flag: 'g<order -10039>', in: INLINE_CAST_HIDE, out: '' },
  ];
}
// The helper owns only the short position marks. Use the same DOM and aspect
// ordering as inline JSON so the CSS signal and the preview painter stay shared.
export function positionScripts(scale: unknown, layout: SlotLayout = {}) {
  const rules = inlineShotDisplayScripts(scale,false,layout.rest,layout.comic);
  const prefix = 'omni-position-';
  return [
    { ...rules[0]!, comment:prefix+'thoughts', in:POSITION_SOURCE + String.raw`(?<=<(?:thoughts|think)\b[^>]*>(?:(?!<\/(?:thoughts|think)\s*>)[\s\S])*)` },
    ...frameVariants(layout).map(({name,marker},i) => ({
      ...rules[i+1]!, comment:prefix+name,
      in:String.raw`${O}inx(\d{1,3}):${marker}${C}`,
    })),
    { comment:prefix+'request', type:'editprocess' as const, ableFlag:true, flag:'g', in:POSITION_SOURCE, out:'' },
  ];
}
const INLINE_CAST_HIDE = String.raw`${O}inxc${C}(?:[\s\S]{0,12000}?${O}\/inxc${C}|[^\n]*)[ \t]*\n?`;
/** Nor is a cast block ever sent back to the model. */
export function inlineCastRequestScript() {
  return { comment: 'omni-inline-shot-cast-request', type: 'editprocess' as const, ableFlag: true, flag: 'g', in: INLINE_CAST_HIDE, out: '' };
}
/**
 * `[[inxwN]]{json}[[/inxwN]]`: a block with no image yet, its JSON kept in the
 * message. Drawn as the pink waiting frame, sized by its aspect, tappable as slot
 * `bN`. Landscape and square run before the portrait default.
 */
export const WAIT_BLOCK_DISPLAY_COMMENT = 'omni-wait-block-display';
export function waitBlockDisplayScripts(scalePct: unknown = 100, layout: SlotLayout = {}) {
  const frame = waitDisplayRegexScript(scalePct).out;
  return frameVariants(layout).map(({name,json,width:w,height:h}, i) => ({
    comment: `${WAIT_BLOCK_DISPLAY_COMMENT}-${name}`, type: 'editdisplay' as const, ableFlag: true, flag: `g<order ${-10046 - i}>`,
    in: String.raw`${O}inxw(\d{1,3})${C}` + json + INLINE_BODY + String.raw`${O}\/inxw\1${C}`,
    out: frame.replaceAll('$2', String(w)).replaceAll('$3', String(h)).replaceAll('$1', 'b$1'),
  }));
}
/** A waiting block is the slot, never story: no request carries its JSON. */
export function waitBlockRequestScript() {
  return { comment: 'omni-wait-block-request', type: 'editprocess' as const, ableFlag: true, flag: 'g',
    in: String.raw`${O}inxw(\d{1,3})${C}[\s\S]{0,12000}?${O}\/inxw\1${C}[ \t]*\n?`, out: '' };
}
/** Blocks left in old replies (a failed or cancelled slot) are never sent back to the model. */
export function inlineShotRequestScript() {
  return { comment: 'omni-inline-shot-request', type: 'editprocess' as const, ableFlag: true, flag: 'g',
    in: String.raw`${O}inx(\d{1,3})${C}[\s\S]{0,12000}?${O}\/inx\1${C}[ \t]*\n?`, out: '' };
}

// Keep the SVG in normal flow. The controls can disappear without resizing the reserved frame.
function waitActions() {
  const button = (action: 'one'|'all', label:string, icon:string) =>
    '<button type="button" data-inray-make="'+action+'" data-inray-target="$1" style="display:flex;align-items:center;justify-content:center;flex-direction:column;gap:6px;box-sizing:border-box;min-height:0;width:100%;height:100%;padding:0;margin:0;border:0;border-radius:0;background:transparent;color:inherit;font:inherit;cursor:pointer;touch-action:manipulation">'+
    '<span aria-hidden="true" style="font-size:1.6em;line-height:1;color:#ffac80">'+icon+'</span>'+label+'</button>';
  return '<span data-inray-actions="" style="position:absolute;inset:0;display:grid;grid-template-rows:1fr 1fr;overflow:hidden;background:linear-gradient(#32232b,#1b171d 49.8%,#785044 50%,#211d20 50.2%,#15151c);color:#fff1e8;font-size:clamp(15px,3vw,23px);font-weight:700;line-height:1.25">'+
    button('one','이 그림만 생성','▧')+button('all','이 답장 모두 생성','▦')+'</span>';
}

export function spinnerDisplayRegexScript(scalePct:unknown=100) {
  const frame=chatImageFrameStyle('$2','$3',scalePct);
  const css=inrayDisplayOut(false,scalePct).split('</style>')[0]+
    '[data-inray-make]:is(:hover,:focus-visible){background:#ff99552b!important}[data-inray-make]:active{background:#ff99554d!important}</style>';
  return {comment:'omni-spinner-display',in:'\\[\\[@inrayspinner::([a-zA-Z0-9_-]{1,256})::([0-9]{1,6})::([0-9]{1,6})\\]\\](?!\\s{0,128}\\[\\[@inray::)',out:css+
    '<br><div class="omni-spinner" data-inlay-inline-shot="pending_$1" data-shot="$1" data-inray-spinner="$1" data-inray-preview-slot="$1" tabindex="-1" style="position:relative;display:block;text-align:center;margin:10px auto;overflow:hidden;overflow-anchor:none;border-radius:10px;'+frame+'">'+
    '<svg x-inray-spinner-wheel="$1" viewBox="0 0 $2 $3" width="$2" height="$3" style="display:block;width:100%;height:auto;border-radius:10px;background:#101620" role="img" aria-label="이미지 슬롯 · 다시 생성 가능"><circle cx="50%" cy="50%" r="54" fill="none" stroke="#7132f5" stroke-width="10" stroke-dasharray="180 160"></circle></svg>'+
    waitActions()+'</div><br>',type:'editdisplay' as const,ableFlag:true,flag:'g'};
}

/** Pair first: the reserved spinner owns geometry after reload, too. */
export function framedAssetDisplayRegexScript(folded = false, scalePct: unknown = 100, favorites = false) {
  const captureMap: Record<string,string> = {'1':'4','2':'5','3':'2','4':'3'};
  let out = inrayDisplayOut(folded,scalePct,favorites).replace(/\$([1-4])/g, (_,n:string) => '$'+captureMap[n]);
  out = out.replace('data-inray-bake="1"', 'data-inray-bake="1" data-inray-frame="$1"');
  // The full-height inner plane survives clipping; 100% image height must not
  // resolve against the collapsed outer viewport.
  out = out.replace('class="inray-shot-img"', 'class="inray-shot-img" style="position:absolute;inset:0;width:100%;height:100%;max-width:100%;max-height:100%;object-fit:contain"');
  return {
    comment:'omni-framed-asset-display',
    in: spinnerDisplayRegexScript(scalePct).in.replace(/\(\?!.*$/, '') + '\\s{0,128}' + INRAY_DISPLAY_IN,
    out, type:'editdisplay' as const, ableFlag:true, flag:'g',
  };
}

/** Consume one family's adjacent revisions and render its final selection once. */
export function historyDisplayRegexScript(folded = false, scalePct: unknown = 100, favorites = false) {
  const frame = '\\[\\[@inrayspinner::([a-zA-Z0-9_-]{1,256})::([0-9]{1,6})::([0-9]{1,6})\\]\\]\\s{0,128}';
  const head = '(?=\\[\\[@inray::([^:\\[\\]]{1,256}?)(?:_[rs][0-9]{1,9})?::)';
  const earlier = '(?:\\[\\[@inray::\\4(?:_[rs][0-9]{1,9})?::[^\\[\\]]{1,2304}\\]\\]\\s{0,128})+';
  const map: Record<string, string> = { '1':'5', '2':'6', '3':'7', '4':'8' };
  return { comment: 'omni-image-history-display', in: '(?:' + frame + ')?' + head + earlier + '(?=\\[\\[@inray::\\4(?:_[rs][0-9]{1,9})?::)' + INRAY_DISPLAY_IN,
    out: inrayDisplayOut(folded, scalePct, favorites).replace(/\$([1-4])/g, (_, key: string) => '$' + map[key]),
    type: 'editdisplay' as const, ableFlag: true, flag: 'g' };
}
