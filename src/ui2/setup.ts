import { quickComics, quickDraws, quickKeyNeeds, quickPicks, type QuickAnswers, type QuickFeature, type QuickKey } from '../domain/quick-setup';
import { applyQuickSetup, checkQuickKey, quickActions, quickAnswersNow, quickFailure, quickHelperDefaults, quickQualityTokens } from '../settings-ux/quick-setup';
import { keyCardState, missingKeys, QUICK_PRESETS, reviewGroups, type QuickCheck, type QuickView } from '../settings-ux/quick-setup-view';
import { rosterStoreMode, type RosterStoreMode } from '../services/roster-store';
import type { ShellRow } from './binds';
import { addStore } from './store';
import { inlayReady, notePlace, picturePlace, setPicturePlace, spritePlace, type FilePlace } from './store-place';
import type { NoteStoreMode } from '../services/note-store';

/**
 * 빠른 설정 as a place of the window. The answers start from the settings as they are (the same reading, plan and
 * save as the 1.x sheet: settings-ux/quick-setup.ts, domain/quick-setup.ts) and live only here, as the `qs:` store
 * the shell's rows are bound to, until 적용 writes them all. Which questions show follows what is switched on.
 * 캐릭터 목록 › 저장하는 곳 is not one of the 1.x answers: it is the roster store's own mode (services/roster-store.ts),
 * read with the rest and, when changed, moved after the other answers are written. 채팅 그림 and 표정 · 배경 (store-place.ts)
 * are kept the same way: the first is a switch written at 적용, the second is asked and moved after the roster's.
 */
type Loaded = Awaited<ReturnType<typeof quickAnswersNow>>;
type Row = ShellRow & { n?: string; note?: string; under?: string; tone?: string; act?: [string, string] };

const FEATURES: readonly QuickFeature[] = ['image', 'comic', 'tts', 'bgm', 'sfx', 'viewer'];
const KEYS: readonly QuickKey[] = ['naiKey', 'routerKey', 'fishKey'];
const KEY_ROWS: Record<QuickKey, [row: string, name: string, paste: string]> = {
  naiKey: ['qsNaiKey', 'NovelAI', 'pst-… 붙여 넣기'],
  routerKey: ['qsRouterKey', 'OpenRouter', 'sk-or-… 붙여 넣기'],
  fishKey: ['qsFishKey', 'Fish Audio', '32자리 키 붙여 넣기'],
};
const CHOICES: Partial<Record<keyof QuickAnswers, readonly string[]>> = {
  tagMode: ['stream', 'places', 'keyword', 'tagger'], sfxMatcher: ['auto', 'embedding-only', 'tag'], helper: ['aux', 'main', 'custom'], picker: ['jev', 'embedding', 'off'], voicePick: ['default', 'model'], naiVer: ['preset', 'v5', 'v4', 'auto'], quality: ['off', 'quality', 'section'],
};
const FLAGS: readonly (keyof QuickAnswers)[] = ['lite', 'speech', 'pov', 'ttsAuto', 'narration'];
const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
const idle = (): QuickCheck => ({ state: 'idle', text: '' });

let now: Loaded | null = null, opened: QuickAnswers | null = null, busy = false, ticket = 0;
let roster: RosterStoreMode | null = null, rosterOpened: RosterStoreMode | null = null;
let picture: FilePlace = 'asset', pictureOpened: FilePlace = 'asset', sprite: FilePlace = 'asset', spriteOpened: FilePlace = 'asset';
let note: NoteStoreMode = 'lorebook', noteOpened: NoteStoreMode = 'lorebook';
let tell: () => void = () => { /* nobody is looking yet */ };
const checks: Record<QuickKey, QuickCheck> = { naiKey: idle(), routerKey: idle(), fishKey: idle() };

export const setupReady = (): boolean => !!now;
/** Reads the settings as they are into answers: every visit to the place starts from what is saved. */
export async function loadSetup(changed: () => void): Promise<void> {
  tell = changed;
  const mine = ++ticket, actions = quickActions();
  now = null; opened = null;
  if (!actions) return;
  const [loaded, place] = await Promise.all([quickAnswersNow(actions), rosterStoreMode().catch(() => null)]);
  if (mine !== ticket) return;
  roster = rosterOpened = place;
  // The roster's mode read the folder data these two are kept in.
  picture = pictureOpened = picturePlace(); sprite = spriteOpened = spritePlace(); note = noteOpened = notePlace();
  now = loaded; opened = { ...loaded.answers, features: [...loaded.answers.features] };
  for (const key of KEYS) checks[key] = idle();
  changed();
}

const view = (): QuickView | null => (now && opened ? {
  step: 'review', answers: now.answers, initial: opened, saved: now.saved, checks, shown: { naiKey: false, routerKey: false, fishKey: false },
  qualityTokens: quickQualityTokens(), helperDefault: quickHelperDefaults().model,
} : null);

addStore('qs', {
  get: () => {
    const a = now?.answers;
    if (!a) return undefined;
    return { ...Object.fromEntries(FEATURES.map(feature => [feature, a.features.includes(feature)])), ...a, features: undefined, roster: roster ?? '', pictureStore: picture, spriteStore: sprite, noteStore: note };
  },
  // Nothing is saved here: the answer is kept until 적용.
  set: async patch => {
    const a = now?.answers;
    if (!a) return;
    const loose = a as unknown as Record<string, unknown>;
    for (const [key, value] of Object.entries(patch)) {
      if ((FEATURES as readonly string[]).includes(key)) {
        const feature = key as QuickFeature;
        a.features = value ? [...new Set([...a.features, feature])] : a.features.filter(one => one !== feature);
      } else if ((KEYS as readonly string[]).includes(key)) {
        // A pasted key often carries a space or a line break: none belongs in one. A changed key was not checked yet.
        const clean = String(value ?? '').replace(/\s+/g, '');
        if (clean !== loose[key]) checks[key as QuickKey] = idle();
        loose[key] = clean;
      } else if (key === 'images') { const count = Number(value); if ([1, 2, 3, 4].includes(count)) a.images = count as QuickAnswers['images']; }
      else if (key === 'povShare') { const share = Number(value); if ([25, 50, 75, 100].includes(share)) a.povShare = share as QuickAnswers['povShare']; }
      else if (key === 'roster' && rosterOpened) roster = value === 'plugin' ? 'plugin' : 'lorebook';
      else if (key === 'noteStore') note = value === 'plugin' ? 'plugin' : 'lorebook';
      // 인레이 저장소 only where this Risu has one: refused and said, the answer stays.
      else if (key === 'pictureStore') { if (value !== 'inlay') picture = 'asset'; else if (inlayReady(true)) picture = 'inlay'; }
      else if (key === 'spriteStore') { if (value !== 'inlay') sprite = 'asset'; else if (inlayReady(true)) sprite = 'inlay'; }
      else if (key === 'comicShare') { const share = Number(value); if ([25, 50, 75, 100].includes(share)) a.comicShare = share as QuickAnswers['comicShare']; }
      else if ((FLAGS as readonly string[]).includes(key)) loose[key] = !!value;
      else if (key === 'keywords') a.keywords=String(value ?? '');
      else if (key === 'helperModel') a.helperModel = String(value ?? '').trim();
      else if (CHOICES[key as keyof QuickAnswers]?.includes(String(value))) loose[key] = String(value);
    }
    // 만화 and 내 시점 are under 삽화: with it off both are off, and neither is turned on without it.
    if (!a.features.includes('image')) { a.features = a.features.filter(one => one !== 'comic'); a.pov = false; }
  },
});

/** Which rows of the place show: what is switched on, and the keys that calls for. */
export function setupFlags(): Record<string, string> {
  const a = now?.answers;
  if (!a) return {};
  const flag = (on: boolean): string => (on ? '1' : '0'), needs = quickKeyNeeds(a), need = (key: QuickKey): boolean => needs.some(row => row.key === key && row.needed);
  return {
    qsDraw: flag(quickDraws(a)), qsStandard: flag(quickDraws(a) && !a.lite), qsBoth: flag(quickComics(a)), qsPicks: flag(quickPicks(a)),
    qsNeedNai: flag(need('naiKey')), qsNeedRouter: flag(need('routerKey')), qsNeedFish: flag(need('fishKey')), qsNeedAny: flag(needs.some(row => row.needed)),
    qsPovOn: flag(quickDraws(a) && a.pov),
  };
}

/** What the rows say now: each key's state and what its check found, and the numbers only the plugin knows. */
export function setupRows(R: Record<string, ShellRow>): void {
  const v = view();
  if (!v) return;
  const needs = quickKeyNeeds(v.answers);
  for (const key of KEYS) {
    const [id, , paste] = KEY_ROWS[key], row = R[id] as Row | undefined;
    if (!row) continue;
    const state = keyCardState(key, v), why = needs.find(one => one.key === key)?.why || '';
    row.note = `${state.chip}${why ? ` · ${why}` : ''}`;
    row.under = state.status;
    row.tone = state.check === 'ok' ? 'ok' : state.check === 'bad' ? 'bad' : state.check === 'odd' ? 'warn' : '';
    row.ph = v.saved[key] ? '저장돼 있어요 · 바꿀 때만 넣기' : paste;
    if (row.act) row.act = [state.busy ? '확인 중…' : '확인', row.act[1]];
  }
  const model = R.qsHelperModel as Row | undefined, quality = R.qsQuality as Row | undefined;
  if (model) model.ph = `${v.helperDefault} · 비우면 이 모델`;
  // The count is of the note picked: 선택 안 함 adds nothing of ours.
  const picked = v.answers.quality === 'section' || v.answers.quality === 'quality' ? v.qualityTokens[v.answers.quality] : 0;
  if (quality) quality.note = picked ? `태그를 만들 때마다 약 ${picked.toLocaleString('ko-KR')} 토큰을 더 써요` : '토큰을 더 쓰지 않아요';
}

/** 한 번에 고르기: the switches are set as that button names them; the other answers stay. */
export function setupPreset(title: string): boolean {
  const preset = QUICK_PRESETS.find(row => row[1] === title);
  if (!preset || !now) return false;
  now.answers.features = [...preset[2]];
  return true;
}

/** Which key a 확인 button is for. */
export function setupKeyOf(act: string): QuickKey | undefined {
  return KEYS.find(key => act === `${KEY_ROWS[key][1]} 키 확인`);
}
/** Asks the service itself whether the key works: the one typed here, or the saved one when the field is empty. */
export function checkSetupKey(key: QuickKey): void {
  if (!now || checks[key].state === 'busy') return;
  const state = now, typed = state.answers[key].trim(), value = typed || state.savedKeys[key];
  if (!value) { checks[key] = { state: 'bad', text: state.saved[key] ? '저장된 키는 여기서 볼 수 없어요. 새 키를 붙여 넣으면 확인할 수 있어요.' : '키를 먼저 붙여 넣어 주세요.' }; tell(); return; }
  checks[key] = { state: 'busy', text: '확인하는 중…' }; tell();
  const still = (): boolean => now === state && state.answers[key].trim() === typed;
  void checkQuickKey(key, value).then(
    text => { if (still()) checks[key] = { state: 'ok', text: `${typed ? '' : '저장된 키 · '}${text}` }; },
    error => { if (still()) checks[key] = { state: 'bad', text: quickFailure(error) }; },
  ).finally(() => { if (now === state && checks[key].state === 'busy') checks[key] = idle(); tell(); });
}

/** The 1.x review's line names and the row of this place each one is, so a change is said in this place's own words. */
const LINE_ROWS: Record<string, string> = {
  삽화: 'qsImage', 만화: 'qsComic', '내 시점 (POV)': 'qsPov', '그림 모드': 'qsLite', '그림 태그': 'qsTagMode', '한 답장에': 'qsImages', 'NAI 버전': 'qsNaiVer', 말풍선: 'qsSpeech', '퀄리티 향상': 'qsQuality', 'TTS 음성': 'qsTts', '목소리 고르기': 'qsVoicePick', BGM: 'qsBgm', 효과음: 'qsSfx',
  '효과음 고르기': 'qsSfxMatcher', '옴니 뷰어': 'qsViewer', '자동 고르기': 'qsPicker', '내 시점 비율': 'qsPovShare',
};
const LINE_NAMES: Record<string, string> = { '만화 비율': '그림 중 만화는', 'TTS 읽기': '목소리로 읽기' };
function changes(v: QuickView, R: Record<string, ShellRow> = {}): Array<{ label: string; value: string }> {
  const answers = v.answers as unknown as Record<string, unknown>;
  return reviewGroups(v.answers, v.initial, v.helperDefault).flatMap(group => group.lines.filter(line => line.changed)).map(line => {
    const row = R[LINE_ROWS[line.label] || ''] as Row | undefined;
    if (!row) return { label: LINE_NAMES[line.label] || line.label, value: line.value };
    // A choice is said as its button says it; a switch as 켬 / 끔 (the line's own words).
    const answer = typeof row.key === 'string' ? String(answers[row.key.slice(3)]) : '', picked = row.o?.find(([value]) => value === answer)?.[1];
    return { label: row.n || line.label, value: picked || line.value };
  }).concat(roster !== rosterOpened ? [{ label: '캐릭터 정보 · 목소리 배정 저장하는 곳', value: roster === 'plugin' ? '플러그인 저장소' : '봇 로어북' }] : [])
    .concat(picture !== pictureOpened ? [{ label: '채팅 그림 저장하는 곳', value: picture === 'inlay' ? '인레이 저장소' : '봇 에셋' }] : [])
    .concat(sprite !== spriteOpened ? [{ label: '표정 · 배경 그림 저장하는 곳', value: sprite === 'inlay' ? '인레이 저장소' : '봇 에셋' }] : [])
    .concat(note !== noteOpened ? [{ label: '이 채팅 노트 · 캐릭터 노트 저장하는 곳', value: note === 'plugin' ? '플러그인 저장소' : '로어북' }] : []);
}

/** The end of the page: what would change, the keys still missing, and the bar with 적용. */
export function setupTail(R: Record<string, ShellRow>): string {
  const v = view();
  if (!v) return '';
  const lines = changes(v, R), missing = missingKeys(v);
  const list = lines.length ? `<section><h2>바뀌는 것 · ${lines.length}</h2><div class="card">${lines.map(line => `<div class="row"><div class="name"><span>${esc(line.label)}</span></div><div class="ctl"><span>${esc(line.value)}</span></div></div>`).join('')}</div></section>` : '';
  const warn = missing.length ? `<p class="under warn lone">${esc(missing.join(', '))} 키가 아직 없어요. 적용은 되지만, 키를 넣기 전에는 그 기능이 돌지 않아요.</p>` : '';
  const say = busy ? '적용하는 중…' : lines.length ? `바뀌는 항목 ${lines.length}개` : '지금 설정과 같아요';
  return `${list}${warn}<div class="libbar"><b>${say}</b>${lines.length && !busy ? '<button class="btn sm" data-act="처음대로">처음대로</button>' : ''}<button class="btn sm pri" data-act="적용">적용</button></div>`;
}

/** 처음대로: the answers go back to what the place opened with. */
export function resetSetup(): void {
  if (!now || !opened) return;
  now.answers = { ...opened, features: [...opened.features] };
  roster = rosterOpened; picture = pictureOpened; sprite = spriteOpened; note = noteOpened;
  for (const key of KEYS) checks[key] = idle();
}

/**
 * 적용: writes the plan, then reads the settings again. Says how many lines changed (null when nothing could be done),
 * and the roster place asked for when it differs: that move is not made here but asked and shown (roster-move.ts).
 * The same for 표정 · 배경 (`sprites`) and 노트 (`notes`); 채팅 그림 has nothing to move and is written here.
 */
export async function applySetup(): Promise<{ count: number; move: RosterStoreMode | null; sprites: FilePlace | null; notes: NoteStoreMode | null } | null> {
  const actions = quickActions(), v = view();
  if (!actions || !now || !opened || !v || busy) return null;
  const count = changes(v).length, move = roster !== rosterOpened ? roster : null, sprites = sprite !== spriteOpened ? sprite : null;
  const pictures = picture !== pictureOpened ? picture : null, notes = note !== noteOpened ? note : null;
  busy = true; tell();
  try {
    await applyQuickSetup(actions, now.answers, opened);
    if (pictures) await setPicturePlace(pictures);
  } finally { busy = false; }
  await loadSetup(tell);
  return { count, move, sprites, notes };
}
