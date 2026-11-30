import { read } from './store';

/** Accent samples: [accent, text on it, the accent as text] for dark, then for light. The mark takes the accent too. */
export const TINTS: Readonly<Record<string, { name: string; d: readonly [string, string, string]; l: readonly [string, string, string] }>> = {
  gold: { name: '금', d: ['#e8b84f', '#201704', '#f0c868'], l: ['#b47a0d', '#fff', '#8c5e06'] },
  coral: { name: '주황', d: ['#ff9a6b', '#2b1004', '#ffb08b'], l: ['#cf541b', '#fff', '#ab4313'] },
  rose: { name: '장미', d: ['#f08aa6', '#2a0b14', '#f6a5bb'], l: ['#c2385f', '#fff', '#a32a4d'] },
  violet: { name: '보라', d: ['#a98bff', '#150b33', '#bfa8ff'], l: ['#6b46e0', '#fff', '#5531c4'] },
  sky: { name: '하늘', d: ['#6cc4f5', '#04202f', '#8fd3f8'], l: ['#0f7fb8', '#fff', '#0b6796'] },
  green: { name: '풀', d: ['#6fd49a', '#052314', '#8fe0b1'], l: ['#1f8f58', '#fff', '#17734a'] },
};
const THEMES: readonly (readonly [string, string])[] = [['system', '시스템 따라'], ['light', '밝게'], ['dark', '어둡게']];

export const theme = (): string => { const saved = String(read('card.ui_theme') || ''); return saved === 'light' || saved === 'dark' ? saved : 'system'; };
export const tint = (): string => { const saved = String(read('card.ui_tint') || ''); return TINTS[saved] ? saved : 'gold'; };

/** Light or dark for the window: the saved choice, else what the device asks for. */
export function mode(): 'light' | 'dark' {
  const saved = theme();
  if (saved !== 'system') return saved as 'light' | 'dark';
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

/** Light and dark differ only in tokens, and an accent is three values: both are set on the host. */
export function applyLook(host: HTMLElement): void {
  const now = mode();
  host.dataset.mode = now;
  const [accent, ink, asText] = TINTS[tint()]![now === 'light' ? 'l' : 'd'];
  host.style.setProperty('--accent', accent);
  host.style.setProperty('--accent-ink', ink);
  host.style.setProperty('--accent-text', asText);
}

export function lookHtml(): string {
  const chosen = tint();
  return `<div class="card"><div class="row col"><div class="name"><span>밝기</span></div><div class="ctl"><div class="seg">${THEMES.map(([value, label]) => `<button data-look="ui_theme" data-val="${value}" aria-pressed="${theme() === value}">${label}</button>`).join('')}</div></div></div>`
    + `<div class="row"><div class="name"><span>색</span><em>${TINTS[chosen]!.name}</em></div><div class="ctl">${Object.entries(TINTS).map(([key, sample]) => `<button class="swatch" data-look="ui_tint" data-val="${key}" aria-pressed="${chosen === key}" aria-label="${sample.name}" style="--c:${sample.d[0]}"></button>`).join('')}</div></div></div>`;
}
