import type { CharacterRecord, StylePreset } from '../core/types';
import { uuid } from '../core/util/text';
import { parseStylePresetsFromJson, toPresetsJson } from '../domain/style-presets/io';
import { parseVoiceImport } from '../domain/tts/library';
import { upsertCharacter } from '../services/characters';
import { exportableSoundSettings, importSoundSettings } from '../sound-ui/settings-transfer';
import { soundData } from '../storage/sound-store';
import { saveTtsData, ttsData } from '../storage/tts-store';
import { exportableTtsSettings, importTtsSettings } from '../tts-ui/settings-transfer';
import { mergeSounds, soundFile } from './lists-sound';
import { actions, read, write, writeMany } from './store';

/**
 * 관리 › 백업 · 설정 묶음 · 지우기: the buttons of the place itself. Files are the same files 1.x wrote, so a
 * backup made by either window is read by the other. What replaces or deletes something is done only after the
 * reader says yes in the shell's own small sheet (`confirm`).
 */
export interface Tools {
  toast: (text: string) => void;
  redraw: () => void;
  /** Asks in the shell's small sheet; `run` only after a yes. */
  confirm: (question: string, run: () => Promise<void>) => void;
  go: (place: string) => void;
}
type Reply = { ok?: boolean; json?: string; name?: string; restored?: string[]; error?: { message?: string }; items?: Bundle[]; appliedId?: string; prompts?: unknown; version?: unknown };
interface Bundle { id: string; name: string; description?: string; builtin?: boolean }

const today = (): string => new Date().toISOString().slice(0, 10);
function saveFile(text: string, name: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function pickFile(): Promise<File | null> {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json,application/json,text/plain'; input.style.display = 'none';
    input.addEventListener('change', () => { resolve(input.files?.[0] ?? null); input.remove(); });
    // A picker that is closed without a file never fires `change`: nothing is left waiting but this one node.
    document.body.append(input); input.click();
  });
}
const ask = async (path: string, body?: unknown, timeout?: number): Promise<Reply> => {
  const reply = await actions()?.request?.(path, body, timeout) as Reply | undefined;
  if (!reply || reply.ok === false) throw new Error(reply?.error?.message || '요청에 실패했어요');
  return reply;
};
const failed = (tools: Tools) => (error: unknown): void => tools.toast(String((error as Error)?.message || error).slice(0, 140));

/** 설정 묶음: read with the place, kept here. The choice in the list is the window's own until 적용. */
let bundles: Bundle[] = [];
let applied = '';
export async function loadBundles(changed: () => void): Promise<void> {
  try {
    const reply = await ask('/v1/settings-presets');
    bundles = reply.items || []; applied = String(reply.appliedId || '');
    changed();
  } catch { /* the list stays empty; the next opening asks again */ }
}
export const bundleOptions = (): [string, string][] => (bundles.length
  ? [...bundles.filter(row => !row.builtin).map((row): [string, string] => [row.id, row.name]), ...bundles.filter(row => row.builtin).map((row): [string, string] => [row.id, `예제 · ${row.name}`])]
  : [['', '저장된 묶음 없음']]);
/** The bundle picked in the list: the reader's pick, else the one applied last, else the first. */
export function bundleNow(): string {
  const picked = String(read('ui:bundle') || '');
  return bundles.some(row => row.id === picked) ? picked : bundles.some(row => row.id === applied) ? applied : bundles[0]?.id || '';
}
const picked = (): Bundle | undefined => bundles.find(row => row.id === bundleNow());

/**
 * A roster file, as 1.x's 캐릭터 tab wrote it (`inlay-<scope>-characters-<date>.json`): the same file is read by either window.
 * Read back, each character is saved by itself (the route's list form deletes every row it is not sent), and one
 * whose id is already there is written over: nobody else in the roster is touched.
 */
const GLOBAL = '__global__';
async function roster(): Promise<{ target: { session_id: string; character_id: string }; session: CharacterRecord[]; global: CharacterRecord[] }> {
  const target = { session_id: '', character_id: '', ...actions()?.characterTarget?.() }, t = encodeURIComponent;
  const reply = await actions()?.request?.(`/v1/characters?session_id=${t(target.session_id)}&character_id=${t(target.character_id)}`) as { characters?: CharacterRecord[]; global?: CharacterRecord[] } | undefined;
  return { target, session: reply?.characters || [], global: reply?.global || [] };
}
async function exportRoster(scope: 'session' | 'global'): Promise<string> {
  const now = await roster(), list = now[scope];
  if (scope === 'session' && !now.target.session_id) throw new Error('봇과의 채팅을 연 뒤에 내보낼 수 있어요');
  if (!list.length) throw new Error('내보낼 캐릭터가 없어요');
  saveFile(JSON.stringify({ format: 'inlay-nexus-characters', version: 1, scope, exported_at: new Date().toISOString(), characters: list, [scope]: list }, null, 2), `inlay-${scope}-characters-${today()}.json`);
  return `${list.length}명을 내보냈어요`;
}
async function importRoster(file: File, scope: 'session' | 'global', tools: Tools): Promise<void> {
  const parsed = JSON.parse(await file.text()) as { characters?: unknown; session?: unknown; global?: unknown } | unknown[];
  // The file's own list for this roster, else its one list (a file of the other roster may be read into this one).
  const from = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.[scope]) ? parsed[scope] : Array.isArray(parsed?.characters) ? parsed.characters : Array.isArray(parsed?.session) ? parsed.session : parsed?.global;
  const rows = (Array.isArray(from) ? from : []).filter((row): row is CharacterRecord => !!row && typeof row === 'object' && typeof (row as CharacterRecord).name === 'string' && !!(row as CharacterRecord).name);
  if (!rows.length) throw new Error('이 파일에는 캐릭터 목록이 없어요');
  const target = { session_id: '', character_id: '', ...actions()?.characterTarget?.() };
  if (scope === 'session' && !target.session_id) throw new Error('봇과의 채팅을 연 뒤에 불러올 수 있어요');
  tools.confirm(`캐릭터 ${rows.length}명을 ${scope === 'global' ? '전역 캐릭터' : '이 채팅'}에 불러오기 (같은 캐릭터는 파일 것으로 바뀌어요)`, async () => {
    for (const row of rows) await upsertCharacter(scope === 'global' ? GLOBAL : target.session_id, { ...row, id: String(row.id || `new_${uuid()}`) });
    tools.toast(`${rows.length}명을 불러왔어요`);
  });
}

const EXPORTS: Record<string, (tools: Tools) => Promise<string>> = {
  // 스타일: the file 1.x's 스타일 프리셋 tab writes (every style, and which one is applied).
  스타일: async () => {
    const list = (Array.isArray(read('card.presets')) ? read('card.presets') : []) as StylePreset[];
    if (!list.length) throw new Error('내보낼 스타일이 없어요');
    saveFile(JSON.stringify(toPresetsJson(list, String(read('card.active_preset_id') || '')), null, 2), `inlay-nexus-presets-${today()}.json`);
    return `스타일 ${list.length}개를 내보냈어요`;
  },
  '캐릭터 · 이 채팅': () => exportRoster('session'),
  '캐릭터 · 전역': () => exportRoster('global'),
  '모든 설정': async () => {
    const keys = read('ui:backupKeys') === true;
    await actions()?.flush?.();
    const reply = await ask(keys ? '/v1/backup/full-export' : '/v1/backup/full-export?keys=0');
    if (!reply.json) throw new Error('내보내지 못했어요');
    saveFile(reply.json, `omni-nexus-full-backup${keys ? '' : '-nokeys'}-${today()}.json`);
    return keys ? '내보냈어요 · API 키가 들어 있으니 나누지 마세요' : 'API 키를 빼고 내보냈어요';
  },
  프롬프트: async () => {
    const reply = await ask('/v1/prompts/export');
    saveFile(JSON.stringify({ version: reply.version, prompts: reply.prompts }, null, 2), `inlay-prompts-${today()}.json`);
    return '내보냈어요';
  },
  '모든 그림에 붙일 태그': async () => {
    saveFile(JSON.stringify({ fixed_prompt_prefix: String(read('card.fixed_prompt_prefix') || ''), fixed_prompt_suffix: String(read('card.fixed_prompt_suffix') || '') }, null, 2), `inlay-fixed-prompts-${today()}.json`);
    return '내보냈어요';
  },
  // One file for the voice settings and the music settings; neither part carries API keys.
  '소리 설정': async () => {
    saveFile(JSON.stringify({ tts: exportableTtsSettings(ttsData().settings), sound: exportableSoundSettings(soundData().settings) }, null, 2), `omni-sound-settings-${today()}.json`);
    return '내보냈어요 · API 키는 들어 있지 않아요';
  },
  // Fish's voice library, as the 1.x list wrote it.
  '목소리 목록': async () => { saveFile(JSON.stringify({ voices: ttsData().voices }, null, 2), 'omnitts-voices.json'); return '내보냈어요'; },
  // Two files, one per list, each the file its 1.x list wrote.
  '음악 · 효과음 목록': async () => { saveFile(soundFile('bgm'), 'omni-bgm.json'); saveFile(soundFile('sfx'), 'omni-sfx.json'); return '음악과 효과음 목록을 내보냈어요'; },
  // One list at a time, from that list's ⋯ (the same files).
  '음악 목록': async () => { saveFile(soundFile('bgm'), 'omni-bgm.json'); return '음악 목록을 내보냈어요'; },
  '효과음 목록': async () => { saveFile(soundFile('sfx'), 'omni-sfx.json'); return '효과음 목록을 내보냈어요'; },
  '묶음 파일': async () => {
    const bundle = picked();
    if (!bundle) throw new Error('묶음을 먼저 골라 주세요');
    const reply = await ask(`/v1/settings-presets/export?id=${encodeURIComponent(bundle.id)}`);
    saveFile(String(reply.json || ''), `${String(reply.name || bundle.name).replace(/[<>:"/|?*]/g, '_')}.json`);
    return '내보냈어요';
  },
};

const IMPORTS: Record<string, (file: File, tools: Tools) => Promise<void>> = {
  // 스타일: read as 1.x reads it (its own file, a Risu lorebook export, or `[Positive]…[Negative]…` text); added to the list, none replaced.
  스타일: async (file, tools) => {
    const found = parseStylePresetsFromJson(await file.text());
    if (!found.length) throw new Error('이 파일에서 스타일을 찾지 못했어요');
    const list = (Array.isArray(read('card.presets')) ? read('card.presets') : []) as StylePreset[], taken = new Set(list.map(row => String(row.id)));
    const added = found.map((row, at): StylePreset => ({ ...row, id: !row.id || taken.has(String(row.id)) ? `preset_${Date.now().toString(36)}${at}` : String(row.id) } as StylePreset));
    await write('card.presets', [...list, ...added]);
    await actions()?.reload?.();
    tools.toast(`스타일 ${added.length}개를 더했어요`);
  },
  '캐릭터 · 이 채팅': (file, tools) => importRoster(file, 'session', tools),
  '캐릭터 · 전역': (file, tools) => importRoster(file, 'global', tools),
  '모든 설정': async (file, tools) => {
    if (file.size > 20 * 1024 * 1024) throw new Error('백업 파일은 20 MB까지 불러올 수 있어요');
    const json = await file.text();
    let keyless = false;
    try { keyless = (JSON.parse(json) as { keys?: unknown })?.keys === false; } catch { /* the backend says what is wrong with it */ }
    tools.confirm(keyless ? '이 기기의 설정을 이 파일로 바꾸기 (API 키는 그대로)' : '이 기기의 설정을 API 키까지 이 파일로 바꾸기', async () => {
      const reply = await ask('/v1/backup/full-import', { json }, 120000);
      await actions()?.reload?.();
      tools.toast(`불러왔어요 · ${(reply.restored || []).join(' · ') || '바뀐 것 없음'}`);
    });
  },
  프롬프트: async (file, tools) => {
    const json = await file.text();
    tools.confirm('프롬프트를 이 파일의 글로 바꾸기', async () => { await ask('/v1/prompts/import', { json }); await actions()?.reload?.(); tools.toast('불러왔어요'); });
  },
  '모든 그림에 붙일 태그': async (file, tools) => {
    const data = JSON.parse(await file.text()) as Record<string, unknown>;
    await writeMany({ 'card.fixed_prompt_prefix': String(data.fixed_prompt_prefix ?? data.prefix ?? ''), 'card.fixed_prompt_suffix': String(data.fixed_prompt_suffix ?? data.suffix ?? '') });
    tools.toast('불러왔어요');
  },
  // Reads the combined file, and either of the two files 1.x wrote (a voice-settings file or a music-settings file).
  '소리 설정': async (file, tools) => {
    const data = JSON.parse(await file.text()) as Record<string, unknown>;
    const both = data.tts && data.sound;
    if (both || 'engine' in data || 'narration' in data) await importTtsSettings(both ? data.tts : data);
    if (both || 'bgmEnabled' in data || 'sfxEnabled' in data) await importSoundSettings(both ? data.sound : data);
    tools.toast('불러왔어요 · API 키는 그대로예요');
  },
  '목소리 목록': async (file, tools) => {
    const rows = parseVoiceImport(JSON.parse(await file.text()), '');
    ttsData().voices.push(...rows);
    await saveTtsData();
    tools.toast(`목소리 ${rows.length}개를 더했어요`);
  },
  // The file says which list it is for (kind); one without it is taken as music.
  '음악 · 효과음 목록': async (file, tools) => {
    const data = JSON.parse(await file.text()) as { kind?: string; items?: unknown; folders?: unknown };
    const kind = data.kind === 'sfx' ? 'sfx' : 'bgm';
    tools.toast(`${kind === 'sfx' ? '효과음' : '음악'} ${await mergeSounds(kind, data.items, data.folders)}개를 더했어요`);
  },
  // From a list's own ⋯: into that list, whatever the file says it was.
  '음악 목록': async (file, tools) => { const data = JSON.parse(await file.text()) as { items?: unknown; folders?: unknown }; tools.toast(`음악 ${await mergeSounds('bgm', data.items, data.folders)}개를 더했어요`); },
  '효과음 목록': async (file, tools) => { const data = JSON.parse(await file.text()) as { items?: unknown; folders?: unknown }; tools.toast(`효과음 ${await mergeSounds('sfx', data.items, data.folders)}개를 더했어요`); },
  '묶음 파일': async (file, tools) => {
    await ask('/v1/settings-presets/import', { json: await file.text(), name: file.name.replace(/\.json$/i, '') });
    await loadBundles(tools.redraw);
    tools.toast('묶음으로 넣었어요 · 적용은 아직이에요');
  },
};

/** Backups that are still done from the list they belong to (its ⋯ menu), until those lists are 2.0 screens. */

/** A button of the 관리 place. `where` is the name of the row it sits on. True when handled. */
export function act(name: string, where: string, tools: Tools): boolean {
  const fail = failed(tools);
  const io = / (내보내기|불러오기)$/.exec(name);
  if (io) {
    const what = name.slice(0, io.index);
    if (io[1] === '내보내기' && EXPORTS[what]) { void EXPORTS[what]!(tools).then(tools.toast, fail); return true; }
    if (io[1] === '불러오기' && IMPORTS[what]) { void pickFile().then(file => (file ? IMPORTS[what]!(file, tools) : undefined)).then(() => tools.redraw(), fail); return true; }
    return false;
  }
  const bundle = picked(), title = String(read('ui:bundleName') || '').replace(/\s+/g, ' ').trim();
  const again = async (said: string): Promise<void> => { await loadBundles(tools.redraw); tools.toast(said); };
  if (name === '적용') {
    if (!bundle) { tools.toast('묶음을 먼저 골라 주세요'); return true; }
    tools.confirm(`‘${bundle.name}’ 묶음으로 설정 바꾸기`, async () => { await actions()?.flush?.(); await ask('/v1/settings-presets/apply', { id: bundle.id }); await actions()?.reload?.(); await again(`‘${bundle.name}’ 적용했어요`); });
    return true;
  }
  if (name === '지금 설정 저장') {
    if (!bundle) { tools.toast('묶음을 먼저 골라 주세요'); return true; }
    tools.confirm(`‘${bundle.name}’ 묶음을 지금 설정으로 덮어쓰기`, async () => { await ask('/v1/settings-presets/save', { id: bundle.id, name: bundle.name, description: bundle.description, capture: true }); await again('지금 설정을 담았어요'); });
    return true;
  }
  if (name === '새 묶음' || name === '복제') {
    if (!title) { tools.toast('새 묶음 이름을 적어 주세요'); return true; }
    if (name === '복제' && !bundle) { tools.toast('묶음을 먼저 골라 주세요'); return true; }
    const body = name === '새 묶음' ? { name: title, capture: true } : { copy_from: bundle!.id, name: title, description: bundle!.description, capture: false };
    void ask('/v1/settings-presets/save', body).then(async () => { await write('ui:bundleName', ''); await again(name === '새 묶음' ? `‘${title}’ 묶음을 만들었어요` : `‘${title}’로 복제했어요`); }, fail);
    return true;
  }
  if (name === '삭제' && where === '') {
    if (!bundle) { tools.toast('묶음을 먼저 골라 주세요'); return true; }
    tools.confirm(`‘${bundle.name}’ 묶음 지우기`, async () => { await ask('/v1/settings-presets/delete', { id: bundle.id }); await again('지웠어요'); });
    return true;
  }
  if (where === '창 자리' && (name === '처음 자리로' || name === '처음으로')) {
    void Promise.resolve(actions()?.resetWindows?.()).then(() => tools.toast('창 자리를 처음으로 돌렸어요'), fail);
    return true;
  }
  if (where === '창 자리' && name === '맨 앞으로') { void Promise.resolve(actions()?.openViewer?.()).then(undefined, fail); return true; }
  if (where === '참고 그림' && name === '모두 지우기') {
    tools.confirm('모든 캐릭터의 참고 그림 지우기', async () => { await ask('/v1/characters/ref/reset', {}, 60000); tools.toast('참고 그림을 지웠어요 · 설정은 그대로예요'); });
    return true;
  }
  if (where === '모든 설정' && name === '처음으로') {
    tools.confirm('모든 설정을 처음으로 (API 키 · 창 자리 · 스타일은 그대로)', async () => { await actions()?.flush?.(); await ask('/v1/settings/reset', {}); await actions()?.reload?.(); tools.toast('설정을 처음으로 돌렸어요'); });
    return true;
  }
  return false;
}
