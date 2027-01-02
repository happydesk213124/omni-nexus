// @ts-nocheck
/* Generated from docs/ui-2.0-shell.html by tools/extract-shell-ui.mjs. The shell is the source: edit it, not this file. */
export const shellCss = "\n/* Every colour is a token. Dark is the base; light only swaps the tokens. */\n:host {\n  color-scheme: dark;\n  --bg: #100f0d; --panel: #1b1916; --panel-2: #27241e; --line: #37322a;\n  --text: #f4f0e7; --mute: #a59d8d;\n  --accent: #e8b84f; --accent-ink: #201704; --accent-text: #f0c868;\n  --accent-soft: color-mix(in srgb, var(--accent) 15%, transparent);\n  --ok: #4fc58d; --warn: #ff8f57; --bad: #f4728a;\n  --off: #454036; --shade: rgba(5, 4, 3, .62); --hero: linear-gradient(140deg, color-mix(in srgb, var(--accent) 30%, var(--panel)), var(--panel) 62%);\n  --ghost: rgba(255, 255, 255, .02); --fig: #4d463a;\n  /* a tile with no picture yet: the reader's tint, dimmed into the panel (it follows 관리 › 화면 › 색) */\n  --pic-1: color-mix(in srgb, var(--accent) 30%, var(--panel)); --pic-2: color-mix(in srgb, var(--accent) 6%, var(--panel));\n  --pop: 0 20px 60px rgba(0, 0, 0, .5);\n  --r-card: 18px; --r-ctl: 12px;\n  --f-s: 12px; --f-m: 14px; --f-l: 16px; --f-xl: 22px;\n  --ease: cubic-bezier(.2, .8, .2, 1);\n}\n:host([data-mode=\"light\"]) {\n  color-scheme: light;\n  --bg: #f6f2ea; --panel: #fffdf8; --panel-2: #eee8db; --line: #e1d9c8;\n  --text: #221d14; --mute: #756c5c;\n  --accent: #b47a0d; --accent-ink: #fff; --accent-text: #8c5e06;\n  --ok: #1f9d63; --warn: #d5561c; --bad: #cf3f5c;\n  --off: #cdc5b4; --shade: rgba(40, 32, 18, .38);\n  --ghost: rgba(0, 0, 0, .025); --fig: #cfc6b3;\n  --pic-1: color-mix(in srgb, var(--accent) 30%, var(--panel)); --pic-2: color-mix(in srgb, var(--accent) 12%, var(--panel-2));\n  --pop: 0 20px 60px rgba(60, 45, 15, .22);\n}\n* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }\n:host { position: fixed; inset: 0; z-index: 30; display: block; background: var(--bg); color: var(--text); font: var(--f-m)/1.45 system-ui, \"Noto Sans KR\", \"Apple SD Gothic Neo\", sans-serif; }\nbutton, input, select, textarea { font: inherit; color: inherit; }\nbutton { cursor: pointer; border: 0; background: none; padding: 0; }\n.ic { flex: none; display: block; }\n\n/* frame */\n.app { display: grid; grid-template-columns: 1fr; height: 100%; }\n.rail { display: none; }\n/* the scrollbar's place is kept whether a page is long or short: a long list (음악) and a short one (목소리) start in the\n   same place, rather than a page jumping by the bar's width as one goes between them */\nmain { overflow: auto; overscroll-behavior: contain; scroll-behavior: smooth; scrollbar-gutter: stable; }\n.top { position: sticky; top: 0; z-index: 5; display: flex; align-items: center; gap: 8px; padding: 10px 16px; background: color-mix(in srgb, var(--bg) 88%, transparent); backdrop-filter: blur(10px); }\n/* the place's name has one width, whatever its length: the search box beside it never moves from place to place */\n.top h1 { margin: 0; font-size: var(--f-l); flex: none; width: 6.5em; line-height: 36px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.top h1 .ic { vertical-align: middle; }\n@media (max-width: 559px) { .top h1 { width: 5em; font-size: var(--f-m); } }\n.round { width: 36px; height: 36px; flex: none; border-radius: 50%; display: grid; place-items: center; background: var(--panel); font-weight: 700; }\n.round[aria-pressed=\"true\"] { background: var(--accent); color: var(--accent-ink); }\n.find { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; height: 38px; padding: 0 12px; border-radius: 999px; background: var(--panel); color: var(--mute); }\n.find input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: var(--text); }\n/* every search box's ×, while it has words (the browser's own × of a search field gives way to it) */\n.find .wipe { flex: none; width: 28px; height: 28px; margin-right: -6px; border-radius: 50%; display: grid; place-items: center; font-size: 18px; line-height: 1; color: var(--mute); }\n.find .wipe:hover { color: var(--text); background: var(--ghost); }\n.find:has(input:placeholder-shown) .wipe { display: none; }\n.find input::-webkit-search-cancel-button { -webkit-appearance: none; appearance: none; display: none; }\n/* the page's width on a wide screen is the reader's (관리 › 보기 › PC에서 폭); a phone is as wide as it is */\n.wrap { max-width: var(--wrap-w, 720px); margin: 0 auto; padding: 4px 16px 96px; }\n@media (max-width: 899px) { .row[data-id=\"pcWidth\"] { display: none; } }\n@media (min-width: 900px) {\n  .app { grid-template-columns: 232px 1fr; }\n  .rail { display: flex; flex-direction: column; gap: 2px; padding: 16px 10px; border-right: 1px solid var(--line); overflow: auto; }\n  .top .back { display: none !important; }\n}\n.brand { display: flex; align-items: center; gap: 8px; padding: 4px 10px 14px; font-weight: 700; font-size: var(--f-l); }\n.rail small { padding: 14px 10px 4px; color: var(--mute); font-size: var(--f-s); }\n.rail button { display: flex; align-items: center; gap: 10px; height: 38px; padding: 0 10px; border-radius: var(--r-ctl); color: var(--mute); text-align: left; }\n.rail button[aria-current=\"page\"] { background: var(--accent-soft); color: var(--text); }\n.rail .grow { flex: 1; }\n\n/* home */\n.status { display: grid; gap: 12px; padding: 16px; border-radius: var(--r-card); background: var(--hero); }\n.status .line { display: flex; align-items: center; gap: 10px; }\n.status .lite-info { display:inline-flex; align-items:center; gap:4px; min-height:40px; margin:-6px -4px; padding:0 4px; color:var(--accent-text); font-size:var(--f-m); font-weight:600; border-radius:9px; }\n.lite-info:hover, .lite-info:focus-visible { background:var(--accent-soft); }\n@media(max-width:400px) {\n  .status .line { gap:6px; }\n  .status .line .sw { width:40px; height:26px; }\n  .status .line .sw::after { width:20px; height:20px; }\n  .status .line .sw[aria-checked=\"true\"]::after { transform:translateX(14px); }\n}\n@media(max-width:355px) {\n  .status .line { gap:4px; margin-inline:-8px; }\n  .status .line b, .status .line small { white-space:nowrap; }\n  .status .line b { letter-spacing:-.025em; }\n  .status .lite-info { font-size:var(--f-s); }\n}\n.status b { font-size: var(--f-xl); flex: 1; }\n.chips { display: flex; gap: 8px; flex-wrap: wrap; }\n.chips.mid { justify-content: center; }\n/* the home's switches beside 빠른 설정: one row with it, sharing what is left (a phone too); lit while on */\n.status { grid-template-columns: minmax(0, 1fr); }\n/* 빠른 설정, then the switches as one group of equal pills: beside it where there is room, on a line of their own\n   (the card's width, shared evenly) where there is not, so none is cut to a letter or two on a phone */\n.chips.quickrow { flex-wrap: wrap; gap: 6px; align-items: center; min-width: 0; }\n.chips.quickrow .btn { flex: none; }\n.qtogs { display: flex; flex-wrap: wrap; gap: 6px; flex: 1 1 280px; min-width: 0; }\n.qtogs .qtog { flex: 1 1 0; }\n/* six on a phone: two rows of three, each wide enough for its name */\n@media (max-width: 559px) { .qtogs .qtog { flex: 1 1 calc((100% - 12px) / 3); } }\n.qtog { flex: 0 1 auto; min-width: 0; display: inline-flex; align-items: center; justify-content: center; gap: 5px; height: 34px; padding: 0 8px; border-radius: 999px; background: rgba(0, 0, 0, .28); border: 1px solid var(--line); color: var(--mute); font-size: 12.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; transition: background .15s, color .15s; }\n.qtog::before { content: \"\"; flex: none; width: 6px; height: 6px; border-radius: 50%; border: 1.5px solid currentColor; }\n.qtog.on { background: var(--accent-soft); border-color: transparent; color: var(--accent); }\n.qtog.on::before { background: currentColor; }\n.qtog:disabled { opacity: .5; cursor: default; }\n.chip { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border-radius: 999px; background: var(--panel-2); font-size: var(--f-s); color: var(--text); white-space: nowrap; }\n.chip::before { content: \"\"; width: 7px; height: 7px; border-radius: 50%; background: var(--ok); }\n.chip.warn::before { background: var(--warn); }\n.chip.off::before { background: var(--mute); }\n.chip.plain::before { display: none; }\n/* the version on the home, at the right end of the status row: quiet, a dot of the reader's tint at its corner while\n   its notes are unread (every other dot on the home is the tint; a ring of the panel keeps it off the tinted card) */\n/* Risu 권한: 버전 왼쪽 칩. 평소엔 조용하고, 안 된 권한이 있으면 점이 켜진다 */\n.permchip { margin-left: auto; color: var(--mute); cursor: pointer; }\n.permchip.warn { color: var(--text); }\n.permchip + .verchip { margin-left: 0; }\n/* Risu 권한 시트: 권한마다 한 줄 — 이름 · 무엇에 쓰는지, 오른쪽에 됨 / 안 됨 */\n.hit.permrow { display: flex; gap: 12px; align-items: flex-start; cursor: default; }\n.hit.permrow > span { flex: 1; min-width: 0; }\n.hit.permrow > b { flex: none; font-size: var(--f-s); color: var(--ok); white-space: nowrap; }\n.hit.permrow.bad > b { color: var(--bad); }\n.hit.permrow.wait > b, .hit.permrow.none > b { color: var(--mute); font-weight: 400; }\n.verchip { position: relative; margin-left: auto; color: var(--mute); font-variant-numeric: tabular-nums; cursor: pointer; }\n.verchip.fresh { color: var(--text); animation: none; }\n.verchip.fresh::after, .promptchip::after { content: \"\"; position: absolute; top: -2px; right: -2px; width: 9px; height: 9px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 2px var(--panel); }\n.chips.homechips { flex-wrap: nowrap; container: homechips / inline-size; }\n.homechips .chip { gap: 0; }\n.homechips .chip::before { margin-right: 6px; }\n.promptchip { position: relative; margin-left: auto; cursor: pointer; }\n.promptchip[hidden] { display: none; }\n.promptchip:not([hidden]) + .permchip { margin-left: 0; }\n@container homechips (max-width: 425px) {\n  .homechips .chip { padding-inline: 8px; }\n}\n@container homechips (max-width: 390px) {\n  .homechips:has(.promptchip:not([hidden])) .model-prefix { display: none; }\n}\n@container homechips (max-width: 355px) {\n  .homechips .chip { padding-inline: 6px; }\n  .promptchip:not([hidden]) + .permchip .extra { display: none; }\n}\n@container homechips (max-width: 306px) {\n  .homechips .chip { padding-inline: 4px; font-size: 11px; }\n}\n@container homechips (max-width: 275px) {\n  .promptchip .extra, .homechips .permchip .extra { display: none; }\n}\n.chip[aria-pressed=\"true\"] { background: var(--accent); color: var(--accent-ink); }\nh2 { margin: 22px 4px 8px; font-size: var(--f-s); font-weight: 600; color: var(--mute); }\n.tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }\n.tile { position: relative; display: grid; gap: 4px; align-content: start; min-height: 100px; min-width: 0; padding: 12px; border-radius: var(--r-card); background: var(--panel); text-align: left; transition: transform .15s var(--ease), background .15s; }\n.tile:active { transform: scale(.97); }\n.tile:hover { background: var(--panel-2); }\n.tile .ic { color: var(--accent-text); margin-bottom: 6px; }\n.tile b { font-size: 15px; white-space: nowrap; }\n.tile span { font-size: var(--f-s); color: var(--mute); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n/* the lists an area uses sit at its top, as the same tile made small */\n/* the chips under a place's head: places next to it and where its settings are; one row, scrolled sideways if long */\n.linkrow { display: flex; gap: 6px; margin: 2px 0 12px; padding: 2px 0; overflow-x: auto; scrollbar-width: none; }\n.linkrow::-webkit-scrollbar { display: none; }\n.linkchip { flex: none; height: 34px; padding: 0 12px 0 10px; gap: 6px; font-weight: 600; background: var(--panel); border: 1px solid var(--line); }\n.linkchip svg { color: var(--accent); }\n.linkchip.set { background: var(--accent-soft); border-color: transparent; color: var(--accent); }\n.links { margin: 8px 0 0; }\n.links .tile { min-height: 0; display: flex; align-items: center; gap: 8px; padding: 10px 12px; }\n.links .tile .ic { margin: 0; }\n.links .tile span { display: none; }\n.jump { position: sticky; top: 58px; z-index: 4; display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; margin: 8px -16px 0; padding: 8px 16px; background: color-mix(in srgb, var(--bg) 90%, transparent); backdrop-filter: blur(10px); }\n.jump::-webkit-scrollbar { display: none; }\n.swatch { display: inline-block; width: 28px; height: 28px; flex: none; border-radius: 50%; background: var(--c); border: 3px solid var(--panel); outline: 2px solid transparent; }\n.swatch[aria-pressed=\"true\"] { outline-color: var(--text); }\n.round.sm { width: 30px; height: 30px; }\n.tip { display: flex; width: 100%; align-items: center; justify-content: space-between; margin: 6px 0 2px; padding: 10px 14px; border-radius: var(--r-ctl); background: var(--accent-soft); color: var(--accent-text); font-size: var(--f-s); }\n\n/* one row component */\n.card { border-radius: var(--r-card); background: var(--panel); overflow: hidden; }\n.row { display: flex; align-items: center; gap: 12px; min-height: 54px; padding: 8px 14px; border-top: 1px solid var(--line); }\n.card > .row:first-child, .kids > .row:first-child { border-top: 0; }\n/* a box row's own buttons on its title line, at the right (어떤 목소리 · 일본어로 / 영어로) */\n.row.col:has(> .headacts) { position: relative; }\n.row.col > .headacts { position: absolute; top: 8px; right: 14px; display: flex; gap: 6px; }\n.row.col:has(> .headacts) > .name { padding-right: 150px; min-height: 30px; }\n.row.swunder { flex-wrap: wrap; row-gap: 4px; padding: 10px 14px; }\n.row.swunder > .name { flex: 1; min-width: 0; }\n.row.swunder > .under { flex-basis: 100%; }\n.row.col { flex-direction: column; align-items: stretch; gap: 8px; padding: 12px 14px; }\n.row.col .ctl { flex-wrap: wrap; }\n/* a `fill` row: its buttons share the whole width, one line */\n.row.fill .ctl { width: 100%; flex-wrap: nowrap; }\n.row.fill .ctl .btn { flex: 1 1 0; min-width: 0; justify-content: center; text-align: center; }\n.row.col .seg { width: 100%; }\n.row.store-place { gap: 8px; container-type: inline-size; }\n.store-place > .name { word-break: keep-all; overflow-wrap: anywhere; }\n.store-place .seg { width: 15em; }\n.store-place .seg button { flex: auto; padding-inline: 12px; }\n@container (max-width: 420px) {\n  .store-place > .ctl { align-self: flex-start; }\n  .store-place .seg { font-size: var(--f-s); width: 14em; }\n  .store-place .seg button { font-size: inherit; padding-inline: 4px; }\n  .store-place > .name > span:first-child { display: flex; align-items: center; min-height: 38px; }\n  .store-place .say { width: 100cqi; }\n}\n.row.tap { cursor: pointer; }\n.row.tap:hover { background: var(--panel-2); }\n.name { flex: 1; min-width: 0; }\n.name[data-say] { cursor: help; }\n.name[data-hint] { cursor: pointer; }\n.name[data-hint][aria-expanded=\"true\"] > .say { display:block; }\n.name em { font-style: normal; font-size: var(--f-s); color: var(--mute); margin-left: 6px; }\n.name.blank { display: none; }\n.show-old .name.blank { display: block; }\n/* the explanation: one sentence, shown when the name is tapped or when ? is on */\n.say { display: none; font-size: var(--f-s); color: var(--mute); margin-top: 2px; }\n.show-say .say { display: block; }\n.say.on { color: var(--accent-text); }\n.old { display: none; font-size: var(--f-s); color: var(--warn); }\n.show-old .old { display: block; }\n.ctl { flex: none; display: flex; align-items: center; gap: 8px; color: var(--mute); }\n.kids { margin: 0 0 0 14px; border-left: 2px solid var(--accent-soft); background: var(--ghost); }\n.kids .row { border-top: 1px solid var(--line); }\n/* a row shown only for one choice of the row above it (답장이 오면 자동으로 under 따로 생성): drawn as its child */\n.row.subrow { margin-left: 14px; border-left: 2px solid var(--accent-soft); background: var(--ghost); }\n.row.subrow + .kids { margin-left: 28px; }\n/* One rule for every sheet: when what a sheet ends with is a text box (a prompt, a note, a preset's text, a key file,\n   말로 고치기), the box takes the rest of the sheet's height, down to its buttons, never a few lines over an empty\n   sheet. The sheet's body is a column; its last section, card, row and box grow into what is left. */\n.sheet .body { display: flex; flex-direction: column; }\n.sheet .body > * { flex: none; }\n.sheet .body > section:last-of-type:has(> .card > .row.col:last-child > .ctl > textarea.field) { flex: 1 0 auto; display: flex; flex-direction: column; }\n.sheet .body > section:last-of-type:has(> .card > .row.col:last-child > .ctl > textarea.field) > .card { flex: 1 0 auto; display: flex; flex-direction: column; }\n.sheet .body > section:last-of-type > .card > .row.col:last-child:has(> .ctl > textarea.field) { flex: 1 0 auto; }\n.sheet .body > section:last-of-type > .card > .row.col:last-child:has(> .ctl > textarea.field) > .name { flex: none; }\n.sheet .body > section:last-of-type > .card > .row.col:last-child > .ctl:has(> textarea.field) { flex: 1 0 auto; display: flex; flex-direction: column; }\n.sheet .body > section:last-of-type > .card > .row.col:last-child > .ctl > textarea.field { flex: 1 0 auto; min-height: 160px; }\n.rule-card { container-type: inline-size; flex:none; margin-top:8px; }\n.rule-tools, .rule-options { display:flex; align-items:center; gap:8px; justify-content:flex-end; }\n.rule-head { flex:1; min-width:0; text-align:left; color:var(--text); }\n.rule-head span, .rule-head small { display:block; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }\n.rule-head small { color:var(--mute); font-size:var(--f-s); margin-top:3px; }\n.rule-edit { display:grid; gap:10px; padding:12px; border-top:1px solid var(--line); }\n.rule-edit label, .rule-wear { display:grid; gap:4px; min-width:0; flex:1; color:var(--mute); font-size:var(--f-s); }\n.rule-edit select, .rule-edit .field { width:100%; min-width:0; max-width:none; font-size:var(--f-m,14px); padding:6px; }\n.rule-wear { flex:1.35; }\n.rule-wear .field { overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }\n.rule-choices { display:grid; gap:5px; grid-template-columns:repeat(3,minmax(0,1fr)); }\n.rule-choices .btn.sm { padding:0 2px; }\n@container (max-width:409px) {\n  .rule-options:has(.rule-wear) { display:grid; grid-template-columns:1fr 1fr; }\n  .rule-options:has(.rule-wear) label:last-child { grid-area:1/2; }\n}\n.rule-edit textarea.field { min-height:48px; }\n[data-frame-editor] { min-width:0; display:grid; gap:10px; grid-template-columns:minmax(0,1fr); }\n[data-frame-editor] .fe-head { display:flex; align-items:center; gap:6px; }\n[data-frame-editor] .fe-head select { flex:1; min-width:0; max-width:none; }\n[data-frame-editor] .fe-head b { flex:1; font-size:var(--f-s); }\n[data-frame-editor] .field { width:100%; max-width:none; }\n[data-frame-editor] .fe-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:1px; background:var(--line); }\n[data-frame-editor] .fe-grid button { display:flex; justify-content:space-between; text-align:left; align-items:center; gap:4px; min-height:44px; padding:6px 9px; background:var(--panel); color:var(--text); font-size:var(--f-s); word-break:keep-all; }\n[data-frame-editor] .hint { margin:0 2px; }\n[data-frame-editor] .fe-preview { overflow-wrap:anywhere; padding:12px; font-size:var(--f-s); line-height:1.55; }\n[data-frame-editor] .fe-tools { position:sticky; top:0; z-index:1; background:var(--bg); padding:5px 0; }\n[data-frame-editor] .fe-tools .btn { padding:0 8px; }\n.rule-effects { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:8px; }\n@container (max-width:409px) { .rule-effects { grid-template-columns:repeat(2,minmax(0,1fr)); } }\n.fresh { animation: drop .22s var(--ease); }\n@keyframes drop { from { opacity: 0; transform: translateY(-6px); } }\n.adv { display: flex; width: 100%; align-items: center; justify-content: center; gap: 6px; height: 44px; border-top: 1px solid var(--line); color: var(--mute); font-size: var(--f-s); }\n.adv .ic { transition: transform .2s; transform: rotate(90deg); }\n.adv[aria-expanded=\"true\"] .ic { transform: rotate(-90deg); }\n.advrows { border-top: 1px solid var(--line); }\n.flash { animation: flash 1.4s; }\n@keyframes flash { 0%, 60% { background: var(--accent-soft); } }\n/* a jump chip's section, once there: its border shows, then fades away, so the eye finds where the page went (it\n   blinked three times, which drew the eye but nagged it) */\nsection.ping > .card, section.bare.ping { outline: 2px solid transparent; outline-offset: -2px; animation: ping 1.8s ease-out; }\n@keyframes ping { 0%, 28% { outline-color: var(--accent); } 100% { outline-color: transparent; } }\n@media (prefers-reduced-motion: reduce) { section.ping > .card, section.bare.ping { animation: none; outline-color: var(--accent); } }\n\n/* controls: the only ones there are */\n.sw { width: 46px; height: 28px; border-radius: 999px; background: var(--off); position: relative; flex: none; transition: background .2s; }\n.sw::after { content: \"\"; position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: #fff; transition: transform .2s var(--ease), background .2s; }\n.sw[aria-checked=\"true\"] { background: var(--accent); }\n.sw[aria-checked=\"true\"]::after { transform: translateX(18px); background: var(--accent-ink); }\n.seg { display: flex; padding: 3px; border-radius: var(--r-ctl); background: var(--panel-2); }\n.seg button { flex: 1; min-height: 32px; padding: 0 12px; border-radius: 9px; color: var(--mute); white-space: nowrap; }\n.seg button[aria-pressed=\"true\"] { background: var(--accent); color: var(--accent-ink); font-weight: 600; }\n/* On a phone four long picks (NAI 버전) fit on one line by their words alone: the side room goes. */\n@media (max-width: 420px) { .seg button { padding: 0 4px; } }\n/* toggles: each one on or off by itself, so each is its own pill (a seg is one choice of several) */\n.togs { display: flex; flex-wrap: wrap; gap: 6px; }\n.togs button { min-height: 32px; padding: 0 14px; border-radius: 999px; background: var(--panel-2); color: var(--mute); white-space: nowrap; }\n.togs button::before { content: '+ '; opacity: .6; }\n.togs button[aria-pressed=\"true\"] { background: var(--accent); color: var(--accent-ink); font-weight: 600; }\n.togs button[aria-pressed=\"true\"]::before { content: '✓ '; opacity: 1; }\n.row.col .togs { width: 100%; }\nselect, .field { height: 38px; padding: 0 10px; border-radius: var(--r-ctl); border: 1px solid var(--line); background: var(--panel-2); color: var(--text); max-width: 190px; }\n.row.col .field, .row.col select { max-width: none; width: 100%; }\ntextarea.field { height: auto; min-height: 76px; padding: 10px; resize: vertical; }\n/* A box read whole (a style's 넣을 태그): as tall as what is in it, never a scroll, and room under it to keep typing. */\ntextarea.field.tall { field-sizing: content; min-height: 200px; padding-bottom: 64px; overflow: hidden; }\n.step { display: flex; align-items: center; border-radius: var(--r-ctl); background: var(--panel-2); color: var(--text); }\n.step button { width: 34px; height: 36px; font-size: 18px; color: var(--mute); }\n.step output { min-width: 26px; text-align: center; font-variant-numeric: tabular-nums; }\n.step .step-value { width: 4ch; height:36px; }\n.steps .step .step-value { width:22px; font-weight:600; }\n.step .cache-limit { width: 7ch; }\n.step .cache-limit, .step .step-value { padding:0; border:0; background:none; color:inherit; text-align:center; font:inherit; font-variant-numeric:tabular-nums; }\n.sheet .bar.clips { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:7px; }\n.clips .find { min-width:0; }\n.clips .clip-options { grid-column:1/-1; display:flex; gap:6px; align-items:center; flex-wrap:wrap; }\n.clips select { min-width:0; flex:1; width:0; }\n.clip-line { display:flex; align-items:center; gap:6px; padding:10px 8px; }\n.clip-line + .clip-line { border-top:1px solid var(--line); }\n.clip-line .clip-text { flex:1; min-width:0; text-align:left; overflow-wrap:anywhere; line-height:1.45; }\n.clip-line small { display:block; font-size:var(--f-s); color:var(--mute); }\n.clip-line .btn.sm { flex:none; padding-inline:8px; min-height:36px; }\n.clip-line[aria-selected=\"true\"] { box-shadow:inset 3px 0 var(--accent); background:var(--ghost); }\n.steps { display: flex; align-items: center; gap: 4px; }\n.steps .step button { width: 30px; }\n.steps .step output { min-width: 22px; font-weight: 600; }\n.steps .to { color: var(--mute); }\ninput[type=\"range\"] { width: 120px; accent-color: var(--accent); }\n.btn { height: 38px; padding: 0 14px; border-radius: var(--r-ctl); background: var(--panel-2); color: var(--text); white-space: nowrap; display: inline-flex; align-items: center; gap: 6px; }\n.btn.pri { background: var(--accent); color: var(--accent-ink); font-weight: 600; }\n.btn.bad { color: var(--bad); }\n.btn.bad:disabled { color: var(--mute); opacity: .65; cursor: default; }\n.btn.sm { height: 32px; padding: 0 10px; font-size: var(--f-s); }\n.thumb { width: 44px; height: 44px; border-radius: 10px; background: linear-gradient(135deg, var(--pic-1), var(--pic-2)); flex: none; }\n\n/* library (styles, characters, voices, music, effects, backgrounds, gallery): the same toolbar and tile */\n.bar { display: flex; gap: 8px; margin: 8px 0 12px; flex-wrap: wrap; }\n.bar .find { flex: 1 1 160px; }\n.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 10px; }\n.item { display: grid; gap: 6px; text-align: left; }\n.item .pic { position: relative; aspect-ratio: 3/4; border-radius: 14px; background: linear-gradient(160deg, var(--pic-1), var(--pic-2)); display: grid; place-items: center; font-size: 26px; font-weight: 700; color: var(--mute); overflow: hidden; }\n.item .tag { position: absolute; top: 6px; left: 6px; height: 20px; padding: 0 7px; border-radius: 999px; font-size: 11px; line-height: 20px; font-style: normal; font-weight: 700; background: var(--ok); color: #05130c; }\n.item .tag.warn { background: var(--warn); }\n/* A style's 1순위 · 2순위: a quarter turn either side of the theme's colour on the wheel, so neither is the V5 chip's\n   colour (the theme's) nor the V4.5 chip's (its opposite), in any theme; 1순위 the brighter, 2순위 the softer. */\n.item .tag[data-kind=\"1순위\"] { background: #f0a040; background: hsl(from var(--accent) calc(h + 90) 85% 60%); color: #111; box-shadow: 0 0 0 1.5px rgba(0, 0, 0, .35); }\n.item .tag[data-kind=\"2순위\"] { background: #a58cf0; background: hsl(from var(--accent) calc(h + 270) 70% 74%); color: #111; box-shadow: 0 0 0 1.5px rgba(0, 0, 0, .35); }\n.item b { font-size: var(--f-m); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.item span { font-size: var(--f-s); color: var(--mute); margin-top: -6px; }\n.item.add .pic { background: none; border: 1.5px dashed var(--line); }\n\n/* one sheet for anything you edit */\n.shade { position: fixed; inset: 0; z-index: 20; background: var(--shade); opacity: 0; pointer-events: none; transition: opacity .25s; }\n.shade.on { opacity: 1; pointer-events: auto; }\n.sheet { position: fixed; z-index: 21; left: 0; right: 0; bottom: 0; top: 6dvh; display: flex; flex-direction: column; border-radius: 22px 22px 0 0; background: var(--bg); transform: translateY(102%); transition: transform .32s var(--ease); }\n.sheet.on { transform: none; }\n@media (min-width: 900px) { .sheet { left: auto; top: 0; width: var(--sheet-w, 460px); border-radius: 0; border-left: 1px solid var(--line); transform: translateX(102%); } }\n.sheet header { display: flex; align-items: center; gap: 10px; padding: 14px 16px 10px; }\n.sheet header b { flex: 1; font-size: var(--f-l); }\n.sheet header em { font-style: normal; font-size: var(--f-s); color: var(--mute); }\n.x { width: 34px; height: 34px; flex: none; border-radius: 50%; background: var(--panel); display: grid; place-items: center; }\n.tabs { padding: 0 16px 8px; }\n.tabs .seg { overflow-x: auto; }\n.sheet .body { flex: 1; overflow: auto; padding: 0 16px 24px; }\n.sheet footer { display: flex; gap: 8px; padding: 12px 16px calc(12px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line); }\n.sheet footer .pri { flex: 1; justify-content: center; }\n.sheet footer .acts { flex: 1; margin: 0; }\n\n/* the moving picture inside an explanation */\n.demo { position: relative; padding: 12px; border-radius: 14px; background: var(--bg); }\n.demo .state { display: flex; align-items: center; gap: 8px; font-size: var(--f-s); color: var(--mute); margin-bottom: 10px; }\n.demo .state .sw { scale: .8; }\n.demo .tags { display: flex; flex-wrap: wrap; gap: 6px; }\n.demo .t { height: 26px; padding: 0 9px; border-radius: 8px; background: var(--panel-2); font: 12px/26px ui-monospace, Consolas, monospace; transition: opacity .35s, max-width .35s, padding .35s, background .35s; max-width: 240px; overflow: hidden; white-space: nowrap; }\n.demo .t.on-only, .demo.on .t.off-only { max-width: 0; padding: 0; opacity: 0; }\n.demo.on .t.on-only { max-width: 240px; padding: 0 9px; opacity: 1; background: var(--accent-soft); }\n.demo .t.off-only { background: color-mix(in srgb, var(--bad) 18%, transparent); }\n.demo .t.hl { background: var(--accent-soft); }\n.demo.still .cap { color: var(--mute); }\n.demo .t.long { height: auto; max-width: 100%; padding: 4px 9px; line-height: 1.45; white-space: normal; }\n.demo .t.long.on-only { display: none; }\n.demo.on .t.long.on-only { display: block; max-width: 100%; padding: 4px 9px; }\n.demo svg { display: block; margin: 0 auto 8px; }\n.demo .msg { display: grid; gap: 6px; }\n.demo .ln { height: 8px; border-radius: 4px; background: var(--panel-2); }\n.demo .img { height: 0; border-radius: 8px; background: linear-gradient(135deg, var(--pic-1), var(--pic-2)); opacity: 0; transition: height .4s var(--ease), opacity .4s; }\n.demo:not(.on) .img.off-only, .demo.on .img.on-only { height: 42px; opacity: 1; }\n/* the reply being written: each switch of state restarts it (a different animation name per state), so the order\n   things arrive in is what the picture shows */\n.demo .flow .pic { height: 42px; border-radius: 8px; background: linear-gradient(135deg, var(--pic-1), var(--pic-2)); }\n.demo .flow .ln { animation: demoLnB .3s var(--b) both; }\n.demo .flow .pic { animation: demoPicB .4s var(--b) both var(--ease); }\n.demo.on .flow .ln { animation-name: demoLnA; animation-delay: var(--a); }\n.demo.on .flow .pic { animation-name: demoPicA; animation-delay: var(--a); }\n@keyframes demoLnA { from { opacity: 0; } }\n@keyframes demoLnB { from { opacity: 0; } }\n@keyframes demoPicA { from { height: 0; opacity: 0; } }\n@keyframes demoPicB { from { height: 0; opacity: 0; } }\n@media (prefers-reduced-motion: reduce) { .demo .flow .ln, .demo .flow .pic { animation: none !important; } }\n.demo .cap { margin-top: 10px; font-size: var(--f-s); color: var(--mute); min-height: 18px; }\n.demo .cap span { display: none; }\n.demo:not(.on) .cap .a, .demo.on .cap .b { display: inline; }\n/* Preset tiles under an example (NAI 버전): the one this state draws with is lit, the other dims. Solid, as the style\n   tiles are: the rank at the top left, the model at the bottom left, the name under. */\n.demo .ptiles { display: flex; gap: 10px; margin-top: 12px; }\n.demo .ptile { width: 96px; opacity: .38; transition: opacity .35s; }\n.demo:not(.on) .ptile.a, .demo.on .ptile.b { opacity: 1; }\n.demo .ptile > span { position: relative; display: block; height: 64px; border: 2px solid transparent; border-radius: var(--r-ctl); background: var(--c); transition: border-color .35s; }\n.demo:not(.on) .ptile.a > span, .demo.on .ptile.b > span { border-color: var(--accent); }\n.demo .ptile i { position: absolute; left: 6px; height: 18px; padding: 0 7px; border-radius: 999px; font-style: normal; font-weight: 700; font-size: 10.5px; line-height: 18px; }\n.demo .ptile .rank { top: 6px; background: var(--accent); color: var(--accent-ink); }\n.demo .ptile .fam { bottom: 6px; background: rgba(0, 0, 0, .45); color: #fff; }\n.demo .ptile b { display: block; margin-top: 5px; font-size: 12px; font-weight: 600; color: var(--text); }\n\n/* chat screen: one window frame and one action bar for every floating thing */\n.chat { position: relative; min-height: calc(100dvh - 60px); padding: 12px 16px 240px; }\n.bubble { max-width: 560px; margin: 0 auto 12px; padding: 12px 14px; border-radius: 16px; background: var(--panel); }\n.bubble .ln { display: block; height: 9px; margin: 7px 0; border-radius: 5px; background: var(--panel-2); }\n.shot { position: relative; height: 170px; margin: 10px 0 4px; border-radius: 12px; background: linear-gradient(135deg, var(--pic-1), var(--pic-2)); }\n.shot.wait { display: grid; place-items: center; width: 100%; height: 84px; background: none; border: 1.5px dashed var(--line); color: var(--mute); }\n.prog { position: sticky; top: 60px; z-index: 4; display: flex; width: max-content; margin: 0 auto 10px; background: var(--panel); box-shadow: var(--pop); }\n.over { position: absolute; top: 8px; right: 8px; display: flex; gap: 4px; }\n.big .over { flex-wrap: wrap; justify-content: flex-end; left: 8px; }\n.over .btn, .cnt { height: 28px; padding: 0 8px; font-size: 11px; background: color-mix(in srgb, var(--bg) 78%, transparent); backdrop-filter: blur(6px); }\n.cnt { position: absolute; left: 8px; bottom: 8px; display: inline-flex; align-items: center; border-radius: 999px; }\n.acts { display: flex; gap: 6px; margin-top: 10px; }\n.acts .btn { flex: 1; min-width: 0; padding: 0 8px; justify-content: center; }\n.acts .btn:last-child { flex: none; }\n.acts.two { display: grid; grid-template-columns: 1fr 1fr; margin: 0; }\n.acts.two .btn:last-child { flex: 1; }\n.dock { position: fixed; z-index: 8; right: 12px; bottom: 16px; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }\n.fab { width: 52px; height: 52px; border-radius: 18px; background: var(--panel); border: 1px solid var(--line); display: grid; place-items: center; box-shadow: var(--pop); }\n.winbar, .winfold { display: flex; align-items: center; gap: 6px; padding: 6px 8px; border-radius: 16px; background: var(--panel); border: 1px solid var(--line); box-shadow: var(--pop); }\n.winfold { flex-direction: column; align-items: stretch; }\n.fv { width: 210px; border-radius: 18px; overflow: hidden; background: var(--panel); border: 1px solid var(--line); box-shadow: var(--pop); transition: opacity .6s; }\n.fv.fresh { animation: winin .26s var(--ease); transform-origin: bottom right; }\n.fv.idle { opacity: .4; }\n@keyframes winin { from { opacity: 0; scale: .9; } }\n.fvpic { position: relative; aspect-ratio: 3/4; background: linear-gradient(135deg, var(--pic-1), var(--pic-2)); cursor: grab; touch-action: none; }\n.fvpic > * { opacity: 0; pointer-events: none; transition: opacity .25s; }\n.fv.show .fvpic > * { opacity: 1; pointer-events: auto; }\n.fvpic .over { top: auto; right: 0; left: 0; bottom: 44px; justify-content: center; }\n.fvnav { position: absolute; left: 0; right: 0; bottom: 8px; display: flex; align-items: center; justify-content: center; gap: 4px; }\n.fvnav .btn, .x.fvmin, .x.fvmore { height: 28px; padding: 0 8px; background: color-mix(in srgb, var(--bg) 78%, transparent); backdrop-filter: blur(6px); }\n.x.fvmin, .x.fvmore { position: absolute; top: 6px; width: 30px; height: 30px; padding: 0; }\n.x.fvmin { right: 6px; } .x.fvmore { right: 42px; }\n.grip { position: absolute; top: 0; left: 0; width: 26px; height: 26px; cursor: nwse-resize; touch-action: none; background: linear-gradient(135deg, var(--text) 0 3px, transparent 3px 6px, var(--text) 6px 8px, transparent 8px); }\n.mini { display: flex; align-items: center; gap: 6px; padding: 6px; }\n.minitext { flex: 1; min-width: 0; text-align: left; font-size: var(--f-s); color: var(--mute); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.minitext b { color: var(--text); }\nh2:first-child { margin-top: 12px; }\n.big { position: relative; height: 190px; border-radius: 14px; background: linear-gradient(135deg, var(--pic-1), var(--pic-2)); margin-bottom: 8px; }\n.strip { display: flex; gap: 6px; overflow-x: auto; margin-bottom: 8px; }\n.strip i { flex: none; width: 46px; height: 58px; border-radius: 8px; background: linear-gradient(135deg, var(--pic-1), var(--pic-2)); }\n.strip i.on { outline: 2px solid var(--accent); outline-offset: -2px; }\n.now { display: grid; gap: 10px; padding: 12px 14px; border-radius: var(--r-card); background: var(--panel); }\n.now span { color: var(--mute); }\n.seek { height: 5px; border-radius: 3px; background: var(--panel-2); overflow: hidden; }\n.seek i { display: block; height: 100%; background: var(--accent); }\n.time { display: flex; justify-content: space-between; margin-top: -6px; font-size: 11px; color: var(--mute); font-variant-numeric: tabular-nums; }\n.lines { margin-top: 8px; }\n.hint { margin: 8px 4px 0; font-size: var(--f-s); color: var(--mute); }\n/* update notes: one card a version, newest first */\n.news { display: grid; gap: 10px; }\n.news .card { padding: 14px 16px; }\n.news .card > b { font-size: var(--f-l); }\n.news .sub { margin: 6px 0 0; font-size: var(--f-s); color: var(--mute); }\n.news ul { margin: 10px 0 0; padding-left: 18px; line-height: 1.55; font-size: 13px; }\n.news li + li { margin-top: 4px; }\n/* 도움말: 긁어 갈 수 있는 글 (업데이트 내역과 같은 카드) */\n.news.help { user-select: text; -webkit-user-select: text; }\n.news.help > .hint { margin: 0 4px; line-height: 1.55; }\n.news.help .sub { line-height: 1.55; }\n.mode-help { display:inline-grid; place-items:center; width:32px; height:32px; vertical-align:middle; background:none; color:var(--accent-text); font-weight:700; }\n.mode-help::before { content:\"\"; grid-area:1/1; width:18px; height:18px; border:1px solid currentColor; border-radius:50%; }\n.mode-help span { grid-area:1/1; }\n.mode-help:hover::before { background:var(--accent-soft); }\n.sheet:has(.lite-guide) { --sheet-w:620px; }\n.lite-guide { line-height:1.5; word-break:keep-all; overflow-wrap:anywhere; container-type:inline-size; }\n.lite-guide .intro { margin:6px 0 14px; font-size:var(--f-l); font-weight:600; }\n.lite-guide strong, .lite-guide .ic, .lite-guide .path { color:var(--accent-text); }\n.lite-guide .scene { text-align:center; padding:12px 8px; background:var(--panel); border-radius:var(--r-card); }\n.lite-guide .scene span, .lite-guide .small { display:block; color:var(--mute); margin-top:4px; font-size:var(--f-s); }\n.lite-guide .path { display:block; }\n.lite-guide .tracks { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; text-align:center; }\n.lite-guide .tracks > div { background:var(--panel); border-radius:var(--r-card); padding:10px 4px; font-size:var(--f-m); }\n.lite-guide .tracks > div:last-child { background:var(--accent-soft); }\n.lite-guide .tracks b, .lite-guide .tracks i { display:block; font-style:normal; }\n.lite-guide .tracks b { margin-bottom:6px; font-size:var(--f-l); }\n.lite-guide .tracks i { color:var(--accent-text); line-height:1.25; }\n.lite-guide .result { display:flex; align-items:center; justify-content:center; gap:6px; text-align:center; font-weight:600; }\n.lite-guide .samples { display:grid; gap:10px; margin:12px 0; }\n@container (min-width:500px) { .lite-guide .samples { grid-template-columns:1fr 1fr; } }\n.lite-guide .sample { padding:12px; border:1px solid var(--line); border-radius:var(--r-card); }\n.lite-guide .tags { display:grid; grid-template-columns:4.2em 1fr; gap:4px; margin-top:8px; font:inherit; font-size:var(--f-m); }\n.lite-guide .tags small { font-size:var(--f-s); color:var(--mute); padding-top:1px; }\n.lite-guide .stage { margin-top:9px; padding-top:8px; border-top:1px solid var(--line); font-size:var(--f-m); }\n.lite-guide .focus { display:inline-block; background:var(--accent-soft); color:var(--accent-text); font-weight:600; border-radius:4px; padding:0 2px; }\n.lite-guide h3 { margin:20px 2px 6px; font-size:var(--f-l); }\n.lite-guide dl { margin:0; }\n.lite-guide dl div { display:grid; grid-template-columns:4em 1fr; gap:6px; padding:9px 2px; }\n.lite-guide dl div + div { border-top:1px solid var(--line); }\n.lite-guide dt { font-weight:600; }\n.lite-guide dd { margin:0; }\n.lite-guide .hint { font-size:var(--f-m); margin:10px 2px 0; line-height:1.6; }\n.lite-guide details { margin:14px 2px 0; padding-top:12px; border-top:1px solid var(--line); }\n.lite-guide summary { color:var(--accent-text); cursor:pointer; }\n.lite-guide ol { padding-left:1.8em; margin-bottom:0; }\n.lite-guide li::marker { color:var(--accent-text); }\n.news ol { margin: 10px 0 0; padding-left: 20px; line-height: 1.55; font-size: 13px; }\n.news code { padding: 1px 5px; border-radius: 5px; background: var(--panel-2); font: 12px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; overflow-wrap: anywhere; }\n.news pre { margin: 10px 0 0; padding: 10px 12px; border-radius: 10px; background: var(--panel-2); font: 12px/1.55 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; white-space: pre-wrap; overflow-wrap: anywhere; }\n/* the log: as it is written, in a box that scrolls */\n.logbox { margin: 0; padding: 12px; border-radius: var(--r-card); background: var(--panel); font: 11px/1.55 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; white-space: pre-wrap; word-break: break-all; user-select: text; -webkit-user-select: text; }\n[data-error-report] details + details { border-top: 1px solid var(--line); }\n[data-error-report] summary.row { border: 0; }\n[data-error-report] summary::-webkit-details-marker { display: none; }\n[data-error-report] details[open] .ic { transform: rotate(90deg); }\n[data-error-report] .logbox { max-height: 34dvh; overflow: auto; background: var(--ghost); }\n[data-error-report] .logbox:not([data-part=\"events\"]) { font: inherit; font-size: var(--f-s); line-height: 1.7; word-break: keep-all; overflow-wrap: anywhere; }\n.hit { display: block; width: 100%; text-align: left; padding: 12px 14px; border-top: 1px solid var(--line); }\n.hit:first-child { border-top: 0; }\n.hit em { display: block; font-style: normal; font-size: var(--f-s); color: var(--mute); }\n.hit mark { font-weight: 700; color: var(--accent-text); background: transparent; }\n.hit .match-text { overflow-wrap: anywhere; }\n.hit.cur { background: var(--accent-soft); }\n/* a line to tick (안 쓰는 캐릭터 기억): the box says picked or not, not the colour alone */\n.hit.pick { display: flex; gap: 12px; align-items: flex-start; }\n.hit.pick > span { flex: 1; min-width: 0; }\n.hit.pick .tick { flex: none; width: 20px; height: 20px; margin-top: 1px; border-radius: 6px; display: grid; place-items: center; font-style: normal; font-size: 12px; font-weight: 800; border: 2px solid var(--mute); color: var(--accent-ink); }\n.hit.pick.cur .tick { background: var(--accent); border-color: var(--accent); }\n.orphhead { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 10px 4px 0; }\n/* a pick sheet's head (파일로 내보내기 · 불러오기, 다른 봇에서 가져오기): what is picked and how many, and 전체 선택 at its\n   right: ○ until every one is ticked, ✓ and lit then */\n.pickhead { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 8px 4px 0; }\n.pickhead .hint { margin: 0; min-width: 0; }\n.pickhead .btn { flex: none; }\n.pickhead .pair { display: flex; gap: 6px; flex: none; }\n.pickhead .btn[disabled] { opacity: .45; pointer-events: none; }\n/* 로어북 관리 및 가져오기: a lorebook entry has no picture, so its tile is its words (title, keys, how it begins) */\n.lorehelp { line-height: 1.55; }\n.lorehelp b { color: var(--text); font-weight: 600; }\n.loretabs { margin: 10px 0 0; }\n.grid.picks.lore { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }\n.loretile { position: relative; display: flex; flex-direction: column; align-items: flex-start; gap: 4px; min-width: 0; min-height: 108px; padding: 10px 12px; border-radius: 14px; background: var(--panel-2); color: var(--text); text-align: left; }\n.loretile.on { outline: 2px solid var(--accent); outline-offset: -2px; }\n.loretile.add { align-items: center; justify-content: center; text-align: center; background: none; border: 1px dashed color-mix(in srgb, var(--text) 30%, transparent); }\n.loretile.add b { padding-right: 0; }\n.loretile b { max-width: 100%; padding-right: 26px; font-size: var(--f-s); overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }\n.loretile span { max-width: 100%; font-size: 11.5px; color: var(--accent); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.loretile em { font-style: normal; font-size: 12px; line-height: 1.4; color: var(--mute); overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }\n.loretile .check { position: absolute; top: 8px; right: 8px; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; font-style: normal; font-size: 11px; font-weight: 800; background: var(--bg); border: 2px solid var(--mute); color: var(--accent-ink); }\n.loretile.on .check { background: var(--accent); border-color: var(--accent); }\n.loretile .mark { margin-top: auto; height: 18px; padding: 0 7px; border-radius: 999px; font-style: normal; font-size: 10.5px; line-height: 18px; font-weight: 700; background: var(--ok); color: #05130c; }\n.loretile .mark.info { background: color-mix(in srgb, var(--text) 18%, transparent); color: var(--text); }\n/* a hint that says something is being read: a turning ring before the words */\n.hint.busy::before { content: ''; display: inline-block; width: 12px; height: 12px; margin-right: 6px; vertical-align: -2px; border-radius: 50%; border: 2px solid color-mix(in srgb, currentColor 30%, transparent); border-top-color: currentColor; animation: playspin .75s linear infinite; }\n.orphhead b { font-size: var(--f-m); }\n.orphgroup { margin-top: 14px; }\n.orphtitle { display: flex; width: 100%; justify-content: space-between; align-items: center; padding: 0 4px 6px; font-size: var(--f-s); color: var(--mute); font-weight: 700; }\n.orphtitle span { font-weight: 600; color: var(--accent-text); }\n/* a job's sheet (work.ts): the question, then the bar and the lines as it goes */\n.workq { margin: 2px 4px 10px; font-size: var(--f-m); font-weight: 700; line-height: 1.45; }\n/* 캐릭터 ⋯ › 모델에게 맡기기 (chars-agent.ts): a talk. What was asked sits right, the model's words left, what it\n   looked up as small lines between, and its plan as a card of ticks with its two buttons. The box is in the footer. */\n.talk { display: flex; flex-direction: column; gap: 10px; padding-bottom: 4px; }\n.talk .hint { margin: 0 4px; line-height: 1.5; }\n.cmsg { max-width: 88%; padding: 9px 13px; font-size: var(--f-m); line-height: 1.5; overflow-wrap: anywhere; }\n.cmsg.me { align-self: flex-end; background: var(--accent); color: var(--accent-ink); border-radius: 16px 16px 4px 16px; }\n.cmsg.bot { align-self: flex-start; background: var(--panel-2); border-radius: 16px 16px 16px 4px; }\n.cmsg.bad { align-self: flex-start; color: var(--warn); border: 1px solid color-mix(in srgb, var(--warn) 45%, transparent); border-radius: 12px; }\n.cstep { margin: -4px 6px; font-size: var(--f-s); color: var(--mute); }\n.cplan .hint { margin: 0 4px 6px; }\n.cplan .hit.pick em { margin-top: 2px; line-height: 1.45; overflow-wrap: anywhere; }\n.cplan.shut .hit { cursor: default; opacity: .75; }\n.cplan .tbtns { display: flex; gap: 8px; margin-top: 8px; }\n.cplan .tbtns .btn { flex: 1; justify-content: center; }\n.cexamples { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }\n.cexamples .btn { text-align: left; white-space: normal; height: auto; padding: 8px 12px; line-height: 1.4; }\n.cnew { display: flex; justify-content: center; margin-top: 2px; }\n.sheet footer.chatfoot { align-items: flex-end; }\n.sheet footer.chatfoot textarea.field { flex: 1 1 0; width: 0; min-width: 0; max-width: none; min-height: 44px; max-height: 132px; resize: none; field-sizing: content; }\n.sheet footer.chatfoot .btn { flex: none; }\n.worklines .hit { cursor: default; font-size: var(--f-s); color: var(--mute); padding: 10px 14px; }\n.workbar { height: 8px; margin: 0 4px; border-radius: 99px; background: var(--panel-2); overflow: hidden; }\n.workbar i { display: block; height: 100%; border-radius: inherit; background: var(--accent); transition: width .25s var(--ease); }\n.worklog { max-height: 42vh; overflow: auto; }\n.worklog .hit { cursor: default; display: flex; gap: 10px; padding: 9px 14px; font-size: var(--f-s); }\n.worklog .hit b { flex: none; width: 14px; color: var(--ok); }\n.worklog .hit.bad b, .worklog .hit.bad { color: var(--bad); }\n\n/* 옴니 뷰어 is a stage: its scene stays dark in both modes, its buttons are the same buttons */\n.reader { position: fixed; inset: 0; z-index: 15; display: flex; flex-direction: column; color: #f4f0e7; background: linear-gradient(180deg, #3a2c12, #0d0b08); }\n.reader.fresh { animation: winin .26s var(--ease); }\n.reader header { display: flex; align-items: center; gap: 8px; padding: 12px 14px; }\n.reader header b { flex: 1; font-size: var(--f-l); }\n.reader .btn, .reader .x { background: rgba(255, 255, 255, .13); color: #f4f0e7; }\n.reader .btn.pri { background: var(--accent); color: var(--accent-ink); }\n.stage { flex: 1; display: grid; place-items: end center; overflow: hidden; }\n.sprite { width: 160px; height: 62%; border-radius: 90px 90px 0 0; background: linear-gradient(180deg, #9a8250, #3a3020); opacity: .85; animation: breathe 3.2s ease-in-out infinite; transform-origin: bottom; }\n@keyframes breathe { 50% { transform: scaleY(1.012); } }\n.linebox { margin: 0 12px; padding: 14px 16px; border-radius: var(--r-card); background: rgba(13, 11, 8, .9); border: 1px solid rgba(255, 255, 255, .14); cursor: pointer; }\n.linebox b { color: color-mix(in srgb, var(--accent) 70%, #fff); }\n.linebox p { margin: 6px 0 0; font-size: var(--f-l); min-height: 48px; }\n.linebox em { float: right; font-style: normal; font-size: var(--f-s); opacity: .6; }\n.reader footer { display: flex; gap: 8px; align-items: center; padding: 12px 14px calc(12px + env(safe-area-inset-bottom)); }\n.reader footer .grow { flex: 1; }\n\n.toast { position: fixed; z-index: 40; left: 50%; bottom: 24px; translate: -50% 0; padding: 10px 16px; border-radius: 999px; background: var(--text); color: var(--bg); font-size: var(--f-s); opacity: 0; transition: opacity .2s; pointer-events: none; box-sizing: border-box; width: max-content; max-width: calc(100% - 32px); text-align: center; }\n/* A long toast wraps (which kinds 프리셋으로 채우기 left empty): on one line it ran off both sides of a phone. */\n.toast.on { opacity: 1; }\n.empty { padding: 40px 16px; text-align: center; color: var(--mute); }\n.pickrow { display: flex; gap: 8px; width: 100%; }\n.pickrow select { flex: 1; width: auto; max-width: none; min-width: 0; }\n.golink { flex: none; display: inline-flex; align-items: center; gap: 2px; padding: 0 0 0 6px; background: none; border: 0; color: var(--mute); font: inherit; cursor: pointer; }\n.golink:hover { color: var(--text); }\nbutton.thumb { border: 0; padding: 0; cursor: zoom-in; }\n.row.paired { display: grid; grid-template-columns: 1fr auto; align-items: center; }\n.row.paired > .ctl { grid-column: 1 / -1; }\n.row.paired > .under { grid-column: 1 / -1; }\n.pairsw { display: flex; align-items: center; gap: 8px; color: var(--mute); font-size: var(--f-s); cursor: pointer; }\n.item .play { position: absolute; right: 6px; bottom: 6px; width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; font-style: normal; background: rgba(16, 15, 13, .72); color: #fff; box-shadow: 0 2px 8px rgba(0, 0, 0, .3); }\n.item .play:hover { background: var(--accent); color: var(--accent-ink); }\n/* while it loads the ▶ turns; while it plays it is ■, lit */\n.item .play.loading, .item .play.playing { background: var(--accent); color: var(--accent-ink); }\n.item .play .spin { width: 14px; height: 14px; border-radius: 50%; border: 2px solid color-mix(in srgb, currentColor 30%, transparent); border-top-color: currentColor; animation: playspin .75s linear infinite; }\n.item .play .stopmark { width: 10px; height: 10px; border-radius: 2px; background: currentColor; }\n@keyframes playspin { to { transform: rotate(360deg); } }\n.grid.drag .item[data-pick] { touch-action: pan-y; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }\n.item.lifted { opacity: .35; }\n.item.dropto .pic { outline: 3px dashed var(--accent); outline-offset: -3px; }\n/* a tab a dragged tile may be set down on: marked for as long as the drag lasts, stronger under the tile */\n.seg button.takes { outline: 1px dashed color-mix(in srgb, var(--accent) 60%, transparent); outline-offset: -2px; color: var(--text); }\n.seg button.dropto { outline: 2px dashed var(--accent); outline-offset: -2px; background: color-mix(in srgb, var(--accent) 18%, transparent); }\n.item.ghost { position: fixed; z-index: 99; pointer-events: none; opacity: .9; transform: scale(1.04); filter: drop-shadow(0 10px 18px rgba(0, 0, 0, .4)); }\n/* 선택 모드에서 체크한 타일을 끌면 체크한 것이 다 따라온다: 몇 개인지 */\n.item.ghost[data-count]::after { content: attr(data-count); position: absolute; top: 6px; left: 6px; min-width: 24px; height: 24px; padding: 0 7px; border-radius: 12px; display: grid; place-items: center; background: var(--accent); color: var(--accent-ink); font-size: 12px; font-weight: 700; }\n.row.col .pickrow .field { flex: 1; width: auto; min-width: 0; }\n/* a line under a control: what the chosen value means, or what a key's check said */\n.under { margin: 0; font-size: var(--f-s); line-height: 1.45; color: var(--mute); }\n.under.ok { color: var(--ok); }\n.under.bad { color: var(--bad); }\n.under.warn { color: var(--warn); }\n.under.lone { margin: 10px 4px 0; }\n/* a search field standing alone in a sheet, the tiles of pictures to pick from, and the button that shows more */\n.find.box { margin-top: 12px; background: var(--panel-2); }\n.grid.picks { margin-top: 10px; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); }\n/* a picture held over a place that takes it */\n[data-drop].dropping { outline: 2px dashed var(--accent); outline-offset: 4px; border-radius: 14px; }\n/* 닮게 그리기 › 지금 보내는 것: a dot for each line (sent, not asked for, left out) */\n.sent { display: grid; gap: 6px; }\n.sent .it { display: flex; gap: 10px; align-items: flex-start; padding: 9px 12px; border-radius: 12px; background: var(--bg); }\n.sent .it > i { flex: none; width: 8px; height: 8px; border-radius: 50%; margin-top: 6px; background: var(--ok, #8fd19e); }\n.sent .it.off > i { background: var(--mute); opacity: .5; }\n.sent .it.drop > i { background: var(--bad); }\n.sent .it b { display: block; font-size: var(--f-m, 14px); font-weight: 600; }\n.sent .it small { display: block; font-size: var(--f-s); color: var(--mute); }\n.sent .it.drop b { text-decoration: line-through; color: var(--mute); }\n.sent .it.drop small { color: var(--bad); }\n/* 말로 고치기: the box is what the sheet is for, so it is given the room even where something follows it */\n.row[data-id=\"tellText\"] textarea { min-height: 300px; }\n/* 캐릭터 › 목소리 › 목소리 성별: labels of one or two letters, so each button is given a width to tap */\n.row[data-id=\"voiceGender\"] .seg button { min-width: 52px; }\n/* its 프리셋 list (a popup): tiles as the image presets are, a tap on one takes its words, 복제 · 삭제 under each */\n.ptiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(148px, 1fr)); gap: 8px; }\n.ptile { display: flex; flex-direction: column; min-width: 0; border-radius: 14px; border: 1px solid var(--line); background: color-mix(in srgb, var(--text) 5%, var(--panel)); overflow: hidden; }\n.ptile.cur { border-color: var(--accent); background: var(--accent-soft); }\n.ptile .take { flex: 1; display: grid; gap: 4px; align-content: start; min-height: 64px; padding: 11px 12px 9px; text-align: left; }\n.ptile .take b { font-size: var(--f-s); font-weight: 700; overflow-wrap: anywhere; }\n.ptile .take em { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; font-style: normal; font-size: 12px; color: var(--mute); overflow-wrap: anywhere; }\n.ptile .pacts { display: flex; border-top: 1px solid var(--line); }\n.ptile .pacts button { flex: 1; height: 34px; font-size: 12.5px; font-weight: 600; color: var(--mute); }\n.ptile .pacts button + button { border-left: 1px solid var(--line); }\n.ptile .pacts .bad { color: var(--bad); }\n/* what the model would change, as a log: what, then + added / − taken out / was → now, and the two answers under it */\n.tellplan .tlog { padding: 6px 14px; font-size: 13px; }\n.tellplan .tl { display: flex; gap: 10px; align-items: baseline; padding: 7px 0; border-bottom: 1px solid var(--line); }\n.tellplan .tl:last-child { border-bottom: 0; }\n.tellplan .tl .k { flex: 0 0 32%; color: var(--mute); font-size: 12.5px; overflow-wrap: anywhere; }\n.tellplan .tl .v { flex: 1; min-width: 0; overflow-wrap: anywhere; font-weight: 600; }\n.tellplan .tl .v.add { color: var(--ok); }\n.tellplan .tl .v.del { color: var(--bad); }\n.tellplan .tl .v s, .tellplan .tl .v .none { color: var(--mute); font-weight: 400; font-style: normal; }\n.tellplan .tbtns { display: flex; gap: 8px; padding: 0 14px 14px; }\n.tellplan .tbtns .btn { flex: 1; justify-content: center; }\n.tellplan .spin { display: inline-block; width: 12px; height: 12px; margin-right: 6px; vertical-align: -2px; border-radius: 50%; border: 2px solid color-mix(in srgb, currentColor 30%, transparent); border-top-color: currentColor; animation: playspin .75s linear infinite; }\n/* 코스튬으로 추가: how many are ticked and the button that adds them, kept in sight while the tiles scroll */\n.pickbar { position: sticky; top: 0; z-index: 3; display: flex; align-items: center; gap: 8px; margin-top: 10px; padding: 8px 8px 8px 12px; border-radius: var(--r-ctl, 12px); background: var(--panel-2); box-shadow: 0 6px 14px -8px rgb(0 0 0 / .5); font-size: var(--f-s); }\n.sheet .body:has(> .asset-window) { overflow:hidden; min-height:0; padding-bottom:max(10px,env(safe-area-inset-bottom)); }\n.sheet .body:has(> .asset-window) > section { min-height:0; max-height:45%; overflow:auto; overscroll-behavior:contain; margin:0 0 8px; flex:0 1 auto; }\n.sheet .body:has(> .asset-window) .row { padding-block:8px; }\n.sheet .body:has(> .asset-window) .hint { margin:6px 3px; }\n.asset-search, .asset-filters { display:flex; gap:6px; align-items:center; }\n.asset-search .find { flex:1; min-width:0; }\n.asset-search .btn { flex:none; min-height:38px; }\n.asset-filters { margin-top:6px; }\n.asset-filters select.field { flex:1; min-width:0; width:0; padding-inline:6px; font-size:var(--f-s); }\n.sheet .body > .asset-window { flex:1 1 120px; min-height:0; overflow:auto; overscroll-behavior:contain; overflow-anchor:none; scrollbar-gutter:stable; }\n.asset-window > div { position:relative; }\n.asset-window > div > * { position:absolute; inset-inline:0; }\n.asset-window .grid.picks { margin:0; gap:8px; grid-template-columns:repeat(var(--columns),minmax(0,1fr)); }\n.asset-window .item { min-width:0; }\n.asset-window .item .check:empty { display:none; }\n.asset-person, .asset-outfit { display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-align:left; padding-inline:6px; }\n.asset-person { color:var(--accent-text); background:var(--panel); border-radius:8px; height:34px; font-weight:700; }\n.asset-outfit { font-size:var(--f-s); line-height:26px; color:var(--mute); }\n.asset-window + .pickbar { position:static; margin-top:6px; }\n.asset-window + .pickbar span { overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }\n@media(max-height:500px) {\n  .sheet .body:has(> .asset-window) > section { max-height:24%; }\n  .sheet .body:has(> .asset-window) .hint { line-height:1.3; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }\n}\n.pickbar span { flex: 1; min-width: 0; color: var(--mute); }\n.pickbar .btn[disabled] { opacity: .45; pointer-events: none; }\n.grid.picks .item .check { font-weight: 800; }\n.grid.picks .pic { aspect-ratio: 1; background-size: contain; background-repeat: no-repeat; background-position: center; }\n/* a row whose choice is square tiles (a style by its 참고컷): one button with what is chosen; its tiles pop up over the\n   sheet, dimming it, with a scroll of their own (the sheet is the positioned box; the page's scroll does not hold them) */\n.tilebtn { display: flex; align-items: center; gap: 8px; max-width: 100%; min-width: 0; height: 46px; padding: 4px 10px 4px 4px; border-radius: 12px; background: var(--panel-2); color: var(--text); }\n.tilebtn .pic { flex: none; width: 38px; height: 38px; border-radius: 9px; display: grid; place-items: center; overflow: hidden; background: linear-gradient(160deg, var(--pic-1), var(--pic-2)); background-size: cover; background-position: top center; color: var(--mute); font-size: 15px; font-weight: 700; }\n.tilebtn .pic.word { font-size: 11px; }\n.tilebtn b { min-width: 0; max-width: 170px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--f-s); }\n.tilebtn .chev { color: var(--mute); font-size: 12px; }\n/* a choice among words: the button, and its list over the sheet (the tiles' pop, with lines instead of tiles) */\n.popbtn { display: flex; align-items: center; gap: 8px; max-width: 100%; min-width: 0; height: 40px; padding: 0 12px; border-radius: 12px; background: var(--panel-2); color: var(--text); }\n.popbtn b { min-width: 0; max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--f-s); }\n.popbtn .chev { color: var(--mute); font-size: 12px; }\n.tilepop .card.lines { margin: 0; }\n/* 이 채팅 노트 › 소리: folder tiles (a tap takes a folder in or out, ✓ on the ones in) and the tracks taken, as chips */\n.ftiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 6px; width: 100%; }\n.ftile { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 8px 9px 8px 10px; border: 1px solid var(--line); border-radius: 12px; background: var(--panel-2); color: var(--text); text-align: left; cursor: pointer; transition: border-color .15s, background .15s; }\n.ftile .ic { flex: none; color: var(--mute); }\n.ftile > span { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }\n.ftile b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13.5px; font-weight: 600; }\n.ftile small { color: var(--mute); font-size: 11.5px; }\n.ftile .tick { flex: none; width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid var(--line); display: grid; place-items: center; font-style: normal; font-size: 11px; font-weight: 800; color: var(--accent-ink, #1a1a1a); }\n.ftile[aria-pressed=\"true\"] { border-color: var(--accent); background: var(--accent-soft); }\n.ftile[aria-pressed=\"true\"] .ic { color: var(--accent-text); }\n.ftile[aria-pressed=\"true\"] .tick { border-color: var(--accent); background: var(--accent); }\n.tchips { display: flex; flex-wrap: wrap; gap: 6px; width: 100%; }\n.tchip { display: inline-flex; align-items: center; gap: 2px; max-width: 100%; height: 32px; padding: 0 3px 0 12px; border-radius: 999px; border: 1px solid var(--line); background: var(--panel-2); color: var(--text); font-size: 13px; }\n.tchip > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.tchip > button { flex: none; width: 26px; height: 26px; border-radius: 50%; color: var(--mute); font-size: 16px; line-height: 1; }\n.tchip > button:hover { color: var(--text); background: var(--ghost); }\nbutton.tchip.add { gap: 4px; padding: 0 13px 0 10px; border-style: dashed; color: var(--accent-text); font-weight: 600; cursor: pointer; }\n.row.col .popbtn { width: 100%; justify-content: space-between; }\n.row.col .popbtn b { max-width: none; }\n/* 표정's 옷장: the costume worn, how many there are, and the tiles as the costume card's closet */\n.tilebtn.closetbtn small { flex: none; color: var(--mute); font-size: 12px; white-space: nowrap; }\n/* 표정 편집: the picture as it would be saved, on a checkerboard so what 누끼 took shows; a drop target */\n.ffix { margin-top: 4px; }\n.ffpic { display: grid; place-items: center; height: min(46vh, 380px); border-radius: 16px; border: 1px solid var(--line); overflow: hidden;\n  background-color: var(--panel-2); background-image: linear-gradient(45deg, var(--line) 25%, transparent 25%), linear-gradient(-45deg, var(--line) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, var(--line) 75%), linear-gradient(-45deg, transparent 75%, var(--line) 75%);\n  background-size: 18px 18px; background-position: 0 0, 0 9px, 9px -9px, -9px 0; }\n.ffpic { grid-template: minmax(0, 1fr) / minmax(0, 1fr); }\n.ffpic > button { width: 100%; height: 100%; padding: 0; background: transparent; cursor: zoom-in; }\n.ffpic img { display: block; width: 100%; height: 100%; object-fit: contain; }\n.ffpic .empty { padding: 10px 16px; border-radius: 12px; background: var(--panel); color: var(--mute); text-align: center; font-size: var(--f-s); line-height: 1.5; }\n.ffpic.dropping { outline: 2px dashed var(--accent); outline-offset: -6px; }\n.ffnote { margin: 8px 2px 0; min-height: 1.4em; color: var(--mute); font-size: var(--f-s); }\n.row:has(> .ffload) { container-type:inline-size; }\n@container (max-width: 340px) {\n  .ffload { gap:4px; flex:1; }\n  .ffload .btn.sm { padding:0 4px; flex:1 0 auto; }\n  .row:has(> .ffload) > .name { display:none; }\n}\n.tileshade { position: absolute; inset: 0; z-index: 5; background: rgba(0, 0, 0, .4); border-radius: inherit; }\n.tilepop { position: absolute; left: 10px; right: 10px; bottom: calc(10px + env(safe-area-inset-bottom)); z-index: 6; max-height: 64%; display: flex; flex-direction: column; border-radius: 18px; background: var(--panel); border: 1px solid var(--line); box-shadow: var(--pop); animation: drop .2s var(--ease); }\n.tilepop header { display: flex; align-items: center; gap: 8px; padding: 12px 14px 8px; }\n.tilepop header b { flex: 1; font-size: var(--f-m); }\n.tilescroll { overflow: auto; overscroll-behavior: contain; padding: 2px 14px 14px; }\n.tilescroll .grid.tiles { margin: 0; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 8px; }\n/* 이 채팅 노트 › 인물: the picked person's bar (the costume's picture, then 위 · 아래 as rows of chips) and the costume\n   tiles that come up over it. Not the selection bar's sideways scroll: it would cut off the tiles above it. */\n.libbar.notebar { display: flex; flex-wrap: wrap; align-items: stretch; gap: 8px; overflow: visible; margin-top: auto; }\n/* 수정 · 삭제 over the picture and the chips, the person's name beside them (a picked character's bar in the list) */\n.notebar .nbstate { flex: 1 0 100%; display: flex; gap: 10px; align-items: center; padding: 8px 10px; min-width: 0; box-sizing: border-box; background: var(--panel-2); color: var(--mute); font-size: var(--f-s); border-radius: 10px; }\n.notebar .nbstate input { flex: 1; min-width: 0; width: 0; padding: 3px; border: none; background: transparent; color: var(--text); font: inherit; }\n.notebar .nbacts { flex: 1 0 100%; display: flex; align-items: center; gap: 6px; }\n.notebar .nbacts b { flex: 1 1 auto; min-width: 0; padding: 0 4px; font-size: var(--f-s); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.notebar .nbacts .btn { flex: 0 0 auto; min-width: 72px; justify-content: center; }\n.notebar .nblayer { --offset: 0%; position: relative; flex: 0 0 clamp(90px, 24%, 128px); display: flex; padding: 3px; border-radius: 11px; background: var(--panel-2); }\n.notebar .nblayer.inner { --offset: 100%; }\n.notebar .nblayer::before { content: ''; position: absolute; inset: 3px auto 3px 3px; width: calc(50% - 3px); border-radius: 8px; background: var(--accent); transform: translateX(var(--offset)); }\n.notebar .nblayer span { position: relative; pointer-events: none; display: grid; place-items: center; flex: 1; min-width: 0; padding: 0; height: 26px; color: var(--mute); background: transparent; font-size: var(--f-s); font-weight: 600; white-space: nowrap; }\n.notebar .nblayer:not(.inner) span:first-child, .notebar .nblayer.inner span:last-child { color: var(--accent-ink); }\n.notebar .nbacts .nblayer ~ .btn { min-width: clamp(42px, 14%, 72px); padding-inline: 8px; }\n.notebar .nbchips button:disabled { opacity: .35; cursor: not-allowed; }\n@media (prefers-reduced-motion: no-preference) {\n  .notebar .nblayer.slide::before { animation: nbLayerMove 170ms ease-out; }\n  @keyframes nbLayerMove { from { transform: translateX(calc(100% - var(--offset))); } }\n}\n.notebar .nbpick { position: relative; flex: none; width: 76px; min-height: 84px; padding: 0; border-radius: 12px; overflow: hidden; background: linear-gradient(160deg, var(--pic-1), var(--pic-2)); background-size: cover; background-position: top center; color: #fff; }\n.notebar .nbpick em { position: absolute; top: 4px; right: 4px; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; background: rgba(0, 0, 0, .55); font-style: normal; font-size: 10px; }\n.notebar .nbpick span { position: absolute; left: 0; right: 0; bottom: 0; padding: 12px 4px 5px; background: linear-gradient(transparent, rgba(0, 0, 0, .85)); font-size: 11.5px; font-weight: 600; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.notebar .nbhalves { flex: 1; min-width: 0; display: grid; grid-template-rows: 1fr 1fr; gap: 6px; }\n.notebar .nbhalf { display: flex; align-items: center; gap: 4px; }\n.notebar .nbhalf > b { flex: none; width: 30px; padding: 0; text-align: center; color: var(--mute); font-size: 13px; }\n.notebar .nbchips { flex: 1; min-width: 0; display: flex; gap: 4px; }\n.notebar .nbchips button { flex: 1 1 0; min-width: 0; height: 36px; padding: 0 2px; border-radius: 10px; background: var(--panel-2); color: var(--text); font-size: 12.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.notebar .nbchips button.on { background: var(--accent); color: var(--accent-ink); }\n.notebar .nbpop { position: absolute; left: 0; right: 0; bottom: calc(100% + 8px); max-height: min(56dvh, 440px); display: flex; flex-direction: column; border-radius: 18px; background: var(--panel); border: 1px solid var(--line); box-shadow: var(--pop); animation: drop .2s var(--ease); }\n.notebar .nbpop header { display: flex; align-items: center; gap: 8px; padding: 12px 14px 8px; }\n.notebar .nbpop header b { flex: 1; padding: 0; font-size: var(--f-m); }\n.notebar .nbpop .btn { flex: none; order: 0; }\n.notebar .nbscroll { flex: 1 1 auto; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 2px 14px 14px; }\n.notebar .nbtiles { display: grid; grid-template-columns: repeat(3, 1fr); grid-auto-rows: auto; align-content: start; gap: 8px; }\n.notebar .nbtile { position: relative; aspect-ratio: 3 / 4; padding: 0; border-radius: 12px; overflow: hidden; background: linear-gradient(160deg, var(--pic-1), var(--pic-2)); background-size: cover; background-position: top center; color: #fff; }\n.notebar .nbtile.on { outline: 3px solid var(--accent); outline-offset: -3px; }\n.notebar .nbtile i { position: absolute; inset: 0 0 24px; display: grid; place-items: center; font-style: normal; font-size: 22px; font-weight: 700; color: var(--mute); }\n.notebar .nbtile span { position: absolute; left: 0; right: 0; bottom: 0; padding: 16px 4px 5px; background: linear-gradient(transparent, rgba(0, 0, 0, .85)); font-size: 12px; font-weight: 600; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.grid.tiles .pic { background-size: cover; background-position: top center; }\n.grid.tiles .item b { font-size: var(--f-s); }\n.grid.tiles .pic.word { font-size: var(--f-m); font-weight: 600; }\n.btn.more { width: 100%; justify-content: center; margin-top: 12px; }\n/* home: four across, a tile is an icon and a name */\n.tiles { grid-template-columns: repeat(4, 1fr); gap: 8px; }\n.tile { min-height: 84px; padding: 12px 4px 10px; gap: 6px; justify-items: center; align-content: center; text-align: center; }\n.tile .ic { margin: 0; }\n.tile b { font-size: 12.5px; line-height: 1.25; white-space: normal; word-break: keep-all; }\n.tile span { display: none; }\n@media (min-width: 560px) { .tile b { font-size: 14px; } .tile span { display: block; } }\n.links { grid-template-columns: repeat(3, 1fr); }\n.links .tile { justify-content: flex-start; text-align: left; padding: 10px 12px; min-height: 0; }\n.links .tile b { white-space: nowrap; font-size: 13px; }\n/* a list screen is the list: its tool row stays in place while the tiles scroll */\n#page .bar { position: sticky; top: 58px; z-index: 4; margin: 0 -16px 12px; padding: 8px 16px; background: color-mix(in srgb, var(--bg) 90%, transparent); backdrop-filter: blur(10px); }\n.sheet .bar { position: sticky; top: 0; z-index: 2; padding: 8px 0; margin: 0 0 4px; background: var(--bg); }\n/* the floating viewer's cards */\n.fv { width: 230px; }\n.mini .round[aria-pressed=\"true\"] { background: var(--accent); color: var(--accent-ink); }\n.fvcard { display: grid; gap: 10px; padding: 10px; border-top: 1px solid var(--line); max-height: 44dvh; overflow: auto; font-size: var(--f-s); }\n.q { display: grid; gap: 4px; }\n.q > span { color: var(--mute); }\n.q .ctl { justify-content: space-between; color: var(--text); }\n.q select { width: 100%; max-width: none; }\n.q input[type=\"range\"] { flex: 1; width: auto; min-width: 0; }\n.q .seg { width: 100%; }\n/* with a card open the picture gives way, so the chat stays in view */\n.fv.has-card .fvpic { aspect-ratio: 16 / 8; }\n.fv.has-card .fvpic .over { bottom: 40px; }\n.fvcard .chips { flex-wrap: nowrap; gap: 4px; }\n.fvcard .btn.sm { padding: 0 8px; }\n.bar { flex-wrap: nowrap; }\n.bar .find { flex: 1 1 60px; }\n.bar .new-folder {flex:none;gap:5px;align-items:center}\n.bar:has(.new-folder) {container-type:inline-size}\n@container (max-width:650px) {\n  .bar .new-folder span {display:none}\n  .bar .new-folder {padding:0;width:38px;justify-content:center}\n  .bar .btn {padding-inline:8px}\n}\n@container (max-width:340px) {\n  .bar .find > svg {display:none}\n  .bar .find {padding-inline:8px;gap:3px}\n}\n.bar .seg button { padding: 0 8px; }\n/* the deck: button rows at the bottom, cards above */\n.fv { width: 252px; position: relative; }\n.fv > .grip { z-index: 2; opacity: .5; }\n.mini { border-top: 1px solid var(--line); cursor: grab; touch-action: none; }\n.fv > .mini:first-of-type { border-top: 0; }\n.vrow { display: flex; border-top: 1px solid var(--line); }\n.vbtn { flex: 1; min-width: 0; display: grid; justify-items: center; gap: 2px; padding: 7px 0 6px; color: var(--mute); font-size: 10.5px; white-space: nowrap; }\n.vbtn:hover { background: var(--panel-2); }\n.vbtn[aria-pressed=\"true\"] { color: var(--accent-text); background: var(--accent-soft); }\n.fvcard { border-top: 0; border-bottom: 0; }\n.fvpic + .fvcard { border-top: 1px solid var(--line); }\n.cast { grid-template-columns: repeat(3, 1fr); gap: 8px; }\n.cast .item b { font-size: var(--f-s); }\n.cast .item span:last-child { font-size: 10.5px; }\n/* a confirmation is a small sheet, the same one everywhere */\n.sheet.small { top: auto; max-height: 60dvh; }\n@media (min-width: 900px) { .sheet.small { top: 0; max-height: none; } }\n.sheet footer .btn { flex: 1; justify-content: center; }\n.fv { width: 264px; }\n.vbtn { font-size: 10px; letter-spacing: -.2px; }\n/* home: twelve tiles, three across */\n.tiles.home { grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 16px; }\n.tiles.home .tile { min-height: 98px; }\n.tiles.home .tile b { font-size: 14px; white-space: nowrap; }\n.tiles.home .tile span { display: block; font-size: 11px; }\n/* 크게 보기 */\n.zoom .stage { touch-action: none; padding-top: env(safe-area-inset-top); }\n.swipehint { text-align: center; margin: 6px 0; color: #cfc6b3; }\n.reader .vrow { border-top-color: rgba(255, 255, 255, .12); padding-bottom: env(safe-area-inset-bottom); }\n.reader .vbtn { color: #e9e2d2; font-size: 11px; padding: 10px 0; }\n/* the reply's lines, all of them, inside the voice card */\n.fvlines { margin: 0; background: var(--bg); }\n.fvlines .hit { padding: 9px 10px; font-size: var(--f-s); }\n.fvlines .hit.cur { border-left: 3px solid var(--accent); }\n/* with the picture folded, the open card gets its room */\n.fv:not(:has(.fvpic)) .fvcard { max-height: 62dvh; }\n.quota { display: grid; grid-template-columns: 1fr auto; gap: 6px 10px; align-items: center; width: 100%; padding: 10px 12px; border-radius: var(--r-ctl); background: color-mix(in srgb, var(--bg) 55%, transparent); text-align: left; }\n.quota span { font-size: var(--f-s); color: var(--mute); }\n.quota b { font-size: var(--f-l); color: var(--accent-text); }\n.quota .seek { grid-column: 1 / -1; height: 7px; }\n.quota em { grid-column: 1 / -1; font-style: normal; font-size: 11px; color: var(--mute); }\n/* a library's selection and its actions */\n.item.on .pic { outline: 3px solid var(--accent); outline-offset: -3px; }\n.item .check { position: absolute; top: 6px; right: 6px; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font-style: normal; font-size: 12px; background: var(--bg); border: 2px solid var(--text); color: var(--accent-ink); }\n.item.on .check { background: var(--accent); border-color: var(--accent); }\n.libbar { position: sticky; bottom: 12px; z-index: 4; display: flex; align-items: center; gap: 6px; margin-top: 14px; padding: 8px; border-radius: 16px; background: var(--panel); border: 1px solid var(--line); box-shadow: var(--pop); overflow-x: auto; scrollbar-width: none; }\n.libbar b { flex: 1; min-width: 56px; padding: 0 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--f-s); }\n.libbar .btn { flex: none; }\n.sheet .libbar { bottom: 0; }\n/* the selected name on its own line, every action visible under it */\n.libbar { flex-wrap: wrap; overflow: visible; }\n.libbar b { flex: 1 0 100%; padding: 2px 6px 0; }\n.libbar .btn { flex: 1 1 auto; justify-content: center; }\n/* ⋯ sits on the name line; the actions fill the line under it */\n.libbar b { flex: 1 0 calc(100% - 60px); }\n.libbar .btn[aria-label] { order: 1; flex: 0 0 auto; height: 28px; }\n.libbar .btn:not([aria-label]) { order: 2; }\n/* 스타일 also has 🔍 (its 참고컷 large) on the name line, left of ⋯ */\n.libbar:has(> .btn[aria-label=\"크게 보기\"]) b { flex-basis: calc(100% - 104px); }\n/* a second line of actions under the first, named at its left (목소리: how a voice is picked for the one chosen) */\n.libbar .barbreak { order: 3; flex: 1 0 100%; height: 0; margin: 1px 0; border-top: 1px solid var(--line); }\n.libbar .barrow { order: 4; flex: 0 0 auto; padding: 0 4px 0 6px; font-style: normal; font-size: var(--f-s); color: var(--mute); }\n.libbar .btn.low { order: 4; padding: 0 7px; }\n/* 활성화: 스위치 하나. 켜져 있으면 점에 불이 들어오고, 꺼지면 점도 글자도 회색 */\n.btn.onoff::before { content: ''; flex: none; width: 9px; height: 9px; border-radius: 50%; background: var(--ok); box-shadow: 0 0 0 3px color-mix(in srgb, var(--ok) 24%, transparent); }\n.btn.onoff[aria-pressed=\"false\"] { color: var(--mute); }\n.btn.onoff[aria-pressed=\"false\"]::before { background: transparent; box-shadow: inset 0 0 0 2px var(--mute); }\n/* a scope switch takes its own line so the search box keeps its width */\n.bar { flex-wrap: wrap; }\n.bar .seg { order: 3; flex: 1 0 100%; }\n/* A tab that holds several views (전체 · 폴더별, 성별: 여 · 남) says the one on show and ▾; pressed again while it is the\n   tab on, its views drop down under the tabs, and one chosen takes them back up. Every list's tabs are these. */\n.seg .chev { margin-left: 5px; font-size: 11px; opacity: .75; }\n.bar .segdrop { order: 4; flex: 1 0 100%; display: flex; gap: 4px; padding: 3px; margin-top: -4px; border-radius: var(--r-ctl); background: var(--panel-2); animation: drop .16s ease-out; }\n.segdrop button { flex: 1; min-height: 34px; padding: 0 12px; border-radius: 9px; color: var(--mute); white-space: nowrap; }\n.segdrop button[aria-pressed=\"true\"] { background: var(--accent-soft); color: var(--text); font-weight: 600; }\n/* a row the plugin has not wired yet (src/ui2): drawn, and plainly not live */\n.row.locked { opacity: .42; pointer-events: none; }\n.row.locked .name > span:first-child::after { content: \" · 준비 중\"; font-size: 11px; color: var(--mute); }\n/* a row that needs another switch on first: drawn, and not changeable */\n.row.gated { opacity: .42; pointer-events: none; }\n/* Size all four rows in the first layout, including when the detached settings window opens again. */\nmain:has(> #page > .homewrap) { display:flex; flex-direction:column; }\nmain:has(> #page > .homewrap) > .top { flex:none; }\n#page:has(> .homewrap) { display:flex; flex:1 0 auto; }\n.homewrap { display:flex; flex-direction:column; flex:1; min-width:0; padding-bottom:20px; }\n.homewrap > .status { flex:none; }\n.tiles.home { flex:1 0 422px; max-height:630px; grid-auto-rows:minmax(98px,1fr); }\n.quota.wait b { color: var(--mute); }\n/* a list item's own picture fills its tile */\n.item .pic { background-size: cover; background-position: center; }\n\n/* Every tile carries its words inside it, on a shade at the foot of the picture (the deck's tiles do): set under the\n   picture, a name and a line made each tile half again as tall and the grid twice as long. One rule for every list\n   (배경, 캐릭터, 갤러리, 목소리, 음악, 효과음, 스타일) and the pickers (이 채팅 노트's styles). */\n.item { position: relative; display: block; }\n/* (the picture is a span too: the old pull-up of the line under the name lifted it into the row above) */\n.item > .pic { margin: 0; }\n.item .pic::after { content: \"\"; position: absolute; left: 0; right: 0; bottom: 0; height: 58%; background: linear-gradient(transparent, rgba(0, 0, 0, .8)); pointer-events: none; }\n.item.add .pic::after, .item .pic.word::after { display: none; }\n.item > b, .item > span:not(.pic) { position: absolute; left: 8px; right: 8px; margin: 0; pointer-events: none; color: #fff; text-shadow: 0 1px 3px rgba(0, 0, 0, .9); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.item > b { bottom: 22px; font-size: 12.5px; font-weight: 700; line-height: 16px; }\n.item > b:last-child { bottom: 8px; }\n.item > span:not(.pic) { bottom: 7px; font-size: 11px; line-height: 14px; color: rgba(255, 255, 255, .78); }\n/* the ▶ sits at the foot too: the words stop short of it */\n.item:has(.play) > b, .item:has(.play) > span:not(.pic) { right: 42px; }\n/* a chip at the tile's top right: what kind it is (a style's model: V5 in the theme's colour, V4.5 in its opposite on\n   the colour wheel, a little see-through). A style's ⤢ (its 참고컷 large) sits at the bottom right, always there,\n   faint, so the name keeps its whole width and a long one just runs under it. A style has no line under its name,\n   so the name takes the bottom line itself. */\n.item .corner { position: absolute; top: 6px; right: 6px; z-index: 1; height: 20px; padding: 0 7px; border-radius: 999px; font-size: 10.5px; line-height: 20px; font-style: normal; font-weight: 700; background: rgba(0, 0, 0, .62); color: #fff; }\n.item:has(> .pic > .corner) > b:has(+ span:empty) { bottom: 8px; }\n.item .zoom.peek { top: auto; bottom: 4px; right: 4px; width: 26px; height: 26px; border-radius: 8px; font-size: 13px; background: rgba(0, 0, 0, .22); color: rgba(255, 255, 255, .72); }\n.item .zoom.peek:hover { background: rgba(0, 0, 0, .5); color: #fff; }\n.item .corner[data-kind=\"V5\"] { background: var(--accent); background: hsl(from var(--accent) h s l / .78); color: var(--accent-ink); }\n.item .corner[data-kind=\"V4.5\"] { background: rgba(79, 127, 232, .78); background: hsl(from var(--accent) calc(h + 180) s l / .78); color: var(--accent-ink); }\n/* a picture being drawn now turns in its chip (감정 에셋 › 표정); the ones waiting their turn say 대기 n, still */\n.item .corner:has(~ .check) { top: 32px; left: 5px; right: auto; }\n.shot-state { display: inline-flex; gap: 5px; align-items: center; font-size: var(--f-s); color: var(--accent); }\n.item .corner[data-kind=\"그리는 중\"] { display: inline-flex; align-items: center; gap: 5px; background: var(--accent); color: var(--accent-ink); }\n.item .corner[data-kind=\"그리는 중\"]::before, .shot-state[data-kind=\"그리는 중\"]::before { content: ''; width: 9px; height: 9px; border-radius: 50%; border: 2px solid color-mix(in srgb, currentColor 30%, transparent); border-top-color: currentColor; animation: playspin .75s linear infinite; }\n@media (prefers-reduced-motion: reduce) { .item .corner[data-kind=\"그리는 중\"]::before, .shot-state[data-kind=\"그리는 중\"]::before { animation: none; } }\n/* the new-item tile and a folder say what they are in the middle, in the list's own colours */\n.item.add > b, .item.add > span:not(.pic) { color: var(--text); text-shadow: none; }\n.item.add > span:not(.pic) { color: var(--mute); }\n.grid { gap: 8px; }\n\n/* 캐릭터 시트 › 외형 · the costume card. The picture is the card's backdrop: it fills the left and fades into the\n   panel, and the name, 언제 입을까 and the 옷장 strip sit on it. The overlay keeps white words readable on any picture,\n   so they stay white in the light theme too. A tap on the bare picture shows it whole (the card shows a slice). */\nsection.bare { margin-top: 12px; }\n.costume { position: relative; isolation: isolate; overflow: hidden; display: grid; grid-template-columns: minmax(0, 1fr) auto auto; grid-template-rows: 1fr auto; column-gap: 8px; min-height: 132px; padding: 12px; border-radius: var(--r-card); background: var(--panel); }\n/* The picture fades out a long way, under the columns beside, and darkens as it goes, so it meets the panel without\n   an edge (it stopped short of them, a lighter band, then the panel) */\n.costume .cpic { position: absolute; z-index: -1; left: 0; top: 0; bottom: 0; width: 78%; background: linear-gradient(160deg, var(--pic-1), var(--pic-2)); background-size: cover; background-position: center 18%;\n  -webkit-mask-image: linear-gradient(90deg, #000 38%, rgba(0, 0, 0, .45) 72%, transparent); mask-image: linear-gradient(90deg, #000 38%, rgba(0, 0, 0, .45) 72%, transparent); }\n.costume .cpic::after { content: \"\"; position: absolute; inset: 0; background: linear-gradient(90deg, rgba(0, 0, 0, .45), rgba(0, 0, 0, .12) 40%, rgba(0, 0, 0, .5)), linear-gradient(0deg, rgba(0, 0, 0, .35), transparent 55%); }\n/* The black foot the picture's buttons sit on runs the whole width and thins out to the right, under the columns\n   too: drawn on the picture's column alone, it ended in a hard corner beside 그림 빼기 */\n.costume::before { content: \"\"; position: absolute; z-index: 0; left: 0; right: 0; bottom: 0; height: 58px; pointer-events: none; background: linear-gradient(0deg, rgba(0, 0, 0, .92), rgba(0, 0, 0, .55) 60%, rgba(0, 0, 0, 0));\n  -webkit-mask-image: linear-gradient(90deg, #000 50%, rgba(0, 0, 0, .35) 80%, transparent); mask-image: linear-gradient(90deg, #000 50%, rgba(0, 0, 0, .35) 80%, transparent); }\n.costume .cpicbtn { position: absolute; z-index: 0; left: 0; top: 0; bottom: 0; width: 60%; padding: 0; border: 0; border-radius: 0; background: none; cursor: zoom-in; }\n.costume .ct { grid-area: 1 / 1; position: relative; z-index: 1; min-width: 0; display: flex; flex-direction: column; pointer-events: none; }\n.costume .ct > * { pointer-events: auto; }\n.costume .nrow { display: flex; align-items: center; gap: 6px; }\n.costume .field { max-width: none; border-color: rgba(255, 255, 255, .14); background: rgba(0, 0, 0, .34); color: #fff; text-shadow: 0 1px 3px rgba(0, 0, 0, .8); }\n.costume .field::placeholder { color: rgba(255, 255, 255, .6); }\n.costume .cname { flex: 1; min-width: 0; height: 34px; padding: 0 8px; font-size: 16px; font-weight: 700; }\n.costume .cwhen { flex: 1; min-height: 50px; height: auto; margin: 6px 0 4px; padding: 6px 8px; resize: none; font-size: 13px; line-height: 1.4; color: #e6ddd2; }\n/* The picture's buttons are its foot, a black fade to the card's left and bottom edges, always there */\n.costume .pmenu { grid-area: 2 / 1; position: relative; z-index: 1; height: 46px; margin: 0 0 -12px -12px; display: flex; align-items: center; gap: 5px; padding: 4px 0 0 12px; }\n.costume .pmenu button { flex: 1; min-width: 0; height: 34px; padding: 0 2px; border: 1px solid rgba(255, 255, 255, .16); border-radius: 10px; background: rgba(255, 255, 255, .1); color: #fff; font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.costume .pmenu button:hover { background: rgba(255, 255, 255, .2); }\n.costume .pmenu .bad { color: #ff9aab; }\n.costume .pmenu button:disabled { opacity: .4; }\n/* The right edge, halved: 옷장 (a shirt over how many costumes) above, 크게 보기 (a magnifier over its words) below */\n.costume .cside { grid-area: 1 / 3 / 3; position: relative; z-index: 1; width: 66px; display: flex; flex-direction: column; gap: 7px; }\n.costume .czoom { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; padding: 0 4px; border-radius: 12px; background: var(--panel-2); color: var(--text); font-size: 12.5px; font-weight: 600; line-height: 1.25; cursor: zoom-in; }\n.costume .czoom:hover { background: color-mix(in srgb, var(--text) 8%, var(--panel-2)); }\n.costume .closet { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; padding: 0; border-radius: 12px; background: var(--panel-2); color: var(--text); }\n.costume .closet b { font-size: 13.5px; font-weight: 700; }\n.costume .closet small, .costume .czoom small { font-size: 11.5px; color: var(--mute); white-space: nowrap; }\n.costume .closet:hover { background: color-mix(in srgb, var(--text) 8%, var(--panel-2)); }\n.costume .closet[aria-expanded=\"true\"] { background: color-mix(in srgb, var(--accent) 22%, var(--panel-2)); color: var(--accent-text); }\n/* + 추가 · ○ 기본 · 삭제: one column, big enough for a thumb */\n.costume .cacts { grid-area: 1 / 2 / 3; position: relative; z-index: 1; width: 84px; display: flex; flex-direction: column; justify-content: center; gap: 7px; }\n.costume .cacts button { height: 36px; padding: 0 8px; border-radius: 10px; background: var(--panel-2); color: var(--text); font-size: 13.5px; font-weight: 600; white-space: nowrap; }\n.costume .cacts .bad { color: var(--bad); }\n.costume .cacts button:disabled { opacity: .35; }\n.costume .deft { display: flex; align-items: center; justify-content: center; gap: 6px; }\n.costume .deft b { flex: none; width: 12px; height: 12px; border-radius: 50%; border: 2px solid var(--mute); box-sizing: border-box; }\n.costume .deft.on { background: color-mix(in srgb, var(--accent) 22%, var(--panel-2)); color: var(--accent-text); }\n.costume .deft.on b { border-color: var(--accent); background: radial-gradient(circle, var(--accent) 45%, transparent 50%); }\n/* A phone: the picture's four buttons run under the whole card, the side columns stop above them */\n@media (max-width: 520px) {\n  .costume .cacts { grid-area: 1 / 2; width: 72px; gap: 5px; }\n  .costume .cacts button { height: 32px; font-size: 13px; }\n  .costume .cside { grid-area: 1 / 3; width: 62px; gap: 5px; }\n  .costume .pmenu { grid-area: 2 / 1 / 3 / 4; margin: 4px -12px -12px; padding: 4px 12px 0; }\n  /* the four buttons run the whole width here, so the black under them does too, all the way */\n  .costume::before { -webkit-mask-image: none; mask-image: none; }\n}\n/* 불러오기 · 로어북 · 내 파일 · 에셋 · 말로: a label and four chips, one line on a phone */\n.fillrow { display: flex; align-items: center; gap: 6px; margin: 10px 0 2px; }\n.fillrow .flabel { flex: none; margin: 0 4px 0 2px; color: var(--mute); font-size: var(--f-s); font-weight: 600; }\n.fillrow button { flex: 1 1 0; min-width: 0; height: 34px; padding: 0 6px; border-radius: 999px; border: 1px solid var(--line); background: var(--panel); color: var(--text); font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.fillrow .pri { border-color: transparent; background: var(--accent-soft); color: var(--accent-text); }\n@media (max-width: 420px) { .fillrow:has([data-act=\"단브루 외형 불러오기\"]) { gap:3px } .fillrow:has([data-act=\"단브루 외형 불러오기\"]) button {padding:0 2px;font-size:12px} }\n@media (max-width: 355px) { .fillrow:has([data-act=\"단브루 외형 불러오기\"]) .flabel {display:none} }\n/* 옷장's tiles: tall like the costume pictures, 기본 at the top left, ⤢ (look, not pick) at the top right */\n.closet-entry { position: relative; min-width: 0; }\n.closet-entry > .item { width: 100%; }\n.closet-tools { position: absolute; top: 5px; right: 5px; display: grid; gap: 3px; }\n.closet-tools button { display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border-radius: 8px; background: rgba(0,0,0,.64); color: #fff; }\n.closet-tools button:hover, .closet-tools button:focus-visible { background: var(--accent); color: var(--accent-ink); }\n.closet-tools button:last-child[data-act*=\"삭제\"]:hover { background: #af3333; color: white; }\n.closet-tools [data-zoom] { cursor: zoom-in; }\n.closet-tools svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }\n.grid.tiles.closet .pic { aspect-ratio: 3 / 4; background-size: cover; background-position: top center; }\n.item .zoom { position: absolute; top: 6px; right: 6px; z-index: 2; width: 30px; height: 30px; display: grid; place-items: center; border-radius: 9px; background: rgba(0, 0, 0, .58); color: #fff; font-style: normal; font-size: 15px; font-weight: 700; line-height: 1; cursor: zoom-in; }\n.item .zoom:hover { background: rgba(0, 0, 0, .82); }\n.item .badge { position: absolute; top: 6px; left: 6px; height: 20px; padding: 0 7px; border-radius: 999px; background: var(--accent); color: var(--accent-ink); font-size: 10.5px; line-height: 20px; font-style: normal; font-weight: 700; }\n/* short fields side by side, a name over each (키 · 나이 · 가슴, the body parts two by two) */\n.row.group { display: grid; grid-template-columns: repeat(var(--cols, 3), minmax(0, 1fr)); align-items: end; gap: 8px; padding: 10px 14px 12px; }\n.row.group .gcell { display: flex; flex-direction: column; gap: 6px; min-width: 0; }\n.row.group .gcell > span { font-size: var(--f-s); color: var(--text); }\n.row.group[data-id=\"drawDetails\"] { padding-block: 10px; gap: 0; }\n.row.group[data-id=\"drawDetails\"] .gcell { flex-direction: row; align-items: center; justify-content: space-between; gap: 3px; }\n.row.group[data-id=\"drawDetails\"] .gcell + .gcell { margin-left: 8px; padding-left: 8px; border-left: 1px solid var(--line); }\n@media (max-width: 400px) {\n  .row.group[data-id=\"drawDetails\"] .gcell { flex-direction: column; }\n}\n.row.group .field, .row.group select { width: 100%; max-width: none; }\n.advrows > .row.group:first-child { border-top: 1px solid var(--line); }\n/* 외형's tag fields: one box each the width of the card, its name small in the top left corner and the tags under it,\n   growing line by line as they are typed (a one-line input cut them off at a few words). A 고정 switch sits in the\n   top right corner. Short ones (키 · 나이 · 가슴) are the same box side by side. */\n.row.tbrow { display: block; min-height: 0; padding: 8px 14px 6px; border-top: 0; }\n.row:not(.tbrow):not(.tbside) + .row.tbrow { border-top: 1px solid var(--line); padding-top: 12px; }\n.card > .row.tbrow:first-child { padding-top: 12px; }\n.card > .row.tbrow:last-child, .advrows > .row.tbrow:last-child { padding-bottom: 12px; }\n.row.group.tbgroup { align-items: stretch; row-gap: 14px; padding: 8px 14px 6px; border-top: 0; }\n.row:not(.tbrow):not(.tbgroup):not(.tbside) + .row.tbgroup { border-top: 1px solid var(--line); padding-top: 12px; }\n.card > .row.tbgroup:last-child, .advrows > .row.tbgroup:last-child, .row.tbgroup:has(+ .adv) { padding-bottom: 12px; }\n/* 원작 · 성별: the box takes what the choice leaves; the choice keeps its name beside it. */\n.row.tbside { display: flex; flex-wrap: wrap; align-items: stretch; gap: 8px; min-height: 0; padding: 12px 14px 5px; }\n.row.tbside > .tbox { flex: 1 1 80px; }\n.row.tbside > .tbctl { display: flex; align-items: center; gap: 8px; flex: none; }\n.row.tbside > .tbctl > .tbctlname { font-size: var(--f-s); color: var(--text); white-space: nowrap; }\n.row.tbside > .tbctl > .tbctlname[data-say] { cursor: help; text-decoration: underline dotted; text-underline-offset: 3px; }\n.row.tbside > .say { flex-basis: 100%; margin: 0 2px; }\n.row.tbside > .tbctl .seg button { padding-inline: 10px; }\n.tbgroup[style*=\"--cols:4\"] .tbox { padding-inline: 8px; }\n.tbgroup[style*=\"--cols:4\"] .tbox > .tbname { left: 5px; max-width: calc(100% - 10px); }\n/* The name sits on the box's top-left border, cutting the line as a legend does: always readable, never under the\n   tags, and it costs no line inside. 고정 sits the same way on the top-right border. */\n.tbox { --lh: 20px; position: relative; display: flex; flex-direction: column; min-width: 0; padding: 9px 11px 8px; container-type: inline-size; border: 1px solid var(--line); border-radius: var(--r-ctl); background: var(--panel-2); cursor: text; transition: border-color .15s; }\n.tbox:focus-within { border-color: var(--accent); }\n.tbox > .tbname { position: absolute; z-index: 2; pointer-events: none; top: -7px; left: 7px; max-width: calc(100% - 14px); padding: 0 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 10.5px; font-weight: 600; line-height: 13px; color: var(--mute); background: linear-gradient(var(--panel) 50%, var(--panel-2) 50%); transition: color .15s; }\n.tbox > .tbarea, .tbox > select { position: relative; z-index: 1; }\n.tbox > button.tbname { pointer-events: auto; cursor: pointer; color: var(--accent-text); border: 0; border-radius: 4px; padding-block: 4px; top: -11px; }\n.link-preview { position: absolute; z-index: 45; width: min(304px, calc(100% - 20px)); padding: 12px; border: 1px solid var(--line); border-radius: 14px; background: var(--panel); box-shadow: 0 6px 24px #0006; color: var(--text); font-size: 13px; }\n.link-preview b { color: var(--accent-text); overflow-wrap: anywhere; }\n.link-preview p { margin: 7px 0 10px; line-height: 1.5; max-height: 22dvh; overflow: auto; overflow-wrap: anywhere; }\n.link-preview .acts { display: flex; justify-content: flex-end; gap: 6px; }\n.tbox:focus-within > .tbname { color: var(--accent-text); }\n/* An empty box keeps one line (its example would size it); typing shows the example whole. */\n.tbox > .tbarea:placeholder-shown:not(:focus) { field-sizing: fixed; height: var(--lh); min-height: 0; white-space: nowrap; text-overflow: ellipsis; }\n.tbox:has(> .tblock) > .tbarea:placeholder-shown:not(:focus) { height: calc(var(--lh) * 3); white-space: pre-wrap; }\n.tbox > .tbname[data-say] { pointer-events: auto; cursor: help; text-decoration: underline dotted; text-underline-offset: 3px; }\n.tbox .tbarea, .tbox > select, .tbox > input { display: block; width: 100%; max-width: none; min-width: 0; margin: 0; padding: 0; border: 0; border-radius: 0; background: transparent; color: var(--text); font-size: 14px; outline: none; }\n.tbox .tbarea { min-height: var(--lh); height: auto; line-height: var(--lh); resize: none; overflow: hidden; field-sizing: content; }\n/* A choice: its own small mark, the native arrow took a third of a narrow box. */\n.tbox > select { flex: 1; height: var(--lh); padding-right: 10px; font-size: 13px; cursor: pointer; appearance: none; -webkit-appearance: none; }\n.tbox:has(> select)::after { content: \"\"; position: absolute; right: 7px; top: 50%; width: 5px; height: 5px; margin-top: -4px; border: solid var(--mute); border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); pointer-events: none; }\n.tbox > input { height: 21px; }\n/* 직접 입력 under a choice (가슴 · 성기): the choice keeps its one line, the typed tags go under a dashed rule */\n.tbox:has(> .tbarea.free) > select { flex: none; }\n.tbox:has(> .tbarea.free)::after { top: calc(9px + var(--lh) / 2); }\n.tbox > .tbarea.free { margin-top: 5px; padding-top: 5px; border-top: 1px dashed var(--line-2, var(--mute)); }\n/* four across on a phone leave 직접 입력 no room for its own name: a typed one takes two places */\n@media (max-width: 480px) { .tbgroup[style*=\"--cols:4\"] > .tbox:has(> .tbarea.free) { grid-column: span 2; } }\n/* 고정: the name and the switch share a top line, the tags under it. */\n/* 고정: a small lock on the top border (it takes no room from the tags); lit when on. */\n.tbox > .tblock { position: absolute; z-index: 3; top: -8px; right: 6px; display: flex; align-items: center; gap: 3px; height: 16px; padding: 0 6px; border: 1px solid var(--line); border-radius: 999px; background: var(--panel-2); color: var(--mute); font-weight: 600; font-size: 10.5px; line-height: 1; cursor: pointer; }\n.tbox > .tblock[aria-checked=\"true\"] { border-color: var(--accent); background: var(--accent); color: var(--accent-ink, #1a1a1a); }\n.tbox:has(> .tblock) > .tbname { max-width: calc(100% - 66px); }\n@container (max-width: 110px) { .tbox > .tblock > span { display: none; } }\n.tbox:has(> .tblock) > .tbname { max-width: calc(100% - 40px); }\n@container (min-width: 111px) { .tbox:has(> .tblock) > .tbname { max-width: calc(100% - 66px); } }\n/* 상의 · 하의 · 소품: room for a whole outfit. */\n.tbox:has(> .tblock) > .tbarea { min-height: calc(var(--lh) * 3); }\n.row.tbrow > .say, .row.tbrow > .under { margin: 6px 2px 0; }\nh2 .h2note { margin-left: 6px; font-style: normal; font-weight: 400; color: var(--accent-text); }\n/* a tile with no picture shows what it is (a song's feel) where its letter would be: small, up top, clear of the name */\n.item .pic .blurb { position: absolute; left: 8px; right: 8px; top: 9px; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 5; overflow: hidden; font-style: normal; font-size: 11.5px; font-weight: 500; line-height: 1.45; text-align: left; color: color-mix(in srgb, var(--text) 78%, transparent); word-break: keep-all; overflow-wrap: anywhere; }\n.item:has(.corner) .pic .blurb, .item:has(.tag) .pic .blurb { top: 30px; -webkit-line-clamp: 4; }\n/* 선택 모드's 전체 (tick all / untick all) sits at the end of the bar's first line, where a picked item's ⋯ is */\n.libbar b:has(~ [data-all]) { flex: 1 0 calc(100% - 84px); }\n/* 활성화 is on that first line too: the name gives it room (beside ⋯, or beside 수정 where there is no ⋯), and in\n   선택 모드 the count does, beside 전체 */\n.libbar b:has(+ .onoff.up) { flex-basis: calc(100% - 152px); }\n.libbar b:has(+ .onoff.up):has(~ [data-all]) { flex-basis: calc(100% - 176px); }\n.libbar .btn.onoff.up { order: 1; flex: 0 0 auto; height: 28px; }\n/* 캐릭터 (editup): 수정 is on the name line too, between 활성화 and ⋯ */\n.libbar.editup .btn.pri { order: 1; flex: 0 0 auto; height: 28px; }\n.libbar.editup b, .libbar.editup b:has(+ .onoff.up) { flex-basis: calc(100% - 176px); }\n.libbar .btn[data-all] { min-width: 64px; }\n/* and ⋯ after 전체, where a picked item has it */\n.libbar.more b:has(~ [data-all]) { flex-basis: calc(100% - 126px); }\n.libbar.more b:has(+ .onoff.up):has(~ [data-all]) { flex-basis: calc(100% - 218px); }\n/* (선택 모드's tick is at the tile's top right: the words stop short of it) */\n.item:has(.check) .pic .blurb { right: 34px; }\n\n.og-tools {position:relative;flex:none}\n.og-tools [data-og-start] {display:none;position:absolute;top:calc(100% + 1px);left:50%;transform:translateX(-50%);height:20px;padding:0 9px;border-radius:999px;background:var(--panel-2);color:var(--accent-text);font-size:12px;font-weight:600;line-height:1;white-space:nowrap}\n.og-tools [aria-pressed=true]+[data-og-start] {display:block}\n.og-tools [data-og-start]:hover {background:var(--accent);color:var(--accent-ink)}\n.og-head>div {flex:1;min-width:0}\n.og-head button {flex:none}\n.og-restore {flex:none;padding:12px 16px;background:var(--panel);border-bottom:1px solid var(--line)}\n.og-restore p {margin:0 0 10px;max-height:18dvh;overflow:auto;white-space:pre-wrap}\n.og-restore b {color:var(--accent-text)}\n.og-restore>div {display:flex;gap:8px}\n.og-restore .btn {flex:1;justify-content:center}\n[data-say] {cursor:help}\n[data-say]:focus-visible,.og-root :focus-visible {outline:2px solid var(--accent);outline-offset:2px}\n.og-current>span:first-child,.og-current.tbname,.og-current.tbctlname {color:var(--accent-text)}\n.og-root {position:fixed;z-index:80;inset:6dvh 0 0;margin:0;border:0;border-radius:22px 22px 0 0;width:100%;max-width:none;height:94dvh;max-height:none;padding:0;background:var(--bg);color:var(--text);font:inherit;word-break:keep-all;overflow-wrap:anywhere}\n.og-root[open] {display:flex;flex-direction:column;animation:og-enter .28s var(--ease)}\n.og-root::backdrop {background:var(--shade)}\n@keyframes og-enter {from {transform:translateY(100%)}}\n@keyframes og-enter-side {from {transform:translateX(100%)}}\n.og-head,.og-bottom,.og-range,.og-list,.og-talk>div,.og-edit,.og-track,.og-profile,.og-chat,.og-tags,.og-sample {display:flex;align-items:center;gap:9px}\n.og-head {flex:none;padding:14px 16px 10px;justify-content:space-between}\n.og-head small,.og-head strong {display:block}\n.og-head small,.og-talk small,.og-bottom {font-size:12px;color:var(--mute)}\n.og-head strong {font-size:var(--f-l);margin-top:2px}\n.og-body {padding:16px 16px calc(16px + env(safe-area-inset-bottom));overflow:auto;overscroll-behavior:contain;min-width:0;scrollbar-width:thin}\n.og-hint {font-size:var(--f-m);line-height:1.65;margin:0 0 16px;white-space:pre-line}\n.og-options,.og-actions {display:flex;flex-wrap:wrap;gap:5px}\n.og-options,.og-range {margin-bottom:14px}\n.og-body button:not(.og-stage *),.og-body select:not(.og-stage *) {font:inherit;font-size:13px;min-height:38px;min-width:0;background:var(--panel-2);border:1px solid transparent;color:var(--text);padding:7px 11px;border-radius:11px}\n.og-body button:not(.og-stage *) {white-space:normal;overflow-wrap:anywhere;line-height:1.4}\n.og-body button:not(.og-stage *):hover:not(:disabled) {border-color:var(--accent)}\n.og-options>button,.og-actions>button,.og-list select,.og-range input,.og-edit input {flex:1 1 auto}\n.og-range input {min-width:0;accent-color:var(--accent)}\n.og-range output {color:var(--accent-text);min-width:4em;text-align:right}\n.og-options button[aria-pressed=true],.og-talk .og-next {background:var(--accent);color:var(--accent-ink);font-weight:700;opacity:1}\n.og-preview,.og-result {overflow:hidden;border-radius:14px}\n.og-bottom {justify-content:space-between;margin-top:12px}\n.og-bottom button,.og-talk button[data-og-task=\"play\"] {background:transparent;color:var(--accent-text);padding-inline:6px}\n.og-list select:first-child {width:34%}\n.og-list select:last-child {width:62%}\n.og-course .og-body {flex:1;padding:0;display:flex;flex-direction:column;min-height:0}\n\n.og-list {padding:10px 14px}\n.og-stage {overflow:auto;overscroll-behavior:contain;flex:1;min-height:112px;scrollbar-width:thin;padding:12px 14px}\n.og-talk {margin:0 12px calc(12px + env(safe-area-inset-bottom));background:var(--panel);border:1px solid var(--line);border-radius:17px;padding:8px 13px 12px}\n.og-talk small {margin-right:auto}\n.og-line {margin:3px 0 14px;line-height:1.55;min-height:3.1em}\n.og-talk button:disabled {opacity:.45}\n.og-next {flex:1}\n.og-course:has(.og-goal) .og-next {background:var(--panel-2);color:var(--text);font-weight:400}\n.og-stage .og-editor.sheet {position:static;inset:auto;display:block;transform:none;visibility:visible;width:100%;max-width:var(--sheet-w,600px);margin:auto;border:none;border-radius:0;box-shadow:none;max-height:none;height:auto;transition:none}\n.og-stage .og-editor .body {overflow:visible;padding:0 2px 14px}\n.og-stage .og-editor header {padding:4px 2px 12px}\n.og-stage .og-editor .tabs {padding-inline:0}\n.og-stage .jump,.og-stage .libbar {position:static}\n.og-stage * {pointer-events:none}\n.og-stage :is(.og-goal,.og-field) {pointer-events:auto;cursor:pointer;position:relative;z-index:1}\n.og-stage .og-field {cursor:text}\n.og-stage :is(.og-goal,.og-field,.og-hit) {outline:2px solid var(--accent);outline-offset:1px}\n.og-stage .og-goal {animation:og-goal 1.45s ease-in-out infinite}\n.og-stage .chat {min-height:0;padding:0}\n.og-stage .og-photo {height:290px}\n.og-stage .shot .over {flex-wrap:wrap;left:8px;justify-content:flex-end}\n@keyframes og-goal {50% {box-shadow:0 0 0 6px color-mix(in srgb,var(--accent) 36%,transparent)}}\n@media (min-width:900px) {\n  .og-root.og-course[open] {width:min(920px,96vw)}\n  .og-root[open] {inset:0 0 0 auto;width:var(--sheet-w,460px);height:100%;border-left:1px solid var(--line);border-radius:0;animation-name:og-enter-side}\n}\n@media (max-height:540px) {\n  .og-course .og-body {display:block}\n  .og-stage {overflow:visible}\n  .og-head {padding:8px 14px}\n}\n@media (prefers-reduced-motion:reduce) {\n  .og-root[open],.og-root * {animation:none!important;transition:none!important}\n}\n\n.og-profile,.og-track,.og-chat,.og-tags,.og-sample {background:var(--panel);border-radius:15px;min-height:100px;padding:14px;gap:14px}\n.og-profile svg,.og-chat svg,.og-track svg {width:28%;height:auto;flex:none;align-self:flex-end}\n.og-profile p,.og-chat p {margin:5px 0;color:var(--mute);font-size:13px}\n.og-scope,.og-cards,.og-gallery {display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:6px;text-align:center;font-size:12px;align-items:stretch}\n.og-scope {align-items:center;background:var(--panel-2);padding:4px;border-radius:11px}\n.og-scope b {background:var(--accent);color:var(--accent-ink);border-radius:9px;padding:6px 0}\n.og-toolbar span {flex:2;margin:auto 0;color:var(--mute);font-size:12px}\n.og-cards>* {aspect-ratio:4/5;display:grid;align-content:center;align-items:center;justify-items:center;border-radius:13px;overflow:hidden;background:linear-gradient(#6e503f,#261c18);color:white}\n.og-cards svg,.og-gallery svg {max-width:85%;height:auto}\n.og-gallery>div:nth-child(2) {filter:hue-rotate(85deg)}\n.og-cards div+div svg path:first-child,.og-cards div+div svg path:nth-child(5) {fill:#9c5050}\n.og-gallery>div:last-child {filter:hue-rotate(180deg)}\n.og-gallery .ogm-sunset {width:100%;height:auto;aspect-ratio:4/5;overflow:hidden;display:flex;align-items:end}\n.og-cards strong {font-size:26px;font-weight:400}\n.og-track>div {flex:1}\n.og-bars {display:flex;align-items:center;height:44px;gap:2px}\n.og-bars i {flex:1;background:var(--mute);border-radius:4px}\n.og-finished .og-bars i {background:var(--accent);animation:og-wave .75s infinite alternate}\n.og-tags {flex-wrap:wrap;justify-content:center}\n.og-tags span {padding:7px 10px;border-radius:9px;background:var(--panel-2)}\n.og-tags span:last-child {color:var(--accent-text)}\n.og-dress path:first-child,.og-dress path:nth-child(5) {fill:#24212a}\n.og-dress path:nth-child(2) {fill:#eee}\n.og-rain path:nth-child(2) {fill:#fac540}\n";
export const shellMarkup = "<div class=\"app\">\n  <nav class=\"rail\" id=\"rail\"></nav>\n  <main id=\"main\">\n    <div class=\"top\" id=\"top\"></div>\n    <div id=\"page\"></div>\n  </main>\n</div>\n<div class=\"shade\" id=\"shade\" data-close=\"sheet\"></div>\n<aside class=\"sheet\" id=\"sheet\"></aside>\n<div class=\"toast\" id=\"toast\"></div>";
export const reportFields = [
{"group":"그림 · 언제 그릴까","n":"생성 시점","key":"card.stream_timing","k":"seg","v":"after","o":[["during","답장 중 생성"],["after","답장 후 생성"]]},
{"group":"그림 · 언제 그릴까","n":"태그 작성","key":"card.stream_writer","k":"seg","v":"main","o":[["main","메인 모델"],["aux","보조 모델"]]},
{"group":"그림 · 언제 그릴까","n":"생성 기준","key":"card.stream_basis","k":"seg","v":"places","o":[["places","AI가 위치 선택"],["keyword","키워드"]]},
{"group":"그림 · 언제 그릴까","n":"한 번에 태깅","key":"card.stream_batch_size","k":"num","v":2,"unit":"장"},
{"group":"그림 · 언제 그릴까","n":"태그 완성 시 자동으로 그리기","key":"card.stream_inline_autogen","k":"sw","v":true},
{"group":"그림 · 언제 그릴까","n":"그림 누락 시 답장 후 자동 생성","key":"card.stream_rescue","k":"sw","v":true},
{"group":"그림 · 언제 그릴까","n":"그림 생성","key":"card.auto_gen_on_reply","k":"seg","v":"true","as":"bool","o":[["true","자동"],["false","수동"]]},
{"group":"그림 · 언제 그릴까","n":"짧은 답장은 건너뛰기","key":"card.auto_gen_char_limit_enabled","k":"sw","v":false},
{"group":"그림 · 언제 그릴까","n":"기준","key":"card.auto_gen_char_limit","k":"num","v":500,"unit":"자 이하"},
{"group":"그림 · 언제 그릴까","n":"한 답장에","key":["card.image_min","card.image_max"],"k":"range","v":[3,3],"unit":"장"},
{"group":"그림 · 언제 그릴까","n":"그림 비율","key":"card.auto_aspect","k":"seg","v":"auto","special":"aspect","o":[["auto","알아서"],["l","가로"],["p","세로"],["s","정사각"]]},
{"group":"그림 · 언제 그릴까","n":"그림 비율 알아서","key":"card.auto_aspect","k":"sw","v":true},
{"group":"그림 · 언제 그릴까","n":"그림 모양","key":"nai.width","k":"seg","v":"p","special":"orient","o":[["l","가로"],["p","세로"],["s","정사각"]]},
{"group":"그림 · 언제 그릴까","n":"한 그림에 최대","key":"card.character_max","k":"num","v":6,"unit":"명"},
{"group":"그림 · 언제 그릴까","n":"앞 대화 읽기","key":"card.include_max","k":"num","v":0,"unit":"개"},
{"group":"그림 · 언제 그릴까","n":"저장된 캐릭터도 미리 알려 주기","key":"card.stream_roster_all","k":"sw","v":true},
{"group":"그림 · 언제 그릴까","n":"처음 보는 인물은 외형부터 만들기","key":"card.stream_fill_looks","k":"sw","v":true},
{"group":"그림 · 언제 그릴까","n":"새 캐릭터를 목록 맨 앞에","key":"card.stream_inline_cast_first","k":"sw","v":true},
{"group":"그림 · 언제 그릴까","n":"에셋 정보 참고","key":"card.stream_inline_asset_meta","k":"sw","v":true},
{"group":"그림 · 언제 그릴까","n":"태그 괄호","key":"card.stream_tag_bracket","k":"sel","v":"square","o":[["square","[[ ]]"],["math","⟦ ⟧"],["percent","%% %%"],["dollar","$$ $$"],["at","@@ @@"]]},
{"group":"그림 · 무엇을 참고할까","n":"로어북","key":"card.lorebook","k":"sw","v":true},
{"group":"그림 · 무엇을 참고할까","n":"캐릭터 설명","key":"card.char_info","k":"sw","v":true},
{"group":"그림 · 무엇을 참고할까","n":"내 페르소나","key":"card.user_info","k":"sw","v":true},
{"group":"그림 · 무엇을 참고할까","n":"전역 캐릭터는 지금 페르소나만","key":"card.user_info_persona_only","k":"sw","v":false},
{"group":"그림 · 무엇을 참고할까","n":"한 번 잡힌 외형 이어 쓰기","key":"card.char_appearance","k":"sw","v":true},
{"group":"그림 · 무엇을 참고할까","n":"로어북 추가 태그","key":"card.lore_extra","k":"sel","v":"full","o":[["tags","캐릭터 것만"],["full","전부"],["off","안 넣기"]]},
{"group":"그림 · 무엇을 참고할까","n":"에셋 태깅","key":"card.asset_nai_tags","k":"sw","v":true,"special":"assetTags"},
{"group":"그림 · 무엇을 참고할까","n":"메인 태깅에 포함","key":"card.asset_nai_tags","k":"sw","v":true,"special":"assetInline"},
{"group":"그림 · 무엇을 참고할까","n":"그림은 따로 읽기","key":"card.image_analysis_separate","k":"sw","v":false},
{"group":"그림 · 그림에 적을 것","n":"문장 설명","key":"card.natural_base","k":"seg","v":"detailed","o":[["off","안 넣기"],["short","짧게"],["detailed","자세히"]]},
{"group":"그림 · 그림에 적을 것","n":"옷","key":"card.costume","k":"sw","v":true},
{"group":"그림 · 그림에 적을 것","n":"키(신장)","key":"card.character_height","k":"sw","v":true},
{"group":"그림 · 그림에 적을 것","n":"나이","key":"card.character_age","k":"sw","v":true},
{"group":"그림 · 그림에 적을 것","n":"누굴 보는지","key":"card.look_key","k":"sw","v":false},
{"group":"그림 · 그림에 적을 것","n":"캐릭터 상태 기억","key":["card.state_memory","card.lite_state_memory"],"k":"sw","v":false,"special":"stateMemory"},
{"group":"그림 · 그림에 적을 것","n":"속옷 사용","key":"card.underwear_enabled","k":"sw","v":false},
{"group":"그림 · 그림에 적을 것","n":"화면에 보이는 것만","key":"card.frame_tags","k":"sw","v":true},
{"group":"그림 · 그림에 적을 것","n":"인물 좌표 정하기","key":"card.nai_use_coords","k":"sw","v":true},
{"group":"그림 · 그림에 적을 것","n":"중심 인물","key":"card.focus_character","k":"sel","v":"off","o":[["off","없음"],["female","여성"],["male","남성"],["auto","모델이 고름"]]},
{"group":"그림 · 그림에 적을 것","n":"세기","key":"card.focus_weight","k":"num","v":2},
{"group":"그림 · 그림에 적을 것","n":"얼마나 자주","key":"card.focus_prompt","k":"sel","v":"default","o":[["default","필요할 때만"],["strong","자주"],["always","항상"],["manual","직접 적기"]]},
{"group":"그림 · 그림에 적을 것","n":"문장 언어","key":"card.v5_natural_lang","k":"seg","v":"en","o":[["en","English"],["ja","日本語"]]},
{"group":"그림 · 그림에 적을 것","n":"사람 수 태그","key":"card.person_tag_mode","k":"sel","v":"gender","special":"personTag","o":[["gender","성별로 나눠"],["girls","인원수 girl"],["people","인원수 people"],["off","안 넣기"]]},
{"group":"그림 · 그림에 적을 것","n":"사람 수 태그 세기","key":"card.person_tag_weight","k":"num","v":1},
{"group":"그림 · 그림에 적을 것","n":"혼자면 solo","key":"card.person_tag_solo","k":"sw","v":true},
{"group":"그림 · 그림에 적을 것","n":"아무도 없으면 no humans","key":"card.no_humans_when_no_char","k":"sw","v":true},
{"group":"그림 · 그림에 적을 것","n":"성기 태그는 보일 때만","key":"card.genitals_when_visible","k":"sw","v":false},
{"group":"그림 · 그림에 적을 것","n":"장소 태그 세기","key":"card.location_tag_weight","k":"num","v":0.6},
{"group":"그림 · 닮게 그리기","n":"캐릭터를 닮게","key":"card.char_ref_mode","k":"seg","v":"off","o":[["off","안 씀"],["image","정밀 참고"],["vibe","Vibe"]]},
{"group":"그림 · 닮게 그리기","n":"세기","key":"card.char_ref_strength","k":"num","v":0.6},
{"group":"그림 · 닮게 그리기","n":"충실도","key":"card.char_ref_fidelity","k":"num","v":1},
{"group":"그림 · 닮게 그리기","n":"닮게 할 것","key":"card.char_ref_image_type","k":"togs","v":"cos","special":"refParts","o":[["c","인물"],["o","옷"],["s","그림체"]]},
{"group":"그림 · 모든 그림에","n":"보내는 방법","key":"nai.image_reference","k":"seg","v":"off","special":"globalRef","o":[["off","안 씀"],["ref","정밀 참고"],["vibe","Vibe"]]},
{"group":"그림 · 모든 그림에","n":"세기","key":"nai.image_reference_strength","k":"num","v":0.6},
{"group":"그림 · 모든 그림에","n":"충실도","key":"nai.image_reference_fidelity","k":"num","v":1},
{"group":"그림 · 모든 그림에","n":"닮게 할 것","key":"nai.image_reference_type","k":"togs","v":"s","special":"refParts","o":[["c","인물"],["o","옷"],["s","그림체"]]},
{"group":"그림 · 모든 그림에","n":"세기","key":"nai.vibe_transfer_strength","k":"num","v":0.6},
{"group":"그림 · 모든 그림에","n":"정보량","key":"nai.vibe_transfer_information_extracted","k":"num","v":1},
{"group":"그림 · 대사","n":"그림에 대사 넣기","key":"card.nai5_speech","k":"sw","v":true},
{"group":"그림 · 대사","n":"말풍선 세기","key":"card.speech_bubble_weight","k":"num","v":1.5},
{"group":"그림 · 대사","n":"글씨 크게","key":"card.speech_huge_text","k":"sw","v":false},
{"group":"그림 · 대사","n":"대사도 같이 세게","key":"card.speech_text_weight","k":"sw","v":true},
{"group":"그림 · 그림 종류","n":"만화","key":"card.comic_gen_ratio","k":"pct","v":50,"special":"comicShare"},
{"group":"그림 · 그림 종류","n":"내 시점 (pov)","key":"card.pov_mode","k":"pct","v":0,"special":"povShare"},
{"group":"그림 · 그림 종류","n":"POV 가중치","key":"card.pov_weight","k":"num","v":2},
{"group":"그림 · 그림 종류","n":"만화 모양","key":"card.comic_aspect","k":"seg","v":"llm","o":[["llm","알아서"],["landscape","가로"],["portrait","세로"],["square","정사각"]]},
{"group":"그림 · 그림 종류","n":"만화 태그 요청","key":"card.comic_llm_batch","k":"sel","v":"with_main","o":[["once","답장마다 한 번"],["per_shot","그림마다"],["with_main","메인 태그와 함께"]]},
{"group":"그림 · 그림 종류","n":"그리는 순서","key":"card.comic_schedule","k":"sel","v":"overlap","o":[["overlap","겹쳐서"],["wait_taggers","태그 다 쓰고"]]},
{"group":"그림 · 그림 종류","n":"칸 자리","key":"card.comic_coords","k":"sel","v":"ai_choice","o":[["llm","모델이 알아서"],["position","Position"],["ai_choice","AI choice"]]},
{"group":"그림 · 그림 종류","n":"샘플러","key":"card.comic_sampler","k":"sel","v":"","o":[["","그림과 같게"],["k_euler_ancestral","Euler Ancestral"],["k_euler","Euler"],["k_dpmpp_2s_ancestral","DPM++ 2S Ancestral"],["k_dpmpp_2m_sde","DPM++ 2M SDE"],["k_dpmpp_2m","DPM++ 2M"],["k_dpmpp_sde","DPM++ SDE"]]},
{"group":"그림 · 화질 · 저장","n":"NAI 버전","key":"card.nai5_only","k":"seg","v":"preset","special":"naiVer","o":[["preset","안 씀"],["v5","V5 항상"],["v4","V4.5 항상"],["auto","LLM이 알아서"]]},
{"group":"그림 · 화질 · 저장","n":"V5 품질","key":"nai.effort_v5","k":"seg","v":"high","o":[["high","높게"],["medium","빠르게"]]},
{"group":"그림 · 화질 · 저장","n":"두 배로 키우기","key":"card.nai_auto_upscale","k":"sw","v":false},
{"group":"그림 · 화질 · 저장","n":"저장 형식","key":"card.image_png_original","k":"seg","v":"false","as":"bool","o":[["false","WebP"],["true","PNG 원본"]]},
{"group":"그림 · 화질 · 저장","n":"화질","key":"card.image_webp_quality","k":"pct","v":90},
{"group":"그림 · 화질 · 저장","n":"🆙 버튼이 하는 일","key":"card.upscale_button_mode","k":"sel","v":"upscale","o":[["original","PNG 원본 받기"],["upscale","Anlas로 키우기"],["upscale_webp","키워서 WebP로"]]},
{"group":"그림 · 화질 · 저장","n":"그림 정보 같이 저장","key":"card.image_webp_metadata","k":"sw","v":false},
{"group":"그림 · 화질 · 저장","n":"채팅에 남길 땐 PNG","key":"card.image_png_bake","k":"sw","v":false},
{"group":"그림 · 화질 · 저장","n":"무손실 WebP","key":"card.image_webp_lossless","k":"sw","v":false},
{"group":"API 연결 · 그림 모델","n":"쓸 곳","key":"nai.backend","k":"seg","v":"nai","o":[["nai","NovelAI"],["comfy","ComfyUI"],["nightmare","Nightmare"]]},
{"group":"API 연결 · 그림 모델","n":"V5 한도가 끝나면 V4로","key":"card.nai4_fallback","k":"sw","v":false},
{"group":"API 연결 · 그림 모델","n":"기다리는 시간","key":"nai.backend_timeout_seconds","k":"num","v":300,"unit":"초"},
{"group":"API 연결 · 소리 모델","n":"목소리 만드는 곳","key":"tts:engine","k":"sel","v":"fish","o":[["fish","Fish Audio"],["irodori","Irodori · 내 서버"],["qwen3","Qwen3-TTS · 내 서버"],["voicevox","VOICEVOX · 내 PC"],["gemini","Gemini"],["elevenlabs","ElevenLabs"]]},
{"group":"소리 · 목소리","n":"목소리로 읽기","key":"tts:enabled","k":"sw","v":false,"special":"ttsPower"},
{"group":"소리 · 목소리","n":"새 답장이 오면 바로","key":"tts:autoReply","k":"sw","v":false},
{"group":"소리 · 목소리","n":"끝까지 이어 읽기","key":"tts:continuous","k":"sw","v":true},
{"group":"소리 · 목소리","n":"나레이션도","key":"tts:narration","k":"sw","v":true},
{"group":"소리 · 목소리","n":"이름 없는 큰따옴표","key":"tts:bareQuote","k":"seg","v":"narration","o":[["narration","나레이션처럼"],["always","항상 읽기"]]},
{"group":"소리 · 목소리","n":"빠르기","key":"tts:rate","k":"sel","v":"1","special":"rate","o":[["0.5","0.5×"],["0.75","0.75×"],["1","1×"],["1.25","1.25×"],["1.5","1.5×"],["1.75","1.75×"],["2","2×"],["2.5","2.5×"],["3","3×"],["3.5","3.5×"]]},
{"group":"소리 · 목소리","n":"크기","key":"tts:volume","k":"pct","v":95,"scale":100},
{"group":"소리 · 목소리","n":"기본 억양","key":"tts:toneAccent","k":"sel","v":"off","o":[["off","안 씀"],["en","영어"],["ko","한국어"],["ja","일본어"],["auto","자동 (번역된 언어 기준)"]]},
{"group":"소리 · 목소리","n":"▶ 누르면 읽기","key":"tts:clickPlay","k":"sw","v":true},
{"group":"소리 · 목소리","n":"마우스를 올리면 읽기","key":"tts:hoverPlay","k":"sw","v":false},
{"group":"소리 · 목소리","n":"그림 속 글도 읽기","key":"tts:illustration","k":"sw","v":false},
{"group":"소리 · 목소리","n":"나레이션 크기","key":"tts:narrationVolume","k":"pct","v":95,"special":"narrVol"},
{"group":"소리 · 목소리","n":"생각은 울리게","key":"tts:thoughtEcho","k":"sel","v":"light","o":[["off","안 함"],["light","약하게"],["medium","중간"],["strong","강하게"]]},
{"group":"소리 · 목소리","n":"크기 고르게","key":"tts:normalize","k":"sw","v":true},
{"group":"소리 · 목소리","n":"말 중간 감정","key":"tts:inlineTags","k":"sw","v":true},
{"group":"소리 · 읽지 않을 것","n":"짧은 줄","key":"tts:skipChars","k":"num","v":1,"unit":"자 이하"},
{"group":"소리 · 읽지 않을 것","n":"기호만 있는 줄","key":"tts:skipSymbolOnly","k":"sw","v":true},
{"group":"소리 · 읽지 않을 것","n":"괄호 안","key":"tts:omitParenText","k":"sw","v":false},
{"group":"소리 · 새 인물의 목소리","n":"알아서 정해 주기","key":"tts:autoAssign","k":"sw","v":true},
{"group":"소리 · 새 인물의 목소리","n":"고르는 방법","key":"tts:selector","k":"sel","v":"embedding","o":[["embedding","뜻 비교 (임베딩)"],["jev","JEV"],["llm","글 모델 (LLM)"]]},
{"group":"소리 · 새 인물의 목소리","n":"기본 목소리만 쓰기","key":"tts:defaultOnly","k":"sw","v":false},
{"group":"소리 · 새 인물의 목소리","n":"목소리를 정한 캐릭터도","key":"tts:defaultOverCard","k":"sw","v":false},
{"group":"소리 · 새 인물의 목소리","n":"고를 때 대화도 보여 주기","key":"tts:assignWithChat","k":"sw","v":true},
{"group":"소리 · 새 인물의 목소리","n":"첫 대사 이모지로 고르기","key":"tts:cueEmoji","k":"sw","v":false},
{"group":"소리 · 번역해서 듣기","n":"번역","key":"tts:translation.provider","k":"sel","v":"google-free","special":"trProvider","o":[["off","안 함"],["llm","글 모델 (LLM)"],["google-free","Google · 무료"],["google","Google Cloud"],["deepl","DeepL"]]},
{"group":"소리 · 번역해서 듣기","n":"어느 말로","key":"tts:translation.language","k":"seg","v":"ja","special":"trLang","o":[["ja","일본어"],["en","영어"],["custom","직접"]]},
{"group":"소리 · 음악","n":"배경 음악","key":"snd:bgmEnabled","k":"sw","v":false},
{"group":"소리 · 음악","n":"크기","key":"snd:bgmVolume","k":"pct","v":29,"scale":100},
{"group":"소리 · 음악","n":"목소리가 나올 때","key":"snd:duck","k":"pct","v":26,"scale":100},
{"group":"소리 · 음악","n":"고르는 방법","key":"snd:bgmMatcher","k":"sel","v":"auto","o":[["auto","알아서"],["tag","글자만 (낱말) · 무료"],["embedding","뜻 비교 (임베딩)"],["jev","JEV"],["llm","글 모델 (LLM)"]]},
{"group":"소리 · 음악","n":"곡이 바뀔 때 겹치기","key":"snd:crossfadeMs","k":"num","v":0.5,"scale":0.001,"unit":"초"},
{"group":"소리 · 음악","n":"읽는 자리에 맞춰 곡 바꾸기","key":"snd:listBgm","k":"sw","v":true},
{"group":"소리 · 음악","n":"모델에게 음악 표시 받기","key":"snd:bgmPrompt","k":"sw","v":true},
{"group":"소리 · 음악","n":"무엇을 보고 고를까","key":"snd:bgmBasis","k":"sel","v":"tags","o":[["tags","음악 표시"],["message","메시지 전체"],["both","둘 다"]]},
{"group":"소리 · 음악","n":"유튜브 링크 재생","key":"snd:youtubeBgm","k":"sw","v":true},
{"group":"소리 · 음악","n":"유튜브 창 숨기기","key":"snd:youtubeHidden","k":"sw","v":true},
{"group":"소리 · 효과음","n":"효과음","key":"snd:sfxEnabled","k":"sw","v":false},
{"group":"소리 · 효과음","n":"크기","key":"snd:sfxVolume","k":"pct","v":100,"scale":100},
{"group":"소리 · 효과음","n":"언제","key":"snd:sfxAutoPlay","k":"seg","v":"reply","o":[["reply","읽으면서"],["button","누를 때만"]]},
{"group":"소리 · 효과음","n":"고르는 방법","key":"snd:sfxMatcher","k":"sel","v":"auto","o":[["auto","알아서"],["tag","글자만 (낱말) · 무료"],["embedding","뜻 비교 (임베딩)"],["embedding-only","뜻 비교만 (임베딩) · 낱말 안 씀"],["jev","JEV"],["jev-only","JEV만 · 낱말 안 씀"],["llm","글 모델 (LLM)"]]},
{"group":"소리 · 효과음","n":"모델에게 효과음 표시 받기","key":"snd:sfxCue","k":"sw","v":true},
{"group":"소리 · 효과음","n":"맞는 게 없으면 만들기","key":"snd:sfxAutoCreate","k":"sw","v":false},
{"group":"소리 · 효과음","n":"길이","key":"snd:sfxDuration","k":"num","v":0,"unit":"초 · 0은 자동"},
{"group":"소리 · 효과음","n":"크기 고르게","key":"snd:sfxNormalize","k":"sw","v":true},
{"group":"소리 · 효과음","n":"앞뒤 조용한 부분 건너뛰기","key":"snd:sfxTrim","k":"sw","v":true},
{"group":"소리 · 효과음","n":"가장 길게","key":"snd:sfxMaxSec","k":"num","v":3,"unit":"초"},
{"group":"소리 · 효과음","n":"함께 볼 앞뒤 문단","key":"snd:sfxStorySpan","k":"num","v":1,"unit":"개"},
{"group":"소리 · 효과음","n":"효과음 설명 붙이기","key":"snd:sfxHint","k":"sw","v":false},
{"group":"소리 · 효과음","n":"이어 읽기에도 넣기","key":"snd:listSfx","k":"sw","v":true},
{"group":"소리 · 효과음","n":"▶를 다른 모듈보다 앞에","key":"snd:sfxFirst","k":"sw","v":true},
{"group":"소리 · 채팅에 보이는 모습","n":"말한 사람 이름","key":"tts:hideName","k":"sw","v":true,"special":"showName"},
{"group":"소리 · 채팅에 보이는 모습","n":"억양","key":"tts:hideTone","k":"sw","v":true,"invert":true},
{"group":"소리 · 채팅에 보이는 모습","n":"이모지","key":"tts:hideEmoji","k":"sw","v":true,"invert":true},
{"group":"소리 · 채팅에 보이는 모습","n":"▶ 자리 비워 두기","key":"tts:controlGutter","k":"sw","v":false},
{"group":"소리 · 채팅에 보이는 모습","n":"소리 진행 알림","key":"tts:toast","k":"sw","v":true},
{"group":"소리 · 저장 공간","n":"미리 만들어 둘 줄","key":"tts:prefetch","k":"num","v":50,"unit":"줄"},
{"group":"소리 · 저장 공간","n":"한꺼번에 만들기","key":"tts:concurrency","k":"num","v":5,"special":"slots","unit":"개"},
{"group":"소리 · 저장 공간","n":"목소리 저장 한도","key":"tts:cacheMb","k":"num","v":10,"unit":"MB"},
{"group":"소리 · 저장 공간","n":"음악 저장 한도","key":"snd:bgmCacheMb","k":"num","v":200,"unit":"MB"},
{"group":"소리 · 저장 공간","n":"파일 하나 한도","key":"snd:maxFileMb","k":"num","v":8,"unit":"MB"},
{"group":"뷰어·감정 · 여는 곳","n":"채팅 버튼으로 열기","key":["view:floatResume","view:floatCenter"],"k":"sel","v":"0","special":"twoFlags","o":[["0","없음"],["l","보던 곳"],["c","화면 가운데"],["b","둘 다"]]},
{"group":"뷰어·감정 · 여는 곳","n":"☰ 메뉴로 열기","key":["view:menuResume","view:menuCenter"],"k":"sel","v":"b","special":"twoFlags","o":[["0","없음"],["l","보던 곳"],["c","화면 가운데"],["b","둘 다"]]},
{"group":"뷰어·감정 · 글","n":"대사 표시","key":"view:nvl","k":"seg","v":"false","as":"bool","o":[["false","ADV"],["true","NVL"]]},
{"group":"뷰어·감정 · 글","n":"이름 표시","key":"view:nvlNames","k":"sw","v":true},
{"group":"뷰어·감정 · 글","n":"문단별로 자르기","key":"view:nvlPaged","k":"sw","v":true},
{"group":"뷰어·감정 · 글","n":"다음 대사 미리 보기","key":"view:nvlPreview","k":"sw","v":true},
{"group":"뷰어·감정 · 글","n":"흐림","key":"view:nvlBlur","k":"num","v":6,"unit":"px"},
{"group":"뷰어·감정 · 글","n":"불투명도","key":"view:nvlOpacity","k":"num","v":15,"unit":"%"},
{"group":"뷰어·감정 · 글","n":"고사양 애니메이션","key":"view:nvlMotion","k":"sw","v":false},
{"group":"뷰어·감정 · 글","n":"인물 표시","key":"view:showCast","k":"sw","v":true},
{"group":"뷰어·감정 · 글","n":"대사 글꼴","key":"view:textFont","k":"sel","v":"risu","o":[["risu","Risu 글꼴 사용"],["serif","명조 (기존)"],["sans","고딕"],["custom","직접 입력"]]},
{"group":"뷰어·감정 · 글","n":"글자 크기","key":"view:textSize","k":"seg","v":"normal","o":[["small","작게"],["normal","보통"],["large","크게"],["xlarge","아주 크게"]]},
{"group":"뷰어·감정 · 글","n":"글자 빠르기","key":"view:speed","k":"seg","v":"fast","o":[["instant","즉시"],["fast","빠르게"],["normal","보통"],["slow","느리게"]]},
{"group":"뷰어·감정 · 글","n":"◀ 이전 버튼","key":"view:backTile","k":"sw","v":false},
{"group":"뷰어·감정 · 글","n":"risu64로 숨긴 글 풀어 읽기","key":"view:revealBase64","k":"sw","v":false},
{"group":"뷰어·감정 · 감정 에셋","n":"감정 에셋 사용","key":"emo:enabled","k":"sw","v":true},
{"group":"뷰어·감정 · 감정 에셋","n":"없는 표정은 그려서 채우기","key":"emo:autoGenerate","k":"sw","v":true},
{"group":"뷰어·감정 · 감정 에셋","n":"봇에 든 그림 쓰기","key":"emo:useExisting","k":"sw","v":true},
{"group":"뷰어·감정 · 감정 에셋","n":"배경 지우기","key":"emo:autoCutout","k":"sw","v":true},
{"group":"뷰어·감정 · 감정 에셋","n":"테두리","key":"view:outline","k":"togs","v":"","o":[["w","흰색"],["k","검은색"]]},
{"group":"뷰어·감정 · 감정 에셋","n":"숨쉬기","key":"view:breathe","k":"sw","v":true},
{"group":"뷰어·감정 · 감정 에셋","n":"통통 튀기","key":"view:bounce","k":"sw","v":true},
{"group":"뷰어·감정 · 감정 에셋","n":"말한 뒤 남는 줄","key":"view:stageReach","k":"sel","v":"3","as":"num","o":[["1","1줄"],["2","2줄"],["3","3줄"],["4","4줄"],["5","5줄"],["0","답장 끝까지"]]},
{"group":"뷰어·감정 · 감정 에셋","n":"옷마다 따로","key":"emo:costumes","k":"sw","v":false},
{"group":"뷰어·감정 · 감정 에셋","n":"기본 nude","key":"emo:nude","k":"sw","v":false},
{"group":"뷰어·감정 · 감정 에셋","n":"천박모드","key":"emo:nudeAll","k":"sw","v":false},
{"group":"뷰어·감정 · 감정 에셋","n":"무기 · 소품 태그 빼기","key":"emo:dropAccessories","k":"sw","v":false},
{"group":"뷰어·감정 · 배경","n":"장소 배경","key":"emo:placeBackgrounds","k":"sw","v":true},
{"group":"뷰어·감정 · 배경","n":"흐리게","key":"view:bgBlur","k":"sel","v":"3","as":"num","o":[["0","선명하게"],["1","아주 약하게"],["2","약하게"],["3","보통"],["5","강하게"],["8","아주 강하게"],["12","가장 강하게"]]},
{"group":"뷰어·감정 · 배경","n":"장소가 안 적힌 답장","key":"view:bgPick","k":"sel","v":"auto","o":[["auto","알아서"],["jev","JEV"],["embedding","뜻 비교 (임베딩)"],["off","고르지 않음"]]},
{"group":"뷰어·감정 · 배경","n":"모델에게 장소 받기","key":"view:placeModule","k":"sw","v":false,"special":"placeModule"},
{"group":"뷰어·감정 · 배경","n":"배경 그림체","key":"emo:bgPreset","k":"seg","v":"bot","o":[["bot","봇 스타일대로"],["none","스타일 없이"]]},
{"group":"프롬프트 · 모델 다루기","n":"태그가 깨지면 다시 요청","key":"card.llm_json_retry","k":"sw","v":true},
{"group":"프롬프트 · 모델 다루기","n":"역바 · 태칼 자동","key":"card.llm_guardrail_preset","k":"sel","v":"none","o":[["none","직접 정함"],["auto","모델 보고 자동"],["gemini","Gemini"],["deepseek","DeepSeek"],["glm","GLM"]]},
{"group":"프롬프트 · 모델 다루기","n":"역바","key":"card.llm_reverse_bar","k":"seg","v":"off","o":[["off","안 함"],["memo","비망록"],["authority","권위"]]},
{"group":"프롬프트 · 모델 다루기","n":"태칼","key":"card.llm_tag_cal","k":"sw","v":true},
{"group":"프롬프트 · 모델 다루기","n":"가벼운 모델용 전처리","key":"card.preprocessing","k":"sw","v":false},
{"group":"관리 · 보기","n":"밝기","key":"card.ui_theme","k":"seg","v":"sys","special":"theme","o":[["sys","시스템 따라"],["light","밝게"],["dark","어둡게"]]},
{"group":"관리 · 보기","n":"PC에서 폭","key":"card.ui_width","k":"seg","v":"normal","o":[["normal","보통"],["wide","넓게"],["wider","더 넓게"],["full","꽉 차게"]]},
{"group":"관리 · 채팅 속 그림","n":"채팅 속 그림 크기","key":"card.inline_chat_scale_pct","k":"pct","v":149},
{"group":"관리 · 채팅 속 그림","n":"남긴 그림 접어 두기","key":"card.persist_chat_images_folded","k":"sw","v":false},
{"group":"관리 · 채팅 속 그림","n":"그림 크게 보기","key":"card.image_press_inspect","k":"sel","v":"off","o":[["off","안 씀"],["two","두 번 탭"],["three","세 번 탭"],["hold","길게 누르기"],["both","길게 + 두 번 탭"]]},
{"group":"관리 · 채팅 속 그림","n":"그림 위 즐겨찾기","key":"card.picture_favorites","k":"sw","v":false},
{"group":"관리 · 채팅 속 그림","n":"그림 자리","key":"card.inline_chat_text_side","k":"seg","v":"before","o":[["before","글 앞"],["after","글 뒤"]]},
{"group":"관리 · 버튼","n":"메시지마다 버튼 줄","key":"card.inline_msg_fan","k":"sw","v":true},
{"group":"관리 · 버튼","n":"접어 두기","key":"card.inline_msg_fan_folded","k":"sw","v":false},
{"group":"관리 · 버튼","n":"Risu 설정에 바로가기","key":"card.show_risu_settings_button","k":"sw","v":true},
{"group":"관리 · 버튼","n":"구버전 Risu 버튼 호환","key":"card.legacy_button_input","k":"sw","v":false},
{"group":"관리 · 창","n":"Omni 창","key":"card.floating_viewer","k":"sw","v":true},
{"group":"관리 · 창","n":"접었을 때","key":"card.viewer_minimize_mode","k":"sel","v":"buttons","o":[["buttons","큰 버튼"],["bubble","작은 아이콘"]]},
{"group":"관리 · 창","n":"대사 · 음악 탭","key":"tts:viewer","k":"sw","v":true},
{"group":"관리 · 창","n":"그림 창","key":"card.picture_window","k":"sel","v":"off","o":[["off","창 하나 (지금처럼)"],["alone","그림 창만"],["with","Omni 창과 같이"]]},
{"group":"관리 · 알림","n":"진행 알림","key":"card.progress_toast","k":"sw","v":true},
{"group":"관리 · 알림","n":"자리","key":"card.toast_anchor","k":"sel","v":"tc","o":[["tl","왼쪽 위"],["bl","왼쪽 아래"],["tr","오른쪽 위"],["br","오른쪽 아래"],["tc","가운데 위"]]},
{"group":"관리 · 알림","n":"다 그리면 소리","key":"card.image_done_sound_type","k":"sel","v":"ding","special":"doneSound","o":[["off","없음"],["ding","띠링"],["soft","부드럽게"],["bell","종소리"],["loud","크게"]]},
{"group":"관리 · 알림","n":"읽던 자리 지키기","key":"card.scroll_hold","k":"sw","v":true},
{"group":"관리 · 알림","n":"답장이 끝날 때도","key":"card.stream_scroll_hold","k":"sw","v":false},
{"group":"관리 · 문제 해결","n":"기록 창 띄우기","key":"card.debug_panel","k":"sw","v":false},
{"group":"API 연결 › NovelAI · 모델","n":"V5","key":"nai.model_v5","k":"sel","v":"nai-diffusion-5-full","o":[["nai-diffusion-5-full","nai-diffusion-5-full"],["nai-diffusion-5-curated","nai-diffusion-5-curated"]]},
{"group":"API 연결 › NovelAI · 모델","n":"V4","key":"nai.model_v4","k":"sel","v":"nai-diffusion-4-5-full","o":[["nai-diffusion-4-5-full","nai-diffusion-4-5-full"],["nai-diffusion-4-5-curated","nai-diffusion-4-5-curated"],["nai-diffusion-4-full","nai-diffusion-4-full"]]},
{"group":"API 연결 › NovelAI · 모델","n":"크기","key":"nai.width","k":"sel","v":"832x1216","special":"size","dims":["nai.width","nai.height"],"o":[["832x1216","세로 832×1216"],["1216x832","가로 1216×832"],["1024x1024","정사각 1024×1024"],["custom","직접 정하기"]]},
{"group":"API 연결 › NovelAI · 모델","n":"가로","key":"nai.width","k":"num","v":832,"unit":"px"},
{"group":"API 연결 › NovelAI · 모델","n":"세로","key":"nai.height","k":"num","v":1216,"unit":"px"},
{"group":"API 연결 › NovelAI · 모델","n":"Steps · V5","key":"nai.steps_v5","k":"num","v":18},
{"group":"API 연결 › NovelAI · 모델","n":"Steps · V4","key":"nai.steps_v4","k":"num","v":28},
{"group":"API 연결 › NovelAI · 모델","n":"샘플러 · V5","key":"nai.sampler_v5","k":"sel","v":"k_euler_ancestral","o":[["k_euler_ancestral","Euler Ancestral"],["k_euler","Euler"],["k_dpmpp_2s_ancestral","DPM++ 2S Ancestral"],["k_dpmpp_2m_sde","DPM++ 2M SDE"],["k_dpmpp_2m","DPM++ 2M"],["k_dpmpp_sde","DPM++ SDE"]]},
{"group":"API 연결 › NovelAI · 모델","n":"샘플러 · V4","key":"nai.sampler_v4","k":"sel","v":"k_euler_ancestral","o":[["k_euler_ancestral","Euler Ancestral"],["k_euler","Euler"],["k_dpmpp_2s_ancestral","DPM++ 2S Ancestral"],["k_dpmpp_2m_sde","DPM++ 2M SDE"],["k_dpmpp_2m","DPM++ 2M"],["k_dpmpp_sde","DPM++ SDE"]]},
{"group":"API 연결 › NovelAI · 모델","n":"스케줄","key":"nai.scheduler","k":"sel","v":"karras","o":[["karras","karras"],["native","native"],["exponential","exponential"],["polyexponential","polyexponential"]]},
{"group":"API 연결 › NovelAI · 모델","n":"가이던스","key":"nai.cfg_scale","k":"num","v":7},
{"group":"API 연결 › NovelAI · 모델","n":"리스케일","key":"nai.cfg_rescale","k":"num","v":0.36},
{"group":"API 연결 › NovelAI · 모델","n":"Variety+","key":"nai.variety_plus","k":"sw","v":false},
{"group":"API 연결 › NovelAI · 모델","n":"품질 태그 붙이기","key":"nai.apply_quality_tags","k":"sw","v":true},
{"group":"API 연결 › NovelAI · 모델","n":"SDXL식 강조","key":"nai.sdxl_emphasis","k":"sw","v":false},
{"group":"API 연결 › Nightmare · 그림","n":"플로우","key":"nai.nightmare_flow","k":"sel","v":"auto","o":[["auto","알아서"],["current","현재 캔버스"],["txt2img","기본 txt2img"],["swap_t2i","Swap txt2img"],["custom","직접 입력"]]},
{"group":"API 연결 › Nightmare · 그림","n":"가져올 그림","key":"nai.nightmare_output","k":"sel","v":"","o":[["","알아서"]]},
{"group":"API 연결 › Nightmare · 그림","n":"모델","key":"nai.nightmare_model","k":"sel","v":"","o":[["","앱 기본값"]]},
{"group":"API 연결 › Nightmare · 그림","n":"샘플러","key":"nai.nightmare_sampler","k":"sel","v":"","o":[["","앱 기본값"]]},
{"group":"API 연결 › Nightmare · 그림","n":"옴니 참고 그림","key":"nai.nightmare_references","k":"sw","v":true},
{"group":"API 연결 › Nightmare · 그림","n":"해상도 자동 조절","key":"nai.nightmare_auto_size","k":"sw","v":true},
{"group":"API 연결 › Nightmare · 그림","n":"강조 태그 변환","key":"nai.nightmare_weights","k":"sw","v":true},
{"group":"API 연결 › Nightmare · 그림","n":"생성값 직접 지정","key":"nai.nightmare_custom","k":"sw","v":false},
{"group":"API 연결 › Nightmare · 그림","n":"스텝","key":"nai.nightmare_steps","k":"num","v":20},
{"group":"API 연결 › Nightmare · 그림","n":"가이던스","key":"nai.nightmare_cfg","k":"num","v":6},
{"group":"API 연결 › 목소리 · 연결","n":"거쳐 가는 곳","key":"tts:fish.via","k":"seg","v":"fish","o":[["fish","직접"],["openrouter","OpenRouter"]]},
{"group":"API 연결 › 목소리 · 연결","n":"모델","key":"tts:fish.model","k":"sel","v":"s2.1-pro","special":"orOwn","o":[["s3-pro","s3-pro"],["s3-pro-free","s3-pro-free"],["s2.1-pro","s2.1-pro"],["s2-pro","s2-pro"],["s1","s1"],["drama-3","drama-3"],["custom","직접 적기"]]},
{"group":"API 연결 › 목소리 · 연결","n":"모델 버전","key":"tts:irodori.version","k":"seg","v":"v4","o":[["v4","기존 (v4)"],["v5","v5"]]},
{"group":"API 연결 › 목소리 · 연결","n":"연결 방식","key":"tts:gemini.via","k":"seg","v":"studio","o":[["studio","AI Studio"],["vertex","Vertex"],["openrouter","OpenRouter"]]},
{"group":"API 연결 › 목소리 · 연결","n":"모델","key":"tts:qwen3.model","k":"seg","v":"1.7b","o":[["1.7b","1.7B"],["0.6b","0.6B"]]},
{"group":"API 연결 › 목소리 · 연결","n":"모델","key":"tts:eleven.model","k":"sel","v":"eleven_v4","special":"orOwn","o":[["eleven_v4","v4 · 감정 태그 (추천)"],["eleven_v4_turbo","v4 Turbo · 빠름"],["eleven_v3","v3 · 감정 태그"],["eleven_multilingual_v2","Multilingual v2 · 태그 없음"],["eleven_flash_v2_5","Flash v2.5 · 가장 빠름"],["custom","직접 적기"]]},
{"group":"API 연결 › 목소리 · 연결","n":"감정 폭","key":"tts:eleven.stability","k":"seg","v":"","special":"pick","o":[["","목소리대로"],["0.3","크게"],["0.5","보통"],["0.8","차분하게"]]},
{"group":"API 연결 › 목소리 · 연결","n":"파일 형식","key":"tts:irodori.format","k":"seg","v":"mp3","o":[["mp3","mp3"],["wav","wav"]]},
{"group":"API 연결 › 목소리 · 연결","n":"성격을 말투에 담기","key":"tts:gemini.persona","k":"sw","v":true},
{"group":"API 연결 › 목소리 · 연결","n":"새 인물 목소리","key":"tts:gemini.assign","k":"sel","v":"design","o":[["design","특징에 맞춰 만들기"],["embedding","목록에서 바로"],["list","고르는 모델로"]]},
{"group":"API 연결 · 연결","n":"서비스","key":"work:site","k":"sel","v":"safe","o":[["safe","Safebooru"],["dan","Danbooru"],["gel","Gelbooru"]]},
{"group":"API 연결 · 연결","n":"서비스","key":"snd:embed.provider","k":"sel","v":"openrouter","special":"embedSite","o":[["openai","OpenAI"],["voyage","Voyage"],["openrouter","OpenRouter"],["openai_compat","OpenAI 호환"],["lmstudio","LM Studio · 내 컴퓨터"],["ollama","Ollama · 내 컴퓨터"],["custom","직접 적기"]]},
{"group":"API 연결 · 연결","n":"요청 형식","key":"tts:jev.format","k":"sel","v":"openrouter","o":[["openrouter","OpenRouter Decisions"],["typesafe","TypeSafe System One"]]},
{"group":"감정 에셋 생성 설정 · 그리기","n":"모델","key":"emo:family","k":"seg","v":"v5","o":[["v5","V5"],["v4","V4.5"]]},
{"group":"감정 에셋 생성 설정 · 그리기","n":"배경","key":"emo:transparent","k":"seg","v":"true","as":"bool","o":[["true","투명"],["false","흰색"]]},
{"group":"감정 에셋 생성 설정 · 그리기","n":"크기","key":"emo:width","k":"sel","v":"832x1216","special":"size","dims":["emo:width","emo:height"],"o":[["832x1216","세로 832×1216"],["1024x1024","정사각 1024×1024"],["custom","직접 정하기"]]},
{"group":"감정 에셋 생성 설정 · 그리기","n":"가로","key":"emo:width","k":"num","v":832,"unit":"px"},
{"group":"감정 에셋 생성 설정 · 그리기","n":"세로","key":"emo:height","k":"num","v":1216,"unit":"px"},
{"group":"감정 에셋 생성 설정 · 그리기","n":"품질","key":"emo:effort","k":"sel","v":"follow","o":[["follow","그림 설정대로"],["high","높게"],["medium","빠르게"]]},
{"group":"스타일 목록 · 목록","n":"그림 가져올 때 태그 필터링","key":"card.preset_from_image_filter","k":"sw","v":false},
{"group":"원작 캐릭터 · 검색","n":"작품을 고르지 않았을 때","key":"work:global","k":"sel","v":"ask","o":[["ask","확인 후 검색"],["allow","바로 검색"],["block","검색 차단"]]},
{"group":"원작 캐릭터 · 미리보기 사진","n":"사진 캐시 용량","key":"work:photoCacheMB","k":"num","v":50,"unit":"MB"},
{"group":"원작 캐릭터 · 새 캐릭터 자동 등록","n":"새 원작 인물 자동 분류","key":"work:auto","k":"sw","v":true},
{"group":"원작 캐릭터 · 새 캐릭터 자동 등록","n":"외형·의상 빈칸 자동 보완","key":"work:posts","k":"sw","v":false},
];
/**
 * The shell's own scripts, run against the tree they are given. `document` is that tree (a shadow root made to
 * look like a document), SHELL_HOOKS is how real settings come in, SHELL_API is filled with the shell's functions.
 */
export function runShell(document, SHELL_HOOKS, SHELL_API) {
function omniLessons() {
  function step(scene, title, text, target, choices, result, field) {
    const lesson = { title, text, target, choices, result, scene };
    if (field) lesson.field = field;
    return lesson;
  }

  return {
    '홈': [
      step('options', '전원 켜기', '홈에 「꺼져 있어요」가 보여요. 전원을 켜 보세요.', '전원', ['Lite 모드', '전원', '빠른 설정'], '「켜져 있어요」로 바뀌어요. 삽화와 소리는 따로 켤 수 있어요.'),
      step('options', '권한 확인', '그림 저장이 안 될 때 Risu 권한을 열어 보세요.', 'Risu 권한', ['API 연결', '관리', 'Risu 권한'], '항목별 허용 상태가 보여요. 거절된 항목은 다시 검사할 수 있어요.'),
      step('options', '처음 쓸 기능 고르기', '그림과 목소리를 한 번에 준비하려면 빠른 설정을 열어 보세요.', '빠른 설정', ['빠른 설정', '그림', '소리'], '쓸 기능을 고르면 필요한 설정이 아래에 나와요. 적용하기 전까지는 그대로예요.'),
    ],

    '빠른 설정': [
      step('options', '삽화로 시작하기', '한 번에 고르기에서 그림만 켜 보세요.', '그림만', ['목소리만', '그림만', '그림 + 목소리', '전부 켜기'], '삽화에 필요한 그림 모드와 태그 생성 설정이 보여요.'),
      step('options', '답장 전체 읽기', '그림 태그 생성에서 글이 끝난 뒤 장면을 고르게 해 보세요.', '답장 후', ['답장 중 · 메인', '답장 중 · 보조', '키워드', '답장 후'], '답장이 완성된 뒤 전체 내용을 보고 장면을 골라요.'),
      step('options', '한 장만 그리기', '처음에는 한 답장에 한 장씩 그려 보세요.', '1장', ['1장', '1~2장', '2~3장', '3~4장'], '그림 수를 한 장으로 정했어요. 아래에서 바뀔 항목을 확인하세요.'),
      step('options', '변경 내용 확인', '바뀌는 항목을 확인하고 적용해 보세요.', '적용', ['처음대로', '적용'], '고른 설정이 한꺼번에 반영돼요. 필요한 키는 API 연결에서도 설정할 수 있어요.'),
    ],

    '그림': [
      step('chat', '글이 나오는 동안 준비하기', '생성 시점을 답장 중으로 바꿔 보세요.', '답장 중 생성', ['답장 중 생성', '답장 후 생성'], '답장이 끝나기 전부터 그림을 준비해요. 아래에 태그 작성 방법이 보여요.'),
      step('options', '태그 작성 맡기기', '답장은 메인 모델이 쓰고 그림 태그는 보조 모델이 쓰게 해 보세요.', '보조 모델', ['메인 모델', '보조 모델'], '그림 태그를 별도로 요청해요. 생성 기준을 고를 수 있어요.'),
      step('chat', '상태창 앞에서 멈추기', '생성 기준에서 키워드를 고르고 감지할 말로 상태창을 넣어 보세요.', '키워드', ['AI가 위치 선택', '키워드'], '처음 나온 「상태창」 앞까지 한 번만 태그를 만들어요. 키워드는 세 글자 이상으로 써요.', '상태창'),
      step('chat', '원하는 장면만 그리기', '태그 완성 시 자동으로 그리기를 꺼 보세요.', '태그 완성 시 자동으로 그리기', ['그림 누락 시 답장 후 자동 생성', '태그 완성 시 자동으로 그리기'], '분홍색 대기 칸을 눌러야 그려요. 태그 작성 비용은 들 수 있어요.'),
      step('options', '거리 풍경을 넓게 담기', '그림 비율을 가로로 정해 보세요.', '가로', ['알아서', '가로', '세로', '정사각'], '모든 일반 삽화가 가로로 나와요. 크기는 API 연결에서 정해요.'),
      step('cards', '대표 그림 활용하기', 'NovelAI에서 인물의 생김새를 따라 그리도록 캐릭터를 닮게 설정해 보세요.', '정밀 참고', ['안 씀', '정밀 참고', 'Vibe'], '기본 설정에서는 입은 코스튬의 그림을 먼저 쓰고 없으면 대표 그림을 써요.'),
      step('storage', '원본 형식 고르기', '화질 · 저장에서 저장 형식을 PNG 원본으로 골라 보세요.', 'PNG 원본', ['WebP', 'PNG 원본'], 'Omni가 원본 PNG를 사용해요. 인레이 저장소에서는 Risu가 다시 변환할 수 있어요.'),
    ],

    '소리': [
      step('audio', '대사 읽기 켜기', '목소리 연결을 마쳤다면 목소리로 읽기를 켜 보세요.', '목소리로 읽기', ['배경 음악', '효과음', '목소리로 읽기'], '새 답장 자동 재생과 나레이션 설정이 보여요.'),
      step('chat', '대사만 듣기', '설명문은 건너뛰도록 「나레이션도」를 꺼 보세요.', '나레이션도', ['새 답장이 오면 바로', '나레이션도', '끝까지 이어 읽기'], '「비가 내렸다」는 건너뛰고, 린이 말한 대사는 읽어요.'),
      step('chat', '화자가 없는 대사 살리기', '이름 없는 큰따옴표에서 항상 읽기를 골라 보세요.', '항상 읽기', ['나레이션처럼', '항상 읽기'], '나레이션을 꺼도 “우산 있어요?”처럼 이름 없는 대사는 읽어요.'),
      step('form', '상태창 건너뛰기', '읽지 않을 것의 고급에서 상태창이 든 줄을 통째로 빼 보세요.', '이 말이 든 줄', ['빼고 읽을 글자', '이 말이 든 줄', '빼고 읽을 정규식'], '「상태창 체력 80」이 있는 줄을 건너뛰어요.', '상태창'),
      step('audio', '대사 중 음악 줄이기', '배경 음악을 켜고 목소리가 나올 때의 크기를 20%로 맞춰 보세요.', '목소리가 나올 때', ['크기', '목소리가 나올 때', '고르는 방법'], '평소 음악 크기를 유지하면서 대사를 읽는 동안만 20%로 낮춰요.', '20'),
      step('audio', '효과음 직접 재생', '효과음의 언제에서 누를 때만 재생하도록 골라 보세요.', '누를 때만', ['읽으면서', '누를 때만'], '§똑똑§이 나와도 자동으로 울리지 않아요. 직접 눌러 들을 수 있어요.'),
    ],

    '뷰어·감정': [
      step('chat', '이어 보기', '채팅 버튼으로 열기에서 보던 곳을 골라 보세요.', '보던 곳', ['없음', '보던 곳', '화면 가운데', '둘 다'], '채팅에 보던 위치에서 뷰어를 여는 버튼이 생겨요.'),
      step('chat', '대사 한 번에 보기', '글자 빠르기를 즉시로 맞춰 보세요.', '즉시', ['빠르게', '보통', '느리게', '즉시'], '장면을 넘기면 “우산 같이 쓸까요?”가 한 번에 보여요.'),
      step('cards', '봇의 표정 활용하기', '감정 에셋 사용을 켠 뒤 봇에 든 그림을 쓰게 해 보세요.', '봇에 든 그림 쓰기', ['없는 표정은 그려서 채우기', '봇에 든 그림 쓰기', '배경 지우기'], '봇에 등록된 표정 그림도 찾아서 써요. 새로 그릴지는 별도로 정해요.'),
      step('chat', '인물이 남는 시간 정하기', '말한 뒤 남는 줄에서 두 줄을 골라 보세요.', '2줄', ['1줄', '2줄', '3줄', '답장 끝까지'], '린의 말이 끝난 뒤에도 다음 두 줄 동안 무대에 남아요.'),
      step('gallery', '장소별 그림 찾기', '배경 목록에서 이 봇의 장소를 살펴보세요.', '배경 목록', ['감정 에셋 만들기', '배경 목록', '감정 에셋 생성 설정'], '이 봇에서 쓸 배경과 여러 봇이 함께 쓰는 공용 배경을 볼 수 있어요.'),
    ],

    '캐릭터': [
      step('cards', '새 캐릭터 추가', '이 채팅 목록에서 린을 새 캐릭터로 추가해 보세요.', '새 캐릭터', ['새 캐릭터', '선택 모드', '새 폴더'], '새 카드의 외형 탭이 열려요. 이름과 외형은 고칠 때마다 저장돼요.'),
      step('form', '이름 정하기', '이름 탭에서 캐릭터 이름을 한린으로 적어 보세요.', '이름', ['외형', '이름', '목소리', '감정', '참고'], '목록에서 한린으로 보여요. 성과 이름의 한·영 표기도 따로 적을 수 있어요.', '한린'),
      step('form', '별칭 연결하기', '답장에서 린이나 Rin으로 불러도 알아보도록 별칭을 넣어 보세요.', '다르게 부르는 이름', ['성', '이름 (성 빼고)', '다르게 부르는 이름'], '린과 Rin도 한린을 찾을 때 쓰여요. 별칭은 쉼표로 나눠요.', '린, Rin'),
      step('cards', '사용 범위 정하기', '쓰는 곳에서 다른 봇과도 공유할 수 있는 전역 캐릭터를 골라 보세요.', '전역 캐릭터', ['이 채팅', '전역 캐릭터'], '다른 봇에서도 한린을 쓸 수 있어요. 이 봇에서만 쓰려면 이 채팅을 골라요.'),
      step('form', '원작에서 외형 찾기', '외형 탭의 불러오기에서 단브루를 열어 보세요.', '단브루', ['로어북', '내 파일', '에셋', '말로', '단브루'], '작품을 고르고 캐릭터 이름이나 태그로 검색할 수 있어요.'),
      step('form', '원작 태그 가져오기', '검색 결과에서 한 명을 고르고 현재 코스튬에 적용해 보세요.', '현재 코스튬에 적용', ['사진도 저장', '단브루 보완', '현재 코스튬에 적용', '취소'], '원작 태그와 불러온 항목만 바뀌어요. 한린이라는 이름과 나머지 칸은 그대로예요.'),
      step('form', '머리 색 설정', '기본 코스튬에서 검은 머리 태그를 넣어 보세요.', '머리 색', ['눈', '머리 모양', '머리 색', '얼굴'], '머리 색은 black hair예요. 단발이나 앞머리는 머리 모양에 적어요.', 'black hair'),
      step('form', '셔츠 입히기', '기본 코스튬의 상의에 흰 셔츠를 넣어 보세요.', '상의', ['상의', '하의', '소품 · 무기'], '상의에 white shirt가 들어갔어요. 하의와 소품은 따로 바꿀 수 있어요.', 'white shirt'),
      step('form', '상의 고정하기', '상의 칸 위의 고정 자물쇠를 잠가 보세요.', '고정', ['상의', '고정', '하의'], '장면이 바뀌어도 이 상의 태그를 유지해요. 다른 칸의 자물쇠는 그대로예요.'),
      step('cards', '비 오는 날 입을 옷 추가', '코스튬 카드의 + 추가를 누르고 1번 옷에 우비라는 이름을 붙여 보세요.', '+ 추가', ['옷장', '+ 추가', '기본', '크게 보기'], '1번 우비가 생겼어요. 새 코스튬의 각 칸은 [base]로 시작해요.', '우비'),
      step('form', '기본 머리 색 따라가기', '우비의 머리 색에 [base]를 넣어 보세요.', '머리 색', ['머리 모양', '머리 색', '눈'], '기본의 black hair를 따라가요. 기본 색을 바꾸면 여기도 바뀌어요. 빈칸은 태그가 없다는 뜻이에요.', '[base]'),
      step('form', '우비만 다른 색으로', '1번 우비의 상의를 노란 비옷으로 바꿔 보세요.', '상의', ['하의', '소품 · 무기', '상의'], '우비에는 yellow raincoat가 들어가고 기본 옷에는 흰 셔츠가 남아요.', 'yellow raincoat'),
      step('form', '입을 상황 적기', '언제 입을까에 우비를 꺼낼 상황을 적어 보세요.', '언제 입을까', ['코스튬 이름', '언제 입을까'], '장면에 맞는 코스튬을 고를 때 이 설명을 참고해요.', '비 오는 날 밖을 걸을 때'),
      step('form', '1번 옷의 상의 빌리기', '2번 산책복을 추가하고 상의 칸에 [1]을 넣어 보세요.', '상의', ['상의', '하의', '소품 · 무기'], '산책복도 1번 우비의 노란 비옷을 따라가요. [우비]로도 같은 옷을 가리킬 수 있어요.', '[1]'),
      step('gallery', '닮게 그릴 그림 등록', '참고 탭에서 한린의 얼굴이 잘 나온 그림을 대표 그림으로 골라 보세요.', '대표 그림', ['예시 그림', '대표 그림'], '닮게 그리기를 켜면 코스튬 그림이 없을 때 대표 그림을 써요. 예시 그림은 목록에 보여요.'),
      step('audio', '한린에게 목소리 배정', '목소리 탭에 카드가 없으면 먼저 만들고, 목소리를 눌러 목록에서 골라 보세요.', '목소리', ['분위기', '목소리 성별', '목소리'], '목록에서 고른 차분한 목소리가 한린의 카드에 연결됐어요.'),
      step('audio', '자동 교체 막기', '목소리 고급의 자동 교체에서 지금 고른 목소리를 고정해 보세요.', '이 목소리 고정', ['허용', '이 목소리 고정'], '자동으로 목소리를 고를 때도 한린의 목소리는 유지돼요.'),
      step('cards', '대사에 나온 표정 채우기', '봇 채팅을 열고 감정 탭에서 기본 코스튬에 필요한 표정만 만들어 보세요.', '대사에 나온 감정 에셋 만들기', ['기본 표정 전부', '대사에 나온 감정 에셋 만들기', '다시 만들기'], '대사에 나온 웃음과 놀람 중 웃음이 이미 있다면 놀람만 새로 그려요.'),
      step('cards', '폴더 만들기', '전역 캐릭터 목록에서 새 폴더를 만들고 동료라고 이름을 붙여 보세요.', '새 폴더', ['선택 모드', '새 캐릭터', '새 폴더'], '동료 폴더가 생겼어요. 캐릭터 카드를 폴더 위로 끌면 안에 들어가요.', '동료'),
      step('cards', '여럿을 한 번에 옮기기', '선택 모드를 켜고 한린과 진우를 체크해 보세요.', '선택 모드', ['선택 모드', '새 폴더', '새 캐릭터'], '두 명을 골랐어요. 체크한 카드 하나를 동료 폴더로 끌면 두 명이 함께 이동해요.'),
    ],

    '스타일': [
      step('cards', '수채화 스타일 추가', '새 스타일을 열고 이름을 빗속의 수채화로 적어 보세요.', '새 스타일', ['선택 모드', '새 스타일', '새 폴더'], '목록에 빗속의 수채화가 생겼어요. 모델과 태그를 정할 수 있어요.', '빗속의 수채화'),
      step('prompt', '그림체 태그 넣기', '수채화 느낌을 낼 태그를 넣어 보세요.', '넣을 태그', ['넣을 태그', '뺄 태그'], '이 스타일을 쓸 때 watercolor가 그림 프롬프트에 들어가요.', 'watercolor'),
      step('prompt', '피하고 싶은 표현 적기', '흐릿한 그림을 줄이고 싶다면 뺄 태그에 적어 보세요.', '뺄 태그', ['넣을 태그', '뺄 태그'], '네거티브를 지원하는 설정에서 blurry를 피하도록 요청해요.', 'blurry'),
      step('gallery', '그림체 참고하기', 'NAI5 스타일의 참고 그림에서 수채화 그림체를 따라갈 그림을 골라 보세요.', '그림체 그림', ['예시 그림', '그림체 그림'], '이 스타일을 쓸 때 그림체만 정밀 참고로 보내요. 예시 그림은 목록에서 볼 수 있어요.'),
      step('options', '우선순위 정하기', '쓰는 순서에서 수채화 스타일을 1순위로 정해 보세요.', '1순위', ['안 씀', '2순위', '1순위'], '스타일 카드에 1순위 표시가 붙어요. 다른 스타일을 1순위로 고르면 바뀌어요.'),
    ],

    '프롬프트': [
      step('prompt', '개인 지침 덧붙이기', '기본 모드에서 1번 지침 뒤에 구도 요청을 덧붙일 노트를 열어 보세요.', '메인 태거 노트 2', ['메인 태거 노트 1', '메인 태거 노트 2', '만화 노트'], '2번 노트에 쓴 내용은 1번 뒤에 붙어요. 직접 입력을 비우면 1번만 보내요.'),
      step('prompt', '노트 재사용하기', '글에 구도 요청을 적고 이름을 정한 뒤 프리셋으로 저장해 보세요.', '프리셋으로 저장', ['프리셋', '이름', '글', '프리셋으로 저장'], '저장한 구도 지침을 1번과 2번 노트에서 다시 고를 수 있어요.', '두 사람이 함께 보이는 구도를 우선해 줘.'),
      step('prompt', '이 대화에만 배경 지정', '지금 대화에만 장소를 지정할 수 있도록 이 채팅 노트를 열어 보세요.', '이 채팅 노트', ['전체 공통 노트', '이 채팅 노트', '만화 노트'], '이 채팅 탭에서 장소와 스타일을 따로 정할 수 있어요.'),
      step('prompt', '현재 장소 적기', '지금 장소에 비 오는 카페의 태그를 적어 보세요.', '지금 장소', ['지금 장소', '뒤에 붙일 말'], '이 채팅의 장소에 카페, 창가, 비가 기록돼요.', 'cafe, window, rain'),
      step('prompt', '만화에만 지시하기', '만화 컷의 흐름에 대한 요청을 만화 노트에 적어 보세요.', '만화 노트', ['전체 공통 노트', '에셋 태거 노트', '만화 노트'], '만화 태그를 작성할 때 컷 구성 요청을 참고해요.', '첫 컷에는 장소가 잘 보이게 해 줘.'),
    ],

    '목소리': [
      step('cards', '목소리 등록 시작', 'Irodori 서버가 연결된 연습 목록에서 새 목소리를 열어 보세요.', '새 목소리', ['새 폴더', '선택 모드', '새 목소리'], '목소리에 이름과 느낌을 적고, 등록 방법을 고를 수 있어요.'),
      step('audio', '목소리 묘사하기', '목소리 종류에서 설명으로 생성을 고르고 원하는 소리를 적어 보세요.', '설명으로 생성', ['직접 등록', '설명으로 생성', 'Fish Audio'], '어떤 목소리 칸에 말투와 음색을 적었어요. 실제 생성에는 서버가 필요해요.', '차분하고 낮은 목소리로 또박또박 말해요.'),
      step('audio', '설명으로 목소리 만들기', '이름을 차분한 목소리로 정한 뒤 설명으로 만들기를 눌러 보세요.', '설명으로 만들기', ['▶ 듣기', '설명으로 만들기', '넣기'], '서버에서 설명에 맞는 목소리를 만들면 목록에 등록돼요.', '차분한 목소리'),
      step('audio', '등록한 목소리 듣기', '목록에서 차분한 목소리 카드를 고르고 듣기를 눌러 보세요.', '듣기', ['수정', '듣기'], '실제 화면에서는 샘플로 말투를 확인해요. 연습에서는 소리를 내지 않아요.'),
      step('cards', '나레이션 지정하기', '기본 목소리에서 설명문을 읽을 자리를 골라 보세요.', '나레이션', ['여자 기본', '나레이션', '남자 기본'], '목소리를 눌러 목록에서 고르면 이 엔진의 나레이션에 적용돼요.'),
    ],

    '음악': [
      step('cards', '배경 음악 추가', '새 음악을 열고 곡 이름을 비 오는 밤으로 적어 보세요.', '새 음악', ['새 음악', '선택 모드', '새 폴더'], '새 곡을 어디에서 가져올지 고를 수 있어요.', '비 오는 밤'),
      step('audio', '파일로 가져오기', '가져올 곳에서 내 파일을 선택해 보세요.', '내 파일', ['주소', '내 파일', '만들기'], '파일 고르기가 보여요. 연습에서는 내 기기에 있는 예시 곡을 골랐다고 할게요.'),
      step('form', '어울리는 장면 설명', '비 오는 밤을 어느 장면에 틀지 적어 보세요.', '어울리는 상황', ['이름', '느낌', '어울리는 상황', '폴더'], '곡을 고를 때 참고할 장면이 생겼어요. 느낌에는 차분함 같은 특징을 적어요.', '비 오는 날 카페에서 쉬는 장면'),
      step('audio', '목록에 곡 넣기', '파일과 이름을 확인하고 넣기를 눌러 보세요.', '넣기', ['파일 고르기', '넣기'], '목록에 비 오는 밤이 생겼어요. 카드의 ▶로 미리 들을 수 있어요.'),
      step('audio', '음악 켜기', '음악 설정을 열고 배경 음악을 켜 보세요.', '배경 음악', ['목소리로 읽기', '배경 음악', '효과음'], '곡을 고르는 방법과 평소 음량, 대사 중 음량을 정할 수 있어요.'),
    ],

    '효과음': [
      step('cards', '노크 소리 추가', '새 효과음을 열고 이름을 노크로 정해 보세요.', '새 효과음', ['선택 모드', '새 효과음', '새 폴더'], '가져올 곳과 이 소리에 연결할 낱말을 정할 수 있어요.', '노크'),
      step('audio', '녹음 파일 선택', '직접 녹음한 노크 소리를 쓰도록 내 파일을 골라 보세요.', '내 파일', ['내 파일', '주소', '만들기'], '파일 고르기에서 예시 녹음 파일을 준비했어요. 아직 목록에는 들어가지 않았어요.'),
      step('form', '노크에 낱말 연결', '이 낱말이 나오면 칸에 노크 소리를 나타내는 말 두 개를 적어 보세요.', '이 낱말이 나오면', ['어울리는 상황', '이 낱말이 나오면', '느낌'], '똑똑과 톡톡을 같은 소리에 연결할 수 있어요. 낱말은 쉼표로 나눠요.', '똑똑, 톡톡'),
      step('audio', '노크 등록하기', '파일과 낱말을 확인하고 넣기를 눌러 보세요.', '넣기', ['파일 고르기', '넣기'], '노크가 효과음 목록에 들어갔어요. 효과음 낱말에서 연결을 다시 살펴볼 수 있어요.'),
    ],

    '효과음 낱말': [
      step('cards', '연결이 필요한 말 찾기', '아직 소리가 없는 낱말을 모아 보세요.', '아직 없는 것', ['정해 둔 것', '아직 없는 것'], '대사에 나왔지만 효과음을 정하지 않은 낱말을 찾을 수 있어요.'),
      step('form', '비슷한 말 묶기', '정해 둔 것에서 새 묶음을 열고 발소리를 두 가지로 적어 보세요.', '새 묶음', ['선택 모드', '새 묶음'], '저벅과 저벅저벅을 한 묶음으로 준비했어요.', '저벅, 저벅저벅'),
      step('audio', '소리 연결하기', '효과음에서 발소리를 고르고 넣기를 눌러 보세요.', '넣기', ['▶ 듣기', '넣기'], '§저벅§과 §저벅저벅§에 모두 발소리가 연결됐어요. 쓰기 스위치로 묶음을 끌 수 있어요.'),
    ],

    '갤러리': [
      step('gallery', '최근 그림 찾기', '캐릭터 · 채팅에서 린을 검색하고 최신순으로 보세요.', '최신', ['최신', '오래된', '★만'], '린과 관련된 그림을 봇별로 최근에 추가한 순서로 볼 수 있어요.', '린'),
      step('gallery', '한 장 펼치기', '마음에 드는 그림을 고르고 크게 보기를 눌러 보세요.', '크게 보기', ['저장', '크게 보기'], '큰 그림과 함께 즐겨찾기, 저장, 샷 태그 수정이 보여요.'),
      step('gallery', '별표 달기', '카페 그림에 즐겨찾기 별을 달아 보세요.', '☆ 즐겨찾기', ['저장', '샷 태그 수정', '☆ 즐겨찾기', '닫기'], '별이 채워졌어요. 목록에서 ★만을 고르면 별을 단 그림만 보여요.'),
      step('gallery', '그림 여러 장 보관하기', '선택 모드에서 그림 두 장을 체크하고 ⋯에서 ZIP으로 내보내 보세요.', '고른 그림 ZIP으로', ['고른 그림 ZIP으로', '갤러리 ZIP 불러오기'], '선택한 두 장을 ZIP으로 묶어요. 관리의 설정 백업과 별개예요.'),
      step('gallery', '보관한 그림 불러오기', '다른 채팅에서 ⋯를 열고 보관한 ZIP을 불러와 보세요.', '갤러리 ZIP 불러오기', ['고른 그림 ZIP으로', '갤러리 ZIP 불러오기'], '현재 채팅 갤러리에 사본이 생겨요. 예전 대사와 연결되지는 않고, 반복하면 중복돼요.'),
    ],

    'API 연결': [
      step('options', '그림 모델 선택', '그림 모델의 쓸 곳에서 NovelAI를 골라 보세요.', 'NovelAI', ['NovelAI', 'ComfyUI'], 'NovelAI로 그림을 요청하도록 정했어요. 같은 이름의 설정을 열면 버전별 키를 관리할 수 있어요.'),
      step('options', '글 모델 역할 고르기', '일반 삽화의 태그를 작성할 모델 설정을 열어 보세요.', '그림 태그 쓰기', ['그림 보고 외형 읽기', '만화 태그 쓰기', '그림 태그 쓰기', '캐릭터 · 에셋 만들기'], '태그를 쓸 글 모델을 Risu에서 고르거나 직접 연결할 수 있어요.'),
      step('options', 'Risu 보조 모델 사용', 'Risu에서 이미 설정한 보조 모델을 골라 보세요.', 'Risu 보조 모델', ['Risu 메인 모델', 'Risu 보조 모델', '직접 연결'], '그림 태그를 쓸 때 Risu 보조 모델을 사용해요. 실제 연결 상태는 연결 확인에서 점검해요.'),
      step('audio', '목소리 연결 찾기', '소리 모델에서 목소리 만드는 곳을 정하고 목소리 연결을 열어 보세요.', '목소리 연결', ['목소리 만드는 곳', '목소리 연결', '효과음 · 음악 만들기'], '고른 엔진에 따라 서버 주소나 키를 설정할 수 있어요. 연습에서는 입력할 필요가 없어요.'),
      step('form', 'ComfyUI 워크플로 준비', 'ComfyUI를 쓸 때는 연결 화면에서 워크플로 파일을 불러와 보세요.', '파일에서 불러오기', ['도움말', '파일에서 불러오기', 'Omni용으로 바꾸기'], '워크플로 내용에 JSON이 들어가요. 도움말에서 [[pos]]와 [[neg]] 같은 치환 자리를 확인할 수 있어요.'),
    ],

    '관리': [
      step('chat', '채팅 그림 크기 조절', '채팅 속 그림 크기를 75%로 줄여 보세요.', '채팅 속 그림 크기', ['남긴 그림 접어 두기', '채팅 속 그림 크기', '그림 크게 보기'], '채팅에서 보이는 크기만 줄어요. 저장한 파일의 해상도는 그대로예요.', '75'),
      step('storage', '설정 파일 백업', 'API 키도 같이 내보내기를 끈 채 모든 설정을 내보내 보세요.', '내보내기', ['내보내기', '불러오기'], '키를 제외한 설정 파일을 만들어요. 그림은 갤러리에서 따로 ZIP으로 보관해요.'),
      step('storage', '새 채팅 그림 저장 위치', '인레이를 지원하는 Risu에서 채팅 그림을 인레이 저장소로 바꿔 보세요.', '인레이 저장소', ['봇 에셋', '인레이 저장소'], '새 그림부터 인레이로 가요. 예전 그림은 원래 자리에 남고, 인레이 그림은 봇만 내보낼 때 빠져요.'),
      step('storage', '캐릭터 정보 따로 저장', '캐릭터 정보 · 목소리 배정에서 플러그인 저장소를 골라 보세요.', '플러그인 저장소', ['플러그인 저장소', '봇 로어북'], '변경을 확인하면 기존 로어북은 남겨 두고 정보를 복사해요. 봇 파일만 옮길 땐 캐릭터도 따로 내보내세요.'),
      step('storage', '그림 옮길 항목 찾기', '이미 만든 표정과 배경을 옮길 수 있는 저장 항목을 골라 보세요.', '감정 에셋 · 배경 그림', ['채팅 그림', '감정 에셋 · 배경 그림', '이 채팅 노트 · 캐릭터 노트'], '기존 감정 에셋과 배경은 인레이로 복사할 수 있어요. 봇 에셋으로 돌아갈 땐 파일로 저장한 뒤 다시 올려요.'),
    ],

    '배경': [
      step('gallery', '이 봇의 배경 찾기', '공용 목록에서 지금 대화 중인 봇의 목록으로 바꿔 보세요.', '이 봇', ['공용', '이 봇'], '현재 봇에 등록된 장소만 보여요. 다른 봇에서도 쓰는 장소는 공용에서 볼 수 있어요.'),
      step('gallery', '카페 배경 준비', '봇 채팅을 연 상태에서 새 배경을 눌러 보세요.', '새 배경', ['새 배경', '선택 모드'], '장소 태그를 적을 수 있어요. 실제로 그리면 그림 한 장만큼 비용이 들어요.'),
      step('prompt', '창가 풍경 그리기', '장소 태그로 실내 카페와 창문을 넣고 그리기를 눌러 보세요.', '그리기', ['장소 태그', '그리기'], '이 봇의 배경 목록에 카페가 생겨요. 타일을 두 번 누르면 크게 볼 수 있어요.', 'cafe, indoors, window, rain'),
    ],

    '채팅 화면': [
      step('chat', '답장 하나만 그리기', '그림 생성을 수동으로 정한 뒤 카페 장면의 답장에서 태그 생성을 눌러 보세요.', '태그 생성', ['태그 생성', '전부 리롤', '중지'], '선택한 답장에서 장면을 골라 그림 태그를 만들기 시작해요.'),
      step('chat', '한 장만 다시 그리기', '그림을 크게 열고 지금 보는 한 장만 리롤해 보세요.', '리롤', ['즐겨찾기', '리롤', '샷 태그', '원본'], '현재 그림만 다시 요청해요. 같은 답장에 있는 다른 그림은 그대로예요.'),
      step('prompt', '한 장의 태그 확인', '크게 보기에서 샷 태그를 열어 보세요.', '샷 태그', ['즐겨찾기', '샷 태그', '리롤'], '이 그림에 쓴 태그를 확인하고 수정할 수 있어요. 다른 컷의 태그는 그대로예요.'),
    ],
  };
}

;
/* All artwork and prompts below are fixtures. Keep the simulation independent of V and the host. */
function omniVisual(row, value, esc) {
  const {n='', id='', key='', info, enabled:on, index:i=0, label=''} = row;
  const num = Number.parseFloat(value) || 0;
  const note = t => '<div class="ogv-caption">'+esc(t)+'</div>';
  const pill = (t, state='') => '<span class="ogv-pill '+(state ? 'ogv-'+state : '')+'">'+esc(t)+'</span>';
  const tags = (...args) => '<div class="ogv-tags">'+args.join('')+'</div>';
  const mark = t => pill(t,'yes');
  const maybe = (t, show=on) => pill(t,show?'yes':'no');
  const scene = (content, text='') => '<div class="ogv-box">'+content+(text ? note(text) : '')+'</div>';
  const pair = (a,b,from,to) => '<div class="ogv-pair"><div>'+a+note(from)+'</div><span aria-hidden="true">→</span><div>'+b+note(to)+'</div></div>';
  const sky = `<svg aria-hidden="true" class="ogv-sky" viewBox="0 0 320 140" preserveAspectRatio="xMidYMid slice">
    <circle cx="231" cy="60" r="25" fill="#fff4c4"/><circle cx="231" cy="60" r="32" fill="none" stroke="#fff4c459"/>
    <path fill="#ffe6cda3" d="M40 41q14-6 26-4q16-9 32 0l37 5zM196 51l47-5q15-8 28-1l25 5z"/>
    <path d="M0 67L28 54 54 65 97 56 158 77 202 66 241 72 306 54 320 58V105H0Z" fill="#946687"/>
    <path d="M0 82q67-42 144 9q90-17 113-8l63-13V105H0Z" fill="#544b77"/>
    <path d="M0 95H320V140H0Z" fill="#756997"/><path d="M195 97h74m-61 4h44m-47 4h29m-13 4h29m-25 4h10" stroke="#ffc59e" stroke-width="2"/>
    <path d="M0 102H320M0 105H320M0 121H320M15 105v35m62-35v35m63-35v35m60-35v35m63-35v35" stroke="#353352" stroke-width="2"/>
    <path d="M20 0q103 55 181 0q65 31 119 14" fill="none" stroke="#392d53"/>
    <path d="M43 13h.1m33 10h.1m34 5h.1m31-4h.1m33-11h.1m56 0h.1m38 7h.1m38-1h.1" stroke="#fff0af" stroke-width="5" stroke-linecap="round"/>
  </svg>`;
  function person(boy=false, coat=false, detail=true, bun=false) {
    const hair=boy?'#313450':'#863d52', cloth=coat?'#ffc962':boy?'#69bac4':'#ff886d';
    return `<svg class="ogv-person" aria-hidden="true" viewBox="0 0 96 130" stroke="#362942" stroke-linejoin="round" stroke-width="2">
      ${boy?'':bun?'<circle cx="17" cy="17" r="15" fill="#863d52"/><circle cx="78" cy="17" r="15" fill="#863d52"/>':'<path fill="#632f49" d="M16 45Q11 85 3 90Q49 105 92 87Q78 68 80 37Z"/>'}
      <path fill="#32334e" d="M28 93H67L72 124H55L48 106L42 124H24Z"/>
      <path fill="#ffdab8" d="M18 82Q8 99 19 102Q25 103 26 92L70 89Q74 107 82 98Q84 93 79 84Z"/>
      <path fill="${cloth}" d="M36 61Q18 63 11 90L25 95L30 77L25 101Q48 105 72 101L66 78L71 95L85 91Q77 61 59 61Z"/>
      <path fill="#fff2da" d="M31 63L47 80L66 63M48 80V101"/><path fill="none" stroke="#ffffff88" stroke-width="3" d="M16 82L26 86M69 86L80 82"/>
      <path fill="#ffdab8" d="M17 37C9 33 7 51 22 51C28 72 70 72 75 51C90 49 85 33 79 37Q78 7 46 7Q16 7 17 37Z"/>
      <path fill="${hair}" d="${boy?'M17 48L8 27L16 28Q11 2 47 7L61 2L58 8Q88 5 79 46L69 28L59 36L58 24L34 34L33 27Z':'M16 49Q0 4 46 4Q91 3 80 50L69 31L55 29L51 19L48 29L26 32L23 54Z'}"/>
      <path d="M26 18Q34 13 42 13" fill="none" stroke="#ffffff48" stroke-width="4" stroke-linecap="round"/>
      <g class="ogv-eyes">
        <path d="M35 40v6M61 40v6" stroke-width="5" stroke-linecap="round"/>
        <path stroke="#fff" d="M34 40h1m25 0h1"/>
      </g>
      <path stroke="#f59e91" d="M26 50h8m27 0h8" stroke-width="4"/>
      <path d="M43 52q5 5 10 0" fill="none" stroke-linecap="round"/>
      ${detail&&!boy?'<path fill="#ffdf71" stroke-width="1.3" d="M72 12l2 6 7 1-6 4 2 7-6-5-6 4 3-7-5-4h7z"/>':''}
      <path fill="#fff2db" d="M24 119H43V128H16Q16 122 24 119ZM54 119H72Q80 122 80 128H54Z"/>
    </svg>`;
  }
  const actor=(boy, left, height, coat, detail, drag=false, bun=false)=>`<div ${drag?'data-og-drag="'+(boy?'진우':'린')+'"':''} class="ogv-actor" style="left:${left}%;top:${drag?53:13+height/2}%;height:${height}%">${person(boy,coat,detail,bun)}</div>`;
  const pic=(body='',style='')=>'<div class="ogv-pic '+style+'">'+sky+body+'</div>';
  const solo=(boy=false,coat=false,detail=true,style='')=>pic(actor(boy,50,118,coat,detail),style);
  const duo=(a=97,b=97)=>pic(actor(false,32,a)+actor(true,68,b));
  const speech = (large=false,strong=false)=>'<div class="ogv-talk'+(large?' ogv-big':'')+(strong?' ogv-heavy':'')+'">저기 봐!</div>';
  const page=()=>'<div class="ogv-page">'+pic(actor(false,40,151)+speech())+pic()+solo(true)+'</div>';
  const pov=()=>pic(actor(false,50,118)+'<svg aria-hidden="true" viewBox="0 0 260 140" class="ogv-sky"><path d="M12 143L56 108Q52 83 57 83Q60 83 65 95L81 72Q90 67 84 80L76 94Q94 87 87 103L69 121L48 143" fill="#ffdab8" stroke="#362942" stroke-width="2"/><path d="M2 143L51 109L70 124L48 143" fill="#69bac4" stroke="#362942" stroke-width="2"/></svg>');
  const pics=[solo,pic,()=>solo(true),()=>solo(false,true)];
  if (n==='에셋 태깅') {
    return scene(solo()+tags(pill('린 · 외형 없음'),pill('→'),on?mark('red hair, long hair'):pill('비워 둠')),
      on?'에셋에 저장된 NovelAI 태그로 외형을 채워요.':'에셋에서 외형을 가져오지 않아요.');
  }
  if (n==='메인 태깅에 포함') {
    return scene(solo()+tags(...(on?[mark('① 외형 + 장면 태그')]:[pill('① 외형 준비'),pill('→'),mark('② 장면 태그')])),
      on?'메인 모델을 한 번만 불러요.':'외형부터 따로 준비해요.');
  }
  if (n==='그림은 따로 읽기') {
    return scene(solo()+tags(pill('그림 정보 없음'),maybe('그림 보고 외형 읽기'),on?mark('red hair'):''),
      on?'그림을 읽는 모델을 한 번 더 불러요.':'그림을 따로 보내지 않아요.');
  }
  if (n==='속옷 사용') {
    return scene(tags(pill('기본 코스튬'),pill('여행복'))+note('같은 속옷 설정을 공유해요.')+
      tags(maybe('상의 태그',on),maybe('하의 태그',on)),on?'겉옷에 가린 부분은 태그를 넣지 않아요.':'저장한 태그는 남고 그림에 사용하지 않아요.');
  }
  if (n==='성기 태그는 보일 때만') {
    return scene(tags(pill('화면 안'),pill('→'),mark('✓ 보이는 부위'))+
      tags(pill('가려진 부위'),pill('→'),on?maybe('부위 태그',false):pill('기본 규칙 적용')),
      on?'가려진 부위의 태그는 제외해요.':'보이는 부위만 고르는 추가 조건을 꺼요.');
  }
  if (n==='조건 태그') {
    return scene(tags(pill('sunset'),pill('→'),mark('＋ warm light'))+duo()+tags(mark('sunset'),mark('warm light'),pill('ocean')),
      '노을 장면을 찾으면 따뜻한 빛을 추가하는 규칙이에요.');
  }
  if (['Steps','샘플러','가이던스','리스케일','스케줄'].includes(n)) {
    const comic=key.startsWith('card.comic_');
    const sample={Steps:'28',가이던스:'5',리스케일:'0.4',샘플러:'Euler',스케줄:'karras'}[n];
    const usingDefault=comic&&!value&&row.k==='sel';
    const chosen=usingDefault?'그림 설정 따름':label||sample;
    const explanation={Steps:'단계별로 노이즈를 줄여 그림을 완성해요.',샘플러:'노이즈를 줄이는 계산 방법이에요.',
      가이던스:'높일수록 태그의 지시를 강하게 반영해요.',리스케일:'과한 색과 명암을 줄이는 정도예요.',스케줄:'단계마다 줄일 노이즈의 양을 정해요.'}[n];
    return scene('<div class="ogv-process">'+(comic?page():duo())+'</div>'+
      tags(pill(comic?'만화':'그림'),mark(n+' · '+chosen)),comic&&row.k==='text'?'입력 예시예요. 비우면 그림 설정을 따라요.':explanation);
  }
  if (n==='V5 품질') {
    const quick=value==='medium'||i===1;
    return scene(duo()+tags(mark(quick?'14 Steps':'설정한 Steps'),mark(quick?'Euler Ancestral':'설정한 샘플러'))+
      tags(maybe('네거티브',!quick),maybe('정밀 참고',!quick)),quick?'NAI5 Full의 빠른 생성 예시예요.':'설정한 옵션으로 그려요.');
  }
  if (n==='🆙 버튼이 하는 일') {
    const larger=i!==0;
    return scene(pair(solo(),solo(),'768 × 1024',larger?'1536 × 2048':'768 × 1024')+
      tags(mark(i===2?'해변.webp':'해변.png'),pill(larger?'확대 · Anlas 사용':'PNG 원본')));
  }
  if (n==='가벼운 모델용 전처리') {
    return scene('<div class="ogv-chat">“노을 봐!” 린과 진우가 바다를 바라봤다.</div>'+
      tags(pill('답장 원문'),maybe('요약 · 두 사람과 노을'),mark('장면 태그'))+duo(),
      on?'모델을 한 번 더 불러 요약을 만들고 원문과 함께 읽어요.':'원문을 바로 태깅해요.');
  }
  if (/^프롬프트 · 기본 예제( \(Lite\))?$/.test(n)) {
    const lite=n.endsWith('(Lite)');
    return scene(tags(pill(lite?'Lite 지시문 3개':'수정한 프롬프트'),pill('선택한 기본 예제'))+
      tags(mark('↓ 이 버전의 원문으로 복원'))+tags(pill('✓ 직접 입력한 노트 유지'),pill('✓ 내 프리셋 유지')),
      '따로 저장하지 않은 수정 내용은 초기화하면 사라져요.');
  }
  if (info==='coords'||n==='인물 좌표 정하기') {
    return scene(on ? pic('<div class="ogv-grid"></div>'+actor(false,27,76,false,true,true)+actor(true,73,76,false,true,true),'ogv-stage') : duo(96,85),
      on ? '두 사람을 끌어서 자리를 바꿔 보세요.' : '좌표 없이 NovelAI가 배치해요.');
  }
  if (info==='frame'||n==='화면에 보이는 것만') {
    return scene(pic(actor(false,50,84)+(on?'<div class="ogv-cut"></div>':''),'ogv-stage')+
      tags(mark('red hair'),mark('smile'),on?maybe('shoes',false):pill('구도 자동 판단')), on?'얼굴만 잡은 장면이라 신발 태그를 빼요.':'구도를 따로 적도록 요청하지 않아요.');
  }
  if (['whenDraw','whoDraw','drawBasis','drawKeyword','drawNow','drawStart','drawRescue'].includes(id)) {
    const end=id==='whenDraw' ? i===1 : id==='drawStart'||id==='drawRescue';
    const stop=id==='drawRescue'&&!on, wait=id==='drawNow'&&!on, manual=id==='drawStart'&&i===1;
    const keyword=id==='drawKeyword'||(id==='drawBasis'&&i===1);
    const caption={whenDraw:end?'답장 완료 → 전체 읽기 → 장면 선택':'첫 장면 준비 → 답장 계속',whoDraw:i===1?'메인 모델이 쓴 글 → 보조 모델이 태그 작성':'메인 모델이 글과 태그를 함께 작성',drawBasis:keyword?'첫 키워드 앞까지만 태깅':'그림 자리를 기준으로 태깅', drawKeyword:'첫 번째 ‘상태창’에서 한 번만 태깅',drawNow:wait?'태그 준비 완료 · 분홍 칸에서 시작':'태그 완성 → 바로 그리기',drawStart:manual?'선택한 답장에서 직접 시작':'새 답장이 끝나면 시작',drawRescue:stop?'그림 자리가 없으면 그대로 마쳐요.':'그림 자리가 0개라 답장 후 태깅해요.'}[id];
    const line=(t,s)=>'<div class="ogv-type" style="animation-delay:'+s+'s">'+t+'</div>';
    const art=stop?'':manual?tags(mark('＋ 태그 생성')):wait?'<div class="ogv-wait">그림 대기 · 1장</div>':'<div class="ogv-reveal">'+duo()+'</div>';
    return scene('<div class="ogv-chat" style="--ogv-at:'+(end?1.75:keyword?1.2:0.72)+'s">'+line('린과 진우가 바닷가에 도착했다.',0)+
      (keyword?line(mark('상태창')+'  해 질 무렵',0.7):'')+art+line('“오늘 노을, 정말 예쁘다!”',end?0.8:1.5)+'</div>',caption);
  }
  if (id==='drawBatch') {
    const batch=Math.max(1,num), calls=Math.ceil(5/batch);
    return scene(duo()+tags(...Array.from({length:calls},(_,j)=>mark(Array.from({length:Math.min(batch,5-batch*j)},(_,k)=>batch*j+k+1).join(' · ')))),'그림 자리 5개 → 보조 모델 '+calls+'회 호출');
  }
  if (id==='count'||n==='한 답장에') {
    const count=Math.max(1,Number((String(value).match(/\d+/g)||[]).pop())||1);
    return scene('<div class="ogv-strip">'+Array.from({length:Math.min(count,4)},(_,j)=>pics[j]()).join('')+'</div>','최대 '+count+'장'+(count>4?' 중 4장 예시':''));
  }
  if (n==='짧은 답장은 건너뛰기'||key==='card.auto_gen_char_limit') {
    const skip= n==='짧은 답장은 건너뛰기'?on:num>=120;
    return scene('<div class="ogv-chat">“오늘 노을, 정말 예쁘다!” …</div>'+(skip?'':duo())+tags(pill('답장 120자'),mark(skip?'건너뛰기':'그리기')));
  }
  if (n==='한 그림에 최대') {
    const count=Math.min(6,Math.max(1,num));
    return scene(pic(Array.from({length:count},(_,j)=>actor(j%2===1,100*(j+.5)/count,Math.min(95,221/count),j>1,j<4)).join('')),'한 장에 최대 '+count+'명');
  }
  if (n==='앞 대화 읽기') return scene(tags(maybe('그제 · 바다 약속',num>=2),maybe('어제 · 해변 도착',num>=1),mark('지금 · 노을'))+duo(), '지금 답장과 앞 대화 최대 '+num+'개');
  if (n==='태그 괄호') {
    const [open,close]=[['[[',']]'],['⟦','⟧'],['%%','%%'],['$$','$$'],['@@','@@']][i]||['[[',']]'];
    return scene(duo()+tags(mark(open),pill('그림 태그'),mark(close)));
  }
  if (id==='mixComic'||id==='mixPov'||id==='qsComicShare'||n==='만화'||n==='내 시점 (pov)') {
    const isPov=id==='mixPov'||n==='내 시점 (pov)', share=Math.min(100,Math.max(0,num));
    const sample=isPov?pov():page(), a=isPov?'일반 시점':'삽화', b=isPov?'내 시점':'만화';
    const demo=share===0?duo():share===100?sample:pair(isPov?pic(actor(false,27,74)+actor(true,73,74)):solo(),sample,a+' '+(100-share)+'%',b+' '+share+'%');
    return scene(demo+'<div class="ogv-meter"><div style="width:'+share+'%"></div></div>',share===0?a+'만':share===100?b+'만':'장면에 따라 비율이 달라질 수 있어요.');
  }
  if (n==='그림 비율'||n==='만화 모양') {
    const comic=n==='만화 모양', oriented=(body,kind)=>'<div class="ogv-photo ogv-'+kind+'">'+body+'</div>';
    return scene(i===0?pair(oriented(comic?page():duo(),'wide'),oriented(comic?page():solo(),'tall'),'두 사람 · 가로','한 사람 · 세로'):oriented(comic?page():i===1?duo():solo(),['','wide','tall','square'][i]),label);
  }
  if (n==='만화 태그 요청'||n==='그리는 순서'||n==='칸 자리') {
    const explain={'만화 태그 요청':['메인 태그 → 만화 2장 한 번에','메인 태그 → 만화 1 → 만화 2','메인 태그 + 만화 2장 함께'],'그리는 순서':['삽화를 그리면서 만화 태그 준비','태그 모두 완성 → 그리기'],'칸 자리':['모델이 배치 방식을 골라요.','칸마다 인물 좌표를 지정해요.','NovelAI가 인물을 배치해요.']};
    return scene(page(),explain[n][i]);
  }
  if (['그림에 대사 넣기','글씨 크게','대사도 같이 세게','말풍선 세기'].includes(n)) {
    const show=n!=='그림에 대사 넣기'||on, emph=n==='대사도 같이 세게'&&on;
    return scene(pic(actor(false,32,129)+(show?speech(n==='글씨 크게'&&on,emph||n==='말풍선 세기'&&num>1):''))+
      tags(maybe(n==='말풍선 세기'?'speech bubble × '+num:'speech bubble',show),pill('“저기 봐!”',show?emph?'yes':'':'no')));
  }
  if (n==='중심 인물'||key==='card.focus_weight'||key==='card.focus_prompt') {
    const h=n==='중심 인물'&&i===0?96:key==='card.focus_weight'?88+Math.min(5,num)*10:135;
    return scene(i===2&&n==='중심 인물'?duo(85,h):duo(h,h===96?96:85),n==='중심 인물'&&i===0?'두 사람을 함께':key==='card.focus_weight'?'강조 세기 × '+num:label);
  }
  if (n==='누굴 보는지') {
    const look='looking at another';
    if (!on) return scene(duo()+tags(pill('린'),mark(look)),'린이 누군가를 봐요. 상대는 지정하지 않아요.');
    const gaze = mutual => pic(actor(false,25,108)+actor(true,75,108)+
      '<span class="ogv-gaze-line" aria-hidden="true">'+(mutual?'↔':'→')+'</span>',mutual?'ogv-gaze ogv-mutual':'ogv-gaze');
    return scene(gaze(false)+note('린이 진우를 봐요.')+
      tags(pill('린'),mark('source#'+look))+tags(pill('진우'),mark('target#'+look))+
      gaze(true)+note('린과 진우가 서로 마주 봐요.')+tags(pill('둘 다'),mark('mutual#'+look)));
  }
  if (n==='문장 설명'||n==='문장 언어') {
    const text=n==='문장 언어'?(i===1?'二人が海辺に立っている。':'Two people stand by the sea.'):
      ['','Two people stand by the sea.','A woman stands on the left and a man on the right. The sun sets over the sea behind them.'][i];
    return scene(duo()+tags(text?mark(text):'',pill('sunset'),pill('ocean')));
  }
  if (n==='사람 수 태그') return scene(duo()+tags(maybe(['1girl, 1boy','2girls','2people','인원수'][i],i!==3),pill('sunset')));
  if (n==='사람 수 태그 세기'||n==='장소 태그 세기') return scene(duo()+tags(mark((n.startsWith('장소')?'beach':'1girl, 1boy')+' × '+num),pill('sunset')));
  if (n==='혼자면 solo'||n==='아무도 없으면 no humans') {
    const one=n==='혼자면 solo';
    return scene((one?solo():pic())+tags(maybe(one?'solo':'no humans'),pill('sunset'),pill('ocean')));
  }
  if (['맨 앞','품질 태그 앞','앞에 붙일 태그','뒤에 붙일 태그','넣을 태그','뺄 태그'].includes(n)) {
    const first=n==='맨 앞'||n==='앞에 붙일 태그', comic=n.includes('붙일');
    return scene((comic?page():duo())+tags(first?mark('warm light'):'',pill(comic?'comic':'watercolor'),pill('sunset'),
      first?'':n==='뺄 태그'?maybe('blur',false):mark('warm light'),pill('best quality')));
  }
  if (id==='refSent') return scene(duo()+tags(mark('정밀 참고 · 린'),maybe('Vibe',false)),'정밀 참고를 보내면 Vibe는 빠져요.');
  if (info==='ref'||/^(allRef|allVibe|chrRef|charRef)/.test(id)||/card\.char_ref_/.test(key)||['대표 그림','이 코스튬일 때 참고 그림','정밀 참고 그림','Vibe 그림','닮게 할 것','이 캐릭터 닮게','캐릭터를 닮게'].includes(n)) {
    const off=label==='안 씀'||value==='off', vibe=label==='Vibe'||value==='vibe'||/^allVibe/.test(id)||n==='Vibe 그림';
    const parts=n==='닮게 할 것', common=/^allRef/.test(id), partial=parts&&/^[cos]*$/.test(value);
    const style=!off&&(vibe||(parts?partial?value.includes('s'):label.includes('그림체'):common));
    const looks=!off&&!vibe&&(parts?partial?value.includes('c'):label.includes('인물'):!common);
    const outfit=!off&&!vibe&&(parts?partial?value.includes('o'):label.includes('옷'):!common);
    const amount=row.k==='num', detailed=!amount||num>=.7;
    const result=solo(!looks,outfit,detailed,style?'ogv-cool':'');
    const desc=off?'태그만 사용':vibe?'색감 · 분위기':parts?[looks?'인물':'',outfit?'옷':'',style?'그림체':''].filter(Boolean).join(' · ')||'안 씀':common?'그림체':'정밀 참고';
    return scene(pair(solo(false,true,true,'ogv-cool'),result,common||vibe?'참고 그림':'코스튬 그림',desc)+
      (amount?tags(mark(n+' '+num)):''));
  }
  if (id==='stateMemory') {
    const hair=()=>pic(actor(false,50,118,false,true,false,true));
    return scene(pair(hair(),on?hair():solo(),'머리를 양쪽으로 묶음','다음 장면 예시'));
  }
  if (n==='한 번 잡힌 외형 이어 쓰기') {
    return scene(pair(solo(false,true),solo(false,on),'첫 장면','다음 장면 예시'));
  }
  if (n==='옷'||n==='키(신장)'||n==='나이'&&row.k==='sw') {
    return scene(solo(false,n==='옷'&&on)+tags(pill('red hair'),maybe(n==='옷'?'yellow jacket':n==='나이'?'24 years old':'162 cm')));
  }
  if (row.k==='costume'||['코스튬','지금 옷','언제 입을까','코스튬 이름','코스튬 그림','상의','윗옷','어느 코스튬'].includes(n)) {
    return scene(pair(solo(),solo(false,true),'린 · 기본','린 · 여행'), '여행 장면에서는 노란 재킷을 입어요.');
  }
  if (info==='fill'||n==='처음 보는 인물은 외형부터 만들기') {
    return scene(solo()+tags(pill('린'),maybe('red hair'),maybe('star hair ornament')),on?'첫 등장 → 외형 준비 → 그리기':'외형을 먼저 만들지 않아요.');
  }
  if (info==='rosterAll'||n==='새 캐릭터를 목록 맨 앞에'||n==='전역 캐릭터는 지금 페르소나만') {
    const first=n==='새 캐릭터를 목록 맨 앞에';
    return scene(duo()+tags(first&&on?mark('린 · 새 인물'):'',pill('진우'),first?on?'':mark('린 · 새 인물'):maybe('하늘',info==='rosterAll'?on:!on)),first?'모델에 알려 주는 순서':info==='rosterAll'?'진우는 대화에 등장했고 하늘은 목록에만 있어요.':'현재 페르소나는 진우예요.');
  }
  const input={'로어북':'노을이 유명한 해변','캐릭터 설명':'린 · 붉은 머리','내 페르소나':'나 · 검은 머리','에셋 정보 참고':'smile, red hair'};
  if (Object.hasOwn(input,n)) return scene(tags(maybe(input[n]),pill('대화 · 해 질 무렵'))+duo(),on?'태그를 쓸 때 함께 참고해요.':'이 정보는 따로 보내지 않아요.');
  if (n==='로어북 추가 태그') return scene(duo()+tags(maybe('red hair',i<2),maybe('ocean',i===1),pill('sunset')));
  if (n==='저장하는 곳'&&/캐릭터|roster/.test(row.tab+' '+key)) return scene(solo()+tags(pill('린 · 외형'),mark(i===0?'로어북':'플러그인 저장소')));
  if (['머리 색','머리 모양','눈','얼굴','외형 태그 전부','다르게 부르는 이름','쓰는 곳'].includes(n)) {
    const data={'머리 색':'red hair','머리 모양':'long hair','눈':'brown eyes','얼굴':'blush','외형 태그 전부':'red hair, long hair, blush','다르게 부르는 이름':'린 · Rin','쓰는 곳':label};
    return scene(solo()+tags(pill('린'),mark(data[n])));
  }
  const noteId=({'만화 노트 (Lite)':'noteComic','내 시점 (pov) 노트 (Lite)':'notePov'})[n]||id;
  if (/^note(Main2?|Pov|Comic)$/.test(noteId)||['이 채팅 노트','에셋 태거 노트','전체 공통 노트'].includes(n)) {
    const samples={noteMain:'해 질 무렵의 빛을 살려 줘.',noteMain2:'배경에 바다가 보이게 해 줘.',notePov:'내가 손을 뻗은 모습을 넣어 줘.',noteComic:'마지막 칸은 진우의 표정을 크게 그려 줘.','이 채팅 노트':'지금은 해변에 도착한 직후야.','에셋 태거 노트':'별 모양 머리핀을 기록해 줘.','전체 공통 노트':'장소와 시간을 확인해 줘.'};
    return scene(tags(mark(samples[noteId]||samples[n]))+(noteId==='notePov'?pov():noteId==='noteComic'?page():n==='에셋 태거 노트'?solo():duo()));
  }
  if (n==='태그가 깨지면 다시 요청') return scene(tags(maybe('불완전한 응답',false),on?mark('재요청 → 태그 완성'):pill('요청 종료'))+(on?duo():''));
  if (n==='두 배로 키우기') return scene(pair(solo(),solo(),'768 × 1024',on?'1536 × 2048':'768 × 1024'),on?'확대에 Anlas를 사용해요.':'원래 크기로 유지해요.');
  if (['저장 형식','화질','그림 정보 같이 저장','채팅에 남길 땐 PNG','무손실 WebP'].includes(n)&&/image_|그림/.test(key+' '+row.tab)) {
    const png=n==='저장 형식'?i===1:n==='채팅에 남길 땐 PNG'&&on;
    return scene(duo()+tags(mark('해변.'+(png?'png':'webp')),n==='화질'?pill('화질 '+num+'%'):n==='그림 정보 같이 저장'?maybe('린 · 여행 · 18시'):n==='무손실 WebP'?maybe('무손실'):''));
  }
  return '';
}

function omniVisualHint(row) {
  const {n, key, id, tab, k} = row;
  if (n==='만화 노트 (Lite)') return 'Lite 모드로 만화의 컷을 구성할 때 전달할 지시예요.';
  if (n==='내 시점 (pov) 노트 (Lite)') return 'Lite 모드에서 내 눈으로 보는 장면에 적용할 지시예요.';
  if (n==='프롬프트 · 기본 예제'||n==='프롬프트 · 기본 예제 (Lite)') return '현재 모드의 지시문과 선택한 기본 예제를 초기 내용으로 되돌려요.';
  if (k==='costume') return '기본 외형을 바탕으로 상황마다 달라지는 옷과 생김새를 저장해요.';
  if (k==='group'&&row.kids) return row.kids.map(omniVisualHint).filter(Boolean).join(' ');
  const field={
    name:'답장에 이 이름이 나오면 저장한 외형과 연결해요.',
    scope:'이 봇의 채팅에서만 쓸지 다른 봇에서도 같은 인물로 쓸지 정해요.',
    aliases:'별명과 다른 표기를 쉼표로 나누면 같은 인물로 알아봐요.',
    surname:'한진우라면 성인 ‘한’을 적어요.',
    surname_variants:'성이 다르게 쓰일 때도 알아보도록 Han, HAN처럼 적어요.',
    given_name:'한진우라면 성을 뺀 ‘진우’를 적어요.',
    given_name_variants:'이름의 다른 표기를 Jinwoo, Jin-woo처럼 나눠 적어요.',
    original:'그림 모델이 알아볼 수 있는 원작 캐릭터 태그를 적어요.',
    hair_color:'머리카락의 색을 red hair처럼 적어요.',
    hair_style:'머리 길이와 묶는 모양을 long hair, ponytail처럼 적어요.',
    eye_color:'눈동자 색을 amber eyes처럼 적어요.',
    face:'주근깨나 눈 밑 점처럼 얼굴에서 보이는 특징을 적어요.',
    height:'키를 170cm, tall처럼 적어 인물 간 키 차이를 표현해요.',
    age:'이 캐릭터가 몇 살로 보일지 정해요.',
    breast_size:'상체를 그릴 때 참고할 가슴 크기를 골라요.',
    upper_body:'날개나 팔 문신처럼 상체에 있는 특징을 적어요.',
    lower_body:'꼬리처럼 하체가 보일 때 넣을 외형을 적어요.',
    hands:'장갑이나 손톱 색처럼 손에 보이는 특징을 적어요.',
    shoes:'부츠나 양말처럼 발에 착용한 것을 적어요.',
    nude_upper:'상의를 벗은 장면에서만 추가할 상체 특징을 적어요.',
    nude_lower:'하의를 벗은 장면에서만 추가할 하체 특징을 적어요.',
    penis_size:'필요한 경우에만 해당 신체 특징을 선택해요.',
    appearance:'다른 칸에 들어가지 않는 피부색이나 체형 등의 특징을 적어요.',
    costume:'수정할 코스튬을 고르면 아래에 해당 외형이 표시돼요.',
    costumeName:'기본 옷과 구별할 이름을 적어요. 예를 들어 ‘여행복’으로 구분해요.',
    note:'‘해변을 여행할 때’처럼 이 옷을 고를 상황을 적어요.',
    attire:'재킷이나 셔츠처럼 위에 입는 옷을 적어요.',
    bottoms:'바지나 치마처럼 아래에 입는 옷을 적어요.',
    accessories:'가방이나 검처럼 이 코스튬에 딸린 소품을 적어요.',
    underwear_top:'모든 코스튬에 공통으로 쓰는 속옷 상의를 적어요.',
    underwear_bottom:'모든 코스튬에 공통으로 쓰는 속옷 하의를 적어요.',
    refStrength:'이 인물만 참고 그림을 따르는 정도를 바꿔요. 비우면 공통 설정을 써요.',
    refFidelity:'이 인물만 참고 그림에서 가져올 세부 정보의 양을 정해요.',
    costumeRef:'현재 코스튬의 그림과 대표 그림 중 무엇을 참고할지 골라요.',
  };
  if (String(key).startsWith('chr:')) {
    if (String(key).endsWith('_locked')) return '다른 장면에서도 이 칸에 적은 옷이나 소품을 유지해요.';
    return field[String(key).slice(4)]||'';
  }
  if (key==='card.auto_gen_char_limit') return '답장의 글자 수가 이 값 이하면 자동으로 그리지 않아요.';
  if (id==='noteBody') return '이 노트를 사용할 때 모델에 덧붙일 지시를 적어요.';
  if (n==='불러오기'&&/캐릭터|외형|이름/.test(tab)) return '로어북이나 그림, 설명에서 이름과 생김새를 가져와요.';
  if (n==='예시 그림'&&/캐릭터|참고/.test(tab)) return '목록에서 인물을 구분하는 그림이에요. 그림을 그릴 때 모델에 보내지는 않아요.';
  if (n==='이름'&&tab==='스타일') return '스타일 목록에서 알아보기 쉬운 이름을 붙여요.';
  if (n==='모델'&&tab==='스타일') return '이 스타일에 사용할 NovelAI 버전을 골라요.';
  if (n==='글'&&/노트|프롬프트/.test(tab)) return '태그를 만들 때 모델에 전달할 지시를 적어요.';
  return ({
    '키(신장)':'저장한 키를 태그에 넣어 인물의 키 차이를 표현해요.',
    '혼자면 solo':'인물이 한 명인 장면에 solo 태그를 붙여요.',
    '아무도 없으면 no humans':'풍경처럼 사람이 없는 장면에 no humans 태그를 붙여요.',
    '글씨 크게':'그림 속 말풍선 글자를 크게 써 달라고 요청해요.',
    '앞에 붙일 태그':'만화를 그릴 때만 프롬프트 맨 앞에 붙일 태그를 적어요.',
    '뒤에 붙일 태그':'만화를 그릴 때만 프롬프트 뒤에 덧붙일 태그를 적어요.',
    'Steps':'그림을 완성할 때까지 노이즈를 제거하는 단계 수예요. 늘리면 시간이 더 걸려요.',
    '샘플러':'각 단계에서 노이즈를 줄여 그림을 만드는 계산 방식을 골라요.',
    '스케줄':'그림을 그리는 단계마다 노이즈를 얼마나 줄일지 정해요.',
    '가이던스':'태그의 지시를 얼마나 강하게 따르도록 할지 정해요.',
    '리스케일':'가이던스를 높였을 때 색과 명암이 과해지는 현상을 줄여요.',
    '쓰는 순서':'여러 스타일을 함께 쓸 때 먼저 적용할 스타일을 정해요.',
    '넣을 태그':'이 스타일로 그릴 때마다 추가할 색감이나 화풍을 적어요.',
    '뺄 태그':'이 스타일에서 피하고 싶은 요소를 네거티브 프롬프트에 넣어요.',
    '프리셋':'저장한 지시문을 불러와 노트에 사용해요.',
    '어느 코스튬':'별도 목소리를 지정할 코스튬을 골라요.',
    '코스튬마다 다른 목소리':'같은 인물도 입은 옷에 따라 다른 목소리로 읽게 해요.',
    '감정 에셋':'대사에 맞춰 바꿔 보여 줄 표정 그림을 등록해요.',
    '자동 교체':'이 캐릭터의 목소리를 자동으로 바꿀 수 있는지 정해요.',
  })[n]||'';
}

function omniVisualCss() {
  return `
.og-root .ogv-box {display:grid;grid-template-columns:minmax(0,1fr);width:100%;max-width:430px;gap:9px;margin:auto;color:var(--text);font-size:13px;line-height:1.5;word-break:keep-all;overflow-wrap:anywhere}
.og-root .ogv-pic {position:relative;overflow:hidden;isolation:isolate;border-radius:10px;height:136px;background:linear-gradient(165deg,#634989 2%,#ef8997 35%,#ffce89 60%,#957da5)}
.og-root .ogv-cool {filter:hue-rotate(-56deg) saturate(.84)}
.og-root .ogv-stage {height:176px}
.og-root .ogv-process {animation:ogv-develop 1.25s ease-out both}
.og-root .ogv-sky, .og-root .ogv-person {position:absolute;inset:0;display:block;width:100%;height:100%;pointer-events:none}
.og-root .ogv-actor {position:absolute;transform:translate(-50%,-50%);aspect-ratio:96/130;filter:drop-shadow(0 3px 2px #261b3333)}
.og-root .ogv-gaze {height:104px}
.og-root .ogv-gaze .ogv-actor:first-of-type .ogv-eyes {transform:translateX(6px)}
.og-root .ogv-mutual .ogv-actor:last-of-type .ogv-eyes {transform:translateX(-6px);animation:ogv-glance .25s .65s backwards}
@keyframes ogv-glance {from{transform:translateX(0)}}
.og-root .ogv-gaze-line {position:absolute;inset:35% 40% auto;background:#261b33cc;border-radius:20px;text-align:center;color:#fff1cc;font:bold 24px/28px sans-serif;animation:ogv-ink .65s ease-out both}
.og-root .ogv-mutual .ogv-gaze-line {animation:ogv-pop .4s .7s both}
.og-root .ogv-grid {position:absolute;inset:0;background-image:linear-gradient(to right,#fff6 1px,transparent 1px),linear-gradient(#fff6 1px,transparent 1px);background-size:20% 20%}
.og-root .ogv-actor[data-og-drag] {cursor:grab;touch-action:none;user-select:none;border-radius:14px;outline:1px dashed #fffd;outline-offset:2px;background:#ffffff12}
.og-root .ogv-actor[data-og-drag]:active {cursor:grabbing;outline:2px solid white;z-index:3}
.og-root .ogv-cut {position:absolute;left:50%;top:11%;transform:translateX(-50%);width:115px;height:51%;box-shadow:0 0 0 260px #120c2e99;border:2px dashed white;border-radius:8px;animation:ogv-cut .75s ease-out both}
.og-root .ogv-caption {font-size:12px;text-align:center;color:var(--mute);font-weight:500;line-height:1.5}
.og-root .ogv-tags {display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:5px}
.og-root .ogv-pill {display:inline-block;max-width:100%;border-radius:6px;background:var(--panel-2);padding:4px 8px;color:var(--text);font-size:12px;font-weight:550;line-height:1.45;text-align:left}
.og-root .ogv-yes {color:var(--accent-text,var(--accent));background:color-mix(in srgb,var(--accent) 13%,transparent);animation:ogv-pop .36s ease-out both}
.og-root .ogv-no {color:var(--mute);text-decoration:line-through}
.og-root .ogv-pair {display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:7px;align-items:center;color:var(--accent);font-size:17px}
.og-root .ogv-pair>div {display:grid;gap:6px;min-width:0}
.og-root .ogv-pair>div:last-child {animation:ogv-pop .45s .25s both}
.og-root .ogv-pair .ogv-pic {height:119px}
.og-root .ogv-pair .ogv-page {height:119px}
.og-root .ogv-pair .ogv-talk,.og-root .ogv-tall .ogv-talk,.og-root .ogv-square .ogv-talk {display:none}
.og-root .ogv-strip {display:flex;gap:5px;align-items:center;justify-content:center}
.og-root .ogv-strip .ogv-pic {flex:auto;height:112px;animation:ogv-pop .42s both}
.og-root .ogv-strip .ogv-pic:nth-child(2){animation-delay:.15s}
.og-root .ogv-strip .ogv-pic:nth-child(3){animation-delay:.3s}
.og-root .ogv-strip .ogv-pic:nth-child(4){animation-delay:.45s}
.og-root .ogv-talk {position:absolute;top:13%;right:9%;background:#fffdf9;color:#281b36;box-shadow:0 0 0 2px #342942;border-radius:50%;padding:12px;font-size:14px;font-weight:750;white-space:nowrap;animation:ogv-pop .35s .48s both}
.og-root .ogv-talk:after {content:'';position:absolute;bottom:-5px;left:18%;width:12px;height:12px;background:#fffdf9;transform:skew(-27deg) rotate(28deg);border-bottom:2px solid #342942;border-right:2px solid #342942}
.og-root .ogv-big {font-size:21px}
.og-root .ogv-heavy {font-weight:900;box-shadow:0 0 0 4px #342942}
.og-root .ogv-page {display:grid;grid-template-columns:1.3fr 1fr;grid-template-rows:1fr 1fr;height:151px;gap:3px;padding:3px;background:#fffef3;border-radius:6px;overflow:hidden;filter:saturate(.64) contrast(1.09)}
.og-root .ogv-page>.ogv-pic {height:100%;min-height:0;border:1.5px solid #241a38;border-radius:2px;animation:ogv-pop .38s both}
.og-root .ogv-page>.ogv-pic:first-child {grid-row:span 2}
.og-root .ogv-page>.ogv-pic:nth-child(2){animation-delay:.19s}
.og-root .ogv-page>.ogv-pic:nth-child(3){animation-delay:.38s}
.og-root .ogv-page .ogv-talk {font-size:12px;padding:9px;right:4%}
.og-root .ogv-meter {height:6px;border-radius:4px;background:color-mix(in srgb,var(--text) 15%,transparent);overflow:hidden}
.og-root .ogv-meter>div {height:100%;background:var(--accent);animation:ogv-ink .65s both}
.og-root .ogv-photo {width:100%;margin:auto;display:flex;align-items:center;justify-content:center;animation:ogv-pop .35s both}
.og-root .ogv-wide {aspect-ratio:1.6;max-width:256px}
.og-root .ogv-tall {aspect-ratio:.68;max-width:116px}
.og-root .ogv-square {aspect-ratio:1;max-width:155px}
.og-root .ogv-photo>.ogv-pic,.og-root .ogv-photo>.ogv-page {width:100%;height:100%}
.og-root .ogv-chat {padding:11px;border-radius:10px;background:var(--panel-2);text-align:left;display:grid;gap:7px;grid-template-columns:minmax(0,1fr)}
.og-root .ogv-chat .ogv-pic {height:104px}
.og-root .ogv-type {width:fit-content;animation:ogv-ink .7s steps(18) both}
.og-root .ogv-wait {display:grid;place-items:center;height:72px;border-radius:8px;color:#aa345e;background:#ffe3ed;border:1px dashed #d85d94;font-weight:700}
.og-root .ogv-chat .ogv-tags,.og-root .ogv-wait,.og-root .ogv-reveal {animation:ogv-pop .24s var(--ogv-at) both}
.og-root .ogv-reveal {background:linear-gradient(120deg,#806993,#ffe2cb,#806993);border-radius:10px}
.og-root .ogv-reveal .ogv-pic {animation:ogv-ink .77s calc(var(--ogv-at) + .13s) both}
@keyframes ogv-ink {from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0)}}
@keyframes ogv-pop {from{opacity:0;transform:translateY(4px) scale(.96)}to{opacity:1;transform:none}}
@keyframes ogv-cut {from{height:80%;width:75%}}
@keyframes ogv-develop {from{filter:blur(7px) saturate(.25)}to{filter:none}}
@media(prefers-reduced-motion:reduce){.og-root .ogv-box * {animation:none!important}}
`;
}

;
function omniMedia(row,value,esc) {
  const { n = '', key = '', id = '', tab = '', index = 0, label = '' } = row;
  const on = row.enabled !== false, choice = esc(String(label)), num = Math.max(0, Number(value) || 0);
  const is = name => key === name;
  const base = body => `<div class="ogm-demo">${body}</div>`;
  const line = (text, extra = '') => `<div class="ogm-line ${extra}">${text}</div>`;
  const tag = text => `<span class="ogm-tag">${text}</span>`;
  const muted = text => `<span class="ogm-mute">${text}</span>`;
  const flow = (left,right) => line(`${left}<span class="ogm-send">→</span>${tag(right)}`);
  const chat = text => line(`<span class="ogm-icon">하</span><div>${text}</div>`);
  const meter = pct => `<span class="ogm-track"><span style="width:${Math.min(100,pct)}%"></span></span>`;
  const scene = '<div class="ogm-sunset"></div>';
  const photo = `<div class="ogm-photo">${scene}</div>`;
  const wave = (name, active = true, level = 85, speed = 1) => {
    const bars = [3,7,12,8,18,11,5,9,6,3,7,16,21,11,7,13,9,5,3,7,14,17,12,9,4,8,12,8,4,3];
    return line(`${active ? 'Ⅱ' : '▶'} ${name}<span class="ogm-wave" style="--ogm-time:${2.8/speed}s">${bars.map(h => `<i style="height:${2+h*level/100}px"></i>`).join('')}</span>`,active && level ? '' : 'ogm-idle');
  };
  const serif = '해가 지기 전에 갈까요?';
  if (tab === '빠른 설정') {
    const setting = (key, enabled = on) => omniMedia({...row, key, tab:'소리', enabled},value,esc);
    const art = (id,n,v=value,enabled=on) => omniVisual({id,n,enabled,index,label}, v,esc);
    switch (n) {
      case '한 번에 고르기': {
        const selected = choice || '그림만';
        const pictures = index===0 || index===2 || index===3, speech = index>0 && index<4;
        return base(line(tag(selected) + '적용 전 미리보기') + chat(serif) + (pictures ? photo : '') + (speech ? wave('하린') : '') + (index===3 ? line('음악 · 효과음 · 뷰어') : ''));
      }
      case '삽화': return base(chat(serif) + (on ? art('', '한 그림에 최대','1') : muted('글만 표시')));
      case '내 시점 (POV)': return art('mixPov','',on ? '100' : '0');
      case '내 시점은': return art('mixPov','');
      case '만화 말풍선': return art('', '그림에 대사 넣기',value,value === 'true');
      case '옴니 뷰어': return on ? setting('emo:enabled') : base(chat(serif));
      case '그림 모드': return base(flow('외형 · 장소 · 동작',value==='true'?'AI가 조합':'Omni가 조합') + line(photo + tag('sunset, smile')));
      case '그림 태그 생성':
        if (value==='keyword') return art('drawKeyword','');
        if (value==='tagger') return omniVisual({id:'whenDraw',index:1,enabled:true},'1',esc);
        return base(flow('메인 모델',value==='places'?'그림 자리 표시':'답장과 태그 작성') + line(photo + tag(value==='places'?'보조 모델이 태깅':'sunset, smile')));
      case '감지할 키워드': return art('drawKeyword','');
      case '퀄리티 향상 프롬프트': return base(flow('작가의 노트',value==='off'?'기존 내용 유지':value==='section'?'구도 · 인물 · 단면도':'구도 · 인물 · 연속성') + line(muted('그림 태그 모델') + photo));
      case '읽는 것': return setting('tts:narration',value==='true');
      case '목소리로 읽는 때': return setting('tts:autoReply',value==='true');
      case '목소리': return setting('tts:enabled');
      case '목소리 고르는 방식': return setting('tts:defaultOnly',value==='default');
      case '배경 음악': return setting('snd:bgmEnabled');
      case '효과음': return setting('snd:sfxEnabled');
      case '효과음 고르는 법': return setting('snd:sfxMatcher');
      case '보조 모델': return base(flow('답장 뒤 태그 요청',value==='custom'?'OpenRouter':choice) + line(photo + tag('sunset, smile')));
      case '모델 이름': return base(flow('OpenRouter','google/gemini-2.5-flash') + line('빈칸일 때 쓰는 모델'));
      case '알아서 고르기': return base(flow('해 질 무렵',value==='off'?'보조 모델 · 낱말':choice) + wave('노을'));
      case '캐릭터 정보 · 목소리 배정': return setting('rst:place');
      case '이 채팅 노트 · 캐릭터 노트': return setting('sto:note');
      case '채팅 그림': return setting('sto:picture');
      case '감정 에셋 · 배경 그림': return setting('sto:sprite');
      case 'NovelAI':
      case 'OpenRouter':
      case 'Fish Audio':
        return base(flow('키 ••••••••',esc(n)) + (n==='NovelAI'?photo:n==='Fish Audio'?wave('하린'):line(tag('보조 모델') + '목소리 · 배경 선택')));
    }
  }
  if (id === 'tint' || is('card.ui_tint')) {
    const palette = {gold:'#e8b84f',coral:'#ff9a6b',rose:'#f08aa6',violet:'#a98bff',sky:'#6cc4f5',green:'#6fd49a'};
    const selected = Object.hasOwn(palette,value) ? palette[value] : Object.values(palette)[index] || palette.gold;
    return base(line(Object.values(palette).map(color=>`<span style="display:block;width:20px;height:20px;border-radius:50%;background:${color};${color===selected?'outline:2px solid var(--text);outline-offset:2px':''}"></span>`).join('')) + `<div style="--accent:${selected};--accent-ink:#191722">${line('<span class="ogm-icon">✓</span>Omni Nexus' + meter(70) + `<span style="background:${selected};color:#191722;border-radius:8px;padding:4px 10px">적용</span>`)}</div>`);
  }
  if (/^sto:(picture|sprite|note)$|^rst:place$/.test(key) || /^sto(Picture|Sprite|Note|Roster)$/.test(id)) {
    const dest = choice || (index ? '따로 저장' : '봇에 저장');
    if (is('sto:picture') || id === 'stoPicture')
      return base(line(`${photo}기존 그림 ${muted('제자리에 유지')}`) + flow(`${photo}새 그림`,dest));
    if (is('sto:sprite') || id === 'stoSprite')
      return base(flow(index ? '봇 에셋 원본 유지' : '그림 파일 올리기',dest) + flow('새 표정 · 배경',dest));
    return base(flow(is('sto:note') || id === 'stoNote' ? '채팅 노트 · 바닷가' : '하린 · 목소리 03',dest)
      + line(index ? '기존 로어북에 원본 유지' : '되돌릴 때 플러그인 사본 정리'));
  }
  if (/scroll_hold$/.test(key) || /읽던 자리 지키기|답장이 끝날 때도/.test(n)) {
    return base(`<div class="ogm-scroll"><div class="${on ? 'ogm-hold' : 'ogm-jump'}">
      <div class="ogm-insert">${is('card.stream_scroll_hold') ? '…하린이 손을 내밀었다.' : photo}</div>
      ${chat(tag('여기서 기다릴게요.'))}${line(muted('파도 소리가 들려왔다.'))}
      </div></div>` + line(on ? '읽던 줄을 그대로 봐요.' : '읽던 줄이 밀릴 수 있어요.'));
  }
  if (tab === '갤러리' || /갤러리 ZIP|고른 그림 ZIP/.test(n)) {
    return base(line(`★ ${photo}${photo}${photo}`) + flow('선택한 그림 2장',/불러오기/.test(n) ? '현재 봇에 복사' : '갤러리 ZIP'));
  }
  if (tab === '관리' || /^ui:backupKeys$|^tts:viewer$/.test(key) || row.k === 'io') {
    if (is('ui:backupKeys') || row.k === 'io')
      return base(flow(esc(n || '모든 설정'),'백업 파일') + line(is('ui:backupKeys') ? (on ? 'API 키 포함 · 공유 주의' : 'API 키 제외') : muted('내보내기  ⇄  불러오기')));
    if (id === 'stoOptimize') return base(flow('저장 기록','압축 · 분할') + line(photo + '그림 원본 유지'));
    if (id === 'stoClean') return base(flow('지운 채팅의 노트','정리 대상') + line(photo + '봇과 그림은 유지'));
    if (/bundle/i.test(key)) return base(flow(choice || '주말용 설정', '설정 묶음') + line('그림 · 소리 · 뷰어'));
    if (/^card\.(progress_toast|toast_anchor|image_done_sound_type)$/.test(key)) {
      const pos = ({tl:'left:4px;top:4px',bl:'left:4px;bottom:4px',tr:'right:4px;top:4px',br:'right:4px;bottom:4px'})[value] || 'top:4px;left:50%;transform:translateX(-50%)';
      return base(`<div class="ogm-notice">${scene}${on ? `<span style="${pos}">${tag(is('card.image_done_sound_type') ? `완성 · ${choice}` : '그리는 중  1 / 2')}</span>` : ''}</div>`);
    }
    if (/inline_chat|picture_favorites|chat_images_folded|image_press_inspect/.test(key)) {
      const width = is('card.inline_chat_scale_pct') ? Math.min(100,num/3) : (is('card.image_press_inspect') && index ? 100 : 58);
      const image = is('card.persist_chat_images_folded') && on ? tag('▸ 그림') : `<div style="width:${width}%">${photo}</div>`;
      const words = chat(serif + (is('card.picture_favorites') && on ? '   ★' : ''));
      return base(value === 'before' ? image + words : words + image);
    }
    if (/inline_msg_fan|legacy_button_input|show_risu_settings_button/.test(key))
      return base((is('card.show_risu_settings_button') ? line('Risu 설정') : chat(serif)) + line(is('card.inline_msg_fan_folded') && on ? tag('⋯') : on || is('card.inline_msg_fan_folded') ? tag('Omni') + '  ✦   ▤   ⚙' : muted('기본 메뉴')));
    if (/viewer|picture_window/.test(key) || n === '창 자리') {
      if (is('card.picture_window')) return base((value === 'alone' ? '' : line(tag('Omni') + '대사　음악')) + (value === 'off' ? photo : line(tag('그림 창') + photo)));
      if (is('card.viewer_minimize_mode')) return base(chat(serif) + line(value === 'bubble' ? tag('✦') : tag('그림') + tag('대사') + tag('음악')));
      const open = !is('card.floating_viewer') || on;
      return base(chat(serif) + (open ? line(tag('Omni') + (is('tts:viewer') && !on ? '' : '대사　음악')) + (is('card.picture_window') && !on ? '' : photo) : ''));
    }
    if (/^theme$|^pcWidth$/.test(id) || is('card.ui_width')) {
      const style = id === 'pcWidth' || is('card.ui_width') ? `width:${[62,75,88,100][index] || 100}%` : value === 'light' ? 'background:#f7f4ed;color:#302620' : value === 'dark' ? 'background:#1b1916;color:#fff' : '';
      return base(`<div class="ogm-panel" style="${style}">${line('Omni Nexus　' + tag(choice))}${line('그림　 목소리　 설정')}</div>`);
    }
    if (is('card.debug_panel')) return base(chat(serif) + (on ? line(tag('기록') + '태깅 → 그림 생성') : ''));
    if (row.k === 'btn') return base(flow(esc(n || '선택한 항목'),choice || '확인'));
    return '';
  }
  if (tab === 'API 연결' || is('tts:engine') || /^(tts:(fish|qwen3|voicevox|irodori|gemini|eleven|jev)\.|snd:(embed\.|elevenKey))/.test(key)) {
    // Never interpolate live credentials, endpoint fields or service account data.
    const route = is('tts:engine') ? choice : /tts:|목소리/.test(key + n) ? '음성 모델' : /효과음|음악|snd:eleven/.test(n + key) ? 'ElevenLabs' : /그림|NovelAI|ComfyUI|nai\.|comfy\./.test(n + key) ? '그림 모델' : /JEV|뜻 비교|embed/.test(n + key) ? '목록에서 선택' : /번역/.test(n) ? '번역' : '모델';
    if (/할당량|한도/.test(n)) return base(line('V5 ' + meter(68) + '68%') + flow('한도 소진',on && /V4/.test(n) ? 'V4로 전환' : '남은 양 0%'));
    if (/목소리 만드는 곳/.test(n) || is('tts:engine')) return base(flow('하린의 대사',choice) + wave('목소리'));
    if (/쓸 곳|NAI 버전/.test(n)) return base(flow('그림 요청',choice) + photo);
    if (/뜻 비교|JEV/.test(n)) return base(flow('고요한 저녁',route) + wave('노을'));
    return base(flow('Omni',route) + line((row.k === 'key' || /key|secret|account/i.test(key)) ? 'API 키　••••••••' : /sel|seg|pct|num/.test(row.k) ? choice : esc(n)) + line(muted('연결 예시') + meter(on ? 100 : 0)));
  }
  if (tab === '뷰어·감정' || tab === '배경' || /^(view:|emo:|sto:popup)/.test(key)) {
    if (/^emo:nude/.test(key)) return base(flow('표정 그림',on ? (is('emo:nudeAll') ? '모든 옷에 적용' : '별도 세트') : '기본 세트'));
    if (/열기/.test(n)) return base(flow(n.includes('☰') ? '☰ 메뉴' : '채팅 버튼', choice) + (index ? photo : ''));
    if (is('sto:popup') && !on) return base(chat('▶　' + serif));
    const size = is('view:textSize') ? [12,14,17,20][index] || 14 : 14;
    const duration = is('view:speed') ? [0,.7,1.65,3][index] || 0 : 1.2;
    const backdrop = !(is('emo:placeBackgrounds') && !on || is('view:bgPick') && value === 'off');
    const person = !(is('emo:enabled') && !on || is('emo:autoGenerate') && !on);
    const edge = is('view:outline') ? `${value.includes('w') ? 'drop-shadow(0 0 2px white)' : ''} ${value.includes('k') ? 'drop-shadow(0 0 3px black)' : ''}` : '';
    const caption = is('view:revealBase64') && !on ? 'risu64 …' : serif;
    const notes = {
      'emo:autoGenerate': on ? '없는 표정 그리기' : '그림 없음',
      'emo:costumes': on ? '교복 · 사복 따로' : '같은 표정 사용',
      'emo:useExisting': on ? '봇 그림 사용' : '봇 그림 제외',
      'emo:dropAccessories': on ? '소품 제외' : '소품 포함',
      'view:stageReach': '대사 뒤 ' + choice,
      'view:placeModule': on ? '장소 · 해안 산책로' : '',
      'view:bgPick': choice, 'emo:bgPreset': choice,
      'sto:popup': '▶ 대사 재생',
    };
    const note = /faceTags\./.test(key) ? esc(n) : Object.hasOwn(notes,key) ? notes[key] : '해안 산책로';
    const pose = is('view:breathe') && on ? 'ogm-breathe' : is('view:bounce') && on ? 'ogm-bounce' : '';
    return base(`<div class="ogm-stage" style="--ogm-blur:${is('view:bgBlur') ? Math.min(num,12) : 0}px">
      ${backdrop ? scene : ''}<span class="ogm-stamp">${note}</span>
      ${person ? `<div class="ogm-person ${pose}" style="filter:${edge || 'none'};${is('emo:autoCutout') && !on ? 'background:#f7eae0' : ''}">${omniMediaActor(key)}</div>` : ''}
      <div class="ogm-caption">${is('view:backTile') && on ? '◀　' : ''}하린
        <div style="animation-duration:${duration}s;font-size:${size}px">${caption}</div>
      </div></div>`);
  }
  if (!/^(소리|목소리|효과음|효과음 낱말|음악)$/.test(tab) && !/^(tts|snd|voc|trm|clip|mrk):/.test(key) && !/목소리|효과음|배경 음악|Fish 주소/.test(n)) return '';
  if (/Mb$/.test(key) || (row.k === 'btn' && /^(목소리|음악)$/.test(n))) {
    const used = is('snd:maxFileMb') ? 12 : /음악/.test(n) ? 61 : 84;
    return base(line(`${used} MB ${meter(num ? 100*used/num : 0)} ${row.k === 'btn' ? '비우기' : choice}`) + line(muted(row.k === 'btn' ? '저장한 소리 정리' : '저장 공간 예시')));
  }
  if (/prefetch|concurrency/.test(key)) return base(wave('첫 대사') + line(muted(is('tts:prefetch') ? '다음 줄 준비' : '동시 요청') + tag(choice) + meter(num*20)));
  if (/^snd:(bgm|duck|crossfade|listBgm|youtube)/.test(key) || tab === '음악' || /배경 음악/.test(n)) {
    if (is('snd:crossfadeMs')) return base(line('노을 → 별빛　' + tag(choice)) + `<div class="ogm-fade" style="--ogm-over:${Math.min(45,num*4.5)}%"><i>노을</i><i>별빛</i></div>`);
    if (is('snd:duck')) return base(line('음악 ' + meter(100)) + line('대사 중 ' + meter(num) + choice) + wave('하린'));
    const playing = !/bgmEnabled|youtubeBgm/.test(key) || on;
    const cue = is('snd:bgmPrompt') && !on ? '' : '[[bgm:노을]]';
    const source = is('snd:bgmBasis') ? [cue, '해가 졌다.', cue + ' 해가 졌다.'][index] : is('snd:bgmMatcher') ? choice : /youtube/.test(key) ? (is('snd:youtubeHidden') && on ? '영상 숨김' : 'YouTube') : cue;
    return base(line(photo + `<div>${muted(source)}<br>해안 산책로</div>`) + wave(is('snd:listBgm') && on ? '별빛' : '노을',playing,is('snd:bgmVolume') ? Math.min(100,num) : 75));
  }
  if (/^(snd:|trm:|clip:|mrk:)/.test(key) || /효과음/.test(tab + n)) {
    const active = !(is('snd:sfxAutoPlay') && value === 'button') && (!/sfxEnabled|listSfx|trm:enabled/.test(key) || on);
    const cue = is('snd:sfxCue') && !on ? '똑똑' : '§똑똑§';
    const source = is('snd:sfxAutoCreate') ? (on ? '새 소리 생성 · ElevenLabs' : '일치하는 소리 없음') : is('snd:sfxMatcher') ? choice : is('snd:sfxStorySpan') ? '앞뒤 ' + choice : is('snd:sfxHint') && on ? '문을 두드리는 소리' : '노크';
    if (is('snd:sfxTrim')) return base(line((on ? '' : muted('무음')) + tag('똑똑') + (on ? '' : muted('무음'))) + wave('노크'));
    if (is('snd:sfxNormalize')) return base(wave('노크',true,on ? 80 : 24) + wave('문 닫힘',true,on ? 80 : 100));
    if (is('snd:sfxFirst')) return base(chat((on ? '▶　⋯　' : '⋯　▶　') + cue));
    if (is('trm:enabled')) return base(flow('똑똑 · 똑똑똑',on ? '노크' : '이 묶음 건너뛰기'));
    return base(chat(`문 너머에서 ${tag(cue)}`) + flow('똑똑',source) + wave(/MaxSec|Duration/.test(key) ? choice : '노크',active && !(is('snd:sfxAutoCreate') && !on),is('snd:sfxVolume') ? Math.min(num,100) : 90));
  }
  if (/skip|omit|exclude/.test(key)) {
    const [part, rest] = ({
      'tts:skipChars':['네', ''],
      'tts:skipSymbolOnly':['…?!',''],
      'tts:omitParenText':['(소곤소곤) ','이리 와요.'],
      'tts:excludeText':['상태창 · 체력 80',''],
      'tts:omitCharacters':['*','조심해요!'],
      'tts:omitRegex':['[안내] ','출발합니다.']
    })[key] || ['…',''];
    const skip = is('tts:skipChars') ? num >= 1 : on;
    return base(chat((skip ? `<s>${part}</s>` : part) + rest) + flow('읽을 말', (skip ? '' : part) + rest || '건너뛰기'));
  }
  if (/^tts:translation/.test(key)) {
    const out = value === 'off' ? '같이 가요.' : value === 'en' ? 'Let’s go together.' : is('tts:translation.provider') || value === 'ja' ? '一緒に行こう。' : choice || '번역문';
    return base(chat('같이 가요.') + wave(out));
  }
  if (/^voc:|autoAssign|selector|assignWithChat|cueEmoji|jevNote|defaultOnly|defaultOverCard/.test(key) || tab === '목소리' || /목소리 바꾸기|옷마다 다른 목소리/.test(n)) {
    const source = is('tts:selector') ? choice : is('tts:assignWithChat') && on ? '하린 + 대화 내용' : is('tts:cueEmoji') && on ? '👩 하린' : '하린';
    const voice = /default/.test(key) && on ? '기본 목소리' : /옷마다/.test(n) && on ? '사복 · 다정한 02' : '차분한 03';
    return base(chat(serif) + flow(source,is('tts:autoAssign') && !on ? '자동 배정 끔' : voice) + wave('미리 듣기'));
  }
  const playing = !/enabled|autoReply|narration$|clickPlay|hoverPlay|illustration/.test(key) || on;
  if (is('tts:narration')) return base(wave('바람이 잦아들었다.',on) + wave('“같이 가요.”'));
  if (is('tts:enabled') && !on) return base(chat(serif));
  if (is('tts:autoReply')) return base(chat('새 답장 · ' + serif) + wave(on ? '자동 재생' : '누르면 재생',on));
  if (is('tts:clickPlay') || is('tts:hoverPlay')) return base(chat(tag(is('tts:clickPlay') ? '▶ 클릭' : '↖ 마우스 올림') + ' ' + serif) + wave(on ? '재생' : '대기',on));
  if (is('tts:rates')) return base(line('배속 ' + ['0.8×','1×','1.2×','1.5×'].map(tag).join('')) + wave('하린'));
  const name = is('tts:hideName') && !on ? '' : '하린 ';
  const tone = is('tts:hideTone') && !on ? '' : '(soft) ';
  const emoji = is('tts:hideEmoji') && !on ? '' : '👩 ';
  const content = is('tts:illustration') ? photo + '말풍선 · 같이 가요!' : /narration/i.test(key) ? '바람이 잦아들었다.' : is('tts:inlineTags') && on ? '저기… (laugh) 봐요!' : serif;
  if (is('tts:bareQuote')) return base(line(muted('나레이션 끔')) + wave('“같이 가요.”', value === 'always'));
  if (/toneAccent|tts:tone$/.test(key)) return base(flow('Fish', ({off:'지시 없음', ja:'japanese tone', ko:'korean tone', en:'english tone', auto:'번역 언어에 맞춤'})[value] || 'soft tone') + wave(serif));
  if (is('tts:thoughtEcho')) return base(chat('‘들렸을까?’') + line('들렸을까' + Array.from({length:Math.min(index,3)},(_,i)=>`<span style="opacity:${.75-.2*i}">…까</span>`).join('')));
  const rate = is('tts:rate') ? Math.min(4,Math.max(.5,num)) : 1;
  const level = /volume/i.test(key) ? Math.min(100,num) : 80;
  return base(chat(`${muted(emoji + name + tone)}${is('tts:toast') && on ? tag('소리 준비 중') : ''}<br>${is('tts:controlGutter') && on ? '▶　' : ''}${playing ? tag(content) : content}`)
    + wave(is('tts:rate') || /volume/i.test(key) ? choice : '대사',playing,level,rate)
    + (is('tts:continuous') ? wave('다음 줄',on) : /normalize/.test(key) ? wave('작은 소리',true,on ? 80 : 20) : ''));
}

function omniMediaHint(row) {
  const {key = '', n = '', tab = '', k = ''} = row;
  if (tab === '빠른 설정' || /^qs[A-Z]/.test(row.id || '') || /^qs:/.test(key)) {
    const quickHints = {
      '한 번에 고르기':'여러 기능을 한꺼번에 골라 두고 적용 전에 확인해요.',
      '삽화':'답장의 장면을 그림으로 만들어 채팅에 붙여요.',
      '내 시점 (POV)':'내 눈으로 보듯 손이나 발만 화면에 들어오는 장면을 섞어요.',
      '옴니 뷰어':'장소 배경과 인물 표정을 대사에 맞춰 보여 줘요.',
      '그림 모드':'기본은 Omni가, Lite는 AI가 그림 태그를 조합해요.',
      '그림 태그 생성':'답장 도중이나 끝난 뒤에 어느 모델이 그림 태그를 쓸지 정해요.',
      '감지할 키워드':'첫 키워드 앞까지만 읽고 그림을 준비해요.',
      '내 시점은':'만화 컷까지 포함해 내 시점으로 그릴 장면의 비율을 정해요.',
      '만화 말풍선':'만화에 대사를 넣을지 정해요.',
      '퀄리티 향상 프롬프트':'그림 태그를 만들 때 쓸 작가의 노트를 골라요.',
      '읽는 것':'목소리로 대사만 읽거나 장면 설명까지 읽어요.',
      '목소리로 읽는 때':'새 답장을 바로 읽거나 ▶를 누를 때만 읽어요.',
      '목소리':'인물별 목소리로 대사를 읽어 줘요.',
      '배경 음악':'장면에 어울리는 음악을 재생해요.',
      '효과음':'답장 속 소리 낱말에 맞춰 효과음을 재생해요.',
      '효과음 고르는 법':'글자나 앞뒤 문맥으로 어울리는 효과음을 찾아요.',
      '보조 모델':'태그 작성과 캐릭터 등록 같은 추가 작업을 맡겨요.',
      '모델 이름':'OpenRouter에서 사용할 보조 모델의 이름을 적어요.',
      '알아서 고르기':'인물의 목소리나 장면의 배경과 곡을 고를 방법이에요.',
      '캐릭터 정보 · 목소리 배정':'인물별 외형과 목소리 정보를 저장할 곳을 정해요.',
      '이 채팅 노트 · 캐릭터 노트':'채팅별 메모와 인물별 노트를 저장할 곳을 골라요.',
      '채팅 그림':'앞으로 그릴 그림의 저장 위치만 바꿔요.',
      '감정 에셋 · 배경 그림':'표정과 배경을 저장할 곳을 정하고 기존 그림도 옮길 수 있어요.',
      'NovelAI':'삽화와 뷰어용 그림을 만들 때 쓸 NovelAI 키예요.',
      'OpenRouter':'직접 고른 보조 모델이나 JEV, 임베딩을 쓸 때 필요해요.',
      'Fish Audio':'대사를 음성으로 바꾸는 Fish Audio 키예요.',
    };
    if (Object.hasOwn(quickHints,n)) return quickHints[n];
  }
  const hints = {
    'tts:enabled':'채팅의 대사를 캐릭터별 목소리로 읽어요.',
    'tts:rate':'배속이 높을수록 한 줄을 더 빨리 읽어요.',
    'tts:volume':'대사를 읽는 목소리의 크기를 조절해요.',
    'tts:narrationVolume':'상황을 설명하는 나레이션의 음량만 조절해요.',
    'tts:clickPlay':'채팅의 ▶를 누르면 그 줄을 읽어요.',
    'tts:skipSymbolOnly':'글자 없이 …, ?! 같은 기호만 있는 줄은 건너뛰어요.',
    'tts:jevNote':'JEV가 새 인물의 목소리를 고를 때 참고할 내용을 적어요.',
    'tts:translation.language':'대사를 어떤 언어로 바꿔 읽을지 골라요.',
    'tts:toast':'목소리를 준비하는 동안 진행 상황을 알려 줘요.',
    'tts:cacheMb':'한번 만든 목소리를 다시 쓰기 위해 저장할 공간이에요.',
    'snd:bgmEnabled':'장면에 어울리는 음악을 대사 뒤에 깔아요.',
    'snd:bgmVolume':'배경 음악의 평소 음량을 정해요.',
    'snd:bgmCacheMb':'다시 재생할 음악을 얼마까지 저장할지 정해요.',
    'snd:maxFileMb':'소리 파일 하나에 허용할 최대 용량이에요.',
    'snd:sfxEnabled':'똑똑 같은 소리 낱말에 맞춰 효과음을 재생해요.',
    'snd:sfxVolume':'노크나 발소리 같은 효과음의 크기를 조절해요.',
    'snd:sfxDuration':'새로 만들 효과음의 길이를 초 단위로 정해요.',
    'snd:youtubeHidden':'유튜브 음악을 재생하면서 영상 창은 숨겨요.',
    'view:textSize':'뷰어 아래 대사 창의 글씨 크기를 바꿔요.',
    'view:speed':'대사가 한 글자씩 나타나는 속도를 바꿔요.',
    'view:breathe':'인물이 숨을 쉬듯 천천히 움직여요.',
    'view:bounce':'인물이 말할 때 살짝 뛰어올라요.',
    'view:bgBlur':'배경만 흐리게 해서 인물과 대사를 더 또렷하게 보여 줘요.',
    'emo:dropAccessories':'표정 그림을 그릴 때 무기와 소품을 나타내는 태그를 빼요.',
    'emo:bgPrefix':'새 배경을 그릴 때 장면 설명 앞에 붙일 태그예요.',
    'card.ui_width':'PC에서 설정 창이 차지하는 가로 폭을 바꿔요.',
    'card.inline_chat_scale_pct':'채팅에 붙인 그림이 보이는 크기를 바꿔요.',
    'card.inline_chat_text_side':'답장 글 앞이나 뒤에 그림을 붙여요.',
    'card.toast_anchor':'그림 진행 알림을 띄울 화면 위치를 정해요.',
    'card.image_done_sound_type':'그림이 완성됐을 때 울릴 알림음을 골라요.',
    'card.show_risu_settings_button':'Risu 설정에서 바로 Omni를 열 수 있어요.',
    'card.inline_msg_fan_folded':'메시지 버튼 줄을 처음엔 접어서 보여 줘요.',
    'ui:bundleName':'나중에 설정 묶음을 찾기 쉽게 이름을 붙여요.',
  };
  if (Object.hasOwn(hints,key)) return hints[key];
  if (k === 'io') return `${n || '설정'} 항목을 파일로 내보내거나 다시 불러와요.`;
  if (!/^(소리|목소리|음악|효과음|효과음 낱말|뷰어·감정|배경|관리|API 연결|갤러리)$/.test(tab) && !/^(tts|snd|emo|voc|trm|clip|view):/.test(key)) return '';
  if (k === 'key') return '선택한 서비스에서 발급받은 인증 키를 넣어요.';
  if (/^emo:faceTags/.test(key)) return '이 표정을 그릴 때 모델에 보낼 묘사예요.';
  if (/\.url$|\.endpoint$/.test(key)) return '요청을 보낼 서버 주소를 적어요.';
  if (/\.model$/.test(key)) return '연결한 서비스에서 사용할 모델을 정해요.';
  if (/\.voice$/.test(key)) return '이 서비스에서 사용할 목소리를 골라요.';
  const names = {
    '밝기':'설정 창을 밝게 보거나 어둡게 볼 수 있어요.',
    '색':'설정 창의 버튼과 선택 표시 색을 바꿔요.',
    '창 자리':'화면 밖으로 나간 창을 다시 찾을 때 써요.',
    '기록':'문제가 생긴 시점의 처리 과정을 확인해요.',
    '업데이트 내역':'버전마다 달라진 내용을 확인해요.',
    '목소리 연결':'선택한 음성 서비스에 필요한 키나 서버 주소를 설정해요.',
    '번역 연결':'대사를 읽기 전에 번역할 서비스의 연결 정보를 설정해요.',
    'NovelAI':'NovelAI에서 그림을 만드는 데 필요한 연결 정보를 설정해요.',
    'ComfyUI':'그림을 만들 ComfyUI 서버와 워크플로를 설정해요.',
    'JEV':'목록에서 어울리는 항목을 고르는 모델을 연결해요.',
    '뜻 비교':'표현이 달라도 뜻이 가까운 항목을 찾도록 임베딩 모델을 연결해요.',
    'V5 할당량':'NovelAI에서 남은 V5 사용량을 확인해요.',
    '효과음 표시 모양':'소리 낱말의 앞뒤에 붙일 기호를 정해요.',
    '낱말 → 효과음':'똑똑, 똑똑똑처럼 같은 소리로 재생할 낱말을 묶어요.',
    '이 봇 감정 에셋':'현재 봇에서 사용하는 표정 그림을 비워요.',
    '감정 에셋 만들기':'캐릭터를 골라 표정별 그림을 만들어요.',
    '고른 그림 ZIP으로':'갤러리에서 선택한 그림만 묶어서 저장해요.',
    '갤러리 ZIP 불러오기':'저장했던 그림 묶음을 현재 봇으로 복사해요.',
  };
  if (Object.hasOwn(names,n)) return names[n];
  if (tab === '소리' && k === 'btn' && /^(음악|목소리)$/.test(n)) return `재생을 위해 임시로 저장한 ${n} 파일을 비워요.`;
  return '';
}

function omniMediaActor(key) {
  const sad = /sad|cry|angry|disgust|scared|tired/.test(key);
  const happy = /laugh|happy|love/.test(key);
  return `<svg viewBox="0 0 120 135" width="120" height="135" aria-hidden="true">
    <path fill="#342849" d="M15 121Q20 91 16 55C9 -10 106 -17 104 53Q102 86 115 120Z"/>
    <path fill="#95cadd" d="M4 135Q7 89 61 90Q114 89 119 135"/>
    <path fill="#fff2e8" d="M38 92L59 121L83 92L65 88L59 96L52 88Z"/>
    <path fill="#ffddc9" d="M26 53Q25 29 58 22Q97 20 95 54C95 104 28 102 26 53"/>
    <path fill="#493857" d="M19 57Q14 7 57 6Q104 4 99 60Q78 50 68 22L64 43L58 29Q46 48 19 57"/>
    <path stroke="#f9c584" stroke-width="3" d="M83 29L95 19M87 34L99 24"/>
    <path stroke="#39294a" stroke-width="4" fill="none" stroke-linecap="round" d="${happy ? 'M36 61Q41 51 47 61M71 61Q76 51 82 61' : 'M42 56V62M77 56V62'}"/>
    <path stroke="#b25456" stroke-width="2" fill="none" d="M53 74Q59 ${sad ? 66 : 81} 66 74"/>
    <path stroke="#ffab9e" stroke-width="4" d="M31 68H43M76 68H88"/>
    <path fill="#ffaf80" d="M60 113L46 105V120L60 115L74 120V105Z"/>
  </svg>`;
}

function omniMediaCss() {
  return `
.og-root .ogm-demo{background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:14px;padding:10px;font-size:13px;line-height:1.55;word-break:keep-all;overflow-wrap:anywhere;overflow:hidden}
.og-root .ogm-line{display:flex;align-items:center;gap:9px;min-height:30px;padding:4px 2px}
.og-root .ogm-line>div{min-width:0}
.og-root .ogm-tag,.og-root .ogm-icon{display:inline-block;border-radius:8px;background:color-mix(in srgb,var(--accent) 15%,var(--panel));color:var(--accent-text);padding:3px 8px;font-weight:650}
.og-root .ogm-icon{background:var(--accent);color:var(--accent-ink);border-radius:50%;flex:none}
.og-root .ogm-mute,.og-root .ogm-idle,.og-root .ogm-demo s{color:var(--mute);font-size:12px}
.og-root .ogm-send{animation:ogmSend .9s ease-out both;color:var(--accent-text)}
.og-root .ogm-track,.og-root .ogm-wave{flex:1;min-width:36px}
.og-root .ogm-track{height:7px;border-radius:10px;background:var(--panel-2);overflow:hidden}
.og-root .ogm-track>span{display:block;height:100%;background:var(--accent);transform-origin:left;animation:ogmFill 1s ease-out both}
.og-root .ogm-wave{position:relative;display:flex;align-items:center;justify-content:space-between;height:26px;color:var(--accent);animation:ogmPlay var(--ogm-time) linear both}
.og-root .ogm-idle .ogm-wave{animation:none;color:var(--line)}
.og-root .ogm-wave i{width:2%;background:currentColor;border-radius:6px}
.og-root .ogm-photo,.og-root .ogm-stage,.og-root .ogm-notice,.og-root .ogm-scroll{position:relative;overflow:hidden;border-radius:10px}
.og-root .ogm-photo{flex:1;max-width:100%;height:68px;min-width:38px}
.og-root .ogm-photo:nth-child(2){filter:hue-rotate(40deg)}
.og-root .ogm-photo:nth-child(3){filter:hue-rotate(-30deg)}
.og-root .ogm-sunset{position:absolute;inset:-2px;filter:blur(var(--ogm-blur,0));background:radial-gradient(circle at 72% 49%,#fff6bf 0 7%,transparent 7.5%),linear-gradient(#656bb2,#ef9f95 47%,#ffd194 62%,#866e9b 63%,#304674)}
.og-root .ogm-sunset:after{content:'';position:absolute;inset:0;background:#34325b;clip-path:polygon(0 32%,20% 54%,30% 49%,46% 64%,0 69%,0 100%,100% 100%,100% 48%,88% 56%,81% 66%,100% 69%,100% 86%,0 94%)}
.og-root .ogm-stage{height:194px;background:#1b1923;color:#fff}
.og-root .ogm-stamp,.og-root .ogm-caption{position:absolute;left:7px;background:#171326df;padding:4px 9px;border-radius:7px;font-size:11px}
.og-root .ogm-stamp{top:7px}
.og-root .ogm-stamp:empty{display:none}
.og-root .ogm-caption{bottom:7px;right:7px;color:#ffe1aa}
.og-root .ogm-caption>div{color:white;animation:ogmPlay 1s steps(15) both}
.og-root .ogm-person{position:absolute;bottom:36px;left:calc(50% - 60px);transform-origin:bottom}
.og-root .ogm-breathe{animation:ogmBreathe 1.2s ease-in-out alternate 4}
.og-root .ogm-bounce{animation:ogmJump .5s ease-in-out alternate 2}
.og-root .ogm-notice{height:110px}
.og-root .ogm-notice>span{position:absolute;white-space:nowrap}
.og-root .ogm-panel{margin:auto;padding:7px;border:1px solid var(--line);border-radius:10px}
.og-root .ogm-scroll{height:128px}
.og-root .ogm-insert{height:54px;overflow:hidden}
.og-root .ogm-hold .ogm-insert{animation:ogmPlay .8s .4s both}
.og-root .ogm-jump .ogm-insert{animation:ogmInsert .8s .4s both}
.og-root .ogm-fade{display:grid;grid-template-columns:100%;gap:4px}
.og-root .ogm-fade i{width:calc(50% + var(--ogm-over));border-radius:5px;background:var(--accent);color:var(--accent-ink);padding:4px;animation:ogmPlay .9s both;font-style:normal}
.og-root .ogm-fade i+i{justify-self:end;text-align:right;background:#90bbaa;color:#10231c}
@keyframes ogmSend{from{transform:translateX(-7px);opacity:0}}
@keyframes ogmPlay{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0)}}
@keyframes ogmFill{from{transform:scaleX(0)}}
@keyframes ogmBreathe{to{transform:scaleY(1.05)}}
@keyframes ogmJump{to{transform:translateY(-18px)}}
@keyframes ogmInsert{from{height:0}}
@media(prefers-reduced-motion:reduce){.og-root .ogm-demo *{animation:none!important}}
`;
}

;
// Fields shared by the small editors. Keep their examples independent of personal data.
function omniFieldHint({n,id}) {
  const exact={
    theme:'기기 화면에 맞추거나 항상 밝게, 어둡게 볼 수 있어요.',
    tint:'선택한 버튼과 강조 글자의 색을 바꿔요.',
    qsComicShare:'답장에 넣을 그림 중 몇 장을 만화로 부탁할지 골라요.',
    workGlobal:'작품을 지정하지 않고 모든 작품에서 찾을 때 어떻게 할지 골라요.',
    workPhotoCacheMB:'최근에 본 사진을 다시 내려받지 않도록 남겨 둘 공간이에요.',
    workAuto:'노트에 등록한 작품 안에서 새 인물의 이름을 찾아 외형을 연결해요.',
    astFrom:'지금 봇에 들어 있는 그림과 켜 둔 모듈의 그림 중에서 골라요.',
    astMany:'고른 그림을 지금 인물이 갈아입을 옷으로 등록해요.',
    astOnly:'그림에 저장된 NovelAI 생성 정보를 읽을 수 있는 파일만 보여 줘요.',
    astAdv:'그림을 읽는 모델에게 전할 조건을 직접 적을 수 있어요.',
    gemPersona:'인물의 성격을 목소리 연기에 참고해요.',
    gemAssign:'목소리를 아직 정하지 않은 인물의 목소리를 고르는 방식이에요.',
    tellLore:'고칠 내용을 정할 때 봇의 로어북도 참고해요.',
    'char:2/1.0':'이 캐릭터의 목소리만 더 크게 또는 작게 보정해요.',
    'faceEdit:0/0.3':'값을 올리면 배경색과 조금 다른 픽셀까지 더 넓게 지워요.',
  };
  if (Object.hasOwn(exact,id)) return exact[id];
  const help={
    '남긴 그림 접어 두기':'채팅에 저장한 그림을 처음에는 접어서 보여 줘요.',
    '이름':'목록에서 알아보기 쉬운 이름을 적어요.',
    '모델':'이 작업을 맡길 모델을 골라요.',
    '예시 그림':'목록에서 한눈에 알아볼 수 있도록 카드에 보여 줄 그림이에요.',
    '불러오기':'어디에서 정보를 가져올지 골라요.',
    '빠르기':'목소리를 재생하는 속도를 정해요.',
    '목소리 모델':'이 캐릭터의 대사를 읽을 모델을 골라요.',
    'Fish 주소':'사용할 Fish Audio 목소리의 주소를 넣어요.',
    '그림':'현재 그림을 확인하고 다른 그림으로 교체할 수 있어요.',
    'V5':'NovelAI V5로 그릴 때 사용할 모델이에요.',
    'V4':'NovelAI V4로 그릴 때 사용할 모델이에요.',
    'V5 품질':'V5에서 사용할 그림 품질을 정해요.',
    '가로':'완성할 그림의 너비를 픽셀 단위로 정해요.',
    '세로':'완성할 그림의 높이를 픽셀 단위로 정해요.',
    'Steps':'그림을 몇 단계에 걸쳐 완성할지 정해요.',
    '샘플러':'그림의 잡음을 줄여 나가는 방식을 골라요.',
    'Variety+':'NovelAI가 좀 더 다양한 결과를 시도하게 해요.',
    '품질 태그 붙이기':'그림 요청에 품질을 높이는 태그를 함께 보내요.',
    'SDXL식 강조':'태그에 준 강조를 SDXL 형식으로 표현해요.',
    '주소':'요청을 보낼 서비스의 접속 주소예요.',
    '워크플로 내용':'ComfyUI가 실행할 그림 생성 과정을 JSON으로 붙여 넣어요.',
    '어느 모델':'이 작업을 맡길 서비스와 모델을 골라요.',
    '서비스':'요청을 처리할 제공처를 골라요.',
    '모델 이름':'제공처에서 표시하는 정확한 모델 이름을 적어요.',
    '온도':'낮을수록 비슷하게, 높을수록 다양하게 답하는 경향이 있어요.',
    '생각':'모델이 답을 쓰기 전에 추론하는 정도를 정해요.',
    '서비스 계정 JSON':'Vertex AI 접속에 쓸 인증 정보예요. 다른 사람과 공유하지 마세요.',
    'Vertex 지역':'사용할 모델을 지원하는 Google Cloud 지역을 골라요.',
    'Anthropic 버전':'요청할 때 보낼 API 버전을 적어요.',
    '거쳐 가는 곳':'목소리 요청을 어떤 경로로 보낼지 골라요.',
    '연결 방식':'서비스에 접속할 때 쓸 인증 방식을 골라요.',
    '파일 형식':'목소리를 어떤 소리 파일로 받을지 정해요.',
    '로그인 이름':'API 키를 발급한 계정의 로그인 이름이에요.',
    '요청 형식':'연결할 서비스가 읽을 수 있는 요청 형식을 골라요.',
    '글':'모델에 보낼 지침을 편집해요.',
    '배경':'인물 뒤에 그릴 바탕을 골라요.',
    '크기':'그림의 가로와 세로 길이를 정해요.',
    '품질':'그림을 만들 때 적용할 품질을 골라요.',
    '빼는 태그':'그림에서 피하고 싶은 요소를 적어요.',
    '성별':'목소리를 고를 때 참고할 성별이에요.',
    '목소리 종류':'어떤 방식으로 만든 목소리인지 골라요.',
    '내부 목소리 ID':'연결한 서비스가 목소리를 식별하는 값이에요.',
    '쓰는 말':'이 목소리가 말하는 언어를 지정해요.',
    '가져올 곳':'소리를 불러올 위치를 정해요.',
    '만들 소리 설명':'어떤 소리가 얼마 동안 들리는지 짧게 설명해요.',
    '길이':'만들 소리의 재생 시간을 정해요.',
    '어울리는 상황':'음악이나 효과음을 언제 쓰면 좋을지 적어요.',
    '폴더':'목록에서 함께 정리할 폴더를 골라요.',
    '이 노트의 스타일':'이 노트가 적용될 때 사용할 그림체를 골라요.',
    '앞에 붙일 말':'요청 앞에 함께 보낼 내용을 적어요.',
    '뒤에 붙일 말':'요청 끝에 덧붙일 내용을 적어요.',
    '옷 상태':'현재 장면에서 인물이 옷을 어떻게 입고 있는지 골라요.',
    '목소리 크기':'인물의 대사 음량만 조절해요.',
    '나레이션 크기':'상황을 설명하는 목소리의 음량을 조절해요.',
    '음악 크기':'배경 음악의 음량을 조절해요.',
    '효과음 크기':'효과음의 음량을 조절해요.',
    '소리 낱말 보여 주기':'효과음에 연결한 낱말을 채팅에 표시해요.',
    '효과음':'장면에 어울리는 짧은 소리를 재생해요.',
    '스타일':'이번 그림에 적용할 그림체를 골라요.',
    '장면 태그':'장소나 시간처럼 그림 전체에 적용할 내용을 적어요.',
    '스타일 태그 직접':'저장된 그림체 대신 이번에 쓸 태그를 직접 적어요.',
    '칸':'이번에 편집할 인물의 자리를 골라요.',
    '캐릭터':'이 칸에 그릴 인물을 골라요.',
    '외형':'이번 장면에서 보일 생김새를 태그로 적어요.',
    '하는 일':'지금 이 인물이 취한 자세나 행동을 적어요.',
    '외형 세기':'저장한 인물의 생김새를 얼마나 강조할지 정해요.',
    '윗옷':'상의의 종류와 색을 태그로 적어요.',
    '아래옷':'하의의 종류와 색을 태그로 적어요.',
    '모양':'그림의 가로세로 비율을 골라요.',
    '시드':'그림을 그리기 시작할 때 쓰는 난수의 기준이에요.',
    '자주 쓰는 말':'반복해서 쓰는 요청을 골라 입력해요.',
    '항상 덧붙일 말':'매번 요청과 함께 보낼 조건을 적어요.',
    '고친 기록':'이전에 어떤 수정을 요청했는지 확인해요.',
    '쓰기':'낱말에 연결한 효과음을 사용해요.',
    '머리 색':'머리카락의 색을 태그로 적어요.',
    '머리 모양':'길이와 묶는 방식 등을 적어요.',
    '눈':'눈 색과 특징을 적어요.',
    '소품 · 무기':'인물이 들거나 착용할 물건을 적어요.',
    '시킬 말':'누구의 어떤 부분을 어떻게 바꿀지 적어요.',
    '모듈':'그림을 가져올 모듈을 골라요.',
  };
  const field=n.replace(/ · V[45]$/,'');
  if (Object.hasOwn(help,field)) return help[field];
  return '';
}

;
// The same shell markup, rendered with sample data and without the host's event handlers.
function omniPracticeViews(areas,sheets,defaults,views,chat) {
  const values = {}, opened = new Set();
  let sheet;
  const ui = views(values,{
    real:true,
    // The standalone gallery uses colour pairs in the two columns where live items carry URLs.
    items:lib=>lib.items.map(([name,sub,tag])=>[name,sub,tag]),
    foot:({key})=>key==='voice'?[['▶ 듣기'],['설명으로 만들기'],['넣기','pri']]:key==='clip'?[['넣기','pri']]:key==='term'?[['▶ 듣기'],['넣기','pri']]:undefined,
  },opened,()=>sheet,areas,sheets,true);
  const all = (root,sel) => [...root.querySelectorAll(sel)];
  const norm = t => (t||'').replace(/[\s·›＋+▶☆]/g,'');
  const rows = group => (group.sections||[]).flatMap(s=>[...s.rows||[],...s.adv||[]]).flatMap(r=>[r,...r.kids||[]]);
  const character = sheets.char.tabs;
  const appearance = rows(character[1]);
  const practiceCard=(title,items)=>ui.sectionHtml({t:title,rows:items});
  const nameRow = rows(character[0]).find(r=>r.n==='이름');
  const field = (list,n,v) => {
    const row = list.find(r=>r.n===n);
    if(row) values[row.id]=v;
  };
  function screen(state,step) {
    const {tab,at,done,typing}=state;
    const id=Object.keys(areas).find(k=>areas[k].name===tab);
    const edit=(key,tab=0,arg=step.title,from='')=>{
      sheet={key,tab,arg,from};
      return '<div class="sheet on og-editor">'+ui.sheetHtml(sheet)+'</div>';
    };
    const area=(key=id)=>ui.areaHtml(key);
    const work=()=>'<div class="wrap"><h2>원작 캐릭터 가져오기</h2>'+ui.libHtml({...areas.chars.lib,add:'',items:[['한린','기본'],['한린','우비']]})+
      '<div class="acts"><button class="btn">취소</button><button class="btn pri">현재 코스튬에 적용</button></div></div>';
    Object.assign(values,defaults,{power:true,theme:'sys',tint:'coral',tipDone:true,charOnly:'0',ttsOn:true,bgmOn:true});
    sheet=null;
    opened.clear();
    if(id) for(const s of areas[id].sections||[]) if(s.adv?.some(r=>r.n===step.target||r.o?.some(o=>o[1]===step.target))) opened.add(s.key);
    switch(tab) {
      case '홈':
        values.power=!!at||done;
        if(done&&at===2) return area('setup');
        if(done&&at===1) return edit('perms');
        return ui.homeHtml();
      case '빠른 설정':
        Object.assign(values,{qsTts:!at&&!done,qsImage:true});
        if(at===3&&done) return ui.homeHtml();
        break;
      case '그림':
        Object.assign(values,{whenDraw:at||done?'during':'after',whoDraw:at>=2||at===1&&done?'aux':'main',drawBasis:at===2&&(typing||done)?'keyword':'places'});
        break;
      case '소리':
        field(rows(areas.sound),'효과음',true);
        values.ttsOn=!!at||done;
        break;
      case '캐릭터': {
        if((!at&&!done)||at===18&&!typing&&!done||at===19) {
          if(at===19&&done) ui.MULTI['캐릭터']=new Set(areas.chars.lib.items.slice(0,2).map(r=>r[0]));
          else delete ui.MULTI['캐릭터'];
          return area();
        }
        if(at===4&&done||at===5&&!done) return work();
        if(at===16) opened.add(character[2].sections[1].key);
        if(at===18&&(typing||done)) return edit('charFolder');
        const name=state.name||'한린';
        values[nameRow.id]=at>1||at===1&&done?name:'';
        field(rows(character[0]),'다르게 부르는 이름',at>2?'린, Rin':'');
        const second=at>9||at===9&&(typing||done);
        field(appearance,'지금 옷',at===13?'2':second?'1':'0');
        field(appearance,'옷 이름',at===13?'산책복':second?'우비':'기본');
        field(appearance,'언제 입을까','');
        field(appearance,'머리 색',at<=6?'':second?'[base]':'black hair');
        field(appearance,'상의',at<=7?'':at===13?'':at===12?'yellow raincoat':second?'[base]':'white shirt');
        field(appearance,'고정',at>8||at===8&&done);
        const page=at===0?1:at<4?0:at===14?4:at===17?3:at>=15?2:1;
        return edit('char',page,values[nameRow.id]||'New Character');
      }
      case '스타일':
        values.styFamily='v5';
        if(at||typing||done) return edit('style',0,'빗속의 수채화');
        break;
      case '프롬프트':
        if(at===1||!at&&done) return edit('noteEdit2');
        if(at===3||at===2&&done) return edit('note',0,'이 채팅 노트');
        if(at===4&&(typing||done)) return edit('noteText',0,'만화 노트');
        break;
      case '목소리':
        if(at===1||at===2||!at&&done) {
          values.vocLocal='1';
          values.vocDesign=at===2||typing||done?'1':'0';
          values.vocDirect='0';
          if(at===2) values.vocCaption='차분하고 낮은 목소리로 또박또박 말해요.';
          values.vocKind=at===2||typing||done?'design':'direct';
          return edit('voice');
        }
        if(at===3) return edit('char',2,state.name||'한린');
        break;
      case '음악': case '효과음':
        if(at===4) return area('sound');
        if((at||typing||done)&&!(at===3&&done)){
          values.clipKind=id;
          values.clipNew='1';
          values.clipShows=at>1||at===1&&done?'file':'link';
          values.clipFrom=at>1||at===1&&done?'file':'url';
          values.clipWords=at===3?'똑똑, 톡톡':'';
          field(rows(sheets.clip),'이름',tab==='음악'?'비 오는 밤':'노크');
          return edit('clip');
        }
        break;
      case '효과음 낱말':
        if(at===2||at===1&&(typing||done)) return edit('term');
        break;
      case '갤러리':
        if(at>=3) return edit('menu:갤러리');
        if(at===2||at===1&&done) return '<div class="shot og-photo"><div class="over"><button class="btn">'+(done&&at===2?'★':'☆')+' 즐겨찾기</button><button class="btn">저장</button><button class="btn">샷 태그</button></div></div>';
        if(at===1) ui.SEL['갤러리']=areas.gallery.lib.items[0][0];
        else delete ui.SEL['갤러리'];
        return area();
      case 'API 연결':
        if(at===2||at===1&&done) return edit('llm',0,'그림 태그 쓰기');
        if(at===4) return edit('comfy');
        break;
      case '배경':
        if(at===1&&done||at===2) return practiceCard('새 배경',[{n:'장소 태그',k:'text',id:'bgDemo',ph:'cafe, indoors, window, daytime',act:['그리기','배경 그리기']}]);
        break;
      case '채팅 화면': return chat();
    }
    return area();
  }
  function locate(stage,step,state) {
    const {target}=step, key=norm(target);
    const match=el=>[el.textContent,el.getAttribute('aria-label')].some(t=>norm(t)===key);
    if(state.tab==='갤러리'&&state.at===0) return stage.querySelector(state.typing||state.done?'input':'.seg button');
    if(state.tab==='뷰어·감정'&&state.at===4) return stage.querySelector('[data-go="bgs"]');
    const field=all(stage,'textarea,input').find(match);
    if(field) return field;
    const button=all(stage,'button,[role="button"]').find(match);
    const box=all(stage,'.tbox,.row').find(el=>match(el.querySelector('.tbname,.name>span,.tbctlname')||el));
    const row=box?.querySelector('input,textarea,select,button.sw')||box;
    if(step.field&&row) return row;
    if(button) return button;
    const label=all(stage,'.item b, .name>span, .tbname, .tbctlname, .name, option').find(match);
    return row||label?.closest('button,select,.row,.tbox')||label;
  }
  return function render(stage,state,step) {
    const {done,typing,written,tab,at}=state;
    const text=written||step.field;
    if(tab==='캐릭터'&&at===1&&done) state.name=text;
    stage.classList.toggle('og-finished',done);
    const template=stage.ownerDocument.createElement('template');
    template.innerHTML=screen(state,step);
    const body=template.content;
    let goal=locate(body,step,state);
    if(typing||done&&step.field) {
      const name=tab==='캐릭터'&&at===9 ? '코스튬 이름'
        : tab==='목소리'&&at===1 ? '어떤 목소리'
        : tab==='효과음 낱말' ? '낱말' : tab==='프롬프트' ? '글' : tab==='배경' ? '장소 태그' : '이름';
      if(!goal?.matches('input,textarea')) goal=locate(body,{target:name,field:true},state);
      if(tab==='그림') goal=body.querySelector('[data-in="drawKeyword"]');

      if(!goal?.matches('textarea,input')) goal=null;
    }
    // No action, ID, URL or live binding from a template can reach the surrounding settings UI.
    for(const el of all(body,'*')){
      for(const key of el.getAttributeNames()) if(/^(data-|on|id$|for$|href$|src|name$|form|autofocus|aria-controls)/.test(key)) el.removeAttribute(key);
      if(el.matches('button,input,select,textarea,a,[tabindex]')) el.tabIndex=-1;
    }
    stage.replaceChildren(body);
    if(!goal) return;
    if (goal.matches('input[type=range]')) {
      const output=goal.parentElement.querySelector('output');
      const refresh=()=>{ if(output) output.textContent=goal.value+(output.textContent.endsWith('%')?'%':''); };
      goal.addEventListener('input',refresh);
      if(typing||done) {goal.value=text;refresh();}
    }
    if(done){
      goal.classList.add('og-hit');
      if(step.field&&goal.matches('textarea,input')) goal.value=text;
      else if(goal.matches('select')) {
        const choice=all(goal,'option').find(o=>norm(o.textContent)===norm(step.target));
        if(choice) goal.value=choice.value;
      } else if(goal.hasAttribute('aria-checked')) goal.setAttribute('aria-checked',goal.getAttribute('aria-checked')!=='true');
      else if(goal.hasAttribute('aria-pressed')) {
        all(goal.parentElement,'[aria-pressed]').forEach(el=>el.setAttribute('aria-pressed',String(el===goal)));
      }
    } else if(typing) {
      goal.classList.add('og-field');
      goal.tabIndex=0;
      goal.value=step.field;
      goal.setAttribute('aria-label',step.title);
      goal.autocomplete='off';
      if(goal.type!=='range') goal.select?.();
    } else {
      goal.classList.add('og-goal');
      goal.tabIndex=0;
      goal.disabled=false;
      goal.dataset.ogTask='pick';
      goal.setAttribute('aria-label',step.target);
      if(!goal.matches('button')) goal.setAttribute('role','button');
    }
    const bounds=stage.getBoundingClientRect(), box=goal.getBoundingClientRect();
    if(box.bottom>bounds.bottom-12||box.top<bounds.top+12) stage.scrollTop+=box.top-bounds.top+(box.height-bounds.height)/2;
  };
}

function omniSettingSample(row, placeholder, esc) {
  const {n,k,label,enabled,tab}=row;
  const example=String(placeholder || '').slice(0,80);
  const tag=t=>'<span>'+esc(t)+'</span>';
  const sample = (a,b)=>'<div class="og-tags">'+tag(a)+' → '+tag(b)+'</div>';
  if (k==='key'||/주소|로그인|계정|키$|ID$/.test(n)) return sample('•••• ••••',n+' 등록');
  if (k==='io') return sample(row.index?'파일':n,row.index?n:'파일');
  if (k==='img') return '<div class="og-profile">'+omniMediaActor('happy')+tag(n)+'</div>';
  if (k==='nav') return sample(tab,n);
  if (k==='sw') return sample(n,enabled?'적용':'사용 안 함');
  if (label) return sample(n,label);
  if (example) return sample(n,example);
  return sample(tab,n);
}

function omniEditorSample(row,esc) {
  const {n,id,k,label,enabled}=row;
  const pair=(first,second)=>'<div class="og-tags"><span>'+esc(first)+'</span> → <span>'+esc(second)+'</span></div>';
  if (k==='io') return pair(row.index?'백업 파일':n,row.index?n:'백업 파일');
  if (/^work(PhotoCacheMB|Global|Auto)$/.test(id)) {
    if(id==='workPhotoCacheMB')return pair('최근 본 사진',label+'까지 보관');
    if(id==='workGlobal')return pair('작품 없이 이름만 검색',label);
    return pair('새 인물 · 한린', enabled?'노트에 지정한 작품에서 찾기':'입력된 정보 유지');
  }
  if (id==='astOnly'||id==='astMany'||id==='astAdv') return pair('봇 에셋',id==='astOnly'?enabled?'생성 정보가 있는 그림만':'모든 그림':id==='astMany'?enabled?'한린 · 새 옷':'캐릭터 만들기':enabled?'직접 명령 입력':'기본 명령');
  if (/^shot:|^char:|^cfd/.test(id)) {
    const sample={'성':'한','성을 뺀 이름':'린','이름':'한린','성 · 한영 표기':'한, Han','이름 · 한영 표기':'린, Rin','머리 색':'black hair','눈':'brown eyes','머리 모양':'short hair','윗옷':'white shirt','아래옷':'blue skirt','하는 일':'waving','외형':'short hair','장면 태그':'beach, sunset','스타일 태그 직접':'watercolor','시드':'4281','소품 · 무기':'umbrella'};
    if (Object.hasOwn(sample,n)) return '<div class="og-profile">'+omniMediaActor('happy')+'<div><b>한린</b><p>'+esc(n)+' · '+esc(sample[n])+'</p></div></div>';
  }
  if (k==='nav' && /^(tagger|comic|format|prefill|jailbreak|전처리|preset_|lore|command_|char_|appearance_)/.test(n)) {
    const job=n.startsWith('comic')?'컷 구성':n.startsWith('format')?'출력 형식':n.startsWith('lore')?'로어북 정보':n.startsWith('command_')?'수정 요청':'그림 태그 지침';
    return pair(job,n+' 편집');
  }
  return '';
}

;
// Only presentation data crosses this boundary. Only a confirmed reset may edit the actual setting.
function omniGuide(doc, esc, oldExample, logo, tints, practiceViews) {
  let panel, source, study, timer, catalog, practice;
  const progress = new Map(), hintCache = new WeakMap();
  const find = s => panel.querySelector(s);
  const hint = row => {
    if (!hintCache.has(row)) hintCache.set(row,describe(row));
    return hintCache.get(row);
  };
  function describe(row) {
    if (!row.n || row.k === 'info') return '';
    const note = omniVisualHint(row) || omniMediaHint(row) || omniFieldHint(row);
    if (note) return esc(note);
    if (row.k === 'io') return '이 항목만 파일로 옮기거나 다시 불러와요.';
    if (row.k === 'nav') return '';
    if (row.k === 'key') return '서비스에서 발급한 키를 등록해요. 키는 다른 사람에게 알려 주지 마세요.';
    if (!row.secret && row.ph && ['text','area'].includes(row.k)) return '예시 · '+esc(row.ph);
    return '';
  }
  function close() {
    if (!panel) return false;
    clearTimeout(timer);
    source?.classList.remove('og-current');
    panel.close();
    panel.remove();
    panel = study = practice = null;
    if (source?.isConnected) source.focus({preventScroll:true});
    source = null;
    return true;
  }
  function mount(trigger, tutorial) {
    close();
    source = trigger;
    source?.classList.add('og-current');
    const dialog = panel = doc.createElement('dialog');
    dialog.className = 'og-root' + (tutorial ? ' og-course' : '');
    dialog.setAttribute('aria-labelledby','og-title');
    dialog.innerHTML = '<style>'+omniVisualCss()+omniMediaCss()+'</style><div class="og-head"><div><small></small><strong id="og-title"></strong></div><button class="round" type="button" data-og-close aria-label="닫기">✕</button></div><div class="og-body"></div>';
    doc.body.append(dialog);
    for (const type of ['input','change','click','pointerdown','pointermove','pointerup','keydown','dblclick','contextmenu']) {
      dialog.addEventListener(type, e=>e.stopPropagation());
    }
    dialog.addEventListener('cancel', e=>{e.preventDefault();close();});
    dialog.addEventListener('click', e=>{
      if (e.target.closest('[data-og-close]')) close();
      else if (e.target === dialog) {
        const b = dialog.getBoundingClientRect();
        if (e.clientX<b.left || e.clientX>b.right || e.clientY<b.top || e.clientY>b.bottom) close();
      }
    });
    dialog.showModal();
    dialog.addEventListener('keydown', e=>{
      if (e.key==='Escape' && !e.isComposing) { e.preventDefault(); close(); }
    });
  }
  function drag(e) {
    const actor = e.target.closest('[data-og-drag]');
    if (!actor) return;
    const b = actor.parentElement.getBoundingClientRect();
    actor.setPointerCapture(e.pointerId);
    actor.onpointermove = p=>{
      if (p.pointerId!==e.pointerId) return;
      actor.style.left = Math.max(10,Math.min(90,100*(p.clientX-b.x)/b.width))+'%';
      actor.style.top = Math.max(18,Math.min(82,100*(p.clientY-b.y)/b.height))+'%';
    };
    actor.onlostpointercapture = ()=>{ actor.onpointermove = null; };
  }
  function open(row,tab,say,current,info,trigger,reset) {
    mount(trigger,false);
    const {k,n,id} = row;
    const number = ['num','pct','range'].includes(k);
    const unit = esc(row.unit || (k==='pct'?'%':''));
    const min = Number(row.min ?? 0), max = Number(row.max ?? (k==='pct'?100:Math.max(10,Number(row.v||0)*2)));
    const options = k==='sw' ? [['0','끄기'],['1','켜기']] :
      ['seg','sel','togs'].includes(k) ? row.o.map(([v,t])=>[String(v),String(t)]) :
      ['btn','chips'].includes(k) ? row.o.map(([t],i)=>[String(i),String(t)]) :
      k==='tint' ? Object.entries(tints).map(([key,t])=>[key,t.name]) :
      k==='io' ? [['0','내보내기'],['1','불러오기']] : [];
    const initial = k==='sw' ? (current?'1':'0') : String(current);
    let index = Math.max(0,options.findIndex(([v])=>v===initial));
    const chosen=new Set(k==='togs' ? options.filter(([v])=>initial.includes(v)).map(([v])=>v) : []);
    let sample = k==='range' ? Number(current?.[1])||3 : number ? Math.min(max,Math.max(min,Number(current)||0)) : 0;
    const title = String(n).replace(/<[^>]+>/g,'');
    find('small').textContent = tab+' · 미리보기';
    find('strong').textContent = title;
    if (reset) {
      const value = reset.value;
      const label = k==='sw' ? (value?'켜기':'끄기') : k==='range' ? value.join(' ~ ')+unit :
        k==='togs' ? options.filter(([v])=>String(value).includes(v)).map(([,t])=>t).join(' · ') || '안 씀' :
        options.find(([v])=>v===String(value))?.[1] ?? (String(value)===''?'빈칸':String(value)+unit);
      offerReset(reset,label,JSON.stringify(current)===JSON.stringify(value));
    }
    const opts = options.map(([,label],i)=>'<button type="button" data-og-option="'+i+'">'+esc(label)+'</button>').join('');
    const controls = number ? '<label class="og-range"><input type="range" aria-label="'+esc(title)+'" min="'+min+'" max="'+max+'" step="'+(row.step||1)+'" value="'+sample+'"><output></output></label>' :
      opts ? '<div class="og-options">'+opts+'</div>' : '';
    find('.og-body').innerHTML = (say?'<p class="og-hint">'+esc(String(say).replace(/<[^>]+>/g,''))+'</p>':'')+
      controls+'<div class="og-preview" aria-live="polite"></div><div class="og-bottom"><span>실제 설정은 바뀌지 않아요.</span><button type="button" data-og-replay>↻ 다시 보기</button></div>';
    function render() {
      let [value,label] = options[index] || [number?String(sample):'',number?sample+unit:''];
      if(k==='togs') {
        value=[...chosen].join('');
        label=options.filter(([v])=>chosen.has(v)).map(([,t])=>t).join(' · ') || '안 씀';
      }
      const enabled = k==='sw' ? index===1 : !/^(안 씀|없음|끄기|꺼짐|사용 안 함|자동 아님)$/.test(label) && (!number||sample>0);
      panel.querySelectorAll('[data-og-option]').forEach((btn,i)=>btn.setAttribute('aria-pressed',k==='togs'?chosen.has(options[i][0]):i===index));
      if (number) find('output').textContent = label;
      if (info?.sayFor && find('.og-hint')) find('.og-hint').textContent = info.sayFor(value) || say;
      const model = {n:title, id, k, info:row.info, key:String(row.key||''), tab, enabled, index, label, o:options};
      let html = omniEditorSample(model,esc) || omniVisual(model,value,esc) || omniMedia(model,value,esc);
      if (!html) {
        const demo = info?.demoFor?.(value) || info?.demo;
        if (demo) html = '<div class="demo'+(demo.still?' still':enabled?' on':'')+'">'+oldExample(demo)+'</div>';
        else html = omniSettingSample(model,row.secret ? null : row.ph,esc);
      }
      const stage = find('.og-preview');
      stage.innerHTML = html;
      stage.querySelector('.demo .sw')?.setAttribute('aria-checked',enabled);
      if (!matchMedia('(prefers-reduced-motion:reduce)').matches) stage.animate?.([{opacity:.55,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:150});
    }
    render();
    panel.addEventListener('pointerdown',drag);
    panel.addEventListener('input',e=>{if(e.target.type==='range'){sample=Number(e.target.value);render();}});
    panel.addEventListener('click',e=>{
      const button = e.target.closest('[data-og-option]');
      if (button) {
        index=Number(button.dataset.ogOption);
        if(k==='togs') {
          const v=options[index][0];
          if(!chosen.has(v)) chosen.add(v);
          else if(chosen.size>1||row.none) chosen.delete(v);
        }
        render();
      }
      if (e.target.closest('[data-og-replay]')) render();
    });
  }
  // Only this explicit confirmation may write. The sample controls remain local.
  function offerReset(reset,label,same) {
    const dialog = panel;
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'btn sm';
    button.textContent = '기본값으로';
    button.dataset.ogReset = '';
    button.setAttribute('aria-expanded','false');
    const box = doc.createElement('div');
    box.className = 'og-restore';
    box.hidden = true;
    box.innerHTML = '<p>기본값　<b>'+esc(label)+'</b><br>'+(same?'이미 기본값이에요.':'이 설정만 되돌릴까요?')+'</p><div><button class="btn" type="button">'+(same?'닫기':'취소')+'</button>'+(same?'':'<button class="btn pri" type="button" data-og-confirm>확인</button>')+'</div>';
    find('[data-og-close]').before(button);
    find('.og-head').after(box);
    const toggle = () => {
      box.hidden = !box.hidden;
      button.setAttribute('aria-expanded',String(!box.hidden));
      (box.hidden ? button : box.querySelector('button')).focus({preventScroll:true});
    };
    button.onclick = toggle;
    box.querySelector('button').onclick = toggle;
    const confirm = box.querySelector('[data-og-confirm]');
    if(confirm) confirm.onclick = async () => {
      confirm.disabled = true;
      try {
        if (await reset.apply()) { if(panel===dialog) close(); return; }
      } catch { /* Leave the original setting and keep the preview open. */ }
      box.querySelector('p').textContent = '저장하지 못했어요. 다시 시도해 주세요.';
      confirm.disabled = false;
    };
  }
  function start(tab) {
    catalog ??= omniLessons();
    if (!Object.hasOwn(catalog,tab)) tab='홈';
    mount(doc.querySelector('[data-og-start]'),true);
    practice=practiceViews();
    study = {tab, at:progress.get(tab)||0, playing:false, done:false};
    panel.addEventListener('click',e=>{
      if (!study) return;
      const btn=e.target.closest('[data-og-task]');
      if (!btn) return;
      const action=btn.dataset.ogTask;
      const steps=catalog[study.tab], step=steps[study.at];
      clearTimeout(timer);
      if (action==='play') {
        study.playing=!study.playing;
        if (study.done && study.at===steps.length-1) {study.at=0;study.done=false;}
      } else {
        study.playing=false;
        if (action==='finish') {progress.delete(study.tab);close();return;}
        if (action==='pick') {
          if (step.field && !find('.og-field')) { study.typing=true; lesson(); return; }
          study.done=true;
        } else if (action==='submit') {
          study.written=find('.og-field').value.trim() || step.field;
          study.done=true;
        } else {
          study.at=Math.min(steps.length-1,Math.max(0,study.at+(action==='back'?-1:1)));
          study.done=false;
        }
        study.typing=false;
      }
      lesson();
    });
    panel.addEventListener('mousedown',e=>{if(e.target.closest('.og-stage')&&!e.target.closest('.og-field')) e.preventDefault();});
    panel.addEventListener('change',e=>{
      if (!e.target.matches('.og-list select')) return;
      if(e.target.dataset.ogTab!=null) {study.tab=e.target.value;study.at=progress.get(study.tab)||0;}
      else study.at=Number(e.target.value);
      study.playing=study.typing=study.done=false;
      lesson();
    });
    panel.addEventListener('keydown',e=>{
      if ((e.key==='Enter'||e.key===' ')&&e.target.matches('.og-goal:not(button)')) { e.preventDefault(); e.target.click(); return; }
      if (e.key==='Enter'&&!e.isComposing && e.target.matches('.og-field')) {
        e.preventDefault();
        find('[data-og-task="submit"]').click();
      }
    });
    lesson();
  }
  function lesson() {
    clearTimeout(timer);
    const {tab,at,done,typing}=study, steps=catalog[tab], step=steps[at], last=at===steps.length-1;
    if (!done) study.written='';
    progress.set(tab,at);
    if (done&&last) study.playing=false;
    const button=(task,name,attrs='')=>'<button type="button" data-og-task="'+task+'" '+attrs+'>'+esc(name)+'</button>';
    const option=(v,t,on)=>'<option value="'+esc(v)+'"'+(on?' selected':'')+'>'+esc(t)+'</option>';
    find('small').textContent='튜토리얼 · 연습 화면';
    find('strong').textContent=step.title;
    find('.og-body').innerHTML='<div class="og-list"><select data-og-tab aria-label="튜토리얼 탭">'+Object.keys(catalog).map(t=>option(t,t,t===tab)).join('')+
      '</select><select aria-label="단계 선택">'+steps.map((s,i)=>option(i,(i+1)+'. '+s.title,i===at)).join('')+'</select></div>'+
      '<div class="og-stage"></div>'+
      '<div class="og-talk"><div>'+logo(22)+'<b>옴니</b><small>'+(at+1)+' / '+steps.length+'</small>'+button('play',study.playing?'Ⅱ 일시 정지':'▶ 자동 재생')+
      '</div><p class="og-line" role="status">'+esc(done?(study.written&&step.field?step.result.replaceAll(step.field,()=>study.written):step.result):typing?'예시를 입력하거나 그대로 확인을 눌러 보세요.':step.text)+'</p>'+
      '<div>'+button('back','이전',at===0?'disabled':'')+(typing?button('submit','확인','class="og-next"'):button(last?'finish':'next',last?'마치기':done?'다음':'건너뛰기','class="og-next"'))+'</div></div>';
    practice(find('.og-stage'),study,step);
    if (!study.playing) {
      const focus = typing ? '.og-field' : done ? '.og-next' : '.og-goal';
      find(focus)?.focus({preventScroll:true});
    }
    if (study.playing) find('[data-og-task="play"]').focus({preventScroll:true});
    if (study.playing) timer=setTimeout(()=>{
      if (!panel?.isConnected || !study?.playing) return;
      if (done) {study.at++;study.done=false;}
      else if(step.field&&!typing) study.typing=true;
      else {study.typing=false;study.done=true;}
      lesson();
    },typing?1800:done?4100:3300);
  }
  return {hint,open,start,close};
}

;

/* ---------------------------------------------------------------- icons */
const IC = {
  out: 'M14 4h6v6 M20 4l-9 9 M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  home:'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z',
  draw: 'M4 5h16v14H4z M4 16l5-5 4 4 3-3 4 4 M8.5 9.5h.01',
  sound: 'M4 10v4h3l5 4V6L7 10z M16 9a4 4 0 0 1 0 6 M18.5 6.5a8 8 0 0 1 0 11',
  viewer: 'M3 5h18v14H3z M3 9h18 M6 7h.01 M9 7h.01',
  chars: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 20a8 8 0 0 1 16 0',
  styles: 'M4 20c3 0 5-1 5-4a3 3 0 0 0-3-3c-2 0-3 2-3 4 0 1-.5 2-1.5 2.5 M10 14l9-9a2 2 0 0 1 2.8 2.8l-9 9',
  gallery: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
  link: 'M9 3v5 M15 3v5 M6 8h12v3a6 6 0 0 1-12 0z M12 17v4',
  screen: 'M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M11 18h2',
  backup: 'M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8',
  more: 'M4 7h10 M18 7h2 M4 17h4 M12 17h8 M16 5v4 M10 15v4',
  chat: 'M4 5h16v11H9l-5 4z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M20 20l-4-4',
  back: 'M15 5l-7 7 7 7', chev: 'M9 5l7 7-7 7', x: 'M6 6l12 12 M18 6L6 18',
  plus: 'M12 5v14 M5 12h14', bolt: 'M13 3L5 14h6l-1 7 8-11h-6z', dots: 'M6 12h.01 M12 12h.01 M18 12h.01',
  min: 'M6 12h12', redo: 'M20 11a8 8 0 1 0-2.3 6 M20 4v7h-7', tag: 'M4 4h8l8 8-8 8-8-8z M8 8h.01', stop: 'M7 7h10v10H7z',
  zoom: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M20 20l-4-4 M11 8v6 M8 11h6',
  folderPlus: 'M3 7V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7zM9 13.5h6M12 10.5v6',
  play: 'M8 5l11 7-11 7z', folder: 'M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
};
const ic = (n, s = 20) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${IC[n]}"/></svg>`;

/* ---------------------------------------------------------------- data
   A row: n name · k kind · v value · o options · unit · old (its 1.x label) · info (popup key)
          kids (rows shown while the row is on; `on` lists the values that count as on) */
const yes = [['1', '켜기'], ['0', '끄기']];
const AREAS = {};
AREAS.draw = { name: '그림', sections: [
  { t: '언제 그릴까', note: v => v.whenDraw === 'after' ? v.drawStart === 'true' ? '답장이 끝나면 그려요' : '태그 생성을 눌러 시작해요' :
      v.whoDraw === 'main' ? '메인 모델이 태그까지 써요' : v.drawBasis === 'keyword' ? '첫 키워드 앞까지 읽어요' : '그림 자리를 ' + v.drawBatch + '장씩 묶어요', rows: [
    { id:'whenDraw', n:'생성 시점', k:'seg', v:'after', o:[['during','답장 중 생성'],['after','답장 후 생성']], say:'답장 중에는 글이 나오는 동안 그림을 준비해요. 답장 후에는 완성된 글 전체를 읽고 장면을 골라요.' },
    { id:'whoDraw', n:'태그 작성', k:'seg', v:'main', o:[['main','메인 모델'],['aux','보조 모델']], when:['whenDraw',['during']], say:'메인 모델은 답장에 그림 태그까지 써요. 보조 모델을 고르면 답장을 쓰는 모델은 글에 집중하고, 그림 태그는 별도 요청으로 만들어요.' },
    { id:'drawBasis', n:'생성 기준', k:'seg', v:'places', o:[['places','AI가 위치 선택'],['keyword','키워드']], when:[['whenDraw',['during']],['whoDraw',['aux']]], say:'AI가 위치 선택은 메인 모델이 글 사이에 그림 자리와 비율을 표시해요. 키워드는 상태창처럼 정해 둔 말이 처음 나오면 그 앞까지 한 번만 태깅해요.' },
    { id:'drawBatch', n:'한 번에 태깅', k:'num', v:2, unit:'장', min:1, max:20, when:[['whenDraw',['during']],['whoDraw',['aux']],['drawBasis',['places']]], say:'2장이면 그림 자리가 두 개 생길 때마다 보조 모델을 한 번 불러요. 답장이 끝나면 남은 자리도 처리해요. 1장은 바로 시작하고 여러 장은 호출을 줄여요. 매번 앞부분까지 읽고 새 자리만 태깅해요.' },
    { id:'drawKeyword', n:'감지할 키워드', k:'text', v:'', ph:'예) 상태창, Status', wide:true, when:[['whenDraw',['during']],['whoDraw',['aux']],['drawBasis',['keyword']]], say:'세 글자 이상인 말을 쉼표로 구분해요. 영문 대소문자는 구분하지 않아요.' },
    { id:'drawNow', n:'태그 완성 시 자동으로 그리기', k:'sw', v:true, when:['whenDraw',['during']], old:'이미지 바로 생성', say:'켜면 태그가 완성되는 대로 그려요. 꺼도 태그는 미리 만들고 분홍색 대기 칸을 눌렀을 때만 그려요. 태그 작성에 모델 사용료가 들 수 있어요.' },
    { id:'drawRescue', n:'그림 누락 시 답장 후 자동 생성', k:'sw', v:true, when:['whenDraw',['during']], say:'그림 자리가 하나도 없을 때만 답장 후 태깅을 시도해요. 대기 칸이 있거나 이미지 생성이 실패한 경우에는 다시 그리지 않아요.' },
    { id:'drawStart', n:'그림 생성', k:'seg', v:'true', o:[['true','자동'],['false','수동']], when:['whenDraw',['after']], old:'답장이 오면 자동으로', say:'자동은 답장이 끝나면 그려요. 수동은 원하는 답장에서 태그 생성을 눌러요.' },
    { n:'짧은 답장은 건너뛰기', k:'sw', v:false, when:v=>v.whenDraw==='during' ? v.drawRescue : v.drawStart==='true', kids:[{ n:'기준', k:'num', v:500, step:50, unit:'자 이하' }] },
    { n:'한 답장에', k:'range', v:[1,3], unit:'장', old:'생성 장수' },
  ], adv: [
    { n:'한 그림에 최대', k:'num', v:6, min:1, max:6, unit:'명', old:'캐릭터 수 제한' },
    { n:'앞 대화 읽기', k:'num', v:0, max:20, unit:'개', old:'포함할 채팅수' },
    { n:'저장된 캐릭터도 미리 알려 주기', k:'sw', v:true, info:'rosterAll', old:'저장된 캐릭터 목록 전부 보내기' },
    { n:'처음 보는 인물은 외형부터 만들기', k:'sw', v:true, info:'fill', when:[['whenDraw',['during']],['whoDraw',['main']]] },
    { n:'새 캐릭터를 목록 맨 앞에', k:'sw', v:true, when:[['whenDraw',['during']],['whoDraw',['main']]] },
    { n:'에셋 정보 참고', k:'sw', v:true, when:[['whenDraw',['during']],['whoDraw',['main']]] },
    { n:'태그 괄호', k:'sel', v:'square', when:['whenDraw',['during']], old:'블록 괄호' },
  ] },
  { t: '무엇을 참고할까', rows: [
    { n: '로어북', k: 'sw', v: true, old: 'Lorebook 주입' },
    { n: '캐릭터 설명', k: 'sw', v: true, old: 'CharInfo' },
    { n: '내 페르소나', k: 'sw', v: true, old: 'UserInfo' },
  ], adv: [
    { n: '전역 캐릭터는 지금 페르소나만', k: 'sw', v: false, old: '전역 캐릭터는 현재 페르소나만' },
    { n: '한 번 잡힌 외형 이어 쓰기', k: 'sw', v: true, old: 'CharAppearance 누적' },
    { n: '로어북 추가 태그', k: 'sel', v: 'c', o: [['c', '캐릭터 것만'], ['a', '전부'], ['n', '안 넣기']], old: 'lb-xnai.lb.extra' },
  ] },
  { t: '그림에 적을 것', rows: [
    { n: '문장 설명', k: 'seg', v: 'short', o: [['off', '안 넣기'], ['short', '짧게'], ['detailed', '자세히']], info: 'natural', old: '자연어 base' },
    { n: '옷', k: 'sw', v: true, old: '코스튬' },
    { n: '키(신장)', k: 'sw', v: true, old: '캐릭터 키 넣기' },
    { n: '나이', k: 'sw', v: true, old: '캐릭터 나이 넣기' },
    { n: '누굴 보는지', k: 'sw', v: false, say: '켜면 같은 컷에서 누가 누구를 보는지 연결해요. 서로 마주 보는 경우도 구분해요. 끄면 시선 방향만 간단히 적어요.' },
    { id: 'stateMemory', n: '캐릭터 상태 기억', k: 'sw', v: false, say: '이 채팅에서 바뀐 머리 모양이나 피부색 등을 기억해요. 이 채팅 노트 › 인물에서 수정할 수 있어요. 일반과 Lite에서 따로 켜고 끌 수 있어요.' },
    { id: 'underwearEnabled', n: '속옷 사용', k: 'sw', v: false, info: 'underwear' },
    { n: '화면에 보이는 것만', k: 'sw', liteOnly: false, v: true, info: 'frame', old: '구도에 맞는 태그만 · 프레임별 태그' },
    { n: '인물 자리 정하기', k: 'sw', v: true, info: 'coords', old: 'NAI 위치 좌표' },
    { n: '그림 비율 알아서', k: 'sw', v: true, old: '자동 비율 조절' },
    { n: '중심 인물', k: 'sel', v: 'off', o: [['off', '없음'], ['f', '여성'], ['m', '남성'], ['llm', '모델이 고름']], old: '중점 캐릭터', on: ['f', 'm', 'llm'], kids: [
      { n: '세기', k: 'num', v: 1.2, step: 0.1, max: 5, old: '중점강도' },
      { n: '얼마나 자주', k: 'sel', v: 'd', o: [['d', '필요할 때만'], ['s', '자주'], ['a', '항상'], ['m', '직접 적기']], old: '프롬프트 강도' } ] },
  ], adv: [
    { n: '문장 언어', k: 'seg', v: 'en', o: [['en', 'English'], ['ja', '日本語']], old: 'V5 자연어 태그' },
    { n: '사람 수 태그', k: 'sel', v: 'g', o: [['g', '성별로 나눠'], ['c', '인원수 girl'], ['p', '인원수 people'], ['n', '안 넣기']], old: '사람 태그 자동넣기' },
    { n: '사람 수 태그 세기', k: 'num', v: 1, step: 0.1, max: 5, old: '사람 태그 강조 (0–5)' },
    { n: '혼자면 solo', k: 'sw', v: true, old: '캐릭 1명일 때 solo' },
    { n: '아무도 없으면 no humans', k: 'sw', v: true, old: '캐릭 없을 때 no humans' },
    { n: '성기 태그는 보일 때만', k: 'sw', liteOnly: false, v: true, old: 'pussy·penis는 보일 때만' },
    { n: '장소 태그 세기', k: 'num', v: 1, step: 0.1, max: 5, old: '장소태그 강조 조절' },
  ] },
  { t: '닮게 그리기', rows: [
    { n: '캐릭터마다 참고 그림 쓰기', k: 'seg', v: 'off', o: [['off', '안 씀'], ['vibe', 'Vibe'], ['img', 'Image']], info: 'ref', old: '캐릭터 참고이미지', on: ['vibe', 'img'], kids: [
      { n: '세기', k: 'num', v: 0.6, step: 0.1, max: 1, old: '참고 Strength' },
      { n: '충실도', k: 'num', v: 1, step: 0.1, max: 1, old: '참고 Fidelity' },
      { n: '무엇을 닮게', k: 'sel', v: 'c', o: [['c', '인물'], ['s', '그림체'], ['o', '옷']], old: '참고 Image 종류' } ] },
  ], adv: [
    { n: '모든 그림에 쓸 참고 그림', k: 'img', old: '모델 설정 › 참고 이미지' },
    { n: '세기 · 충실도', k: 'btn', o: [['0.6'], ['1.0']], old: 'Strength · Fidelity · Reference Type' },
    { n: '모든 그림에 쓸 Vibe 그림', k: 'sw', v: false, old: '모델 설정 › Vibe', kids: [{ n: '그림', k: 'img' }, { n: '세기', k: 'num', v: 0.6, step: 0.1, max: 1 }, { n: '정보량', k: 'num', v: 1, step: 0.1, max: 1 }] },
  ] },
  { t: '대사', rows: [
    { n: '그림에 대사 넣기', note: 'V5', k: 'sw', v: false, old: 'NAI5 대사삽입', kids: [
      { n: '말풍선 세기', k: 'num', v: 1, step: 0.1, max: 5, old: '말풍선 강조' },
      { n: '글씨 크게', k: 'sw', v: false, old: '말풍선 글씨 크게' },
      { n: '대사도 같이 세게', k: 'sw', v: false, old: '텍스트 대사도 같이 강조하기' } ] },
  ] },
  { t: '만화', rows: [
    { n: '만화로도 그리기', k: 'sw', v: true, old: '만화 생성', kids: [
      { n: '그림 중 만화', k: 'pct', v: 30, old: '만화 생성 비율 (%)' },
      { n: '모양', k: 'seg', v: 'llm', o: [['llm', '알아서'], ['w', '가로'], ['t', '세로'], ['s', '정사각']], old: '만화 비율' } ] },
  ], adv: [
    { n: '만화 태그 요청', k: 'sel', v: '1', o: [['1', '답장마다 한 번'], ['s', '그림마다'], ['m', '메인 태그와 함께']], old: '만화 LLM' },
    { n: '그리는 순서', k: 'sel', v: 'o', o: [['o', '겹쳐서'], ['a', '태그 다 쓰고']], old: '생성 순서' },
    { n: '칸 자리', k: 'sel', v: 'l', o: [['l', '모델이 알아서'], ['p', 'Position'], ['a', 'AI choice']], old: '위치' },
    { n: 'Steps', k: 'num', v: 28, max: 50 }, { n: '샘플러', k: 'sel', v: 'k', o: [['k', '그대로'], ['a', 'Euler Ancestral'], ['e', 'Euler']] },
    { n: '가이던스', k: 'num', v: 5, step: 0.5, max: 10 }, { n: '리스케일', k: 'num', v: 0, step: 0.1, max: 1 },
    { n: '만화 지시문', k: 'area', v: '', old: '만화 작가의 노트' },
    { n: '앞에 붙일 태그', k: 'area', v: '' }, { n: '뒤에 붙일 태그', k: 'area', v: '' },
  ] },
  { t: '화질 · 저장', rows: [
    { n: '두 배로 키우기', note: 'Anlas 사용', k: 'sw', v: false, old: 'Anlas 소모해서 업스케일 하기' },
    { n: '저장 형식', k: 'seg', v: 'webp', o: [['webp', 'WebP'], ['png', 'PNG 원본']], old: '원본으로 저장', on: ['webp'],
      underIf: ['stoPic', ['inlay'], '옴니가 Risu에 보낼 형식이에요. Risu가 다시 압축할 수 있어요.'],
      detail: '인레이 저장소로 바꾸면 PNG 원본이 선택돼요. 옴니 그림만 WebP로 보내려면 WebP를 고르고 화질을 정해 주세요. 100%도 무손실을 보장하지는 않아요.\n\n최종 파일은 Risu의 인레이 설정에 따라 달라질 수 있어요. 전달한 파일을 유지하려면 Risu에서 원본 저장을 선택해 주세요.', kids: [
      { n: '화질', k: 'pct', v: 90, min: 50, old: '이미지 WebP 품질 (%)' } ] },
  ], adv: [
    { n: '🆙 버튼이 하는 일', k: 'sel', v: 'p', o: [['p', 'PNG 원본 받기'], ['u', 'Anlas로 키우기'], ['b', '둘 다']], old: '🆙 버튼 방식' },
    { n: '그림 정보 같이 저장', k: 'sw', v: true, old: 'WebP 메타데이터 쓰기',
      detail: 'Comfy 공방 · ComfyUI · Nightmare나 외부 NovelAI 주소로 바꾸면 자동으로 켜져요. 나중에 태그를 확인하고 다시 그릴 때 쓸 수 있어요.\n\n인레이에 보낼 때는 NovelAI도 옴니가 PNG와 WebP에 태그와 인물·의상·생성 시각을 기록해요. 투명도에 태그를 넣기 위해 큰 그림은 약 100만 화소로 줄여요. Risu에서 메타데이터 보존도 켜 주세요.\n\n봇 에셋에 NovelAI 그림을 저장할 때는 WebP에만 옴니 정보를 추가해요. PNG 원본은 그대로 둬요.',
      underIf: ['stoPic', ['inlay'], 'Comfy 공방 · ComfyUI · Nightmare에 권장해요. WebP는 Risu의 메타데이터 보존도 켜 주세요.'] },
    { n: '채팅에 남길 땐 PNG', k: 'sw', v: false, old: '박제는 PNG 원본', when: v => v.stoPic !== 'inlay' },
    { n: '무손실 WebP', note: 'ComfyUI', k: 'sw', v: false, old: 'WebP 무손실' },
  ] },
] };

AREAS.styles = { name: '스타일',
  lib: { find: '스타일 찾기', add: '새 스타일', sheet: 'style', menuKey: '스타일', zoom: true, items: [
    ['프리셋 1', 'NAI4', '1순위', '#4b3a94', '#1b2340'], ['프리셋 2', 'NAI5', '2순위', '#27506b', '#182038'], ['말랑', 'NAI4', '', '#6b3a62', '#231a38'],
    ['깔끔', 'NAI5', '', '#2f5a4a', '#16202c'], ['리얼', 'NAI5', '', '#5a4a2f', '#201c18'], ['수묵', 'NAI4', '', '#3d4250', '#15171d'], ['📁 분위기', '6개', '', '#2a3150', '#141927'] ] },
  sections: [
    { t: '모든 그림에 붙일 태그', rows: [
      { n: '맨 앞', k: 'area', v: '', ph: '스타일보다 앞에', old: '고정 프롬프트 (앞)' },
      { n: '품질 태그 앞', k: 'area', v: '', ph: '장면 뒤에', old: '고정 프롬프트 (뒤)' } ] },
  ] };

AREAS.chars = { name: '캐릭터',
  lib: { find: '이름 · 별칭 · 외형', add: '새 캐릭터', sheet: 'char', menuKey: '캐릭터', scope: ['이 채팅', '전역 캐릭터'], items: [
    ['린', '교복 · 목소리 있음', '', '#7a3a5c', '#231a38'], ['유저', '사복', '', '#2f5a6b', '#16202c'], ['한진우', '외형 없음', '!외형 없음', '#3d4250', '#15171d'], ['📁 조연', '4명', '', '#2a3150', '#141927'] ] },
  sections: [
    { t: '캐릭터 공통', rows: [
      { n: '내 시점으로 그리기', k: 'sw', v: false, old: 'POV' },
      { n: '저장하는 곳', k: 'seg', v: 'lore', o: [['lore', '로어북'], ['plug', '플러그인']], old: '캐릭터 목록 저장 위치' } ] },
  ] };

AREAS.gallery = { name: '갤러리',
  lib: { find: '캐릭터 · 채팅', add: '고르기', sheet: '', menuKey: '갤러리', boxes: true, scope: ['최신', '오래된', '★만'], tabs: [{ name: '순서', of: [0, 1] }, { of: [2] }], items: [
    ['린 · 교실', '오늘', '', '#4b3a94', '#1b2340'], ['린 · 옥상', '오늘', '', '#6b3a62', '#231a38'], ['만화 · 3컷', '어제', '', '#27506b', '#182038'],
    ['유저 · 카페', '어제', '', '#2f5a4a', '#16202c'], ['한진우', '3일 전', '', '#5a4a2f', '#201c18'], ['린 · 비', '3일 전', '', '#3d4250', '#15171d'] ] },
  sections: [] };

AREAS.screen = { name: '화면', sections: [
  { t: '채팅 속 그림', rows: [
    { n: '그림을 채팅 안에 보여 주기', k: 'sw', v: true, old: '이미지 채팅에', kids: [
      { n: '크기', k: 'pct', v: 100, min: 30, old: '이미지 채팅 배율 (%)' } ] },
    { n: '다 그리면 채팅에 남기기', k: 'sw', v: true, info: 'keep', old: '생성완료 시 채팅에 박제', kids: [
      { n: '접어서 남기기', k: 'sw', v: false, old: '박제이미지 접혀있는게 기본' } ] },
    { n: '그림 크게 보기', k: 'sel', v: '2', o: [['0', '안 씀'], ['2', '두 번 탭'], ['3', '세 번 탭'], ['h', '길게 누르기'], ['h2', '길게 + 두 번 탭']], old: '이미지 크게보기' },
  ], adv: [
    { n: '그림 자리', k: 'seg', v: 'b', o: [['f', '글 앞'], ['b', '글 뒤']], old: '선택된글 위치' },
  ] },
  { t: '버튼', rows: [
    { n: '메시지마다 버튼 줄', k: 'sw', v: true, info: 'fan', old: '채팅안에 바로가기툴 추가', kids: [{ n: '접어 두기', k: 'sw', v: false, old: '바로가기툴 접어두기' }] },
    { n: '화면 옆 버튼', k: 'sw', v: true, old: '플로팅 태그' },
    { n: 'Risu 설정에 바로가기', k: 'sw', v: true, old: 'Risu 설정 바로가기' },
    { n: '구버전 Risu 버튼 호환', k: 'sw', v: false, under: '버튼이 안 눌리면 켜세요. 변경 후 Risu를 새로고침해 주세요.' },
  ] },
  { t: '창', rows: [
    { n: '그림 창', k: 'sw', v: true, old: '플로팅 뷰어', kids: [
      { n: '접었을 때', k: 'sel', v: 'i', o: [['i', '작은 아이콘'], ['b', '얇은 줄'], ['f', '큰 버튼']], old: '접힘 표시 방식' } ] },
    { n: '창 자리', k: 'btn', o: [['처음 자리로'], ['맨 앞으로']], old: '창위치 초기화 · 뷰어 앞으로' },
  ] },
  { t: '알림', rows: [
    { n: '진행 알림', k: 'sw', v: true, old: '진행 토스트', kids: [
      { n: '자리', k: 'sel', v: 'tr', o: [['tl', '왼쪽 위'], ['bl', '왼쪽 아래'], ['tr', '오른쪽 위'], ['br', '오른쪽 아래'], ['tc', '가운데 위']], old: '토스트 위치' } ] },
    { n: '다 그리면 소리', k: 'sel', v: '0', o: [['0', '없음'], ['1', '띠링'], ['2', '부드럽게'], ['3', '종소리'], ['4', '크게']], old: '이미지 생성 완료 알림음' },
    { n: '읽던 자리 지키기', k: 'sw', v: true, old: '스크롤 붙잡기', kids: [{ n: '답장이 끝날 때도', k: 'sw', v: true, old: '스트리밍 스크롤 붙잡기' }] },
  ] },
] };

/* NAI 버전's line under it, the same in its three places (그림 › 화질 · 저장, API 연결 › 그림 모델 고급, 빠른 설정). */
const NAI_VER_UNDERS = { preset: '스타일 1순위 프리셋의 버전대로 그려요. 정해 둔 게 없으면 NAI5예요.', v5: '모든 컷을 NAI5로 그려요.', v4: '모든 컷을 NAI4.5로 그려요. 만화 컷만 NAI5예요.', auto: 'LLM이 컷마다 NAI5와 NAI4.5 중에 골라요.' };
AREAS.link = { name: '연결', sections: [
  { t: '그림 모델', rows: [
    { n: '쓸 곳', k: 'seg', v: 'nai', o: [['nai', 'NovelAI'], ['comfy', 'ComfyUI'], ['nightmare', 'Nightmare']], old: '모델 설정 › NovelAI / ComfyUI / Nightmare' },
    { n: 'NovelAI', k: 'nav', chip: ['', '연결됨'], open: 'nai' },
    { n: 'ComfyUI', k: 'nav', chip: ['off', '안 씀'], open: 'comfy' },
    { n: 'Nightmare', k: 'nav', chip: ['off', '안 씀'], open: 'nightmare', say: '안드로이드에서 실행 중인 Nightmare 앱으로 그림을 그려요.' },
  ], adv: [
    // 그림 › 화질 · 저장 › NAI 버전과 같은 설정: the two switches it was (LLM한테 V4/V5 선택권 · 무조건 NAI V5만) and the
    // 버전 (V5 · V4) row that was above it, as one row. 안 씀 follows the style's 1순위 preset; V4.5 항상 is the V4 there was.
    { n: 'NAI 버전', k: 'seg', v: 'preset', o: [['preset', '안 씀'], ['v5', 'V5 항상'], ['v4', 'V4.5 항상'], ['auto', 'LLM이 알아서']], info: 'naiVer', old: 'LLM한테 V4/V5 선택권 · 무조건 NAI V5만',
      unders: NAI_VER_UNDERS },
    { n: 'V5 한도가 끝나면 V4로', k: 'sw', v: true, old: '할당량 끝나면 NAI4 폴백' },
    { n: '기다리는 시간', k: 'num', v: 120, step: 10, unit: '초', old: 'Timeout (sec)' },
  ] },
  { t: '글 모델', rows: [
    { n: '그림 태그 쓰기', k: 'nav', chip: ['', 'Risu 보조'], open: 'llm', old: '태그 LLM › 메인 태깅' },
    { n: '만화 태그 쓰기', k: 'nav', chip: ['', '위와 같음'], open: 'llm', old: '태그 LLM › 만화생성' },
    { n: '그림 보고 외형 읽기', k: 'nav', chip: ['warn', '모델 필요'], open: 'llm', old: '태그 LLM › 오토태그' },
    { n: '캐릭터 · 에셋 만들기', k: 'nav', chip: ['', 'Risu 보조'], open: 'llm', old: '태그 LLM › 에셋' },
  ] },
  { t: '소리 모델', rows: [
    { n: '목소리 만드는 곳', k: 'sel', v: 'fish', o: [['fish', 'Fish Audio'], ['iro', 'Irodori · 내 서버'], ['gem', 'Gemini'], ['el', 'ElevenLabs']], old: 'TTS 엔진 · 음성을 만드는 곳' },
    { n: '목소리 연결', k: 'nav', chip: ['warn', '키 필요'], open: 'tts', old: 'Fish Audio · Irodori · Gemini · ElevenLabs 음성 생성' },
    { n: '효과음 · 음악 만들기', k: 'nav', chip: ['off', '안 씀'], open: 'conn', old: 'ElevenLabs · 효과음·BGM 생성' },
  ] },
  { t: '고르는 모델', rows: [
    { n: '글 모델', k: 'nav', chip: ['', 'Risu 보조'], open: 'llm', old: '보조 LLM · 새 화자의 음성 고르기' },
    { n: 'JEV', k: 'nav', chip: ['off', '안 씀'], open: 'conn', info: 'jev', old: 'JEV · 음성 프리셋 선택' },
    { n: '뜻 비교', k: 'nav', chip: ['', 'OpenAI'], open: 'conn', info: 'emb', old: '임베딩 · 효과음·BGM 고르기' },
  ] },
  { t: '번역', rows: [
    { n: '번역 연결', k: 'nav', chip: ['off', '안 씀'], open: 'conn', old: '번역 모델 · 연결 설정' },
  ] },
] };

AREAS.backup = { name: '백업', sections: [
  { t: '전부', rows: [
    { n: '모든 설정', k: 'io', note: '그림은 갤러리에서 따로 ZIP으로 저장해요', old: '상단 EXPORT · IMPORT / 디버그 › 백업' },
    { n: 'API 키도 같이 내보내기', k: 'sw', v: false, old: '모든 설정 내보내기 (키 포함 / 제외)' },
  ] },
  { t: '골라서', rows: [
    { n: '스타일', k: 'io', old: '스타일 프리셋 › 가져오기 · 내보내기' },
    { n: '캐릭터 · 이 채팅', k: 'io', old: '캐릭터 › 가져오기 · 내보내기' },
    { n: '캐릭터 · 전역', k: 'io', old: '전역 로스터 › JSON' },
    { n: '프롬프트', k: 'io', old: '프롬프트 › 보내기 · 가져오기' },
    { n: '모든 그림에 붙일 태그', k: 'io', old: '고정 프롬프트 › EXPORT · IMPORT' },
    { n: '소리 설정', k: 'io', old: 'TTS 설정 내보내기 · BGM·효과음 설정 파일' },
    { n: '목소리 목록', k: 'io', old: '음성 목록 › 파일 ⋯ · 폴더 ⋯ · Irodori 내보내기' },
    { n: '음악 · 효과음 목록', k: 'io', old: 'BGM 목록 · 효과음 목록 › 파일 ⋯' },
  ] },
  { t: '설정 묶음', rows: [
    { n: '지금 묶음', k: 'sel', v: 'a', o: [['a', '기본'], ['b', '가볍게'], ['c', '만화 위주']], old: '설정 프리셋' },
    { n: '', k: 'btn', o: [['적용', 'pri'], ['지금 설정 저장'], ['새로'], ['복제'], ['삭제', 'bad']] },
    { n: '묶음 파일', k: 'io', old: '설정 프리셋 › JSON 내보내기 · 가져오기' },
  ] },
  { t: '지우기', rows: [
    { n: '창 자리', k: 'btn', o: [['처음으로']] },
    { n: '참고 그림', k: 'btn', o: [['모두 지우기', 'bad']], old: '레퍼런스 이미지 초기화' },
    { n: '안 쓰는 기억', k: 'btn', o: [['정리']], old: '고아 메모리 정리' },
    { n: '모든 설정', k: 'btn', o: [['처음으로', 'bad']], old: '전체 초기화' },
  ] },
] };

AREAS.more = { name: '고급', sections: [
  { t: '모델 다루기', rows: [
    { n: '태그가 깨지면 다시 요청', k: 'sw', v: true, old: '태거 오류 시 재시도' },
    { n: '역바 · 태칼 자동', k: 'sel', v: 'off', o: [['off', '직접 정함'], ['auto', '모델 보고 자동'], ['g', 'Gemini'], ['d', 'DeepSeek'], ['z', 'GLM']], info: 'guard', note: '잘 안 되면 Risu64 설치를 추천해요', old: '역바태칼 프리셋', on: ['off'], kids: [
      { n: '역바', k: 'seg', v: 'off', o: [['off', '안 함'], ['memo', '비망록'], ['auth', '권위']], old: '역바', on: ['memo', 'auth'], kids: [
        { n: '전할 말', k: 'area', v: '', ph: '이번 장면은 밤, 비 오는 거리', old: '비망록 내용' }, { n: '중심 인물', k: 'text', v: '', old: '포커스 캐릭터' } ] },
      { n: '태칼', k: 'sw', v: false, old: '태칼' } ] },
    { n: '가벼운 모델용 전처리', k: 'sw', v: false, old: '전처리(저능력 모델용)' },
  ] },
  { t: '프롬프트', rows: [
    { n: '그림 태그 지시문', k: 'nav', note: '묶음 3개', open: 'prompt', old: '메인 태거 작가의 노트 · 프리셋' },
    { n: '에셋 지시문', k: 'nav', open: 'prompt', old: '에셋 태거 작가의 노트' },
    { n: '모두에게 전할 지시문', k: 'nav', open: 'prompt', old: '전역 작가의 노트' },
    { n: '캐릭터 공통 태그', k: 'nav', open: 'prompt', old: '공통 캐릭터 프롬프트' },
    { n: '프롬프트 · 기본 예제', k: 'btn', restorePrompts: true, o: [['초기값으로 되돌리기', 'bad']], old: '프롬프트 › 기본값' },
  ], adv: ['tagger', 'format', 'prefill', 'prefill_user', 'jailbreak', '전처리', 'preset_1', 'lore_inject', 'char_inject', 'appearance_inject', 'command_reroll', 'command_char_edit', 'lorefilter_scan', 'comic']
      .map(name => ({ n: name, k: 'nav', open: 'prompt' })) },
  { t: '문제 해결', rows: [
    { n: '기록 창 띄우기', k: 'sw', v: false, old: '디버그 패널' },
    { n: 'NovelAI 남은 한도', k: 'nav', note: 'Opus · 9,820', open: '', old: '디버그 › 할당량' },
    { n: '기록', k: 'nav', open: '', note: '최근 300개', old: '디버그 › 로그 · 스크롤 · 태깅' },
    { n: '오류 보고서 만들기', k: 'nav', open: 'errorReport', note: '아카라이브 문의용' },
  ] },
  { t: '정보', rows: [
    { n: '업데이트 내역', k: 'nav', note: '2.0.0', open: '' },
  ] },
] };
/* one vocabulary for "who picks": voices, music, effects and backgrounds all ask the same question */
const PICK = [['auto', '알아서'], ['free', '글자만 · 무료'], ['emb', '뜻 비교'], ['jev', 'JEV'], ['llm', '글 모델']];

AREAS.sound = { name: '소리', sections: [
  { t: '목소리', rows: [
    { n: '목소리로 읽기', k: 'sw', v: true, old: 'TTS 사용', kids: [
      { n: '새 답장이 오면 바로', k: 'sw', v: true, old: '새 답변 완료 후 자동 재생' },
      { n: '끝까지 이어 읽기', k: 'sw', v: true, old: '다음 구간 이어 읽기' },
      { n: '나레이션도', k: 'sw', v: true, old: '나레이션 읽기' },
      // 이름 없는 큰따옴표 (domain/tts/identity.ts): 이름 없이 "대사"만 있는 줄을 나레이션과 같이 끌지, 언제나 읽을지
      { n: '이름 없는 큰따옴표', k: 'seg', v: 'narration', o: [['narration', '나레이션처럼'], ['always', '항상 읽기']],
        say: '이름을 적지 않고 큰따옴표만 있는 줄("대사")이에요. 여 기본 목소리로 읽고, 채팅의 ▶는 나레이션과 같은 색이에요.',
        unders: { narration: '나레이션을 끄면 같이 꺼지고, 채팅의 ▶도 보이지 않아요.', always: '나레이션을 꺼도 읽어요.' } },
      { n: '빠르기', k: 'sel', v: '1', o: [['0.8', '0.8×'], ['1', '1×'], ['1.2', '1.2×'], ['1.5', '1.5×']], old: '음성 배속' },
      { n: '크기', k: 'pct', v: 80, old: '재생 볼륨' },
      { n: '목소리 목록', k: 'nav', note: '42개', open: 'voices', old: 'TTS 설정 › 음성 목록 탭' },
    ] },
    // 기본 억양 (domain/tts/accent.ts): 고른 말의 억양 지시(japanese tone)가 먼저, 추가할 억양에 적은 것이 그 뒤에 붙는다. 예전의 기본 억양 칸이 추가할 억양이다.
    { n: '기본 억양', note: 'Fish', k: 'sel', v: 'off', o: [['off', '안 씀'], ['en', '영어'], ['ko', '한국어'], ['ja', '일본어'], ['auto', '자동 (번역된 언어 기준)']], old: '기본 억양',
      say: '모든 목소리에 붙이는 억양이에요. 고른 말의 억양을 Fish에 영어 지시로 같이 보내요(일본어는 japanese tone). 자동은 대사가 번역되는 말을 따라가고, 번역하지 않는 대사에는 붙이지 않아요. 캐릭터에 억양을 따로 적어 둔 인물은 그 억양만 써요.',
      unders: { off: '억양 지시를 붙이지 않아요. 아래 칸에 적은 것만 보내요.', en: '모든 대사에 english tone을 붙여요.', ko: '모든 대사에 korean tone을 붙여요.', ja: '모든 대사에 japanese tone을 붙여요.', auto: '번역된 말에 맞춰 붙여요. 일본어로 번역하면 japanese tone, 이탈리아어면 italian tone이에요.' } },
    { n: '추가할 억양', k: 'text', v: '', ph: 'soft tone, slow · 쉼표로 나눠서', sub: true, wide: true,
      say: '위에서 고른 억양 뒤에 덧붙여요. 영어로, 쉼표로 나눠 적어요. 위가 「안 씀」이면 여기 적은 것만 보내요. 한 줄에 지시는 넷까지라서, 대사의 감정이 먼저 들어가고 남는 자리에 붙어요.' },
  ], adv: [
    { n: '▶ 누르면 읽기', k: 'sw', v: true, old: '버튼 눌렀을 때 재생하기' },
    { n: '마우스를 올리면 읽기', k: 'sw', v: false, old: '마우스오버 시 바로 재생하기' },
    { n: '그림 속 글도 읽기', k: 'sw', v: false, old: '옴니 삽화 텍스트 읽기' },
    { n: '나레이션 크기', k: 'pct', v: 80, old: '나레이션 볼륨' },
    { n: '생각은 울리게', k: 'sel', v: '0', o: [['0', '안 함'], ['1', '약하게'], ['2', '중간'], ['3', '강하게']], old: '생각 에코' },
    { n: '크기 고르게', note: 'Fish', k: 'sw', v: true, old: '목소리 크기 자동 조절' },
    { n: '말 중간 감정', k: 'sw', v: true, old: '대사 중간 감정 태그' },
    { n: '메인 모델에게 전할 말', k: 'area', v: 'Never tag shouting, screaming or yelling: even a scream or an angry line is voiced at normal volume, never shrill.', old: 'TTS 작가의 노트',
      say: '답장을 쓰는 모델에게 보내는 목소리 규칙 맨 끝에 붙어요. 영어로 적으면 더 잘 따라요. 답장마다 같이 보내니 짧게 적고, 비우면 안 보내요.' },
    { n: '고를 수 있는 빠르기', k: 'text', v: '0.8, 1, 1.2, 1.5', old: '커스텀 배속 목록' },
  ] },
  { t: '읽지 않을 것', rows: [
    { n: '짧은 줄', k: 'num', v: 2, unit: '자 이하', old: '생성에서 제외할 글자 수' },
    { n: '기호만 있는 줄', k: 'sw', v: true, old: '숫자·기호만 있는 줄 건너뛰기' },
    { n: '괄호 안', k: 'sw', v: false, old: '괄호 안의 말도 빼고 읽기' },
  ], adv: [
    { n: '이 말이 든 줄', k: 'area', v: '', ph: '상태창, 시스템 안내', old: '이 텍스트 포함하면 생성 안 함' },
    { n: '빼고 읽을 글자', k: 'text', v: '*~', old: '생략할 문자들' },
  ] },
  { t: '새 인물의 목소리', rows: [
    { n: '알아서 정해 주기', k: 'sw', v: true, old: '새 캐릭터 음성 자동 배정', kids: [
      { n: '고르는 방법', k: 'sel', v: 'llm', o: PICK.slice(2), old: '음성 선택 모델' } ] },
  ], adv: [
    { n: '고를 때 대화도 보여 주기', k: 'sw', v: true, old: '음성 고를 때 채팅 내용 포함' },
    { n: '첫 대사 이모지로 고르기', k: 'sw', v: false, old: '첫 대사 이모지로 음성 고르기' },
    { n: 'JEV에게 전할 말', k: 'area', v: '', old: 'JEV 작가의 노트' },
  ] },
  { t: '번역해서 듣기', rows: [
    { n: '번역', k: 'sel', v: 'off', o: [['off', '안 함'], ['llm', '글 모델'], ['gfree', 'Google · 무료'], ['gapi', 'Google Cloud'], ['deepl', 'DeepL']], old: '번역 방식', on: ['llm', 'gfree', 'gapi', 'deepl'], kids: [
      { n: '어느 말로', k: 'seg', v: 'ja', o: [['ja', '일본어'], ['en', '영어'], ['x', '직접']], old: '도착 언어' } ] },
  ] },
  { t: '음악', rows: [
    { n: '배경 음악', k: 'sw', v: false, old: 'BGM 사용', kids: [
      { n: '크기', k: 'pct', v: 40, old: 'BGM 볼륨' },
      { n: '목소리가 나올 때', k: 'pct', v: 20, old: 'TTS 재생 중 BGM' },
      { n: '고르는 방법', k: 'sel', v: 'auto', o: PICK, old: '곡 고르는 방식' },
      { n: '음악 목록', k: 'nav', note: '18곡', open: 'bgm', old: 'BGM·효과음 › BGM 목록 탭' },
    ] },
  ], adv: [
    { n: '곡이 바뀔 때 겹치기', k: 'num', v: 2, unit: '초', old: '곡 전환 · 초 크로스페이드' },
    { n: '읽는 자리에 맞춰 곡 바꾸기', k: 'sw', v: true, old: 'TTS 읽는 위치의 BGM 자동 전환' },
    { n: '모델에게 음악 표시 받기', k: 'sw', v: true, old: 'LLM에게 BGM 태그 요청' },
    { n: '무엇을 보고 고를까', k: 'sel', v: 't', o: [['t', '음악 표시'], ['m', '메시지 전체'], ['b', '둘 다']], old: '곡을 고르는 근거' },
    { n: '쓸 수 있는 음악 표시', k: 'area', v: '', old: 'BGM 태그 목록' },
    { n: '유튜브 링크 재생', k: 'sw', v: false, old: '유튜브로 재생', kids: [{ n: '유튜브 창 숨기기', k: 'sw', v: true, old: '유튜브 창 숨기기' }] },
  ] },
  { t: '효과음', rows: [
    { n: '효과음', k: 'sw', v: true, old: '효과음 사용', kids: [
      { n: '크기', k: 'pct', v: 70, old: '효과음 볼륨' },
      { n: '언제', k: 'seg', v: 'a', o: [['a', '읽으면서'], ['m', '누를 때만']], old: '자동 재생' },
      { n: '고르는 방법', k: 'sel', v: 'auto', o: PICK, old: '효과음 고르는 방식' },
      { n: '효과음 목록', k: 'nav', note: '96개', open: 'sfx', old: 'BGM·효과음 › 효과음 목록 탭' },
      { n: '낱말 → 효과음', k: 'nav', note: '쾅, 똑똑 …', open: 'words', old: '효과음 용어집' },
    ] },
  ], adv: [
    { n: '모델에게 효과음 표시 받기', k: 'sw', v: true, old: 'LLM에게 효과음 표시 요청' },
    { n: '맞는 게 없으면 만들기', note: 'ElevenLabs', k: 'sw', v: false, old: '맞는 효과음이 없으면 ElevenLabs로 만들기', kids: [{ n: '길이', k: 'num', v: 0, unit: '초 · 0은 자동', old: '생성 길이' }] },
    { n: '크기 고르게', k: 'sw', v: true, old: '효과음 크기 자동 맞추기' },
    { n: '앞뒤 조용한 부분 건너뛰기', k: 'sw', v: true, old: '앞뒤 무음 건너뛰기' },
    { n: '가장 길게', k: 'num', v: 8, unit: '초', old: '효과음 최대 길이' },
    { n: '함께 볼 앞뒤 문단', k: 'num', v: 1, min: 1, max: 3, unit: '개', old: '함께 보는 앞뒤 문단' },
    { n: '효과음 설명 붙이기', k: 'sw', v: false, old: '효과음 설명 붙이기' },
    { n: '이어 읽기에도 넣기', k: 'sw', v: true, old: 'TTS 목록·이어 읽기에 효과음' },
    { n: '▶를 다른 모듈보다 앞에', k: 'sw', v: false, old: '▶를 다른 모듈보다 먼저 붙이기' },
    { n: '효과음 표시 모양', k: 'nav', note: '§쾅§', open: '', old: '효과음 규칙' },
  ] },
  { t: '채팅에 보이는 모습', rows: [
    { n: '말한 사람 이름', k: 'sw', v: true, old: '화자 이름 숨기기' },
    { n: '억양', k: 'sw', v: true, old: '억양 숨기기' },
    { n: '이모지', k: 'sw', v: true, old: '이모지 숨기기' },
  ], adv: [
    { n: '▶ 자리 비워 두기', k: 'sw', v: true, old: '재생 버튼 자리 여백' },
    { n: '소리 진행 알림', k: 'sw', v: true, old: 'TTS 전용 알림' },
  ] },
  { t: '저장 공간', rows: [
    { n: '목소리', note: '212개 · 84 MB', k: 'btn', o: [['관리', '', 'voiceCache'], ['비우기']], old: '캐시 비우기' },
    { n: '음악', note: '18곡 · 61 MB', k: 'btn', o: [['비우기']], old: 'BGM 기기 저장' },
  ], adv: [
    { n: '미리 만들어 둘 줄', k: 'num', v: 3, max: 50, unit: '줄', old: '미리 만들기' },
    { n: '한꺼번에 만들기', k: 'num', v: 2, min: 1, max: 5, unit: '개', old: 'Fish TTS 최대 동시 요청 · 백그라운드 동시 생성 · 동시 생성 수' },
    { n: '목소리 저장 한도', k: 'num', v: 10, step: 10, unit: 'MB', old: '음성 캐시 최대 용량 (MB)', say: '숫자를 눌러 MB 단위로 직접 입력하세요. 한도를 넘으면 오래 안 쓴 음성부터 지워요. 이 기기에 남은 저장 공간까지 쓸 수 있어요.' },
    { n: '음악 저장 한도', k: 'num', v: 300, step: 20, unit: 'MB', old: 'BGM 기기 저장 · MB' },
    { n: '파일 하나 한도', k: 'num', v: 20, unit: 'MB', old: '파일 최대 크기' },
  ] },
] };

AREAS.viewer = { name: '뷰어·감정', sections: [
  { t: '켜기', rows: [
    { n: '옴니 뷰어', k: 'sw', v: true, info: 'viewer', old: '빠른 설정 › 옴니 뷰어' },
    { n: '채팅 버튼으로 열기', k: 'sel', v: 'b', o: [['0', '없음'], ['l', '보던 곳'], ['c', '화면 가운데'], ['b', '둘 다']], old: '바로가기 버튼 · 📽️ 보던 곳 / 🎯 화면 중앙' },
    { n: '☰ 메뉴로 열기', k: 'sel', v: 'l', o: [['0', '없음'], ['l', '보던 곳'], ['c', '화면 가운데'], ['b', '둘 다']], old: '채팅 ☰ 메뉴 · 📽️ 보던 곳 / 🎯 화면 중앙' },
  ] },
  { t: '글', rows: [
    { n: '대사 표시', k: 'seg', v: 'false', o: [['false', 'ADV'], ['true', 'NVL']], on: ['true'],
      say: 'ADV는 아래 대사창에 한 줄씩, NVL은 화면 위에 앞 대사와 함께 보여요. 뷰어 아래 ☰로도 바꿀 수 있어요.', kids: [
        { n: '이름 표시', k: 'sw', v: true, say: '대사 왼쪽에 말한 사람을 표시해요. 나레이션은 이름 없이 보여요.' },
        { id: 'nvlPaged', n: '문단별로 자르기', k: 'sw', v: true, say: '켜면 한 화면을 채우거나 삽화가 나올 때 새 페이지를 시작해요. 끄면 지금 읽는 대사가 가운데에 머물고 앞 대사는 위로 올라가요.' },
        { n: '다음 대사 미리 보기', k: 'sw', v: true, when: ['nvlPaged', ['false']], say: '다음 두 줄은 이름 없이 대사만 미리 보여요. 미리 읽고 싶지 않으면 꺼 주세요.', kids: [
          { n: '흐림', k: 'num', v: 6, min: 0, max: 12, step: 1, unit: 'px', say: '숫자가 클수록 다음 두 줄이 더 흐려져요. 0이면 글자가 또렷해요.' },
          { n: '불투명도', k: 'num', v: 15, min: 0, max: 100, step: 1, unit: '%', say: '숫자가 클수록 다음 두 줄이 진해져요. 0%면 보이지 않아요.' },
        ] },
        { n: '고사양 애니메이션', k: 'sw', v: false, say: '넘기면 앞 대사는 옅어지고 새 대사는 글자마다 차례로 선명해져요. 글자 빠르기를 즉시로 두면 글자는 한 번에 나타나요.' },
      ] },
    { n: '인물 표시', k: 'sw', v: true, say: '끄면 뷰어의 인물 그림을 숨겨요. 배경과 삽화, 대사, 목소리는 그대로예요.' },
    { n: '대사 글꼴', k: 'sel', v: 'risu', o: [['risu', 'Risu 글꼴 사용'], ['serif', '명조 (기존)'], ['sans', '고딕'], ['custom', '직접 입력']], on: ['custom'],
      say: 'ADV와 NVL의 대사와 이름, 기록에 쓸 글꼴이에요.', kids: [
        { n: '글꼴 이름', k: 'text', v: '', ph: '예: Pretendard', say: '이 기기나 Risu에서 쓸 수 있는 글꼴 이름을 입력해요. 없으면 Risu 글꼴을 사용해요.' },
      ] },
    { n: '글자 크기', k: 'seg', v: 'm', o: [['s', '작게'], ['m', '보통'], ['l', '크게'], ['x', '아주 크게']], old: '글자 크기' },
    { n: '글자 빠르기', k: 'seg', v: 'm', o: [['0', '즉시'], ['f', '빠르게'], ['m', '보통'], ['s', '느리게']], old: '글자 속도' },
    { n: '◀ 이전 버튼', k: 'sw', v: true, old: '이전 버튼 타일' },
  ], adv: [
    { n: '장면으로 띄우지 않을 말', k: 'area', v: '', ph: '상태창, OOC, 시스템', old: '장면으로 띄우지 않을 단어' },
    { n: 'risu64로 숨긴 글 풀어 읽기', k: 'sw', v: false, old: 'risu64 난독(base64) 풀어 읽기 · TTS도 같이' },
  ] },
  { t: '감정 에셋', rows: [
    { id: 'emoPopup', n: '감정 에셋 팝업', k: 'sw', v: false, say: '채팅에서 대사 옆 ▶를 누르거나 목소리가 재생되면 표정이 바뀌어요. 관리 › 저장하는 곳에서 두 그림 항목은 인레이, 캐릭터와 노트는 플러그인 저장소로 설정해 주세요.' },
    { n: '감정 에셋 사용', k: 'sw', v: true, old: '감정 에셋 사용', kids: [
      { n: '없는 표정은 그려서 채우기', k: 'sw', v: true, old: '없는 그림 자동 생성' },
      { n: '봇에 든 그림 쓰기', k: 'sw', v: true, old: '봇에 있는 기존 에셋 쓰기' },
      { n: '배경 지우기', k: 'sw', v: true, old: '자동 누끼 · 흰/검은 배경 지움' },
      { n: '테두리', k: 'togs', v: '', none: true, o: [['w', '흰색'], ['k', '검은색']],
        say: '배경을 지운 표정 그림 둘레에 선을 둘러 울퉁불퉁한 가장자리를 가려요. 둘 다 켜면 흰 선 바깥에 검은 선을 한 번 더 둘러요.' },
      { n: '숨쉬기', k: 'sw', v: true, old: '숨쉬기' },
      { n: '통통 튀기', k: 'sw', v: true, old: '통통 튀기' },
      { n: '말한 뒤 남는 줄', k: 'sel', v: '2', o: [['1', '1줄'], ['2', '2줄'], ['3', '3줄'], ['5', '5줄'], ['e', '답장 끝까지']], old: '말한 뒤 남는 줄' },
    ] },
    { n: '감정 에셋 만들기', k: 'nav', note: '캐릭터에서', go: 'chars', old: '이 봇의 캐릭터 N명 › 감정 에셋' },
    { n: '감정 에셋 생성 설정', k: 'nav', note: 'V5 · 투명', open: 'faceDraw', old: '그리기 · 태그로만' },
  ], adv: [
    { n: '옷마다 따로', k: 'sw', v: false, old: '코스튬별 에셋 · 이름_번호' },
    { n: '기본 nude', k: 'sw', v: false, old: '기본 nude · 이름_nude' },
    { n: '천박모드', k: 'sw', v: false, old: '천박모드 · 모든 표정 nude' },
    { n: '무기 · 소품 태그 빼기', k: 'sw', v: true, old: '무기/기타 태그 빼기' },
    { n: '표정 낱말', k: 'nav', note: '15개', open: 'faceWords', old: '감정 표 · 표정 태그' },
    { n: '이 봇 감정 에셋', k: 'btn', o: [['비우기', 'bad']], old: '이 봇 감정 에셋 비우기' },
  ] },
  { t: '배경', rows: [
    { n: '장소 배경', k: 'sw', v: true, old: '장소 배경', kids: [
      { n: '흐리게', k: 'sel', v: '3', o: [['0', '선명하게'], ['1', '아주 약하게'], ['2', '약하게'], ['3', '보통'], ['4', '강하게'], ['5', '아주 강하게']], old: '배경 흐림' },
      { n: '장소가 안 적힌 답장', k: 'sel', v: 'auto', o: [['auto', '알아서'], ['jev', 'JEV'], ['emb', '뜻 비교'], ['0', '고르지 않음']], old: '장소 없는 메시지' },
      { n: '배경 목록', k: 'nav', note: '이 봇 6 · 공용 14', open: 'bgs', old: '이 봇의 배경 · 공용 배경' },
    ] },
  ], adv: [
    { n: '모델에게 장소 받기', k: 'sw', v: true, old: '장소 태그 쓰게 하기 · ⚛️ omni place' },
    { n: '배경 그림체', k: 'seg', v: 'bot', o: [['bot', '봇 스타일대로'], ['none', '스타일 없이']], old: '그림 프리셋' },
    { n: '배경 앞에 붙일 태그', k: 'area', v: '', old: '배경 선행 태그' },
  ] },
] };

AREAS.chat = { name: '채팅 화면', chat: true };

/* the i popups: one sentence and a moving picture, never a page of text */
const INFO = {};
Object.assign(INFO, {
  who: { say: '어느 쪽이든 그림은 글 사이에 들어가요. 다른 건 언제 그리느냐예요. 메인 모델은 글이 나오는 동안 태그가 나오는 대로 그리고, 보조 모델은 답장이 끝난 뒤 들어갈 줄을 골라 그려요.', demo: { kind: 'chat', offLabel: '보조 모델 · 답장이 끝나면', onLabel: '메인 모델 · 글이 나오면서' } },
  fill: { say: '처음 나온 인물은 외형부터 만들고 그려요.', demo: { tags: ['1girl', 'rin', '+black hair', '+amber eyes', '+school uniform'], off: '이름만 있어서 아무나 그려져요', on: '나머지 그림은 먼저 나와요' } },
  rosterAll: { say: '이 채팅에 등장한 인물을 먼저 알려 줘요. 켜면 남는 자리에 외형이 저장된 인물도 알려 줘요. 기본은 최대 20명, Lite는 10명이에요.', demo: { tags: ['린', '유저', '+한진우', '+선생님', '+선배'], off: '이 채팅에 나온 사람만', on: '저장된 인물도 미리 알려 줘요. 입력 토큰이 늘어요.' } },
  natural: { say: '화면에 보이는 구도와 배치를 문장으로 적어 장면 태그 앞에 넣어요.', demo: { offLabel: '안 넣기', onLabel: '짧게', tags: ['1girl', 'classroom', 'smile', '+Warm light fills the foreground.'] } },
  underwear: { say: '캐릭터 › 외형에서 속옷 상의·하의를 따로 적어요. 모든 코스튬에 공통으로 쓰고, 해당 부위의 겉옷을 벗거나 반쯤 내렸을 때, 또는 겉옷이 찢어졌을 때 보여요. 속옷도 반쯤 벗거나 찢어진 상태가 이어져요. 비워 둔 부위는 기존 방식으로 그려요. 꺼도 등록한 내용은 남아요.' },
  frame: { say: '화면에 보이는 부위만 적어요. 태그 수정에서 구도별 태그와 넣을 외형·의상을 바꿀 수 있어요. 만화는 이 설정을 꺼도 적용돼요.', demo: { kind: 'frame', box: [34, 4, 52, 46], tags: ['black hair', 'smile', '-skirt', '-boots'] } },
  coords: { say: '누가 어느 쪽에 설지 정해 줘요.', demo: { off: '모델이 알아서 놓아요', on: '왼쪽 · 오른쪽 자리를 지켜요' } },
  ref: { say: '캐릭터에 저장한 그림을 닮게 그려요.', demo: { offLabel: 'Vibe', onLabel: 'Image', off: '분위기와 그림체를 닮게', on: '생김새를 닮게' } },
  keep: { say: '그림을 채팅 글 안에 넣어 둬요.', demo: { off: '창에서만 보여요', on: '글을 고쳐도 그림이 남아요' } },
  fan: { say: '메시지마다 이 버튼들이 붙어요.', demo: { tags: ['+태그 생성', '+리롤', '+캐릭터', '+중지', '+스타일'] } },
  guard: { say: '모델 이름을 보고 역바 · 태칼을 맞춰 줘요.', demo: { offLabel: '직접 정함', onLabel: '자동', off: '아래 값 그대로', on: 'Gemini · DeepSeek · GLM을 알아봐요' } },
  viewer: { say: '답장을 그림과 대사 창으로 보여 줘요.', demo: { tags: ['+배경', '+캐릭터 표정', '+대사 창'], off: '글만 보여요' } },
  jev: { say: '목록에서 하나를 골라 주는 작은 모델이에요.', demo: { tags: ['목소리', '음악', '효과음', '배경'], off: '', on: '' } },
  emb: { say: '뜻이 가까운 것을 찾아 줘요. 싸고 빨라요.', demo: { tags: ['쾅', '+→ 폭발음', '+→ 문 닫는 소리'] } },
});

/* anything you edit opens in the same sheet */
const SHEETS = {};
const MODEL_ROWS = [
  { n: 'Steps', k: 'num', v: 28, max: 50 }, { n: '샘플러', k: 'sel', v: 'a', o: [['a', 'Euler Ancestral'], ['e', 'Euler']] },
  { n: '스케줄', k: 'sel', v: 'k', o: [['k', 'karras'], ['n', 'native']] }, { n: '가이던스', k: 'num', v: 5, step: 0.5, max: 10 }, { n: '리스케일', k: 'num', v: 0, step: 0.1, max: 1 },
];
const dup = rows => rows.map(row => ({ ...row }));
const face = (name, state) => [name, state, state === '없음' ? '!없음' : '', '#5a3a6e', '#1c1a30'];

SHEETS.style = { sub: '바로 저장', foot: [['복제'], ['폴더로'], ['삭제', 'bad']], sections: [
  { t: '기본', rows: [
    { n: '이름', k: 'text', v: '프리셋 1' },
    { n: '모델', k: 'seg', v: '4', o: [['4', 'NAI4'], ['5', 'NAI5']] },
    { n: '쓰는 순서', k: 'seg', v: '1', o: [['1', '1순위'], ['2', '2순위'], ['0', '안 씀']], old: '2순위로 사용하기' },
    { n: '넣을 태그', k: 'area', v: '', ph: 'masterpiece, best quality …', old: 'Positive', tall: true },
    { n: '뺄 태그', k: 'area', v: '', ph: 'lowres, bad anatomy …', old: 'Negative' },
  ], adv: dup(MODEL_ROWS) },
  { t: '참고 그림', rows: [
    { n: '예시 그림', k: 'img', gen: '생성', old: '참고컷 등록 · 참고컷 생성' },
    { n: 'Vibe 그림', k: 'img', old: 'Vibe Transfer' },
  ] },
] };

SHEETS.char = { sub: '바로 저장', foot: [['복제'], ['전역으로 보내기'], ['삭제', 'bad']], tabs: [
  { name: '외형', sections: [
    { t: '기본', rows: [
      { n: '이름', k: 'text', v: '린' },
      { n: '성별', k: 'seg', v: 'g', o: [['g', '여'], ['b', '남'], ['o', '기타'], ['', '미정']] },
      { n: '쓰는 곳', k: 'seg', v: 's', o: [['s', '이 채팅'], ['g', '전역 캐릭터']], old: '현재 캐릭터 챗 / 전역 로스터 · 저장 범위' },
    ], adv: [
      { n: '다르게 부르는 이름', k: 'text', v: '', ph: '한진우, HAN JINWOO, 진우', old: '트리거/별칭 · 트리거워드' },
      { n: '성', k: 'text', v: '', ph: '한', old: '기본 · 성' }, { n: '성 · 한영 표기', k: 'text', v: '', ph: 'Han, HAN', old: '한·영 표기 · 성' },
      { n: '성을 뺀 이름', k: 'text', v: '', ph: '진우', old: '기본 · 이름' }, { n: '이름 · 한영 표기', k: 'text', v: '', ph: 'Jinwoo, JINWOO', old: '한·영 표기 · 이름' },
      { n: '원작 캐릭터 태그', k: 'text', v: '', old: '원본' },
    ] },
    { t: '생김새', rows: [
      { n: '머리', k: 'text', v: 'black hair, short hair, bangs', old: '머리 · 스타일' },
      { n: '눈', k: 'text', v: 'amber eyes' },
      { n: '얼굴', k: 'text', v: '', ph: 'freckles, mole under eye', old: '얼굴 특징' },
      { n: '키', k: 'num', v: 162, unit: 'cm' }, { n: '나이', k: 'num', v: 24, unit: '살' },
      { n: '가슴', k: 'sel', v: '', o: [['', '안 정함'], ['f', 'flat'], ['s', 'small'], ['m', 'medium'], ['l', 'large'], ['h', 'huge']] },
      { n: '', k: 'btn', o: [['그림에서 읽기'], ['말로 고치기'], ['모델에게 맡기기', 'pri']], old: '오토태그 · 명령수정 · LLM한테 시키기' },
    ], adv: [
      { n: '상체', k: 'text', v: '', ph: 'wings, arm tattoo', old: '상체 몸' }, { n: '하체', k: 'text', v: '', ph: 'thick thighs, tail', old: '하체 몸' },
      { n: '손', k: 'text', v: '', ph: 'black gloves, red nails' }, { n: '발', k: 'text', v: '', ph: 'boots, socks', old: '신발' },
      { n: '벗었을 때만 · 상체', k: 'text', v: '' }, { n: '벗었을 때만 · 하체', k: 'text', v: '' },
      { n: '성기', k: 'sel', v: '', o: [['', '없음'], ['s', 'small penis'], ['p', 'penis'], ['h', 'huge penis']], old: '자지' },
      { n: '외형 태그 전부', k: 'area', v: '', old: '외형 태그 (옷·무기 제외)' },
    ] },
  ] },
  { name: '옷', sections: [
    { t: '옷 고르기', rows: [
      { n: '지금 옷', k: 'sel', v: 'd', o: [['d', '기본'], ['1', '1 · 교복'], ['2', '2 · 수영복']], old: '코스튬' },
      { n: '언제 입을까', k: 'text', v: '', ph: '수영장', old: '언제 쓸지' },
      { n: '', k: 'btn', o: [['옷 추가'], ['지금 외형을 기본으로'], ['이 옷 삭제', 'bad']] },
    ] },
    { t: '입는 것', rows: [
      { n: '윗옷', k: 'text', v: 'school uniform', old: '상의' }, { n: '윗옷 그대로 두기', k: 'sw', v: true, old: '상의고정' },
      { n: '아래옷', k: 'text', v: 'pleated skirt', old: '하의' }, { n: '아래옷 그대로 두기', k: 'sw', v: false, old: '하의고정' },
      { n: '소품 · 무기', k: 'text', v: '', old: '무기·기타' }, { n: '소품 그대로 두기', k: 'sw', v: false, old: '무기·기타고정' },
    ] },
  ] },
  { name: '목소리', sections: [
    { t: '목소리', rows: [
      { n: '목소리', k: 'nav', note: '차분한 소녀 03', open: 'voices', old: '음성 프리셋 · 음성 목록에서 선택' },
      { n: '', k: 'btn', o: [['▶ 듣기'], ['어울리는 목소리 추천', 'pri']], old: 'JEV한테 시키기 · LLM한테 시키기 · 임베딩으로 고르기' },
      { n: '분위기', k: 'text', v: 'calm, soft', old: '분위기 태그' },
      { id: 'voiceGender', n: '목소리 성별', k: 'seg', v: 'unknown', o: [['unknown', '자동'], ['male', '남'], ['female', '여']] },
      { n: '옷마다 다른 목소리', k: 'sw', v: false, old: '코스튬에 따라 음성 변경' },
    ] },
    { t: '이 캐릭터만', rows: [
      { n: '크기', k: 'sel', v: '0', o: [['0', '전체 설정대로'], ['-6', '작게'], ['6', '크게']], old: '개별 음량 보정 (dB)' },
      { n: '빠르기', k: 'sel', v: '0', o: [['0', '전체 설정대로'], ['0.8', '0.8×'], ['1.2', '1.2×']], old: '개별 속도' },
      { n: '번역', k: 'sel', v: '0', o: [['0', '전체 설정대로'], ['n', '안 함'], ['ja', '일본어'], ['en', '영어'], ['ko', '한국어']], old: '번역 언어' },
      { n: '억양', k: 'text', v: '', ph: 'soft, whisper', old: '이 캐릭터 기본 억양' },
    ], adv: [
      { n: '목소리 바꾸기', k: 'seg', v: 'auto', o: [['auto', '알아서'], ['fix', '지금 것 고정']], old: '음성 배정 방식' },
      { n: '목소리 모델', k: 'sel', v: '0', o: [['0', '전체 설정대로'], ['s2', 's2.1-pro'], ['s1', 's1'], ['d3', 'drama-3']], old: '이 캐릭터 오디오 모델' },
      { n: 'Fish 주소', k: 'text', v: '', old: 'Fish TTS ID 또는 링크' },
    ] },
  ] },
  { name: '표정', sections: [
    { t: '표정 그림', rows: [
      { n: '어느 옷', k: 'seg', v: 'd', o: [['d', '기본'], ['1', '교복'], ['n', 'nude']], old: '감정 에셋 › 코스튬 줄' },
      { n: '', k: 'btn', o: [['대사에 나온 감정 에셋 만들기', 'pri'], ['기본 표정 전부'], ['다시 만들기']], old: '본 감정 모두 만들기 · 기본 표정 전부 만들기 · 만든 것 다시 만들기' },
      { n: '', k: 'btn', fill: true, o: [['자동'], ['흰색'], ['검은색'], ['원본']], old: '배경 지우기 · 감정 에셋 › 편집 › 누끼 (한 장씩)' },
    ] },
  ], lib: { bare: true, sheet: 'faceEdit', items: ['기본', '기쁨', '웃음', '슬픔', '울음', '화남', '놀람', '부끄러움'].map((name, at) => face(name, at < 5 ? '있음' : '없음')) } },
  { name: '참고 그림', sections: [
    { t: '닮게 그릴 그림', rows: [
      { n: '예시 그림', k: 'img', old: '예제샷 · 이미지 파일로 등록' },
      { n: '', k: 'btn', o: [['새로 그리기', 'pri'], ['예시 그림을 Vibe로']], old: '참고컷 생성 · 예제샷 vibe레퍼로' },
      { n: 'Vibe 그림', k: 'img', old: 'Vibe Transfer 이미지' },
    ] },
  ] },
] };

SHEETS.faceEdit = { sub: '바로 저장', sections: [
  { t: '그림', rows: [
    { n: '그림', k: 'img' },
    { n: '가져오기', k: 'btn', o: [['봇 그림에서'], ['내 파일에서'], ['새로 그리기', 'pri']], old: '에셋에서 · 내 파일에서 · 만들기' },
    { n: '배경 지우기', k: 'seg', v: 'a', o: [['a', '자동'], ['w', '흰색'], ['k', '검은색'], ['0', '그대로']], old: '누끼' },
    { n: '지우는 정도', k: 'pct', v: 30, old: '허용 범위' },
  ] },
] };

SHEETS.nai = { title: () => 'NovelAI', sub: '바로 저장', foot: [['연결 확인', 'pri']], sections: [
  { t: '키', rows: [
    { n: 'V5 키', k: 'key', v: 2, old: 'NAI5 API 키' }, { n: 'V4 키', k: 'key', v: 0, old: 'NAI4 API 키' },
  ] },
  { t: '모델', rows: [
    { n: 'V5', k: 'sel', v: 'f', o: [['f', 'nai-diffusion-5-full'], ['c', 'nai-diffusion-5-curated']], old: 'NAI5 모델' },
    { n: 'V5 품질', k: 'seg', v: 'h', o: [['h', '높게'], ['m', '빠르게']], old: 'Effort' },
    { n: 'V4', k: 'sel', v: 'f', o: [['f', 'nai-diffusion-4-5-full'], ['c', 'nai-diffusion-4-5-curated']], old: 'NAI4 모델' },
    { n: '크기', k: 'sel', v: 'p', o: [['p', '세로 832×1216'], ['l', '가로 1216×832'], ['s', '정사각 1024×1024']], old: 'Width · Height' },
  ], adv: dup(MODEL_ROWS).concat([
    { n: 'Variety+', k: 'sw', v: false }, { n: '품질 태그 붙이기', k: 'sw', v: true, old: 'Quality Tags' }, { n: 'SDXL식 강조', k: 'sw', v: false },
    { n: '이름', k: 'text', v: 'Novel AI', old: '공급자 이름' }, { n: '주소', k: 'text', v: 'https://image.novelai.net' },
  ]) },
] };
SHEETS.comfy = { title: () => 'ComfyUI', sub: '바로 저장', foot: [['연결 확인', 'pri'], ['사용법']], sections: [
  { t: '연결', rows: [
    { n: '주소', k: 'text', v: '', ph: 'http://127.0.0.1:8188' },
    { n: '워크플로', k: 'btn', wide: true, headActs: [['도움말']], o: [['파일에서 불러오기'], ['Omni용으로 바꾸기', 'pri']], old: 'JSON 파일 불러오기 · Omni용으로 변환 · 사용법' },
    { n: '워크플로 내용', k: 'area', v: '' },
  ] },
] };
SHEETS.voiceCache = { title: () => '목소리 관리' };
SHEETS.nightmareTips = { small: true, title: () => 'Nightmare 추천 설정' };
SHEETS.nightmare = { name: '연결 › Nightmare', title: () => 'Nightmare', sub: '바로 저장', foot: [['연결 확인 · 목록 불러오기', 'pri']], sections: [
  { t: '연결', rows: [
    { n: '주소', k: 'text', v: 'http://127.0.0.1:8820', ph: 'http://127.0.0.1:8820', say: 'Nightmare 설정 › 고급에서 API를 켜세요. 같은 기기면 기본 주소를, 다른 기기면 앱에 표시된 주소를 써요. 주소를 바꾸면 토큰을 다시 넣어야 해요.' },
    { n: 'API 토큰', k: 'key', v: 0, say: 'Nightmare 앱에 표시된 토큰을 넣어요. 옴니 참고 그림을 쓰면 선택한 서버로 사진도 보내요.' },
  ] },
  { t: '그림', rows: [
    { id: 'nmFlow', n: '플로우', k: 'sel', v: 'auto', o: [['auto','알아서'],['current','현재 캔버스'],['txt2img','기본 txt2img'],['swap_t2i','Swap txt2img'],['custom','직접 입력']], say: '알아서는 모델에 맞춰 참고 그림을 연결해요. 앱에서 쓰던 LoRA와 후처리를 유지하려면 현재 캔버스나 저장한 플로우를 고르세요. 기본 txt2img는 태그만 써요. 직접 입력에서는 Nightmare 앱에서 내보낸 파일을 열어요.', on:['custom'], kids: [
      { n: '플로우 파일', k: 'btn', wide: true, headActs: [['도움말']], o: [['파일에서 불러오기'], ['Omni용으로 바꾸기', 'pri']], say: '그림 태그와 시드가 들어갈 자리를 표시해요. 그릴 칸이 여러 개면 Risu 보조 모델에 연결 구조만 보내요. 호출 비용이 들 수 있어요. 변환 후 되돌릴 수 있어요.' },
      { n: '플로우 내용', k: 'area', v: '', ph: 'Nightmare 플로우 JSON' },
    ] },
    { id: 'nmOutput', n: '가져올 그림', k: 'sel', v: '', o: [['', '알아서']], when: ['nmHasOutputs',['1']], say: '한 그림을 보정했다면 완성본을 가져와요. 서로 다른 그림이 있으면 출력 이름을 고르세요. 앱에서 바꾼 목록은 연결 확인으로 갱신해요.' },
    { n: '모델', k: 'sel', v: '', o: [['', '앱 기본값']], say: '앱에 설치한 모델을 골라요. 여러 단계의 모델은 플로우 설정 그대로 두고 앱에서 바꿔 주세요.' },
    { n: '샘플러', k: 'sel', v: '', o: [['', '앱 기본값']], say: '모델에서 지원하지 않으면 앱 기본값을 써요.' },
    { n: '옴니 참고 그림', k: 'sw', v: true, note: '모델 연결 전', say: '닮게 그리기에서 고른 인물 사진을 먼저 써요. 인물 사진이 없으면 지원 모델에서 Vibe 그림을 써요. Anima는 인물 최대 2장이나 그림체 1장, MOSS는 인물 1장, IP-Adapter는 인물이나 그림체 1장을 참고해요. 직접 고른 플로우는 참고 칸에 사진을 연결해 두세요. 끄면 앱의 사진을 유지해요. MOSS는 인물 좌표를, 다른 모델은 위치를 설명하는 태그를 받아요.' },
    { n: '해상도 자동 조절', k: 'sw', v: true, say: '옴니의 그림 비율을 모델이 그릴 수 있는 크기에 맞춰요. 끄면 앱이나 플로우의 크기를 써요.' },
    { n: '강조 태그 변환', k: 'sw', v: true, say: '2::꽃::을 (꽃:2)로 바꿔요. 끄면 꽃만 보내요. 음수 강조는 부정 태그로 옮겨요. 스타일 프리셋 원본은 그대로예요.' },
    { n: '생성값 직접 지정', k: 'sw', v: false, say: '끄면 앱이나 플로우에 정한 스텝과 가이던스를 써요.', kids: [
      { n: '스텝', k: 'num', v: 20, min: 1, max: 150, step: 1 },
      { n: '가이던스', k: 'num', v: 6, min: 0, max: 30, step: 0.1 },
    ] },
  ] },
] };
SHEETS.llm = { sub: '바로 저장', foot: [['연결 확인', 'pri']], sections: [
  { t: '모델', rows: [
    { n: '어느 모델', k: 'seg', v: 'aux', o: [['main', 'Risu 메인'], ['aux', 'Risu 보조'], ['own', '직접 연결']], old: '소스', on: ['own'], kids: [
      { n: '서비스', k: 'sel', v: 'or', o: [['or', 'OpenRouter'], ['oa', 'OpenAI'], ['ge', 'Gemini'], ['an', 'Anthropic'], ['vx', 'Vertex']], old: 'Provider' },
      { n: '모델 이름', k: 'text', v: 'openai/gpt-oss-20b' }, { n: '주소', k: 'text', v: '', old: 'Endpoint' }, { n: '키', k: 'key', v: 1, old: 'API key' } ] },
  ], adv: [
    { n: '온도', k: 'num', v: 0.7, step: 0.1, max: 2, old: 'Temperature' }, { n: '가장 길게', k: 'num', v: 4096, step: 512, max: 32768, unit: '토큰', old: 'Max tokens' },
    { n: '생각', k: 'sel', v: 'd', o: [['d', '기본'], ['n', '안 함'], ['l', '조금'], ['h', '많이']], old: 'Reasoning' },
    { n: '서비스 계정 JSON', k: 'area', v: '', old: 'Service Account JSON · SA 지우기' }, { n: 'Vertex 지역', k: 'text', v: '' }, { n: 'Anthropic 버전', k: 'text', v: '' },
  ] },
] };
/* every sound engine gets the same four rows; what only one engine has goes under 고급 */
SHEETS.tts = { title: () => '목소리 연결', sub: '바로 저장', foot: [['연결 확인', 'pri']], sections: [
  { t: '연결', rows: [
    { n: '키', k: 'key', v: 0, old: 'Fish API Key · Gemini API Key · ElevenLabs API Key · Irodori API Key' },
    { n: '모델', k: 'sel', v: 's2', o: [['s2', 's2.1-pro'], ['s2f', 's2.1-pro-free'], ['s1', 's1'], ['d3', 'drama-3'], ['x', '직접 적기']], old: '음성 생성 모델 · 모델 · 모델 이름' },
    { n: '기본 목소리', k: 'nav', note: '나레이션', open: 'voices', old: '기본 목소리 · 나레이션 지정 · 기본 목소리로' },
  ], adv: [
    { n: '거쳐 가는 곳', k: 'seg', v: 'd', o: [['d', '직접'], ['or', 'OpenRouter']], old: '연결 경로', note: 'Fish' },
    { n: '주소', k: 'text', v: '', old: 'Fish API URL · 서버 주소' },
    { n: '파일 형식', k: 'seg', v: 'mp3', o: [['mp3', 'mp3'], ['wav', 'wav']], old: '출력 형식', note: 'Irodori' },
    { n: '성격을 말투에 담기', k: 'sw', v: true, old: '캐릭터 특징을 말투에 반영', note: 'Gemini' },
    { n: '새 인물 목소리', k: 'sel', v: 'm', o: [['m', '특징에 맞춰 만들기'], ['g', '목록에서 바로'], ['p', '고르는 모델로']], old: '새 화자의 목소리 (두 곳에 있던 것)', note: 'Gemini' },
  ] },
] };
SHEETS.conn = { sub: '바로 저장', foot: [['연결 확인', 'pri']], sections: [
  { t: '연결', rows: [
    { n: '서비스', k: 'sel', v: 'or', o: [['or', 'OpenRouter'], ['oa', 'OpenAI'], ['x', '직접 적기']] },
    { n: '모델 이름', k: 'text', v: '' }, { n: '키', k: 'key', v: 0 },
    { n: '목소리와 같은 키 쓰기', k: 'sw', v: true, old: 'ElevenLabs API Key가 두 칸' },
  ], adv: [{ n: '주소', k: 'text', v: '' }, { n: '맞춰 보기', k: 'text', v: '', ph: '쾅', old: '맞춰 보기 · 효과음 단어' }] },
] };
SHEETS.prompt = { sub: '바로 저장', foot: [['기본값으로', 'bad']], sections: [
  { t: '내용', rows: [
    { n: '묶음', k: 'sel', v: 'a', o: [['a', '기본'], ['b', '내 묶음 1']], old: '작가의 노트 프리셋' },
    { n: '글', k: 'area', v: '' },
  ] },
] };
SHEETS.faceDraw = { title: () => '감정 에셋 생성 설정', sub: '바로 저장', foot: [['기본값으로', 'bad']], sections: [
  { t: '그리기', rows: [
    { n: '모델', k: 'seg', v: '5', o: [['5', 'V5'], ['4', 'V4.5']] },
    { n: '배경', k: 'seg', v: 't', o: [['t', '투명'], ['w', '흰색']], old: '투명 배경 (V5)' },
    { n: '크기', k: 'sel', v: 'p', o: [['p', '세로 832×1216'], ['s', '정사각 1024×1024']], old: '가로 / 세로' },
  ], adv: [
    { n: '품질', k: 'sel', v: '0', o: [['0', '그림 설정대로'], ['h', '높게'], ['m', '빠르게']], old: 'Effort (V5)' },
    { n: '앞에 붙일 태그', k: 'area', v: '', old: '선행 프롬프트' }, { n: '자세', k: 'text', v: '', old: '자세 태그' },
    { n: '뒤에 붙일 태그', k: 'area', v: '', old: '후행 프롬프트' }, { n: '빼는 태그', k: 'area', v: '', old: '이 태그가 들어가면 빼기' },
  ] },
] };
SHEETS.faceWords = { title: () => '표정 낱말', sub: '바로 저장', sections: [
  { t: '표정마다 쓸 태그', rows: ['기본', '기쁨', '웃음', '슬픔', '울음', '화남', '놀람', '부끄러움'].map(name => ({ n: name, k: 'text', v: '' })),
    adv: [{ n: '낱말 더하기', k: 'area', v: '', ph: 'pouting=sad', old: '단어 더하기' }] },
] };

/* every list is the same library: search, add, tiles. Fish, Irodori, Gemini and ElevenLabs voices no longer differ. */
const tone = [['#4b3a94', '#1b2340'], ['#27506b', '#182038'], ['#6b3a62', '#231a38'], ['#2f5a4a', '#16202c'], ['#5a4a2f', '#201c18'], ['#3d4250', '#15171d']];
const sample = (names, sub) => names.map((name, at) => [name, sub[at % sub.length], '', ...tone[at % tone.length]]);
SHEETS.voices = { title: () => '목소리 목록', lib: { find: '이름 · 느낌', add: '새 목소리', sheet: 'voice', menuKey: '목소리', scope: ['전체', '여', '남'],
  items: sample(['차분한 소녀 03', '밝은 소년', '낮은 남성', '나레이션', '속삭임', '📁 일본어'], ['여 · calm', '남 · bright', '남 · deep', '역할', '여 · whisper', '12개']) } };
SHEETS.voice = { sub: '바로 저장', foot: [['▶ 듣기', 'pri'], ['삭제', 'bad']], sections: [
  { t: '목소리', rows: [
    { n: '이름', k: 'text', v: '' }, { n: '성별', k: 'seg', v: 'g', o: [['g', '여'], ['b', '남'], ['', '미정']] },
    { n: '느낌', k: 'text', v: '', ph: 'calm, soft', old: '특징 태그' },
    { n: '가져올 곳', k: 'text', v: '', ph: '주소나 ID', old: 'Fish TTS ID 또는 링크 · 서버의 목소리 ID · voice ID' },
    { n: '', k: 'btn', o: [['정보 채우기'], ['설명으로 만들기', 'pri']], old: 'Fish 정보 불러오기 · 설명글로 목소리 만들기 · 태그로 목소리 만들기' },
  ], adv: [{ n: '쓰는 말', k: 'text', v: 'ko, ja', old: '예측 언어' }] },
] };
SHEETS.bgm = { title: () => '음악 목록', lib: { find: '이름 · 느낌', add: '새 음악', sheet: 'clip', menuKey: '음악', scope: ['전체', '파일', '유튜브'],
  items: sample(['비 오는 밤', '전투', '일상', '긴장', '슬픔', '📁 판타지'], ['파일 · 3 MB', '유튜브', '주소', '파일', '주소', '8곡']) } };
SHEETS.sfx = { title: () => '효과음 목록', lib: { find: '이름 · 느낌', add: '새 효과음', sheet: 'clip', menuKey: '효과음', scope: ['전체', '파일', '주소'],
  items: sample(['폭발', '문 닫힘', '발소리', '유리 깨짐', '빗소리', '📁 실내'], ['쾅 · 펑', '쿵 · 탁', '저벅', '쨍그랑', '쏴아', '22개']) } };
SHEETS.clip = { sub: '바로 저장', foot: [['▶ 듣기', 'pri'], ['삭제', 'bad']], sections: [
  { t: '소리', rows: [
    { n: '이름', k: 'text', v: '' }, { n: '느낌', k: 'text', v: '', old: '태그' }, { n: '어울리는 상황', k: 'text', v: '', old: '상황' },
    { n: '가져올 곳', k: 'seg', v: 'u', o: [['u', '주소'], ['f', '내 파일'], ['m', '만들기']], old: '등록 방식' },
    { n: '이 낱말이 나오면', k: 'text', v: '', ph: '쾅, 펑', old: '용어집 단어' },
  ] },
] };
SHEETS.words = { title: () => '낱말 → 효과음', lib: { find: '낱말 · 효과음', add: '새 묶음', sheet: 'clip', menuKey: '낱말', scope: ['정해 둔 것', '아직 없는 것'],
  items: sample(['쾅 · 펑', '똑똑', '저벅저벅', '쨍그랑'], ['→ 폭발', '→ 노크', '→ 발소리', '→ 유리 깨짐']) } };
SHEETS.bgs = { title: () => '배경 목록', lib: { find: '장소', add: '새 배경', sheet: '', menuKey: '배경', scope: ['이 봇', '공용'],
  items: sample(['교실', '옥상', '카페', '내 방', '거리 · 밤', '바다'], ['이 봇', '이 봇', '공용', '공용', '공용', '공용']) } };
/* the ⋯ of every library says the same things in the same order */
const menuOf = extra => ({ title: arg => `${arg} 더 보기`, sections: [{ t: '목록', rows: [
  ...extra.map(([n, old]) => ({ n, k: 'nav', open: '', old })),
  { n: '내보내기 · 불러오기', k: 'nav', note: '백업으로', go: 'backup' },
] }] });
SHEETS['menu:스타일'] = menuOf([['그림 파일에서 스타일 읽기', '이미지 프리셋 로드'], ['봇 · 모듈에서 가져오기', '에셋에서 · 모듈에서']]);
SHEETS['menu:캐릭터'] = menuOf([['모델에게 만들게 하기', 'LLM한테 시키기'], ['다른 봇에서 가져오기', '다른 봇 ▾'], ['로어북 관리 및 가져오기', '로어북 · 페르소나에서 가져오기 · 캐릭터 로어북 · 자동채우기'], ['페르소나에서 가져오기', '로어북 · 페르소나에서 가져오기'], ['단브루에서 원작 캐릭터 가져오기', '원작 태그 · 외형 · 의상']]);
SHEETS['menu:갤러리'] = menuOf([['고른 그림 ZIP으로', '선택ZIP'], ['갤러리 ZIP 불러오기', '현재 봇에 복사'], ['크게 보기', '보통 / 크게']]);
SHEETS['menu:목소리'] = menuOf([['모델에게 정리 맡기기', 'LLM에게 시키기'], ['서버 · 계정에서 불러오기', '서버 목소리 가져오기 · 목록 불러오기'], ['빈 정보 채우기', '빈 정보 채우기']]);
SHEETS['menu:음악'] = menuOf([['모델에게 정리 맡기기', 'LLM에게 시키기'], ['예제 불러오기', '예제 불러오기'], ['미리 받아 두기', '미리 받기']]);
SHEETS['menu:효과음'] = menuOf([['모델에게 정리 맡기기', 'LLM에게 시키기'], ['예제 불러오기', '예제 불러오기'], ['묶음으로 만들기', 'ElevenLabs 묶음 만들기']]);
SHEETS['menu:낱말'] = menuOf([['모델에게 정리 맡기기', 'LLM에게 시키기'], ['아직 없는 것 자동으로', '⚡ 자동 등록']]);
SHEETS['menu:배경'] = menuOf([['샘플 장소로 그리기', '샘플 장소']]);

/* the chat screen uses the same rows and the same sheet */
SHEETS.acts = { title: () => '더 보기', sections: [{ t: '이 답장', rows: [
  { n: '그림 전부', k: 'btn', o: [['리롤']], old: '🔃 전체 이미지 리롤' },
  { n: '한 답장에', k: 'range', v: [1, 3], unit: '장', old: '🔢 생성 장수' },
  { n: '스타일', k: 'nav', note: '프리셋 1', go: 'styles', old: '📚 프리셋' },
  { n: '이 채팅 메모', k: 'nav', open: 'note', old: '✒️ 작가 노트 · 세션 작가의 노트' },
  { n: '캐릭터', k: 'nav', note: '3명', go: 'chars', old: '👨‍👩‍👧‍👦 캐릭터' },
] }] };
SHEETS.note = { title: () => '이 채팅 메모', sub: '바로 저장', tabs: ['이 채팅', '이 캐릭터'].map(name => ({ name, sections: [{ t: '그릴 때 덧붙일 것', rows: [
  { n: '스타일', k: 'sel', v: 'f', o: [['f', '전체 설정대로'], ['1', '프리셋 1'], ['2', '프리셋 2']], old: '세션 이미지 프리셋' },
  { n: '앞에 붙일 말', k: 'area', v: '', old: '작노 선행' }, { n: '뒤에 붙일 말', k: 'area', v: '', old: '작노 후행' },
  { n: '지금 장소', k: 'text', v: '', old: '장소' },
  { n: '옷 상태', k: 'sel', v: 'c', o: [['c', '입음'], ['h', '반쯤'], ['n', '벗음']], old: '옷 상태' },
] }] })) };
SHEETS.winSound = { sections: [{ t: '크기', rows: [
  { n: '목소리', k: 'pct', v: 80 }, { n: '나레이션', k: 'pct', v: 80 }, { n: '음악', k: 'pct', v: 40 }, { n: '효과음', k: 'pct', v: 70 },
  { n: '빠르기', k: 'seg', v: '1', o: [['0.8', '0.8×'], ['1', '1×'], ['1.2', '1.2×'], ['1.5', '1.5×']] },
] }] };
SHEETS.winCast = { lib: { bare: true, sheet: 'char', items: [['린', '교복 · 목소리 있음', '', '#7a3a5c', '#231a38'], ['유저', '사복', '', '#2f5a6b', '#16202c'], ['한진우', '눌러서 만들기', '!외형 없음', '#3d4250', '#15171d']] } };

/* names the search shows for rows that live inside a sheet */
for (const [key, name] of Object.entries({ style: '스타일 편집', char: '캐릭터 편집', faceEdit: '표정 편집', nai: '연결 › NovelAI', comfy: '연결 › ComfyUI', llm: '연결 › 글 모델', tts: '연결 › 목소리', conn: '연결', prompt: '프롬프트', faceDraw: '감정 에셋 생성 설정', voice: '목소리 편집', clip: '소리 편집', acts: '채팅 › 더 보기', note: '이 채팅 메모' })) SHEETS[key].name = name;

const HOME = [];
// Match ui2/home.status when the tutorial runs without a connected host.
const STATUS = [['', '그림 · NovelAI', 'link']];
HOME.push(
  { t: '만들기', tiles: [['draw', '답장마다 1~3장 · 만화 30%'], ['sound', '목소리 · 음악 · 효과음'], ['viewer', '표정 · 배경 · 대사 창']] },
  { t: '내 것', tiles: [['chars', '3명'], ['styles', '프리셋 1'], ['gallery', '128장']] },
  { t: '기본', tiles: [['link', '모델 · 키'], ['screen', '그림 · 버튼 · 알림'], ['backup', '내보내기 · 불러오기']] },
);

;

/* ---------------------------------------------------------------- second half of the data */
Object.assign(IC, {
  voices: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z M6 11a6 6 0 0 0 12 0 M12 17v4',
  bgm: 'M9 18V6l10-2v12 M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z M19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  sfx: 'M12 3l1.8 5.2L19 6l-2.2 5.2L22 13l-5.2 1.8L19 20l-5.2-2.2L12 23l-1.8-5.2L5 20l2.2-5.2L2 13l5.2-1.8L5 6l5.2 2.2z',
  bgs: 'M3 19l6-9 4 6 3-4 5 7z M16 7h.01',
  star: 'M12 4l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8z',
});

/* Lists are places of their own: on the home screen, and at the top of the area that uses them.
   They used to be the third tab of a page under another page. */
const dropRows = (rows, names) => rows.filter(row => !names.includes(row.n)).map(row => row.kids ? { ...row, kids: dropRows(row.kids, names) } : row);
for (const id of ['sound', 'viewer']) for (const sec of AREAS[id].sections) sec.rows = dropRows(sec.rows, ['목소리 목록', '음악 목록', '효과음 목록', '낱말 → 효과음', '배경 목록']);
AREAS.voices = { name: '목소리', old: 'TTS 설정 › 음성 목록 탭 · Irodori / Gemini / ElevenLabs 목소리 탭', lib: SHEETS.voices.lib, sections: [] };
AREAS.bgm = { name: '음악', old: 'BGM·효과음 › BGM 목록 탭', lib: SHEETS.bgm.lib, sections: [] };
AREAS.sfx = { name: '효과음', old: 'BGM·효과음 › 효과음 목록 탭', lib: SHEETS.sfx.lib, sections: [
  { t: '낱말로 고르기', rows: [{ n: '낱말 → 효과음', k: 'nav', note: '쾅, 똑똑 …', open: 'words', old: '효과음 용어집 탭' }] },
] };
AREAS.bgs = { name: '배경', old: '뷰어 및 감정 에셋 › 배경 탭', lib: SHEETS.bgs.lib, sections: [] };
AREAS.draw.links = ['styles', 'chars', 'gallery'];
AREAS.sound.links = ['voices', 'bgm', 'sfx'];
AREAS.viewer.links = ['chars', 'bgs'];
AREAS.screen.sections[2].rows[0].kids[0].id = 'foldMode';

HOME.length = 0;
HOME.push(
  { t: '만들기', tiles: [['draw', '답장마다 1~3장'], ['sound', '목소리 · 음악'], ['viewer', '표정 · 배경']] },
  { t: '내 것', tiles: [['chars', '3명'], ['styles', '7개'], ['gallery', '128장'], ['voices', '42개'], ['bgm', '18곡'], ['sfx', '96개']] },
  { t: '기본', tiles: [['link', '모델 · 키'], ['screen', '버튼 · 알림'], ['backup', '내보내기']] },
);

/* the chat window's own rows */
delete SHEETS.winSound;
SHEETS.winVoice = { sections: [{ t: '목소리', rows: [
  { n: '목소리 크기', k: 'pct', v: 80 }, { n: '나레이션 크기', k: 'pct', v: 80 },
  { n: '빠르기', k: 'seg', v: '1', o: [['0.8', '0.8×'], ['1', '1×'], ['1.2', '1.2×'], ['1.5', '1.5×']] },
] }] };
SHEETS.winMusic = { sections: [{ t: '음악 · 효과음', rows: [
  { n: '음악 크기', k: 'pct', v: 40 }, { n: '목소리가 나올 때', k: 'pct', v: 20 },
  { n: '효과음', k: 'sw', v: true, kids: [{ n: '효과음 크기', k: 'pct', v: 70 }, { n: '소리 낱말 보여 주기', k: 'sw', v: true, old: '글자 표시' }] },
] }] };

/* 샷 태그 수정 → 샷 태그 수정: the same sheet, the picture on top, and one "how to draw" block instead of one per character */
const shotTop = () => `<div class="big" style="margin:0 16px 10px;height:210px"><span class="chip plain cnt">2 / 5</span>`
  + `<button class="btn sm" data-act="린 자리 옮기기" style="position:absolute;left:22%;top:38%">린</button><button class="btn sm" data-act="유저 자리 옮기기" style="position:absolute;left:58%;top:44%">유저</button>`
  + `<div class="over"><button class="btn" data-act="자리 보기">자리</button><button class="btn" data-act="화면에 맞추기">맞춤</button><button class="btn" data-act="크게 키우기">키우기</button></div></div>`;
SHEETS.shot = { title: () => '샷 태그 수정', sub: '그림 #2', top: shotTop, foot: [['리롤', 'pri'], ['이 그림으로 저장']], tabs: [
  { name: '장면', sections: [
    { t: '장면', rows: [
      { n: '스타일', k: 'sel', v: '1', o: [['1', '프리셋 1'], ['2', '프리셋 2'], ['x', '직접 적기']], old: '선행 프리셋' },
      { n: '장면 태그', k: 'area', v: 'classroom, window, evening, looking at viewer', old: 'main 후행' },
      { n: '뺄 태그', k: 'area', v: '', old: '네거티브' },
    ], adv: [
      { n: '사람 수 태그', k: 'sel', v: 'a', o: [['a', '알아서'], ['n', '안 넣기']], old: '인원수 자동넣기 · 인원 태그' },
      { n: '사람 수 태그 세기', k: 'num', v: 1, step: 0.1, max: 5, old: '강조' },
      { n: '혼자면 solo', k: 'sw', v: true, old: '1명이면 solo' },
      { n: '스타일 태그 직접', k: 'area', v: '', old: '선행 프리셋 › 직접' },
    ] },
  ] },
  { name: '인물', sections: [
    { t: '누구', rows: [
      { n: '칸', k: 'seg', v: '1', o: [['1', '린'], ['2', '유저'], ['+', '＋']], old: 'C1 … C6 탭 · + 캐릭터 칸 추가' },
      { n: '캐릭터', k: 'sel', v: 'r', o: [['r', '린'], ['u', '유저'], ['h', '한진우']], old: '캐릭터 고르기 · 캐릭터 이름' },
    ] },
    { t: '이 그림에서', rows: [
      { n: '외형', k: 'area', v: 'black hair, short hair, amber eyes', old: 'appearance' },
      { n: '하는 일', k: 'area', v: 'sitting, leaning on desk, smile', old: 'C{n} 후행' },
      { n: '옷', k: 'sel', v: '1', o: [['d', '기본'], ['1', '교복'], ['2', '수영복']], old: '코스튬 이름' },
      { n: '옷 상태', k: 'seg', v: 'c', o: [['c', '입음'], ['h', '반쯤'], ['n', '벗음']], old: '옷 상태' },
      { n: '자리', k: 'btn', o: [['그림에서 끌기'], ['모델에게 맡기기']], old: '좌표 x / y · AI 좌표' },
    ], adv: [
      { n: '외형 세기', k: 'num', v: 1, step: 0.1, max: 5, old: 'weight · 약화' },
      { n: '뺄 태그', k: 'area', v: '', old: 'UC' },
      { n: '윗옷', k: 'text', v: 'school uniform', old: '상의' }, { n: '아래옷', k: 'text', v: 'pleated skirt', old: '하의' },
      { n: '외형 그대로 두기', k: 'sw', v: false, old: '룩 고정' },
      { n: '', k: 'btn', o: [['캐릭터에 저장'], ['이 칸 빼기', 'bad']], old: '저장 · 삭제 (탭 줄의 삭제)' },
    ] },
  ] },
  { name: '그리는 법', sections: [
    { t: '그리는 법', rows: [
      { n: '모델', k: 'seg', v: 'k', o: [['k', '이 그림대로'], ['5', 'V5'], ['4', 'V4.5']], old: 'V4.5 / V5 / 이미지 값' },
      { n: '모양', k: 'seg', v: 'p', o: [['p', '세로'], ['l', '가로'], ['s', '정사각']], old: '가로 / 세로 / 정사각' },
      { n: '크기', k: 'sel', v: 'n', o: [['s', '작게'], ['n', '보통'], ['l', '크게'], ['w', '배경화면'], ['x', '직접']], old: '해상도' },
      { n: '같은 시드로', k: 'sw', v: false, old: '고정 · 시드', kids: [{ n: '시드', k: 'text', v: '2948571203' }] },
      { n: '계속 그리기', k: 'sw', v: false, old: '연속생성' },
    ], adv: [
      { n: '품질', k: 'seg', v: 'h', o: [['h', '높게'], ['m', '빠르게']], old: 'Effort' },
      { n: 'Steps', k: 'num', v: 28, max: 50 }, { n: '가이던스', k: 'num', v: 5, step: 0.5, max: 10, old: 'cfg' }, { n: '리스케일', k: 'num', v: 0, step: 0.1, max: 1, old: 'rescale' },
      { n: '샘플러', k: 'sel', v: 'a', o: [['a', 'Euler Ancestral'], ['e', 'Euler']] }, { n: '스케줄', k: 'sel', v: 'k', o: [['k', 'karras'], ['n', 'native']] },
      { n: '할당량', note: '9,820', k: 'btn', o: [['새로 읽기']], old: '탭해서 할당량 새로고침' },
    ] },
  ] },
  { name: '말로', sections: [
    { t: '말로 고치기', rows: [
      { n: '시킬 말', k: 'area', v: '', ph: '웃는 얼굴로, 창밖을 보게', old: '명령어' },
      { n: '', k: 'btn', o: [['모델에게 시키기', 'pri'], ['바뀔 태그 미리 보기']], old: 'LLM 호출 · 조립 미리보기' },
    ], adv: [
      { n: '자주 쓰는 말', k: 'sel', v: '', o: [['', '없음'], ['a', '표정만'], ['b', '구도만']], old: 'LLM 명령 프리셋' },
      { n: '항상 덧붙일 말', k: 'area', v: '', old: '후행 명령어' },
    ] },
  ] },
  { name: '기록', lib: { bare: true, sheet: '', items: [['원본', '처음 그림', ''], ['다시 1', 'seed 2948…', ''], ['고침 2', 'seed 5512…', ''], ['다시 3', 'seed 0931…', '']] }, sections: [
    { t: '이 그림의 기록', rows: [{ n: '', k: 'btn', o: [['전부 ZIP으로'], ['고른 것 지우기', 'bad']], old: '히스토리 zip으로 받기 · ✕' }] },
  ] },
] };
/* 명령수정: the character's "말로 고치기" is the same thing in the same sheet */
SHEETS.tell = { title: arg => `${arg} · 말로 고치기`, foot: [['모델에게 시키기', 'pri']], sections: [
  { t: '말로 고치기', rows: [
    { n: '시킬 말', k: 'area', v: '', ph: '머리를 길게, 안경 추가', old: '명령어' },
    { n: '로어북도 보여 주기', k: 'sw', v: true, old: '로어북 참조 · lb-xnai 참조' },
  ], adv: [
    { n: '자주 쓰는 말', k: 'sel', v: '', o: [['', '없음'], ['a', '옷 바꾸기']], old: '명령 프리셋' },
    { n: '항상 덧붙일 말', k: 'area', v: '', old: '후행 명령어' },
    { n: '고친 기록', k: 'area', v: '', old: '수정 로그' },
  ] },
] };
SHEETS.char.tabs[0].sections[1].rows.find(row => row.k === 'btn').o = [['그림에서 읽기'], ['말로 고치기', '', 'tell'], ['모델에게 맡기기', 'pri']];
Object.assign(SHEETS.shot, { name: '샷 태그 수정' });
Object.assign(SHEETS.tell, { name: '말로 고치기' });

/* what the comparison with the 1.x screens showed was missing */
SHEETS.nai.sections[0].rows.push({ n: '키 모두 지우기', k: 'btn', o: [['V5 키', 'bad'], ['V4 키', 'bad']], old: '이 탭 키 모두 지우기' });
AREAS.more.sections[2].rows[1].old = '디버그 › 할당량 · NovelAI 할당량';
AREAS.sound.sections[0].rows.push({ n: '이 기기에서 소리 내기', k: 'btn', o: [['허용하기', 'pri']], old: '음성 재생 활성화 ♪', say: '브라우저가 막아 둔 소리를 풀어 줘요.' });
const winRow = AREAS.screen.sections[2].rows[0];
Object.assign(winRow, { n: 'Omni 창', old: '플로팅 뷰어' });
winRow.kids.push({ n: '대사 · 음악 탭', k: 'sw', v: true, old: 'TTS 플로팅 뷰어', say: '창에서 목소리와 음악도 다뤄요.' });
// 그림 창: the picture on its own, without the deck's rows taking its room (float-viewer-picture.js).
winRow.kids.push({ n: '그림 창', k: 'sel', v: 'off', o: [['off', '창 하나 (지금처럼)'], ['alone', '그림 창만'], ['with', 'Omni 창과 같이']],
  say: '그림 창만: 창이 그림 그 자체가 되고, 버튼은 그림을 누르거나 마우스를 올릴 때만 모서리에 떠요. 대사 · 음악 · 인물 · 설정은 ⋯ 안에. Omni 창과 같이: 그림이 Omni 창 옆에 따로 떠 있고, 「그림」 버튼이 접었다 펼쳤다 해요.' });
AREAS.chars.lib.items.push(['나레이션', '역할 · 목소리만', ''], ['혼잣말', '역할 · 목소리만', '']);
SHEETS['menu:캐릭터'].sections[0].rows.splice(1, 0, { n: '고른 캐릭터에 목소리 붙이기', k: 'nav', open: '', old: 'JEV 음성 배정' });
SHEETS.conn.sections[0].adv.push({ n: '요청 형식', note: 'JEV', k: 'sel', v: 'd', o: [['d', 'OpenRouter Decisions'], ['s', 'TypeSafe System One']], old: 'API 형식' });
AREAS.backup.sections[3].rows.find(row => row.n === '안 쓰는 기억').old = '고아 메모리 정리 · 고아 메모 정리';
SHEETS.readerMore = { name: '옴니 뷰어 › 더 보기', title: () => '옴니 뷰어 더 보기', sections: [{ t: '이 답장', rows: [
  { n: '지난 대사', k: 'nav', open: '', old: '기록' },
  { n: '다른 답장으로', k: 'nav', open: '', old: '메시지 패널' },
  { n: '이 답장의 그림', k: 'nav', open: '', old: '삽화 패널' },
  { n: '화면 요소 고치기', k: 'nav', open: '', old: '요소 · 요소 편집' },
  { n: '빈 그림 칸', k: 'btn', o: [['전부 그리기', 'pri']], old: '전체 생성' },
] }] };

/* How much of each kind of picture: the same two sliders in 그림 and in the chat's 더 보기.
   내 시점 was a switch (POV on or off); as a share, 100 is "always" and 0 is "never" (card.pov_ratio, domain/character/pov-share.ts). */
// Each has its note a tap away (작가의 노트 › 만화 노트 · 내 시점 노트), sent only when that kind is drawn (0% sends none).
const MIX = () => [
  { id: 'mixComic', n: '만화', k: 'pct', v: 30, old: '만화 생성 · 만화 생성 비율 (%)', link: { label: '노트', open: 'noteText', arg: '만화 노트', from: 'noteComic' } },
  { id: 'mixPov', n: '내 시점 (pov)', k: 'pct', v: 0, old: 'POV · 켜기/끄기뿐이었음', link: { label: '노트', open: 'noteText', arg: '내 시점 (pov) 노트', from: 'notePov' } },
  { id: 'mixPovWeight', n: 'POV 가중치', k: 'num', v: 2, min: 0.1, max: 5, step: 0.1,
    say: '내 손이나 발처럼 화면에 보이는 부분을 강조해요. 1은 강조 없이, 기본값은 2예요.',
    detail: "삽화와 만화에서 only로 시작해 pov로 끝나는 태그에만 적용해요. 예를 들어 2::only boy's hands pov::처럼 써요. 손과 발이 함께 나오면 한 묶음으로 강조해요. 단독 pov나 이미 가중치가 있는 태그는 그대로 둬요." },
];
/* 그림 비율 알아서 off: every picture is drawn at API 연결's size, so its shape is chosen right here (만화 모양 is beside
   it); the size stays, only the shape turns (binds.ts orient). */
Object.assign(AREAS.draw.sections.flatMap(sec => sec.rows).find(row => row.n === '그림 비율 알아서'), {
  on: ['false'], kids: [{ n: '그림 모양', k: 'seg', v: 'p', o: [['l', '가로'], ['p', '세로'], ['s', '정사각']] }],
});
const kinds = AREAS.draw.sections.find(sec => sec.t === '만화');
kinds.t = '그림 종류';
kinds.rows = [...MIX(), { n: '만화 모양', k: 'seg', v: 'llm', o: [['llm', '알아서'], ['w', '가로'], ['t', '세로'], ['s', '정사각']], old: '만화 비율' }];
AREAS.chars.sections[0].rows = AREAS.chars.sections[0].rows.filter(row => row.n !== '내 시점으로 그리기');
SHEETS.acts.sections[0].rows.splice(2, 0, ...MIX());

/* 작가의 노트 is used every day: a place of its own under its own name, not a row under 고급 › 프롬프트.
   The main tagger's note has presets (직접 입력 · 내 프리셋 · 예제, POV among the examples); the same picker sits in the chat. */
IC.notes = 'M4 20l4-1 11-11-3-3L5 16z M14 7l3 3 M4 20h16';
const NOTE_SETS = [['custom', '직접 입력'], ['m1', '내 프리셋 · 차분하게'], ['m2', '내 프리셋 · 액션'], ['e1', '예제 · 기본'], ['e2', '예제 · 내 시점 (POV)']];
const notePick = (number = 1) => ({ id: number === 1 ? 'noteMain' : 'noteMain2', n: '메인 태거 노트 ' + number, k: 'pick', v: 'custom', o: NOTE_SETS, open: number === 1 ? 'noteEdit' : 'noteEdit2', old: '메인 태거 작가의 노트 · 작가의 노트 프리셋 · POV' });
AREAS.notes = { name: '작가의 노트', old: '프롬프트 탭 › 메인 태거 작가의 노트', sections: [{ t: '작가의 노트', rows: [
  notePick(), notePick(2),
  { id: 'noteComic', n: '만화 노트', k: 'nav', note: '고치기', open: 'noteText', old: '만화 생성 › 작가의 프롬프트' },
  { id: 'notePov', n: '내 시점 (pov) 노트', k: 'nav', note: '고치기', open: 'noteText' },
  { n: '이 채팅 노트', k: 'nav', note: '고치기', open: 'note', old: '✒️ 세션 작가의 노트' },
  { n: '에셋 태거 노트', k: 'nav', note: '고치기', open: 'noteText', old: '에셋 태거 작가의 노트' },
  { n: '전체 공통 노트', k: 'nav', note: '고치기', open: 'noteText', old: '전역 작가의 노트' },
] }] };
for (const number of [1, 2]) {
  const suffix = number === 1 ? '' : '2';
  SHEETS['noteEdit' + suffix] = { name: '메인 태거 노트 ' + number, title: () => '메인 태거 노트 ' + number + (V.liteMode ? ' (Lite)' : ''), sub: '바로 저장', foot: [['프리셋으로 저장', 'pri'], ['이 프리셋 삭제', 'bad']], sections: [{ t: '내용', rows: [
  { id: 'noteMain' + suffix, n: '프리셋', k: 'sel', v: 'custom', o: NOTE_SETS, old: '작가의 노트 프리셋' },
  { n: '이름', k: 'text', v: '', ph: '프리셋 이름' },
  { n: '글', k: 'area', v: '', ph: '태그를 쓰는 모델에게 전할 말' },
] }] };
}
SHEETS.noteText = { name: '작가의 노트', title: arg => arg, sub: '바로 저장', foot: [['기본값으로', 'bad']], sections: [{ t: '내용', rows: [{ id: 'noteBody', n: '글', k: 'area', v: '' }] }] };
SHEETS.note.title = () => '이 채팅 노트';
const noteRow = SHEETS.acts.sections[0].rows.find(row => row.open === 'note'); Object.assign(noteRow, { n: '이 채팅 노트' });
SHEETS.acts.sections[0].rows.splice(SHEETS.acts.sections[0].rows.indexOf(noteRow), 0, notePick(), notePick(2));
SHEETS.acts.sections[0].t = '빨리 바꾸기';
AREAS.more.sections[1].rows = AREAS.more.sections[1].rows.filter(row => !/지시문/.test(row.n));
kinds.adv = kinds.adv.filter(row => row.n !== '만화 지시문');
AREAS.draw.links = ['chars', 'styles', 'notes'];
HOME.length = 0;
HOME.push(
  { t: '만들기', tiles: [['draw', '답장마다 1~3장'], ['sound', '목소리 · 음악'], ['viewer', '표정 · 배경']] },
  { t: '그림에 쓰는 것', tiles: [['chars', '3명'], ['styles', '7개'], ['notes', '직접 입력']] },
  { t: '소리에 쓰는 것', tiles: [['voices', '42개'], ['bgm', '18곡'], ['sfx', '96개']] },
  { t: '기본', tiles: [['link', '모델 · 키'], ['screen', '버튼 · 알림'], ['backup', '내보내기']] },
);

/* ---------------------------------------------------------------- the plan (NEED: see below)
   This file is the plan as well as the picture. Three things carry it:
   `old` on a row  = the 1.x label it replaces (nothing may be lost: search finds either name);
   NEED[name]      = what has to change when that row is wired, when it is more than reading and writing one key;
   MOVES           = changes bigger than one row. The 계획 sheet prints all three from this same data. */
const RULES = [
  '화면은 2단계: 홈 → 영역. 탭 안의 탭은 없다',
  '줄 모양과 버튼은 한 벌. 이름만 읽어도 뜻이 통하고, 설명은 한 문장',
  '고치는 것은 전부 같은 창에서. 바꾸면 바로 저장',
  '목록은 전부 같은 모양이고, 홈과 쓰는 영역 맨 위에 있다',
  '채팅에는 그림 창 하나와 버튼 줄 하나. 그림 위 버튼은 어디서나 같다',
  '색은 전부 토큰. 밝게·어둡게·테마 색은 토큰만 바꾼다',
  '매일 쓰는 이름(작가의 노트, 프리셋, 리롤, 태그 생성, 샷 태그 수정, 전역 캐릭터)은 바꾸지 않는다',
];
const NEED = {
  '내 시점 (pov)': '전체 장면 중 내 시점으로 그릴 비율이에요. 만화 컷에도 적용돼요.',
  '만화': '전체 그림 중 만화로 그릴 비율이에요. 내 시점과 함께 쓸 수 있어요.',
  '저장 형식': '「원본으로 저장」 스위치와 같은 값. PNG 원본 = 켜짐',
  '채팅 버튼으로 열기': '스위치 2개(보던 곳·화면 가운데)를 선택 하나로 읽고 쓴다',
  '☰ 메뉴로 열기': '스위치 2개(보던 곳·화면 가운데)를 선택 하나로 읽고 쓴다',
  '말한 사람 이름': '예전 값은 「숨기기」. 뒤집어서 읽고 쓴다',
  '억양': '예전 값은 「숨기기」. 뒤집어서 읽고 쓴다',
  '이모지': '예전 값은 「숨기기」. 뒤집어서 읽고 쓴다',
  '한꺼번에 만들기': '엔진마다 따로 있던 동시 생성 수 3개를 한 값으로 쓴다',
  '목소리와 같은 키 쓰기': '새 값. 켜면 효과음·음악용 ElevenLabs 키 칸을 목소리 키로 채운다',
  '쓰는 순서': '「2순위로 사용하기」 버튼을 선택으로. 1순위는 지금 고른 프리셋',
  '대사 · 음악 탭': '「TTS 플로팅 뷰어」 스위치와 같은 값',
  'Omni 창': '그림 창과 TTS 창 두 개를 하나로 그린다. 스위치는 「플로팅 뷰어」',
  '역바 · 태칼 자동': '「직접 정함」일 때만 아래 역바·태칼 줄이 보인다. 값은 그대로',
  'API 키도 같이 내보내기': '버튼 2개(키 포함·키 제외)를 스위치 + 버튼 하나로',
  '고르는 방법': '목소리·음악·효과음·배경의 선택지 이름을 한 벌로 맞춘다. 값은 각자 그대로',
  '메인 태거 노트': '프리셋 고르기는 지금 있는 것. 채팅 창에서도 같은 요청을 쓴다',
  'V5 할당량': '디버그의 할당량 읽기를 그대로 쓴다. 홈·뷰어·API 연결 세 곳이 같은 값을 보여 주고, 생성이 끝날 때마다 새로 읽는다',
};
const MOVES = [
  ['캐릭터 하나 = 창 하나', '삽화 캐릭터·TTS 캐릭터·감정 에셋 세 저장소는 그대로 두고, 이름으로 이어서 한 창에 보여 준다'],
  ['내보내기·불러오기는 백업 한 곳', '기능은 그대로, 버튼만 모은다. 목록의 ⋯에는 「백업으로」 한 줄만 남는다'],
  ['목소리 목록은 엔진과 상관없이 한 모양', 'Fish·Irodori·Gemini·ElevenLabs마다 다르던 화면을 하나로. 엔진에만 있는 동작은 ⋯에 둔다'],
  ['플로팅 뷰어 = 그림 + 한 줄 재생기', '그림 창과 TTS 창을 합친다. 자세한 것은 아래에서 올라오는 창(그림·대사·음악·인물·설정)'],
  ['샷 태그 수정 → 샷 태그 수정', '캐릭터마다 반복되던 설정 묶음을 「그리는 법」 하나로. 저장은 「이 그림으로 저장」 하나'],
  ['도움말', '긴 도움말 대신 줄마다 한 문장. ?를 켜면 설명이 보이고 이름을 누르면 미리 본다'],
  ['숨겨져 있던 줄은 옮기지 않음', 'Include Min, 상시 이미지 크기, 최대 페이지, 에셋 NAI 태그, Effort(생성 옵션 쪽)'],
  ['아직 그리지 않은 화면', '옴니 뷰어의 요소 편집·기록·메시지 목록, 빠른 설정 마법사, 디버그 기록, 업데이트 내역'],
];

/* Home is four across and everything is a tile, so nothing has to be squeezed in as a button or a row.
   A list screen holds only its list: what used to sit under the tiles moved to where it is used or into the list's ⋯. */
Object.assign(IC, {
  look: 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5S14 15 15 15h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8z M7.5 12h.01 M9 8h.01 M13 6.5h.01 M17 9h.01',
  debug: 'M9 7a3 3 0 0 1 6 0 M7 9h10v6a5 5 0 0 1-10 0z M3 13h4 M17 13h4 M4 7l3 2 M20 7l-3 2 M4 20l3-3 M20 20l-3-3',
  news: 'M6 9a6 6 0 0 1 12 0v4l2 3H4l2-3z M10 19a2 2 0 0 0 4 0',
  words: 'M4 6h16 M4 12h10 M4 18h7 M17 14l4 4-4 4',
  plan: 'M9 6h11 M9 12h11 M9 18h11 M4 6h.01 M4 12h.01 M4 18h.01',
});
const fixed = AREAS.styles.sections.splice(0, 1)[0];
fixed.t = '항상 붙일 태그';
/* 조건 태그: 어떤 태그가 들어가면 따라 들어가고, 없으면 빠지는 태그. 규칙 목록은 시트에서 고친다 (src/ui2/tag-rules.ts) */
fixed.rows.push({ id: 'tagRules', n: '조건 태그', k: 'nav', note: '규칙', open: 'tagRules', old: '새 기능',
  say: '그림 생성 직전에 위에서부터 규칙을 적용해요. 전체는 모든 태그를 검사하고 메인에 추가하며 모든 줄에서 제거해요. 캐릭터별은 각 인물 안에서만 검사하고 바꿔요. 성별과 옷 상태는 해당 컷의 인물 정보를 기준으로 해요. 옷 상태를 여러 개 고르면 하나만 맞아도 적용해요. 가져오기는 중복을 건너뛰고 기존 목록에 추가해요.' });
AREAS.draw.sections.splice(AREAS.draw.sections.findIndex(sec => sec.t === '그림에 적을 것') + 1, 0, fixed);
SHEETS['menu:캐릭터'].sections.push(...AREAS.chars.sections.splice(0));
SHEETS['menu:캐릭터'].name = '캐릭터 › ⋯';
AREAS.sfx.sections = [];
AREAS.words = { name: '효과음 낱말', old: 'BGM·효과음 › 효과음 용어집 탭', lib: SHEETS.words.lib, sections: [] };
AREAS.look = { name: '색', page: 'look' };
AREAS.plan = { name: '계획', page: 'plan' };
AREAS.debug = { name: '문제 해결', old: '디버그 탭', sections: AREAS.more.sections.splice(2, 1) };
AREAS.news = { name: '업데이트', old: '업데이트 내역 탭', sections: AREAS.more.sections.splice(2, 1) };
AREAS.news.sections[0].t = '업데이트';
AREAS.draw.sections[0].rows.find(row => row.n === '한 답장에').id = 'count';
SHEETS.quick = { name: '채팅 › 빨리 바꾸기', title: () => '빨리 바꾸기', sections: [{ t: '빨리 바꾸기', rows: [
  { id: 'noteMain', n: '메인 태거 노트 1', k: 'sel', v: 'custom', o: NOTE_SETS, old: '작가의 노트 프리셋 · 채팅에서 바꿀 길이 없었음' },
  { id: 'noteMain2', n: '메인 태거 노트 2', k: 'sel', v: 'custom', o: NOTE_SETS, old: '작가의 노트 프리셋 · 채팅에서 바꿀 길이 없었음' },
  { id: 'quickStyle', n: '스타일', k: 'sel', v: '1', o: [['1', '프리셋 1'], ['2', '프리셋 2'], ['3', '말랑']], old: '📚 프리셋' },
  { id: 'count', n: '한 답장에', k: 'range', v: [1, 3], unit: '장', old: '🔢 생성 장수' },
  ...MIX(),
] }] };
delete SHEETS.acts;
HOME.length = 0;
HOME.push(
  { t: '만들기', tiles: [['draw', '답장마다 1~3장'], ['sound', '목소리 · 음악'], ['viewer', '표정 · 배경'], ['gallery', '128장']] },
  { t: '그림에 쓰는 것', tiles: [['chars', '3명'], ['styles', '7개'], ['notes', '직접 입력'], ['bgs', '20장']] },
  { t: '소리에 쓰는 것', tiles: [['voices', '42개'], ['bgm', '18곡'], ['sfx', '96개'], ['words', '쾅 · 똑똑']] },
  { t: '기본', tiles: [['link', '모델 · 키'], ['screen', '버튼 · 알림'], ['look', '금 · 시스템'], ['backup', '내보내기']] },
  { t: '그 밖에', tiles: [['more', '프롬프트'], ['debug', '기록 · 한도'], ['news', '2.0.0'], ['chat', '검사용']] },
);
RULES[3] = '목록은 전부 같은 모양이고, 홈과 쓰는 영역 맨 위에 있다. 목록 화면에는 목록만 있다';
RULES[4] = '채팅에는 그림 카드 하나와 버튼 줄 하나. 자세한 것은 그 자리에서 펼쳐지고, 긴 목록만 창으로 연다';
MOVES[3] = ['플로팅 뷰어 = 카드 묶음', '그림 카드 + 한 줄 재생기. 대사·음악·빨리 바꾸기는 그 아래로 펼쳐진다. 대사 전체·곡 고르기·인물만 창으로 연다'];

/* What is checked every day is on the first screen: the Anlas left is a chip on home and a line in the viewer,
   and sits with the picture model under 연결 rather than under 디버그. */
const quota = AREAS.debug.sections[0].rows.splice(1, 1)[0];
Object.assign(quota, { n: 'V5 할당량', note: '72% 남음 · Anlas 9,820', old: '디버그 › 할당량 · NovelAI 할당량 (구독 Anlas · Opus · V5)' });
AREAS.link.sections[0].rows.splice(1, 0, quota);
SHEETS.keys = { name: '키', title: arg => arg, sub: '바로 저장', sections: [{ t: '넣어 둔 키', rows: [
  { n: '•••• 4f2a', k: 'btn', o: [['지우기', 'bad']] },
  { n: '•••• 91cc', k: 'btn', o: [['지우기', 'bad']] },
  { n: '새 키', k: 'text', v: '', ph: '붙여 넣기', old: 'API 키 · 한 줄에 키 하나' },
  { n: '', k: 'btn', o: [['추가', 'pri'], ['모두 지우기', 'bad']], old: '이 탭 키 모두 지우기' },
] }] };
MOVES[3] = ['플로팅 뷰어 = 조작판 + 카드', '아래 버튼 두 줄은 늘 같은 자리. 그림·대사·음악·인물·설정은 그 위로 펼쳐지고, 그림도 접을 수 있다. 대사 전체·곡 고르기만 창으로 연다'];
MOVES.push(['지우기 확인은 한 가지', '되돌릴 수 없는 일은 전부 같은 작은 창에서 묻는다. 지금은 예/아니오 창, 두 번 누르기, 브라우저 확인 창이 섞여 있다']);
RULES[4] = '채팅에는 조작판 하나와 버튼 줄 하나. 버튼 자리는 안 움직이고, 열리는 것은 그 위로 펼쳐진다';

/* Home is twelve tiles, three across, one row per kind: 만들기 / 그림에 쓰는 것 / 소리에 쓰는 것 / 그 밖에.
   What sat on home only to fill a row of four went back where it is used. */
IC.manage = 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M4 12h2 M18 12h2 M12 4v2 M12 18v2 M6.3 6.3l1.4 1.4 M16.3 16.3l1.4 1.4 M6.3 17.7l1.4-1.4 M16.3 7.7l1.4-1.4';
AREAS.link.name = 'API 연결';
for (const def of Object.values(SHEETS)) if (def.name?.startsWith('연결')) def.name = `API ${def.name}`;
/* 프롬프트 = 작가의 노트 + what 고급 held: 역바 · 태칼 · 비망록 and the prompt texts */
Object.assign(AREAS.notes, { name: '프롬프트', old: '작가의 노트 · 프롬프트 탭 · 고급' });
AREAS.notes.sections.push(...AREAS.more.sections);
delete AREAS.more;
/* 관리 = 화면 + 색 + 백업 + 문제 해결 + 업데이트 */
AREAS.backup.sections[0].t = '백업 · 전부';
AREAS.backup.sections[1].t = '백업 · 골라서';
/* 저장하는 곳: 무엇을 어디에 둘지. 봇 전체 · 모듈 전체를 다시 쓰는 일을 줄이는 선택이다. 관리와 빠른 설정이 같은 글을 쓴다.
   줄에는 이름과 선택만 보인다. 왜 고르는지, 값마다 좋은 점 · 아쉬운 점은 전부 ? 안(이름을 누르면 나오는 설명)에 있다 (storeRow).
   인레이 저장소는 플러그인에게 열린 Risu에서만 된다 (PocketRisu 1.19부터): 안 되는 곳에서는 그 줄이 말해 준다 (stoCan) */
const INLAY_NEEDS = ' 인레이 저장소는 플러그인에게 열어 준 Risu에서만 돼요 (지금은 PocketRisu 1.19부터). 안 되는 Risu에서는 골라도 봇 에셋에 저장해요.';
const STORE_ROWS = {
  roster: { n: '캐릭터 정보 · 목소리 배정', k: 'seg', v: 'lorebook', wide: true, o: [['lorebook', '로어북'], ['plugin', '플러그인 저장소']],
    say: 'Omni가 봇마다 기억하는 캐릭터 목록(이름 · 외형 · 코스튬), 전역 캐릭터, 캐릭터마다 정해 둔 목소리를 어디에 둘지예요. 플러그인 저장소로 바꾸면 로어북은 그대로 두고 복사하고, 봇 로어북으로 되돌리면 플러그인 저장소 것을 로어북에 쓰고 지워요.',
    unders: {
      lorebook: '좋은 점: 봇 안에 있어서 봇 파일만 내보내거나 넘겨도 같이 가요.\n아쉬운 점: 새 인물이 나오거나 목소리가 정해질 때마다 봇 전체(모든 채팅 포함)를 다시 저장해요. 봇을 열 때마다 로어북을 통째로 읽어서 캐릭터가 많으면 느려져요.',
      plugin: '좋은 점: 봇을 다시 쓰지 않고 그 봇 것 한 칸만 저장해서 빨라요. 봇 로어북이 깨끗하고, 전역 캐릭터도 Omni 모듈 대신 여기에 둬요. Risu 저장 파일(백업)과는 같이 옮겨져요.\n아쉬운 점: 봇 파일만 내보내면 따라가지 않아요. 그럴 땐 캐릭터 ⋯ › 파일로 › 내보내기로 옮겨요.',
    } },
  note: { n: '이 채팅 노트 · 캐릭터 노트', k: 'seg', v: 'lorebook', wide: true, o: [['lorebook', '로어북'], ['plugin', '플러그인 저장소']],
    say: '이 채팅 노트(지금 장소, 입고 있는 옷처럼 Omni가 채팅마다 적어 두는 것도 여기 들어 있어요)와 이 캐릭터 노트를 어디에 둘지예요. 플러그인 저장소로 바꾸면 로어북은 그대로 두고 복사하고, 로어북으로 되돌리면 플러그인 저장소 것을 로어북에 쓰고 지워요.',
    unders: {
      lorebook: '좋은 점: 채팅과 봇 안에 있어서 내보내면 같이 가요.\n아쉬운 점: 채팅 노트가 바뀔 때마다 그 채팅을 통째로 다시 저장해요 (채팅이 길수록 무거워요). 캐릭터 노트를 고치면 봇 전체를 다시 저장해요.',
      plugin: '좋은 점: 채팅도 봇도 다시 쓰지 않고 그 봇 것 한 칸만 저장해서 빨라요. 로어북이 깨끗해요. Risu 저장 파일(백업)과는 같이 옮겨져요.\n아쉬운 점: 봇이나 채팅만 내보내면 노트가 따라가지 않아요. 채팅을 지워도 노트는 남아서, 안 쓰는 기억 정리에서 지워요.',
    } },
  picture: { n: '채팅 그림', k: 'seg', v: 'asset', wide: true, o: [['asset', '봇 에셋'], ['inlay', '인레이 저장소']],
    say: '답장에 넣는 그림을 어디에 둘지예요. 바꾼 뒤에 그리는 그림부터 그곳에 저장해요. 전에 그린 그림은 옮기지 않고, 있던 자리에서 그대로 보여요.' + INLAY_NEEDS,
    unders: {
      asset: '좋은 점: 그린 그대로 저장하고, 봇을 내보내면 그림도 같이 가요.\n아쉬운 점: 그림 한 장마다 봇 전체(모든 채팅 포함)를 다시 저장해서, 채팅이 길수록 느려져요.',
      inlay: '그림만 따로 저장해서 채팅이 길어도 빨라요. 처음에는 PNG 원본으로 보내요. 그림 › 화질 · 저장에서 WebP와 화질을 고를 수 있어요. Risu의 설정에 따라 그림 크기나 형식이 바뀔 수 있어요.\n봇을 내보낼 때 그림이 따라가지 않아요. 파일은 Risu의 인레이 관리에서 지워요.',
    } },
  sprite: { n: '감정 에셋 · 배경 그림', k: 'seg', v: 'asset', wide: true, o: [['asset', '봇 에셋'], ['inlay', '인레이 저장소']],
    say: '옴니 뷰어에 쓰는 표정 그림과 배경 그림을 어디에 둘지예요. 이미 만든 그림은 옮길 수 있어요: 인레이 저장소로는 복사하고(봇은 그대로), 봇 에셋으로 되돌릴 때는 파일로 저장해 봇에 다시 올려요.' + INLAY_NEEDS,
    unders: {
      asset: '좋은 점: 그린 그대로 저장하고, 봇 에셋 목록에 보여서 봇을 내보내면 같이 가요.\n아쉬운 점: 표정이나 배경을 새로 만들 때마다 봇 전체를 다시 저장해요 (어느 봇에서나 쓰는 배경은 Omni 모듈 전체).',
      inlay: '좋은 점: 봇도 모듈도 다시 쓰지 않아요.\n아쉬운 점: Risu가 WebP로 다시 저장해서 화질이 조금 달라질 수 있어요. 어느 채팅에도 적혀 있지 않아서 Risu의 인레이 관리에서는 안 쓰는 그림으로 보여요 (거기서 지우면 다음에 쓸 때 다시 그려요). 봇을 내보낼 때 따라가지 않아요.',
    } },
};
/* Keep the trade-offs and migration details in the help sheet, including in quick setup. */
const storeRow = (id, row, tail = '', more = {}) => {
  const { unders, say, ...rest } = row;
  const choices = row.o.map(([value, name]) => name + '\n' + unders[value]);
  const brief = row === STORE_ROWS.roster ? '봇 로어북 대신 플러그인 저장소에 둘 수 있어요.'
    : row === STORE_ROWS.note ? '두 노트를 플러그인 저장소에 따로 둘 수 있어요.'
    : row === STORE_ROWS.picture ? '새로 그리는 그림부터 선택한 곳에 저장해요.'
    : '기존 표정과 배경 그림도 옮길 수 있어요.';
  return { id, ...rest, storePlace: true, say: brief, detail: [say + tail, ...choices].join('\n\n'), ...more };
};
const NO_INLAY = '이 Risu는 인레이 저장을 지원하지 않아 봇 에셋에 저장해요.';
AREAS.manage = { name: '관리', old: '화면 · 색 · 백업 · 문제 해결 · 업데이트', sections: [
  { t: '보기', rows: [
    { id: 'theme', n: '밝기', k: 'seg', v: 'sys', o: [['sys', '시스템 따라'], ['light', '밝게'], ['dark', '어둡게']], old: '새 기능' },
    { id: 'tint', n: '색', k: 'tint', v: 'gold', old: '새 기능' },
    { id: 'pcWidth', n: 'PC에서 폭', k: 'seg', v: 'normal', o: [['normal', '보통'], ['wide', '넓게'], ['wider', '더 넓게'], ['full', '꽉 차게']], wide: true, old: '새 기능' },
  ] },
  ...AREAS.screen.sections,
  { t: '저장하는 곳', rows: [
    storeRow('stoRoster', STORE_ROWS.roster, ' 바꾸면 한 번 물어본 뒤 옮기는 과정을 보여 줘요.', { old: '대시보드 › 캐릭터 목록 저장 위치' }),
    storeRow('stoNote', STORE_ROWS.note, ' 바꾸면 복사할지 한 번 물어본 뒤 옮기는 과정을 보여 줘요.', { old: '새 기능' }),
    storeRow('stoPicture', STORE_ROWS.picture, '', { old: '새 기능' }),
    storeRow('stoSprite', STORE_ROWS.sprite, ' 바꾸면 한 번 물어본 뒤 옮기는 과정을 보여 줘요.', { old: '새 기능' }),
    { id: 'stoNoInlay', n: NO_INLAY, k: 'info', when: ['stoCan', ['0']] },
    { id: 'stoOptimize', n: '', k: 'btn', o: [['저장 데이터 최적화']], say: '기존 기록을 압축하고 나눠 저장해요. 그림 원본과 봇은 그대로예요.' },
    { id: 'workManage', n: '원작 캐릭터 관리', k: 'nav', open: 'worksManage', note: '검색 · 자동 보완 · DB' },
    { id: 'stoClean', n: '안 쓰는 기억 정리', k: 'nav', note: '정리', open: 'orphans', old: '고아 메모리 정리', say: '삭제한 봇·채팅·인물의 남은 기록을 정리해요.', detail: '플러그인 저장소에 남은 기록만 골라서 지워요. 봇과 그림 파일은 그대로 둬요.\n\n삭제한 봇의 캐릭터·폴더·목소리 배정·노트·채팅 그림 목록과 삭제한 채팅의 노트, 없어진 인물의 그림 기록을 확인할 수 있어요.' },
  ] },
  ...AREAS.backup.sections, ...AREAS.debug.sections, ...AREAS.news.sections,
] };
for (const id of ['screen', 'backup', 'debug', 'news', 'look']) delete AREAS[id];
const regoal = rows => (rows || []).forEach(row => { if (row.go === 'backup') row.go = 'manage'; regoal(row.kids); });
for (const def of Object.values(SHEETS)) (def.tabs || [def]).forEach(tab => (tab.sections || []).forEach(sec => { regoal(sec.rows); regoal(sec.adv); }));
AREAS.sfx.links = ['words'];
HOME.length = 0;
HOME.push(
  { t: '만들기', tiles: [['draw', '답장마다 1~3장'], ['sound', '목소리 · 음악'], ['viewer', '표정 · 배경']] },
  { t: '그림에 쓰는 것', tiles: [['chars', '3명'], ['styles', '7개'], ['notes', '작가의 노트']] },
  { t: '소리에 쓰는 것', tiles: [['voices', '42개'], ['bgm', '18곡'], ['sfx', '96개']] },
  { t: '그 밖에', tiles: [['gallery', '128장'], ['link', '모델 · 키'], ['manage', '화면 · 백업']] },
);
RULES[0] = '화면은 2단계: 홈 → 영역. 탭 안의 탭은 없다. 홈은 12칸(3×4), 줄마다 한 종류';
MOVES[3] = ['플로팅 뷰어 = 조작판 + 카드', '아래 버튼 두 줄(그림·대사·음악·인물·설정 / 태그 생성·전부 리롤·중지)은 늘 같은 자리. 열리는 것은 그 위로 펼쳐지고 그림도 접힌다. 샷 태그 수정은 그림 위 버튼에만'];
MOVES.push(
  ['홈 12칸', '배경은 옴니 뷰어 안, 효과음 낱말은 효과음 안, 채팅 화면은 검사용 줄로'],
  ['프롬프트 = 작가의 노트 + 고급', '작가의 노트, 역바·태칼·비망록, 프롬프트 원문이 한 곳'],
  ['관리 = 화면 + 색 + 백업 + 문제 해결 + 업데이트', '자주 안 여는 것을 한 칸에'],
  ['크게 보기', '위쪽 버튼 없음. 버튼은 아래 한 줄, 좌우로 밀어 넘기고 아래로 밀어 닫는다'],
);

/* the selected item's ⋯, the same for every list */
SHEETS.item = { title: arg => arg, sections: [{ t: '이것', rows: [
  { n: '복제', k: 'nav', open: '' }, { n: '폴더로 옮기기', k: 'nav', open: '' }, { n: '', k: 'btn', o: [['삭제', 'bad']] },
] }] };
const workConnection = id => ({id,n:'원작 태그 검색기',k:'nav',chip:['','Safebooru'],open:'conn'});
AREAS.link.sections.push({t:'원작 캐릭터',rows:[workConnection('workApi')]});
SHEETS.worksManage = {sub:'바로 저장', sections:[
  {t:'검색',rows:[
    {id:'workGlobal',n:'작품을 고르지 않았을 때',k:'sel',v:'ask',o:[['ask','확인 후 검색'],['allow','바로 검색'],['block','검색 차단']],
      under:'전체 검색은 처음에 이름 색인 약 10.1MB를 더 받아요. 작품을 고르면 해당 작품 안에서만 찾아요.'},
    workConnection('workApiFromManage')
  ]},
  {t:'미리보기 사진',rows:[
    {id:'workPhotoCacheMB',n:'사진 캐시 용량',k:'num',v:50,min:0,max:500,step:5,unit:'MB',
      under:'리스를 사용하는 동안 최근 본 사진을 기억해요. 용량을 넘으면 오래 안 본 사진부터 지워요. 0이면 꺼져요.'},
    {id:'workPhotoUsage',n:'사용 중',k:'btn',o:[['사진 캐시 비우기']],
      say:'캐릭터에 저장한 사진과 작품 DB는 그대로 남아요.'}
  ]},
  {t:'새 캐릭터 자동 등록',rows:[
    {id:'workAuto',n:'새 원작 인물 자동 분류',k:'sw',v:true,under:'이 채팅 노트나 이 캐릭터 노트에 등록한 작품에서만 새 인물을 찾아요.'},
    {id:'workPosts',n:'외형·의상 빈칸 자동 보완',k:'sw',v:false,when:['workAuto',['true']],
      under:'새 인물의 외형이나 옷 정보가 비어 있으면 위 검색기로 그림을 최대 30장 찾아요. ‘금발’처럼 자주 붙은 태그로 빈칸을 채워요.',
      say:'기본은 Safebooru API예요. 사이트에 캐릭터 태그를 보내고 그림에 붙은 태그를 읽어요. 이미 정한 옷은 그대로 두고, 자주 나온 태그가 없으면 비워 둬요.'}
  ]},
]};
SHEETS.charWorks = { title: () => '원작 캐릭터 가져오기', html: () => '' };
RULES[3] = '목록은 전부 같은 모양이고 홈과 쓰는 영역 맨 위에 있다. 누르면 고르고, 한 번 더 누르거나 수정을 눌러야 열린다';
MOVES.push(['목록은 고르기 먼저', '1버전처럼 눌러서 고르면 아래 줄에 그것의 동작(수정 · 참고컷 생성 · Vibe컷 생성 · 2순위로 …)이 나온다. 선택 모드 고르기는 도구 줄의 「선택 모드」']);

/* the two masters the viewer listens to */
AREAS.sound.sections.flatMap(sec => sec.rows).find(row => row.n === '목소리로 읽기').id = 'ttsOn';
Object.assign(AREAS.sound.sections.flatMap(sec => sec.rows).find(row => row.n === '배경 음악'), { id: 'bgmOn', v: true });
MOVES.push(
  ['뷰어는 켜진 것만 보여 준다', 'TTS가 꺼져 있으면 대사 버튼과 재생 줄이 없고, BGM이 꺼져 있으면 음악 버튼이 없다. 그림을 접은 것과 같은 원리'],
  ['붙이는 방법', '이 파일이 곧 설정창이다. 빌드할 때 이 파일의 모양·데이터·동작을 그대로 플러그인에 넣고, 플러그인은 실제 설정만 꽂는다 (BIND 표가 줄과 설정 이름의 짝). 다시 그려 옮기지 않는다'],
  ['껍데기 화면이 된 곳', '설정창: 홈의 12곳과 그 아래 시트 전부, 빠른 설정(창 안의 한 곳). 스타일 · 캐릭터 · 음악 · 효과음 · 관리는 예전 화면이 남지 않았다. 채팅: Omni 창 하나(그림 · 대사 · 음악 · 인물 · 설정 / 태그 생성 · 전부 리롤 · 중지; 설정과 인물은 그림 타일의 카드, −는 🏵️ 하나로), 크게 보기의 아래 한 줄, 메시지 아래 버튼 줄, 옴니 뷰어의 색과 설정 · 인물 버튼(새 창으로 연다), 샷 태그 수정과 음성 재생 허락 창의 색'],
  ['아직 예전 화면에만 있는 것', '목소리의 Irodori 기본 세트 만들기 · Gemini 캐릭터마다 새 목소리, 낱말 · 배경 · 갤러리 예전 화면의 정렬 · 걸러 보기 같은 잔손질. 목소리 · 낱말 · 배경 · 갤러리 위에 「예전 화면」 칩이 남아 있다'],
  ['아직 손대지 않은 곳', '샷 태그 수정 창과 옴니 뷰어의 구조(지금은 1.x 것 그대로, 색만 맞춤), 말로 고치기의 자주 쓰는 말 · 덧붙일 말 · 기록, 이 채팅 노트의 옷 상태, 내 시점 비율(지금은 켜기/끄기로 저장), 소리 창이 따로 뜨던 때의 코드 걷어내기(이제 뜨지 않는다)'],
);

/* ---------------------------------------------------------------- BIND: row → the setting it reads and writes
   [where, key, more]. where = place/section/row, a child after ">", or #id for a row that shows in two places.
   key is the path in the saved settings (card.* …); a pair is a range's low and high. more overrides what the
   picture above only sketched: the real stored values of a choice (o), the real default (v), as: 'bool' when a
   two-way choice is stored as true/false, and special for a row that writes more than one key (src/ui2/binds.ts).
   The plugin wires exactly these; a row with no entry is drawn "준비 중" there. Checked by tests/ui2-keys.test.mjs. */
{
  // rows the settings no longer offer (the server keeps both on): their children stand on their own
  const chatPics = AREAS.manage.sections.find(sec => sec.t === '채팅 속 그림');
  chatPics.rows = [
    { n: '채팅 속 그림 크기', k: 'pct', v: 100, min: 25, max: 200, old: '이미지 채팅 배율 (%)' },
    { n: '남긴 그림 접어 두기', k: 'sw', v: false, old: '박제이미지 접혀있는게 기본' },
    ...chatPics.rows.filter(row => row.n === '그림 크게 보기'),
    { id:'picFav', n:'그림 위 즐겨찾기', k:'sw', v:false, say:'채팅 그림과 플로팅 뷰어에 별 버튼을 표시해요. 그림이 바뀔 때마다 상태를 확인해 느려질 수 있어요. 꺼도 크게 보기에서는 즐겨찾기를 쓸 수 있어요.' },
  ];
  // 전할 말 · 중심 인물 were retired in 1.x (the chat's own note took their place)
  const habits = AREAS.notes.sections.find(sec => sec.t === '모델 다루기');
  const reverse = habits.rows.find(row => row.n === '역바 · 태칼 자동').kids.find(row => row.n === '역바');
  delete reverse.kids; delete reverse.on;
}
/* 연결 시트: 1.x가 가진 그대로의 선택지. NovelAI는 V5와 V4가 Steps·샘플러를 따로 가진다. */
SHEETS.nai.sections[1].rows[0].o = [["nai-diffusion-5-full","nai-diffusion-5-full"],["nai-diffusion-5-curated","nai-diffusion-5-curated"]];
SHEETS.nai.sections[1].rows[1].o = [['high', '높게'], ['medium', '빠르게']];
/* 그림 › 화질 · 저장: V5 품질은 자주 바꾸는 것이라 API 연결에 가지 않아도 되게 여기에도 (같은 설정 nai.effort_v5) */
AREAS.draw.sections.find(sec => sec.t === '화질 · 저장').rows.unshift({ id: 'drawEffort', n: 'V5 품질', k: 'seg', v: 'high', o: [['high', '높게'], ['medium', '빠르게']], old: 'Effort',
  unders: { high: '보통대로 그려요.', medium: '빠르게 그려요. 14스텝 · Euler Ancestral로 고정되고, 네거티브와 정밀 참고는 빠져요 (NAI5 Full만).' },
  say: 'API 연결 › NovelAI의 V5 품질과 같은 설정이에요. 어느 쪽에서 바꿔도 같아요.' });
/* 그림 › 그림에 적을 것 › 문장 설명: the example shows what the chosen mode really writes (the tagger is told so in
   tagger.ts naturalBaseSystemMessage) and where it goes: after the style, before the scene's tags (generation.ts). */
{
  const NATURAL = {
    short: ['짧게', '*A close side view with the desk in the foreground.', '구도와 배치를 한 문장으로 (6~20단어)'],
    detailed: ['자세히', '*The desk fills the foreground at a low angle. Afternoon light falls across its edge. The windows blur in the distance.', '구도와 배치에 거리감, 빛, 분위기까지 담아 2~5문장으로'],
  };
  Object.defineProperty(INFO.natural, 'demo', { get() {
    const row = Object.values(R).find(one => one?.info === 'natural');
    const mode = String(V[row?.id]);
    if (mode === 'off') return { still: true, label: '안 넣기', tags: ['1girl', 'classroom', 'smile'], cap: '문장 없이 태그만 보내요' };
    const [label, phrase, how] = NATURAL[mode] || NATURAL.short;
    return { still: true, label, tags: ['1girl', phrase, 'classroom', 'smile'], cap: how };
  } });
}
/* 그림 › 화질 · 저장 › NAI 버전: 어느 버전으로 그릴지를 한 줄에서 (card.nai5_only · card.nai5_first를 셋 중 하나로).
   LLM이 알아서는 2순위 프리셋을 쓰는데, 그 고르기는 스타일에서 하던 그대로: 여기는 ?의 설명과 예시로만 보여 준다. */
AREAS.draw.sections.find(sec => sec.t === '화질 · 저장').rows.unshift({ id: 'drawNaiVer', n: 'NAI 버전', k: 'seg', v: 'preset', o: [['preset', '안 씀'], ['v5', 'V5 항상'], ['v4', 'V4.5 항상'], ['auto', 'LLM이 알아서']], info: 'naiVer', old: 'LLM한테 V4/V5 선택권 · 무조건 NAI V5만',
  unders: NAI_VER_UNDERS });
{
  const TILE1 = ['프리셋 1', '1순위', 'NAI5', '#27506b'], TILE2 = ['프리셋 2', '2순위', 'NAI4.5', '#4b3a94'];
  const SAYS = {
    preset: '스타일에서 1순위로 고른 프리셋의 버전으로 모든 컷을 그려요. 1순위가 NAI5면 NAI5, NAI4.5면 NAI4.5예요. 만화 컷은 언제나 NAI5예요.',
    v5: '모든 컷을 NAI5로, 스타일 프리셋 중 NAI5인 것으로 그려요.',
    v4: '모든 컷을 NAI4.5로, 스타일 프리셋 중 NAI4.5인 것으로 그려요. 만화 컷만 NAI5예요.',
    auto: 'LLM이 태그를 쓸 때 컷마다 simple · dynamic을 매겨요. simple은 2순위 프리셋으로 NAI4.5, dynamic은 NAI5로 그려요. 2순위 프리셋은 스타일에서 정해요. 만화 컷은 어느 쪽이든 NAI5예요.',
  };
  // A still picture for the three that pick one version (the lit preset is the one drawn with), the moving one for
  // LLM이 알아서 (simple and dynamic in turn).
  const DEMOS = {
    preset: { still: true, label: '스타일 1순위 프리셋대로', tags: ['1girl', 'classroom', 'running'], cap: '모든 컷 → 1순위 프리셋 · 그 버전', tiles: [[...TILE1, 'a'], [...TILE2, 'b']] },
    v5: { still: true, label: 'V5 항상', tags: ['1girl', 'classroom', 'running'], cap: '모든 컷 → NAI5 · NAI5인 프리셋', tiles: [[...TILE1, 'a'], [...TILE2, 'b']] },
    v4: { still: true, label: 'V4.5 항상', tags: ['1girl', 'classroom', 'running'], cap: '모든 컷 → NAI4.5 · NAI4.5인 프리셋', tiles: [[...TILE1, 'b'], [...TILE2, 'a']] },
    auto: { offLabel: 'simple', onLabel: 'dynamic', tags: ['1girl', 'classroom', '-sitting', '-smile', '+running', '+motion blur', '+from below'], off: '단순한 장면 → NAI4.5 · 2순위 프리셋', on: '움직임 많은 장면 → NAI5 · 1순위 프리셋',
      tiles: [[...TILE1, 'b'], [...TILE2, 'a']] },
  };
  INFO.naiVer = { say: SAYS.auto, sayFor: value => SAYS[value] || SAYS.preset, demoFor: value => DEMOS[value] || DEMOS.preset };
}
SHEETS.nai.sections[1].rows[2].o = [["nai-diffusion-4-5-full","nai-diffusion-4-5-full"],["nai-diffusion-4-5-curated","nai-diffusion-4-5-curated"],["nai-diffusion-4-full","nai-diffusion-4-full"]];
Object.assign(SHEETS.nai.sections[1].rows[3], { o: [['832x1216', '세로 832×1216'], ['1216x832', '가로 1216×832'], ['1024x1024', '정사각 1024×1024'], ['custom', '직접 정하기']], on: ['custom'], kids: [
  { n: '가로', k: 'num', v: 832, min: 256, max: 2048, step: 64, unit: 'px', old: 'Width' }, { n: '세로', k: 'num', v: 1216, min: 256, max: 2048, step: 64, unit: 'px', old: 'Height' },
] });
SHEETS.nai.sections[1].adv = [
  { n: 'Steps · V5', k: 'num', v: 18, min: 1, max: 50, old: 'Steps (NAI5)' }, { n: 'Steps · V4', k: 'num', v: 28, min: 1, max: 50, old: 'Steps (NAI4)' },
  { n: '샘플러 · V5', k: 'sel', v: 'k_euler_ancestral', o: [["k_euler_ancestral","Euler Ancestral"],["k_euler","Euler"],["k_dpmpp_2s_ancestral","DPM++ 2S Ancestral"],["k_dpmpp_2m_sde","DPM++ 2M SDE"],["k_dpmpp_2m","DPM++ 2M"],["k_dpmpp_sde","DPM++ SDE"]], old: 'Sampler (NAI5)' },
  { n: '샘플러 · V4', k: 'sel', v: 'k_euler_ancestral', o: [["k_euler_ancestral","Euler Ancestral"],["k_euler","Euler"],["k_dpmpp_2s_ancestral","DPM++ 2S Ancestral"],["k_dpmpp_2m_sde","DPM++ 2M SDE"],["k_dpmpp_2m","DPM++ 2M"],["k_dpmpp_sde","DPM++ SDE"]], old: 'Sampler (NAI4)' },
  { n: '스케줄', k: 'sel', v: 'karras', o: [["karras","karras"],["native","native"],["exponential","exponential"],["polyexponential","polyexponential"]], old: 'Noise Schedule' },
  { n: '가이던스', k: 'num', v: 7, step: 0.1, min: 0, max: 20, old: 'CFG scale' }, { n: '리스케일', k: 'num', v: 0.36, step: 0.01, min: 0, max: 1, old: 'CFG rescale' },
  { n: 'Variety+', k: 'sw', v: false }, { n: '품질 태그 붙이기', k: 'sw', v: true, old: 'Quality Tags' }, { n: 'SDXL식 강조', k: 'sw', v: false },
  { n: '이름', k: 'text', v: 'Novel AI', old: '공급자 이름' }, { n: '주소', k: 'text', v: 'https://image.novelai.net/ai/generate-image', old: '요청 URL' },
];
{
  const source = SHEETS.llm.sections[0].rows[0];
  /* 만화·외형·에셋 모델은 '그림 태그 모델 따라가기'를 더 가진다: 그 선택지는 그 셋에서만 보인다 (HOOKS가 가른다) */
  source.k = 'sel'; source.v = 'aux'; source.on = ['custom'];
  source.o = [['follow_main', '그림 태그 모델 따라가기'], ['main', 'Risu 메인 모델'], ['aux', 'Risu 보조 모델'], ['memory', 'Risu 보조 · 장기기억'], ['translate', 'Risu 보조 · 번역'], ['emotion', 'Risu 보조 · 감정'], ['other', 'Risu 보조 · 기타'], ['custom', '직접 연결']];
  source.kids[0].o = [["openrouter","OpenRouter"],["openai","OpenAI"],["google_ai","Google AI Studio"],["vertex","Vertex AI (Google Cloud)"],["anthropic_compatible","Anthropic-compatible"],["lmstudio","LM Studio (로컬)"],["ollama","Ollama (로컬)"],["custom","Custom endpoint"]]; source.kids[0].v = 'openrouter';
  const adv = SHEETS.llm.sections[0].adv;
  Object.assign(adv[0], { v: 0.4, min: 0, max: 2, step: 0.1 }); Object.assign(adv[1], { v: 8000, min: 256, max: 65536, step: 512 });
  adv[2].o = [['default', '기본'], ['none', '안 함'], ['minimal', '아주 조금'], ['low', '조금'], ['medium', '보통'], ['high', '많이'], ['xhigh', '아주 많이'], ['max', '최대']]; adv[2].v = 'default';
}
/* 소리 연결 시트: 엔진마다, 연결마다 있는 줄이 다르다. 줄마다 언제 보이는지를 적는다 (when · slots) */
{
  const E = (...names) => ['ttsEngine', names];
  AREAS.link.sections[2].rows[0].id = 'ttsEngine';
  AREAS.sound.sections.find(sec => sec.t === '번역해서 듣기').rows[0].id = 'trProvider';
  SHEETS.tts.sections = [{ t: '연결', rows: [
    { id: 'fishVia', n: '거쳐 가는 곳', k: 'seg', v: 'fish', o: [['fish', '직접'], ['openrouter', 'OpenRouter']], on: ['openrouter'], when: E('fish'), old: '연결 경로', kids: [
      { id: 'fishRouterKey', n: 'OpenRouter 키', k: 'key', v: 0, old: 'OpenRouter API Key' } ] },
    { id: 'fishKey', n: '키', k: 'key', v: 0, when: E('fish'), old: 'Fish API Key' },
    { id: 'fishModel', n: '모델', k: 'sel', v: 's2.1-pro', o: [['s3-pro', 's3-pro'], ['s3-pro-free', 's3-pro-free'], ['s2.1-pro', 's2.1-pro'], ['s2-pro', 's2-pro'], ['s1', 's1'], ['drama-3', 'drama-3'], ['custom', '직접 적기']], on: ['custom'], when: E('fish'), old: '음성 생성 모델', kids: [
      { id: 'fishModelName', n: '모델 이름', k: 'text', v: '' } ] },
    { id: 'iroUrl', n: '서버 주소', k: 'text', v: 'http://127.0.0.1:8088', ph: 'http://127.0.0.1:8088', when: E('irodori') },
    { id: 'iroKey', n: '키', k: 'key', v: 0, when: E('irodori'), note: '서버에 정해 둔 경우만' },
    { id: 'iroVoice', n: '기본 목소리', k: 'text', v: '', ph: '서버의 voice ID', when: E('irodori') },
    { id: 'iroVersion', n: '모델 버전', k: 'seg', v: 'v4', o: [['v4', '기존 (v4)'], ['v5', 'v5']], when: E('irodori'), say: 'v5 기본·고속 모두 v5를 선택하세요. 말 중간 감정은 영어 태그로 전달해요. 설명으로 새 목소리를 만들 때는 기본판을 실행하세요. 저장한 목소리는 고속판에서도 쓸 수 있어요.' },
    { id: 'iroModel', n: '모델 이름', k: 'text', v: 'irodori-tts', when: E('irodori') },
    { id: 'gemVia', n: '연결 방식', k: 'seg', v: 'studio', o: [['studio', 'AI Studio'], ['vertex', 'Vertex'], ['openrouter', 'OpenRouter']], when: E('gemini'),
      unders: { studio: 'AI Studio 키로 Google에 바로 보내요.', vertex: 'Google Cloud 서비스 계정으로 Vertex AI에 보내요.', openrouter: 'OpenRouter 키로 보내요. 목소리 만들기 · 목록 받기는 안 되고, 기본 목소리 이름(Kore 같은)으로 읽어요.' } },
    { id: 'gemKey', n: '키', k: 'key', v: 0, when: [E('gemini'), ['gemVia', ['studio']]], old: 'Gemini API Key (AI Studio)' },
    { id: 'gemRouterKey', n: 'OpenRouter 키', k: 'key', v: 0, when: [E('gemini'), ['gemVia', ['openrouter']]], note: 'Fish와 같은 키' },
    { id: 'gemSa', n: '서비스 계정 JSON', k: 'area', v: '', when: [E('gemini'), ['gemVia', ['vertex']]] },
    { id: 'gemLoc', n: 'Vertex 지역', k: 'text', v: 'global', when: [E('gemini'), ['gemVia', ['vertex']]] },
    { id: 'gemModel', n: '모델', k: 'text', v: 'gemini-3.8-flash-tts', ph: 'gemini-3.8-flash-tts', when: E('gemini') },
    { id: 'gemVoice', n: '기본 목소리', k: 'text', v: '', ph: 'Kore', when: E('gemini') },
    // Qwen3-TTS · VOICEVOX: the one-click packs' servers on this PC (oneclick/qwen3-tts, oneclick/voicevox).
    { id: 'qwUrl', n: '서버 주소', k: 'text', v: 'http://127.0.0.1:8089', ph: 'http://127.0.0.1:8089', when: E('qwen3'), say: 'start-qwen3-tts.bat을 켠 PC의 주소예요. 같은 PC면 그대로 두면 돼요.' },
    { id: 'qwModel', n: '모델', k: 'seg', v: '1.7b', o: [['1.7b', '1.7B'], ['0.6b', '0.6B']], when: E('qwen3'),
      unders: { '1.7b': '대사마다 말투 · 감정을 지시할 수 있고, 설명으로 목소리를 만들어요. 그래픽카드 메모리 6GB 이상.', '0.6b': '가볍고 빨라요. 기본 목소리와 복제 목소리로만 읽어요 (감정 지시 · 목소리 만들기 없음).' } },
    { id: 'qwVoice', n: '기본 목소리', k: 'text', v: '', ph: '목소리 ID', when: E('qwen3'), say: '지정한 목소리가 없는 대사는 건너뛰어요.' },
    { id: 'vvUrl', n: '엔진 주소', k: 'text', v: 'http://127.0.0.1:50021', ph: 'http://127.0.0.1:50021', when: E('voicevox'), say: 'start-voicevox.bat을 켠 PC의 주소예요. 일본어만 읽어서 대사를 일본어로 옮겨 보내요.' },
    { id: 'vvVoice', n: '기본 목소리', k: 'text', v: '', ph: '스타일 번호 (비우면 목록의 첫 목소리)', when: E('voicevox') },
    { id: 'vvTerms', n: '캐릭터마다 이용 약관이 있어요', k: 'info', when: E('voicevox'), say: '공개할 때는 「VOICEVOX:캐릭터 이름」을 적어야 하고, R-18 이용을 막은 캐릭터도 있어요 (雨晴はう, 春歌ナナ 등). 쓰기 전에 캐릭터별 규약을 확인하세요.' },
    { id: 'elKey', n: '키', k: 'key', v: 0, when: E('elevenlabs'), old: 'ElevenLabs API Key' },
    { id: 'elModel', n: '모델', k: 'sel', v: 'eleven_v4', o: [['eleven_v4', 'v4 · 감정 태그 (추천)'], ['eleven_v4_turbo', 'v4 Turbo · 빠름'], ['eleven_v3', 'v3 · 감정 태그'], ['eleven_multilingual_v2', 'Multilingual v2 · 태그 없음'], ['eleven_flash_v2_5', 'Flash v2.5 · 가장 빠름'], ['custom', '직접 적기']], on: ['custom'], when: E('elevenlabs'),
      say: 'v4 · v3는 [whispers] [sighs] 같은 감정 태그로 연기해요. ElevenLabs는 v4를 권해요.', kids: [{ id: 'elModelName', n: '모델 이름', k: 'text', v: '' }] },
    { id: 'elStability', n: '감정 폭', k: 'seg', v: '', o: [['', '목소리대로'], ['0.3', '크게'], ['0.5', '보통'], ['0.8', '차분하게']], when: E('elevenlabs'),
      say: '크게일수록 대사마다 감정이 크게 바뀌고, 차분할수록 고르게 읽어요 (stability). 목소리대로는 ElevenLabs에서 그 목소리에 정해 둔 대로예요.' },
    { id: 'elVoice', n: '기본 목소리', k: 'text', v: '', ph: 'voice ID', when: E('elevenlabs') },
    // What was under 고급, in the open: the sheet is short, and a fold over three rows only hid them. Fish's address
    // is no row: the plugin knows it (and goes to OpenRouter's own when 거쳐 가는 곳 says so).
    { id: 'iroFormat', n: '파일 형식', k: 'seg', v: 'mp3', o: [['mp3', 'mp3'], ['wav', 'wav']], when: E('irodori'), old: '출력 형식' },
    { id: 'gemPersona', n: '성격을 말투에 담기', k: 'sw', v: true, when: E('gemini'), old: '캐릭터 특징을 말투에 반영' },
    { id: 'gemAssign', n: '새 인물 목소리', k: 'sel', v: 'design', o: [['design', '특징에 맞춰 만들기'], ['embedding', '목록에서 바로'], ['list', '고르는 모델로']], when: E('gemini'), old: '새 화자의 목소리' },
    // Who speaks a line with no voice is chosen in the voice list's 기본 목소리 tab (a woman's, a man's, the narration).
    { id: 'ttsDefaultsLink', n: '기본 목소리', k: 'nav', open: 'voices', note: '목소리 › 기본 목소리', say: '목소리를 정하지 않은 대사를 누가 읽을지는 목소리 목록의 「기본 목소리」 탭에서 여자 · 남자 · 나레이션으로 정해요.' },
  ] }];
  // The engines' own default-voice rows step back: the voice list's 기본 목소리 tab chooses from the list (what is typed here stays the last fallback).
  for (const row of SHEETS.tts.sections[0].rows) if (['iroVoice', 'gemVoice', 'qwVoice', 'vvVoice', 'elVoice'].includes(row.id)) row.hide = true;
  /* 소리 › 읽지 않을 것 › 고급: 다른 모듈이 글에 남기는 표시(음량모듈의 SD(18): …)를 줄을 나누기 전에 뺀다 (domain/tts/line-rules.ts) */
  AREAS.sound.sections.find(sec => sec.t === '읽지 않을 것').adv.push({ n: '빼고 읽을 정규식', k: 'area', v: '', ph: '한 줄에 하나 · 패턴, 또는 패턴 => 바꿀 말',
    say: '다른 모듈이 글에 남기는 표시를 읽기 전에 빼요. 한 줄에 하나씩 정규식을 적어요. 「패턴」이면 맞는 곳을 지우고, 「패턴 => 바꿀 말」이면 바꿔요($1도 돼요). 소리 · 번역 · 채팅의 ▶ · 옴니 뷰어 자막에 다 적용돼요. 틀린 줄은 건너뛰어요.' });
  /* 기본 목소리만 쓰기 (domain/tts/default-slots.ts): 새 인물의 목소리를 모델이 고르지 않는다. 기본 목소리 탭에 성별 · 나이 · 성격 48칸이 생기고, 대사 앞 이모지 두 개가 가리키는 칸의 목소리로 읽는다 */
  AREAS.sound.sections.find(sec => sec.t === '새 인물의 목소리').rows.push({ n: '기본 목소리만 쓰기', k: 'sw', v: false,
    say: '새 인물의 목소리를 모델이 고르지 않아요. 목소리 › 기본 목소리 탭에 성별 · 나이 · 성격별 48칸이 생기고, 대사 앞 이모지 두 개에 맞는 칸의 목소리로 읽어요. 이름 없는 인물은 이모지만으로 말해요. JEV · 임베딩 · 글 모델을 부르지 않고, 위의 고르는 방법은 쓰이지 않아요. Fish는 처음 켜면 프리셋으로 채워요. Irodori와 Qwen3-TTS는 아래 버튼으로 만들 수 있어요. 비어 있는 칸은 여 · 남 기본 목소리로 읽어요.',
    kids: [{ n: '48칸 고르기', k: 'nav', open: 'voices', arg: '기본 목소리', note: '목소리 › 기본 목소리' },
      { n: '빈 칸 채우기', k: 'btn', o: [['기본 목소리 48종 만들기']], when: ['dfvMake', ['1']],
        say: '성별 · 나이 · 성격이 맞는 기존 기본 세트를 먼저 쓰고 부족한 목소리를 서버에서 만들어요. 직접 고른 칸은 유지해요. 한 칸씩 저장하며, 다시 누르면 현재 목소리까지 만들고 멈춰요. 나중에 이어서 만들 수 있어요. Irodori V5는 일반판에서 만든 뒤 같은 목소리 폴더를 쓰는 고속판에서도 재생할 수 있어요.' },
      // 프리셋으로 채우기 (ui2/default-voices.ts): Fish only, the sample voices being Fish's.
      { n: '빈 칸', k: 'btn', o: [['프리셋으로 채우기']], when: ['dfvFill', ['1', 'undefined']],
        say: '비어 있는 칸마다 기본 Fish 프리셋에서 성별 · 나이 · 성격이 가장 가까운 목소리를 넣어요. 이미 고른 칸은 그대로 둬요. 가까운 프리셋이 없는 칸은 비워 두고 알려 줘요.' },
      // 목소리를 정한 캐릭터도 (tts defaultOverCard, default-slots.ts cardVoiceAside): 카드의 목소리 대신 그 캐릭터 칸의 목소리. 카드의 목소리는 지우지 않는다
      { n: '목소리를 정한 캐릭터도', k: 'sw', v: false,
        say: '켜면 캐릭터 탭에서 목소리를 정해 둔 캐릭터도 기본 목소리로 읽어요. 어느 칸인지는 대사 앞 이모지로 줄마다 골라요. 이모지가 없는 줄은 그 캐릭터의 앞 줄 이모지를 따르고, 그것도 없으면 캐릭터에 적힌 성별 · 태그를 봐요. 맞는 칸과 여 · 남 기본 목소리가 다 비어 있으면 캐릭터의 목소리로 읽어요. 나레이션 · 혼잣말은 그대로예요. 정해 둔 목소리는 안 지워져서, 끄면 다시 그 목소리로 읽어요.' }] });
  // 기본 목소리 (ui2/default-voices.ts): 프리셋 = 48칸을 기본 프리셋으로 되돌리기(먼저 묻는다), 내보내기 · 불러오기 = 칸마다의 목소리를 파일로.
  // 넷째 값은 버튼이 하는 일의 이름: 같은 창의 「파일로」 줄도 내보내기 · 불러오기라서 글자만으로는 가릴 수 없다.
  SHEETS['menu:목소리'].sections[0].rows.splice(-1, 0, { n: '기본 목소리', k: 'btn', o: [['프리셋', '', '', '기본 목소리 프리셋'], ['내보내기', '', '', '기본 목소리 내보내기'], ['불러오기', '', '', '기본 목소리 불러오기']], inline: true,
    // inline: three short buttons fit beside the name on a phone too, as 파일로's two do under it.
    say: '기본 목소리 칸(여 · 남 · 나레이션과 48칸)에 넣어 둔 목소리예요. 프리셋은 48칸을 기본 Fish 프리셋으로 되돌려요. 내보내기 · 불러오기는 칸마다의 목소리를 파일 하나로 옮겨요.' });
  /* 기본 목소리 (목소리 목록의 기본 목소리 탭): 쓰는 엔진의 목록에서 고른다. 성별이 남자인 캐릭터는 남자 기본, 나머지는 여자 기본, 나레이션은 나레이션 카드 (ui2/default-voices.ts) */
  // No section of its own in 소리: the voice list's 기본 목소리 tab holds the three slots, and a tile opens this sheet.
  SHEETS.defVoice = { title: arg => arg, sub: '바로 저장', foot: [['▶ 듣기', 'pri'], ['비우기', 'bad']], sections: [{ t: '', rows: [
    { n: '리롤', k: 'btn', o: [['이 칸만 새로 만들기']], when: ['dfvRoll', ['1']], say: '새 목소리를 만들어 이 칸에만 적용해요. 이전 목소리는 목록에 남아요.' },
    { id: 'dfvPick', n: '목소리', k: 'nav', open: 'voices', say: '누르면 목소리 목록이 열려요. 카드를 누르면 그 목소리로 정해요. 엔진마다 따로 기억해요.' },
    // Fish: the voice straight from its fish.audio link or id (ui2/default-voices.ts slotFromFish), and the link to its page.
    { id: 'dfvSource', n: '가져올 곳', k: 'text', v: '', ph: 'Fish 목소리 ID나 fish.audio 링크', when: ['dfvFish', ['1']], say: 'fish.audio 링크나 목소리 ID를 붙여 넣으면 바로 이 칸의 목소리가 돼요. 목록에 없는 목소리면 목록에도 넣어요. 칸을 벗어나거나 Enter를 누르면 적용돼요.' },
  ] }, { t: '이 목소리로 읽을 때', rows: [
    // How the slot's voice reads (src/ui2/default-voices.ts): a character's own setting, where it has one, wins.
    { id: 'dfvRate', n: '빠르기', k: 'sel', v: '', o: [['', '전체 설정대로']], say: '이 목소리로 읽을 때의 빠르기예요. 캐릭터가 따로 정한 빠르기가 있으면 그걸 써요.' },
    { id: 'dfvLanguage', n: '번역', k: 'sel', v: '', o: [['', '전체 설정대로'], ['original', '안 함'], ['ja', '일본어'], ['en', '영어'], ['ko', '한국어']], say: '이 목소리로 읽는 대사를 이 말로 옮겨 읽어요. 캐릭터가 따로 정한 번역이 있으면 그걸 써요.' },
    { id: 'dfvModel', n: '목소리 모델', k: 'sel', v: '', o: [['', '전체 설정대로'], ['s3-pro', 's3-pro'], ['s3-pro-free', 's3-pro-free'], ['s2.1-pro', 's2.1-pro'], ['s2-pro', 's2-pro'], ['s1', 's1'], ['drama-3', 'drama-3']], when: ['dfvFish', ['1']], say: 'Fish Audio로 읽을 때 쓰는 모델이에요.' },
  ] }] };
  // The voice list's fourth tab: the three slots as tiles (and the 48 kinds while 기본 목소리만 쓰기 is on).
  SHEETS.voices.lib.scope = ['전체', '여', '남', '기본 목소리', '폴더별'];
  SHEETS.voices.lib.noAdd = [3];
  // Three tabs: 전체 (전체 · 폴더별), 기본 목소리 (the slots beside 전체), 성별 (여 · 남). The numbers stay, so a tab's place
  // in code does not move.
  SHEETS.voices.lib.tabs = [{ of: [0, 4] }, { of: [3] }, { name: '성별', of: [1, 2] }];
  SHEETS.conn.sections = [{ t: '연결', rows: [
    { id: 'workSite', n: '서비스', k: 'sel', v: 'safe', slots: ['booru'], o: [['safe','Safebooru'],['dan','Danbooru'],['gel','Gelbooru']], unders: {
      safe: '기본 서비스예요. API 키 없이 미리보기와 태그 보완을 쓸 수 있어요.',
      dan: 'Danbooru 로그인 이름과 API 키를 넣어 주세요.',
      gel: 'Gelbooru 계정의 숫자 ID와 API 키를 넣어 주세요.' }, say: '선택한 사이트에 캐릭터 태그를 보내 일반 등급 그림과 태그를 찾아요. 작품명·캐릭터 이름 검색은 기존 작품 DB와 임베딩을 써요. 계정 정보는 이 기기에만 저장해요.' },
    { id: 'workDanLogin', n: '로그인 이름', k: 'text', v: '', slots: ['booru'], when: ['workSite',['dan']] },
    { id: 'workDanKey', n: 'Danbooru API 키', k: 'key', v: 0, slots: ['booru'], when: ['workSite',['dan']] },
    { id: 'workGelId', n: '사용자 ID', k: 'text', v: '', ph:'숫자만', slots: ['booru'], when: ['workSite',['gel']] },
    { id: 'workGelKey', n: 'Gelbooru API 키', k: 'key', v: 0, slots: ['booru'], when: ['workSite',['gel']] },
    { id: 'sfxKey', n: 'ElevenLabs 키', k: 'key', v: 0, slots: ['sfxgen'], old: 'ElevenLabs API Key · 효과음·BGM 생성' },
    { id: 'jevSite', n: '서비스', k: 'sel', v: 'openrouter', o: [['openrouter', 'OpenRouter'], ['typesafe', 'TypeSafe 공식'], ['custom', '직접 적기']], slots: ['jev'], old: '연결 사이트' },
    { id: 'jevModel', n: '모델 이름', k: 'text', v: 'typesafe/jev-1.13', slots: ['jev'] },
    { id: 'jevKey', n: '키', k: 'key', v: 0, slots: ['jev'] },
    { id: 'embSite', n: '서비스', k: 'sel', v: 'openrouter', o: [['openai', 'OpenAI'], ['voyage', 'Voyage'], ['openrouter', 'OpenRouter'], ['openai_compat', 'OpenAI 호환'], ['lmstudio', 'LM Studio · 내 컴퓨터'], ['ollama', 'Ollama · 내 컴퓨터'], ['custom', '직접 적기']], slots: ['embed'], old: '제공자' },
    { id: 'embModel', n: '모델 이름', k: 'text', v: 'openai/text-embedding-3-small', slots: ['embed'] },
    { id: 'embKey', n: '키', k: 'key', v: 0, slots: ['embed'] },
    { id: 'trNone', n: '지금 번역 방식은 키가 필요 없어요', k: 'info', slots: ['trans'], when: ['trProvider', ['off', 'google-free']] },
    { id: 'trGoogle', n: 'Google Cloud 키', k: 'key', v: 0, slots: ['trans'], when: ['trProvider', ['google']] },
    { id: 'trDeepl', n: 'DeepL 키', k: 'key', v: 0, slots: ['trans'], when: ['trProvider', ['deepl']] },
    { id: 'trPlan', n: 'DeepL 요금제', k: 'seg', v: 'pro', o: [['free', 'API Free'], ['pro', 'API Pro']], slots: ['trans'], when: ['trProvider', ['deepl']] },
    { id: 'trLlm', n: '번역하는 글 모델', k: 'nav', open: 'llm', slots: ['trans'], when: ['trProvider', ['llm']] },
  ], adv: [
    { id: 'jevUrl', n: '주소', k: 'text', v: 'https://openrouter.ai/api/alpha/decisions', slots: ['jev'], old: '요청 URL' },
    { id: 'jevFormat', n: '요청 형식', k: 'sel', v: 'openrouter', o: [['openrouter', 'OpenRouter Decisions'], ['typesafe', 'TypeSafe System One']], slots: ['jev'], old: 'API 형식' },
    { id: 'embUrl', n: '주소', k: 'text', v: '', ph: '비우면 서비스의 기본 주소', slots: ['embed'] },
  ] }];
}
/* 프롬프트 시트: 연 줄이 가리키는 글 하나를 고친다. '묶음'은 메인 태거 노트의 프리셋이었으므로 여기서는 뺀다 */
SHEETS.prompt.sections[0].rows = SHEETS.prompt.sections[0].rows.filter(row => row.n !== '묶음');
/* 설정 묶음: 새로 · 복제는 이름이 있어야 한다. 이름 칸을 목록 바로 아래에 둔다 */
{
  const rows = AREAS.manage.sections.find(sec => sec.t === '설정 묶음').rows;
  rows.splice(1, 0, { n: '새 묶음 이름', k: 'text', v: '', ph: '새로 · 복제할 때 쓸 이름' });
}
/* 소리 편집 시트: 새 소리는 주소 · 내 파일 · 만들기 가운데 하나로 넣고(넣기), 있는 소리는 그 자리에서 고친다.
   clipNew · clipShows · clipKind는 플러그인이 알려 준다 (껍데기만 열면 '있는 소리 고치기' 모습) */
SHEETS.clip.sections = [{ t: '소리', rows: [
  { id: 'clipFrom', n: '가져올 곳', k: 'seg', v: 'url', o: [['url', '주소'], ['file', '내 파일'], ['eleven', '만들기']], when: ['clipNew', ['1']], old: '등록 방식' },
  { id: 'clipUrl', n: '주소', k: 'text', v: '', ph: 'https://… · 음악은 유튜브 링크도', when: ['clipShows', ['link']], old: '오디오 파일 주소' },
  { id: 'clipPick', n: '파일', k: 'btn', o: [['파일 고르기']], when: ['clipShows', ['file']], old: '파일 (mp3 · wav · ogg · m4a · flac · webm)' },
  { id: 'clipPrompt', n: '만들 소리 설명', k: 'area', v: '', when: ['clipShows', ['eleven']], old: '만들 효과음 설명' },
  { id: 'clipSeconds', n: '길이', k: 'num', v: 0, min: 0, max: 30, step: 0.5, unit: '초', when: ['clipShows', ['eleven']], old: '길이 (초 · 0이면 자동)' },
  { n: '이름', k: 'text', v: '' }, { n: '느낌', k: 'text', v: '', ph: 'calm, rain', old: '태그' }, { n: '어울리는 상황', k: 'text', v: '', old: '상황' },
  { id: 'clipFolder', n: '폴더', k: 'sel', v: '', o: [['', '미분류']] },
  { id: 'clipWords', n: '이 낱말이 나오면', k: 'text', v: '', ph: '쾅, 펑', when: ['clipKind', ['sfx']], old: '용어집 단어' },
] }];
/* 스타일 편집 시트: 고급의 값은 비워 두면 그림 설정을 따른다 (1.x와 같다) */
{
  const [basic, pics] = SHEETS.style.sections;
  Object.assign(basic.rows.find(row => row.n === '모델'), { id: 'styFamily', o: [['v4', 'NAI4'], ['v5', 'NAI5']] });
  // The style's own picture: NAI4.5 sends it as a Vibe; NAI5 has no Vibe, so the same picture goes as a Precise
  // Reference of the art style (services/generation.ts). One stored picture, named by what it does for the model.
  const vibe = pics.rows.find(row => row.n === 'Vibe 그림');
  Object.assign(vibe, { when: ['styFamily', ['v4']], say: '이 스타일로 그릴 때 Vibe로 보내는 그림이에요. 「모든 그림에」의 Vibe 대신 들어가고, 정밀 참고가 있으면 빠져요.' });
  pics.rows.push({ n: '그림체 그림', k: 'img', when: ['styFamily', ['v5']], old: 'Vibe Transfer', say: 'NAI5에는 Vibe가 없어서, 이 그림을 정밀 참고(그림체만)로 보내요. 이 스타일로 그릴 때마다 1장이에요.' });
  basic.adv = [
    { n: 'Steps', k: 'text', v: '', ph: '그림 설정대로' },
    { n: '샘플러', k: 'sel', v: '', o: [['', '그림 설정대로'], ...[["k_euler_ancestral","Euler Ancestral"],["k_euler","Euler"],["k_dpmpp_2s_ancestral","DPM++ 2S Ancestral"],["k_dpmpp_2m_sde","DPM++ 2M SDE"],["k_dpmpp_2m","DPM++ 2M"],["k_dpmpp_sde","DPM++ SDE"]]] },
    { n: '스케줄', k: 'sel', v: '', o: [['', '그림 설정대로'], ...[["karras","karras"],["native","native"],["exponential","exponential"],["polyexponential","polyexponential"]]] },
    { n: '가이던스', k: 'text', v: '', ph: '그림 설정대로' }, { n: '리스케일', k: 'text', v: '', ph: '그림 설정대로' },
  ];
}
/* 목소리 편집 시트: 성별은 1.x의 세 값. 설명으로 목소리를 만드는 일은 엔진마다 달라 그 엔진의 화면에 남긴다 */
{
  const rows = SHEETS.voice.sections[0].rows;
  rows.find(row => row.n === '성별').o = [['female', '여'], ['male', '남'], ['unknown', '미정']];
  // 정보 채우기 reads Fish's own record of a voice: no other engine has one, so the button is Fish's alone (vocFish).
  Object.assign(rows.find(row => row.k === 'btn'), { o: [['정보 채우기']], when: ['vocFish', ['1']] });
  // What the voice is found by is named by the engine in use (the plugin sets the name and its example: vocSource).
  Object.assign(rows.find(row => row.n === '가져올 곳'), { id: 'vocSource' });
}
/* 낱말 묶음 시트: 낱말 몇 개와 그 낱말이 내는 효과음 하나. (껍데기는 소리 편집 시트를 빌려 썼는데, 묶음은 소리가 아니다) */
SHEETS.term = { sub: '바로 저장', foot: [['▶ 듣기', 'pri'], ['삭제', 'bad']], sections: [{ t: '묶음', rows: [
  { n: '쓰기', k: 'sw', v: true, old: '이 묶음 사용' },
  { n: '낱말', k: 'text', v: '쾅, 펑', ph: '쾅, 펑', old: '용어 칩 · 용어 추가' },
  { id: 'termSfx', n: '효과음', k: 'sel', v: '', o: [['', '고르지 않음'], ['a', '폭발'], ['b', '문 닫힘']], old: '효과음 고르기' },
] }] };
SHEETS.words.lib.sheet = 'term';
/* 목록의 ⋯: 내보내기 · 불러오기를 그 자리에서 (관리 › 백업으로 보내지 않는다). 파일이 없는 목록(갤러리는 ZIP이 따로, 배경, 낱말)은 줄을 뺀다 */
for (const [key, def] of Object.entries(SHEETS)) if (key.startsWith('menu:')) {
  const rows = def.sections[0].rows, at = rows.findIndex(row => row.n === '내보내기 · 불러오기');
  if (at < 0) continue;
  if (['menu:스타일', 'menu:캐릭터', 'menu:목소리', 'menu:음악', 'menu:효과음'].includes(key)) rows[at] = { n: '파일로', k: 'btn', o: [['내보내기'], ['불러오기']], say: key === 'menu:캐릭터' ? '고른 캐릭터를 목소리 카드 · 감정 그림 · 대표 그림과 같이 파일 하나로 옮겨요. 봇을 다시 불러오거나 다른 기기로 옮길 때 써요.' : '이 목록만 파일로 내보내거나, 파일에서 더해요.' };
  else rows.splice(at, 1);
}
/* 캐릭터 시트 · 외형과 옷: 옷은 옷만이 아니라 생김새 전부다. 생김새와 입는 것의 모든 줄은 '지금 옷'에서 고른 옷의 것이다.
   기본 옷이 아닌 옷에서 [base]는 '기본 옷과 같게'라는 뜻. 머리는 색과 모양 두 칸, 키와 나이는 글자 칸(170cm, tall · [base]) */
{
  const [looks, wear] = SHEETS.char.tabs;
  const [basic, body] = looks.sections;
  basic.rows.find(row => row.n === '성별').o = [['girl', '여'], ['boy', '남'], ['other', '기타'], ['', '미정']];
  basic.rows.find(row => row.n === '쓰는 곳').o = [['session', '이 채팅'], ['global', '전역 캐릭터']];
  const SAME = ['[base]', '기본 옷과 같게'];
  body.rows = [
    { n: '머리 색', k: 'text', v: 'black hair', ph: 'black hair', old: '머리' }, { n: '머리 모양', k: 'text', v: 'short hair, bangs', ph: 'short hair, bangs', old: '스타일' },
    { n: '눈', k: 'text', v: 'amber eyes', old: '눈색·눈 형태' }, { n: '얼굴', k: 'text', v: '', old: '얼굴 특징' },
    { n: '키', k: 'text', v: '162', ph: '170 또는 170cm, tall' }, { n: '나이', k: 'text', v: '24', ph: '24' },
    { n: '가슴', k: 'sel', v: '', o: [['', '안 정함'], ['flat chest', 'flat chest'], ['small breasts', 'small breasts'], ['medium breasts', 'medium breasts'], ['large breasts', 'large breasts'], ['huge breasts', 'huge breasts'], ['gigantic breasts', 'gigantic breasts'], SAME], free: 'perky breasts' },
    body.rows.find(row => row.k === 'btn'),
  ];
  Object.assign(body.adv.find(row => row.n === '성기'), { o: [['', '없음'], ['small penis', 'small penis'], ['penis', 'penis'], ['huge penis', 'huge penis'], ['gigantic penis', 'gigantic penis'], SAME], free: 'large penis, veiny penis' });
  const pick = wear.sections[0].rows;
  pick.splice(1, 0, { n: '옷 이름', k: 'text', v: 'default', ph: '글자 · 숫자 · _ · -', old: '코스튬 이름' });
}
/* 그림 › 닮게 그리기 › 고급: 모든 그림에 쓰는 그림 두 장. 각 그림 아래에 그 그림의 숫자가 온다.
   (껍데기의 Vibe 스위치는 1.x에서도 아무것도 저장하지 않았다: 그림이 있으면 켜진 것이다) */
{
  const row = AREAS.draw.sections.find(sec => sec.t === '닮게 그리기').rows.find(one => one.n === '캐릭터마다 참고 그림 쓰기');
  row.id = 'charRef';
  // Vibe는 그림의 분위기만 닮는다: 무엇을 닮게 할지는 Image일 때만 고른다
  Object.assign(row.kids.find(one => one.n === '무엇을 닮게'), { n: '닮게 할 것', k: 'togs', v: 'cos', o: [['c', '인물'], ['o', '옷'], ['s', '그림체']], when: ['charRef', ['image']] });
}
/* 갤러리 ⋯ 「크게 보기」(1버전의 보통 / 크게 썸네일): 2.0의 타일은 한 크기라 할 일이 없는 줄이었다. 그림 하나를 크게 보는 건 선택 줄에 있다 */
SHEETS['menu:갤러리'].sections[0].rows = SHEETS['menu:갤러리'].sections[0].rows.filter(row => row.n !== '크게 보기');
/* 캐릭터 목록을 두는 곳: 봇 로어북 / 플러그인 저장소. 바꾸면 모든 봇의 목록을 한 번 옮긴다 */
for (const sec of SHEETS['menu:캐릭터'].sections) for (const row of sec.rows) if (row.n === '저장하는 곳') Object.assign(row, { id: 'rosterStore', v: 'lorebook', o: [['lorebook', '로어북'], ['plugin', '플러그인']] });
/* 저장하는 곳 바로 아래: 안 쓰는 기억 정리 (관리 › 백업의 「안 쓰는 캐릭터 기억」과 같은 시트). 옮긴 뒤 남은 옛 사본도 여기서 지운다 */
for (const sec of SHEETS['menu:캐릭터'].sections) { const at = sec.rows.findIndex(row => row.id === 'rosterStore'); if (at >= 0) sec.rows.splice(at + 1, 0, { id: 'rosterClean', n: '안 쓰는 기억 정리', k: 'nav', note: '정리', open: 'orphans', old: '고아 메모리 정리', say: '플러그인 저장소에서 주인이 없어진 것(없어진 봇의 캐릭터 · 폴더, 없어진 인물의 그림 기록)만 한 번에 지워요. 봇 로어북은 건드리지 않아요. 지우기 전에 봇이 정말 없어졌는지 다시 확인해요.' }); }
/* 소리 › 효과음 표시 모양: 소리 낱말을 감싸는 앞뒤 글자 (§쾅§). 글에 이 모양으로 적힌 낱말이 효과음으로 읽힌다 */
SHEETS.marks = { title: () => '효과음 표시 모양', sub: '바로 저장', sections: [{ t: '소리 낱말을 감싸는 글자', rows: [
  { id: 'markOpen', n: '앞 글자', k: 'text', v: '§', ph: '§' }, { id: 'markClose', n: '뒤 글자', k: 'text', v: '§', ph: '§' },
] }] };
for (const sec of AREAS.sound.sections) for (const row of [...(sec.rows || []), ...(sec.adv || [])]) if (row.n === '효과음 표시 모양') row.open = 'marks';
/* 캐릭터 ⋯ › 모델에게 만들게 하기: 설명을 적으면 글 모델이 외형을 써서 지금 보는 목록(이 채팅 / 전역)에 더한다 */
// 캐릭터 › 다른 채팅: another bot's roster without opening that bot's chat (its chats as tiles, then its people).
AREAS.chars.lib.scope = ['이 채팅', '전역 캐릭터', '다른 채팅'];
/* 그림 › 무엇을 참고할까 › 고급: 1.x의 에셋 태깅 세 스위치. 봇 에셋 그림의 NovelAI 정보로 외형 없는 인물을 채우고,
   그걸 메인 태깅 한 번에 같이 할지(꺼면 따로 먼저), 메타데이터 없는 그림은 「그림 보고 외형 읽기」 모델로 따로 볼지 */
{
  const sec = AREAS.draw.sections.find(one => one.t === '무엇을 참고할까');
  sec.adv.push({ id: 'assetTags', n: '에셋 태깅', k: 'sw', v: true, old: '에셋 태깅', say: '봇 에셋 그림에 든 NovelAI 정보로, 외형이 비어 있는 인물의 외형을 채워요.', kids: [
    { id: 'assetInline', n: '메인 태깅에 포함', k: 'sw', v: true, old: '에셋태깅 메인태깅에 포함', say: '켜면 메인 태깅 한 번에 같이 해요(모델 호출이 하나 적어요). 끄면 외형을 따로 먼저 채운 뒤 메인 태깅을 해요.' },
    { id: 'assetVision', n: '그림은 따로 읽기', k: 'sw', v: false, old: '이미지는 분기해서 하기', say: '메타데이터가 없는 그림은 API 연결 › 글 모델 › 「그림 보고 외형 읽기」 모델에 보내 읽어요. 그만큼 호출이 늘어요.' },
  ] });
}
SHEETS.charMake = { title: () => '모델에게 만들게 하기', sections: [{ t: '어떤 캐릭터', rows: [
  { id: 'charAsk', n: '설명', k: 'area', v: '', ph: '예: 린의 언니. 20대 중반, 검은 단발, 정장 차림' },
] }], foot: [['캐릭터 만들기', 'pri']] };
/* 캐릭터 › 폴더: 한 번 누르면 고르고(아래 줄에 수정 · 들어가기 · 복제 · 삭제), 고른 채로 한 번 더 누르면 들어간다.
   수정은 1.x의 폴더 설정: 메모(글 모델이 새 인물을 넣을 폴더를 고르는 기준)와 폴더 사람 모두에게 붙는 공통 태그 */
SHEETS.charFolder = { title: arg => arg, sub: '바로 저장', sections: [
  { t: '폴더', rows: [
    { id: 'cfdName', n: '이름', k: 'text', v: '' },
    { id: 'cfdMemo', n: '폴더 메모', k: 'area', v: '', ph: '예: 학생회 사람들 · 린의 반 친구들', say: '누가 이 폴더에 들어가는지 적어요. 메모가 있는 폴더만 글 모델이 보고, 새 인물을 맞는 폴더에 넣어요.' },
    { id: 'cfdStore', n: '저장하는 곳', k: 'seg', v: '', o: [['', '설정대로'], ['plugin', '플러그인 저장소']], say: '이 폴더 사람만 봇의 로어북 대신 플러그인 저장소에 둘 수 있어요.' },
  ] },
  { t: '폴더 공통 태그', rows: [
    { id: 'cfdInfo', n: '여기 적은 태그는 폴더 안 모든 캐릭터를 그릴 때 덧붙여요. 캐릭터 자체는 바뀌지 않아서, 폴더에서 빼면 원래대로예요.', k: 'info' },
    { id: 'cfdAppearance', n: '외형 태그', k: 'area', v: '', ph: '예: school uniform, same art style' },
    { id: 'cfdHairColor', n: '머리 색', k: 'text', v: '' }, { id: 'cfdHairStyle', n: '머리 모양', k: 'text', v: '' },
    { id: 'cfdEyeColor', n: '눈', k: 'text', v: '' }, { id: 'cfdHeight', n: '키', k: 'text', v: '' }, { id: 'cfdAge', n: '나이', k: 'text', v: '' },
    { id: 'cfdAttire', n: '윗옷', k: 'text', v: '' }, { id: 'cfdBottoms', n: '아래옷', k: 'text', v: '' }, { id: 'cfdAccessories', n: '소품 · 무기', k: 'text', v: '' },
  ] },
] };
/* 캐릭터 ⋯ › 로어북 관리 및 가져오기: 봇 로어북 항목을 타일로. 「캐릭터 로어」(인물 항목만 골라 둔 것: 스캔이 고르고, 손으로 넣고 뺀다)를
   관리하고, 고른 항목을 글 모델이 읽어 캐릭터로 만든다. 여러 개를 고르고, Shift+클릭은 그 사이를 전부 고른다 */
const loreTile = (title, keys, preview, on, mark) => `<button class="loretile${on ? ' on' : ''}" aria-pressed="${on}"><i class="check">${on ? '✓' : ''}</i><b>${title}</b>${keys ? `<span>${keys}</span>` : ''}<em>${preview}</em>${mark ? `<i class="mark${mark === '봇 설명' ? ' info' : ''}">${mark}</i>` : ''}</button>`;
SHEETS.charImport = { title: () => '로어북 관리 및 가져오기', html: () => `<p class="hint lorehelp"><b>캐릭터 로어</b>는 이 봇의 로어북에서 인물을 적은 항목만 골라 둔 것이에요. 그림 태그를 쓸 때 로어북은 이 항목들만 읽어요 (하나도 없으면 전부 읽어요).<br><b>스캔</b>은 글 모델이 제목을 보고 인물 항목을 골라 줘요. 「전체」에서 직접 넣고 뺄 수도 있어요.<br><b>가져오기</b>는 고른 항목을 글 모델이 읽어 이 채팅 캐릭터로 만들어요.</p><div class="seg loretabs"><button aria-pressed="false">캐릭터 로어 2</button><button aria-pressed="true">전체 4</button></div><div class="pickhead"><p class="hint">1개 고름 · Shift+클릭: 사이 전부</p><span class="pair"><button class="btn sm">스캔</button><button class="btn sm" aria-pressed="false">○ 전체 선택</button></span></div><div class="grid picks lore">${loreTile('봇 설명', '', '이 봇의 설명글을 읽어 캐릭터로 만들어요', false, '봇 설명') + loreTile('린', '린, Rin', '검은 단발에 교복을 입은 2학년. 말수가 적고 …', true, '캐릭터 로어') + loreTile('한진우', '진우, 선생님', '정장에 안경을 쓴 담임 교사 …', false, '캐릭터 로어') + loreTile('학원 규칙', '교칙', '교내에서는 휴대전화를 …', false, '') + loreTile('세계관', '', '가상의 항구 도시 …', false, '')}</div>`, foot: [['캐릭터 로어에 넣기'], ['고른 것 가져오기', 'pri']] };
/* 캐릭터 ⋯ › 페르소나에서 가져오기: Risu 페르소나를 사진 타일로, 여러 명 골라 글 모델이 캐릭터로 만든다 */
SHEETS.personaImport = { title: () => '페르소나에서 가져오기', html: () => `<p class="hint">고른 페르소나를 글 모델이 읽어 이 채팅 캐릭터로 만들어요 · 1명 고름</p><div class="grid picks tiles persona">${[['나', '대학생, 자취', 1], ['유저', '', 0], ['기사', '은빛 갑옷', 0]].map(([name, note, on]) => `<button class="item${on ? ' on' : ''}" aria-pressed="${!!on}"><span class="pic word"><i class="check">${on ? '✓' : ''}</i>${name.slice(0, 1)}</span><b>${name}</b>${note ? `<span>${note}</span>` : ''}</button>`).join('')}</div>`, foot: [['고른 것 가져오기', 'pri']] };
/* 캐릭터 ⋯ › 파일로 › 내보내기: 고른 캐릭터를 목소리 카드 · 감정 그림 · 그림과 같이 파일 하나로 */
const fileTile = (name, on, sub, tag) => `<button class="item${on ? ' on' : ''}" aria-pressed="${on}"><span class="pic word"><i class="check">${on ? '✓' : ''}</i>${tag ? '<i class="tag">있음</i>' : ''}${name.slice(0, 1)}</span><b>${name}</b>${sub ? `<span>${sub}</span>` : ''}</button>`, fileSw = (label, n, on) => `<div class="row"><div class="name"><span>${label}</span><em>${n}</em></div><div class="ctl"><button class="sw" role="switch" aria-checked="${on}"></button></div></div>`;
SHEETS.charExport = { title: () => '캐릭터 내보내기', html: () => `<p class="hint">이 채팅 캐릭터를 파일 하나로 내보내요 · 2/3명 고름</p><div class="headacts"><button class="btn sm">전부 고르기</button></div><div class="grid picks tiles">${fileTile('린', true) + fileTile('한진우', true) + fileTile('세나', false)}</div><p class="hint">같이 담을 것</p><div class="card">${fileSw('목소리 카드', '2장', true) + fileSw('감정 그림', '18장', true) + fileSw('대표 · 코스튬 그림', '5장', true)}</div>`, foot: [['파일로 내보내기', 'pri']] };
/* 캐릭터 ⋯ › 파일로 › 불러오기: 파일 속 캐릭터를 타일로, 고른 사람만 이 채팅이나 전역에 */
SHEETS.charFile = { title: () => '캐릭터 불러오기', html: () => `<p class="hint">omni-characters-3명.json · 린 봇에서 · 2026-12-03 · 3/3명 고름</p><div class="headacts"><button class="btn sm">전부 빼기</button></div><div class="grid picks tiles">${fileTile('린', true, '있음 · 바뀜 · 목소리 · 감정 12', true) + fileTile('한진우', true, '감정 6') + fileTile('세나', true, '')}</div><div class="card"><div class="row col"><div class="name"><span>어디로</span><em>같은 캐릭터는 파일 것으로 바뀌어요</em></div><div class="ctl"><div class="seg"><button aria-pressed="true">이 채팅</button><button aria-pressed="false">전역</button></div></div></div>${fileSw('목소리 카드', '1장', true) + fileSw('감정 그림', '18장', true) + fileSw('대표 · 코스튬 그림', '5장', true)}</div>`, foot: [['고른 캐릭터 불러오기', 'pri']] };
/* 캐릭터 ⋯ › 모델에게 맡기기: 말로 시키면 글 모델이 목록(이름표)만 먼저 보고, 필요한 캐릭터만 찾아 열어 본 뒤 바꿀 것을
   내놓는다 (폴더 나누기 · 이름 · 별칭 · 외형 · 옷 · 지우기). 대화처럼 이어 가고, 내놓은 것은 골라서 적용하고 되돌릴 수 있다 */
SHEETS.charAgent = { title: () => '모델에게 맡기기', chat: true,
  // The box itself is drawn in the footer (footHtml), so it stays under the talk; this row only gives it a store to be kept in.
  sections: [{ rows: [{ id: 'agentText', n: '시킬 말', k: 'area', v: '', when: ['agentBoxInBody', ['1']] }] }],
  html: () => `<div class="talk"><div class="cmsg me">작품별로 폴더를 만들어서 나눠 넣어 줘</div><p class="cstep">글 모델을 1번 불렀어요</p><div class="cmsg bot">작품 이름을 보고 폴더 두 개로 나눴어요.</div><div class="cplan"><p class="hint">2 / 2개 적용 · 누르면 빼요</p><div class="card lines"><button class="hit pick cur" aria-pressed="true"><i class="tick">✓</i><span>새 폴더 「귀멸의 칼날」 · 2명 넣기<em>시노부, 미츠리</em></span></button><button class="hit pick cur" aria-pressed="true"><i class="tick">✓</i><span>린 고치기<em>별칭  + 린짱</em></span></button></div><div class="tbtns"><button class="btn pri">고른 것 적용</button><button class="btn">버리기</button></div></div></div>`,
  footHtml: () => `<textarea class="field" rows="1" placeholder="예: 작품별로 폴더 나눠서 넣어 줘" data-in="agentText">${esc(V.agentText || '')}</textarea><button class="btn pri" data-act="${V.agentBusy === '1' ? '맡긴 일 멈추기' : '모델에게 보내기'}">${V.agentBusy === '1' ? '멈추기' : '보내기'}</button>`, footClass: 'chatfoot' };
SHEETS['menu:캐릭터'].sections[0].rows.splice(SHEETS['menu:캐릭터'].sections[0].rows.findIndex(row => row.n === '모델에게 만들게 하기') + 1, 0, { n: '모델에게 맡기기', k: 'nav', open: 'charAgent' });
for (const row of SHEETS['menu:캐릭터'].sections[0].rows) {
  if (row.n === '모델에게 만들게 하기') row.open = 'charMake';
  if (row.n === '로어북 관리 및 가져오기') row.open = 'charImport';
  if (row.n === '페르소나에서 가져오기') row.open = 'personaImport';
}
/* 목록 ⋯ › 모델에게 정리 맡기기: 말로 시키면(폴더 나누기 · 이름 · 태그 · 붙여 넣은 목록에서 추가) 정리안을 받아 고른 것만 적용한다 */
SHEETS.sort = { title: () => '모델에게 정리 맡기기', sections: [{ t: '무엇을 할까', rows: [
  { id: 'askInfo', n: '전체 42개 · 폴더 3개', k: 'info' },
  { id: 'askText', n: '요청', k: 'area', v: '', ph: '예: 분위기별로 폴더를 나누고 이름을 짧게' },
  { id: 'askSource', n: '붙여 넣을 자료', k: 'area', v: '', ph: '사이트에서 복사한 목록을 붙이면 그 안의 것을 더해요 (선택)', when: ['askHasSource', ['1']] },
] }], foot: [['정리안 받기', 'pri']] };
SHEETS.fishWelcome = { small: true, title: () => 'Fish Audio 목록을 불러올까요?', html: () => '<p class="hint">아직 목소리가 없어요. 플러그인에 저장된 Fish 목록에서 제외할 목소리를 고를 수 있어요. 나중에 목소리 더 보기에서도 불러올 수 있어요.</p>', foot: [['나중에'], ['목록 보기', 'pri']] };
SHEETS.fishImport = { title: () => 'Fish Audio 목록 불러오기', html: () => '', foot: [['취소'], ['목록 불러오기', 'pri']] };
SHEETS.sortPick = { title: () => '정리안', html: () => `<p class="hint">2 / 3개 적용 · 누르면 빼요</p><div class="card lines"><button class="hit cur">차분한 소녀 03 → 소녀 · 차분</button><button class="hit cur">비 오는 밤 → 폴더 「잔잔」</button><button class="hit">새 폴더 「활기」</button></div>`, foot: [['고른 것 적용', 'pri']] };
for (const key of ['menu:목소리', 'menu:음악', 'menu:효과음', 'menu:낱말']) for (const row of SHEETS[key]?.sections?.[0]?.rows || []) if (row.n === '모델에게 정리 맡기기') row.open = 'sort';
/* 말로 고치기 (캐릭터 시트): 시킬 말을 적으면 글 모델이 고칠 것을 내놓고, 확인한 뒤에 고친다. 자주 쓰는 말 · 덧붙일 말 · 기록은 아직 없다 (실제 창에서 뺀다) */
{
  const [main] = SHEETS.tell.sections;
  Object.assign(main.rows.find(row => row.n === '시킬 말'), { id: 'tellText', under: '적은 대로 글 모델이 외형 · 옷 · 이름을 고쳐요. 바뀔 것을 이 아래에 보여 주고, 이대로 고치기를 누르면 저장해요.' });
  Object.assign(main.rows.find(row => row.n === '로어북도 보여 주기'), { id: 'tellLore' });
  // Under the box, 프리셋: words kept to tap in again. Two buttons side by side; the list comes up as a popup over the
  // sheet (the plugin draws it), and so does what the model would change, as a log with its yes and no.
  main.rows.splice(1, 0, { id: 'tellPresets', n: '프리셋', k: 'chips', o: [['프리셋 고르기', '', '', '말 프리셋 고르기'], ['지금 말 저장', '', '', '말 프리셋 저장']] });
  for (const row of main.adv) row.soon = true;
}
/* 관리 › 안 쓰는 캐릭터 기억: 없어진 봇의 캐릭터 · 폴더, 옮기고 남은 옛 사본을 보여 주고 고른 것만 지운다 */
SHEETS.orphans = { title: () => '안 쓰는 기억', html: () => `<p class="hint">플러그인 저장소에서 주인이 없어진 것만 보여요. 봇과 그림 파일은 건드리지 않아요. 전부 골라 두었으니 남길 것만 눌러서 빼요.</p><div class="orphhead"><b>6개 중 5개 지움</b><button class="btn sm">전부 빼기</button></div><div class="orphgroup"><button class="orphtitle">없어진 봇 · 4<span>전부 빼기</span></button><div class="card lines"><button class="hit pick cur" aria-pressed="true"><i class="tick">✓</i><span>없어진 봇의 캐릭터 4명<em>린 · 미선 · 한진우 외 1명</em></span></button><button class="hit pick cur" aria-pressed="true"><i class="tick">✓</i><span>없어진 봇의 폴더 2개<em>조연 · 엑스트라</em></span></button><button class="hit pick cur" aria-pressed="true"><i class="tick">✓</i><span>없어진 봇의 목소리 배정 3명<em>린 · 미선 · 한진우</em></span></button><button class="hit pick cur" aria-pressed="true"><i class="tick">✓</i><span>없어진 봇의 채팅 그림 목록 42장<em>목록만 지워요 · 그림은 Risu의 인레이 관리에서 지워요</em></span></button></div></div><div class="orphgroup"><button class="orphtitle">예전 버전이 따로 둔 목록 · 1<span>전부 빼기</span></button><div class="card lines"><button class="hit pick" aria-pressed="false"><i class="tick"></i><span>예전에 따로 둔 옛 목록 3명<em>린의 봇 · 린 · 미선 · 수아</em></span></button></div></div><div class="orphgroup"><button class="orphtitle">그린 그림의 기록 · 1<span>전부 빼기</span></button><div class="card lines"><button class="hit pick cur" aria-pressed="true"><i class="tick">✓</i><span>그린 그림의 기록 31개<em>없어진 봇 2개 · 없어진 인물 3명 (그림 파일은 그대로)</em></span></button></div></div>`, foot: [['고른 것 지우기', 'bad']] };
/* 홈 › Risu 권한 (버전 옆 칩): Risu가 플러그인에 주는 권한 다섯 가지를 처음 켤 때 한꺼번에 묻고, 여기서 하나씩 다시 물어
   무엇이 되고 안 되는지 보여 준다. 거절한 것은 Risu가 기억하므로 Risu의 플러그인 창에서 재설정하라고 말한다 (src/ui2/perms.ts) */
SHEETS.perms = { title: () => 'Risu 권한', html: () => `<p class="workq">안 된 권한이 1개 있어요</p><p class="hint">인레이 저장소. 「다시 검사」를 눌러도 허락 창이 안 뜨면 Risu가 거절을 기억하고 있는 거예요. 그때는 <b>Risu 설정 › 플러그인</b>에서 Omni Nexus의 권한을 재설정한 뒤, 새로 뜨는 허락 창에서 허용해 주세요.</p><div class="card lines"><div class="hit permrow"><span>Risu 데이터 읽기<em>봇 · 채팅 · 모듈을 읽어요</em></span><b>✓ 허용됨</b></div><div class="hit permrow"><span>Risu 데이터 쓰기<em>그림을 채팅에 넣고, 모듈 · 캐릭터 정보를 저장해요</em></span><b>✓ 허용됨</b></div><div class="hit permrow"><span>화면에 붙이기<em>채팅 화면에 버튼 · 뷰어 · 설정 창을 띄워요</em></span><b>✓ 허용됨</b></div><div class="hit permrow wait"><span>요청 · 답장 살펴보기<em>답장에 그림 태그를 같이 쓰게 하고, 답장이 오는 것을 알아채요</em></span><b>묻는 중…</b></div><div class="hit permrow bad"><span>인레이 저장소<em>그림을 Risu의 인레이 저장소에 넣고 읽어요 · 지금은 인레이 저장소를 골라도 그림이 봇 에셋으로 저장돼요</em></span><b>✕ 안 됨</b></div></div>`, foot: [['다시 검사', 'pri']] };
/* 여러 곳을 한꺼번에 바꾸는 일(저장하는 곳 옮기기, 안 쓰는 기억 지우기): 먼저 무엇이 되고 무엇이 그대로인지 묻고, 네를 누르면
   막대 · 지금 하는 것 · 하나씩 끝난 줄을 보여 주고, 끝나면 결과를 말한다 (src/ui2/work.ts). 껍데기 혼자일 때는 진행 중 모습 */
SHEETS.work = { small: true, title: arg => arg || '플러그인 저장소로 옮기기', html: () => `<p class="workq">복사하는 중 · 하루</p><div class="workbar" role="progressbar"><i style="width:40%"></i></div><p class="hint">6 / 15</p><div class="card lines worklog"><div class="hit"><b>✓</b>린의 봇</div><div class="hit bad"><b>✕</b>미선의 봇 · 로어북을 읽지 못했어요</div><div class="hit"><b>✓</b>한진우의 봇</div></div>`, foot: [] };
/* 캐릭터 시트 · 목소리 › 옷마다 다른 목소리: 켜면 옷을 고르고 그 옷의 목소리를 적는다 (기본 옷은 카드의 목소리 그대로) */
for (const sec of SHEETS.char.tabs[2].sections) for (const row of sec.rows || []) if (row.n === '옷마다 다른 목소리') row.kids = [
  { id: 'tvcCostumeAt', n: '어느 옷', k: 'sel', v: '1', o: [['1', '1 · 교복'], ['2', '2 · 수영복']] },
  { id: 'tvcCostumeFish', n: '그 옷의 목소리', k: 'text', v: '', ph: 'Fish ID 또는 링크 · 비우면 기본 목소리' },
];
/* 빠른 설정: 창 안의 한 곳이다 (예전에는 설정창 위에 뜨는 여섯 단계짜리 창). 쓸 것을 켜면 그에 필요한 물음만 아래에 나오고,
   적용을 누를 때까지 아무것도 바뀌지 않는다. 줄 아래 글(unders)은 고른 값에 따라 바뀐다. */
const qsOn = id => [id, ['true']];
AREAS.setup = { name: '빠른 설정', old: '⚡ 빠른 설정 (여섯 단계 창)', jump: false,
  /* 껍데기 혼자일 때 어느 물음이 나올지: 실제 창에서는 플러그인이 같은 이름으로 채운다 */
  flags: V => {
    const f = on => (on ? '1' : '0'), draw = V.qsImage, picks = (V.qsTts && V.qsVoicePick !== 'default') || V.qsBgm || V.qsSfx || V.qsViewer;
    const nai = draw || V.qsViewer, router = V.qsHelper === 'custom' || (picks && V.qsPicker !== 'off') || (V.qsSfx && V.qsSfxMatcher === 'embedding-only');
    return { qsDraw: f(draw), qsStandard: f(draw && String(V.qsLite) !== 'true'), qsBoth: f(V.qsImage && V.qsComic), qsPicks: f(picks), qsNeedNai: f(nai), qsNeedRouter: f(router), qsNeedFish: f(V.qsTts), qsNeedAny: f(nai || router || V.qsTts), qsPovOn: f(draw && V.qsPov) };
  },
  tail: () => `<section><h2>바뀌는 것 · 2</h2><div class="card"><div class="row"><div class="name"><span>만화</span></div><div class="ctl"><span>켬</span></div></div><div class="row"><div class="name"><span>한 답장에</span></div><div class="ctl"><span>2~3장</span></div></div></div></section><div class="libbar"><b>바뀌는 항목 2개</b><button class="btn sm" data-act="처음대로">처음대로</button><button class="btn sm pri" data-act="적용">적용</button></div>`,
  sections: [
  { t: '쓸 것', rows: [
    { id: 'qsLead', n: '켠 것에 필요한 것만 아래에 물어봐요. 적용을 누르기 전에는 아무것도 바뀌지 않아요.', k: 'info' },
    { id: 'qsPreset', n: '한 번에 고르기', k: 'btn', o: [['그림만'], ['목소리만'], ['그림 + 목소리'], ['전부 켜기'], ['모두 끄기']] },
    { id: 'qsImage', n: '삽화', note: '답장 속 장면을 그림으로', k: 'sw', v: true },
    { id: 'qsComic', n: '만화', note: '대화와 동작을 컷 만화로', k: 'sw', v: false, when: ['qsDraw', ['1']], sub: true },
    { id: 'qsPov', n: '내 시점 (POV)', note: '내 눈으로 보는 장면 · 내 손까지', k: 'sw', v: false, when: ['qsDraw', ['1']], sub: true, say: '어떤 그림은 1인칭으로 그려요. 시점 인물은 손 · 다리 · 발만 보여요. 얼마나 자주는 아래 그림에서 골라요.' },
    { id: 'qsTts', n: '목소리', note: '대사를 캐릭터마다 다른 목소리로', k: 'sw', v: true },
    { id: 'qsBgm', n: '배경 음악', note: '장면 분위기에 맞는 곡', k: 'sw', v: false },
    { id: 'qsSfx', n: '효과음', note: '§쾅§ 같은 소리 낱말에', k: 'sw', v: false },
    { id: 'qsViewer', n: '옴니 뷰어', note: '비주얼노벨처럼 스탠딩과 배경', k: 'sw', v: false },
  ] },
  { t: '그림', rows: [
    { id: 'qsLite', n: '그림 모드', helpSheet: 'liteHelp', k: 'seg', v: 'false', o: [['false', '기본'], ['true', 'Lite']], when: ['qsDraw', ['1']] },
    { id:'qsTagMode', n:'그림 태그 생성', k:'seg', v:'stream', o:[['stream','답장 중 · 메인'],['places','답장 중 · 보조'],['keyword','키워드'],['tagger','답장 후']], when:['qsDraw',['1']], unders:{stream:'메인 모델이 답장과 그림 태그를 함께 써요.', places:'메인 모델이 자리를 정하고 보조 모델이 묶어서 태깅해요. 장수는 그림 설정에서 바꿔요.', keyword:'그림 설정에 등록한 첫 키워드 앞까지 보조 모델이 읽어요.', tagger:'완성된 답장을 읽고 보조 모델이 그림 위치와 태그를 정해요.'} },
    { id:'qsKeywords', n:'감지할 키워드', k:'text', v:'', wide:true, ph:'예) 상태창, Status', when:[['qsDraw',['1']],['qsTagMode',['keyword']]], say:'세 글자 이상인 말을 쉼표로 구분해요. 영문 대소문자는 구분하지 않아요.' },
    { id: 'qsImages', n: '한 답장에', k: 'seg', v: '3', o: [['1', '1장'], ['2', '1~2장'], ['3', '2~3장'], ['4', '3~4장']], when: ['qsDraw', ['1']], under: '많을수록 Anlas와 시간이 더 들어요.' },
    // 그림 › 화질 · 저장 › NAI 버전과 같은 설정 (card.nai5_only · card.nai5_first): ?는 그쪽과 같은 설명과 예시.
    { id: 'qsNaiVer', n: 'NAI 버전', k: 'seg', v: 'preset', o: [['preset', '안 씀'], ['v5', 'V5 항상'], ['v4', 'V4.5 항상'], ['auto', 'LLM이 알아서']], info: 'naiVer', when: ['qsDraw', ['1']],
      unders: NAI_VER_UNDERS },
    { id: 'qsComicShare', n: '그림 중 만화는', k: 'seg', v: '50', o: [['25', '가끔'], ['50', '반반'], ['75', '자주'], ['100', '전부']], when: ['qsBoth', ['1']], unders: { 25: '4장 중 1장쯤이 만화예요.', 50: '그림의 절반쯤을 만화로 그려요.', 75: '4장 중 3장쯤이 만화예요.', 100: '삽화 없이 전부 만화로 그려요.' } },
    { id: 'qsPovShare', n: '내 시점은', k: 'seg', v: '25', o: [['25', '가끔'], ['50', '반반'], ['75', '자주'], ['100', '전부']], when: ['qsPovOn', ['1']], unders: { 25: '전체 장면의 약 25%를 내 시점으로 그려요.', 50: '전체 장면의 약 50%를 내 시점으로 그려요.', 75: '전체 장면의 약 75%를 내 시점으로 그려요.', 100: '만화 컷을 포함해 모든 장면을 내 시점으로 그려요.' } },
    { id: 'qsSpeech', n: '만화 말풍선', k: 'seg', v: 'true', o: [['true', '대사 넣기'], ['false', '대사 없이']], when: qsOn('qsComic') },
    // 작가의 노트 프리셋 둘 중 하나를 고른다 (example-quality · example-quality-section). 선택 안 함은 지금 노트를 그대로 둔다.
    { id: 'qsQuality', n: '퀄리티 향상 프롬프트', note: '태그를 만들 때마다 토큰을 더 써요', k: 'seg', v: 'off', o: [['off', '선택 안 함'], ['quality', '퀄리티 향상'], ['section', '퀄향상 + 단면도']], when: ['qsStandard', ['1']],
      unders: { off: '지금 작가의 노트를 그대로 써요.', quality: '구도 · 연속성 · 인물 태그 규칙을 그림 태그 모델에게 더 일러 줘요.', section: '퀄리티 향상에 더해, 삽입 장면에 접합부 · 단면도 컷을 넣는 규칙까지 일러 줘요.' } },
  ] },
  { t: '소리', rows: [
    { id: 'qsTtsAuto', n: '목소리로 읽는 때', k: 'seg', v: 'false', o: [['true', '새 답장이 오면 바로'], ['false', '▶를 누를 때만']], when: qsOn('qsTts') },
    { id: 'qsNarration', n: '읽는 것', k: 'seg', v: 'true', o: [['true', '대사 + 나레이션'], ['false', '대사만']], when: qsOn('qsTts') },
    // 소리 › 새 인물의 목소리 › 기본 목소리만 쓰기와 같은 설정 (tts defaultOnly): ?는 두 방식의 좋은 점과 아쉬운 점.
    { id: 'qsVoicePick', n: '목소리 고르는 방식', k: 'seg', v: 'model', o: [['default', '기본 목소리'], ['model', '모델이 고르기']], when: qsOn('qsTts'),
      say: '아직 목소리를 정하지 않은 새 인물을 어떤 목소리로 읽을지예요. 캐릭터에 직접 정해 둔 목소리는 어느 쪽이든 그대로 써요.<br><br><b>기본 목소리</b><br>성별 · 나이 · 성격별 48칸에 목소리를 넣어 두고, 대사 앞 이모지 두 개(👩🥺)에 맞는 칸의 목소리로 읽어요.<br>좋은 점: 모델을 따로 부르지 않아서 기다림도 비용도 없어요. 새 인물도 첫 대사부터 읽고, 이름 없는 행인도 어울리는 목소리로 읽어요.<br>아쉬운 점: 같은 칸의 인물은 목소리가 같아요. 48칸을 먼저 채워야 하고, 대사 앞에 이모지가 붙어요.<br>칸 채우기는 소리 › 기본 목소리만 쓰기 › 프리셋으로 채우기, 이모지 숨기기는 소리 › 채팅에 보이는 모습 › 이모지예요.<br><br><b>모델이 고르기</b><br>새 인물이 나오면 모델이 그 인물의 설정을 읽고 목소리 목록 전체에서 하나를 골라요.<br>좋은 점: 인물마다 성격에 맞는 다른 목소리가 붙고, 한 번 고르면 계속 그 목소리예요.<br>아쉬운 점: 새 인물마다 모델을 한 번 불러서 첫 대사가 조금 늦고 조금 들어요. 이름 없는 인물은 여 기본 목소리로만 읽어요.',
      unders: { default: '모델을 부르지 않고, 대사 앞 이모지에 맞는 48칸의 목소리로 바로 읽어요. 칸은 목소리 › 기본 목소리에서 채워요.', model: '새 인물이 나오면 모델이 목록에서 어울리는 목소리를 골라요. 고르는 방법은 아래 「알아서 고르기」에서 정해요.' } },
    { id: 'qsSfxMatcher', n: '효과음 고르는 법', k: 'seg', v: 'auto', o: [['auto', '자동'], ['embedding-only', '임베딩만'], ['tag', '글자만']], when: qsOn('qsSfx'), unders: { auto: '낱말 묶음 → JEV → 임베딩 → 글자 순서로, 있는 것만 써요.', 'embedding-only': '앞뒤 문단을 보고 장면에 맞는 소리를 골라요. OpenRouter 키가 필요해요.', tag: '의성어 글자가 같은 소리를 골라요. 요청도 키도 들지 않아요.' } },
    { id: 'qsBgmInfo', n: '배경 음악은 더 물어볼 것이 없어요. 예제 곡이 들어 있고, 장면이 바뀌면 곡도 바뀌어요.', k: 'info', when: qsOn('qsBgm') },
  ] },
  { t: '모델', rows: [
    { id: 'qsHelper', n: '보조 모델', k: 'seg', v: 'aux', o: [['aux', 'Risu 보조'], ['main', 'Risu 메인'], ['custom', '직접 고르기']], say: '캐릭터 등록, 답장 뒤 태그 쓰기, 감정 고르기처럼 Omni가 따로 물어볼 때 쓰는 모델이에요.', unders: { aux: 'Risu 설정의 보조 모델을 그대로 써요. 따로 넣을 것이 없어요.', main: '대화에 쓰는 모델이에요. 똑똑하지만 비싸요.', custom: 'OpenRouter의 모델을 이름으로 골라요. OpenRouter 키가 필요해요.' } },
    { id: 'qsHelperModel', n: '모델 이름', k: 'text', v: '', ph: 'google/gemini-2.5-flash · 비우면 이 모델', when: ['qsHelper', ['custom']] },
    { id: 'qsPicker', n: '알아서 고르기', k: 'seg', v: 'off', o: [['jev', 'JEV'], ['embedding', '임베딩'], ['off', '안 씀']], when: ['qsPicks', ['1']], say: '새 캐릭터의 목소리, 옴니 뷰어의 배경, 장면에 맞는 곡을 고르는 방법이에요.', unders: { jev: '가장 잘 골라요. 고를 때마다 조금 들고, OpenRouter 키가 필요해요.', embedding: '빠르고 거의 들지 않아요. OpenRouter 키가 필요해요.', off: '보조 모델과 이름 · 태그 글자로 짐작해요. 키가 들지 않아요.' } },
  ] },
  { t: '저장하는 곳', rows: [
    storeRow('qsRoster', STORE_ROWS.roster, ' 적용하면 한 번 더 물어본 뒤 옮기는 과정을 보여 줘요.'),
    storeRow('qsNoteStore', STORE_ROWS.note, ' 적용하면 복사할지 한 번 더 물어본 뒤 옮기는 과정을 보여 줘요.'),
    storeRow('qsPicStore', STORE_ROWS.picture),
    storeRow('qsSpriteStore', STORE_ROWS.sprite, ' 적용하면 한 번 더 물어본 뒤 옮기는 과정을 보여 줘요.'),
    { id: 'qsNoInlay', n: NO_INLAY, k: 'info', when: ['stoCan', ['0']] },
  ] },
  { t: 'API 키', rows: [
    { id: 'qsNaiKey', n: 'NovelAI', note: '필요', k: 'text', v: '', secret: true, wide: true, ph: 'pst-… 붙여 넣기', act: ['확인', 'NovelAI 키 확인'], under: '발급: novelai.net › 설정 › Account › Get Persistent API Token', when: ['qsNeedNai', ['1']] },
    { id: 'qsRouterKey', n: 'OpenRouter', note: '필요', k: 'text', v: '', secret: true, wide: true, ph: 'sk-or-… 붙여 넣기', act: ['확인', 'OpenRouter 키 확인'], under: '발급: openrouter.ai › Keys › Create Key', when: ['qsNeedRouter', ['1']] },
    { id: 'qsFishKey', n: 'Fish Audio', note: '저장돼 있어요', k: 'text', v: '', secret: true, wide: true, ph: '저장돼 있어요 · 바꿀 때만 넣기', act: ['확인', 'Fish Audio 키 확인'], under: '발급: fish.audio › API › API Keys', when: ['qsNeedFish', ['1']] },
    { id: 'qsNoKey', n: '지금 고른 것은 키가 필요 없어요.', k: 'info', when: ['qsNeedAny', ['0']] },
    { id: 'qsMoreKeys', n: '다른 키 · 서비스', k: 'nav', go: 'link', note: 'API 연결' },
  ] },
] };
/* Risu의 그림 하나를 고르는 시트: 이 봇의 에셋이나 켜 둔 모듈의 그림. 스타일 ⋯ 「봇 · 모듈에서 가져오기」는 고른 그림에 든 설정으로
   스타일을 만들고, 캐릭터 시트 「에셋에서 읽기」는 고른 그림에서 외형을 읽는다 (예전: 에셋에서 · 모듈에서 창) */
/* The section has no title: its first row is 어디서 already. For a character (astChar) two more rows: 코스튬으로 추가
   ticks several pictures, each a new costume; 고급 명령, folded, opens a box for words to the reading model. */
SHEETS.assets = { title: () => '에셋에서 고르기', sections: [{ t: '', rows: [
  { id: 'astFrom', n: '어디서', k: 'seg', v: 'character', o: [['character', '이 봇의 에셋'], ['module', '켜 둔 모듈']] },
  { id: 'astModule', n: '모듈', k: 'sel', v: '', o: [['', '모듈을 골라 주세요'], ['0', '삽화 모듈']], when: ['astFrom', ['module']] },
  { id: 'astOnly', n: 'NovelAI 정보가 든 그림만', note: '하나씩 열어 봐서 오래 걸릴 수 있어요', k: 'sw', v: false, when: ['astCheck', ['1']] },
  { id: 'astMany', n: '코스튬으로 추가', k: 'sw', v: false, when: ['astChar', ['1']], unders: { false: '한 장을 골라 지금 코스튬에 외형을 읽어 넣어요.', true: '여러 장 골라 한 장마다 새 코스튬으로 더해요. 그 그림이 코스튬 그림이 돼요.' } },
  { id: 'astAdv', n: '고급 명령', k: 'sw', v: false, when: ['astChar', ['1']], kids: [
    { id: 'astNote', n: '읽을 때 시킬 말', k: 'area', v: '', ph: '예: 옷만 읽어 줘, 머리색은 로어북대로, 소품은 빼 줘' },
  ] },
] }], below: () => `<label class="find box"><input placeholder="에셋 이름 · 쉼표로 여러 낱말" data-in="find:assets" value=""><button class="wipe" data-wipe aria-label="찾기 비우기">×</button></label><p class="hint">6개 · 누르면 그 그림을 써요</p><div class="grid picks"><button class="item"><span class="pic"></span><b>교복 전신</b></button><button class="item"><span class="pic"></span><b>수영복</b></button><button class="item"><span class="pic"></span><b>겨울 코트</b></button><button class="item"><span class="pic"></span><b>파자마</b></button><button class="item"><span class="pic"></span><b>정장</b></button><button class="item"><span class="pic"></span><b>메이드복</b></button></div>` };
const styleMenuRows = SHEETS['menu:스타일'].sections[0].rows;
const styleImageAt = styleMenuRows.findIndex(row => row.n === '그림 파일에서 스타일 읽기');
styleMenuRows.splice(styleImageAt + 1, 0, {
  n: '그림 가져올 때 태그 필터링', k: 'sw', key: 'card.preset_from_image_filter', v: false,
  say: '켜면 artist:가 붙은 작가 태그와 품질·연도 태그 등을 가져와요. 끄면 인원수 태그를 제외한 메인 프롬프트를 가져와요. 파일 선택, 끌어놓기, 봇·모듈의 그림에 모두 적용돼요. 네거티브와 생성 설정은 그대로 가져와요.',
});
for (const row of styleMenuRows) if (row.n === '봇 · 모듈에서 가져오기') row.open = 'assets';
SHEETS.char.tabs[0].sections[1].rows.find(row => row.k === 'btn').o.splice(1, 0, ['에셋에서 읽기', '', 'assets']);
/* 캐릭터 ⋯ › 다른 봇에서 가져오기: 봇을 고르고, 그 봇에 등록된 캐릭터 가운데 고른 것을 지금 목록으로 베껴 온다 */
SHEETS.charBots = { title: () => '다른 봇에서 가져오기', html: () => `<div class="card lines"><button class="hit">‹ 학원물 봇<em>다른 봇 고르기</em></button></div><p class="hint">가져올 캐릭터를 골라요 · 1명 고름</p><div class="card lines"><button class="hit cur">린<em>female · 검은 단발, 교복</em></button><button class="hit">한진우<em>male · 정장, 안경</em></button></div>`, foot: [['고른 캐릭터 가져오기', 'pri']] };
for (const row of SHEETS['menu:캐릭터'].sections[0].rows) if (row.n === '다른 봇에서 가져오기') row.open = 'charBots';
/* 화면 옆 버튼(🟪)은 없앴다: 태그 생성 · 전부 리롤 · 중지는 Omni 창 하나에 있다 */
for (const sec of AREAS.manage.sections) sec.rows = (sec.rows || []).filter(row => row.n !== '화면 옆 버튼');
/* 새 목소리 › 설명으로 만들기: 목소리를 말로 지어 주는 엔진(Gemini · Irodori)에서만 나온다. 설명을 적고 만들면 그 목소리가 목록에 들어온다 */
for (const tab of SHEETS.voice.tabs || [SHEETS.voice]) for (const sec of tab.sections || []) if (sec.t === '목소리') sec.rows.push({ id: 'vocCaption', n: '어떤 목소리', k: 'area', v: '', ph: '예: 차분하고 낮은 20대 여성, 또박또박 말함', when: ['vocDesign', ['1']],
  // 일본어로 · 영어로 on its own title line: the description in the language the engine designs best from, by the TTS helper model.
  headActs: [['일본어로'], ['영어로']],
  say: '이 목소리를 지은 설명이에요. 새 목소리면 적은 설명대로 지어요 (목소리 ID는 비워 둬요). 일본어로 · 영어로는 TTS 보조 모델이 설명을 옮겨 적어요: Irodori는 일본어, Gemini · ElevenLabs는 영어 설명을 잘 알아들어요.' },
  // 녹음으로 복제 (Qwen3-TTS, Irodori: a new voice only): a recording from a file or an address, kept in the server's voices folder.
  { id: 'vocCloneFrom', n: '녹음으로 복제', k: 'btn', o: [['내 파일에서 고르기'], ['주소에서 받기']], when: ['vocClone', ['1']],
    say: '한 사람이 또렷하게 말하는 녹음 5~30초(mp3 · wav)를 주면 내 서버의 voices 폴더에 저장하고 그 목소리로 읽어요. Risu에는 저장하지 않아요.' },
  { id: 'vocCloneUrl', n: '녹음 주소', k: 'text', v: '', ph: 'https://…/voice.mp3 (주소에서 받기)', when: ['vocClone', ['1']] },
  { id: 'vocCloneWords', n: '녹음에서 하는 말', k: 'area', v: '', ph: '녹음에서 실제로 하는 말을 적으면 훨씬 닮게 읽어요', when: ['vocWords', ['1']] });
// The slot uses the same controls with its own row IDs and a separate working copy.
{
  const editor = SHEETS.voice.sections[0], slot = SHEETS.defVoice.sections[0];
  const source = editor.rows.find(row => row.id === 'vocSource');
  source.when = ['vocDirect', ['1', 'undefined']];
  editor.rows.splice(editor.rows.indexOf(source), 0,
    { id: 'vocKind', n: '목소리 종류', k: 'seg', v: 'direct', o: [['fish','Fish Audio'], ['direct','직접 등록'], ['design','설명으로 생성']], when: ['vocLocal',['1']] },
    { id: 'vocFishInput', n: 'Fish Audio', k: 'text', v: '', ph: 'fish.audio 링크 또는 ID', when: ['vocLinked',['1']],
      say: '첫 재생 때 서버가 공개 샘플을 받아요. 복제해도 되는 목소리만 사용하세요.' },
    { n: '원본 정보', k: 'btn', o: [['정보 채우기']], when: ['vocLinked',['1']] },
    { n: '링크 변경', k: 'btn', o: [['이 목소리로 교체','pri']], when: ['vocReplace',['1']], say: '이 목소리를 쓰는 모든 캐릭터와 기본 목소리에 반영돼요.' });
  editor.adv.unshift({ id:'vocInternal', n:'내부 목소리 ID', k:'voiceId', when:['vocInternalOn',['1']] });
  for (const row of editor.rows) {
    if (!['이름','성별','느낌','목소리 종류','Fish Audio','원본 정보','가져올 곳','어떤 목소리','녹음으로 복제','녹음 주소','녹음에서 하는 말'].includes(row.n)) continue;
    const copy = { ...row, id: row.id ? 'slot' + row.id : 'slot' + row.n, when: [['slotEditor',['1']], ...(row.when ? [row.when] : [])] };
    if (row.n === '이름') copy.say = '이 칸에서 수정한 이름과 정보는 전체 목록이나 다른 칸에 영향을 주지 않아요.';
    if (row.n === '가져올 곳') copy.when = [['vocLocal',['1']], ['vocDirect',['1']]];
    if (row.n === '원본 정보') { copy.n = '링크 변경'; copy.o = [['정보 채우기'], ['이 칸에 적용','pri']]; }
    slot.rows.push(copy);
    if (row.n === '가져올 곳') slot.rows.push({ n:'직접 등록', k:'btn', o:[['서버 ID 적용']], when: copy.when });
  }
  slot.rows.push({ n:'새 목소리', k:'btn', o:[['설명으로 만들기','pri']], when:[['vocLocal',['1']],['vocDesign',['1']]] });
  slot.adv = editor.adv.map(row => ({...row, id: 'slot' + (row.id || 'Languages'), when: [['slotEditor',['1']], ...(row.when ? [row.when] : [])]}));
}
/* 관리 › 문제 해결: 스크롤 기록(답장이 오는 동안 화면이 왜 움직였는지)과 태그 진단(마지막 답장에 어떤 로어북 · 에셋이 걸렸는지)도 시트로 연다 */
SHEETS.scrollLog = { title: () => '스크롤 기록', html: () => `<pre class="logbox">12:04:19 hold  y=1820 reason=stream\n12:04:18 user  wheel up 120</pre>`, foot: [['스크롤 기록 복사'], ['스크롤 기록 비우기', 'bad']] };
SHEETS.frameTags = { title: () => '프레임별 태그', sub: '바로 저장', html: () => '<div data-frame-editor></div>' };
SHEETS.tagRules = { title: () => '조건 태그', sub: '바로 저장', html: () => '<p class="hint">규칙을 펼쳐 찾을 태그와 추가·제거할 태그를 설정해요.</p>', foot: [['기본 규칙 넣기'], ['규칙 추가', 'pri']] };
SHEETS.tagProbe = { title: () => '태그 진단', html: () => `<p class="hint">마지막 답장을 그림 태그로 바꿀 때 어떤 로어북 항목과 에셋이 쓰이는지 보여 줘요.</p><pre class="logbox">{\n  "lore_entries_fired": ["린", "교실"],\n  "asset_match_triggers": ["rin_uniform"]\n}</pre>`, foot: [['진단 복사'], ['마지막 답장으로 진단', 'pri']] };
for (const sec of AREAS.manage.sections) if ((sec.rows || []).some(row => row.n === '기록')) sec.rows.push({ n: '스크롤 기록', k: 'nav', open: 'scrollLog', old: '디버그 › 스크롤' }, { n: '태그 진단', k: 'nav', open: 'tagProbe', old: '디버그 › 태깅 · 선택 DOM → 로어/에셋 체크' });
/* 이 채팅 노트: 이 채팅 탭은 이 채팅의 노트(앞 · 뒤 · 지금 장소)와 이 채팅이 쓸 스타일, 이 캐릭터 탭은 그 봇의 노트와 스타일.
   스타일은 채팅 → 캐릭터 → 전체 설정 순으로 따른다. 옷 상태는 인물마다 따로라 캐릭터 쪽에서 정한다 (실제 창에서는 뺀다) */
{
  const [chat, bot] = SHEETS.note.tabs.map(tab => tab.sections[0].rows);
  const name = (rows, n, id, more = {}) => Object.assign(rows.find(row => row.n === n), { id, ...more });
  // the styles as square tiles of their 참고컷, as 1.x's note showed them: a name alone says little about a look
  name(chat, '스타일', 'noteChatStyle', { k: 'tiles', v: '', o:[['', '이 캐릭터대로'], ['omni', '전체 설정대로'], ['1', '프리셋 1'], ['2', '프리셋 2']] });
  // The note is one text after the main note (뒤에 붙일 말); 앞에 붙일 말 shows only for a note that still has one.
  // 메인 태거 노트 프리셋: this chat draws by a main note of its own; 노트 프리셋: a saved note put into this one.
  const picks = (rows, who, main, pick) => rows.splice(rows.findIndex(row => row.n === '앞에 붙일 말'), 0,
    ...[1, 2].map(number => ({ id: number === 1 ? main : main + '2', n: '메인 태거 노트 ' + number + ' 프리셋', k: 'pop', wide: true, v: '', o: [['', '설정대로']], say: `${who}에서 쓸 ${number}번 노트를 골라요. 1번 다음에 2번을 덧붙여요.` })),
    { id: pick, n: '노트 프리셋', k: 'pop', wide: true, v: '', o: [['', '고르지 않음'], ['n1', '전투 장면']], say: '고르면 그 프리셋의 글을 아래 노트에 넣어요. 저장은 맨 아래에서 해요.' });
  picks(chat, '이 채팅', 'noteChatMain', 'noteChatPick'); picks(bot, '이 캐릭터의 모든 채팅', 'noteBotMain', 'noteBotPick');
  name(chat, '앞에 붙일 말', 'noteChatBefore', { when: ['noteChatOld', ['1']] }); name(chat, '뒤에 붙일 말', 'noteChatAfter'); name(chat, '지금 장소', 'noteChatPlace', { k: 'area', ph: 'classroom, window, sunset' }); // a box as big as the note's: a place is a line of tags, longer than a field shows
  name(chat, '옷 상태', 'noteChatWear', { soon: true });
  name(bot, '스타일', 'noteBotStyle', { k: 'tiles', v: '', o:[['', '전체 설정대로'], ['1', '프리셋 1'], ['2', '프리셋 2']] });
  name(bot, '앞에 붙일 말', 'noteBotBefore', { when: ['noteBotOld', ['1']] }); name(bot, '뒤에 붙일 말', 'noteBotAfter');
  // a place and a state of dress are of one chat, never of a bot in every chat
  SHEETS.note.tabs[1].sections[0].rows = bot.filter(row => row.n !== '지금 장소' && row.n !== '옷 상태');
  SHEETS.note.sub = '바로 저장';
  // The style is not a part of the note: it sits on its own line above it, named as what it is (이 노트의 스타일), and the
  // note is called what it is, this chat's (this bot's) author's note.
  SHEETS.note.tabs.forEach((tab, at) => {
    const [sec] = tab.sections, style = sec.rows.find(row => row.n === '스타일');
    // Its picker has a way to where styles are made and edited (popAct: a button beside 닫기).
    Object.assign(style, { n: '이 노트의 스타일', popAct: '스타일 설정' });
    tab.sections = [{ t: '', rows: [style] }, { ...sec, t: at === 0 ? '이 채팅 작가의 노트' : '이 캐릭터 작가의 노트', rows: sec.rows.filter(row => row !== style) }];
  });
}
/* 관리 › 업데이트 내역 · 기록: 시트로 연다. 실제 창에서는 플러그인이 내용을 채운다 (업데이트 카드, 최근 기록) */
SHEETS.news = { title: () => '업데이트 내역', html: () => `<div class="news"><div class="card"><b>2.0.0 · 새 화면</b><p class="sub">2026-12-01 · 설정 창과 채팅 조작판을 새로 만들었어요.</p><ul><li><b>홈</b>: 열두 곳으로 나눴어요.</li><li><b>조작판</b>: 그림 · 대사 · 음악이 한 창이에요.</li></ul></div></div>` };
SHEETS.log = { title: () => '기록', html: () => `<pre class="logbox">12:04:11 info  job.start  shots=3\n12:04:19 info  nai.done   832x1216\n12:04:20 warn  tts.queue  waiting=2</pre>`, foot: [['기록 복사'], ['기록 비우기', 'bad']] };
SHEETS.errorReport = {
  title: () => '오류 보고서 만들기',
  html: () => `<div data-error-report>
    <div class="card"><div class="row col">
      <label for="reportHost">사용 중인 Risu (필수)</label>
      <select id="reportHost" class="field" required>
        <option value="">종류를 골라 주세요</option>
        <option>Pocket Risu</option><option>RisuPost</option><option>Risu Web</option><option>NodeRisu</option>
        <option value="other">직접 입력</option>
      </select>
      <input id="reportOtherHost" class="field" aria-label="Risu 종류 직접 입력" maxlength="60" placeholder="주소 대신 앱이나 서버 종류를 적어 주세요" hidden>
    </div><div class="row col">
      <label for="reportSymptom">어떤 문제가 생겼나요? (필수)</label>
      <textarea id="reportSymptom" class="field" rows="5" required maxlength="3000" placeholder="언제, 무엇을 눌렀고 어떻게 됐는지 적어 주세요.&#10;예) 자동 생성 후 갤러리에는 그림이 있는데 채팅에서는 깨져요. 다시 들어오면 보여요."></textarea>
      <span class="hint" style="margin:0">직접 적는 내용에 API 키나 개인 정보를 넣지 마세요.</span>
    </div></div>
    <h2>함께 복사할 내용</h2>
    <div class="card">
      ${[['settings','환경 · 권한 · 현재 설정'],['result','최근 작업 결과'],['events','진단 기록']].map(([key,title]) => `<details>
        <summary class="row tap"><span class="name">${title}</span><span class="ctl" data-count="${key}"></span>${ic('chev',18)}</summary>
        <pre class="logbox" data-part="${key}"></pre></details>`).join('')}
    </div>
    <p class="hint">문제가 생기면 바로 열어 주세요. 이 창을 열 때 남아 있는 최근 기록을 최대 300개까지 담아요.</p>
    <p class="hint">설정의 켬·끔, 선택 항목과 수치를 담아요. 채팅 원문, 프롬프트, 스타일, 조건 태그와 API 키 등 직접 입력한 설정은 제외해요.</p>
    <h2>아카라이브에 문의하기</h2>
    <div class="card"><div class="row col"><span>글 제목에 <b>옴니넥서스</b>를 넣고 본문에 보고서를 붙여 넣어 주세요.</span><span class="hint" style="margin:0">복사해도 글이 자동으로 올라가지는 않아요.</span></div></div>
    <div data-manual-copy hidden><div class="row col"><label for="reportText">아래 내용을 전체 선택해 복사해 주세요.</label><textarea class="field" id="reportText" rows="5" readonly></textarea></div></div>
  </div>`,
  footHtml: () => '<button type="button" class="btn pri" data-copy-report disabled>오류 보고서 복사</button>',
};
for (const area of Object.values(AREAS)) for (const sec of area.sections || []) for (const row of [...(sec.rows || []), ...(sec.adv || [])]) {
  if (row.k === 'nav' && row.n === '업데이트 내역') row.open = 'news';
  if (row.k === 'nav' && row.n === '기록') { row.open = 'log'; row.old = '디버그 › 로그'; }
}
/* 캐릭터 시트 · 옷: 옷마다 대표 그림 한 장. 그 옷을 입은 전신샷을 그려 넣을 수 있고, 그 옷을 입은 컷을 어느 그림을 보고 그릴지도 옷마다 고른다 */
SHEETS.char.tabs[1].sections[0].rows.splice(-1, 0,
  { n: '대표 그림', k: 'img' },
  { n: '', k: 'btn', o: [['이 옷 전신샷 그리기', 'pri']] },
  { n: '이 옷일 때 참고 그림', k: 'seg', v: '', o: [['', '캐릭터 것'], ['own', '이 옷 그림'], ['off', '안 씀']] },
);
/* 캐릭터 시트 · 참고 그림: 참고 그림은 전신샷으로 그려 넣을 수 있다. 이 캐릭터만 참고를 끄거나 세기를 따로 줄 수 있다 */
{
  const tab = SHEETS.char.tabs[4];
  tab.sections[0].rows.push({ n: '', k: 'btn', o: [['참고용 전신샷 그리기', 'pri']] });
  tab.sections.push({ t: '이 캐릭터의 참고', rows: [
    { id: 'chrRefUse', n: '참고 그림 쓰기', k: 'seg', v: '', o: [['', '설정대로'], ['image', '정밀 참고'], ['vibe', 'Vibe'], ['off', '안 씀']] },
    { id: 'chrRefStrength', n: '참고 세기', k: 'text', v: '', ph: '설정대로 (예: 0.8)', when: ['chrRefOn', ['1']] },
    { id: 'chrRefFidelity', n: '참고 충실도', k: 'text', v: '', ph: '설정대로 (예: 1)', when: ['chrRefOn', ['1']] },
  ] });
}
/* 그림 › 모든 그림에 (닮게 그리기 바로 아래): 캐릭터와 상관없이 모든 그림에 보내는 한 장. 1.x의 참고 이미지와 Vibe 두 스위치는
   방법 하나로 고른다 — 둘 다 켜도 정밀 참고가 있으면 Vibe는 빠져서 같이 켤 까닭이 없었다. 두 그림은 따로 저장돼 있고 고른
   방법 쪽만 보낸다. 끝의 「지금 보내는 것」은 지금 설정으로 실제로 나가는 것과, 빠지는 것은 왜 빠지는지 (ui2/likeness.ts). */
{
  const at = AREAS.draw.sections.findIndex(sec => sec.t === '닮게 그리기');
  AREAS.draw.sections[at].adv = [];
  const REF = ['allRef', ['ref']], VIBE = ['allRef', ['vibe']];
  AREAS.draw.sections.splice(at + 1, 0, { t: '모든 그림에', rows: [
    { id: 'allRef', n: '보내는 방법', k: 'seg', v: 'off', o: [['off', '안 씀'], ['ref', '정밀 참고'], ['vibe', 'Vibe']], old: '참고 이미지 · Vibe',
      unders: { off: '보내지 않아요. 넣어 둔 그림은 지워지지 않아요.', ref: '이 한 장을 모든 그림에 정밀 참고로 같이 보내요. 보통 그림체를 맞출 때 써요.', vibe: '이 한 장의 분위기 · 색감을 옮겨요. NAI4.5와 일부 Nightmare 모델에서 돼요.' },
      say: '캐릭터와 상관없이 모든 그림에 같은 한 장을 보내요. 정밀 참고 그림과 Vibe 그림은 따로 저장돼 있어서, 방법을 바꿔도 그림은 남아요. 스타일에 Vibe 그림이 있으면 그 스타일로 그릴 때 Vibe는 그 그림으로 바뀌어요.' },
    { id: 'allRefPic', n: '정밀 참고 그림', k: 'img', when: REF, old: '참고 이미지 불러오기', say: '모든 그림에 정밀 참고로 보내는 그림이에요. 따라 하고 싶은 그림체의 그림 한 장이면 돼요.' },
    { id: 'allRefStr', n: '세기', k: 'num', v: 0.6, min: 0, max: 5, step: 0.1, when: REF, old: 'Reference Strength', say: '높을수록 그림을 더 따라가요. NAI4.5는 1까지, NAI5는 5까지 써요.' },
    { id: 'allRefFid', n: '충실도', k: 'num', v: 1, min: 0, max: 1, step: 0.05, when: REF, old: 'Reference Fidelity', say: '높일수록 그림의 작은 부분까지 따라가요.' },
    { id: 'allRefType', n: '닮게 할 것', k: 'togs', v: 's', o: [['c', '인물'], ['o', '옷'], ['s', '그림체']], when: REF, old: 'Reference Type', say: '그림체만 켜 두면 그림 속 사람 · 옷은 따라 하지 않아요. 옷만 따로는 NAI5에서 돼요.' },
    { id: 'allVibePic', n: 'Vibe 그림', k: 'img', when: VIBE, old: 'Vibe 이미지 불러오기', say: '모든 그림에 Vibe로 보내는 그림이에요. 넣을 때 아래 세기 · 정보량으로 한 번 읽혀요.' },
    { id: 'allVibeStr', n: '세기', k: 'num', v: 0.6, min: 0, max: 1, step: 0.05, when: VIBE, old: 'Vibe Strength', say: '높을수록 분위기를 더 옮겨요.' },
    { id: 'allVibeIe', n: '정보량', k: 'num', v: 1, min: 0, max: 1, step: 0.05, when: VIBE, old: 'Vibe IE', say: '낮추면 색 · 분위기만, 높이면 생김새까지 조금 더 가져가요.' },
    { id: 'refSent', n: '지금 보내는 것', k: 'sent', items: [['go', '캐릭터 그림 · 정밀 참고', '그림에 나온 캐릭터마다 1장 (입은 코스튬 그림, 없으면 대표 그림)'], ['go', '모든 그림에 · 정밀 참고', '1장, 매번'], ['drop', '스타일 「기본」 · Vibe 그림', '정밀 참고와 같이 못 보내서 빠져요']],
      say: 'NovelAI는 정밀 참고와 Vibe를 한 그림에 같이 받지 않아요. 정밀 참고가 하나라도 있으면 Vibe는 빠지고, NAI5에는 Vibe가 없어요.' },
  ] });
}
/* ComfyUI 시트의 사용법은 워크플로 줄 이름 옆의 「도움말」로 갔다: 글을 적는 곳 옆에서 연다 (버튼 줄에 세 개를 두면 폰에서
   두 줄로 밀린다). 글은 플러그인이 넣고(src/ui2/comfy-help.ts), 「도움말 복사」는 그 글을 Markdown 그대로 건넨다 */
SHEETS.comfy.foot = [['연결 확인', 'pri']];
SHEETS.nightmareHelp = { name: 'Nightmare › 도움말', title: () => 'Nightmare 도움말', foot: [['도움말 복사', 'pri']],
  html: () => '<div class="news help"><p class="hint">Nightmare 앱에서 내보낸 JSON을 불러온 뒤 Omni용으로 바꾸기를 눌러요.</p></div>' };
SHEETS.comfyHelp = { name: 'ComfyUI › 도움말', title: () => 'ComfyUI 도움말', foot: [['도움말 복사', 'pri']],
  html: () => `<div class="news help"><p class="hint">워크플로 JSON 안의 <code>[[이름]]</code> 자리를 그 그림의 값으로 바꿔서 보내요.</p><div class="card"><b>프롬프트</b><ul><li><code>[[pos]]</code> 긍정 프롬프트</li><li><code>[[neg]]</code> 부정 프롬프트</li></ul></div><div class="card"><b>값이 없을 때 통째로 지우기</b><p class="sub">한 칸의 글 안에서 감싸요.</p><pre>[[#char2]]\n[[char2]]\n[[/char2]]</pre></div></div>` };
/* 캐릭터 시트 · 목소리: 이 캐릭터의 목소리 카드(이름으로 찾는다)가 없으면 줄을 고칠 수 없고, 카드를 만드는 버튼이 맨 위에 온다 */
{
  const [voice, own] = SHEETS.char.tabs[2].sections;
  voice.rows.unshift({ id: 'charVoiceMake', n: '목소리 카드', k: 'btn', o: [['목소리 카드 만들기', 'pri']], when: ['charVoice', ['0']] });
  own.rows.find(row => row.n === '크기').o = [['auto', '전체 설정대로'], ['-6', '-6 dB'], ['6', '+6 dB']];
  own.rows.find(row => row.n === '빠르기').o = [['', '전체 설정대로'], ['0.75', '0.75×'], ['1.25', '1.25×']];
  own.rows.find(row => row.n === '번역').o = [['', '전체 설정대로'], ['original', '안 함'], ['ja', '일본어'], ['en', '영어'], ['ko', '한국어']];
  own.adv.find(row => row.n === '목소리 모델').o = [['', '전체 설정대로'], ['s3-pro', 's3-pro'], ['s3-pro-free', 's3-pro-free'], ['s2.1-pro', 's2.1-pro'], ['s2-pro', 's2-pro'], ['s1', 's1'], ['drama-3', 'drama-3']];
}
/* 캐릭터 시트 · 표정: 어느 옷의 표정인지는 플러그인이 알려 주는 목록에서 고른다 (nude 칸이 있는지도 거기서 정해진다).
   목소리 카드와 열린 봇이 있어야 쓸 수 있다 */
{
  const rows = SHEETS.char.tabs[3].sections[0].rows;
  rows.unshift({ id: 'faceHint', n: '봇과의 채팅을 열어야 표정을 그릴 수 있어요', k: 'info', when: ['faceReady', ['0']] });
  // 옷장 button like the costume card's: the tiles (each costume's own picture) pop up over the sheet, as many as there are.
  Object.assign(rows.find(row => row.n === '어느 옷'), { id: 'faceCostume', k: 'tiles', closet: '표정', v: '0', o: [['0', '기본'], ['1', '1 · 교복'], ['2', '2 · 수영복'], ['3', '3 · 파자마']] });
}
/* 표정 편집: a sheet of the window now (the 1.x window showed under it). Nothing is kept before 저장 */
SHEETS.faceEdit.sub = '저장해야 바뀌어요';
SHEETS.faceEdit.foot = [['취소'], ['저장', 'pri']];
/* 옴니 뷰어: 뷰어를 끄는 스위치는 1.x에 없다 (그 이름의 스위치는 표정 그림 스위치였다). 첫 묶음은 '여는 곳'만 남긴다 */
{
  const first = AREAS.viewer.sections[0];
  first.t = '여는 곳'; first.rows = first.rows.filter(row => row.n !== '옴니 뷰어');
}
/* 표정 시트: 1.x의 표정 15가지 전부, 크기는 직접 적을 수 있다. 칸이 비면 회색 글씨의 기본 태그를 쓴다 */
SHEETS.faceWords.sections[0].rows = [{ n: "기본", k: 'text', v: '', ph: "closed mouth, light smile", face: "neutral" }, { n: "기쁨", k: 'text', v: '', ph: "2::smile::, open mouth, happy", face: "happy" }, { n: "웃음", k: 'text', v: '', ph: "2::laughing::, closed eyes, open mouth", face: "laugh" }, { n: "슬픔", k: 'text', v: '', ph: "2::sad::, frown, downcast eyes", face: "sad" }, { n: "울음", k: 'text', v: '', ph: "2::crying::, tears, streaming tears", face: "cry" }, { n: "화남", k: 'text', v: '', ph: "2::angry::, frown, clenched teeth", face: "angry" }, { n: "놀람", k: 'text', v: '', ph: "2::surprised::, wide-eyed, open mouth", face: "surprised" }, { n: "부끄러움", k: 'text', v: '', ph: "2::embarrassed::, blush, looking away", face: "embarrassed" }, { n: "두려움", k: 'text', v: '', ph: "2::scared::, wide-eyed, sweat", face: "scared" }, { n: "의기양양", k: 'text', v: '', ph: "2::smug::, smirk, half-closed eyes", face: "smug" }, { n: "진지", k: 'text', v: '', ph: "2::serious::, closed mouth", face: "serious" }, { n: "지침", k: 'text', v: '', ph: "2::tired::, half-closed eyes", face: "tired" }, { n: "갸웃", k: 'text', v: '', ph: "2::confused::, head tilt, sweatdrop", face: "confused" }, { n: "설렘", k: 'text', v: '', ph: "2::blush::, smile, half-closed eyes, heart", face: "love" }, { n: "불쾌", k: 'text', v: '', ph: "2::disgust::, frown, narrowed eyes", face: "disgust" }];
SHEETS.faceWords.sections[0].adv[0].ph = '한 줄에 하나 · pouting=sad';
{
  const [model, back, size] = SHEETS.faceDraw.sections[0].rows, adv = SHEETS.faceDraw.sections[0].adv;
  model.o = [['v5', 'V5'], ['v4', 'V4.5']]; model.v = 'v5';
  back.o = [['true', '투명'], ['false', '흰색']]; back.v = 'true';
  Object.assign(size, { v: '832x1216', o: [['832x1216', '세로 832×1216'], ['1024x1024', '정사각 1024×1024'], ['custom', '직접 정하기']], on: ['custom'], kids: [
    { n: '가로', k: 'num', v: 832, min: 512, max: 1600, step: 64, unit: 'px' }, { n: '세로', k: 'num', v: 1216, min: 512, max: 1600, step: 64, unit: 'px' },
  ] });
  adv[0].o = [['follow', '그림 설정대로'], ['high', '높게'], ['medium', '빠르게']]; adv[0].v = 'follow';
  adv[2].ph = '2::cowboy shot::, standing, looking at viewer, solo';
}
/* 번역 › 어느 말로: 직접을 고르면 언어 코드를 적는다 (1.x의 '언어 코드' 칸) */
{
  const lang = AREAS.sound.sections.find(sec => sec.t === '번역해서 듣기').rows[0].kids[0];
  Object.assign(lang, { o: [['ja', '일본어'], ['en', '영어'], ['custom', '직접']], on: ['custom'], kids: [{ n: '언어 코드', k: 'text', v: '', ph: 'ko, zh, fr …', old: '언어 코드' }] });
}
// Found by its name: the rows above it have been merged and moved (an index once put a second one at the end).
{ const adv = AREAS.link.sections[0].adv; adv[adv.findIndex(row => row.n === '기다리는 시간')] = { n: '기다리는 시간', k: 'num', v: 300, min: 30, max: 1800, step: 30, unit: '초', old: 'Timeout (sec)', note: 'ComfyUI · Nightmare' }; }
const BIND = [
  ['#assetTags', 'card.asset_nai_tags', { v: true, special: 'assetTags' }], ['#assetInline', 'card.asset_nai_tags', { v: true, special: 'assetInline' }], ['#assetVision', 'card.image_analysis_separate', { v: false }],
  ['#cfdName', 'cfd:name', {}], ['#cfdMemo', 'cfd:memo', {}], ['#cfdStore', 'cfd:store', { v: '' }],
  ['#cfdAppearance', 'cfd:appearance', {}], ['#cfdHairColor', 'cfd:hair_color', {}], ['#cfdHairStyle', 'cfd:hair_style', {}], ['#cfdEyeColor', 'cfd:eye_color', {}],
  ['#cfdHeight', 'cfd:height', {}], ['#cfdAge', 'cfd:age', {}], ['#cfdAttire', 'cfd:attire', {}], ['#cfdBottoms', 'cfd:bottoms', {}], ['#cfdAccessories', 'cfd:accessories', {}],
  ['#power', 'card.power', { v: true }],
  ['#theme', 'card.ui_theme', { v: 'sys', special: 'theme' }],
  ['#tint', 'card.ui_tint', { v: 'gold' }],
  ['manage/보기/PC에서 폭', 'card.ui_width', { v: 'normal' }],
  // 그림
  ['#whenDraw','card.stream_timing',{}], ['#whoDraw','card.stream_writer',{}],
  ['#drawBasis','card.stream_basis',{}], ['#drawBatch','card.stream_batch_size',{v:2,min:1,max:20}],
  ['#drawKeyword','card.stream_keywords',{}], ['#drawNow','card.stream_inline_autogen',{v:true}],
  ['#drawRescue','card.stream_rescue',{v:true}], ['#drawStart','card.auto_gen_on_reply',{as:'bool'}],
  ['draw/언제 그릴까/짧은 답장은 건너뛰기', 'card.auto_gen_char_limit_enabled', { v:false }],
  ['draw/언제 그릴까/짧은 답장은 건너뛰기>기준', 'card.auto_gen_char_limit', { v:500,min:0,max:20000,step:50 }],
  // No ceiling of its own beyond what fits: the chat's −/+ and the drawing have none, and a count over 20 set there was
  // pulled back to 20 the moment this row's −/+ was touched.
  ['#count', ['card.image_min', 'card.image_max'], { v: [3, 3], min: 1, max: 99 }],
  ['draw/언제 그릴까/처음 보는 인물은 외형부터 만들기', 'card.stream_fill_looks', { v:true }],
  ['draw/언제 그릴까/한 그림에 최대', 'card.character_max', { v: 6, min: 1, max: 6 }],
  ['draw/언제 그릴까/앞 대화 읽기', 'card.include_max', { v: 0, min: 0, max: 20 }],
  ['draw/언제 그릴까/저장된 캐릭터도 미리 알려 주기', 'card.stream_roster_all', { v: true }],
  ['draw/언제 그릴까/새 캐릭터를 목록 맨 앞에', 'card.stream_inline_cast_first', { v: true }],
  ['draw/언제 그릴까/에셋 정보 참고', 'card.stream_inline_asset_meta', { v: true }],
  ['draw/언제 그릴까/태그 괄호', 'card.stream_tag_bracket', { v: 'square', o: [['square', '[[ ]]'], ['math', '⟦ ⟧'], ['percent', '%% %%'], ['dollar', '$$ $$'], ['at', '@@ @@']] }],
  ['draw/무엇을 참고할까/로어북', 'card.lorebook', { v: true }],
  ['draw/무엇을 참고할까/캐릭터 설명', 'card.char_info', { v: true }],
  ['draw/무엇을 참고할까/내 페르소나', 'card.user_info', { v: true }],
  ['draw/무엇을 참고할까/전역 캐릭터는 지금 페르소나만', 'card.user_info_persona_only', { v: false }],
  ['draw/무엇을 참고할까/한 번 잡힌 외형 이어 쓰기', 'card.char_appearance', { v: true }],
  ['draw/무엇을 참고할까/로어북 추가 태그', 'card.lore_extra', { v: 'full', o: [['tags', '캐릭터 것만'], ['full', '전부'], ['off', '안 넣기']] }],
  ['draw/그림에 적을 것/문장 설명', 'card.natural_base', { v: 'detailed' }],
  ['draw/그림에 적을 것/옷', 'card.costume', { v: true }],
  ['draw/그림에 적을 것/키(신장)', 'card.character_height', { v: true }],
  ['draw/그림에 적을 것/나이', 'card.character_age', { v: true }],
  ['draw/그림에 적을 것/누굴 보는지', 'card.look_key', { v: false }],
  ['#stateMemory', ['card.state_memory', 'card.lite_state_memory'], { v: false, special: 'stateMemory' }],
  ['draw/그림에 적을 것/속옷 사용', 'card.underwear_enabled', { v: false }],
  ['draw/그림에 적을 것/화면에 보이는 것만', 'card.frame_tags', { v: true }],
  ['draw/그림에 적을 것/인물 자리 정하기', 'card.nai_use_coords', { v: true }],
  ['draw/그림에 적을 것/그림 비율 알아서', 'card.auto_aspect', { v: true }],
  ['draw/그림에 적을 것/그림 비율 알아서>그림 모양', 'nai.width', { special: 'orient' }],
  ['draw/그림에 적을 것/중심 인물', 'card.focus_character', { v: 'off', o: [['off', '없음'], ['female', '여성'], ['male', '남성'], ['auto', '모델이 고름']], on: ['female', 'male', 'auto'] }],
  ['draw/그림에 적을 것/중심 인물>세기', 'card.focus_weight', { v: 2, min: 0, max: 5, step: 0.1 }],
  ['draw/그림에 적을 것/중심 인물>얼마나 자주', 'card.focus_prompt', { v: 'default', o: [['default', '필요할 때만'], ['strong', '자주'], ['always', '항상'], ['manual', '직접 적기']] }],
  ['draw/그림에 적을 것/문장 언어', 'card.v5_natural_lang', { v: 'en' }],
  ['draw/그림에 적을 것/사람 수 태그', 'card.person_tag_mode', { v: 'gender', special: 'personTag', o: [['gender', '성별로 나눠'], ['girls', '인원수 girl'], ['people', '인원수 people'], ['off', '안 넣기']] }],
  ['draw/그림에 적을 것/사람 수 태그 세기', 'card.person_tag_weight', { v: 1, min: 0, max: 5, step: 1 }],
  ['draw/그림에 적을 것/혼자면 solo', 'card.person_tag_solo', { v: true }],
  ['draw/그림에 적을 것/아무도 없으면 no humans', 'card.no_humans_when_no_char', { v: true }],
  ['draw/그림에 적을 것/성기 태그는 보일 때만', 'card.genitals_when_visible', { v: false }],
  ['draw/그림에 적을 것/장소 태그 세기', 'card.location_tag_weight', { v: 0.6, min: 0, max: 5, step: 0.1 }],
  ['draw/항상 붙일 태그/맨 앞', 'card.fixed_prompt_prefix', { v: '' }],
  ['draw/항상 붙일 태그/품질 태그 앞', 'card.fixed_prompt_suffix', { v: '' }],
  ['draw/닮게 그리기/캐릭터마다 참고 그림 쓰기', 'card.char_ref_mode', { v: 'off', o: [['off', '안 씀'], ['vibe', 'Vibe'], ['image', 'Image']], on: ['vibe', 'image'] }],
  ['draw/닮게 그리기/캐릭터마다 참고 그림 쓰기>세기', 'card.char_ref_strength', { v: 0.6, min: 0.1, max: 5, step: 0.1 }],
  ['draw/닮게 그리기/캐릭터마다 참고 그림 쓰기>충실도', 'card.char_ref_fidelity', { v: 1, min: 0.1, max: 1, step: 0.1 }],
  ['draw/닮게 그리기/캐릭터마다 참고 그림 쓰기>닮게 할 것', 'card.char_ref_image_type', { v: 'cos', special: 'refParts', none: true }],
  ['draw/대사/그림에 대사 넣기', 'card.nai5_speech', { v: true }],
  ['draw/대사/그림에 대사 넣기>말풍선 세기', 'card.speech_bubble_weight', { v: 1.5, min: 0, max: 5, step: 0.1 }],
  ['draw/대사/그림에 대사 넣기>글씨 크게', 'card.speech_huge_text', { v: false }],
  ['draw/대사/그림에 대사 넣기>대사도 같이 세게', 'card.speech_text_weight', { v: true }],
  ['#mixComic', 'card.comic_gen_ratio', { v: 50, special: 'comicShare' }],
  ['#mixPov', 'card.pov_mode', { v: 0, special: 'povShare' }],
  ['#mixPovWeight', 'card.pov_weight', { v: 2, min: 0.1, max: 5, step: 0.1 }],
  ['draw/그림 종류/만화 모양', 'card.comic_aspect', { v: 'llm', o: [['llm', '알아서'], ['landscape', '가로'], ['portrait', '세로'], ['square', '정사각']] }],
  ['draw/그림 종류/만화 태그 요청', 'card.comic_llm_batch', { v: 'with_main', o: [['once', '답장마다 한 번'], ['per_shot', '그림마다'], ['with_main', '메인 태그와 함께']] }],
  ['draw/그림 종류/그리는 순서', 'card.comic_schedule', { v: 'overlap', o: [['overlap', '겹쳐서'], ['wait_taggers', '태그 다 쓰고']] }],
  ['draw/그림 종류/칸 자리', 'card.comic_coords', { v: 'ai_choice', o: [['llm', '모델이 알아서'], ['position', 'Position'], ['ai_choice', 'AI choice']] }],
  ['draw/그림 종류/Steps', 'card.comic_steps', { k: 'text', v: '', ph: '그대로' }],
  ['draw/그림 종류/가이던스', 'card.comic_cfg_scale', { k: 'text', v: '', ph: '그대로' }],
  ['draw/그림 종류/리스케일', 'card.comic_cfg_rescale', { k: 'text', v: '', ph: '그대로' }],
  ['draw/그림 종류/앞에 붙일 태그', 'card.comic_prompt_prefix', { v: '' }],
  ['draw/그림 종류/뒤에 붙일 태그', 'card.comic_prompt_suffix', { v: '' }],
  ['draw/화질 · 저장/두 배로 키우기', 'card.nai_auto_upscale', { v: false }],
  ['draw/화질 · 저장/저장 형식', 'card.image_png_original', { as: 'bool', v: 'false', o: [['false', 'WebP'], ['true', 'PNG 원본']], on: ['false'] }],
  ['draw/화질 · 저장/저장 형식>화질', 'card.image_webp_quality', { v: 90, min: 1, max: 100 }],
  ['draw/화질 · 저장/🆙 버튼이 하는 일', 'card.upscale_button_mode', { v: 'upscale', o: [['original', 'PNG 원본 받기'], ['upscale', 'Anlas로 키우기'], ['upscale_webp', '키워서 WebP로']] }],
  ['draw/화질 · 저장/그림 정보 같이 저장', 'card.image_webp_metadata', { v: false }],
  ['draw/화질 · 저장/채팅에 남길 땐 PNG', 'card.image_png_bake', { v: false }],
  ['draw/화질 · 저장/무손실 WebP', 'card.image_webp_lossless', { v: false }],
  // 프롬프트
  ['notes/모델 다루기/태그가 깨지면 다시 요청', 'card.llm_json_retry', { v: true }],
  ['notes/모델 다루기/역바 · 태칼 자동', 'card.llm_guardrail_preset', { v: 'none', o: [['none', '직접 정함'], ['auto', '모델 보고 자동'], ['gemini', 'Gemini'], ['deepseek', 'DeepSeek'], ['glm', 'GLM']], on: ['none'] }],
  ['notes/모델 다루기/역바 · 태칼 자동>역바', 'card.llm_reverse_bar', { v: 'off', o: [['off', '안 함'], ['memo', '비망록'], ['authority', '권위']] }],
  ['notes/모델 다루기/역바 · 태칼 자동>태칼', 'card.llm_tag_cal', { v: true }],
  ['notes/모델 다루기/가벼운 모델용 전처리', 'card.preprocessing', { v: false }],
  // API 연결
  // NAI 버전: 안 씀 · V5 항상 · V4.5 항상 · LLM이 알아서 as card.nai5_only · nai4_only · nai5_first (binds.ts naiVer), in all three places.
  ['link/그림 모델/NAI 버전', 'card.nai5_only', { special: 'naiVer' }], ['#drawNaiVer', 'card.nai5_only', { special: 'naiVer' }], ['#qsNaiVer', 'qs:naiVer', {}],
  ['link/그림 모델/V5 한도가 끝나면 V4로', 'card.nai4_fallback', { v: false }],
  ['link/그림 모델/쓸 곳', 'nai.backend', { v: 'nai' }],
  ['link/그림 모델/기다리는 시간', 'nai.backend_timeout_seconds', {}],
  // which settings a 글 모델 sheet edits is decided by the row that opened it
  ['link/글 모델/그림 태그 쓰기', null, { slot: 'llm' }],
  ['link/글 모델/만화 태그 쓰기', null, { slot: 'llm_roles.comic' }],
  ['link/글 모델/그림 보고 외형 읽기', null, { slot: 'llm_roles.autotag' }],
  ['link/글 모델/캐릭터 · 에셋 만들기', null, { slot: 'llm_roles.asset_char' }],
  ['@nai/키/V5 키', 'nai.api_keys_v5', { special: 'keys' }],
  ['@nai/키/V4 키', 'nai.api_keys_v4', { special: 'keys' }],
  ['@nai/모델/V5', 'nai.model_v5', { v: 'nai-diffusion-5-full', mirror: ['5', 'nai.model'] }],
  ['@nai/모델/V5 품질', 'nai.effort_v5', { v: 'high' }], ['#drawEffort', 'nai.effort_v5', { v: 'high' }],
  ['@nai/모델/V4', 'nai.model_v4', { v: 'nai-diffusion-4-5-full', mirror: ['4', 'nai.model'] }],
  ['@nai/모델/크기', 'nai.width', { v: '832x1216', special: 'size', dims: ['nai.width', 'nai.height'] }],
  ['@nai/모델/크기>가로', 'nai.width', {}], ['@nai/모델/크기>세로', 'nai.height', {}],
  ['@nai/모델/Steps · V5', 'nai.steps_v5', { mirror: ['5', 'nai.steps'] }], ['@nai/모델/Steps · V4', 'nai.steps_v4', { mirror: ['4', 'nai.steps'] }],
  ['@nai/모델/샘플러 · V5', 'nai.sampler_v5', { mirror: ['5', 'nai.sampler'] }], ['@nai/모델/샘플러 · V4', 'nai.sampler_v4', { mirror: ['4', 'nai.sampler'] }],
  ['@nai/모델/스케줄', 'nai.scheduler', {}], ['@nai/모델/가이던스', 'nai.cfg_scale', {}], ['@nai/모델/리스케일', 'nai.cfg_rescale', {}],
  ['@nai/모델/Variety+', 'nai.variety_plus', {}], ['@nai/모델/품질 태그 붙이기', 'nai.apply_quality_tags', {}], ['@nai/모델/SDXL식 강조', 'nai.sdxl_emphasis', {}],
  ['@nai/모델/이름', 'nai.provider', {}], ['@nai/모델/주소', 'nai.request_url', {}],
  ['@nightmare/연결/주소', 'nai.nightmare_url', {}], ['@nightmare/연결/API 토큰', 'nai.nightmare_api_key', { special: 'key' }],
  ['@nightmare/그림/가져올 그림', 'nai.nightmare_output', {}],
  ['@nightmare/그림/플로우>플로우 내용', 'nai.nightmare_workflow_json', {}],
  ['@nightmare/그림/플로우', 'nai.nightmare_flow', {}], ['@nightmare/그림/옴니 참고 그림', 'nai.nightmare_references', {}],
  ['@nightmare/그림/해상도 자동 조절', 'nai.nightmare_auto_size', {}],
  ['@nightmare/그림/모델', 'nai.nightmare_model', {}], ['@nightmare/그림/샘플러', 'nai.nightmare_sampler', {}],
  ['@nightmare/그림/강조 태그 변환', 'nai.nightmare_weights', {}], ['@nightmare/그림/생성값 직접 지정', 'nai.nightmare_custom', {}],
  ['@nightmare/그림/생성값 직접 지정>스텝', 'nai.nightmare_steps', {}], ['@nightmare/그림/생성값 직접 지정>가이던스', 'nai.nightmare_cfg', {}],
  ['@comfy/연결/주소', 'nai.comfy_url', {}], ['@comfy/연결/워크플로 내용', 'nai.comfy_workflow_json', {}],
  ['@llm/모델/어느 모델', '{s}.source', { special: 'llmSource' }],
  ['@llm/모델/어느 모델>서비스', '{s}.provider', { special: 'llmProvider' }],
  ['@llm/모델/어느 모델>모델 이름', '{s}.model', {}], ['@llm/모델/어느 모델>주소', '{s}.endpoint', {}],
  ['@llm/모델/어느 모델>키', '{s}.api_key', { special: 'key' }],
  ['@llm/모델/온도', '{s}.temperature', {}], ['@llm/모델/가장 길게', '{s}.max_tokens', {}], ['@llm/모델/생각', '{s}.reasoning_effort', {}],
  ['@llm/모델/서비스 계정 JSON', '{s}.service_account_json', { special: 'secretText' }],
  ['@llm/모델/Vertex 지역', '{s}.vertex_region', {}], ['@llm/모델/Anthropic 버전', '{s}.anthropic_version', {}],
  // 소리
  ["#ttsOn", "tts:enabled", { v: false, special: 'ttsPower' }],
  ["sound/목소리/목소리로 읽기>새 답장이 오면 바로", "tts:autoReply", { v: false }],
  ["sound/목소리/목소리로 읽기>끝까지 이어 읽기", "tts:continuous", { v: true }],
  ["sound/목소리/목소리로 읽기>나레이션도", "tts:narration", { v: true }],
  ["sound/목소리/목소리로 읽기>이름 없는 큰따옴표", "tts:bareQuote", { v: 'narration' }],
  ["sound/목소리/목소리로 읽기>빠르기", "tts:rate", { v: '1', special: 'rate', o: [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5].map(rate => [String(rate), rate + '×']) }],
  ["sound/목소리/목소리로 읽기>크기", "tts:volume", { v: 95, scale: 100 }],
  ["sound/목소리/▶ 누르면 읽기", "tts:clickPlay", { v: true }],
  ["sound/목소리/마우스를 올리면 읽기", "tts:hoverPlay", { v: false }],
  ["sound/목소리/그림 속 글도 읽기", "tts:illustration", { v: false }],
  ["sound/목소리/나레이션 크기", "tts:narrationVolume", { v: 95, special: 'narrVol' }],
  ["sound/목소리/생각은 울리게", "tts:thoughtEcho", { v: 'light', o: [['off', '안 함'], ['light', '약하게'], ['medium', '중간'], ['strong', '강하게']] }],
  ["sound/목소리/크기 고르게", "tts:normalize", { v: true }],
  ["sound/목소리/말 중간 감정", "tts:inlineTags", { v: true }],
  ["sound/목소리/메인 모델에게 전할 말", "tts:cueNote", { v: 'Never tag shouting, screaming or yelling: even a scream or an angry line is voiced at normal volume, never shrill.' }],
  ["sound/목소리/기본 억양", "tts:toneAccent", { v: 'off' }], ["sound/목소리/추가할 억양", "tts:tone", { v: '' }],
  ["sound/목소리/고를 수 있는 빠르기", "tts:rates", { v: '0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5', special: 'rates' }],
  ["sound/읽지 않을 것/짧은 줄", "tts:skipChars", { v: 1, min: 0, max: 200 }],
  ["sound/읽지 않을 것/기호만 있는 줄", "tts:skipSymbolOnly", { v: true }],
  ["sound/읽지 않을 것/괄호 안", "tts:omitParenText", { v: false }],
  ["sound/읽지 않을 것/이 말이 든 줄", "tts:excludeText", { v: '┣, ::, DD_, ✨Upcoming' }],
  ["sound/읽지 않을 것/빼고 읽을 글자", "tts:omitCharacters", { v: '[, ], (, )' }],
  ["sound/읽지 않을 것/빼고 읽을 정규식", "tts:omitRegex", { v: '' }],
  ["sound/새 인물의 목소리/알아서 정해 주기", "tts:autoAssign", { v: true }],
  ["sound/새 인물의 목소리/알아서 정해 주기>고르는 방법", "tts:selector", { v: 'embedding', o: [['embedding', '뜻 비교 (임베딩)'], ['jev', 'JEV'], ['llm', '글 모델 (LLM)']] }],
  ["sound/새 인물의 목소리/고를 때 대화도 보여 주기", "tts:assignWithChat", { v: true }],
  ["sound/새 인물의 목소리/첫 대사 이모지로 고르기", "tts:cueEmoji", { v: false }],
  ["sound/새 인물의 목소리/JEV에게 전할 말", "tts:jevNote", { v: '' }],
  ["sound/새 인물의 목소리/기본 목소리만 쓰기", "tts:defaultOnly", { v: false }],
  ["sound/새 인물의 목소리/기본 목소리만 쓰기>목소리를 정한 캐릭터도", "tts:defaultOverCard", { v: false }],
  ["sound/번역해서 듣기/번역", "tts:translation.provider", { v: 'google-free', special: 'trProvider', on: ['llm', 'google-free', 'google', 'deepl'], o: [['off', '안 함'], ['llm', '글 모델 (LLM)'], ['google-free', 'Google · 무료'], ['google', 'Google Cloud'], ['deepl', 'DeepL']] }],
  ["sound/번역해서 듣기/번역>어느 말로", "tts:translation.language", { v: 'ja', special: 'trLang' }],
  ["sound/번역해서 듣기/번역>어느 말로>언어 코드", "tts:translation.language", { v: '' }],
  ["#bgmOn", "snd:bgmEnabled", { v: false }],
  ["sound/음악/배경 음악>크기", "snd:bgmVolume", { v: 29, scale: 100 }],
  ["sound/음악/배경 음악>목소리가 나올 때", "snd:duck", { v: 26, scale: 100 }],
  ["sound/음악/배경 음악>고르는 방법", "snd:bgmMatcher", { v: 'auto', o: [['auto', '알아서'], ['tag', '글자만 (낱말) · 무료'], ['embedding', '뜻 비교 (임베딩)'], ['jev', 'JEV'], ['llm', '글 모델 (LLM)']] }],
  ["sound/음악/곡이 바뀔 때 겹치기", "snd:crossfadeMs", { v: 0.5, scale: 0.001, min: 0, max: 10, step: 0.5 }],
  ["sound/음악/읽는 자리에 맞춰 곡 바꾸기", "snd:listBgm", { v: true }],
  ["sound/음악/모델에게 음악 표시 받기", "snd:bgmPrompt", { v: true }],
  ["sound/음악/무엇을 보고 고를까", "snd:bgmBasis", { v: 'tags', o: [['tags', '음악 표시'], ['message', '메시지 전체'], ['both', '둘 다']] }],
  ["sound/음악/쓸 수 있는 음악 표시", "snd:bgmTags", { v: '', special: 'tags' }],
  ["sound/음악/유튜브 링크 재생", "snd:youtubeBgm", { v: true }],
  ["sound/음악/유튜브 링크 재생>유튜브 창 숨기기", "snd:youtubeHidden", { v: true }],
  ["sound/효과음/효과음", "snd:sfxEnabled", { v: false }],
  ["sound/효과음/효과음>크기", "snd:sfxVolume", { v: 100, scale: 100 }],
  ["sound/효과음/효과음>언제", "snd:sfxAutoPlay", { v: 'reply', o: [['reply', '읽으면서'], ['button', '누를 때만']] }],
  ["sound/효과음/효과음>고르는 방법", "snd:sfxMatcher", { v: 'auto', o: [['auto', '알아서'], ['tag', '글자만 (낱말) · 무료'], ['embedding', '뜻 비교 (임베딩)'], ['embedding-only', '뜻 비교만 (임베딩) · 낱말 안 씀'], ['jev', 'JEV'], ['jev-only', 'JEV만 · 낱말 안 씀'], ['llm', '글 모델 (LLM)']] }],
  ["sound/효과음/모델에게 효과음 표시 받기", "snd:sfxCue", { v: true }],
  ["sound/효과음/맞는 게 없으면 만들기", "snd:sfxAutoCreate", { v: false }],
  ["sound/효과음/맞는 게 없으면 만들기>길이", "snd:sfxDuration", { v: 0, min: 0, max: 30, step: 0.5 }],
  ["sound/효과음/크기 고르게", "snd:sfxNormalize", { v: true }],
  ["sound/효과음/앞뒤 조용한 부분 건너뛰기", "snd:sfxTrim", { v: true }],
  ["sound/효과음/가장 길게", "snd:sfxMaxSec", { v: 3, min: 0, max: 60, step: 0.5 }],
  ["sound/효과음/함께 볼 앞뒤 문단", "snd:sfxStorySpan", { v: 1, min: 1, max: 3 }],
  ["sound/효과음/효과음 설명 붙이기", "snd:sfxHint", { v: false }],
  ["sound/효과음/이어 읽기에도 넣기", "snd:listSfx", { v: true }],
  ["sound/효과음/▶를 다른 모듈보다 앞에", "snd:sfxFirst", { v: true }],
  ["sound/채팅에 보이는 모습/말한 사람 이름", "tts:hideName", { v: true, special: 'showName' }],
  ["sound/채팅에 보이는 모습/억양", "tts:hideTone", { v: true, invert: true }],
  ["sound/채팅에 보이는 모습/이모지", "tts:hideEmoji", { v: true, invert: true }],
  ["sound/채팅에 보이는 모습/▶ 자리 비워 두기", "tts:controlGutter", { v: false }],
  ["sound/채팅에 보이는 모습/소리 진행 알림", "tts:toast", { v: true }],
  ["sound/저장 공간/미리 만들어 둘 줄", "tts:prefetch", { v: 50, min: 0, max: 50 }],
  ["sound/저장 공간/한꺼번에 만들기", "tts:concurrency", { v: 5, min: 1, max: 5, special: 'slots' }],
  ["sound/저장 공간/목소리 저장 한도", "tts:cacheMb", { v: 10, min: 1, max: Number.MAX_SAFE_INTEGER, step: 10 }],
  ["sound/저장 공간/음악 저장 한도", "snd:bgmCacheMb", { v: 200, min: 0, max: 4000, step: 50 }],
  ["sound/저장 공간/파일 하나 한도", "snd:maxFileMb", { v: 8, min: 1, max: 50 }],
  // 옴니 뷰어
  ["viewer/여는 곳/채팅 버튼으로 열기", ["view:floatResume","view:floatCenter"], { v: '0', special: 'twoFlags' }],
  ["viewer/여는 곳/☰ 메뉴로 열기", ["view:menuResume","view:menuCenter"], { v: 'b', special: 'twoFlags' }],
  ["viewer/글/대사 표시", "view:nvl", { v: 'false', as: 'bool' }],
  ["viewer/글/대사 표시>이름 표시", "view:nvlNames", { v: true }],
  ["viewer/글/대사 표시>문단별로 자르기", "view:nvlPaged", { v: true }],
  ["viewer/글/대사 표시>다음 대사 미리 보기", "view:nvlPreview", { v: true }],
  ["viewer/글/대사 표시>다음 대사 미리 보기>흐림", "view:nvlBlur", { v: 6 }],
  ["viewer/글/대사 표시>다음 대사 미리 보기>불투명도", "view:nvlOpacity", { v: 15 }],
  ["viewer/글/대사 표시>고사양 애니메이션", "view:nvlMotion", { v: false }],
  ["viewer/글/인물 표시", "view:showCast", { v: true }],
  ["viewer/글/대사 글꼴", "view:textFont", { v: 'risu' }],
  ["viewer/글/대사 글꼴>글꼴 이름", "view:fontName", { v: '' }],
  ["viewer/글/글자 크기", "view:textSize", { v: 'normal', o: [['small', '작게'], ['normal', '보통'], ['large', '크게'], ['xlarge', '아주 크게']] }],
  ["viewer/글/글자 빠르기", "view:speed", { v: 'fast', o: [['instant', '즉시'], ['fast', '빠르게'], ['normal', '보통'], ['slow', '느리게']] }],
  ["viewer/글/◀ 이전 버튼", "view:backTile", { v: false }],
  ["viewer/글/장면으로 띄우지 않을 말", "view:skipWords", { v: '', ph: '예: 상태창, OOC, 시스템' }],
  ["viewer/글/risu64로 숨긴 글 풀어 읽기", "view:revealBase64", { v: false }],
  ["#emoPopup", "sto:popup", { v: false }],
  ["viewer/감정 에셋/감정 에셋 사용", "emo:enabled", { v: true }],
  ["viewer/감정 에셋/감정 에셋 사용>없는 표정은 그려서 채우기", "emo:autoGenerate", { v: true }],
  ["viewer/감정 에셋/감정 에셋 사용>봇에 든 그림 쓰기", "emo:useExisting", { v: true }],
  ["viewer/감정 에셋/감정 에셋 사용>배경 지우기", "emo:autoCutout", { v: true }],
  ["viewer/감정 에셋/감정 에셋 사용>테두리", "view:outline", { none: true }],
  ["viewer/감정 에셋/감정 에셋 사용>숨쉬기", "view:breathe", { v: true }],
  ["viewer/감정 에셋/감정 에셋 사용>통통 튀기", "view:bounce", { v: true }],
  ["viewer/감정 에셋/감정 에셋 사용>말한 뒤 남는 줄", "view:stageReach", { v: '3', as: 'num', o: [['1', '1줄'], ['2', '2줄'], ['3', '3줄'], ['4', '4줄'], ['5', '5줄'], ['0', '답장 끝까지']] }],
  ["viewer/감정 에셋/옷마다 따로", "emo:costumes", { v: false, gate: 'costumes' }],
  ["viewer/감정 에셋/기본 nude", "emo:nude", { v: false, gate: 'nude' }],
  ["viewer/감정 에셋/천박모드", "emo:nudeAll", { v: false, gate: 'faces' }],
  ["viewer/감정 에셋/무기 · 소품 태그 빼기", "emo:dropAccessories", { v: false, gate: 'faces' }],
  ["viewer/배경/장소 배경", "emo:placeBackgrounds", { v: true }],
  ["viewer/배경/장소 배경>흐리게", "view:bgBlur", { v: '3', as: 'num', o: [['0', '선명하게'], ['1', '아주 약하게'], ['2', '약하게'], ['3', '보통'], ['5', '강하게'], ['8', '아주 강하게'], ['12', '가장 강하게']] }],
  ["viewer/배경/장소 배경>장소가 안 적힌 답장", "view:bgPick", { v: 'auto', o: [['auto', '알아서'], ['jev', 'JEV'], ['embedding', '뜻 비교 (임베딩)'], ['off', '고르지 않음']] }],
  ["viewer/배경/모델에게 장소 받기", "view:placeModule", { v: false, special: 'placeModule', gate: 'places' }],
  ["viewer/배경/배경 그림체", "emo:bgPreset", { v: 'bot', gate: 'places' }],
  ["viewer/배경/배경 앞에 붙일 태그", "emo:bgPrefix", { v: '2::no humans::, scenery, wide shot, detailed background', gate: 'places' }],
  ["draw/그림 종류/샘플러", "card.comic_sampler", { v: '', o: [['', '그림과 같게'], ['k_euler_ancestral', 'Euler Ancestral'], ['k_euler', 'Euler'], ['k_dpmpp_2s_ancestral', 'DPM++ 2S Ancestral'], ['k_dpmpp_2m_sde', 'DPM++ 2M SDE'], ['k_dpmpp_2m', 'DPM++ 2M'], ['k_dpmpp_sde', 'DPM++ SDE']] }],
  ["link/소리 모델/목소리 만드는 곳", "tts:engine", { v: 'fish', o: [['fish', 'Fish Audio'], ['irodori', 'Irodori · 내 서버'], ['qwen3', 'Qwen3-TTS · 내 서버'], ['voicevox', 'VOICEVOX · 내 PC'], ['gemini', 'Gemini'], ['elevenlabs', 'ElevenLabs']] }],
  ["manage/창/Omni 창>대사 · 음악 탭", "tts:viewer", { v: true }],
  ["manage/창/Omni 창>그림 창", "card.picture_window", { v: 'off' }],
  ['@faceDraw/그리기/모델', 'emo:family', {}],
  ['@faceDraw/그리기/배경', 'emo:transparent', { as: 'bool' }],
  ['@faceDraw/그리기/크기', 'emo:width', { special: 'size', dims: ['emo:width', 'emo:height'] }],
  ['@faceDraw/그리기/크기>가로', 'emo:width', {}], ['@faceDraw/그리기/크기>세로', 'emo:height', {}],
  ['@faceDraw/그리기/품질', 'emo:effort', {}],
  ['@faceDraw/그리기/앞에 붙일 태그', 'emo:prefix', {}], ['@faceDraw/그리기/자세', 'emo:pose', {}],
  ['@faceDraw/그리기/뒤에 붙일 태그', 'emo:suffix', {}], ['@faceDraw/그리기/빼는 태그', 'emo:excludeTags', {}],
  ['@faceWords/표정마다 쓸 태그/기본', 'emo:faceTags.neutral', { special: 'faceTag' }],
  ['@faceWords/표정마다 쓸 태그/기쁨', 'emo:faceTags.happy', { special: 'faceTag' }],
  ['@faceWords/표정마다 쓸 태그/웃음', 'emo:faceTags.laugh', { special: 'faceTag' }],
  ['@faceWords/표정마다 쓸 태그/슬픔', 'emo:faceTags.sad', { special: 'faceTag' }],
  ['@faceWords/표정마다 쓸 태그/울음', 'emo:faceTags.cry', { special: 'faceTag' }],
  ['@faceWords/표정마다 쓸 태그/화남', 'emo:faceTags.angry', { special: 'faceTag' }],
  ['@faceWords/표정마다 쓸 태그/놀람', 'emo:faceTags.surprised', { special: 'faceTag' }],
  ['@faceWords/표정마다 쓸 태그/부끄러움', 'emo:faceTags.embarrassed', { special: 'faceTag' }],
  ['@faceWords/표정마다 쓸 태그/두려움', 'emo:faceTags.scared', { special: 'faceTag' }],
  ['@faceWords/표정마다 쓸 태그/의기양양', 'emo:faceTags.smug', { special: 'faceTag' }],
  ['@faceWords/표정마다 쓸 태그/진지', 'emo:faceTags.serious', { special: 'faceTag' }],
  ['@faceWords/표정마다 쓸 태그/지침', 'emo:faceTags.tired', { special: 'faceTag' }],
  ['@faceWords/표정마다 쓸 태그/갸웃', 'emo:faceTags.confused', { special: 'faceTag' }],
  ['@faceWords/표정마다 쓸 태그/설렘', 'emo:faceTags.love', { special: 'faceTag' }],
  ['@faceWords/표정마다 쓸 태그/불쾌', 'emo:faceTags.disgust', { special: 'faceTag' }],
  ['@faceWords/표정마다 쓸 태그/낱말 더하기', 'emo:words', { special: 'faceWords' }],
  // 소리 연결
  ['link/소리 모델/효과음 · 음악 만들기', null, { slot: 'sfxgen' }],
  ['link/고르는 모델/글 모델', null, { slot: 'tts:llm' }],
  ['link/고르는 모델/JEV', null, { slot: 'jev' }],
  ['link/고르는 모델/뜻 비교', null, { slot: 'embed' }],
  ['link/번역/번역 연결', null, { slot: 'trans' }],
  ['#trLlm', null, { slot: 'tts:translation.llm' }],
  ['#fishVia', 'tts:fish.via', {}], ['#fishRouterKey', 'tts:fish.routerKey', { special: 'key' }], ['#fishKey', 'tts:fish.key', { special: 'key' }],
  ['#fishModel', 'tts:fish.model', { special: 'orOwn' }], ['#fishModelName', 'tts:fish.model', {}],
  ['#iroUrl', 'tts:irodori.url', {}], ['#iroKey', 'tts:irodori.key', { special: 'key' }], ['#iroVoice', 'tts:irodori.voice', {}], ['#iroVersion', 'tts:irodori.version', { v: 'v4' }], ['#iroModel', 'tts:irodori.model', {}], ['#iroFormat', 'tts:irodori.format', {}],
  ['#gemVia', 'tts:gemini.via', {}], ['#gemKey', 'tts:gemini.key', { special: 'key' }], ['#gemRouterKey', 'tts:fish.routerKey', { special: 'key' }], ['#gemSa', 'tts:gemini.serviceAccountJson', { special: 'secretText' }], ['#gemLoc', 'tts:gemini.location', {}],
  ['#gemModel', 'tts:gemini.model', {}], ['#gemVoice', 'tts:gemini.voice', {}], ['#gemPersona', 'tts:gemini.persona', {}], ['#gemAssign', 'tts:gemini.assign', {}],
  ['#elKey', 'tts:eleven.key', { special: 'key' }], ['#elModel', 'tts:eleven.model', { special: 'orOwn' }], ['#elModelName', 'tts:eleven.model', {}], ['#elStability', 'tts:eleven.stability', { v: '', special: 'pick' }],
  ['#qwUrl', 'tts:qwen3.url', {}], ['#qwModel', 'tts:qwen3.model', {}], ['#qwVoice', 'tts:qwen3.voice', {}], ['#vvUrl', 'tts:voicevox.url', {}], ['#vvVoice', 'tts:voicevox.voice', {}],
  ['#vocCloneUrl', 'voc:cloneUrl', {}], ['#vocCloneWords', 'voc:cloneWords', {}], ['#elVoice', 'tts:eleven.voice', {}],
  ['#workApi', null, { slot: 'booru' }], ['#workApiFromManage', null, { slot: 'booru' }],
  ['#workSite','work:site',{}], ['#workDanLogin','work:danLogin',{}], ['#workDanKey','work:danKey',{special:'key'}],
  ['#workGelId','work:gelId',{}], ['#workGelKey','work:gelKey',{special:'key'}],
  ['#workGlobal','work:global',{}], ['#workAuto','work:auto',{}], ['#workPosts','work:posts',{}],
  ['#workPhotoCacheMB','work:photoCacheMB',{}],
  ['#sfxKey', 'snd:elevenKey', { special: 'key' }],
  ['#jevSite', 'tts:jev.url', { special: 'jevSite' }], ['#jevModel', 'tts:jev.model', {}], ['#jevKey', 'tts:jev.key', { special: 'key' }], ['#jevUrl', 'tts:jev.url', {}], ['#jevFormat', 'tts:jev.format', {}],
  ['#embSite', 'snd:embed.provider', { special: 'embedSite' }], ['#embModel', 'snd:embed.model', {}], ['#embKey', 'snd:embed.key', { special: 'key' }], ['#embUrl', 'snd:embed.endpoint', {}],
  // each translation service keeps its own key; the one in use is also copied to translation.key, which the request reads
  ['#trGoogle', 'tts:translation.googleKey', { special: 'key', alsoWhen: ['tts:translation.provider', 'google', 'tts:translation.key'] }],
  ['#trDeepl', 'tts:translation.deeplKey', { special: 'key', alsoWhen: ['tts:translation.provider', 'deepl', 'tts:translation.key'] }],
  ['#trPlan', 'tts:translation.url', { special: 'deeplPlan' }],
  // 프롬프트: 노트와 프롬프트 글
  ['#noteMain', 'prm:author_note', { v: 'custom', special: 'notePreset' }],
  ['#noteMain2', 'ui:noteSecond', { v: 'custom', special: 'notePreset' }],
  ['@noteEdit/내용/이름', 'ui:noteName', {}],
  ['@noteEdit2/내용/이름', 'ui:noteName2', {}],
  ['@noteEdit/내용/글', 'prm:author_note', { special: 'noteText' }],
  ['@noteEdit2/내용/글', 'ui:noteSecond', { special: 'noteText' }],
  ['notes/작가의 노트/만화 노트', null, { slot: 'card.comic_author_note' }],
  ['notes/작가의 노트/내 시점 (pov) 노트', null, { slot: 'card.pov_author_note' }],
  ['notes/작가의 노트/에셋 태거 노트', null, { slot: 'prm:asset_author_note' }],
  ['notes/작가의 노트/전체 공통 노트', null, { slot: 'prm:global_author_note' }],
  ['@noteText/내용/글', '{s}', {}],
  ['notes/프롬프트/캐릭터 공통 태그', null, { slot: 'prm:character_common' }],
  ['notes/프롬프트/tagger', null, { slot: 'prm:tagger' }],
  ['notes/프롬프트/format', null, { slot: 'prm:format' }],
  ['notes/프롬프트/prefill', null, { slot: 'prm:prefill' }],
  ['notes/프롬프트/prefill_user', null, { slot: 'prm:prefill_user' }],
  ['notes/프롬프트/jailbreak', null, { slot: 'prm:jailbreak' }],
  ['notes/프롬프트/전처리', null, { slot: 'prm:preprocess' }],
  ['notes/프롬프트/preset_1', null, { slot: 'prm:preset_1' }],
  ['notes/프롬프트/lore_inject', null, { slot: 'prm:lore_inject' }],
  ['notes/프롬프트/char_inject', null, { slot: 'prm:char_inject' }],
  ['notes/프롬프트/appearance_inject', null, { slot: 'prm:appearance_inject' }],
  ['notes/프롬프트/command_reroll', null, { slot: 'prm:command_reroll' }],
  ['notes/프롬프트/command_char_edit', null, { slot: 'prm:command_char_edit' }],
  ['notes/프롬프트/lorefilter_scan', null, { slot: 'prm:lorefilter_scan' }],
  ['notes/프롬프트/comic', null, { slot: 'prm:comic' }],
  ['@prompt/내용/글', '{s}', {}],
  // 캐릭터 시트 · 외형과 옷
  ['@char/기본/이름', 'chr:name', {}], ['@char/기본/성별', 'chr:gender', { v: 'girl' }], ['@char/기본/쓰는 곳', 'chr:scope', { v: 'session' }],
  ['@char/기본/다르게 부르는 이름', 'chr:aliases', {}],
  ['@char/기본/성', 'chr:surname', {}], ['@char/기본/성 · 한영 표기', 'chr:surname_variants', {}],
  ['@char/기본/성을 뺀 이름', 'chr:given_name', {}], ['@char/기본/이름 · 한영 표기', 'chr:given_name_variants', {}], ['@char/기본/원작 캐릭터 태그', 'chr:original', {}],
  ['@char/생김새/머리 색', 'chr:hair_color', {}], ['@char/생김새/머리 모양', 'chr:hair_style', {}], ['@char/생김새/눈', 'chr:eye_color', {}], ['@char/생김새/얼굴', 'chr:face', {}],
  ['@char/생김새/키', 'chr:height', {}], ['@char/생김새/나이', 'chr:age', {}], ['@char/생김새/가슴', 'chr:breast_size', {}],
  ['@char/생김새/상체', 'chr:upper_body', {}], ['@char/생김새/하체', 'chr:lower_body', {}], ['@char/생김새/손', 'chr:hands', {}], ['@char/생김새/발', 'chr:shoes', {}],
  ['@char/생김새/벗었을 때만 · 상체', 'chr:nude_upper', {}], ['@char/생김새/벗었을 때만 · 하체', 'chr:nude_lower', {}], ['@char/생김새/성기', 'chr:penis_size', {}], ['@char/생김새/외형 태그 전부', 'chr:appearance', {}],
  ['@char/옷 고르기/지금 옷', 'chr:costume', { v: '0', special: 'costume' }], ['@char/옷 고르기/옷 이름', 'chr:costumeName', {}], ['@char/옷 고르기/언제 입을까', 'chr:note', {}],
  ['@char/옷 고르기/이 옷일 때 참고 그림', 'chr:costumeRef', { v: '' }], ['#chrRefUse', 'chr:refUse', { v: '' }], ['#chrRefStrength', 'chr:refStrength', {}], ['#chrRefFidelity', 'chr:refFidelity', {}],
  ['@char/입는 것/윗옷', 'chr:attire', {}], ['@char/입는 것/윗옷 그대로 두기', 'chr:attire_locked', {}], ['@char/입는 것/아래옷', 'chr:bottoms', {}], ['@char/입는 것/아래옷 그대로 두기', 'chr:bottoms_locked', {}],
  ['@char/입는 것/소품 · 무기', 'chr:accessories', {}], ['@char/입는 것/소품 그대로 두기', 'chr:accessories_locked', {}],
  // 모든 그림에: one way for the one picture (binds.ts globalRef), then the numbers of that way
  ['#allRef', 'nai.image_reference', { v: 'off', special: 'globalRef' }],
  ['#allRefStr', 'nai.image_reference_strength', {}], ['#allRefFid', 'nai.image_reference_fidelity', {}], ['#allRefType', 'nai.image_reference_type', { v: 's', special: 'refParts', none: true }],
  ['#allVibeStr', 'nai.vibe_transfer_strength', {}], ['#allVibeIe', 'nai.vibe_transfer_information_extracted', {}],
  // 캐릭터 시트 · 목소리 (목소리 카드가 있어야 고칠 수 있다)
  ['@char/목소리/분위기', 'tvc:tags', { gate: 'tvc' }], ['@char/목소리/목소리 성별', 'tvc:gender', { v: 'unknown', gate: 'tvc' }], ['@char/목소리/옷마다 다른 목소리', 'tvc:costumeVoice', { gate: 'tvc' }],
  ['@char/이 캐릭터만/크기', 'tvc:gain', { v: 'auto', gate: 'tvc', special: 'pick' }], ['@char/이 캐릭터만/빠르기', 'tvc:rate', { v: '', gate: 'tvc', special: 'pick' }],
  ['@char/이 캐릭터만/번역', 'tvc:language', { v: '', gate: 'tvc', special: 'pick' }], ['@char/이 캐릭터만/억양', 'tvc:tone', { gate: 'tvc' }],
  ['@char/이 캐릭터만/목소리 바꾸기', 'tvc:fixed', { v: 'auto', gate: 'tvc' }], ['@char/이 캐릭터만/목소리 모델', 'tvc:model', { v: '', gate: 'tvc', special: 'pick' }], ['@char/이 캐릭터만/Fish 주소', 'tvc:fishId', { gate: 'tvc' }],
  ['#faceCostume', 'fce:costume', { special: 'pick' }],
  ['#noteChatMain', 'nte:chat.main_note', { v: '', special: 'pick' }], ['#noteChatPick', 'nte:chat.preset_id', { v: '', special: 'pick' }],
  ['#noteChatMain2', 'nte:chat.main_note2', { v: '', special: 'pick' }],
  ['#noteBotMain', 'nte:bot.main_note', { v: '', special: 'pick' }], ['#noteBotPick', 'nte:bot.preset_id', { v: '', special: 'pick' }],
  ['#noteBotMain2', 'nte:bot.main_note2', { v: '', special: 'pick' }],
  ['#noteChatStyle', 'nte:chat.preset', { v: '', special: 'pick' }], ['#noteChatBefore', 'nte:chat.prefix', {}], ['#noteChatAfter', 'nte:chat.suffix', {}], ['#noteChatPlace', 'nte:chat.location', {}],
  ['#noteBotStyle', 'nte:bot.preset', { v: '', special: 'pick' }], ['#noteBotBefore', 'nte:bot.prefix', {}], ['#noteBotAfter', 'nte:bot.suffix', {}],
  ['#rosterStore', 'rst:place', { v: 'lorebook' }],
  ['#stoRoster', 'rst:place', { v: 'lorebook' }], ['#stoPicture', 'sto:picture', { v: 'asset' }], ['#stoSprite', 'sto:sprite', { v: 'asset' }], ['#stoNote', 'sto:note', { v: 'lorebook' }],
  ['#markOpen', 'mrk:open', {}], ['#markClose', 'mrk:close', {}],
  ['#charAsk', 'ui:charAsk', {}], ['#agentText', 'ui:agentText', {}],
  ['#askText', 'ui:askText', {}], ['#askSource', 'ui:askSource', {}],
  ['#tellText', 'ui:tellText', {}], ['#tellLore', 'ui:tellLore', { v: true }],
  ['#tvcCostumeAt', 'tvc:costumeAt', { v: '', gate: 'tvc', special: 'pick' }], ['#tvcCostumeFish', 'tvc:costumeFish', { gate: 'tvc' }],
  ['#dfvRate', 'dfv:rate', { v: '', special: 'pick' }], ['#dfvLanguage', 'dfv:language', { v: '', special: 'pick' }], ['#dfvModel', 'dfv:model', { v: '' }], ['#dfvSource', 'dfv:source', { v: '' }],
  // 빠른 설정: 고른 것은 창 안에만 있다가 적용을 누를 때 한꺼번에 저장된다 (src/ui2/setup.ts)
  ['#qsImage', 'qs:image', {}], ['#qsComic', 'qs:comic', {}], ['#qsPov', 'qs:pov', {}], ['#qsTts', 'qs:tts', {}], ['#qsBgm', 'qs:bgm', {}], ['#qsSfx', 'qs:sfx', {}], ['#qsViewer', 'qs:viewer', {}],
  ['#qsLite', 'qs:lite', { as: 'bool' }], ['#qsTagMode', 'qs:tagMode', {}], ['#qsKeywords','qs:keywords',{}], ['#qsImages', 'qs:images', {}], ['#qsComicShare', 'qs:comicShare', {}], ['#qsSpeech', 'qs:speech', { as: 'bool' }], ['#qsQuality', 'qs:quality', {}],
  ['#qsTtsAuto', 'qs:ttsAuto', { as: 'bool' }], ['#qsNarration', 'qs:narration', { as: 'bool' }], ['#qsVoicePick', 'qs:voicePick', {}], ['#qsSfxMatcher', 'qs:sfxMatcher', {}],
  ['#qsHelper', 'qs:helper', {}], ['#qsHelperModel', 'qs:helperModel', {}], ['#qsPicker', 'qs:picker', {}],
  ['#qsPovShare', 'qs:povShare', {}], ['#qsRoster', 'qs:roster', {}], ['#qsPicStore', 'qs:pictureStore', {}], ['#qsSpriteStore', 'qs:spriteStore', {}], ['#qsNoteStore', 'qs:noteStore', {}],
  ['#qsNaiKey', 'qs:naiKey', {}], ['#qsRouterKey', 'qs:routerKey', {}], ['#qsFishKey', 'qs:fishKey', {}],
  // Risu의 그림을 고르는 시트: 어디서 · 어느 모듈 · 쓸 수 있는 그림만 (창 안에서만, src/ui2/assets.ts)
  ['#astFrom', 'ast:from', {}], ['#astModule', 'ast:module', { v: '', special: 'pick' }], ['#astOnly', 'ast:only', {}], ['#astMany', 'ast:many', {}], ['#astAdv', 'ast:adv', {}], ['#astNote', 'ast:note', {}],
  // 스타일 편집 시트
  ['@style/기본/이름', 'sty:name', {}], ['@style/기본/모델', 'sty:family', { v: 'v4' }], ['@style/기본/쓰는 순서', 'sty:order', {}],
  ['@style/기본/넣을 태그', 'sty:positive', {}], ['@style/기본/뺄 태그', 'sty:negative', {}],
  ['@style/기본/Steps', 'sty:steps', {}], ['@style/기본/샘플러', 'sty:sampler', {}], ['@style/기본/스케줄', 'sty:scheduler', {}],
  ['@style/기본/가이던스', 'sty:cfg_scale', {}], ['@style/기본/리스케일', 'sty:cfg_rescale', {}],
  // 목소리 편집 시트
  ['@voice/목소리/이름', 'voc:name', {}], ['@voice/목소리/성별', 'voc:gender', { v: 'unknown' }], ['@voice/목소리/느낌', 'voc:tags', {}],
  ['#vocCaption', 'voc:caption', {}],
  ['#vocKind', 'voc:mode', {}], ['#vocFishInput', 'voc:fishInput', {}],
  ...Object.entries({이름:'name',성별:'gender',느낌:'tags',vocKind:'mode',vocFishInput:'fishInput',vocSource:'fishId',vocCaption:'caption',vocCloneUrl:'cloneUrl',vocCloneWords:'cloneWords',Languages:'languages'}).map(([id,key]) => ['#slot' + id, 'voc:' + key, {}]),
  ['@voice/목소리/가져올 곳', 'voc:fishId', {}], ['@voice/목소리/쓰는 말', 'voc:languages', {}],
  // 낱말 묶음 시트
  ['@term/묶음/쓰기', 'trm:enabled', {}], ['@term/묶음/낱말', 'trm:words', {}], ['#termSfx', 'trm:sfx', { special: 'termSfx' }],
  // 소리 편집 시트
  ['#clipFrom', 'clip:from', {}], ['#clipUrl', 'clip:url', {}], ['#clipPrompt', 'clip:prompt', {}], ['#clipSeconds', 'clip:seconds', {}],
  ['@clip/소리/이름', 'clip:name', {}], ['@clip/소리/느낌', 'clip:tags', {}], ['@clip/소리/어울리는 상황', 'clip:note', {}],
  ['#clipFolder', 'clip:folder', { special: 'clipFolder' }], ['#clipWords', 'clip:words', {}],
  // 관리: 이 창이 잠깐 들고 있는 것 (저장하지 않는다)
  ['manage/백업 · 전부/API 키도 같이 내보내기', 'ui:backupKeys', { v: false }],
  ['manage/설정 묶음/지금 묶음', 'ui:bundle', { special: 'bundle' }],
  ['manage/설정 묶음/새 묶음 이름', 'ui:bundleName', {}],
  // 관리
  ['manage/채팅 속 그림/채팅 속 그림 크기', 'card.inline_chat_scale_pct', { v: 149 }],
  ['manage/채팅 속 그림/남긴 그림 접어 두기', 'card.persist_chat_images_folded', { v: false }],
  ['#picFav','card.picture_favorites',{v:false}],
  ['manage/채팅 속 그림/그림 크게 보기', 'card.image_press_inspect', { v: 'off', o: [['off', '안 씀'], ['two', '두 번 탭'], ['three', '세 번 탭'], ['hold', '길게 누르기'], ['both', '길게 + 두 번 탭']] }],
  ['manage/채팅 속 그림/그림 자리', 'card.inline_chat_text_side', { v: 'before', o: [['before', '글 앞'], ['after', '글 뒤']] }],
  ['manage/버튼/메시지마다 버튼 줄', 'card.inline_msg_fan', { v: true }],
  ['manage/버튼/메시지마다 버튼 줄>접어 두기', 'card.inline_msg_fan_folded', { v: false }],
  // 화면 옆 버튼 (🟪 플로팅 태그) is gone: its buttons are the Omni 창's, folded or open.
  ['manage/버튼/Risu 설정에 바로가기', 'card.show_risu_settings_button', { v: true }],
  ['manage/버튼/구버전 Risu 버튼 호환', 'card.legacy_button_input', { v: false }],
  ['manage/창/Omni 창', 'card.floating_viewer', { v: true }],
  ['manage/창/Omni 창>접었을 때', 'card.viewer_minimize_mode', { v: 'buttons', o: [['buttons', '큰 버튼'], ['bubble', '작은 아이콘']] }],
  ['manage/알림/진행 알림', 'card.progress_toast', { v: true }],
  ['manage/알림/진행 알림>자리', 'card.toast_anchor', { v: 'tc', o: [['tl', '왼쪽 위'], ['bl', '왼쪽 아래'], ['tr', '오른쪽 위'], ['br', '오른쪽 아래'], ['tc', '가운데 위']] }],
  ['manage/알림/다 그리면 소리', 'card.image_done_sound_type', { v: 'ding', special: 'doneSound', o: [['off', '없음'], ['ding', '띠링'], ['soft', '부드럽게'], ['bell', '종소리'], ['loud', '크게']] }],
  ['manage/알림/읽던 자리 지키기', 'card.scroll_hold', { v: true }],
  ['manage/알림/읽던 자리 지키기>답장이 끝날 때도', 'card.stream_scroll_hold', { v: false }],
  ['manage/문제 해결/기록 창 띄우기', 'card.debug_panel', { v: false }],
];
{
  const everyRow = [];
  const collect = rows => (rows || []).forEach(row => { everyRow.push(row); collect(row.kids); });
  for (const area of Object.values(AREAS)) for (const sec of area.sections || []) { collect(sec.rows); collect(sec.adv); }
  for (const def of Object.values(SHEETS)) for (const tab of (def.tabs || [def])) for (const sec of tab.sections || []) { collect(sec.rows); collect(sec.adv); }
  const find = where => {
    if (where[0] === '#') return everyRow.filter(row => row.id === where.slice(1));
    const [place, title, chain] = where.split('/');
    const sections = place[0] === '@' ? (SHEETS[place.slice(1)].tabs || [SHEETS[place.slice(1)]]).flatMap(tab => tab.sections || []) : (AREAS[place]?.sections || []);
    const section = sections.find(sec => sec.t === title);
    let rows = section ? [...(section.rows || []), ...(section.adv || [])] : [], row;
    for (const name of chain.split('>')) { row = rows.find(candidate => candidate.n === name); rows = row?.kids || []; }
    return row ? [row] : [];
  };
  for (const [where, key, more] of BIND) {
    const rows = find(where);
    // the home's switch and the look are not rows of a section: they are bound by id in the engine
    if (!rows.length && !['#power', '#theme', '#tint'].includes(where)) throw new Error('BIND names no row: ' + where);
    for (const row of rows) Object.assign(row, more || {}, { key });
  }
}
/* 그림 › 그림에 적을 것 › 그림 비율: 알아서 · 가로 · 세로 · 정사각을 한 줄에서 (만화 모양과 같은 모양). 알아서는
   card.auto_aspect를 켜고, 나머지는 그것을 끄고 그 모양으로 (nai.width orient): 예전 스위치와 그 아래 그림 모양이
   따로 쥐던 두 설정을 한 줄이 쥔다. `parts`가 그 둘이다. */
{
  const sec = AREAS.draw.sections.find(one => one.t === '그림에 적을 것');
  const start = sec.rows.findIndex(row => row.key === 'card.costume');
  const kids = sec.rows.slice(start, start + 3);
  sec.rows.splice(start, 3, { id: 'drawDetails', n: '', k: 'group', kids });
  const at = sec.rows.findIndex(row => row.n === '그림 비율 알아서'), auto = sec.rows[at], shape = auto.kids[0];
  sec.rows.splice(at, 1, { id: 'drawAspect', n: '그림 비율', k: 'seg', v: 'auto', o: [['auto', '알아서'], ['l', '가로'], ['p', '세로'], ['s', '정사각']], old: '자동 비율 조절', parts: { auto, shape }, key: 'card.auto_aspect', special: 'aspect' });
}

/* One sentence per setting. The key is the row's name, so the same name always means the same thing.
   A row with nothing here needs no explaining. */
const SAY = {
  '메인 태거 노트': '답장을 그림 태그로 바꾸는 모델에게 전하는 말이에요.',
  '메인 태거 노트 1': '두 노트가 프리셋 목록을 공유해요. 1번에는 퀄리티 향상 같은 기본 지침을 골라 두세요.',
  '메인 태거 노트 2': '1번 뒤에 덧붙일 개인 지침을 적거나 프리셋을 골라요. 직접 입력을 비워 두면 1번만 보내요.',
  '만화 노트': '만화 칸을 짜는 모델에게 전하는 말이에요. 만화를 그리는 답장에만 들어가요.',
  '내 시점 (pov) 노트': '내 눈으로 보는 그림(pov)을 쓸 때 태그 모델에게 전하는 말이에요. 내 시점 비율이 0%면 보내지 않아요.',
  '이 채팅 노트': '이 채팅에서만 덧붙는 말이에요.',
  '그 옷의 목소리': '대사에 그 옷이 적혀 있으면 이 목소리로 읽어요.',
  '요청': '폴더 나누기, 이름, 태그를 말로 시켜요. 적용 전에 확인해요.',
  '설명': '누구인지, 어떻게 생겼는지 적어요. 글 모델을 한 번 써요.',
  'PC에서 폭': '넓은 화면에서 설정 창 내용이 차지하는 폭이에요.',
  '앞 글자': '소리 낱말 앞에 적는 글자예요.',
  '뒤 글자': '소리 낱말 뒤에 적는 글자예요.',
  '에셋 태거 노트': '외형과 옷을 읽는 모델에게 전하는 말이에요.',
  '전체 공통 노트': '위 모델 모두에게 함께 전해요.',
  '답장이 오면 자동으로': '새 답장마다 그림을 그려요.',
  '짧은 답장은 건너뛰기': '공백을 뺀 글자 수가 기준 이하면 자동으로 그리지 않아요. 답장 후 자동 생성과 그림 누락 시 자동 생성에 같은 기준을 써요.',
  '한 답장에': '모델이 이 안에서 장수를 정해요.',
  '태그가 나오는 대로 바로 그리기': '답장이 끝나길 기다리지 않아요.',
  '한 그림에 최대': '한 그림에 넣는 사람 수예요.',
  '앞 대화 읽기': '앞 대화를 몇 개까지 같이 볼지예요.',
  '새 캐릭터를 목록 맨 앞에': '처음 나온 사람을 먼저 적게 해요.',
  '에셋 정보 참고': '봇에 든 그림 정보를 같이 보여 줘요.',
  '태그 괄호': '다른 모듈이 [[ ]]를 지울 때만 바꿔요.',
  '그림 태그 생성': '답장에 같이 생성: 채팅 모델이 답장을 쓰면서 그 안에 그림 태그도 같이 써서, 글이 나오는 동안 바로 그려요(따로 부르지 않아요). 따로 생성: 답장이 끝난 뒤 보조 모델이 들어갈 줄을 골라 태그를 따로 만들어요. 어느 쪽이든 그림은 글 사이에 들어가요.',
  '로어북': '태그를 쓸 때 같이 읽어요.',
  '캐릭터 설명': '태그를 쓸 때 같이 읽어요.',
  '내 페르소나': '태그를 쓸 때 같이 읽어요.',
  '전역 캐릭터는 지금 페르소나만': '지금 페르소나와 이름이 같은 것만 써요.',
  '한 번 잡힌 외형 이어 쓰기': '옷과 머리색이 장면마다 바뀌지 않게 해요.',
  '로어북 추가 태그': 'lb-xnai 로어북을 어디까지 넣을지예요.',
  '옷': '캐릭터에 저장한 옷을 적어요.',
  '키': '캐릭터에 저장한 키를 적어요.',
  '나이': '캐릭터에 저장한 나이를 적어요.',
  '그림 비율 알아서': '장면에 맞춰 가로·세로를 골라요. 끄면 아래 그림 모양으로 그려요.',
  '그림 모양': '크기는 API 연결에서 정한 그대로 두고 모양만 바꿔요.',
  '그림 비율': '알아서는 장면에 맞춰 가로 · 세로를 골라요. 가로 · 세로 · 정사각은 모든 그림을 그 모양으로 그려요. 크기는 API 연결에서 정한 그대로예요.',
  '중심 인물': '누구를 더 크게 잡을지예요.',
  '얼마나 자주': '중심 인물을 얼마나 자주 잡을지예요.',
  '세기': '클수록 강하게 들어가요. 1이 보통이에요.',
  '충실도': '클수록 참고 그림 그대로예요.',
  '닮게 할 것': '참고 그림에서 가져올 것이에요. 옷만 따로 가리는 건 V5에서 돼요.',
  '참고에서 닮게 할 것': '참고 그림에서 가져올 것이에요. 옷만 따로 가리는 건 V5에서 돼요.',
  '대표 그림': '이 옷을 입은 모습이에요.',
  '이 옷일 때 참고 그림': '이 옷을 입은 컷을 어느 그림을 보고 그릴지예요.',
  '참고 세기': '비우면 그림 설정의 세기를 써요.',
  '문장 언어': '문장 설명을 쓸 말이에요.',
  '사람 수 태그': '1girl 같은 태그를 넣는 방법이에요.',
  '사람 수 태그 세기': '1이 보통이에요.',
  '성기 태그는 보일 때만': '가려진 장면에서는 빼요.',
  '장소 태그 세기': '1이 보통이에요.',
  '모든 그림에 쓸 참고 그림': '캐릭터와 상관없이 늘 쓰는 그림이에요.',
  '모든 그림에 쓸 Vibe 그림': '이 그림의 분위기를 늘 닮게 해요.',
  '그림에 대사 넣기': '말풍선에 대사를 써 넣어요.',
  '말풍선 세기': '1이 보통이에요.',
  '대사도 같이 세게': '말풍선과 대사를 함께 강조해요.',
  '만화': '전체 그림 중 만화로 그릴 비율이에요. 0%는 전부 삽화, 100%는 전부 만화예요. 그 사이는 AI가 장면에 맞춰 골라요.',
  '내 시점 (pov)': '전체 장면 중 내 눈으로 보는 비율이에요. 0%는 끄기, 100%는 항상 내 시점이에요. 그 사이는 AI가 장면에 맞춰 골라요. 만화와 내 시점을 둘 다 100%로 설정할 수 있어요.',
  '만화 모양': '만화 한 장의 가로·세로예요.',
  '만화 태그 요청': '만화 태그를 모델에 몇 번 물을지예요.',
  '그리는 순서': '태그를 기다렸다 그릴지예요.',
  '칸 자리': '칸마다 인물 자리를 정하는 방법이에요.',
  '만화 지시문': '만화 태그를 쓰는 모델에게 전해요.',
  '두 배로 키우기': '그릴 때마다 Anlas를 더 써요. 채팅 그림을 인레이에 저장하면 원래 크기로 채팅에 남기고 두 배 확대본은 파일로 받아요. 다운로드가 차단되면 갤러리 ⋯에서 최근 파일을 다시 받으세요.',
  '저장 형식': 'WebP는 화질을 조절할 수 있고 PNG는 손실 압축을 하지 않아요.',
  '화질': '낮을수록 가볍고 흐려요.',
  '🆙 버튼이 하는 일': 'Anlas로 키우기를 선택하면 버튼을 누를 때 Anlas를 사용해요. 채팅 그림을 인레이에 저장하면 🆙로 받은 PNG 원본이나 확대본은 채팅 그림을 바꾸지 않고 파일로 받아요. 갤러리 ⋯에서 최근 파일을 다시 받을 수 있어요.',
  '그림 정보 같이 저장': 'Comfy 공방 · ComfyUI · Nightmare에서 특히 권장해요. 인레이에는 NovelAI도 옴니가 태그를 직접 넣어요.',
  '채팅에 남길 땐 PNG': '보는 그림은 가볍게, 남기는 건 원본으로.',
  '무손실 WebP': '화질 손실 없이 저장해요.',
  '맨 앞': '스타일보다 앞에 붙어요.',
  '품질 태그 앞': '장면 뒤, 품질 태그 앞에 붙어요.',
  '내 시점으로 그리기': '내 캐릭터는 그리지 않고 내 눈으로 봐요.',
  '저장하는 곳': '봇 로어북에 두면 봇과 같이 옮겨져요. 플러그인에 두면 전역 캐릭터도 Omni 모듈 대신 플러그인 저장소에 둬서 더 빨리 읽어요. 플러그인으로 바꾸면 로어북은 그대로 두고 복사하고, 봇 로어북으로 되돌리면 플러그인 저장소 것을 로어북에 다시 쓰고 지워요. 바꾸기 전에 한 번 물어봐요.',
  '그림을 채팅 안에 보여 주기': '그림이 그 글 옆에 나와요.',
  '접어서 남기기': '남긴 그림을 접힌 채로 둬요.',
  '그림 크게 보기': '그림을 크게 여는 손짓이에요.',
  '그림 자리': '그림을 글 앞에 둘지 뒤에 둘지예요.',
  '화면 옆 버튼': '화면 옆에서 같은 버튼 줄을 꺼내요.',
  'Risu 설정에 바로가기': 'Risu 설정에서 바로 열 수 있어요.',
  'Omni 창': '그림 · 대사 · 음악을 떠 있는 창 하나로 봐요.',
  '접었을 때': '창을 접었을 때 남는 모양이에요.',
  '진행 알림': '그리는 중인지 작게 알려 줘요.',
  '읽던 자리 지키기': '예전 이름은 스크롤 붙잡기예요. 그림이 붙어도 보던 말풍선이 화면 같은 자리에 남아요. 맨 아래 최신 말을 보고 있으면 Risu가 알아서 내려가요.',
  '구버전 Risu 버튼 호환': '채팅 그림이나 대사, 뷰어 버튼이 반응하지 않을 때 켜세요. 화면에서 누른 위치로 버튼을 찾는 예전 방식을 써요. 켜거나 끈 뒤 Risu를 새로고침해 주세요.',
  '답장이 끝날 때도': '예전 이름은 스트리밍 스크롤 붙잡기예요. 답장이 다 써지면 Risu가 메시지를 다시 그려서 화면이 메시지 처음으로 튀는데, 켜면 보던 자리로 되돌려요.',
  '쓸 곳': '그림을 어디서 그릴지예요.',
  'V5 한도가 끝나면 V4로': '멈추지 않고 V4로 이어 그려요.',
  '기다리는 시간': '이 시간이 지나면 실패로 봐요.',
  '그림 태그 쓰기': '답장을 읽고 그림 태그를 쓰는 모델이에요.',
  '만화 태그 쓰기': '만화 칸을 짜는 모델이에요.',
  '그림 보고 외형 읽기': '그림에서 캐릭터 외형을 읽는 모델이에요.',
  '캐릭터 · 에셋 만들기': '외형과 옷을 만들어 주는 모델이에요.',
  '목소리 만드는 곳': '글을 목소리로 바꾸는 서비스예요.',
  '효과음 · 음악 만들기': '없는 소리를 새로 만들 때만 써요.',
  '글 모델': '목소리 고르기, 번역, 맡기기에 써요.',
  'API 키도 같이 내보내기': '남에게 줄 파일이면 꺼 두세요.',
  '지금 묶음': '설정 전체를 이름 붙여 바꿔 끼워요.',
  '안 쓰는 기억': '플러그인 저장소에 남은, 주인이 없어진 기록이에요 (없어진 봇의 캐릭터 · 폴더 · 목소리 배정 · 노트 · 채팅 그림 목록, 지운 채팅의 노트, 없어진 인물의 그림 기록).',
  '태그가 깨지면 다시 요청': '모델 답이 잘못되면 한 번 더 물어요.',
  '역바': '모델이 거절할 때 쓰는 요청 방식이에요.',
  '태칼': '태그 글자 사이에 %를 넣어 받아요.',
  '가벼운 모델용 전처리': '작은 모델이 읽기 쉽게 먼저 정리해요.',
  '기록 창 띄우기': '채팅에 기록 창을 띄워요.',
  '새 답장이 오면 바로': '답장이 오면 처음부터 읽어요.',
  '끝까지 이어 읽기': '한 줄이 끝나면 다음 줄로 넘어가요.',
  '나레이션도': '대사가 아닌 글도 읽어요.',
  '마우스를 올리면 읽기': '누르지 않아도 읽어요.',
  '그림 속 글도 읽기': '그림에 든 대사도 읽어요.',
  '생각은 울리게': '속마음 대사에 울림을 넣어요.',
  '크기 고르게': '소리마다 다른 크기를 맞춰요.',
  '말 중간 감정': '대사 중간의 [sad] 같은 표시를 살려요.',
  '고를 수 있는 빠르기': '빠르기 목록에 나올 값이에요.',
  '짧은 줄': '이보다 짧으면 읽지 않아요.',
  '괄호 안': '괄호 안의 말은 빼고 읽어요.',
  '이 말이 든 줄': '이 말이 들어간 줄은 읽지 않아요.',
  '빼고 읽을 글자': '읽을 때 지우는 글자예요.',
  '알아서 정해 주기': '처음 말하는 인물에게 목소리를 붙여요.',
  '고르는 방법': '목록에서 어울리는 것을 누가 고를지예요.',
  '고를 때 대화도 보여 주기': '대화를 보여 주면 더 어울리게 골라요.',
  '첫 대사 이모지로 고르기': '모델이 나이·성별을 이모지로 알려 줘요.',
  '기본 목소리만 쓰기': '모델 없이, 이모지에 맞는 48칸의 목소리로 읽어요.',
  '번역': '다른 나라 말로 바꿔서 읽어요.',
  '목소리가 나올 때': '목소리에 묻히지 않게 음악을 줄여요.',
  '곡이 바뀔 때 겹치기': '앞 곡과 뒷 곡이 겹치는 시간이에요.',
  '읽는 자리에 맞춰 곡 바꾸기': '읽는 줄이 바뀌면 곡도 따라가요.',
  '모델에게 음악 표시 받기': '답장에 어울리는 음악을 적게 해요.',
  '무엇을 보고 고를까': '곡을 고를 때 읽는 글이에요.',
  '쓸 수 있는 음악 표시': '모델이 고를 수 있는 낱말이에요.',
  '유튜브 링크 재생': '유튜브 주소를 바로 틀어요.',
  '언제': '효과음을 언제 틀지예요.',
  '모델에게 효과음 표시 받기': '§쾅§처럼 소리 낱말을 표시하게 해요.',
  '맞는 게 없으면 만들기': '목록에 없으면 새로 만들어요. 돈이 들어요.',
  '앞뒤 조용한 부분 건너뛰기': '소리 파일의 빈 부분을 잘라요.',
  '가장 길게': '이보다 길면 잘라요.',
  '함께 볼 앞뒤 문단': '어울리는 소리를 고를 때 같이 읽어요.',
  '효과음 설명 붙이기': '소리 낱말 옆에 설명을 달아요.',
  '이어 읽기에도 넣기': '이어 읽을 때 효과음도 같이 틀어요.',
  '▶를 다른 모듈보다 앞에': '다른 모듈과 겹칠 때 ▶를 먼저 붙여요.',
  '말한 사람 이름': '대사 위에 이름을 보여 줘요.',
  '억양': '(soft) 같은 말투 표시를 보여 줘요.',
  '이모지': '대사 앞 이모지를 보여 줘요.',
  '▶ 자리 비워 두기': '폰에서 ▶가 글을 가리지 않게 해요.',
  '미리 만들어 둘 줄': '읽기 전에 미리 만들어 두는 줄 수예요.',
  '한꺼번에 만들기': '동시에 만드는 수예요. 많으면 빨라요.',
  '채팅 버튼으로 열기': '채팅 화면 버튼으로 여는 방법이에요.',
  '☰ 메뉴로 열기': '채팅 메뉴에서 여는 방법이에요.',
  '◀ 이전 버튼': '한 줄 앞으로 가는 버튼이에요.',
  '장면으로 띄우지 않을 말': '이 말이 든 줄은 넘어가요.',
  'risu64로 숨긴 글 풀어 읽기': '숨겨 둔 글을 풀어서 보여 줘요.',
  '감정 에셋 사용': '말하는 사람의 표정 그림을 띄워요.',
  '없는 표정은 그려서 채우기': '없는 표정이 나오면 그때 그려요.',
  '봇에 든 그림 쓰기': '봇에 이미 있는 표정 그림을 먼저 써요.',
  '배경 지우기': '표정 그림의 흰·검은 배경을 지워요.',
  '말한 뒤 남는 줄': '말이 끝난 뒤 얼마나 서 있을지예요.',
  '옷마다 따로': '옷이 바뀌면 표정 그림도 바꿔요.',
  '표정 낱말': '표정마다 쓸 태그예요.',
  '감정 에셋 생성 설정': '없는 표정을 그릴 때의 모델 · 배경 · 크기, 앞뒤에 붙이거나 뺄 태그예요.',
  '기본 nude': '캐릭터마다 nude 표정 그림을 따로 둬요. 기본 코스튬에서 옷 · 소품을 뺀 모습이고, 답장에서 그 캐릭터가 다 벗고 있을 때 그 그림으로 바뀌어요. 그림 태그를 답장에 같이 생성할 때만 돼요.',
  '천박모드': '어떤 코스튬을 입고 있어도 모든 표정을 nude 그림으로 보여요.',
  '장소 배경': '장소에 맞는 배경을 띄워요.',
  '장소가 안 적힌 답장': '장소가 없을 때 배경을 고르는 방법이에요.',
  '모델에게 장소 받기': '답장에 장소를 적게 해요.',
  '배경 그림체': '배경을 봇 스타일로 그릴지예요.',
  '쓰는 순서': '1순위가 없을 때 2순위를 써요.',
  '쓰는 곳': '전역 캐릭터면 다른 봇에서도 써요.',
  '다르게 부르는 이름': '이 이름으로 불려도 같은 사람이에요.',
  '윗옷 그대로 두기': '장면이 바뀌어도 이 옷을 지켜요.',
  '아래옷 그대로 두기': '장면이 바뀌어도 이 옷을 지켜요.',
  '소품 그대로 두기': '장면이 바뀌어도 지켜요.',
  '옷마다 다른 목소리': '옷이 바뀌면 목소리도 바꿔요.',
  '목소리 바꾸기': '알아서면 더 어울리는 것으로 바뀔 수 있어요.',
  '분위기': '어울리는 목소리를 고를 때 봐요.',
  '목소리 성별': '이 성별 목소리 중에서 골라요. 남자라도 목소리가 여자면 여로 두세요. 자동은 대사 이모지를 따라요.',
  '같은 시드로': '같은 구도로 다시 그려요.',
  '계속 그리기': '멈출 때까지 이어서 그려요.',
  '외형 그대로 두기': '이 그림의 외형을 다음에도 써요.',
  '목소리와 같은 키 쓰기': '키를 한 번만 넣어도 돼요.',
};

/* 2.0 다듬기 · 2 */
/* 음악 · 효과음: 전체는 모든 곡을 한 번에(폴더 없이), 폴더는 폴더별로, 유튜브(효과음은 주소)는 그 종류 전부. 타일의 ▶로 바로 듣는다 */
SHEETS.bgm.lib.scope = ['전체', '폴더별', '유튜브'];
SHEETS.sfx.lib.scope = ['전체', '폴더별', '주소'];
// 전체 holds 전체 and 폴더별, as every list with folders has it (the voices' too).
for (const lib of [SHEETS.bgm.lib, SHEETS.sfx.lib]) lib.tabs = [{ of: [0, 1] }, { of: [2] }];
for (const lib of [SHEETS.bgm.lib, SHEETS.sfx.lib, SHEETS.voices.lib]) lib.play = true;
/* 끌어서 옮기기: 타일을 꾹 눌러(마우스는 그냥) 끌면 폴더 위에서는 그 폴더로, 다른 타일 위에서는 그 자리로 간다 */
for (const lib of [AREAS.styles.lib, AREAS.chars.lib, SHEETS.bgm.lib, SHEETS.sfx.lib, SHEETS.voices.lib]) lib.drag = true;
/* 선택 모드: 폴더도 체크된다 (내보내기 · 폴더로 · 활성화는 그 안의 것까지, 삭제는 폴더만 지우고 안의 것은 밖으로). 체크한 타일을 끌면 체크한 것이 다 간다 */
for (const lib of [AREAS.styles.lib, AREAS.chars.lib, SHEETS.bgm.lib, SHEETS.sfx.lib, SHEETS.voices.lib]) lib.boxes = true;
/* 활성화: 고른 것(폴더면 그 안 전부, 선택 모드면 체크한 것 전부)을 켜고 끄는 스위치 하나. 꺼 둔 것은 타일에 「꺼짐」 */
for (const lib of [AREAS.chars.lib, SHEETS.bgm.lib, SHEETS.sfx.lib, SHEETS.voices.lib, SHEETS.words.lib]) lib.onoff = true;
/* 캐릭터: 이름 줄에 활성화 · 수정 · ⋯ (editUp), 그 아래에 참고컷 생성 · 복제 · 삭제.
   폴더에 넣고 빼기, 전역 캐릭터 ↔ 이 채팅은 ⋯가 여는 「옮기기」에서 고르거나, 끌어서 폴더 타일 위 · 탭 위에 놓는다 (tabdrop) */
AREAS.chars.lib.editUp = true;
AREAS.chars.lib.tabdrop = true;
/* 캐릭터 시트 · 옷 › 입는 것: 줄 이름 옆에 「그대로 두기」, 그 아래 줄 전체가 태그 칸 */
{
  const sec = SHEETS.char.tabs[1].sections.find(one => one.t === '입는 것');
  sec.rows.forEach((row, at) => { const next = sec.rows[at + 1]; if (row.k === 'text' && next?.k === 'sw' && /그대로 두기$/.test(next.n)) { row.k = 'area'; row.pair = next; next.inPair = true; } });
}
/* Omni 창의 −는 언제나 🏵️ 하나로 접힌다: 「접었을 때」는 고를 것이 없어 뺀다 (설정 값은 그대로 둔다) */
for (const sec of AREAS.manage?.sections || []) for (const row of sec.rows || []) for (const kid of row.kids || []) if (kid.n === '접었을 때') kid.soon = true;
/* 버튼 이름은 하는 일 그대로: 설정 묶음의 「새로」는 「새 묶음」. 갤러리는 새로 넣을 것이 없어 첫 타일이 없다(선택 모드는 위 줄에) */
AREAS.gallery.lib.add = '';
for (const sec of AREAS.manage?.sections || []) for (const row of sec.rows || []) if (row.k === 'btn') for (const button of row.o) if (button[0] === '새로') button[0] = '새 묶음';
/* 목소리 ⋯: 엔진마다의 목록 손질. 쓰는 엔진의 것만 보인다 (vocEngine). Irodori: 기본 세트 20개를 서버에서 만들기, 녹음 파일로 목소리 만들기. Gemini: 기본 목록(300개)으로 맞추기, 불러온 목록 지우기, 캐릭터마다 새 목소리 */
const voiceMenuRows = SHEETS['menu:목소리'].sections[0].rows;
voiceMenuRows.splice(voiceMenuRows.findIndex(row => row.n === '서버 · 계정에서 불러오기') + 1, 0,
  { n: 'Fish Audio 목록 불러오기', k: 'nav', open: 'fishImport', when: ['vocEngine', ['irodori', 'qwen3']] });
SHEETS['menu:목소리'].sections[0].rows.splice(-1, 0,
  { n: '기본 목소리 48종 만들기', k: 'nav', open: '', when: ['vocEngine', ['irodori', 'qwen3']], note: '빈 칸만 · 다시 누르면 중지' },
  { n: '기본 세트 만들기', k: 'nav', open: '', when: ['vocEngine', ['irodori', 'qwen3']], note: '성별 · 나이 · 성격별 33개' },
  { n: '녹음 파일로 목소리 만들기', k: 'nav', open: '', when: ['vocEngine', ['irodori']], note: 'Irodori' },
  { n: '기본 목록으로 맞추기', k: 'nav', open: '', when: ['vocEngine', ['gemini']], note: 'Gemini' },
  { n: '불러온 목록 지우기', k: 'nav', open: '', when: ['vocEngine', ['gemini']], note: 'Gemini' },
  { n: '캐릭터마다 새 목소리', k: 'nav', open: '', when: ['vocEngine', ['gemini']], note: 'Gemini' });
/* 이 채팅 노트 › 인물: 이 채팅에서 각자 입은 옷과 옷 상태(위 · 아래 각각 입음 · 풀어짐 · 벗음, 찢어짐). 사람을 누르면 그 사람만 보이고 거기서 고른다.
   1.x 세션 작가의 노트의 옷 상태 목록이 이것이다. 채팅 조작판의 인물 카드와 같은 값이다 */
SHEETS.note.tabs.splice(1, 0, { name: '인물', html: () => `<p class="hint" style="margin:0 4px 10px">이 채팅에서 각자 입은 옷과 옷 상태예요. 누르면 바꿔요.</p><section><div class="card">${[['린', '교복 · 입음'], ['서준', '기본 · 위 풀어짐']].map(([who, now]) => `<div class="row tap" data-act="노트 인물 · ${who}"><i class="thumb"></i><div class="name"><span>${who}</span><span class="say on">${now}</span></div><div class="ctl"><span>고르기</span></div></div>`).join('')}</div></section>` });
/* 이 채팅 노트 › 소리: this bot's own sound, in every chat with it. 쓸 곡 is the whole music list or only the folders
   (tiles: a tap takes one in or out) and tracks (chips; + 곡 더하기 brings the list up over the sheet) picked; under it,
   how many tracks that leaves. Then 쓸 목소리, the voice-list folders its people are given voices from (tiles, the same
   way), and words of its own for JEV, added after 소리's when a voice is picked for one of its people. The plugin draws the real one (src/ui2/note-sound.ts) with these same parts; here it is an example. */
function noteSoundHtml(m) {
  const e = esc, folderTile = f => `<button class="ftile" data-act="노트 소리 폴더 · ${e(f.name)}" aria-pressed="${f.on}">${ic('folder', 18)}<span><b>${e(f.name)}</b><small>${f.count}곡</small></span><i class="tick">${f.on ? '✓' : ''}</i></button>`;
  const chip = t => `<span class="tchip"><span>${e(t.name)}</span><button data-act="노트 소리 곡 · ${e(t.key)}" aria-label="${e(t.name)} 빼기">×</button></span>`;
  const head = `<p class="hint" style="margin:0 4px 10px">이 캐릭터(봇)와의 모든 채팅에 적용돼요. 봇 파일이나 로어북이 아니라 플러그인 저장소에 따로 둬요.</p>`;
  if (!m.bot) return head + '<p class="hint">봇과의 채팅을 연 뒤에 쓸 수 있어요.</p>';
  const seg = `<div class="seg"><button data-act="노트 소리 · 전체" aria-pressed="${!m.only}">전체 목록</button><button data-act="노트 소리 · 고른 것만" aria-pressed="${m.only}">고른 것만</button></div>`;
  const chosen = m.folders.filter(f => f.on).length + m.tracks.length;
  const sum = !m.total ? ['warn', '음악 목록이 비어 있어요. 음악에서 곡을 먼저 더해 주세요.']
    : !m.only ? ['', `음악 목록의 ${m.total}곡 모두에서 장면에 맞게 골라요.`]
      : !chosen ? ['warn', '아직 고른 게 없어서 전체 목록에서 골라요. 폴더나 곡을 골라 주세요.']
        : ['ok', `폴더 ${m.folders.filter(f => f.on).length}개 + 곡 ${m.tracks.length}개 · ${m.count}곡 중에서 골라요`];
  const picks = m.only && m.total ? `<div class="row col"><div class="name"><span>폴더</span><span class="say on">누르면 그 폴더의 곡이 다 들어가요. 다시 누르면 빠져요.</span></div>`
      + `<div class="ctl">${m.folders.length ? `<div class="ftiles">${m.folders.map(folderTile).join('')}</div>` : '<p class="under">음악 목록에 폴더가 없어요. 아래에서 곡을 하나씩 골라 주세요.</p>'}</div></div>`
    + `<div class="row col"><div class="name"><span>곡</span><span class="say on">폴더 밖의 곡을 하나씩 더해요.</span></div><div class="ctl"><div class="tchips">${m.tracks.map(chip).join('')}<button class="tchip add" data-act="노트 소리 곡 더하기">${ic('plus', 14)}곡 더하기</button></div></div></div>` : '';
  const music = `<section><h2>배경 음악</h2><div class="card"><div class="row col"><div class="name"><span>쓸 곡</span></div><div class="ctl">${seg}</div><p class="under ${sum[0]}">${e(sum[1])}</p></div>${picks}</div></section>`;
  const v = m.voice || { only: false, total: 0, count: 0, folders: [], fish: true }, vOn = v.folders.filter(f => f.on).length;
  const vSum = !v.fish ? ['warn', '지금 쓰는 목소리 엔진의 목소리에는 폴더가 없어서 여기서 고른 것은 쓰이지 않아요.']
    : !v.total ? ['warn', '목소리 목록이 비어 있어요. 목소리에서 먼저 더해 주세요.']
      : !v.only ? ['', `목소리 목록의 ${v.total}개 모두에서 골라요.`]
        : !vOn ? ['warn', '아직 고른 폴더가 없어서 전체 목록에서 골라요. 폴더를 골라 주세요.']
          : !v.count ? ['warn', '고른 폴더에 목소리가 없어서 전체 목록에서 골라요.']
            : ['ok', `폴더 ${vOn}개 · 목소리 ${v.count}개 중에서 골라요`];
  const vTile = f => `<button class="ftile" data-act="노트 소리 목소리 폴더 · ${e(f.name)}" aria-pressed="${f.on}">${ic('folder', 18)}<span><b>${e(f.name)}</b><small>${f.count}개</small></span><i class="tick">${f.on ? '✓' : ''}</i></button>`;
  const voice = `<div class="row col"><div class="name"><span>쓸 목소리</span><em>이 캐릭터만</em><span class="say on">이 봇의 인물에게 목소리를 새로 정할 때 여기서 골라요. 이미 정한 목소리는 그대로예요.</span></div>`
    + `<div class="ctl"><div class="seg"><button data-act="노트 소리 목소리 · 전체" aria-pressed="${!v.only}">전체 목록</button><button data-act="노트 소리 목소리 · 고른 것만" aria-pressed="${v.only}">고른 것만</button></div></div><p class="under ${vSum[0]}">${e(vSum[1])}</p></div>`
    + (v.only && v.total ? `<div class="row col"><div class="name"><span>폴더</span><span class="say on">누르면 그 폴더의 목소리 중에서 골라요. 다시 누르면 빠져요.</span></div><div class="ctl">${v.folders.length ? `<div class="ftiles">${v.folders.map(vTile).join('')}</div>` : '<p class="under">목소리 목록에 폴더가 없어요. 목소리에서 폴더를 먼저 만들어 주세요.</p>'}</div></div>` : '');
  const jev = `<section><h2>목소리 고르기</h2><div class="card">${voice}<div class="row col"><div class="name"><span>JEV에게 전할 말</span><em>이 캐릭터만</em>`
    + `<span class="say on">이 봇의 인물에게 JEV가 목소리를 고를 때, 소리 › 새 인물의 목소리 › JEV에게 전할 말 뒤에 붙여 보내요.</span></div>`
    + `<div class="ctl"><textarea class="field" rows="3" data-in="noteSoundJev" placeholder="예: 1980년대 홍콩 느와르예요. 남자는 낮고 거친 목소리, 아이들은 밝은 목소리로 골라 주세요.">${e(m.jevNote)}</textarea></div>`
    + (m.jevOn ? '' : '<p class="under warn">지금은 목소리를 JEV로 고르지 않아서 이 말은 쓰이지 않아요. 소리 › 새 인물의 목소리 › 고르는 방법에서 바꿀 수 있어요.</p>')
    + (m.jevAll ? `<p class="under">전체 설정의 말 「${e(m.jevAll)}」 뒤에 붙어요.</p>` : '') + '</div></div></section>';
  // 곡 더하기: the music list over the sheet, a tick on each track taken; a track already in a folder taken says so.
  const pop = !m.picking ? '' : `<div class="tileshade" data-act="노트 소리 곡 닫기"></div><div class="tilepop"><header><b>곡 고르기</b><button class="btn sm" data-act="노트 소리 곡 닫기">닫기</button></header>`
    + `<label class="find box" style="margin:0 0 10px">${ic('search', 18)}<input placeholder="곡 이름 · 태그 · 폴더" data-in="find:noteSound" value="${e(m.find)}"><button class="wipe" data-wipe aria-label="찾기 비우기">×</button></label>`
    + `<div class="tilescroll"><div class="card lines">${m.all.length ? m.all.map(t => `<button class="hit pick${t.on ? ' cur' : ''}" aria-pressed="${t.on}" data-act="노트 소리 곡 · ${e(t.key)}"><i class="tick">${t.on ? '✓' : ''}</i><span>${e(t.name)}<em>${e([t.folder || '폴더 없음', t.inFolder ? '고른 폴더에 들어 있어요' : ''].filter(Boolean).join(' · '))}</em></span></button>`).join('') : '<p class="hint" style="margin:12px 14px">맞는 곡이 없어요.</p>'}</div></div></div>`;
  return head + music + jev + pop;
}
SHEETS.note.tabs.push({ name: '소리', html: () => noteSoundHtml(HOOKS.noteSound?.() ?? {
  bot: 'demo', only: true, total: 42, count: 17, picking: false, find: '', jevNote: '', jevOn: true, jevAll: '',
  folders: [{ name: '잔잔', count: 12, on: true }, { name: '전투', count: 9, on: false }, { name: '일상', count: 15, on: false }, { name: '공포', count: 6, on: false }],
  tracks: [{ key: 'k1', name: 'Rainy Cafe' }, { key: 'k2', name: '밤의 골목' }], all: [],
  voice: { only: true, total: 42, count: 14, fish: true, folders: [{ name: '여자 · 10대', count: 14, on: true }, { name: '남자 · 20대', count: 11, on: false }, { name: '어른', count: 17, on: false }] },
}) });

/* 장소마다 머리 아래 칩 한 줄: 옆 장소로, 그리고 이 장소의 설정이 있는 곳(다른 장소의 한 묶음)으로 바로.
   효과음 ↔ 효과음 낱말처럼 서로 오가게, 목록 장소에는 그 설정 칩(효과음 설정 = 소리 › 효과음)을 둔다. 스크롤하면 같이 올라간다 */
{
  const set = (to, sec, label) => ({ to, sec, label });
  Object.assign(AREAS.draw, { links: ['chars', 'styles', 'notes', 'gallery'] });
  Object.assign(AREAS.sound, { links: ['voices', 'bgm', 'sfx', 'words'] });
  Object.assign(AREAS.viewer, { links: ['chars', 'bgs', set('sound', '목소리', '목소리 설정')] });
  Object.assign(AREAS.voices, { links: [set('sound', '목소리', '목소리 설정'), 'chars', 'bgm', 'sfx'] });
  Object.assign(AREAS.bgm, { links: [set('sound', '음악', '음악 설정'), 'sfx', 'voices'] });
  Object.assign(AREAS.sfx, { links: [set('sound', '효과음', '효과음 설정'), 'words', 'bgm'] });
  Object.assign(AREAS.words, { links: ['sfx', set('sound', '효과음', '효과음 설정')] });
  Object.assign(AREAS.chars, { links: [set('draw', '닮게 그리기', '닮게 그리기 설정'), 'voices', 'styles', 'bgs'] });
  Object.assign(AREAS.bgs, { links: [set('viewer', '배경', '배경 설정'), 'chars', set('viewer', '감정 에셋', '감정 에셋 설정')] });
  Object.assign(AREAS.styles, { links: [set('draw', '그림에 적을 것', '그림 설정'), 'chars', 'gallery'] });
  Object.assign(AREAS.gallery, { links: [set('draw', '화질 · 저장', '저장 설정'), 'styles'] });
  Object.assign(AREAS.notes, { links: ['draw', 'styles', 'chars'] });
}

{
  const section = AREAS.draw.sections.find(s => s.t === '언제 그릴까');
  const details = AREAS.draw.sections.find(s => s.rows.some(r => r.id === 'drawAspect'));
  if (details) section.rows.push(...details.rows.splice(details.rows.findIndex(r=>r.id==='drawAspect'),1));
}

/* 캐릭터 시트: 이름 · 외형 · 목소리 · 감정 · 참고. 열면 외형부터 (가장 자주 고치는 곳).
   외형은 코스튬 중심이다: 맨 위 카드가 지금 고치는 코스튬(그림이 카드 배경, 이름 · 언제 입을까, 아래 옷장 띠, ✎ 그림 버튼,
   옆에 + 추가 · ○ 기본 · 삭제), 그 아래 불러오기 칩 한 줄, 생김새와 입는 것은 전부 그 코스튬의 것이다.
   성별도 코스튬마다(변신), 기본 코스튬의 성별이 캐릭터의 성별. 남자면 가슴 자리에 성기, 다른 쪽은 고급으로.
   (줄들은 BIND가 이미 붙은 그대로 옮긴다: 이름이 바뀌어도 설정 이름은 그대로) */
{
  const [looksTab, wearTab] = SHEETS.char.tabs;
  const every = [...looksTab.sections, ...wearTab.sections].flatMap(sec => [...(sec.rows || []), ...(sec.adv || [])]);
  const by = n => { const row = every.find(one => one.n === n); if (!row) throw new Error('char sheet row missing: ' + n); return row; };
  const name = by('이름'), gender = by('성별'), scope = by('쓰는 곳'), aliases = by('다르게 부르는 이름'), original = by('원작 캐릭터 태그');
  // 1.x's 기본 · 한·영 표기 table: 성 and 이름 beside their spellings in letters, two boxes a line.
  const surname = by('성'), surnameEn = by('성 · 한영 표기'), given = by('성을 뺀 이름'), givenEn = by('이름 · 한영 표기');
  Object.assign(surnameEn, { short: '성 · 한·영 표기' });
  Object.assign(given, { short: '이름 (성 빼고)' });
  Object.assign(givenEn, { short: '이름 · 한·영 표기' });
  for (const row of [surname, surnameEn, given, givenEn]) row.box = true;
  const pick = by('지금 옷'), cname = by('옷 이름'), note = by('언제 입을까'), ref = by('이 옷일 때 참고 그림');
  const breast = by('가슴'), penis = by('성기'), all = by('외형 태그 전부');
  // 외형 태그 전부: whatever the named boxes have no place for (skin, build), on show right under 원작.
  Object.assign(all, { n: '외형 태그 (피부색, 체형, 추가 태그)', ph: 'pale skin, slim' });
  Object.assign(aliases, { under: '답장에 이 이름으로 나와도 같은 사람으로 알아봐요. 쉼표로 여럿. 성 · 이름과 한·영 표기도 같이 알아보고, 에셋을 찾을 때도 이 이름들로 찾아요.' });
  Object.assign(scope, { unders: { session: '이 봇과의 채팅에서만 써요.', global: '다른 봇, 다른 채팅에서도 같은 사람으로 써요.' } });
  Object.assign(original, { short: '원작', ph: 'hatsune miku (vocaloid)', say:'원작 태그를 적으면 그림 모델이 원작 모습을 알아서 그려요.' });
  by('키').ph = '170cm, tall';
  // 성별 is the costume's (a transformation may change it); the default costume's is the character's.
  Object.assign(gender, { key: 'chr:costumeGender', v: '', say:'변신처럼 코스튬마다 바뀔 수 있어요. 기본 코스튬의 성별이 캐릭터의 성별이에요.' });
  Object.assign(ref, { n: '그릴 때 참고 그림', note: '이 코스튬일 때', o: [['', '이 코스튬 그림'], ['char', '대표 그림'], ['off', '안 씀']], say: '이 코스튬 그림이 없으면 대표 그림(참고 탭)을 써요.' });
  Object.assign(pick, { hide: true, o: [['0', '기본', '평소'], ['1', '교복', '학교 갈 때'], ['2', '수영복', '수영장']] });
  Object.assign(cname, { hide: true });
  Object.assign(note, { hide: true });
  const wear = wearTab.sections.find(sec => sec.t === '입는 것');
  const say = (rows, from, to) => { const row = rows.find(one => one.n === from); if (row) row.n = to; return row; };
  say(wear.rows, '윗옷', '상의'); say(wear.rows, '아래옷', '하의');
  for (const row of wear.rows) if (row.inPair) row.n = '고정';
  const notDefault = V => (V[pick.id] && String(V[pick.id]) !== '0' ? '[base] 기본 · [번호] 또는 [옷 이름] · 제목을 누르면 태그 보기' : '');
  SHEETS.char.foot = undefined;
  SHEETS.char.start = 1;
  // 불러오기 on 이름 too: the lorebook, a file, an asset or a word to the model fills the name parts as well as the looks.
  const fetchRow = () => ({ n: '불러오기', k: 'chips', o: [['로어북', 'pri', '', '모델에게 맡기기'], ['내 파일', '', '', '그림에서 읽기'], ['에셋', '', 'assets'], ['말로', '', 'tell'], ['단브루', '', '', '단브루 외형 불러오기']] });
  // 목소리만 (a voice card with nobody of its name in the roster: ui2/chars-voiceonly.ts) opens this sheet with 이름 and
  // 목소리 alone, and of 이름 only the name and the other names are the card's: the rest of the tab is a roster person's.
  // ('undefined': this page on its own, where nothing says whose sheet it is, shows a roster person's.)
  const PERSON = ['charOnly', ['0', 'undefined']];
  // The row itself (others hold it by reference), shown for a roster person only, beside whatever it already waits on.
  const person = row => { row.when = row.when ? [...(Array.isArray(row.when[0]) ? row.when : [row.when]), PERSON] : PERSON; return row; };
  SHEETS.char.tabs[0] = { name: '이름', foot: [['복제'], ['삭제', 'bad']], sections: [
    { t: '', bare: true, rows: [person(fetchRow())] },
    { t: '이름', rows: [
      { id: 'charOnlyHint', n: '목소리만 있어요 · 외형은 캐릭터로 만든 뒤에 적어요', k: 'info', when: ['charOnly', ['1']] },
      name, person({ n: '', k: 'group', cols: 2, kids: [surname, surnameEn] }), person({ n: '', k: 'group', cols: 2, kids: [given, givenEn] }), aliases] },
    { t: '어디서 쓸까', rows: [person(scope)] },
  ] };
  // A card with no roster person has no costumes: 목소리's costume row is a roster person's too.
  for (const sec of SHEETS.char.tabs[2].sections) for (const row of sec.rows || []) if (row.n === '옷마다 다른 목소리') person(row);
  // 불러오기 first, right under the tabs as on 이름, then the costume card.
  SHEETS.char.tabs[1] = { name: '외형', sections: [
    { t: '', bare: true, rows: [fetchRow()] },
    { t: '', bare: true, rows: [
      { id: 'chrSex', n: '', k: 'info', hide: true, v: 'f' }, pick, cname, note,
      { n: '', k: 'costume', parts: { pick, name: cname, note } },
    ] },
    // 원작 beside 성별 (성별's name moves to its choice, the line it left is 원작's), then the head four in one row.
    { t: '생김새', note: notDefault, rows: [{ n: '', k: 'group', side: true, kids: [original, gender] }, all,
      { n: '', k: 'group', cols: 4, kids: [by('머리 색'), by('머리 모양'), by('눈'), by('얼굴')] },
      { n: '', k: 'group', cols: 4, kids: [by('키'), by('나이'), breast, penis] },
      // 상의 · 하의 · 소품 right under them, three across (their 고정 switches ride on the boxes).
      { n: '', k: 'group', cols: 3, kids: wear.rows.filter(row => !row.inPair) }, ...wear.rows.filter(row => row.inPair),
      { n: '', k: 'group', cols: 2, when: ['underwearEnabled', ['true']], kids: [
        { n: '속옷 상의', k: 'area', key: 'chr:underwear_top', box: true, ph: '예: red bra' },
        { n: '속옷 하의', k: 'area', key: 'chr:underwear_bottom', box: true, ph: '예: white panties' },
      ] }],
    adv: [
      { n: '', k: 'group', cols: 2, kids: ['상체', '하체', '손', '발', '벗었을 때만 · 상체', '벗었을 때만 · 하체'].map(by) },
      ref,
    ] },
  ] };
  // 외형's tag fields are tag boxes: the name inside the box, the tags growing under it (a one-line field beside a
  // name cut them off at a few words). The short ones (키 · 나이 · 가슴) are boxes side by side.
  for (const row of [original, ...['머리 색', '머리 모양', '눈', '얼굴', '키', '나이'].map(by), breast, penis,
    ...['상체', '하체', '손', '발', '벗었을 때만 · 상체', '벗었을 때만 · 하체'].map(by), all,
    ...wear.rows.filter(row => row.k === 'text' || row.k === 'area')]) row.box = true;
  SHEETS.char.tabs[3].name = '감정';
  SHEETS.char.tabs[3].sections[0].t = '감정 에셋';
  SHEETS.char.tabs[4].name = '참고';
  // 옷 is 코스튬 everywhere on the sheet.
  for (const tab of SHEETS.char.tabs) for (const sec of tab.sections || []) for (const row of [...(sec.rows || []), ...(sec.adv || [])]) {
    if (row.n === '옷마다 다른 목소리') row.n = '코스튬마다 다른 목소리';
    if (row.n === '어느 옷') row.n = '어느 코스튬';
    for (const kid of row.kids || []) { if (kid.n === '어느 옷') kid.n = '어느 코스튬'; if (kid.n === '그 옷의 목소리') kid.n = '그 코스튬의 목소리'; }
    // 목소리 고정 (card.fixed): whether the voice may be swapped by itself, said as what it does.
    if (row.n === '목소리 바꾸기') Object.assign(row, { n: '자동 교체', o: [['auto', '허용'], ['fix', '이 목소리 고정']], say: '허용이면 목소리가 정해지지 않았거나 안 맞을 때 알아서 고르고 바꿔요. 고정이면 지금 목소리를 그대로 써요.' });
  }
  SAY['그 코스튬의 목소리'] = '대사에 그 코스튬이 적혀 있으면 이 목소리로 읽어요.';
}

/* 닮게 그리기의 두 방법은 이름을 하나씩만 쓴다: Vibe(분위기 · 그림체를 닮게, NAI4.5만)와 정밀 참고(생김새를 닮게,
   NovelAI의 Precise Reference · 예전 이름 Image). 그냥 「참고 그림」이라는 말은 어느 쪽인지 몰라 쓰지 않는다.
   캐릭터가 가진 그 한 장은 「대표 그림」(Vibe로도 정밀 참고로도 보낸다), 목록 타일의 그림은 「예시 그림」. */
{
  const sec = AREAS.draw.sections.find(one => one.t === '닮게 그리기');
  const mode = sec.rows.find(row => row.id === 'charRef');
  // The character card of ref-mock: what is sent is the costume worn's picture first, the 대표 그림 when it has none.
  Object.assign(mode, { n: '캐릭터를 닮게', o: [['off', '안 씀'], ['image', '정밀 참고'], ['vibe', 'Vibe']],
    unders: { off: '태그만 보고 그려요.', image: '캐릭터마다 입은 코스튬의 그림(없으면 대표 그림)을 보고 생김새를 따라 그려요.', vibe: '캐릭터 그림의 분위기 · 색감만 옮겨요. NAI4.5와 일부 Nightmare 모델에서 돼요.' } });
  INFO.ref = { ...INFO.ref, say: '그림에 나오는 캐릭터마다 그 캐릭터의 그림을 같이 보내요. 입은 코스튬에 그림이 있으면 그 그림, 없으면 대표 그림이에요. 코스튬 그림은 캐릭터 › 외형의 ✎에서, 대표 그림은 캐릭터 › 참고에서 정해요.', demo: { ...INFO.ref.demo, onLabel: '정밀 참고' } };
  for (const kid of mode.kids || []) {
    if (kid.n === '세기') kid.say = '높을수록 그림을 더 따라가요. 캐릭터마다 따로 정하려면 캐릭터 › 참고의 세기.';
    if (kid.n === '충실도') kid.say = '정밀 참고면 그림의 작은 부분까지 따라가는 정도, Vibe면 그림에서 가져오는 정보량이에요.';
    if (kid.n === '닮게 할 것') kid.say = '인물은 얼굴 · 머리 · 체형, 옷은 그림 속 옷까지, 그림체는 그리는 방식까지예요. 「모든 그림에」로 그림체를 맞출 거면 그림체는 꺼 두세요.';
  }
  // 그림에 적을 것 › 인물 좌표: off is NovelAI placing them itself (AI's Choice), said so.
  const place = AREAS.draw.sections.flatMap(one => one.rows || []).find(row => row.n === '인물 자리 정하기');
  Object.assign(place, { n: '인물 좌표 정하기', say: '켜면 누가 어느 쪽에 설지 좌표로 정해 줘요. 끄면 NovelAI가 알아서 자리를 정해요 (AI\'s Choice).' });
  INFO.coords = { ...INFO.coords, demo: { ...INFO.coords.demo, off: 'NovelAI가 알아서 (AI\'s Choice)', on: '왼쪽 · 오른쪽 좌표를 지켜요' } };
  // 캐릭터 시트 › 참고: the character's one picture is 대표 그림, sent as Vibe or as 정밀 참고 by the setting above.
  const tab = SHEETS.char.tabs[4], [pics, own] = tab.sections;
  for (const row of pics.rows) {
    if (row.n === 'Vibe 그림') Object.assign(row, { n: '대표 그림', say: '그림 › 닮게 그리기의 「캐릭터를 닮게」로 보내는 그림이에요. 입은 코스튬에 그림이 없을 때 이 그림을 써요.' });
    if (row.n === '예시 그림') row.say = '캐릭터 목록 타일에 보이는 그림이에요. 그릴 때 보내지는 않아요.';
    if (row.k === 'btn') for (const button of row.o) {
      if (button[0] === '예시 그림을 Vibe로') button[0] = '예시 그림을 대표 그림으로';
      if (button[0] === '참고용 전신샷 그리기') button[0] = '대표 그림 그리기';
    }
  }
  pics.t = '그림';
  own.t = '이 캐릭터만';
  for (const row of own.rows) {
    // How this character is drawn after their 대표 그림, whatever 닮게 그리기 says (the plugin says what that is now).
    if (row.n === '참고 그림 쓰기') Object.assign(row, { n: '이 캐릭터 닮게', say: '설정대로면 그림 › 닮게 그리기의 「캐릭터를 닮게」를 따라요. 정밀 참고 · Vibe를 고르면 그 설정이 꺼져 있어도 이 캐릭터는 대표 그림을 보고 그려요.' });
    if (row.n === '참고 세기') row.n = '세기';
    if (row.n === '참고 충실도') Object.assign(row, { n: '충실도', say: '정밀 참고면 그림의 작은 부분까지 따라가는 정도, Vibe면 그림에서 가져오는 정보량이에요. 비우면 설정대로예요.' });
  }
}

;

/* ---------------------------------------------------------------- engine
   RULES this shell keeps, so that wiring it later is mechanical:
   1. two levels of screens (home → area). Nothing is a tab inside a tab.
   2. one row component, one set of controls. A row's name says what it is; its explanation is one sentence.
   3. anything you edit opens in the one sheet. Everything saves as you change it: there is no Save button.
   4. every list is the same library, a place of its own, and shown at the top of the area that uses it.
   5. one window and one action bar in the chat, made of the same rows and buttons.
   6. every colour is a token; light and dark differ only in tokens. */
/* HOOKS: how the plugin plugs real settings into this same code (src/ui2). None when the file stands alone.
   sync({V,R})        fill V from the saved settings before a draw      changed(id, value)  a row was changed
   locked(row)        true = not wired yet, 'gate' = needs another switch on   act(name, el)  true = handled
   items(lib)         the real list of a library                        page(areaId)        markup that replaces a place's page
   quota() status()   the home's numbers                                real                the mock-only rows are left out
   top(areaId)        markup above a place's own page                   sum(areaId, mock)   a tile's summary line
   state(row)         [tone, label] or text shown at the end of a nav row
   body(sheet)        markup that replaces a sheet's body                done(name)          a delete was confirmed; true = handled
   nav(name, rowId)   a row that opens no sheet was tapped; true = handled
   thumb(row)         the picture an img row holds now
   tabs(sheetKey)     which tabs of a sheet are on show (their indexes); acts(listName, own) a list's buttons
   A sheet is { key, arg, tab, from }: `from` is the id of the row that opened it, and `stack` the sheets under it. */
const HOOKS = (typeof SHELL_HOOKS === 'object' && SHELL_HOOKS) || {};
const V = {}, R = {}, OPEN = new Set();
let view = { kind: 'home' }, sheet = null, query = '', fresh = '';
let zoomAt = 2, swipe = null, winOpen = true, winFresh = true, fvShow = true, fvCard = '', fvPic = true, overlay = '', line = 0, idleTimer = 0, peekTimer = 0, dragging = null, skipClick = false;
/* accent samples: [accent, text on it, accent as text] for dark, then for light */
const TINTS = {
  gold: { name: '금', d: ['#e8b84f', '#201704', '#f0c868'], l: ['#b47a0d', '#fff', '#8c5e06'] },
  coral: { name: '주황', d: ['#ff9a6b', '#2b1004', '#ffb08b'], l: ['#cf541b', '#fff', '#ab4313'] },
  rose: { name: '장미', d: ['#f08aa6', '#2a0b14', '#f6a5bb'], l: ['#c2385f', '#fff', '#a32a4d'] },
  violet: { name: '보라', d: ['#a98bff', '#150b33', '#bfa8ff'], l: ['#6b46e0', '#fff', '#5531c4'] },
  sky: { name: '하늘', d: ['#6cc4f5', '#04202f', '#8fd3f8'], l: ['#0f7fb8', '#fff', '#0b6796'] },
  green: { name: '풀', d: ['#6fd49a', '#052314', '#8fe0b1'], l: ['#1f8f58', '#fff', '#17734a'] },
};
const stack = [], win = { x: 0, y: 0, w: 0, h: 0 };
const $ = (sel, root = document) => root.querySelector(sel);
const esc = text => String(text ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/* the mark: a rosette drawn here, so it looks the same on every device (the emoji 🏵️ does not) */
const logo = (size = 22) => `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${[0, 45, 90, 135, 180, 225, 270, 315].map(turn => `<circle cx="12" cy="4.7" r="3.5" transform="rotate(${turn} 12 12)" fill="var(--accent)"/>`).join('')}<circle cx="12" cy="12" r="5.4" fill="var(--accent)"/><circle cx="12" cy="12" r="3" fill="var(--accent-ink)" opacity=".55"/></svg>`;

// Use separate row IDs so a shortcut or search result opens the right prompt store.
const liteSlots = {
  'card.comic_author_note': ['liteNoteComic', 'lite_comic_author_note'],
  'card.pov_author_note': ['liteNotePov', 'lite_pov_author_note'],
  'prm:tagger': ['liteTagger', 'lite_tagger'],
  'prm:format': ['liteFormat', 'lite_format'],
  'prm:comic': ['liteComic', 'lite_comic'],
};
for (const sec of AREAS.notes.sections) for (const group of ['rows', 'adv']) {
  if (!sec[group]) continue;
  sec[group] = sec[group].flatMap(row => {
    const pair = liteSlots[row.slot];
    if (pair) {
      const [id, prompt] = pair;
      const next = {...row, liteOnly:true, id, slot:'prm:'+prompt, n:row.n+' (Lite)'};
      if (prompt.endsWith('_author_note')) {
        // Share choices within this picker and its sheet, independently of the main notes.
        const pick = { id, key:next.slot, v:'custom', o:[['custom','직접 입력']], special:'notePreset' };
        Object.assign(next, pick, { k:'pick', open:id+'Edit' });
        const template = SHEETS.noteEdit;
        const [select, name, body] = template.sections[0].rows;
        SHEETS[next.open] = {...template, name:next.n, title:()=>next.n, sections:[{t:'내용',rows:[
          {...select, ...pick},
          {...name, key:'ui:'+id+'Name'},
          {...body, key:next.slot},
        ]}]};
      }
      return [{...row, liteOnly:false}, next];
    }
    if (['prm:lore_inject', 'prm:appearance_inject'].includes(row.slot)) row.liteOnly = false;
    return [row];
  });
}
const inMode = row => row.liteOnly == null || row.liteOnly === !!V.liteMode;
function modeRow(row) {
  if (!V.liteMode) return row;
  if (row.restorePrompts || /^note(Chat|Bot)?Main2?$/.test(row.id)) return {...row, n:row.n+' (Lite)'};
  if (row.link?.from === 'noteComic' || row.link?.from === 'notePov') {
    const from = row.link.from === 'noteComic' ? 'liteNoteComic' : 'liteNotePov';
    return {...row, link:{...row.link, from, open:from+'Edit', arg:R[from].n}};
  }
  return row;
}
function prep(rows, path) {
  (rows || []).forEach((row, at) => {
    row.id = row.id || `${path}.${at}`;
    V[row.id] = row.v ?? (row.k === 'sw' ? false : '');
    R[row.id] = row;
    prep(row.kids, row.id);
  });
}
function prepSections(sections, path) {
  (sections || []).forEach((sec, at) => { sec.key = `${path}/${at}`; prep(sec.rows, sec.key); prep(sec.adv, sec.key + '+'); });
}
for (const [id, area] of Object.entries(AREAS)) prepSections(area.sections, id);
for (const [id, def] of Object.entries(SHEETS)) (def.tabs || [def]).forEach((tab, at) => prepSections(tab.sections, `${id}:${at}`));
OPEN.add(SHEETS.style.sections[0].key);
const needOf = row => row.need ?? NEED[row.n] ?? '';
// Keep the original options before sync replaces them with the user's lists.
const practiceOptions = new Map(Object.values(R).filter(r=>r.o).map(r=>[r.id, r.o]));
function practiceViews() {
  const copy = obj => {
    if (Array.isArray(obj)) return obj.map(copy);
    if (!obj || typeof obj !== 'object') return obj;
    const result = {...obj};
    if (obj.id && practiceOptions.has(obj.id)) result.o = practiceOptions.get(obj.id);
    for (const k of ['tabs','sections','rows','adv','kids','parts']) if (obj[k]) {
      result[k] = k==='parts' ? copyMap(obj[k]) : copy(obj[k]);
    }
    return result;
  };
  const copyMap = obj => Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,copy(v)]));
  const areas=copyMap(AREAS), sheets=copyMap(SHEETS);
  const values=Object.fromEntries(Object.entries(R).map(([id,r])=>[id,r.v ?? (r.k==='sw'?false:'')]));
  return omniPracticeViews(areas,sheets,values,shellViews,()=>chatHtml(true));
}
const guide = typeof omniGuide === 'function' ? omniGuide(document, esc, demoHtml, logo, TINTS, practiceViews) : null;
const guideTab = () => AREAS[view.id]?.name || '홈';
SHEETS.liteHelp = {
  title: () => '기본과 Lite, 뭐가 달라요?',
  html: () => `<div class="lite-guide">
    <p class="intro">기본은 <strong>Omni가</strong>, Lite는 <strong>AI가</strong> 그림에 넣을 태그를 조합해요.</p>
    <div class="scene"><b>비 오는 거리에서 웃으며 손을 흔드는 보민</b><span>상반신 · 검은 단발, 노란 우비, 청바지, 장화</span></div>
    <svg class="path" width="100%" height="26" viewBox="0 0 300 26" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M150 0V10M73 23v-7q0-6 6-6h142q6 0 6 6v7M68 18l5 5 5-5m144 0 5 5 5-5"/></svg>
    <div class="tracks">
      <div><b>기본</b>AI가 구도와<br>행동을 정해요<i>↓</i>Omni가 규칙에 맞춰<br>외형과 옷을 붙여요</div>
      <div><b><strong>Lite</strong></b>AI가 저장된 외형과<br>옷을 읽어요<i>↓</i>AI가 장면에 맞는<br>태그를 직접 써요</div>
    </div>
    <svg class="path" width="100%" height="26" viewBox="0 0 300 26" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M73 0v5q0 6 6 6h142q6 0 6-6V0M150 11v12m-5-5 5 5 5-5"/></svg>
    <div class="result">${ic('draw',17)} 선택한 스타일로 그림 생성</div>
    <h3>같은 장면의 태그 비교</h3>
    <span class="small">MAIN은 장면, CHAR 1은 보민이에요. 공통 스타일과 화질 태그는 생략했어요.</span>
    <div class="samples">
      <div class="sample"><b>기본 · AI가 보낸 값</b>
        <div class="tags"><small>상황</small><span>rain, city street</span><small>frame</small><span>upper</span><small>행동</small><span>smiling, waving</span></div>
        <div class="stage">↓ Omni가 조합한 최종 태그</div>
        <div class="tags"><small>MAIN</small><span>solo, rain, city street</span><small>CHAR 1</small><span>girl, black hair, bob cut, yellow raincoat, <span class="focus">blue jeans</span>, smiling, waving, upper body</span></div><span class="small">기본은 상반신(upper)에도 저장된 청바지를 함께 넣어요.</span>
      </div>
      <div class="sample"><b><strong>Lite</strong> · AI가 쓴 최종 태그</b>
        <div class="tags"><small>MAIN</small><span>1girl, rain, city street, upper body</span><small>CHAR 1</small><span>girl, black hair, bob cut, <span class="focus">yellow raincoat</span>, smiling, waving</span></div>
        <div class="stage">↓ Omni가 이 태그를 그대로 사용해요.</div><span class="small">이 장면에서 AI는 우비만 골랐어요. 모델에 따라 선택은 달라져요.</span>
      </div>
    </div>

    <h3>어느 쪽이 잘 맞을까요?</h3>
    <dl><div><dt>기본</dt><dd>구도마다 정해 둔 옷과 외형 규칙을 따르고 싶어요.</dd></div>
    <div><dt><strong>Lite</strong></dt><dd>장면마다 어떤 옷과 소품을 보여 줄지 AI에 맡기고 싶어요.</dd></div></dl>
    <p class="hint">답장 중·답장 후 생성에 모두 적용돼요. Lite 전용 프롬프트는 따로 저장하고, 소리·감정 에셋·뷰어 설정은 그대로 써요.</p>
    <details><summary>AI에게 어떤 인물을 알려 주나요?</summary>
      <ol><li>내 페르소나</li><li>이번 답장에 나온 인물 · 답장 후 생성만</li><li>내가 방금 언급한 인물</li><li>최근 두 답장에 나온 인물</li><li>이 채팅에서 이전에 등장한 인물</li></ol>
      <p class="hint">이름과 별칭을 찾아 위 순서로 최대 10명의 외형과 옷 정보를 보내요.</p>
    </details>
  </div>`
};

let tilePop = '', openHint = '';
// Share only the renderers. Practice gets its own state, fixture options and no live hooks.
function shellViews(V, HOOKS, OPEN, currentSheet, AREAS, SHEETS, practice=false) {
const helpTarget = (row, brief) => !practice && !V.showSay && brief && row.n && !['nav','info'].includes(row.k)
  ? ` data-hint="${row.id}" role="button" tabindex="0" aria-expanded="${openHint === row.id}"`
  : !practice && guide && V.showSay && row?.n && row.k !== 'info'
  ? ` data-say="${row.id}" role="button" tabindex="0" aria-haspopup="dialog"` : '';
const sayOf = row => practice ? "" : row.say ?? SAY[row.n] ?? INFO[row.info]?.sayFor?.(String(V[row.id])) ?? INFO[row.info]?.say ?? guide?.hint(row) ?? '';
// Quick setup keeps the current choice's explanation and key check results visible.
// Other settings use the same title tap / ? reveal as ordinary help text.
function rowHelp(row) {
  const note = (row.underIf && row.underIf[1].includes(String(V[row.underIf[0]])) ? row.underIf[2] : null)
    ?? row.unders?.[String(V[row.id])] ?? row.under;
  if (!note || row.id.startsWith('qs') || row.tone || !row.n) return { say: sayOf(row), under: note };
  return { say: practice ? '' : esc(note), under: '', keepWidth: row.k !== 'sw' };
}
/* A choice with 직접 입력 (`free`): typed when 직접 입력 was just picked, or the value is none of the choices. */
const FREE_PICK = '__free__', FREE = new Set();
const typedOf = row => !!row.free && (FREE.has(row.id) || (String(V[row.id] ?? '') !== '' && !row.o.some(([val]) => String(V[row.id]) === val)));

/** The tile row whose tiles are up over the sheet ('' none). */

const sw = (id, on, label) => `<button class="sw" role="switch" aria-checked="${!!on}" data-sw="${id}"${label ? ' aria-label="'+esc(label)+'"' : ''}></button>`;
function stepValue(row, value, at='') {
  if (practice || (row.id !== 'count' && !['card.character_max','card.pov_weight','nai.nightmare_steps','nai.nightmare_cfg','view:nvlBlur','view:nvlOpacity'].includes(row.key))) return `<output>${value}</output>`;
  const mode = row.step < 1 ? 'decimal' : 'numeric', label = at === '' ? row.n : (at ? '최대 장수' : '최소 장수');
  return `<input class="step-value" data-in="step:${row.id}:${at}" data-edit-step="${row.id}" data-at="${at}" aria-label="${esc(label)}" inputmode="${mode}" enterkeyhint="done" autocomplete="off" value="${esc(value)}">`;
}
function control(row) {
  const v = V[row.id];
  switch (row.k) {
    case 'sw': return (row.info === 'frame' && !practice && HOOKS.mountFrameEditor ? '<button class="btn sm" data-open="frameTags" data-arg="프레임별 태그">태그 수정</button>' : '') + sw(row.id, v);
    case 'togs': return `<div class="togs">${row.o.map(([val, label]) => `<button data-tog="${row.id}" data-val="${val}" aria-pressed="${String(v || '').includes(val)}">${label}</button>`).join('')}</div>`;
    case 'seg': return `<div class="seg">${row.o.map(([val, label]) => `<button data-set="${row.id}" data-val="${val}" aria-pressed="${String(v) === val}">${label}</button>`).join('')}</div>`;
    case 'sel': {
      // `free`: the last choice is 직접 입력, the tags typed under it (a value none of the choices has shows as typed).
      const typed = typedOf(row);
      return `<select data-in="${row.id}">${row.o.map(([val, label]) => `<option value="${esc(val)}"${!typed && String(v) === val ? ' selected' : ''}>${esc(label)}</option>`).join('')}${row.free ? `<option value="${FREE_PICK}"${typed ? ' selected' : ''}>직접 입력</option>` : ''}</select>`;
    }
    // Square picture tiles, one tapped is the choice (a style by its 참고컷): HOOKS.tile gives each one's picture.
    // A choice of picture tiles: one button saying what is chosen; pressed, the tiles pop up over the sheet with a
    // scroll of their own (a tap chooses and closes). Laid out in the page they pushed everything under them away.
    // A tile with no picture shows its third item (a word) or else its first letter.
    case 'tiles': {
      const face = (val, label, word) => { const shot = HOOKS.tile?.(row, val) || ''; return `<span${row.id === 'noteChatStyle' || row.id === 'noteBotStyle' ? ` data-note-style="${esc(val)}"` : ''} class="pic${word && !shot ? ' word' : ''}"${shot ? ` style="background-image:url('${esc(shot)}')"` : ''}>${shot ? '' : esc(word || String(label).slice(0, 1))}</span>`; };
      const now = row.o.find(([val]) => String(v) === val) || row.o[0], open = tilePop === row.id;
      // A closet (표정's costumes): the button says how many there are, and the tiles pop up as 옷장.
      const button = `<button class="tilebtn${row.closet ? ' closetbtn' : ''}" data-tilepop="${row.id}" aria-expanded="${open}">${face(...now)}<b>${esc(now[1])}</b>${row.closet ? `<small>옷장 · ${row.o.length}벌</small>` : ''}<span class="chev">${open ? '▴' : '▾'}</span></button>`;
      if (!open) return button;
      const tiles = row.o.map(([val, label, word]) => `<button class="item${String(v) === val ? ' on' : ''}" data-set="${row.id}" data-val="${esc(val)}" aria-pressed="${String(v) === val}">${face(val, label, word)}<b>${esc(label)}</b></button>`).join('');
      return button + `<div class="tileshade" data-tilepop="${row.id}"></div><div class="tilepop"><header><b>${esc(row.closet ? `${row.closet} · 옷장` : `${row.n} 고르기`)}</b>${row.popAct ? `<button class="btn sm" data-act="${esc(row.popAct)}">${esc(row.popAct)}</button>` : ''}<button class="btn sm" data-tilepop="${row.id}">닫기</button></header><div class="tilescroll"><div class="grid picks tiles">${tiles}</div></div></div>`;
    }
    // A choice among words (a note preset): one button saying what is chosen; pressed, the choices come up over the
    // sheet as a list with a scroll of its own, each with a line under it (the third item).
    case 'pop': {
      const now = row.o.find(([val]) => String(v) === val) || row.o[0], open = tilePop === row.id;
      const button = `<button class="popbtn" data-tilepop="${row.id}" aria-expanded="${open}"><b>${esc(now[1])}</b><span class="chev">${open ? '▴' : '▾'}</span></button>`;
      if (!open) return button;
      const lines = row.o.map(([val, label, sub]) => `<button class="hit${String(v) === val ? ' cur' : ''}" data-set="${row.id}" data-val="${esc(val)}" aria-pressed="${String(v) === val}">${esc(label)}${sub ? `<em>${esc(sub)}</em>` : ''}</button>`).join('');
      return button + `<div class="tileshade" data-tilepop="${row.id}"></div><div class="tilepop"><header><b>${esc(row.n)}</b><button class="btn sm" data-tilepop="${row.id}">닫기</button></header><div class="tilescroll"><div class="card lines">${lines}</div></div></div>`;
    }
    case 'num': {
      const number = row.key === 'tts:cacheMb' && !practice
        ? `<input class="cache-limit" inputmode="numeric" aria-label="목소리 저장 한도 (MB)" data-in="${row.id}" value="${esc(v)}">` : stepValue(row,v);
      return `<div class="step"><button data-step="${row.id}" data-by="-1">−</button>${number}<button data-step="${row.id}" data-by="1">+</button></div>${row.unit ? `<span>${row.unit}</span>` : ''}`;
    }
    // The least and the most, each between its own − and + (one − and one + could only widen it).
    case 'range': { const one = at => `<div class="step"><button data-step="${row.id}" data-at="${at}" data-by="-1" aria-label="${at ? '최대' : '최소'} 줄이기">−</button>${stepValue(row,v[at],at)}<button data-step="${row.id}" data-at="${at}" data-by="1" aria-label="${at ? '최대' : '최소'} 늘리기">+</button></div>`;
      return `<div class="steps">${one(0)}<span class="to">~</span>${one(1)}</div><span>${row.unit || ''}</span>`; }
    case 'pct': return `${row.link ? `<button class="btn sm" data-open="${row.link.open}" data-arg="${esc(row.link.arg)}" data-from="${row.link.from}">${esc(row.link.label)}</button>` : ''}<input type="range" min="${row.min ?? 0}" max="${row.max ?? 100}" value="${v}" data-in="${row.id}"><output style="min-width:38px;text-align:right">${v}${row.unit ?? '%'}</output>`;
    case 'text': {
      const field = `<input class="field"${row.secret ? ' type="password" autocomplete="off" autocapitalize="off" spellcheck="false"' : ''} value="${esc(v)}" placeholder="${esc(row.ph || '')}" data-in="${row.id}">`;
      // link ([주소, 이름]): where the thing typed lives on the web (a Fish voice's own page). A real link and no
      // button, since the plugin may not open a tab by itself: a wheel click (or Ctrl + click) opens it in a new tab.
      if (row.link) return `<div class="pickrow"><a class="btn sm" href="${esc(row.link[0])}" target="_blank" rel="noopener noreferrer" aria-label="${esc(row.link[1])}" title="${esc(row.link[1])} · 휠 클릭하면 새 탭으로 열려요" style="text-decoration:none;align-self:center">${ic('out', 16)}</a>${field}</div>`;
      return row.act ? `<div class="pickrow">${field}<button class="btn sm" data-act="${esc(row.act[1])}">${row.act[0]}</button></div>` : field;
    }
    case 'voiceId': return `<span style="overflow-wrap:anywhere;user-select:text">${esc(v || '')}</span>`;
    case 'key': return `<span>${v ? `키 ${v}개` : '없음'}</span><button class="btn sm" data-open="keys" data-arg="${esc(row.n)}">${v ? '바꾸기' : '넣기'}</button>`;
    case 'area': return `<textarea class="field${row.tall ? ' tall' : ''}" placeholder="${esc(row.ph || '')}" data-in="${row.id}"${row.tall ? ' data-tags="1"' : ''}>${esc(v)}</textarea>`;
    case 'img': {
      const state = HOOKS.thumbStatus?.(row);
      if (state) return `<span class="shot-state" role="status" data-kind="${esc(state)}">${esc(state)}</span>`;
      const shot = HOOKS.thumb?.(row); return `${row.gen ? `<button class="btn sm" data-act="${esc(row.n)} ${esc(row.gen)}">${esc(row.gen)}</button>` : ''}${shot ? `<button class="thumb" data-act="${esc(row.n)} 크게 보기" aria-label="크게 보기" style="background-image:url('${esc(shot)}');background-size:cover;background-position:center"></button>` : '<i class="thumb"></i>'}<button class="btn sm" data-act="${esc(row.n)} 고르기">고르기</button>${shot ? `<button class="btn sm" data-act="${esc(row.n)} 지우기">빼기</button>` : ''}`; }
    case 'btn': return row.o.map(([label, tone, open, act]) => `<button class="btn sm ${tone || ''}" ${row.restorePrompts && !HOOKS.canRestorePrompts?.() ? 'disabled' : ''} ${open ? `data-open="${open}" data-arg="${esc(currentSheet()?.arg || label)}"` : `data-act="${esc(act || label)}"`}>${label}</button>`).join('');
    case 'io': return `<button class="btn sm" data-act="${esc(row.n)} 내보내기">내보내기</button><button class="btn sm" data-act="${esc(row.n)} 불러오기">불러오기</button>`;
    case 'tint': return Object.entries(TINTS).map(([key, tint]) => `<button class="swatch" data-set="${row.id}" data-val="${key}" aria-pressed="${V[row.id] === key}" aria-label="${tint.name}" style="--c:${tint.d[0]}"></button>`).join('');
    case 'pick': return `<div class="pickrow"><select data-in="${row.id}">${row.o.map(([val, label]) => `<option value="${val}"${String(v) === val ? ' selected' : ''}>${label}</option>`).join('')}</select><button class="golink" data-open="${row.open}" data-arg="${esc(row.arg ?? row.n)}">고치기${ic('chev', 18)}</button></div>`;
    case 'nav': { const state = HOOKS.state ? HOOKS.state(row) : (row.chip || row.note || ''); return `${Array.isArray(state) ? `<span class="chip ${state[0]}">${state[1]}</span>` : `<span>${esc(state || '')}</span>`}${ic('chev', 18)}`; }
    default: return '';
  }
}
/* which rows are on show: see `when` and `slots` above the connection sheets */
const slotOf = () => { if (practice) return ""; for (let at = stack.length - 1; at >= 0; at--) { const slot = R[stack[at].from]?.slot; if (slot) return slot; } return ''; };
const matchesWhen = when => typeof when === 'function' ? when(V) :
  !when || (Array.isArray(when[0]) ? when : [when]).every(([id, values]) => values.includes(String(V[id])));
const seen = row => (practice ? row.liteOnly !== true : inMode(row)) && !(HOOKS.real && row.soon) && matchesWhen(row.when) && (!row.slots || row.slots.includes(slotOf()));
const lockOf = row => { const lock = HOOKS.locked?.(row); return lock === 'gate' ? ' gated' : lock ? ' locked' : ''; };
/* 캐릭터 시트 › 외형: the costume card. Its picture is the card's backdrop and fades into it; the name and 언제 입을까
   sit on it, and the picture's own buttons (그리기 · 내 파일 · 에셋 · 그림 빼기) are the black fade at its foot. The column
   beside: + 추가 · ○ 기본 (lit on the default) · 삭제, then at the right edge 옷장 over 크게 보기, half each (its tiles come up
   over the sheet, as a tile row's do).
   `parts` are the bound rows it shows: the costume picked, its name, and when it is worn. */
function costumeHtml(row) {
  const { pick, name, note } = row.parts, at = String(V[pick.id] ?? '0'), list = pick.o || [], isDef = at === '0';
  const shot = HOOKS.thumb?.({ n: '코스튬 그림' }) || '', open = tilePop === row.id;
  // No picture of its own: the costume's 기본 expression picture (감정 에셋) stands in on the card, shown only; ✕ is for its own.
  const face = shot ? '' : HOOKS.thumb?.({ n: '코스튬 기본 표정' }) || '';
  const bg = url => (url ? ` style="background-image:url('${esc(url)}')"` : '');
  // The picture is what 닮게 그리기 sends while this costume is worn: drawn, from a file, or one of Risu's (bot · module).
  // 그림 빼기 takes the costume's own picture out; with none (the 기본 expression standing in) there is nothing to take.
  const strip = `<div class="pmenu"><button data-act="코스튬 그림 그리기">그리기</button><button data-act="코스튬 그림 고르기">내 파일</button><button data-open="assets" data-arg="코스튬 그림">에셋</button>`
    + `<button class="bad" data-act="코스튬 그림 빼기"${shot || !HOOKS.real ? '' : ' disabled'}>그림 빼기</button></div>`;
  const closet = `<button class="closet" data-tilepop="${row.id}" aria-expanded="${open}" aria-label="옷장" title="옷장"><svg class="ic" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M9 3.5 4 6l1.8 4.2L8 9.3V20.5h8V9.3l2.2.9L20 6l-5-2.5c-.3 1.4-1.5 2.5-3 2.5s-2.7-1.1-3-2.5z"/></svg><small>${list.length}벌</small></button>`;
  const side = `<div class="cside">${closet}<button class="czoom" data-zoom="코스튬 크게 보기"><svg class="ic" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M10.5 7.5v6M7.5 10.5h6"/></svg><small>크게 보기</small></button></div>`;
  // A picture pasted into the card's boxes, or dropped on it, is read as 내 파일 is (data-paste · data-drop).
  const card = `<div class="costume${shot || face ? '' : ' nopic'}" data-id="${row.id}" data-paste="costume" data-drop="costume"><span class="cpic"${bg(shot || face)}></span><button class="cpicbtn" data-zoom="코스튬 크게 보기" aria-label="크게 보기"></button>`
    + `<div class="ct"><div class="nrow"><input class="field cname" value="${esc(V[name.id] ?? '')}" placeholder="${isDef ? '기본' : '코스튬 이름'}" data-in="${name.id}" aria-label="코스튬 이름">`
    + '</div>'
    + `<textarea class="field cwhen" rows="2" placeholder="언제 입을까 · 예: 수련할 때, 비 오는 날 밖에서" data-in="${note.id}" aria-label="언제 입을까">${esc(V[note.id] ?? '')}</textarea></div>${strip}`
    + `<div class="cacts"><button data-act="코스튬 추가">+ 추가</button><button class="deft${isDef ? ' on' : ''}" data-act="이 코스튬을 기본으로" aria-pressed="${isDef}"><b></b>기본</button><button class="bad" data-act="코스튬 삭제"${isDef ? ' disabled' : ''}>삭제</button></div>${side}</div>`;
  if (!open) return card;
  // The 옷장: a tap on a tile puts that costume on the card; its ⤢ only shows the picture large.
  const sheet = currentSheet();
  const who = (HOOKS.title?.(sheet) ?? '') || sheet?.arg || '';
  const tile = ([val, label, when]) => { const pic = HOOKS.tile?.(pick, val) || '';
    const tool = (label, attr, icon) => `<button type="button" aria-label="${label}" title="${label}" ${attr}="${label} · ${esc(val)}"><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg></button>`;
    const actions = tool('코스튬 크게 보기', 'data-zoom', '<path d="M14 5h5v5M19 5l-6 6M10 19H5v-5M5 19l6-6"/>')
      + tool('코스튬 복제', 'data-act', '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M5 16H4a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2h10a1 1 0 0 1 1 1v1"/>')
      + (val === '0' ? '' : tool('코스튬 삭제', 'data-act', '<path d="m6 6 12 12M18 6 6 18"/>'));
    return `<div class="closet-entry"><button class="item${val === at ? ' on' : ''}" data-set="${pick.id}" data-val="${esc(val)}" aria-pressed="${val === at}"><span class="pic${pic ? '' : ' word'}"${bg(pic)}>${pic ? '' : esc(String(label).slice(0, 1))}</span><i class="badge">${val === '0' ? '기본' : '[' + esc(val) + ']'}</i><b>${esc(label)}</b>${when ? `<span>${esc(when)}</span>` : ''}</button><div class="closet-tools">${actions}</div></div>`; };
  return card + `<div class="tileshade" data-tilepop="${row.id}"></div><div class="tilepop"><header><b>${esc(who)} · 옷장</b><button class="btn sm" data-tilepop="${row.id}">닫기</button></header>`
    + `<div class="tilescroll"><div class="grid picks tiles closet">${list.map(tile).join('')}<button class="item add" data-act="코스튬 추가"><span class="pic"></span><b>+ 새 코스튬</b></button></div></div></div>`;
}
/* A row of small chips after a label, in one line (외형's 불러오기 · 로어북 · 내 파일 · 에셋 · 말로).
   Each is [label, tone, sheet it opens, act it says] (the act is the label when not given). */
/* 지금 보내는 것: lines of [go | off | drop, what, why], from the plugin (HOOKS.sent) or the row's own example. */
function sentHtml(row) {
  const lines = HOOKS.sent?.(row) ?? row.items ?? [], say = sayOf(row);
  return `<div class="row col sentrow" data-id="${row.id}"><div class="name"${helpTarget(row, say)}><span>${row.n}</span>${say ? `<span class="say">${say}</span>` : ''}</div>`
    + `<div class="sent">${lines.map(([state, what, why]) => `<div class="it ${state}"><i></i><div><b>${esc(what)}</b><small>${esc(why)}</small></div></div>`).join('')}</div></div>`;
}
function chipsHtml(row) {
  // `addTo`: each chip is words put into that field (말로 고치기's examples), not a button of its own.
  if (row.addTo) return `<div class="fillrow" data-id="${row.id}"><span class="flabel"${helpTarget(row)}>${esc(row.n)}</span>${row.o.map(([label]) => `<button data-addto="${row.addTo}" data-text="${esc(label)}">${esc(label)}</button>`).join('')}</div>`;
  return `<div class="fillrow" data-id="${row.id}"><span class="flabel"${helpTarget(row)}>${esc(row.n)}</span>${row.o.map(([label, tone, open, act]) => (open
    ? `<button class="${tone || ''}" data-open="${open}" data-arg="${esc(currentSheet()?.arg || label)}">${label}</button>`
    : `<button class="${tone || ''}" data-act="${esc(act || label)}">${label}</button>`)).join('')}</div>`;
}
/* Short fields side by side, a name over each (키 · 나이 · 가슴, or the body parts two by two). Its kids are bound rows. */
function groupHtml(row) {
  const kids = (row.kids || []).filter(seen);
  if (!kids.length) return '';
  // A tag box with a choice beside it, the choice's name moved next to it (외형: 원작 · 성별).
  if (row.side) {
    const [box, ctl] = kids, says = kids.map(kid => { const say = sayOf(kid); return say ? `<span class="say">${say}</span>` : ''; }).join('');
    return `<div class="row tbside" data-id="${ctl?.id ?? box.id}">${box ? boxCell(box) : ''}`
      + (ctl ? `<div class="tbctl${lockOf(ctl)}"><span class="tbctlname"${helpTarget(ctl)}>${esc(ctl.n)}</span>${control(ctl)}</div>` : '') + `${says}</div>`;
  }
  // Boxed (외형): each field a tag box with its name inside, side by side.
  if (kids.every(kid => kid.box)) return `<div class="row group tbgroup" data-id="${row.id}" style="--cols:${row.cols || kids.length}">${kids.map(kid => boxCell(kid)).join('')}</div>`;
  return `<div class="row group" data-id="${row.id}" style="--cols:${row.cols || kids.length}">${kids.map(kid => `<label class="gcell${lockOf(kid)}" data-id="${kid.id}"><span${helpTarget(kid)}>${esc(kid.n)}</span>${control(kid)}</label>`).join('')}</div>`;
}
/* A tag box's field: text grows as a textarea (one line to start, Enter does not break it: tags are one line); a
   choice stays a choice. */
function boxControl(row) {
  const v = V[row.id] ?? '';
  if (row.k === 'text' || row.k === 'area') return `<textarea class="tbarea" rows="1" placeholder="${esc(row.ph || ' ')}" data-in="${row.id}" data-tags="1">${esc(v)}</textarea>`;
  if (typedOf(row)) return control(row) + `<textarea class="tbarea free" rows="1" placeholder="${esc(row.free)}" data-in="${row.id}" data-tags="1" aria-label="${esc(row.n)} 직접 입력">${esc(v)}</textarea>`;
  return control(row);
}
/* One tag box: its name faint at the top left, the tags starting on that same line after it (the name hides while
   typing, so it costs no line of its own). A box with a 고정 switch keeps a top line for the name and the switch. */
/* 고정 on a tag box: a lock on its top border (shut when on), the same switch as anywhere (data-sw). */
const LOCK = { on: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z', off: 'M7 11V8a5 5 0 0 1 9.6-2M5 11h14v10H5z' };
const lockSw = (id, on) => `<button class="tblock" role="switch" aria-checked="${!!on}" data-sw="${id}" aria-label="고정" title="고정 · 장면이 바뀌어도 지켜요"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${on ? LOCK.on : LOCK.off}"/></svg><span>고정</span></button>`;
function boxCell(row, inRow = false) {
  const say = sayOf(row);
  // A box with a 고정 switch is no <label>: a label would hand a tap on the name to the switch, its first control.
  const info = HOOKS.costumeSource?.(row.key, V[row.id]);
  const tag = row.pair || info ? 'div' : 'label';
  const caption = info ? `<button type="button" class="tbname" data-source="${row.id}" aria-expanded="false">${esc(row.short || row.n)} ${esc(info.label)}</button>`
    : `<span class="tbname"${helpTarget(row)}>${esc(row.short || row.n)}</span>`;
  return `<${tag} class="tbox${inRow ? '' : lockOf(row)}${row.pair ? ' paired' : ''}" data-id="${row.id}">${caption}`
    + (row.pair ? lockSw(row.pair.id, V[row.pair.id]) : '')
    + `${boxControl(row)}</${tag}>`;
}
function boxHtml(row) {
  const { say, under } = rowHelp(row);
  const cell = boxCell(row, true);
  return `<div class="row tbrow${lockOf(row)}" data-id="${row.id}">${cell}${say ? `<span class="say">${say}</span>` : ''}${under ? `<p class="under ${row.tone || ''}">${esc(under)}</p>` : ''}</div>`;
}
/* Where field-sizing is not there yet (Safari), a tag box grows by its scroll height. */
const fitsItself = typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content');
function fitBox(el) { if (fitsItself || !el) return; el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; }
function fitBoxes() {
  if (!fitsItself) document.querySelectorAll('textarea.tbarea, textarea.field.tall').forEach(fitBox);
}
function rowHtml(row) {
  if (!practice) row = modeRow(row);
  if (row.inPair || row.hide) return '';
  if (row.box && (row.k === 'text' || row.k === 'area')) return boxHtml(row);
  if (row.k === 'costume') return costumeHtml(row);
  if (row.k === 'chips') return chipsHtml(row);
  if (row.k === 'sent') return sentHtml(row);
  if (row.k === 'group') return groupHtml(row);
  const v = V[row.id], { say, under, keepWidth } = rowHelp(row);
  // A switch keeps its place at the end of its line; its line under it goes the whole width below (not a column).
  const swUnder = row.k === 'sw' && !!under && !row.wide;
  const wide = !row.storePlace && (keepWidth || (!!under && !swUnder) || !!row.wide || row.k === 'area' || row.k === 'pick' || row.k === 'togs' || (row.k === 'seg' && (row.n + row.o.map(o => o[1]).join('')).length > 14) || (row.k === 'btn' && row.o.length > 2 && !row.inline));
  const tap = row.k !== 'nav' ? '' : row.go ? ` tap" data-go="${row.go}` : ` tap" data-open="${row.open || ''}" data-arg="${esc(row.arg ?? row.n)}`;
  const kidsOn = row.kids && (row.on ? row.on.includes(String(v)) : (v && v !== '0'));
  return `<div class="row${row.storePlace ? ' store-place' : wide ? ' col' : ''}${swUnder ? ' swunder' : ''}${row.sub ? ' subrow' : ''}${row.pair ? ' paired' : ''}${row.fill ? ' fill' : ''}${lockOf(row)}${tap}" data-id="${row.id}"><div class="name${row.n ? '' : ' blank'}"${helpTarget(row, say)}><span>${row.n}</span>${row.helpSheet ? `<button type="button" class="mode-help" data-open="${row.helpSheet}" aria-label="기본과 Lite 비교"><span>?</span></button>` : ''}${row.note && row.k !== 'nav' ? `<em>${row.note}</em>` : ''}${say ? `<span class="say">${say}</span>` : ''}${row.old ? `<span class="old">예전: ${esc(row.old)}</span>` : ''}${needOf(row) ? `<span class="old">붙일 때: ${needOf(row)}</span>` : ''}</div>${row.headActs ? `<div class="headacts">${row.headActs.map(([label]) => `<button class="btn sm" data-act="${esc(label)}">${esc(label)}</button>`).join('')}</div>` : ''}${row.pair ? `<label class="pairsw">${row.pair.n.split(' ').slice(-2).join(' ')}${sw(row.pair.id, V[row.pair.id])}</label>` : ''}<div class="ctl">${control(row)}</div>${under ? `<p class="under ${row.tone || ''}">${esc(under)}</p>` : ''}</div>`
    + (kidsOn ? `<div class="kids${fresh === row.id ? ' fresh' : ''}">${row.kids.filter(seen).map(rowHtml).join('')}</div>` : '');
}
// Use the same row and binding in both layouts, including search results.
const imageBackend = Object.values(R).find(r => r.key === 'nai.backend');
const imageUrl = Object.values(R).find(r => r.key === 'nai.request_url');
function sectionRows(sec) {
  const rows = sec.rows || [], adv = V.liteMode && sec === kinds ? [] : (sec.adv || []);
  const metadata = adv.find(r => r.key === 'card.image_webp_metadata');
  if (metadata) {
    const url = String(V[imageUrl.id] || '').trim();
    if (['comfy','nightmare'].includes(V[imageBackend.id]) || (url && !/^https?:\/\/image\.novelai\.net(?:[/?#]|$)/i.test(url)))
      return [rows.concat(metadata), adv.filter(r => r !== metadata)];
  }
  return [rows, adv];
}
function sectionHtml(sec) {
  const open = OPEN.has(sec.key), [rows, adv] = sectionRows(sec).map(list => list.filter(seen));
  if (!rows.length && !adv.length) return '';
  // A bare section is its rows alone: no heading, no card (외형's costume card is a card of its own).
  if (sec.bare) return `<section id="${sec.key}" class="bare">${rows.map(rowHtml).join('')}</section>`;
  const note = typeof sec.note === 'function' ? sec.note(V) : '';
  return `<section id="${sec.key}">${sec.t || note ? `<h2>${sec.t}${note ? ` <em class="h2note">${esc(note)}</em>` : ''}</h2>` : ''}<div class="card">${rows.map(rowHtml).join('')}`
    + (adv.length ? `${open ? `<div class="advrows${fresh === sec.key ? ' fresh' : ''}">${adv.map(rowHtml).join('')}</div>` : ''}<button class="adv" data-adv="${sec.key}" aria-expanded="${open}">${open ? '접기' : `고급 ${adv.length}개`} ${ic('chev', 14)}</button>` : '')
    + `</div></section>`;
}
/* A library picks first and opens second. A tap selects; the selected tile's actions sit in one row under the list;
   a second tap on it, or 수정, opens it. 선택 모드 turns the taps into check marks. */
const SEL = HOOKS.real ? {} : { 스타일: '프리셋 1' }, MULTI = {}, SCOPE = {};
/* 선택 모드: the tile ticked last in each list (Shift + a tap ticks from it), and the tiles on show that can be ticked */
const LAST = {};
/* A list's tabs. Each is one scope, or several under one tab (lib.tabs: [{ name?, of: [scope, …] }]): 전체 holds 전체 and
   폴더별, 성별 holds 여 and 남 (named, so it reads 「성별: 여」). The tab shows the view it last had; pressed while it is
   the tab on, its views drop down under the tabs (TABOPEN) and one chosen takes them back up. The scope numbers are
   the list's own and do not move. */
const TABMEM = {}, TABOPEN = {};
function tabsHtml(lib, key, scope) {
  const tabs = lib.tabs || (lib.scopeOrder || lib.scope.map((_, at) => at)).map(at => ({ of: [at] }));
  const mem = TABMEM[key] ||= {}, open = !!TABOPEN[key];
  let views = '';
  const seg = tabs.map((tab, at) => {
    const on = tab.of.includes(scope), many = tab.of.length > 1;
    if (on) mem[at] = scope;
    const shown = on ? scope : mem[at] ?? tab.of[0], label = `${tab.name ? `${tab.name}: ` : ''}${lib.scope[shown]}`;
    if (on && many && open) views = `<div class="segdrop">${tab.of.map(view => `<button aria-pressed="${view === scope}" data-scope="${key}" data-val="${view}">${esc(lib.scope[view])}</button>`).join('')}</div>`;
    return `<button aria-pressed="${on}" data-scope="${key}" data-val="${shown}"${many ? ` data-group="${at}" aria-expanded="${on && open}"` : ''}>${esc(label)}${many ? `<span class="chev">${on && open ? '▴' : '▾'}</span>` : ''}</button>`;
  }).join('');
  return `<div class="seg">${seg}</div>${views}`;
}
const canPick = key => [...document.querySelectorAll('[data-pick][data-can]')].filter(tile => tile.dataset.pick === key).map(tile => tile.dataset.arg);
/* what 선택 모드 can tick: not the way back out of a folder or the 「더」 tile, and a folder only where the list acts on folders (lib.boxes) */
const tickable = (lib, name, id) => {
  const at = String(id ?? ''), box = at.startsWith('folder:') || /^📁/.test(String(name));
  return !at.startsWith('more:') && !/^‹/.test(String(name)) && (!box || (!!lib.boxes && /^folder:./.test(at)));
};
const LIB_ACTS = {
  스타일: [['수정', 'open'], ['참고컷 생성'], ['2순위로'], ['복제'], ['삭제', 'bad']],
  캐릭터: [['수정', 'open'], ['참고컷 생성'], ['복제'], ['삭제', 'bad']],
  목소리: [['수정', 'open'], ['삭제', 'bad'], ['듣기']], 음악: [['수정', 'open'], ['삭제', 'bad'], ['듣기']], 효과음: [['수정', 'open'], ['삭제', 'bad'], ['듣기']],
  낱말: [['수정', 'open'], ['삭제', 'bad']], 배경: [['크게 보기'], ['리롤']], get 갤러리() { return [['크게 보기'], ['저장'], ...(V.picFav ? [['즐겨찾기']] : [])]; },
};
/* a tile's ▶: turning while what it plays is fetched or made, ■ while it plays (HOOKS.playState) */
const playBtn = (key, arg) => { const st = HOOKS.playState?.(key, arg) || ''; return `<i class="play${st ? ' ' + st : ''}" data-play="${esc(arg)}" aria-label="${st === 'playing' ? '중지' : '듣기'}">${st === 'loading' ? '<span class="spin"></span>' : st === 'playing' ? '<span class="stopmark"></span>' : ic('play', 14)}</i>`; };
/* the bar's actions: [label, how, sheetKey, tab]. how 'open' opens a sheet (at a tab), 'bad' is a delete, and 'row'
   starts a second line named by its label (목소리, while TTS is on): the acts after it sit on that line. With no
   one picked (선택 모드) an act is `고른 것 · label`, for everyone ticked. */
function barActs(acts, lib, picked) {
  let low = false;
  return acts.map(([label, how, sheetKey, tab]) => {
    if (how === 'row') { low = true; return `<i class="barbreak"></i><i class="barrow">${esc(label)}</i>`; }
    const cls = `btn sm${how === 'bad' ? ' bad' : ''}${how === 'open' && !low ? ' pri' : ''}${low ? ' low' : ''}`;
    return how === 'open'
      ? `<button class="${cls}" data-open="${sheetKey || lib.sheet}" data-arg="${esc(picked)}"${tab === undefined ? '' : ` data-at="${tab}"`}>${label}</button>`
      : `<button class="${cls}" data-act="${esc(picked || '고른 것')} · ${esc(label)}">${label}</button>`;
  }).join('');
}
function libHtml(lib) {
  const key = lib.menuKey || `${lib.sheet}-list`, multi = MULTI[key], picked = SEL[key];
  const find = String(V[`find:${key}`] || ''), scope = SCOPE[key] || 0;
  /* an item is [name, sub, tag, id, img, corner] (corner: a chip at the top right, as a style's model): the mock ones have no id (their name stands in) and no picture */
  const all = HOOKS.items?.(lib, { key, find, scope }) || lib.items.filter(([name]) => !find || String(name).includes(find));
  // blurb (7th): words for a tile with no picture, where its letter would be (a song's feel)
  const gallery = key === '갤러리' && HOOKS.gallerySelection;
  const tiles = all.map(([name, sub, tag, id, img, corner, blurb]) => {
    const arg = id ?? name, group = multi && gallery && !/^‹/.test(name) ? gallery(arg) : null;
    const on = multi ? group ? group.length && group.every(one => multi.has(one)) : !gallery && multi.has(arg) : picked === arg;
    const playable = lib.play && !multi && !String(id ?? '').startsWith('folder:') && !/^(📁|‹)/.test(String(name));
    const can = tickable(lib, name, id);
    return `<button class="item${on ? ' on' : ''}" data-pick="${key}"${can ? ' data-can="1"' : ''} data-open="${lib.sheet}" data-arg="${esc(arg)}"><span class="pic"${img ? ` style="background-image:url('${esc(img)}')"` : ''}>${playable ? playBtn(key, arg) : ''}${corner && (!multi || corner === '그리는 중' || /^대기 \d+$/.test(corner)) ? `<i class="corner" data-kind="${esc(corner)}">${esc(corner)}</i>` : ''}${lib.zoom && img && can && !multi ? `<i class="zoom peek" role="button" data-zoom="${esc(arg)} · 크게 보기" aria-label="크게 보기">⤢</i>` : ''}${multi && can ? `<i class="check">${on ? '✓' : ''}</i>` : ''}${tag ? `<i class="tag${tag[0] === '!' ? ' warn' : ''}" data-kind="${esc(tag)}">${esc(tag.replace('!', ''))}</i>` : ''}${img ? '' : blurb ? `<em class="blurb">${esc(blurb)}</em>` : esc([...String(name)][0] || '')}</span><b>${esc(name)}</b><span>${esc(sub ?? '')}</span></button>`;
  }).join('');
  // The plugin may give the one picked its own buttons (a folder's), and an `open` its own sheet (the third item).
  const acts = HOOKS.acts?.(lib.menuKey, LIB_ACTS[lib.menuKey], lib, picked) || LIB_ACTS[lib.menuKey] || [['수정', 'open']];
  const chosen = all.find(([name, , , id]) => (id ?? name) === picked);
  // 선택 모드: 전체 ticks everything on show, and unticks it when it all is (a toggle). Shift + a tap ticks from the last one to this.
  const cans = gallery ? gallery() : all.filter(([name, , , id]) => tickable(lib, name, id)).map(([name, , , id]) => id ?? name);
  // 활성화: lit while what it is about is on (the one picked, a folder's own, or everything ticked), grey while off; none where there is no such switch.
  const onNow = !multi && !chosen ? undefined : HOOKS.real ? HOOKS.onState?.(key, multi ? null : picked) : lib.onoff ? true : undefined;
  // It sits on the bar's first line, right of the name (the count, in 선택 모드): the lines under it are what is done to it.
  const sw = onNow === undefined ? '' : `<button class="btn sm onoff up" data-act="${esc(multi ? '고른 것' : picked)} · 활성화" aria-pressed="${!!onNow}">활성화</button>`;
  const allOn = !!multi && cans.length > 0 && cans.every(id => multi.has(id));
  // 선택 모드 has the ⋯ a picked item has, at the same end of the first line: it opens the same sheet (옮기기), for everything ticked.
  const dots = !gallery && !(lib.bare || lib.noMore);
  const bar = multi
    ? `<div class="libbar${dots ? ' more' : ''}"><b>${multi.size}개 선택</b>${sw}<button class="btn sm${allOn ? ' pri' : ''}" data-all="${key}" aria-label="${allOn ? '전체 해제' : '전체 선택'}" aria-pressed="${allOn}">${gallery ? (allOn ? '전체 해제' : '전체 선택') : (allOn ? '✓ 전체' : '전체')}</button>${gallery ? '' : dots ? `<button class="btn sm" data-act="폴더로 옮기기" aria-label="더 보기">${ic('dots', 16)}</button>` : `<button class="btn sm" data-act="폴더로 옮기기">폴더로</button>`}${barActs(HOOKS.multiActs?.(lib.menuKey) || [], lib, '')}<button class="btn sm" data-act="고른 것 내보내기">내보내기</button><button class="btn sm bad" data-act="고른 것 삭제">삭제</button><button class="btn sm pri" data-multi="${key}">취소</button></div>`
    : chosen
      ? `<div class="libbar${lib.editUp ? ' editup' : ''}"><b>${esc(chosen[0])}</b>${sw}${barActs(acts, lib, picked)}${lib.zoom && !/^(folder|more):/.test(String(picked)) ? `<button class="btn sm" data-act="${esc(picked)} · 크게 보기" aria-label="크게 보기">${ic('zoom', 16)}</button>` : ''}${lib.bare || lib.noMore || /^folder:/.test(String(picked)) ? '' : `<button class="btn sm" data-open="item" data-arg="${esc(picked)}" aria-label="더 보기">${ic('dots', 16)}</button>`}</div>`
      : '';
  if (lib.bare) return `<div class="grid" style="margin-top:12px">${tiles}</div>${bar}`;
  const drag = lib.drag ? ' drag' : '';
  const canAdd = !(lib.noAdd || []).includes(scope) && HOOKS.canAdd?.(key, scope) !== false;
  const canFolder = canAdd && (HOOKS.canAddFolder?.(key) ?? ['캐릭터','스타일','목소리','음악','효과음'].includes(key));
  return `<div class="bar"><label class="find">${ic('search', 18)}<input placeholder="${lib.find}" data-in="find:${key}" value="${esc(find)}"><button class="wipe" data-wipe aria-label="찾기 비우기">×</button></label>`
    + (lib.scope ? tabsHtml(lib, key, scope) : '')
    + `<button class="btn${multi ? ' pri' : ''}" data-multi="${key}" aria-pressed="${!!multi}">선택 모드</button>`
    + (canFolder ? `<button class="btn new-folder" data-open="item" data-arg="+" aria-label="새 폴더" title="새 폴더">${ic('folderPlus',18)}<span>새 폴더</span></button>` : '')
    + `<button class="btn" data-open="menu:${lib.menuKey}" data-arg="${lib.menuKey}" aria-label="더 보기">${ic('dots', 18)}</button></div>`
    // noAdd: tabs where nothing is made (목소리 › 기본 목소리 holds the three slots only).
    + `<div class="grid${drag}" data-lib="${key}"${lib.tabdrop ? ' data-tabdrop="1"' : ''} data-drop="lib:${key}">${lib.add && canAdd ? `<button class="item add" data-open="${lib.sheet}" data-arg="${lib.add}"><span class="pic">${ic('plus', 26)}</span><b>${lib.add}</b></button>` : ''}${tiles}</div>${bar}`;
}
// The line under the name is always there, blank while its count is still being read: the tile is drawn at the height
// it will have, and does not grow when the count comes.
const tile = (id, mock) => { const sum = HOOKS.sum ? HOOKS.sum(id, mock) : mock; return `<button class="tile" data-go="${id}">${ic(id, 24)}<b>${AREAS[id].name}</b>${sum ? `<span>${sum}</span>` : '<span aria-hidden="true">&nbsp;</span>'}</button>`; };

const lookHtml = () => `<div class="card"><div class="row col"><div class="name"><span>밝기</span></div><div class="ctl"><div class="seg">${[['sys', '시스템 따라'], ['light', '밝게'], ['dark', '어둡게']].map(([val, label]) => `<button data-set="theme" data-val="${val}" aria-pressed="${V.theme === val}">${label}</button>`).join('')}</div></div></div>`
  + `<div class="row"><div class="name"><span>색</span><em>${TINTS[V.tint].name}</em></div><div class="ctl">${Object.entries(TINTS).map(([key, tint]) => `<button class="swatch" data-set="tint" data-val="${key}" aria-pressed="${V.tint === key}" aria-label="${tint.name}" style="--c:${tint.d[0]}"></button>`).join('')}</div></div></div>`;
/* the V5 share left is what is checked before drawing; Anlas and the plan come after it */
const QUOTA = { v5: 72, anlas: '9,820', plan: 'Opus' };
const quotaNow = () => (HOOKS.quota ? HOOKS.quota() : QUOTA);
/* q.wait: the number is being read; q.fail: it could not be. Both keep the box, so the home does not jump. */
const quotaBar = () => {
  const q = quotaNow(); if (!q) return '';
  const ready = !q.wait && !q.fail;
  return `<button class="quota${ready ? '' : ' wait'}" data-go="link"><span>V5 할당량</span><b>${ready ? (q.label || `${q.v5}% 남음`) : q.wait ? '…' : '–'}</b><div class="seek"><i style="width:${ready ? q.v5 : 0}%"></i></div><em>${ready ? `Anlas ${q.anlas}${q.plan ? ` · ${q.plan}` : ''}` : q.wait ? '읽는 중' : '읽지 못했어요'}</em></button>`;
};
/* the home's switches beside 빠른 설정 (the shell's own, for showing; the plugin gives the real ones) */
function quickToggleButtons(rows) {
  const drawing = rows.some(([id, , on]) => id === 'art' && on);
  return rows.map(([id, label, on]) => {
    const locked = !drawing && (id === 'comic' || id === 'pov');
    const active = !locked && !!on;
    return `<button class="qtog${active ? ' on' : ''}" data-qtog="${id}" aria-pressed="${active}"${locked ? ' disabled title="삽화를 켜면 이전 설정을 다시 써요"' : ''}>${label}</button>`;
  }).join('');
}
const QUICK_TOGGLES = [['art', '삽화', true], ['comic', '만화', false], ['pov', 'POV', false], ['tts', 'TTS', false], ['bgm', 'BGM', true], ['sfx', '효과음', false]];
function homeHtml() {
  const on = V.power;
  return `<div class="wrap homewrap"><div class="status"><div class="line">${V.liteMode ? '💮' : '🏵️'}<b style="font-size:clamp(14px,3vw,21px)">${on ? V.liteMode ? 'Lite 모드' : '켜져 있어요' : '꺼져 있어요'}</b><button class="lite-info" data-open="liteHelp" aria-label="Lite 모드 도움말" aria-controls="sheet">Lite<svg width="15" height="15" viewBox="0 0 16 16" stroke="currentColor" stroke-width="1.4" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="7"/><path d="M5.9 6a2.1 2.1 0 1 1 3.3 1.7Q8 8.5 8 9.3M8 11.7v.1" stroke-linecap="round"/></svg></button>${sw('liteMode',!!V.liteMode,'Lite 모드')}<small>전원</small>${sw('power', on,'전원')}</div>`
    // Beside them the version: a dot on it until its 업데이트 내역 was opened once (the plugin keeps that per device).
    + `<div class="chips homechips">${(HOOKS.status?.() || STATUS).map(([tone, label, area]) => `<button class="chip ${tone}" data-go="${area}" aria-label="${esc(label)}"><span>${esc(label).replace(/^그림 · /,'<span class="model-prefix">그림 · </span>')}</span></button>`).join('')}`
    + `<button class="chip plain promptchip" data-act="초기값으로 되돌리기" aria-label="프롬프트 업데이트" title="프롬프트 업데이트" ${HOOKS.hasPromptUpdate?.() ? '' : 'hidden'}><span>프롬프트<span class="extra"> 업데이트</span></span></button>`
    + `${(perm => `<button class="chip ${perm.bad ? 'warn' : 'plain'} permchip" data-open="perms" aria-label="Risu 권한${perm.bad ? ' · 안 된 권한 있음' : ''}"><span><span class="extra">Risu </span>권한</span></button>`)(HOOKS.perms?.() || { bad: false })}${(ver => `<button class="chip plain verchip${ver.fresh ? ' fresh' : ''}" data-open="news" aria-label="업데이트 내역${ver.fresh ? ' · 새 소식' : ''}">v${esc(ver.text)}</button>`)(HOOKS.version?.() || { text: '2.0.0', fresh: true })}</div>`
    + quotaBar()
    // Beside 빠른 설정: what is on, each a chip to switch it off or on without going to its place.
    + `<div class="chips quickrow"><button class="btn sm pri" data-go="setup">${ic('bolt', 16)}빠른 설정</button><span class="qtogs">${quickToggleButtons(HOOKS.quickToggles?.() || QUICK_TOGGLES)}</span></div></div>`
    + `<div class="tiles home">${HOME.flatMap(group => group.tiles).map(([id, sum]) => tile(id, sum)).join('')}</div>`
    + (HOOKS.real ? `</div>` : `<h2>검사용</h2><div class="card"><div class="row tap" data-go="chat"><div class="name"><span>채팅 화면 보기</span></div><div class="ctl">${ic('chev', 18)}</div></div><div class="row tap" data-go="plan"><div class="name"><span>계획 보기</span></div><div class="ctl">${ic('chev', 18)}</div></div>`
    + `<div class="row"><div class="name"><span>예전 이름 같이 보기</span></div><div class="ctl">${sw('showOld', V.showOld)}</div></div></div></div>`);
}
/* areas that are a page of their own rather than rows */
const PAGES = { look: () => `<h2>보기</h2>${lookHtml()}`, plan: () => planHtml() };
function areaHtml(id) {
  const area = AREAS[id];
  if (area.chat) return practice ? "" : chatHtml();
  const custom = HOOKS.page?.(id);
  if (custom) return custom;
  if (area.page) return `<div class="wrap">${PAGES[area.page]()}</div>`;
  // Where to go from here, as a row of chips under the head (it scrolls away with the page): a place next to this one,
  // or a section of a place where this one's settings are ({ to, sec, label }). A tile each, it was a row of big
  // buttons, one alone on a row a waste of room.
  const linkChip = to => {
    if (typeof to === 'string') return AREAS[to] ? `<button class="chip plain linkchip" data-go="${to}">${ic(to, 16)}${AREAS[to].name}</button>` : '';
    const at = (AREAS[to.to]?.sections || []).findIndex(sec => sec.t === to.sec);
    return `<button class="chip plain linkchip set" data-go="${to.to}"${at >= 0 ? ` data-then="${to.to}/${at}"` : ''}>${ic('manage', 16)}${to.label}</button>`;
  };
  const links = area.links ? `<div class="linkrow">${area.links.map(linkChip).join('')}</div>` : '';
  if (area.flags && (!HOOKS.real || practice)) Object.assign(V, area.flags(V));
  const jump = area.jump === false ? '' : (area.sections || []).length > 2 ? `<div class="jump" id="jump">${area.sections.map((sec, at) => `<button class="chip plain" data-jump="${sec.key}" aria-pressed="${at === 0}">${sec.t}</button>`).join('')}</div>` : '';
  const tip = !V.tipDone && !area.lib ? `<button class="tip" data-sw="tipDone"><span>?를 켜고 설정 이름을 누르면 미리 볼 수 있어요</span><b>✕</b></button>` : '';
  return `<div class="wrap">${HOOKS.top?.(id) || ''}${tip}${links}${area.lib ? libHtml(area.lib) : jump}${(area.sections || []).map(sectionHtml).join('')}${HOOKS.tail?.(id) ?? area.tail?.() ?? ''}</div>`;
}

function sheetHtml(sheet) {
  const def = SHEETS[sheet.key], tabs = def.tabs, tab = tabs ? tabs[sheet.tab] : def, own = HOOKS.body?.(sheet);

  const headerAction = sheet.key === 'log' ? '<button class="btn sm" data-open="errorReport">오류 보고서 만들기</button>'
    : sheet.key === 'charWorks' ? '<button class="btn sm" data-open="worksManage" data-arg="원작 캐릭터 관리">관리</button>'
    : sheet.key === 'worksManage' && stack[stack.length-2]?.key === 'charWorks' ? '<button class="btn sm" data-close="back">검색으로</button>'
    : def.sub ? `<em>${def.sub}</em>` : '';
  return `<header>${!practice && stack.length > 1 ? `<button class="x" data-close="back" aria-label="뒤로">${ic('back', 18)}</button>` : ''}<b>${esc(HOOKS.title?.(sheet) ?? '') || (def.title ? def.title(sheet.arg) : esc(sheet.arg))}</b>${headerAction}<button class="x" data-close="sheet" aria-label="닫기">${ic('x', 18)}</button></header>`
    + (def.top ? def.top() : '')
    + (tabs ? `<div class="tabs"><div class="seg">${tabs.map((t, at) => ((HOOKS.tabs?.(sheet.key) || tabs.map((_, i) => i)).includes(at) ? `<button data-tab="${at}" aria-pressed="${at === sheet.tab}">${t.name}</button>` : '')).join('')}</div></div>` : '')
    + `<div class="body">${own ?? `${tab.html ? tab.html() : ''}${(tab.sections || []).map((s,i)=>sectionHtml(s)+(i===0 && sheet.key==='note' ? (HOOKS.workField?.(sheet.tab)||'') : '')).join('')}${tab.lib ? libHtml(tab.lib) : ''}${HOOKS.below?.(sheet) ?? tab.below?.() ?? ''}`}</div>`
    + (def.footHtml ? `<footer${def.footClass ? ` class="${def.footClass}"` : ''}>${def.footHtml()}</footer>` : '')
    + ((HOOKS.foot?.(sheet) ?? tab.foot ?? def.foot) ? `<footer>${(HOOKS.foot?.(sheet) ?? tab.foot ?? def.foot).map(([label, tone]) => `<button class="btn ${tone || ''}" data-act="${label}">${label}</button>`).join('')}</footer>` : '');
}
return { sayOf, FREE_PICK, FREE, sw, control, seen, fitBox, fitBoxes, sectionRows, sectionHtml, SEL, MULTI, SCOPE, LAST, TABMEM, TABOPEN, canPick, libHtml, QUOTA, QUICK_TOGGLES, homeHtml, areaHtml, sheetHtml };
}
const { sayOf, FREE_PICK, FREE, sw, control, seen, fitBox, fitBoxes, sectionRows, sectionHtml, SEL, MULTI, SCOPE, LAST, TABMEM, TABOPEN, canPick, libHtml, QUOTA, QUICK_TOGGLES, homeHtml, areaHtml, sheetHtml } = shellViews(V, HOOKS, OPEN, () => sheet, AREAS, SHEETS);
function searchHtml() {
  const words = query.toLowerCase(), titles = [], descriptions = [];
  const plain = s => String(s || '').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
  const matches = text => text.toLowerCase().includes(words);
  // Escape each piece separately. The user's query never becomes HTML or a pattern.
  const highlight = text => {
    const lower = text.toLowerCase();
    let html = '', start = 0;
    for (let at = lower.indexOf(words); words && at >= 0; at = lower.indexOf(words,start)) {
      html += esc(text.slice(start,at)) + '<mark>' + esc(text.slice(at,at+words.length)) + '</mark>';
      start = at + words.length;
    }
    return html + esc(text.slice(start));
  };
  const excerpt = text => {
    const at = text.toLowerCase().indexOf(words);
    const start = Math.max(0,at-20), end = at+words.length+30;
    return (start?'…':'') + text.slice(start,end) + (end<text.length?'…':'');
  };
  const item = (title, where, attrs, description='') => `<button class="hit" ${attrs}>${highlight(title || '버튼')}<em>${highlight(where)}</em>${description ? `<em class="match-text">${highlight(excerpt(description))}</em>` : ''}</button>`;
  for (const [id,area] of Object.entries(AREAS)) {
    if (area.chat) continue;
    const name = plain(area.name), old = plain(area.old);
    if (matches(name) || matches(old)) titles.push(item(name,'홈',`data-go="${id}"`,matches(name)?'':old));
  }
  const walk = (rows, path, attrs) => (rows || []).filter(inMode).forEach(source => {
    const row = modeRow(source), name = plain(row.n || (row.k === 'btn' ? row.o?.[0]?.[0] : '')), old = plain(row.old);
    if (matches(name) || matches(old)) {
      titles.push(item(name,path,attrs(row),matches(name)?'':old));
    } else if (name) {
      const help = [sayOf(row),row.note,row.under,row.underIf?.[2],row.detail,...Object.values(row.unders || {})]
        .filter(Boolean).map(plain).find(matches);
      if (help) descriptions.push(item(name,path,attrs(row),help));
    }
    walk(row.kids,path,attrs);
  });
  for (const [id,area] of Object.entries(AREAS)) for (const sec of area.sections || []) {
    sectionRows(sec).forEach((rows,adv) => walk(rows,`${area.name} › ${sec.t}${adv ? ' › 고급' : ''}`,
      row => `data-found="${row.id}" data-area="${id}" data-sec="${sec.key}" data-advd="${adv}"`));
  }
  for (const [key,def] of Object.entries(SHEETS)) if (def.name) (def.tabs || [def]).forEach((tab,at) => {
    for (const sec of tab.sections || []) sectionRows(sec).forEach((rows,adv) =>
      walk(rows,`${def.name}${tab.name ? ' › '+tab.name : ''} › ${sec.t}${adv ? ' › 고급' : ''}`,
        row => `data-insheet="${key}" data-at="${at}" data-row="${row.id}" data-sec="${sec.key}" data-advd="${adv}"`));
  });
  const hits = titles.concat(descriptions);
  return `<div class="wrap"><h2>${hits.length}개 찾음</h2>${hits.length ? `<div class="card">${hits.slice(0,70).join('')}</div>` : '<div class="empty">없어요</div>'}</div>`;
}

/* ---- the chat screen */
const ACTS = [['tag', '태그 생성'], ['redo', '리롤'], ['stop', '중지']];
const actBar = () => `<div class="acts">${ACTS.map(([icon, label]) => `<button class="btn sm" data-act="${label}">${ic(icon, 16)}${label}</button>`).join('')}<button class="btn sm" data-card="quick" aria-label="빨리 바꾸기">${ic('more', 16)}</button></div>`;
const LINES = [['린', '…그래서 어제는 어디 갔었어?', 'soft'], ['나레이션', '창밖으로 빗소리가 번졌다.', ''], ['유저', '그냥 좀 걸었어.', 'calm'], ['린', '비 오는데?', 'surprised'], ['나레이션', '린은 우산 끝으로 바닥을 톡 쳤다.', ''], ['린', '다음엔 나도 데려가.', 'pout']];
const pill = (key, label) => `<button class="chip plain" data-sw="${key}" aria-pressed="${!!V[key]}">${label}</button>`;
const seek = (pct, from, to) => `<div class="seek"><i style="width:${pct}%"></i></div><div class="time"><span>${from}</span><span>${to}</span></div>`;
/* the buttons on a picture are the same wherever the picture is: in the chat, in the floating viewer, in the sheet */
const T = { star: ['★', '즐겨찾기'], redo: ['리롤', '이 그림 리롤'], pin: ['고정', '이 그림 고정'], fold: ['접기', '그림 접기'], find: ['찾기', '채팅에서 이 그림 찾기'], tag: ['샷 태그', '', 'data-open="shot" data-arg="샷 태그 수정"'], zoom: ['크게', '', 'data-over="zoom"'] };
const tools = list => `<div class="over">${list.map(([label, what, attr]) => `<button class="btn" ${attr || `data-act="${what}"`}>${label}</button>`).join('')}</div>`;
const steps = () => `<div class="fvnav"><button class="btn" data-act="이전 그림" aria-label="이전 그림">${ic('back', 14)}</button><span class="chip plain cnt" style="position:static">2 / 5</span><button class="btn" data-act="다음 그림" aria-label="다음 그림">${ic('chev', 14)}</button></div>`;
function picTab() {
  return `<div class="big" style="height:320px">${tools([T.star, T.redo, T.tag, T.find, T.zoom])}${steps()}</div><div class="strip">${[0, 1, 2, 3, 4].map(at => `<i class="${at === 1 ? 'on' : ''}"></i>`).join('')}</div>`;
}
function voiceTab() {
  const [who, said, tone] = LINES[line];
  return `<div class="now"><div><b>${who}</b> <span>${said}</span>${tone ? ` <em class="chip plain" style="font-style:normal;height:22px">${tone}</em>` : ''}</div>${seek(36, '0:04', '0:11')}`
    + `<div class="chips mid"><button class="btn sm" data-line="prev" aria-label="이전 줄">${ic('back', 16)}</button><button class="btn sm pri" data-act="재생">${ic('play', 16)}재생</button><button class="btn sm" data-line="next" aria-label="다음 줄">${ic('chev', 16)}</button><button class="btn sm" data-act="정지">${ic('stop', 16)}</button><button class="btn sm" data-act="이 줄 목소리 다시 만들기">${ic('redo', 16)}</button></div>`
    + `<div class="chips mid">${pill('winCont', '이어 읽기')}${pill('winNarr', '나레이션')}${pill('winFollow', '읽는 줄 따라가기')}</div></div>`
    + `<div class="card lines">${LINES.map(([name, text], at) => `<button class="hit${at === line ? ' cur' : ''}" data-line="${at}">${text}<em>${name}</em></button>`).join('')}</div><p class="hint">만드는 중 2 · 기다리는 중 3</p>${sectionHtml(SHEETS.winVoice.sections[0])}`;
}
function musicTab() {
  return `<div class="now"><div><b>비 오는 밤</b> <span>잔잔 · 밤</span></div>${seek(58, '1:42', '2:55')}`
    + `<div class="chips mid"><button class="btn sm pri" data-act="음악 재생">${ic('play', 16)}재생</button><button class="btn sm" data-open="bgm" data-arg="음악 고르기">곡 고르기</button><button class="btn sm" data-act="이 답장에 맞는 곡 고르기">이 답장에 맞게</button></div>`
    + `<div class="chips mid">${pill('winAuto', '알아서 바꾸기')}</div></div>${sectionHtml(SHEETS.winMusic.sections[0])}`;
}
/* the details of the floating viewer live in the one sheet: nothing changes height when a tab changes */
SHEETS.omni = { name: 'Omni 창', title: () => 'Omni', footHtml: actBar, tabs: [{ name: '그림', html: picTab }, { name: '대사', html: voiceTab }, { name: '음악', html: musicTab }, { name: '인물', html: () => libHtml(SHEETS.winCast.lib) }] };
/* The floating viewer is the picture itself. Its buttons sit on the picture and show on a tap;
   under it one line plays the voice. Everything else is one tap away in the sheet. */
/* The floating viewer is a control deck. Its two rows of buttons sit at the bottom and never move;
   what they open unfolds above them: the picture (which can be folded away too), 대사, 음악, 인물, 설정.
   Someone who does not want the picture still has every action. Only long lists open the sheet. */
const q = row => `<div class="q"><span>${row.n}</span><div class="ctl">${control(row)}</div></div>`;
const vbtn = (attr, icon, label, on) => `<button class="vbtn" ${attr}${on === undefined ? '' : ` aria-pressed="${on}"`}>${ic(icon, 18)}<span>${label}</span></button>`;
const FV_CARDS = {
  voice: () => `${seek(36, '0:04', '0:11')}<div class="chips mid"><button class="btn sm" data-line="prev" aria-label="이전 줄">${ic('back', 16)}</button><button class="btn sm pri" data-act="재생">${ic('play', 16)}재생</button><button class="btn sm" data-line="next" aria-label="다음 줄">${ic('chev', 16)}</button><button class="btn sm" data-act="정지" aria-label="정지">${ic('stop', 16)}</button><button class="btn sm" data-act="이 줄 목소리 다시 만들기" aria-label="이 줄 다시 만들기">${ic('redo', 16)}</button></div>`
    + `<div class="chips mid">${pill('winCont', '이어 읽기')}${pill('winNarr', '나레이션')}${pill('winFollow', '따라가기')}</div>`
    + `<div class="card lines fvlines">${LINES.map(([name, said, tone], at) => `<button class="hit${at === line ? ' cur' : ''}" data-line="${at}">${said}<em>${name}${tone ? ` · ${tone}` : ''}</em></button>`).join('')}</div>`
    + `<p class="hint" style="margin:0">만드는 중 2 · 기다리는 중 3</p>${q(SHEETS.winVoice.sections[0].rows[0])}${q(SHEETS.winVoice.sections[0].rows[2])}`,
  music: () => `<div><b>비 오는 밤</b> <span style="color:var(--mute)">잔잔 · 밤</span></div>${seek(58, '1:42', '2:55')}<div class="chips mid"><button class="btn sm pri" data-act="음악 재생">${ic('play', 16)}재생</button><button class="btn sm" data-open="bgm" data-arg="음악 고르기">곡 고르기</button></div>`
    + `<div class="chips mid"><button class="btn sm" data-act="이 답장에 맞는 곡 고르기">이 답장에 맞게</button>${pill('winAuto', '알아서')}</div>${q(SHEETS.winMusic.sections[0].rows[0])}${q(SHEETS.winMusic.sections[0].rows[2])}`,
  cast: () => `<div class="grid cast">${SHEETS.winCast.lib.items.map(([name, sub, tag]) => `<button class="item" data-open="char" data-arg="${name}"><span class="pic">${tag ? `<i class="tag warn">${tag.replace('!', '')}</i>` : ''}${[...name][0]}</span><b>${name}</b><span>${sub}</span></button>`).join('')}</div><button class="btn sm" data-open="note" data-arg="이 채팅 노트" data-at="1">이 채팅에서 입을 옷</button>`,
  quick: () => `<div class="q"><span>V5 할당량 · ${QUOTA.v5}% 남음</span><div class="seek"><i style="width:${QUOTA.v5}%"></i></div><div class="ctl"><span>Anlas ${QUOTA.anlas} · ${QUOTA.plan}</span><button class="btn sm" data-act="할당량 새로 읽기">새로 읽기</button></div></div>${SHEETS.quick.sections[0].rows.map(q).join('')}<button class="btn sm" data-open="note" data-arg="이 채팅 노트">이 채팅 노트 고치기</button>`,
};
function fvHtml() {
  const mode = V.foldMode || 'i';
  if (!winOpen) return mode === 'b'
    ? `<div class="winbar">${logo(20)}<b style="padding:0 4px">2 / 5</b><button class="btn sm" data-act="이전 그림" aria-label="이전 그림">${ic('back', 16)}</button><button class="btn sm" data-act="다음 그림" aria-label="다음 그림">${ic('chev', 16)}</button><button class="btn sm" data-win="toggle">펼치기</button></div>`
    : mode === 'f' ? `<div class="winfold">${ACTS.map(([icon, label]) => `<button class="btn" data-act="${label}">${ic(icon, 18)}${label}</button>`).join('')}<button class="btn" data-win="toggle">${logo(18)}펼치기</button></div>`
    : `<button class="fab" data-win="toggle" aria-label="Omni 펼치기">${logo(30)}</button>`;
  // What is switched off under 소리 is not in the viewer at all: no 대사 without TTS, no 음악 without BGM.
  const tts = !!V.ttsOn, bgm = !!V.bgmOn;
  if ((fvCard === 'voice' && !tts) || (fvCard === 'music' && !bgm)) fvCard = '';
  const [who, said] = LINES[line], card = FV_CARDS[fvCard]?.() || '';
  const html = `<div class="fv${winFresh ? ' fresh' : ''}${fvShow ? ' show' : ''}${card ? ' has-card' : ''}" id="win" style="transform:translate(${win.x}px,${win.y}px);${win.w ? `width:${win.w}px;` : ''}"><i class="grip" data-grip></i>`
    + (fvPic ? `<div class="fvpic" data-fv="peek">${tools([T.star, T.redo, T.tag, T.zoom])}${steps()}</div>` : '')
    + (card ? `<div class="fvcard${fresh === 'card' ? ' fresh' : ''}">${card}</div>` : '')
    + `<div class="mini" data-drag>${logo(18)}${tts ? `<button class="round sm" data-act="재생" aria-label="재생">${ic('play', 14)}</button><button class="minitext" data-card="voice"><b>${who}</b> ${said}</button>` : `<span class="minitext"><b>Omni</b></span>`}<span class="chip" style="height:22px;padding:0 8px">2 / 4</span><button class="round sm" data-win="toggle" aria-label="접기">${ic('min', 14)}</button></div>`
    + `<div class="vrow">${vbtn('data-pic', 'draw', '그림', fvPic)}${tts ? vbtn('data-card="voice"', 'voices', '대사', fvCard === 'voice') : ''}${bgm ? vbtn('data-card="music"', 'bgm', '음악', fvCard === 'music') : ''}${vbtn('data-card="cast"', 'chars', '인물', fvCard === 'cast')}${vbtn('data-card="quick"', 'more', '설정', fvCard === 'quick')}</div>`
    + `<div class="vrow">${vbtn('data-act="태그 생성"', 'tag', '태그 생성')}${vbtn('data-act="전부 리롤"', 'redo', '전부 리롤')}${vbtn('data-act="중지"', 'stop', '중지')}</div></div>`;
  winFresh = false;
  return html;
}
function overlayHtml() {
  if (overlay === 'reader') {
    const [who, said] = LINES[line];
    return `<div class="reader${fresh === 'over' ? ' fresh' : ''}"><header><b>옴니 뷰어</b><button class="btn sm" data-act="자동 넘김">자동</button><button class="btn sm" data-open="omni" data-arg="Omni" data-at="1">${ic('sound', 16)}소리</button><button class="btn sm" data-open="omni" data-arg="Omni" data-at="3">${ic('chars', 16)}인물</button><button class="x" data-over="" aria-label="닫기">${ic('x', 18)}</button></header>`
      + `<div class="stage"><div class="sprite"></div></div><div class="linebox" data-line="next"><em>${line + 1} / ${LINES.length}</em><b>${who}</b><p>${said}</p></div>`
      + `<footer><button class="btn sm" data-open="readerMore" data-arg="더 보기" aria-label="더 보기">${ic('dots', 16)}</button><button class="btn sm" data-open="omni" data-arg="Omni">그림</button><span class="grow"></span><button class="btn" data-line="prev" aria-label="이전">${ic('back', 18)}</button><button class="btn pri" data-line="next" aria-label="다음">${ic('chev', 18)}</button></footer></div>`;
  }
  if (overlay === 'zoom') return `<div class="reader zoom${fresh === 'over' ? ' fresh' : ''}"><div class="stage" data-swipe style="place-items:center"><div class="big" style="width:min(94%,480px);height:94%;margin:0"><span class="chip plain cnt" style="left:50%;translate:-50% 0;top:10px;bottom:auto">${zoomAt} / 5</span></div></div>`
    + `<p class="hint swipehint">좌우로 밀어 넘기기 · 아래로 밀어 닫기</p>`
    + `<div class="vrow">${vbtn('data-act="즐겨찾기"', 'star', '즐겨찾기')}${vbtn('data-act="이 그림 리롤"', 'redo', '리롤')}${vbtn('data-open="shot" data-arg="샷 태그 수정"', 'tag', '샷 태그')}${vbtn('data-act="원본 받기 · 키우기"', 'bolt', '원본')}${vbtn('data-over=""', 'x', '닫기')}</div></div>`;
  return '';
}
function chatHtml(sample=false) {
  const lines = widths => widths.map(width => `<i class="ln" style="width:${width}%"></i>`).join('');
  return `<div class="chat"><span class="chip prog">그리는 중 2 / 4</span><div class="bubble">${lines([92, 78, 85])}<div class="shot">${tools([T.star, T.redo, T.pin, T.fold, T.tag, T.zoom])}<span class="chip plain cnt">2 / 5</span></div>${lines([70, 40])}<button class="btn sm" data-act="이 줄 읽기" aria-label="이 줄 읽기">${ic('play', 14)}</button>${actBar()}</div>`
    + `<div class="bubble">${lines([60, 88, 30])}<button class="shot wait" data-act="이 칸 그리기">눌러서 그리기</button><div class="acts"><button class="btn sm" data-act="버튼 줄 펼치기" aria-label="버튼 줄 펼치기" style="flex:none">${logo(16)}</button></div></div>`
    + (sample ? `</div>` : `<div class="dock">${fvHtml()}</div>${overlayHtml()}</div>`);
}

const PC_WIDTHS = { normal: ['720px', '460px'], wide: ['960px', '520px'], wider: ['1200px', '580px'], full: ['none', '640px'] };
function applyTheme() {
  const mode = V.theme === 'sys' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : V.theme;
  const root = document.documentElement, [accent, ink, asText] = TINTS[V.tint][mode === 'light' ? 'l' : 'd'];
  if (root.dataset.mode !== mode) root.dataset.mode = mode;
  root.style.setProperty('--accent', accent); root.style.setProperty('--accent-ink', ink); root.style.setProperty('--accent-text', asText);
  // 관리 › 보기 › PC에서 폭: the page and the side sheet, wider together (CSS uses them from 900px up only)
  const [page, side] = PC_WIDTHS[V.pcWidth] || PC_WIDTHS.normal;
  root.style.setProperty('--wrap-w', page); root.style.setProperty('--sheet-w', side);
}
/* A place drawn anew loses the box somebody is typing in, and with the box goes the syllable the keyboard is still
   putting together: 받침 never joined and every key stood alone (ㄴㅏㄹㅔ) in each list's search box. So that box stays
   where it is, with the boxes it sits in, and only what stands beside them is drawn anew. */
function paint(place, html) {
  const on = document.activeElement, keep = on?.dataset?.in && on.tagName !== 'SELECT' && place.contains(on) ? on : null;
  const next = keep && document.createElement('div');
  if (next) next.innerHTML = html;
  const twin = next && [...next.querySelectorAll('[data-in]')].find(el => el.dataset.in === keep.dataset.in && el.tagName === keep.tagName);
  const up = (el, top) => { const line = []; for (let at = el; at && at !== top; at = at.parentNode) line.unshift(at); return line; };
  const was = twin ? up(keep, place) : [], now = twin ? up(twin, next) : [];
  if (!twin || was.length !== now.length || was.some((el, i) => el.tagName !== now[i].tagName)) { place.innerHTML = html; return; }
  was.forEach((old, i) => {
    const home = old.parentNode, made = now[i], from = made.parentNode;
    while (home.firstChild !== old) home.firstChild.remove();
    while (old.nextSibling) old.nextSibling.remove();
    while (from.firstChild !== made) home.insertBefore(from.firstChild, old);
    while (made.nextSibling) home.appendChild(made.nextSibling);
    for (const a of [...old.attributes]) if (!made.hasAttribute(a.name)) old.removeAttribute(a.name);
    for (const a of [...made.attributes]) if (old.getAttribute(a.name) !== a.value) old.setAttribute(a.name, a.value);
  });
}
// The quota, permission check and library counts arrive separately. Keep the actual
// controls (including focus and hover) in place as those small pieces change.
let lastHome = '';
function paintHome(page) {
  const html = homeHtml();
  const home = page.firstElementChild;
  if (!home?.classList.contains('homewrap')) {
    page.innerHTML = html;
  } else if (lastHome !== html) {
    const next = document.createElement('template');
    next.innerHTML = html;
    syncHome(home, next.content.firstElementChild);
  }
  lastHome = html;
}
function syncHome(node, next) {
  if (node.isEqualNode(next)) return;
  if (node.nodeName !== next.nodeName) { node.replaceWith(next); return; }
  if (node.nodeType !== 1) { node.nodeValue = next.nodeValue; return; }
  for (const key of node.getAttributeNames()) if (!next.hasAttribute(key)) node.removeAttribute(key);
  for (const attr of next.attributes) if (node.getAttribute(attr.name) !== attr.value) node.setAttribute(attr.name, attr.value);
  // Quota is optional, and sits immediately before the quick switches.
  if (node.classList.contains('status')) {
    const before = node.querySelector('.quota'), after = next.querySelector('.quota');
    if (before && !after) before.remove();
    if (!before && after) node.querySelector('.quickrow').before(after.cloneNode(true));
  }
  const children = [...next.childNodes];
  children.forEach((child, i) => {
    if (node.childNodes[i]) syncHome(node.childNodes[i], child);
    else node.append(child);
  });
  while (node.childNodes.length > children.length) node.lastChild.remove();
}
function draw() {
  HOOKS.sync?.({ V, R, sheet, stack });
  applyTheme();
  document.body.classList.toggle('show-old', !!V.showOld);
  document.body.classList.toggle('show-say', !!V.showSay);
  const title = view.kind === 'area' ? AREAS[view.id].name : 'Omni Nexus';
  const here = id => `aria-current="${view.id === id ? 'page' : 'false'}"`;
  const rail = $('#rail'), destination = view.id || view.kind;
  if (rail.dataset.place !== destination) {
    rail.dataset.place = destination;
    rail.innerHTML = `<div class="brand">${logo(24)}Omni Nexus</div><button data-go="home" aria-current="${view.kind === 'home' ? 'page' : 'false'}">${ic('home')}홈</button><button data-go="setup" ${here('setup')}>${ic('bolt')}빠른 설정</button>`
    + HOME.map(group => `<small>${group.t}</small>${group.tiles.map(([id]) => `<button data-go="${id}" ${here(id)}>${ic(id)}${AREAS[id].name}</button>`).join('')}`).join('')
    + `<span class="grow"></span>`;
  }
  if (!$('#top').dataset.made) {
    $('#top').dataset.made = '1';
    $('#top').innerHTML = `<button class="round back" data-go="home" aria-label="홈으로">${ic('back')}</button><h1></h1><label class="find">${ic('search', 18)}<input id="q" type="search" placeholder="설정 찾기"><button class="wipe" data-wipe aria-label="찾기 비우기">×</button></label><div class="og-tools"><button class="round" data-sw="showSay" aria-label="설명 전부 보기">?</button><button type="button" data-og-start>튜토리얼</button></div><button class="round" data-act="설정 닫기" aria-label="설정 닫기">${ic('x', 18)}</button>`;
  }
  $('#top .back').style.display = view.kind === 'home' ? 'none' : '';
  const heading = $('#top h1');
  if (heading.dataset.place !== destination) {
    heading.innerHTML = view.kind === 'home' ? logo(22) : title;
    heading.dataset.place = destination;
  }
  $('#top [data-sw="showSay"]').setAttribute('aria-pressed', !!V.showSay);
  if (!query && view.kind === 'home') paintHome($('#page'));
  else paint($('#page'), query ? searchHtml() : areaHtml(view.id));
  fresh = '';
  if (view.id === 'chat') wake();
  spy();
}
function go(id) { openHint = ''; guide?.close(); if (sheet) closeLayer('sheet'); overlay = ''; if (id === 'chat') peek(false); view = id === 'home' ? { kind: 'home' } : { kind: 'area', id }; query = ''; if ($('#q')) $('#q').value = ''; draw(); $('#main').scrollTop = 0; }
/* A field is saved when the reader leaves it, and the save redraws. Leaving it by pressing a button would replace
   that button between the press and its click, and the click would be lost: a redraw waits for the press to end. */
let pressing = false, redrawOwed = false, pressTimer = 0;
const endPress = () => { pressing = false; clearTimeout(pressTimer); if (redrawOwed) setTimeout(() => { if (redrawOwed && !pressing) redraw(); }, 0); };
document.addEventListener('pointerdown', () => { pressing = true; clearTimeout(pressTimer); pressTimer = setTimeout(endPress, 1500); }, true);
window.addEventListener('pointerup', () => { if (pressing) { clearTimeout(pressTimer); pressTimer = setTimeout(endPress, 150); } }, true);
window.addEventListener('pointercancel', endPress, true);
document.addEventListener('click', endPress, true);
function redraw() {
  if (pressing) { redrawOwed = true; return; }
  redrawOwed = false;
  const top = $('#main').scrollTop, at = $('#sheet .body')?.scrollTop, on = document.activeElement;
  const typing = on?.dataset?.in && on.tagName !== 'SELECT' ? { id: on.dataset.in, value: on.value, from: on.selectionStart, to: on.selectionEnd, inSheet: !!on.closest('#sheet') } : null;
  draw(); if (sheet) { drawSheet(); const body = $('#sheet .body'); if (body) body.scrollTop = at; } fitBoxes(); $('#main').scrollTop = top; spy();
  if (typing) {
    const again = $(`${typing.inSheet ? '#sheet' : '#page'} [data-in="${CSS.escape(typing.id)}"]:not(select)`);
    // The same box (paint kept it) is left alone: writing its own words back into it would end the syllable all the same.
    if (again) { if (!again.dataset.editStep) V[typing.id] = typing.value; if (again !== on) { again.value = typing.value; again.focus(); try { again.setSelectionRange(typing.from, typing.to); } catch { /* a slider has no caret */ } } }
  }
}
/* a tap on the floating picture shows its buttons for a few seconds */
function peek(draws = true) { fvShow = true; if (draws) $('#win')?.classList.add('show'); clearTimeout(peekTimer); peekTimer = setTimeout(() => { fvShow = false; $('#win')?.classList.remove('show'); }, 4500); }
function jumpTo(key) {
  const main = $('#main'), target = document.getElementById(key); if (!target) return;
  main.scrollTop += target.getBoundingClientRect().top - main.getBoundingClientRect().top - ($('#top').offsetHeight + ($('#jump')?.offsetHeight || 0) + 4);
  spy();
  // Its border shows and fades (again from the start when pressed again); a still screen keeps it lit a moment instead.
  document.querySelectorAll('section.ping').forEach(sec => sec.classList.remove('ping'));
  void target.offsetWidth;
  target.classList.add('ping');
  clearTimeout(jumpTo.t);
  jumpTo.t = setTimeout(() => target.classList.remove('ping'), 1900);
}
function spy() {
  const bar = $('#jump'); if (!bar) return;
  const line = $('#top').offsetHeight + bar.offsetHeight + 24, main = $('#main');
  let now = bar.firstElementChild;
  for (const chip of bar.children) if (document.getElementById(chip.dataset.jump)?.getBoundingClientRect().top - main.getBoundingClientRect().top <= line) now = chip;
  if (main.scrollTop + main.clientHeight >= main.scrollHeight - 2) now = bar.lastElementChild;
  for (const chip of bar.children) chip.setAttribute('aria-pressed', chip === now);
  bar.scrollLeft = now.offsetLeft - (bar.clientWidth - now.offsetWidth) / 2;
}
function wake() { $('#win')?.classList.remove('idle'); clearTimeout(idleTimer); idleTimer = setTimeout(() => $('#win')?.classList.add('idle'), 7000); }

/* sheet */
function openSheet(key, arg, tab, from = '') {
  guide?.close();
  if (sheet?.key === 'charWorks' && workPanel?.busy()) return;
  if (!SHEETS[key]) { if (HOOKS.nav?.(arg, from) === true) return; return toast(HOOKS.real ? '아직 연결되지 않았어요' : '껍데기라 여기까지예요'); }
  // A sheet opens on its `start` tab unless told which (a character on 외형, what is edited most).
  tab = tab ?? SHEETS[key].start ?? 0;
  tilePop = '';
  if (sheet?.key === key) { sheet.tab = tab; drawSheet(); return; }
  sheet = { key, arg, tab, from }; stack.push(sheet); drawSheet(); $('#sheet').classList.add('on'); $('#shade').classList.add('on');
}
let linkPreview = null;
function hideSource() {
  if (!linkPreview) return;
  linkPreview.anchor.setAttribute('aria-expanded', 'false');
  linkPreview.pop.remove();
  linkPreview = null;
}
function showSource(anchor, pinned) {
  const id = anchor.dataset.source, row = R[id], info = HOOKS.costumeSource?.(row.key, V[id]);
  if (linkPreview?.anchor === anchor && linkPreview.pinned) { if (pinned) hideSource(); return; }
  hideSource();
  if (!info) return;
  const pop = document.createElement('div'), panel = $('#sheet');
  pop.className = 'link-preview';
  pop.innerHTML = `<b>${esc(row.n)} · ${esc(info.names)}</b><p>${esc(info.warning || info.text || '비어 있어요')}</p><div class="acts"><button class="btn sm" data-source-close>닫기</button>${info.warning || !info.text ? '' : '<button class="btn sm pri" data-source-copy>이 칸에 복사해 편집</button>'}</div>`;
  panel.appendChild(pop);
  const bounds = panel.getBoundingClientRect(), rect = anchor.getBoundingClientRect();
  pop.style.left = Math.max(10, Math.min(rect.left - bounds.left, bounds.width - pop.offsetWidth - 10)) + 'px';
  pop.style.top = Math.max(6, (rect.bottom + pop.offsetHeight < bounds.bottom ? rect.bottom - 1 : rect.top - pop.offsetHeight + 1) - bounds.top) + 'px';
  anchor.setAttribute('aria-expanded', 'true');
  linkPreview = { pop, anchor, id, pinned, info };
}
document.addEventListener('pointerover', e => {
  if (e.pointerType !== 'mouse' || linkPreview?.pinned) return;
  const anchor = e.target.closest?.('[data-source]');
  if (anchor) showSource(anchor, false);
  else if (!e.target.closest?.('.link-preview')) hideSource();
});
document.addEventListener('scroll', e => { if (linkPreview && !linkPreview.pop.contains(e.target)) hideSource(); }, true);
let workPanel = null;
function drawSheet() {
  hideSource();
  // This form captures a point in time. Background redraws must keep its snapshot and draft together.
  if ((sheet.key === 'errorReport' || sheet.key === 'frameTags') && sheet.form?.isConnected) return;
  // Preserve active search, selections and Korean composition across background refreshes.
  if (sheet.key === 'charWorks' && workPanel?.mounted()) return;
  if (workPanel?.mounted()) workPanel.suspend();
  HOOKS.sync?.({ V, R, sheet, stack });
  const def = SHEETS[sheet.key];
  $('#sheet').classList.toggle('small', !!def.small);
  paint($('#sheet'), sheetHtml(sheet));
  if (sheet.key === 'errorReport') {
    sheet.form = $('#sheet [data-error-report]');
    HOOKS.mountReport?.($('#sheet'));
  }
  if (sheet.key === 'frameTags') {
    sheet.form = $('#sheet [data-frame-editor]');
    HOOKS.mountFrameEditor?.(sheet.form);
  }
  if (sheet.key === 'assets') HOOKS.mountAssets?.($('#sheet'));
  if (sheet.key === 'charWorks') {
    if (workPanel) workPanel.resume();
    else workPanel = HOOKS.mountCharacterWorks?.($('#sheet'));
  }
  fitBoxes();
  // A talk (모델에게 맡기기) follows its newest line: when one is added the sheet is at its end.
  if (def.chat) { const body = $('#sheet .body'), count = body.querySelectorAll('.talk > *').length; if (count !== chatSeen) { chatSeen = count; body.scrollTop = body.scrollHeight; } }
}
let chatSeen = 0;
function closeLayer(which) {
  guide?.close();
  if (sheet?.key === 'errorReport') sheet.form?.remove();
  if (workPanel?.busy()) return;
  if (workPanel && (which !== 'back' || sheet?.key === 'charWorks')) { workPanel.dispose(); workPanel = null; }
  hideSource();
  tilePop = '';
  if (which === 'back' && stack.length > 1) { stack.pop(); sheet = stack[stack.length - 1]; drawSheet(); return; }
  stack.length = 0; sheet = null; $('#sheet').classList.remove('on'); $('#shade').classList.remove('on');
  // A sheet shown on its own (이 채팅 노트 over the chat) closes its window with it.
  HOOKS.closed?.();
}

/* the moving picture of an explanation */
function demoHtml(d) {
  // tiles: [name, rank, model, colour, 'a' | 'b' (lit while off | on; a still example is never on)]
  const tiles = d.tiles ? `<div class="ptiles">${d.tiles.map(([name, rank, fam, c, when]) => `<div class="ptile ${when}"><span style="--c:${c}"><i class="rank">${rank}</i><i class="fam">${fam}</i></span><b>${name}</b></div>`).join('')}</div>` : '';
  if (d.still) return `<div class="state">${esc(d.label)}</div><div class="tags">${d.tags.map(tag => { const hl = tag[0] === '*', text = hl ? tag.slice(1) : tag; return `<span class="t${hl ? ' hl' : ''}${text.length > 32 ? ' long' : ''}">${esc(text)}</span>`; }).join('')}</div><div class="cap">${esc(d.cap)}</div>` + tiles;
  const state = `<div class="state"><span class="sw" aria-checked="false"></span><span class="cap" style="margin:0"><span class="a">${d.offLabel || '끄면'}</span><span class="b">${d.onLabel || '켜면'}</span></span></div>`;
  const tags = list => `<div class="tags">${list.map(tag => { const mark = tag[0]; const cls = mark === '+' ? ' on-only' : mark === '-' ? ' off-only' : ''; const text = cls ? tag.slice(1) : tag; return `<span class="t${cls}${text.length > 32 ? ' long' : ''}">${esc(text)}</span>`; }).join('')}</div>`;
  if (d.kind === 'frame') return state + `<svg width="120" height="130" viewBox="0 0 120 130"><g fill="var(--fig)"><circle cx="60" cy="24" r="14"/><path d="M38 44h44l6 40H32z"/><path d="M40 84h16l-2 42H42z M64 84h16l-2 42H66z"/></g><rect x="${d.box[0]}" y="${d.box[1]}" width="${d.box[2]}" height="${d.box[3]}" rx="6" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-dasharray="5 4"/></svg>` + tags(d.tags);
  // Both ways put the pictures between the lines; what differs is when. --a is when a piece shows with the main model
  // (in reading order, pictures as their tags come), --b with the side model (all the text first, then the pictures).
  if (d.kind === 'chat') {
    const flow = [['ln', 90, 0, 0], ['ln', 70, .14, .08], ['pic', 0, .28, .6], ['ln', 85, .42, .16], ['ln', 60, .56, .24], ['pic', 0, .7, .7], ['ln', 40, .84, .32]];
    return state + `<div class="msg flow">${flow.map(([k, w, a, b]) => `<i class="${k}" style="${w ? `width:${w}%;` : ''}--a:${a}s;--b:${b}s"></i>`).join('')}</div>`;
  }
  return state + (d.tags ? tags(d.tags) : '') + `<div class="cap"><span class="a">${d.off || ''}</span><span class="b">${d.on || ''}</span></div>` + tiles;
}
/* `stay`: a step of something long (a file being read in). It is kept on show until the next toast takes its place. */
function toast(text, stay) { const el = $('#toast'); el.textContent = text; el.classList.add('on'); clearTimeout(toast.t); if (!stay) toast.t = setTimeout(() => el.classList.remove('on'), 1400); }

function setStepValue(row, at, value) {
  const range = row.k === 'range';
  const next = Math.min(row.max ?? (range ? 99 : 99999), Math.max(row.min ?? (range ? 1 : 0), Math.round(value * 100) / 100));
  if (range) {
    const pair = [...V[row.id]];
    pair[at] = next;
    if (pair[0] > pair[1]) pair[1 - at] = next;
    V[row.id] = pair;
  } else V[row.id] = next;
  HOOKS.changed?.(row.id, V[row.id]);
}
document.addEventListener('click', event => {
  if (skipClick) { skipClick = false; return; }
  // A search box's ×: empty, as if every letter had been taken back (the list or the search follows its input).
  { const wipe = event.target.closest('[data-wipe]'); if (wipe) { event.preventDefault(); const box = wipe.closest('.find')?.querySelector('input'); if (box) { box.value = ''; box.dispatchEvent(new Event('input', { bubbles: true })); } return; } }
  const hit = sel => event.target.closest(sel);
  let el;
  if (guide && V.showSay && hit('[data-og-start]')) { guide.start(guideTab()); return; }
  if (hit('[data-sw="showSay"],[data-act="설정 닫기"]')) { openHint = ''; guide?.close(); }
  if (!V.showSay && (el = hit('[data-hint]')) && !hit('button,select,textarea,input,a')) {
    openHint = openHint === el.dataset.hint ? '' : el.dataset.hint;
    for (const label of document.querySelectorAll('[data-hint][aria-expanded="true"]')) label.setAttribute('aria-expanded','false');
    el.setAttribute('aria-expanded', String(!!openHint));
    return;
  }
  if (guide && V.showSay && (el = hit('[data-say]')) && !hit('button,select,textarea,input,a')) {
    const row = R[el.dataset.say];
    if (row) {
      event.preventDefault();
      const active = modeRow(row);
      const adjustable = ['sw','num','pct','range','togs','seg','sel','tint','text','area'].includes(active.k) && !active.secret;
      const value = !adjustable ? undefined : HOOKS.real ? HOOKS.defaultValue?.(active) : active.v ?? (active.k==='sw'?false:undefined);
      const reset = value === undefined ? null : {value, apply: async () => {
        if (HOOKS.real) {
          if (!await HOOKS.resetValue(active)) return false;
        } else {
          V[active.id] = value;
          HOOKS.changed?.(active.id, value);
        }
        FREE.delete(active.id);
        redraw();
        toast('기본값으로 되돌렸어요');
        return true;
      }};
      const help = active.detail || sayOf(active) || active.unders?.[String(V[active.id])] || active.under;
      guide.open(active, guideTab(), help, adjustable ? V[active.id] : '', INFO[active.info], el, reset);
      return;
    }
  }
  if ((el = hit('[data-source]'))) { event.preventDefault(); showSource(el, true); return; }
  if (linkPreview) {
    const { id, info } = linkPreview;
    if (hit('[data-source-copy]')) {
      hideSource();
      V[id] = info.text;
      FREE.delete(id);
      HOOKS.changed?.(id, info.text);
      redraw();
      $('#sheet textarea[data-in="' + CSS.escape(id) + '"]')?.focus();
      return;
    }
    if (hit('[data-source-close]')) { hideSource(); return; }
    if (hit('.link-preview')) return;
    hideSource();
  }
  // The costume card: 크게 보기 (or the bare picture, or a 옷장 tile's ⤢) shows a picture large and picks nothing.
  if ((el = hit('[data-zoom]'))) { event.stopPropagation(); if (HOOKS.act?.(el.dataset.zoom, el, sheet) !== true) toast('⤢ 껍데기라 그림이 없어요'); return; }
  // 「+ 새 코스튬」 in the 옷장 closes it too: the new costume is on the card.
  if (hit('.tilepop [data-act]')) tilePop = '';
  if ((el = hit('[data-sw]'))) { event.stopPropagation(); V[el.dataset.sw] = !V[el.dataset.sw]; fresh = el.dataset.sw; HOOKS.changed?.(el.dataset.sw, V[el.dataset.sw]); redraw(); return; }
  if ((el = hit('[data-tog]'))) {
    const id = el.dataset.tog, now = String(V[id] || ''), val = el.dataset.val;
    const next = now.includes(val) ? now.replace(val, '') : now + val;
    // A row may be turned all off (닮게 할 것: none is 안 씀); the others keep one on.
    if (!next && !R[id]?.none) { toast('하나는 켜 두어야 해요'); return; }
    V[id] = next; fresh = id; HOOKS.changed?.(id, next); redraw(); return;
  }
  // A switch beside 빠른 설정: the plugin turns it over and the home is drawn again.
  if ((el = hit('[data-qtog]'))) {
    const id = el.dataset.qtog;
    if (HOOKS.quickToggle) { void Promise.resolve(HOOKS.quickToggle(id)).then(() => redraw(), () => redraw()); return; }
    const row = QUICK_TOGGLES.find(one => one[0] === id); if (row) row[2] = !row[2]; redraw(); return;
  }
  // A tile row's button opens its tiles over the sheet (or closes them); a tile chosen there closes them too.
  if ((el = hit('[data-tilepop]'))) { tilePop = tilePop === el.dataset.tilepop ? '' : el.dataset.tilepop; redraw(); return; }
  if ((el = hit('[data-addto]'))) {
    // What is typed so far is kept (the box may not have been let go of yet); the words go after it, once.
    const id = el.dataset.addto, box = document.querySelector(`[data-in="${id}"]`), now = String(box?.value ?? V[id] ?? '').trim(), text = el.dataset.text;
    if (now.split(/\s*,\s*/).includes(text)) return;
    V[id] = now ? `${now.replace(/[,\s]+$/, '')}, ${text}` : text; HOOKS.changed?.(id, V[id]); redraw(); return;
  }
  if ((el = hit('[data-set]'))) { if (el.closest('.tilepop')) tilePop = ''; V[el.dataset.set] = el.dataset.val; fresh = el.dataset.set; HOOKS.changed?.(el.dataset.set, V[el.dataset.set]); redraw(); return; }
  if ((el = hit('[data-step]'))) {
    const row = R[el.dataset.step], by = Number(el.dataset.by) * (row.step || 1);
    setStepValue(row, el.dataset.at, Number(row.k === 'range' ? V[row.id][el.dataset.at] : V[row.id]) + by);
    redraw(); return;
  }
  if ((el = hit('[data-adv]'))) { OPEN.has(el.dataset.adv) ? OPEN.delete(el.dataset.adv) : OPEN.add(el.dataset.adv); fresh = el.dataset.adv; redraw(); return; }
  if ((el = hit('[data-tab]'))) { sheet.tab = Number(el.dataset.tab); tilePop = ''; drawSheet(); return; }
  if ((el = hit('[data-pic]'))) { fvPic = !fvPic; if (fvPic) peek(false); fresh = 'card'; redraw(); return; }
  if ((el = hit('[data-done]'))) { const what = sheet?.arg; closeLayer('back'); if (HOOKS.done?.(what) === true) return; return toast(HOOKS.real ? `${what} · 아직 연결되지 않았어요` : `${el.dataset.done} · 껍데기라 동작은 없어요`); }
  if ((el = hit('[data-card]'))) {
    const card = el.dataset.card; fvCard = winOpen && fvCard === card ? '' : card;
    if (!winOpen) { winOpen = true; winFresh = true; }
    if (sheet) closeLayer('sheet'); overlay = ''; fresh = 'card'; redraw(); return;
  }
  if ((el = hit('[data-win]'))) { winOpen = !winOpen; winFresh = winOpen; if (winOpen) peek(false); redraw(); return; }
  if ((el = hit('[data-line]'))) { const what = el.dataset.line; line = what === 'next' ? (line + 1) % LINES.length : what === 'prev' ? (line + LINES.length - 1) % LINES.length : Number(what); redraw(); return; }
  if ((el = hit('[data-over]'))) { overlay = el.dataset.over; if (sheet) closeLayer('sheet'); fresh = 'over'; redraw(); return; }
  if ((el = hit('[data-close]'))) return closeLayer(el.dataset.close);
  if ((el = hit('[data-jump]'))) return jumpTo(el.dataset.jump);
  if ((el = hit('[data-insheet]'))) {
    const { insheet, at, row, sec, advd } = el.dataset; if (advd === '1') OPEN.add(sec); openSheet(insheet, SHEETS[insheet].name, Number(at));
    const found = $(`#sheet [data-id="${CSS.escape(row)}"]`); found?.scrollIntoView({ block: 'center' }); found?.classList.add('flash'); return;
  }
  if ((el = hit('[data-found]'))) {
    const { found, area, sec, advd } = el.dataset; if (advd === '1') OPEN.add(sec); go(area);
    const row = $(`[data-id="${CSS.escape(found)}"]`); row?.scrollIntoView({ block: 'center' }); row?.classList.add('flash'); return;
  }
  if ((el = hit('[data-multi]'))) { const key = el.dataset.multi; MULTI[key] = MULTI[key] ? null : new Set(); delete SEL[key]; delete LAST[key]; redraw(); return; }
  // 선택 모드 › 전체: everything on show ticked, or all of it unticked when it already is.
  if ((el = hit('[data-all]'))) { const key = el.dataset.all, ids = key === '갤러리' && HOOKS.gallerySelection ? HOOKS.gallerySelection() : canPick(key), set = MULTI[key]; if (!set) return; if (ids.length && ids.every(id => set.has(id))) ids.forEach(id => set.delete(id)); else ids.forEach(id => set.add(id)); redraw(); return; }
  if ((el = hit('[data-scope]'))) {
    const key = el.dataset.scope;
    // A tab of several views pressed while it is the one on: its views come down (again: back up). Anything else is a view chosen.
    if (el.dataset.group !== undefined && el.getAttribute('aria-pressed') === 'true') TABOPEN[key] = !TABOPEN[key];
    else { SCOPE[key] = Number(el.dataset.val); TABOPEN[key] = false; }
    redraw(); return;
  }
  if ((el = hit('[data-play]'))) { if (HOOKS.act?.(`${el.dataset.play} · 듣기`, el, sheet) !== true) toast('▶ 껍데기라 소리는 없어요'); return; }
  if ((el = hit('[data-pick]'))) {
    const key = el.dataset.pick, name = el.dataset.arg;
    // 선택 모드: a folder that can be ticked is ticked, not entered (‹ 전체 still leads out of one).
    const box = !!MULTI[key] && !!el.dataset.can && /^folder:./.test(name);
    if (!box && HOOKS.pick?.(key, name) === true) { redraw(); return; }
    if (MULTI[key]) {
      // Shift + a tap: everything from the one ticked last to this one, in the order shown.
      const ids = canPick(key), from = ids.indexOf(LAST[key]), to = ids.indexOf(name);
      if (key === '갤러리' && HOOKS.gallerySelection) {
        const range = event.shiftKey && from >= 0 && to >= 0;
        const group = range ? ids.slice(Math.min(from, to), Math.max(from, to) + 1).flatMap(id => HOOKS.gallerySelection(id)) : HOOKS.gallerySelection(name);
        const remove = !range && group.every(id => MULTI[key].has(id));
        for (const id of group) remove ? MULTI[key].delete(id) : MULTI[key].add(id);
        LAST[key] = name; redraw(); return;
      }
      if (event.shiftKey && from >= 0 && to >= 0) { for (const id of ids.slice(Math.min(from, to), Math.max(from, to) + 1)) MULTI[key].add(id); redraw(); return; }
      MULTI[key].has(name) ? MULTI[key].delete(name) : MULTI[key].add(name); LAST[key] = name; redraw(); return;
    }
    if (SEL[key] === name) return openSheet(el.dataset.open, name);
    SEL[key] = name; redraw(); return;
  }
  if ((el = hit('[data-act]'))) {
    if (HOOKS.act?.(el.dataset.act, el, sheet, event) === true) return;
    return el.classList.contains('bad') ? openSheet('ask', el.dataset.act) : toast(HOOKS.real ? `${el.dataset.act} · 아직 연결되지 않았어요` : `${el.dataset.act} · 껍데기라 동작은 없어요`);
  }
  // data-from: a shortcut that opens a sheet as its own row would (만화 · 내 시점's 노트 → that note's row in 작가의 노트).
  if ((el = hit('[data-open]'))) return openSheet(el.dataset.open, el.dataset.arg, el.dataset.at ? Number(el.dataset.at) : undefined, el.dataset.from || el.closest('[data-id]')?.dataset.id || '');
  // A settings chip goes to its place and on to its section there.
  if ((el = hit('[data-go]'))) { const then = el.dataset.then; go(el.dataset.go); if (then) { jumpTo(then); setTimeout(() => { if (view.id === el.dataset.go && $('#main').scrollTop < 8) jumpTo(then); }, 160); } return; }
  if ((el = hit('[data-fv]'))) return peek();
});
document.addEventListener('input', event => {
  const el = event.target;
  if (el.id === 'q') {
    query = el.value.trim();
    if (!query && view.kind === 'home') paintHome($('#page'));
    else $('#page').innerHTML = query ? searchHtml() : areaHtml(view.id);
    if (query) $('#main').scrollTo({top:0,behavior:'instant'});
    return;
  }
  if (el.dataset.editStep) {
    const decimal = el.inputMode === 'decimal';
    const raw = decimal ? el.value.replace(',', '.') : el.value.replace(/\D/g, '');
    if (el.value !== raw) el.value = raw;
    return;
  }
  const id = el.dataset.in; if (!id) return;
  // 직접 입력 picked: nothing is saved yet, a box opens under the choice for the tags (saved when it is left).
  if (el.tagName === 'SELECT' && R[id]?.free) {
    if (el.value === FREE_PICK) { FREE.add(id); redraw(); document.querySelector(`textarea.free[data-in="${CSS.escape(id)}"]`)?.focus(); return; }
    FREE.delete(id);
  }
  V[id] = el.value;
  if (el.dataset.tags) fitBox(el);
  if (id.startsWith('find:')) { redraw(); return; }
  if (el.type === 'range') el.nextElementSibling.textContent = el.value + (R[id].unit ?? '%');
  if (el.tagName === 'SELECT') { HOOKS.changed?.(id, el.value); if (R[id]?.kids || HOOKS.real) { fresh = id; redraw(); } }
});
/* A picture from the clipboard or from the files: pasted into a box that takes one (a list's search, the costume card;
   on a phone a paste needs a box to land in), or dropped on a list or the card. The plugin says what it does with it. */
const imageIn = list => [...(list || [])].map(item => (item.kind === 'file' ? item.getAsFile() : item)).filter(file => file && /^image\//.test(file.type));
document.addEventListener('paste', event => {
  const [file] = imageIn(event.clipboardData?.items), el = event.target;
  if (!file || !el?.closest) return;
  const spot = el.closest('[data-paste]')?.dataset.paste || (String(el.dataset?.in || '').startsWith('find:') ? `lib:${el.dataset.in.slice(5)}` : '');
  if (spot && HOOKS.image?.(spot, [file]) === true) event.preventDefault();
});
const dropSpot = event => (event.dataTransfer?.types || []).includes?.('Files') ? event.target?.closest?.('[data-drop]') : null;
document.addEventListener('dragover', event => { const spot = dropSpot(event); if (!spot || !HOOKS.image) return; event.preventDefault(); spot.classList.add('dropping'); });
document.addEventListener('dragleave', event => { const spot = event.target?.closest?.('[data-drop]'); if (spot && !spot.contains(event.relatedTarget)) spot.classList.remove('dropping'); });
document.addEventListener('drop', event => {
  const spot = dropSpot(event);
  if (!spot) return;
  event.preventDefault(); spot.classList.remove('dropping');
  const files = imageIn(event.dataTransfer.files);
  if (!files.length) { toast('그림 파일만 놓을 수 있어요'); return; }
  if (HOOKS.image?.(spot.dataset.drop, files) !== true) toast('여기에는 그림을 놓을 수 없어요');
});
// text and sliders are saved when the reader lets go, not on every keystroke
document.addEventListener('focusin', event => { if (event.target.dataset?.editStep) event.target.select(); });
document.addEventListener('change', event => {
  const el = event.target, id = el.dataset?.in;
  if (el.dataset?.editStep) {
    const row = R[el.dataset.editStep], at = el.dataset.at, value = Number(el.value);
    const valid = row.step < 1 ? /^(?:\d+\.?\d*|\.\d+)$/.test(el.value) : /^\d+$/.test(el.value);
    if (valid && Number.isFinite(value)) setStepValue(row, at, row.step < 1 ? Math.round(value * 10) / 10 : value);
    // Keep the next +/- button mounted when leaving the number by pressing it.
    for (const input of el.closest('.ctl').querySelectorAll('[data-edit-step]')) {
      input.value = row.k === 'range' ? V[row.id][input.dataset.at] : V[row.id];
    }
    return;
  }
  if (id && el.tagName !== 'SELECT') HOOKS.changed?.(id, el.value);
});
document.addEventListener('keydown', event => {
  if (event.target?.dataset?.editStep && ['Enter','Escape'].includes(event.key)) {
    event.preventDefault(); event.stopPropagation();
    if (event.key === 'Escape') {
      const el = event.target, row = R[el.dataset.editStep];
      el.value = row.k === 'range' ? V[row.id][el.dataset.at] : V[row.id];
    }
    event.target.blur(); return;
  }
  if ((event.target?.dataset?.say || event.target?.dataset?.hint) && ['Enter',' '].includes(event.key)) {
    event.preventDefault(); event.target.click(); return;
  }
  // A tag box is one line of tags that wraps: Enter saves it (as leaving it does) instead of breaking the line.
  if (event.key === 'Enter' && event.target?.dataset?.tags && !event.isComposing) { event.preventDefault(); event.target.blur(); return; }
  // 모델에게 맡기기's box: Enter sends and Shift+Enter breaks the line; a Hangul syllable still being put together is not cut off.
  if (event.key === 'Enter' && event.target?.dataset?.in === 'agentText') {
    if (event.shiftKey || event.isComposing || event.keyCode === 229) return;
    event.preventDefault(); V.agentText = event.target.value; HOOKS.changed?.('agentText', V.agentText);
    if (HOOKS.act?.(V.agentBusy === '1' ? '' : '모델에게 보내기', event.target, sheet) !== true && V.agentBusy !== '1') toast('보내기 · 껍데기라 동작은 없어요');
    return;
  }
  const id = event.target?.dataset?.in, act = id && R[id]?.act;
  if (event.key !== 'Enter' || !act) return;
  event.preventDefault(); V[id] = event.target.value; HOOKS.changed?.(id, V[id]);
  if (HOOKS.act?.(act[1], event.target, sheet) !== true) toast(`${act[1]} · 껍데기라 동작은 없어요`);
});
document.addEventListener('keydown', event => { if (event.key !== 'Escape') return; if (guide?.close()) return; if (linkPreview) { hideSource(); return; } if (sheet) closeLayer('sheet'); else if (overlay) { overlay = ''; redraw(); } });

/* the window can be moved by its header and sized by its corner, like the floating viewer it replaces */
document.addEventListener('pointerdown', event => {
  if (view.id === 'chat') wake();
  const grip = event.target.closest('[data-grip]'), bar = event.target.closest('[data-drag]');
  if (!grip && (!bar || event.target.closest('button'))) return;
  const box = $('#win').getBoundingClientRect();
  dragging = { grip: !!grip, sx: event.clientX, sy: event.clientY, x: win.x, y: win.y, w: box.width, moved: false };
});
document.addEventListener('pointermove', event => {
  if (!dragging) return;
  const dx = event.clientX - dragging.sx, dy = event.clientY - dragging.sy, el = $('#win');
  if (Math.abs(dx) + Math.abs(dy) > 6) dragging.moved = true;
  if (!dragging.moved) return;
  if (dragging.grip) { win.w = Math.min(420, Math.max(140, dragging.w - dx)); el.style.width = `${win.w}px`; }
  else { win.x = dragging.x + dx; win.y = dragging.y + dy; el.style.transform = `translate(${win.x}px,${win.y}px)`; }
});
document.addEventListener('pointerup', () => { if (dragging?.moved) skipClick = true; dragging = null; });
document.addEventListener('pointerdown', event => { if (event.target.closest('[data-swipe]')) swipe = { x: event.clientX, y: event.clientY }; });
document.addEventListener('pointerup', event => {
  if (!swipe) return;
  const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y; swipe = null;
  if (dy > 80 && dy > Math.abs(dx)) { overlay = ''; skipClick = true; redraw(); return; }
  if (Math.abs(dx) > 50) { zoomAt = Math.min(5, Math.max(1, zoomAt + (dx < 0 ? 1 : -1))); skipClick = true; redraw(); }
});
$('#main').addEventListener('scroll', spy, { passive: true });
/* a long list (the gallery) draws more as it is scrolled near its end: its 「더」 tile is taken, no press needed */
let moreAt = 0;
const autoMore = () => {
  const main = $('#main'); if (!main || main.scrollTop + main.clientHeight < main.scrollHeight - 600 || Date.now() - moreAt < 400) return;
  const more = main.querySelector('.item[data-arg^="more:"]'); if (!more) return;
  moreAt = Date.now(); more.click();
};
$('#main').addEventListener('scroll', autoMore, { passive: true });
/* A tile of a list that can be ordered is held (a finger for a moment, a mouse at once) and dragged: set down on a
   folder it goes in it, on another tile it takes that tile's place. Where each tile is, is read when the drag starts. */
let held = null;
const tilesOf = grid => [...grid.querySelectorAll('.item[data-pick]')].map(el => ({ el, box: el.getBoundingClientRect() }));
/* The tabs a tile of this list may be set down on (캐릭터: 전역 캐릭터 from a chat's, 이 채팅 from the shared ones): the
   plugin says which (HOOKS.tabTakes); in the mock, every tab but the one on show of a list with tabdrop. */
const tabsOf = grid => [...(grid.closest('#sheet') || $('#main')).querySelectorAll('.seg > [data-scope]')]
  .filter(el => el.dataset.scope === grid.dataset.lib && el.getAttribute('aria-pressed') !== 'true' && (HOOKS.real ? HOOKS.tabTakes?.(grid.dataset.lib, Number(el.dataset.val)) === true : !!grid.dataset.tabdrop))
  .map(el => ({ el, box: el.getBoundingClientRect() }));
function lift() {
  const box = held.tile.getBoundingClientRect(), ghost = held.tile.cloneNode(true);
  ghost.classList.add('ghost'); ghost.style.width = box.width + 'px'; ghost.style.left = box.left + 'px'; ghost.style.top = box.top + 'px';
  // 선택 모드: a ticked tile dragged takes everything ticked with it (held.ids); one not ticked goes alone.
  const ticked = MULTI[held.grid.dataset.lib];
  held.ids = ticked && ticked.size > 1 && ticked.has(held.tile.dataset.arg) ? [...ticked] : null;
  held.along = held.ids ? [...held.grid.querySelectorAll('.item[data-pick]')].filter(el => el !== held.tile && ticked.has(el.dataset.arg)) : [];
  if (held.ids) ghost.dataset.count = held.ids.length;
  for (const el of held.along) el.classList.add('lifted');
  held.tile.classList.add('lifted'); document.body.appendChild(ghost);
  held.on = true; held.ghost = ghost; held.dx = held.x - box.left; held.dy = held.y - box.top; held.tiles = tilesOf(held.grid); held.tabs = tabsOf(held.grid); held.top = $('#main').scrollTop;
  for (const one of held.tabs) one.el.classList.add('takes');
  try { navigator.vibrate?.(15); } catch { /* no vibration here */ }
}
function drop(cancel) {
  clearTimeout(held.timer);
  if (held.on) {
    held.ghost.remove(); held.tile.classList.remove('lifted'); for (const el of held.along) el.classList.remove('lifted');
    const to = held.tiles.find(one => one.el.classList.contains('dropto')), tab = held.tabs.find(one => one.el.classList.contains('dropto'));
    to?.el.classList.remove('dropto');
    for (const one of held.tabs) one.el.classList.remove('dropto', 'takes');
    skipClick = true;
    if (!cancel && tab) { if (HOOKS.dropTab?.(held.grid.dataset.lib, held.tile.dataset.arg, Number(tab.el.dataset.val), held.ids) !== true) toast('껍데기라 옮기지는 않아요'); }
    else if (!cancel && to && to.el !== held.tile && !held.along.includes(to.el) && HOOKS.drop?.(held.grid.dataset.lib, held.tile.dataset.arg, to.el.dataset.arg, held.ids) !== true) toast('껍데기라 옮기지는 않아요');
  }
  held = null;
}
document.addEventListener('pointerdown', event => {
  const tile = event.target.closest('.grid.drag .item[data-pick]');
  if (!tile || event.button > 0 || event.target.closest('[data-play]')) return;
  held = { tile, grid: tile.closest('.grid'), x: event.clientX, y: event.clientY, mouse: event.pointerType === 'mouse', on: false };
  if (!held.mouse) held.timer = setTimeout(() => { if (held && !held.on) lift(); }, 380);
});
document.addEventListener('pointermove', event => {
  if (!held) return;
  const far = Math.abs(event.clientX - held.x) + Math.abs(event.clientY - held.y);
  if (!held.on) { if (held.mouse && far > 8) lift(); else if (!held.mouse && far > 10) { drop(true); return; } if (!held?.on) return; }
  held.ghost.style.left = (event.clientX - held.dx) + 'px'; held.ghost.style.top = (event.clientY - held.dy) + 'px';
  const main = $('#main'), edge = main.getBoundingClientRect();
  if (!held.grid.closest('#sheet')) { if (event.clientY < edge.top + 70) main.scrollTop -= 14; else if (event.clientY > edge.bottom - 50) main.scrollTop += 14; }
  const moved = main.scrollTop - held.top, x = event.clientX, y = event.clientY + (held.grid.closest('#sheet') ? 0 : moved);
  for (const one of held.tiles) one.el.classList.toggle('dropto', one.el !== held.tile && !held.along.includes(one.el) && x >= one.box.left && x <= one.box.right && y >= one.box.top && y <= one.box.bottom);
  for (const one of held.tabs) one.el.classList.toggle('dropto', x >= one.box.left && x <= one.box.right && y >= one.box.top && y <= one.box.bottom);
});
document.addEventListener('touchmove', event => { if (held?.on) event.preventDefault(); }, { passive: false });
document.addEventListener('pointerup', () => { if (held) drop(false); });
document.addEventListener('pointercancel', () => { if (held) drop(!held.on); });
document.addEventListener('contextmenu', event => { if (held) event.preventDefault(); });
/* The plan, read from the same data the screens are drawn from, so it cannot drift from them. */
function planHtml() {
  const all = [], seen = new Set();
  const walk = (rows, where) => (rows || []).forEach(row => { all.push([row, where]); walk(row.kids, where); });
  for (const area of Object.values(AREAS)) for (const sec of area.sections || []) { walk(sec.rows, `${area.name} › ${sec.t}`); walk(sec.adv, `${area.name} › ${sec.t} › 고급`); }
  for (const def of Object.values(SHEETS)) if (def.name) (def.tabs || [def]).forEach(tab => (tab.sections || []).forEach(sec => { const where = `${def.name}${tab.name ? ` › ${tab.name}` : ''}`; walk(sec.rows, where); walk(sec.adv, `${where} › 고급`); }));
  const needs = all.filter(([row]) => needOf(row) && !seen.has(row.n) && seen.add(row.n));
  const list = rows => `<div class="card">${rows.map(([title, sub, note]) => `<div class="row"><div class="name"><span>${title}</span>${sub ? `<em>${sub}</em>` : ''}${note ? `<span class="say on">${note}</span>` : ''}</div></div>`).join('')}</div>`;
  return `<h2>규칙</h2>${list(RULES.map(rule => [rule]))}`
    + `<h2>붙일 때 손볼 것 · ${needs.length}</h2>${list(needs.map(([row, where]) => [row.n, where, needOf(row)]))}`
    + `<h2>통째로 바뀌는 것</h2>${list(MOVES.map(([title, note]) => [title, '', note]))}`
    + `<h2>세어 보면</h2>${list([[`설정 줄 ${all.length}개`], [`예전 이름이 적힌 줄 ${all.filter(([row]) => row.old).length}개`], [`한 문장 설명이 달린 줄 ${all.filter(([row]) => sayOf(row)).length}개`]])}`;
}
SHEETS.plan = { title: () => '계획', html: planHtml };
const update224 = includePrompts => ({
  title: () => '2.2.4 업데이트',
  html: () => `<div class="news help">
    <div class="card"><b>저장 데이터를 더 작게 관리할 수 있어요</b>
      <p class="sub">감정 그림 기록이 2,000건을 넘어도 불러올 수 있어요. 갤러리에 봇 프로필 사진도 표시돼요.</p>
      <p class="sub"><strong>관리 → 저장하는 곳 → 저장 데이터 최적화</strong>에서 기존 기록을 압축하고 나눠 저장할 수 있어요. 그림 원본은 그대로 두고, 새 기록을 확인한 뒤 교체해요.</p>
      <p class="sub">최적화는 선택 사항이에요. 구버전에서는 새 형식을 읽을 수 없으니 먼저 백업해 주세요.</p>
    </div>
    ${includePrompts ? `<p class="hint">지난 업데이트 안내</p>
    <div class="card"><b>삽화와 만화 프롬프트를 새로 썼어요</b>
      <ol><li>프롬프트에서 <strong>초기값으로 되돌리기</strong>를 눌러 주세요. 버튼이 회색이면 다음 단계로 넘어가세요.</li>
      <li><strong>메인 태거 노트</strong>에서 <strong>예제 · 퀄리티 향상</strong> 또는 <strong>예제 · 퀄리티 향상 + 단면도</strong>를 선택해 주세요.</li></ol>
      <p class="sub">초기화하면 프리셋으로 저장하지 않은 프롬프트와 기본 예제의 수정 내용이 사라져요. 필요한 내용은 먼저 복사해 두세요.</p>
      <button class="btn sm" style="margin-top:10px" data-go="notes">프롬프트 열기</button>
    </div>
    <div class="card"><b>그림에 조건 태그가 생겼어요</b>
      <p class="sub">예를 들어 비가 오는 장면에만 젖은 바닥 태그를 붙일 수 있어요. 성별과 옷 상태에 따라 태그를 추가하거나 뺄 수도 있어요.</p>
      <button class="btn sm" style="margin-top:10px" data-act="조건 태그 보기">조건 태그 보기</button>
    </div>
    ` : ''}
    <p class="hint">이 안내는 한 번만 표시돼요.</p></div>`,
  footHtml: () => `<button class="btn" data-close="sheet">닫기</button><button class="btn pri" data-act="저장 데이터 최적화">저장 데이터 최적화</button>`,
});
SHEETS.update224 = update224(false);
SHEETS.update224All = update224(true);
SHEETS.restorePrompts = {
  small: true, title: () => '초기값으로 되돌릴까요?',
  html: () => V.liteMode ? `<p class="hint" style="margin:0 4px 12px">Lite 전용 지시문 3개와 선택한 Lite 기본 예제를 초기화해요. 일반 모드와 공통 설정, 직접 입력한 노트와 내 프리셋은 유지해요.</p>` : `<p class="hint" style="margin:0 4px 12px">수정한 프롬프트와 현재 선택한 기본 예제를 이 버전의 원문으로 되돌려요. 프리셋으로 따로 저장하지 않은 수정 내용은 사라져요.</p><p class="hint" style="margin:0 4px 12px">직접 입력한 노트와 내 프리셋은 그대로 남아요.</p>`,
  footHtml: () => `<button class="btn" data-close="back">취소</button><button class="btn pri" data-done="되돌렸어요">되돌리기</button>`,
};
SHEETS.ask = { small: true, title: arg => `${arg}?`, html: () => `<p class="hint" style="margin:0 4px 12px">되돌릴 수 없어요.</p>`, footHtml: () => `<button class="btn" data-close="back">취소</button><button class="btn pri" data-done="했어요">네, 할게요</button>` };
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => draw());

Object.assign(V, { power: true, showOld: false, showSay: false, tipDone: false, theme: 'sys', tint: 'gold', winCont: true, winNarr: true, winFollow: true, winAuto: true });
draw();
if (typeof SHELL_API === 'object' && SHELL_API) Object.assign(SHELL_API, { go, draw, redraw, openSheet, closeLayer, toast, V, R, AREAS, SHEETS, OPEN, SEL, MULTI, SCOPE });

}
