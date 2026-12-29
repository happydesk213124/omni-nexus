import { getConfig as powerConfig } from '../services/context';
import type { TtsCharacter, TtsSegment, TtsSettings } from '../core/tts-types';
import { TtsQueue } from '../domain/tts/queue';
import { accentCue, baseTone } from '../domain/tts/accent';
import { isSoundSegment, speechTone, synthesisSignature } from '../domain/tts/segment';
import { irodoriLine, irodoriV5Line } from '../domain/tts/irodori-emoji';
import { irodoriDefaultVoice } from '../providers/tts/irodori';
import { qwen3DefaultVoice } from '../providers/tts/qwen3';
import { voicevoxDefaultVoice } from '../providers/tts/voicevox';
import { geminiDefaultVoice } from '../providers/tts/gemini';
import { elevenDefaultVoice } from '../providers/tts/eleven';
import { ensureElevenVoiceList } from './eleven-voices';
import { ensureLocalVoiceList } from './local-voices';
import { ensureGeminiVoiceList, geminiPersona } from './gemini-voices';
import { boundVoiceKey, OWN_ENGINE_NAME, ownVoiceEngine, ownVoices, type OwnVoiceEngine } from '../domain/tts/engine-voice';
import { allowedTtsText, ttsExcludeTerms, ttsSpokenText, ttsWithoutParentheticals } from '../domain/tts/filter';
import { isIrodoriV5, spokenWithVoiceTags, voiceTagMode, type VoiceTagLanguage } from '../domain/tts/voice-tags';
import { costumeVoiceOf, ttsCharacterGain, ttsNameKey, quoteWithNarration, ttsSegmentOwner, ttsSegmentRole, ttsWithNarration } from '../domain/tts/identity';
import { cueHint, cueHintAt, type CueHint } from '../domain/tts/cue-emoji';
import { cardVoiceAside, kindSource, voiceSlots } from '../domain/tts/default-slots';
import type { VoiceSlot } from '../core/tts-types';
import { TtsAudioCache } from '../storage/tts-cache';
import { TtsTranslationCache } from '../storage/tts-translations';
import { loadTtsData, ttsData, ttsVolumeOf, subscribeTts, updateTtsSettings } from '../storage/tts-store';
import { ensureTtsModule } from '../storage/tts-module';
import { resolveFishClone } from './fish-clones';
import { speechReady, synthesizeSpeech } from '../providers/tts/speech';
import { TtsHttpError } from '../providers/tts/http';
import { TtsPlayer } from '../providers/tts/player';
import { translateTts } from '../providers/tts/translation';
import { ensureTtsSpeakers, ttsSpeakerHints } from './tts-characters';
import type { TtsChatContext } from './tts-context';
import { clearTtsVoiceError, recordTtsVoiceError, TtsVoiceRecovery } from './tts-recovery';

/** tone / model: a preview's own base delivery and model (the character popup's unsaved fields). */
/**
 * What Fish is sent: the words inside parentheses too unless 「괄호 안의 말도 빼고 읽기」, then the omitted characters out.
 * `tags` (대사 중간 감정 태그): a [tag] in that language keeps its brackets whatever the omitted characters say.
 */
const spokenText = (text: string, settings: Pick<TtsSettings, 'omitCharacters' | 'omitParenText'>, tags: VoiceTagLanguage | null = null) => {
  const kept = settings.omitParenText ? ttsWithoutParentheticals(text) : text;
  return tags ? spokenWithVoiceTags(kept, settings.omitCharacters, tags) : ttsSpokenText(kept, settings.omitCharacters);
};
/** engine: whose voice a named `fishId` is (an audition of an Irodori voice); absent, a named voice is Fish's. */
export interface TtsRequest { segment: TtsSegment; context: TtsChatContext; messageId: string; sourceKey?: string; fishId?: string; gain?: number; tone?: string; model?: string; engine?: TtsSettings['engine'] }
/**
 * BGM·효과음 rows in the list. The sound runtime registers itself here, so TTS
 * never imports it (it already listens to TTS to lower the music).
 */
export interface TtsSoundCuePlayer {
  /** Shown in the list and playable from it. */
  listed(segment: TtsSegment): boolean;
  /** Played on its own while reading continues; otherwise reading steps over it. */
  automatic(segment: TtsSegment): boolean;
  /** A BGM row: resolves once the change has started (the music plays under the voice). */
  play(request: TtsRequest): Promise<void>;
  /**
   * An effect row as a clip. It plays through the voice player like a line: one
   * sound at a time, stopped by ■, shown on the bar, and reading goes on when it
   * ends. null: no effect fits the word.
   */
  effect(request: TtsRequest): Promise<{ bytes: ArrayBuffer; mime: string; volume: number } | null>;
  /** The effect marks in use, so a line that is only an effect gets no chat control. */
  marks?(): ReadonlyArray<{ open: string; close: string }>;
}
interface Prepared { request: TtsRequest; text: string; signature: string; fishId: string; gain: number; rate?: number; settings: TtsSettings; character?: TtsCharacter; language: string; tone: string }
export class OmniTtsRuntime {
  readonly player = new TtsPlayer();
  readonly cache = new TtsAudioCache();
  readonly queue = new TtsQueue<ArrayBuffer>();
  private translations = new TtsTranslationCache();
  private translating = new Map<string, Promise<string>>();
  private failedAudio = new Map<string, number>();
  private recovery = new TtsVoiceRecovery();
  private listeners = new Set<() => void>();
  private started?: Promise<void>;
  private subscribed = false;
  private changeTail: Promise<void> = Promise.resolve();
  private cacheBudget = 0;
  private scope = '';
  private intent = 0;
  private viewport = 0;
  private standalone = false;
  private sequence: TtsRequest[] = [];
  private messageSequence: TtsRequest[] = [];
  private readingSequence: TtsRequest[] = [];
  private sequenceIndex = -1;
  private moduleSignature = '';
  /** Tries left for a module write that failed (see changed). */
  private moduleRetries = 0;
  private settingsSignature = '';
  private sound?: TtsSoundCuePlayer;
  notice = '';
  stage = '';
  private tryingTimer: ReturnType<typeof setTimeout> | undefined;
  /** The emoji each speaker's last line went by, by chat and name (lineHint). null: looked for and none found. */
  private said = new Map<string, CueHint | null>();
  /**
   * 목소리를 정한 캐릭터도: the emoji a line of a character with a card is read by. Its own; else the nearest line
   * before it by the same speaker in the list it stands in (the lines are already cut and numbered: nothing is read
   * again); else what that speaker's last line went by (`said`); else, once for each speaker, their newest emoji in
   * the replies before. Without the note every line that carries no emoji would walk the replies again.
   */
  private lineHint(request: TtsRequest, batch: readonly TtsRequest[]): CueHint | null {
    if (!request.segment.speaker) return cueHint(request.segment.marks);
    const who = ttsNameKey(request.segment.speaker), key = JSON.stringify([request.context.scope, who]);
    const keep = (hint: CueHint | null): CueHint | null => { this.said.delete(key); this.said.set(key, hint); if (this.said.size > 200) this.said.delete(this.said.keys().next().value!); return hint; };
    for (const list of [batch, this.sequence, this.messageSequence, this.readingSequence]) {
      const at = list.findIndex(r => r.messageId === request.messageId && r.segment.id === request.segment.id);
      const hint = at < 0 ? null : cueHintAt(list.map(r => r.segment), at, ttsNameKey);
      if (hint) return keep(hint);
    }
    if (this.said.has(key)) return this.said.get(key) ?? null;
    return keep(ttsSpeakerHints(request.context, [request.segment.speaker], new Map()).get(who) ?? null);
  }
  /**
   * A sample is being tried (목소리 목록의 ▶): the lines read ahead wait (TtsQueue.hold) until nobody has tried one for
   * a while. One sample is followed by the next, so the wait outlasts the sample itself.
   */
  private trying(): void {
    this.queue.hold(true);
    clearTimeout(this.tryingTimer);
    this.tryingTimer = setTimeout(() => this.queue.hold(false), 20_000);
    (this.tryingTimer as { unref?: () => void }).unref?.();
  }
  /** What a sample still turning waits for, in words (ui2/lists-voice.ts says it after a few seconds). */
  get waitingFor(): string {
    const { active, waiting } = this.queue.status;
    return `${this.stage || '준비'} 중이에요 · 지금 만들고 있는 소리 ${active}개${waiting ? ` · 줄 서 있는 소리 ${waiting}개` : ''}`;
  }
  get current(): TtsRequest | undefined { return this.sequence[this.sequenceIndex]; }
  get list(): readonly TtsRequest[] { return this.messageSequence.filter(request => this.eligible(request)); }
  subscribe(callback: () => void): () => void { this.listeners.add(callback); return () => this.listeners.delete(callback); }
  private emit(): void { for (const callback of this.listeners) callback(); }
  report(error: unknown): void { this.notice = String((error as Error)?.message || error); this.emit(); }
  setSoundCues(player: TtsSoundCuePlayer): void { this.sound = player; this.emit(); this.refreshModule(); }
  /** The sound settings changed: the chat rules follow the effect marks. */
  private popupLines = false;
  setPopupLines(on: boolean): void {
    if (on === this.popupLines) return;
    this.popupLines = on;
    this.refreshModule();
  }
  refreshModule(): void { if (this.started) void this.synchronize().catch(error => this.report(error)); }
  async init(): Promise<void> {
    return this.started ||= (async () => {
      await loadTtsData();
      if (!this.subscribed) {
        subscribeTts(() => { void this.synchronize().catch(error => this.report(error)); });
        this.subscribed = true;
      }
      this.queue.onChange = () => this.emit();
      this.player.onChange = (_state, error) => { if (error) this.notice = error; this.emit(); };
      this.player.onEnded = () => { if (ttsData().settings.continuous && !this.standalone) void this.next(1, true); };
      await this.translations.init();
      await this.synchronize();
    })().catch(error => { this.started = undefined; throw error; });
  }
  private synchronize(): Promise<void> {
    const result = this.changeTail.catch(() => {}).then(() => this.changed());
    this.changeTail = result;
    return result;
  }
  private async changed(): Promise<void> {
    if (powerConfig().card.power===false) { this.viewport++; this.queue.cancelPending(); this.stop(); return; }
    const s = ttsData().settings;
    // Irodori's server makes one line at a time unless it was set up for more: requests past that only wait in its queue.
    const slots = s.engine === 'qwen3' ? s.qwen3.concurrency : s.engine === 'voicevox' ? s.voicevox.concurrency : s.engine === 'irodori' ? s.irodori.concurrency : s.engine === 'gemini' ? s.gemini.concurrency : s.engine === 'elevenlabs' ? s.eleven.concurrency : s.concurrency;
    this.queue.configure(slots, Math.min(s.background, slots));
    // The line playing keeps its own kind's level (a narration line, narration's): a level moved meanwhile is heard at once.
    this.player.configure(s.rate, ttsVolumeOf(s, this.current?.segment.kind));
    const generation = JSON.stringify([s.enabled, s.engine, s.irodori, { ...s.gemini, concurrency: 0 }, [s.eleven.key, s.eleven.model, s.eleven.stability], { ...s.qwen3, concurrency: 0 }, { ...s.voicevox, concurrency: 0 }, s.fish, s.translation, s.normalize, s.excludeText, s.skipChars, s.stripBrackets, s.omitCharacters, s.omitParenText, s.omitRegex, s.skipSymbolOnly, s.inlineTags]);
    if (generation !== this.settingsSignature) {
      this.failedAudio.clear();
      this.settingsSignature = generation; this.viewport++; this.queue.cancelPending(); this.stop();
    }
    if (!s.enabled) { this.stop(); this.queue.cancelPending(); }
    if (this.current && !this.eligible(this.current) && ['playing', 'loading', 'paused'].includes(this.player.status)) this.stop();
    this.emit();
    const silent = !s.enabled && this.popupLines;
    if (!s.enabled && !silent && !this.moduleSignature) return;
    const marks = this.sound?.marks?.() ?? [];
    const moduleKey = JSON.stringify([silent, s.enabled, s.hideName, s.hideTone, s.controlGutter, s.illustration, s.passageLine, s.excludeText, s.skipChars, s.skipSymbolOnly, s.cueEmoji, s.defaultOnly, s.hideEmoji, s.engine, s.irodori.version, s.inlineTags, voiceTagMode(s), s.cueNote, marks]);
    // The module not written (Risu still asking for permission, its first write refused) no longer keeps the cache from
    // being set up: the voices worked only after a restart. It is tried again a little later, a few times.
    let moduleFailed: unknown = null;
    if (moduleKey !== this.moduleSignature) {
      try { await ensureTtsModule(s, marks, silent); this.moduleSignature = moduleKey; this.moduleRetries = 0; }
      catch (error) { moduleFailed = error; }
    }
    if (s.enabled && this.cacheBudget !== s.cacheMb) { await this.cache.configure(s.cacheMb); this.cacheBudget = s.cacheMb; }
    if (moduleFailed) {
      if (this.moduleRetries++ < 3) setTimeout(() => { void this.changed().catch(() => {}); }, 4000 * this.moduleRetries);
      throw moduleFailed;
    }
  }
  /** The bot of the chat last read here ('' before one): music is picked by it without reading the bot again. */
  get botId(): string { try { return String((JSON.parse(this.scope || '[]') as unknown[])[0] || ''); } catch { return ''; } }
  setContext(context: TtsChatContext): void {
    if (this.scope === context.scope) return;
    this.scope = context.scope; this.viewport++; this.stop(); this.sequence = []; this.messageSequence = []; this.readingSequence = []; this.sequenceIndex = -1; this.queue.cancelPending();
  }
  reading(requests:TtsRequest[]):void {
    this.readingSequence=requests;
    if(this.player.status==='playing'||this.player.status==='loading'||this.player.status==='paused')return;
    const current=this.current,index=requests.findIndex(r=>r.messageId===current?.messageId&&r.segment.id===current.segment.id&&this.eligible(r));
    const next=index>=0?index:requests.findIndex(r=>this.eligible(r));
    const changed=this.sequenceIndex!==next||JSON.stringify(this.messageSequence.map(r=>[r.messageId,r.segment.id,r.segment.text]))!==JSON.stringify(requests.map(r=>[r.messageId,r.segment.id,r.segment.text]));
    this.sequence=requests;this.sequenceIndex=next;this.messageSequence=requests;this.standalone=false;
    if(changed)this.emit();
  }
  async power(enabled: boolean): Promise<void> {
    if (!enabled) { this.viewport++; this.stop(); this.queue.cancelPending(); }
    await updateTtsSettings({ enabled });
    await this.synchronize();
  }
  stop(): void { this.intent++; this.queue.cancelWaitingPlayback(); this.player.stop(); }
  reservePlayback(): number { this.stop(); return this.intent; }
  playbackReserved(reservation: number): boolean { return reservation === this.intent && ttsData().settings.enabled; }
  pause(): void { this.intent++; this.queue.cancelWaitingPlayback(); this.player.pause(); }
  async clearCache(): Promise<void> { this.viewport++; this.queue.cancelPending(); await this.cache.clear(); await this.translations.clear(); this.emit(); }
  private eligible(request: TtsRequest): boolean {
    if (isSoundSegment(request.segment)) return !!this.sound?.listed(request.segment);
    const s = ttsData().settings;
    return (!ttsWithNarration(request.segment, quoteWithNarration(s)) || s.narration) && allowedTtsText(request.segment.text, ttsExcludeTerms(s.excludeText), s.skipChars, s.skipSymbolOnly);
  }
  async play(requests: TtsRequest[], index: number, reservation?: number): Promise<void> {
    await this.init();
    if (reservation !== undefined && reservation !== this.intent) return;
    if (powerConfig().card.power===false || !ttsData().settings.enabled) return;
    const request = requests[index];
    if (!request || !this.eligible(request)) return;
    this.setContext(request.context);
    if (isSoundSegment(request.segment)) { await this.playCue(requests, index); return; }
    const key = JSON.stringify([request.context.scope, request.messageId, request.segment.id, request.segment.text, request.fishId]);
    if (this.player.key === key && ['playing', 'loading'].includes(this.player.status)) return;
    this.stop();
    const ticket = this.intent;
    this.sequence = requests; this.sequenceIndex = index;
    if (request.segment.kind === 'dialogue' || request.segment.kind === 'narration') this.messageSequence = requests;
    this.standalone = request.segment.kind === 'audition';
    if (this.standalone) this.trying();
    this.notice = '';
    const valid =() => ticket === this.intent && request.context.scope === this.scope && ttsData().settings.enabled && this.eligible(request);
    // 생각 에코: a thought (`이름: '생각'`, a nameless `'혼잣말'`) rings; the same audio, laid over as it plays.
    this.player.echo(request.segment.thought || request.segment.monologue ? ttsData().settings.thoughtEcho : 'off');
    await this.player.play(key, async () => {
      const prepared = await this.prepare([request], valid);
      if (!valid() || !prepared[0]) throw new Error('재생 요청이 변경되었습니다.');
      this.player.configure(prepared[0].rate ?? ttsData().settings.rate, ttsVolumeOf(ttsData().settings, request.segment.kind), prepared[0].gain);
      // A sample (목소리 목록의 ▶) goes to the very front of the line, before a line being played (TtsQueue.request).
      return this.audio(prepared[0], request.segment.kind === 'audition' ? -1 : 0, valid);
    });
  }
  /** Audio already in hand (a designed Irodori voice, heard before it is kept), through the same player and ■. */
  async playBytes(key: string, bytes: ArrayBuffer): Promise<void> {
    await this.init();
    if (powerConfig().card.power === false) return;
    this.stop();
    this.standalone = true; this.notice = '';
    this.player.configure(1, ttsData().settings.volume, 0);
    this.player.echo('off');
    await this.player.play(key, async () => bytes);
  }
  /** An effect from its chat ▶: like tapping a line, it takes over from whatever is playing. */
  async playEffect(requests: TtsRequest[], index: number): Promise<boolean> {
    await this.init();
    const request = requests[index];
    if (powerConfig().card.power === false || !request || request.segment.kind !== 'sfx' || !this.sound) return false;
    this.setContext(request.context);
    return this.effect(requests, index);
  }
  private async effect(requests: TtsRequest[], index: number): Promise<boolean> {
    const request = requests[index]!;
    this.stop();
    const ticket = this.intent;
    this.sequence = requests; this.sequenceIndex = index; this.messageSequence = requests; this.standalone = false; this.notice = '';
    const clip = this.sound!.effect(request).catch(error => { this.report(error); return null; });
    let missing = false;
    await this.player.play(JSON.stringify(['sfx', request.context.scope, request.messageId, request.segment.id, request.segment.text]), async () => {
      const found = await clip;
      if (ticket !== this.intent) throw new Error('재생 요청이 변경되었습니다.');
      // Stopping first keeps the player quiet: no effect is not a playback error.
      if (!found) { missing = true; this.player.stop(); throw new Error('no effect'); }
      this.player.configure(1, found.volume, 0);
      return found;
    }, 0);
    if (!missing || ticket !== this.intent) return !missing;
    if (!this.notice) this.report(new Error(`「${request.segment.text}」에 맞는 효과음이 없습니다. 효과음 용어집에서 지정해 주세요.`));
    // Reading goes on as if it had played.
    if (ttsData().settings.enabled && ttsData().settings.continuous) await this.next(1, true);
    return false;
  }
  private async playCue(requests: TtsRequest[], index: number): Promise<void> {
    if (requests[index]?.segment.kind === 'sfx') { await this.effect(requests, index); return; }
    this.stop();
    const ticket = this.intent;
    this.sequence = requests; this.sequenceIndex = index; this.messageSequence = requests; this.standalone = false; this.notice = '';
    this.emit();
    try { await this.sound!.play(requests[index]!); }
    catch (error) { this.report(error); }
    if (ticket === this.intent && ttsData().settings.continuous) await this.next(1, true);
  }
  async replay(reservation?: number): Promise<void> {
    const requests=this.readingSequence.length?this.readingSequence:this.sequence;
    const current=requests.findIndex(r=>r.messageId===this.current?.messageId&&r.segment.id===this.current.segment.id);
    const index=current>=0&&this.eligible(requests[current])?current:requests.findIndex(r=>this.eligible(r));
    if(index<0){this.report(new Error('현재 화면에 재생할 대사가 없습니다.'));return;}
    await this.play(requests,index,reservation);
  }
  /** Asks Fish for a new take of the current line instead of the cached clip. */
  async regenerate(): Promise<void> {
    if (powerConfig().card.power === false) return;
    const requests = this.sequence.length ? this.sequence : this.readingSequence;
    const index = this.sequence.length ? this.sequenceIndex : requests.findIndex(r => this.eligible(r));
    const request = requests[index];
    if (!request || !this.eligible(request) || isSoundSegment(request.segment)) { this.report(new Error('다시 만들 대사가 없습니다. 목록에서 대사 줄을 먼저 골라 주세요.')); return; }
    this.stop();
    const ticket = this.intent;
    const prepared = await this.prepare([request], () => ticket === this.intent && ttsData().settings.enabled);
    if (ticket !== this.intent || !prepared[0]) return;
    this.failedAudio.delete(prepared[0].signature);
    await this.cache.remove(prepared[0].signature);
    if (ticket !== this.intent) return;
    await this.play(requests, index, ticket);
  }
  /** `reading`: continuous reading moved on by itself, so cues that only play on a tap are stepped over. */
  async next(delta: number, reading = false): Promise<void> {
    let index = this.sequenceIndex + delta;
    const skip = (r: TtsRequest) => !this.eligible(r) || (reading && isSoundSegment(r.segment) && !this.sound?.automatic(r.segment));
    while (index >= 0 && index < this.sequence.length && skip(this.sequence[index])) index += delta;
    if (index >= 0 && index < this.sequence.length) await this.play(this.sequence, index);
  }
  private async prepare(requests: TtsRequest[], valid: () => boolean): Promise<Prepared[]> {
    if (!requests.length || !valid()) return [];
    const context = requests[0].context;
    this.stage = '화자 확인'; this.emit();
    // An engine of presets (Irodori, Gemini) with none: every line speaks with the settings' one voice, so nobody needs
    // a voice chosen.
    const current = ttsData().settings.engine, irodori = ownVoiceEngine(current);
    // Gemini's catalog, once, behind: the thirty prebuilt voices are all a cast has until it is read.
    if (current === 'gemini') void ensureGeminiVoiceList();
    // ElevenLabs's own voices the same way: until they are read there is none to give a cast. With no default voice
    // either there is none to speak with at all, so the very first line waits for the list (its first voice then speaks).
    if (current === 'elevenlabs') { const listed = ensureElevenVoiceList(); if (!ttsData().elevenVoices.length && !ttsData().settings.eleven.voice.trim()) await listed; if (!valid()) return []; }
    // The local engines' lists, read from their servers the first time (VOICEVOX has no voice of its own to wait with).
    if (current === 'qwen3' || current === 'voicevox') { const listed = ensureLocalVoiceList(current); if (current === 'voicevox' && !ttsData().settings.voicevox.voice.trim()) await listed; if (!valid()) return []; }
    const presetsOf = (engine: OwnVoiceEngine) => ownVoices(ttsData(), engine);
    const speaking = irodori && !presetsOf(current).length ? [] : requests.filter(r => !r.fishId && r.segment.speaker);
    // 첫 대사 이모지: the emoji a speaker's line opened with tell a new voice's gender and age.
    const marks = new Map(speaking.flatMap(r => r.segment.marks ? [[r.segment.speaker, r.segment.marks] as const] : []));
    const chosen = ensureTtsSpeakers(context, speaking.map(r => r.segment.speaker), valid, [...new Set(speaking.map(r => r.messageId))], marks);
    // A pick that fails leaves an Irodori line its default voice: reported, never a reason to stay silent.
    await (irodori ? chosen.catch(error => this.report(error)) : chosen);
    if (!valid()) return [];
    const settings = JSON.parse(JSON.stringify(ttsData().settings)) as TtsSettings;
    // 기본 목소리만 쓰기: the default is the voice of the speaker's kind (48 of them), before their gender's.
    const kinds = settings.defaultOnly === true;
    // Someone named with no card (알아서 정해 주기 off): their first cue's emoji, from this reply or the ones before, so
    // every line of theirs is the same voice and not only the one that carried the emoji.
    // (A card passed by under 목소리를 정한 캐릭터도 goes by each line's own emoji instead: lineHint.)
    const unsaid = (segment: TtsSegment): boolean => !ttsSegmentOwner(segment, ttsData().characters, context.rosterScope);
    const cardless = kinds || settings.cueEmoji ? [...new Set(requests.filter(r => r.segment.speaker && !ttsSegmentRole(r.segment) && unsaid(r.segment)).map(r => r.segment.speaker))] : [];
    const loose = cardless.length ? ttsSpeakerHints(context, cardless, marks) : new Map<string, ReturnType<typeof cueHint>>();
    // What a line is translated into, and through what: asked here for 기본 억양's 자동, and below to translate.
    const japaneseOnly = (engine: TtsSettings['engine']) => engine === 'irodori' || engine === 'voicevox';
    const targetOf = (engine: TtsSettings['engine'], language: string, segment: TtsSegment) => japaneseOnly(engine) ? 'ja' : language || ttsTargetLanguage(segment, settings);
    const providerOf = (engine: TtsSettings['engine'], language: string): TtsSettings['translation']['provider'] => settings.translation.provider === 'off' && (japaneseOnly(engine) || (language && language !== 'original')) ? 'google-free' : settings.translation.provider;
    const prepared = requests.flatMap(request => {
      // Narration, unnamed illustration lines and monologues use their role cards (the bot's own, or the global one).
      const character = ttsSegmentOwner(request.segment, ttsData().characters, context.rosterScope);
      const role = ttsSegmentRole(request.segment);
      const voiceKey = role === 'narrator' ? character?.voiceKey || settings.narrationVoice : character?.voiceKey;
      const voice = ttsData().voices.find(v => v.key === voiceKey);
      // A voice named outright (a Fish voice auditioned in the library) is Fish's whatever engine is chosen, unless
      // the request says whose it is. Otherwise Irodori speaks with the card's preset, else the settings' default voice.
      const own = request.engine ? ownVoiceEngine(request.engine) : irodori && !request.fishId;
      const ownEngine: OwnVoiceEngine = request.engine && ownVoiceEngine(request.engine) ? request.engine : ownVoiceEngine(current) ? current : 'irodori';
      // 목소리를 정한 캐릭터도: this line would pass its card's voice by, where a default voice is there to read it (below).
      const wish = cardVoiceAside(settings, { card: !!character, role: !!role, named: !!request.fishId, audition: request.segment.kind === 'audition' });
      // 기본 목소리: a card with no voice of its own speaks with the default of its gender (a man's, else a woman's), then the engine's own.
      // With no card, the emoji say who it is: a nameless extra's own (`👩🥺: "대사"`), a named one's first cue's.
      // A card passed by: the line's own emoji, else the ones that speaker last had.
      const hint = role || (character && !wish) ? null : character ? this.lineHint(request, requests) : request.segment.speaker ? loose.get(ttsNameKey(request.segment.speaker)) ?? cueHint(request.segment.marks) : cueHint(request.segment.marks);
      const kind = kindSource(character, hint, wish);
      const tries = voiceSlots(kind.gender, kind.tags, kinds && !role);
      const bySlot = (engine: TtsSettings['engine']): [string, VoiceSlot | undefined] => {
        const list = engine === 'fish' ? ttsData().voices : presetsOf(engine as OwnVoiceEngine);
        for (const slot of tries) { const key = settings.defaultVoices?.[engine]?.[slot], id = key ? list.find(v => v.key === key)?.fishId || '' : ''; if (id) return [id, slot]; }
        return ['', undefined];
      };
      const byGender = (engine: TtsSettings['engine']): string => bySlot(engine)[0];
      // A line read by a default voice reads as that slot says, where the card said nothing.
      const [slotVoice, slotUsed] = bySlot(own ? ownEngine : 'fish');
      // With no default voice to take its place (the kind's slot and the gender's both empty), the card's own voice
      // reads on: the switch never leaves a character who has a voice silent.
      const aside = wish && !!slotVoice;
      // 코스튬에 따라 음성 변경: a line naming a costume given its own voice speaks with it; every other, with the card's.
      const worn = aside ? '' : costumeVoiceOf(character, request.segment);
      const presetKey = character && !aside ? boundVoiceKey(character, ownEngine) : '';
      const preset = own && !request.fishId && presetKey ? presetsOf(ownEngine).find(v => v.key === presetKey) : undefined;
      const fallback = byGender(ownEngine) || (ownEngine === 'gemini' ? geminiDefaultVoice(settings) : ownEngine === 'elevenlabs' ? elevenDefaultVoice(settings) : ownEngine === 'qwen3' ? qwen3DefaultVoice(settings) : ownEngine === 'voicevox' ? voicevoxDefaultVoice(settings) : irodoriDefaultVoice(settings));
      const mine = own ? (request.fishId || preset?.fishId || '').trim() : request.fishId || worn || (aside ? '' : character?.fishId || voice?.fishId) || '';
      const fishId = mine || (own ? fallback : byGender('fish'));
      const slot = !mine && !role && fishId && slotUsed && fishId === slotVoice ? settings.defaultVoiceStyle?.[slotUsed] : undefined;
      // A costume's voice that fails is not replaced by another for the whole card; nor is a default voice read in the card's place.
      const recoverable = !own && !request.fishId && !worn && !aside && character && request.segment.kind !== 'audition' && !role;
      // The speaker's own base delivery and model, else the settings' ones.
      const word = (value: unknown) => typeof value === 'string' ? value.trim() : '';
      const model = word(request.model) || word(character?.model) || word(slot?.model), language = (character?.language || slot?.language || '').trim();
      const engine: TtsSettings['engine'] = own ? ownEngine : 'fish';
      // 기본 억양: the accent chosen (자동: the language this line is translated into, none when it is read as written), then the cues typed.
      const into = settings.toneAccent === 'auto' && request.segment.kind !== 'audition' && providerOf(engine, language) !== 'off' ? targetOf(engine, language, request.segment) : '';
      const base = word(request.tone) || word(character?.tone) || baseTone(accentCue(settings.toneAccent, into === 'original' ? '' : into), settings.tone);
      const voiceSettings = model || engine !== settings.engine ? { ...settings, engine, fish: model ? { ...settings.fish, model } : settings.fish } : settings;
      // 대사 중간 감정 태그: the voice is in the line; the cue's parentheses chose only the face. The card's own base
      // delivery still goes along, as it is the character's and not the line's.
      const tags = voiceTagMode(voiceSettings);
      return fishId ? [{ request, text: spokenText(request.segment.spoken ?? request.segment.text, settings, tags), signature: '', fishId, gain: request.gain ?? (character && !aside ? ttsCharacterGain(character) : 0), rate: character?.rate ?? slot?.rate, settings: voiceSettings, language, tone: [engine === 'gemini' && settings.gemini.persona ? geminiPersona(character ?? undefined, fishId) : '', speechTone(tags ? '' : request.segment.tone, base)].filter(Boolean).join('; '), character: recoverable ? JSON.parse(JSON.stringify(character)) as TtsCharacter : undefined }] : [];
    });
    if (!prepared.length) throw new Error(irodori ? `TTS 모델 설정에서 ${ownVoiceEngine(current) ? OWN_ENGINE_NAME[current] : 'Irodori'} 목소리를 먼저 골라 주세요.` : '캐릭터 또는 나레이션 음성을 먼저 지정해 주세요.');
    const missing: Prepared[] = [];
    // A character's own language wins over the setting; with translation OFF
    // it still translates through the key-free Google service.
    // Irodori reads Japanese only: its lines, narration too, go out in Japanese whatever the language settings say,
    // through the key-free Google service when translation is off.
    // VOICEVOX reads Japanese only as well (without Irodori's voice emoji).
    const japanese = (p: Prepared) => japaneseOnly(p.settings.engine);
    const target = (p: Prepared) => targetOf(p.settings.engine, p.language, p.request.segment);
    const provider = (p: Prepared): TtsSettings['translation']['provider'] => settings.translation.provider === 'off' && (japanese(p) || (p.language && p.language !== 'original')) ? 'google-free' : settings.translation.provider;
    const cacheKey = (p: Prepared) => JSON.stringify([provider(p), target(p), settings.translation.url, settings.translation.llm.source, settings.translation.llm.endpoint, settings.translation.llm.model, p.request.segment.speaker, p.request.segment.tone, p.text, ...(isIrodoriV5(p.settings) ? ['irodori-v5'] : [])]);
    for (const p of prepared) {
      if (p.request.segment.kind === 'audition' || provider(p) === 'off' || target(p) === 'original') continue;
      const text = this.translations.get(cacheKey(p));
      if (text !== undefined) p.text = text; else missing.push(p);
    }
    if (missing.length) {
      this.stage = '번역'; this.emit();
      const fresh = [...new Map(missing.filter(p=>!this.translating.has(cacheKey(p))).map(p=>[cacheKey(p),p])).values()];
      // Narration may have its own target language, so batch per language.
      for (const route of new Set(fresh.map(p => JSON.stringify([provider(p), target(p)])))) {
        const [via, language] = JSON.parse(route) as [TtsSettings['translation']['provider'], string];
        const group = fresh.filter(p => provider(p) === via && target(p) === language);
        const batch = translateTts(group.map(p=>({...p.request.segment,text:p.request.segment.spoken??p.request.segment.text})),{ ...settings, translation: { ...settings.translation, provider: via, language } },voiceTagMode(settings));
        group.forEach((p,i)=>{const key=cacheKey(p), row=batch.then(values=>values[i]);this.translating.set(key,row);void row.finally(()=>{if(this.translating.get(key)===row)this.translating.delete(key);}).catch(()=>{});});
      }
      const translated=await Promise.all(missing.map(p=>this.translating.get(cacheKey(p))!));
      if (!valid()) return [];
      missing.forEach((p,i)=>{this.translations.put(cacheKey(p),translated[i]);p.text=translated[i];});
      void this.translations.flush().catch(error => this.report(error));
    }
    for (const p of prepared) {
      p.text = spokenText(p.text, settings, voiceTagMode(p.settings));
      // Irodori: its voice emoji in the form it knows, through the translation too; every other emoji out; a line
      // still written for Fish gives its delivery as the nearest emoji. An audition is said as it is.
      if (p.settings.engine === 'irodori' && p.request.segment.kind !== 'audition') {
        p.text = isIrodoriV5(p.settings) ? irodoriV5Line(p.text)
          : irodoriLine(p.request.segment.spoken ?? p.request.segment.text, p.text, p.request.segment.tone);
      }
      p.signature = synthesisSignature(p.text, p.tone, p.fishId, p.settings);
    }
    return prepared;
  }
  private async audio(p: Prepared, priority: number, valid: () => boolean, canRecover = true): Promise<ArrayBuffer> {
    const cached = await this.cache.get(p.signature);
    if (cached) return cached;
    if (!valid()) throw new Error('TTS 요청이 변경되었습니다.');
    if (priority > 0 && (this.failedAudio.get(p.signature) || 0) > Date.now() - 30_000) throw new Error('음성 생성 재시도 대기 중입니다.');
    const generation = this.cache.generation;
    try { return await this.queue.request(p.signature, async () => {
      const again = await this.cache.get(p.signature); if (again) return again;
      if (!ttsData().settings.enabled) throw new Error('TTS가 꺼져 있습니다.');
      this.stage = canRecover ? '음성 생성' : '대체 음성 생성'; this.emit();
      let bytes: ArrayBuffer;
      try { bytes = await synthesizeSpeech(p.text, p.tone, await resolveFishClone(p.settings, p.fishId), p.settings); }
      catch (error) {
        this.failedAudio.set(p.signature, Date.now());
        if (this.failedAudio.size > 100) this.failedAudio.delete(this.failedAudio.keys().next().value!);
        // The error record is a Fish voice's (the library marks it); an Irodori failure is the server's.
        if (error instanceof TtsHttpError && error.status && p.settings.engine === 'fish') await recordTtsVoiceError(p.fishId, error.status);
        throw error;
      }
      this.failedAudio.delete(p.signature);
      // Real audio came back: an earlier error notice and this voice's error record no longer apply.
      if (p.settings.engine === 'fish') void clearTtsVoiceError(p.fishId).catch(error => this.report(error));
      if (this.notice) { this.notice = ''; this.emit(); }
      // Publish bytes immediately; persistent storage must not hold a Fish slot
      // or delay playback. The cache exposes pending writes for deduplication.
      const speaker = p.request.segment.kind === 'dialogue' ? p.request.segment.speaker?.trim() : undefined;
      void this.cache.put(p.signature, bytes, generation, speaker).catch(error => this.report(error));
      return bytes;
    }, priority); }
    catch (error) {
      if (!canRecover || !(error instanceof TtsHttpError) || error.status !== 400 || !p.character || p.character.fixed || !valid()) throw error;
      // Bytes can be shared across characters, but their replacement choices
      // and cancellation intents cannot. Release the original queue slot first.
      this.stage = '대체 음성 선택'; this.emit();
      const fishId = await this.recovery.select(p.character, p.fishId, p.settings, valid);
      if (!fishId || !valid()) throw error;
      const signature = synthesisSignature(p.text, p.tone, fishId, p.settings);
      return this.audio({ ...p, fishId, signature }, priority, valid, false);
    }
  }
  /**
   * The reader stepped on (옴니 뷰어): lines being readied ahead that have not started are let go, and the ones being
   * prepared stop. Their turn comes again when the reader rests on a line (prefetch); meanwhile none of them is in
   * front of the line stepped to, and none of their work lands between two steps.
   */
  holdAhead(): void { this.viewport++; this.queue.retainBackground(new Set()); }
  /**
   * 옴니 뷰어 open: a slot is kept for the line being heard (where there is more than one), so lines made ahead never
   * hold them all and the line the reader steps to starts at once, not behind a whole other line. The chat's own
   * reading ahead keeps every slot, as it always had.
   */
  keepSlot(on: boolean): void { this.queue.reserve(on ? 1 : 0); }
  async prefetch(requests: TtsRequest[]): Promise<void> {
    await this.init();
    const s = ttsData().settings;
    // Either route can voice ahead; only Fish's own key was checked before, so OpenRouter never prefetched.
    if (powerConfig().card.power === false || !s.enabled || !speechReady(s)) return;
    if (!s.prefetch || !requests.length) { this.viewport++; this.queue.retainBackground(new Set()); return; }
    this.setContext(requests[0].context);
    const ticket = ++this.viewport;
    this.queue.retainBackground(new Set());
    const valid = () => ticket === this.viewport && ttsData().settings.enabled;
    try {
      const selected = requests.filter(r => this.eligible(r) && !isSoundSegment(r.segment)).slice(0, s.prefetch);
      const ready: TtsRequest[] = [], unassigned: TtsRequest[] = [];
      for (const request of selected) {
        const character = ttsSegmentOwner(request.segment, ttsData().characters, request.context.rosterScope);
        const voiceKey = ttsSegmentRole(request.segment) === 'narrator' ? character?.voiceKey || s.narrationVoice : character?.voiceKey;
        const assigned = ownVoiceEngine(s.engine) || request.fishId || character?.fishId || ttsData().voices.find(v => v.key === voiceKey)?.fishId;
        (assigned ? ready : unassigned).push(request);
      }
      // Preparing unknown speakers can take a model round trip; known voices
      // are independent and should start warming the cache during that call.
      await Promise.all([ready, unassigned].filter(group => group.length).map(async group => {
        const prepared = await this.prepare(group, valid);
        if (!valid()) return;
        prepared.forEach(p => { if (this.cache.has(p.signature)) return; void this.audio(p, selected.indexOf(p.request) + 1, valid).catch(error => { if (valid()) this.report(error); }); });
      }));
    } catch (error) { if (valid()) this.report(error); }
  }
}
export function ttsTargetLanguage(segment: Pick<TtsSegment, 'kind'>, settings: Pick<TtsSettings, 'translation'>): string {
  void segment;
  return settings.translation.language;
}
export const omniTts = new OmniTtsRuntime();
