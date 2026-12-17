import type { TtsSettings } from '../../core/tts-types';
import { ttsExcludeTerms } from './filter';
import { buttonNumber, importantCss, quietFlag } from '../inray-display';
import { IRODORI_EMOJI_SOURCE, irodoriEmojiList } from './irodori-emoji';
import { voiceTagMode, voiceTagSource, type VoiceTagLanguage } from './voice-tags';
import { BASE_EXPRESSIONS } from '../emotion/emotions';
import { SLOT_MOOD_EMOJI, SLOT_MOODS } from './default-slots';

export const OMNI_TTS_MODULE = 'omni-tts';
/** TTS 작가의 노트 goes with every reply: a page of it would be paid for each time. */
export const CUE_NOTE_MAX = 2000;
// Sent with every reply: each line keeps a rule a reply once broke, in as few words as it takes.
const CUE_RULES = `Dialogue, one cue per line: Name (delivery): "Dialogue". Thoughts: Name (delivery): 'Thought'. Both quotes on the same line.
Name: the speaker's established full name; never invent a name, identity or gender. In first person too, the narrator's own lines take their real name, never I/나/저: I said hi -> Harin (happy): "Hi." Their actions stay plain prose.
Delivery: a short English Fish Audio cue (happy, sad, angry, calm, curious, soft tone, whispering); calm if neutral.
Narration stays plain prose, in the reply's language. Never cue code, hidden reasoning, images or status panels.`;
// 첫 대사 이모지: each speaker's first cue in a reply. The model knows its own reply, where "first in the story" was a guess
// (an early reply cut from its prompt). The six age-gender emoji are named (they become the voice library's ages); the
// personality one is the model's own pick.
// A third emoji says the voice itself, and only for a voice that stands out: most characters need none, and one more
// emoji on every first line is paid for in every reply.
// The gender is the voice's, not the body's: the emoji picks the voice, so a boy who sounds like a girl (otokonoko)
// took a man's voice when the rule asked for gender alone.
const cueEmoji = (example: string): string => `Each character's first cue in every reply starts with two emoji, age-gender then personality: ${example} Age-gender, gender by how the voice sounds: 👧👦 elementary school age or younger only; 👩👨 middle schooler to young adult, students included; 👩‍🦰👨‍🦰 30s-40s; 👵👴 elderly. Only if their voice stands out, a third for it: 🔔 high and clear, 🎻 low and deep, 🍯 sweet and soft, 🪨 low and rough, 🥁 fast and crisp. Later cues in that reply have none.`;
const CUE_EMOJI = cueEmoji('👩🥺 Harin (soft tone): "Hi."');
// 기본 목소리만 쓰기: someone with no name has no card to remember their voice by, so their emoji stand in for the name,
// on every cue of theirs (the rule above gives a named character's only once a reply).
// The manner is one of six there, each a kind's (default-slots.ts): the writer's own pick could land on any of them,
// and a model given the six lands where it means to. No third emoji: a kind has no pitch of its own to choose.
const cueKinds = (example: string): string => `Each character's first cue in every reply starts with two emoji, age-gender then manner: ${example} Age-gender, gender by how the voice sounds: 👧👦 elementary school age or younger only; 👩👨 middle schooler to young adult, students included; 👩‍🦰👨‍🦰 30s-40s; 👵👴 elderly. Manner, the closest of six: ${SLOT_MOODS.map(mood => `${SLOT_MOOD_EMOJI[mood]} ${mood}`).join(', ')}. Later cues in that reply have none.`;
const cueExtra = (example: string): string => `Someone with no established name (a clerk, a passerby) takes no name, only their two emoji, on every cue of theirs: ${example}`;
// Irodori takes no delivery word: the manner is written into the line itself, as the emoji it was trained on. The
// list is the whole of it (a model cannot use what it is not shown), and the names are short on purpose.
const IRODORI_CUE_RULES = `Dialogue, one cue per line: Name: "Dialogue". Thoughts: Name: 'Thought'. Both quotes on the same line.
Name: the speaker's established full name; never invent a name, identity or gender. In first person too, the narrator's own lines take their real name, never I/나/저: I said hi -> Harin: "Hi." Their actions stay plain prose.
Voice emoji go inside the quotes, right where that sound or manner comes; several in a line, none if plain, doubled for stronger: Harin: "Haha🤭, really? …😮‍💨 Fine, as you like." Only these: ${irodoriEmojiList()}.
Narration stays plain prose, in the reply's language, with no emoji. Never cue code, hidden reasoning, images or status panels.`;
// 대사 중간 감정 태그 (voice-tags.ts): the voice moves into the line, where it changes, and the parentheses keep
// only the face, from the 감정 에셋 list (a word outside it would show no picture). A model uses what it is shown and
// little else, so the palette is shown by kind; told only "tags", it put one [sad] in front and the same few on every
// line. "Only inside the quotes" is said outright: a tag outside them is read as it stands (a line with one before its
// quote as narration, one after its quote not at all), so the model is told plainly.
const TAG_PALETTE: Record<VoiceTagLanguage, { words: string; lines: string[]; example: string }> = {
  en: { words: 'short English words', example: 'Harin (embarrassed): "[whispering] Ah, hnn… M-Minsu…? [short pause] [nervous laugh] N-no, it\'s nothing!"', lines: [
    'feelings: sad, happy, excited, nervous, flustered, annoyed, tender, scared',
    'speaking: whispering, shouting, trembling voice, stammering, teasing, cold, breathless',
    'sounds: sigh, gasp, panting, gulp, sniffling, yawn, giggle, chuckle, nervous laugh, sobbing, choked up',
    'pauses: short pause, long pause'] },
  // The TTS translation goes to Japanese: tags already in Japanese pass the translation service untouched.
  ja: { words: 'short Japanese words', example: 'Harin (embarrassed): "[ささやき声で] Ah, hnn… M-Minsu…? [短い間] [苦笑い] N-no, it\'s nothing!"', lines: [
    'feelings: 悲しげに, 嬉しそうに, 興奮して, 緊張して, 慌てて, 苛立って, 優しく, 怯えて',
    'speaking: ささやき声で, 叫んで, 震える声で, どもりながら, からかうように, 冷たく, 息を切らして',
    'sounds: ため息, 息をのむ, 荒い息, 唾を飲む, 鼻をすする, あくび, くすくす笑い, 含み笑い, 苦笑い, すすり泣き, 涙声で',
    'pauses: 短い間, 長い間'] },
};
const tagCueRules = (language: VoiceTagLanguage): string => { const p = TAG_PALETTE[language]; return `Dialogue, one cue per line: Name (face): "Dialogue". Thoughts: Name (face): 'Thought'. Both quotes on the same line.
Name: the speaker's established full name; never invent a name, identity or gender. In first person too, the narrator's own lines take their real name, never I/나/저: I said hi -> Harin (happy): "Hi." Their actions stay plain prose.
Face: one of ${BASE_EXPRESSIONS.map(row => row.key).join(', ')}; neutral if plain.
Voice tags: ${p.words} in square brackets, only inside the quotes (never by the name or outside the quotes), right where a feeling, a way of speaking or a sound comes or changes, mid-sentence too. Fit each to the moment and vary them, never the same few every line:
${p.lines.join('\n')}
${p.example}
Square brackets in dialogue are for voice tags only. Narration stays plain prose, in the reply's language, without tags. Never cue code, hidden reasoning, images or status panels.`; };
const TAG_CUE_EMOJI = cueEmoji('👩🥺 Harin (shy): "Hi."');
const IRODORI_CUE_EMOJI = cueEmoji('👩🥺 Harin: "Hi."').replace('starts with two emoji,', 'starts with two emoji before the name,');
/**
 * Irodori v4: the cue has no delivery word, and the line carries Irodori's voice emoji instead.
 * `tags` (대사 중간 감정 태그, Fish and Gemini): the voice in the line as tags in that language (true: English), the
 * parentheses the face.
 * `note` (TTS 작가의 노트): the user's own lines, the last of the rules (what comes last is what a model keeps to).
 * `extras` (기본 목소리만 쓰기): the emoji are asked for whatever `emoji` says, and a nameless extra speaks with them alone.
 */
export const ttsCuePrompt = (emoji = false, engine: TtsSettings['engine'] = 'fish', tags: boolean | VoiceTagLanguage = false, note = '', extras = false, irodoriVersion: 'v4' | 'v5' = 'v4'): string => {
  const language: VoiceTagLanguage | null = tags === true ? 'en' : tags || null;
  const [rules, named, example, extra] = engine === 'irodori' && irodoriVersion !== 'v5' ? [IRODORI_CUE_RULES, IRODORI_CUE_EMOJI, '👩🥺 Harin: "Hi."', cueExtra('👨😎: "Next."')] : language ? [tagCueRules(language), TAG_CUE_EMOJI, '👩🥺 Harin (shy): "Hi."', cueExtra('👨😎 (neutral): "Next."')] : [CUE_RULES, CUE_EMOJI, '👩🥺 Harin (soft tone): "Hi."', cueExtra('👨😎 (calm): "Next."')];
  const first = extras ? `${cueKinds(example)}\n${extra}` : named;
  emoji ||= extras;
  // The block's own tag in a note would end the rules early.
  const own = note.replace(/<\/?OmniTTS>/gi, '').trim().slice(0, CUE_NOTE_MAX);
  return `@@depth 0\n<OmniTTS>\n${rules}${emoji ? `\n${first}` : ''}${own ? `\n${own}` : ''}\n</OmniTTS>`;
};
export const TTS_CUE_PROMPT = ttsCuePrompt();

// Every rule below runs after all other display rules (lowest order wins last).
// Other modules therefore see the reply exactly as written: no token, no moved
// line break, no rewritten name. We only append a zero-width control to lines
// that are still plain prose once every other module has finished.
export const TTS_DISPLAY_ORDER = { guard: -10200, dialogue: -10210, narration: -10211, bare: -10212, release: -10215, costume: -10219, hideTone: -10220, hideName: -10221, voiceEmoji: -10222, voiceTags: -10223, unguard: -10230 } as const;
const GUARD_OPEN = '\uf8f0', GUARD_CLOSE = '\uf8f1';
// img: a bot's regex may draw a heart or an emoji as a picture inside the line.
const TAGS = 'a|abbr|b|big|blockquote|br|center|cite|del|dfn|div|em|font|i|img|ins|label|li|mark|p|q|rp|rt|ruby|s|small|span|strike|strong|sub|sup|u';
const OPEN = `<(?:${TAGS})(?:\\s[^<>\\n]*)?/?>`;
const CLOSE = `</(?:${TAGS})\\s*>`;
// The sound module's ▶ (inserted earlier, inside the line) is part of the prose line,
// so a line with an effect keeps its own narration or dialogue control.
const SOUND_TAIL = '<span data-omni-(?:sfx|bgm)-tail="1"><button [^<>\\n]*></button></span>';
const TAG = `(?:${SOUND_TAIL}|${OPEN}|${CLOSE})`;
// A guarded block is consumed whole by the same scan, keeping every rule linear.
// Its copy of the control lands right after the closing marker and is released.
const GUARDED = '(\\uF8F0[^\\uF8F1]*\\uF8F1)';
// Markdown would turn indented lines into code and #/| lines into headings or tables.
const PROSE_START = '(?=[ \\t]{0,3}[^\\s#|>`~!])';
// Digits and symbols alone ([00:10… 00:09…]) are never read aloud.
const HAS_WORD = '(?=(?:[^\\n<>]|<[^<>\\n]*>)*?\\p{L})';
// A BGM marker line is never read (segment.ts). The BGM module turns a finished
// one into ♪ first; one still streaming in (`[[bgm:calm, ca`) would otherwise get
// a control nobody can bind, which the plugin then hides: a flash on every chunk.
const NO_BGM_CUE = '(?![^\\n]*\\[\\[[Bb][Gg][Mm]:)';
const LINE_END = `((?:${CLOSE}[ \\t]*)*)([ \\t\\r]*)(?=\\n|$)`;
const HEADER_PREFIX = `([ \\t]*(?:${OPEN}[ \\t]*)*)((?:[\\p{Extended_Pictographic}\\uFE0F\\u200D*][ \\t]*)*)`;
const SPEAKER = '([^\\n<>:："“”‘’「」『』(){}\\[\\]|#!*]{1,80}?)\\**';
const EMOJI_CHAR = '[\\p{Extended_Pictographic}\\p{Emoji_Modifier}\\uFE0F\\u200D]';
// A name is more than emoji: with nothing else before the colon or the delivery it is a nameless extra's cue, and its
// last emoji must not be taken for a name (the prefix gives one back to find a speaker). `???:` is still a name.
const NAMED = `(?!(?:${EMOJI_CHAR}|[ \\t])*[:：(])`;
const EXTRA_PREFIX = `([ \\t]*(?:${OPEN}[ \\t]*)*)((?:${EMOJI_CHAR}[ \\t]*)*${EMOJI_CHAR})`;
const BEFORE_ANCHORED_QUOTE = `[ \\t]*[:：][ \\t]*(?:\\r?\\n[ \\t]*)*(?=(?:${OPEN}[ \\t]*)*["“‘'「『][^\\n]*data-omnitts-kind=)`;

function regexLiteral(value: string): string { return value.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&'); }
/** The effect marks in use (§쾅§): a line that is only one is never read. */
export type TtsSfxMarks = ReadonlyArray<{ open: string; close: string }>;
/**
 * A line holding nothing but an effect mark gets no control, also while it is
 * still streaming (`§ 쾅!` before its closing mark), so no narration control
 * shows and vanishes again. A mark with prose after it (`§끼이익§ 문이 열렸다`)
 * is not affected.
 */
function effectOnly(marks: TtsSfxMarks): string {
  return marks.map(({ open, close }) => `(?![ \\t]*${regexLiteral(open)}(?:(?!${regexLiteral(close)})[^\\n])*(?:${regexLiteral(close)})?(?:${SOUND_TAIL})?[ \\t\\r]*(?:\\n|$))`).join('');
}
function anchor(kind: 'dialogue' | 'narration'): string {
  // The glyph is CSS-only, so the copied text and the host's line text stay prose.
  // Numbered by Risu (inray-display.ts `buttonNumber`), each kind on its own count as each is one rule's pass: d1, d2… and
  // n1, n2…. After the label: the bare-quote rule reads this markup up to its kind.
  // One element, three attributes. Risu sanitises a reply twice each time it draws it again (every chunk of a
  // streaming one), hooks called for every element and every attribute, and this stands at the end of every line:
  // the span it used to sit in and its type, x-omnitts-play (the sanitiser dropped it anyway), data-omnitts-play
  // and aria-label were two thirds of what a redraw of a long reply cost (title names it as well as shows on hover).
  return `<button data-omnitts-kind="${kind}" title="재생"${buttonNumber(kind[0]!, `omni${kind[0]}`)}></button>`;
}
// A dialogue control up to its kind, as `anchor` writes it: what the bare-quote rule finds and adds its mark after.
const BARE_ANCHOR = anchor('dialogue').slice(0, anchor('dialogue').indexOf(' title='));
function exclusion(text: string): string {
  const terms = ttsExcludeTerms(text).map(regexLiteral);
  return terms.length ? `(?![^\\n]*?(?:${terms.join('|')}))` : '';
}

/** Placed outside the chat by the plugin while narration is OFF; never part of the module. */
export const TTS_NARRATION_OFF_CSS = '[data-omnitts-kind="narration"]{display:none!important}';
/** With it while 이름 없는 큰따옴표 goes with narration: the control of a quote nobody is named for (the bare-quote rule's mark). */
export const TTS_QUOTE_OFF_CSS = '[data-omnitts-kind][data-omnitts-bare]{display:none!important}';

/**
 * 「재생 버튼 자리 여백」 (off by default): the anchor takes no room, so a line that
 * fills the bubble hangs its control outside it, which on a phone can widen the
 * chat into a sideways scroll. With this on, a block holding a control (directly,
 * or at the end of an inline tag) keeps a gutter a hair wider than the control
 * (.3em gap + 26px); other blocks are untouched.
 */
export const TTS_GUTTER_CSS = ':is(p,div,li,blockquote,dd,td,th,h1,h2,h3,h4,h5,h6):has(> [data-omnitts-kind],> :is(span,em,strong,b,i,u,s,del,ins,mark,small,big,font,a,q,sub,sup,cite,abbr,dfn) > [data-omnitts-kind]){padding-inline-end:32px}';

// What a control shows while its line is fetched, read or held: its colour, and a still sign in place of ▶. Nothing
// moves: a control that pulsed, with bars that danced, kept Risu's page repainting for as long as a line was read, and
// on a reply streaming in (drawn again with every chunk) started over each time.
const LIVE = 'background:#7132f5;border-color:#d8c8ff;color:#fff', LIVE_NARRATION = 'background:#2563eb;border-color:#bfdbfe;color:#fff';
/** Three dots (fetching) and two bars (held); a line being read keeps ▶ on the lit colour. */
const STATE_SIGN = {
  loading: 'width:12px;height:4px;margin:0;border:0;background:radial-gradient(circle,currentColor 1.5px,transparent 2px) 0 50%/4px 4px repeat-x',
  paused: 'width:9px;height:10px;margin:0;border-width:0 3px;border-color:currentColor;border-style:solid',
} as const;
export type ControlState = 'loading' | 'playing' | 'paused';
/**
 * The same look for the control `selector` finds: the plugin writes it into one <style> outside the chat for the
 * line being read, found by its number, so it holds while Risu draws the reply again.
 */
export function ttsStateCss(selector: string, state: ControlState): string {
  return `${selector}{${importantCss(LIVE)}}${selector}:is([data-omnitts-kind="narration"],[data-omnitts-bare]){${importantCss(LIVE_NARRATION)}}`
    + (state === 'playing' ? '' : `${selector}::before{${importantCss(STATE_SIGN[state])}}`);
}

/** A line's control in the chat, and any control (an illustration's too). */
const LINE = 'button[data-omnitts-kind][data-omnitts-kind]', ANY = ':is([data-omnitts-play],[data-omnitts-kind])';
export const TTS_MODULE_CSS = [
  // The control takes no room: its margins take back its own 26px each way, so wrapping, line height and spacing are
  // exactly what the message would have without TTS, and it stands beside the line's last glyph, centred on the line.
  // (It used to hang in a zero-size span of its own: one more element at the end of every line for Risu to
  // sanitise and build on every redraw.) `button` and the doubled attribute: no lighter than the two attributes
  // the old selector weighed, so a bot's own button styles lose to it as before.
  `${LINE}{position:relative;z-index:1;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;vertical-align:middle;width:26px;height:26px;min-width:0;min-height:0;margin:-13px -26px -13px 0;padding:0;border:1px solid #8262bb77;border-radius:50%;background:#22192fd9;color:#c6afff;font-size:0;line-height:0;white-space:nowrap;cursor:pointer;box-shadow:none}`,
  '[data-omnitts-kind]::before{content:"";display:block;box-sizing:border-box;width:0;height:0;margin-left:2px;border-style:solid;border-width:5px 0 5px 8px;border-color:transparent transparent transparent currentColor}',
  `${LINE}:hover{background:#7132f5aa;border-color:#a483fb}${LINE}:active{background:#7132f5}`,
  // A quote nobody is named for (data-omnitts-bare) is narration's to the eye: it is switched off with it.
  `${LINE}:is([data-omnitts-kind="narration"],[data-omnitts-bare]){background:#142b46d9;border-color:#60a5fa77;color:#93c5fd}${LINE}:is([data-omnitts-kind="narration"],[data-omnitts-bare]):hover{background:#2563ebaa;border-color:#93c5fd}`,
  // The line being read is lit (a control with no number is marked on its own node: an illustration's, or a host
  // that does not count).
  // (`ANY`: a line's control, or an illustration's, which keeps data-omnitts-play.)
  `${ANY}[x-omnitts-state="loading"],${ANY}[x-omnitts-state="playing"],${ANY}[x-omnitts-state="paused"]{${LIVE}}`,
  `${LINE}:is([data-omnitts-kind="narration"],[data-omnitts-bare])[x-omnitts-state]:not([x-omnitts-state=""]){${LIVE_NARRATION}}`,
  `${LINE}[x-omnitts-state="loading"]::before{${STATE_SIGN.loading}}`,
  `${LINE}[x-omnitts-state="paused"]::before{${STATE_SIGN.paused}}`,
  // No chat control turns any more; the TTS window's own waiting sign (host-viewer.ts) still does, by this.
  '@keyframes omnitts-spin{to{transform:rotate(360deg)}}',
].join('');

export function ttsModule(settings: Pick<TtsSettings, 'hideName' | 'hideTone' | 'narration' | 'illustration' | 'passageLine'> & Partial<Pick<TtsSettings, 'excludeText' | 'skipChars' | 'skipSymbolOnly' | 'controlGutter' | 'cueEmoji' | 'defaultOnly' | 'hideEmoji' | 'engine' | 'irodori' | 'inlineTags' | 'translation' | 'cueNote'>>, sfxMarks: TtsSfxMarks = []) {
  const excluded = exclusion(settings.excludeText || '');
  const head = `${GUARDED}|(^|\\n)${PROSE_START}${NO_BGM_CUE}${effectOnly(sfxMarks)}${settings.skipSymbolOnly === false ? '' : HAS_WORD}${excluded}`;
  const imageCss = `[data-omnitts-image]{display:${settings.illustration ? 'flex' : 'none'};align-items:center;gap:6px;max-width:100%;overflow-x:auto}[data-omnitts-image] [data-omnitts-cast]{display:flex;gap:6px}[data-inlay-inline-shot]:has(>[data-omnitts-image]){display:flex!important;flex-direction:column}[data-omnitts-image]{order:10;justify-content:flex-start;margin-top:8px;min-height:40px}[data-omnitts-image] [data-omnitts-play]{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-width:36px;height:36px;padding:0 4px;margin-left:0;border:1px solid #5ad49b88;border-radius:8px;background:#137448;color:#e3fff0;cursor:pointer}[data-omnitts-image] [data-omnitts-play]:hover{background:#219c63;border-color:#9effcc}`;
  const hide = (flags: string, order: number, tone: boolean, out: string) => ({
    comment: tone ? 'omnitts-hide-cue-tone' : 'omnitts-hide-cue-name', type: 'editdisplay', ableFlag: true, flag: `${flags}<order ${order}>`,
    in: `(^|\\n)${HEADER_PREFIX}${NAMED}${SPEAKER}${tone ? '[ \\t]*\\(([A-Za-z][A-Za-z ,\\-]{0,99})\\)' : ''}${BEFORE_ANCHORED_QUOTE}`, out });
  // A nameless extra's cue (`👨😎 (calm): "…"`, the emoji alone before the quote): $3 the emoji, $4 the tone.
  const hideExtra = (order: number, tone: boolean, out: string) => ({
    comment: tone ? 'omnitts-hide-extra-tone' : 'omnitts-hide-extra-emoji', type: 'editdisplay', ableFlag: true, flag: `gu<order ${order}>`,
    in: `(^|\\n)${EXTRA_PREFIX}${tone ? '[ \\t]*\\(([A-Za-z][A-Za-z ,\\-]{0,99})\\)' : ''}${BEFORE_ANCHORED_QUOTE}`, out });
  // $3 is the emoji before the name, $4 the name, $5 the tone: each stays unless hidden.
  const { hideName: name, hideTone: tone } = settings, emoji = settings.hideEmoji ? '' : '$3';
  const tags = voiceTagMode({ irodori: settings.irodori, inlineTags: settings.inlineTags === true, engine: settings.engine ?? 'fish', translation: settings.translation ?? { provider: 'off', language: '' } as TtsSettings['translation'] });
  const hideRules = [
    ...(name || tone || settings.hideEmoji ? [hide('gu', TTS_DISPLAY_ORDER.hideTone, true, `$1$2${emoji}${name ? '' : '$4'}${tone ? '' : name ? '($5)' : ' ($5)'}${name ? (tone ? '' : ' ') : ': '}`)] : []),
    ...(name || settings.hideEmoji ? [hide('gu', TTS_DISPLAY_ORDER.hideName, false, `$1$2${emoji}${name ? '' : '$4: '}`)] : []),
    // The same for a nameless extra: the emoji go with 이모지 숨기기, the tone with 억양 숨기기; what is left keeps its colon.
    ...(tone || settings.hideEmoji ? [hideExtra(TTS_DISPLAY_ORDER.hideTone, true, `$1$2${emoji}${tone ? (emoji ? ': ' : '') : emoji ? ' ($4): ' : '($4) '}`)] : []),
    ...(settings.hideEmoji ? [hideExtra(TTS_DISPLAY_ORDER.hideName, false, '$1$2')] : []),
    // Irodori's voice emoji stand inside the quote: 이모지 숨기기 takes those off the screen too (they are still spoken
    // with; a control finds its line by letters and digits alone). Only after an opening quote, on a line that ends
    // in a dialogue control, so an emoji in narration or before the name is not this rule's.
    ...(settings.engine === 'irodori' && settings.irodori?.version !== 'v5' && settings.hideEmoji ? [{ comment: 'omnitts-hide-voice-emoji', type: 'editdisplay', ableFlag: true, flag: `gu<order ${TTS_DISPLAY_ORDER.voiceEmoji}>`,
      in: `(?<=["“‘'「『][^\\n]*?)${IRODORI_EMOJI_SOURCE}[ \\t]?(?=[^\\n]*data-omnitts-kind="dialogue")`, out: '' }] : []),
    // 대사 중간 감정 태그 are for the voice alone: never on screen. The same reach as the emoji above (inside a quote,
    // on a dialogue line), so a [System] in narration stays; a control still finds its line, as ttsComparable drops
    // the tags from both sides.
    ...(tags ? [{ comment: 'omnitts-hide-voice-tags', type: 'editdisplay', ableFlag: true, flag: `gu<order ${TTS_DISPLAY_ORDER.voiceTags}>`,
      // Right after the opening quote the space after the tag goes with it; anywhere else, the space before.
      in: `(?<=["“‘'「『][^\\n]*?)(?:(?<=["“‘'「『])${voiceTagSource(tags)}[ \\t]?|[ \\t]?${voiceTagSource(tags)})(?=[^\\n]*data-omnitts-kind="dialogue")`, out: '' }] : []),
  ];
  return {
    id: OMNI_TTS_MODULE, namespace: OMNI_TTS_MODULE, name: '⚛️ omni tts',
    description: '이름·영문 억양 규칙과 채팅 재생 버튼. 음성 처리는 Omni Nexus 플러그인이 담당합니다.',
    hideIcon: false, lowLevelAccess: false, assets: [], backgroundEmbedding: `<style>${TTS_MODULE_CSS}${settings.controlGutter ? TTS_GUTTER_CSS : ''}${imageCss}</style>`,
    lorebook: [{ key: '', secondkey: '', comment: 'omnitts-cues', content: ttsCuePrompt(!!settings.cueEmoji, settings.engine, tags ?? false, String(settings.cueNote || ''), settings.defaultOnly === true, settings.irodori?.version), mode: 'normal', insertorder: 999, alwaysActive: true, selective: false, useRegex: false, bookVersion: 2 }],
    trigger: [],
    regex: [
      { comment: 'omnitts-image-controls', type: 'editdisplay', ableFlag: true, flag: 'g<order -10110>',
        in: '(<div class="inray-shot"[^>]{1,3000}>)',
        out: '$1<div data-omnitts-image="1" x-omnitts-image="1"><button type="button" data-omnitts-play="1" x-omnitts-play="1" title="삽화 대사 재생" aria-label="삽화 대사 재생">▶</button><span data-omnitts-cast="1" x-omnitts-cast="1"></span></div>' },
      // Code, CSS, form fields and similar raw blocks never receive a control.
      { comment: 'omnitts-guard', type: 'editdisplay', ableFlag: true, flag: `gi<order ${TTS_DISPLAY_ORDER.guard}>`,
        in: '(```[\\s\\S]*?(?:```|$)|~~~[\\s\\S]*?(?:~~~|$)|<!--[\\s\\S]*?(?:-->|$)|<(?!button [^<>]*data-omni-(?:sfx|bgm)=)(style|script|textarea|title|pre|code|svg|math|select|template|xmp|noscript|table|iframe|object|button)\\b[\\s\\S]*?(?:<\\/\\2\\s*>|$))',
        out: `${GUARD_OPEN}$1${GUARD_CLOSE}` },
      { comment: 'omnitts-dialogue', type: 'editdisplay', ableFlag: true, flag: `gu<order ${TTS_DISPLAY_ORDER.dialogue}>`,
        // A line may end in the effect ▶ (문을 닫았다 §쾅§▶): the line's own control goes after it.
        in: `${head}(?=(?:[^\\n<>\\uF8F0\\uF8F1]|${TAG})*(?:\\n|$))([^\\n]*?["“‘'「『][^\\n]*?(?:["”’'」』]|${SOUND_TAIL}))${LINE_END}`,
        out: `$1$2$3${anchor('dialogue')}$4$5` },
      { comment: 'omnitts-narration', type: 'editdisplay', ableFlag: true, flag: `gu<order ${TTS_DISPLAY_ORDER.narration}>`,
        in: `${head}(?=(?:[^\\n<>"“”‘’「」『』\\uF8F0\\uF8F1]|${TAG})*(?:\\n|$))([^\\n]*?(?:[^\\s<>:：]|${SOUND_TAIL}))${LINE_END}`,
        out: `$1$2$3${anchor('narration')}$4$5` },
      // `"대사"` alone on its line, nobody named (segment.ts reads it so too): its control is marked, so it is drawn
      // as narration's and, with narration off, gone from its first frame like narration's own (TTS_QUOTE_OFF_CSS).
      // It stays a dialogue control: the line is matched and the voice tags hidden as for any other quote.
      { comment: 'omnitts-bare-quote', type: 'editdisplay', ableFlag: true, flag: `gu<order ${TTS_DISPLAY_ORDER.bare}>`,
        in: `((?:^|\\n)[ \\t*_]*(?:${OPEN}[ \\t*_]*)*["“「『](?:[^\\n"“”「」『』<>\\uF8F0\\uF8F1]|${TAG})*["”」』](?:${SOUND_TAIL})?${BARE_ANCHOR})`,
        out: '$1 data-omnitts-bare="1"' },
      { comment: 'omnitts-release-guard', type: 'editdisplay', ableFlag: true, flag: `g<order ${TTS_DISPLAY_ORDER.release}>`,
        in: '\\uF8F1(?:<button data-omnitts-kind=[^<>]*></button>)+', out: GUARD_CLOSE },
      // `이름_2`'s number is the costume, for the viewer and the voice: never shown, whatever the name and tone show.
      // `이름_nude` (감정 에셋's 기본 nude) is one too.
      { comment: 'omnitts-hide-cue-costume', type: 'editdisplay', ableFlag: true, flag: `gu<order ${TTS_DISPLAY_ORDER.costume}>`,
        in: `(^|\\n)${HEADER_PREFIX}${SPEAKER}_(?:\\d{1,2}|[Nn][Uu][Dd][Ee])(?=[ \\t]*(?:\\([A-Za-z][A-Za-z ,\\-]{0,99}\\))?${BEFORE_ANCHORED_QUOTE})`, out: '$1$2$3$4' },
      ...hideRules,
      { comment: 'omnitts-unguard', type: 'editdisplay', ableFlag: true, flag: `g<order ${TTS_DISPLAY_ORDER.unguard}>`, in: '[\\uF8F0\\uF8F1]', out: '' },
    // Quiet: a rule that finds nothing in a message costs its own scan, not Risu's pass over the message as well.
    ].map(rule => ({ ...rule, flag: quietFlag(rule.flag) })),
  };
}
