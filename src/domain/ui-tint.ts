/**
 * The reader's look (관리 › 화면 › 밝기 · 색) for windows drawn outside the settings window: 샷 태그 수정, the sound
 * permission prompt. The same samples as the 2.0 shell (docs/ui-2.0-shell.html `TINTS`) and the floating viewer
 * (float-viewer-style.js `NX_FLOAT_TINTS`): [accent, text on it, accent as text], dark first, then light.
 */
const TINTS: Record<string, [[string, string, string], [string, string, string]]> = {
  gold: [['#e8b84f', '#201704', '#f0c868'], ['#b47a0d', '#fff', '#8c5e06']],
  coral: [['#ff9a6b', '#2b1004', '#ffb08b'], ['#cf541b', '#fff', '#ab4313']],
  rose: [['#f08aa6', '#2a0b14', '#f6a5bb'], ['#c2385f', '#fff', '#a32a4d']],
  violet: [['#a98bff', '#150b33', '#bfa8ff'], ['#6b46e0', '#fff', '#5531c4']],
  sky: [['#6cc4f5', '#04202f', '#8fd3f8'], ['#0f7fb8', '#fff', '#0b6796']],
  green: [['#6fd49a', '#052314', '#8fe0b1'], ['#1f8f58', '#fff', '#17734a']],
};

export interface UiLook { light: boolean; accent: string; ink: string; text: string }

/** The look a card's settings ask for; `prefersLight` is the device's own when the theme follows the system. */
export function uiLook(card: { ui_theme?: unknown; ui_tint?: unknown } | undefined, prefersLight: boolean): UiLook {
  const mode = String(card?.ui_theme || 'system');
  const light = mode === 'light' || (mode !== 'dark' && prefersLight);
  const [accent, ink, text] = (TINTS[String(card?.ui_tint || 'gold')] || TINTS.gold!)[light ? 1 : 0];
  return { light, accent, ink, text };
}

/** The look as CSS custom properties, for a style attribute. */
export const lookVars = (look: UiLook): string => `--accent:${look.accent};--accent-ink:${look.ink};--accent-text:${look.text};`;
