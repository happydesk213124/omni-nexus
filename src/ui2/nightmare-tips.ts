import { read, writeMany } from './store';
import type { Ui } from './sheets';

// Use the same off switches as the picture mix sliders. Remember each previous non-zero share.
export function nightmarePlan(get: (key: string) => unknown = read) {
  const natural = get('card.natural_base');
  const speech = get('card.nai5_speech') === true;
  const comic = get('card.comic_gen') === 'on' ? Number(get('card.comic_gen_ratio') ?? 50) : 0;
  const pov = get('card.pov_mode') === true ? Number(get('card.pov_ratio') ?? 100) : 0;
  const patch: Record<string, unknown> = {};
  const rows: string[] = [];
  function row(label: string, from: string, to: string, key: string, off: string | boolean | number) {
    const change = from !== to;
    if (change) patch[key] = off;
    rows.push(`<div class="row"><div class="name">${label}</div><div class="ctl">${change ? `<span>${from} →</span><b style="color:var(--accent-text)">${to}</b>` : to}</div></div>`);
  }
  row('문장 설명', natural === 'off' ? '안 넣기' : natural === 'short' ? '짧게' : '자세히', '안 넣기', 'card.natural_base', 'off');
  row('그림에 대사 넣기', speech ? '켜기' : '끄기', '끄기', 'card.nai5_speech', false);
  row('만화', comic + '%', '0%', 'card.comic_gen', 'off');
  row('내 시점 (POV)', pov + '%', '0%', 'card.pov_mode', false);
  const limit = Number(get('card.character_max') ?? 6);
  row('한 그림에 최대', limit + '명', Math.min(2, limit) + '명', 'card.character_max', 2);
  const count = Object.keys(patch).length;
  const message = count ? `달라지는 ${count}개 설정을 바꿀까요? 다른 그림 모델로 돌아가도 이 설정은 유지돼요.`
    : '이미 추천 설정과 같아요. 바꿀 항목이 없어요.';
  const html = `<p class="hint">먼저 태그 위주의 한 장짜리 삽화로 시작하는 걸 추천해요.</p><div class="card">${rows.join('')}</div><p class="hint">${message}</p>`;
  const foot: [string,string?][] = count ? [['그대로 사용'], ['추천 설정 적용', 'pri']] : [['확인', 'pri']];
  return { html, foot, patch };
}

export function nightmareTipsAct(ui: Ui, name: string) {
  ui.closeLayer('back');
  if (name === '추천 설정 적용' && read('nai.backend') === 'nightmare') {
    const {patch} = nightmarePlan();
    if (Object.keys(patch).length) void writeMany(patch).then(ok => {
      if (ok) ui.toast('Nightmare 추천 설정을 적용했어요');
      ui.redraw();
    });
  }
}
