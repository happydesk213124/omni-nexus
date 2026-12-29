import { convertNightmareForOmni } from '../services/nightmare-convert';
import { parsePhoneGraph, phoneTargets } from '../domain/comfy/nightmare-template';
import { convertComfyWorkflowForOmni } from '../services/comfy-convert';
import { clearMadeSprites, currentEmotionBot, madeSpriteCount } from '../services/emotion-assets';
import { omniSound } from '../services/sound-runtime';
import { omniTts } from '../services/tts-runtime';
import { confirmAudioActivation } from '../tts-ui/activation';
import { pickFile } from './lists';
import { actions, read, write } from './store';
import type { WorkSpec } from './work';

/**
 * The buttons of the settings places that are not lists: each does what its 1.x button did, through the same function.
 * `where` is the name of the row the button sits on (two rows can both have a 비우기); `place` is the place, or the
 * sheet when the button is in one.
 */
export interface Kit {
  toast: (text: string) => void;
  redraw: () => void;
  /** Asks in the shell's small sheet; `run` only after a yes. */
  confirm: (question: string, run: () => Promise<void>) => void;
  /** Shows a job as it goes in the shell's small sheet (work.ts). */
  work: (spec: WorkSpec) => void;
}
type Reply = { ok?: boolean; error?: { message?: string } };

const base64 = async (file: File): Promise<string> => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text = '';
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
};
async function post(path: string, body: unknown, timeout = 60000): Promise<void> {
  const reply = await actions()?.request?.(path, body, timeout) as Reply | undefined;
  if (!reply || reply.ok === false) throw new Error(reply?.error?.message || '요청에 실패했어요');
}

/**
 * 그림 › 모든 그림에: the two pictures every drawing can use, where each is put and where it is taken away. Putting one
 * in also makes it the one sent (보내는 방법 shows the way of the picture just put in); the other stays stored.
 */
const PICTURES: Record<string, { put: (image_b64: string) => Promise<void>; clear: () => Promise<void> }> = {
  '정밀 참고 그림': { put: async image_b64 => { await post('/v1/nai/reference', { image_b64 }); await write('nai.vibe_transfer', 'none'); }, clear: () => post('/v1/nai/reference/clear', {}) },
  // The picture is encoded with the strength and the amount of information set beside it, as the 1.x upload sent them.
  'Vibe 그림': {
    put: async image_b64 => {
      await post('/v1/nai/vibe', { image_b64, information_extracted: Number(read('nai.vibe_transfer_information_extracted') ?? 1), strength: Number(read('nai.vibe_transfer_strength') ?? 0.6) }, 120000);
      await write('nai.image_reference', 'none');
    },
    clear: () => post('/v1/nai/vibe/clear', {}),
  },
};
/** The picture a row of 그림 holds now (the settings carry a preview of each while one is set). */
export const drawPicture = (row: string): string => String(read(row === '정밀 참고 그림' ? 'nai.reference_preview_url' : row === 'Vibe 그림' ? 'nai.vibe_preview_url' : '') || '');

export function act(name: string, where: string, place: string, kit: Kit): boolean {
  const fail = (error: unknown): void => kit.toast(String((error as Error)?.message || error).slice(0, 160));
  const then = (work: Promise<unknown>, said: string): void => { void work.then(() => { kit.toast(said); kit.redraw(); }, fail); };

  if (place === 'home' && name === '지금 그리기') {
    const run = actions()?.runNow;
    if (!run) return false;
    kit.toast('마지막 답장으로 그리기 시작…');
    void run().then(() => kit.toast('그리기를 시작했어요'), fail);
    return true;
  }

  const picture = / (고르기|지우기)$/.exec(name);
  // Only in 그림: a style's sheet has a 「Vibe 그림」 of its own (lists-style.ts).
  if (picture && place === 'draw' && PICTURES[name.slice(0, picture.index)]) {
    const row = PICTURES[name.slice(0, picture.index)]!;
    if (picture[1] === '지우기') { then(row.clear().then(() => actions()?.reload?.()), '그림을 뺐어요'); return true; }
    void pickFile('image/*').then(async file => {
      if (!file) return;
      kit.toast('그림을 넣는 중…');
      await row.put(await base64(file));
      await actions()?.reload?.();
      kit.toast('그림을 넣었어요'); kit.redraw();
    }).catch(fail);
    return true;
  }

  if (place === 'sound') {
    // The browser lets sound start only from a tap: this is that tap.
    if (where === '이 기기에서 소리 내기') { then(confirmAudioActivation(), '이 기기에서 소리를 낼 수 있어요'); return true; }
    if (where === '목소리' && name === '비우기') { kit.confirm('만들어 둔 목소리와 번역 비우기', async () => { await omniTts.clearCache(); kit.toast('비웠어요'); kit.redraw(); }); return true; }
    if (where === '음악' && name === '비우기') { kit.confirm('이 기기에 받아 둔 음악 비우기 (들을 때 다시 받아요)', async () => { await omniSound.clearBgmCache(); kit.toast('비웠어요'); kit.redraw(); }); return true; }
  }

  if (place === 'viewer' && where === '이 봇 감정 에셋' && name === '비우기') {
    void (async () => {
      const bot = await currentEmotionBot();
      if (!bot) { kit.toast('봇과의 채팅을 연 상태에서 쓸 수 있어요'); return; }
      const count = await madeSpriteCount(bot.id);
      if (!count) { kit.toast('옴니가 만든 표정 그림이 없어요'); return; }
      // Only what Omni drew: the pictures the bot came with, and the backgrounds, stay.
      kit.confirm(`「${String(bot.character.name || '이 봇')}」의 표정 그림 ${count}장 비우기 (필요할 때 다시 그려요)`, async () => { kit.toast(`표정 그림 ${await clearMadeSprites(bot)}장을 비웠어요`); });
    })().catch(fail);
    return true;
  }

  if (place === 'nightmare') {
    const key = 'nai.nightmare_workflow_json';
    const before = String(read(key) || '');
    if (name === '파일에서 불러오기') {
      void pickFile('.json,application/json,text/plain').then(async file => {
        if (!file) return;
        const text = await file.text();
        parsePhoneGraph(text);
        if (String(read(key) || '') !== before) throw new Error('내용이 바뀌어 불러오기를 멈췄어요.');
        if (await write(key,text)) { kit.redraw(); kit.toast('Nightmare 플로우를 불러왔어요'); }
      }).catch(fail);
      return true;
    }
    if (name === 'Omni용으로 바꾸기') {
      let targets;
      try { targets = phoneTargets(parsePhoneGraph(before).nodes); }
      catch (error) { fail(error); return true; }
      const ask = !targets.some(t=>t.marked) && new Set(targets.map(t=>t.prompt)).size > 1;
      let written = '';
      kit.work({
        title:'Nightmare · Omni용으로 바꾸기', question:'보조 모델이 그림을 그릴 칸을 고를까요?',
        lines:['프롬프트가 여러 개예요. 노드 종류와 연결 관계만 보내요.', '모델에 따라 비용이 들 수 있어요. 직접 고르려면 원하는 칸에 [[pos]]를 넣어 주세요.'],
        go:'보조 모델로 고르기',straight:!ask,over:true,
        run:async log=>{
          await log.step(0,2,'플로우의 입력 칸을 확인하고 있어요.');
          const result = await convertNightmareForOmni(before,()=>log.step(1,2,'보조 모델이 그림을 그릴 칸을 찾고 있어요.'));
          if (!result.changes.length) return '이미 Omni용이에요.';
          if (read(key) !== before) throw new Error('편집한 내용이 있어 변환 결과를 덮어쓰지 않았어요.');
          if (!await write(key,result.text)) throw new Error('변환 결과를 저장하지 못했어요.');
          written = result.text;
          result.changes.forEach(line=>log.ok(line));
          return (result.asked ? '보조 모델이 고른 칸에서 ' : '') + result.changes.length + '곳을 바꿨어요.';
        },
        then:kit.redraw,
        undo:{go:'되돌리기',ready:()=>!!written && read(key) === written,run:async()=>{
          if (read(key) !== written || !await write(key,before)) throw new Error('기존 파일로 되돌리지 못했어요.');
          written = '';
          return '바꾸기 전으로 되돌렸어요.';
        }},
      });
      return true;
    }
  }
  if (place === 'comfy') {
    if (name === '파일에서 불러오기') {
      void pickFile('.json,application/json,text/plain').then(async file => { if (!file) return; await write('nai.comfy_workflow_json', await file.text()); kit.toast('워크플로를 불러왔어요'); kit.redraw(); }).catch(fail);
      return true;
    }
    if (name === 'Omni용으로 바꾸기') {
      const before = String(read('nai.comfy_workflow_json') || '');
      if (!before.trim()) { kit.toast('먼저 ComfyUI에서 내보낸 API JSON을 넣어 주세요'); return true; }
      // The model is always asked, which is a wait: the job is shown as it goes, each change a line, and can be taken back.
      let wrote = false;
      kit.work({
        title: 'Omni용으로 바꾸기', question: '', lines: [], go: '', straight: true, over: true,
        run: async log => {
          await log.step(0, 2, '노드 연결을 따라가는 중…');
          const made = await convertComfyWorkflowForOmni(before, () => log.step(1, 2, '모델에게 도움말과 워크플로를 보내서 묻는 중…'));
          made.changes.forEach((change, at) => log.ok(at >= made.changes.length - made.fromModel ? `모델 · ${change}` : change));
          if (made.left.length) log.bad(`찾지 못함: ${made.left.join(', ')} · 워크플로에 적힌 값을 그대로 써요`);
          if (made.failed) log.bad(`모델에게 묻지 못했어요 · ${made.failed}`);
          if (!made.changes.length) return made.failed ? '바꾼 곳이 없어요 · 모델에게는 묻지 못했어요' : '바꿀 곳이 없어요 · 이미 Omni용이에요';
          await write('nai.comfy_workflow_json', made.text); wrote = true;
          return `${made.changes.length}곳을 바꿨어요${made.failed ? ' · 모델에게는 묻지 못했어요' : made.fromModel ? ` · 모델이 ${made.fromModel}곳` : ' · 모델은 더 넣을 곳이 없다고 했어요'}`;
        },
        then: kit.redraw,
        undo: { go: '되돌리기', ready: () => wrote, run: async () => { await write('nai.comfy_workflow_json', before); wrote = false; return '바꾸기 전으로 되돌렸어요'; } },
      });
      return true;
    }
  }
  return false;
}

/** What the two 저장 공간 rows of 소리 hold now. */
export function cacheNote(where: string): string | undefined {
  if (where !== '목소리') return undefined;
  const cache = omniTts.cache as unknown as { count?: number; bytes?: number };
  return typeof cache.count === 'number' ? `${cache.count}개${typeof cache.bytes === 'number' ? ` · ${(cache.bytes / 1048576).toFixed(1)} MB` : ''}` : undefined;
}
