import { VERSION } from '../core/constants';
import { clearDebug, debugSnapshot, type DebugEvent } from '../core/debug';

/**
 * 관리 › 업데이트 내역 and 기록, as sheets of the shell.
 *
 * The update notes are written once, into the frozen UI's own 업데이트 내역 pane (tools/release.mjs adds a card a
 * version there). That pane is always in the document (it is the tab the frozen UI is parked on while a 2.0 page
 * shows), so the cards are read from it and drawn again with the shell's own type and colours: nothing of the 1.x
 * screen is slotted in.
 */
const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));

export const versionNow = (): string => VERSION;

export function newsBody(): string {
  // A version's card: `.card` as the release script writes it, `.block` once the settings layout has restyled it.
  const cards = [...document.querySelectorAll('#changelog .card, #changelog .block')]
    // only the versions: the pane's own heading card (how to unfold older notes there) is not one
    .filter(card => /^\d/.test(card.querySelector(':scope > strong')?.textContent?.trim() || ''));
  if (!cards.length) return '<p class="hint">업데이트 내역을 읽지 못했어요.</p>';
  return `<div class="news">${cards.map(card => {
    const title = card.querySelector('strong')?.textContent?.trim() || '', sub = card.querySelector('.muted')?.textContent?.trim() || '';
    // A line is its words, with what was set in bold kept bold; nothing else of the old markup comes over.
    const items = [...card.querySelectorAll('li')].map(line => `<li>${[...line.childNodes].map(node => (node.nodeName === 'STRONG' || node.nodeName === 'B' ? `<b>${esc(node.textContent)}</b>` : esc(node.textContent))).join('')}</li>`).join('');
    return `<div class="card"><b>${esc(title)}</b>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}${items ? `<ul>${items}</ul>` : ''}</div>`;
  }).join('')}</div>`;
}

const clock = (at: number): string => { const day = new Date(at); return [day.getHours(), day.getMinutes(), day.getSeconds()].map(part => String(part).padStart(2, '0')).join(':'); };
function line(event: DebugEvent): string {
  const said = event.message == null ? '' : String(event.message);
  return `${clock(event.t)} ${event.level.padEnd(5)} ${event.stage}${event.ms != null ? ` ${event.ms}ms` : ''}${said ? `  ${said}` : ''}`;
}
/** The newest lines of the log as text, newest last: what the sheet shows and what 「기록 복사」 copies. */
export function logText(): string {
  const snapshot = debugSnapshot() as { recent?: DebugEvent[]; events?: DebugEvent[] };
  const rows = snapshot.recent || snapshot.events || [];
  return rows.map(line).join('\n');
}
export function logBody(): string {
  const text = logText();
  return text ? `<pre class="logbox">${esc(text)}</pre>` : '<p class="hint">아직 기록이 없어요.</p>';
}
export function clearLog(): void { clearDebug(); }
