import { textRows } from '../domain/viewer/fit';
import type { ViewerScene } from '../domain/viewer/scenes';

export interface NvlPage {
  width: number;
  size: number;
  nameWidth: number;
  rows: { text: string; name: string; scene: ViewerScene }[];
  plates: ViewerScene[];
  scroll: boolean;
  centered: boolean;
  motion: boolean;
  back: boolean;
  entering: number;
  departing?: { name: string; text: string };
  preview: boolean;
  future: ViewerScene[];
}

const words = (s: ViewerScene) => s.kind === 'line' ? `“${s.text}”` : s.text;

/** Only lines already present in this reply. A preview is never a playable or selectable scene. */
export function upcoming(scenes: ViewerScene[], at: number): ViewerScene[] {
  const lines: ViewerScene[] = [];
  for (let i = at + 1; i < scenes.length && lines.length < 2; i++) {
    if (scenes[i]!.kind !== 'cg') lines.push(scenes[i]!);
  }
  return lines;
}

// Page breaks depend only on earlier lines, not the direction we came from or the
// rest of a streaming reply. Reuse the same wrapping estimate as the ADV box.
const breaks = new WeakMap<ViewerScene[], { key: string; first: number[]; used: number }>();
export function nvlPage(scenes: ViewerScene[], at: number, frame: { width: number; height: number },
  scale: number, names: boolean, resolve: (name: string) => string,
  centered: boolean, motion: boolean, preview: boolean, prior?: NvlPage): NvlPage {
  const size = Math.round(Math.min(22, Math.max(16, frame.width * .019)) * scale);
  const width = Math.max(1, Math.floor(Math.min(1080, frame.width - Math.max(68, frame.width * .15))));
  const nameWidth = names ? Math.round(Math.min(width * .26, size * 5)) : 0;
  const textWidth = width - nameWidth - (names ? size * 1.25 : 0);
  const height = Math.max(1, frame.height - (centered ? 160 : 152));
  const lineHeight = (scene: ViewerScene) => textRows(words(scene), textWidth, size) * size * 1.8;
  // Only keep as many preceding lines as can fit above the midpoint.
  const shown: ViewerScene[] = [];
  if (centered) {
    let room = height / 2;
    for (let i = at; i >= 0 && room > 0; i--) {
      const scene = scenes[i]!;
      if (scene.kind === 'cg') continue;
      shown.push(scene);
      room -= lineHeight(scene) * (i === at ? .5 : 1) + size;
    }
    shown.reverse();
  } else {
    const key = [width, height, size, nameWidth].join('/');
    let cache = breaks.get(scenes);
    if (cache?.key !== key) {
      cache = { key, first: [], used: 0 };
      breaks.set(scenes, cache);
    }
    for (let i = cache.first.length; i <= at; i++) {
      const scene = scenes[i]!;
      const h = scene.kind === 'cg' ? 0 : lineHeight(scene);
      const fresh = !cache.used || !h || cache.used + size + h > height;
      cache.first.push(fresh ? i : cache.first[i - 1]!);
      cache.used = fresh ? h : cache.used + size + h;
    }
    shown.push(...scenes.slice(cache.first[at], at + 1));
  }
  const rows = shown.map(scene => ({
    name: names && scene.kind === 'line' && scene.speaker ? resolve(scene.speaker) : '',
    text: words(scene), scene,
  }));
  const current = lineHeight(scenes[at]!);
  const previous = shown[shown.length - 2];
  const future = centered && preview ? upcoming(scenes, at) : [];
  // Direction must not depend on whether unread previews are enabled.
  let next = at + 1;
  while (scenes[next]?.kind === 'cg') next++;
  // Streaming can rebuild the scene objects between taps.
  const from = prior?.rows.at(-1)?.scene;
  const same = (a?: ViewerScene, b?: ViewerScene) => !!a && a.id === b?.id && a.text === b.text;
  const back = same(from, scenes[next]);
  // On the way back only the newly uncovered prefix needs to fade in from zero.
  const first = back ? shown.findIndex(scene => same(scene, prior?.rows[0]?.scene)) : 0;
  const entering = first < 0 ? shown.length : first;
  const adjacent = from && (back || same(from, previous));
  const departing = centered && motion && adjacent && current <= height && lineHeight(from) <= height
    ? prior?.rows.at(-1) : undefined;
  return { width, size, nameWidth, rows, plates: rows.filter(r => r.name).map(r => r.scene),
    scroll: current > height, centered, motion, back, entering, departing, preview: centered && preview, future };
}

export function previewHtml(future: ViewerScene[], esc: (s: string) => string): string {
  // Like narration, reserve the name column without giving away the next speaker.
  return future.map(scene => `<div data-nvl-row><div data-nvl-body>${esc(words(scene))}</div></div>`).join('');
}

let segmenter: Intl.Segmenter | undefined;
// Keep the original inline wrapping. Group long speeches to bound the bridge payload and animation count.
function lettering(text: string, duration: number, esc: (s: string) => string): string {
  if (!segmenter && typeof Intl.Segmenter === 'function') segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const chars = segmenter ? Array.from(segmenter.segment(text), part => part.segment) : Array.from(text);
  const stride = Math.max(1, Math.ceil(chars.length / 24));
  const last = Math.max(1, Math.floor((chars.length - 1) / stride));
  let html = '';
  for (let i = 0; i < chars.length; i += stride) {
    // Overlap most of the fade so the start and end of a sentence brighten together.
    const delay = Math.round(duration * .24 * (i / stride) / last);
    html += `<span style="animation-delay:${delay}ms">${esc(chars.slice(i, i + stride).join(''))}</span>`;
  }
  return html;
}

export function pageHtml(page: NvlPage, fade: number, esc: (s: string) => string, accent: (name: string) => string,
  advance: boolean): string {
  let plate = 0;
  const animate = page.motion && advance;
  const lines = page.rows.map(({ name, text }, i) => {
    const current = i === page.rows.length - 1;
    const label = name ? `<span data-nvl-name="${++plate}" style="--c:${accent(name)}">${esc(name)}</span><span data-nvl-colon>:</span>` : '';
    const glyphs = current && animate && fade > 0;
    const haze = glyphs && page.preview && !page.back && page.departing !== undefined
      ? `<span data-nvl-haze aria-hidden="true" data-copy="${esc(text)}"></span>` : '';
    const body = glyphs ? lettering(text, fade, esc) : esc(text);
    return `<div data-nvl-row${current ? ' data-nvl-current' : ''}${i < page.entering ? ' data-nvl-new' : ''}>${label}${haze}<div data-nvl-body${current ? (animate ? ' data-vn-text' : ` data-vn-text style="animation-duration:${fade}ms"`) : ''}>${body}</div></div>`;
  });
  const current = lines.pop()!;
  const history = lines.length ? `<div data-nvl-history>${lines.join('')}</div>` : '';
  const future = page.preview ? `<div data-nvl-future inert aria-hidden="true">${previewHtml(page.future, esc)}</div>` : '';
  let layout = history + current;
  if (page.centered) {
    const content = `<div data-nvl-center>${history}${current}${future}</div>`;
    // A pair spans both actual line heights plus the gap. Moving it by half
    // its height plus half a gap aligns both centers, even with custom fonts.
    if (animate && page.departing !== undefined) {
      // Keep the outgoing label on the fading row, outside the clickable names and the anonymous preview.
      const { name, text } = page.departing;
      const label = page.back && page.nameWidth && name
        ? `<span data-nvl-out-name style="--c:${accent(name)}">${esc(name)}</span><span data-nvl-out-colon>:</span>` : '';
      const spacer = `<div data-nvl-spacer aria-hidden="true" inert data-copy="${esc(text)}">${label}</div>`;
      const pair = page.back ? content + spacer : spacer + content;
      layout = `<div data-nvl-anchor data-copy="${esc(page.rows.at(-1)!.text)}"><div data-nvl-pair>${pair}</div></div>`;
    } else layout = content;
  }
  const columns = page.nameWidth ? `${page.nameWidth}px ${page.size * 1.25}px ` : '';
  return `<div data-nvl-page${page.centered ? ' data-continuous' : ''}${page.back ? ' data-reverse' : ''}${page.motion ? ' data-smooth' : ''}${animate ? ' data-advance' : ''} style="width:${page.width}px;font-size:${page.size}px;--vn-step:${page.centered && fade ? fade : 460}ms;--vn-letter:${Math.floor(fade * .76)}ms;--vn-columns:${columns}minmax(0,1fr)">${layout}</div>`;
}

export const NVL_CSS = `
[x-omni-vn] [data-nvl-page]{position:absolute;top:64px;bottom:88px;left:50%;translate:-50% 0;max-width:100%;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#ffffff52 transparent;text-shadow:0 1px 3px #000,0 0 6px #000;line-height:1.8;color:#fff}
[x-omni-vn] [data-nvl-row]{display:grid;grid-template-columns:var(--vn-columns);align-items:start;opacity:.55}
[x-omni-vn] [data-nvl-row]+[data-nvl-row]{margin-top:1em}
[x-omni-vn] [data-nvl-history]{padding-bottom:1em}
[x-omni-vn] [data-nvl-current]{opacity:1}
[x-omni-vn] [data-nvl-page][data-continuous]{top:80px;bottom:80px;display:grid;grid-template-rows:100%;align-items:center;overflow:hidden}
[x-omni-vn] [data-continuous]:has([data-nvl-history]){mask-image:linear-gradient(transparent,#000 min(48px,15%))}
[x-omni-vn] [data-nvl-center]{position:relative;min-width:0;max-height:100%;display:grid;grid-template-rows:minmax(0,1fr)}
[x-omni-vn] [data-nvl-center] [data-nvl-history]{position:absolute;bottom:100%;width:100%}
[x-omni-vn] [data-nvl-center] [data-nvl-current]{overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
[x-omni-vn] [data-nvl-future]{position:absolute;top:100%;width:100%;padding-top:1em;pointer-events:none}
/* Paint only a static gray shadow. Its radius is twice the equivalent filter blur. */
[x-omni-vn] [data-nvl-future] [data-nvl-row]{opacity:var(--vn-preview-opacity)}
[x-omni-vn] [data-nvl-page] [data-nvl-future] [data-nvl-body]{color:transparent;text-shadow:0 0 var(--vn-preview-radius) #aaa;user-select:none!important;-webkit-user-select:none!important}
[x-omni-vn] :is([data-smooth],[data-continuous]) [data-nvl-history] [data-nvl-row]{opacity:.52}
[x-omni-vn] :is([data-nvl-anchor],[data-nvl-spacer]){position:relative;display:grid;grid-template-columns:var(--vn-columns);pointer-events:none}
[x-omni-vn] :is([data-nvl-anchor],[data-nvl-spacer])::before{content:attr(data-copy);grid-column:-2/-1;grid-row:1;white-space:pre-wrap;word-break:keep-all;overflow-wrap:anywhere;visibility:hidden}
[x-omni-vn] [data-nvl-pair]{position:absolute;bottom:0;width:100%;pointer-events:auto;--vn-shift:calc(50% + .5em)}
[x-omni-vn] [data-nvl-spacer]{margin-bottom:1em}
[x-omni-vn] [data-reverse] [data-nvl-pair]{top:0;bottom:auto;--vn-shift:calc(-50% - .5em)}
[x-omni-vn] [data-reverse] [data-nvl-spacer]{margin:1em 0 0;opacity:0;align-items:start}
@keyframes vn-history-rise{from{transform:translateY(var(--vn-shift))}to{transform:none}}
[x-omni-vn] [data-nvl-current]:has([data-nvl-haze]){position:relative}
[x-omni-vn] [data-nvl-haze]{grid-column:-2/-1;position:absolute;inset:0;pointer-events:none;opacity:0;color:transparent;text-shadow:0 0 var(--vn-preview-radius) #aaa;white-space:pre-wrap;word-break:keep-all;overflow-wrap:anywhere}
[x-omni-vn] [data-nvl-haze]::before{content:attr(data-copy)}
@keyframes vn-preview-clear{from{opacity:var(--vn-preview-opacity)}to{opacity:0}}
@keyframes vn-history-enter{from{opacity:0}to{opacity:.52}}
@keyframes vn-line-leave{from{opacity:1}to{opacity:0}}
@keyframes vn-history-fade{from{opacity:1}to{opacity:.52}}
@keyframes vn-line-enter{from{opacity:var(--vn-start,0)}to{opacity:1}}
@media (prefers-reduced-motion:no-preference){
  [x-omni-vn] [data-advance]{--vn-motion:var(--vn-step) cubic-bezier(.36,0,.32,1);--vn-fade:var(--vn-step) ease-in-out}
  [x-omni-vn] [data-nvl-pair]{animation:vn-history-rise var(--vn-motion)}
  [x-omni-vn] [data-advance][data-reverse] [data-nvl-current]:not([data-nvl-new]){--vn-start:.52}
  [x-omni-vn] [data-advance] [data-nvl-history] [data-nvl-new]{animation:vn-history-enter var(--vn-fade)}
  [x-omni-vn] [data-advance] [data-nvl-haze]{animation:vn-preview-clear var(--vn-fade)}
  [x-omni-vn] [data-reverse] [data-nvl-spacer]::before{visibility:visible}
  [x-omni-vn] [data-reverse] [data-nvl-spacer]{animation:vn-line-leave var(--vn-fade)}
  [x-omni-vn] [data-advance]:not([data-reverse]) [data-nvl-history] [data-nvl-row]:last-child{animation:vn-history-fade var(--vn-fade)}
  [x-omni-vn] [data-advance] [data-nvl-current]>:is([data-nvl-name],[data-nvl-colon]){animation:vn-line-enter var(--vn-fade)}
  [x-omni-vn] [data-advance] [data-nvl-current] [data-vn-text]{animation:none}
  [x-omni-vn] [data-advance] [data-vn-text]>span{animation:vn-line-enter var(--vn-letter) ease-in-out backwards}
}
[x-omni-vn] :is([data-nvl-name],[data-nvl-out-name]){color:color-mix(in srgb,var(--c) 75%,white);font-weight:700;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;border-radius:5px;padding:0 .15em}
[x-omni-vn] :is([data-nvl-colon],[data-nvl-out-colon]){text-align:center}
[x-omni-vn] [data-nvl-page] [data-nvl-body]{grid-column:-2/-1;white-space:pre-wrap;word-break:keep-all;overflow-wrap:anywhere;text-align:left;font:inherit;color:inherit;overflow:visible;user-select:text!important;-webkit-user-select:text!important}
`;

// The page and its veil share the old box's stacking level. A folded picture
// stays behind it; the HUD, choices, gallery and explicit zoom stay above it.
export function nvlCss(names: boolean, count: string, selected: number, opacity = 15, blur = 6): string {
  return `
[x-omni-vn] [data-vn-act="nvlnames"]{display:inline-flex;opacity:${names ? 1 : .5}}
[x-omni-vn] [data-vn-menu] [data-vn-act="nvl"]{color:var(--gold)}
[x-omni-vn] [data-vn-menu] button{text-shadow:0 1px 3px #000,0 0 5px #000}
[x-omni-vn] [data-vn-menu] svg{filter:drop-shadow(0 1px 2px #000)}
[x-omni-vn] [data-vn-menu]::before{content:${JSON.stringify(count)};position:absolute;bottom:100%;left:5px;color:#fff;font:11px/20px system-ui,sans-serif;text-shadow:0 1px 3px #000,0 0 4px #000;pointer-events:none}
[x-omni-vn] [data-vn-box]{inset:0;translate:none;width:auto;min-height:0;max-height:none;padding:0;border:0;border-radius:0;box-shadow:none;background:linear-gradient(#07060b9e,#09071161 76%,#07060b99);pointer-events:none}
[x-omni-vn] [data-vn-box]::before,[x-omni-vn] [data-vn-box]::after{display:none}
[x-omni-vn] [data-nvl-page]{pointer-events:auto;--vn-preview-opacity:${opacity / 100};--vn-preview-radius:${blur * 2}px}
[x-omni-vn] [data-vn-box] [data-vn-end]{top:auto;bottom:55px}
[x-omni-vn] [data-vn-box] [data-vn-sfx]{bottom:58px}
[x-omni-vn] [data-vn-box] [data-vn-voicewait],[x-omni-vn] [data-vn-box] [data-vn-next]{bottom:62px}
${selected > 0 ? `[x-omni-vn] [data-nvl-name="${selected}"]{outline:2px solid #ff995d;outline-offset:-2px;background:#382014aa}` : ''}
`;
}
