/** Centered image overlay. Does not close parent modals. */

let active: HTMLElement | null = null;
let releaseKey: (() => void) | null = null;

export function closeImagePeek(): void {
  releaseKey?.();
  releaseKey = null;
  active?.remove();
  active = null;
}

/**
 * `over`: the modal window it opens from. A modal is drawn above the whole page, so the picture must go inside it.
 * `closeBelow`: 닫기 is a wide button at the foot of the screen, under the picture, where a thumb already is.
 */
export function openImagePeek(src: string, over?: Element | null, opts: { closeBelow?: boolean; zoom?: boolean } = {}): void {
  if (!src) return;
  closeImagePeek();
  const veil = document.createElement('div');
  veil.setAttribute('data-nx-peek', '1');
  veil.style.cssText = 'position:fixed;inset:0;z-index:200000;background:rgba(4,8,16,.78);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box';
  const img = document.createElement('img');
  img.src = src;
  img.alt = '크게보기';
  img.style.cssText = 'max-width:min(92vw,1100px);max-height:92vh;object-fit:contain;border-radius:12px;box-shadow:0 24px 80px rgba(0,0,0,.55)';
  if (opts.zoom) {
    veil.style.overflow = 'hidden';
    veil.style.zIndex = '2147483647';
    enableZoom(img);
  }
  const close = () => closeImagePeek();
  veil.addEventListener('click', (ev) => {
    if (ev.target === veil) close();
  });
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      close();
    }
  };
  document.addEventListener('keydown', onKey, true);
  releaseKey = () => document.removeEventListener('keydown', onKey, true);
  // 닫기: on a phone the picture fills the screen, and the dark around it (or Esc) was all that closed it.
  const shut = document.createElement('button');
  shut.type = 'button';
  shut.setAttribute('data-nx-peek-close', '1');
  shut.setAttribute('aria-label', '닫기');
  shut.textContent = opts.closeBelow ? '닫기' : '✕';
  shut.style.cssText = opts.closeBelow
    ? 'position:fixed;left:50%;bottom:max(16px,env(safe-area-inset-bottom));transform:translateX(-50%);width:min(320px,calc(100vw - 32px));height:48px;min-width:0;padding:0;border-radius:14px;border:1px solid rgba(255,255,255,.35);background:rgba(10,12,20,.9);color:#fff;font:600 16px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.5);z-index:1'
    : 'position:fixed;top:max(12px,env(safe-area-inset-top));right:max(12px,env(safe-area-inset-right));width:44px;height:44px;min-width:0;padding:0;border-radius:50%;border:1px solid rgba(255,255,255,.35);background:rgba(10,12,20,.82);color:#fff;font:600 20px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.5);z-index:1';
  if (opts.closeBelow) {
    // The picture stops above the button: never under it.
    veil.style.paddingBottom = 'calc(max(16px, env(safe-area-inset-bottom)) + 60px)';
    img.style.maxHeight = 'calc(100vh - max(16px, env(safe-area-inset-bottom)) - 92px)';
  }
  shut.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); close(); });
  veil.appendChild(img);
  veil.appendChild(shut);
  (over ?? document.body).appendChild(veil);
  active = veil;
}

/** The preview stays fitted until a tap. Dragging moves only the enlarged view. */
function enableZoom(img: HTMLImageElement): void {
  img.draggable = false;
  img.style.touchAction = 'none';
  img.style.cursor = 'zoom-in';
  img.style.userSelect = 'none';
  let scale = 1, x = 0, y = 0;
  let start: PointerEvent | null = null, moved = false;
  const clamp = (offset: number, size: number) => {
    const limit = size * (scale - 1) / 2;
    return Math.max(-limit, Math.min(limit, offset));
  };
  const show = (dx: number, dy: number) => {
    x = clamp(dx, img.offsetWidth);
    y = clamp(dy, img.offsetHeight);
    img.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    img.style.cursor = scale === 1 ? 'zoom-in' : 'zoom-out';
  };
  img.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    moved = false;
    if (scale === 1) return;
    start = e;
    img.setPointerCapture(e.pointerId);
  });
  img.addEventListener('pointermove', e => {
    if (!start || start.pointerId !== e.pointerId) return;
    const dx = e.clientX - start.clientX, dy = e.clientY - start.clientY;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    moved = true;
    show(x + dx, y + dy);
    start = e;
  });
  img.addEventListener('lostpointercapture', () => { start = null; });
  img.addEventListener('click', e => {
    if (moved) return;
    const rect = img.getBoundingClientRect();
    scale = scale === 1 ? 2 : 1;
    show(rect.left + rect.width / 2 - e.clientX, rect.top + rect.height / 2 - e.clientY);
  });
}
