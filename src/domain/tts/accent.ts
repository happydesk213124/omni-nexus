/**
 * 기본 억양: the language every voice is told to sound of, as a Fish delivery cue (`japanese tone`). A voice made from
 * a recording in one language keeps that accent when it reads another; the cue pulls it to the language of the line.
 * The choice is one of three languages outright, or 자동: whatever language the line is translated into.
 */
export type ToneAccent = 'off' | 'en' | 'ko' | 'ja' | 'auto';
export const TONE_ACCENTS: readonly ToneAccent[] = ['off', 'en', 'ko', 'ja', 'auto'];

/** Language codes as the translation services take them (and `jp`, `kr`, `cn` as people write them), in English. */
const NAMES: Record<string, string> = {
  en: 'english', ko: 'korean', kr: 'korean', ja: 'japanese', jp: 'japanese', zh: 'chinese', cn: 'chinese', fr: 'french', de: 'german', es: 'spanish',
  it: 'italian', pt: 'portuguese', ru: 'russian', vi: 'vietnamese', th: 'thai', id: 'indonesian', tr: 'turkish', ar: 'arabic', hi: 'hindi', nl: 'dutch',
  pl: 'polish', sv: 'swedish', uk: 'ukrainian',
};
/** A language's English name in lower case, from its code (`ja`, `zh-CN`, `pt_BR`); '' when it names none. */
export function languageWord(code: string): string {
  const base = String(code || '').trim().toLowerCase().split(/[-_]/)[0] ?? '';
  if (!/^[a-z]{2,3}$/.test(base)) return '';
  if (NAMES[base]) return NAMES[base];
  // The rest by the host's own table. A code it does not know comes back as it was given: no language, no cue.
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'language' }).of(base)?.toLowerCase() ?? '';
    return name !== base && /^[a-z][a-z -]{0,33}$/.test(name) ? name : '';
  } catch { return ''; }
}
/**
 * The accent's cue. `translated`: the language this line is translated into, '' when it is read as written; only
 * 자동 looks at it, and says nothing for a line that is not translated.
 */
export function accentCue(mode: ToneAccent | undefined, translated = ''): string {
  const word = mode === 'auto' ? languageWord(translated) : mode === 'en' || mode === 'ko' || mode === 'ja' ? languageWord(mode) : '';
  return word ? `${word} tone` : '';
}
/** The settings' base delivery: the accent first, then the cues typed (추가할 억양). */
export function baseTone(accent: string, extra: string): string {
  return [accent, String(extra || '').trim()].filter(Boolean).join(', ');
}
