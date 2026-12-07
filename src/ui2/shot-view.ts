/**
 * 갤러리 › 크게 보기: one picture large, and the ones beside it in the list without closing: ◀ ▶ at its sides, ← → on
 * a keyboard, a swipe on a phone (1.x's gallery lightbox had ◀ ▶ and the arrow keys; 2.0 opened one picture and 닫기).
 * Under it: which one of how many, ☆ 즐겨찾기, 저장, 샷 태그 수정, 닫기.
 * It is drawn on the page itself, over the settings window, like the plain picture view (char-command/peek.ts).
 */
export interface ShotView {
  /** The pictures in the order the list shows them, and the one to open on. */
  ids: string[];
  at: number;
  picture: (id: string) => Promise<string>;
  /** One line about the picture (whose, which chat). */
  label: (id: string) => string;
  starred: (id: string) => boolean;
  star: (id: string) => void | Promise<void>;
  save: (id: string, url: string) => void;
  /** 샷 태그 수정 for the picture; absent, the button is not drawn. */
  tags?: (id: string, url: string) => void;
}

let shut: (() => void) | null = null;
export function closeShotView(): void { shut?.(); shut = null; }
export const shotViewOpen = (): boolean => !!shut;

const BTN = 'height:40px;min-width:0;padding:0 14px;border-radius:12px;border:1px solid rgba(255,255,255,.22);background:rgba(20,24,34,.86);color:#f4f6fb;font:600 13px/1 system-ui,sans-serif;cursor:pointer;white-space:nowrap';
const SIDE = 'position:absolute;top:0;bottom:0;width:min(22%,120px);display:flex;align-items:center;border:0;background:none;color:#fff;font:700 34px/1 system-ui,sans-serif;cursor:pointer;padding:0 14px;transition:opacity .15s;-webkit-tap-highlight-color:transparent';

export function openShotView(view: ShotView): void {
  if (!view.ids.length) return;
  closeShotView();
  let at = Math.min(Math.max(0, view.at), view.ids.length - 1), turn = 0, url = '';
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, css: string, text = ''): HTMLElementTagNameMap[K] => { const el = document.createElement(tag); el.style.cssText = css; if (text) el.textContent = text; return el; };
  const veil = make('div', 'position:fixed;inset:0;z-index:200000;background:rgba(4,8,16,.9);display:flex;flex-direction:column;box-sizing:border-box;touch-action:pan-y;user-select:none;-webkit-user-select:none');
  veil.setAttribute('data-nx-shot-view', '1');
  const stage = make('div', 'position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box');
  const img = make('img', 'max-width:100%;max-height:100%;object-fit:contain;border-radius:12px;box-shadow:0 24px 80px rgba(0,0,0,.55);transition:opacity .12s');
  img.alt = '크게 보기'; img.draggable = false;
  const prev = make('button', `${SIDE};left:0;justify-content:flex-start`, '‹'), next = make('button', `${SIDE};right:0;justify-content:flex-end`, '›');
  prev.type = next.type = 'button'; prev.setAttribute('aria-label', '이전 그림'); next.setAttribute('aria-label', '다음 그림');
  prev.dataset.step = '-1'; next.dataset.step = '1';
  const bar = make('div', 'display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom));box-sizing:border-box');
  const said = make('span', 'flex:1 1 100%;min-width:0;text-align:center;color:#c9d2e2;font:500 12.5px/1.35 system-ui,sans-serif;overflow:hidden;text-overflow:ellipsis;white-space:nowrap');
  const star = make('button', BTN), save = make('button', BTN, '저장'), tags = make('button', BTN, '샷 태그 수정'), close = make('button', `${BTN};background:#f4f6fb;color:#10141c;border-color:transparent`, '닫기');
  for (const button of [star, save, tags, close]) button.type = 'button';
  star.dataset.act = 'star'; save.dataset.act = 'save'; tags.dataset.act = 'tags'; close.dataset.act = 'close';

  // A mouse shows the arrows only while it is over the picture; a finger has no hover, so they stay, faint.
  const hovers = typeof matchMedia === 'function' && matchMedia('(hover: hover)').matches;
  let over = false;
  const paint = (): void => {
    const id = view.ids[at]!, on = view.starred(id);
    said.textContent = `${at + 1} / ${view.ids.length}${view.label(id) ? ` · ${view.label(id)}` : ''}`;
    star.textContent = on ? '★ 즐겨찾기' : '☆ 즐겨찾기';
    star.setAttribute('aria-pressed', String(on));
    for (const [side, can] of [[prev, at > 0], [next, at < view.ids.length - 1]] as const) {
      side.style.opacity = !can ? '0' : hovers ? (over ? '.95' : '0') : '.55';
      side.style.pointerEvents = can ? 'auto' : 'none';
    }
  };
  const show = (): void => {
    const mine = ++turn, id = view.ids[at]!;
    paint();
    img.style.opacity = '.35';
    void view.picture(id).then(got => { if (mine !== turn) return; url = got; img.src = got; img.style.opacity = '1'; }, () => { if (mine === turn) { url = ''; img.removeAttribute('src'); img.style.opacity = '1'; said.textContent += ' · 그림을 읽지 못했어요'; } });
    // The ones beside it are read ahead, so a step shows at once.
    for (const near of [view.ids[at + 1], view.ids[at - 1]]) if (near) void view.picture(near).catch(() => {});
  };
  const step = (by: number): void => {
    const to = Math.min(Math.max(0, at + by), view.ids.length - 1);
    if (to === at) return;
    at = to; show();
  };

  const onKey = (event: KeyboardEvent): void => {
    const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (!by && event.key !== 'Escape') return;
    event.preventDefault(); event.stopPropagation();
    if (by) step(by); else closeShotView();
  };
  // A swipe across the picture steps (a finger moved mostly sideways, far enough); a tap on the dark around it closes.
  let downX = 0, downY = 0, down = false, swiped = false;
  stage.addEventListener('pointerdown', event => { down = true; swiped = false; downX = event.clientX; downY = event.clientY; });
  stage.addEventListener('pointerup', event => {
    if (!down) return;
    down = false;
    const dx = event.clientX - downX, dy = event.clientY - downY;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped = true; step(dx < 0 ? 1 : -1); }
  });
  stage.addEventListener('pointercancel', () => { down = false; });
  stage.addEventListener('pointerenter', () => { over = true; paint(); });
  stage.addEventListener('pointerleave', () => { over = false; paint(); });
  veil.addEventListener('click', event => {
    const hit = event.target as HTMLElement;
    event.stopPropagation();
    if (swiped) { swiped = false; return; }
    const side = hit.closest<HTMLElement>('[data-step]');
    if (side) { step(Number(side.dataset.step)); return; }
    const act = hit.closest<HTMLElement>('[data-act]')?.dataset.act, id = view.ids[at]!;
    if (act === 'close' || hit === stage || hit === veil) { closeShotView(); return; }
    if (act === 'star') { void Promise.resolve(view.star(id)).then(paint, paint); paint(); return; }
    if (act === 'save' && url) { view.save(id, url); return; }
    if (act === 'tags' && view.tags) view.tags(id, url);
  });

  stage.append(img, prev, next);
  bar.append(said, star, save, ...(view.tags ? [tags] : []), close);
  veil.append(stage, bar);
  document.addEventListener('keydown', onKey, true);
  document.body.appendChild(veil);
  shut = () => { turn++; document.removeEventListener('keydown', onKey, true); veil.remove(); };
  show();
}
