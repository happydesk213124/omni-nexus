import { loadSoundData, soundData, soundReady } from '../storage/sound-store';
import { botSoundNow, loadBotSound, saveBotSound } from '../storage/bot-sound';
import { bgmForBot } from '../domain/sound/match';
import { loadTtsData, ttsData, ttsEngine } from '../storage/tts-store';
import { noteBotId } from './chatnote';

/**
 * 이 채팅 노트 › 소리: the bot's own music (the whole list, or only the folders and tracks it took), the voice folders
 * its people are given voices from, and its own words for JEV. Drawn with the shell's parts (`noteSoundHtml` there is the same screen, as an example). Saved in plugin
 * storage (storage/bot-sound.ts) as each thing is tapped or typed.
 */
export const NOTE_SOUND_FIND = 'find:noteSound';
export const NOTE_SOUND_JEV = 'noteSoundJev';
let ready = false, picking = false;

const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
const gist = (text: string): string => { const line = text.replace(/\s+/g, ' ').trim(); return line.length > 60 ? `${line.slice(0, 60)}…` : line; };
const inFolder = (folder: string, of: string): boolean => of === folder || of.startsWith(`${folder}/`);
// Inline: the shell's own `ic` is not reachable from here.
const svg = (d: string, size: number): string => `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const FOLDER = 'M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z', PLUS = 'M12 5v14 M5 12h14', SEARCH = 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M20 20l-4-4';

/**
 * Read when the tab comes up: the music list and every bot's choices, once. Asked on every draw of the tab, so it
 * draws again only after the one read: redrawing each time would ask again, and again.
 */
let reading: Promise<void> | undefined;
export function loadNoteSound(redraw: () => void): Promise<void> {
  if (ready) return Promise.resolve();
  return reading ??= Promise.all([loadSoundData(), loadBotSound(), loadTtsData().catch(() => {})]).catch(() => {}).then(() => { ready = true; reading = undefined; redraw(); });
}
/** The note closed: the track list over the tab is down next time. */
export function forgetNoteSound(): void { picking = false; }

/** The music list's folders: the ones made and the ones its tracks are in, each with how many tracks it holds. */
function folders(taken: readonly string[]): Array<{ name: string; count: number; on: boolean }> {
  const data = soundData(), names = [...new Set([...data.folders.bgm, ...data.bgm.map(item => item.folder)].map(name => name.trim()).filter(Boolean))];
  return names.map(name => ({ name, count: data.bgm.filter(item => inFolder(name, item.folder)).length, on: taken.includes(name) }));
}

/** The voice list's folders: the ones made and the ones its voices are in, each with how many voices it holds. */
function voiceFolders(taken: readonly string[]): Array<{ name: string; count: number; on: boolean }> {
  const data = ttsData(), names = [...new Set([...data.folders, ...data.voices.map(voice => voice.folder || '')].map(name => name.trim()).filter(Boolean))];
  return names.map(name => ({ name, count: data.voices.filter(voice => inFolder(name, voice.folder || '')).length, on: taken.includes(name) }));
}
/**
 * 쓸 목소리: the voice folders this bot's people are given voices from. Only the voice list has folders (the other
 * engines' voices are their own lists), and a voice already given stays: said under the row, not found out later.
 */
function voiceRows(now: { voiceOnly: boolean; voiceFolders: readonly string[] }): string {
  let total = 0, list: Array<{ name: string; count: number; on: boolean }> = [], fish = true;
  try { total = ttsData().voices.length; list = voiceFolders(now.voiceFolders); fish = ttsEngine() === 'fish'; } catch { /* TTS not read yet: drawn again once it is */ }
  const on = list.filter(folder => folder.on), count = voicesHeld(on.map(folder => folder.name));
  const [tone, line] = !fish ? ['warn', '지금 쓰는 목소리 엔진의 목소리에는 폴더가 없어서 여기서 고른 것은 쓰이지 않아요.']
    : !total ? ['warn', '목소리 목록이 비어 있어요. 목소리에서 먼저 더해 주세요.']
      : !now.voiceOnly ? ['', `목소리 목록의 ${total}개 모두에서 골라요.`]
        : !on.length ? ['warn', '아직 고른 폴더가 없어서 전체 목록에서 골라요. 폴더를 골라 주세요.']
          : !count ? ['warn', '고른 폴더에 목소리가 없어서 전체 목록에서 골라요.']
            : ['ok', `폴더 ${on.length}개 · 목소리 ${count}개 중에서 골라요`];
  const seg = `<div class="seg"><button data-act="노트 소리 목소리 · 전체" aria-pressed="${!now.voiceOnly}">전체 목록</button><button data-act="노트 소리 목소리 · 고른 것만" aria-pressed="${now.voiceOnly}">고른 것만</button></div>`;
  const tile = (folder: { name: string; count: number; on: boolean }): string => `<button class="ftile" data-act="노트 소리 목소리 폴더 · ${esc(folder.name)}" aria-pressed="${folder.on}">${svg(FOLDER, 18)}<span><b>${esc(folder.name)}</b><small>${folder.count}개</small></span><i class="tick">${folder.on ? '✓' : ''}</i></button>`;
  const picks = now.voiceOnly && total
    ? '<div class="row col"><div class="name"><span>폴더</span><span class="say on">누르면 그 폴더의 목소리 중에서 골라요. 다시 누르면 빠져요.</span></div>'
      + `<div class="ctl">${list.length ? `<div class="ftiles">${list.map(tile).join('')}</div>` : '<p class="under">목소리 목록에 폴더가 없어요. 목소리에서 폴더를 먼저 만들어 주세요.</p>'}</div></div>`
    : '';
  return '<div class="row col"><div class="name"><span>쓸 목소리</span><em>이 캐릭터만</em>'
    + '<span class="say on">이 봇의 인물에게 목소리를 새로 정할 때 여기서 골라요. 이미 정한 목소리는 그대로예요.</span></div>'
    + `<div class="ctl">${seg}</div><p class="under ${tone}">${esc(line)}</p></div>${picks}`;
}
/** How many voices the folders hold between them (one in two of them counted once). */
function voicesHeld(names: readonly string[]): number {
  try { return ttsData().voices.filter(voice => names.some(name => inFolder(name, voice.folder || ''))).length; } catch { return 0; }
}

export function noteSoundBody(V: Record<string, unknown>): string {
  const head = '<p class="hint" style="margin:0 4px 10px">이 캐릭터(봇)와의 모든 채팅에 적용돼요. 봇 파일이나 로어북이 아니라 플러그인 저장소에 따로 둬요.</p>';
  const bot = noteBotId();
  if (!bot) return `${head}<p class="hint">봇과의 채팅을 연 뒤에 쓸 수 있어요.</p>`;
  if (!ready || !soundReady()) return `${head}<p class="hint">읽는 중…</p>`;
  const now = botSoundNow(bot), all = soundData().bgm, list = folders(now.folders);
  const tracks = now.tracks.flatMap(key => all.filter(item => item.key === key));
  const on = list.filter(folder => folder.on).length, chosen = on + tracks.length, count = bgmForBot(all, now).length;
  const [tone, line] = !all.length ? ['warn', '음악 목록이 비어 있어요. 음악에서 곡을 먼저 더해 주세요.']
    : !now.bgmOnly ? ['', `음악 목록의 ${all.length}곡 모두에서 장면에 맞게 골라요.`]
      : !chosen ? ['warn', '아직 고른 게 없어서 전체 목록에서 골라요. 폴더나 곡을 골라 주세요.']
        : ['ok', `폴더 ${on}개 + 곡 ${tracks.length}개 · ${count}곡 중에서 골라요`];
  const seg = `<div class="seg"><button data-act="노트 소리 · 전체" aria-pressed="${!now.bgmOnly}">전체 목록</button><button data-act="노트 소리 · 고른 것만" aria-pressed="${now.bgmOnly}">고른 것만</button></div>`;
  const tile = (folder: { name: string; count: number; on: boolean }): string => `<button class="ftile" data-act="노트 소리 폴더 · ${esc(folder.name)}" aria-pressed="${folder.on}">${svg(FOLDER, 18)}<span><b>${esc(folder.name)}</b><small>${folder.count}곡</small></span><i class="tick">${folder.on ? '✓' : ''}</i></button>`;
  const chip = (item: { key: string; name: string }): string => `<span class="tchip"><span>${esc(item.name)}</span><button data-act="노트 소리 곡 · ${esc(item.key)}" aria-label="${esc(item.name)} 빼기">×</button></span>`;
  const picks = now.bgmOnly && all.length
    ? `<div class="row col"><div class="name"><span>폴더</span><span class="say on">누르면 그 폴더의 곡이 다 들어가요. 다시 누르면 빠져요.</span></div>`
      + `<div class="ctl">${list.length ? `<div class="ftiles">${list.map(tile).join('')}</div>` : '<p class="under">음악 목록에 폴더가 없어요. 아래에서 곡을 하나씩 골라 주세요.</p>'}</div></div>`
      + `<div class="row col"><div class="name"><span>곡</span><span class="say on">폴더 밖의 곡을 하나씩 더해요.</span></div><div class="ctl"><div class="tchips">${tracks.map(chip).join('')}<button class="tchip add" data-act="노트 소리 곡 더하기">${svg(PLUS, 14)}곡 더하기</button></div></div></div>`
    : '';
  const music = `<section><h2>배경 음악</h2><div class="card"><div class="row col"><div class="name"><span>쓸 곡</span></div><div class="ctl">${seg}</div><p class="under ${tone}">${esc(line)}</p></div>${picks}</div></section>`;
  let jevOn = true, jevAll = '';
  try { const tts = ttsData().settings; jevOn = tts.selector === 'jev'; jevAll = gist(tts.jevNote || ''); } catch { /* TTS not read yet: no warning */ }
  // As saved: a redraw while it is being typed in keeps what is typed (the shell puts the focused box back as it was).
  const typed = now.jevNote;
  const jev = `<section><h2>목소리 고르기</h2><div class="card">${voiceRows(now)}<div class="row col"><div class="name"><span>JEV에게 전할 말</span><em>이 캐릭터만</em>`
    + '<span class="say on">이 봇의 인물에게 JEV가 목소리를 고를 때, 소리 › 새 인물의 목소리 › JEV에게 전할 말 뒤에 붙여 보내요.</span></div>'
    + `<div class="ctl"><textarea class="field" rows="3" data-in="${NOTE_SOUND_JEV}" placeholder="예: 1980년대 홍콩 느와르예요. 남자는 낮고 거친 목소리, 아이들은 밝은 목소리로 골라 주세요.">${esc(typed)}</textarea></div>`
    + (jevOn ? '' : '<p class="under warn">지금은 목소리를 JEV로 고르지 않아서 이 말은 쓰이지 않아요. 소리 › 새 인물의 목소리 › 고르는 방법에서 바꿀 수 있어요.</p>')
    + (jevAll ? `<p class="under">전체 설정의 말 「${esc(jevAll)}」 뒤에 붙어요.</p>` : '') + '</div></div></section>';
  return head + music + jev + (picking ? pickerHtml(now.folders, now.tracks, String(V[NOTE_SOUND_FIND] || '')) : '');
}

/** 곡 더하기: the music list over the sheet, a tick on each track taken; one already in a folder taken says so. */
function pickerHtml(taken: readonly string[], named: readonly string[], find: string): string {
  const words = find.toLowerCase().split(',').map(word => word.trim()).filter(Boolean);
  const rows = soundData().bgm.filter(item => !words.length || words.some(word => [item.name, item.folder, ...item.tags].join(' ').toLowerCase().includes(word)));
  const line = (item: { key: string; name: string; folder: string }): string => {
    const on = named.includes(item.key), held = taken.some(folder => inFolder(folder, item.folder));
    return `<button class="hit pick${on ? ' cur' : ''}" aria-pressed="${on}" data-act="노트 소리 곡 · ${esc(item.key)}"><i class="tick">${on ? '✓' : ''}</i><span>${esc(item.name)}<em>${esc([item.folder || '폴더 없음', held ? '고른 폴더에 들어 있어요' : ''].filter(Boolean).join(' · '))}</em></span></button>`;
  };
  return '<div class="tileshade" data-act="노트 소리 곡 닫기"></div><div class="tilepop"><header><b>곡 고르기</b><button class="btn sm" data-act="노트 소리 곡 닫기">닫기</button></header>'
    + `<label class="find box" style="margin:0 0 10px">${svg(SEARCH, 18)}<input placeholder="곡 이름 · 태그 · 폴더" data-in="${NOTE_SOUND_FIND}" value="${esc(find)}"><button class="wipe" data-wipe aria-label="찾기 비우기">×</button></label>`
    + `<div class="tilescroll"><div class="card lines">${rows.length ? rows.map(line).join('') : '<p class="hint" style="margin:12px 14px">맞는 곡이 없어요.</p>'}</div></div></div>`;
}

/** A tap on the tab. False when the button was not one of its own; else what to say (or '' for nothing). */
export async function noteSoundAct(name: string): Promise<string | false> {
  if (!name.startsWith('노트 소리')) return false;
  if (name === '노트 소리 곡 더하기') { picking = true; return ''; }
  if (name === '노트 소리 곡 닫기') { picking = false; return ''; }
  const bot = noteBotId();
  if (!bot) throw new Error('봇과의 채팅을 연 뒤에 쓸 수 있어요');
  const now = botSoundNow(bot);
  if (name === '노트 소리 목소리 · 전체') { await saveBotSound(bot, { voiceOnly: false }); return ''; }
  if (name === '노트 소리 목소리 · 고른 것만') { await saveBotSound(bot, { voiceOnly: true }); return ''; }
  const voiceFolder = /^노트 소리 목소리 폴더 · (.+)$/.exec(name);
  if (voiceFolder) { const list = now.voiceFolders; await saveBotSound(bot, { voiceOnly: true, voiceFolders: list.includes(voiceFolder[1]!) ? list.filter(item => item !== voiceFolder[1]) : [...list, voiceFolder[1]!] }); return ''; }
  if (name === '노트 소리 · 전체') { await saveBotSound(bot, { bgmOnly: false }); return ''; }
  if (name === '노트 소리 · 고른 것만') { await saveBotSound(bot, { bgmOnly: true }); return ''; }
  const flip = (list: readonly string[], one: string): string[] => (list.includes(one) ? list.filter(item => item !== one) : [...list, one]);
  const folder = /^노트 소리 폴더 · (.+)$/.exec(name);
  if (folder) { await saveBotSound(bot, { bgmOnly: true, folders: flip(now.folders, folder[1]!) }); return ''; }
  const track = /^노트 소리 곡 · (.+)$/.exec(name);
  if (track) { await saveBotSound(bot, { bgmOnly: true, tracks: flip(now.tracks, track[1]!) }); return ''; }
  return false;
}
/** JEV에게 전할 말, saved when the box is left. */
export async function saveNoteSoundJev(text: string): Promise<void> {
  const bot = noteBotId();
  if (!bot) throw new Error('봇과의 채팅을 연 뒤에 쓸 수 있어요');
  await saveBotSound(bot, { jevNote: text });
}
