nxEnsureInspectSurface = async () => {
  if (nxInspectSurface) return nxInspectSurface;
  if (nxInspectSurfaceBuild) return nxInspectSurfaceBuild;
  nxInspectSurfaceBuild = (async () => {
    const root = await H(e, "div", {style: "position:fixed;inset:0;z-index:100003;display:none;"});
    const fullscreen = await H(e, "div", {style: "display:none"});
    const actionMenu = await H(e, "div", {style: "display:none"});
    await root.appendChild(fullscreen);
    await root.appendChild(actionMenu);
    await o.appendChild(root);
    // The chat gesture listener can be blocked while this surface is open.
    // Own the next press here so the opener guard cannot swallow backdrop taps.
    await root.addEventListener("pointerdown", () => {
      if(inspectOpen && !t.uiOpen)nxInspectOpeningPointer=null;
    });
    // Buttons own their clicks. The surface only handles the picture and backdrop.
    await root.addEventListener("click", async event => {
      if (!inspectOpen || t.uiOpen || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
      const gen = t._inspectGen, card = actionCard;
      const openingClick = Date.now() < inspectGuardUntil;
      // Still the 크게보기 this press landed on. A step to another picture of the message (inspect-pictures.js) points
      // the surface at a new card while it stays open, a moment after its press (the chat is scrolled first): a press
      // on its way to a button meanwhile is still that button's, for the picture now on show. (Told by the card alone,
      // such a press was dropped, 닫기's too.)
      const live = () => inspectOpen && !t.uiOpen && (card === actionCard ? gen === t._inspectGen : !!card && omniInspectStepped(card) === actionCard);
      try {
        const x = event.clientX, y = event.clientY;
        // ‹ › at the two ends of the bar (inspect-runtime.js): the message's picture before or after this one. No part
        // of the picture itself is a button. Heard here and nowhere else (the chat's own press path does not know these
        // two), so a tap is one step, never two. Asked along with the surface itself: one answer's wait for all three.
        const direct = globalThis.__OMNI_INPUT__;
        if (direct && (!direct.accept() || openingClick)) return;
        const nav = direct ? [] : nxInspectShell?.navZones || [];
        const [onRoot, ...onNav] = await Promise.all([hitEl(root, x, y), ...nav.map(zone => hitEl(zone.el, x, y))]);
        if (onNav.includes(true)) {
          // (What goes wrong in it is said by the catch below: `y` here is the press's own height.)
          if (inspectOpen && !t.uiOpen && !openingClick) await omniInspectNavPress(nav[onNav.indexOf(true)]);
          return;
        }
        if (!onRoot) {
          // Shown, it covers the whole screen: a click outside it means it is "open" with nothing on
          // screen (its paint failed, or it was hidden), holding every chat button and the floating viewer.
          if (live() && Date.now() > inspectGuardUntil + 2600) await runInspectAction("close", actionCard, -1);
          return;
        }
        if (!live()) return;
        for (const zone of direct ? [] : inspectZones) {
          if (await hitEl(zone.el, x, y)) {
            if (live() && (!openingClick || zone.act === "close")) await runInspectAction(zone.act, actionCard, zone.charI ?? -1);
            return;
          }
          if (!live()) return;
        }
        if (nxInspectShell && await hitEl(nxInspectShell.sheet, x, y)) return;
        // A finger on the picture shows its counts; a failure to show them is no reason for the press to stop here.
        if (await omniInspectHistoryTouch(event).catch(() => false)) return;
        if (nxInspectMirroredImage && await hitEl(nxInspectMirroredImage, x, y)) return;
        // Between two pictures of a step the copy on show is not yet the mirrored one: a press where the picture
        // stands is the picture's too, never the ground's that closes.
        if (omniInspectOnPicture(x, y)) return;
        if (live() && !openingClick) await runInspectAction("close", actionCard, -1);
      } catch (error) { y("error", "shots.asset.inspect.action.fail", String(error?.message || error)); }
    });
    // Keys go to the focused element, never to this layer: upstream Risu (#1610) binds a
    // listener to the element it was added to, so the document (e) has to hear them.
    await e.addEventListener("keydown", async event => {
      if (inspectOpen && !t.uiOpen && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        try { await omniInspectMessageStep(event.key === 'ArrowLeft' ? -1 : 1); }
        catch (error) { y('error','inspect.message',String(error)); }
      }
      if (inspectOpen && !t.uiOpen && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        try { await omniInspectHistoryAction(event.key === 'ArrowUp' ? 'prev' : 'next', actionCard); }
        catch (error) { y('error','inspect.history',String(error)); }
      }
      if (event.key === "Escape" && inspectOpen && !t.uiOpen) {
        try { await runInspectAction("close", actionCard, -1); }
        catch (error) { y("error", "shots.asset.inspect.close.fail", String(error?.message || error)); }
      }
    });
    // 옴니 뷰어 closes it from outside (its own close, or a 크게보기 it never saw open).
    t._nxInspectCloser = () => runInspectAction("close", actionCard, -1);
    nxInspectSurface = {root, fullscreen, actionMenu, doc: e};
    return nxInspectSurface;
  })();
  try { return await nxInspectSurfaceBuild; } finally { nxInspectSurfaceBuild = null; }
},
// How long a picture the chat has not drawn yet is waited for before 크게보기 says it is not there.
NX_INSPECT_IMAGE_WAIT_MS = 3000,
nxCloneInspectImage = async (card, assetName, sourceNode) => {
  let image = null;
  const borrowed = [];
  // The opening this copy is for (the opener counts them, vite.config.ts): another one, or 닫기, ends the wait below.
  const epoch = t._inspectEpoch, wanted = () => epoch === t._inspectEpoch && inspectOpen && !t.uiOpen;
  const quote = value => String(value).replace(/[^a-zA-Z0-9_.-]/g, char => "\\" + char.codePointAt(0).toString(16) + " ");
  const shots = card?.id ? ['[data-inlay-inline-shot="' + quote(card.id) + '"]', '[x-inlay-inline-shot="' + quote(card.id) + '"]'] : [];
  // The picture by its name on the page, wherever it stands: one ask.
  const named = async () => {
    const selectors = shots.map(shot => shot + ' img[src]');
    if (assetName) selectors.push('[data-inray-asset="' + quote(assetName) + '"] img[src]');
    const img = selectors.length ? await e.querySelector(selectors.join(",")) : null;
    if (img) borrowed.push(img);
    return img;
  };
  const find = async node => {
    if (!node?.querySelector) return null;
    const img = await node.querySelector("img[src]");
    if (img) borrowed.push(img);
    return img;
  };
  try {
    image = await find(sourceNode);
    if (!image && sourceNode?.closest) {
      let shot = null;
      try { shot = await sourceNode.closest("[data-inlay-inline-shot],[x-inlay-inline-shot]"); } catch {}
      if (shot) { borrowed.push(shot); image = await find(shot); }
    }
    // Risu proxies can expose closest without implementing it. The hover
    // control lives inside a bar beside the image, so walk via SafeElement.
    let parent = sourceNode;
    for (let depth = 0; !image && parent?.getParent && depth < 4; depth++) {
      parent = await parent.getParent();
      if (!parent) break;
      borrowed.push(parent);
      image = await find(parent);
    }
    if (!image) image = await named();
    // Not there at the first look: Risu fills a picture in a moment after its message comes into view, and a step
    // (inspect-pictures.js) has only just scrolled the chat to it. It is looked for again, a few times a second for
    // a few seconds, while this opening is still the one wanted, before it is said not to be there. No watcher is
    // left on the chat for it: these few asks, and only while the reader waits on this one picture.
    // For a step (_nxKeep), and at any opening whose picture's place is on the page with no picture in it yet; a
    // picture with no place on the page is not coming, and is said so at once.
    if (!image && shots.length) {
      let coming = !!card?._nxKeep;
      if (!coming) {
        const place = await e.querySelector(shots.join(","));
        if (place) { borrowed.push(place); coming = true; }
      }
      for (const until = Date.now() + NX_INSPECT_IMAGE_WAIT_MS; coming && !image && wanted() && Date.now() < until;) {
        await new Promise(done => setTimeout(done, 150));
        if (wanted()) image = await named();
      }
    }
    if (!image) throw new Error("화면에서 이미지를 찾지 못했습니다.");
    // Preserve Risu's resolved src, including host-owned Blob URLs.
    // Never read pixels or create a plugin-owned image URL.
    const clone = await image.cloneNode(false);
    try {
      await clone.setClassName("");
      await clone.setStyleAttribute("display:block;max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;background:transparent;pointer-events:none;");
      return clone;
    } catch (error) { await nxDropInspectImage(clone); throw error; }
  } finally {
    if (typeof omniRelease === "function") for (const node of borrowed) await omniRelease(node);
  }
}, nxDropInspectImage = async image => {
  if (!image || nxInspectDroppedImages.has(image)) return;
  nxInspectDroppedImages.add(image);
  try { await image.remove(); }
  finally { if (typeof omniRelease === "function") await omniRelease(image); }
},
