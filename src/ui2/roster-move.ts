import type { RosterStoreMode } from '../services/roster-store';
import { moveRosters } from './lists-chars';
import type { Ui } from './sheets';
import { askWork } from './work';

/**
 * 저장하는 곳 changed (캐릭터 ⋯, or 빠른 설정's 적용): asked first in the work sheet, saying what happens to each side,
 * then every bot's roster moved one by one in front of the reader. To plugin storage is a copy (the lorebooks are
 * left as they are); back to the lorebooks, plugin storage's rows are written into each bot and then deleted there.
 */
const SAY: Record<RosterStoreMode, { title: string; question: string; lines: string[]; go: string }> = {
  plugin: {
    title: '플러그인 저장소로 옮기기',
    question: '봇마다 있는 캐릭터 목록 · 목소리 배정과 전역 캐릭터를 플러그인 저장소에 복사해요.',
    lines: [
      '봇 로어북과 Omni 모듈의 목록은 그대로 남아요. 지우지 않아요.',
      '이제부터는 플러그인 저장소 것을 읽고 고쳐요. 더 빨리 읽어요.',
      '봇 파일만 내보내면 목록이 따라가지 않아요. 그럴 땐 캐릭터 ⋯ › 파일로 › 내보내기로 옮겨요.',
    ],
    go: '복사하고 바꾸기',
  },
  lorebook: {
    title: '봇 로어북으로 되돌리기',
    question: '플러그인 저장소의 캐릭터 목록 · 목소리 배정을 봇마다 로어북에 다시 쓰고, 플러그인 저장소 것은 지워요.',
    lines: [
      '봇 로어북에 남아 있던 예전 목록은 플러그인 저장소 것으로 바뀌어요.',
      '전역 캐릭터는 Omni 모듈 로어북으로 돌아가요.',
      '로어북에 쓰지 못한 봇은 플러그인 저장소 것을 지우지 않고 남겨요.',
    ],
    go: '되돌리기',
  },
};

/** The storage layer's errors (English, for the debug log) in the reader's words; one not known is shown as it is. */
const WHY: Array<[RegExp, string]> = [
  [/Character moved during roster access/, '읽는 사이에 봇이 바뀌었어요. 다시 해 보세요'],
  [/Risu character required/, '봇을 찾지 못했어요'],
  [/Character lorebook writing unavailable|Module writing unavailable/, '이 Risu에서는 로어북에 쓸 수 없어요'],
  [/Omni display module required/, 'Omni 모듈이 없어요'],
  [/verification failed/, '쓴 뒤 다시 읽어 보니 달라서 멈췄어요'],
  [/Invalid|Duplicate/, '로어북의 목록이 망가져 있어서 건드리지 않았어요'],
];
const why = (error: string): string => WHY.find(([test]) => test.test(error))?.[1] ?? error.slice(0, 80);

export function askRosterMove(ui: Ui, place: RosterStoreMode, then?: () => void, after?: () => void): void {
  const say = SAY[place];
  askWork(ui, {
    ...say,
    run: async log => {
      const result = await moveRosters(place, {
        before: (at, total, name) => log.step(at, total, `${place === 'plugin' ? '복사하는 중' : '되돌리는 중'} · ${name}`),
        after: (name, error) => { if (error) log.bad(`${name} · ${why(error)}`); else log.ok(name); },
      });
      const where = place === 'plugin' ? '플러그인 저장소로 복사했어요' : '봇 로어북으로 되돌렸어요';
      return result.failed.length ? `${result.bots}곳은 ${where} · ${result.failed.length}곳은 못 했어요` : `${result.bots}곳 모두 ${where}`;
    },
    then: () => { ui.redraw(); then?.(); },
    after,
  });
}
