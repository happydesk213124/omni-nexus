import type { TtsSegment, TtsSettings } from '../../core/tts-types';
import type { SfxRule } from '../../core/sound-types';
import { allowedTtsText } from './filter';
import { applyTtsLineRules, ttsLineRulesText } from './line-rules';
import { BGM_CUE_SCENE_MAX, bgmMarkers } from '../sound/tags';
import { sfxHits, withSfxHint, withoutSfx } from '../sound/audio';
import { INLINE_CAST_MASK_SOURCE, INLINE_SHOT_MASK_SOURCE, INLINE_WAIT_BLOCK_SOURCE, PLACE_MARKER_SOURCE } from '../prompt/inline-shot-pattern';
import { NUDE_COSTUME } from '../emotion/emotions';
import { hasCuePerson } from './cue-emoji';

/** Sound cues to list with the spoken lines: BGM markers and the effect rules in use. */
/** storySpan: paragraphs with words each side of an effect's line in its story (1 to 3; absent, 1). */
export interface TtsSoundCues { bgm: boolean; sfxRules: readonly SfxRule[]; storySpan?: number }
export const isSoundSegment = (segment: Pick<TtsSegment, 'kind'>): boolean => segment.kind === 'bgm' || segment.kind === 'sfx';
// The emoji a cue may open with (`👨 Sora:`), as cueHeader takes them off the name.
const LEAD_EMOJI = new RegExp(`^[\\s*\\p{Extended_Pictographic}\\p{Emoji_Modifier}${String.fromCodePoint(0xfe0f, 0x200d)}]+`, 'u');

export function cueLineKey(line: string): string {
  let a = 0, b = 0;
  for (const byte of new TextEncoder().encode(line.trim())) { a = (a * 131 + byte) % 2147483647; b = (b * 137 + byte) % 2147483629; }
  return `${a}-${b}`;
}

export function compactHash(value: string): string {
  let a = 2166136261, b = 5381;
  for (let i = 0; i < value.length; i++) { const c = value.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) ^ c; }
  return (a >>> 0).toString(16) + '-' + (b >>> 0).toString(16);
}
export function synthesisSignature(text: string, tone: string, fishId: string, settings: TtsSettings): string {
  // Message id, character spelling, local volume and playback speed don't affect bytes.
  // Only v5 sends a style caption. Keep v4 cache keys unchanged.
  if (settings.engine === 'irodori') return JSON.stringify([1, 'irodori', settings.irodori.url.trim(), settings.irodori.model, fishId, text, settings.irodori.format, ...(settings.irodori.version === 'v5' ? ['v5', tone] : [])]);
  if (settings.engine === 'gemini') return JSON.stringify([1, 'gemini', settings.gemini.via, settings.gemini.model.trim(), fishId, tone, text]);
  // ElevenLabs: the model, the voice, the delivery (cues in front on a model that takes tags) and the words.
  // Qwen3-TTS: the server, the model (1.7B acts on the delivery, 0.6B does not), the voice, the delivery and the words.
  if (settings.engine === 'qwen3') return JSON.stringify([1, 'qwen3', settings.qwen3.url.trim(), settings.qwen3.model, fishId, settings.qwen3.model === '0.6b' ? '' : tone.trim().toLowerCase(), text]);
  // VOICEVOX: the engine, the style and the (Japanese) words; it takes no delivery.
  if (settings.engine === 'voicevox') return JSON.stringify([1, 'voicevox', settings.voicevox.url.trim(), fishId, text]);
  if (settings.engine === 'elevenlabs') return JSON.stringify([1, 'elevenlabs', settings.eleven.model.trim(), fishId, tone.trim().toLowerCase(), text]);
  return JSON.stringify([1, settings.fish.url, settings.fish.model, fishId, tone.trim().toLowerCase(), text, settings.normalize, 'mp3']);
}
/** Fish delivery cues from a comma list: short English words only, each once. */
export function toneCues(tone: string): string[] {
  return [...new Set(String(tone || '').toLowerCase().split(',').map(v => v.trim()).filter(v => /^[a-z][a-z -]{0,39}$/.test(v)))];
}
/**
 * What a line is spoken with: its own delivery first (two cues at most, as
 * before), then the speaker's base delivery, four cues in all. With no base the
 * line's tone is returned as it was written, so cached audio keeps its key.
 */
export function speechTone(line: string, base: string): string {
  const own = toneCues(line).slice(0, 2), extra = toneCues(base).filter(cue => !own.includes(cue));
  return extra.length ? [...own, ...extra].slice(0, 4).join(', ') : line;
}
export function fishText(text: string, tone: string): string {
  return toneCues(tone).slice(0, 4).map(cue => `[${cue}]`).join('') + text;
}
export function cueHeader(value:string): {speaker:string;tone:string;costume?:number;marks?:string}|null {
  const colon=/[:：]\s*$/.test(value);
  let prefix=value.trim().replace(/[:：]\s*$/,'').trim();
  let tone='';
  const opening=prefix.indexOf('('),closing=prefix.indexOf(')',opening+1);
  if(opening>=0){if(closing!==prefix.length-1)return null;tone=prefix.slice(opening+1,closing).trim();if(!/^[a-z ,\-]{1,100}$/i.test(tone))return null;prefix=prefix.slice(0,opening).trim();}
  // A name takes a colon or a delivery before its quote. With neither, the words before a quote are prose: read as a
  // name, a sentence (말을 마치자마자 … 싶어졌다. '아, 바보 같다.') was a speaker, and a TTS character was made of it.
  else if(!colon)return null;
  const speaker=prefix.replace(/^[\s*\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F\u200D]+/u,'').replace(/\*+$/,'').trim();
  // `\uD83D\uDC69\uD83E\uDD7A: "\uB300\uC0AC"`: nobody named, the two emoji alone (a nameless extra; the cue prompt's form under \uAE30\uBCF8 \uBAA9\uC18C\uB9AC\uB9CC \uC4F0\uAE30).
  // A line all the same, spoken by the default voice the emoji say. Only with a person among them: `\uD83D\uDCF1: "\u2026"` is a
  // status line, held back as before.
  if(!speaker){const only=LEAD_EMOJI.exec(prefix)?.[0].replace(/[\s*]/g,'');return only&&hasCuePerson(only)?{speaker:'',tone,marks:only}:null;}
  if(speaker.length>80||!/[\p{L}\p{N}]/u.test(speaker)||/[<>:："“”(){}\[\]|#!`~]/.test(speaker))return null;
  // `이름_2`: the costume the speaker wears, by its number in their illustration character's list (`_0`, the default, as none).
  // `이름_nude` (감정 에셋's 기본 nude): naked, kept under its own number; whoever may not be drawn so stays dressed (the viewer).
  // 첫 대사 이모지 (cue-emoji.ts): what stood before the name is kept with the line.
  const lead=LEAD_EMOJI.exec(prefix)?.[0].replace(/[\s*]/g,''),marks=lead?{marks:lead}:{};
  const worn=/^(.*\S)_(\d{1,2}|nude)$/iu.exec(speaker),costume=worn?(/^nude$/i.test(worn[2]!)?NUDE_COSTUME:Number(worn[2])):0;
  if(worn)return costume?{speaker:worn[1]!.trim(),tone,costume,...marks}:{speaker:worn[1]!.trim(),tone,...marks};
  return {speaker,tone,...marks};
}
/** A quote opened by a single mark: the cue prompt's form for a thought (`Name (delivery): 'Thought'`). */
const isThought=(quote:string):boolean=>/^['‘]/.test(quote.trim());
export function quotedCue(value:string):string|null {
  const body=value.trim();
  if(body.length>8002)return null;
  for(const [open,close] of [['"','"'],['“','”'],["'","'"],['‘','’'],['「','」'],['『','』']])if(body.startsWith(open)&&body.endsWith(close)&&body.length>2)return body.slice(1,-1);
  return null;
}
export function parseCueLine(line: string, id: string): TtsSegment | null {
  const value = line.trim();
  if (!value || value.length > 8000 || /[<>]/.test(value) || value.includes('{{') || value.includes('[[@') || /\[\[bgm:/i.test(value) || /^[|#!`~]/.test(value)) return null;
  const quotes=['"','“',"'",'‘','「','『'].map(q=>value.indexOf(q)).filter(n=>n>0).sort((a,b)=>a-b);
  for(const quote of quotes){const header=cueHeader(value.slice(0,quote)),speech=quotedCue(value.slice(quote));if(header&&speech)return {id,...header,text:speech,kind:'dialogue',...(isThought(value.slice(quote))?{thought:true}:{}),start:0,end:line.length};}
  if(/[:：]\s*$/.test(value)&&cueHeader(value))return null;
  // `'혼잣말'` with nobody named: the monologue card speaks it. Apostrophes inside words (don't) don't count as quotes.
  const whole=/^['‘]/.test(value)?quotedCue(value):null;
  if(whole&&!/['‘’]/.test(whole.replace(/(?<=\p{L})['’](?=\p{L})/gu,'')))return {id,speaker:'',tone:'',text:whole,kind:'dialogue',monologue:true,start:0,end:line.length};
  // `"대사"` with nobody named (the name left out): a line all the same, with no card and no role, so 기본 목소리's
  // woman's voice speaks it; 나레이션 off switches it off too (ttsWithNarration). One quote only: `"안녕." 그녀가 웃었다. "오랜만이야."` is not this.
  const bare=/^["“「『]/.test(value)?quotedCue(value):null;
  if(bare&&!/["“”「」『』]/.test(bare))return {id,speaker:'',tone:'',text:bare,kind:'dialogue',start:0,end:line.length};
  // Prose that ends in one quote, nobody named before it (…싶어졌다. '아, 바보 같다.'): narration, quote and all. Words ending
  // in a colon or a delivery are a cue gone wrong, kept back as before.
  const first=quotes[0],unquoted=(text:string)=>!/["“”‘’「」『』']/.test(text.replace(/(?<=\p{L})['’](?=\p{L})/gu,''));
  const tail=first===undefined?null:quotedCue(value.slice(first)),before=first===undefined?'':value.slice(0,first).trim();
  if(tail!==null&&unquoted(tail)&&unquoted(before)&&!/[:：)]$/.test(before))return { id, speaker: '', tone: '', text: value, kind: 'narration', start: 0, end: line.length };
  // A short single-quoted word inside prose ('디지털 데이터') is emphasis, not speech.
  const prose=value.replace(/(?<=\S[ \t]?)['‘][^'‘’\n]{1,30}['’](?=[ \t]?[\p{L}\p{N}])/gu,'');
  // Parentheses are prose ((작게) 한숨을 쉬었다): only a speaker header ending in a colon is held back, above.
  if (/["“‘「『']/.test(prose) || /[:：]\s*'/.test(value)) return null;
  return { id, speaker: '', tone: '', text: value, kind: 'narration', start: 0, end: line.length };
}
const VOID_TAG = /^<(?:img|br|hr|input|source|meta|link|wbr|audio|video)\b[^>]*>$/i;
// Only real HTML containers open a block to skip. Anything else that starts with
// "<" is text on screen: a model copying a preset's `<47>` or `<43 date="…">`
// message header hid every line below it until the next blank line.
const BLOCK_TAG = /^<(?:div|details|summary|table|thead|tbody|tfoot|tr|td|th|section|article|aside|header|footer|nav|main|figure|figcaption|ul|ol|li|dl|dt|dd|pre|blockquote|form|fieldset|center|style|script|svg|iframe|textarea|select|template|noscript|canvas|object|math)(?=[\s>/])/i;
function oneLineTag(line: string): boolean {
  return VOID_TAG.test(line) || /^<[a-z][\w-]*\b[^>]*\/>$/i.test(line) || /^<!--.*-->$/.test(line) || /^<([a-z][\w-]*)\b[^>]*>.*<\/\1\s*>$/i.test(line);
}
// Built once: it was compiled again for every message of every scan.
const MASKED = new RegExp(`${INLINE_WAIT_BLOCK_SOURCE}|${INLINE_CAST_MASK_SOURCE}|${INLINE_SHOT_MASK_SOURCE}|${PLACE_MARKER_SOURCE}`, 'gi');
/**
 * The messages cut last, by their text and everything else the cut depends on. A scan of the chat cuts every message
 * on screen, a tap on ▶ its message, a look for a speaker's emoji up to forty replies, and all of them cut the same
 * settled replies over and over: only the reply being written is new text. Each caller gets rows of its own (some
 * write a speaker or a costume into theirs).
 */
const CUTS = 80, cuts = new Map<string, TtsSegment[]>();
const ownRows = (list: readonly TtsSegment[]): TtsSegment[] => list.map(segment => (segment.tags ? { ...segment, tags: [...segment.tags] } : { ...segment }));
export function parseTtsMessage(text: string, excludeTerms: readonly string[] = [], skipChars = 1, requireLetter = true, sound?: TtsSoundCues): TtsSegment[] {
  const key = `${JSON.stringify([excludeTerms, skipChars, requireLetter, sound ? [sound.bgm, sound.storySpan, sound.sfxRules] : 0, ttsLineRulesText()])}|${text}`;
  const hit = cuts.get(key);
  // Read again goes to the back: the ones dropped are the ones longest unread.
  if (hit) { cuts.delete(key); cuts.set(key, hit); return ownRows(hit); }
  const made = cutTtsMessage(text, excludeTerms, skipChars, requireLetter, sound);
  cuts.set(key, made);
  if (cuts.size > CUTS) cuts.delete(cuts.keys().next().value!);
  return ownRows(made);
}
function cutTtsMessage(text: string, excludeTerms: readonly string[], skipChars: number, requireLetter: boolean, sound?: TtsSoundCues): TtsSegment[] {
  // Streaming-tag blocks are image slots (a cast block a registration), never read; nor is a place mark.
  // Blanked in place, so every offset still points at the source.
  MASKED.lastIndex = 0;
  const raw = text.replace(MASKED, block => block.replace(/[^\n]/g, ' ')).split('\n');
  // 빼고 읽을 정규식 first, so what is read, what the chat's ▶ is matched by and the captions all lack those marks. Each
  // offset (and so a line's source key) still counts the line as it was: `size` is its length before the rules.
  const lines = raw.map(line => applyTtsLineRules(line)), size = (at: number): number => raw[at]!.length;
  const response = /^#[*\t ]*(?:Response|응답|応答|响应|OOC)[*\t ]*$/;
  const beginning = lines.findIndex(line => response.test(line.trim()));
  let fenced = false, html = false, hidden = '', post = false, offset = 0;
  const result: TtsSegment[] = [];
  /**
   * The sound cues in a line, split by where they sit in the words that are
   * read (a dialogue's quote, not its speaker header): one in the first half
   * plays before the line, one in the second half after it
   * (§끼이익§ 문이 열렸다 → effect, line; 문을 닫았다 §쾅§ → line, effect).
   */
  /**
   * The story an effect word is matched with: the paragraph before, its own line, the paragraph after, each without
   * its sound marks. The cue usually stands alone on its line (`§쾅§` above 「문이 닫혔다.」), so its line alone said
   * nothing; the sound belongs most to the line after it, which is why that one is never left out.
   */
  const plain = (text: string) => withoutSfx(text.replace(/\[\[bgm:[^\]\n]{1,200}\]\]/gi, ''), sound!.sfxRules).replace(/\s+/g, ' ').trim();
  /**
   * The scene a music cue scores: what is written after it, as far as BGM_CUE_SCENE_MAX (the cue stands just before
   * the lines it belongs to, so the start of them says what the scene is). A cue with almost nothing after it, at
   * the end of a reply, takes the end of what came before as well.
   */
  const scene = (number: number, line: string, from: number): string => {
    const prose = (text: string) => plain(text.replace(/<[^>\n]*>/g, ' ').replace(/\{\{[^}\n]*\}\}/g, ' '));
    let after = prose(line.slice(from));
    for (let i = number; i < lines.length && after.length < BGM_CUE_SCENE_MAX; i++) { const text = prose(lines[i]!); if (text) after += (after ? ' ' : '') + text; }
    after = after.slice(0, BGM_CUE_SCENE_MAX);
    if (after.length >= 80) return after;
    let before = prose(line.slice(0, Math.max(0, from)));
    for (let i = number - 2; i >= 0 && before.length < BGM_CUE_SCENE_MAX; i--) { const text = prose(lines[i]!); if (text) before = text + (before ? ' ' : '') + before; }
    return [before.slice(-(BGM_CUE_SCENE_MAX - after.length)).trim(), after].filter(Boolean).join(' ');
  };
  // 앞뒤 문단 수: how many paragraphs with words in them each side, each side's length growing with it.
  const span = Math.min(3, Math.max(1, Math.round(Number(sound?.storySpan) || 1)));
  const story = (number: number, line: string): string => {
    const near = (from: number, step: number) => {
      const found: string[] = [];
      for (let i = from; i >= 0 && i < lines.length && Math.abs(i - from) < 6 * span && found.length < span; i += step) { const text = plain(lines[i]!); if (text) found.push(text); }
      return (step < 0 ? found.reverse() : found).join('\n');
    };
    const own = plain(line), before = near(number - 2, -1), after = near(number, 1);
    return [before.slice(-200 * span), own.slice(0, 250), after.slice(0, 250 * span)].filter(Boolean).join('\n');
  };
  const cues = (line: string, number: number, at: number, spoken?: string): { before: TtsSegment[]; after: TtsSegment[] } => {
    const out = { before: [] as TtsSegment[], after: [] as TtsSegment[] }, from = spoken ? Math.max(0, line.indexOf(spoken)) : line.length - line.trimStart().length;
    const middle = from + (spoken ? spoken.length : line.trimEnd().length - from) / 2;
    const found = [
      ...(sound!.bgm ? bgmMarkers(line).map(hit => ({ index: hit.index, length: hit.length, kind: 'bgm' as const, text: hit.tags.join(', '), tags: hit.tags })) : []),
      ...sfxHits(line, sound!.sfxRules).map(hit => ({ index: hit.index, length: hit.length, kind: 'sfx' as const, text: hit.word, tags: undefined, hint: hit.hint })),
    ].sort((a, b) => a.index - b.index);
    // A BGM cue always comes first: the music is set before the line.
    found.forEach((cue, k) => { if (cue.text) (cue.kind === 'sfx' && cue.index + cue.length / 2 > middle ? out.after : out.before).push({ id: `${number}:${cue.kind}${k}`, speaker: '', tone: '', text: cue.text, kind: cue.kind, ...(cue.tags ? { tags: cue.tags, context: scene(number, line, cue.index + cue.length) } : { context: withSfxHint(story(number, line), 'hint' in cue ? cue.hint : '') }), start: at + cue.index, end: at + cue.index + cue.length }); });
    return out;
  };
  const none = { before: [] as TtsSegment[], after: [] as TtsSegment[] };
  for(let index=0;index<lines.length;index++) {
    const line=lines[index];
    const trimmed = line.trim();
    const tag = /^<(thoughts|think|analysis|reasoning)(?:\s|>)/i.exec(trimmed);
    if (tag) hidden = tag[1]!.toLowerCase();
    if (/^#[*\t ]*(Post-response|사후응답|事後応答)/.test(trimmed)) post = true;
    if (hidden || post || index <= beginning) {
      if (hidden && trimmed.toLowerCase().includes(`</${hidden}>`)) hidden = '';
      offset += size(index) + 1; continue;
    }
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) fenced = !fenced;
    else if (!fenced) {
      // Only a tag that opens a block (<div>, <details>…) hides the lines after it;
      // a one-line tag such as <img …> or <span>…</span> hides just its own line.
      if (!html && BLOCK_TAG.test(trimmed) && !oneLineTag(trimmed)) html = true;
      if (!trimmed) html = false;
      if(!html && /[:：]\s*$/.test(trimmed)){
        const header=cueHeader(trimmed),next=lines[index+1],speech=next===undefined?null:quotedCue(next);
        if(header&&speech&&!/[<>]/.test(speech)){
          const spoken = sound ? withoutSfx(speech, sound.sfxRules) : speech;
          const around = sound ? cues(next, index + 2, offset + size(index) + 1, speech) : none;
          result.push(...around.before);
          if (allowedTtsText(spoken, excludeTerms, skipChars, requireLetter)) result.push({id:String(index+1),...header,text:speech,...(spoken !== speech ? { spoken } : {}),kind:'dialogue',...(isThought(next)?{thought:true}:{}),start:offset,end:offset+size(index)+1+size(index+1)});
          result.push(...around.after);
          offset+=size(index)+1+size(index+1)+1;index++;continue;
        }
      }
      const segment = !html ? parseCueLine(line, String(index + 1)) : null;
      const around = !html && sound ? cues(line, index + 1, offset, segment?.kind === 'dialogue' ? segment.text : undefined) : none;
      result.push(...around.before);
      const spoken = segment && sound ? withoutSfx(segment.text, sound.sfxRules) : segment?.text;
      if (segment && allowedTtsText(spoken!, excludeTerms, skipChars, requireLetter)) result.push({ ...segment, ...(spoken !== segment.text ? { spoken } : {}), start: offset, end: offset + size(index) });
      result.push(...around.after);
    }
    offset += size(index) + 1;
  }
  return result;
}
