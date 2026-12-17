import type { TtsVoice } from '../core/tts-types';
import { fishImports, importFishVoices } from '../services/fish-clones';
import { saveTtsData, ttsData, ttsEngine, visibleEngineVoices } from '../storage/tts-store';
import { esc } from './lists';
import type { Ui } from './sheets';

let rows: TtsVoice[] = [], excluded = new Set<number>();
let target: 'irodori' | 'qwen3' | undefined;

export function offerFishImport(ui: Ui): void {
  const engine = ttsEngine();
  if (engine !== 'irodori' && engine !== 'qwen3') return;
  const settings = ttsData().settings;
  if (settings.fishImportAsked?.[engine] || visibleEngineVoices().length || !fishImports(engine).length) return;
  settings.fishImportAsked = { ...settings.fishImportAsked, [engine]: true };
  ui.openSheet('fishWelcome', '');
  void saveTtsData().catch(error => ui.toast(String(error)));
}

export function prepareFishImport(): void {
  const engine = ttsEngine();
  target = engine === 'irodori' || engine === 'qwen3' ? engine : undefined;
  rows = target ? fishImports(target) : [];
  excluded = new Set(rows.flatMap((v, i) => v.off || v.error ? [i] : []));
}

export function fishImportBody(): string {
  if (!rows.length) return '<p class="hint">새로 불러올 Fish 목소리가 없어요.</p>';
  const all = excluded.size === rows.length;
  return '<p class="hint">복제하지 않을 목소리에 체크하세요. 꺼짐·오류는 미리 체크했어요. 기존 설정은 유지하고 기본 목소리의 빈칸만 채워요. 첫 대사나 미리듣기 때 Fish 샘플을 현재 엔진 서버에 등록해요.</p>'
    + `<div class="pickhead"><p class="hint">${rows.length - excluded.size}개 불러오기 · ${excluded.size}개 제외</p><button class="btn sm" data-act="제외 전환">${all ? '제외 해제' : '전체 제외'}</button></div>`
    + '<div class="card lines">' + rows.map((v, i) => {
      const skip = excluded.has(i);
      return `<button class="hit pick${skip ? ' cur' : ''}" data-act="제외 ${i}" aria-pressed="${skip}"><i class="tick">${skip ? '✓' : ''}</i><span>${esc(v.name)} <small>${esc(v.tags.slice(0, 3).join(' · '))}</small></span></button>`;
    }).join('') + '</div>';
}

export function fishImportAct(ui: Ui, name: string): boolean {
  if (name === '나중에' || name === '취소') { ui.closeLayer('back'); return true; }
  if (name === '목록 보기') { ui.closeLayer('back'); ui.openSheet('fishImport', ''); return true; }
  if (name === '목록 불러오기') {
    if (!target || target !== ttsEngine()) { ui.toast('목소리 엔진을 다시 확인해 주세요'); return true; }
    const selected = rows.filter((_, i) => !excluded.has(i));
    if (!selected.length) { ui.toast('불러올 목소리가 없어요'); return true; }
    void importFishVoices(target, selected).then(count => {
      ui.toast(`Fish 목소리 ${count}개를 불러왔어요`); ui.redraw();
    }, error => ui.toast(String(error)));
    ui.closeLayer('sheet');
    return true;
  }
  if (name === '제외 전환') excluded = new Set(excluded.size === rows.length ? [] : rows.keys());
  else if (/^제외 \d+$/.test(name)) {
    const i = Number(name.slice(3));
    if (excluded.has(i)) excluded.delete(i); else excluded.add(i);
  } else return false;
  ui.redraw();
  return true;
}
