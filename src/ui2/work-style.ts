export const workStyle = `
.on-work { padding: 12px 14px; display: grid; gap: 8px; }
.on-work { container-type:inline-size; }
.on-work .on-line { display:flex; align-items:center; gap:8px; }
.on-work .on-input { position:relative; flex:1; min-width:0; }
.on-work .field { width:100%; max-width:none; height:42px; padding-right:40px; }
.on-work .on-clear { position:absolute; inset:1px 1px 1px auto; width:38px; color:var(--mute); display:grid; place-items:center; }
.on-work .on-clear[hidden] { display:none; }
.on-work .on-clear:hover { color:var(--text); }
.on-work .btn { flex:none; justify-content:center; height:42px; padding:0 12px; }
.on-work [data-wk="add"] {color:var(--accent-text);background:var(--accent-soft);}
.on-chips { display:flex; gap:6px; flex-wrap:wrap; }
.on-saved {min-width:0; margin:3px -14px -12px; border-top:1px solid var(--line);}
.on-chips:not(:empty) { margin:0 14px 12px; }
.on-chips.expanded { max-height:180px; overflow-y:auto; overscroll-behavior-y:contain; scrollbar-width:thin; scrollbar-color:var(--off) transparent; padding-right:4px; }
.on-more { display:flex; width:100%; align-items:center; justify-content:space-between; gap:6px; padding:11px 14px; text-align:left; color:var(--text); font-size:var(--f-s); }
.on-list-info {display:grid; gap:4px; line-height:1.4;}
.on-list-info > span { font-weight:600; font-size:var(--f-m); }
.on-list-info em { margin-left:3px; font-style:normal; color:var(--accent-text); }
.on-list-info small { font-size:var(--f-s); color:var(--mute); word-break:keep-all; }
.on-work .on-more:disabled { opacity:1; }
.on-more:disabled .on-toggle-label { color:var(--mute); }
.on-toggle-label { display:inline-flex; align-items:center; gap:4px; color:var(--accent-text); white-space:nowrap; }
.on-more:enabled:hover {background:var(--panel-2);}
.on-more[aria-expanded=false] .ic { transform:rotate(90deg); }
.on-more[aria-expanded=true] .ic { transform:rotate(-90deg); }
.on-chip { display:flex; align-items:center; gap:6px; max-width:100%; overflow-wrap:anywhere; color:var(--accent-text); background:var(--accent-soft); padding:8px 10px; border-radius:var(--r-ctl); font-size:var(--f-s); }
.on-chip .ic {flex:none;}
.on-work button:focus-visible,.on-choices button:focus-visible {outline:2px solid var(--accent); outline-offset:-2px;}
.on-work button:disabled,.on-apply:disabled { opacity:.52; cursor:default; }
.sheet.on-popup[open] { inset:auto 0 0; width:100%; margin:0 0 0 auto; padding:0; max-width:100%; height:60dvh; max-height:60dvh; color:var(--text); border:1px solid var(--line); border-bottom:none; border-radius:22px 22px 0 0; overflow:hidden; }
@media(min-width:900px){ .sheet.on-popup[open] { width:var(--sheet-w,460px); } }
.on-popup .on-main:not([hidden]) {display:flex;flex-direction:column;flex:1;min-height:0}
.on-popup [hidden] { display:none!important; }
.on-popup span.on-picture {display:grid;place-items:center;color:var(--mute);font-size:var(--f-s)}
.on-item .on-bottom {gap:4px;overflow-wrap:anywhere}
.on-item .on-check {flex:none}
.on-popup::backdrop { background:rgba(0,0,0,.42); }
.sheet.on-popup .body { flex:1 1 0; min-height:0; overscroll-behavior:contain; padding-bottom:14px; }
.on-popup .on-work { padding:2px 16px 12px; flex:none; }
.on-person .on-work {grid-template-columns:minmax(0,1fr)}
.on-series {display:flex;align-items:center;gap:6px;flex:1;min-width:0;min-height:34px;container-type:inline-size;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:thin;scrollbar-color:var(--line) transparent;color:var(--mute);font-size:var(--f-s);line-height:1.35;word-break:keep-all}
.on-series-chip,.on-series>.on-chip {display:flex;align-items:center;flex:none;border-radius:var(--r-ctl);background:var(--panel-2);color:var(--text);white-space:nowrap}
.on-series button {font-size:inherit;height:34px;border-radius:var(--r-ctl)}
.on-series-chip {max-width:100%;height:34px}
.on-series:not(.expanded) .on-series-chip:not(:only-child) {max-width:min(100%,clamp(102px,18cqi,154px))}
.on-series-name {min-width:0;text-overflow:ellipsis;white-space:nowrap;overflow:hidden;padding:0 3px 0 9px}
.on-series [data-remove] {flex:none;width:30px;display:grid;place-items:center;color:var(--mute)}
.on-series-chip:only-child,.on-series-chip:has([aria-pressed=true]),.on-series>.on-chip[aria-pressed=true] {background:var(--accent-soft);color:var(--accent-text)}
.on-series button:hover {color:var(--accent-text)}
.on-popup .on-work .on-tools.on-links {margin:0}
.on-popup .on-links .on-select {height:40px;padding:0 4px}
.on-series-head {display:flex;align-items:flex-start;gap:6px;min-width:0}
.on-series-head .on-more {display:flex;justify-content:flex-end;padding:0;height:34px;width:auto;flex:none;min-width:calc(3em + 20px)}
.on-series-head .on-clear-series {height:34px;padding:0 9px;color:var(--accent-text);white-space:nowrap}
.on-work .on-series.expanded {max-height:min(22dvh,170px);flex-wrap:wrap;overflow-y:auto;overscroll-behavior:contain}
.on-popup .on-work .btn.pri { width:42px; height:42px; padding:0; }
.on-popup .on-work .btn.pri svg {display:block;}
.on-popup .on-empty { margin:auto; text-align:center; padding:12px; color:var(--mute); font-size:var(--f-m); line-height:1.65; }
.on-popup .on-empty .ic { display:block; margin:0 auto 10px; }
.on-popup header, .on-popup footer {flex-shrink:0;}
.on-popup :focus-visible { outline:2px solid var(--accent); outline-offset:-2px; }
@media(prefers-reduced-motion:no-preference) {
  .sheet.on-popup[open] { animation:on-rise .2s ease-out; }
  @keyframes on-rise { from { transform: translateY(100%); } }
}
.on-selection { display:flex; flex:none; gap:10px; align-items:center; margin:0 16px 12px; min-width:0; font-size:var(--f-s); }
.on-selection b { color:var(--accent-text); flex:none; }
.on-selection .on-reset,.on-selection .on-all {flex:none;height:36px;padding:0 9px;justify-content:center}
.on-selection .on-reset {color:var(--accent-text);background:var(--accent-soft);font-variant-numeric:tabular-nums}
.on-selection .on-reset:disabled {opacity:1;background:transparent;padding:0}
.on-pending { flex:1; min-width:0; display:flex; gap:6px; height:38px; overflow-x:auto; align-items:center; color:var(--mute); scrollbar-width:thin; scrollbar-color:var(--line) transparent; }
.on-pending .on-chip { flex:none; max-width:none; white-space:nowrap; padding:6px 9px; }
.sheet.on-popup .body { container-type:inline-size; }
.on-choices { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; }
@container (min-width:400px) { .on-choices {grid-template-columns:repeat(3,minmax(0,1fr));} }
.on-choices .on-item { display:flex; flex-direction:column; align-items:stretch; text-align:left; min-width:0; border:1px solid var(--line); border-radius:var(--r-ctl); background:var(--panel); color:var(--text); gap:5px; padding:10px; }
.on-item .on-title { font-size:var(--f-m); font-weight:600; line-height:1.3; overflow-wrap:anywhere; }
.on-item small { font-size:var(--f-s); color:var(--mute); line-height:1.3; overflow-wrap:anywhere; }
.on-item .on-bottom { display:flex; align-items:center; justify-content:space-between; margin-top:auto; padding-top:3px; font-size:var(--f-s); color:var(--mute); }
.on-item .on-check { display:grid; place-items:center; height:18px; width:18px; border-radius:5px; border:1px solid var(--mute); }
.on-item[aria-pressed=true] { background:var(--accent-soft); border-color:var(--accent); }
.on-item[aria-pressed=true] .on-check { background:var(--accent); border-color:var(--accent); color:var(--accent-ink); }
.on-item[aria-pressed=true] small { color:var(--accent-text); }
.on-item[aria-pressed=false]:enabled svg {visibility:hidden;}
.on-item:disabled {opacity:.55; cursor:default;}
@media (hover:hover) { .on-item[aria-pressed=false]:enabled:hover { background:var(--panel-2); } }
@container (max-width:373px) {
  .on-work .btn {padding:0 8px;}
  .on-work .on-line {gap:5px;}
  .on-work .field {padding-right:32px;}
  .on-work .on-clear {width:32px;}
}
@container (max-width:308px) {
  .on-more { display:grid; grid-template-columns:1fr auto; gap:4px; }
  .on-list-info { display:contents; }
  .on-list-info small { grid-column:1/-1; grid-row:2; }
  .on-toggle-label { grid-column:2; grid-row:1; }
  .on-work .on-line button {font-size:13px;}
  .on-work .btn {padding:0 7px;}
}




.sheet.on-popup.on-person[open]{height:86dvh;max-height:86dvh}
.on-popup .on-tools {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));flex:none;gap:6px;margin:0 14px 8px;container-type:inline-size}
.on-tools .qtog {position:relative;height:40px;padding:0 3px;cursor:pointer}
.on-tools .qtog input {position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:inherit}
.on-tools .qtog:has(:disabled) {opacity:.5;cursor:default}
.on-tools .qtog:has(:focus-visible) {outline:2px solid var(--accent);outline-offset:2px}
@container (max-width:409px) {
  .on-tools .qtog {font-size:12px;gap:3px;white-space:normal;word-break:keep-all;line-height:1.25;text-align:center}
}
.on-popup .on-hint {color:var(--mute);font-size:var(--f-s);line-height:1.45;margin:0 16px 8px;overflow-wrap:anywhere}
.on-popup .on-hint:empty {display:none}
.on-popup .on-hint.error {color:var(--warn)}
.on-popup .on-picture {display:block;width:100%;aspect-ratio:1;object-fit:contain;border-radius:8px;background:var(--panel-2)}
.on-popup .on-person-grid .on-item {padding:7px}
.on-popup .on-pending .on-chip {cursor:pointer}
.on-popup .on-extra {color:var(--mute);font-size:var(--f-s);padding:4px 16px 8px}
.on-popup .on-extra label {display:flex;align-items:center;gap:6px;min-height:32px}
.on-popup .on-extra input {accent-color:var(--accent)}
.on-popup .on-extra summary {cursor:pointer}
.on-popup .on-config {padding:0 16px 14px;overflow:auto;flex:1;overscroll-behavior:contain}
.on-config p {font-size:var(--f-s);line-height:1.6;color:var(--mute)}
.on-config .btn {margin-bottom:6px}
.on-popup .on-config label {display:flex;align-items:center;gap:6px;margin:10px 0}
.on-popup .on-config a {color:var(--accent-text)}
.on-popup .on-counts {color:var(--mute);font-size:var(--f-s)}
.on-popup .on-line .on-label {font-size:var(--f-s);color:var(--mute)}
.on-popup .on-line .btn:disabled {opacity:.55}
.on-popup .on-line .on-text {width:auto;padding:0 10px}
.on-popup footer button:disabled {opacity:.45}
.on-popup .body {overflow-anchor:none}
.on-item .on-gap {font-size:var(--f-s);color:var(--accent-text);overflow-wrap:anywhere;text-align:left}
.sheet.on-popup.on-ask[open] {height:auto;max-height:80dvh;transition:none;transform:none;}
.sheet.on-popup.on-ask .body {flex:0 1 auto;min-height:0;overflow-y:auto;container-type:normal;overflow-wrap:anywhere;}
.on-ask > header,.on-ask > footer {flex:none}
.on-ask .on-missing span {min-width:0}
.on-ask footer .btn {min-width:0;justify-content:center;flex:1}
.on-ask footer .btn.pri {flex:1}
.on-config details > summary {padding:12px 0;cursor:pointer;color:var(--mute)}
.on-ask label {display:flex;align-items:center;gap:6px;min-height:38px;cursor:pointer;font-size:var(--f-s)}
.on-ask input {accent-color:var(--accent)}
.on-ask p {margin:8px 0 14px;color:var(--mute);line-height:1.5}
.on-missing {display:flex;gap:12px;align-items:center;justify-content:space-between;padding:10px 0;border-top:1px solid var(--line);overflow-wrap:anywhere}
.on-missing small {color:var(--accent-text);flex:none}
.on-config hr {border:0;border-top:1px solid var(--line);margin:10px 0}
.on-page {display:flex;flex-direction:column;flex:1;min-height:0;min-width:0}
.on-page .body {min-height:0;overscroll-behavior:contain;padding-bottom:14px}
.on-page .on-person-grid .loretile {padding:10px 12px}
.on-page .loretile .check {z-index:1}
.on-page .loretile .on-gap {color:var(--accent-text);margin-top:auto}
.on-page .loretile span.on-picture {white-space:normal}
.on-page .loretile .on-picture {margin-bottom:4px}
.on-page footer button {justify-content:center}
.on-person-tile {position:relative;min-width:0;display:flex}
.on-popup .on-person-grid .on-person-tile > .on-item {width:100%;padding-bottom:37px}
.on-person-tile > button:not(.on-item) {position:absolute;bottom:2px;height:34px;min-width:36px;display:flex;align-items:center;justify-content:center;gap:4px;border-radius:10px;color:var(--mute);font-size:12px}
.on-person-tile .on-hanger {left:3px;padding:0 7px}
.on-person-tile .on-tag-copy {right:2px}
.on-popup .on-tag-link {display:grid;place-items:center;width:36px;height:32px;border-radius:10px;color:var(--mute);text-decoration:none;cursor:pointer;-webkit-touch-callout:default}
.on-person-tile .on-tag-link {position:absolute;right:2px;bottom:38px;z-index:2}
.on-portraits .on-person-tile .on-tag-link {right:4px;bottom:38px;color:white;background:#0006}
.on-closet .closet-tools .on-tag-link {width:28px;height:28px;border-radius:8px;background:#000a;color:white}
.on-popup .on-tag-link:is(:hover,:focus-visible) {color:var(--accent-ink);background:var(--accent)}
.on-person-tile .on-item[aria-pressed=true] ~ .on-hanger,.on-person-tile > button:not(.on-item):hover {color:var(--accent-text);background:var(--accent-soft)}
.on-closet .on-selection small {flex:1;color:var(--mute);line-height:1.4}
.on-closet .on-selection .btn {flex:none}
.on-closet .grid.tiles.closet {grid-template-columns:repeat(auto-fill,minmax(min(106px,100%),1fr));gap:8px}
.on-closet .item:not(.on) .badge {border:2px solid var(--mute);background:var(--bg)}
.on-closet .item .badge {display:grid;place-items:center;width:21px;height:21px;padding:0;border-radius:50%}
.on-closet .closet-entry {isolation:isolate}
.on-closet .item.on .pic,.on-portraits .on-item.on:not(:focus-visible) {outline:none}
/* The photo, fade and corner controls are separate layers. Paint selection over all of them. */
.on-closet .closet-entry:has(> .item[aria-pressed=true])::after,
.on-portraits .on-person-tile:has(> .on-item[aria-pressed=true])::after {
  content:"";position:absolute;inset:0;z-index:3;pointer-events:none;border-radius:14px;
  box-shadow:inset 0 0 0 3px var(--accent),inset 0 0 0 4px #0006;
}
.on-closet .item > b:last-child {white-space:normal;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.on-closet .item[aria-disabled=true] {cursor:default}
.on-closet .grid.tiles.closet,.on-popup .on-person-grid.on-portraits {display:grid;grid-template-columns:repeat(auto-fill,minmax(min(112px,100%),1fr));gap:8px}
.on-closet .grid.tiles.closet .pic.word {font-size:12px;line-height:1.3}
.on-closet .item .badge,.on-portraits .on-tick {box-shadow:0 1px 4px #0007}
.on-portraits .on-person-tile {aspect-ratio:3/4;isolation:isolate;container-type:inline-size}
.on-popup .on-person-grid.on-portraits .on-person-tile > .on-item {
  position:absolute;inset:0;height:100%;min-height:0;padding:0;border:0;border-radius:14px;overflow:hidden;
  display:block;text-align:left;background:var(--panel-2);color:white;
}
.on-popup .on-portraits .on-item .on-picture {
  position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:top center;margin:0;
  border-radius:0;white-space:normal;text-align:center;font-size:12px;line-height:1.3;color:var(--mute);
}
.on-popup .on-portraits .on-item span.on-picture {display:grid;place-items:center;padding-bottom:26px}
.on-portraits .on-item::after {content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(transparent 0%,rgba(0,0,0,.1) 20%,rgba(0,0,0,.8) 62%,rgba(0,0,0,.9)) bottom/100% 102px no-repeat}
.on-portraits .on-tick {position:absolute;right:7px;top:7px;width:21px;height:21px;display:grid;place-items:center;border-radius:50%;background:#18140c99;border:2px solid #fffd;z-index:1}
.on-portraits [aria-pressed=true] .on-tick {background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.on-portraits .on-caption,.on-portraits .on-work-name {position:absolute;z-index:1;left:8px;right:42px;bottom:37px;text-shadow:0 1px 3px #000}
.on-portraits .on-item .on-caption > *,.on-portraits .on-work-name {display:block;padding:0;font-size:13px;line-height:17px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:white}
.on-portraits .on-item .on-caption small {color:#ffc096;font-size:11px;line-height:15px}
.on-portraits .on-work-name {bottom:10px;right:38px;color:#eee;font-size:11px}
.on-portraits .on-person-tile:has(.on-hanger) .on-work-name {left:62px}
@container (max-width:146px){.on-portraits .on-person-tile:has(.on-hanger) .on-work-name {display:none}}
.on-portraits .on-item .on-absent {position:absolute;top:6px;left:5px;max-width:calc(100% - 37px);padding:3px 5px;border-radius:6px;background:#160f0cbb;color:#ffbf96;font-size:10px;line-height:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.on-portraits .on-person-tile > button:not(.on-item) {z-index:2;color:white;background:#0003;bottom:4px;height:32px}
.on-portraits .on-person-tile .on-tag-copy {right:4px}
.on-portraits .on-person-tile .on-hanger {left:4px}
.on-portraits .on-person-tile > button:not(.on-item):hover,.on-portraits .on-person-tile [aria-pressed=true] ~ .on-hanger {background:var(--accent);color:var(--accent-ink)}
.sheet.on-popup.on-review[open] {height:82dvh;max-height:90dvh}
.on-review header b {min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.on-review footer .btn {flex:1;justify-content:center}
.on-review-grid {display:grid;grid-template-columns:repeat(auto-fill,minmax(min(120px,100%),1fr));gap:8px}
.on-review-tile {border-radius:14px;overflow:hidden;min-width:0;background:var(--panel-2)}
.on-review-tile .review-open {position:relative;display:flex;flex-direction:column;justify-content:flex-end;text-align:left;width:100%;aspect-ratio:1.1;min-height:100px;padding:8px;background-size:cover;background-position:top center;color:white;isolation:isolate}
.review-open::before {content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(transparent,#000c)}
.review-open b,.review-open span,.review-open small {max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:13px}
.review-open span {font-size:11px;color:#ffc096}
.review-open small {margin-bottom:auto;color:#ffcfad;background:#1f150fda;border-radius:6px;padding:3px 5px;font-size:11px}
.review-open small:empty {display:none}
.on-review-tile > div {display:grid;grid-template-columns:1fr 1fr;gap:3px;padding:4px}
.on-review-tile .qtog {min-height:34px;padding:0;gap:3px;font-size:12px}
.on-review .on-edit-tags {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-content:start;gap:10px}
.on-edit-tags label {display:grid;gap:5px;font-size:12px;color:var(--mute);min-width:0}
.on-edit-tags textarea {width:100%;min-width:0;min-height:66px;padding:8px;resize:vertical;font:inherit;font-size:14px;background:var(--panel-2);border:1px solid var(--line);border-radius:10px;color:var(--text)}
.on-edit-tags .from-ai {color:var(--accent-text)}
.on-edit-tags .from-ai textarea {border-color:var(--accent)}
@media (max-height:570px) { .sheet.on-popup[open] {height:95dvh;max-height:95dvh} .on-popup header {padding:6px 12px} .on-popup .on-selection {margin-bottom:4px} }
`;
