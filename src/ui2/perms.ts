import { askHostPermissions, HOST_PERMISSIONS, hostPermissionAsking, hostPermissionMissing, hostPermissions, type HostPermission } from '../core/host';

/**
 * 홈 › Risu 권한 (the chip beside the version): what Risu lets this plugin do. Every permission is asked as the plugin
 * starts (core/host.ts `askHostPermissions`); this sheet asks them again, one by one, and says for each whether Risu
 * allows it and what stops working without it. One that was refused cannot be given back from here: Risu keeps the
 * answer, and its own plugin window is where it is reset, so the sheet says to go there.
 */
const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
/** Each in everyday words: its name, what it is used for, what is lost without it. */
const WHAT: Record<HostPermission, [name: string, use: string, without: string]> = {
  db: ['Risu 데이터 읽기', '봇 · 채팅 · 모듈을 읽어요', '플러그인이 채팅을 못 읽어서 거의 아무것도 못 해요'],
  dbWrite: ['Risu 데이터 쓰기', '그림을 채팅에 넣고, 모듈 · 캐릭터 정보를 저장해요', '그림이 채팅에 안 들어가고 설정한 모듈이 저장되지 않아요'],
  mainDom: ['화면에 붙이기', '채팅 화면에 버튼 · 뷰어 · 설정 창을 띄워요', '메시지 아래 버튼과 Omni 창이 안 떠요'],
  replacer: ['요청 · 답장 살펴보기', '답장에 그림 태그를 같이 쓰게 하고, 답장이 오는 것을 알아채요', '답장이 와도 그림 · 소리가 자동으로 시작되지 않아요'],
  inlay: ['인레이 저장소', '그림을 Risu의 인레이 저장소에 넣고 읽어요', '인레이 저장소를 골라도 그림이 봇 에셋으로 저장돼요'],
};

let checking = false;
/** The sheet was opened (or 다시 검사 pressed): every permission is asked again, the lines filling in as Risu answers. */
export function loadPerms(changed: () => void): void {
  if (checking) return;
  checking = true;
  changed();
  void askHostPermissions(changed).then(() => {}, () => {}).finally(() => { checking = false; changed(); });
}
/** 홈's chip: a permission is missing. */
export const permsChip = (): { bad: boolean } => ({ bad: hostPermissionMissing() });

export function permsBody(): string {
  const states = hostPermissions(), now = hostPermissionAsking();
  const rows = HOST_PERMISSIONS.map(key => {
    const [name, use, without] = WHAT[key], state = states.get(key);
    const asked = now === key;
    const [tone, mark, sub] = state === 'yes' ? ['', '✓ 허용됨', use]
      : state === 'no' ? ['bad', '✕ 안 됨', `${use} · 지금은 ${without}`]
        : state === 'none' ? ['none', '– 해당 없음', key === 'inlay' ? '이 Risu에는 인레이 저장소가 없어요' : '이 Risu는 이 권한을 따로 묻지 않아요']
          : ['wait', asked ? '묻는 중…' : '대기', use];
    return `<div class="hit permrow ${tone}"><span>${esc(name)}<em>${esc(sub)}</em></span><b>${mark}</b></div>`;
  }).join('');
  const missing = HOST_PERMISSIONS.filter(key => states.get(key) === 'no').map(key => WHAT[key][0]);
  const head = checking || now
    ? '<p class="hint busy">Risu에 하나씩 물어보는 중이에요. 허락 창이 뜨면 허용을 눌러 주세요. 창이 안 보이면 이 설정 창을 잠깐 닫아 보세요.</p>'
    : missing.length
      ? `<p class="workq">안 된 권한이 ${missing.length}개 있어요</p><p class="hint">${esc(missing.join(' · '))}. 「다시 검사」를 눌러도 허락 창이 안 뜨면 Risu가 거절을 기억하고 있는 거예요. 그때는 <b>Risu 설정 › 플러그인</b>에서 Omni Nexus의 권한을 재설정한 뒤, 새로 뜨는 허락 창에서 허용해 주세요.</p>`
      : '<p class="hint">Risu가 플러그인에 주는 권한이에요. 전부 허용되어 있어요. 플러그인을 업데이트하면 Risu가 처음에 한 번 다시 물어요.</p>';
  return `${head}<div class="card lines">${rows}</div><p class="hint">오래된 Risu에는 없는 권한도 「안 됨」으로 나올 수 있어요. Risu의 다른 권한 3가지(모델 제공 · 요청 기록 · 대신 보내기)는 이 플러그인이 쓰지 않아서 묻지 않아요.</p>`;
}
