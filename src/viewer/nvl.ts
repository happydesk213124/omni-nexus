import { textRows } from '../domain/viewer/fit';
import type { ViewerScene } from '../domain/viewer/scenes';

export interface NvlPage {
  width: number;
  size: number;
  nameWidth: number;
  rows: { text: string; name: string; scene: ViewerScene }[];
  plates: ViewerScene[];
  scroll: boolean;
}

const words = (s: ViewerScene) => s.kind === 'line' ? `“${s.text}”` : s.text;

// Page breaks depend only on earlier lines, not the direction we came from or the
// rest of a streaming reply. Reuse the same wrapping estimate as the ADV box.
const breaks = new WeakMap<ViewerScene[], { key: string; first: number[]; used: number }>();
export function nvlPage(scenes: ViewerScene[], at: number, frame: { width: number; height: number },
  scale: number, names: boolean, resolve: (name: string) => string): NvlPage {
  const size = Math.round(Math.min(22, Math.max(16, frame.width * .019)) * scale);
  const width = Math.max(1, Math.floor(Math.min(1080, frame.width - Math.max(68, frame.width * .15))));
  const nameWidth = names ? Math.round(Math.min(width * .26, size * 5)) : 0;
  const textWidth = width - nameWidth - (names ? size * 1.25 : 0);
  const height = Math.max(1, frame.height - 64 - 88);
  const key = [width, height, size, nameWidth].join('/');
  let cache = breaks.get(scenes);
  if (cache?.key !== key) {
    cache = { key, first: [], used: 0 };
    breaks.set(scenes, cache);
  }
  for (let i = cache.first.length; i <= at; i++) {
    const scene = scenes[i]!;
    const h = scene.kind === 'cg' ? 0 : textRows(words(scene), textWidth, size) * size * 1.8;
    const fresh = !cache.used || !h || cache.used + size + h > height;
    cache.first.push(fresh ? i : cache.first[i - 1]!);
    cache.used = fresh ? h : cache.used + size + h;
  }
  const rows = scenes.slice(cache.first[at], at + 1).map(scene => ({
    name: names && scene.kind === 'line' && scene.speaker ? resolve(scene.speaker) : '',
    text: words(scene), scene,
  }));
  return { width, size, nameWidth, rows, plates: rows.filter(r => r.name).map(r => r.scene),
    scroll: rows.length === 1 && textRows(rows[0]!.text, textWidth, size) * size * 1.8 > height };
}

export function pageHtml(page: NvlPage, fade: number, esc: (s: string) => string, accent: (name: string) => string): string {
  let plate = 0;
  const lines = page.rows.map(({ name, text }, i) => {
    const current = i === page.rows.length - 1;
    const label = name ? `<span data-nvl-name="${++plate}" style="--c:${accent(name)}">${esc(name)}</span><span data-nvl-colon>:</span>` : '';
    return `<div data-nvl-row${current ? ' data-nvl-current' : ''}>${label}<div data-nvl-body${current ? ` data-vn-text style="animation-duration:${fade}ms"` : ''}>${esc(text)}</div></div>`;
  });
  return `<div data-nvl-page style="width:${page.width}px;font-size:${page.size}px;--vn-columns:${page.nameWidth ? page.nameWidth + 'px 1.25em ' : ''}minmax(0,1fr)">${lines.join('')}</div>`;
}

export const NVL_CSS = `
[x-omni-vn] [data-nvl-page]{position:absolute;top:64px;bottom:88px;left:50%;translate:-50% 0;max-width:100%;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#ffffff52 transparent;text-shadow:0 1px 3px #000,0 0 6px #000;line-height:1.8;color:#fff}
[x-omni-vn] [data-nvl-row]{display:grid;grid-template-columns:var(--vn-columns);align-items:start;opacity:.55}
[x-omni-vn] [data-nvl-row]+[data-nvl-row]{margin-top:1em}
[x-omni-vn] [data-nvl-current]{opacity:1}
[x-omni-vn] [data-nvl-name]{color:color-mix(in srgb,var(--c) 75%,white);font-weight:700;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;border-radius:5px;padding:0 .15em}
[x-omni-vn] [data-nvl-colon]{text-align:center}
[x-omni-vn] [data-nvl-page] [data-nvl-body]{grid-column:-2/-1;white-space:pre-wrap;word-break:keep-all;overflow-wrap:anywhere;text-align:left;font:inherit;color:inherit;overflow:visible;user-select:text!important;-webkit-user-select:text!important}
`;

// The page and its veil share the old box's stacking level. A folded picture
// stays behind it; the HUD, choices, gallery and explicit zoom stay above it.
export function nvlCss(names: boolean, count: string, selected: number): string {
  return `
[x-omni-vn] [data-vn-act="nvlnames"]{display:inline-flex;opacity:${names ? 1 : .5}}
[x-omni-vn] [data-vn-menu] [data-vn-act="nvl"]{color:var(--gold)}
[x-omni-vn] [data-vn-menu] button{text-shadow:0 1px 3px #000,0 0 5px #000}
[x-omni-vn] [data-vn-menu] svg{filter:drop-shadow(0 1px 2px #000)}
[x-omni-vn] [data-vn-menu]::before{content:${JSON.stringify(count)};position:absolute;bottom:100%;left:5px;color:#fff;font:11px/20px system-ui,sans-serif;text-shadow:0 1px 3px #000,0 0 4px #000;pointer-events:none}
[x-omni-vn] [data-vn-box]{inset:0;translate:none;width:auto;min-height:0;max-height:none;padding:0;border:0;border-radius:0;box-shadow:none;background:linear-gradient(#07060b9e,#09071161 76%,#07060b99);pointer-events:none}
[x-omni-vn] [data-vn-box]::before,[x-omni-vn] [data-vn-box]::after{display:none}
[x-omni-vn] [data-nvl-page]{pointer-events:auto}
[x-omni-vn] [data-vn-box] [data-vn-end]{top:auto;bottom:55px}
[x-omni-vn] [data-vn-box] [data-vn-sfx]{bottom:58px}
[x-omni-vn] [data-vn-box] [data-vn-voicewait],[x-omni-vn] [data-vn-box] [data-vn-next]{bottom:62px}
${selected > 0 ? `[x-omni-vn] [data-nvl-name="${selected}"]{outline:2px solid #ff995d;outline-offset:-2px;background:#382014aa}` : ''}
`;
}
