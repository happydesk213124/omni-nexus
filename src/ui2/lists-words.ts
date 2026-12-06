import type { SfxTerm } from '../core/sound-types';
import { uuid } from '../core/util/text';
import { soundTags } from '../domain/sound/tags';
import { omniSound } from '../services/sound-runtime';
import { giveWords } from '../sound-ui/glossary';
import { saveSoundData, soundData, soundReady, updateSoundSettings } from '../storage/sound-store';
import { sfxMarksProblem } from '../domain/sound/audio';
import type { Item, ListTools, Provider, Query } from './lists';
import { addStore } from './store';

/**
 * 낱말 → 효과음: the glossary as a shell list. A tile is one bundle of words and the effect they play; 아직 없는 것
 * shows the words seen in replies that no bundle knows yet. One word means one effect (giveWords), as in 1.x.
 * A bundle is edited as `trm:<field>`; a new one is a draft until 넣기, since a bundle with no words is dropped on read.
 */
const UNKNOWN = 'unknown:';
let editing = '';
interface Draft { enabled: boolean; words: string; sfx: string }
let draft: Draft | null = null;

const rows = (): SfxTerm[] => (soundReady() ? soundData().glossary : []);
const byId = (id: string): SfxTerm | undefined => rows().find(row => row.id === id);
const effect = (key: string) => (soundReady() ? soundData().sfx.find(item => item.key === key) : undefined);
const split = (text: string): string[] => text.split(/[,，、\n]/).map(word => word.trim()).filter(Boolean);

function items(query: Query): Item[] {
  if (!soundReady()) return [];
  const words = query.find.trim().toLowerCase();
  if (query.scope === 1) return soundData().unknownTerms.filter(word => !words || word.toLowerCase().includes(words)).map((word): Item => [word, '눌러서 효과음 정하기', '', UNKNOWN + word]);
  return rows().filter(row => !words || row.terms.some(term => term.toLowerCase().includes(words)) || (effect(row.sfxKey)?.name || '').toLowerCase().includes(words))
    .map((row): Item => [row.terms.slice(0, 3).join(' · ') || '낱말 없음', effect(row.sfxKey) ? `→ ${effect(row.sfxKey)!.name}` : '', row.enabled ? (effect(row.sfxKey) ? '' : '!효과음 없음') : '!꺼짐', row.id]);
}

/** Every effect, as the choices of the bundle's 효과음 row. */
export const effectOptions = (): [string, string][] => [['', '고르지 않음'], ...(soundReady() ? soundData().sfx.map((item): [string, string] => [item.key, item.folder ? `${item.folder} · ${item.name}` : item.name]) : [])];
export const termNew = (): boolean => !!draft;

addStore('trm', {
  get: () => {
    if (draft) return { ...draft };
    const row = byId(editing);
    return row ? { enabled: row.enabled, words: row.terms.join(', '), sfx: row.sfxKey } : undefined;
  },
  set: async patch => {
    if (draft) { Object.assign(draft, patch); return; }
    const row = byId(editing);
    if (!row) return;
    if (typeof patch.enabled === 'boolean') row.enabled = patch.enabled;
    if (typeof patch.sfx === 'string') row.sfxKey = patch.sfx;
    if (typeof patch.words === 'string') {
      // The row's words become exactly what is written: dropped ones leave, new ones come here from any other bundle.
      const next = soundTags(split(patch.words)), keep = new Set(next.map(word => word.toLowerCase()));
      row.terms = row.terms.filter(term => keep.has(term.toLowerCase()));
      giveWords(row, next);
    }
    await saveSoundData();
  },
});

/**
 * 효과음 표시 모양: the marks a sound word is written between (§쾅§). 1.x keeps a list of such rules; the sheet edits
 * the first one, which is the one every save starts with, and leaves any other as it is.
 */
export const effectMarks = (): { open: string; close: string } => { try { const rule = soundData().settings.sfxRules[0]; return { open: rule?.open ?? '§', close: rule?.close ?? '§' }; } catch { return { open: '§', close: '§' }; } };
addStore('mrk', {
  get: () => effectMarks(),
  set: async patch => {
    const now = effectMarks(), open = typeof patch.open === 'string' ? patch.open : now.open, close = typeof patch.close === 'string' ? patch.close : now.close;
    const problem = sfxMarksProblem(open, close);
    if (problem) throw new Error(problem);
    const rules = soundData().settings.sfxRules.map(rule => ({ ...rule }));
    if (rules[0]) Object.assign(rules[0], { open, close }); else rules.push({ id: 'rule_1', name: '규칙', open, close, enabled: true });
    await updateSoundSettings({ sfxRules: rules });
  },
});

export const WORD_LIST: Provider = {
  items,
  // 활성화: a bundle's own 쓰기, from the list. A word not known yet is no bundle and has no switch.
  isOn: id => byId(id)?.enabled,
  setOn: async (ids, on) => { for (const id of ids) { const row = byId(id); if (row) row.enabled = on; } await saveSoundData(); },
  open(id) {
    if (byId(id)) { editing = id; draft = null; return; }
    // A word not known yet starts a bundle with that word in it; 새 묶음 starts an empty one.
    editing = '';
    draft = { enabled: true, words: id.startsWith(UNKNOWN) ? id.slice(UNKNOWN.length) : '', sfx: '' };
  },
  act(name, tools: ListTools) {
    // The bar under the list: 삭제 beside 수정, for the bundle picked (a word not known yet is forgotten).
    const one = / · 삭제$/.test(name) ? name.slice(0, -' · 삭제'.length) : '';
    if (one) {
      const row = byId(one), unknown = one.startsWith(UNKNOWN) ? one.slice(UNKNOWN.length) : '';
      if (!row && !unknown) return false;
      tools.confirm(row ? '이 묶음 지우기' : `「${unknown}」 낱말 잊기`, async () => {
        const data = soundData();
        if (row) data.glossary = data.glossary.filter(item => item !== row);
        else data.unknownTerms = data.unknownTerms.filter(word => word !== unknown);
        await saveSoundData(); tools.toast('지웠어요'); tools.redraw();
      });
      return true;
    }
    const ids = tools.chosen();
    if (name === '고른 것 삭제') {
      if (!ids.length) { tools.toast('고른 것이 없어요'); return true; }
      tools.confirm(`고른 ${ids.length}개 지우기`, async () => {
        const gone = new Set(ids), data = soundData();
        data.glossary = data.glossary.filter(row => !gone.has(row.id));
        // A word not known yet is "deleted" by being forgotten.
        data.unknownTerms = data.unknownTerms.filter(word => !gone.has(UNKNOWN + word));
        await saveSoundData(); tools.clear(); tools.toast('지웠어요'); tools.redraw();
      });
      return true;
    }
    if (name === '아직 없는 것 자동으로') {
      if (!soundData().unknownTerms.length) { tools.toast('정할 낱말이 없어요'); return true; }
      tools.toast('효과음을 고르는 중…');
      void omniSound.learnUnknown().then(result => { tools.close(); tools.toast(`${result.learned}개를 정했어요${result.left ? ` · ${result.left}개는 맞는 효과음이 없어요` : ''}`); tools.redraw(); }, error => tools.toast(String((error as Error)?.message || error).slice(0, 140)));
      return true;
    }
    return false;
  },
  sheetAct(name, tools) {
    const fail = (error: unknown): void => tools.toast(String((error as Error)?.message || error).slice(0, 140));
    if (name === '넣기' && draft) {
      const words = soundTags(split(draft.words));
      if (!words.length) { tools.toast('낱말을 적어 주세요'); return true; }
      const row: SfxTerm = { id: uuid(), terms: [], sfxKey: draft.sfx, enabled: draft.enabled };
      soundData().glossary.unshift(row);
      giveWords(row, words);
      void saveSoundData().then(() => { draft = null; editing = row.id; tools.close(); tools.toast('넣었어요'); tools.redraw(); }, fail);
      return true;
    }
    const sound = effect(draft ? draft.sfx : byId(editing)?.sfxKey || '');
    if (name === '▶ 듣기') { if (!sound) { tools.toast('효과음을 먼저 골라 주세요'); return true; } void omniSound.play(sound).catch(fail); return true; }
    const row = byId(editing);
    if (row && name === '삭제') {
      tools.confirm('이 묶음 지우기', async () => { soundData().glossary = soundData().glossary.filter(item => item !== row); await saveSoundData(); tools.close(); tools.toast('지웠어요'); tools.redraw(); });
      return true;
    }
    return false;
  },
  title: () => (draft ? '새 묶음' : '낱말 묶음'),
  foot: () => (draft ? [['▶ 듣기'], ['넣기', 'pri']] : [['▶ 듣기', 'pri'], ['삭제', 'bad']]),
};
