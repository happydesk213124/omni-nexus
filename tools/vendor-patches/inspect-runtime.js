showFullscreen = async (f) => {
  const { fullscreen } = await nxEnsureInspectSurface();
  if (f._nxImage) {
    if (nxInspectMirroredImage === f._nxImage) return;
    const previous = nxInspectMirroredImage;
    await fullscreen.setInnerHTML("");
    nxInspectMirroredImage = null;
    await nxDropInspectImage(previous);
    await fullscreen.appendChild(f._nxImage);
    nxInspectMirroredImage = f._nxImage;
    nxInspectImageHtml = "";
    return;
  }
  // A step to another picture of the message (inspect-pictures.js): the one on show stays until the other is copied
  // in, with no ring between. The step lifts _nxKeep when the copy is slow to come, and the ring turns then.
  if (f._nxKeep && f._nxAssetLoading && !f._nxInspectError && (nxInspectMirroredImage || nxInspectImageHtml)) return;
  const src = typeof f?.image_url === "string" && /^(data:image\/|blob:|https?:\/\/)/.test(f.image_url)
    ? f.image_url : f._nxAssetLoading || f._nxInspectError ? "" : Ie(f);
  const html = src
    ? `<img src="${h(src)}" style="display:block;max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;background:transparent" alt="전체 화면 이미지">`
    // While the picture comes: a turning ring where it will be (the buttons are up already); an error in words.
    : f._nxInspectError
      ? `<div role="status" style="color:#e8eef8;font:14px Segoe UI,sans-serif">${h(f._nxInspectError)}</div>`
      : `<div role="status" aria-label="이미지 불러오는 중" style="width:34px;height:34px;box-sizing:border-box;border-radius:50%;border:3px solid rgba(255,255,255,.18);border-top-color:#fff;animation:nxInspectSpin .8s linear infinite"></div>`;
  if (nxInspectImageHtml !== html) {
    await fullscreen.setInnerHTML(html);
    nxInspectImageHtml = html;
    const previous = nxInspectMirroredImage;
    nxInspectMirroredImage = null;
    await nxDropInspectImage(previous);
  }
}, nxHideInspectQueued = () => {
  // Hide writes join the same serialized queue as paints: a rapid close→open
  // lands hide-then-show. A newer open can claim its card before this task
  // runs, so restore that card after hiding or its live() check would fail.
  const hideGen = t._inspectGen;
  const task = nxInspectPaint.then(async () => {
    // pictureRect: where the picture stood is no longer where one stands (a press on it is told from it).
    // message: the pictures of the message it was in are read again at the next opening (inspect-pictures.js).
    const left = nxInspectShell?.messageLeft;
    if(nxInspectShell){clearTimeout(nxInspectShell.historyTouchTimer);nxInspectShell.historyTouchTimer=null;nxInspectShell.historyHover=false;nxInspectShell.pictureRect=null;nxInspectShell.message=null;nxInspectShell.messageReading=null;nxInspectShell.messageLeft=null;nxInspectShell.messageStep=null;}
    const { root, fullscreen, actionMenu } = await nxEnsureInspectSurface();
    await fullscreen.setAttribute('x-inray-touch','0');
    await root.setStyleAttribute("display:none");
    await fullscreen.setStyleAttribute("display:none");
    await fullscreen.setInnerHTML("");
    nxInspectImageHtml = "";
    const previous = nxInspectMirroredImage;
    nxInspectMirroredImage = null;
    await nxDropInspectImage(previous);
    await actionMenu.setStyleAttribute("display:none");
    // A newer open that claimed the surface while this ran keeps its card and its buttons: its paint, queued behind
    // this, shows it. (The card as it stood when this began was put back instead, and an open that came in the middle
    // was then no longer the one on show: its paint stood aside, and 크게보기 was open with nothing on screen.)
    if (t._inspectGen === hideGen) {
      actionCard = null; inspectZones = []; inspectSheetEl = null;
      t._nxHostInspectOpen = false;
      await nxFloatShow();
      omniInspectMessageLeave(left);
    }
  });
  nxInspectPaint = task.catch(() => {});
  return task;
}, nxInspectWire = async zones => {
  const input = globalThis.__OMNI_INPUT__;
  if (!input) return [];
  return Promise.all(zones.map(zone => input.listen(zone.el, "click", async () => {
    if (!inspectOpen || t.uiOpen || (Date.now() < inspectGuardUntil && zone.act !== "close")) return;
    if (zone.dir) return omniInspectNavPress(zone);
    if (inspectZones.includes(zone)) await runInspectAction(zone.act, actionCard, zone.charI ?? -1);
  })));
}, nxEnsureInspectSheet = async () => {
  const { root: o, doc: e, actionMenu } = await nxEnsureInspectSurface();
  if (nxInspectShell) return nxInspectShell;
  if (nxInspectBuild) return nxInspectBuild;
  nxInspectBuild = (async () => {
    // A local style node avoids a CSS runtime import emitting top-level names
    // into the module scope shared with the frozen UI.
    if (!t._nxInspectSpinCss) {
      try {
        const spinCss = await H(e, "style", { text: "@keyframes nxInspectSpin{to{transform:rotate(360deg)}}" + (globalThis.__INLAY_VIEWER_CORE__?.imageHistoryCss?.() || '') });
        await o.appendChild(spinCss);
        t._nxInspectSpinCss = !0;
      } catch {}
    }
    // Two fixed chip rows prevent roster completion from resizing the image.
    const rowStyle = "display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;pointer-events:auto;";
    const [sheet, chipRow, castRow, actRow, closeRow, status] = await Promise.all([
      // The deck's panel (float-viewer-style.js nxFloatTheme): the reader's theme and tint, with what this sheet always had as the fallback.
      H(e, "div", { style: (typeof nxFloatTheme === 'function' ? nxFloatTheme() : '') + "position:relative;width:min(440px,100%);box-sizing:border-box;flex-shrink:0;background:var(--nx-panel,rgba(18,22,32,.9));color:var(--nx-text,#fff);border:1px solid var(--nx-line,rgba(255,255,255,.14));border-radius:18px;padding:10px 6px 4px;display:grid;gap:8px;pointer-events:auto;" }),
      // The cast's chips between ‹ and ›: the two stand over the first and the last button of the row below.
      H(e, "div", { style: "display:grid;grid-template-columns:44px minmax(0,1fr) 44px;gap:4px;align-items:start;pointer-events:auto;height:72px;min-height:72px;" }), H(e, "div", { style: rowStyle + "width:100%;height:72px;min-height:72px;overflow:auto;align-content:flex-start;" }),
      H(e, "div", { style: "display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:3px;" }), H(e, "div", { style: "position:relative;display:flex;min-width:0;" }),
      H(e, "div", { style: "position:absolute;inset:10px 10px auto;pointer-events:none;color:var(--nx-mute,#cbd5e1);text-align:center;font:12px Segoe UI,sans-serif;" })
    ]);
    const chipStyle = "border:0;border-radius:999px;padding:7px 11px;font:700 11px/18px Segoe UI,sans-serif;height:32px;box-sizing:border-box;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;touch-action:manipulation;pointer-events:auto";
    const actStyle = "width:100%;min-width:0;height:48px;box-sizing:border-box;border:0;border-radius:10px;padding:0 2px;font:600 10px/1.2 system-ui,sans-serif;letter-spacing:-.2px;white-space:nowrap;touch-action:manipulation;pointer-events:auto;transition:background .15s";
    const spinShow = "position:absolute;top:-19px;right:4px;width:10px;height:10px;box-sizing:border-box;border-radius:50%;border:2px solid rgba(255,255,255,.25);border-top-color:#fff;animation:nxInspectSpin .8s linear infinite;pointer-events:none";
    const spinHide = spinShow + ";visibility:hidden";
    // Cast-loading indicator sits above 닫기: a small spinner with no
    // layout shift, instead of a full-width status row.
    const spinner = await H(e, "div", { style: spinHide });
    await closeRow.appendChild(spinner);
    // A button at rest: no box of its own, the deck's quiet colour (lit, the favourite takes the accent).
    const actRest = "background:transparent;color:var(--nx-mute,#cbd5e1)";
    const specs = [
      [actRow, "⚛️", "retag", `${actStyle};${actRest}`],
      // ⭐ where 🔃 (the whole message again) was: that one is in the chat's own row, and a favourite is this picture's.
      [actRow, "⭐", "fav", `${actStyle};${actRest}`],
      [actRow, "🎲", "reroll", `${actStyle};${actRest}`],
      [actRow, "🔮", "base", `${actStyle};${actRest}`],
      [actRow, "🆙", "upscale", `${actStyle};${actRest}`],
      [closeRow, "닫기", "close", `${actStyle};${actRest}`]
    ];
    const buttons = await Promise.all(specs.map(([, text, , style]) => H(e, "button", { text, style })));
    const names = ['태그 생성','즐겨찾기','이 이미지 리롤','샷 태그 수정','PNG 원본 · 업스케일','닫기'];
    // What each shows: a line icon over its everyday name (the deck's buttons), the full name read out.
    const short = ['태그 생성','즐겨찾기','리롤','샷 태그','원본','닫기'];
    const paths = ['M4 4h8l8 8-8 8-8-8z M8 8h.01','M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z','M20 11a8 8 0 1 0-2.3 6 M20 4v7h-7','M4 20h4L19 9l-4-4L4 16z M13 7l4 4','M13 3L5 14h6l-1 7 8-11h-6z','M6 6l12 12 M18 6L6 18'];
    const icon = d => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="display:block;pointer-events:none"><path d="${d}"/></svg>`;
    await Promise.all(buttons.map((button, i) => button.setInnerHTML(`<span data-inray-inspect-action="1" role="img" aria-label="${names[i]}" style="display:grid;justify-items:center;gap:3px;pointer-events:none">${icon(paths[i])}<span>${short[i]}</span></span>`)));
    // Keep action identity beside its node for coordinate hit testing.
    await Promise.all(buttons.map((button, i) => specs[i][0].appendChild(button)));
    // ‹ ›: the picture before and after this one in its message (inspect-pictures.js omniInspectMessageStep). On the
    // chips' line (a chip is 32px tall, these 44: lifted by the difference's half). Faint until there is a picture
    // that way (omniInspectNavPaint).
    const navStyle = "width:44px;height:44px;margin-top:-6px;box-sizing:border-box;border:0;border-radius:10px;padding:0;display:grid;place-items:center;touch-action:manipulation;pointer-events:auto;transition:background .15s,opacity .15s;background:transparent;color:var(--nx-text,#e8eef8);opacity:.28";
    const navs = await Promise.all([['이전 그림', 'M15 5l-7 7 7 7'], ['다음 그림', 'M9 5l7 7-7 7']].map(async ([name, d]) => {
      const button = await H(e, "button", { style: navStyle });
      await button.setInnerHTML(`<span data-inray-inspect-nav="1" role="img" aria-label="${name}" style="display:block;pointer-events:none"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block;pointer-events:none"><path d="${d}"/></svg></span>`);
      return button;
    }));
    await chipRow.appendChild(navs[0]);
    await chipRow.appendChild(castRow);
    await chipRow.appendChild(navs[1]);
    // Close keeps its loading indicator beside the generation actions.
    await actRow.appendChild(closeRow);
    await Promise.all([chipRow, status, actRow].map(row => sheet.appendChild(row)));
    await actionMenu.appendChild(sheet);
    nxInspectShell = { sheet, castRow, status, chipStyle, charKey: "", statusText: "", charZones: [], favBtn: buttons[1], actStyle, favShown: "",
      spinner, spinShow, spinHide, spinOn: false,
      navZones: navs.map((el, i) => ({ el, dir: i ? 1 : -1 })), navShown: "false,false",
      zones: buttons.map((el, i) => ({ el, act: specs[i][2], charI: -1 })) };
    await nxInspectWire([...nxInspectShell.zones, ...nxInspectShell.navZones]);
    return nxInspectShell;
  })();
  try { return await nxInspectBuild; } finally { nxInspectBuild = null; }
}, nxPaintInspect = (f, gen, opening) => {
  const snapshot = { ...f, characters: (f.characters || []).map(row => ({ ...row })) };
  const live = () => inspectOpen && actionCard === f && t._inspectGen === gen && !t.uiOpen;
  const task = nxInspectPaint.then(async () => {
    if (!live()) return;
    const { root, fullscreen, actionMenu, doc: e } = await nxEnsureInspectSurface();
    const building = nxEnsureInspectSheet();
    // Attach a handler immediately while the image paint is still pending.
    building.catch(() => {});
    const shell = await building;
    if (!live()) return;
    // Mount the complete reserved layout before showing any image.
    if (opening) {
      // One round of host writes, not four in a row: the layer, the picture's place and the buttons show together.
      await Promise.all([
        root.setStyleAttribute("position:fixed;inset:0;z-index:100003;display:grid;grid-template-rows:minmax(0,1fr) auto;background:rgba(0,0,0,.92);"),
        fullscreen.setStyleAttribute("position:relative;display:flex;min-width:0;min-height:0;pointer-events:auto;align-items:center;justify-content:center;padding:12px 12px 4px;box-sizing:border-box;"),
        typeof fullscreen.setAttribute === 'function' ? fullscreen.setAttribute('x-inray-history-host','1') : null,
        actionMenu.setStyleAttribute("display:flex;max-height:65dvh;overflow:auto;pointer-events:auto;background:transparent;align-items:flex-start;justify-content:center;padding:4px 10px max(10px,env(safe-area-inset-bottom));box-sizing:border-box;"),
      ]);
    }
    if (!live()) return;
    await showFullscreen(snapshot);
    if (!live()) return;
    inspectSheetEl = shell.sheet;
    inspectZones = shell.zones;
    // Make close/actions usable before slower character-button updates finish.
    if (!live()) return;
    const chars = snapshot.characters;
    const key = JSON.stringify(chars.map(row => [row.cast_id || "", row.name || ""]));
    if (key !== shell.charKey) {
      await Promise.allSettled((shell.charStops || []).map(stop => stop()));
      shell.charStops = [];
      await shell.castRow.setInnerHTML("");
      shell.charKey = ""; shell.charZones = [];
      if (!live()) return;
      const buttons = await Promise.all(chars.map((row, i) => H(e, "button", {
        text: `c${i + 1}${row.name ? `·${w(row.name, 40)}` : ""}`,
        style: `${shell.chipStyle};background:var(--nx-panel2,rgba(255,255,255,.06));color:var(--nx-text,#e8eef8);border:1px solid var(--nx-line,rgba(255,255,255,.14))`
      })));
      if (!live()) return;
      await Promise.all(buttons.map(button => shell.castRow.appendChild(button)));
      shell.charZones = buttons.map((el, charI) => ({ el, act: "char", charI }));
      shell.charStops = await nxInspectWire(shell.charZones);
      shell.charKey = key;
    }
    if (!live()) return;
    inspectZones = [...shell.zones, ...shell.charZones];
    // The favourites list is chat-image-actions.js's, which rides beside the history runtime.
    if (typeof omniFavoriteIds === 'function') void nxPaintInspectFav(shell, snapshot.id, live).catch(error => y('warn', 'inspect.favorite', String(error)));
    void omniInspectHistoryPaint(snapshot, fullscreen, live).catch(error=>y('warn','inspect.history',String(error)));
    // Cast names load behind the open sheet: a spinner above 닫기, never a
    // full-width "불러오는 중" row. Only hard errors keep the status line.
    const spin = !!snapshot._nxCastLoading && !snapshot._nxCastError;
    if (spin !== shell.spinOn) { await shell.spinner.setStyleAttribute(spin ? shell.spinShow : shell.spinHide); shell.spinOn = spin; }
    const text = snapshot._nxCastError || "";
    if (text !== shell.statusText) { await shell.status.setTextContent(text); shell.statusText = text; }
  });
  // Serialize display writes only, never network reads; obsolete paints cannot
  // replace a newer image or make a closed sheet visible again.
  nxInspectPaint = task.catch(() => {});
  return task;
}, nxPaintInspectFav = async (shell, id, live) => {
  // ⭐ lit when this picture is a favourite of 이미지 탐색, grey when it is not.
  if (!shell?.favBtn || !id) return;
  const on = (await omniFavoriteIds()).has(String(id));
  if (live && !live()) return;
  shell.favOn = on;
  const style = shell.actStyle + (on ? ";background:var(--nx-accent-soft,rgba(251,191,36,.3));color:var(--nx-accent-text,#fbbf24)" : ";background:transparent;color:var(--nx-mute,#cbd5e1)");
  if (style !== shell.favShown) { await shell.favBtn.setStyleAttribute(style); shell.favShown = style; }
}, nxInspectFavorite = async (card) => {
  // The sheet's tap reaches here by its click and by the chat's press both: one toggle per tap, not two that cancel.
  if (!card?.id || Date.now() - nxInspectFavAt < 600) return;
  nxInspectFavAt = Date.now();
  try {
    await omniToggleFavorite(String(card.id));
    await nxPaintInspectFav(nxInspectShell, card.id);
  } catch (error) { Pe("즐겨찾기", error); }
}, updateStickyInspect = async (f) => {
  if (!inspectOpen || actionCard !== f || t.uiOpen) return;
  return nxPaintInspect(f, t._inspectGen, false);
}, showStickyInspect = async (f) => {
  if (!f || t.uiOpen) return;
  const gen = t._inspectGen = (t._inspectGen || 0) + 1;
  // Pointed at another picture while open (a step), its own buttons go on taking a press: they act on the card on
  // show, whichever it is. Only a fresh opening starts with none until it has painted.
  const again = inspectOpen && !!nxInspectShell?.zones;
  if (!again && typeof omniFavIds !== 'undefined') omniFavIds=null;
  actionCard = f; inspectOpen = true; pendingSheetHit = null;
  t._nxHostInspectOpen = true;
  // 크게보기 sits above the floating viewer, so the viewer stays drawn beneath it and only stops working. It is told
  // while the sheet paints, not before: the sheet covers it either way, and the open is not held up by it.
  const pausing = nxFloatPause().catch(() => {});
  inspectGuardUntil = Date.now() + 400; inspectZones = again ? [...nxInspectShell.zones] : []; inspectSheetEl = null;
  hidePressFill().catch(() => {});
  const painted = nxPaintInspect(f, gen, true);
  await pausing;
  return painted;
},
