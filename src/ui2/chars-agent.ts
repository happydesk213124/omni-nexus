import type { AgentChange } from '../domain/character/roster-agent';
import { applyRosterAgent, restoreRosterAgent, runRosterAgent, type AgentPlace, type AgentUndo } from '../services/roster-agent';
import { agentVoices, voiceNames, voiceWayName } from './chars-voice';
import { flushCharacters, listPlace, listRecords, rosterChanged } from './lists-chars';

/**
 * 캐릭터 ⋯ › 모델에게 맡기기: a conversation with the 그림 태그 · 에셋 model about the list on show (이 채팅, 전역 or
 * another bot's). What is asked goes up as a line, what the model looked up as small lines under it (a search, the
 * records it opened), and its plan as a card of ticked rows with 고른 것 적용 · 버리기 right there. Nothing is
 * written before 적용, and the last plan applied can be put back whole (되돌리기).
 *
 * The talk is kept while the settings window is up, so a second request can lean on the first ("그 폴더 이름 바꿔
 * 줘"); what the model is told of it is a line per turn, not the records it read then.
 */
type Line = { who: 'me' | 'bot' | 'step' | 'bad'; text: string };
type Plan = { who: 'plan'; changes: AgentChange[]; off: Set<number>; state: 'open' | 'done' | 'dropped' | 'undone'; place: AgentPlace; before?: AgentUndo; voiceUndo?: Array<() => Promise<void>>; count: number };
type Entry = Line | Plan;

let log: Entry[] = [], busy = '', stopping = false, where = '';
const EXAMPLES = ['작품별로 폴더를 만들어서 나눠 넣어 줘', '별칭이 비어 있는 캐릭터에 흔히 부르는 이름을 넣어 줘', '모든 캐릭터 옷에서 school uniform을 casual clothes로 바꿔 줘'];
const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
const say = (error: unknown): string => String((error as Error)?.message || error).slice(0, 200);

/** The sheet comes up: a talk about another list is not carried over to this one. */
export function openAgent(): void {
  const now = listPlace().scope;
  if (now !== where && !busy) { log = []; where = now; }
}
/** Whether the model is being waited on (the sheet's button is 멈추기 then). */
export const agentBusy = (): boolean => !!busy;

/** The talk so far as the model is told it: who asked what and what came of it, the newest dozen lines. */
function earlier(): string[] {
  const out: string[] = [];
  for (const entry of log) {
    if (entry.who === 'me') out.push(`user: ${entry.text.slice(0, 300)}`);
    else if (entry.who === 'bot') out.push(`assistant: ${entry.text.slice(0, 300)}`);
    else if (entry.who === 'plan') {
      const titles = entry.changes.filter((_, at) => !entry.off.has(at)).map(change => change.title).slice(0, 8).join('; ');
      out.push(entry.state === 'done' ? `applied by the user: ${titles}` : entry.state === 'undone' ? `applied, then undone by the user: ${titles}` : entry.state === 'dropped' ? 'the user discarded that plan' : `plan waiting for the user: ${titles}`);
    }
  }
  return out.slice(-12);
}

function planHtml(plan: Plan, at: number, last: boolean): string {
  const open = plan.state === 'open', on = plan.changes.length - plan.off.size;
  const rows = plan.changes.map((change, i) => {
    const picked = !plan.off.has(i), text = `<span>${esc(change.title)}${change.detail ? `<em>${esc(change.detail).replace(/\n/g, '<br>')}</em>` : ''}</span>`;
    return open
      ? `<button class="hit pick${picked ? ' cur' : ''}" data-act="맡긴 일 · 항목 · ${at} · ${i}" aria-pressed="${picked}"><i class="tick">${picked ? '✓' : ''}</i>${text}</button>`
      : `<div class="hit pick${picked && plan.state === 'done' ? ' cur' : ''}"><i class="tick">${picked && plan.state === 'done' ? '✓' : ''}</i>${text}</div>`;
  }).join('');
  // A voice is not picked until the plan is applied (the picker costs a request): the plan says how it will be.
  const way = open && plan.changes.some((change, i) => change.voice && change.voice.how !== 'clear' && !plan.off.has(i)) ? voiceWayName() : '';
  const head = open ? `${on} / ${plan.changes.length}개 적용 · 누르면 빼요${way ? ` · 목소리는 적용할 때 ${way}로 골라요` : ''}` : plan.state === 'done' ? `${plan.count}개 적용했어요` : plan.state === 'undone' ? '적용했다가 되돌렸어요' : '적용하지 않았어요';
  const foot = open ? `<div class="tbtns"><button class="btn pri" data-act="맡긴 일 · 적용 · ${at}"${busy ? ' disabled' : ''}>고른 것 적용</button><button class="btn" data-act="맡긴 일 · 버리기 · ${at}"${busy ? ' disabled' : ''}>버리기</button></div>`
    : plan.state === 'done' && last && plan.before ? `<div class="tbtns"><button class="btn" data-act="맡긴 일 · 되돌리기 · ${at}"${busy ? ' disabled' : ''}>되돌리기</button></div>` : '';
  return `<div class="cplan${open ? '' : ' shut'}"><p class="hint">${head}</p><div class="card lines">${rows}</div>${foot}</div>`;
}

/** The sheet's body: the talk, oldest first. */
export function agentBody(): string {
  const place = listPlace();
  if (!log.length && !busy) {
    return `<div class="talk"><p class="hint">${esc(place.label)}를 말로 정리해요. 글 모델이 목록에서 필요한 캐릭터만 골라 읽고, 바꿀 것을 먼저 보여 줘요. 적용을 누르기 전에는 아무것도 바뀌지 않아요.</p>`
      + `<div class="cexamples">${EXAMPLES.map((text, at) => `<button class="btn sm" data-act="맡긴 일 · 예 · ${at}">${esc(text)}</button>`).join('')}</div></div>`;
  }
  // 되돌리기 puts the lists back as they were before a plan: only the last one applied can be, or the ones after it would go too.
  const lastDone = log.reduce((found, entry, at) => (entry.who === 'plan' && (entry.state === 'done' || entry.state === 'undone') ? at : found), -1);
  const lines = log.map((entry, at) => {
    if (entry.who === 'plan') return planHtml(entry, at, at === lastDone);
    if (entry.who === 'step') return `<p class="cstep">${esc(entry.text)}</p>`;
    return `<div class="cmsg ${entry.who}">${esc(entry.text).replace(/\n/g, '<br>')}</div>`;
  }).join('');
  return `<div class="talk">${lines}${busy ? `<p class="hint busy">${esc(stopping ? '멈추는 중이에요 · 지금 부른 답까지만 기다려요' : busy)}…</p>` : ''}`
    + `${!busy ? '<div class="cnew"><button class="btn sm" data-act="맡긴 일 · 새로">대화 비우기</button></div>' : ''}</div>`;
}

export interface AgentTools { text: () => string; setText: (text: string) => Promise<void>; redraw: () => void; toast: (text: string) => void }
/** A tap on the sheet. False when it was not one of its own. */
export function agentAct(name: string, tools: AgentTools): boolean {
  if (name === '모델에게 보내기') { void send(tools); return true; }
  if (name === '맡긴 일 멈추기') { if (busy) { stopping = true; tools.redraw(); } return true; }
  const hit = /^맡긴 일 · (항목|적용|버리기|되돌리기|새로|예)(?: · (\d+))?(?: · (\d+))?$/.exec(name);
  if (!hit) return false;
  const [, what, first = '', second = ''] = hit;
  if (what === '예') { void tools.setText(EXAMPLES[Number(first)] || '').then(tools.redraw); return true; }
  if (busy) return true;
  if (what === '새로') { log = []; tools.redraw(); return true; }
  const plan = log[Number(first)];
  if (!plan || plan.who !== 'plan') return true;
  if (what === '항목' && plan.state === 'open') { const at = Number(second); if (plan.off.has(at)) plan.off.delete(at); else plan.off.add(at); tools.redraw(); return true; }
  if (what === '버리기' && plan.state === 'open') { plan.state = 'dropped'; tools.redraw(); return true; }
  if (what === '적용' && plan.state === 'open') { void apply(plan, tools); return true; }
  if (what === '되돌리기' && plan.state === 'done') { void undo(plan, tools); return true; }
  return true;
}

async function send(tools: AgentTools): Promise<void> {
  if (busy) return;
  const text = tools.text().trim(), place = listPlace();
  if (!text) { tools.toast('시킬 말을 먼저 적어 주세요'); return; }
  if (!place.scope) { tools.toast('봇과의 채팅을 연 뒤에 쓸 수 있어요'); return; }
  const before = earlier();
  where = place.scope;
  log.push({ who: 'me', text });
  busy = '글 모델에게 물어보는 중'; stopping = false;
  await tools.setText('');
  tools.redraw();
  try {
    await flushCharacters();
    const run = await runRosterAgent(place, text, before, {
      step: step => { if (step.kind === 'ask') busy = step.text; else log.push({ who: 'step', text: step.text }); tools.redraw(); },
      stopped: () => stopping,
      voices: rows => voiceNames(rows, place.characterId),
    });
    if (run.say) log.push({ who: 'bot', text: run.say });
    for (const note of run.notes) log.push({ who: 'step', text: note });
    if (run.changes.length) log.push({ who: 'plan', changes: run.changes, off: new Set(), state: 'open', place, count: 0 });
    else if (!run.say) log.push({ who: 'bot', text: run.stopped ? '멈췄어요.' : '바꿀 것이 없다는 답이에요.' });
    log.push({ who: 'step', text: `글 모델을 ${run.calls}번 불렀어요${run.stopped ? ' · 멈춤' : ''}` });
  } catch (error) { log.push({ who: 'bad', text: say(error) }); }
  busy = ''; stopping = false;
  tools.redraw();
}

async function apply(plan: Plan, tools: AgentTools): Promise<void> {
  const picked = plan.changes.filter((_, at) => !plan.off.has(at));
  if (!picked.length) { tools.toast('적용할 것을 골라 주세요'); return; }
  busy = '적용하는 중'; tools.redraw();
  try {
    await flushCharacters();
    const done = await applyRosterAgent(plan.place, picked);
    plan.before = done.undo; plan.count = picked.length; plan.state = 'done'; plan.voiceUndo = [];
    await rosterChanged(plan.place.scope);
    // Voices last, over the roster as it now is: whoever the plan renamed is looked up by the new name.
    for (const change of picked) {
      if (!change.voice) continue;
      busy = '어울리는 목소리를 고르는 중'; tools.redraw();
      const ids = new Set(change.voice.ids);
      try {
        const voices = await agentVoices(listRecords().filter(record => ids.has(String(record.id))), plan.place.characterId, change.voice.how);
        plan.voiceUndo.push(voices.undo);
        log.push({ who: 'step', text: `목소리 · ${voices.said}` });
      } catch (error) { log.push({ who: 'bad', text: `목소리를 붙이지 못했어요: ${say(error)}` }); }
    }
    tools.toast(`${picked.length}개를 적용했어요`);
  } catch (error) { log.push({ who: 'bad', text: `적용하지 못했어요: ${say(error)}` }); }
  busy = '';
  tools.redraw();
}

async function undo(plan: Plan, tools: AgentTools): Promise<void> {
  if (!plan.before) return;
  busy = '되돌리는 중'; tools.redraw();
  try {
    await flushCharacters();
    await restoreRosterAgent(plan.place, plan.before);
    for (const back of [...(plan.voiceUndo || [])].reverse()) await back();
    plan.state = 'undone';
    await rosterChanged(plan.place.scope);
    tools.toast('되돌렸어요');
  } catch (error) { log.push({ who: 'bad', text: `되돌리지 못했어요: ${say(error)}` }); }
  busy = '';
  tools.redraw();
}
