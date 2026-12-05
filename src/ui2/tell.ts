import type { CommandPreset } from '../core/types';
import { applyTell, planTell, type TellLine } from './lists-chars';
import { actions } from './store';

/**
 * 말로 고치기 (a character's sheet): its 프리셋 (words kept to tap in again, the card's command_presets, as 1.x kept
 * them) and what the model would change, shown as a log with 이대로 고치기 · 안 고치기 right there. Both come up as a
 * popup over the sheet: as chips and a section under the box they took half the sheet and moved it about, and before
 * that the answer was one squeezed line in a confirm.
 */
type Answer = { lines: TellLine[]; plan: unknown } | null;
let asking = false, answer: Answer = null, empty = false, failed = '', picking = false;
let presets: CommandPreset[] | null = null, reading: Promise<void> | undefined, starters = true;

// Until something is kept, the words the sheet used to suggest stand in (kept for real once one is saved or taken out).
const STARTERS = ['머리를 길게', '안경 추가', '교복으로 갈아입히기', '키를 크게', '눈을 빨갛게', '소품은 빼기', '옷은 그대로, 머리만'];
const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
const nameOf = (text: string): string => { const line = text.replace(/\s+/g, ' ').trim(); return line.length > 16 ? `${line.slice(0, 16)}…` : line; };

/** Read once, when the sheet first comes up. */
export function loadTellPresets(redraw: () => void): void {
  if (presets || reading) return;
  reading = Promise.resolve(actions()?.request?.('/v1/character-command-presets')).then(reply => {
    const items = (reply as { items?: CommandPreset[] } | undefined)?.items;
    starters = !Array.isArray(items) || !items.length;
    presets = starters ? STARTERS.map((cmd, at) => ({ id: `starter_${at}`, name: cmd, cmd })) : items!;
  }, () => { presets = STARTERS.map((cmd, at) => ({ id: `starter_${at}`, name: cmd, cmd })); }).finally(() => { reading = undefined; redraw(); });
}
/** The sheet closed: next time it opens on an empty answer. */
export function forgetTell(): void { picking = false; if (!asking) { answer = null; empty = false; failed = ''; } }

/** The 프리셋 row: two buttons side by side, the list itself in a popup. */
export function tellPresetChips(): Array<[string, string, string, string]> {
  return [['프리셋 고르기', '', '', '말 프리셋 고르기'], ['지금 말 저장', '', '', '말 프리셋 저장']];
}

/** The list as it is to be kept, less one: the stand-ins become kept ones of their own the first time anything is. */
const kept = (without = ''): CommandPreset[] => (presets || []).filter(item => item.id !== without)
  .map((item, at) => (item.id.startsWith('starter_') ? { ...item, id: `cmd_${Date.now()}_${at}` } : item));
async function keep(next: CommandPreset[]): Promise<void> {
  const reply = await actions()?.request?.('/v1/character-command-presets', { items: next }) as { ok?: boolean; items?: CommandPreset[] } | undefined;
  if (!reply || reply.ok === false) throw new Error('프리셋을 저장하지 못했어요');
  presets = Array.isArray(reply.items) ? reply.items : next;
  starters = false;
}

/** A popup over the sheet: the shade and its header (the shade does what `shut` does; none, it does nothing). */
const pop = (title: string, shut: string, inner: string, tail = ''): string =>
  `<div class="tileshade"${shut ? ` data-act="${shut}"` : ''}></div><div class="tilepop tellplan"><header><b>${title}</b>`
  + `${shut ? `<button class="btn sm" data-act="${shut}">닫기</button>` : ''}</header><div class="tilescroll">${inner}</div>${tail}</div>`;

/** Over the sheet when there is one: the 프리셋 list, or what the model would change with the two answers to it. */
export function tellBelow(text: string): string {
  if (asking) return pop('고칠 것을 받는 중', '', '<div class="card"><p class="hint" style="margin:12px 14px"><span class="spin"></span> 글 모델에게 물어보고 있어요…</p></div>');
  if (failed) return pop('고치지 못했어요', '말로 고치기 · 닫기', `<div class="card"><p class="under warn" style="margin:12px 14px">${esc(failed)}</p></div>`);
  if (empty) return pop('바꿀 것이 없어요', '말로 고치기 · 닫기', '<div class="card"><p class="hint" style="margin:12px 14px">바꿀 것이 없다는 답이에요. 말을 바꿔서 다시 시켜 보세요.</p></div>');
  if (answer) {
    const line = (row: TellLine): string => {
      const tone = row.how === '+' ? 'add' : row.how === '−' ? 'del' : 'set';
      const to = row.how === '→' ? `${row.was ? `<s>${esc(row.was)}</s>` : '<i class="none">비어 있음</i>'} → ${esc(row.to)}` : `${esc(row.how)} ${esc(row.to)}`;
      return `<div class="tl"><span class="k">${esc(row.what || '바뀜')}</span><span class="v ${tone}">${to}</span></div>`;
    };
    return pop(`이렇게 바뀌어요 · ${answer.lines.length}곳`, '말로 고치기 · 안 고침', `<div class="card"><div class="tlog">${answer.lines.map(line).join('')}</div></div>`,
      '<div class="tbtns"><button class="btn pri" data-act="말로 고치기 · 이대로">이대로 고치기</button><button class="btn" data-act="말로 고치기 · 안 고침">안 고치기</button></div>');
  }
  if (!picking) return '';
  // Every kept one as a tile, as the image presets are: a tap on it puts the words in the box and closes the list;
  // 복제 and 삭제 under each leave the list up.
  const now = text.trim();
  const tile = (item: CommandPreset): string => {
    const name = item.name || nameOf(item.cmd), same = name === item.cmd.replace(/\s+/g, ' ').trim(), id = esc(item.id);
    return `<div class="ptile${now && item.cmd.trim() === now ? ' cur' : ''}"><button class="take" data-act="말 프리셋 · ${id}"><b>${esc(name)}</b>${same ? '' : `<em>${esc(item.cmd)}</em>`}</button>`
      + `<div class="pacts"><button data-act="말 프리셋 복제 · ${id}">복제</button><button class="bad" data-act="말 프리셋 지우기 · ${id}">삭제</button></div></div>`;
  };
  const list = presets?.length ? `<div class="ptiles">${presets.map(tile).join('')}</div>` : '<div class="card"><p class="hint" style="margin:12px 14px">저장한 프리셋이 없어요. 말을 적고 지금 말 저장을 눌러 보세요.</p></div>';
  return pop(`프리셋 고르기 · ${presets?.length || 0}개`, '말 프리셋 닫기', list);
}

export interface TellTools { text: () => string; lore: () => boolean; setText: (text: string) => Promise<void>; redraw: () => void; toast: (text: string) => void; done: () => void }
/** A tap on the sheet. False when it was not one of its own. */
export async function tellAct(name: string, tools: TellTools): Promise<boolean> {
  const say = (error: unknown): string => String((error as Error)?.message || error).slice(0, 160);
  if (name === '모델에게 시키기') {
    if (asking) return true;
    if (!tools.text().trim()) { tools.toast('고칠 말을 먼저 적어 주세요'); return true; }
    asking = true; picking = false; answer = null; empty = false; failed = ''; tools.redraw();
    try {
      const plan = await planTell(tools.text(), tools.lore());
      answer = plan; empty = !plan;
    } catch (error) { failed = say(error); }
    asking = false; tools.redraw();
    return true;
  }
  if (name === '말로 고치기 · 안 고침') { answer = null; tools.redraw(); return true; }
  if (name === '말로 고치기 · 닫기') { empty = false; failed = ''; tools.redraw(); return true; }
  if (name === '말 프리셋 고르기') { picking = true; tools.redraw(); return true; }
  if (name === '말 프리셋 닫기') { picking = false; tools.redraw(); return true; }
  if (name === '말로 고치기 · 이대로') {
    if (!answer) return true;
    const plan = answer.plan;
    try { await applyTell(plan); answer = null; await tools.setText(''); tools.toast('고쳤어요'); tools.done(); } catch (error) { tools.toast(say(error)); }
    return true;
  }
  const take = /^말 프리셋 · (.+)$/.exec(name);
  if (take) { const row = presets?.find(item => item.id === take[1]); picking = false; if (row) await tools.setText(row.cmd); tools.redraw(); return true; }
  if (name === '말 프리셋 저장') {
    const cmd = tools.text().trim();
    if (!cmd) { tools.toast('저장할 말을 먼저 적어 주세요'); return true; }
    try { await keep([...kept(), { id: `cmd_${Date.now()}`, name: nameOf(cmd), cmd }]); tools.toast('프리셋으로 저장했어요'); tools.redraw(); } catch (error) { tools.toast(say(error)); }
    return true;
  }
  // 복제: a copy right after the one it came from, to change a little.
  const copy = /^말 프리셋 복제 · (.+)$/.exec(name);
  if (copy) {
    const all = kept(), at = (presets || []).findIndex(item => item.id === copy[1]);
    if (at < 0) return true;
    const from = all[at];
    all.splice(at + 1, 0, { ...from, id: `cmd_${Date.now()}_copy`, name: `${from.name || nameOf(from.cmd)} 사본` });
    try { await keep(all); tools.toast('복제했어요'); tools.redraw(); } catch (error) { tools.toast(say(error)); }
    return true;
  }
  const drop = /^말 프리셋 지우기 · (.+)$/.exec(name);
  if (drop) {
    try { await keep(kept(drop[1])); tools.toast('프리셋을 지웠어요'); tools.redraw(); } catch (error) { tools.toast(say(error)); }
    return true;
  }
  return false;
}
