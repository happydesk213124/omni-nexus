import { actions, addStore } from './store';

/**
 * 이 채팅 노트: what is added to drawings for the chat that is open (이 채팅) and for its bot in every chat (이 캐릭터),
 * and which style each of them draws with. Three things of 1.x's ✒️ 작가 노트 window, as rows of one sheet:
 * the session note (`/v1/session-author-note`: before, after, the place now), the bot's note
 * (`/v1/character-author-note`) and the style either is bound to (`/v1/preset-bindings`).
 * Rows read and write `nte:<tab>.<field>`; each field is saved as it is changed.
 */
type Ask = (path: string, body?: unknown, timeout?: number) => Promise<unknown>;
interface Reply { ok?: boolean; error?: { message?: string }; prefix?: string; suffix?: string; location?: string; character?: string; session?: string; presets?: Array<{ id?: string; name?: string }> }

let target = { session_id: '', character_id: '' };
const chat = { prefix: '', suffix: '', location: '', preset: '' }, bot = { prefix: '', suffix: '', preset: '' };
let styles: [string, string][] = [];
let changed: () => void = () => {};
let asked = 0;

export function onChatNote(redraw: () => void): void { changed = redraw; }
/** Whether a chat is open (이 채팅) and whether its bot is known (이 캐릭터): a tab with neither cannot be written. */
export const noteReady = (): { chat: boolean; bot: boolean } => ({ chat: !!target.session_id, bot: !!target.character_id });
const ask = (): Ask => { const request = actions()?.request as Ask | undefined; if (!request) throw new Error('창이 아직 준비되지 않았어요'); return request; };
const sure = (reply: unknown): Reply => { const row = (reply || {}) as Reply; if (row.ok === false) throw new Error(row.error?.message || '저장하지 못했어요'); return row; };

/** Read when the sheet opens: the chat that is open now, its note, its bot's note, and the styles there are. */
export async function loadChatNote(): Promise<void> {
  const mine = ++asked, t = encodeURIComponent;
  target = { session_id: '', character_id: '', ...actions()?.characterTarget?.() };
  const get = (path: string): Promise<Reply> => ask()(path).then(reply => (reply || {}) as Reply, () => ({} as Reply));
  const [session, character, bound] = await Promise.all([
    target.session_id ? get(`/v1/session-author-note?session_id=${t(target.session_id)}`) : Promise.resolve({} as Reply),
    target.character_id ? get(`/v1/character-author-note?character_id=${t(target.character_id)}`) : Promise.resolve({} as Reply),
    get(`/v1/preset-bindings?character_id=${t(target.character_id)}&session_id=${t(target.session_id)}`),
  ]);
  if (mine !== asked) return;
  Object.assign(chat, { prefix: session.prefix || '', suffix: session.suffix || '', location: session.location || '', preset: bound.session || '' });
  Object.assign(bot, { prefix: character.prefix || '', suffix: character.suffix || '', preset: bound.character || '' });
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

addStore('nte', {
  get: () => ({ chat: { ...chat }, bot: { ...bot } }),
  set: async patch => {
    const next = patch as { chat?: Partial<typeof chat>; bot?: Partial<typeof bot> };
    if (next.chat) {
      if (!target.session_id) throw new Error('봇과의 채팅을 연 뒤에 쓸 수 있어요');
      const { preset, ...note } = next.chat;
      // Only what changed goes: a field left out of the note keeps what is stored.
      if (Object.keys(note).length) { const saved = sure(await ask()('/v1/session-author-note', { session_id: target.session_id, ...note })); Object.assign(chat, { prefix: saved.prefix ?? chat.prefix, suffix: saved.suffix ?? chat.suffix, location: saved.location ?? chat.location }); }
      if (preset !== undefined) { sure(await ask()('/v1/preset-bindings', { character_id: target.character_id, session_id: target.session_id, session: preset })); chat.preset = preset; }
    }
    if (next.bot) {
      if (!target.character_id) throw new Error('봇을 연 뒤에 쓸 수 있어요');
      const { preset, ...note } = next.bot;
      // The bot's note is written whole: both halves go, the one not changed as it stands.
      if (Object.keys(note).length) { const saved = sure(await ask()('/v1/character-author-note', { character_id: target.character_id, prefix: note.prefix ?? bot.prefix, suffix: note.suffix ?? bot.suffix })); Object.assign(bot, { prefix: saved.prefix ?? bot.prefix, suffix: saved.suffix ?? bot.suffix }); }
      if (preset !== undefined) { sure(await ask()('/v1/preset-bindings', { character_id: target.character_id, session_id: target.session_id, character: preset })); bot.preset = preset; }
    }
    changed();
  },
});

/**
 * 노트 프리셋, under 이 채팅 and under 이 캐릭터: the main tagger note's presets (메인 태거 노트: the reader's own and
 * the examples) and the saved pairs of 앞 · 뒤 (1.x's session note had them). A tap puts it into that tab's note, so a
 * chat (or a bot, in every chat) can draw by a preset of its own; the main tagger note itself is left as it is. The note
 * as it stands is saved as a pair under a name typed in `ui-note-preset`.
 */
interface NotePreset { id: string; name: string; prefix: string; suffix: string }
interface MainPreset { id: string; name: string; text: string; builtin?: boolean }
let presets: NotePreset[] = [];
let mains: MainPreset[] = [];
export const NOTE_PRESET_FIELD = 'ui-note-preset';
export async function loadNotePresets(): Promise<void> {
  const [pairs, main] = await Promise.all([
    ask()('/v1/session-author-note-presets').catch(() => null) as Promise<{ items?: NotePreset[] } | null>,
    ask()('/v1/author-note-presets').catch(() => null) as Promise<{ items?: MainPreset[] } | null>,
  ]);
  presets = (pairs?.items || []).filter(row => row && row.id);
  mains = (main?.items || []).filter(row => row && row.id && String(row.text || '').trim());
  changed();
}
const escape = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
export function notePresetsBody(typed: unknown, tab: 'chat' | 'bot' = 'chat'): string {
  const chip = (act: string, label: string): string => `<button class="chip plain" data-act="${escape(act)}">${escape(label)}</button>`;
  const main = [...mains.filter(row => !row.builtin), ...mains.filter(row => row.builtin)]
    .map(row => chip(`노트 메인 · ${tab} · ${row.id}`, `${row.builtin ? '예제' : '내 프리셋'} · ${row.name}`)).join('');
  const pairs = presets.map(row => chip(`노트 프리셋 · ${tab} · ${row.id}`, row.name)).join('');
  const where = tab === 'chat' ? '이 채팅' : '이 캐릭터';
  return `<section><h2>노트 프리셋</h2><div class="card">`
    + `<div class="row col"><div class="name"><span>메인 태거 노트 프리셋</span><span class="say on">누르면 그 글을 ${where} 작가의 노트(앞에 붙일 말)에 넣어요</span></div><div class="ctl">${main ? `<div class="chips">${main}</div>` : '<span class="say on">메인 태거 노트에 저장한 프리셋이 없어요</span>'}</div></div>`
    + `<div class="row col"><div class="name"><span>앞 · 뒤 프리셋</span><span class="say on">누르면 앞 · 뒤에 넣어요</span></div><div class="ctl">${pairs ? `<div class="chips">${pairs}</div>` : '<span class="say on">저장한 프리셋이 없어요</span>'}</div></div>`
    + `<div class="row col"><div class="name"><span>지금 앞 · 뒤를 프리셋으로</span></div><div class="ctl"><div class="pickrow"><input class="field" data-in="${NOTE_PRESET_FIELD}" placeholder="프리셋 이름" value="${escape(typed)}"><button class="btn sm" data-act="노트 프리셋 저장 · ${tab}">저장</button></div></div></div></div></section>`;
}
/** Writes 앞 · 뒤 into the chat's note or the bot's (the bot's is written whole, as the rows write it). */
async function putNote(tab: 'chat' | 'bot', prefix: string, suffix: string, presetId = ''): Promise<void> {
  if (tab === 'chat') {
    if (!target.session_id) throw new Error('봇과의 채팅을 연 뒤에 쓸 수 있어요');
    const saved = sure(await ask()('/v1/session-author-note', { session_id: target.session_id, prefix, suffix, ...(presetId ? { preset_id: presetId } : {}) }));
    Object.assign(chat, { prefix: saved.prefix ?? prefix, suffix: saved.suffix ?? suffix });
  } else {
    if (!target.character_id) throw new Error('봇을 연 뒤에 쓸 수 있어요');
    const saved = sure(await ask()('/v1/character-author-note', { character_id: target.character_id, prefix, suffix }));
    Object.assign(bot, { prefix: saved.prefix ?? prefix, suffix: saved.suffix ?? suffix });
  }
  changed();
}
/** A button of that section. True when it was one. */
export async function notePresetAct(name: string, typed: unknown): Promise<string | null> {
  const main = /^노트 메인 · (chat|bot) · (.+)$/.exec(name);
  if (main) {
    const tab = main[1] as 'chat' | 'bot', row = mains.find(one => one.id === main[2]);
    if (!row) return null;
    // The preset's text is the note's 앞; what was after it stays.
    await putNote(tab, row.text, tab === 'chat' ? chat.suffix : bot.suffix);
    return `「${row.name}」을 ${tab === 'chat' ? '이 채팅' : '이 캐릭터'} 노트에 넣었어요`;
  }
  const pair = /^노트 프리셋 · (chat|bot) · (.+)$/.exec(name);
  if (pair) {
    const tab = pair[1] as 'chat' | 'bot', row = presets.find(one => one.id === pair[2]);
    if (!row) return null;
    await putNote(tab, row.prefix, row.suffix, tab === 'chat' ? row.id : '');
    return `「${row.name}」을 넣었어요`;
  }
  const saving = /^노트 프리셋 저장(?: · (chat|bot))?$/.exec(name);
  if (saving) {
    const from = saving[1] === 'bot' ? bot : chat;
    const title = String(typed || '').trim().slice(0, 80);
    if (!title) throw new Error('프리셋 이름을 적어 주세요');
    const same = presets.find(one => one.name === title);
    const row: NotePreset = { id: same?.id || `note-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: title, prefix: from.prefix, suffix: from.suffix };
    const reply = sure(await ask()('/v1/session-author-note-presets', { items: [...presets.filter(one => one.id !== row.id), row] })) as Reply & { items?: NotePreset[] };
    presets = (reply.items || [...presets.filter(one => one.id !== row.id), row]).filter(one => one && one.id);
    changed();
    return `「${title}」 프리셋으로 저장했어요`;
  }
  return null;
}
