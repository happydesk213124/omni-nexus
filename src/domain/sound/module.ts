import type { SfxRule, SoundItem, SoundKind, SoundSettings } from '../../core/sound-types';
import { bgmPromptText } from './tags';
import { sfxMarksProblem, sfxRuleMarks } from './audio';
import { buttonNumber, importantCss, tokenGuardScripts } from '../inray-display';
import type { ControlState } from '../tts/module';

export const SOUND_MODULES: Record<SoundKind, { id: string; name: string; description: string }> = {
  bgm: { id: 'omni-bgm', name: '⚛️ omni bgm', description: 'BGM 파일과 [[bgm:…]] 표시. 재생은 Omni Nexus 플러그인이 담당합니다.' },
  sfx: { id: 'omni-sfx', name: '⚛️ omni 효과음', description: '효과음 파일과 효과음 버튼. 재생은 Omni Nexus 플러그인이 담당합니다.' },
};
/**
 * Display order: before the OmniTTS rules (-10200…), so the BGM marker is a
 * button by the time TTS looks for lines to read, and after every module that
 * keeps the default order (higher runs first).
 *
 * Effects run first of all by default (`sfxFirst`): other modules often restyle
 * `§쾅§` into their own box and drop the marks, and a rule running after them
 * found nothing to put ▶ on. Run first, ▶ follows the marks, and their rule still
 * matches the marks themselves. Off: the old place, after every other module.
 */
export const SOUND_DISPLAY_ORDER = { bgm: -10120, sfx: -10130, sfxFirst: 10130 } as const;

// Like the OmniTTS control: the glyph is CSS only, so the line's text (which
// TTS reads and matches against the source) carries no ♪ or ▶ of its own.
const BUTTON = (selector: string, glyph: string, size: number) => `${selector}{display:inline-flex;align-items:center;justify-content:center;vertical-align:middle;box-sizing:border-box;width:22px;height:22px;min-width:0;min-height:0;margin:0 0 0 .3em;padding:0;`
  + `border-radius:50%;border:1px solid #9aa3b5;background:#3b4150;color:#e7eaf0;font-size:${size}px;line-height:1;cursor:pointer;box-shadow:none}${selector}::before{content:"${glyph}"}${selector}:hover{background:#525a6c}`;
// An effect plays through the voice player like a line, so its ▶ shows the same states as a TTS control, as still
// as that one (tts/module.ts): lit while it is fetched, played or held, three dots while fetched, two bars while held.
const LIVE = 'background:#7132f5;border-color:#d8c8ff;color:#fff';
const SIGN = 'content:"";display:block;box-sizing:border-box';
const STATE_SIGN = {
  loading: `${SIGN};width:12px;height:4px;background:radial-gradient(circle,currentColor 1.5px,transparent 2px) 0 50%/4px 4px repeat-x`,
  paused: `${SIGN};width:9px;height:10px;border-width:0 3px;border-color:currentColor;border-style:solid`,
} as const;
const marked = (button: string, state: ControlState) => `${button}[x-omnitts-state="${state}"]`;
const SFX_STATE_CSS = [
  `${(['loading', 'playing', 'paused'] as const).map(state => marked('[data-omni-sfx]', state)).join(',')}{${LIVE}}`,
  `${marked('[data-omni-sfx]', 'loading')}::before{${STATE_SIGN.loading}}`,
  `${marked('[data-omni-sfx]', 'paused')}::before{${STATE_SIGN.paused}}`,
].join('');
/** ♪ is lit only while its track is fetched: the music then plays under the voice, with no playing state on the button. */
const BGM_STATE_CSS = `${marked('[data-omni-bgm]', 'loading')}{${LIVE}}${marked('[data-omni-bgm]', 'loading')}::before{${STATE_SIGN.loading}}`;
/**
 * The same look for the button `selector` finds: the plugin writes it into one <style> outside the chat for a button
 * found by its number, so it holds while Risu draws the reply again. ♪ has the fetching state alone.
 */
export function soundStateCss(selector: string, kind: SoundKind, state: ControlState): string {
  if (kind === 'bgm' && state !== 'loading') return '';
  return `${selector}{${importantCss(LIVE)}}` + (state === 'playing' ? '' : `${selector}::before{${importantCss(STATE_SIGN[state])}}`);
}
export const SOUND_MODULE_CSS: Record<SoundKind, string> = { bgm: BUTTON('[data-omni-bgm]', '♪', 12) + BGM_STATE_CSS, sfx: BUTTON('[data-omni-sfx]', '▶', 9) + SFX_STATE_CSS };
// Each button is numbered by Risu (inray-display.ts `buttonNumber`): b1, b2… for ♪, and for ▶ a count of its own per
// effect rule (s0-1, s0-2…, s1-1…), as every rule is a pass of its own and starts from one.
const bgmButton = `<span data-omni-bgm-tail="1"><button type="button" data-omni-bgm="1" x-omni-bgm="1" title="BGM 재생" aria-label="BGM 재생"${buttonNumber('b', 'omnib')}></button></span>`;
const sfxButton = (rule: number) => `<span data-omni-sfx-tail="1"><button type="button" data-omni-sfx="1" x-omni-sfx="1" title="효과음 재생" aria-label="효과음 재생"${buttonNumber(`s${rule}-`, 'omnis')}></button></span>`;
// A ▶ as it stands in the message once drawn, its number counted.
const SFX_BUTTON = '<span data-omni-sfx-tail="1"><button [^<>\\n]*></button></span>';
/** The built-in rule: § 효과음 §. */
export const SFX_SECTION_RULE = 'section-sign';
/**
 * The effect instruction, in the marks of the rule the chat will show. `hint` (효과음 설명 붙이기): the word is followed
 * by `|` and a few words of what makes the sound, which picking reads and the chat hides; marks that hold a `|`
 * themselves cannot carry one.
 */
export function sfxCuePrompt(rule: Pick<SfxRule, 'open' | 'close'>, hint = false): string {
  const described = hint && !(rule.open + rule.close).includes('|');
  return `@@depth 0
<OmniSFX>
A distinct sound (door slam, thunder, footsteps, gunshot, kiss, slurping): a 1–4 word sound word in the reply's language between ${rule.open} and ${rule.close}, ${described ? 'then | and 2–5 words of what makes the sound, ' : ''}on a line of its own, just before the line it belongs to, at most five per reply:
${rule.open}${described ? '쾅|문 닫히는 소리' : '쾅'}${rule.close}
문이 닫혔다.
Never inside a narration or dialogue line, quotes, names or code; never explain the marks.
</OmniSFX>`;
}
export const SFX_CUE_PROMPT = sfxCuePrompt({ open: '§', close: '§' });

/** Module assets for files stored in this kind's module: [name, path, name]. */
function assets(items: readonly SoundItem[]): [string, string, string][] {
  return items.filter(item => item.source === 'asset' && item.assetName && item.assetPath).map(item => [item.assetName!, item.assetPath!, item.assetName!]);
}

export function soundModule(kind: SoundKind, settings: SoundSettings, items: readonly SoundItem[]): RisuModule {
  const meta = SOUND_MODULES[kind];
  const rules = settings.sfxRules.filter(rule => rule.enabled && !sfxMarksProblem(rule.open, rule.close));
  const regex = kind === 'bgm'
    // The whole marker line becomes a quiet ♪ control; the text itself is untouched in the chat log.
    // no_end_nl: Risu otherwise adds a line break after an output that ends in `>`.
    ? [{ comment: 'omni-bgm-marker', type: 'editdisplay', ableFlag: true, flag: `gi<order ${SOUND_DISPLAY_ORDER.bgm},no_end_nl>`, in: '\\[\\[bgm:[^\\]\\n]{1,200}\\]\\][ \\t]*', out: bgmButton }, ...tokenGuardScripts()]
    : rules.flatMap((rule, at) => {
      const effect = (suffix: string, order: number, input: string, output: string) => ({ comment: `omni-sfx-${rule.id}${suffix}`, type: 'editdisplay', ableFlag: true, flag: `gu<order ${order},no_end_nl>`, in: input, out: output });
      // The writer's description (`§티틱|불 타는 소리§`) is for picking the sound: the chat shows the word alone.
      const marks = sfxRuleMarks(rule);
      if (!settings.sfxFirst) return [effect('', SOUND_DISPLAY_ORDER.sfx, `(${marks.open})(${marks.word})${marks.hint}(${marks.close})`, `$1$2$3${sfxButton(at)}`)];
      return [
        // First, ▶ goes inside the marks: a module that restyles `§…§` into its own
        // box carries it along, so it sits right after the word, on the same line.
        effect('', SOUND_DISPLAY_ORDER.sfxFirst, `(${marks.open})(${marks.word})${marks.hint}(${marks.close})`, `$1$2${sfxButton(at)}$3`),
        // Last, when no module took the marks: ▶ steps out after the closing mark, the very button, its number with it.
        effect('-after', SOUND_DISPLAY_ORDER.sfx, `(${SFX_BUTTON})(${marks.close})`, '$2$1'),
      ];
    });
  const book = (comment: string, content: string, insertorder: number) => ({ key: '', secondkey: '', comment, content, mode: 'normal', insertorder, alwaysActive: true, selective: false, useRegex: false, bookVersion: 2 });
  const lorebook = kind === 'bgm'
    ? settings.bgmPrompt ? [book('omni-bgm-cues', `@@depth 0\n<OmniBGM>\n${bgmPromptText(settings.bgmTags)}\n</OmniBGM>`, 998)] : []
    : settings.sfxCue && rules[0] ? [book('omni-sfx-cues', sfxCuePrompt(rules[0], settings.sfxHint), 997)] : [];
  return { id: meta.id, namespace: meta.id, name: meta.name, description: meta.description, hideIcon: false, lowLevelAccess: false, backgroundEmbedding: `<style>${SOUND_MODULE_CSS[kind]}</style>`, trigger: [], lorebook, regex, assets: assets(items) };
}
