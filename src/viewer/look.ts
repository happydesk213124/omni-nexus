import type { ViewerFont } from '../storage/viewer-prefs';
import { NVL_CSS, nvlCss, pageHtml, previewHtml, type NvlPage } from './nvl';
import { silhouette } from '../domain/emotion/silhouette';
/**
 * 옴니 뷰어's look: the frame, its static style, and the two things a scene
 * rewrites (one style text, one box). Pure strings, so a scene costs Risu two
 * calls whatever happens on stage.
 */
import { MESSAGE_CONTROL_KINDS } from '../domain/message-controls';

const esc =(s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** One stable hue per name, for its nameplate and silhouette. */
export function accentOf(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) % 360;
  return `hsl(${h} 62% 60%)`;
}

// A line fades in whole, this long at the plainest speed: one animation, where letter by letter was one per letter.
const FADE_MS = 240;
const SERIF = '"Gowun Batang","Nanum Myeongjo","Noto Serif KR","Noto Serif CJK KR",serif';
const DIALOGUE = `var(--vn-type,var(--risu-font-family,${SERIF}))`;
// Accept one local family, never a CSS declaration or a font URL.
function readingFont(font?: ViewerFont, name = ''): string {
  const family = name.trim();
  if (font === 'serif') return SERIF;
  if (font === 'sans') return 'system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif';
  if (font === 'custom' && /^[\p{L}\p{M}\p{N} ._()-]{1,100}$/u.test(family))
    return `"${family}",var(--risu-font-family,${SERIF})`;
  return '';
}
export const STATIC_CSS = `
[x-omni-vn]{position:fixed;z-index:45;isolation:isolate;overflow:hidden;color:#f4f1ea;font:14px/1.5 system-ui,-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;user-select:none;-webkit-user-select:none;touch-action:manipulation;
  background:radial-gradient(120% 90% at 50% 0%,color-mix(in srgb,var(--gold) 20%,#15120d) 0%,#100f0d 48%,#07070a 100%);--gold:#e8b84f;--line:color-mix(in srgb,var(--gold) 38%,transparent)}
[x-omni-vn][x-vn-tint="coral"]{--gold:#ff9a6b}[x-omni-vn][x-vn-tint="rose"]{--gold:#f08aa6}[x-omni-vn][x-vn-tint="violet"]{--gold:#a98bff}[x-omni-vn][x-vn-tint="sky"]{--gold:#6cc4f5}[x-omni-vn][x-vn-tint="green"]{--gold:#6fd49a}
[x-omni-vn] *{box-sizing:border-box}
/* Its own stacking: a background's order over the one it replaces (z-index, see stageCss) stays inside it, never over the picture. */
[x-omni-vn] [data-vn-bg]{position:absolute;inset:0;pointer-events:none;isolation:isolate}
[x-omni-vn] [data-vn-bg]::after{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(130% 100% at 50% 40%,transparent 50%,rgba(0,0,0,.55) 100%),linear-gradient(transparent 55%,rgba(5,5,10,.55))}
[x-omni-vn] div[x-vn-bg]{display:none;position:absolute;inset:0;animation:vn-fade .6s ease}
[x-omni-vn] div[x-vn-bg] img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:blur(3px) brightness(.7) saturate(1.05);transform:scale(1.06)}
[x-omni-vn] img[x-vn-bg]{display:none;position:absolute;inset:0;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;margin:0!important;border-radius:0!important;object-fit:cover;filter:brightness(.7) saturate(1.05)}
[x-omni-vn] [data-vn-cast]{position:absolute;inset:0;pointer-events:none}
[x-omni-vn] [x-vn-p]{display:none;position:absolute;bottom:0;height:90%;aspect-ratio:13/19;max-width:82%;translate:-50% 0;transform-origin:50% 100%;
  transition:left .45s cubic-bezier(.2,.8,.25,1),filter .3s ease,transform .3s ease,opacity .3s ease;animation:vn-enter .55s cubic-bezier(.2,.8,.25,1)}
[x-omni-vn] [x-vn-p] [data-vn-sil]{position:absolute;left:16%;right:16%;top:30%;aspect-ratio:1/1.15;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:10%;text-align:center;transition:opacity .3s;filter:drop-shadow(0 0 8px #ffffff35)}
/* Extend the silhouette below its original hem without moving the head, label or tap target. */
[x-omni-vn] [data-omni-sil]::after{content:"";position:absolute;top:calc(100% - 1px);bottom:-12.5%;left:0;right:0;background:#000}
[x-omni-vn] [data-omni-sil="female"]::after{left:10%;right:10%}
[x-omni-vn] [data-omni-sil="neutral"]::after{left:6%;right:6%}
[x-omni-vn] [data-vn-sil] b,[x-omni-vn] [data-vn-sil]::after{position:relative;text-shadow:0 1px 4px black}
[x-omni-vn] [x-vn-p] [data-vn-sil] b{font:700 clamp(13px,3.8vw,19px)/1.25 ${SERIF};color:#fff;letter-spacing:.02em;word-break:keep-all;overflow-wrap:anywhere}
[x-omni-vn] [x-vn-p] [data-vn-sil]::after{content:"";white-space:pre;font-size:clamp(11px,3vw,14px);line-height:1.4;color:#eadfca}
[x-omni-vn] [x-vn-sp]{position:absolute;inset:0;opacity:0;transition:opacity .28s ease;transform-origin:50% 100%}
[x-omni-vn] [x-vn-sp] img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:50% 100%;filter:drop-shadow(0 6px 18px rgba(0,0,0,.45));transform-origin:50% 100%}
/* A person comes in, changes face or steps forward: a spring, squash and stretch from the feet. Two names alike,
   so turning from one to the other plays it again (a rule written again with the same one does not). */
@keyframes vn-jelly-a{0%{scale:.9 1.08;translate:0 2%}32%{scale:1.08 .93;translate:0 0}52%{scale:.96 1.05}72%{scale:1.02 .985}88%{scale:.995 1.005}100%{scale:1 1;translate:0 0}}
@keyframes vn-jelly-b{0%{scale:.9 1.08;translate:0 2%}32%{scale:1.08 .93;translate:0 0}52%{scale:.96 1.05}72%{scale:1.02 .985}88%{scale:.995 1.005}100%{scale:1 1;translate:0 0}}
/* Breathing: the chest rises a hair, from the feet. */
@keyframes vn-breathe{0%,100%{scale:1 1}50%{scale:1.005 1.014}}
@media (prefers-reduced-motion:reduce){[x-omni-vn] [x-vn-sp],[x-omni-vn] [x-vn-sp] img,[x-omni-vn] [data-vn-sil]{animation:none!important}}
[x-omni-vn] [data-vn-cg]{position:absolute;inset:0;pointer-events:none}
[x-omni-vn] div[x-vn-cg]{display:none;position:absolute;left:50%;top:calc(50% - 40px);height:min(calc(100% - 190px),520px);max-width:94%;aspect-ratio:832/1216;translate:-50% -50%;rotate:-.8deg;border:4px solid #f3efe6;border-radius:4px;box-shadow:0 18px 50px rgba(0,0,0,.6);background:linear-gradient(135deg,#2a2440,#141224)}
[x-omni-vn] div[x-vn-cg] span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:13px;letter-spacing:.06em;color:#e6dcc6;animation:vn-pulse 1.6s ease-in-out infinite}
[x-omni-vn] [data-vn-cgbar]{position:absolute;left:50%;bottom:72px;translate:-50% 0;display:flex;gap:8px;z-index:9}
[x-omni-vn] [data-vn-note]{display:none;position:absolute;left:50%;top:58px;translate:-50% 0;z-index:10;width:max-content;max-width:min(340px,88%);padding:7px 12px;border-radius:10px;background:rgba(14,12,20,.88);border:1px solid rgba(227,194,122,.35);color:#efe9da;font-size:12.5px;line-height:1.45;text-align:center;pointer-events:none}
[x-omni-vn] [data-vn-cgbar] button{display:none}
/* The picture's cast (c1·하쿠키 …, read from its file name) over its bar, as 크게보기 has them: each opens that person's tags. */
[x-omni-vn] [data-vn-cgchips]{position:absolute;left:50%;bottom:112px;translate:-50% 0;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;width:max-content;max-width:94%;z-index:9}
[x-omni-vn] [data-vn-cgchips] button{display:none;height:28px;min-width:0;padding:0 11px;font-size:11.5px;letter-spacing:0;background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.18)}
/* The folded picture's + stands inside it, at its bottom-left corner (stageCss puts it there from the picture's rectangle);
   with a mouse it shows only while the pointer is over the picture, or over itself. Two rules: a browser that cannot
   read :has() drops the whole rule it is in, and over itself the + still shows there. */
[x-omni-vn] [data-vn-act="zoom"]{display:none;position:absolute;z-index:5;width:26px;height:26px;min-width:0;padding:0;translate:4px calc(-100% - 4px);font-size:17px;line-height:1;color:var(--gold);background:rgba(10,9,17,.78);border:1px solid var(--line)}
/* 크게보기 at the folded picture's top-right corner: two corners drawn (an expand mark), no word. */
[x-omni-vn] [data-vn-act="bigview"]{display:none;position:absolute;z-index:5;width:26px;height:26px;min-width:0;padding:0;translate:calc(-100% - 4px) 4px;color:var(--gold);background:rgba(10,9,17,.78);border:1px solid var(--line)}
[x-omni-vn] [data-vn-act="bigview"]::before,[x-omni-vn] [data-vn-act="bigview"]::after{content:"";position:absolute;width:6px;height:6px;border:0 solid currentColor}
[x-omni-vn] [data-vn-act="bigview"]::before{top:6px;right:6px;border-top-width:2px;border-right-width:2px}[x-omni-vn] [data-vn-act="bigview"]::after{bottom:6px;left:6px;border-bottom-width:2px;border-left-width:2px}
@media (hover:hover){[x-omni-vn] [data-vn-act="bigview"]{opacity:0;transition:opacity .15s}[x-omni-vn] [data-vn-act="bigview"]:hover{opacity:1}[x-omni-vn] [data-vn-cg]:has([x-vn-cg]:hover)~[data-vn-act="bigview"]{opacity:1}}
@media (hover:hover){[x-omni-vn] [data-vn-act="zoom"]{opacity:0;transition:opacity .15s}[x-omni-vn] [data-vn-act="zoom"]:hover{opacity:1}[x-omni-vn] [data-vn-cg]:has([x-vn-cg]:hover)~[data-vn-act="zoom"]{opacity:1}}
[x-omni-vn] img[x-vn-cg]{display:none;position:absolute;left:50%;top:calc(50% - 40px);width:auto!important;height:auto!important;max-width:94%!important;max-height:calc(100% - 190px)!important;object-fit:contain;translate:-50% -50%;rotate:-.8deg;margin:0!important;border:3px solid #f3efe6!important;border-radius:4px!important;box-shadow:0 18px 50px rgba(0,0,0,.6);animation:vn-photo .5s cubic-bezier(.2,.8,.25,1)}
[x-omni-vn] [data-vn-hud]{position:absolute;top:0;left:0;right:0;display:flex;align-items:center;gap:6px;padding:10px 10px 18px;background:linear-gradient(rgba(5,5,10,.7),transparent);z-index:4}
/* A narrow phone: closer together, so 전체 생성 and the spinner both fit before ✕ (the clock gives way first). */
@media (max-width:400px){[x-omni-vn] [data-vn-hud]{gap:4px;padding:10px 8px 18px}}
[x-omni-vn] [data-vn-clock]{flex:1;min-width:0;display:flex;align-items:center;gap:6px;font-size:12px;letter-spacing:.02em;color:#ece6d6}
[x-omni-vn] [data-vn-clock]:not(:empty)::before{content:"";flex:none;width:6px;height:6px;border-radius:50%;background:var(--gold);box-shadow:0 0 8px var(--gold)}
[x-omni-vn] [data-vn-clock] span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
[x-omni-vn] [data-vn-clock]::after{flex:none;max-width:55%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:11px;color:#bdb4c8;opacity:.85}
/* Something the reader waits on (another reply read in, more rows): it turns while they wait. */
[x-omni-vn] [data-vn-busy]{display:none;flex:none;width:16px;height:16px;border-radius:50%;border:2px solid rgba(227,194,122,.25);border-top-color:var(--gold);animation:vn-spin .8s linear infinite}
/* 전체 생성: the reply on stage has pink slots (and is not streaming), all made as a press held on one makes them in the
   chat. A pink slot's look is its mark; on a phone's top bar there is room for that alone. */
[x-omni-vn] [data-vn-act="pink"]{display:none;gap:6px;color:#fde7f3;background:rgba(60,18,44,.72);border-color:rgba(236,72,153,.55)}
[x-omni-vn] [data-vn-act="pink"]::before{content:"";flex:none;box-sizing:border-box;width:13px;height:13px;border-radius:50%;border:3px solid #7132f5;background:#ec4899}
@media (max-width:520px){[x-omni-vn] [data-vn-act="pink"]{font-size:0;gap:0;padding:0}}
[x-omni-vn] button{all:unset;box-sizing:border-box;white-space:nowrap;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;height:32px;min-width:32px;padding:0 10px;border-radius:999px;font-size:12px;letter-spacing:.04em;color:#efe9da;background:rgba(14,12,22,.55);border:1px solid rgba(255,255,255,.14);transition:background .15s,opacity .15s,color .15s}
/* Full screen when Omni's own 크게보기 cannot open: the same bottom sheet of big emoji buttons. */
[x-omni-vn] [data-vn-dock]{display:none;position:absolute;left:50%;bottom:12px;translate:-50% 0;width:min(440px,calc(100% - 24px));grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;padding:10px;z-index:9;border-radius:14px;background:rgba(18,22,32,.9);border:1px solid rgba(255,255,255,.14)}
[x-omni-vn] [data-vn-dock] button{width:100%;height:44px;padding:0;border:0;border-radius:10px;font-size:22px;background:rgba(255,255,255,.08)}
[x-omni-vn] [data-vn-dock] [data-vn-act="cgback"]{font-size:14px}
/* The box grows up with a long line (its text was cut off below, out of reach), on its own and to the height fit.ts
   reckons for it (the scene's style text; its least and most here are fit.ts's too): past most of the stage the line scrolls. */
[x-omni-vn] [data-vn-box]{position:absolute;left:12px;right:12px;bottom:12px;min-height:clamp(136px,26%,200px);max-height:58%;display:flex;flex-direction:column;padding:22px 18px 46px;border-radius:16px;z-index:3;
  background:linear-gradient(180deg,rgba(22,19,34,.88),rgba(10,9,17,.95));border:1px solid var(--line);box-shadow:0 10px 40px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.06);transition:opacity .25s}
[x-omni-vn] [data-vn-box]::before{content:"";position:absolute;left:14px;right:14px;top:8px;height:1px;background:linear-gradient(90deg,transparent,var(--line),transparent)}
/* "3 / 12" rides the box's top edge; the scene's style text writes it, costing no call of its own. */
[x-omni-vn] [data-vn-box]::after{content:none;position:absolute;top:-10px;right:14px;padding:0 9px;border-radius:9px;font:10px/18px system-ui,sans-serif;letter-spacing:.08em;color:#bdb3c9;background:#0d0b16;border:1px solid var(--line);pointer-events:none}
[x-omni-vn] [data-vn-name]{position:absolute;left:16px;top:-15px;max-width:62%;padding:4px 16px 5px;border-radius:10px 10px 10px 2px;font:700 15px/1.3 ${DIALOGUE};color:#fff;letter-spacing:.03em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
  background:linear-gradient(135deg,var(--c,#7c5cf5),color-mix(in srgb,var(--c,#7c5cf5) 55%,#100c1c));box-shadow:0 4px 14px -4px var(--c,#7c5cf5)}
[x-omni-vn] [x-vn-selected="1"] [data-vn-name]{outline:2px solid #ff995d;outline-offset:2px}
[x-omni-vn] [data-vn-name]:empty{display:none}
[x-omni-vn] [data-vn-costume]{font-size:.82em;font-weight:400;opacity:.85}
[x-omni-vn] [data-vn-text]{flex:1 1 auto;min-height:0;overflow:auto;font:16.5px/1.78 ${DIALOGUE};word-break:keep-all;overflow-wrap:anywhere;white-space:pre-wrap;scrollbar-width:thin;scrollbar-color:rgba(227,194,122,.3) transparent;animation:vn-fade .24s ease}
[x-omni-vn] [data-vn-text][data-narr]{color:#cfc8dc}
/* The line and 기록's lines can be selected, to copy: a drag on the line selects (a phone: a long press); a tap still goes on. */
[x-omni-vn] [data-vn-text],[x-omni-vn] [data-vn-log] p{user-select:text!important;-webkit-user-select:text!important;-webkit-touch-callout:default}
[x-omni-vn] [data-vn-text] ::selection,[x-omni-vn] [data-vn-log] ::selection{background:rgba(227,194,122,.42);color:#fff}
/* The line's voice is being made: a spinner at the box's corner, by the arrow. */
/* The effect sounding, its word above the counter (소리 › 글자 표시): up as it starts, down as it stops. In the box, so it
   rides the box's top however tall the line makes it; the stage's style text says what it reads and whether it is up. */
[x-omni-vn] [data-vn-sfx]{position:absolute;right:14px;bottom:calc(100% + 16px);max-width:min(64%,260px);padding:5px 13px;border-radius:999px;font:600 12.5px/1.35 system-ui,sans-serif;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#9ff0de;background:rgba(10,9,17,.9);border:1px solid rgba(127,227,208,.5);box-shadow:0 0 16px -5px rgba(127,227,208,.7);pointer-events:none;opacity:0;translate:0 12px;transition:opacity .3s ease,translate .3s ease}
[x-omni-vn] [data-vn-voicewait]{display:none;position:absolute;right:36px;bottom:46px;width:14px;height:14px;border-radius:50%;border:2px solid rgba(227,194,122,.25);border-top-color:var(--gold);animation:vn-spin .8s linear infinite;pointer-events:none}
[x-omni-vn] [data-vn-next]{position:absolute;right:18px;bottom:50px;width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid var(--gold);opacity:0;animation:vn-next .5s ease-in-out 13 alternate forwards}
/* The story so far has ended: Risu's input below is where it goes on. */
[x-omni-vn] [data-vn-end]{position:absolute;left:50%;top:-46px;translate:-50% 0;padding:5px 14px;border-radius:999px;font-size:12.5px;letter-spacing:.04em;white-space:nowrap;color:var(--gold);background:rgba(10,9,17,.9);border:1px solid var(--line);box-shadow:0 0 16px -4px var(--gold);opacity:0;animation:vn-blink .6s ease-in-out 13 alternate forwards;pointer-events:none}
[x-omni-vn] [data-vn-menu]{position:absolute;left:18px;right:18px;bottom:16px;display:flex;align-items:center;gap:2px;z-index:4}
[x-omni-vn] [data-vn-menu] button{height:30px;min-width:30px;padding:0 9px;font-size:11.5px;border-radius:8px;background:transparent;border-color:transparent;color:#d8cfb4}
[x-omni-vn] [data-vn-menu]{container-type:inline-size}
[x-omni-vn] [data-vn-menu] svg{flex:none}
[x-omni-vn] [data-vn-act="nvlnames"],[x-omni-vn] [data-vn-slash],[x-omni-vn] [data-vn-act="narr"] svg{display:none}
[x-omni-vn] [data-vn-act="first"]{margin-left:auto}
${NVL_CSS}
/* Risu assigns its own family to every element, including children of the reading surfaces. */
[x-omni-vn] [data-nvl-page]{font-family:${DIALOGUE}}
[x-omni-vn] [data-nvl-page] *,[x-omni-vn] [data-vn-log] :is(p,b,span),[x-omni-vn] [data-vn-name] span{font-family:inherit}
/* 배속: the voice's speeds (TTS 설정's list, as the floating TTS viewer's 1× opens them), over the menu while open. */
[x-omni-vn] [data-vn-rates]{display:none;position:absolute;left:50%;bottom:58px;translate:-50% 0;z-index:6;width:max-content;max-width:calc(100% - 24px);flex-wrap:wrap;justify-content:center;gap:4px;padding:8px;border-radius:12px;background:rgba(10,9,17,.95);border:1px solid var(--line);box-shadow:0 8px 26px rgba(0,0,0,.5)}
[x-omni-vn] [data-vn-rates] button{height:30px;min-width:46px;padding:0 9px;font-size:12px}
[x-omni-vn] [data-vn-rates] [data-on]{color:#1a1408;background:var(--gold);border-color:var(--gold)}
[x-omni-vn] [data-vn-menu] [data-vn-act="first"],[x-omni-vn] [data-vn-menu] [data-vn-act="prev"],[x-omni-vn] [data-vn-menu] [data-vn-act="next"],[x-omni-vn] [data-vn-menu] [data-vn-act="last"]{color:var(--gold);font-size:13px}
/* |◀ and ▶|: the reply's first and last line, a bar drawn at the arrow's end (no glyph a phone turns into an emoji),
   stood off from ◀ ▶ so a step is never a jump by a slip of the finger. */
[x-omni-vn] [data-vn-act="first"]::before,[x-omni-vn] [data-vn-act="last"]::after{content:"";width:2px;height:.8em;background:currentColor;border-radius:1px}
[x-omni-vn] [data-vn-act="first"]::before{margin-right:1px}[x-omni-vn] [data-vn-act="last"]::after{margin-left:1px}
[x-omni-vn] [data-vn-menu] [data-vn-act="first"]{margin-right:14px}[x-omni-vn] [data-vn-menu] [data-vn-act="last"]{margin-left:14px}
/* Tabs on the stage's edges: 메시지 and 태그 on the left, 삽화 and 요소 on the right. */
[x-omni-vn] [data-vn-act="strip"],[x-omni-vn] [data-vn-act="msgs"],[x-omni-vn] [data-vn-act="elems"],[x-omni-vn] [data-vn-act="tags"]{position:absolute;top:38%;z-index:4;height:auto;min-width:0;padding:12px 7px;writing-mode:vertical-rl;letter-spacing:.2em;font-size:11px;color:var(--gold);background:rgba(10,9,17,.72);border:1px solid var(--line)}
[x-omni-vn] [data-vn-act="strip"]{right:0;border-radius:12px 0 0 12px;border-right:0}
[x-omni-vn] [data-vn-act="msgs"]{left:0;border-radius:0 12px 12px 0;border-left:0}
[x-omni-vn] [data-vn-act="elems"]{right:0;top:calc(38% + 84px);border-radius:12px 0 0 12px;border-right:0}
[x-omni-vn] [data-vn-act="tags"]{left:0;top:calc(38% + 84px);border-radius:0 12px 12px 0;border-left:0}
/* 태그: the chat's own message controls (⚛️ 태그 생성 … 🔢 생성 장수) for the reply on stage, a row slid out over its tab. */
[x-omni-vn] [data-vn-tagbar]{position:absolute;left:0;top:calc(38% + 84px);z-index:5;display:flex;flex-wrap:wrap;gap:4px;max-width:calc(100% - 16px);padding:6px;background:rgba(10,9,17,.94);border:1px solid var(--line);border-left:0;border-radius:0 14px 14px 0;translate:-105% 0;transition:translate .32s cubic-bezier(.2,.8,.25,1)}
[x-omni-vn] [data-vn-tagbar] button{width:40px;height:40px;min-width:0;padding:0;border:0;border-radius:10px;font-size:20px;letter-spacing:0;background:rgba(255,255,255,.08)}
/* Its 🔢: − 1 + ~ − 3 + as the floating viewer's, a drawer of its own hung under the row, as the floating 태그's
   is: the row keeps its size (a line inside made it a box twice as tall, all of it gap), and the drawer, the row's
   child, slides with it. Narrower than the row above it. */
[x-omni-vn] [data-vn-counts]{display:none;position:absolute;left:0;top:calc(100% + 6px);align-items:center;gap:4px;width:max-content;padding:6px;background:rgba(10,9,17,.94);border:1px solid var(--line);border-left:0;border-radius:0 14px 14px 0;animation:vn-counts-in .18s ease-out}
[x-omni-vn] [data-vn-counts] button{width:36px;font-size:22px}
[x-omni-vn] [data-vn-range]{display:none}
[x-omni-vn] [data-vn-ctag]{font:15px/1 system-ui,sans-serif;color:var(--mute,#a49c8c);padding:0 4px}
[x-omni-vn] [data-vn-cnum]{min-width:22px;text-align:center;font:600 15px/1 system-ui,sans-serif;font-variant-numeric:tabular-nums;color:#efe9da}
/* 요소: a bot's own elements as stickers (inert: their buttons are the chat's, not the stage's), 편집, the end's choices.
   Over the people (the one speaking stands at 3 too, painted before; at 2 a sticker went under them), under the box. */
[x-omni-vn] [data-vn-stickers]{position:absolute;inset:0;z-index:3;pointer-events:none}
[x-omni-vn] [x-vn-st]{display:none;position:absolute;max-width:min(92%,460px);margin:0;padding:0;transform-origin:0 0}
[x-omni-vn] [x-vn-st] summary{pointer-events:auto;cursor:pointer}
/* 접기: a title bar over the sticker (26px: BAR_H in elements.ts), its name and ▾ (▸ folded); a tap folds, a drag (in 편집) moves. */
[x-omni-vn] [x-vn-st-bar]{display:flex;align-items:center;gap:8px;min-width:120px;height:26px;padding:0 10px;box-sizing:border-box;border:1px solid var(--line);border-bottom-width:0;border-radius:8px 8px 0 0;background:rgba(10,9,17,.9);color:var(--gold);font:600 12px/24px system-ui,sans-serif;cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none}
[x-omni-vn] [x-vn-st-bar]::after{content:"▾";margin-left:auto;color:#efe9da}
/* 작동: a tile, dragged anywhere in 편집 like a floating icon; a tap opens its element through the viewer. */
[x-omni-vn] [data-vn-tile]{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;width:56px;height:56px;padding:4px;box-sizing:border-box;border:1px solid var(--line);border-radius:14px;background:rgba(10,9,17,.9);color:var(--gold);font:600 10px/1.2 system-ui,sans-serif;text-align:center;overflow:hidden;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.45);user-select:none;-webkit-user-select:none}
[x-omni-vn] [data-vn-tile] b{font-size:22px;line-height:1;font-weight:400}
[x-omni-vn] [data-vn-tile] span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* A tile's corner: its group's letter (on a member in 편집, and on the group's own tile). */
[x-omni-vn] [data-vn-tile]{position:relative}
[x-omni-vn] [data-vn-tile] i{position:absolute;right:3px;top:3px;min-width:16px;height:16px;padding:0 3px;box-sizing:border-box;border-radius:8px;background:rgba(227,194,122,.92);color:#1a1408;font:700 9px/16px system-ui,sans-serif;font-style:normal;text-align:center}
/* The floating 이전 tile (뷰어 설정): a step back, as the menu's ◀; dragged anywhere (back-tile.ts), placed by the
   scene's style text. Over the stage and the box, under the panels. */
[x-omni-vn] [data-vn-act="back"]{display:none;position:absolute;z-index:5;flex-direction:column;gap:2px;width:56px;height:56px;min-width:0;padding:0;border-radius:14px;border:1px solid var(--line);background:rgba(10,9,17,.88);color:var(--gold);font:600 11px/1.2 system-ui,sans-serif;letter-spacing:0;box-shadow:0 4px 14px rgba(0,0,0,.45);touch-action:none;user-select:none;-webkit-user-select:none}
[x-omni-vn] [data-vn-act="back"] b{font-size:20px;line-height:1;font-weight:400}
/* 편집's buttons at the top, between the bar and the panel: 선택 (pick tiles and stickers), 그룹화, 분리, 없는것 숨김
   (told by where the tap falls, as every tap of the viewer's). */
[x-omni-vn] [data-vn-groupbar]{display:none;position:absolute;left:12px;top:52px;z-index:6;gap:8px;pointer-events:none}
[x-omni-vn] [data-vn-gb]{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;width:60px;height:46px;box-sizing:border-box;border:1px solid var(--line);border-radius:12px;background:rgba(10,9,17,.88);color:var(--gold);font:600 10px/1.2 system-ui,sans-serif;cursor:pointer}
[x-omni-vn] [data-vn-gb] b{font-size:16px;line-height:1;font-weight:400}
/* In 편집 a tile shows its tab (the same panel may come from each), a grouped sticker its letter by its left corner
   (the panel covers the right of the stage on a phone), and a kind absent from its message, with 없는것 숨김 off, is a
   grey tile (no filter on the tile: a pick's ring stays blue). */
[x-omni-vn] [data-vn-tile] em{font:500 8px/1 system-ui,sans-serif;font-style:normal;color:#a59cb6}
[x-omni-vn] [x-vn-st-group]{position:absolute;left:-9px;top:-9px;z-index:1;min-width:18px;height:18px;padding:0 4px;box-sizing:border-box;border-radius:9px;background:rgba(227,194,122,.92);color:#1a1408;font:700 10px/18px system-ui,sans-serif;text-align:center}
[x-omni-vn] [x-vn-st][x-vn-ghost]{outline-color:rgba(255,255,255,.3)}
[x-omni-vn] [x-vn-st][x-vn-ghost] [data-vn-tile]{border-style:dashed;border-color:rgba(255,255,255,.28);background:rgba(36,36,40,.88);color:#9b98a3}
[x-omni-vn] [x-vn-st][x-vn-ghost] [data-vn-tile] b{filter:grayscale(1);opacity:.75}
[x-omni-vn] [x-vn-st][x-vn-ghost] [data-vn-tile] i{background:#9b98a3}
/* A finger must land on what it drags, and must not pan: the layer lets presses through, so a bar or a tile takes
   them itself, or a phone takes the move under it for a scroll and the drag stops after a few pixels. */
[x-omni-vn] [x-vn-st-bar],[x-omni-vn] [data-vn-tile]{pointer-events:auto;touch-action:none}
/* 작동's popup frame: the stage dimmed around it and a spinner until the element stands there. The element is seen
   through a hole in the viewer, which cuts the frame away with it: its outline and the dim around are left. An older
   reply's comes as a copy in it (inert: its buttons are not Risu's there). */
[x-omni-vn] [data-vn-pop]{display:none;position:absolute;left:50%;top:50%;width:64px;height:64px;transform:translate(-50%,-50%);z-index:6;box-sizing:border-box;border-radius:10px;outline:2px solid var(--gold);box-shadow:0 0 0 200vmax rgba(0,0,0,.38);pointer-events:none}
/* 닫기: a bar across the window's foot, 44px (POPX_H in elements-pop.ts): the sheet keeps the viewer there. */
[x-omni-vn] [data-vn-pop] [data-vn-popx]{display:none;position:absolute;left:0;right:0;bottom:0;height:44px;box-sizing:border-box;border-top:1px solid var(--gold);background:#0a0911;color:var(--gold);font:700 15px/43px system-ui,sans-serif;font-style:normal;text-align:center;letter-spacing:.3em;pointer-events:auto;cursor:pointer;user-select:none;-webkit-user-select:none}
[x-omni-vn] [data-vn-pop][x-vn-pop="live"] [data-vn-popx]{display:block}
[x-omni-vn] [data-vn-pop] [data-vn-spin]{position:absolute;left:50%;top:50%;width:22px;height:22px;margin:-13px 0 0 -13px;border-radius:50%;border:2px solid rgba(227,194,122,.25);border-top-color:var(--gold);animation:vn-spin .8s linear infinite}
[x-omni-vn] [data-vn-pop][x-vn-pop="copy"]{width:auto;height:auto;max-width:calc(100% - 24px);max-height:80%;overflow:auto;overscroll-behavior:contain;padding:10px;background:rgba(10,9,17,.95);pointer-events:auto;touch-action:pan-y}
[x-omni-vn] [data-vn-pop][x-vn-pop="copy"] *{pointer-events:none}
[x-omni-vn] [data-vn-pop] [x-vn-pop-note]{margin-top:8px;font-size:11px;line-height:1.5;color:#a59cb6}
[x-omni-vn] [data-vn-pop] :is([data-omnitts-tail],[data-omnitts-kind],[data-omnitts-play]){display:none!important}
[x-omni-vn] [data-vn-edit] [data-vn-wait]::before{content:"";display:inline-block;width:10px;height:10px;margin-right:7px;vertical-align:-1px;border-radius:50%;border:2px solid rgba(227,194,122,.25);border-top-color:var(--gold);animation:vn-spin .8s linear infinite}
/* 편집's tabs: the reply, the bot's next message, the one after; one row, equal shares (a tap is told by its x). */
[x-omni-vn] [data-vn-tabs]{display:flex;gap:4px;margin:8px 0 6px}
[x-omni-vn] [data-vn-tabs] i{flex:1 1 0;min-width:0;display:flex;align-items:center;justify-content:center;text-align:center;font-style:normal;font-size:10.5px;line-height:1.25;padding:5px 2px;border-radius:8px;cursor:pointer;color:#e9e3d3;border:1px solid rgba(255,255,255,.2);word-break:keep-all;overflow:hidden}
[x-omni-vn] [data-vn-tabs] i[data-on]{color:#1a1408;background:var(--gold);border-color:var(--gold)}
[x-omni-vn] [x-vn-st] :is([data-omnitts-tail],[data-omnitts-kind],[data-omnitts-play]){display:none!important}
/* 요소 편집 in the top bar, left of ⚙ (the reader's place for it): there while 요소 is on or 편집 open, lit while open. */
[x-omni-vn] [data-vn-act="eledit"]{display:none;flex:none;white-space:nowrap;font-size:12px}
/* The folded picture's size, left of 요소 편집 while it is folded: a square as big as the step it is at (stageCss). */
[x-omni-vn] [data-vn-act="picsize"]{display:none;flex:none;align-items:center;justify-content:center;width:34px;min-width:0;padding:0}
[x-omni-vn] [data-vn-act="picsize"]::after{content:"";box-sizing:border-box;width:var(--vn-sq,6px);height:var(--vn-sq,6px);border:1.5px solid currentColor;border-radius:2px}
@media (hover:none),(pointer:coarse){[x-omni-vn] [data-vn-act="picsize"]{width:40px}}
/* 편집's own 닫기, at the panel's top right by its title. */
[x-omni-vn] [data-vn-edit] [data-vn-edx]{position:absolute;top:8px;right:10px;padding:4px 12px;border-radius:999px;border:1px solid var(--line);color:#efe9da;font:600 12px/1.4 system-ui,sans-serif;font-style:normal;cursor:pointer}
[x-omni-vn] [data-vn-edit]{position:absolute;top:104px;right:0;width:min(84%,330px);max-height:calc(100% - 104px - clamp(136px,26%,200px) - 24px);overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:12px;z-index:7;display:flex;flex-direction:column;gap:8px;
  background:rgba(10,9,17,.96);border:1px solid var(--line);border-right:0;border-radius:14px 0 0 14px;translate:105% 0;transition:translate .32s cubic-bezier(.2,.8,.25,1)}
[x-omni-vn] [data-vn-edit] h4{margin:0;font-size:13px;color:var(--gold)}
[x-omni-vn] [data-vn-edit] [data-vn-hint]{font-size:11px;line-height:1.5;color:#a59cb6}
[x-omni-vn] [data-vn-el]{flex:none;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1)}
[x-omni-vn] [data-vn-el] b{font-size:12px;color:#efe9da;margin-right:6px}
[x-omni-vn] [data-vn-el] small{font-size:10.5px;color:#a59cb6}
[x-omni-vn] [data-vn-el] span{display:block;margin:3px 0 7px;font-size:11.5px;color:#cfc6b2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
[x-omni-vn] [data-vn-el] p{margin:0;display:flex;flex-wrap:wrap;gap:5px}
[x-omni-vn] [data-vn-el] i{font-style:normal;font-size:11.5px;padding:5px 10px;border-radius:999px;cursor:pointer;color:#e9e3d3;border:1px solid rgba(255,255,255,.2);transition:background .15s}
[x-omni-vn] [data-vn-el] i[data-on]{color:#1a1408;background:var(--gold);border-color:var(--gold)}
[x-omni-vn] [data-vn-choices]{display:none;position:absolute;left:50%;bottom:calc(12px + clamp(136px,26%,200px) + 16px);translate:-50% 0;width:min(76%,460px);flex-direction:column;gap:8px;z-index:4}
[x-omni-vn] [data-vn-ch]{padding:11px 16px;border-radius:12px;cursor:pointer;text-align:center;font:15px/1.5 ${SERIF};color:#f4f1ea;background:rgba(10,9,17,.9);border:1px solid var(--line);box-shadow:0 6px 20px rgba(0,0,0,.4);transition:background .15s,border-color .15s}
[x-omni-vn] [data-vn-ch][data-sel]{border-color:var(--gold);background:rgba(227,194,122,.2)}
[x-omni-vn] [data-vn-ch][data-sel]::after{content:"한 번 더 누르면 보내요 · 입력창에 쓰면 같이 가요 · 빈 곳을 누르면 풀려요";display:block;margin-top:2px;font:11px/1.4 system-ui,sans-serif;color:var(--gold)}
[x-omni-vn] [data-vn-strip]{position:absolute;top:56px;right:0;width:min(42%,210px);max-height:calc(100% - 56px - clamp(136px,26%,200px) - 24px);overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;scrollbar-width:thin;padding:10px;z-index:5;display:flex;flex-direction:column;gap:8px;
  background:rgba(10,9,17,.94);border:1px solid var(--line);border-right:0;border-radius:14px 0 0 14px;translate:105% 0;transition:translate .32s cubic-bezier(.2,.8,.25,1)}
[x-omni-vn] [data-vn-strip] [x-vn-thumb]{position:static!important;inset:auto!important;flex:none;display:block;width:100%!important;height:auto!important;max-width:none!important;max-height:none!important;aspect-ratio:3/2;object-fit:cover;margin:0!important;border-radius:8px!important;border:1px solid rgba(255,255,255,.18)!important}
[x-omni-vn] [data-vn-strip] div[x-vn-thumb]{display:flex;align-items:center;justify-content:center;font-size:11px;color:#bdb4cf;background:rgba(255,255,255,.05)}
[x-omni-vn] [data-vn-strip]:empty::before{content:"";align-self:center;width:18px;height:18px;margin:10px;border-radius:50%;border:2px solid rgba(227,194,122,.25);border-top-color:var(--gold);animation:vn-spin .8s linear infinite}
/* 소리 (VOICE): each sound's switch and level, sliding in under the top bar from the right as 메시지 does from the left.
   A level is set where it is pressed and where the finger lets go; dragged, its fill and figure follow the finger. */
[x-omni-vn] [data-vn-sound]{position:absolute;top:56px;right:0;width:min(86%,320px);max-height:calc(100% - 56px - clamp(136px,26%,200px) - 24px);overflow:auto;overscroll-behavior:contain;z-index:6;padding:8px 10px 10px;box-sizing:border-box;display:flex;flex-direction:column;gap:2px;
  background:rgba(10,9,17,.95);border:1px solid var(--line);border-right:0;border-radius:14px 0 0 14px;box-shadow:0 8px 26px rgba(0,0,0,.5);translate:105% 0;transition:translate .32s cubic-bezier(.2,.8,.25,1)}
[x-omni-vn] [data-vn-sound] h5{margin:2px 4px 6px;font:600 12px/1.4 system-ui,sans-serif;letter-spacing:.05em;color:var(--gold)}
[x-omni-vn] [data-vn-srow]{display:grid;grid-template-columns:40px 64px 1fr 40px;align-items:center;gap:4px;min-height:44px}
[x-omni-vn] [data-vn-srow][data-sub]{min-height:36px}
[x-omni-vn] [data-vn-srow] b{font:600 12.5px/1.2 system-ui,sans-serif;color:#efe9da;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
[x-omni-vn] [data-vn-srow][data-sub] b{font-weight:500;font-size:11.5px;color:#bdb4c8}
[x-omni-vn] [data-vn-srow] em{font:500 11px/1 system-ui,sans-serif;font-style:normal;color:#cfc6b2;text-align:right}
[x-omni-vn] [data-vn-snd$="-mute"]{width:36px;height:36px;min-width:0;padding:0;border-radius:10px;font-size:16px;line-height:1;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12)}
[x-omni-vn] [data-vn-srow][data-off] [data-vn-snd$="-mute"]{opacity:.55}
[x-omni-vn] [data-vn-srow][data-off] b,[x-omni-vn] [data-vn-srow][data-off] [data-vn-snd$="-bar"],[x-omni-vn] [data-vn-srow][data-off] em{opacity:.45}
[x-omni-vn] [data-vn-snd$="-bar"]{position:relative;height:32px;cursor:pointer;touch-action:none}
[x-omni-vn] [data-vn-snd$="-bar"]::before{content:"";position:absolute;left:0;right:0;top:50%;height:6px;margin-top:-3px;border-radius:3px;background:rgba(255,255,255,.14)}
[x-omni-vn] [data-vn-snd$="-bar"] span{position:absolute;left:0;top:50%;height:6px;margin-top:-3px;border-radius:3px;background:var(--gold)}
[x-omni-vn] [data-vn-snd$="-bar"] span::after{content:"";position:absolute;right:-8px;top:50%;width:16px;height:16px;margin-top:-8px;border-radius:50%;background:#f6e7c4;box-shadow:0 1px 6px rgba(0,0,0,.5)}
[x-omni-vn] [data-vn-snd="sfxtext-mute"]{width:auto;padding:0 10px;font-size:11.5px;grid-column:3 / span 2;justify-self:start}
/* 메시지 slides in with 최신 beside its foot, by the newest reply listed: away from 기록 in the bottom row, where a
   finger meant for 기록 took the reader to the newest reply. The list scrolls inside; 최신 rides outside it. */
[x-omni-vn] [data-vn-msgwrap]{position:absolute;top:56px;left:0;width:min(56%,250px);max-height:calc(100% - 56px - clamp(136px,26%,200px) - 24px);display:flex;flex-direction:column;z-index:5;translate:-105% 0;transition:translate .32s cubic-bezier(.2,.8,.25,1)}
[x-omni-vn] [data-vn-msgs]{flex:0 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;scrollbar-width:thin;padding:10px;display:flex;flex-direction:column;gap:6px;
  background:rgba(10,9,17,.94);border:1px solid var(--line);border-left:0;border-radius:0 14px 14px 0}
[x-omni-vn] [data-vn-msgwrap] [data-vn-act="newest"]{display:none;position:absolute;left:calc(100% + 8px);bottom:6px;align-items:center;gap:4px;white-space:nowrap;color:var(--gold);background:rgba(10,9,17,.9);border:1px solid var(--line);box-shadow:0 4px 14px rgba(0,0,0,.45)}
[x-omni-vn] [data-vn-msg]{flex:none;padding:7px 10px;border-radius:9px;cursor:pointer;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);transition:background .15s,border-color .15s}
[x-omni-vn] [data-vn-msg][data-now]{background:rgba(227,194,122,.1);border-color:var(--gold)}
[x-omni-vn] [data-vn-msg] b{margin-right:6px;font-size:11px;color:var(--gold)}
[x-omni-vn] [data-vn-msg] small{font-size:10.5px;color:#cfc6b2}
[x-omni-vn] [data-vn-msg] span{display:block;margin-top:3px;font-size:12px;line-height:1.45;color:#e9e3d3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* Only the replies around the one on stage are listed: the rest come by these, a few at a time. */
[x-omni-vn] [data-vn-msg][data-more]{text-align:center;font-size:12px;color:var(--gold);border-style:dashed;background:transparent}
[x-omni-vn] [data-vn-msgs]:empty::before{content:"";align-self:center;width:18px;height:18px;margin:10px;border-radius:50%;border:2px solid rgba(227,194,122,.25);border-top-color:var(--gold);animation:vn-spin .8s linear infinite}
[x-omni-vn] [data-vn-log]{display:none;position:absolute;inset:56px 12px 54px;overflow:auto;padding:16px 16px 24px;border-radius:16px;z-index:5;background:rgba(10,9,17,.96);border:1px solid var(--line);font:14px/1.7 ${DIALOGUE}}
[x-omni-vn] [data-vn-log] p{margin:0 0 6px;padding:6px 8px;border-radius:8px;cursor:pointer;transition:background .15s}
[x-omni-vn] [data-vn-log]{overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
[x-omni-vn] [data-vn-log] b{color:var(--gold);margin-right:6px}
[x-omni-vn] [data-vn-log] i{font:500 11px/1 system-ui,sans-serif;font-style:normal;color:#8f86a3;margin-right:7px;letter-spacing:.02em}
[x-omni-vn] [data-vn-log] [data-cg]{color:#e3c27a;font:500 13px/1.6 system-ui,sans-serif}
[x-omni-vn] [data-vn-log] [data-sfx]{margin-left:18px;padding:2px 8px;color:#9ff0de;font:500 12.5px/1.6 system-ui,sans-serif}
[x-omni-vn] [data-vn-log] h5{margin:0 0 10px;font:600 12px/1.4 system-ui,sans-serif;letter-spacing:.05em;color:var(--gold)}
[x-omni-vn] [data-vn-log] p{color:#cbc3d6}
[x-omni-vn] [data-vn-log] [data-now]{color:#fff;background:rgba(227,194,122,.16);border-left:3px solid var(--gold);padding-left:8px}
/* Every row and tile is a way somewhere: it lights under the pointer (or the finger), so it reads as one. */
[x-omni-vn] [data-vn-log] p:active,[x-omni-vn] [data-vn-msg]:active,[x-omni-vn] [data-vn-hud] button:active,[x-omni-vn] [data-vn-menu] button:active,[x-omni-vn] [data-vn-dock] button:active,[x-omni-vn] [data-vn-cgbar] button:active,[x-omni-vn] [data-vn-cgchips] button:active,[x-omni-vn] [data-vn-tagbar] button:active,[x-omni-vn] [data-vn-rates] button:active{background:rgba(227,194,122,.16)}
@media (hover:hover){[x-omni-vn] button:hover{background:rgba(48,41,70,.85)}[x-omni-vn] [data-vn-menu] button:hover{background:rgba(255,255,255,.09)}[x-omni-vn] [data-vn-dock] button:hover,[x-omni-vn] [data-vn-tagbar] button:hover{background:rgba(255,255,255,.16)}
  [x-omni-vn] [data-vn-log] p:hover,[x-omni-vn] [data-vn-msg]:hover,[x-omni-vn] [data-vn-ch]:hover,[x-omni-vn] [data-vn-el] i:not([data-on]):hover{background:rgba(227,194,122,.12)}[x-omni-vn] [data-vn-msg]:hover{border-color:var(--line)}}
/* Fingers: bigger targets. */
@media (hover:none),(pointer:coarse){[x-omni-vn] button{height:40px;min-width:40px;padding:0 12px;font-size:13px}[x-omni-vn] [data-vn-box]{padding-bottom:58px}
  [x-omni-vn] [data-vn-menu]{left:16px;right:16px;bottom:15px;gap:1px}[x-omni-vn] [data-vn-menu] button{height:40px;min-width:40px;padding:0 8px;font-size:12.5px}
  [x-omni-vn] [data-vn-menu] [data-vn-act="first"],[x-omni-vn] [data-vn-menu] [data-vn-act="prev"],[x-omni-vn] [data-vn-menu] [data-vn-act="next"],[x-omni-vn] [data-vn-menu] [data-vn-act="last"]{min-width:40px;font-size:16px}[x-omni-vn] [data-vn-next]{bottom:62px}[x-omni-vn] [data-vn-voicewait]{bottom:58px}
  [x-omni-vn] [data-vn-act="strip"],[x-omni-vn] [data-vn-act="msgs"],[x-omni-vn] [data-vn-act="elems"],[x-omni-vn] [data-vn-act="tags"]{padding:16px 10px;font-size:12.5px}[x-omni-vn] [data-vn-act="elems"]{top:calc(38% + 96px)}[x-omni-vn] [data-vn-act="eledit"]{right:42px;top:calc(38% + 96px)}[x-omni-vn] [data-vn-el] i{padding:8px 12px;font-size:12.5px}[x-omni-vn] [data-vn-msg]{padding:10px 11px}[x-omni-vn] [data-vn-dock] button{height:50px}[x-omni-vn] [data-vn-log]{bottom:62px}
  [x-omni-vn] [data-vn-act="tags"],[x-omni-vn] [data-vn-tagbar]{top:calc(38% + 96px)}[x-omni-vn] [data-vn-tagbar] button{width:44px;height:44px}
  /* Seven 44px buttons in one line on a 360px phone (at 4px apart the last, 🔢, went down alone). */
  [x-omni-vn] [data-vn-tagbar]{gap:3px}[x-omni-vn] [data-vn-act="zoom"]{width:30px;height:30px}
  [x-omni-vn] [data-vn-cgchips]{bottom:120px}[x-omni-vn] [data-vn-cgchips] button{height:34px;padding:0 12px;font-size:12.5px}[x-omni-vn] [data-vn-rates]{bottom:66px}[x-omni-vn] [data-vn-rates] button{height:40px;min-width:52px}}
@keyframes vn-enter{from{opacity:0;translate:-50% 7%}to{opacity:1;translate:-50% 0}}
@keyframes vn-counts-in{from{opacity:0}to{opacity:1}}
@keyframes vn-photo{from{opacity:0;translate:-50% -46%;scale:.96}to{opacity:1;translate:-50% -50%;scale:1}}
@keyframes vn-fade{from{opacity:0}to{opacity:1}}
/* The cues pulse for a few seconds and then stay lit: an odd count of half-pulses ends on "to". Pulsing for good,
   they kept the screen drawing for as long as a reader stayed on a line. */
@keyframes vn-next{from{opacity:.25;translate:0 0}to{opacity:1;translate:0 3px}}
@keyframes vn-pulse{0%,100%{opacity:.45}50%{opacity:1}}
@keyframes vn-blink{from{opacity:.3}to{opacity:1}}
@keyframes vn-spin{to{rotate:360deg}}
/* A phone: ten buttons in one row (배속 the tenth, its speed in smaller figures), the words drawn in to make room, each at its
   own width: a row out of room squeezes its buttons over their words. */
@media (max-width:540px){[x-omni-vn] [data-vn-menu] button{padding:0 3px;min-width:30px;font-size:11.5px;letter-spacing:0}[x-omni-vn] [data-vn-menu] [data-vn-act="rate"]{min-width:0;padding:0 2px;font-size:10.5px}[x-omni-vn] [data-vn-menu] [data-vn-act="prev"],[x-omni-vn] [data-vn-menu] [data-vn-act="next"]{min-width:30px}[x-omni-vn] [data-vn-menu] [data-vn-act="first"],[x-omni-vn] [data-vn-menu] [data-vn-act="last"]{min-width:28px}[x-omni-vn] [data-vn-menu] [data-vn-act="first"]{margin-right:8px}[x-omni-vn] [data-vn-menu] [data-vn-act="last"]{margin-left:8px}}
@media (max-width:420px){[x-omni-vn] [data-vn-menu]{left:12px;right:12px;gap:0}[x-omni-vn] [data-vn-menu] button{padding:0 2px;min-width:26px;font-size:11px}[x-omni-vn] [data-vn-menu] [data-vn-act="prev"],[x-omni-vn] [data-vn-menu] [data-vn-act="next"]{min-width:26px}[x-omni-vn] [data-vn-menu] [data-vn-act="first"],[x-omni-vn] [data-vn-menu] [data-vn-act="last"]{min-width:24px}}
@media (max-width:380px){[x-omni-vn] [data-vn-menu] [data-vn-act="rate"]{font-size:10px}}
/* Narrower still there is no room for them: ◀ ▶ alone, as before. */
@media (max-width:359px){[x-omni-vn] [data-vn-menu] [data-vn-act="first"],[x-omni-vn] [data-vn-menu] [data-vn-act="last"]{display:none}[x-omni-vn] [data-vn-menu] [data-vn-act="prev"],[x-omni-vn] [data-vn-menu] [data-vn-act="next"]{min-width:32px}}
@media (min-width:700px){[x-omni-vn] [data-vn-box]{left:50%;right:auto;width:min(980px,92%);min-height:clamp(150px,24%,200px);translate:-50% 0}[x-omni-vn] [data-vn-menu]{left:calc(50% - min(490px,46%) + 10px);right:calc(50% - min(490px,46%) + 10px)}[x-omni-vn] [x-vn-p]{height:94%;max-width:40%}}
/* Reserve 배속's width before the first measurement so its label never shifts the icons. */
[x-omni-vn] [data-vn-menu] [data-vn-act="rate"]{width:50px;padding:0 1px;font-variant-numeric:tabular-nums}
@container (max-width:635px){
  [x-omni-vn] [data-vn-menu] [data-vn-act="rate"]{width:38px}
  [x-omni-vn] [data-vn-menu] button{min-width:30px;padding:0 3px;letter-spacing:0;font-size:11.5px}
  [x-omni-vn] [data-vn-menu] :is([data-vn-act="first"],[data-vn-act="last"],[data-vn-act="next"],[data-vn-act="prev"]){min-width:28px}
}
@container (max-width:460px){
  [x-omni-vn] [data-vn-menu] button{min-width:26px;padding:0 2px;font-size:11px}
  [x-omni-vn] [data-vn-menu] [data-vn-act="rate"]{font-size:10.5px;padding:0 1px;width:34px}
  [x-omni-vn] [data-vn-menu] :is([data-vn-act="first"],[data-vn-act="last"],[data-vn-act="next"],[data-vn-act="prev"]){min-width:24px}
}
@container (max-width:415px){
  [x-omni-vn] [data-vn-menu] [data-vn-act="narr"] span{display:none}
  [x-omni-vn] [data-vn-menu] [data-vn-act="narr"] svg{display:block}
  [x-omni-vn] [data-vn-menu] button{min-width:24px;padding:0 1px;font-size:10.5px}
}
@container (max-width:355px){
  [x-omni-vn] [data-vn-menu] button{padding:0;font-size:10px}
  [x-omni-vn] [data-vn-menu] [data-vn-act="rate"]{width:25px;padding:0;font-size:10px}
}
@container (max-width:335px){
  [x-omni-vn] [data-vn-menu] :is([data-vn-act="first"],[data-vn-act="last"]){display:none}
  [x-omni-vn] [data-vn-menu] [data-vn-act="prev"]{margin-left:auto}
}
`;

/** A picture's cast chips (c1 …), as many as NovelAI draws people in one picture. */
export const CAST_CHIPS = 6;
// 태그's row: the message controls' own kinds, each `m` + its kind (mtag, mregen …).
const controlPaths = {
  tag: 'M3 4h9l9 9-8 8-10-10z M8 8a1 1 0 1 0 0 .1',
  regen: 'M20 10a8 8 0 0 0-14-4L3 9m0-5v5h5 M4 14a8 8 0 0 0 14 4l3-3m0 5v-5h-5',
  char: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 20a8 8 0 0 1 16 0',
  stop: 'M7 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
  preset: 'M12 3 2 8l10 5 10-5z M2 12l10 5 10-5 M2 16l10 5 10-5',
  note: 'M12 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7 M17 3l4 4-9 9-5 1 1-5z M15 5l4 4',
  counts: 'M10 4 6 20 M18 4l-4 16 M4 9h17 M3 15h17',
};
const controlIcon = (kind: keyof typeof controlPaths, size = 19) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="pointer-events:none;vertical-align:middle"><path d="${controlPaths[kind]}"/></svg>`;
const TAG_BAR = MESSAGE_CONTROL_KINDS.map(([kind, , label]) => `<button data-vn-act="m${kind}" type="button" title="${label}" aria-label="${label}">${controlIcon(kind)}</button>`).join('');
// Its 🔢 row: each step `c` + its name without the dash (cmindown …). − n + ~ − m +: each number between its own −
// and + (− + n~m − + did not say which pair moved which). The range as one text stays, hidden, for what reads it.
export const COUNT_STEPS = [['cmindown', '−', '최소 줄이기'], ['cminup', '+', '최소 늘리기'], ['cmaxdown', '−', '최대 줄이기'], ['cmaxup', '+', '최대 늘리기']] as const;
const countButton = ([act, glyph, label]: typeof COUNT_STEPS[number]) => `<button data-vn-act="${act}" type="button" title="${label}" aria-label="${label}">${glyph}</button>`;
const COUNT_BAR = `<span data-vn-range></span>${countButton(COUNT_STEPS[0])}<span data-vn-cnum="min"></span>${countButton(COUNT_STEPS[1])}`
  + `<span data-vn-ctag>~</span>${countButton(COUNT_STEPS[2])}<span data-vn-cnum="max"></span>${countButton(COUNT_STEPS[3])}`;
const CHIPS = Array.from({ length: CAST_CHIPS }, (_, i) => `<button data-vn-act="cgc${i + 1}" type="button"></button>`).join('');
// VOICE and AUTO sit up top: the bottom row keeps 기록 · 나레이션 · BGM · 효과음 and the arrows, big enough for a finger on a phone.
// 최신 is beside 메시지's foot (it was next to 기록, and a finger meant for 기록 took it); VOICE opens 소리's panel under it.
export const FRAME = `<div data-vn-bg></div><div data-vn-cast></div><div data-vn-cg></div><button data-vn-act="zoom" type="button" aria-label="접힌 삽화 크기"></button><button data-vn-act="bigview" type="button" aria-label="크게보기" title="크게보기"></button><button data-vn-act="back" type="button" aria-label="이전"><b>◀</b><span>이전</span></button><div data-vn-stickers></div><div data-vn-pop><b data-vn-spin></b><i data-vn-popx>닫기</i></div><div data-vn-groupbar><div data-vn-gb="select"><b>☑️</b><span>선택</span></div><div data-vn-gb="group"><b>🔗</b><span>그룹화</span></div><div data-vn-gb="split"><b>✂️</b><span>분리</span></div><div data-vn-gb="absent"><b>🙈</b><span>없는것 숨김</span></div></div>
<div data-vn-hud><div data-vn-clock></div><div data-vn-busy></div><button data-vn-act="pink" type="button" title="이 답장의 분홍 칸 전체 생성" aria-label="이 답장의 분홍 칸 전체 생성">전체 생성</button><button data-vn-act="picsize" type="button" aria-label="삽화 크기" title="삽화 크기"></button><button data-vn-act="eledit" type="button">요소 편집</button><button data-vn-act="set" type="button" aria-label="뷰어 설정">⚙</button><button data-vn-act="cast" type="button" aria-label="이 채팅 노트 인물" title="이 답장의 인물">${controlIcon('char', 16)}</button><button data-vn-act="voice" type="button">VOICE</button><button data-vn-act="auto" type="button">AUTO</button><button data-vn-act="close" type="button" aria-label="닫기">✕</button></div><div data-vn-sound></div>
<div data-vn-box></div><div data-vn-log></div>
<button data-vn-act="msgs" type="button">메시지</button><div data-vn-msgwrap><div data-vn-msgs></div><button data-vn-act="newest" type="button" aria-label="최신 답장으로">최신 ▸</button></div>
<button data-vn-act="tags" type="button">태그</button><div data-vn-tagbar>${TAG_BAR}<div data-vn-counts>${COUNT_BAR}</div></div>
<button data-vn-act="strip" type="button">삽화</button><div data-vn-strip></div>
<button data-vn-act="elems" type="button">요소</button><div data-vn-edit></div><div data-vn-choices></div>
<div data-vn-note></div><div data-vn-cgchips>${CHIPS}</div><div data-vn-cgbar><button data-vn-act="cgfull" type="button">⛶ 전체화면</button><button data-vn-act="cgroll" type="button" aria-label="이 삽화 리롤">🎲 리롤</button><button data-vn-act="cgtags" type="button" aria-label="샷 태그 수정">🔮 샷 태그</button><button data-vn-act="cgclose" type="button">▲ 접기</button></div>
<div data-vn-dock><button data-vn-act="cgprev" type="button" aria-label="이전 삽화">◀</button><button data-vn-act="cgfit" type="button" aria-label="맞춤 / 채움">🔍</button><button data-vn-act="cgnext" type="button" aria-label="다음 삽화">▶</button><button data-vn-act="cgback" type="button">닫기</button></div>
<div data-vn-menu><button data-vn-act="log" type="button">기록</button><button data-vn-act="narr" type="button" aria-label="나레이션" title="나레이션"><span>나레이션</span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M4 5q4-2 8 0 4-2 8 0v14q-4-2-8 0-4-2-8 0zM12 5v14"/></svg></button><button data-vn-act="bgm" type="button">BGM</button><button data-vn-act="sfx" type="button" aria-label="효과음" title="효과음"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q6 7 0 14"/></svg></button><button data-vn-act="rate" type="button" aria-label="음성 배속"></button><button data-vn-act="hidebox" type="button" aria-label="전체화면 (글 상자 숨기기)" title="전체화면 (글 상자 숨기기)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/></svg></button><button data-vn-act="sprites" type="button" aria-label="인물 그림 표시 전환" title="인물 그림 표시 전환"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0"/><path data-vn-slash d="M3 3l18 18"/></svg></button><button data-vn-act="nvl" type="button" aria-label="NVL 모드 전환" title="NVL 모드 전환"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M3 5h18M3 12h18M3 19h18"/></svg></button><button data-vn-act="nvlnames" type="button" aria-label="NVL 이름 표시 전환" title="NVL 이름 표시 전환">이름</button><button data-vn-act="first" type="button" aria-label="이 답장의 처음">◀</button><button data-vn-act="prev" type="button" aria-label="이전">◀</button><button data-vn-act="next" type="button" aria-label="다음">▶</button><button data-vn-act="last" type="button" aria-label="이 답장의 끝">▶</button></div><div data-vn-rates></div>`;

/** A person's place on stage: an oval with their name until their picture comes. */
export const personHtml = (name: string, gender?: Parameters<typeof silhouette>[0]): string => `<div data-vn-sil style="--c:${accentOf(name)}">${silhouette(gender)}<b>${esc(name)}</b></div>`;

export interface StageState {
  /**
   * Present, left to right: person key, its face key ('' while none), whether they speak
   * now, and what their oval says under their name while there is no picture: the face,
   * and whether its picture is being drawn or why it could not be; bounce, the spring's
   * name for this person (it turns when they come in, change face or step forward); front,
   * who stands before whom where they overlap (0 spoke last).
   */
  cast: Array<{ key: string; face: string; speaking: boolean; makeLooks?: boolean; label?: string; bounce?: 'a' | 'b'; front?: number }>;
  narration: boolean;
  bg: string;
  /** The background just left, kept under the new one while that fades in (no dark gap between them). */
  bgPrev?: string;
  cg: string;
  /** The box shows its whole text at once (a tap during the reveal). */
  revealed: boolean;
  log: boolean;
  /** The 기록 line the keys picked (its place among the lines), -1 for none. */
  logSel?: number;
  /** The right-hand strip of illustrations is open. */
  strip?: boolean;
  /** The left-hand list of the chat's replies is open. */
  msgs?: boolean;
  /** 소리 (VOICE) is open: each sound's switch and level. */
  sound?: boolean;
  /** The last effect word heard over the box, and whether its effect still sounds (up) or stopped (sliding down). */
  sfxNote?: { text: string; on: boolean };
  /** "3 / 12": drawn by the style text itself, so it costs no call of its own. */
  count?: string;
  /** The reply's last CG: coming in, folded at the top, shown again, or full screen. */
  cgView?: 'open' | 'fold' | 'show' | 'full';
  /** Folded, how big it stays (its + button, the square up top): 1 the small thumb, 2 and 3 bigger, 4 big in the middle. */
  cgSize?: number;
  /** 전체화면: the line's box and every button but the arrows (and 전체화면, to come back) gone, the stage left bare. */
  bare?: boolean;
  textFont?: ViewerFont;
  fontName?: string;
  nvl?: boolean;
  nvlNames?: boolean;
  nvlOpacity?: number;
  nvlBlur?: number;
  selectedName?: number;
  showCast?: boolean;
  /** The folded picture's bottom-left corner in the frame, px, where its + stands: absent until the picture is measured. */
  zoomAt?: { left: number; top: number };
  /** Its top-right corner, px, where 크게보기 stands: absent until the picture is measured. */
  bigAt?: { left: number; top: number };
  /** The cast of the picture on show, c1 first ('' a name unknown): chips over its bar while it is big. */
  chips?: string[];
  /** Full screen fills the frame (cover) rather than fitting in it. */
  cgFill?: boolean;
  /** Whether the reply has an illustration before / after the full-screen one. */
  cgNav?: { prev: boolean; next: boolean };
  /** The CG shown is a frame for an image still being drawn: there is nothing to see full screen. */
  cgPending?: boolean;
  /** The CG on show cannot be redrawn now (🎲 🔮 dimmed): the reply still streams, or the picture is not one saved. Its bar is up while it is big (open or shown again). */
  cgLocked?: boolean;
  /** 🎲 is drawing the picture again: its spinner turns, 🔮 waits. */
  cgRolling?: boolean;
  /** What 🎲 or 🔮 says: the redraw under way, or why nothing happened. Over the bar while it shows, else under the top bar. */
  cgNote?: string;
  /** The line's voice is being made or fetched: its spinner turns. */
  voiceWait?: boolean;
  /** The box's height for a long line (fit.ts), px; absent, the box's own. */
  boxHeight?: number;
  /** 뷰어 설정: the people breathe; a spring when one comes in, changes face or steps forward. */
  motion?: { breathe: boolean; bounce: boolean };
  /** 글자 크기: the box's letters and name against their usual size (1 = as designed). */
  textScale?: number;
  /** 배경 흐림: the background's blur in px (3 = as designed, 0 sharp). */
  bgBlur?: number;
  /** Why the stage has no background (being drawn, failed, no place said): shown after the clock. */
  bgNote?: string;
  /** The story so far ends on this CG: its end cue shows with it. */
  endCg?: boolean;
  auto: boolean;
  voice: boolean;
  /** Narration is voiced (TTS 나레이션); off, it is still shown. */
  narrVoice?: boolean;
  /** BGM is playing (the button then pauses it). */
  bgm?: boolean;
  /** Effects play (the viewer's 효과음 and the sound settings' both on). */
  sfx?: boolean;
  /** The reader waits on something (another reply, the chat read again): the spinner turns. */
  busy?: boolean;
  /** 메시지's "more" row being filled: it turns too. */
  msgsLoading?: 'before' | 'after' | '';
  /** The voice's speed (TTS 설정), on 배속; `rates`: its list is open. */
  rate?: number;
  rates?: boolean;
  /** 태그's row of message controls is out. */
  tags?: boolean;
  /** Its 🔢 row is out under it, showing these counts ("1~3"). */
  counts?: string;
  /** The reply on stage has pink slots and is not streaming: 전체 생성 shows. `pinkBusy`: they are being made. */
  pink?: boolean;
  /** The floating 이전 tile (뷰어 설정): where it stands, in percent of the frame. */
  back?: { x: number; y: number };
  pinkBusy?: boolean;
}
// Each breathes at their own pace, so two lit at once never move as one.
const BREATH = [[4.6, 0], [5.2, -1.7], [4.2, -3.1]] as const;
/**
 * Breathing, for the lit only (the speaker; everyone in narration): the others stand dimmed
 * and blurred, and anything moving inside a blur has it drawn again every frame, on a phone
 * the dearest thing on the stage. A CG on show dims everyone: nobody breathes.
 *
 * In steps, six or so a second: each breath moves a picture about ten pixels, under a pixel a step, and only a step
 * that moves it has its shadow and what lies under it worked out again. A smooth breath asked that of every frame.
 */
function breathing(s: StageState): string {
  if (!s.motion?.breathe || (s.cg && s.cgView !== 'fold' && !(s.cgView === 'open' && s.cgSize === 4))) return '';
  const lit = s.narration ? s.cast.slice(0, 3) : s.cast.slice(0, 3).filter(p => p.speaking);
  return lit.map((p, i) => `[x-omni-vn] [x-vn-p="${p.key}"] [x-vn-sp] img{animation:vn-breathe ${BREATH[i]![0]}s steps(14,end) ${BREATH[i]![1]}s infinite}`).join('');
}
// Phones are narrow: people overlap, the speaker in front, as a portrait VN stages them.
const SPOTS: Record<number, number[]> = { 1: [50], 2: [33, 67], 3: [24, 50, 76] };
/**
 * A folded picture's height at each of its + button's sizes, 60px down from the top: the small thumb, then a
 * share of the stage that stays clear of the line's box at the bottom (a wide picture meets the width limit first,
 * and its box is only as tall as it then is).
 */
const foldHeight = (size: number | undefined): string => size === 3 ? '45%' : size === 2 ? '30%' : '84px';
/**
 * Where the folded picture stands: up at the right, or at 4 in the middle of the stage as big as it goes between the
 * top bar and the bottom row, a picture in a visual novel (under the line's box: the box comes after it, at its z-index).
 */
const foldPlace = (size: number | undefined): string => size === 4
  ? 'left:50%!important;right:auto!important;top:50%!important;bottom:auto!important;height:calc(100% - 104px)!important;width:auto!important;max-width:96%!important;max-height:calc(100% - 104px)!important;translate:-50% -50%;opacity:1;z-index:3'
  : `left:auto!important;right:12px!important;top:60px!important;bottom:auto!important;height:${foldHeight(size)}!important;width:auto!important;max-width:${size === 2 || size === 3 ? '60%' : '120px'}!important;max-height:${foldHeight(size)}!important;translate:0 0;opacity:1;z-index:4`;
/** The square in the size button, as big as the step the picture is at. */
const FOLD_SQUARE = ['6px', '9px', '12px', '16px'];
/**
 * The + inside the folded picture at its bottom-left corner (its own translate keeps it 4px in): its width is the
 * picture's, so the corner is known only from the picture as measured, and until then the + is not shown.
 */
const foldZoom = (size: number | undefined, at: StageState['zoomAt']): string => !at ? ''
  // At 4 the picture's foot is under the line's box, and so is its − (z-index 3: the box comes after it, at 3 too).
  : `[x-omni-vn] [data-vn-act="zoom"]{display:inline-flex;left:${Math.round(at.left)}px;top:${Math.round(at.top)}px${size === 4 ? ';z-index:3' : ''}}`
  + `[x-omni-vn] [data-vn-act="zoom"]::after{content:"${size === 4 ? '−' : '+'}"}`;
/** 크게보기 at the folded picture's top-right corner, once the picture is measured (as the + is). */
const bigMark = (at: StageState['bigAt']): string => !at ? ''
  : `[x-omni-vn] [data-vn-act="bigview"]{display:inline-flex;left:${Math.round(at.left)}px;top:${Math.round(at.top)}px}`;
/** The chips shown over a big picture's bar: c1·하쿠키 (a long name cut short), or c1 alone for a name unknown. */
const chipLabel = (name: string): string => { const chars = [...name.replace(/[\u0000-\u001f]/g, '').trim()]; return chars.length > 12 ? `${chars.slice(0, 11).join('')}…` : chars.join(''); };
const castChips = (chips: readonly string[] | undefined): string => (chips ?? []).slice(0, CAST_CHIPS).map((name, i) =>
  `[x-omni-vn] [data-vn-cgchips] [data-vn-act="cgc${i + 1}"]{display:inline-flex}[x-omni-vn] [data-vn-act="cgc${i + 1}"]::after{content:${JSON.stringify(`c${i + 1}${chipLabel(name) ? `·${chipLabel(name)}` : ''}`)}}`).join('');
type Box = { left: number; top: number; width: number; height: number };
/**
 * Where the oval of the person at `index` of `count` on stage is, worked out from the numbers STATIC_CSS lays it
 * out by ([x-vn-p]: 90% high, 13:19, at most 82% wide, centred on its spot; [data-vn-sil]: 16% in from each side,
 * 30% down, 1:1.15), so a tap on it is read with no call. Change those rules and this goes with them.
 */
export function ovalBox(stage: Box, index: number, count: number): Box {
  const spot = SPOTS[Math.min(3, count)]?.[index] ?? 50;
  const height = stage.height * 0.9, width = Math.min(height * 13 / 19, stage.width * 0.82);
  const left = stage.left + stage.width * spot / 100 - width / 2, top = stage.top + stage.height - height;
  return { left: left + width * 0.16, top: top + height * 0.3, width: width * 0.68, height: width * 0.68 * 1.15 };
}
/** The one style text a scene sets: who stands where, who is lit, which picture, which background. */
export function stageCss(s: StageState): string {
  // At 4 a picture coming in flies in where it then stays (big in the middle), not big over a dimmed stage first.
  const arriving = s.cgView === 'open' && s.cgSize === 4, inPlace = s.cgView === 'fold' || arriving;
  const spots = SPOTS[Math.min(3, s.cast.length)] ?? [];
  // The spring's name turns (a/b) when the person's face or place changes: the same name again plays nothing.
  const spring = (p: { bounce?: 'a' | 'b' }) => s.motion?.bounce && p.bounce ? `;animation:vn-jelly-${p.bounce} .62s cubic-bezier(.28,1.5,.55,1) both` : '';
  const rules = s.cast.slice(0, 3).map((p, i) => {
    // Overlapping, the last to speak stands in front (the speaker always), then whoever spoke before them.
    const z = `z-index:${3 - Math.min(2, p.front ?? (p.speaking ? 0 : 2))}`;
    // A CG on show dims the stage; folded at the top it does not. Dimmed, nobody takes a z-index: the picture
    // has none and is over the people only by coming after them, and a person given one stood over the picture.
    const lit = s.cg && !inPlace ? 'filter:brightness(.28) blur(2px)' : p.speaking ? `filter:none;transform:scale(1.035);${z}` : s.narration ? `filter:brightness(.62) saturate(.85);${z}` : `filter:brightness(.4) saturate(.6) blur(1.2px);transform:scale(.96);${z}`;
    return `[x-omni-vn] [x-vn-p="${p.key}"]{display:block;left:${spots[i]}%;${lit}}`
      + (p.face ? `[x-omni-vn] [x-vn-p="${p.key}"] [x-vn-sp="${p.face}"]{opacity:1${spring(p)}}[x-omni-vn] [x-vn-p="${p.key}"] [data-vn-sil]{opacity:0}` : spring(p) ? `[x-omni-vn] [x-vn-p="${p.key}"] [data-vn-sil]{${spring(p).slice(1)}}` : '')
      + (!p.face && p.makeLooks ? `[x-omni-vn] [x-vn-p="${p.key}"] [data-vn-sil] b::before{content:"＋";display:block;margin:0 auto 4px;width:29px;border-radius:50%;background:#5add9b;color:#11291c;font:700 21px/29px sans-serif;text-shadow:none}` : '')
      + (!p.face && p.label ? `[x-omni-vn] [x-vn-p="${p.key}"] [data-vn-sil]::after{content:"${p.label.replace(/["\\]/g, '').replace(/\n/g, '\\A ')}"}` : '');
  });
  const dim = (act: string, on: boolean | undefined) => on ? '' : `[x-omni-vn] [data-vn-act="${act}"]{opacity:.3}`;
  // Big (coming in, or shown again): its bar, and its cast over the bar.
  const big = !!s.cg && !inPlace && (s.cgView === 'show' || s.cgView === 'open'), chipped = big && !!s.chips?.length;
  const font = readingFont(s.textFont, s.fontName);
  return [
    font ? `[x-omni-vn]{--vn-type:${font}}` : '',
    ...rules,
    // As specific as the rule that hides every background (`div[x-vn-bg]`), and after it: without the element
    // it lost, and a background drawn and sent stayed hidden.
    s.bg ? `[x-omni-vn] :is(img,div)[x-vn-bg="${s.bg}"]{display:block;z-index:1}` : '',
    // A new background fades in over the old one, which stays as it is until then: shown alone, the new one
    // came up out of the dark (a blink each time the stage was given another, the same place's too).
    s.bgPrev && s.bgPrev !== s.bg ? `[x-omni-vn] :is(img,div)[x-vn-bg="${s.bgPrev}"]{display:block;z-index:0;animation:none}` : '',
    // Folded, the picture is a thumb above the people (their z-index is at most 3): a head in front of it hid it.
    // Every place is !important, here and below: the picture is the chat's <img> cloned with its inline style, and a
    // picture drawn in a spinner's slot carries inset:0 and object-fit there (it put the big one's middle on the frame's corner).
    // Coming in at 4: placed as it will stay, flying in by its own photo animation (vn-photo ends where the place has
    // it); the box steps back as it does for any picture on its own scene.
    s.cg && arriving ? `[x-omni-vn] :is(img,div)[x-vn-cg="${s.cg}"]{display:block;${foldPlace(4)};rotate:0deg;border-width:2px!important}[x-omni-vn] img[x-vn-cg="${s.cg}"]{height:auto!important}${bigMark(s.bigAt)}`
      + (s.endCg ? '[x-omni-vn] [data-vn-box]{background:transparent;border-color:transparent;box-shadow:none}[x-omni-vn] [data-vn-box]::before{display:none}' : '[x-omni-vn] [data-vn-box]{opacity:0}')
    : s.cg && s.cgView === 'fold' ? `[x-omni-vn] :is(img,div)[x-vn-cg="${s.cg}"]{display:block;${foldPlace(s.cgSize)};rotate:0deg;border-width:2px!important;animation:none}`
      + `[x-omni-vn] [data-vn-act="picsize"]{display:inline-flex;--vn-sq:${FOLD_SQUARE[(s.cgSize ?? 1) - 1] ?? FOLD_SQUARE[0]}}`
      // A picture's box is the picture: both sides auto under both limits keeps its own shape (a replaced element's
      // limits are met keeping its ratio). With the height set, a wide one held to the width limit stood in a box
      // as tall as ever, blank above and below it. The frame of one still being drawn has no shape but its own.
      + `[x-omni-vn] img[x-vn-cg="${s.cg}"]{height:auto!important}${foldZoom(s.cgSize, s.zoomAt)}${bigMark(s.bigAt)}`
      // With a mouse the folded picture takes the pointer, so its + shows while it is over it (a tap is still read by
      // where it is). Not on a phone: a press held on a picture that takes the pointer brings up its save sheet.
      + `@media (hover:hover){[x-omni-vn] :is(img,div)[x-vn-cg="${s.cg}"]{pointer-events:auto;-webkit-user-drag:none}}`
    : s.cg && s.cgView === 'full' ? `[x-omni-vn] :is(img,div)[x-vn-cg="${s.cg}"]{display:block;inset:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;translate:0 0;rotate:0deg;border:0!important;border-radius:0!important;background:#000;z-index:8;animation:none;object-fit:${s.cgFill ? 'cover' : 'contain'}!important}[x-omni-vn] [data-vn-dock]{display:grid}${dim('cgprev', s.cgNav?.prev)}${dim('cgnext', s.cgNav?.next)}`
    // A reply ending on its picture: the box steps back to its bare end cue instead of hiding.
    : s.cg ? `[x-omni-vn] :is(img,div)[x-vn-cg="${s.cg}"]{display:block;left:50%!important;top:calc(50% - 40px)!important;right:auto!important;bottom:auto!important}${s.endCg ? '[x-omni-vn] [data-vn-box]{background:transparent;border-color:transparent;box-shadow:none}[x-omni-vn] [data-vn-box]::before{display:none}' : '[x-omni-vn] [data-vn-box]{opacity:0}'}[x-omni-vn] [x-vn-bg]{filter:brightness(.45) blur(3px)}${big ? `[x-omni-vn] [data-vn-cgbar] [data-vn-act]{display:inline-flex}${castChips(s.chips)}${s.cgPending ? '[x-omni-vn] [data-vn-cgbar] [data-vn-act="cgfull"]{display:none}' : ''}${s.cgLocked ? '[x-omni-vn] [data-vn-cgbar] [data-vn-act="cgroll"],[x-omni-vn] [data-vn-cgbar] [data-vn-act="cgtags"]{opacity:.35}' : ''}${s.cgRolling ? '[x-omni-vn] [data-vn-cgbar] [data-vn-act="cgroll"]::after{content:"";display:inline-block;width:10px;height:10px;margin-left:6px;border-radius:50%;border:2px solid rgba(227,194,122,.3);border-top-color:var(--gold);animation:vn-spin .8s linear infinite}[x-omni-vn] [data-vn-cgbar] [data-vn-act="cgtags"]{opacity:.35}' : ''}` : ''}` : '',
    // Over a big picture's bar (and its chips, when it has some).
    s.cgNote ? `[x-omni-vn] [data-vn-note]{display:block${big ? `;top:auto;bottom:${chipped ? 150 : 124}px` : ''}}${chipped ? '@media (hover:none),(pointer:coarse){[x-omni-vn] [data-vn-note]{bottom:164px}}' : ''}[x-omni-vn] [data-vn-note]::after{content:${JSON.stringify(s.cgNote)}}` : '',
    s.revealed ? '[x-omni-vn] [data-vn-text]{animation:none!important}[x-omni-vn] [data-vn-next],[x-omni-vn] [data-vn-end]{animation-delay:0s!important}' : '',
    // The menu's own colour rule is [data-vn-menu] button: these outrank it, or they never show.
    s.log ? `[x-omni-vn] [data-vn-log]{display:block}[x-omni-vn] [data-vn-menu] [data-vn-act="log"]{color:var(--gold)}${(s.logSel ?? -1) >= 0 ? `[x-omni-vn] [data-vn-log] p:nth-of-type(${s.logSel! + 1}){outline:2px solid var(--gold);outline-offset:-2px}` : ''}` : '',
    s.strip ? '[x-omni-vn] [data-vn-strip]{translate:0 0}[x-omni-vn] [data-vn-act="strip"]{opacity:0}' : '',
    s.sound ? '[x-omni-vn] [data-vn-sound]{translate:0 0}[x-omni-vn] [data-vn-hud] [data-vn-act="voice"]{color:var(--gold);border-color:var(--gold)}' : '',
    // Its word stays written while it slides down: only whether it is up changes when the effect stops.
    s.sfxNote ? `[x-omni-vn] [data-vn-sfx]::after{content:${JSON.stringify(`🔊 ${s.sfxNote.text}`)}}${s.sfxNote.on ? '[x-omni-vn] [data-vn-sfx]{opacity:1;translate:0 0}' : ''}` : '',
    s.msgs ? '[x-omni-vn] [data-vn-msgwrap]{translate:0 0}[x-omni-vn] [data-vn-act="msgs"]{opacity:0}[x-omni-vn] [data-vn-msgwrap] [data-vn-act="newest"]{display:inline-flex}' : '',
    s.nvl && s.revealed ? '[x-omni-vn] [data-advance] *{animation:none!important}' : '',
    s.nvl ? nvlCss(s.nvlNames !== false, s.bare ? '' : s.count ?? '', s.selectedName ?? 0, s.nvlOpacity, s.nvlBlur) : '',
    s.nvl && s.cgView === 'fold' ? '[x-omni-vn] [data-vn-cg]{isolation:isolate;z-index:3}[x-omni-vn] [data-vn-act="bigview"],[x-omni-vn] [data-vn-act="zoom"]{opacity:1;z-index:5}' : '',
    s.nvl && s.cg && s.cgView !== 'fold' ? '[x-omni-vn] [data-vn-box]{background:transparent}[x-omni-vn] [data-nvl-page]{visibility:hidden;pointer-events:none}' : '',
    s.showCast === false ? '[x-omni-vn] [data-vn-cast]{display:none}[x-omni-vn] [data-vn-slash]{display:block}' : '',
    !s.nvl && s.count ? `[x-omni-vn] [data-vn-box]::after{content:"${s.count.replace(/["\\]/g, '')}"}` : '',
    breathing(s),
    s.busy ? '[x-omni-vn] [data-vn-busy]{display:block}' : '',
    s.voiceWait ? '[x-omni-vn] [data-vn-voicewait]{display:block}' : '',
    // A least height, not a height: a line that needs more than reckoned still grows the box itself.
    !s.nvl && s.boxHeight ? `[x-omni-vn] [data-vn-box]{min-height:${Math.round(s.boxHeight)}px}` : '',
    s.msgs && s.msgsLoading ? `[x-omni-vn] [data-vn-msg][data-more="${s.msgsLoading}"]::after{content:"";display:inline-block;width:10px;height:10px;margin-left:7px;vertical-align:-1px;border-radius:50%;border:2px solid rgba(227,194,122,.3);border-top-color:var(--gold);animation:vn-spin .8s linear infinite}` : '',
    !s.nvl && s.textScale && s.textScale !== 1 ? `[x-omni-vn] [data-vn-text]{font-size:${(16.5 * s.textScale).toFixed(1)}px}[x-omni-vn] [data-vn-name]{font-size:${(15 * s.textScale).toFixed(1)}px}` : '',
    // Sharp, the scale that hides a blur's soft edge is dropped too: the picture shows whole.
    typeof s.bgBlur === 'number' && s.bgBlur !== 3 ? `[x-omni-vn] div[x-vn-bg] img{filter:${s.bgBlur > 0 ? `blur(${s.bgBlur}px) ` : ''}brightness(.7) saturate(1.05);transform:scale(${s.bgBlur > 0 ? 1.06 : 1})}` : '',
    s.bgNote ? `[x-omni-vn] [data-vn-clock]::after{content:${JSON.stringify(s.bgNote)}}[x-omni-vn] [data-vn-clock]:empty::before{content:"";flex:none;width:6px;height:6px;border-radius:50%;background:#8a8496}` : '',
    `[x-omni-vn] [data-vn-act="auto"]{color:${s.auto ? 'var(--gold)' : '#efe9da'}${s.auto ? ';text-shadow:0 0 8px var(--gold)' : ''}}[x-omni-vn] [data-vn-act="voice"]{opacity:${s.voice ? 1 : .4}}[x-omni-vn] [data-vn-act="narr"]{opacity:${s.narrVoice === false ? .4 : 1}}[x-omni-vn] [data-vn-act="sfx"]{opacity:${s.sfx === false ? .4 : 1}}`,
    s.bgm ? '[x-omni-vn] [data-vn-menu] [data-vn-act="bgm"]{color:var(--gold)}' : '',
    // A narrow phone's row has no room for the × (the list it opens says what the figure is).
    s.rate !== undefined ? `[x-omni-vn] [data-vn-act="rate"]::after{content:"${Number(s.rate)}×"}@media (max-width:380px){[x-omni-vn] [data-vn-act="rate"]::after{content:"${Number(s.rate)}"}}` : '',
    // 전체화면: only the stage (its people and picture) and the bottom row's arrows, with 전체화면 lit to come back.
    // Hidden, not removed: everything keeps its place, and a tap anywhere still steps the story on (the viewer reads it).
    s.bare ? '[x-omni-vn] > :not([data-vn-bg],[data-vn-cast],[data-vn-cg],[data-vn-menu]){visibility:hidden!important;pointer-events:none!important}'
      + '[x-omni-vn] [data-vn-menu] > :not([data-vn-act="first"],[data-vn-act="prev"],[data-vn-act="next"],[data-vn-act="last"],[data-vn-act="hidebox"]){visibility:hidden}'
      + '[x-omni-vn] [data-vn-menu] [data-vn-act="hidebox"]{color:var(--gold)}' : '',
    s.rates ? '[x-omni-vn] [data-vn-rates]{display:flex}[x-omni-vn] [data-vn-menu] [data-vn-act="rate"]{color:var(--gold)}' : '',
    s.tags ? '[x-omni-vn] [data-vn-tagbar]{translate:0 0}[x-omni-vn] [data-vn-act="tags"]{opacity:0}' : '',
    s.tags && s.counts ? `[x-omni-vn] [data-vn-counts]{display:flex}[x-omni-vn] [data-vn-tagbar] [data-vn-act="mcounts"]{background:rgba(227,194,122,.28)}[x-omni-vn] [data-vn-range]::after{content:${JSON.stringify(s.counts)}}[x-omni-vn] [data-vn-cnum="min"]::after{content:${JSON.stringify(s.counts.split('~')[0] ?? '')}}[x-omni-vn] [data-vn-cnum="max"]::after{content:${JSON.stringify(s.counts.split('~')[1] ?? s.counts)}}` : '',
    s.back ? `[x-omni-vn] [data-vn-act="back"]{display:inline-flex;left:${s.back.x}%;top:${s.back.y}%}` : '',
    s.pink ? `[x-omni-vn] [data-vn-act="pink"]{display:inline-flex}${s.pinkBusy ? '[x-omni-vn] [data-vn-act="pink"]{opacity:.7}[x-omni-vn] [data-vn-act="pink"]::before{border-color:rgba(236,72,153,.3);border-top-color:#ec4899;background:transparent;animation:vn-spin .8s linear infinite}' : ''}` : '',
  ].filter(Boolean).join('\n');
}

export const nextLinesHtml = (page: NvlPage) => previewHtml(page.future, esc);

/** The cue follows the actual reveal, including NVL lettering. AUTO keeps its own reading time. */
export function boxHtml(input: { speaker: string; text: string; narration: boolean; end?: boolean; pace?: number; costume?: string; page?: NvlPage; advance?: boolean }): { html: string; revealMs: number; readMs: number } {
  const chars = [...input.text], pace = Math.max(0, input.pace ?? 1);
  // A line nobody is named for keeps its quotes: only the name plate is empty.
  const shown = input.narration ? chars : ['“', ...chars, '”'];
  const advance = input.advance === true && !!input.page?.motion;
  // Continuous NVL always arrives in one beat, even for a long sentence.
  const revealMs = !advance || !pace ? Math.round(FADE_MS * pace)
    : input.page?.centered ? Math.round(300 + 120 * pace)
    : Math.round(300 + Math.min(1200, Math.max(160, shown.length * 18 * pace)));
  const readMs = Math.round(Math.min(shown.length * 20, 1800) * pace);
  const name = input.narration || !input.speaker ? '' : esc(input.speaker) + (input.costume ? `<span data-vn-costume> · ${esc(input.costume)}</span>` : '');
  const tail = input.end ? `<div data-vn-end style="animation-delay:${revealMs}ms">메시지를 입력해 주세요 ▼</div>` : `<div data-vn-next style="animation-delay:${revealMs}ms"></div>`;
  const body = input.page ? pageHtml(input.page, revealMs, esc, accentOf, advance) : `<div data-vn-name style="--c:${accentOf(input.speaker || '?')}">${name}</div><div data-vn-text${input.narration ? ' data-narr' : ''} style="animation-duration:${revealMs}ms">${esc(shown.join(''))}</div>`;
  return {
    html: `${body}${tail}<div data-vn-voicewait></div><div data-vn-sfx></div>`,
    revealMs, readMs,
  };
}
