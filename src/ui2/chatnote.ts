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

/** The choices of 스타일: this chat follows its bot unless it says otherwise; a bot follows 스타일's own choice. */
export function noteStyles(tab: 'chat' | 'bot'): [string, string][] {
  return tab === 'chat' ? [['', '이 캐릭터대로'], ['omni', '전체 설정대로'], ...styles] : [['', '전체 설정대로'], ...styles];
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
