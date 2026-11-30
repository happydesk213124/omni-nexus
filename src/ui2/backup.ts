import { parseVoiceImport } from '../domain/tts/library';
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

const EXPORTS: Record<string, (tools: Tools) => Promise<string>> = {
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
  '묶음 파일': async () => {
    const bundle = picked();
    if (!bundle) throw new Error('묶음을 먼저 골라 주세요');
    const reply = await ask(`/v1/settings-presets/export?id=${encodeURIComponent(bundle.id)}`);
    saveFile(String(reply.json || ''), `${String(reply.name || bundle.name).replace(/[<>:"/|?*]/g, '_')}.json`);
    return '내보냈어요';
  },
};

const IMPORTS: Record<string, (file: File, tools: Tools) => Promise<void>> = {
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
  '묶음 파일': async (file, tools) => {
    await ask('/v1/settings-presets/import', { json: await file.text(), name: file.name.replace(/\.json$/i, '') });
    await loadBundles(tools.redraw);
    tools.toast('묶음으로 넣었어요 · 적용은 아직이에요');
  },
};

/** Backups that are still done from the list they belong to (its ⋯ menu), until those lists are 2.0 screens. */
const ELSEWHERE: Record<string, string> = { 스타일: 'styles', '캐릭터 · 이 채팅': 'chars', '캐릭터 · 전역': 'chars' };

/** A button of the 관리 place. `where` is the name of the row it sits on. True when handled. */
export function act(name: string, where: string, tools: Tools): boolean {
  const fail = failed(tools);
  const io = / (내보내기|불러오기)$/.exec(name);
  if (io) {
    const what = name.slice(0, io.index);
    if (ELSEWHERE[what]) { tools.go(ELSEWHERE[what]!); tools.toast('이 목록의 예전 화면에서 내보내고 불러와요'); return true; }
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
  if (name === '새로' || name === '복제') {
    if (!title) { tools.toast('새 묶음 이름을 적어 주세요'); return true; }
    if (name === '복제' && !bundle) { tools.toast('묶음을 먼저 골라 주세요'); return true; }
    const body = name === '새로' ? { name: title, capture: true } : { copy_from: bundle!.id, name: title, description: bundle!.description, capture: false };
    void ask('/v1/settings-presets/save', body).then(async () => { await write('ui:bundleName', ''); await again(name === '새로' ? `‘${title}’ 묶음을 만들었어요` : `‘${title}’로 복제했어요`); }, fail);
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
