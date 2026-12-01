/**
 * The one toast lane on the chat: every notice of ours (a picture being drawn, the pink slots, voices being made, a
 * saved setting or an error) is a card in one column at one corner, in one look. There used to be four, each its own
 * colour and place (black at the top, blue over it, navy at the top right, pink in the middle), and a pink-slot press
 * showed two of them at once, one saying "1 / 1장" for every slot.
 *
 * Pure: what cards show, in what order, as HTML. The service (services/host-toasts.ts) keeps them and paints.
 */
export type ToastTone = 'busy' | 'ok' | 'warn' | 'error' | 'info';
/** Where a card comes from; one card each, a new one from the same place replaces it in place. */
export type ToastChannel = 'job' | 'wait' | 'tts' | 'note';
export interface ToastCard {
  title: string;
  detail?: string;
  tone?: ToastTone;
  /** 0–1 when the work is counted; a bar shows under the words. */
  ratio?: number | null;
  /** How long it has run, as words ("15초"). */
  clock?: string;
}

/** The order cards stand in: the work being done first, then what was said. */
const ORDER: ToastChannel[] = ['job', 'wait', 'tts', 'note'];
export const TOAST_MAX = 3;

/**
 * The cards on show. The pink slots' own card stands for the pictures it starts: while it is busy the picture card is
 * not shown beside it (each slot is a job of one picture, and its card said "1 / 1장" again for every one). A card
 * saying what another already says is not shown twice.
 */
export function visibleToasts(cards: Partial<Record<ToastChannel, ToastCard>>): Array<[ToastChannel, ToastCard]> {
  const shown: Array<[ToastChannel, ToastCard]> = [];
  const said = new Set<string>();
  for (const channel of ORDER) {
    const card = cards[channel];
    if (!card || !card.title) continue;
    if (channel === 'job' && cards.wait?.tone === 'busy') continue;
    const words = `${card.title}\n${card.detail || ''}`;
    if (said.has(words)) continue;
    said.add(words);
    shown.push([channel, card]);
  }
  return shown.slice(0, TOAST_MAX);
}

const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
/** The stripe and the mark of each tone; the card itself is the same dark one for all. */
const TONE: Record<ToastTone, [string, string]> = {
  busy: ['var(--nx-accent,#f472b6)', '•'],
  info: ['#94a3b8', 'i'],
  ok: ['#34d399', '✓'],
  warn: ['#fbbf24', '!'],
  error: ['#f87171', '!'],
};

/**
 * The lane as HTML: one column of cards. Inline styles only (the host page gets no stylesheet of ours), no blur and no
 * running animation (they cost every frame on a phone), and it takes no touch: a notice never eats a tap on the chat.
 */
export function toastLaneHtml(cards: Array<[ToastChannel, ToastCard]>, bottom = false): string {
  const rows = cards.map(([channel, card]) => {
    const [stripe, mark] = TONE[card.tone || 'info'];
    const ratio = typeof card.ratio === 'number' && Number.isFinite(card.ratio) ? Math.max(0, Math.min(1, card.ratio)) : null;
    return `<div data-omni-toast="${channel}" role="status" style="box-sizing:border-box;width:100%;padding:7px 11px 7px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.14);border-left:3px solid ${stripe};background:rgba(20,20,24,.94);color:#f4f4f5;box-shadow:0 6px 18px rgba(0,0,0,.28);font:13px/18px system-ui,-apple-system,'Noto Sans KR',sans-serif;overflow-wrap:anywhere">`
      + `<div style="display:flex;align-items:center;gap:8px"><span aria-hidden="true" style="flex:none;width:14px;text-align:center;font-weight:700;color:${stripe}">${mark}</span>`
      + `<span style="flex:1;min-width:0;font-weight:600">${esc(card.title)}</span>${card.clock ? `<span style="flex:none;font-size:11px;color:#a1a1aa;font-variant-numeric:tabular-nums">${esc(card.clock)}</span>` : ''}</div>`
      + (card.detail ? `<div style="margin:2px 0 0 22px;font-size:12px;line-height:17px;color:#d4d4d8;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(card.detail)}</div>` : '')
      + (ratio !== null ? `<div aria-hidden="true" style="margin:7px 0 1px 22px;height:3px;border-radius:2px;background:rgba(255,255,255,.14);overflow:hidden"><span style="display:block;height:100%;width:${Math.round(ratio * 100)}%;background:${stripe}"></span></div>` : '')
      + '</div>';
  });
  // At a bottom corner the newest work stands nearest the edge, as at the top.
  return `<div style="display:flex;flex-direction:${bottom ? 'column-reverse' : 'column'};gap:5px">${rows.join('')}</div>`;
}
