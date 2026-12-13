import { setSpriteStoreMode, spritesToMove, type SpriteStoreMode } from '../services/emotion-assets';
import { loadFolderData, peekFolderData, saveFolderData } from '../storage/folder-data';
import { inlayStoreAvailable } from '../storage/shot-inlay';
import type { Ui } from './sheets';
import { addStore } from './store';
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
/** Whether 인레이 저장소 may be chosen here; with `say`, the reader is told when it may not. */
export function inlayReady(say = false): boolean {
  const ready = inlayStoreAvailable();
  if (!ready && say) shell()?.toast(NO_INLAY);
  return ready;
}
/** What the rows of both places show by: the line that says this Risu has no inlay storage. */
export const placeFlags = (): Record<string, string> => ({
  stoCan: inlayStoreAvailable() ? '1' : '0',
  // 그림 › 화질 · 저장: the rows Risu's own encode makes idle say so while the chat's pictures go to its inlays.
  stoPic: inlayStoreAvailable() && picturePlace() === 'inlay' ? 'inlay' : 'asset',
});

export async function setPicturePlace(next: FilePlace): Promise<void> {
  const data = await loadFolderData();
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
  if (!peekFolderData()) void loadFolderData().then(() => window()?.redraw(), () => { /* the rows show their defaults */ });
}

/** 표정 · 배경 to another place: asked first, then each picture moved in front of the reader. With none to move, only the choice changes. */
export function askSpriteMove(ui: Ui, next: FilePlace, then?: () => void): void {
  if (next === spritePlace()) { then?.(); return; }
  if (next === 'inlay' && !inlayStoreAvailable()) { ui.toast(NO_INLAY); then?.(); return; }
  void spritesToMove(next).then(async count => {
    if (!count) {
      await setSpriteStoreMode(next);
      ui.toast(next === 'inlay' ? '이제부터 인레이 저장소에 저장해요 · 옮길 그림은 없어요' : '이제부터 봇 에셋에 저장해요 · 옮길 그림은 없어요');
      ui.redraw(); then?.();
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
    });
  }, error => { ui.toast(String((error as Error)?.message || error).slice(0, 140)); then?.(); });
}

addStore('sto', {
  get: () => ({ picture: picturePlace(), sprite: spritePlace() }),
  set: async patch => {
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
  },
});
