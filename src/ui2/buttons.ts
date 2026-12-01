import { convertComfyWorkflowForOmni } from '../services/comfy-convert';
import { clearMadeSprites, currentEmotionBot, madeSpriteCount } from '../services/emotion-assets';
import { omniSound } from '../services/sound-runtime';
import { omniTts } from '../services/tts-runtime';
import { confirmAudioActivation } from '../tts-ui/activation';
import { pickFile } from './lists';
import { actions, read, write } from './store';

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

  if (place === 'viewer' && where === '이 봇 표정 그림' && name === '비우기') {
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

  if (place === 'comfy') {
    if (name === '파일에서 불러오기') {
      void pickFile('.json,application/json,text/plain').then(async file => { if (!file) return; await write('nai.comfy_workflow_json', await file.text()); kit.toast('워크플로를 불러왔어요'); kit.redraw(); }).catch(fail);
      return true;
    }
    if (name === 'Omni용으로 바꾸기') {
      void (async () => {
        const made = await convertComfyWorkflowForOmni(String(read('nai.comfy_workflow_json') || ''));
        await write('nai.comfy_workflow_json', made.text);
        kit.toast(made.changes.length ? `바꿨어요 · ${made.changes.slice(0, 2).join(' · ')}` : '이미 Omni용이에요'); kit.redraw();
      })().catch(fail);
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
