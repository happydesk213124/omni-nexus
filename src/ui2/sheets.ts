import { getConfig } from '../services/context';
import { nightmareCatalog } from '../providers/comfy/nightmare';
import { testEmbedding } from '../providers/embedding/client';
import { versionNow } from './news';
import { tagRulesState } from './tag-rules';
import { effectMarks } from './lists-words';
import { testWorkConnection } from '../providers/works';
import { soundEmbedSettings } from '../providers/sound/embed';
import { soundData } from '../storage/sound-store';
import { ttsData } from '../storage/tts-store';
import { testTtsConnection, type TtsConnection } from '../tts-ui/connection-tests';
import { EMOTION_EXCLUDE_DEFAULT } from '../domain/emotion/emotions';
import { family, forSlot, type ShellRow } from './binds';
import { voiceName } from './chars-voice';
import { canRestorePrompts, deletePreset, presetDeletable, resetAllPrompts, resetPrompt, savePreset } from './notes';
import { actions, read, write, writeMany } from './store';

/**
 * What the shell's sheets need beyond rows: which connection a shared sheet is editing (its slot), the key sheet
 * (keys are write-only: the stored ones are shown by their last characters, never read back), the buttons at the
 * foot of a connection sheet, and the state shown at the end of each row that opens one.
 */
export interface Sheet { key: string; arg?: string; tab?: number; from?: string }
type Rows = Record<string, ShellRow & { n?: string; note?: string }>;
export interface Ui {
  V: Record<string, unknown>; R: Rows; toast: (text: string, stay?: boolean) => void; redraw: () => void; openSheet: (key: string, arg: string) => void;
  closeLayer: (which: string) => void; MULTI: Record<string, Set<string> | null | undefined>; SEL: Record<string, string | undefined>;
}

let now: Sheet | null = null;
let under: Sheet[] = [];
export function seen(sheet: Sheet | null | undefined, stack: Sheet[] | undefined): void { now = sheet ?? null; under = stack ?? []; }
export const sheetNow = (): Sheet | null => now;
/** The sheet under the one on top (a list opened from a sheet to pick something for it). */
export const sheetBelow = (): Sheet | undefined => under[under.length - 2];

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
  const has = many ? ends.length > 0 : !!read(String(row.key).includes(':') ? String(row.key) : `${row.key}_configured`);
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

/** A test that runs here, not through a route: what it resolves with is told to the reader, and so is why it failed. */
async function say(run: () => Promise<string>, ui: Ui): Promise<void> {
  ui.toast('확인하는 중…');
  try { ui.toast((await run()).slice(0, 140)); } catch (error) { ui.toast(`연결하지 못했어요 · ${String((error as Error)?.message || error).slice(0, 120)}`); }
}

/** Clearing keys, by what the button is called; run only after the reader confirms. */
const CLEAR: Record<string, () => Record<string, unknown>> = {
  'V5 키': () => ({ 'nai.api_keys_v5': [], 'nai.clearApiKeysV5': true }),
  'V4 키': () => ({ 'nai.api_keys_v4': [], 'nai.clearApiKeysV4': true }),
};
let asking: (() => Promise<void>) | null = null;

// Only query the phone when the user asks. Retain a saved selection on reopen.
let catalog: Awaited<ReturnType<typeof nightmareCatalog>> & { url: string } | undefined;
export function nightmareOptions(key: string): [string, string][] {
  const list = catalog && catalog.url === read('nai.nightmare_url')
    ? (key === 'nai.nightmare_model' ? catalog.models : catalog.samplers) : [];
  const selected = String(read(key) || '');
  return [['', '앱 기본값'], ...Array.from(new Set([...list, selected].filter(Boolean)), (v): [string, string] => [v, v])];
}

/** A button in a sheet. True when it was handled here; a delete is only noted, and runs from `done`. */
export function act(name: string, sheet: Sheet | null, ui: Ui): boolean {
  asking = null;
  const then = (work: Promise<unknown>, said: string): void => { void work.then(() => { ui.toast(said); ui.redraw(); }, error => ui.toast(String((error as Error)?.message || error).slice(0, 120))); };
  if (!sheet) {
    if (name !== '초기값으로 되돌리기') return false;
    if (!canRestorePrompts()) return true;
    ui.openSheet('restorePrompts', name);
    asking = async () => {
      try {
        await resetAllPrompts();
        ui.toast('수정한 내용을 초기값으로 되돌렸어요');
      } catch { ui.toast('일부 내용을 되돌리지 못했어요. 다시 시도해 주세요.'); }
      finally { ui.redraw(); }
    };
    return true;
  }
  if (sheet.key === 'noteEdit' || sheet.key === 'noteEdit2' || sheet.key === 'liteNoteComicEdit' || sheet.key === 'liteNotePovEdit') {
    const second = sheet.key === 'noteEdit2';
    if (name === '프리셋으로 저장') { void savePreset(second, sheet.key).then(said => { ui.toast(said); ui.redraw(); }, error => ui.toast(String((error as Error)?.message || error))); return true; }
    if (name === '이 프리셋 삭제') {
      if (!presetDeletable(second, sheet.key)) { ui.toast('내 프리셋만 지울 수 있어요'); return true; }
      asking = async () => { await deletePreset(second, sheet.key); ui.toast('지웠어요 · 직접 입력으로 돌아왔어요'); ui.redraw(); };
      return false;
    }
  }
  if (name === '기본값으로') {
    const slot = slotNow(ui.R) || '';
    // A prompt goes back to the text it shipped with; the comic note can be cleared; 표정 그리는 법 resets what 1.x reset, the tags left out.
    if (slot.startsWith('prm:')) { asking = async () => { await resetPrompt(slot.slice(4)); ui.toast('기본값으로 돌렸어요'); ui.redraw(); }; return false; }
    if (slot === 'card.comic_author_note' || slot === 'card.pov_author_note') { asking = async () => { await write(slot, ''); ui.toast('비웠어요'); ui.redraw(); }; return false; }
    if (sheet.key === 'faceDraw') { then(write('emo:excludeTags', EMOTION_EXCLUDE_DEFAULT), '빼는 태그를 기본값으로 돌렸어요'); return true; }
  }
  if (sheet.key === 'keys') {
    const row = keyRow(ui.R);
    if (!row) return false;
    const many = row.special === 'keys', key = String(row.key);
    if (name === '키 저장') {
      const lines = String(ui.V[NEW_KEY] || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      if (!lines.length) { ui.toast('키를 붙여 넣어 주세요'); return true; }
      const also = row.alsoWhen && read(row.alsoWhen[0]) === row.alsoWhen[1] ? { [row.alsoWhen[2]]: lines[0] } : {};
      void writeMany({ [key]: many ? lines : lines[0], ...also }).then(ok => { if (ok) { ui.V[NEW_KEY] = ''; ui.toast('저장했어요'); ui.redraw(); } });
      return true;
    }
    if (name === '키 모두 지우기') {
      // Plugin settings clear a key by a flag sent with it; the device stores just hold an empty one.
      const flag = many ? `${key.replace('api_keys_v', 'clearApiKeysV')}` : key.replace(/api_key$/, 'clearApiKey');
      const also = row.alsoWhen && read(row.alsoWhen[0]) === row.alsoWhen[1] ? { [row.alsoWhen[2]]: '' } : {};
      const gone = key.includes(':') ? { [key]: '', ...also } : { [key]: many ? [] : '', [flag]: true };
      asking = async () => { if (await writeMany(gone)) { ui.toast('지웠어요'); ui.redraw(); } };
      return false;
    }
  }
  if (CLEAR[name]) { asking = async () => { if (await writeMany(CLEAR[name]!())) { ui.toast('지웠어요'); ui.redraw(); } }; return false; }
  if (name === '연결 확인') {
    if (sheet.key === 'nightmare') {
      void say(async () => {
        await actions()?.flush?.();
        const nai = getConfig().nai;
        const result = await nightmareCatalog(nai);
        catalog = { ...result, url: nai.nightmare_url };
        ui.redraw();
        return result.models.length ? `연결됐어요 · 모델 ${result.models.length}개 · 샘플러 ${result.samplers.length}개` : '연결됐어요 · Nightmare 앱에서 그림 모델을 설치해 주세요.';
      }, ui);
      return true;
    }
    const slot = slotNow(ui.R);
    const sound: TtsConnection | undefined = sheet.key === 'tts' ? String(read('tts:engine') || 'fish') as TtsConnection
      : slot === 'jev' ? 'jev' : slot === 'trans' || slot === 'tts:translation.llm' ? 'translation' : slot === 'tts:llm' ? 'llm' : undefined;
    if (sound) { void say(() => testTtsConnection(sound), ui); return true; }
    if (slot === 'booru') { void say(testWorkConnection,ui);return true; }
    if (slot === 'embed') {
      void say(async () => {
        const settings = soundEmbedSettings(soundData().settings, ttsData().settings);
        if (!settings) throw new Error('키가 없어요');
        const reply = await testEmbedding(settings);
        return `연결 성공 · ${reply.model} · ${reply.dims}차원`;
      }, ui);
      return true;
    }
    if (slot === 'sfxgen') { ui.toast('이 키는 효과음을 만들 때 처음 쓰여요'); return true; }
    if (sheet.key === 'nai' || sheet.key === 'comfy') { void test('/v1/nai/test', { check_backend: sheet.key }, ui); return true; }
    // Only the 그림 태그 model is tested from here: the route tests the main model, and a role's own model has no test of its own yet.
    if (sheet.key === 'llm' && (slotNow(ui.R) === 'llm' || read(`${slotNow(ui.R)}.follow_main`) === true)) { void test('/v1/models/test', {}, ui); return true; }
  }
  return false;
}

/** Asks in the shell's small sheet and runs `work` on a yes: for what replaces or deletes, wherever the button is. */
export function confirm(question: string, work: () => Promise<void>, ui: Ui): void {
  ui.openSheet('ask', question);
  asking = () => work().catch(error => ui.toast(String((error as Error)?.message || error).slice(0, 140)));
}

/** The reader said yes to the delete noted by `act`. */
export function done(): boolean {
  if (!asking) return false;
  void asking();
  asking = null;
  return true;
}

/** Whether the voice engine in use has what it needs to speak. */
const ENGINES: Record<string, () => boolean> = {
  fish: () => !!(read('tts:fish.key') || (read('tts:fish.via') === 'openrouter' && (read('tts:fish.routerKey') || read('tts:jev.key')))),
  irodori: () => !!read('tts:irodori.url'),
  gemini: () => !!(read('tts:gemini.via') === 'vertex' ? read('tts:gemini.serviceAccountJson') : read('tts:gemini.key')),
  elevenlabs: () => !!read('tts:eleven.key'),
  qwen3: () => !!read('tts:qwen3.url'),
  voicevox: () => !!read('tts:voicevox.url'),
};
const ENGINE_NAMES: Record<string, string> = { fish: 'Fish Audio', irodori: 'Irodori', gemini: 'Gemini', elevenlabs: 'ElevenLabs', qwen3: 'Qwen3-TTS', voicevox: 'VOICEVOX' };
const WAYS: Record<string, string> = { llm: '글 모델', 'google-free': 'Google 무료', google: 'Google Cloud', deepl: 'DeepL' };
const SOURCES: Record<string, string> = { custom: '직접 연결', main: 'Risu 메인', aux: 'Risu 보조', memory: 'Risu 보조 · 장기기억', translate: 'Risu 보조 · 번역', emotion: 'Risu 보조 · 감정', other: 'Risu 보조 · 기타' };
function llmState(slot: string): [string, string] {
  if (slot !== 'llm' && read(`${slot}.follow_main`) === true) return ['off', '그림 태그와 같음'];
  const source = String(read(`${slot}.source`) || 'custom');
  if (source !== 'custom') return ['', SOURCES[source] || source];
  return read(`${slot}.model`) && (read(`${slot}.api_key_configured`) || read(`${slot}.service_account_configured`) || read(`${slot}.api_key`)) ? ['', String(read(`${slot}.model`)).split('/').pop()!.slice(0, 18)] : ['warn', '키 필요'];
}

/** What a row that opens a connection shows at its end. Keyed by the row's name: one name is one thing in the shell. */
const STATES: Record<string, (row: ShellRow) => string | [string, string]> = {
  Nightmare: () => read('nai.backend') !== 'nightmare' ? ['off', '안 씀'] : read('nai.nightmare_api_key_configured') && read('nai.nightmare_url') ? ['', '사용 중'] : ['warn', '연결 필요'],
  NovelAI: () => (read('nai.backend') !== 'nai' ? ['off', '안 씀'] : read('nai.api_keys_v5_configured') || read('nai.api_keys_v4_configured') || read('nai.api_key_configured') ? ['', `V${family()}`] : ['warn', '키 필요']),
  ComfyUI: () => (read('nai.backend') !== 'comfy' ? ['off', '안 씀'] : String(read('nai.comfy_workflow_json') || '').trim() ? ['', '연결됨'] : ['warn', '워크플로 필요']),
  '그림 태그 쓰기': row => llmState(row.slot || 'llm'),
  '만화 태그 쓰기': row => llmState(row.slot || 'llm'),
  '그림 보고 외형 읽기': row => llmState(row.slot || 'llm'),
  '캐릭터 · 에셋 만들기': row => llmState(row.slot || 'llm'),
  '목소리 연결': () => { const engine = String(read('tts:engine') || 'fish'); return ENGINES[engine]?.() ? ['', ENGINE_NAMES[engine] || engine] : ['warn', '연결 필요']; },
  '효과음 · 음악 만들기': () => (read('snd:elevenKey') ? ['', '키 있음'] : ['off', '안 씀']),
  '글 모델': row => llmState(row.slot || 'tts:llm'),
  '원작 태그 검색기': () => {
    const site=read('work:site');
    if(site==='dan')return [read('work:danLogin')&&read('work:danKey')?'':'warn','Danbooru'];
    if(site==='gel')return [read('work:gelId')&&read('work:gelKey')?'':'warn','Gelbooru'];
    return ['', 'Safebooru'];
  },
  JEV: () => (read('tts:jev.key') ? ['', '키 있음'] : ['off', '안 씀']),
  '뜻 비교': () => (read('snd:embed.key') || ['lmstudio', 'ollama'].includes(String(read('snd:embed.provider'))) ? ['', String(read('snd:embed.provider') || '')] : ['off', '키 없음']),
  '번역 연결': () => { const way = String(read('tts:translation.provider') || 'off'); return way === 'off' ? ['off', '안 씀'] : ['', WAYS[way] || way]; },
  '번역하는 글 모델': row => llmState(row.slot || 'tts:translation.llm'),
  // The character sheet's 목소리 row: the voice the character speaks with under the engine in use.
  목소리: () => voiceName(),
  '업데이트 내역': () => versionNow(),
  '조건 태그': () => tagRulesState(),
  '효과음 표시 모양': () => { const marks = effectMarks(); return `${marks.open}쾅${marks.close}`; },
};
export function state(row: ShellRow & { n?: string; note?: string }): string | [string, string] {
  const real = STATES[row.n || '']?.(row);
  if (real !== undefined) return real;
  // The shell's mock numbers ("42개", "Opus · 9,820") are not this reader's: a hint with no number in it stays.
  return row.note && !/\d/.test(row.note) ? row.note : '';
}
