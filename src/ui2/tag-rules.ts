import { WEAR_FILTERS, type WearFilter, normalizeTagRules, missingDefaultRules, RULES_MAX, ruleSignature, tagRuleSummary, type TagRule } from '../domain/tagging/tag-rules';
import { read, write } from './store';
import { esc, pickFile, saveFile } from './lists';

const rules = (): TagRule[] => normalizeTagRules(read('card.tag_rules'));
async function save(next: TagRule[]): Promise<void> {
  if (!await write('card.tag_rules', normalizeTagRules(next))) throw new Error('규칙을 저장하지 못했어요');
}
let expanded = '';
let choosingWear = false;
const wearNames: Record<WearFilter,string> = {
  clothed:'착의', top_half:'상의 반탈의', bottom_half:'하의 반탈의', top_torn:'상의 찢어짐', bottom_torn:'하의 찢어짐',
  topless:'상의 탈의', bottomless:'하의 탈의', completely:'완전 탈의',
};

function wearPicker(rule: TagRule): string {
  const selected = rule.wear ?? [];
  const summary = selected.length ? wearNames[selected[0]!] + (selected.length > 1 ? ` 외 ${selected.length-1}` : '') : '전체';
  return `<div class="rule-wear">옷 상태<button class="field" title="${selected.map(key => wearNames[key]).join(', ') || '전체'}" aria-expanded="${choosingWear}" data-act="조건 옷 선택">${summary}</button></div>`;
}

function wearChoices(rule: TagRule): string {
  if (!choosingWear || rule.scope !== 'character') return '';
  const option = (key: WearFilter | 'any', name: string, active: boolean) =>
    `<button class="btn sm${active ? ' pri' : ''}" aria-pressed="${active}" data-act="조건 옷 · ${key}">${name}</button>`;
  return `<div class="rule-choices">${option('any','전체',!rule.wear?.length)}${WEAR_FILTERS.map(key => option(key,wearNames[key],!!rule.wear?.includes(key))).join('')}</div>
    <small class="hint">고른 상태 중 하나만 맞아도 적용해요. 옷 상태를 다시 누르면 접혀요.</small>`;
}

export function tagRulesState(): string | [string, string] {
  const on = rules().filter(rule => !rule.off && rule.when).length;
  return on ? `${on}개 씀` : ['off', '안 씀'];
}

function editor(rule: TagRule): string {
  const key = `tagRule:${esc(rule.id)}:`;
  const box = (field: 'when' | 'add' | 'remove' | 'otherwise' | 'drop', name: string) =>
    `<label>${name}<textarea class="field" rows="2" data-in="${key}${field}" maxlength="600" spellcheck="false" autocapitalize="off">${esc(rule[field])}</textarea></label>`;
  const pick = (field: 'scope' | 'gender' | 'all', name: string, options: Record<string, string>) =>
    `<label>${name}<select data-in="${key}${field}">${Object.entries(options).map(([value,label]) =>
      `<option value="${value}"${String(rule[field] ?? '') === value ? ' selected' : ''}>${label}</option>`).join('')}</select></label>`;
  return `<div class="rule-edit">
    <div class="rule-options">
      ${pick('scope','적용 대상',{'':'전체',main:'메인',character:'캐릭터별'})}
      ${rule.scope === 'character' ? pick('gender','성별',{'':'전체',m:'남성',f:'여성'}) + wearPicker(rule) : ''}
      ${pick('all','조건',{'':'하나라도',true:'모두'})}
    </div>
    ${wearChoices(rule)}
    ${box('when','찾을 태그')}
    <div class="rule-effects">${box('add','있으면 추가')}${box('remove','있으면 제거')}${box('otherwise','없으면 추가')}${box('drop','없으면 제거')}</div>
    <div class="rule-options"><input class="field" aria-label="규칙 이름" placeholder="규칙 이름 (선택)" maxlength="60" data-in="${key}title" value="${esc(rule.title)}"></div>
  </div>`;
}

export function tagRulesBody(): string {
  const list = rules();
  return `<div class="rule-tools"><button class="btn sm" data-act="조건 태그 내보내기">내보내기</button><button class="btn sm" data-act="조건 태그 가져오기">가져오기</button></div>
    <p class="hint">쉼표로 구분해요. *를 앞에 붙이면 해당 단어가 든 태그도 찾아요. ‘모두’는 하나라도 빠지면 ‘없으면’을 적용해요.</p>` +
    (list.length ? list.map((rule, at) => {
      const open = expanded === rule.id;
      const title = rule.title || (rule.id === 'nsfw' ? '노출 시 NSFW 추가' : rule.when || `규칙 ${at+1}`);
      return `<div class="card rule-card"><div class="row">
        <button class="rule-head" data-act="조건 태그 펼치기 · ${esc(rule.id)}" aria-expanded="${open}">
          <span>${open ? '▾' : '▸'} ${esc(title)}</span><small>${esc(tagRuleSummary(rule))}</small>
        </button>
        <button class="btn sm bad" aria-label="${esc(title)} 규칙 삭제" data-act="조건 태그 지우기 · ${esc(rule.id)}">삭제</button>
        <button class="sw" role="switch" aria-checked="${!rule.off}" aria-label="규칙 ${at+1} 쓰기" data-act="조건 태그 켜기 · ${esc(rule.id)}"></button>
      </div>${open ? editor(rule) : ''}</div>`;
    }).join('') : '<p class="hint">규칙 추가를 눌러 첫 규칙을 만들어 보세요.</p>');
}

export function tagRulesChange(id: string, value: unknown, failed: (text: string) => void): boolean {
  const hit = /^tagRule:([^:]+):(title|when|add|remove|otherwise|drop|scope|gender|all)$/.exec(id);
  if (!hit) return false;
  const list = rules(), rule = list.find(row => row.id === hit[1]);
  if (!rule) return true;
  if (hit[2] === 'scope') choosingWear = false;
  Object.assign(rule, { [hit[2]!]: hit[2] === 'all' ? value === 'true' : String(value ?? '') });
  void save(list).catch(error => failed(String(error.message)));
  return true;
}

async function importRules(): Promise<string> {
  const file = await pickFile('.json,application/json');
  if (!file) return '';
  if (file.size > 512 * 1024) return '파일이 너무 커요';
  let raw: unknown;
  try { raw = JSON.parse(await file.text()); } catch { return 'JSON 파일을 읽지 못했어요'; }
  if (!Array.isArray(raw) || raw.length > RULES_MAX || raw.some(row => !row || typeof row.when !== 'string'
    || ['when','add','remove','otherwise','drop','title'].some(k => k in row && (typeof row[k] !== 'string' || row[k].length > 600))
    || ('wear' in row && (row.scope !== 'character' || !Array.isArray(row.wear) || row.wear.some((key: WearFilter) => !WEAR_FILTERS.includes(key))))
    || ![undefined,'character','main'].includes(row.scope) || ![undefined,'m','f'].includes(row.gender)
    || ['off','all'].some(k => k in row && typeof row[k] !== 'boolean'))) return '조건 태그 규칙 파일을 확인해 주세요';
  const list = rules(), seen = new Set(list.map(ruleSignature));
  const additions = normalizeTagRules(raw).filter(rule => {
    const key = ruleSignature(rule);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (!additions.length) return '새로 가져올 규칙이 없어요';
  if (list.length + additions.length > RULES_MAX) return `기존 규칙과 합쳐 ${RULES_MAX}개까지 가져올 수 있어요`;
  await save([...list, ...additions]);
  return `규칙 ${additions.length}개를 추가했어요`;
}

export function tagRulesAct(name: string): Promise<string> | null {
  const list = rules();
  if (name === '조건 태그 내보내기') {
    saveFile(JSON.stringify(list, null, 2), 'omni-tag-rules.json');
    return Promise.resolve('');
  }
  if (name === '조건 태그 가져오기') return importRules();
  if (name === '조건 옷 선택') {
    choosingWear = !choosingWear;
    return Promise.resolve('');
  }
  if (name.startsWith('조건 옷 · ')) {
    const rule = list.find(row => row.id === expanded);
    if (rule?.scope !== 'character') return Promise.resolve('');
    const key = name.slice('조건 옷 · '.length);
    const selected = new Set(rule.wear);
    if (key === 'any') selected.clear();
    else {
      const filter = WEAR_FILTERS.find(item => item === key);
      if (!filter) return Promise.resolve('');
      if (selected.has(filter)) selected.delete(filter); else selected.add(filter);
    }
    rule.wear = [...selected];
    return save(list).then(() => '');
  }
  const toggle = /^조건 태그 펼치기 · (.+)$/.exec(name);
  if (toggle) {
    choosingWear = false;
    expanded = expanded === toggle[1] ? '' : toggle[1]!;
    return Promise.resolve('');
  }
  if (name === '규칙 추가') {
    if (list.length >= RULES_MAX) return Promise.resolve(`규칙은 ${RULES_MAX}개까지 만들 수 있어요`);
    let n = list.length + 1;
    while (list.some(rule => rule.id === `rule${n}`)) n++;
    choosingWear = false;
    expanded = `rule${n}`;
    return save([...list, { id: `rule${n}`, when: '', add: '', drop: '' }]).then(() => '규칙을 추가했어요 · 찾을 태그를 적어 주세요');
  }
  if (name === '기본 규칙 넣기') {
    const missing = missingDefaultRules(list);
    if (!missing.length) return Promise.resolve('기본 규칙이 이미 있어요');
    if (missing.length + list.length > RULES_MAX) return Promise.resolve(`규칙은 ${RULES_MAX}개까지 만들 수 있어요`);
    return save([...list, ...missing]).then(() => '기본 규칙을 넣었어요');
  }
  const off = /^조건 태그 켜기 · (.+)$/.exec(name), gone = /^조건 태그 지우기 · (.+)$/.exec(name);
  if (off) {
    const rule = list.find(row => row.id === off[1]);
    if (!rule) return Promise.resolve('');
    if (rule.off) delete rule.off; else rule.off = true;
    return save(list).then(() => (rule.off ? '규칙을 껐어요' : '규칙을 켰어요'));
  }
  if (gone) return save(list.filter(row => row.id !== gone[1])).then(() => {
    if (expanded === gone[1]) { expanded = ''; choosingWear = false; }
    return '규칙을 지웠어요';
  });
  return null;
}
