/**
 * The 2.0 settings sheet, as drawn in docs/ui-2.0-shell.html. It lives in a shadow tree, so nothing here meets the
 * 1.x sheet and nothing there reaches in. Every colour is a token; light and dark differ only in tokens.
 */
export const ui2Css = String.raw`
/* Every colour is a token. Dark is the base; light only swaps the tokens. */
:host {
  color-scheme: dark;
  --bg: #100f0d; --panel: #1b1916; --panel-2: #27241e; --line: #37322a;
  --text: #f4f0e7; --mute: #a59d8d;
  --accent: #e8b84f; --accent-ink: #201704; --accent-text: #f0c868;
  --accent-soft: color-mix(in srgb, var(--accent) 15%, transparent);
  --ok: #4fc58d; --warn: #ff8f57; --bad: #f4728a;
  --off: #454036; --shade: rgba(5, 4, 3, .62); --hero: linear-gradient(140deg, color-mix(in srgb, var(--accent) 30%, var(--panel)), var(--panel) 62%);
  --ghost: rgba(255, 255, 255, .02); --fig: #4d463a; --pic-1: #5c4620; --pic-2: #25201a;
  --pop: 0 20px 60px rgba(0, 0, 0, .5);
  --r-card: 18px; --r-ctl: 12px;
  --f-s: 12px; --f-m: 14px; --f-l: 16px; --f-xl: 22px;
  --ease: cubic-bezier(.2, .8, .2, 1);
}
:host([data-mode="light"]) {
  color-scheme: light;
  --bg: #f6f2ea; --panel: #fffdf8; --panel-2: #eee8db; --line: #e1d9c8;
  --text: #221d14; --mute: #756c5c;
  --accent: #b47a0d; --accent-ink: #fff; --accent-text: #8c5e06;
  --ok: #1f9d63; --warn: #d5561c; --bad: #cf3f5c;
  --off: #cdc5b4; --shade: rgba(40, 32, 18, .38);
  --ghost: rgba(0, 0, 0, .025); --fig: #cfc6b3; --pic-1: #ecd9aa; --pic-2: #cdc1a3;
  --pop: 0 20px 60px rgba(60, 45, 15, .22);
}
* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
:host { position: fixed; inset: 0; z-index: 30; display: block; background: var(--bg); color: var(--text); font: var(--f-m)/1.45 system-ui, "Noto Sans KR", "Apple SD Gothic Neo", sans-serif; }
button, input, select, textarea { font: inherit; color: inherit; }
button { cursor: pointer; border: 0; background: none; padding: 0; }
.ic { flex: none; display: block; }

/* frame */
.app { display: grid; grid-template-columns: 1fr; height: 100%; }
.rail { display: none; }
main { overflow: auto; overscroll-behavior: contain; scroll-behavior: smooth; }
.top { position: sticky; top: 0; z-index: 5; display: flex; align-items: center; gap: 8px; padding: 10px 16px; background: color-mix(in srgb, var(--bg) 88%, transparent); backdrop-filter: blur(10px); }
.top h1 { margin: 0; font-size: var(--f-l); flex: none; display: flex; align-items: center; gap: 6px; }
.round { width: 36px; height: 36px; flex: none; border-radius: 50%; display: grid; place-items: center; background: var(--panel); font-weight: 700; }
.round[aria-pressed="true"] { background: var(--accent); color: var(--accent-ink); }
.find { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; height: 38px; padding: 0 12px; border-radius: 999px; background: var(--panel); color: var(--mute); }
.find input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: var(--text); }
.wrap { max-width: 720px; margin: 0 auto; padding: 4px 16px 96px; }
@media (min-width: 900px) {
  .app { grid-template-columns: 232px 1fr; }
  .rail { display: flex; flex-direction: column; gap: 2px; padding: 16px 10px; border-right: 1px solid var(--line); overflow: auto; }
  .top .back { display: none !important; }
}
.brand { display: flex; align-items: center; gap: 8px; padding: 4px 10px 14px; font-weight: 700; font-size: var(--f-l); }
.rail small { padding: 14px 10px 4px; color: var(--mute); font-size: var(--f-s); }
.rail button { display: flex; align-items: center; gap: 10px; height: 38px; padding: 0 10px; border-radius: var(--r-ctl); color: var(--mute); text-align: left; }
.rail button[aria-current="page"] { background: var(--accent-soft); color: var(--text); }
.rail .grow { flex: 1; }

/* home */
.status { display: grid; gap: 12px; padding: 16px; border-radius: var(--r-card); background: var(--hero); }
.status .line { display: flex; align-items: center; gap: 10px; }
.status b { font-size: var(--f-xl); flex: 1; }
.chips { display: flex; gap: 8px; flex-wrap: wrap; }
.chips.mid { justify-content: center; }
.chip { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border-radius: 999px; background: var(--panel-2); font-size: var(--f-s); color: var(--text); white-space: nowrap; }
.chip::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: var(--ok); }
.chip.warn::before { background: var(--warn); }
.chip.off::before { background: var(--mute); }
.chip.plain::before { display: none; }
.chip[aria-pressed="true"] { background: var(--accent); color: var(--accent-ink); }
h2 { margin: 22px 4px 8px; font-size: var(--f-s); font-weight: 600; color: var(--mute); }
.tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.tile { position: relative; display: grid; gap: 4px; align-content: start; min-height: 100px; min-width: 0; padding: 12px; border-radius: var(--r-card); background: var(--panel); text-align: left; transition: transform .15s var(--ease), background .15s; }
.tile:active { transform: scale(.97); }
.tile:hover { background: var(--panel-2); }
.tile .ic { color: var(--accent-text); margin-bottom: 6px; }
.tile b { font-size: 15px; white-space: nowrap; }
.tile span { font-size: var(--f-s); color: var(--mute); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* the lists an area uses sit at its top, as the same tile made small */
.links { margin: 8px 0 0; }
.links .tile { min-height: 0; display: flex; align-items: center; gap: 8px; padding: 10px 12px; }
.links .tile .ic { margin: 0; }
.links .tile span { display: none; }
.jump { position: sticky; top: 58px; z-index: 4; display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; margin: 8px -16px 0; padding: 8px 16px; background: color-mix(in srgb, var(--bg) 90%, transparent); backdrop-filter: blur(10px); }
.jump::-webkit-scrollbar { display: none; }
.swatch { display: inline-block; width: 28px; height: 28px; flex: none; border-radius: 50%; background: var(--c); border: 3px solid var(--panel); outline: 2px solid transparent; }
.swatch[aria-pressed="true"] { outline-color: var(--text); }
.round.sm { width: 30px; height: 30px; }
.tip { display: flex; width: 100%; align-items: center; justify-content: space-between; margin: 6px 0 2px; padding: 10px 14px; border-radius: var(--r-ctl); background: var(--accent-soft); color: var(--accent-text); font-size: var(--f-s); }

/* one row component */
.card { border-radius: var(--r-card); background: var(--panel); overflow: hidden; }
.row { display: flex; align-items: center; gap: 12px; min-height: 54px; padding: 8px 14px; border-top: 1px solid var(--line); }
.card > .row:first-child, .kids > .row:first-child { border-top: 0; }
.row.col { flex-direction: column; align-items: stretch; gap: 8px; padding: 12px 14px; }
.row.col .ctl { flex-wrap: wrap; }
.row.col .seg { width: 100%; }
.row.tap { cursor: pointer; }
.row.tap:hover { background: var(--panel-2); }
.name { flex: 1; min-width: 0; }
.name[data-say] { cursor: help; }
.name em { font-style: normal; font-size: var(--f-s); color: var(--mute); margin-left: 6px; }
.name.blank { display: none; }
.show-old .name.blank { display: block; }
/* the explanation: one sentence, shown when the name is tapped or when ? is on */
.say { display: none; font-size: var(--f-s); color: var(--mute); margin-top: 2px; }
.say.on, .show-say .say { display: block; }
.say.on { color: var(--accent-text); }
.old { display: none; font-size: var(--f-s); color: var(--warn); }
.show-old .old { display: block; }
.ctl { flex: none; display: flex; align-items: center; gap: 8px; color: var(--mute); }
.kids { margin: 0 0 0 14px; border-left: 2px solid var(--accent-soft); background: var(--ghost); }
.kids .row { border-top: 1px solid var(--line); }
.fresh { animation: drop .22s var(--ease); }
@keyframes drop { from { opacity: 0; transform: translateY(-6px); } }
.adv { display: flex; width: 100%; align-items: center; justify-content: center; gap: 6px; height: 44px; border-top: 1px solid var(--line); color: var(--mute); font-size: var(--f-s); }
.adv .ic { transition: transform .2s; transform: rotate(90deg); }
.adv[aria-expanded="true"] .ic { transform: rotate(-90deg); }
.advrows { border-top: 1px solid var(--line); }
.flash { animation: flash 1.4s; }
@keyframes flash { 0%, 60% { background: var(--accent-soft); } }
.exp { padding: 0 14px 12px; }

/* controls: the only ones there are */
.sw { width: 46px; height: 28px; border-radius: 999px; background: var(--off); position: relative; flex: none; transition: background .2s; }
.sw::after { content: ""; position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: #fff; transition: transform .2s var(--ease), background .2s; }
.sw[aria-checked="true"] { background: var(--accent); }
.sw[aria-checked="true"]::after { transform: translateX(18px); background: var(--accent-ink); }
.seg { display: flex; padding: 3px; border-radius: var(--r-ctl); background: var(--panel-2); }
.seg button { flex: 1; min-height: 32px; padding: 0 12px; border-radius: 9px; color: var(--mute); white-space: nowrap; }
.seg button[aria-pressed="true"] { background: var(--accent); color: var(--accent-ink); font-weight: 600; }
select, .field { height: 38px; padding: 0 10px; border-radius: var(--r-ctl); border: 1px solid var(--line); background: var(--panel-2); color: var(--text); max-width: 190px; }
.row.col .field, .row.col select { max-width: none; width: 100%; }
textarea.field { height: auto; min-height: 76px; padding: 10px; resize: vertical; }
.step { display: flex; align-items: center; border-radius: var(--r-ctl); background: var(--panel-2); color: var(--text); }
.step button { width: 34px; height: 36px; font-size: 18px; color: var(--mute); }
.step output { min-width: 26px; text-align: center; font-variant-numeric: tabular-nums; }
input[type="range"] { width: 120px; accent-color: var(--accent); }
.btn { height: 38px; padding: 0 14px; border-radius: var(--r-ctl); background: var(--panel-2); color: var(--text); white-space: nowrap; display: inline-flex; align-items: center; gap: 6px; }
.btn.pri { background: var(--accent); color: var(--accent-ink); font-weight: 600; }
.btn.bad { color: var(--bad); }
.btn.sm { height: 32px; padding: 0 10px; font-size: var(--f-s); }
.thumb { width: 44px; height: 44px; border-radius: 10px; background: linear-gradient(135deg, var(--pic-1), var(--pic-2)); flex: none; }

/* library (styles, characters, voices, music, effects, backgrounds, gallery): the same toolbar and tile */
.bar { display: flex; gap: 8px; margin: 8px 0 12px; flex-wrap: wrap; }
.bar .find { flex: 1 1 160px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 10px; }
.item { display: grid; gap: 6px; text-align: left; }
.item .pic { position: relative; aspect-ratio: 3/4; border-radius: 14px; background: linear-gradient(160deg, var(--pic-1), var(--pic-2)); display: grid; place-items: center; font-size: 26px; font-weight: 700; color: var(--mute); overflow: hidden; }
.item .tag { position: absolute; top: 6px; left: 6px; height: 20px; padding: 0 7px; border-radius: 999px; font-size: 11px; line-height: 20px; font-style: normal; font-weight: 700; background: var(--ok); color: #05130c; }
.item .tag.warn { background: var(--warn); }
.item b { font-size: var(--f-m); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.item span { font-size: var(--f-s); color: var(--mute); margin-top: -6px; }
.item.add .pic { background: none; border: 1.5px dashed var(--line); }

/* one sheet for anything you edit */
.shade { position: fixed; inset: 0; z-index: 20; background: var(--shade); opacity: 0; pointer-events: none; transition: opacity .25s; }
.shade.on { opacity: 1; pointer-events: auto; }
.sheet { position: fixed; z-index: 21; left: 0; right: 0; bottom: 0; top: 6dvh; display: flex; flex-direction: column; border-radius: 22px 22px 0 0; background: var(--bg); transform: translateY(102%); transition: transform .32s var(--ease); }
.sheet.on { transform: none; }
@media (min-width: 900px) { .sheet { left: auto; top: 0; width: 460px; border-radius: 0; border-left: 1px solid var(--line); transform: translateX(102%); } }
.sheet header { display: flex; align-items: center; gap: 10px; padding: 14px 16px 10px; }
.sheet header b { flex: 1; font-size: var(--f-l); }
.sheet header em { font-style: normal; font-size: var(--f-s); color: var(--mute); }
.x { width: 34px; height: 34px; flex: none; border-radius: 50%; background: var(--panel); display: grid; place-items: center; }
.tabs { padding: 0 16px 8px; }
.tabs .seg { overflow-x: auto; }
.sheet .body { flex: 1; overflow: auto; padding: 0 16px 24px; }
.sheet footer { display: flex; gap: 8px; padding: 12px 16px calc(12px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line); }
.sheet footer .pri { flex: 1; justify-content: center; }
.sheet footer .acts { flex: 1; margin: 0; }

/* the moving picture inside an explanation */
.demo { position: relative; padding: 12px; border-radius: 14px; background: var(--bg); }
.demo .state { display: flex; align-items: center; gap: 8px; font-size: var(--f-s); color: var(--mute); margin-bottom: 10px; }
.demo .state .sw { scale: .8; }
.demo .tags { display: flex; flex-wrap: wrap; gap: 6px; }
.demo .t { height: 26px; padding: 0 9px; border-radius: 8px; background: var(--panel-2); font: 12px/26px ui-monospace, Consolas, monospace; transition: opacity .35s, max-width .35s, padding .35s, background .35s; max-width: 240px; overflow: hidden; white-space: nowrap; }
.demo .t.on-only, .demo.on .t.off-only { max-width: 0; padding: 0; opacity: 0; }
.demo.on .t.on-only { max-width: 240px; padding: 0 9px; opacity: 1; background: var(--accent-soft); }
.demo .t.off-only { background: color-mix(in srgb, var(--bad) 18%, transparent); }
.demo svg { display: block; margin: 0 auto 8px; }
.demo .msg { display: grid; gap: 6px; }
.demo .ln { height: 8px; border-radius: 4px; background: var(--panel-2); }
.demo .img { height: 0; border-radius: 8px; background: linear-gradient(135deg, var(--pic-1), var(--pic-2)); opacity: 0; transition: height .4s var(--ease), opacity .4s; }
.demo:not(.on) .img.off-only, .demo.on .img.on-only { height: 42px; opacity: 1; }
.demo .cap { margin-top: 10px; font-size: var(--f-s); color: var(--mute); min-height: 18px; }
.demo .cap span { display: none; }
.demo:not(.on) .cap .a, .demo.on .cap .b { display: inline; }

/* chat screen: one window frame and one action bar for every floating thing */
.chat { position: relative; min-height: calc(100dvh - 60px); padding: 12px 16px 240px; }
.bubble { max-width: 560px; margin: 0 auto 12px; padding: 12px 14px; border-radius: 16px; background: var(--panel); }
.bubble .ln { display: block; height: 9px; margin: 7px 0; border-radius: 5px; background: var(--panel-2); }
.shot { position: relative; height: 170px; margin: 10px 0 4px; border-radius: 12px; background: linear-gradient(135deg, var(--pic-1), var(--pic-2)); }
.shot.wait { display: grid; place-items: center; width: 100%; height: 84px; background: none; border: 1.5px dashed var(--line); color: var(--mute); }
.prog { position: sticky; top: 60px; z-index: 4; display: flex; width: max-content; margin: 0 auto 10px; background: var(--panel); box-shadow: var(--pop); }
.over { position: absolute; top: 8px; right: 8px; display: flex; gap: 4px; }
.big .over { flex-wrap: wrap; justify-content: flex-end; left: 8px; }
.over .btn, .cnt { height: 28px; padding: 0 8px; font-size: 11px; background: color-mix(in srgb, var(--bg) 78%, transparent); backdrop-filter: blur(6px); }
.cnt { position: absolute; left: 8px; bottom: 8px; display: inline-flex; align-items: center; border-radius: 999px; }
.acts { display: flex; gap: 6px; margin-top: 10px; }
.acts .btn { flex: 1; min-width: 0; padding: 0 8px; justify-content: center; }
.acts .btn:last-child { flex: none; }
.acts.two { display: grid; grid-template-columns: 1fr 1fr; margin: 0; }
.acts.two .btn:last-child { flex: 1; }
.dock { position: fixed; z-index: 8; right: 12px; bottom: 16px; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
.fab { width: 52px; height: 52px; border-radius: 18px; background: var(--panel); border: 1px solid var(--line); display: grid; place-items: center; box-shadow: var(--pop); }
.winbar, .winfold { display: flex; align-items: center; gap: 6px; padding: 6px 8px; border-radius: 16px; background: var(--panel); border: 1px solid var(--line); box-shadow: var(--pop); }
.winfold { flex-direction: column; align-items: stretch; }
.fv { width: 210px; border-radius: 18px; overflow: hidden; background: var(--panel); border: 1px solid var(--line); box-shadow: var(--pop); transition: opacity .6s; }
.fv.fresh { animation: winin .26s var(--ease); transform-origin: bottom right; }
.fv.idle { opacity: .4; }
@keyframes winin { from { opacity: 0; scale: .9; } }
.fvpic { position: relative; aspect-ratio: 3/4; background: linear-gradient(135deg, var(--pic-1), var(--pic-2)); cursor: grab; touch-action: none; }
.fvpic > * { opacity: 0; pointer-events: none; transition: opacity .25s; }
.fv.show .fvpic > * { opacity: 1; pointer-events: auto; }
.fvpic .over { top: auto; right: 0; left: 0; bottom: 44px; justify-content: center; }
.fvnav { position: absolute; left: 0; right: 0; bottom: 8px; display: flex; align-items: center; justify-content: center; gap: 4px; }
.fvnav .btn, .x.fvmin, .x.fvmore { height: 28px; padding: 0 8px; background: color-mix(in srgb, var(--bg) 78%, transparent); backdrop-filter: blur(6px); }
.x.fvmin, .x.fvmore { position: absolute; top: 6px; width: 30px; height: 30px; padding: 0; }
.x.fvmin { right: 6px; } .x.fvmore { right: 42px; }
.grip { position: absolute; top: 0; left: 0; width: 26px; height: 26px; cursor: nwse-resize; touch-action: none; background: linear-gradient(135deg, var(--text) 0 3px, transparent 3px 6px, var(--text) 6px 8px, transparent 8px); }
.mini { display: flex; align-items: center; gap: 6px; padding: 6px; }
.minitext { flex: 1; min-width: 0; text-align: left; font-size: var(--f-s); color: var(--mute); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.minitext b { color: var(--text); }
h2:first-child { margin-top: 12px; }
.big { position: relative; height: 190px; border-radius: 14px; background: linear-gradient(135deg, var(--pic-1), var(--pic-2)); margin-bottom: 8px; }
.strip { display: flex; gap: 6px; overflow-x: auto; margin-bottom: 8px; }
.strip i { flex: none; width: 46px; height: 58px; border-radius: 8px; background: linear-gradient(135deg, var(--pic-1), var(--pic-2)); }
.strip i.on { outline: 2px solid var(--accent); outline-offset: -2px; }
.now { display: grid; gap: 10px; padding: 12px 14px; border-radius: var(--r-card); background: var(--panel); }
.now span { color: var(--mute); }
.seek { height: 5px; border-radius: 3px; background: var(--panel-2); overflow: hidden; }
.seek i { display: block; height: 100%; background: var(--accent); }
.time { display: flex; justify-content: space-between; margin-top: -6px; font-size: 11px; color: var(--mute); font-variant-numeric: tabular-nums; }
.lines { margin-top: 8px; }
.hint { margin: 8px 4px 0; font-size: var(--f-s); color: var(--mute); }
.hit { display: block; width: 100%; text-align: left; padding: 12px 14px; border-top: 1px solid var(--line); }
.hit:first-child { border-top: 0; }
.hit em { display: block; font-style: normal; font-size: var(--f-s); color: var(--mute); }
.hit.cur { background: var(--accent-soft); }

/* 옴니 뷰어 is a stage: its scene stays dark in both modes, its buttons are the same buttons */
.reader { position: fixed; inset: 0; z-index: 15; display: flex; flex-direction: column; color: #f4f0e7; background: linear-gradient(180deg, #3a2c12, #0d0b08); }
.reader.fresh { animation: winin .26s var(--ease); }
.reader header { display: flex; align-items: center; gap: 8px; padding: 12px 14px; }
.reader header b { flex: 1; font-size: var(--f-l); }
.reader .btn, .reader .x { background: rgba(255, 255, 255, .13); color: #f4f0e7; }
.reader .btn.pri { background: var(--accent); color: var(--accent-ink); }
.stage { flex: 1; display: grid; place-items: end center; overflow: hidden; }
.sprite { width: 160px; height: 62%; border-radius: 90px 90px 0 0; background: linear-gradient(180deg, #9a8250, #3a3020); opacity: .85; animation: breathe 3.2s ease-in-out infinite; transform-origin: bottom; }
@keyframes breathe { 50% { transform: scaleY(1.012); } }
.linebox { margin: 0 12px; padding: 14px 16px; border-radius: var(--r-card); background: rgba(13, 11, 8, .9); border: 1px solid rgba(255, 255, 255, .14); cursor: pointer; }
.linebox b { color: color-mix(in srgb, var(--accent) 70%, #fff); }
.linebox p { margin: 6px 0 0; font-size: var(--f-l); min-height: 48px; }
.linebox em { float: right; font-style: normal; font-size: var(--f-s); opacity: .6; }
.reader footer { display: flex; gap: 8px; align-items: center; padding: 12px 14px calc(12px + env(safe-area-inset-bottom)); }
.reader footer .grow { flex: 1; }

.toast { position: fixed; z-index: 40; left: 50%; bottom: 24px; translate: -50% 0; padding: 10px 16px; border-radius: 999px; background: var(--text); color: var(--bg); font-size: var(--f-s); opacity: 0; transition: opacity .2s; pointer-events: none; white-space: nowrap; }
.toast.on { opacity: 1; }
.empty { padding: 40px 16px; text-align: center; color: var(--mute); }
.pickrow { display: flex; gap: 8px; width: 100%; }
.pickrow select { flex: 1; width: auto; max-width: none; min-width: 0; }
/* home: four across, a tile is an icon and a name */
.tiles { grid-template-columns: repeat(4, 1fr); gap: 8px; }
.tile { min-height: 84px; padding: 12px 4px 10px; gap: 6px; justify-items: center; align-content: center; text-align: center; }
.tile .ic { margin: 0; }
.tile b { font-size: 12.5px; line-height: 1.25; white-space: normal; word-break: keep-all; }
.tile span { display: none; }
@media (min-width: 560px) { .tile b { font-size: 14px; } .tile span { display: block; } }
.links { grid-template-columns: repeat(3, 1fr); }
.links .tile { justify-content: flex-start; text-align: left; padding: 10px 12px; min-height: 0; }
.links .tile b { white-space: nowrap; font-size: 13px; }
/* a list screen is the list: its tool row stays in place while the tiles scroll */
#page .bar { position: sticky; top: 58px; z-index: 4; margin: 0 -16px 12px; padding: 8px 16px; background: color-mix(in srgb, var(--bg) 90%, transparent); backdrop-filter: blur(10px); }
.sheet .bar { position: sticky; top: 0; z-index: 2; padding: 8px 0; margin: 0 0 4px; background: var(--bg); }
/* the floating viewer's cards */
.fv { width: 230px; }
.mini .round[aria-pressed="true"] { background: var(--accent); color: var(--accent-ink); }
.fvcard { display: grid; gap: 10px; padding: 10px; border-top: 1px solid var(--line); max-height: 44dvh; overflow: auto; font-size: var(--f-s); }
.q { display: grid; gap: 4px; }
.q > span { color: var(--mute); }
.q .ctl { justify-content: space-between; color: var(--text); }
.q select { width: 100%; max-width: none; }
.q input[type="range"] { flex: 1; width: auto; min-width: 0; }
.q .seg { width: 100%; }
/* with a card open the picture gives way, so the chat stays in view */
.fv.has-card .fvpic { aspect-ratio: 16 / 8; }
.fv.has-card .fvpic .over { bottom: 40px; }
.fvcard .chips { flex-wrap: nowrap; gap: 4px; }
.fvcard .btn.sm { padding: 0 8px; }
.bar { flex-wrap: nowrap; }
.bar .find { flex: 1 1 60px; }
.bar .seg button { padding: 0 8px; }
/* the deck: button rows at the bottom, cards above */
.fv { width: 252px; position: relative; }
.fv > .grip { z-index: 2; opacity: .5; }
.mini { border-top: 1px solid var(--line); cursor: grab; touch-action: none; }
.fv > .mini:first-of-type { border-top: 0; }
.vrow { display: flex; border-top: 1px solid var(--line); }
.vbtn { flex: 1; min-width: 0; display: grid; justify-items: center; gap: 2px; padding: 7px 0 6px; color: var(--mute); font-size: 10.5px; white-space: nowrap; }
.vbtn:hover { background: var(--panel-2); }
.vbtn[aria-pressed="true"] { color: var(--accent-text); background: var(--accent-soft); }
.fvcard { border-top: 0; border-bottom: 0; }
.fvpic + .fvcard { border-top: 1px solid var(--line); }
.cast { grid-template-columns: repeat(3, 1fr); gap: 8px; }
.cast .item b { font-size: var(--f-s); }
.cast .item span:last-child { font-size: 10.5px; }
/* a confirmation is a small sheet, the same one everywhere */
.sheet.small { top: auto; max-height: 60dvh; }
@media (min-width: 900px) { .sheet.small { top: 0; max-height: none; } }
.sheet footer .btn { flex: 1; justify-content: center; }
.fv { width: 264px; }
.vbtn { font-size: 10px; letter-spacing: -.2px; }
/* home: twelve tiles, three across */
.tiles.home { grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 16px; }
.tiles.home .tile { min-height: 98px; }
.tiles.home .tile b { font-size: 14px; white-space: nowrap; }
.tiles.home .tile span { display: block; font-size: 11px; }
/* 크게 보기 */
.zoom .stage { touch-action: none; padding-top: env(safe-area-inset-top); }
.swipehint { text-align: center; margin: 6px 0; color: #cfc6b3; }
.reader .vrow { border-top-color: rgba(255, 255, 255, .12); padding-bottom: env(safe-area-inset-bottom); }
.reader .vbtn { color: #e9e2d2; font-size: 11px; padding: 10px 0; }
/* the reply's lines, all of them, inside the voice card */
.fvlines { margin: 0; background: var(--bg); }
.fvlines .hit { padding: 9px 10px; font-size: var(--f-s); }
.fvlines .hit.cur { border-left: 3px solid var(--accent); }
/* with the picture folded, the open card gets its room */
.fv:not(:has(.fvpic)) .fvcard { max-height: 62dvh; }
.quota { display: grid; grid-template-columns: 1fr auto; gap: 6px 10px; align-items: center; width: 100%; padding: 10px 12px; border-radius: var(--r-ctl); background: color-mix(in srgb, var(--bg) 55%, transparent); text-align: left; }
.quota span { font-size: var(--f-s); color: var(--mute); }
.quota b { font-size: var(--f-l); color: var(--accent-text); }
.quota .seek { grid-column: 1 / -1; height: 7px; }
.quota em { grid-column: 1 / -1; font-style: normal; font-size: 11px; color: var(--mute); }
/* a library's selection and its actions */
.item.on .pic { outline: 3px solid var(--accent); outline-offset: -3px; }
.item .check { position: absolute; top: 6px; right: 6px; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font-style: normal; font-size: 12px; background: var(--bg); border: 2px solid var(--text); color: var(--accent-ink); }
.item.on .check { background: var(--accent); border-color: var(--accent); }
.libbar { position: sticky; bottom: 12px; z-index: 4; display: flex; align-items: center; gap: 6px; margin-top: 14px; padding: 8px; border-radius: 16px; background: var(--panel); border: 1px solid var(--line); box-shadow: var(--pop); overflow-x: auto; scrollbar-width: none; }
.libbar b { flex: 1; min-width: 56px; padding: 0 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--f-s); }
.libbar .btn { flex: none; }
.sheet .libbar { bottom: 0; }
/* the selected name on its own line, every action visible under it */
.libbar { flex-wrap: wrap; overflow: visible; }
.libbar b { flex: 1 0 100%; padding: 2px 6px 0; }
.libbar .btn { flex: 1 1 auto; justify-content: center; }
/* ⋯ sits on the name line; the actions fill the line under it */
.libbar b { flex: 1 0 calc(100% - 60px); }
.libbar .btn[aria-label] { order: 1; flex: 0 0 auto; height: 28px; }
.libbar .btn:not([aria-label]) { order: 2; }
/* a scope switch takes its own line so the search box keeps its width */
.bar { flex-wrap: wrap; }
.bar .seg { order: 3; flex: 1 0 100%; }

/* a 1.x screen inside the 2.0 frame: the frozen UI's pane, slotted in */
.embedwrap { padding-bottom: 0; }
.embedwrap:empty { display: none; }
.embed { min-height: 0; }
::slotted([slot="embed"]) { display: block !important; position: static !important; grid-area: auto !important; min-height: 60vh; padding: 12px 16px 40px !important; overflow: visible !important; }
#page:has(.embed) { display: flex; flex-direction: column; }
`;
