// The look of the deck is the 2.0 shell's (docs/ui-2.0-shell.html `.fv`): one panel in the reader's own theme and
// tint, line icons over small names, rows divided by hairlines. Colours are tokens set on the root (nxFloatTheme);
// whatever is laid inside the deck (the sound card src/tts-ui/host-viewer.ts paints) uses the same tokens.
const NX_FLOAT_CSS = `
[x-nx-float]{box-sizing:border-box;flex-direction:column;gap:0;padding:0;background:var(--nx-panel);will-change:transform;contain:layout style;-webkit-backdrop-filter:none !important;backdrop-filter:none !important;border:1px solid var(--nx-line);border-radius:18px;box-shadow:0 10px 30px rgba(0,0,0,.35);touch-action:none;user-select:none;-webkit-user-select:none;font:13px/1.45 system-ui,"Noto Sans KR","Apple SD Gothic Neo",sans-serif;color:var(--nx-text);transition:background .45s ease,border-color .45s ease,opacity .45s ease;}
[x-nx-float] *{box-sizing:border-box;}
[x-nx-float] button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;}
[x-nx-float] svg{display:block;flex:none;pointer-events:none;}
/* the picture */
[x-nx-float-body]{position:relative;min-height:0;overflow:hidden;background:transparent;border-radius:17px 17px 0 0;cursor:grab;}
[x-nx-float-body] img{display:block;max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;pointer-events:none;}
/* on the picture: what is about that picture, as small chips over its foot, and ‹ n/m › under them */
[x-nx-float-head]{position:absolute;inset:0;z-index:2;pointer-events:none;transition:opacity .25s ease;}
[x-nx-float-headbtns]{position:absolute;left:0;right:0;bottom:44px;display:flex;justify-content:center;gap:4px;pointer-events:none;}
[x-nx-float-head] button,[x-nx-float-nav="main"] button,[x-nx-float-navinfo]{height:28px;padding:0 9px;border-radius:999px;font-size:11px;font-weight:600;color:#fff;background:rgba(16,15,13,.72);white-space:nowrap;}
[x-nx-float-head] button{min-width:40px;}
[x-nx-float-head] button:active,[x-nx-float-nav] button:active,[x-nx-float-foldgrid] button:active,[x-nx-float-quick] button:active{transform:scale(.94);}
[x-nx-float-nav]{transition:opacity .25s ease;}
[x-nx-float-nav="main"]{position:absolute;left:0;right:0;bottom:8px;z-index:2;align-items:center;justify-content:center;gap:4px;}
[x-nx-float-nav="main"] button{min-width:34px;display:grid;place-items:center;}
[x-nx-float-navinfo]{align-items:center;gap:6px;font-variant-numeric:tabular-nums;}
[x-nx-float-dots]{letter-spacing:2px;font-size:9px;}
[x-nx-float-navbtns]{display:contents;}
[x-nx-float-prev-off="true"] [x-nx-float-btn="prev"],[x-nx-float-next-off="true"] [x-nx-float-btn="next"]{opacity:.35;}
/* Faded until the deck is hovered (a pointer) or tapped (a finger: the first tap only shows them). */
[x-nx-float-head],[x-nx-float-nav="main"]{opacity:0!important;}
[x-nx-float-head] button,[x-nx-float-nav="main"] button{pointer-events:none;}
@media(hover:hover){
  [x-nx-float]:is(:hover,:focus-within) [x-nx-float-head],
  [x-nx-float]:is(:hover,:focus-within) [x-nx-float-nav="main"]{opacity:1!important;}
  [x-nx-float]:is(:hover,:focus-within) [x-nx-float-head] button,
  [x-nx-float]:is(:hover,:focus-within) [x-nx-float-nav="main"] button{pointer-events:auto;}
}
@media(hover:none){
  [x-nx-float-head],[x-nx-float-nav="main"]{opacity:var(--nx-float-touch-opacity,0)!important;}
  [x-nx-float-head] button,[x-nx-float-nav="main"] button{pointer-events:var(--nx-float-touch-events,none);}
}
/* the mini bar: the mark, what is being read, − to tuck the deck away. It is the handle the deck is moved by. */
[x-nx-float-foldgrip]{position:relative;flex:none;align-items:center;gap:6px;height:40px;padding:0 6px 0 8px;touch-action:none;cursor:grab;color:var(--nx-mute);font-size:12px;transition:opacity .45s ease;}
[x-nx-float-foldgrip]:active{cursor:grabbing;}
[x-nx-float-mark]{flex:none;display:grid;place-items:center;width:20px;height:20px;}
[x-nx-float-minilabel]{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--nx-text);font-weight:700;}
[x-nx-float-mini]{flex:1;min-width:0;align-items:center;gap:6px;overflow:hidden;}
/* what is being drawn now, said on the mini bar while a job runs */
[x-nx-float-job]{flex:none;max-width:46%;height:22px;padding:0 8px;border-radius:999px;font:600 11px/22px system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--nx-accent-text);background:var(--nx-accent-soft);font-variant-numeric:tabular-nums;}
[x-nx-float-foldgrip] > button,[x-nx-float-nav="fold"] button{flex:none;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:var(--nx-panel2);color:var(--nx-text);}
[x-nx-float-nav="fold"]{flex:none;align-items:center;gap:2px;}
[x-nx-float-nav="fold"] [x-nx-float-count]{order:1;min-width:30px;text-align:center;font:600 12px/1 system-ui;color:var(--nx-text);font-variant-numeric:tabular-nums;}
[x-nx-float-nav="fold"] [x-nx-float-btn="next"]{order:2;}
/* the deck: two rows that never move */
[x-nx-float-foldgrid]{flex:none;grid-template-columns:repeat(60,1fr);grid-auto-rows:48px;transition:opacity .45s ease;}
[x-nx-float-foldgrid] button{grid-column:span 12;display:grid;justify-items:center;align-content:center;gap:2px;min-width:0;border-top:1px solid var(--nx-line);color:var(--nx-mute);font-size:10px;letter-spacing:-.2px;white-space:nowrap;overflow:hidden;}
[x-nx-float-foldgrid] button:is([x-nx-float-btn="tag"],[x-nx-float-btn="regen"],[x-nx-float-btn="stop"]){grid-column:span 20;}
@media(hover:hover){[x-nx-float-foldgrid] button:hover,[x-nx-float-quick] button:hover{background:var(--nx-panel2);}}
/* The bottom row (태그 생성 · 전부 리롤 · 중지) is the window's foot: its two end buttons take the window's corners
   (18px less its 1px border), so a hover's fill stays inside the rounded frame rather than poking out square. */
[x-nx-float-foldgrid] button[x-nx-float-btn="tag"]{border-bottom-left-radius:17px;}
[x-nx-float-foldgrid] button[x-nx-float-btn="stop"]{border-bottom-right-radius:17px;}
[x-nx-float] [x-nx-float-active="true"]{color:var(--nx-accent-text) !important;background:var(--nx-accent-soft) !important;}
/* a card: what a deck button opens, laid right above the mini bar so the rows stay where they are */
[x-nx-float-card]{background:var(--nx-panel);color:var(--nx-text);border:1px solid var(--nx-line);overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;font-size:12px;}
[x-nx-float-quick]{padding:10px;gap:6px;flex-wrap:wrap;align-items:center;justify-content:center;}
[x-nx-float-quick] button{min-width:36px;min-height:36px;padding:0 8px;border-radius:12px;background:var(--nx-panel2);color:var(--nx-text);font-size:18px;line-height:1;}
[x-nx-float-quick] button:is([x-nx-float-btn="preset"],[x-nx-float-btn="note"]){flex:1 1 40%;min-height:40px;font-size:12px;font-weight:600;}
[x-nx-float-quick] [x-omni-count-value]{display:none;}
[x-nx-float-quicktag]{color:var(--nx-mute);font-size:15px;padding:0 8px;}
[x-nx-float-quicklabel]{order:0;}
[x-nx-float-btn="min-down"]{order:2;}[x-nx-float-quicknum="min"]{order:3;}[x-nx-float-btn="min-up"]{order:4;}
[x-nx-float-quicktag="to"]{order:5;}[x-nx-float-btn="max-down"]{order:6;}[x-nx-float-quicknum="max"]{order:7;}[x-nx-float-btn="max-up"]{order:8;}
[x-nx-float-quick] button:is([x-nx-float-btn="preset"],[x-nx-float-btn="note"]){order:9;}
[x-nx-float-quicknum]{min-width:24px;text-align:center;font-size:15px;font-weight:700;font-variant-numeric:tabular-nums;}
/* With the plugin's panel under it, 스타일 and 노트 are the panel's (a style is picked right there). */
[x-nx-float-cards="1"] [x-nx-float-quick] button:is([x-nx-float-btn="preset"],[x-nx-float-btn="note"]){display:none;}
[x-nx-float-panel]{padding:2px 10px 10px;}
/* its name on a line of its own, then − n + ~ − m +, then 스타일 and 노트 */
[x-nx-float-quicklabel]{flex:1 1 100%;text-align:center;color:var(--nx-mute);}
[x-nx-float-resize]{position:absolute;right:0;bottom:0;width:22px;height:22px;cursor:nwse-resize;touch-action:none;border-bottom-right-radius:17px;transition:opacity .45s ease;}
[x-nx-float-resize]::after{content:"";position:absolute;right:4px;bottom:4px;width:11px;height:11px;background:linear-gradient(to top left,var(--nx-mute) 0 2px,transparent 2px 5px,var(--nx-mute) 5px 7px,transparent 7px);opacity:.7;}
[x-nx-float-icon]{touch-action:none;}
`;
// The shell's line icons (docs/ui-2.0-shell.html `IC`), by the names the deck's buttons use.
const NX_FLOAT_IC = {
  pic: 'M4 5h16v14H4z M4 15l4.5-4 3.5 3 3-2.5L20 16 M9 9h.01',
  voice: 'M12 4a3 3 0 0 1 3 3v4a3 3 0 0 1-6 0V7a3 3 0 0 1 3-3z M6 11a6 6 0 0 0 12 0 M12 17v3',
  music: 'M9 18V6l10-2v12 M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z M19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  char: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 20a8 8 0 0 1 16 0',
  counts: 'M4 7h10 M18 7h2 M4 17h4 M12 17h8 M16 5v4 M10 15v4',
  tag: 'M4 4h8l8 8-8 8-8-8z M8 8h.01', regen: 'M20 11a8 8 0 1 0-2.3 6 M20 4v7h-7', stop: 'M7 7h10v10H7z',
  prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', min: 'M6 12h12', plus: 'M12 5v14 M5 12h14',
};
function nxFloatGlyph(name, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${NX_FLOAT_IC[name]}"/></svg>`;
}
// The mark (the shell's `logo`): a rosette drawn here, so it looks the same on every device.
function nxFloatMark(size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${[0, 45, 90, 135, 180, 225, 270, 315].map(turn => `<circle cx="12" cy="4.7" r="3.5" transform="rotate(${turn} 12 12)" fill="var(--nx-accent)"/>`).join('')}<circle cx="12" cy="12" r="5.4" fill="var(--nx-accent)"/><circle cx="12" cy="12" r="3" fill="var(--nx-accent-ink)" opacity=".55"/></svg>`;
}
// On the picture: only what is about that picture, by the names used every day.
const NX_FLOAT_HEAD_L = [["fav", "★"], ["single", "리롤"], ["shot", "샷 태그"], ["full", "크게"]];
const NX_FLOAT_NAV_BTNS = [["prev", ""], ["next", ""]];
// The deck: two rows that never move. 대사 and 음악 are there only while that sound is on (nxFloatSound).
const NX_FLOAT_GRID_BTNS = [["pic", "그림"], ["voice", "대사"], ["music", "음악"], ["char", "인물"], ["counts", "설정"],
  ["tag", "태그 생성"], ["regen", "전부 리롤"], ["stop", "중지"]];
const NX_FLOAT_ROW1 = ["pic", "voice", "music", "char", "counts"];
// From the foot of the frame to the top of the mini bar: the mini bar (40) and the two rows (48 each).
const NX_FLOAT_DECK_H = 136;
// − tucks the deck into its mark alone (🏵️), wherever it was: a long bar of buttons left on the chat was the deck still
// in the way. card.viewer_minimize_mode is kept as it was saved but no longer chooses.
function nxFloatMode() {
  return "bubble";
}
// The reader's theme and tint (설정 › 관리 › 색), as the shell's tokens: [accent, text on it, accent as text].
const NX_FLOAT_TINTS = {
  gold: [['#e8b84f', '#201704', '#f0c868'], ['#b47a0d', '#fff', '#8c5e06']], coral: [['#ff9a6b', '#2b1004', '#ffb08b'], ['#cf541b', '#fff', '#ab4313']],
  rose: [['#f08aa6', '#2a0b14', '#f6a5bb'], ['#c2385f', '#fff', '#a32a4d']], violet: [['#a98bff', '#150b33', '#bfa8ff'], ['#6b46e0', '#fff', '#5531c4']],
  sky: [['#6cc4f5', '#04202f', '#8fd3f8'], ['#0f7fb8', '#fff', '#0b6796']], green: [['#6fd49a', '#052314', '#8fe0b1'], ['#1f8f58', '#fff', '#17734a']],
};
const nxFloatDarkMedia = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
function nxFloatTheme() {
  const card = t.backendSettings?.card || {}, mode = String(card.ui_theme || 'system');
  const light = mode === 'light' || (mode !== 'dark' && !!nxFloatDarkMedia && !nxFloatDarkMedia.matches);
  const [accent, ink, text] = (NX_FLOAT_TINTS[String(card.ui_tint || 'gold')] || NX_FLOAT_TINTS.gold)[light ? 1 : 0];
  const base = light
    ? '--nx-panel:#fffdf8;--nx-panel2:#eee8db;--nx-line:#e1d9c8;--nx-text:#221d14;--nx-mute:#756c5c;--nx-chip:rgba(255,253,248,.82);'
    : '--nx-panel:#1b1916;--nx-panel2:#27241e;--nx-line:#37322a;--nx-text:#f4f0e7;--nx-mute:#a59d8d;--nx-chip:rgba(16,15,13,.78);';
  return `${base}--nx-accent:${accent};--nx-accent-ink:${ink};--nx-accent-text:${text};--nx-accent-soft:${accent}26;`;
}
// What of sound is on, from src (services/sound-deck.ts): 대사 while TTS is on, 음악 while BGM is.
function nxFloatSound() {
  try { return globalThis.__OMNI_SOUND_DECK__?.state?.() || {}; } catch { return {}; }
}
