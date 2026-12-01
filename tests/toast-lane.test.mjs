import test from 'node:test';
import assert from 'node:assert/strict';
import { toastLaneHtml, visibleToasts, TOAST_MAX } from '../.test-build/toast-lane.mjs';
import { ttsNoticeCard } from '../.test-build/tts-notice-words.mjs';

test('one lane: the work first, a pink-slot run stands for its own pictures, nothing said twice, at most three', () => {
  const job = { title: '이미지 생성 중', tone: 'busy' }, tts = { title: '대사 목소리 만드는 중', tone: 'busy' }, note = { title: '저장했어요', tone: 'ok' };
  assert.deepEqual(visibleToasts({ note, tts, job }).map(([channel]) => channel), ['job', 'tts', 'note']);
  // Each pink slot is a job of one picture: while the run's card is busy, the picture card is not shown beside it.
  const wait = { title: '분홍 칸 그리는 중 · 2번째 / 5개', tone: 'busy' };
  assert.deepEqual(visibleToasts({ job, wait }).map(([channel]) => channel), ['wait']);
  assert.deepEqual(visibleToasts({ job, wait: { title: '분홍 칸 5개를 다 그렸어요', tone: 'ok' } }).map(([channel]) => channel), ['job', 'wait'], 'the run done, a picture still going shows');
  assert.deepEqual(visibleToasts({ tts: note, note }).map(([channel]) => channel), ['tts'], 'the same words once');
  assert.equal(visibleToasts({ job, wait: { title: 'x', tone: 'ok' }, tts, note }).length, TOAST_MAX);
});

test('the lane is one look: every card the same dark card, a stripe by tone, words escaped, a bar only for counted work', () => {
  const html = toastLaneHtml([['job', { title: '<b>생성</b>', detail: '4장 중 2번째', tone: 'busy', ratio: .25 }], ['note', { title: '저장했어요', tone: 'ok' }]]);
  assert.equal((html.match(/background:rgba\(20,20,24,\.94\)/g) || []).length, 2);
  assert.match(html, /&lt;b&gt;생성&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>/);
  assert.equal((html.match(/width:25%/g) || []).length, 1, 'one bar, for the counted card');
  assert.match(toastLaneHtml([], true), /column-reverse/, 'at a bottom corner the newest stands nearest the edge');
});

test('voice errors read as a title a reader understands, the details under it', () => {
  assert.deepEqual(ttsNoticeCard('음성 API 요청 실패 (429) · 동시 요청 한도에 걸렸습니다. 잠시 뒤 다시 시도됩니다'),
    { title: '음성 요청이 한꺼번에 몰렸어요', detail: '동시 요청 한도에 걸렸습니다. 잠시 뒤 다시 시도됩니다 · 오류 429', tone: 'warn' });
  assert.equal(ttsNoticeCard('음성 API 요청 실패 (401) · API 키를 확인해 주세요').title, '음성 API 키를 쓸 수 없어요');
  assert.equal(ttsNoticeCard('음성 API 요청 실패 (network) · Irodori 서버에 닿지 못했습니다').title, '음성 서버에 닿지 못했어요');
  assert.equal(ttsNoticeCard('설정에서 음성 재생을 활성화해 주세요.').title, '브라우저가 소리를 막았어요');
  assert.deepEqual(ttsNoticeCard('메시지에 맞는 곡을 고르지 못했습니다.'), { title: '메시지에 맞는 곡을 고르지 못했습니다.', tone: 'error' }, 'music comes here too: a short sentence is its own title');
});
