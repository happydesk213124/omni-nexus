// One list per fullscreen session. Only a deliberate toggle crosses the storage boundary.
let omniFavIds = null, omniFavWork = Promise.resolve();
const omniDelArmed = new Map();
function omniFavoriteIds() {
  if (!omniFavIds) omniFavIds = K('/v1/gallery/favorites').then(result => {
    if (!Array.isArray(result?.ids)) throw Error('즐겨찾기를 읽지 못했어요.');
    return new Set(result.ids.map(String));
  }).catch(error=>{omniFavIds=null;throw error;});
  return omniFavIds;
}
// Only relay committed changes. Closed controls need no Risu messages.
function omniAcceptStars(ids) {
  omniFavIds = Promise.resolve(new Set(ids));
  if (typeof nxFloatFavBtn !== 'undefined' && nxFloatFavBtn) void nxFloatPaintFav().catch(()=>{});
}
globalThis.__OMNI_GALLERY_STARS__ = omniAcceptStars;
function omniToggleFavorite(id) {
  const task = omniFavWork.then(async () => {
    const result = await K('/v1/gallery/favorites', { method:'POST', body:{ toggle:id } });
    if (!Array.isArray(result?.ids)) throw Error(result?.error?.message || '즐겨찾기를 저장하지 못했어요.');
    omniAcceptStars(result.ids);
    try { ensureExplorerState().favorites = result.ids; } catch {}
    return result.ids.includes(id);
  });
  omniFavWork = task.catch(()=>{});
  return task;
}
/** The ⭐ of one picture shows whether it is a favourite (lit) or not (grey). */
async function omniPaintFavoriteIn(wrap, id) {
  if (!t.backendSettings?.card?.picture_favorites || !wrap || !id) return;
  const button = await wrap.querySelector('[data-inray-fav],[x-inray-fav]');
  try { if (button) await button.setAttribute('x-inray-fav-on', (await omniFavoriteIds()).has(id) ? '1' : '0'); }
  finally { await omniRelease(button); }
}
async function omniChatImageAction(root, event, direct, action) {
  if (!root || t._nxHostInspectOpen || !Number.isFinite(event?.clientX)) return false;
  for (const kind of direct ? [action] : t.backendSettings?.card?.picture_favorites ? ['fav', 'del'] : ['del']) {
    if(kind==='fav' && !t.backendSettings?.card?.picture_favorites)continue;
    // Only the button under the finger or pointer: every query crosses the host bridge, and every tap runs this.
    const nodes = direct ? [direct] : await nxUnwrapSafeNodes(await root.querySelectorAll(':is([x-inray-' + kind + '],[data-inray-' + kind + ']):is(:active,:hover,:focus)'));
    try {
      for (const node of nodes) {
        if (!direct && !await hitEl(node, event.clientX, event.clientY)) continue;
        // x- first: an image history preview points ⭐ at the picture it shows (✕ stays the message's own). Risu
        // reads x- attributes only; the data- one comes from the markup (omniHistoryAttr).
        const id = String(await omniHistoryAttr(node, 'inray-' + kind) || '');
        if (!id) continue;
        if (kind === 'fav') {
          const on = await omniToggleFavorite(id);
          await node.setAttribute('x-inray-fav-on', on ? '1' : '0');
        } else if ((omniDelArmed.get(id) || 0) > Date.now()) {
          omniDelArmed.delete(id);
          const result = await K('/v1/cards/' + encodeURIComponent(id) + '/unbake', { method: 'POST', body: {} });
          if (result?.ok === false) throw new Error(result.error?.message || '채팅에서 빼지 못했습니다.');
        } else {
          // The first press asks (the button says what a second one does); four seconds later it asks no more.
          omniDelArmed.set(id, Date.now() + 4000);
          await node.setAttribute('x-inray-del-armed', '1');
          setTimeout(() => { void omniDisarmDelete(root).catch(() => {}); }, 4100);
        }
        return true;
      }
    } catch (error) { Pe(kind === 'fav' ? '즐겨찾기' : '채팅에서 빼기', error); return true; }
    finally { if(!direct)for (const node of nodes) await omniRelease(node); }
  }
  return false;
}
async function omniDisarmDelete(root) {
  const nodes = await nxUnwrapSafeNodes(await root.querySelectorAll('[x-inray-del-armed="1"]'));
  try {
    for (const node of nodes) {
      const id = String(await omniHistoryAttr(node, 'inray-del') || '');
      if ((omniDelArmed.get(id) || 0) > Date.now()) continue;
      omniDelArmed.delete(id);
      await node.setAttribute('x-inray-del-armed', '0');
    }
  } finally { for (const node of nodes) await omniRelease(node); }
}
