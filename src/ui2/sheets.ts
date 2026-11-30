import { family, forSlot, type ShellRow } from './binds';
import { actions, read, writeMany } from './store';

/**
 * What the shell's sheets need beyond rows: which connection a shared sheet is editing (its slot), the key sheet
 * (keys are write-only: the stored ones are shown by their last characters, never read back), the buttons at the
 * foot of a connection sheet, and the state shown at the end of each row that opens one.
 */
export interface Sheet { key: string; arg?: string; tab?: number; from?: string }
type Rows = Record<string, ShellRow & { n?: string; note?: string }>;
export interface Ui { V: Record<string, unknown>; R: Rows; toast: (text: string) => void; redraw: () => void }

let now: Sheet | null = null;
let under: Sheet[] = [];
export function seen(sheet: Sheet | null | undefined, stack: Sheet[] | undefined): void { now = sheet ?? null; under = stack ?? []; }
export const sheetNow = (): Sheet | null => now;

/** The slot of the sheet on top: that of the row that opened it, or of the sheet it was opened from. */
export function slotNow(R: Rows): string | undefined {
  for (let at = under.length - 1; at >= 0; at--) {
    const slot = R[under[at]?.from || '']?.slot;
    if (slot) return slot;
  }
  return undefined;
}

/** The key row a key sheet was opened from, with its key made whole. */
function keyRow(R: Rows): ShellRow | undefined {
  const row = R[now?.from || ''];
  if (!row || (row.special !== 'keys' && row.special !== 'key')) return undefined;
  // The slot of a key row is that of the sheet under the key sheet.
  let slot: string | undefined;
  for (let at = under.length - 2; at >= 0 && !slot; at--) slot = R[under[at]?.from || '']?.slot;
  return forSlot(row, slot);
}

const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, mark => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[mark]!));
const NEW_KEY = 'u2-new-key';

/** The key sheet: the stored keys by their endings, a place to paste new ones, and the two things done with them. */
export function body(sheet: Sheet, ui: Ui): string | undefined {
  if (sheet.key !== 'keys') return undefined;
  const row = keyRow(ui.R);
  if (!row) return undefined;
  const many = row.special === 'keys';
  const ends = many ? ((read(`${row.key}_suffixes`) as string[] | undefined) || []) : [];
  const has = many ? ends.length > 0 : !!read(`${row.key}_configured`);
  const stored = many
    ? ends.map(end => `<div class="row"><div class="name"><span>•••• ${esc(end)}</span></div></div>`).join('')
    : has ? `<div class="row"><div class="name"><span>넣어 둔 키가 있어요</span></div></div>` : '';
  return `<section><h2>넣어 둔 키</h2><div class="card">${stored || `<div class="row"><div class="name"><span>없음</span></div></div>`}</div></section>`
    + `<section><h2>새 키</h2><div class="card"><div class="row col"><div class="name"><span>${many ? '한 줄에 키 하나' : '키'}</span>${has ? `<span class="say on">저장하면 넣어 둔 키를 대신해요.</span>` : ''}</div>`
    + `<div class="ctl">${many ? `<textarea class="field" data-in="${NEW_KEY}" placeholder="붙여 넣기">${esc(ui.V[NEW_KEY])}</textarea>` : `<input class="field" type="password" autocomplete="off" data-in="${NEW_KEY}" placeholder="붙여 넣기" value="${esc(ui.V[NEW_KEY])}">`}</div></div>`
    + `<div class="row"><div class="name blank"><span></span></div><div class="ctl"><button class="btn sm pri" data-act="키 저장">저장</button>${has ? `<button class="btn sm bad" data-act="키 모두 지우기">${many ? '모두 지우기' : '지우기'}</button>` : ''}</div></div></div></section>`;
}

type Reply = { ok?: boolean; message?: string };
async function test(path: string, send: Record<string, unknown>, ui: Ui): Promise<void> {
  ui.toast('확인하는 중…');
  try {
    const reply = await actions()?.request?.(path, send, 60000) as Reply | undefined;
    ui.toast(reply?.ok ? `연결됐어요${reply.message ? ` · ${reply.message.slice(0, 80)}` : ''}` : `연결하지 못했어요 · ${String(reply?.message || '').slice(0, 120)}`);
  } catch (error) {
    ui.toast(`연결하지 못했어요 · ${String((error as Error)?.message || error).slice(0, 120)}`);
  }
}

/** Clearing keys, by what the button is called; run only after the reader confirms. */
const CLEAR: Record<string, () => Record<string, unknown>> = {
  'V5 키': () => ({ 'nai.api_keys_v5': [], 'nai.clearApiKeysV5': true }),
  'V4 키': () => ({ 'nai.api_keys_v4': [], 'nai.clearApiKeysV4': true }),
};
let asking: (() => Promise<void>) | null = null;

/** A button in a sheet. True when it was handled here; a delete is only noted, and runs from `done`. */
export function act(name: string, sheet: Sheet | null, ui: Ui): boolean {
  asking = null;
  if (!sheet) return false;
  if (sheet.key === 'keys') {
    const row = keyRow(ui.R);
    if (!row) return false;
    const many = row.special === 'keys', key = String(row.key);
    if (name === '키 저장') {
      const lines = String(ui.V[NEW_KEY] || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      if (!lines.length) { ui.toast('키를 붙여 넣어 주세요'); return true; }
      void writeMany({ [key]: many ? lines : lines[0] }).then(ok => { if (ok) { ui.V[NEW_KEY] = ''; ui.toast('저장했어요'); ui.redraw(); } });
      return true;
    }
    if (name === '키 모두 지우기') {
      const flag = many ? `${key.replace('api_keys_v', 'clearApiKeysV')}` : key.replace(/api_key$/, 'clearApiKey');
      asking = async () => { if (await writeMany({ [key]: many ? [] : '', [flag]: true })) { ui.toast('지웠어요'); ui.redraw(); } };
      return false;
    }
  }
  if (CLEAR[name]) { asking = async () => { if (await writeMany(CLEAR[name]!())) { ui.toast('지웠어요'); ui.redraw(); } }; return false; }
  if (name === '연결 확인') {
    if (sheet.key === 'nai' || sheet.key === 'comfy') { void test('/v1/nai/test', {}, ui); return true; }
    // Only the 그림 태그 model is tested from here: the route tests the main model, and a role's own model has no test of its own yet.
    if (sheet.key === 'llm' && (slotNow(ui.R) === 'llm' || read(`${slotNow(ui.R)}.follow_main`) === true)) { void test('/v1/models/test', {}, ui); return true; }
  }
  return false;
}

/** The reader said yes to the delete noted by `act`. */
export function done(): boolean {
  if (!asking) return false;
  void asking();
  asking = null;
  return true;
}

const SOURCES: Record<string, string> = { custom: '직접 연결', main: 'Risu 메인', aux: 'Risu 보조', memory: 'Risu 보조 · 장기기억', translate: 'Risu 보조 · 번역', emotion: 'Risu 보조 · 감정', other: 'Risu 보조 · 기타' };
function llmState(slot: string): [string, string] {
  if (slot !== 'llm' && read(`${slot}.follow_main`) === true) return ['off', '그림 태그와 같음'];
  const source = String(read(`${slot}.source`) || 'custom');
  if (source !== 'custom') return ['', SOURCES[source] || source];
  return read(`${slot}.model`) && (read(`${slot}.api_key_configured`) || read(`${slot}.service_account_configured`)) ? ['', String(read(`${slot}.model`)).split('/').pop()!.slice(0, 18)] : ['warn', '키 필요'];
}

/** What a row that opens a connection shows at its end. Keyed by the row's name: one name is one thing in the shell. */
const STATES: Record<string, (row: ShellRow) => string | [string, string]> = {
  NovelAI: () => (read('nai.backend') === 'comfy' ? ['off', '안 씀'] : read('nai.api_keys_v5_configured') || read('nai.api_keys_v4_configured') || read('nai.api_key_configured') ? ['', `V${family()}`] : ['warn', '키 필요']),
  ComfyUI: () => (read('nai.backend') !== 'comfy' ? ['off', '안 씀'] : String(read('nai.comfy_workflow_json') || '').trim() ? ['', '연결됨'] : ['warn', '워크플로 필요']),
  '그림 태그 쓰기': row => llmState(row.slot || 'llm'),
  '만화 태그 쓰기': row => llmState(row.slot || 'llm'),
  '그림 보고 외형 읽기': row => llmState(row.slot || 'llm'),
  '캐릭터 · 에셋 만들기': row => llmState(row.slot || 'llm'),
};
export function state(row: ShellRow & { n?: string; note?: string }): string | [string, string] {
  const real = STATES[row.n || '']?.(row);
  if (real !== undefined) return real;
  // The shell's mock numbers ("42개", "Opus · 9,820") are not this reader's: a hint with no number in it stays.
  return row.note && !/\d/.test(row.note) ? row.note : '';
}
