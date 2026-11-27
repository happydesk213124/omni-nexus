import { cleanOrphans, orphanReport, rosterStoreMode, setRosterStoreMode, type OrphanItem, type RosterStoreMode } from '../services/roster-store';
import { popup } from './folder-view';

/**
 * 대시보드 › 데이터 › 캐릭터 목록 저장 위치 (`#nx-roster-store`): where every bot's people are written, and 고아 메모리
 * 정리. Ours alone: the choice is kept with the folders (`onx_folders.rosterStore`), not among the settings the
 * frozen UI collects, and changing it runs the one conversion.
 */
const esc = (value: string): string => value.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const LABEL: Record<RosterStoreMode, string> = { lorebook: '로어북', plugin: '플러그인 저장소' };

export function bindRosterStore(): void {
  const root = document.getElementById('nx-roster-store');
  if (!root || root.dataset.bound) return;
  root.dataset.bound = '1';
  const select = root.querySelector<HTMLSelectElement>('#nx-roster-store-mode')!, status = root.querySelector<HTMLElement>('#nx-roster-store-status')!;
  const orphans = root.querySelector<HTMLButtonElement>('#nx-roster-orphans')!;
  const busy = (on: boolean) => { select.disabled = on; orphans.disabled = on; };
  let mode: RosterStoreMode = 'lorebook';
  busy(true);
  void rosterStoreMode().then(now => { mode = now; select.value = now; }).catch(error => { status.textContent = String((error as Error)?.message || error); }).finally(() => busy(false));

  select.addEventListener('change', () => {
    const next = select.value === 'plugin' ? 'plugin' : 'lorebook';
    if (next === mode) return;
    const ask = next === 'plugin'
      ? '캐릭터 목록을 플러그인 저장소에 저장하도록 바꿀까요?\n\n모든 봇의 캐릭터 목록을 플러그인 저장소로 한 번 복사합니다. 봇 안(로어북)에 있던 것은 지우지 않고, 앞으로는 읽지 않습니다. 플러그인 저장소의 목록은 봇을 내보낼 때 따라가지 않습니다.'
      : '캐릭터 목록을 다시 봇 안(로어북)에 저장하도록 바꿀까요?\n\n플러그인 저장소에 있던 캐릭터를 각 봇의 로어북에 지금 상태대로 써 넣습니다. 플러그인 저장소에 있던 것은 사본으로 남겨 둡니다.';
    if (!window.confirm(ask)) { select.value = mode; return; }
    busy(true); status.textContent = '변환을 시작합니다…';
    void (async () => {
      // What the 캐릭터 tab has not saved yet goes first: the conversion copies what is saved.
      await (Reflect.get(globalThis, '__OMNI_FLUSH_CHARACTERS__') as (() => Promise<void>) | undefined)?.();
      const result = await setRosterStoreMode(next, (done, total, name) => { status.textContent = total ? `변환 중… ${Math.min(done + 1, total)}/${total}${name ? ` · ${name}` : ''}` : '변환 중…'; });
      mode = next;
      status.textContent = result.failed.length
        ? `${LABEL[next]}(으)로 바꿨습니다. 봇 ${result.bots}개를 변환했고 ${result.failed.length}개는 실패했습니다(${result.failed.map(row => row.name).slice(0, 3).join(', ')}). 실패한 봇의 캐릭터는 사라지지 않았고, 다음에 그 봇의 캐릭터를 저장할 때 옮겨집니다.`
        : `${LABEL[next]}(으)로 바꿨습니다. 봇 ${result.bots}개를 변환했습니다. 원래 있던 것은 지우지 않았습니다(「고아 메모리 정리」에서 지울 수 있습니다).`;
    })().catch(error => { select.value = mode; status.textContent = String((error as Error)?.message || error); }).finally(() => busy(false));
  });

  orphans.addEventListener('click', () => {
    busy(true); status.textContent = '정리할 것을 찾는 중…';
    void (async () => {
      const report = await orphanReport();
      if (!report.items.length) { status.textContent = report.listed ? '정리할 것이 없습니다.' : '봇 목록을 읽지 못해, 지운 봇의 데이터는 확인하지 못했습니다. 정리할 것이 없습니다.'; return; }
      status.textContent = '';
      const picked = await pickOrphans(report.items, report.listed);
      if (!picked.length) return;
      status.textContent = '지우는 중…';
      const done = await cleanOrphans(picked);
      status.textContent = `${done}개를 정리했습니다.${done < picked.length ? ` ${picked.length - done}개는 그대로 두었습니다(그 봇이 다시 생겼거나 이미 정리됐습니다).` : ''}`;
    })().catch(error => { status.textContent = String((error as Error)?.message || error); }).finally(() => busy(false));
  });
}

/** What each kind is, in the user's words. The first two are kept for nobody; the last two are copies a conversion left. */
function describe(item: OrphanItem): { title: string; note: string; on: boolean } {
  const short = item.botId.length > 12 ? `${item.botId.slice(0, 8)}…` : item.botId;
  if (item.kind === 'bot') return { title: `지운 봇(${short})의 캐릭터 목록 · ${item.count}명`, note: '플러그인 저장소에 남아 있습니다. 그 봇이 없어서 어디에서도 쓰이지 않습니다.', on: true };
  if (item.kind === 'folders') return { title: `지운 봇(${short})의 폴더 · 타일 순서`, note: `폴더 ${item.count}개와 타일 순서가 남아 있습니다.`, on: true };
  if (item.kind === 'copies') return { title: `「${item.name}」 로어북에 남은 옛 사본 · ${item.count}명`, note: '플러그인 저장소로 옮긴 캐릭터의 예전 사본입니다. 읽지 않으며, 지우면 그 봇의 로어북이 그만큼 작아집니다(봇을 한 번 저장합니다).', on: false };
  return { title: `「${item.name}」 플러그인 저장소에 남긴 사본 · ${item.count}명`, note: '로어북으로 되돌릴 때 남겨 둔 사본입니다. 읽지 않습니다.', on: false };
}
function pickOrphans(items: readonly OrphanItem[], listed: boolean): Promise<OrphanItem[]> {
  return new Promise(resolve => {
    const dismiss = () => { close(); resolve([]); };
    const rows = items.map((item, i) => { const d = describe(item); return `<label><input type="checkbox" data-orphan="${i}" ${d.on ? 'checked' : ''}><span>${esc(d.title)}<small>${esc(d.note)}</small></span></label>`; }).join('');
    const { box, close } = popup(
      '<div class="nx-sheet-head"><b>고아 메모리 정리</b><button type="button" class="nx-sheet-x" data-orphan-cancel aria-label="닫기">✕</button></div>'
      + `<div class="nx-sheet-body"><p class="nx-folder-hint" style="margin:0 0 10px">고른 것만 지웁니다. 지운 것은 되돌릴 수 없습니다.${listed ? '' : ' 봇 목록을 읽지 못해, 지운 봇의 데이터는 여기에 없습니다.'}</p><div class="nx-orphan-list">${rows}</div></div>`
      + '<div class="nx-sheet-foot"><span></span><button type="button" class="btn-ghost" data-orphan-cancel>취소</button><button type="button" class="btn" data-orphan-go>고른 것 지우기</button></div>', dismiss);
    box.id = 'nx-orphan-pop'; box.setAttribute('aria-label', '고아 메모리 정리');
    box.addEventListener('click', event => {
      const at = event.target as Element;
      if (at.closest('[data-orphan-cancel]')) dismiss();
      else if (at.closest('[data-orphan-go]')) {
        const picked = [...box.querySelectorAll<HTMLInputElement>('[data-orphan]:checked')].map(input => items[Number(input.dataset.orphan)]!).filter(Boolean);
        close(); resolve(picked);
      }
    });
  });
}
