import type { CharacterRecord } from '../core/types';
import type { TtsCharacter, TtsSettings, TtsVoice } from '../core/tts-types';
import { bindVoice, boundVoiceKey, ownVoiceEngine, ownVoices } from '../domain/tts/engine-voice';
import { voiceCardOf } from '../domain/character/bundle';
import { rosterFaceCard, rosterOwner } from '../domain/emotion/face-owner';
import { deleteFacesOf } from '../services/emotion-assets';
import { emotionData, emotionReady } from '../storage/emotion-store';
import { openBotSeen } from '../storage/current-bot';
import { ttsNameKey } from '../domain/tts/identity';
import { fishVoiceId } from '../domain/tts/library';
import { selectTtsVoices } from '../providers/tts/selection';
import { currentTtsContext } from '../services/tts-context';
import { blankTtsCharacter, deleteTtsCharacters, voiceAbout, voiceEmbedding, voicePickOptions } from '../services/tts-characters';
import { saveTtsData, ttsBotOf, ttsCandidateVoices, ttsData, ttsEngine, ttsEngineVoices } from '../storage/tts-store';
import { loadBotSound } from '../storage/bot-sound';
import { audition } from '../tts-ui/common';
import { costumeOptions, currentCharacter, openBot } from './lists-chars';
import { pinnedCard } from './chars-voiceonly';
import { addStore } from './store';

/**
 * 캐릭터 시트 › 목소리. A character of the roster has no stored link to its voice card: the card is the one whose
 * name or triggers match the character's names (this bot's before a shared one), as 1.x finds it. With no card the
 * rows cannot be changed until one is made. Rows read and write the card as `tvc:<field>`.
 */
const whoNow = (): { record: CharacterRecord; bot: string } | null => { const record = currentCharacter(); return record ? { record, bot: openBot() } : null; };

const ready = (): boolean => { try { ttsData(); return true; } catch { return false; } };
export function voiceCard(): TtsCharacter | null {
  const who = whoNow();
  return who ? cardOf(who.record, who.bot) : null;
}
/** The voice card of a character of the roster: the one whose name or triggers match theirs, this bot's before a shared one. */
function cardOf(record: CharacterRecord, bot: string): TtsCharacter | null {
  if (!ready()) return null;
  // 목소리만 (chars-voiceonly.ts): a row that is a card names it outright.
  return pinnedCard(record) ?? voiceCardOf(record, bot, ttsData().characters, ttsNameKey);
}
export const hasVoiceCard = (): boolean => !!voiceCard();
/**
 * What goes with people deleted from the roster: each one's voice card, unless someone `left` in the rosters still
 * speaks with it (a card is found by name, so two people may share one), and the owners their faces are kept under
 * (their `char:` id, and the card's id when the card goes too). `faces`: how many Omni drew of them for this bot.
 */
export function goesWith(gone: readonly CharacterRecord[], left: readonly CharacterRecord[], bot: string): { cards: TtsCharacter[]; owners: string[]; faces: number } {
  const cards = new Set<TtsCharacter>(), owners = new Set<string>();
  for (const record of gone) {
    if (record.id) owners.add(rosterOwner(String(record.id)));
    const card = cardOf(record, bot);
    if (card && !left.some(other => cardOf(other, bot) === card)) { cards.add(card); owners.add(card.id); }
  }
  const faces = bot && emotionReady() ? emotionData().made.filter(row => row.bot === bot && owners.has(row.person)).length : 0;
  return { cards: [...cards], owners: [...owners], faces };
}
/** Takes those out: the cards now, the faces once no reply streams in (emotion-assets `deleteFacesOf`). */
export async function dropWith(theirs: { cards: TtsCharacter[]; owners: string[] }, bot: string): Promise<void> {
  if (theirs.cards.length && ready()) { deleteTtsCharacters(theirs.cards); await saveTtsData(); }
  if (!bot || !theirs.owners.length) return;
  // The bot whose chat is open only: another bot's asset list is not written from here.
  const open = await openBotSeen().catch(() => null);
  if (open?.id === bot) void deleteFacesOf(theirs.owners, open).catch(() => { /* the records stay; 표정 › 지우기 still takes them */ });
}
/** The voice card of any character of the roster, for a bot. */
export const voiceCardFor = (record: CharacterRecord, bot: string): TtsCharacter | null => cardOf(record, bot);
/**
 * Whose expression pictures these are (표정, the tiles' 기본 표정): the voice card when there is one, else the roster
 * person themself (face-owner.ts). Faces need no TTS: the card only names whose they were before this.
 */
export const faceCardFor = (record: CharacterRecord, bot: string): TtsCharacter | null => cardOf(record, bot) ?? (record.id ? rosterFaceCard(record, bot ? `bot:${bot}` : 'global') : null);
export function faceCard(): TtsCharacter | null {
  const who = whoNow();
  return who ? faceCardFor(who.record, who.bot) : null;
}

const list = (text: string): string[] => text.split(/[,，、\n]/).map(word => word.trim()).filter(Boolean);
/** The voice the card speaks with under the engine in use: Fish by its id, another engine by the preset bound for it. */
function voiceOf(card: TtsCharacter): TtsVoice | undefined {
  const data = ttsData(), engine = ttsEngine();
  if (ownVoiceEngine(engine)) { const key = boundVoiceKey(card, engine); return ownVoices(data, engine).find(voice => voice.key === key); }
  return data.voices.find(voice => voice.key === card.voiceKey) || data.voices.find(voice => card.fishId && voice.fishId === card.fishId);
}
/** What the 목소리 row shows at its end. */
export function voiceName(): string {
  const card = voiceCard();
  if (!card) return '목소리 카드 없음';
  const voice = voiceOf(card);
  return voice ? voice.name : ttsEngine() === 'fish' && card.fishId ? '직접 지정' : '정하지 않음';
}

/** The costume whose own voice the 목소리 tab is showing (never the default one: that is the card's voice). */
let costumeAt = '';
/** The costumes that can have a voice of their own: every one but the default, by its number in the list. */
export function voiceCostumes(): [string, string][] {
  // shown by their number and name, with when each is worn
  const list = costumeOptions().filter(([index]) => index !== '0').map(([index, name, note]): [string, string] => [index, `${index} · ${name}${note ? ` · ${note}` : ''}`]);
  if (!list.some(([index]) => index === costumeAt)) costumeAt = list[0]?.[0] || '';
  return list.length ? list : [['', '코스튬이 기본 하나뿐이에요']];
}

addStore('tvc', {
  get: () => {
    const card = voiceCard();
    if (!card) return undefined;
    voiceCostumes();
    return {
      costumeAt, costumeFish: costumeAt ? card.costumeFish?.[costumeAt] || '' : '',
      tags: card.tags.join(', '), costumeVoice: card.costumeVoice === true,
      // 목소리 성별: the gender its voices are chosen among; 자동 (unknown, and 'other' too: neither narrows) takes the cue emoji's.
      gender: card.gender === 'male' || card.gender === 'female' ? card.gender : 'unknown',
      // 전체 설정대로 is "let the player level it": a number is this character's own, in dB.
      gain: (card.autoGain ?? card.gain === 0) ? 'auto' : String(card.gain),
      rate: card.rate === undefined ? '' : String(card.rate),
      language: card.language || '', tone: card.tone || '', fixed: card.fixed ? 'fix' : 'auto', model: card.model || '', fishId: card.fishId || '',
    };
  },
  set: async patch => {
    const card = voiceCard();
    if (!card) throw new Error('목소리 카드를 먼저 만들어 주세요');
    if (typeof patch.tags === 'string') card.tags = list(patch.tags);
    if (typeof patch.costumeVoice === 'boolean') { if (patch.costumeVoice) card.costumeVoice = true; else delete card.costumeVoice; }
    // Which costume is being looked at is the window's own; nothing is saved for it.
    if (typeof patch.costumeAt === 'string') { costumeAt = patch.costumeAt; return; }
    if (typeof patch.costumeFish === 'string') {
      if (!costumeAt) throw new Error('코스튬을 먼저 골라 주세요');
      const id = fishVoiceId(patch.costumeFish);
      if (patch.costumeFish.trim() && !id) throw new Error('Fish ID나 링크를 확인해 주세요');
      const voices = { ...(card.costumeFish || {}) };
      if (id) voices[costumeAt] = id; else delete voices[costumeAt];
      if (Object.keys(voices).length) card.costumeFish = voices; else delete card.costumeFish;
    }
    if (typeof patch.gain === 'string') { card.autoGain = patch.gain === 'auto'; if (patch.gain !== 'auto') card.gain = Number(patch.gain) || 0; }
    if (typeof patch.rate === 'string') { if (patch.rate === '') delete card.rate; else card.rate = Number(patch.rate); }
    if (typeof patch.language === 'string') card.language = patch.language;
    if (typeof patch.tone === 'string') { if (patch.tone.trim()) card.tone = patch.tone.trim(); else delete card.tone; }
    if (typeof patch.fixed === 'string') card.fixed = patch.fixed === 'fix';
    if (patch.gender === 'male' || patch.gender === 'female' || patch.gender === 'unknown') card.gender = patch.gender;
    if (typeof patch.model === 'string') { if (patch.model) card.model = patch.model; else delete card.model; }
    if (typeof patch.fishId === 'string') {
      const id = fishVoiceId(patch.fishId);
      if (patch.fishId.trim() && !id) throw new Error('Fish ID나 링크를 확인해 주세요');
      card.fishId = id;
      card.voiceKey = ttsData().voices.find(voice => id && voice.fishId === id)?.key || '';
    }
    await saveTtsData();
  },
});

/** The choices of 빠르기 for one character: 전체 설정대로, the reader's rates, and the one in use if it left the list. */
export function charRates(): [string, string][] {
  const card = voiceCard(), rates = ready() ? ttsData().settings.rates : [];
  const all = [...new Set([...rates, ...(card?.rate !== undefined ? [card.rate] : [])])].sort((a, b) => a - b);
  return [['', '전체 설정대로'], ...all.map((rate): [string, string] => [String(rate), `${rate}×`])];
}
/** The choices of 크기: the player's own levelling, or this many dB for this character (the one in use is always listed). */
export function charGains(): [string, string][] {
  const card = voiceCard(), own = card && !(card.autoGain ?? card.gain === 0) ? [card.gain] : [];
  const all = [...new Set([-12, -9, -6, -3, 3, 6, 9, 12, ...own])].sort((a, b) => a - b);
  return [['auto', '전체 설정대로'], ...all.map((gain): [string, string] => [String(gain), `${gain > 0 ? '+' : ''}${gain} dB`])];
}
/** The choices of 번역: the listed ones, and a language typed in 1.x if that is what is stored. */
export function charLanguages(): [string, string][] {
  const base: [string, string][] = [['', '전체 설정대로'], ['original', '안 함'], ['ja', '일본어'], ['en', '영어'], ['ko', '한국어']];
  const now = voiceCard()?.language || '';
  return base.some(([value]) => value === now) ? base : [...base, [now, now]];
}

export interface VoiceKit { toast: (text: string) => void; redraw: () => void }
const fail = (kit: VoiceKit) => (error: unknown): void => kit.toast(String((error as Error)?.message || error).slice(0, 160));

/** A voice picked from the list for this character: bound for the engine in use, as the 1.x picker binds it. */
export async function chooseVoice(key: string): Promise<boolean> {
  const card = voiceCard(), voice = ttsEngineVoices().find(row => row.key === key);
  if (!card || !voice) return false;
  const engine = ttsEngine();
  if (ownVoiceEngine(engine)) bindVoice(card, voice, engine);
  else { card.voiceKey = voice.key; card.fishId = voice.fishId; }
  await saveTtsData();
  return true;
}

type Way = TtsSettings['selector'];
/** The voices that fit a card, best first, by one way of choosing (JEV, 임베딩 or the 글 모델). */
async function rank(card: TtsCharacter, way: Way): Promise<TtsVoice[]> {
  const settings = ttsData().settings;
  const about = way === 'embedding' ? await voiceAbout(await currentTtsContext({ chatOnly: true }).catch(() => null), [card]) : undefined;
  // The card's bot's own voice folders (이 채팅 노트 › 소리 › 쓸 목소리), when it chose some.
  await loadBotSound().catch(() => {});
  return (await selectTtsVoices([card], ttsCandidateVoices(ttsBotOf([card])), settings, way, undefined, way === 'embedding' ? await voiceEmbedding() : null, voicePickOptions([card], about))).get(card.id) || [];
}
/** A voice given to a card, bound for the engine in use. An empty 분위기 and an unknown gender are taken from the voice, as the 1.x button fills them. */
function give(card: TtsCharacter, voice: TtsVoice): void {
  if (!card.tags.length && voice.tags.length) card.tags = [...voice.tags];
  if (card.gender === 'unknown' && voice.gender !== 'unknown') card.gender = voice.gender;
  const engine = ttsEngine();
  if (ownVoiceEngine(engine)) bindVoice(card, voice, engine); else { card.voiceKey = voice.key; card.fishId = voice.fishId; }
}
/** The voice that fits a card best, by the way the reader chose in 소리 (임베딩, JEV or the 글 모델), bound for the engine in use. */
async function recommend(card: TtsCharacter): Promise<TtsVoice> {
  const voice = (await rank(card, ttsData().settings.selector))[0];
  if (!voice) throw new Error('어울리는 목소리를 찾지 못했어요');
  give(card, voice);
  return voice;
}

/**
 * 어울리는 목소리 추천: the voices that fit, best first, in a box at the foot of the tab, each to hear and to pick.
 * The way of choosing can be changed in the box. Nothing is given until one is picked.
 */
const WAYS: [Way, string][] = [['jev', 'JEV'], ['embedding', '뜻 비교 (임베딩)'], ['llm', '글 모델 (LLM)']];
let picks: { card: string; way: Way; voices: TtsVoice[]; busy: boolean; said: string } | null = null;
function look(card: TtsCharacter, way: Way, kit: VoiceKit): void {
  const mine = { card: card.id, way, voices: [] as TtsVoice[], busy: true, said: '' };
  picks = mine;
  kit.redraw();
  void rank(card, way).then(voices => { mine.voices = voices; mine.said = voices.length ? '' : '어울리는 목소리를 찾지 못했어요'; },
    error => { mine.said = String((error as Error)?.message || error).slice(0, 200); })
    .finally(() => { mine.busy = false; if (picks === mine) kit.redraw(); });
}
const escape = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, mark => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[mark]!));
const SEX: Record<string, string> = { female: '여', male: '남' };
/** The box, once 추천 was pressed for the character whose sheet is open. */
export function voicePicksBody(): string {
  const card = voiceCard(), now = picks;
  if (!now || !card || now.card !== card.id) return '';
  const current = voiceOf(card)?.key;
  const ways = `<div class="seg">${WAYS.map(([way, label]) => `<button data-act="추천 방법 · ${way}" aria-pressed="${now.way === way}">${label}</button>`).join('')}</div>`;
  const line = (text: string): string => `<div class="row"><div class="name"><span class="say on">${escape(text)}</span></div></div>`;
  const rows = now.busy ? line('고르는 중…') : now.said ? line(now.said) : now.voices.map((voice, at) => `<div class="row"><div class="name"><span>${at + 1}. ${escape(voice.name)}</span>${SEX[voice.gender] ? `<em>${SEX[voice.gender]}</em>` : ''}${voice.tags.length ? `<span class="say on">${escape(voice.tags.slice(0, 6).join(', '))}</span>` : ''}</div>`
    + `<div class="ctl"><button class="btn sm" data-act="추천 듣기 · ${escape(voice.key)}" aria-label="듣기">▶</button>${voice.key === current ? '<span class="chip ok">지금</span>' : `<button class="btn sm pri" data-act="추천 고르기 · ${escape(voice.key)}">고르기</button>`}</div></div>`).join('');
  return `<section class="voicepicks"><h2>어울리는 목소리</h2><div class="card"><div class="row col"><div class="name"><span>고르는 방법</span></div><div class="ctl">${ways}</div></div>${rows}`
    + `<div class="row"><div class="name"></div><div class="ctl"><button class="btn sm" data-act="추천 닫기">닫기</button></div></div></div></section>`;
}

/**
 * 캐릭터 ⋯ › 고른 캐릭터에 목소리 붙이기: each character picked gets a voice card if it has none (this bot's, else
 * shared) and the voice that fits it. One with a voice already keeps it. Says who got which, and who could not.
 */
export async function giveVoices(records: CharacterRecord[], bot: string): Promise<string> {
  if (!ready()) throw new Error('소리 설정을 아직 읽지 못했어요');
  const given: string[] = [], kept: string[] = [], failed: string[] = [];
  for (const record of records) {
    let card = cardOf(record, bot);
    if (!card) { card = blankTtsCharacter(bot ? `bot:${bot}` : 'global', record.name); ttsData().characters.push(card); }
    if (voiceOf(card)) { kept.push(record.name); continue; }
    try { const voice = await recommend(card); given.push(`${record.name} → ${voice.name}`); }
    catch { failed.push(record.name); }
  }
  await saveTtsData();
  return [given.length ? given.join(', ') : '', kept.length ? `${kept.join(', ')}: 이미 목소리가 있어요` : '', failed.length ? `${failed.join(', ')}: 찾지 못했어요` : ''].filter(Boolean).join(' · ') || '붙일 캐릭터가 없어요';
}

/**
 * The 목소리 line of the bar under 캐릭터 (shown while TTS is on; 1.x's JEV · LLM · E.B · ✕ on a card): a voice picked
 * that way for each character, in place of the one they have, in one request for all of them; `clear` takes theirs
 * off (the default voice reads them). One with no card gets one first. Several at once pass over a card set to 고정.
 */
export async function pickVoices(records: readonly CharacterRecord[], bot: string, asked: Way | 'clear' | 'set'): Promise<string> {
  if (!ready()) throw new Error('소리 설정을 아직 읽지 못했어요');
  // 'set' (the bar's 자동): the way 소리 설정 says a voice is picked (JEV, the 글 모델 or 임베딩).
  const how = asked === 'set' ? ttsData().settings.selector : asked;
  if (how === 'clear') {
    const cleared = records.flatMap(record => { const card = cardOf(record, bot); if (!card) return []; bindVoice(card, null, ttsEngine()); return [record.name]; });
    if (cleared.length) await saveTtsData();
    return cleared.length ? `${cleared.join(', ')}: 목소리를 비웠어요` : '비울 목소리가 없어요';
  }
  const held: string[] = [], pairs: Array<[CharacterRecord, TtsCharacter]> = [];
  for (const record of records) {
    let card = cardOf(record, bot);
    if (card?.fixed && records.length > 1) { held.push(record.name); continue; }
    if (!card) { card = blankTtsCharacter(bot ? `bot:${bot}` : 'global', record.name); ttsData().characters.push(card); }
    pairs.push([record, card]);
  }
  const cards = pairs.map(([, card]) => card), given: string[] = [], failed: string[] = [];
  if (cards.length) {
    const about = how === 'embedding' ? await voiceAbout(await currentTtsContext({ chatOnly: true }).catch(() => null), cards) : undefined;
    await loadBotSound().catch(() => {});
    const found = await selectTtsVoices(cards, ttsCandidateVoices(ttsBotOf(cards) || bot), ttsData().settings, how, undefined, how === 'embedding' ? await voiceEmbedding() : null, voicePickOptions(cards, about));
    for (const [record, card] of pairs) { const voice = found.get(card.id)?.[0]; if (voice) { give(card, voice); given.push(`${record.name} → ${voice.name}`); } else failed.push(record.name); }
    await saveTtsData();
  }
  return [given.join(', '), held.length ? `${held.join(', ')}: 고정이라 그대로 둬요` : '', failed.length ? `${failed.join(', ')}: 찾지 못했어요` : ''].filter(Boolean).join(' · ') || '고를 캐릭터가 없어요';
}

/**
 * 모델에게 맡기기 (chars-agent.ts): the voice each of these speaks with now, by character id, for the model's index.
 * undefined while the sound side is not read: nothing is said of voices then.
 */
export function voiceNames(records: readonly CharacterRecord[], bot: string): Record<string, string> | undefined {
  if (!ready()) return undefined;
  const out: Record<string, string> = {};
  for (const record of records) { const card = cardOf(record, bot), voice = card ? voiceOf(card) : undefined; if (voice) out[String(record.id)] = voice.name; }
  return out;
}
/** How a voice is picked for someone, as 소리 설정 has it, in words. */
export const voiceWayName = (): string => (ready() ? WAYS.find(([way]) => way === ttsData().settings.selector)?.[1] || '' : '');
/**
 * 모델에게 맡기기's voice step: voices for these people in one request (pickVoices), or taken off. `fill` passes by
 * whoever has one. Returns what was done in words, and how to put the cards back as they were (되돌리기): a card made
 * here goes, the others are as they were kept.
 */
export async function agentVoices(records: readonly CharacterRecord[], bot: string, how: 'fill' | 'repick' | 'clear'): Promise<{ said: string; undo: () => Promise<void> }> {
  if (!ready()) throw new Error('소리 설정을 아직 읽지 못했어요');
  const list = how === 'fill' ? records.filter(record => { const card = cardOf(record, bot); return !card || !voiceOf(card); }) : [...records];
  const before = new Map(ttsData().characters.map(card => [card.id, structuredClone(card)]));
  const back = (): void => {
    const touched = new Set(list.flatMap(record => { const card = cardOf(record, bot); return card ? [card.id] : []; }));
    const data = ttsData();
    data.characters = data.characters.filter(card => !touched.has(card.id) || before.has(card.id)).map(card => (touched.has(card.id) ? before.get(card.id)! : card));
  };
  let said = '목소리가 없는 캐릭터가 없어요';
  // The picker makes the empty cards before it asks: when the asking fails (no key, no answer) they must not stay.
  if (list.length) try { said = await pickVoices(list, bot, how === 'clear' ? 'clear' : 'set'); } catch (error) { back(); throw error; }
  return { said, undo: async () => { back(); await saveTtsData(); } };
}

/** A button of the 목소리 tab. */
export function voiceAct(name: string, kit: VoiceKit): boolean {
  if (name === '목소리 카드 만들기') {
    const who = whoNow();
    if (!who || !ready()) return false;
    if (voiceCard()) { kit.toast('이미 목소리 카드가 있어요'); return true; }
    // Made for this bot when one is open, else shared: where the 1.x "현재 봇" card would go.
    ttsData().characters.push(blankTtsCharacter(who.bot ? `bot:${who.bot}` : 'global', who.record.name));
    void saveTtsData().then(() => { kit.toast('목소리 카드를 만들었어요'); kit.redraw(); }, fail(kit));
    return true;
  }
  const card = voiceCard();
  if (!card) return false;
  if (name === '▶ 듣기') {
    const engine = ttsEngine(), voice = voiceOf(card);
    const sound = engine === 'fish' ? card.fishId || voice?.fishId || '' : voice?.fishId || '';
    if (!sound && engine === 'fish') { kit.toast('목소리를 먼저 정해 주세요'); return true; }
    kit.toast('목소리를 만드는 중…');
    void audition(sound, (card.autoGain ?? card.gain === 0) ? 0 : card.gain, { engine, ...(card.tone ? { tone: card.tone } : {}), ...(card.model ? { model: card.model } : {}) }).catch(fail(kit));
    return true;
  }
  // The way the reader chose in 소리 › 새 인물의 목소리 looks first; the box can ask by another way.
  if (name === '어울리는 목소리 추천') { look(card, picks?.card === card.id ? picks.way : ttsData().settings.selector, kit); return true; }
  if (name === '추천 닫기') { picks = null; kit.redraw(); return true; }
  const asked = /^추천 (방법|듣기|고르기) · (.+)$/.exec(name);
  if (!asked) return false;
  if (asked[1] === '방법') { const way = WAYS.find(([one]) => one === asked[2])?.[0]; if (way) look(card, way, kit); return true; }
  const voice = picks?.voices.find(row => row.key === asked[2]);
  if (!voice) return true;
  if (asked[1] === '듣기') {
    kit.toast('목소리를 만드는 중…');
    void audition(voice.fishId, (card.autoGain ?? card.gain === 0) ? 0 : card.gain, { engine: ttsEngine(), ...(card.tone ? { tone: card.tone } : {}), ...(card.model ? { model: card.model } : {}) }).catch(fail(kit));
    return true;
  }
  give(card, voice);
  void saveTtsData().then(() => { kit.toast(`「${voice.name}」로 정했어요`); kit.redraw(); }, fail(kit));
  return true;
}
