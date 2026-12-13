import { normalizeTagRules, TAG_RULES_DEFAULT, type TagRule } from '../domain/tagging/tag-rules';
import { read, write } from './store';

/**
 * 그림 › 항상 붙일 태그 › 고급 › 조건 태그: the rules of card.tag_rules (domain/tagging/tag-rules.ts), a card each.
 * Three boxes a rule: the tags to look for, what goes in with them, what comes out without them. A box is saved when
 * it is left (the sheet is not drawn again for it: the next box keeps its cursor); a switch, a new rule and a rule
 * taken out are saved at once.
 */
const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
const rules = (): TagRule[] => normalizeTagRules(read('card.tag_rules'));
const save = (next: TagRule[]): Promise<boolean> => write('card.tag_rules', normalizeTagRules(next));
const FIELDS = ['when', 'add', 'drop'] as const;
type Field = typeof FIELDS[number];

/** The row's end: how many rules are in use. */
export function tagRulesState(): string | [string, string] {
  const on = rules().filter(rule => !rule.off && rule.when).length;
  return on ? `${on}개 씀` : ['off', '안 씀'];
}

const box = (rule: TagRule, field: Field, name: string, hint: string, ph: string): string =>
  `<div class="row col"><div class="name"><span>${name}</span></div><div class="ctl"><textarea class="field" rows="2" placeholder="${esc(ph)}" data-in="tagRule:${esc(rule.id)}:${field}" spellcheck="false" autocapitalize="off">${esc(rule[field])}</textarea></div><p class="under">${hint}</p></div>`;

export function tagRulesBody(): string {
  const list = rules();
  const lead = '<p class="hint">그림을 보내기 직전에, 메인 프롬프트와 캐릭터 프롬프트를 통틀어 태그를 찾아요. 찾는 태그가 하나라도 있으면 「같이 넣을 태그」를 메인 프롬프트 끝에 붙이고, 하나도 없으면 「없으면 뺄 태그」를 빼요.</p>'
    + '<p class="hint"><b>penis</b>는 딱 그 태그만, <b>*penis</b>는 그 낱말이 든 태그 전부(huge penis, veiny penis …)를 뜻해요. 쉼표로 여러 개를 적어요.</p>';
  if (!list.length) return `${lead}<p class="hint">규칙이 없어요. 아래 「규칙 추가」로 만들어요.</p>`;
  return lead + list.map((rule, at) => `<section><h2>규칙 ${at + 1}${rule.off ? ' · 꺼짐' : ''}</h2><div class="card">`
    + box(rule, 'when', '이 태그가 있으면', '찾을 태그', '*penis, *nipples')
    + box(rule, 'add', '같이 넣을 태그', '위 태그가 있을 때 붙여요', 'nsfw, oiled skin')
    + box(rule, 'drop', '없으면 뺄 태그', '위 태그가 하나도 없을 때 빼요 · 비워 두면 아무것도 안 빼요', 'nsfw')
    + `<div class="row"><div class="name"><span>이 규칙 쓰기</span></div><div class="ctl"><button class="btn sm bad" data-act="조건 태그 지우기 · ${esc(rule.id)}">지우기</button><button class="sw" role="switch" aria-checked="${!rule.off}" aria-label="규칙 ${at + 1} 쓰기" data-act="조건 태그 켜기 · ${esc(rule.id)}"></button></div></div>`
    + '</div></section>').join('');
}

/** A box of a rule was left: saved, without drawing the sheet again. False when the id is not one of ours. */
export function tagRulesChange(id: string, value: unknown, failed: (text: string) => void): boolean {
  const hit = /^tagRule:([^:]+):(when|add|drop)$/.exec(id);
  if (!hit) return false;
  const list = rules(), rule = list.find(row => row.id === hit[1]);
  if (!rule) return true;
  rule[hit[2] as Field] = String(value ?? '');
  void save(list).catch(error => failed(String((error as Error)?.message || error).slice(0, 140)));
  return true;
}

/** A button of the sheet. The sentence to say (a toast) once saved; null when the button is not one of ours. */
export function tagRulesAct(name: string): Promise<string> | null {
  const list = rules();
  if (name === '규칙 추가') {
    if (list.length >= 20) return Promise.resolve('규칙은 20개까지 만들 수 있어요');
    let n = list.length + 1;
    while (list.some(rule => rule.id === `rule${n}`)) n++;
    return save([...list, { id: `rule${n}`, when: '', add: '', drop: '' }]).then(() => '규칙을 추가했어요 · 찾을 태그를 적어 주세요');
  }
  if (name === '기본 규칙 넣기') {
    const missing = TAG_RULES_DEFAULT.filter(rule => !list.some(row => row.id === rule.id));
    if (!missing.length) return Promise.resolve('기본 규칙이 이미 있어요');
    return save([...missing.map(rule => ({ ...rule })), ...list]).then(() => '기본 규칙을 넣었어요');
  }
  const off = /^조건 태그 켜기 · (.+)$/.exec(name), gone = /^조건 태그 지우기 · (.+)$/.exec(name);
  if (off) {
    const rule = list.find(row => row.id === off[1]);
    if (!rule) return Promise.resolve('');
    if (rule.off) delete rule.off; else rule.off = true;
    return save(list).then(() => (rule.off ? '규칙을 껐어요' : '규칙을 켰어요'));
  }
  if (gone) return save(list.filter(row => row.id !== gone[1])).then(() => '규칙을 지웠어요');
  return null;
}
