/** Scoped overlay CSS. Injected as a <style> inside #nx-tag-studio — never imported as a CSS file. */
export function tagStudioCss(): string {
  return `
#nx-tag-studio {
  color-scheme: dark;
  /* the 2.0 shell's tokens (docs/ui-2.0-shell.html); --accent, --accent-ink and --accent-text are the reader's tint, set on the node */
  --bg: #100f0d;
  --stage: #141310;
  --panel: #1b1916;
  --panel-2: #27241e;
  --head: #27241e;
  --line: #37322a;
  --line-2: #4a4338;
  --ink: #f4f0e7;
  --muted: #a59d8d;
  --field: #27241e;
  --sunk: #100f0d;
  --accent: #e8b84f;
  --accent-ink: #201704;
  --accent-text: #f0c868;
  --accent-2: color-mix(in srgb, var(--accent) 70%, #000);
  --soft: color-mix(in srgb, var(--accent) 15%, transparent);
  --soft-line: color-mix(in srgb, var(--accent) 45%, transparent);
  --pink: var(--accent);
  --pink-2: var(--accent-2);
  --ok: #4fc58d;
  --bad: #f4728a;
  --shadow: 0 20px 60px rgba(0,0,0,.5);
  /* the shell's shapes: a card, a control, and the two control heights everything here is one of */
  --r-card: 16px;
  --r-ctl: 11px;
  --h-ctl: 36px;
  --h-sm: 30px;
  position: fixed;
  inset: 0;
  z-index: 100000;
  background: var(--bg);
  color: var(--ink);
  font: 13px/1.45 "Segoe UI", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif;
  overflow: hidden;
  -webkit-text-size-adjust: 100%;
  display: flex;
  flex-direction: column;
  height: 100%;
}
#nx-tag-studio[data-mode="light"] {
  color-scheme: light;
  --bg: #f6f2ea; --stage: #ece6da; --panel: #fffdf8; --panel-2: #eee8db; --head: #eee8db; --line: #e1d9c8; --line-2: #cdc5b4;
  --ink: #221d14; --muted: #756c5c; --field: #eee8db; --sunk: #f6f2ea; --ok: #1f9d63; --bad: #cf3f5c;
  --accent-2: color-mix(in srgb, var(--accent) 80%, #fff);
  --shadow: 0 20px 60px rgba(60,45,15,.22);
}
#nx-tag-studio * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
/* This window sits in the page, not in a shadow tree, and the 1.x settings sheet styles every button of the page
   (min-height 42px, 13px 16px of padding, a violet gradient and a shadow under it, a press that shrinks it). Everything
   a control here is made of is said here, so none of that comes through: it is what made the buttons taller than
   the boxes beside them. */
#nx-tag-studio button, #nx-tag-studio select, #nx-tag-studio textarea, #nx-tag-studio input {
  margin: 0; min-width: 0; min-height: 0;
  font: inherit; color: inherit; letter-spacing: normal; text-transform: none; text-shadow: none;
  box-shadow: none; transform: none; transition: none; background-image: none;
}
#nx-tag-studio button {
  padding: 0; border: 0; border-radius: 0; background: none;
  line-height: 1.2; cursor: pointer; -webkit-appearance: none; appearance: none;
}
#nx-tag-studio textarea { resize: vertical; }
#nx-tag-studio select, #nx-tag-studio textarea, #nx-tag-studio input[type="text"], #nx-tag-studio input[type="number"] {
  width: 100%;
  background: var(--field);
  border: 1px solid transparent;
  border-radius: var(--r-ctl);
  padding: 0 10px;
}
#nx-tag-studio textarea { padding: 9px 10px; line-height: 1.5; }
#nx-tag-studio select, #nx-tag-studio input[type="text"], #nx-tag-studio input[type="number"] { height: var(--h-ctl); }
#nx-tag-studio select:focus, #nx-tag-studio textarea:focus, #nx-tag-studio input:focus { outline: 0; border-color: var(--accent); }
#nx-tag-studio select:disabled, #nx-tag-studio input:disabled { opacity: .5; }

#nx-tag-studio > .stage { flex: 1; min-height: 0; }
#nx-tag-studio > .top, #nx-tag-studio > .floor { flex: 0 0 auto; }

#nx-tag-studio .top {
  display: flex; align-items: center; gap: 10px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--line);
  background: var(--bg);
}
#nx-tag-studio .title { display: flex; flex-direction: column; min-width: 0; flex: 1; }
#nx-tag-studio .title b { font-size: 15px; }
#nx-tag-studio .title span { color: var(--muted); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#nx-tag-studio .tag {
  font-size: 11px; color: var(--accent-text);
  background: var(--soft);
  border-radius: 999px; padding: 3px 8px; white-space: nowrap;
}
/* One button: filled, no outline, the control height. On is the tint, as a chosen option is in the settings. */
#nx-tag-studio .btn {
  height: var(--h-ctl); padding: 0 12px;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  background: var(--panel-2); color: var(--ink);
  border-radius: var(--r-ctl); white-space: nowrap; font-weight: 600; font-size: 12.5px;
}
#nx-tag-studio .btn:hover { background: var(--line); }
#nx-tag-studio .btn.on { background: var(--accent); color: var(--accent-ink); }
#nx-tag-studio .btn.ok { background: color-mix(in srgb, var(--ok) 18%, var(--panel-2)); color: var(--ok); }
#nx-tag-studio .btn.sm { height: var(--h-sm); padding: 0 10px; font-size: 12px; border-radius: 9px; }
#nx-tag-studio .btn.warn { color: var(--bad); }
#nx-tag-studio .btn:disabled { opacity: .45; cursor: default; }

#nx-tag-studio .stage { min-height: 0; display: flex; position: relative; overflow: hidden; }

/* The tags are what is edited: the left side is as wide as a phone (it was 340px, its tabs and rows cramped). */
#nx-tag-studio .side {
  width: 400px; flex: 0 0 400px;
  background: var(--bg);
  border-right: 1px solid var(--line);
  display: flex; flex-direction: column; min-height: 0;
  transition: margin-left .22s ease, height .22s ease;
}
#nx-tag-studio .side:not(.right).collapsed { margin-left: -400px; }
#nx-tag-studio .right {
  width: 216px; flex: 0 0 216px;
  border-right: 0; border-left: 1px solid var(--line);
  position: relative;
  overflow: visible;
  transition: margin-right .22s ease, transform .22s ease;
  z-index: 12;
}
#nx-tag-studio .right.collapsed { margin-right: -216px; }

#nx-tag-studio .handle {
  position: absolute; top: 58px;
  width: 20px; height: 44px;
  background: var(--panel-2);
  color: var(--muted);
  font-size: 11px; line-height: 1;
  display: grid; place-items: center;
  z-index: 6;
}
#nx-tag-studio .handle:hover { color: var(--ink); background: var(--line); }
#nx-tag-studio .handle.l { left: 0; border-radius: 0 10px 10px 0; }
#nx-tag-studio .handle.r {
  left: -20px; right: auto;
  border-radius: 10px 0 0 10px;
  z-index: 13;
}

/* Who is in this shot: the pills (장면, the people), every one in sight (they wrap: one scrolled out of view was a
   person nobody could find, the one being edited among them), then a row of its own for what puts someone in (a
   registered character, or an empty slot). Taking someone out of the shot is in their own tab, said in words.
   말로 고치기 is a tool beside 연속생성, not a tab. The box is .who, not .tabs: the frozen settings page styles every
   .tabs of the document as its own tab strip (one line, a border, a background), and that is what had put the add
   row beside the pills and cut them off. */
#nx-tag-studio .who { display: block; padding: 10px 10px 4px; border-bottom: 1px solid var(--line); }
#nx-tag-studio .tabrow { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
#nx-tag-studio .tabscroll { display: contents; }
#nx-tag-studio #charTabsBar .whotab { order: 1; }
/* under the tabs: what puts someone in this shot (a registered character, or an empty slot); the list's first line
   and the button say it, so no label in front */
#nx-tag-studio .addrow { display: flex; align-items: center; gap: 6px; margin: 8px 0 4px; }
#nx-tag-studio .personrow { align-items: center; }
#nx-tag-studio .personrow .k { margin: 0; }
/* .whotab, not .tab: the frozen settings page sizes every .tab of the document (38px tall at least) */
#nx-tag-studio .whotab {
  height: 32px; padding: 0 12px;
  max-width: 11em;
  border-radius: 999px;
  background: var(--panel); color: var(--muted);
  display: flex; align-items: center; gap: 4px;
  flex: 0 0 auto; font-size: 12.5px;
}
#nx-tag-studio .whotab .lab { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#nx-tag-studio .whotab.on { background: var(--accent); color: var(--accent-ink); font-weight: 700; }
#nx-tag-studio .addrow .pick { flex: 1 1 0; min-width: 0; }
#nx-tag-studio .addrow .pick select { height: var(--h-sm); padding: 0 8px; border-radius: 9px; font-size: 12px; font-weight: 600; background: var(--panel-2); }
#nx-tag-studio .tabadd { flex: 0 0 auto; height: var(--h-sm); padding: 0 12px; border-radius: 9px; background: var(--panel-2); color: var(--ink); font-size: 12px; font-weight: 600; white-space: nowrap; }
#nx-tag-studio .tabadd:hover { background: var(--line); }

#nx-tag-studio .body { flex: 1; min-height: 0; overflow: auto; padding: 8px 10px 12px; display: flex; flex-direction: column; gap: 8px; }
#nx-tag-studio .body > * { flex: 0 0 auto; }

/* A section is a card, as in the settings: its name is a line of it, not a bar across it. A tap on the name folds it. */
#nx-tag-studio .sec { border-radius: var(--r-card); overflow: hidden; background: var(--panel); }
#nx-tag-studio .sec > .h {
  display: flex; align-items: center; gap: 6px;
  min-height: 40px;
  padding: 0 12px;
  cursor: pointer; user-select: none;
}
#nx-tag-studio .sec > .h.static { cursor: default; }
#nx-tag-studio .sec > .h .name { font-weight: 700; font-size: 13px; white-space: nowrap; }
#nx-tag-studio .sec > .h .grow { flex: 1; min-width: 0; }
#nx-tag-studio .sec > .h select { width: auto; max-width: 150px; height: var(--h-sm); padding: 0 6px; font-size: 12px; border-radius: 9px; }
#nx-tag-studio .sec > .h .wnum { width: 50px; height: var(--h-sm); min-height: 0; padding: 4px 6px; resize: none; border-radius: 9px; line-height: 1.5; overflow: hidden; }
/* the fold mark: a small chevron in the muted colour, where a black triangle was */
#nx-tag-studio .sec > .h .arrow { flex: none; width: 7px; height: 7px; margin: -3px 3px 0 auto; border-right: 1.5px solid var(--muted); border-bottom: 1.5px solid var(--muted); transform: rotate(45deg); transition: transform .18s ease; }
#nx-tag-studio .sec.fold > .h .arrow { transform: rotate(-45deg); margin-top: 0; }
#nx-tag-studio .sec > .c { padding: 0 12px 12px; display: grid; gap: 8px; }
#nx-tag-studio .sec.fold > .c { display: none; }
/* 이 샷의 인물: who this tab is, and the one button that takes them out of this shot only */
#nx-tag-studio .slot { display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 12px; }
#nx-tag-studio .slot b { font-size: 13px; }
#nx-tag-studio .slot .grow { flex: 1; min-width: 0; color: var(--muted); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

#nx-tag-studio .k { display: grid; gap: 5px; font-size: 11.5px; color: var(--muted); }
#nx-tag-studio .g2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
#nx-tag-studio .costume-fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
#nx-tag-studio .costume-fields .k, #nx-tag-studio .costume-fields textarea { min-width: 0; }
#nx-tag-studio .g3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; }
#nx-tag-studio .inline { display: flex; align-items: center; gap: 6px; }
#nx-tag-studio .inline > .k { flex: 1; min-width: 0; }
#nx-tag-studio .inline > .grow { flex: 1; }
#nx-tag-studio .seed-row > button { flex: 0 0 auto; height: var(--h-ctl); border-radius: var(--r-ctl); }
#nx-tag-studio .seed-row > input { flex: 1; width: 0; min-width: 0; }
#nx-tag-studio .seed-row > select { flex: 0 0 96px; width: 96px; padding: 0 6px; }
#nx-tag-studio .hint { margin: 0; color: var(--muted); font-size: 11.5px; }
#nx-tag-studio .quota {
  display: block; width: 100%; text-align: left;
  padding: 9px 10px; border-radius: var(--r-ctl);
  background: var(--field);
  color: var(--ink); font-size: 11.5px; line-height: 1.45; white-space: pre-wrap;
}
#nx-tag-studio .quota:hover { background: var(--line); }
#nx-tag-studio .quota .qbar {
  display: block; margin-top: 7px; height: 6px; border-radius: 999px;
  background: color-mix(in srgb, var(--ink) 10%, transparent); overflow: hidden;
}
#nx-tag-studio .quota .qbar i { display: block; height: 100%; border-radius: 999px; background: var(--accent); }
/* one choice of several: a track with the chosen one filled in the tint, as the settings' */
#nx-tag-studio .seg { display: flex; padding: 3px; border-radius: var(--r-ctl); background: var(--panel-2); }
#nx-tag-studio .seg button { flex: 1; height: var(--h-sm); padding: 0 8px; border-radius: 8px; color: var(--muted); white-space: nowrap; font-size: 12.5px; }
#nx-tag-studio .seg button.on { background: var(--accent); color: var(--accent-ink); font-weight: 700; }
#nx-tag-studio .chk { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); user-select: none; }
#nx-tag-studio .chk input { width: 16px; height: 16px; accent-color: var(--accent); }
#nx-tag-studio textarea.t { min-height: 74px; font-size: 12.5px; }
#nx-tag-studio textarea.t.big { min-height: 108px; }
#nx-tag-studio .pre { margin: 0; padding: 10px; border-radius: var(--r-ctl); background: var(--field); color: var(--ink); font-size: 11.5px; white-space: pre-wrap; word-break: break-word; }

#nx-tag-studio .center { flex: 1; min-width: 0; position: relative; background: var(--stage); overflow: hidden; }
#nx-tag-studio .cbar {
  position: absolute; top: 10px; left: 50%; transform: translateX(-50%);
  display: flex; gap: 4px; padding: 4px;
  background: color-mix(in srgb, var(--panel) 88%, transparent);
  border-radius: 13px; backdrop-filter: blur(10px); z-index: 5;
  max-width: calc(100% - 20px); overflow: auto; scrollbar-width: none;
}
#nx-tag-studio .cbar::-webkit-scrollbar { display: none; }
#nx-tag-studio .cbar .btn { background: none; }
#nx-tag-studio .cbar .btn:hover { background: var(--panel-2); }
#nx-tag-studio .cbar .btn.on { background: var(--accent); }
#nx-tag-studio .cbar .btn.ok { background: color-mix(in srgb, var(--ok) 18%, transparent); }
#nx-tag-studio .viewport { position: absolute; inset: 0; overflow: hidden; touch-action: none; cursor: grab; }
#nx-tag-studio .viewport.grabbing { cursor: grabbing; }
#nx-tag-studio .viewport.dropok { outline: 2px dashed var(--accent); outline-offset: -8px; }
#nx-tag-studio .frame { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
#nx-tag-studio .frame canvas { display: block; border-radius: 4px; box-shadow: var(--shadow); }
#nx-tag-studio .dots {
  position: absolute; left: 0; top: 0;
  pointer-events: none;
}
#nx-tag-studio .dots.grid {
  background-image:
    linear-gradient(rgba(255,255,255,.14) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255,255,255,.14) 1px, transparent 1px);
  background-size: 20% 20%;
}
#nx-tag-studio .dot {
  position: absolute; transform: translate(-50%, -50%);
  min-width: 96px; min-height: 64px; padding: 6px 16px; box-sizing: border-box;
  display: grid; place-items: center; align-content: center; line-height: 1.1;
  font-size: 22px; font-weight: 800; color: var(--accent-ink);
  background: var(--accent); border-radius: 999px;
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent) 28%, transparent);
  cursor: grab; touch-action: none; white-space: nowrap;
  pointer-events: auto;
  user-select: none;
  -webkit-user-select: none;
  -moz-user-select: none;
  -webkit-user-drag: none;
  z-index: 4;
}
/* The number first (::before comes ahead of the name inside), the linked character's name under it. */
#nx-tag-studio .dot::before {
  content: attr(data-label);
  pointer-events: none;
  user-select: none;
}
#nx-tag-studio .dot .dot-name {
  max-width: 160px; margin-top: 3px;
  overflow: hidden; text-overflow: ellipsis;
  font-size: 13px; font-weight: 700;
  pointer-events: none;
}
#nx-tag-studio .dot:active { cursor: grabbing; }
#nx-tag-studio.is-dragging, #nx-tag-studio.is-dragging * {
  user-select: none !important;
  -webkit-user-select: none !important;
  cursor: grabbing !important;
}
#nx-tag-studio .dots.hide { display: none; }
/* (phone) the bar that folds the tags away: a grip, not a button with a triangle */
#nx-tag-studio .foldbar {
  display: none;
  height: 26px;
  background: var(--bg);
  color: var(--muted);
  font-size: 10px;
  line-height: 1;
}
#nx-tag-studio .rhead .hclose { display: none; }
#nx-tag-studio .dot.auto { background: var(--line-2); color: var(--ink); box-shadow: none; }
#nx-tag-studio .dot.sel { background: var(--accent); color: var(--accent-ink); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 25%, transparent); }
#nx-tag-studio .readout {
  position: absolute; left: 10px; bottom: 10px; z-index: 5;
  display: flex; align-items: center; flex-wrap: wrap; gap: 6px; max-width: calc(100% - 20px); font-size: 10.5px; color: var(--muted);
  background: color-mix(in srgb, var(--panel) 70%, transparent);
  padding: 3px 8px; border-radius: 999px;
  pointer-events: none;
}
#nx-tag-studio .readout b { color: var(--ink); font-weight: 600; }
#nx-tag-studio .peek {
  position: absolute; right: 28px; top: 54px; z-index: 10;
  width: min(360px, calc(100% - 48px)); max-height: calc(100% - 70px);
  overflow: auto;
  background: color-mix(in srgb, var(--panel) 88%, transparent);
  border-radius: var(--r-card); padding: 12px; box-shadow: var(--shadow);
  backdrop-filter: blur(8px);
  display: none;
}
#nx-tag-studio .peek.on { display: block; }
#nx-tag-studio .peek h4 { margin: 0 0 6px; font-size: 12px; color: var(--muted); font-weight: 600; }
#nx-tag-studio .peek pre { margin: 0; white-space: pre-wrap; word-break: break-word; font-size: 11.5px; color: var(--ink); }

#nx-tag-studio .rhead {
  display: flex; align-items: center; gap: 8px;
  min-height: 46px; padding: 0 12px;
  font-size: 13px; font-weight: 700;
}
#nx-tag-studio .rhead .count { margin-right: auto; }
#nx-tag-studio .count { background: var(--soft); color: var(--accent-text); border-radius: 999px; font-size: 11px; padding: 1px 8px; font-weight: 600; }
#nx-tag-studio .hgrid { flex: 1; min-height: 0; overflow: auto; padding: 0 10px 10px; display: grid; grid-template-columns: 1fr 1fr; grid-auto-rows: max-content; gap: 8px; align-content: start; }
#nx-tag-studio .hitem { position: relative; aspect-ratio: 1; border-radius: 12px; overflow: hidden; background: var(--panel-2); cursor: pointer; }
#nx-tag-studio .hitem img { width: 100%; height: 100%; object-fit: cover; display: block; }
#nx-tag-studio .hitem.on { outline: 3px solid var(--accent); outline-offset: -3px; }
#nx-tag-studio .hitem b { position: absolute; left: 5px; bottom: 5px; font-size: 10.5px; padding: 1px 6px; border-radius: 999px; background: rgba(8,9,13,.7); color: #f4f0e7; font-weight: 600; }
#nx-tag-studio .hitem .hdel {
  position: absolute; right: 4px; top: 4px; width: 24px; height: 24px; padding: 0;
  display: grid; place-items: center; border-radius: 999px;
  background: rgba(8,9,13,.72); color: var(--bad); font-size: 11px; line-height: 1; cursor: pointer;
}
#nx-tag-studio .hitem .hdel:hover { background: var(--bad); color: #fff; }
#nx-tag-studio .hitem.loading::after {
  content: ''; position: absolute; left: 50%; top: 50%; width: 26px; height: 26px; margin: -13px 0 0 -13px;
  border: 3px solid color-mix(in srgb, var(--accent) 25%, transparent); border-top-color: var(--accent); border-radius: 50%;
  animation: nx-tag-studio-spin .7s linear infinite;
}
#nx-tag-studio .metaload { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; color: var(--muted); white-space: nowrap; }
#nx-tag-studio .metaload i {
  width: 11px; height: 11px; border: 2px solid color-mix(in srgb, var(--accent) 25%, transparent); border-top-color: var(--accent);
  border-radius: 50%; animation: nx-tag-studio-spin .7s linear infinite;
}
#nx-tag-studio .rfoot { padding: 10px; flex: 0 0 auto; }
#nx-tag-studio .rfoot .btn { width: 100%; }

#nx-tag-studio .floor { display: flex; flex-direction: column; background: var(--bg); border-top: 1px solid var(--line); }
#nx-tag-studio .floor .tools {
  display: none;
  gap: 6px;
  padding: 8px 10px 0;
  overflow-x: auto;
  scrollbar-width: none;
}
#nx-tag-studio .floor .tools::-webkit-scrollbar { display: none; }
#nx-tag-studio .foot {
  display: flex; align-items: center; gap: 6px;
  padding: 8px 10px calc(8px + env(safe-area-inset-bottom));
}
/* the one thing this window is for: the tint, full width between the smaller buttons */
#nx-tag-studio .gen {
  flex: 1; height: 42px; border-radius: 12px;
  display: inline-flex; align-items: center; justify-content: center;
  background: var(--accent);
  color: var(--accent-ink); font-weight: 800; font-size: 14px;
}
#nx-tag-studio .gen:hover { background: color-mix(in srgb, var(--accent) 88%, #fff); }
#nx-tag-studio .foot .btn { height: 42px; padding: 0 14px; border-radius: 12px; }
#nx-tag-studio .foot .mobset { flex: 0 0 auto; display: none; }
/* 연속생성 reads as a switch, like ○ 기본 in the settings: an empty ring when off, filled when on. */
#nx-tag-studio .loop { gap: 6px; padding: 0 12px; }
#nx-tag-studio .loop b { font-size: 12px; }
#nx-tag-studio .loop .tick {
  flex: 0 0 auto; width: 12px; height: 12px; border-radius: 50%;
  border: 2px solid currentColor; opacity: .7; box-sizing: border-box;
}
#nx-tag-studio .loop.on .tick { opacity: 1; background: currentColor; box-shadow: inset 0 0 0 2px var(--accent); }
#nx-tag-studio .talk { white-space: nowrap; }

#nx-tag-studio .toast {
  position: fixed; left: 50%; bottom: 74px; transform: translateX(-50%);
  z-index: 60; max-width: min(92vw, 460px); text-align: center;
  background: var(--panel-2); color: var(--ink);
  padding: 10px 16px; border-radius: 999px; font-size: 12.5px; box-shadow: var(--shadow);
}

/* A name with its list, then 저장 · 삭제: all one height, so the row reads as one control. */
#nx-tag-studio .optstack { display: flex; flex-direction: column; gap: 6px; }
#nx-tag-studio .optbar { display: flex; align-items: stretch; gap: 6px; }
#nx-tag-studio .optcombo { display: flex; align-items: stretch; flex: 1; min-width: 0; }
#nx-tag-studio .optstack .optnote { width: 100%; }
#nx-tag-studio .optcombo input { flex: 1; min-width: 0; border-radius: var(--r-ctl) 0 0 var(--r-ctl); }
#nx-tag-studio .optcaret { position: relative; width: 34px; flex: 0 0 34px; }
#nx-tag-studio .optcaret span {
  position: absolute; inset: 0;
  display: grid; place-items: center;
  border-left: 1px solid var(--bg);
  border-radius: 0 var(--r-ctl) var(--r-ctl) 0; background: var(--field); color: var(--muted);
  pointer-events: none; font-size: 12px;
}
#nx-tag-studio .optcaret select {
  position: absolute; inset: 0; opacity: 0; cursor: pointer;
  width: 100%; height: 100%; margin: 0; padding: 0; border: 0;
}
#nx-tag-studio .optbar .btn { flex: 0 0 auto; height: var(--h-ctl); padding: 0 11px; border-radius: var(--r-ctl); }
#nx-tag-studio .optcaret button {
  position: absolute; inset: 0; opacity: 0; cursor: pointer;
  width: 100%; height: 100%; margin: 0; padding: 0; border: 0;
}
#nx-tag-studio .spop { position: fixed; inset: 0; z-index: 70; background: rgba(8,9,13,.35); }
#nx-tag-studio .spop-card {
  position: fixed; overflow-y: auto; padding: 10px;
  background: var(--panel); border: 1px solid var(--line); border-radius: var(--r-card); box-shadow: var(--shadow);
}
#nx-tag-studio .stiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 6px; }
#nx-tag-studio .stile {
  position: relative; aspect-ratio: 1 / 1; padding: 0; overflow: hidden;
  border-radius: 12px; background: var(--panel-2); color: #fff; cursor: pointer;
}
#nx-tag-studio .stile img, #nx-tag-studio .stile .noimg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
#nx-tag-studio .stile .noimg {
  display: grid; place-items: center; font-style: normal; font-size: 22px; color: var(--muted);
  background: linear-gradient(160deg, color-mix(in srgb, var(--accent) 30%, var(--panel)), color-mix(in srgb, var(--accent) 6%, var(--panel)));
}
#nx-tag-studio .stile span {
  position: absolute; left: 0; right: 0; bottom: 0; padding: 14px 5px 5px;
  background: linear-gradient(transparent, rgba(0,0,0,.82));
  font-size: 11px; line-height: 1.2; text-align: center; text-shadow: 0 1px 2px #000;
}
/* The clamp sits on the text itself: on the padded label a third line peeked through. */
#nx-tag-studio .stile span b {
  font-weight: 600; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; word-break: keep-all; overflow-wrap: anywhere;
}
#nx-tag-studio .stile.add { outline: 1.5px dashed var(--line-2); outline-offset: -1.5px; }
#nx-tag-studio .stile.on { outline: 3px solid var(--accent); outline-offset: -3px; }

#nx-tag-studio .spinveil {
  position: absolute; inset: 0; z-index: 9;
  display: none; place-items: center;
  background: rgba(8,9,13,.38);
  pointer-events: none;
}
#nx-tag-studio .spinveil.on { display: grid; }
#nx-tag-studio .spin {
  width: 54px; height: 54px;
  border: 4px solid color-mix(in srgb, var(--accent) 22%, transparent);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: nx-tag-studio-spin .7s linear infinite;
}
@keyframes nx-tag-studio-spin { to { transform: rotate(360deg); } }

#nx-tag-studio .ask {
  position: fixed; inset: 0; z-index: 70;
  display: grid; place-items: center;
  background: rgba(8,9,13,.55);
}
#nx-tag-studio .ask[hidden] { display: none; }
#nx-tag-studio .askbox {
  width: min(360px, calc(100vw - 28px));
  background: var(--panel);
  border-radius: 20px; padding: 18px; box-shadow: var(--shadow);
}
#nx-tag-studio .askbox p { margin: 0 0 16px; font-size: 14px; line-height: 1.5; }
#nx-tag-studio .askbox .inline { justify-content: flex-end; gap: 8px; }
#nx-tag-studio .askbox .btn { height: 40px; min-width: 84px; border-radius: 12px; }
#nx-tag-studio .askbox .btn.warn { background: var(--accent); color: var(--accent-ink); }

@media (max-width: 1023px) {
  #nx-tag-studio .cbar { display: none; }
  #nx-tag-studio .top { display: none; }
  #nx-tag-studio .handle.l { display: none; }
  #nx-tag-studio .stage { flex-direction: column; }
  #nx-tag-studio .center { order: 1; flex: 1 1 auto; min-height: 0; }
  #nx-tag-studio .side:not(.right) {
    order: 2;
    width: 100%;
    flex: 0 0 auto;
    height: 62vh;
    border-right: 0;
    border-top: 1px solid var(--line);
    margin-left: 0;
  }
  #nx-tag-studio .side:not(.right).collapsed {
    margin-left: 0;
    height: 26px;
  }
  #nx-tag-studio .side:not(.right).collapsed .who,
  #nx-tag-studio .side:not(.right).collapsed .body { display: none; }
  #nx-tag-studio .foldbar { display: block; flex: 0 0 auto; }
  #nx-tag-studio .who { padding-top: 2px; }
  #nx-tag-studio .right {
    position: absolute;
    top: 0; right: 0; bottom: 0;
    z-index: 12;
    width: 210px;
    height: auto;
    margin: 0;
    background: var(--bg);
    box-shadow: var(--shadow);
  }
  #nx-tag-studio .right.collapsed {
    transform: translateX(100%);
    margin-right: 0;
    pointer-events: none;
  }
  /* One way out of the history on a phone: 닫기 in its head (the edge handle beside it did the same thing). It is
     opened from 히스토리 in the tools. */
  #nx-tag-studio .handle.r { display: none; }
  #nx-tag-studio .rhead .hclose { display: inline-flex; }
  /* Every tool in sight on a phone, in even columns: two rows of four, 말로 고치기 last beside 연속생성. */
  #nx-tag-studio .floor .tools { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); overflow-x: visible; }
  #nx-tag-studio .floor .tools .btn { height: 34px; padding: 0 4px; font-size: 12px; border-radius: 10px; overflow: hidden; }
  #nx-tag-studio .floor .tools .loop { gap: 5px; }
  #nx-tag-studio .peek { top: 8px; right: 8px; width: calc(100% - 16px); }
  #nx-tag-studio .foot { z-index: 8; }
  #nx-tag-studio .foot .btn { padding: 0 12px; }
  #nx-tag-studio .foot .btn.deskonly { display: none; }
  #nx-tag-studio .foot .mobset { display: inline-flex; }
  #nx-tag-studio textarea.t { min-height: 120px; }
  #nx-tag-studio textarea.t.big { min-height: 160px; }
}
`;
}
