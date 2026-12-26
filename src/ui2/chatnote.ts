import { actions, addStore, read } from './store';
import { presetPath } from './notes';

/**
 * 이 채팅 노트: what is added to drawings for the chat that is open (이 채팅) and for its bot in every chat (이 캐릭터),
 * and which style each of them draws with. Three things of 1.x's ✒️ 작가 노트 window, as rows of one sheet:
 * the session note (`/v1/session-author-note`: before, after, the place now), the bot's note
 * (`/v1/character-author-note`) and the style either is bound to (`/v1/preset-bindings`).
 * Rows read and write `nte:<tab>.<field>`; each field is saved as it is changed.
 */
type Ask = (path: string, body?: unknown, timeout?: number) => Promise<unknown>;
interface Reply { original_works?: string[]; ok?: boolean; error?: { message?: string }; prefix?: string; suffix?: string; location?: string; preset_id?: string; main_note?: string; main_note2?: string; lite_main_note?: string; lite_main_note2?: string; character?: string; session?: string; presets?: Array<{ id?: string; name?: string }> }

let target = { session_id: '', character_id: '' };
// preset: the style it draws with; preset_id: the note preset last put in; main_note: its own main tagger note preset.
const chat = { original_works: [] as string[], prefix: '', suffix: '', location: '', preset: '', preset_id: '', main_note: '', main_note2: '' }, bot = { original_works: [] as string[], prefix: '', suffix: '', preset: '', preset_id: '', main_note: '', main_note2: '' };
let styles: [string, string][] = [];
let changed: () => void = () => {};
let asked = 0;
let worksLoaded = {chat:false,bot:false};
export function workTarget(side:'chat'|'bot'):string {
  return worksLoaded[side] ? (side==='chat'?target.session_id:target.character_id) : '';
}
let lite = false;
// The body is shared. Only the two preset IDs follow the mode that opened the sheet.
const picks = (row: Reply) => ({
  original_works: row.original_works ?? [],
  main_note: (lite ? row.lite_main_note : row.main_note) ?? '',
  main_note2: (lite ? row.lite_main_note2 : row.main_note2) ?? '',
});
function notePatch({main_note, main_note2, ...rest}: Partial<typeof chat>) {
  return lite ? {...rest, lite_main_note:main_note, lite_main_note2:main_note2} : {...rest, main_note, main_note2};
}

export function onChatNote(redraw: () => void): void { changed = redraw; }
/** Whether a chat is open (이 채팅) and whether its bot is known (이 캐릭터): a tab with neither cannot be written. */
export const noteReady = (): { chat: boolean; bot: boolean } => ({ chat: !!target.session_id, bot: !!target.character_id });
/** The bot the open note is for ('' with none): 소리 saves its choices under it. */
export const noteBotId = (): string => target.character_id;
const ask = (): Ask => { const request = actions()?.request as Ask | undefined; if (!request) throw new Error('창이 아직 준비되지 않았어요'); return request; };
const sure = (reply: unknown): Reply => { const row = (reply || {}) as Reply; if (row.ok === false) throw new Error(row.error?.message || '저장하지 못했어요'); return row; };

/** Read when the sheet opens: the chat that is open now, its note, its bot's note, and the styles there are. */
export async function loadChatNote(): Promise<void> {
  lite = read('card.lite_mode') === true;
  worksLoaded={chat:false,bot:false};
  const mine = ++asked, t = encodeURIComponent;
  target = { session_id: '', character_id: '', ...actions()?.characterTarget?.() };
  const get = (path: string): Promise<Reply> => ask()(path).then(reply => (reply || {}) as Reply, () => ({} as Reply));
  const [session, character, bound] = await Promise.all([
    target.session_id ? get(`/v1/session-author-note?session_id=${t(target.session_id)}`) : Promise.resolve({} as Reply),
    target.character_id ? get(`/v1/character-author-note?character_id=${t(target.character_id)}`) : Promise.resolve({} as Reply),
    get(`/v1/preset-bindings?character_id=${t(target.character_id)}&session_id=${t(target.session_id)}`),
  ]);
  if (mine !== asked) return;
  worksLoaded={chat:session.ok===true,bot:character.ok===true};
  Object.assign(chat, { prefix: session.prefix || '', suffix: session.suffix || '', location: session.location || '', preset: bound.session || '', preset_id: session.preset_id || '', ...picks(session) });
  Object.assign(bot, { prefix: character.prefix || '', suffix: character.suffix || '', preset: bound.character || '', preset_id: character.preset_id || '', ...picks(character) });
  styles = (bound.presets || []).map((row): [string, string] => [String(row.id || ''), String(row.name || row.id || '')]).filter(([id]) => id);
  changed();
}

/**
 * The choices of 스타일: this chat follows its bot unless it says otherwise; a bot follows 스타일's own choice. They are
 * square tiles; the two that follow something have no 참고컷, so their square says whom they follow (the third item).
 */
export function noteStyles(tab: 'chat' | 'bot'): [string, string, string?][] {
  const all: [string, string, string] = ['', '전체 설정대로', '전체'];
  return tab === 'chat' ? [['', '이 캐릭터대로', '캐릭터'], ['omni', ...all.slice(1) as [string, string]], ...styles] : [all, ...styles];
}

/**
 * What a save of one tab changes. It comes whole, one field changed (writeMany sends the siblings as they are), so 노트
 * 프리셋 is always there: taken as a pick every time, it ate 스타일 and the typed note before either was saved.
 */
const differs = <T extends object>(sent: Partial<T>, now: T): Partial<T> =>
  Object.fromEntries(Object.entries(sent).filter(([key, value]) => value !== (now as Record<string, unknown>)[key])) as Partial<T>;

addStore('nte', {
  get: () => ({ chat: { ...chat }, bot: { ...bot } }),
  set: async patch => {
    const next = patch as { chat?: Partial<typeof chat>; bot?: Partial<typeof bot> };
    if (next.chat) {
      if (!target.session_id) throw new Error('봇과의 채팅을 연 뒤에 쓸 수 있어요');
      const { preset, preset_id: pickedNote, ...note } = differs(next.chat, chat);
      if (pickedNote !== undefined) { await useNotePreset('chat', pickedNote); changed(); return; }
      // Only what changed goes: a field left out of the note keeps what is stored.
      if (Object.keys(note).length) { const saved = sure(await ask()('/v1/session-author-note', { session_id: target.session_id, ...notePatch(note) })); Object.assign(chat, { prefix: saved.prefix ?? chat.prefix, suffix: saved.suffix ?? chat.suffix, location: saved.location ?? chat.location, ...picks(saved) }); }
      if (preset !== undefined) { sure(await ask()('/v1/preset-bindings', { character_id: target.character_id, session_id: target.session_id, session: preset })); chat.preset = preset; }
    }
    if (next.bot) {
      if (!target.character_id) throw new Error('봇을 연 뒤에 쓸 수 있어요');
      const { preset, preset_id: pickedNote, ...note } = differs(next.bot, bot);
      if (pickedNote !== undefined) { await useNotePreset('bot', pickedNote); changed(); return; }
      // The bot's note is written whole: both halves go, the one not changed as it stands (its main note pick too).
      if (Object.keys(note).length) {
        const saved = sure(await ask()('/v1/character-author-note', { character_id: target.character_id, prefix: note.prefix ?? bot.prefix, suffix: note.suffix ?? bot.suffix, preset_id: bot.preset_id, ...notePatch(note) }));
        Object.assign(bot, { prefix: saved.prefix ?? bot.prefix, suffix: saved.suffix ?? bot.suffix, ...picks(saved) });
      }
      if (preset !== undefined) { sure(await ask()('/v1/preset-bindings', { character_id: target.character_id, session_id: target.session_id, character: preset })); bot.preset = preset; }
    }
    changed();
  },
});

/**
 * 노트 프리셋, under 이 채팅 and under 이 캐릭터, as two choices that come up as lists:
 * - 메인 태거 노트 프리셋: the main tagger note this chat (or the bot, in every chat) draws by instead of the one 프롬프트
 *   has: one of its presets (the reader's own, the examples, 직접 입력). The note below is added after it.
 * - 노트 프리셋: a saved note (1.x's session note presets) put into this one; the note as it stands is saved as one
 *   under a name typed in `ui-note-preset`.
 */
interface NotePreset { id: string; name: string; prefix: string; suffix: string }
interface MainPreset { id: string; name: string; text: string; builtin?: boolean }
let presets: NotePreset[] = [];
let mains: MainPreset[] = [], mainCustom = '', mainSelected = '', mainSelected2 = '', mainCustom2 = '';
export const NOTE_PRESET_FIELD = 'ui-note-preset';
export async function loadNotePresets(): Promise<void> {
  const mode = lite;
  const [pairs, main] = await Promise.all([
    ask()('/v1/session-author-note-presets').catch(() => null) as Promise<{ items?: NotePreset[] } | null>,
    ask()(presetPath(mode)).catch(() => null) as Promise<{ second?: { custom: string; selected: string }; items?: MainPreset[]; custom?: string; selected?: string } | null>,
  ]);
  if (mode !== lite) return;
  presets = (pairs?.items || []).filter(row => row && row.id);
  mains = (main?.items || []).filter(row => row && row.id && String(row.text || '').trim());
  mainCustom2 = main?.second?.custom || ''; mainSelected2 = main?.second?.selected || 'custom';
  mainCustom = String(main?.custom || ''); mainSelected = String(main?.selected || '');
  changed();
}
const escape = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
const gist = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, 70);
const mainName = (id: string): string => (id === 'custom' ? '직접 입력' : mains.find(row => row.id === id)?.name || '');
/** 메인 태거 노트 프리셋's choices: as 프롬프트 has it (and which that is), 직접 입력, the reader's own, then the examples. */
export function noteMainOptions(tab: 'chat' | 'bot', second = false): [string, string, string][] {
  const botPick = second ? bot.main_note2 : bot.main_note;
  const selected = second ? mainSelected2 : mainSelected, custom = second ? mainCustom2 : mainCustom;
  const follow = tab === 'chat' ? (botPick ? `이 캐릭터대로 · ${mainName(botPick) || '없는 프리셋'}` : `설정대로 · ${mainName(selected) || '메인 태거 노트'}`) : `설정대로 · ${mainName(selected) || '메인 태거 노트'}`;
  const own = mains.filter(row => !row.builtin), shipped = mains.filter(row => row.builtin);
  return [
    ['', follow, tab === 'chat' && botPick ? '이 캐릭터 탭에서 고른 것을 따라요' : '프롬프트 › 메인 태거 노트에서 고른 것'],
    ...(custom.trim() ? [['custom', '직접 입력', gist(custom)] as [string, string, string]] : []),
    ...own.map((row): [string, string, string] => [row.id, `내 프리셋 · ${row.name}`, gist(row.text)]),
    ...shipped.map((row): [string, string, string] => [row.id, `예제 · ${row.name}`, gist(row.text)]),
  ];
}
/** 노트 프리셋's choices: the saved notes (a picked one that is gone shows as such). */
export function notePickOptions(tab: 'chat' | 'bot'): [string, string, string][] {
  const now = (tab === 'chat' ? chat : bot).preset_id;
  const gone: [string, string, string][] = now && !presets.some(row => row.id === now) ? [[now, '지운 프리셋', '']] : [];
  return [['', presets.length ? '고르지 않음' : '저장한 프리셋이 없어요', ''], ...gone, ...presets.map((row): [string, string, string] => [row.id, row.name, gist([row.prefix, row.suffix].filter(Boolean).join(' / '))])];
}
/** Whether that tab's note still has an 앞에 붙일 말 (the row shows only then). */
export const noteHasBefore = (tab: 'chat' | 'bot'): boolean => !!(tab === 'chat' ? chat : bot).prefix.trim();
export function notePresetsBody(typed: unknown, tab: 'chat' | 'bot' = 'chat'): string {
  return `<section><h2>노트 프리셋 저장</h2><div class="card">`
    + `<div class="row col"><div class="name"><span>현재 노트를 프리셋으로 저장</span><span class="say">지금 ${tab === 'chat' ? '이 채팅' : '이 캐릭터'} 작가의 노트를 이름을 붙여 남겨요. 위 「노트 프리셋」에서 골라 다른 채팅에도 넣을 수 있어요.</span></div><div class="ctl"><div class="pickrow"><input class="field" data-in="${NOTE_PRESET_FIELD}" placeholder="프리셋 이름" value="${escape(typed)}"><button class="btn sm" data-act="노트 프리셋 저장 · ${tab}">저장</button></div></div></div></div></section>`;
}
/** A saved note put into the chat's note or the bot's, remembered as the one picked ('' forgets the pick only). */
async function useNotePreset(tab: 'chat' | 'bot', id: string): Promise<void> {
  const row = presets.find(one => one.id === id);
  if (tab === 'chat') {
    if (!target.session_id) throw new Error('봇과의 채팅을 연 뒤에 쓸 수 있어요');
    const saved = sure(await ask()('/v1/session-author-note', { session_id: target.session_id, preset_id: id, ...(row ? { prefix: row.prefix, suffix: row.suffix } : {}) }));
    Object.assign(chat, { prefix: saved.prefix ?? chat.prefix, suffix: saved.suffix ?? chat.suffix, preset_id: id });
  } else {
    if (!target.character_id) throw new Error('봇을 연 뒤에 쓸 수 있어요');
    const saved = sure(await ask()('/v1/character-author-note', { character_id: target.character_id, prefix: row ? row.prefix : bot.prefix, suffix: row ? row.suffix : bot.suffix, preset_id: id }));
    Object.assign(bot, { prefix: saved.prefix ?? bot.prefix, suffix: saved.suffix ?? bot.suffix, preset_id: id });
  }
}
/** 현재 노트를 프리셋으로 저장. Null when the button was not this one. */
export async function notePresetAct(name: string, typed: unknown): Promise<string | null> {
  const saving = /^노트 프리셋 저장(?: · (chat|bot))?$/.exec(name);
  if (!saving) return null;
  const from = saving[1] === 'bot' ? bot : chat;
  const title = String(typed || '').trim().slice(0, 80);
  if (!title) throw new Error('프리셋 이름을 적어 주세요');
  if (!from.prefix.trim() && !from.suffix.trim()) throw new Error('노트가 비어 있어요');
  const same = presets.find(one => one.name === title);
  const row: NotePreset = { id: same?.id || `note-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: title, prefix: from.prefix, suffix: from.suffix };
  const reply = sure(await ask()('/v1/session-author-note-presets', { items: [...presets.filter(one => one.id !== row.id), row] })) as Reply & { items?: NotePreset[] };
  presets = (reply.items || [...presets.filter(one => one.id !== row.id), row]).filter(one => one && one.id);
  from.preset_id = row.id;
  changed();
  return `「${title}」 프리셋으로 저장했어요`;
}
