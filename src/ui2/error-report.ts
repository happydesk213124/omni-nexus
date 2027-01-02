import { recentDebugEvents } from '../core/debug';
import { reportLog } from '../domain/diagnostic-report';
import { reportSettings } from './report-settings';

// Automatic fields never include arbitrary text. This is a second line of
// defence for addresses or keys the user may have pasted into the symptom box.
export function maskPastedSecrets(input: string): string {
  return input.trim()
    .replace(/(?:https?|wss?|file):\/\/[^\s<>"']+|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, '[주소 숨김]')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b/g, '[주소 숨김]')
    .replace(/\bBearer\s+[^\s"',}]+/gi, '[키 숨김]')
    .replace(/(?:api[_ -]?key|access[_ -]?token|token|authorization|password|API\s*키|토큰|비밀번호)["']?\s*[:=]\s*["']?[^\s"',}]+/gi, '[키 숨김]')
    .replace(/\b(?:(?:sk|pst|key|rk)-[\w-]{8,}|AIza[\w-]{16,}|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/g, '[키 숨김]');
}

export function mountReport(panel: HTMLElement, toast: (text: string) => void): void {
  // No live log reads, subscriptions or settings writes while a report is open.
  const form = panel.querySelector<HTMLElement>('[data-error-report]')!;
  const host = form.querySelector<HTMLSelectElement>('#reportHost')!;
  const other = form.querySelector<HTMLInputElement>('#reportOtherHost')!;
  const symptom = form.querySelector<HTMLTextAreaElement>('#reportSymptom')!;
  const copy = panel.querySelector<HTMLButtonElement>('[data-copy-report]')!;
  const manual = form.querySelector<HTMLElement>('[data-manual-copy]')!;
  const preview = form.querySelector<HTMLTextAreaElement>('#reportText')!;
  const at = new Date().toLocaleString('ko-KR', { hour12: false });
  const log = reportLog(recentDebugEvents());
  function section(key: string, text: string, note = '') {
    form.querySelector<HTMLElement>('[data-part="' + key + '"]')!.textContent = text;
    form.querySelector<HTMLElement>('[data-count="' + key + '"]')!.textContent = note;
  }
  section('result', log.summary, `경고 ${log.warnings} · 오류 ${log.errors}`);
  section('events', log.lines, log.count + '개');
  section('settings', '설정을 확인하고 있어요.');
  let settings = '';
  const hostName = () => host.value === 'other' ? maskPastedSecrets(other.value) : host.value;
  function update() {
    other.hidden = host.value !== 'other';
    other.required = !other.hidden;
    manual.hidden = true;
    copy.disabled = !settings || !hostName().replace(/\[(주소|키) 숨김\]/g, '').trim() || !symptom.value.trim();
  }
  host.addEventListener('change', update);
  other.addEventListener('input', update);
  symptom.addEventListener('input', update);
  update();
  const finish = (text: string) => {
    if (settings || !form.isConnected) return;
    settings = text;
    section('settings', settings);
    update();
  };
  // A host that is not answering storage calls must not prevent reporting the problem.
  const missing = '환경과 설정을 불러오지 못했어요.';
  const timer = setTimeout(() => finish(missing), 4000);
  void reportSettings().then(finish, () => finish(missing)).finally(() => clearTimeout(timer));

  copy.addEventListener('click', async () => {
    update();
    if (copy.disabled) return;
    const name = hostName();
    const text = maskPastedSecrets(symptom.value);
    if (!text) {
      toast('어떤 문제가 생겼는지 짧게 적어 주세요.');
      symptom.focus();
      return;
    }
    const masked = text !== symptom.value.trim() || (!other.hidden && name !== other.value.trim());
    if (!other.hidden) other.value = name;
    if (masked) symptom.value = text;
    const report = [
      '[옴니넥서스 오류 보고서] ' + at, '[증상]\n' + text, '[환경 · 권한 · 현재 설정]\n사용 중인 Risu  ' + name + '\n' + settings,
      '[최근 작업 결과]\n' + log.summary, '[진단 기록 ' + log.count + '개]\n' + log.lines,
    ].join('\n\n');
    try {
      await navigator.clipboard.writeText(report);
      if (!form.isConnected) return;
      manual.hidden = true;
      toast(masked ? '주소나 키를 가리고 복사했어요.' : '보고서를 복사했어요. 문의 글에 붙여 넣어 주세요.');
    } catch {
      if (!form.isConnected) return;
      manual.hidden = false;
      preview.value = report;
      preview.focus();
      preview.select();
      preview.scrollIntoView({block:'nearest'});
      toast('자동 복사가 막혀 있어요. 선택된 글을 직접 복사해 주세요.');
    }
  });
}
