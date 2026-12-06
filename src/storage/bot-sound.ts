import { psGet, psSet } from './device-store';

/**
 * A bot's own sound choices (이 채팅 노트 › 소리): which music it plays from, which voice folders its people are given
 * voices from, and words of its own for JEV when a voice is picked for one of its people. Kept in plugin storage, read once and held: a pick never opens the bot or its
 * lorebook for them (a bot's lorebook can be large, and a voice is picked often). Like a bot's style (onx_preset_bindings)
 * it moves with the save file and is no part of 모든 설정 내보내기: its tracks are keys of this device's music list.
 */
export const BOT_SOUND_KEY = 'omnisound.bots';

export interface BotSound {
  /** Music from the folders and tracks below only; false (or nothing chosen) plays from the whole list. */
  bgmOnly: boolean;
  /** BGM folders whose tracks it plays (a folder's own folders too). */
  folders: string[];
  /** BGM track keys it plays besides the folders. */
  tracks: string[];
  /** Added after 소리 › JEV에게 전할 말 when a voice is picked for one of this bot's people. */
  jevNote: string;
  /** Voices for its people from the folders below only; false (or none chosen) picks from the list as the settings have it. */
  voiceOnly: boolean;
  /** Voice-list folders its people's voices are picked from (a folder's own folders too). */
  voiceFolders: string[];
}

const EMPTY = (): BotSound => ({ bgmOnly: false, folders: [], tracks: [], jevNote: '', voiceOnly: false, voiceFolders: [] });
let state: Record<string, BotSound> | undefined;
let loading: Promise<Record<string, BotSound>> | undefined;
let writes: Promise<unknown> = Promise.resolve();

const strings = (value: unknown, max: number): string[] => (Array.isArray(value)
  ? [...new Set(value.filter((word): word is string => typeof word === 'string').map(word => word.trim().slice(0, max)).filter(Boolean))].slice(0, 1000)
  : []);
function normal(raw: unknown): BotSound {
  const row = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return { bgmOnly: row.bgmOnly === true, folders: strings(row.folders, 80), tracks: strings(row.tracks, 80), jevNote: typeof row.jevNote === 'string' ? row.jevNote.slice(0, 4000) : '', voiceOnly: row.voiceOnly === true, voiceFolders: strings(row.voiceFolders, 80) };
}
const empty = (row: BotSound): boolean => !row.bgmOnly && !row.folders.length && !row.tracks.length && !row.jevNote.trim() && !row.voiceOnly && !row.voiceFolders.length;

/** Every bot's choices, read from plugin storage the first time only. */
export function loadBotSound(): Promise<Record<string, BotSound>> {
  if (state) return Promise.resolve(state);
  return loading ??= psGet(BOT_SOUND_KEY).then(raw => {
    const bots = ((raw && typeof raw === 'object' ? (raw as { bots?: unknown }).bots : null) || {}) as Record<string, unknown>;
    const read: Record<string, BotSound> = {};
    for (const [bot, row] of Object.entries(bots)) { const one = normal(row); if (bot && !empty(one)) read[bot] = one; }
    return (state = read);
  }, () => (state = {})).finally(() => { loading = undefined; });
}
/** A bot's choices as held now (none before the first read; nothing chosen for an unknown bot). */
export function botSoundNow(bot: string): BotSound {
  const row = state?.[bot];
  return row ? { ...row, folders: [...row.folders], tracks: [...row.tracks], voiceFolders: [...row.voiceFolders] } : EMPTY();
}
export async function botSound(bot: string): Promise<BotSound> {
  await loadBotSound();
  return botSoundNow(bot);
}
/** Changes some of a bot's choices; a bot with nothing chosen leaves the store. */
export async function saveBotSound(bot: string, patch: Partial<BotSound>): Promise<BotSound> {
  if (!bot) throw new Error('봇을 연 뒤에 쓸 수 있어요');
  const all = await loadBotSound(), next = normal({ ...botSoundNow(bot), ...patch });
  if (empty(next)) delete all[bot]; else all[bot] = next;
  const snapshot = { version: 1, bots: { ...all } };
  const write = writes.catch(() => {}).then(async () => { if (!await psSet(BOT_SOUND_KEY, snapshot)) throw new Error('저장하지 못했어요'); });
  writes = write;
  await write;
  return botSoundNow(bot);
}
