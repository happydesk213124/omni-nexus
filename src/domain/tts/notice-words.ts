import type { ToastCard } from '../toast-lane';

/**
 * What a voice error says on the toast lane: a title a reader understands at a glance, then the details. The errors
 * themselves keep their wording (the settings and the logs show them whole); the toast read "음성 API 요청 실패 (429) ·
 * 동시 요청 한도에 걸렸습니다…" in one block, the code first.
 */
export function ttsNoticeCard(raw: string): ToastCard {
  const text = String(raw || '').trim();
  const http = /^음성 API 요청 실패 \(([\w-]+)\)(?: · ([\s\S]*))?$/.exec(text);
  if (http) {
    const code = http[1] || '', status = Number(code), hint = (http[2] || '').trim();
    const title = !Number.isFinite(status) ? '음성 서버에 닿지 못했어요'
      : status === 401 || status === 403 ? '음성 API 키를 쓸 수 없어요'
      : status === 402 ? '음성 API 크레딧이 없어요'
      : status === 429 ? '음성 요청이 한꺼번에 몰렸어요'
      : status >= 500 ? '음성 서버가 지금 바빠요'
      : '목소리를 받지 못했어요';
    const where = Number.isFinite(status) ? `오류 ${status}` : '연결 안 됨';
    return { title, detail: hint ? `${hint} · ${where}` : where, tone: status === 429 || status >= 500 ? 'warn' : 'error' };
  }
  // The browser kept the page from playing sound until it is touched (autoplay).
  if (/음성 재생을 활성화|음성 재생 활성화 버튼/.test(text)) return { title: '브라우저가 소리를 막았어요', detail: '화면을 한 번 누른 뒤 ▶를 다시 눌러 주세요', tone: 'warn' };
  if (/TTS가 꺼져/.test(text)) return { title: '목소리가 꺼져 있어요', detail: '설정 › 소리에서 켜요', tone: 'info' };
  if (/재생할 대사가 없|읽을 내용이 없|다시 만들 대사가 없/.test(text)) return { title: '읽을 대사가 없어요', detail: text, tone: 'info' };
  // Anything else (music and effects come here too) is a sentence already: short, it is the title.
  return text.length <= 48 ? { title: text, tone: 'error' } : { title: '소리를 내지 못했어요', detail: text, tone: 'error' };
}
