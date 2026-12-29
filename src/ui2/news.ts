import { VERSION } from '../core/constants';
import { castLog, clearDebug, logEvents, type DebugEvent } from '../core/debug';
import { collectTriggeredLoreKeys } from '../domain/lore/assemble';
import { fetchHostLorebookEntries } from '../services/lorefilter';
import { currentTtsContext } from '../services/tts-context';
import { actions } from './store';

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
export function logText(castOnly = false): string {
  const rows = castOnly ? castLog() : logEvents();
  return rows.length ? ['Omni Nexus ' + VERSION + (castOnly ? ' · 인물 등록' : ''), ...rows.map(line)].join('\n') : '';
}
export function logBody(): string {
  const text = logText();
  const last = castLog().at(-1);
  const hint = last ? `<p class="hint">인물 등록 · ${esc(line(last))}</p>` : '';
  return text ? hint + `<pre class="logbox">${esc(text)}</pre>` : '<p class="hint">아직 기록이 없어요.</p>';
}
export function clearLog(): void { clearDebug(); }

/** 스크롤 기록: why the chat moved (or was held) while a reply came in, newest first (tools/vendor-patches/scroll-runtime.js). */
const scrollTrace = (): { lines?: () => string[]; clear?: () => void } | undefined => Reflect.get(globalThis, '__OMNI_SCROLL_TRACE__') as { lines?: () => string[]; clear?: () => void } | undefined;
export const scrollText = (): string => (scrollTrace()?.lines?.() || []).slice().reverse().join('\n');
export function scrollBody(): string {
  const text = scrollText();
  return text ? `<pre class="logbox">${esc(text)}</pre>` : '<p class="hint">아직 기록이 없어요. 답장이 오는 동안 위로 올려 읽어 보면 여기에 남아요.</p>';
}
export function clearScroll(): void { scrollTrace()?.clear?.(); }

/**
 * 태그 진단: what turning the open chat's last reply into picture tags would be given. 1.x asked this of the message
 * tapped in the chat (디버그 › 태깅); here it is the last reply, the one a 태그 생성 would work on. The answer is the
 * backend's own report (`/v1/debug/asset-tags`), shown as it is.
 */
let probe = '', probing = false;
export const probeText = (): string => probe;
export function probeBody(): string {
  const lead = '<p class="hint">마지막 답장을 그림 태그로 바꿀 때 어떤 로어북 항목과 에셋이 쓰이는지 보여 줘요.</p>';
  return lead + (probing ? '<p class="hint">진단하는 중…</p>' : probe ? `<pre class="logbox">${esc(probe)}</pre>` : '');
}
export async function runProbe(changed: () => void): Promise<void> {
  if (probing) return;
  probing = true; changed();
  try {
    const request = actions()?.request, target = { session_id: '', character_id: '', ...actions()?.characterTarget?.() };
    if (!request) throw new Error('창이 아직 준비되지 않았어요');
    const context = await currentTtsContext({ chatOnly: true });
    const reply = [...context.messages].reverse().find(message => message?.role !== 'user' && String(message?.data || '').trim());
    if (!reply) throw new Error('이 채팅에는 답장이 없어요');
    const message = String(reply.data || ''), entries = await fetchHostLorebookEntries();
    // The lorebook as the backend reads it: no folders, at most 500 entries.
    const lorebook = (entries as unknown as Record<string, unknown>[]).filter(entry => entry && entry.mode !== 'folder').slice(0, 500).map(entry => ({
      comment: String(entry.comment || ''), content: String(entry.content || ''), key: Array.isArray(entry.key) ? entry.key.join(', ') : String(entry.key || ''),
      secondkey: Array.isArray(entry.secondkey) ? entry.secondkey.join(', ') : String(entry.secondkey || ''), alwaysActive: entry.alwaysActive === true, mode: String(entry.mode || ''),
    }));
    const roster = await request(`/v1/characters?session_id=${encodeURIComponent(target.session_id)}&character_id=${encodeURIComponent(target.character_id)}`).catch(() => ({})) as { characters?: unknown[]; global?: unknown[] };
    const answer = await request('/v1/debug/asset-tags', { message, lorebook, lore_trigger_keys: collectTriggeredLoreKeys(entries, message), character_id: target.character_id,
      roster: [...(roster.characters || []), ...(roster.global || [])], selected: { role: 'char', preview: message.slice(0, 80) } }, 60000) as { ok?: boolean; report?: unknown; error?: { message?: string } };
    if (answer?.ok === false) throw new Error(answer.error?.message || '진단하지 못했어요');
    probe = JSON.stringify(answer?.report ?? answer, null, 2);
  } catch (error) { probe = `진단하지 못했어요 · ${String((error as Error)?.message || error)}`; }
  probing = false; changed();
}
