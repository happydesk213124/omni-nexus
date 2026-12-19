import { optimizeEmotionStore } from '../storage/emotion-store';
import { optimizeTtsStore } from '../storage/tts-store';
import { optimizeRosters } from '../storage/roster-store';
import { optimizeVoiceAssignments } from '../storage/tts-roster';
import { optimizeShotLists } from '../storage/shot-inlay';
import type { WorkSpec } from './work';

const jobs = [
  ['감정 에셋 · 배경', optimizeEmotionStore],
  ['삽화 목록', optimizeShotLists],
  ['캐릭터', optimizeRosters],
  ['목소리 배정', optimizeVoiceAssignments],
  ['TTS 설정 · 목소리', optimizeTtsStore],
] as const;
export const optimization: WorkSpec = {
  title: '저장 데이터 최적화',
  question: '플러그인 저장소의 기존 기록을 새 형식으로 바꿀까요?',
  lines: [
    '감정 에셋과 TTS는 나눠 저장해요. 삽화 목록, 캐릭터, 목소리 배정은 용량이 줄어드는 경우만 압축해요.',
    '새 기록을 다시 읽어 원본과 일치할 때만 교체해요. 봇과 인레이 그림 파일은 그대로 남아요.',
    '이전 버전에서는 새 형식을 읽을 수 없어요. 먼저 백업하고 다른 기기의 옴니를 닫아 주세요.',
  ],
  go: '최적화 시작',
  async run(log) {
    let saved = 0, count = 0, failed = 0;
    for (const [i, [title, run]] of jobs.entries()) {
      await log.step(i, jobs.length, title);
      try {
        const result = await run();
        saved += result.before - result.after;
        count += result.count;
        log.ok(`${title} · ${result.count ? result.count + '건 완료' : '바꿀 기록 없음'}`);
      } catch (error) {
        failed++;
        log.bad(`${title} · ${String((error as Error)?.message || error).slice(0, 100)}`);
      }
    }
    const change = saved ? ` · 약 ${Math.abs(saved / 1024).toFixed(1)} KB ${saved > 0 ? '절약' : '증가'}` : '';
    return `${count}건 최적화${change}${failed ? ' · 실패한 항목 ' + failed + '개' : ''}`;
  },
};
