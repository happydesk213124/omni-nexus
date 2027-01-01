import { popupStorageHint, popupEnabled } from '../services/emotion-popup-settings';
import { emotionData, updateEmotionSettings } from '../storage/emotion-store';
import { setSpriteStoreMode, spritesToMove, type SpriteStoreMode } from '../services/emotion-assets';
import { loadFolderData, peekFolderData, saveFolderData } from '../storage/folder-data';
import { inlayStoreAvailable } from '../storage/shot-inlay';
import { notesToMove, setNoteStoreMode, type NoteStoreMode } from '../services/note-store';
import type { Ui } from './sheets';
import { addStore, read, write } from './store';
import { askWork } from './work';

/**
 * 관리 › 저장하는 곳 (and 빠른 설정's): where the chat's pictures and the faces and backgrounds are kept. A file on the
 * bot (봇 에셋) is the whole bot written again for each one; Risu's inlay storage is the picture alone.
 *
 * 채팅 그림 is a switch and no more: a picture drawn from then on goes to the place chosen, and the ones before stay
 * where they are (they are shown from there as before). 표정 · 배경 has pictures to move: a tap only asks (the work
 * sheet), and the choice stays as it is until the move is said yes to and done, as 캐릭터 정보's does.
 *
 * The inlay storage is there only on a Risu that opened it to plugins (PocketRisu 1.19 on). Where it is not, the
 * choice is refused and said, and what was chosen on another device saves files as before.
 */
export type FilePlace = SpriteStoreMode;
const NO_INLAY = '이 Risu에는 플러그인이 쓸 수 있는 인레이 저장소가 없어요 · 지금은 PocketRisu 1.19부터 있어요';
const place = (value: unknown): FilePlace => (value === 'inlay' ? 'inlay' : 'asset');
export const picturePlace = (): FilePlace => place(peekFolderData()?.pictureStore);
export const spritePlace = (): FilePlace => place(peekFolderData()?.spriteStore);
/** 노트 (이 채팅 노트 · 캐릭터 노트): the lorebooks, or plugin storage. */
export const notePlace = (): NoteStoreMode => (peekFolderData()?.noteStore === 'plugin' ? 'plugin' : 'lorebook');
/** Whether 인레이 저장소 may be chosen here; with `say`, the reader is told when it may not. */
export function inlayReady(say = false): boolean {
  const ready = inlayStoreAvailable();
  if (!ready && say) shell()?.toast(NO_INLAY);
  return ready;
}
/** What the rows of both places show by: the line that says this Risu has no inlay storage. */
export const placeFlags = (): Record<string, string> => ({
  stoCan: inlayStoreAvailable() ? '1' : '0',
  stoPic: inlayStoreAvailable() && picturePlace() === 'inlay' ? 'inlay' : 'asset',
});

export async function setPicturePlace(next: FilePlace): Promise<void> {
  const data = await loadFolderData();
  if (place(data.pictureStore) === next) return;
  // Default only on entry. Reopening setup must preserve a later choice of WebP.
  if (next === 'inlay' && read('card.image_png_original') !== true && !await write('card.image_png_original', true)) {
    throw new Error('PNG 원본 설정을 저장하지 못했어요.');
  }
  if (next === 'inlay') data.pictureStore = 'inlay'; else delete data.pictureStore;
  await saveFolderData();
}

const SAY: Record<FilePlace, (count: number) => { title: string; question: string; lines: string[]; go: string }> = {
  inlay: count => ({
    title: '인레이 저장소로 옮기기',
    question: `만들어 둔 표정 · 배경 그림 ${count}장을 Risu의 인레이 저장소에 복사해요.`,
    lines: [
      '봇 에셋에 있던 파일과 목록은 그대로 남아요. 지우지 않고, 봇도 다시 쓰지 않아요.',
      '이제부터 만드는 그림은 인레이 저장소에만 저장해요.',
      'Risu가 그림을 WebP로 다시 저장해서 화질이 조금 달라질 수 있어요.',
      '「옮기지 않기」: 만들어 둔 그림은 봇 에셋에 둔 채 그대로 쓰고, 새로 만드는 그림만 인레이 저장소에 저장해요.',
    ],
    go: '복사하고 바꾸기',
  }),
  asset: count => ({
    title: '봇 에셋으로 되돌리기',
    question: `인레이 저장소의 표정 · 배경 그림 ${count}장을 파일로 저장하고 봇 에셋 목록에 다시 올려요.`,
    lines: [
      '봇에 올리는 일은 답장이 오는 중이 아닐 때, 봇마다 한 번씩 해요.',
      '인레이 저장소에 있던 그림은 플러그인이 지울 수 없어서 그대로 남아요. Risu의 인레이 관리에서 지울 수 있어요.',
      '읽지 못한 그림은 있던 자리에 두고 알려 줘요.',
      '「옮기지 않기」: 인레이 저장소의 그림은 거기 둔 채 그대로 쓰고, 새로 만드는 그림만 봇 에셋에 저장해요.',
    ],
    go: '되돌리기',
  }),
};

let shell: () => Ui | null = () => null;
/** The window these rows are in (once it is up): who is asked, and who is told. */
export function watchPlaces(window: () => Ui | null): void {
  shell = window;
  if (!peekFolderData()) void loadFolderData().then(() => window()?.redraw(), () => { /* paintUi2 reports the failed read */ });
}

/** 표정 · 배경 to another place: asked first, then each picture moved in front of the reader. With none to move, only the choice changes. */
export function askSpriteMove(ui: Ui, next: FilePlace, then?: () => void, after?: () => void): void {
  // `after`: what waits behind this question (the next place to ask about), once this one is out of the way.
  if (next === spritePlace()) { then?.(); after?.(); return; }
  if (next === 'inlay' && !inlayStoreAvailable()) { ui.toast(NO_INLAY); then?.(); after?.(); return; }
  void spritesToMove(next).then(async count => {
    if (!count) {
      await setSpriteStoreMode(next);
      ui.toast(next === 'inlay' ? '이제부터 인레이 저장소에 저장해요 · 옮길 그림은 없어요' : '이제부터 봇 에셋에 저장해요 · 옮길 그림은 없어요');
      ui.redraw(); then?.(); after?.();
      return;
    }
    askWork(ui, {
      ...SAY[next](count),
      // Only the place: what was made is used from where it is, and what is made next goes to the new place.
      skip: {
        go: '옮기지 않기',
        run: async () => {
          await setSpriteStoreMode(next, {}, { move: false });
          return next === 'inlay' ? '이제부터 인레이 저장소에 저장해요 · 만들어 둔 그림은 그대로 써요' : '이제부터 봇 에셋에 저장해요 · 인레이 저장소의 그림은 그대로 써요';
        },
      },
      run: async log => {
        // Several go at once: the bar is drawn a few times a second, not once a picture.
        let drawn = 0;
        const result = await setSpriteStoreMode(next, {
          before: (at, total, name) => {
            if (Date.now() - drawn < 120) return;
            drawn = Date.now();
            return log.step(at, total, `${next === 'inlay' ? '복사하는 중' : '되돌리는 중'} · ${name}`);
          },
          after: (name, error) => { if (error) log.bad(`${name} · ${error.slice(0, 80)}`); },
        });
        const where = next === 'inlay' ? '인레이 저장소로 복사했어요' : '봇 에셋으로 되돌렸어요';
        if (result.moved) log.ok(`${result.moved}장 ${where}`);
        return result.failed.length ? `${result.moved}장은 ${where} · ${result.failed.length}장은 못 했어요` : `${result.moved}장 모두 ${where}`;
      },
      then: () => { ui.redraw(); then?.(); },
      after,
    });
  }, error => { ui.toast(String((error as Error)?.message || error).slice(0, 140)); then?.(); after?.(); });
}

const NOTE_SAY: Record<NoteStoreMode, (count: number) => { title: string; question: string; lines: string[]; go: string }> = {
  plugin: count => ({
    title: '노트를 플러그인 저장소로',
    question: `로어북에 있는 이 채팅 노트 · 캐릭터 노트 ${count}개를 플러그인 저장소에 복사할까요?`,
    lines: [
      '채팅과 봇의 로어북에 있던 노트는 그대로 남아요. 지우지 않고, 채팅도 봇도 다시 쓰지 않아요.',
      '이제부터는 플러그인 저장소 것을 읽고 고쳐요. 노트가 바뀌어도 채팅을 다시 쓰지 않아요.',
      '봇이나 채팅만 내보내면 노트가 따라가지 않아요.',
      '「복사하지 않기」: 노트는 로어북에 둔 채 그대로 읽고, 고치는 노트만 그때 플러그인 저장소에 저장해요.',
    ],
    go: '복사하고 바꾸기',
  }),
  lorebook: count => ({
    title: '노트를 로어북으로 되돌리기',
    question: `플러그인 저장소의 노트 ${count}개를 채팅과 봇의 로어북에 다시 쓰고, 플러그인 저장소 것은 지울까요?`,
    lines: [
      '채팅 노트는 채팅마다, 캐릭터 노트는 봇마다 한 번씩 다시 써요.',
      '로어북에 남아 있던 예전 노트는 플러그인 저장소 것으로 바뀌어요.',
      '쓰지 못한 노트는 플러그인 저장소 것을 지우지 않고 남겨요 (없어진 봇 · 지운 채팅의 노트는 안 쓰는 기억 정리에서 지워요).',
      '「옮기지 않기」: 플러그인 저장소의 노트는 거기 둔 채 그대로 읽고, 고치는 노트만 그때 로어북으로 옮겨요.',
    ],
    go: '되돌리기',
  }),
};
const NOTE_WHY: Array<[RegExp, string]> = [
  [/Chat required|Risu character required/, '봇이나 채팅을 찾지 못했어요'],
  [/moved/, '읽는 사이에 봇이 바뀌었어요. 다시 해 보세요'],
  [/writing unavailable/, '이 Risu에서는 로어북에 쓸 수 없어요'],
  [/verification failed/, '쓴 뒤 다시 읽어 보니 달라서 멈췄어요'],
  [/Invalid|Duplicate/, '로어북의 노트가 망가져 있어서 건드리지 않았어요'],
];
const noteWhy = (error: string): string => NOTE_WHY.find(([test]) => test.test(error))?.[1] ?? error.slice(0, 80);
const NOTE_NOW: Record<NoteStoreMode, string> = { plugin: '이제부터 노트는 플러그인 저장소에 저장해요', lorebook: '이제부터 노트는 로어북에 저장해요' };

/** 노트 to another place: asked first (copy them, or only change the place), then each bot's notes moved in front of the reader. With none to move, only the choice changes. */
export function askNoteMove(ui: Ui, next: NoteStoreMode, then?: () => void, after?: () => void): void {
  if (next === notePlace()) { then?.(); after?.(); return; }
  void notesToMove(next).then(async count => {
    if (!count) {
      await setNoteStoreMode(next, {}, { move: false });
      ui.toast(`${NOTE_NOW[next]} · 옮길 노트는 없어요`);
      ui.redraw(); then?.(); after?.();
      return;
    }
    askWork(ui, {
      ...NOTE_SAY[next](count),
      skip: {
        go: next === 'plugin' ? '복사하지 않기' : '옮기지 않기',
        run: async () => {
          await setNoteStoreMode(next, {}, { move: false });
          return `${NOTE_NOW[next]} · 있던 노트는 그대로 읽어요`;
        },
      },
      run: async log => {
        const result = await setNoteStoreMode(next, {
          before: (at, total, name) => log.step(at, total, `${next === 'plugin' ? '복사하는 중' : '되돌리는 중'} · ${name}`),
          after: (name, error) => { if (error) log.bad(`${name} · ${noteWhy(error)}`); else log.ok(name); },
        });
        const where = next === 'plugin' ? '플러그인 저장소로 복사했어요' : '로어북으로 되돌렸어요';
        return result.failed.length ? `노트 ${result.bots}개는 ${where} · 봇 ${result.failed.length}개는 다 못 했어요` : `노트 ${result.bots}개 모두 ${where}`;
      },
      then: () => { ui.redraw(); then?.(); },
      after,
    });
  }, error => { ui.toast(String((error as Error)?.message || error).slice(0, 140)); then?.(); after?.(); });
}

addStore('sto', {
  get: () => ({ popup: popupEnabled(), picture: picturePlace(), sprite: spritePlace(), note: notePlace() }),
  set: async patch => {
    if ('popup' in patch) {
      const on = patch.popup === true;
      const hint = on && (popupStorageHint(await loadFolderData()) || (!emotionData().settings.enabled && '감정 에셋 사용을 먼저 켜 주세요.'));
      if (hint) { shell()?.toast(hint); return; }
      await updateEmotionSettings({ popup: on });
    }
    if ('picture' in patch) {
      const next = place(patch.picture);
      if (next === 'inlay' && !inlayReady(true)) return;
      if (next !== picturePlace()) {
        await setPicturePlace(next);
        shell()?.toast(next === 'inlay' ? '이제부터 그리는 그림은 인레이 저장소에 저장해요' : '이제부터 그리는 그림은 봇 에셋에 저장해요');
      }
    }
    if ('sprite' in patch) {
      const next = place(patch.sprite);
      const ui = shell();
      if (next !== spritePlace() && ui) askSpriteMove(ui, next);
    }
    if ('note' in patch) {
      const next: NoteStoreMode = patch.note === 'plugin' ? 'plugin' : 'lorebook';
      const ui = shell();
      if (next !== notePlace() && ui) askNoteMove(ui, next);
    }
  },
});
