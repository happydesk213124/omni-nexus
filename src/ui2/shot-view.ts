/**
 * 갤러리 › 크게 보기: one picture large, and the ones beside it in the list without closing: a press on its left or
 * right side, ← → on a keyboard, a swipe on a phone (1.x's gallery lightbox had ◀ ▶ and the arrow keys; 2.0 opened one
 * picture and 닫기).
 *
 * It is one of the settings window's own screens: drawn inside its frame (the shell's shadow tree) in the shell's
 * tokens — the theme's ground and panels, the reader's tint — with a sheet's head (whose picture, which one of how
 * many, ✕) and a sheet's foot (즐겨찾기, 저장, 샷 태그 수정). Drawn on the page in colours of its own, it looked like
 * another program's window over the settings.
 *
 * No arrow is drawn on the picture. Its sides take the press and light for a moment as they do; that is all they show.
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

// The shell's own rules, written out (the view is built by hand, not from the shell's markup): `.sheet header`,
// `.x`, `.btn`, `.sheet footer`, a chip that is on. Each token has the dark theme's value behind it, for a page
// where the shell is not (the tests).
const HEAD = 'display:flex;align-items:center;gap:10px;padding:14px 16px 10px';
const NAME = 'flex:1;min-width:0;font-size:var(--f-l,16px);font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
const COUNT = 'flex:none;font-style:normal;font-size:var(--f-s,12px);color:var(--mute,#a59d8d);font-variant-numeric:tabular-nums';
const X = 'width:34px;height:34px;flex:none;border:0;padding:0;border-radius:50%;background:var(--panel,#1b1916);color:inherit;display:grid;place-items:center;cursor:pointer;transition:transform .1s';
const FOOT = 'display:flex;gap:8px;justify-content:center;padding:12px 16px calc(12px + env(safe-area-inset-bottom));border-top:1px solid var(--line,#37322a)';
const BTN = 'flex:1 1 0;min-width:0;max-width:200px;height:38px;padding:0 14px;border:0;border-radius:var(--r-ctl,12px);font:inherit;white-space:nowrap;display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;transition:transform .1s,background .15s,color .15s';
const PLAIN = 'background:var(--panel-2,#27241e);color:var(--text,#f4f0e7);font-weight:400';
const LIT = 'background:var(--accent,#e8b84f);color:var(--accent-ink,#201704);font-weight:600';
// A side of the picture: nothing until it is pressed.
const SIDE = 'position:absolute;display:none;border:0;padding:0;margin:0;opacity:0;transition:opacity .22s;cursor:pointer;-webkit-tap-highlight-color:transparent';
const GLOW = 'color-mix(in srgb,var(--text,#f4f0e7) 16%,transparent)';
const CLOSE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="display:block;pointer-events:none"><path d="M6 6l12 12 M18 6L6 18"/></svg>';

export function openShotView(view: ShotView): void {
  if (!view.ids.length) return;
  closeShotView();
  let at = Math.min(Math.max(0, view.at), view.ids.length - 1), turn = 0, url = '';
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, css: string, text = ''): HTMLElementTagNameMap[K] => { const el = document.createElement(tag); el.style.cssText = css; if (text) el.textContent = text; return el; };
  // The settings window's frame, where its tokens are; a page without it gets the dark theme's values.
  const shell = document.getElementById('nx-ui2')?.shadowRoot?.querySelector<HTMLElement>('.u2body') ?? null;
  // Over a sheet (21) and under a toast (40) of the shell; on a bare page, over everything.
  const veil = make('div', `position:fixed;inset:0;z-index:${shell ? 30 : 200000};display:flex;flex-direction:column;box-sizing:border-box;background:var(--bg,#100f0d);color:var(--text,#f4f0e7);font:var(--f-m,14px)/1.45 system-ui,"Noto Sans KR","Apple SD Gothic Neo",sans-serif;touch-action:pan-y;user-select:none;-webkit-user-select:none`);
  veil.setAttribute('data-nx-shot-view', '1');

  const head = make('header', HEAD), name = make('b', NAME), count = make('em', COUNT), close = make('button', X);
  close.type = 'button'; close.dataset.act = 'close'; close.setAttribute('aria-label', '닫기'); close.innerHTML = CLOSE;
  head.append(name, count, close);

  const stage = make('div', 'position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:4px 16px 14px;box-sizing:border-box');
  const img = make('img', 'max-width:100%;max-height:100%;object-fit:contain;border-radius:14px;transition:opacity .12s');
  img.alt = '크게 보기'; img.draggable = false;
  const prev = make('button', `${SIDE};border-radius:14px 0 0 14px;background:linear-gradient(90deg,${GLOW},transparent)`), next = make('button', `${SIDE};border-radius:0 14px 14px 0;background:linear-gradient(270deg,${GLOW},transparent)`);
  prev.type = next.type = 'button'; prev.setAttribute('aria-label', '이전 그림'); next.setAttribute('aria-label', '다음 그림');
  prev.dataset.step = '-1'; next.dataset.step = '1';
  // While a picture is read: a ring in the theme's tint where it will be (only when it takes a moment).
  const ring = make('div', 'position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;box-sizing:border-box;border-radius:50%;border:3px solid var(--line,#37322a);border-top-color:var(--accent,#e8b84f);pointer-events:none;display:none');
  ring.setAttribute('role', 'status'); ring.setAttribute('aria-label', '그림 불러오는 중');
  ring.animate?.([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 800, iterations: Infinity });
  stage.append(img, prev, next, ring);

  const foot = make('footer', FOOT);
  const star = make('button', `${BTN};${PLAIN}`), save = make('button', `${BTN};${PLAIN}`, '저장'), tags = make('button', `${BTN};${PLAIN}`, '샷 태그 수정');
  for (const button of [star, save, tags]) button.type = 'button';
  star.dataset.act = 'star'; save.dataset.act = 'save'; tags.dataset.act = 'tags';
  foot.append(star, save, ...(view.tags ? [tags] : []));

  const can = (by: number): boolean => at + by >= 0 && at + by < view.ids.length;
  /** The sides lie on the picture's own left and right, wherever it stands in the stage. */
  const fit = (): void => {
    const box = img.getBoundingClientRect(), base = stage.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const band = Math.max(44, Math.min(120, box.width * .22));
    for (const [side, left] of [[prev, box.left - base.left], [next, box.right - base.left - band]] as const) {
      side.style.left = `${left}px`; side.style.top = `${box.top - base.top}px`; side.style.width = `${band}px`; side.style.height = `${box.height}px`;
      side.style.display = can(Number(side.dataset.step)) ? 'block' : 'none';
    }
  };
  const paint = (): void => {
    const id = view.ids[at]!, on = view.starred(id);
    name.textContent = view.label(id) || '크게 보기';
    count.textContent = `${at + 1} / ${view.ids.length}`;
    star.textContent = on ? '★ 즐겨찾기' : '☆ 즐겨찾기';
    star.setAttribute('aria-pressed', String(on));
    star.style.cssText = `${BTN};${on ? LIT : PLAIN}`;
    fit();
  };
  // A step is answered at once: the name and the count turn as the press lands. The picture follows; one already read
  // (the ones beside the one on show are read ahead) is there with no ring in between.
  const show = (): void => {
    const mine = ++turn, id = view.ids[at]!;
    paint();
    const slow = setTimeout(() => { if (mine === turn) { img.style.opacity = '.3'; ring.style.display = 'block'; } }, 120);
    const done = (): void => { clearTimeout(slow); img.style.opacity = '1'; ring.style.display = 'none'; };
    void view.picture(id).then(got => { if (mine !== turn) return; done(); url = got; img.src = got; }, () => { if (mine !== turn) return; done(); url = ''; img.removeAttribute('src'); name.textContent = '그림을 읽지 못했어요'; });
    for (const near of [view.ids[at + 1], view.ids[at - 1]]) if (near) void view.picture(near).catch(() => {});
  };
  const step = (by: number): void => {
    if (!can(by)) return;
    at += by; show();
  };

  const onKey = (event: KeyboardEvent): void => {
    const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (!by && event.key !== 'Escape') return;
    event.preventDefault(); event.stopPropagation();
    if (by) step(by); else closeShotView();
  };
  // Pressed: a side lights, a button gives a little. Let go (or the press gone elsewhere): as it was.
  let held: HTMLElement | null = null;
  const letGo = (): void => { if (!held) return; if (held.dataset.step) held.style.opacity = '0'; else held.style.transform = ''; held = null; };
  veil.addEventListener('pointerdown', event => {
    letGo();
    held = (event.target as HTMLElement).closest<HTMLElement>('button');
    if (!held) return;
    // Lit at once, and it fades when let go.
    if (held.dataset.step) { held.style.transition = 'none'; held.style.opacity = '1'; void held.offsetWidth; held.style.transition = 'opacity .22s'; }
    else held.style.transform = 'scale(.96)';
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) veil.addEventListener(type, letGo);
  // A swipe across the picture steps (a finger moved mostly sideways, far enough); a tap on the ground around it closes.
  let downX = 0, downY = 0, down = false, swiped = false;
  stage.addEventListener('pointerdown', event => { down = true; swiped = false; downX = event.clientX; downY = event.clientY; });
  stage.addEventListener('pointerup', event => {
    if (!down) return;
    down = false;
    const dx = event.clientX - downX, dy = event.clientY - downY;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped = true; step(dx < 0 ? 1 : -1); }
  });
  stage.addEventListener('pointercancel', () => { down = false; });
  veil.addEventListener('click', event => {
    const hit = event.target as HTMLElement;
    event.stopPropagation();
    if (swiped) { swiped = false; return; }
    const side = hit.closest<HTMLElement>('[data-step]');
    if (side) { step(Number(side.dataset.step)); return; }
    const act = hit.closest<HTMLElement>('[data-act]')?.dataset.act, id = view.ids[at]!;
    if (act === 'close' || hit === stage) { closeShotView(); return; }
    if (act === 'star') { void Promise.resolve(view.star(id)).then(paint, paint); paint(); return; }
    if (act === 'save' && url) { view.save(id, url); return; }
    if (act === 'tags' && view.tags) view.tags(id, url);
  });
  img.addEventListener('load', fit);
  window.addEventListener('resize', fit);

  veil.append(head, stage, foot);
  document.addEventListener('keydown', onKey, true);
  (shell ?? document.body).appendChild(veil);
  shut = () => { turn++; document.removeEventListener('keydown', onKey, true); window.removeEventListener('resize', fit); veil.remove(); };
  show();
}
