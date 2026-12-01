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
  --field: #141310;
  --sunk: #171512;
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
  --ink: #221d14; --muted: #756c5c; --field: #fffdf8; --sunk: #f3eee4; --ok: #1f9d63; --bad: #cf3f5c;
  --accent-2: color-mix(in srgb, var(--accent) 80%, #fff);
  --shadow: 0 20px 60px rgba(60,45,15,.22);
}
#nx-tag-studio * { box-sizing: border-box; }
#nx-tag-studio button, #nx-tag-studio select, #nx-tag-studio textarea, #nx-tag-studio input { font: inherit; color: inherit; }
#nx-tag-studio button { cursor: pointer; }
#nx-tag-studio textarea { resize: vertical; }
#nx-tag-studio select, #nx-tag-studio textarea, #nx-tag-studio input[type="text"], #nx-tag-studio input[type="number"] {
  width: 100%;
  background: var(--field);
  border: 1px solid var(--line);
  border-radius: 9px;
  padding: 8px 9px;
}
#nx-tag-studio select, #nx-tag-studio input[type="text"], #nx-tag-studio input[type="number"] { height: 36px; }
#nx-tag-studio select:focus, #nx-tag-studio textarea:focus, #nx-tag-studio input:focus {
  outline: 2px solid rgba(183,164,255,.3);
  border-color: var(--accent-2);
}

#nx-tag-studio > .stage { flex: 1; min-height: 0; }
#nx-tag-studio > .top, #nx-tag-studio > .floor { flex: 0 0 auto; }

#nx-tag-studio .top {
  display: flex; align-items: center; gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--line);
  background: var(--sunk);
}
#nx-tag-studio .title { display: flex; flex-direction: column; min-width: 0; flex: 1; }
#nx-tag-studio .title b { font-size: 14px; }
#nx-tag-studio .title span { color: var(--muted); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#nx-tag-studio .tag {
  font-size: 11px; color: var(--accent-text);
  border: 1px solid var(--soft-line); background: var(--soft);
  border-radius: 999px; padding: 3px 8px; white-space: nowrap;
}
#nx-tag-studio .btn {
  height: 32px; padding: 0 10px;
  border: 1px solid var(--line); background: var(--panel);
  border-radius: 8px; white-space: nowrap;
}
#nx-tag-studio .btn:hover { background: var(--panel-2); border-color: var(--line-2); }
#nx-tag-studio .btn.on { background: var(--soft); border-color: var(--soft-line); color: var(--accent-text); }
#nx-tag-studio .btn.ok { background: color-mix(in srgb, var(--ok) 14%, transparent); border-color: color-mix(in srgb, var(--ok) 45%, transparent); color: var(--ok); }
#nx-tag-studio .btn.sm { height: 27px; padding: 0 8px; font-size: 12px; }
#nx-tag-studio .btn.warn { color: var(--bad); }

#nx-tag-studio .stage { min-height: 0; display: flex; position: relative; overflow: hidden; }

/* The tags are what is edited: the left side is as wide as a phone (it was 340px, its tabs and rows cramped). */
#nx-tag-studio .side {
  width: 400px; flex: 0 0 400px;
  background: var(--panel);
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
  width: 22px; height: 44px;
  border: 1px solid var(--line); background: var(--panel-2);
  color: var(--muted);
  font-size: 16px; line-height: 1;
  display: grid; place-items: center;
  z-index: 6;
}
#nx-tag-studio .handle:hover { color: var(--ink); background: var(--head); }
#nx-tag-studio .handle.l { left: 0; border-left: 0; border-radius: 0 8px 8px 0; }
#nx-tag-studio .handle.r {
  left: -22px; right: auto;
  border-right: 0; border-radius: 8px 0 0 8px;
  z-index: 13;
}

#nx-tag-studio .tabs {
  border-bottom: 1px solid var(--line);
  background: var(--panel-2);
}
/* One line that scrolls: the tabs (장면, the people, 말로 고치기), then ＋ 캐릭터 넣기 · +, then 삭제 (only with a
   person's tab open). It wrapped into two lines, tabs and buttons mixed. */
#nx-tag-studio .tabrow { display: flex; flex-wrap: nowrap; align-items: stretch; min-height: 32px; overflow-x: auto; scrollbar-width: none; }
#nx-tag-studio .tabrow::-webkit-scrollbar { display: none; }
#nx-tag-studio .tabscroll { display: contents; }
#nx-tag-studio #charTabsBar .tab { order: 1; }
#nx-tag-studio #tabsBar .tab[data-tab="llm"] { order: 2; }
#nx-tag-studio .tabrow .pick, #nx-tag-studio .tabrow .tabadd { order: 3; }
#nx-tag-studio #tabDelete { order: 4; margin-left: auto; color: var(--warn, #d5561c); }
#nx-tag-studio #tabDelete:disabled { display: none; }
#nx-tag-studio .personrow { align-items: center; margin-top: 2px; }
#nx-tag-studio .personrow .k { margin: 0; }
#nx-tag-studio .tab {
  height: 32px; padding: 0 8px;
  max-width: 11em;
  border: 0; border-right: 1px solid var(--line);
  background: transparent; color: var(--muted);
  display: flex; align-items: center; gap: 4px;
  flex: 0 0 auto;
}
#nx-tag-studio .tab .lab {
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
#nx-tag-studio .tab.on { background: var(--panel); color: var(--ink); box-shadow: inset 0 -2px 0 var(--accent); }
#nx-tag-studio .tabrow .pick { flex: 0 0 128px; min-width: 128px; padding: 3px 6px; }
#nx-tag-studio .tabrow .pick select { height: 26px; padding: 0 6px; font-size: 12px; }
#nx-tag-studio .tabadd {
  width: 34px; border: 0; border-left: 1px solid var(--line);
  background: transparent; color: var(--accent-text); font-size: 16px;
}

#nx-tag-studio .body { flex: 1; min-height: 0; overflow: auto; padding: 8px; display: flex; flex-direction: column; gap: 8px; }
#nx-tag-studio .body > * { flex: 0 0 auto; }

#nx-tag-studio .sec { border: 1px solid var(--line); border-radius: 11px; overflow: hidden; background: var(--panel-2); }
#nx-tag-studio .sec > .h {
  display: flex; align-items: center; gap: 6px;
  min-height: 36px;
  padding: 0 9px; background: var(--head);
  cursor: pointer; user-select: none;
}
#nx-tag-studio .sec > .h.static { cursor: default; }
#nx-tag-studio .sec > .h .name { font-weight: 650; font-size: 12px; white-space: nowrap; }
#nx-tag-studio .sec > .h .grow { flex: 1; min-width: 0; }
#nx-tag-studio .sec > .h .grow select { height: 26px; padding: 0 6px; font-size: 12px; }
#nx-tag-studio .sec > .h .arrow { color: var(--muted); font-size: 10px; transition: transform .18s ease; }
#nx-tag-studio .sec.fold > .h .arrow { transform: rotate(-90deg); }
#nx-tag-studio .sec > .c { padding: 9px; display: grid; gap: 8px; }
#nx-tag-studio .sec.fold > .c { display: none; }

#nx-tag-studio .k { display: grid; gap: 4px; font-size: 11px; color: var(--muted); }
#nx-tag-studio .g2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
#nx-tag-studio .costume-fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
#nx-tag-studio .costume-fields .k, #nx-tag-studio .costume-fields textarea { min-width: 0; }
#nx-tag-studio .g3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; }
#nx-tag-studio .inline { display: flex; align-items: center; gap: 6px; }
#nx-tag-studio .seed-row > button { flex: 0 0 auto; }
#nx-tag-studio .seed-row > input { flex: 1; width: 0; min-width: 0; }
#nx-tag-studio .seed-row > select { flex: 0 0 86px; width: 86px; padding: 0 6px; }
#nx-tag-studio .hint { color: var(--muted); font-size: 11px; }
#nx-tag-studio .quota {
  display: block; width: 100%; text-align: left;
  padding: 8px 10px; border-radius: 9px;
  border: 1px solid var(--line); background: var(--field);
  color: var(--ink); font-size: 11.5px; line-height: 1.45; white-space: pre-wrap;
}
#nx-tag-studio .quota:hover { border-color: var(--line-2); color: var(--ink); }
#nx-tag-studio .quota .qbar {
  display: block; margin-top: 7px; height: 7px; border-radius: 999px;
  background: rgba(255,255,255,.08); overflow: hidden;
}
#nx-tag-studio .quota .qbar i {
  display: block; height: 100%; border-radius: 999px;
  background: linear-gradient(90deg, var(--accent-2), var(--accent));
}
#nx-tag-studio .seg { display: flex; gap: 6px; }
#nx-tag-studio .seg button { flex: 1; height: 32px; border: 1px solid var(--line); background: var(--field); border-radius: 8px; color: var(--muted); }
#nx-tag-studio .seg button.on { background: var(--soft); border-color: var(--soft-line); color: var(--accent-text); }
#nx-tag-studio .chk { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); user-select: none; }
#nx-tag-studio .chk input { width: auto; height: auto; }
#nx-tag-studio textarea.t { min-height: 74px; font-size: 12px; }
#nx-tag-studio textarea.t.big { min-height: 108px; }

#nx-tag-studio .center { flex: 1; min-width: 0; position: relative; background: var(--stage); overflow: hidden; }
#nx-tag-studio .cbar {
  position: absolute; top: 10px; left: 50%; transform: translateX(-50%);
  display: flex; gap: 6px; padding: 5px;
  background: color-mix(in srgb, var(--panel) 86%, transparent); border: 1px solid var(--line);
  border-radius: 8px; backdrop-filter: blur(10px); z-index: 5;
  max-width: calc(100% - 20px); overflow: auto; scrollbar-width: none;
}
#nx-tag-studio .cbar::-webkit-scrollbar { display: none; }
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
#nx-tag-studio .foldbar {
  display: none;
  height: 36px;
  border: 0;
  border-bottom: 1px solid var(--line);
  background: var(--panel-2);
  color: var(--muted);
  font-size: 18px;
  line-height: 1;
}
#nx-tag-studio .rhead .hclose {
  display: none;
  width: 32px; height: 28px; padding: 0;
  font-size: 16px;
}
#nx-tag-studio .dot.auto { background: var(--line-2); color: var(--ink); box-shadow: none; }
#nx-tag-studio .dot.sel { background: var(--accent); color: var(--accent-ink); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 25%, transparent); }
#nx-tag-studio .readout {
  position: absolute; left: 10px; bottom: 10px; z-index: 5;
  display: flex; align-items: center; flex-wrap: wrap; gap: 4px; max-width: calc(100% - 20px); font-size: 9px; color: var(--ink);
  background: rgba(8,9,13,.12); border: 1px solid rgba(148,153,173,.06);
  padding: 1px 3px; border-radius: 3px;
  pointer-events: none;
}
#nx-tag-studio .peek {
  position: absolute; right: 28px; top: 48px; z-index: 10;
  width: min(360px, calc(100% - 48px)); max-height: calc(100% - 64px);
  overflow: auto;
  background: color-mix(in srgb, var(--panel) 52%, transparent); border: 1px solid var(--line);
  border-radius: 12px; padding: 10px; box-shadow: var(--shadow);
  backdrop-filter: blur(8px);
  display: none;
}
#nx-tag-studio .peek.on { display: block; }
#nx-tag-studio .peek h4 { margin: 0 0 6px; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
#nx-tag-studio .peek pre { margin: 0; white-space: pre-wrap; word-break: break-word; font-size: 11.5px; color: var(--ink); }

#nx-tag-studio .rhead {
  display: flex; align-items: center; justify-content: space-between;
  padding: 8px 10px; border-bottom: 1px solid var(--line);
  background: var(--panel-2); font-size: 12px; font-weight: 650;
}
#nx-tag-studio .count { background: var(--soft); border: 1px solid var(--soft-line); color: var(--accent-text); border-radius: 999px; font-size: 10px; padding: 1px 7px; }
#nx-tag-studio .hgrid { flex: 1; min-height: 0; overflow: auto; padding: 8px; display: grid; grid-template-columns: 1fr 1fr; grid-auto-rows: max-content; gap: 8px; align-content: start; }
#nx-tag-studio .hitem { position: relative; aspect-ratio: 1; border: 1px solid var(--line); border-radius: 9px; overflow: hidden; background: var(--field); cursor: pointer; }
#nx-tag-studio .hitem img { width: 100%; height: 100%; object-fit: cover; display: block; }
#nx-tag-studio .hitem.on { border-color: var(--accent-2); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 25%, transparent); }
#nx-tag-studio .hitem b { position: absolute; left: 5px; bottom: 4px; font-size: 10px; padding: 1px 5px; border-radius: 999px; background: rgba(8,9,13,.7); color: #f4f0e7; font-weight: 600; }
#nx-tag-studio .hitem .hdel {
  position: absolute; right: 4px; top: 4px; width: 24px; height: 24px; padding: 0;
  display: grid; place-items: center; border: 0; border-radius: 999px;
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
#nx-tag-studio .rfoot { padding: 8px; border-top: 1px solid var(--line); flex: 0 0 auto; background: var(--panel); }

#nx-tag-studio .floor { display: flex; flex-direction: column; background: var(--sunk); }
#nx-tag-studio .floor .tools {
  display: none;
  gap: 5px;
  padding: 6px 8px 0;
  overflow-x: auto;
  scrollbar-width: none;
}
#nx-tag-studio .floor .tools::-webkit-scrollbar { display: none; }
#nx-tag-studio .foot {
  display: flex; align-items: center; gap: 6px;
  padding: 7px 10px calc(7px + env(safe-area-inset-bottom));
  border-top: 1px solid var(--line); background: var(--sunk);
}
#nx-tag-studio .gen {
  flex: 1; height: 40px; border: 0; border-radius: 10px;
  background: var(--accent);
  color: var(--accent-ink); font-weight: 800; letter-spacing: .04em;
}
#nx-tag-studio .gen:active { transform: translateY(1px); }
#nx-tag-studio .foot .btn, #nx-tag-studio .gen {
  height: 40px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
  padding-top: 0;
  padding-bottom: 0;
}
#nx-tag-studio .foot .mobset { flex: 0 0 auto; }
#nx-tag-studio .loop {
  height: 40px; padding: 0 10px; font-size: 11px;
  flex-direction: column; line-height: 1.15; gap: 1px;
}
#nx-tag-studio .loop b { display: block; font-size: 12px; }

#nx-tag-studio .toast {
  position: fixed; left: 50%; bottom: 74px; transform: translateX(-50%);
  z-index: 60; max-width: min(92vw, 460px); text-align: center;
  background: var(--soft); border: 1px solid var(--soft-line); color: var(--ink);
  padding: 9px 14px; border-radius: 11px; font-size: 12.5px; box-shadow: var(--shadow);
}

#nx-tag-studio .foot .mobset { display: none; }

#nx-tag-studio .optstack { display: flex; flex-direction: column; gap: 6px; }
#nx-tag-studio .optbar { display: flex; align-items: stretch; gap: 6px; }
#nx-tag-studio .optcombo { display: flex; align-items: stretch; flex: 1; min-width: 0; }
#nx-tag-studio .optstack .optnote { width: 100%; height: 36px; }
#nx-tag-studio .optcombo input {
  flex: 1; min-width: 0; height: 36px;
  border-radius: 9px 0 0 9px; border-right: 0;
}
#nx-tag-studio .optcaret { position: relative; width: 36px; flex: 0 0 36px; }
#nx-tag-studio .optcaret span {
  position: absolute; inset: 0;
  display: grid; place-items: center;
  border: 1px solid var(--line); border-left: 0;
  border-radius: 0 9px 9px 0; background: var(--field); color: var(--ink);
  pointer-events: none; font-weight: 700;
}
#nx-tag-studio .optcaret select {
  position: absolute; inset: 0; opacity: 0; cursor: pointer;
  width: 100%; height: 100%; margin: 0; padding: 0; border: 0;
}
#nx-tag-studio .optbar .btn { height: 36px; }
#nx-tag-studio .optcaret button {
  position: absolute; inset: 0; opacity: 0; cursor: pointer;
  width: 100%; height: 100%; margin: 0; padding: 0; border: 0;
}
#nx-tag-studio .spop { position: fixed; inset: 0; z-index: 70; background: rgba(8,9,13,.35); }
#nx-tag-studio .spop-card {
  position: fixed; overflow-y: auto; padding: 8px;
  background: var(--panel); border: 1px solid var(--line-2); border-radius: 12px; box-shadow: var(--shadow);
}
#nx-tag-studio .stiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 6px; }
#nx-tag-studio .stile {
  position: relative; aspect-ratio: 1 / 1; padding: 0; overflow: hidden;
  border: 1px solid var(--line); border-radius: 10px; background: var(--field); color: var(--ink); cursor: pointer;
}
#nx-tag-studio .stile img, #nx-tag-studio .stile .noimg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
#nx-tag-studio .stile .noimg {
  display: grid; place-items: center; font-style: normal; font-size: 22px; color: var(--muted);
  background: linear-gradient(160deg, var(--panel-2), var(--field));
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
#nx-tag-studio .stile.add { border-style: dashed; }
#nx-tag-studio .stile.on { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); }
#nx-tag-studio .stile:hover { border-color: var(--line-2); }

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
  background: var(--panel); border: 1px solid var(--line-2);
  border-radius: 14px; padding: 16px; box-shadow: var(--shadow);
}
#nx-tag-studio .askbox p { margin: 0 0 14px; font-size: 14px; }
#nx-tag-studio .askbox .inline { justify-content: flex-end; }
#nx-tag-studio .askbox .btn { height: 36px; min-width: 72px; }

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
    height: 36px;
  }
  #nx-tag-studio .side:not(.right).collapsed .tabs,
  #nx-tag-studio .side:not(.right).collapsed .body { display: none; }
  #nx-tag-studio .foldbar { display: block; }
  #nx-tag-studio .right {
    position: absolute;
    top: 0; right: 0; bottom: 0;
    z-index: 12;
    width: 200px;
    height: auto;
    margin: 0;
    box-shadow: var(--shadow);
  }
  #nx-tag-studio .right.collapsed {
    transform: translateX(100%);
    margin-right: 0;
    pointer-events: none;
  }
  #nx-tag-studio .handle.r {
    display: grid;
    top: 8px;
    width: 28px;
    height: 40px;
    left: -28px;
    font-size: 18px;
  }
  #nx-tag-studio .right.collapsed .handle.r { display: none; }
  #nx-tag-studio .rhead .hclose { display: inline-grid; place-items: center; }
  #nx-tag-studio .floor .tools { display: flex; flex-wrap: wrap; overflow-x: visible; }
  /* Every tool in sight on a phone: they share the width (히스토리 was cut off past the edge). */
  #nx-tag-studio .floor .tools .btn { height: 36px; display: inline-flex; align-items: center; justify-content: center; flex: 1 0 auto; padding: 0 7px; font-size: 12px; white-space: nowrap; }
  #nx-tag-studio .floor .tools .loop { height: 36px; }
  #nx-tag-studio .peek { top: 8px; }
  #nx-tag-studio .foot { z-index: 8; border-top: 0; padding-top: 4px; }
  #nx-tag-studio .foot .btn.deskonly { display: none; }
  #nx-tag-studio .foot .mobset { display: inline-flex; align-items: center; justify-content: center; }
  #nx-tag-studio textarea.t { min-height: 160px; }
  #nx-tag-studio textarea.t.big { min-height: 220px; }
}
`;
}
