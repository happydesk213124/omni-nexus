import type { CharacterRecord } from '../core/types';
import type { ListTools } from './lists';
import { actions } from './store';

// A user can switch rosters or open another editor while pictures are queued.
// Keep the original destination with the job and never drive the editor to select it.
type Destination = { scope: string; session_id: string };
const key = (scope: string, id: string) => JSON.stringify([scope, id]);
const pending = new Map<string, number>();
let completed = 0;
let tail = Promise.resolve();

export function exampleStatus(scope: string, id: string): string {
  const place = pending.get(key(scope, id));
  return place === undefined ? '' : place === completed ? '그리는 중' : `대기 ${place - completed}`;
}

export function drawExamples(where: Destination, people: CharacterRecord[], tools: ListTools, ask: boolean,
  saved: (id: string, hash: string) => void): void {
  if (!where.scope) { tools.toast('캐릭터 목록을 먼저 열어 주세요'); return; }
  if (!people.length) { tools.toast('참고컷을 그릴 캐릭터를 골라 주세요'); return; }
  const fresh = people.filter(row => !exampleStatus(where.scope, String(row.id)));
  if (!fresh.length) { tools.toast('이미 생성 중이거나 대기 중이에요'); return; }
  const run = async () => {
    const batch = fresh.filter(row => !exampleStatus(where.scope, String(row.id)));
    if (!batch.length) return;
    let succeeded = 0, failure = '';
    for (const row of batch) {
      const id = String(row.id), ticket = key(where.scope, id);
      pending.set(ticket, completed + pending.size);
      tail = tail.then(async () => {
        try {
          const reply = await actions()?.request?.('/v1/characters/example-shot', {
            ...where, character_id: id, character: row, generate: true,
          }, 180000) as { ok?: boolean; example_hash?: string; error?: { message?: string } } | undefined;
          if (!reply?.example_hash || reply.ok === false) throw new Error(reply?.error?.message || '참고컷을 저장하지 못했어요');
          saved(id, reply.example_hash);
          succeeded++;
        } catch (error) {
          failure ||= `${row.name} · ${String((error as Error)?.message || error).slice(0, 95)}`;
        } finally {
          pending.delete(ticket);
          completed++;
          tools.redraw();
        }
      });
    }
    tools.redraw();
    await tail;
    tools.toast(failure ? `참고컷 ${succeeded}장 완료 · ${batch.length - succeeded}장 실패 · ${failure}`
      : batch.length === 1 ? '참고컷을 그렸어요 · 수정 › 참고 탭에 있어요' : `참고컷 ${succeeded}장을 그렸어요`);
  };
  if (!ask) { void run(); return; }
  const replace = fresh.filter(row => row.example_hash || row.example_configured || row.example_preview_url).length;
  tools.confirm(`${fresh.length}명 참고컷 생성 · 기존 ${replace}장 교체 · 생성 비용이 들 수 있어요. 진행할까요`, run);
}
