// ==UserScript==
// @name         Omni Nexus · Fish 목소리 담기
// @namespace    omni-nexus
// @version      1.0.0
// @description  fish.audio 목소리 라이브러리에서 목소리를 담아 Omni Nexus 목소리 목록(JSON)이나 텍스트로 내보내요.
// @match        https://fish.audio/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

/*
 * How it works, for whoever changes it next:
 * - Every voice tile on fish.audio carries data-voice-id (its 32-hex model id). A 담기 button is added to each one,
 *   whatever the search or page (the site is a single-page app, so new tiles are watched for, not looked for once).
 * - 담기 asks fish.audio's public model API for the voice's title, Japanese description, tags and languages; the tile
 *   alone has only the name. If that fails the tile's name is kept and the rest left empty.
 * - The basket lives in this site's localStorage, so it survives reloads and searches.
 * - 내보내기 writes {"voices":[{name,fishId,tags,gender,...}]}, the file 목소리 › ⋯ › 불러오기 › 목소리 목록 reads
 *   (parseVoiceImport in src/domain/tts/library.ts). Extra fields (description, languages, link) ride along.
 * Everything is built with textContent, never innerHTML from the site or the API: voice titles are anyone's text.
 */
(function () {
  'use strict';
  const KEY = 'omni-nexus-fish-basket';
  const API = 'https://api.fish.audio/model/';
  const load = () => { try { const rows = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(rows) ? rows : []; } catch { return []; } };
  let basket = load();
  let open = localStorage.getItem(KEY + ':open') !== '0';
  const save = () => { localStorage.setItem(KEY, JSON.stringify(basket)); paintAll(); };
  const has = id => basket.some(row => row.id === id);
  const link = id => `https://fish.audio/m/${id}/`;

  // gender from the API's tags (female / male); both or neither is unknown, as the plugin reads it
  const genderOf = tags => {
    const t = tags.map(x => String(x).toLowerCase());
    const f = t.some(x => ['female', 'woman', 'girl'].includes(x)), m = t.some(x => ['male', 'man', 'boy'].includes(x));
    return f === m ? 'unknown' : f ? 'female' : 'male';
  };

  async function details(id, fallbackName) {
    try {
      const reply = await fetch(API + id, { credentials: 'omit' });
      if (!reply.ok) throw new Error(String(reply.status));
      const data = await reply.json();
      const tags = Array.isArray(data.tags) ? data.tags.map(String).filter(Boolean).slice(0, 40) : [];
      return {
        id, name: String(data.title || fallbackName || id).trim().slice(0, 200),
        description: String(data.description || '').trim(),
        tags, languages: Array.isArray(data.languages) ? data.languages.map(String) : [],
        gender: genderOf(tags),
      };
    } catch {
      return { id, name: String(fallbackName || id).trim().slice(0, 200), description: '', tags: [], languages: [], gender: 'unknown' };
    }
  }

  const tileName = tile => (tile.querySelector('a')?.textContent || '').trim();
  const busy = new Set();
  async function take(id, name) {
    if (has(id) || busy.has(id)) return;
    busy.add(id); paintAll();
    const row = await details(id, name);
    busy.delete(id);
    if (!has(id)) basket.push(row);
    save();
  }
  const drop = id => { basket = basket.filter(row => row.id !== id); save(); };

  // ── styles ──────────────────────────────────────────────────────────────
  const css = document.createElement('style');
  css.textContent = `
.onx-take{flex:none;align-self:center;width:32px;height:32px;padding:0;border-radius:999px;border:1.5px solid #7c3aed;background:#fff;color:#7c3aed;font:700 17px/1 system-ui,sans-serif;cursor:pointer;display:grid;place-items:center}
.onx-take:hover{background:#f5f5f4}
.onx-take.on{background:#7c3aed;border-color:#7c3aed;color:#fff}
.onx-take.wait{opacity:.6;cursor:progress}
@media (min-width:768px){.onx-take{align-self:flex-start}}
.onx-box{position:fixed;right:14px;bottom:14px;z-index:2147483000;width:min(380px,calc(100vw - 28px));max-height:min(70vh,560px);display:flex;flex-direction:column;border-radius:16px;background:#1c1917;color:#f5f5f4;box-shadow:0 12px 40px rgba(0,0,0,.35);font:13px/1.4 system-ui,sans-serif}
.onx-box.shut{max-height:none}
.onx-head{display:flex;align-items:center;gap:6px;padding:10px 12px}
.onx-head b{flex:1;font-size:14px}
.onx-box button.onx-btn{height:30px;padding:0 10px;border-radius:9px;border:1px solid #44403c;background:#292524;color:#f5f5f4;font:600 12.5px/1 system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.onx-box button.onx-btn:hover{background:#3a3532}
.onx-box button.onx-btn.pri{background:#7c3aed;border-color:#7c3aed}
.onx-box button.onx-btn.bad{color:#fca5a5}
.onx-tools{display:flex;flex-wrap:wrap;gap:6px;padding:0 12px 10px}
.onx-tools .onx-btn{flex:1 1 auto}
.onx-list{overflow:auto;overscroll-behavior:contain;border-top:1px solid #44403c}
.onx-row{display:flex;gap:8px;align-items:flex-start;padding:8px 12px;border-bottom:1px solid #2e2a27}
.onx-row .onx-main{flex:1;min-width:0}
.onx-row input{width:100%;box-sizing:border-box;height:28px;padding:0 7px;border-radius:7px;border:1px solid #44403c;background:#0c0a09;color:#fff;font:600 13px system-ui,sans-serif}
.onx-row small{display:block;margin-top:3px;color:#a8a29e;font-size:11.5px;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}
.onx-row .onx-x{flex:none;width:28px;height:28px;border-radius:7px;border:0;background:none;color:#a8a29e;font-size:18px;cursor:pointer}
.onx-row .onx-x:hover{color:#fca5a5;background:#292524}
.onx-row .onx-move{flex:none;display:flex;flex-direction:column}
.onx-row .onx-move button{width:22px;height:14px;padding:0;border:0;background:none;color:#78716c;font-size:10px;line-height:14px;cursor:pointer}
.onx-row .onx-move button:hover{color:#fff}
.onx-empty{padding:14px 12px;color:#a8a29e}
.onx-toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483001;padding:9px 14px;border-radius:10px;background:#7c3aed;color:#fff;font:600 13px system-ui,sans-serif}
`;
  document.head.appendChild(css);

  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text != null) node.textContent = text; return node; };
  const toast = text => { const t = el('div', 'onx-toast', text); document.body.appendChild(t); setTimeout(() => t.remove(), 1800); };

  // ── 담기 on each tile ───────────────────────────────────────────────────
  function decorate(tile) {
    const id = tile.getAttribute('data-voice-id');
    if (!/^[a-f\d]{32}$/i.test(id || '') || tile.querySelector(':scope > .onx-take')) return;
    // On a phone the tile is a 3-column grid: one more column keeps the button on the tile's own line.
    if (getComputedStyle(tile).display === 'grid') tile.style.gridTemplateColumns = '36px minmax(0,1fr) auto auto';
    const button = el('button', 'onx-take');
    button.type = 'button';
    button.dataset.onxId = id.toLowerCase();
    // the tile opens the voice when clicked: the button's click stops here
    const stop = e => { e.stopPropagation(); e.stopImmediatePropagation?.(); };
    button.addEventListener('pointerdown', stop, true);
    button.addEventListener('click', e => { e.preventDefault(); stop(e); const key = button.dataset.onxId; has(key) ? drop(key) : void take(key, tileName(tile)); }, true);
    tile.appendChild(button);
    paintButton(button);
  }
  function paintButton(button) {
    const id = button.dataset.onxId, on = has(id), wait = busy.has(id);
    button.classList.toggle('on', on); button.classList.toggle('wait', wait);
    // round, as the tile's own buttons are: a word-wide button squeezed the voice's name down to three letters
    button.textContent = wait ? '…' : on ? '✓' : '＋';
    button.title = wait ? '담는 중' : on ? '담김 · 눌러서 빼기' : 'Omni Nexus 목록에 담기';
    button.setAttribute('aria-label', button.title);
  }
  const scan = () => document.querySelectorAll('[data-voice-id]').forEach(decorate);

  // ── the basket, bottom right ───────────────────────────────────────────
  const box = el('div', 'onx-box');
  document.body.appendChild(box);
  function exportJson() {
    if (!basket.length) return toast('담은 목소리가 없어요');
    const voices = basket.map(row => ({ name: row.name, fishId: row.id, tags: row.tags, gender: row.gender, description: row.description, languages: row.languages, link: link(row.id) }));
    const blob = new Blob([JSON.stringify({ voices }, null, 2)], { type: 'application/json' });
    const a = el('a'); a.href = URL.createObjectURL(blob); a.download = `omninexus-fish-voices-${basket.length}.json`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(`${basket.length}개를 JSON으로 내보냈어요`);
  }
  async function copyText() {
    if (!basket.length) return toast('담은 목소리가 없어요');
    const text = basket.map(row => [row.name, link(row.id), row.description, row.tags.join(', ')].filter(Boolean).join('\n')).join('\n\n');
    try { await navigator.clipboard.writeText(text); toast(`${basket.length}개를 텍스트로 복사했어요`); }
    catch {
      const area = el('textarea'); area.value = text; document.body.appendChild(area); area.select();
      const ok = document.execCommand('copy'); area.remove(); toast(ok ? `${basket.length}개를 텍스트로 복사했어요` : '복사하지 못했어요');
    }
  }
  async function takeAllShown() {
    const tiles = [...document.querySelectorAll('[data-voice-id]')].filter(t => !has(String(t.getAttribute('data-voice-id')).toLowerCase()));
    if (!tiles.length) return toast('더 담을 목소리가 없어요');
    // a few at a time, so the API is not asked forty times at once
    const queue = tiles.map(t => [String(t.getAttribute('data-voice-id')).toLowerCase(), tileName(t)]);
    const worker = async () => { while (queue.length) { const [id, name] = queue.shift(); await take(id, name); } };
    await Promise.all([worker(), worker(), worker()]);
    toast(`${tiles.length}개를 담았어요`);
  }
  function move(id, by) {
    const at = basket.findIndex(row => row.id === id), to = at + by;
    if (at < 0 || to < 0 || to >= basket.length) return;
    [basket[at], basket[to]] = [basket[to], basket[at]]; save();
  }
  function paintBox() {
    box.replaceChildren();
    box.classList.toggle('shut', !open);
    const head = el('div', 'onx-head');
    head.append(el('b', '', `담은 목소리 · ${basket.length}`));
    const fold = el('button', 'onx-btn', open ? '접기' : '펼치기');
    fold.addEventListener('click', () => { open = !open; localStorage.setItem(KEY + ':open', open ? '1' : '0'); paintBox(); });
    head.append(fold);
    box.append(head);
    if (!open) return;
    const tools = el('div', 'onx-tools');
    const add = (label, fn, cls = '') => { const b = el('button', `onx-btn ${cls}`, label); b.addEventListener('click', fn); tools.append(b); };
    add('JSON 내보내기', exportJson, 'pri');
    add('텍스트 복사', copyText);
    add('보이는 것 모두 담기', takeAllShown);
    add('비우기', () => { if (basket.length && confirm(`담은 ${basket.length}개를 모두 뺄까요?`)) { basket = []; save(); } }, 'bad');
    box.append(tools);
    const list = el('div', 'onx-list');
    if (!basket.length) list.append(el('div', 'onx-empty', '목소리 타일 오른쪽의 보라색 ＋를 누르면 여기에 쌓여요.'));
    basket.forEach(row => {
      const line = el('div', 'onx-row');
      const order = el('div', 'onx-move');
      const up = el('button', '', '▲'), down = el('button', '', '▼');
      up.title = '위로'; down.title = '아래로';
      up.addEventListener('click', () => move(row.id, -1)); down.addEventListener('click', () => move(row.id, 1));
      order.append(up, down);
      const main = el('div', 'onx-main');
      // the name is what the voice is called in Omni Nexus: it can be tidied here before exporting
      const name = el('input'); name.value = row.name; name.title = '이름 (Omni Nexus에서 쓰는 이름)';
      name.addEventListener('change', () => { row.name = name.value.trim() || row.name; localStorage.setItem(KEY, JSON.stringify(basket)); });
      main.append(name);
      const about = [row.languages.join('·').toUpperCase(), row.gender === 'female' ? '여성' : row.gender === 'male' ? '남성' : '', row.description].filter(Boolean).join(' · ');
      main.append(el('small', '', about || link(row.id)));
      const x = el('button', 'onx-x', '×'); x.title = '빼기'; x.addEventListener('click', () => drop(row.id));
      line.append(order, main, x);
      list.append(line);
    });
    box.append(list);
  }
  function paintAll() { document.querySelectorAll('.onx-take').forEach(paintButton); paintBox(); }

  // another fish.audio tab may change the basket too
  window.addEventListener('storage', e => { if (e.key === KEY) { basket = load(); paintAll(); } });
  // once a frame at most: the site redraws often, and the basket's own repaint is a change too
  let queued = false;
  new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; scan(); }); }).observe(document.body, { childList: true, subtree: true });
  scan(); paintBox();
})();
