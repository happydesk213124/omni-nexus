import { getConfig as powerConfig, onConfigChange as onPowerChange } from '../services/context';
import { popupEnabled } from '../services/emotion-popup-settings';
import { loadEmotionData, subscribeEmotion } from '../storage/emotion-store';
import { loadFolderData, onFolderDataChange } from '../storage/folder-data';
import { createEmotionPopup } from './emotion-popup';
import { risuHost } from '../core/host';
import { uuid } from '../core/util/text';
import { sleep } from '../core/util/async';
import { ttsData, subscribeTts } from '../storage/tts-store';
import { omniTts, type TtsRequest } from '../services/tts-runtime';
import { currentTtsContext, noteChatChanged, onStreamLine, replyStreamingNow, streamProgress, type TtsChatContext } from '../services/tts-context';
import { addChatOutputListener, removeChatOutputListener } from '../services/chat-output';
import { parseTtsMessage, compactHash, cueLineKey, isSoundSegment, type TtsSoundCues } from '../domain/tts/segment';
import { soundData, soundReady, subscribeSound } from '../storage/sound-store';
import { omniSound } from '../services/sound-runtime';
import { ttsExcludeTerms } from '../domain/tts/filter';
import { isButtonNumber, matchTtsAnchors, numberedAll, soundAnchors, ttsAnchorNumbers, ttsAnchorTexts, ttsComparable } from '../domain/tts/anchors';
import { quoteWithNarration, ttsWithNarration } from '../domain/tts/identity';
import { settledWhileStreaming } from '../domain/tts/streaming';
import { revealSegments } from '../domain/tts/base64-words';
import { namedCostumes } from '../domain/tts/costume-cue';
import { costumesOf, refreshCostumeNames } from '../services/costume-names';
import { loadViewerPrefs, viewerPrefs } from '../storage/viewer-prefs';
import { TTS_NARRATION_OFF_CSS, TTS_QUOTE_OFF_CSS, ttsStateCss, type ControlState } from '../domain/tts/module';
import { soundStateCss } from '../domain/sound/module';
import { BUTTON_NUMBER } from '../domain/inray-display';
import { illustrationTtsRequests } from '../services/tts-illustration';
import { onHostScreenChange, omniWindowUp, chatCovered, focusTaps, noteFocusTap, onViewerUncovered, viewerCovering } from '../services/viewer-presence';
import { chatChanges } from './chat-changes';
import { bindChat, directInput, sharedChatInput, listenAt, watchChatContent, refreshChatButtons } from '../services/host-input';
import { safeArray, hitHost, hostAttributes, releaseHost, type HostPoint } from './host-utils';
import { withTtsAudio } from './activation';
import { installTtsViewer } from './host-viewer';

const dialogueOn = () => ttsData().settings.enabled || popupEnabled();
interface Binding { node: SafeElement; play:(previewOnly?:boolean)=>Promise<void>; chips: {node:SafeElement;play:()=>Promise<void>;stop?:()=>Promise<void>}[]; message: number; messageId: string; line: string; source: string; illustration: boolean; narration: boolean; quote?: boolean; dead?: boolean; hidden?: boolean; styled?: boolean; state?: string; sound?: boolean; effect?: boolean; n?: string }
/**
 * Where a button is on the page with no node held for it: its message, and the number Risu's rule gave it
 * (inray-display.ts `buttonNumber`). A reply streaming in is drawn again with every chunk, each button a new node,
 * and the same line has the same number each time.
 */
interface Place { message: number; n: string }
/** What a tap plays; `illustration`: played whatever 「눌러서 재생」 says (a picture's lines, ♪ and ▶). */
interface Row { key: string; play: (previewOnly?:boolean) => Promise<void>; illustration: boolean }
const placeKey = (messageId: string, line: string) => `${messageId}\t${line}`;
const placeSelector = (place: Place) => `.risu-chat[data-chat-index="${place.message}"] [${BUTTON_NUMBER}="${place.n}"]`;
const chatIndexOf = (html: string) => Number(/\bdata-chat-index="(-?\d+)"/.exec(html.slice(0, html.indexOf('>') + 1))?.[1] ?? NaN);
/** BGM markers and effect words become rows of their own while that sound is on. */
function soundCues(): TtsSoundCues | undefined {
  if (!soundReady()) return undefined;
  const s = soundData().settings;
  return s.bgmEnabled || s.sfxEnabled ? { bgm: s.bgmEnabled, sfxRules: s.sfxEnabled ? s.sfxRules : [], storySpan: s.sfxStorySpan } : undefined;
}
const soundOn = () => !!soundCues();
/** Messages a scan reads at once: their calls cross the bridge back to back, a wave never holding Risu long. */
const SCAN_WAVE = 8;
const STREAM_LINE_MS = 200;
function requests(context: TtsChatContext, index: number): TtsRequest[] {
  const message = context.messages[index]; if (!message || message.role !== 'char') return [];
  const source = String(message.data || '');
  // A cue that named a costume by its name (하린_melony_form) is that person in that costume: the names are read ahead.
  // Not while a reply is written: the read (the rosters, off the modules or the bot) came due every 30 s in the
  // middle of it. A costume a cast block registers then is read at once by the block itself (inline-cast.ts).
  if (!replyStreamingNow()) void refreshCostumeNames(context.characterId, context.rosterScope);
  const segments = namedCostumes(parseTtsMessage(source,ttsExcludeTerms(ttsData().settings.excludeText),ttsData().settings.skipChars,ttsData().settings.skipSymbolOnly,soundCues()), costumesOf(context.rosterScope, context.characterId));
  // risu64 난독 (a switch of 옴니 뷰어's): the hidden words are read as words; the line is still matched as the chat shows it.
  return (viewerPrefs().revealBase64 ? revealSegments(segments) : segments).map(segment => ({ context, messageId:String(message.chatId || message.id || `${index}:${compactHash(source)}`), sourceKey:cueLineKey(source.slice(segment.start,segment.end)), segment }));
}
function findLine(list: TtsRequest[], key: string, line: string): number {
  if (!key) return list.findIndex(r => r.segment.id === line);
  const exactIndex = list.findIndex(r => r.segment.id === line && r.sourceKey === key);
  return exactIndex >= 0 ? exactIndex : list.findIndex(r => r.sourceKey === key);
}
let installed = false;
/**
 * The chat is watched only while TTS or BGM·효과음 is on.
 *
 * It was watched from every start, whatever the switches: a mutation watcher over the whole chat screen (Risu wraps
 * every node of every change for it, and a streaming reply changes with each chunk), listeners for every click,
 * scroll, mouseover and pointer move on the page, the TTS window with its own listeners and timers, all to find
 * each time that nothing was switched on. The standard chat now uses one
 * input surface. Only compatibility layouts need the old content observer.
 */
export async function installTtsHost(): Promise<void> {
  if (installed) return;
  const host = risuHost(); if (!host?.getRootDocument || !host.createMutationObserver) return;
  // What is switched on is in the two stores: read before anything is asked of the page.
  await omniTts.init(); await omniSound.init().catch(error => console.warn('OmniSound', error));
  if ((await loadEmotionData().catch(() => null))?.settings.popup) await loadFolderData();
  installed = true;
  let mounted: (() => Promise<void>) | null = null, unloaded = false, tail: Promise<void> = Promise.resolve();
  const sync = (): Promise<void> => tail = tail.catch(() => {}).then(async () => {
    const powered = !unloaded && powerConfig().card.power !== false;
    if (!unloaded) omniTts.setPopupLines(powered && popupEnabled());
    const wanted = powered && (dialogueOn() || soundOn());
    if (wanted === !!mounted) return;
    if (mounted) { const dispose = mounted; mounted = null; await dispose(); return; }
    mounted = await mountTtsHost(host);
  });
  const failed = (error: unknown) => console.warn('OmniTTS host', error);
  const changed = () => { void sync().catch(failed); };
  const stops = [onPowerChange(changed),subscribeTts(changed), subscribeSound(changed), subscribeEmotion(changed), onFolderDataChange(changed)];
  await sync();
  if (host.onUnload) await host.onUnload(async () => { unloaded = true; installed = false; for (const stop of stops) stop(); await sync().catch(failed); });
}
async function mountTtsHost(host: NonNullable<ReturnType<typeof risuHost>>): Promise<(() => Promise<void>) | null> {
  const doc = await host.getRootDocument!(); if (!doc) return null;
  // Read by every reply's lines (risu64 난독), not only once the viewer has opened.
  await loadViewerPrefs().catch(() => null);
  let flash = (_message: string) => {};
  const bindings = new Map<string,Binding>(); let timer: ReturnType<typeof setTimeout> | undefined, scanTask: Promise<void> | undefined, again = false, lastScope = '', lastPrefetch = '', disposed=false, inputEpoch=0, hovered='', bootAttempts=0;
  // Lines a module control is actually shown for; status panels other modules
  // turned into markup never get a control and so never join the playlist.
  const changes = chatChanges();
  let liveIndex = -1, pictureDue = false;
  const anchored = new Map<number,TtsRequest[]>();
  let visibilityTail: Promise<void> = Promise.resolve(), stateTail: Promise<void> = Promise.resolve();
  // The plugin owns visibility, never a module rule (switching would rewrite the
  // module and redraw every chat). Narration OFF is one <style> outside the chat:
  // a button Risu redraws for each streamed chunk is hidden from its first frame,
  // where hiding it per node let it flash first. A control with no line to read is
  // only known after a scan, so that one is still hidden on the node itself.
  // A quote nobody is named for (b.quote) goes with narration unless 이름 없는 큰따옴표 says 항상 읽기.
  const hidden = (b: Binding) => !b.illustration && !b.sound && (!!b.dead || (!ttsData().settings.narration && (b.narration || (!!b.quote && quoteWithNarration(ttsData().settings)))));
  /** The same for a line with no binding (the reply being written): narration is off and the line goes with it. */
  const lineOff = (request: TtsRequest): boolean => { const s = ttsData().settings; return !s.narration && (ttsWithNarration(request.segment, false) || (ttsWithNarration(request.segment) && quoteWithNarration(s))); };
  // Buttons found by number (Place). `places`: each line's and cue's, from the last scan and from taps since.
  // `deadPlaces`: the controls of the reply being written that have no line to read, hidden by rule (a node is gone
  // with the next chunk, and hiding each one again let it flash each time). `busyBgm`: the ♪ whose track is fetched.
  let places = new Map<string,Place>(), deadPlaces: Place[] = [], busyBgm: Place | null = null, streamNumbered = false;
  // For the scans of the reply being written alone (scanOnce): whether the chat on screen is the one streaming, the
  // chat whose every message a scan has read, whether a user asked for the nearest message, how far the reply had come
  // at the last scan, and whether the scan that is due, or was asked for while one ran, may be such a one.
  let streamShown = false, scannedScope = '', readingDue = false, scannedProgress = '', timerPartial = false, wholeDue = false;
  let markRule: SafeElement | null = null, markCss = '';
  const markOf = (place: Place, state: ControlState): string => place.n[0] === 's' ? soundStateCss(placeSelector(place), 'sfx', state) : place.n[0] === 'b' ? soundStateCss(placeSelector(place), 'bgm', state) : ttsStateCss(placeSelector(place), state);
  /**
   * The line being read, lit: one <style> outside the chat that names the button by its message and number. Set on
   * the node itself, the mark went with the node at the next chunk of a streaming reply and came back only with the
   * next scan, a second later: on a reply being written it was never seen. A rule holds whatever Risu draws again,
   * and costs one call when the line changes, where every node was asked in turn.
   */
  const syncMark = async (): Promise<void> => {
    const current = omniTts.current, status = omniTts.player.status;
    const active: ControlState | '' = status === 'loading' || status === 'playing' || status === 'paused' ? status : '';
    const place = active && current ? places.get(placeKey(current.messageId, current.segment.id)) : undefined;
    const css = disposed ? '' : (deadPlaces.length ? `${deadPlaces.map(placeSelector).join(',')}{display:none!important}` : '')
      + (place && active ? markOf(place, active) : '') + (busyBgm ? markOf(busyBgm, 'loading') : '');
    if (css === markCss) return;
    if (markRule) { await markRule.setTextContent(css); markCss = css; return; }
    if (!css) return;
    const rule = await doc.createElement('style'); await rule.setTextContent(css);
    const body = await doc.querySelector('body');
    try { if (body) { await body.appendChild(rule); markRule = rule; markCss = css; } else await releaseHost(rule); }
    finally { await releaseHost(body); }
  };
  const dropMark = async (): Promise<void> => {
    const rule = markRule; markRule = null; markCss = '';
    try { await rule?.remove(); } catch { /* gone with the page */ }
    await releaseHost(rule);
  };
  let narrationRule: SafeElement | null = null, narrationCss = '';
  const syncNarrationRule = async (): Promise<void> => {
    const s = ttsData().settings, css = disposed || s.narration ? '' : TTS_NARRATION_OFF_CSS + (quoteWithNarration(s) ? TTS_QUOTE_OFF_CSS : '');
    if (css === narrationCss) return;
    // The setting changed while narration is off: the same <style>, other words.
    if (css && narrationRule) { await narrationRule.setTextContent(css); narrationCss = css; return; }
    if (!css) {
      const rule = narrationRule; narrationRule = null; narrationCss = '';
      try { await rule?.remove(); } catch { /* gone with the page */ }
      await releaseHost(rule); return;
    }
    const rule = await doc.createElement('style'); await rule.setTextContent(css);
    const body = await doc.querySelector('body');
    try { if (body) { await body.appendChild(rule); narrationRule = rule; narrationCss = css; } else await releaseHost(rule); }
    finally { await releaseHost(body); }
  };
  const syncVisibility = (only?: Binding): Promise<void> => {
    visibilityTail = visibilityTail.catch(() => {}).then(async () => {
      if (!only) await syncNarrationRule();
      for (const b of only ? [only] : bindings.values()) {
        if (disposed) return;
        b.hidden = hidden(b);
        const unbound = !b.illustration && !b.sound && !!b.dead;
        if (!!b.styled === unbound) continue;
        b.styled = unbound; await b.node.setStyle('display', unbound ? 'none' : '');
      }
    });
    return visibilityTail;
  };
  const syncState = (): Promise<void> => {
    // Behind 옴니 뷰어 no button is in sight: their states are painted once it closes.
    if (viewerCovering()) return stateTail;
    stateTail = stateTail.catch(() => {}).then(async () => {
      await syncMark();
      const current = omniTts.current, status = omniTts.player.status;
      const active = status === 'loading' || status === 'playing' || status === 'paused' ? status : '';
      for (const b of bindings.values()) {
        if (disposed) return;
        // ♪ never plays through the voice player; ▶ does, like a line. A numbered button is lit by the rule above.
        if ((b.sound && !b.effect) || b.n) continue;
        const mine = !!active && !!current && !!b.messageId && b.messageId === current.messageId && (b.illustration || b.line === current.segment.id);
        const want = mine ? active : '';
        if ((b.state || '') !== want) { b.state = want; await b.node.setAttribute('x-omnitts-state', want); }
      }
    });
    return stateTail;
  };
  const bootstrap=()=>{if(!sharedChatInput()&&bootAttempts<8)schedule(Math.min(5000,400*2**bootAttempts++));};
  // BGM·효과음 buttons work with TTS switched off, so the chat is watched while either is on.
  const active=()=>dialogueOn()||soundOn();
  const allowed=()=>{const blocked=Reflect.get(globalThis,'__OMNI_TTS_HOST_BLOCKED__');return !disposed&&active()&&!(typeof blocked==='function'&&blocked());};
  const report = (error: unknown) => { omniTts.report(error); const text = String((error as Error)?.message || error || ''); if (text) flash(text); };
  // User-started playback reports its own failure; background work stays quiet.
  const requestPlay = async (list:TtsRequest[], index:number, reservation=omniTts.reservePlayback()) => {
    await withTtsAudio(()=>omniTts.play(list,index,reservation),reservation);
    if (['error','blocked'].includes(omniTts.player.status) && omniTts.notice) flash(omniTts.notice);
  };
  /**
   * ♪ changes the music and leaves reading alone (BGM plays under the voice). ▶ is
   * a line of the TTS list: it plays through the voice player, takes over from what
   * is playing, shows the same states and continues reading. With TTS off it still
   * plays, on the effect channel.
   */
  const playSound = async (request: TtsRequest | undefined, message: number, busy: (on: boolean) => Promise<void>): Promise<void> => {
    const segment = request?.segment; if (!segment) return;
    if (segment.kind === 'bgm') {
      // ♪ is lit until the track is fetched and playing.
      await busy(true);
      try { if (!await omniSound.playBgmForTags(segment.tags || [], segment.context || '')) throw new Error(soundData().bgm.length ? '이 태그에 맞는 BGM이 없습니다.' : '등록된 BGM이 없습니다. BGM·효과음에서 추가해 주세요.'); }
      finally { await busy(false); }
      return;
    }
    if (ttsData().settings.enabled) {
      const reservation = omniTts.reservePlayback();
      const shown = anchored.get(message), list = shown?.some(r => r.segment.id === segment.id) ? shown : requests(await openChat(), message);
      const index = list.findIndex(r => r.segment.kind === 'sfx' && r.segment.id === segment.id);
      if (index < 0) throw new Error('이 효과음의 원문을 찾지 못했습니다. 메시지가 바뀌었다면 잠시 후 다시 눌러 주세요.');
      await withTtsAudio(async () => { if (!await omniTts.playEffect(list, index)) throw new Error(omniTts.notice || `「${segment.text}」에 맞는 효과음이 없습니다.`); }, reservation);
      return;
    }
    if (!await omniSound.playSfxWord(segment.text, segment.context || '')) throw new Error(`「${segment.text}」에 맞는 효과음이 없습니다. 효과음 용어집에서 지정해 주세요.`);
  };
  /** A numbered ♪ is lit by the rule (syncMark), whatever node it is by then. */
  const litPlace = (place: Place) => async (on: boolean): Promise<void> => {
    if (on) busyBgm = place; else if (busyBgm === place) busyBgm = null;
    await syncState().catch(() => {});
  };
  const bindSound = async (node: SafeElement, request: TtsRequest | undefined, message: number, n = ''): Promise<string> => {
    let key = await node.getAttribute('x-omnitts-bound');
    if (!key || !bindings.has(key)) { key = uuid(); await node.setAttribute('x-omnitts-bound',key); bindings.set(key,{node,play:async()=>{},chips:[],message:-1,messageId:'',line:'',source:'',illustration:false,narration:false,sound:true}); }
    else await releaseHost(node);
    const b = bindings.get(key)!;
    b.message = message; b.messageId = request?.messageId || ''; b.line = request?.segment.id || ''; b.dead = !request; b.effect = request?.segment.kind === 'sfx'; b.n = n;
    b.play = () => playSound(request, message, n ? litPlace({ message, n }) : async on => { await b.node.setAttribute('x-omnitts-state', on ? 'loading' : ''); });
    return key;
  };
  const popup = createEmotionPopup(doc, report);
  const bind = async (node: SafeElement, illustration: boolean): Promise<string> => {
    let key = await node.getAttribute('x-omnitts-bound');
    if (key && bindings.has(key)) { await releaseHost(node); return key; }
    key = uuid(); await node.setAttribute('x-omnitts-bound',key);
    const b: Binding = {node,play:async()=>{},chips:[],message:-1,messageId:'',line:'',source:'',illustration,narration:false};
    b.play = async (previewOnly) => {
      const audio = ttsData().settings.enabled && !previewOnly;
      if (!audio && (b.illustration || !popupEnabled())) return;
      const reservation = audio ? omniTts.reservePlayback() : 0;
      const current = await openChat();
      if (b.illustration) {
        if (!ttsData().settings.illustration) return;
        const bar = await b.node.getParent(), image = await bar?.getParent();
        try {
          const attrs=image?await hostAttributes(image):{},id=attrs['data-inlay-inline-shot']||attrs['x-inlay-inline-shot'];
          if (!id) throw new Error('삽화 ID를 찾지 못했습니다. 채팅을 다시 열어 주세요.');
          b.messageId = `illustration:${id}`;
          const list = await illustrationTtsRequests(id,current); const cast = await bar?.querySelector('[data-omnitts-cast]');
          try {
            if (cast) { for (const chip of b.chips.splice(0)){await chip.stop?.();await releaseHost(chip.node);} await cast.setTextContent(''); for (let i=0;i<list.length;i++) { const chip = await doc.createElement('button'); await chip.setTextContent(list[i].segment.speaker); await chip.setStyleAttribute('box-sizing:border-box;height:36px;padding:0 12px;display:inline-flex;align-items:center;border:1px solid #5ad49b88;border-radius:8px;background:#137448;color:#e4ffec;line-height:1'); const play=()=>requestPlay([list[i]],0,omniTts.reservePlayback()); b.chips.push({node:chip,play,stop:directInput()?await listenAt(chip,'click',play):undefined}); await cast.appendChild(chip); } }
          } finally { await releaseHost(cast); }
          await requestPlay(list,0,reservation);
        } finally { await releaseHost(image); await releaseHost(bar); }
      } else {
        // Play within the lines actually on screen: a folded <details> or a
        // panel another module drew never joins the list or continuous reading.
        const full = requests(current,b.message), shown = new Set((anchored.get(b.message) || []).map(r => `${r.segment.id}\t${r.sourceKey}`));
        const visible = full.filter(r => shown.has(`${r.segment.id}\t${r.sourceKey}`));
        const list = findLine(visible,b.source,b.line) >= 0 ? visible : full, index = findLine(list,b.source,b.line);
        if (index < 0) throw new Error('이 줄의 원문을 찾지 못했습니다. 메시지가 바뀌었다면 잠시 후 다시 눌러 주세요.');
        popup.show(list[index]!);
        if (audio) await requestPlay(list,index,reservation);
      }
    };
    bindings.set(key,b);
    return key;
  };
  // Reuse the chat while its watched screen stays mounted. Only a play/list request needs line geometry.
  let lastReply: { index: number; text: string; streaming: boolean } | undefined;
  const openChat = async (): Promise<TtsChatContext> => {
    const context=await currentTtsContext({ chatOnly: true, settled: true });
    if(sharedChatInput() && context.scope!==lastScope){
      if(lastScope)popup.reset();
      lastScope=context.scope;lastPrefetch='';lastReply=undefined;
      anchored.clear();places.clear();deadPlaces=[];scannedScope=context.scope;
      omniTts.setContext(context);
      await syncState();
    }
    return context;
  };
  const scanOnce = async (incremental: boolean, findReading: boolean) => {
    try {
      if (disposed || !active()) return;
      scannedProgress = streamProgress();
      // A remounted chat screen (another bot or chat) gets its own watcher.
      const context = await openChat().catch(()=>null); if(!context){if(findReading)omniTts.reading([]);popup.chatVisible(false);bootstrap();return;} omniTts.setContext(context);
      if (context.scope !== lastScope) { if (lastScope) popup.reset(); lastScope = context.scope; lastPrefetch = ''; lastReply = undefined; }
      const live = new Set<string>();
      let nearest = -1, distance = Infinity;
      const perMessage = new Map<number,TtsRequest[]>();
      // The reply being written: only its finished lines may be voiced ahead.
      const streamingIndex = context.chat.isStreaming === true ? context.messages.length - 1 : -1;
      streamShown = streamingIndex >= 0;
      const lazy=sharedChatInput();
      const partial = incremental && (lazy || scannedScope === context.scope);
      if (liveIndex !== streamingIndex) {
        changes.include(liveIndex);
        liveIndex = streamingIndex;
        await changeStreamSurface();
      }
      if (streamShown) changes.include(streamingIndex);
      const selector = changes.take(!partial,lazy);
      const height = findReading ? await doc.clientHeight() : 0;
      const touched = new Set<number>();
      const nextPlaces = new Map<string,Place>(), nextDead: Place[] = [];
      if (!streamShown) streamNumbered = false;
      if (!partial) anchored.clear();
      let lines = 0;
      // A message's reads go together, and messages a wave at a time: one after another, every call waited for the
      // last, a scan of a long chat waited over a thousand times (each line's binding, fold and size in turn).
      // `markup`: the message is read first, and its buttons are asked only when they cannot be told by number.
      const readChat = async (chat: SafeElement, markup = false): Promise<void> => {
        try {
          const voiced = dialogueOn(), sounding = soundOn();
          // One read per message: the rendered line text identifies each control,
          // so the module never has to stamp ids into another module's input.
          let html = markup ? await chat.getOuterHTML() : '';
          if (markup) {
            const index = chatIndexOf(html);
            if (Number.isInteger(index)) { touched.add(index); anchored.delete(index); }
          }
          if (!lazy && (!markup || !streamShown || chatIndexOf(html) !== streamingIndex)) await changes.stamp(chat);
          let lineNumbers = markup && voiced ? ttsAnchorNumbers(html) : [], soundMarks = markup && sounding ? soundAnchors(html) : [];
          // The reply being written, every button of it numbered: all there is to know of them is in its markup.
          const told = markup && chatIndexOf(html) === streamingIndex && numberedAll([...lineNumbers, ...soundMarks.map(mark => mark.n)]);
          let nodes: SafeElement[] = [], sounds: SafeElement[] = [];
          if (!told) {
            const [rawNodes, rawSounds] = await Promise.all([voiced ? chat.querySelectorAll('[data-omnitts-kind]') : null,
              sounding ? chat.querySelectorAll('[data-omni-bgm],[data-omni-sfx]') : null]);
            [nodes, sounds] = await Promise.all([safeArray(rawNodes), safeArray(rawSounds)]);
            if (!nodes.length && !sounds.length) return;
            lines += nodes.length;
            if (!markup) html = await chat.getOuterHTML();
            // The numbers Risu's rules gave this message's buttons, when every one of them has its own.
            lineNumbers = nodes.length ? ttsAnchorNumbers(html) : []; soundMarks = sounds.length ? soundAnchors(html) : [];
          }
          const index = chatIndexOf(html);
          const list = Number.isInteger(index) ? perMessage.get(index) ?? requests(context,index) : [];
          if (Number.isInteger(index)) perMessage.set(index,list);
          const counted = told || (Number.isInteger(index) && lineNumbers.length === nodes.length && soundMarks.length === sounds.length && numberedAll([...lineNumbers, ...soundMarks.map(mark => mark.n)]));
          // The reply being written is drawn again with every chunk: a node of it bound now is gone before the next
          // scan, and each scan bound them all again (two calls a button, a second apart, for as long as it streamed).
          // Its buttons are known by number alone: a tap finds its line so (numberedRow), the line read is lit so.
          const unbound = counted && (lazy || index === streamingIndex);
          if (index === streamingIndex) streamNumbered = unbound;
          const placed = (request: TtsRequest | undefined, n: string) => { if (request && n) nextPlaces.set(placeKey(request.messageId, request.segment.id), { message: index, n }); };
          // Sound buttons pair with the message's cues in order, each kind on its own.
          const cuesOf = (kind: 'bgm' | 'sfx') => list.filter(r => r.segment.kind === kind);
          const order = { bgm: 0, sfx: 0 };
          // What each is, read from the message's markup when it names as many as the page gave.
          const kinds = told || soundMarks.length === sounds.length ? soundMarks.map(mark => mark.kind === 'bgm') : await Promise.all(sounds.map(node => node.matches('[data-omni-bgm]')));
          const cues = kinds.map(bgm => { const kind = bgm ? 'bgm' : 'sfx'; return cuesOf(kind)[order[kind]++]; });
          if (counted) cues.forEach((cue, j) => placed(cue, soundMarks[j]!.n));
          if (unbound) await Promise.all(sounds.map(node => releaseHost(node)));
          else for (const key of await Promise.all(sounds.map((node, j) => bindSound(node, cues[j], index, counted ? soundMarks[j]!.n : '')))) live.add(key);
          if (!(told ? lineNumbers.length : nodes.length)) return;
          const texts = ttsAnchorTexts(html), matches = matchTtsAnchors(texts, list.map(r => r.segment));
          const shown = new Set<TtsRequest>();
          // The line still being written has its control and, half written, may have no line to read yet. Hidden
          // for that, it was shown again once the line was whole: the rule that hides was rewritten twice a line.
          const source = index === streamingIndex ? String(context.messages[index]?.data ?? '') : '';
          const tail = ttsComparable(source.slice(source.lastIndexOf('\n') + 1));
          const beingWritten = (j: number): boolean => { const text = tail ? ttsComparable(texts[j]?.text ?? '') : ''; return !!text && (tail.includes(text) || text.includes(tail)); };
          // By markup alone: which line each number stands at, and which stands at none. Whether one is folded
          // away is not asked (a reply being written is read as it comes).
          if (told) lineNumbers.forEach((n, j) => {
            const request = list[matches[j] ?? -1];
            placed(request, n);
            if (!request) { if (!beingWritten(j)) nextDead.push({ message: index, n }); } else if (!lineOff(request)) shown.add(request);
          });
          else await Promise.all(nodes.map(async (node, j) => {
            const request = list[matches[j] ?? -1], n = counted ? lineNumbers[j]! : '';
            placed(request, n);
            let control = node;
            if (unbound) {
              if (!request && !beingWritten(j)) nextDead.push({ message: index, n });
              if (!request || lineOff(request)) { await releaseHost(node); return; }
            } else {
              const key = await bind(node, false), b = bindings.get(key)!;
              live.add(key);
              b.message = index; b.messageId = request?.messageId || ''; b.line = request?.segment.id || ''; b.source = request?.sourceKey || ''; b.narration = !!request && ttsWithNarration(request.segment, false); b.quote = !!request && !b.narration && ttsWithNarration(request.segment);
              b.dead = !request; b.n = n;
              await syncVisibility(b);
              if (!request || b.hidden) return;
              control = b.node;
            }
            try {
              if (await control.matches('details:not([open]) > :not(summary), details:not([open]) > :not(summary) *')) return;
              if (findReading) {
                const rect = await control.getBoundingClientRect();
                if (!rect.width || !rect.height) return;
                const delta = Math.abs(rect.top + rect.height / 2 - height / 2);
                if (delta < distance) { distance = delta; nearest = index; }
              }
              shown.add(request);
            } finally { if (unbound) await releaseHost(node); }
          }));
          // Cues keep their place among the lines that are on screen.
          if (shown.size) anchored.set(index, list.filter(r => shown.has(r) || isSoundSegment(r.segment)));
        } finally { await releaseHost(chat); }
      };
      const chats = await safeArray(await doc.querySelectorAll(selector));
      for (let at = 0; at < chats.length; at += SCAN_WAVE)
        await Promise.all(chats.slice(at, at + SCAN_WAVE).map(chat => readChat(chat, partial)));
      if (partial) {
        if (!streamShown) {
          const known = new Set([...anchored.keys(), ...[...bindings.values()].map(b=>b.message)]);
          for (const index of await changes.removed(doc, known)) { touched.add(index); anchored.delete(index); }
        }
        for (const [key, place] of places) if (!touched.has(place.message)) nextPlaces.set(key, place);
        for (const place of deadPlaces) if (!touched.has(place.message)) nextDead.push(place);
      }
      // The effects on screen are matched and cut ahead, all unknown parts in one request.
      const effects = [...perMessage.values()].flat().filter(r => r.segment.kind === 'sfx');
      if (effects.length) void omniSound.prepareEffects(effects.map(r => ({ text: r.segment.text, context: r.segment.context || '' }))).catch(error => console.warn('OmniSound prepare', error));
      // The tracks the [[bgm:…]] cues on screen would play are fetched before reading reaches them.
      // Not the reply being written: the scene a cue goes by is the text after it, longer with every line, and each
      // length picked a track again (an embedding request, maybe another download). It is fetched when the reply ends.
      const cues = [...perMessage].flatMap(([index, list]) => index === streamingIndex ? [] : list).filter(r => r.segment.kind === 'bgm' && r.segment.tags?.length);
      if (cues.length) omniSound.prefetchBgmForTags(cues.map(r => ({ tags: r.segment.tags!, scene: r.segment.context || '' })));
      // A picture's button has no number: one drawn while the reply streams is found by the scan a tap on it asks for.
      const pictures = ':is([data-omnitts-image] [data-omnitts-play],[x-omnitts-image] [x-omnitts-play])';
      if (!lazy && (pictureDue || !partial || !streamShown)) {
        pictureDue = false;
        for (const node of await safeArray(await doc.querySelectorAll(pictures + (partial ? ':not([x-omnitts-bound])' : '')))) live.add(await bind(node, true));
      }
      for (const [key,b] of bindings) {
        if (live.has(key)) continue;
        if(lazy && b.illustration){
          // The cast chips were created on demand. Keep their callbacks
          // across list refreshes while their own picture remains mounted.
          if(await b.node.matches('.default-chat-screen *').catch(()=>false))continue;
        }
        else if (partial && !touched.has(b.message)) {
          if (!b.illustration || streamShown || await b.node.matches('body *').catch(()=>false)) continue;
        }
        await releaseHost(b.node);
        for (const chip of b.chips) { await chip.stop?.(); await releaseHost(chip.node); }
        bindings.delete(key);
      }
      if (partial && (lines || anchored.size)) { popup.chatVisible(true); bootAttempts = 8; }
      if (!partial) {
        let readingList = anchored.get(nearest) || [];
        if (!lines) {
          // Before the display module has drawn its buttons the original reply is still readable.
          const chat = await doc.querySelector('.default-chat-screen');
          try {
            popup.chatVisible(!!chat);
            if (findReading && chat && await chat.clientHeight() > 0) {
              let index = context.messages.length - 1;
              while (index >= 0 && context.messages[index]?.role !== 'char') index--;
              readingList = requests(context, index);
            }
          } finally { await releaseHost(chat); }
          if(!lazy)bootstrap();
        } else { popup.chatVisible(true); bootAttempts = 8; }
        if (findReading && !disposed && ttsData().settings.enabled) omniTts.reading(readingList);
        scannedScope = context.scope;
      }
      // A message not saved yet may have no id of its own (requests() then names it by its text, which grows with
      // every chunk): the lines a tap found in the reply being written keep their places under the name they were
      // played by, for as long as it is written.
      const playing = omniTts.current?.messageId;
      if (playing) for (const [key, place] of places) if (place.message === streamingIndex && key.startsWith(`${playing}\t`) && !nextPlaces.has(key)) nextPlaces.set(key, place);
      places = nextPlaces; deadPlaces = nextDead;
      await syncState();
      // Warm completed lines of an incoming reply by message index. Opening an existing chat or
      // rendering older history must not turn into paid synthesis of whatever is visible.
      const index = context.messages.length - 1, tail = context.messages[index];
      const text = String(tail?.data ?? '');
      const incoming = streamShown || (lastReply && (index > lastReply.index ||
        (index === lastReply.index && (lastReply.streaming || text !== lastReply.text))));
      const rows = anchored.get(index);
      if (incoming && tail?.role === 'char' && !rows?.length) return; // wait for its controls
      lastReply = { index, text, streaming: streamShown };
      const { enabled, prefetch } = ttsData().settings;
      if (!incoming || !rows || !enabled || !prefetch || disposed || viewerCovering()) return;
      const selected = (streamShown ? settledWhileStreaming(rows, text) : rows)
        .filter(r => !isSoundSegment(r.segment)).slice(0, prefetch);
      const fingerprint = JSON.stringify(selected.map(r => [r.messageId, r.segment.id, r.segment.text]));
      if (selected.length && fingerprint !== lastPrefetch) { lastPrefetch = fingerprint; void omniTts.prefetch(selected); }
    } catch (error) {
      if (findReading) omniTts.reading([]);
      if (ttsData().settings.enabled) console.warn('OmniTTS chat scan',error);
    }
  };
  // A user request arriving in the middle of a background scan needs its own full pass before play.
  const requestScan = (incremental = false): Promise<void> => {
    if (!incremental) wholeDue = true;
    if (scanTask) { again = true; return scanTask; }
    scanTask = (async () => {
      try {
        do {
          const whole = wholeDue, findReading = readingDue;
          again = wholeDue = readingDue = false;
          await scanOnce(!whole, findReading);
        } while (again && !disposed);
      } finally { scanTask = undefined; }
    })();
    return scanTask;
  };
  const refreshReading = () => { if(sharedChatInput())noteChatChanged(); readingDue = true; return requestScan(); };
  // While either floating viewer is dragged no scan runs; it waits for the drop.
  const dragging = () => Reflect.get(globalThis,'__OMNI_VIEWER_DRAGGING__') === true;
  // Nor while a scroll hold is putting the view back: a scan reads every message on
  // screen, and those reads would queue in front of the hold's own.
  const scrollHeld = () => { const busy=Reflect.get(globalThis,'__OMNI_SCROLL_BUSY__'); return typeof busy === 'function' && busy() === true; };
  // Behind 옴니 뷰어 the chat is out of sight: no scan (each reads every message and the whole
  // character, and every tap on the viewer asked for one). One runs when it closes.
  let behind = false;
  const schedule = (delay=400, incremental=false) => {
    if (disposed || !active()) return;
    // One is due already: a whole one if either was to be.
    if (timer) { if (!incremental) timerPartial = false; return; }
    if (viewerCovering()) { behind = true; return; }
    timerPartial = incremental;
    // 옴니 뷰어 opened while this one waited: it is the scan that runs when the viewer closes.
    timer=setTimeout(()=>{timer=undefined;const only=timerPartial;if(viewerCovering()){behind=true;return;}if(dragging() || scrollHeld()){schedule(250,only);return;}void requestScan(only);},delay);
  };
  // The shared observer also connects direct input. While the host supplies the stream
  // text, intermediate chunks need neither mutation records nor a scan of the old replies.
  const stopLine=onStreamLine(()=>{
    if(!sharedChatInput() || disposed || !ttsData().settings.enabled || !ttsData().settings.prefetch)return;
    if(streamProgress()!==scannedProgress)schedule(STREAM_LINE_MS,true);
  });
  const stopChanges = watchChatContent(async records => {
    if (disposed) return;
    noteChatChanged();
    if(sharedChatInput()){popup.chatVisible(true);return;}
    if (!records) { if (scannedScope) schedule(0); return; }
    if (replyStreamingNow()) {
      if (!streamShown || streamProgress() !== scannedProgress) schedule(STREAM_LINE_MS, true);
      return;
    }
    const marked = await changes.mark(records).catch(() => false);
    schedule(200, marked);
  });
  const events:{type:string;id:string;options?:AddEventListenerOptions}[]=[];
  const listen=async(type:string,fn:(e:HostPoint)=>void,options?:AddEventListenerOptions)=>{events.push({type,id:await doc.addEventListener(type,fn,options),options});};
  // 옴니 뷰어 lies over the chat: a tap on it reads no line beneath.
  const underViewer=(e:HostPoint)=>{const covers=Reflect.get(globalThis,'__OMNI_VIEWER_COVERS__');return typeof covers==='function'&&!!covers(e.clientX,e.clientY);};
  const findHit=async(e:HostPoint,hover:boolean)=>{
    if(!allowed()||underViewer(e))return;
    const viewer=await doc.querySelector('[x-omnitts-viewer]');
    try{if(viewer&&await hitHost(viewer,e))return;}finally{await releaseHost(viewer);}
    const rows=[...bindings.entries()].filter(([,b])=>!hidden(b)&&!b.dead&&(!hover||!b.sound)&&(b.sound||dialogueOn())).flatMap(([key,b])=>[
      ...(!hover||!b.illustration?[{key,node:b.node,play:b.play,illustration:b.illustration||!!b.sound}]:[]),
      ...(!hover?b.chips.map((c,i)=>({key:key+':'+i,node:c.node,play:c.play,illustration:true})):[])
    ]);
    const hits=await Promise.all(rows.map(r=>hitHost(r.node,e)));return rows[hits.indexOf(true)];
  };
  const rowOf=(key:string)=>{const b=bindings.get(key);if(!b||hidden(b)||b.dead||!(b.sound||dialogueOn()))return null;return {key,node:b.node,play:b.play,illustration:b.illustration||!!b.sound};};
  /**
   * The button the browser gave the tap to (viewer-presence.ts, focusTaps): undefined when none of ours is focused,
   * null when one is but plays nothing. A reply streaming in is drawn again with every chunk, its buttons new
   * nodes each time: one not bound yet is bound by a scan right then, not at the next one a second away.
   */
  const focusedRow=async():Promise<Row|null|undefined>=>{
    for(let pass=0;pass<2;pass++){
      const node=await doc.querySelector('[data-omnitts-kind]:focus,[data-omnitts-play]:focus,[x-omnitts-play]:focus,[data-omni-bgm]:focus,[data-omni-sfx]:focus');
      if(!node)return undefined;
      noteFocusTap();
      // One read of the button's own tag: the scan's mark on it, and the number Risu's rule gave it.
      let attrs:Record<string,string>={};try{attrs=await hostAttributes(node);}finally{await releaseHost(node);}
      const key=attrs['x-omnitts-bound']||'';
      if(key&&bindings.has(key))return rowOf(key);
      // One no scan has seen (the reply being written, a message just drawn): found by its number in its own message,
      // where the whole chat was scanned first, with every message read and every button asked, before the tap played.
      const n=attrs[BUTTON_NUMBER]||'';
      if(!pass&&isButtonNumber(n)){const row=await numberedRow(n,()=>chatWith(n)).catch(()=>undefined);if(row!==undefined)return row;}
      if(!pass)await requestScan();
    }
    return null;
  };
  /** The message holding the focused button `n`; while a reply is written and a chunk took the focus, that reply. */
  const chatWith=async(n:string):Promise<SafeElement|null>=>{
    try{const chat=await doc.querySelector(`.risu-chat:has([${BUTTON_NUMBER}="${n}"]:focus)`);if(chat)return chat;}catch{/* a browser with no :has() */}
    return streamingChat();
  };
  const streamingChat=async():Promise<SafeElement|null>=>{
    if(!replyStreamingNow())return null;
    const context=await currentTtsContext({chatOnly:true}).catch(()=>null);
    return context?.chat.isStreaming===true?doc.querySelector(`.risu-chat[data-chat-index="${context.messages.length-1}"]`):null;
  };
  /**
   * The button numbered `n`, with no scan: its one message is read (not the chat), its lines matched as a scan
   * matches them, and what the number stands at is what plays. undefined: not to be found so (the message gone, a
   * button of it without a number of its own); null: found, and it plays nothing.
   */
  const numberedRow=async(n:string,find:()=>Promise<SafeElement|null>):Promise<Row|null|undefined>=>{
    const chat=await find();if(!chat)return undefined;
    let html='';
    try {
      html=await chat.getOuterHTML();
      // A fold may have changed since the list was opened. Rebuild only
      // this message using the normal visibility checks before continuing.
      if(sharedChatInput() && /<details\b/i.test(html)){
        await changes.touch(chat);
        await requestScan(true);
      }
    }finally{await releaseHost(chat);}
    const index=chatIndexOf(html);if(!Number.isInteger(index))return undefined;
    const lineNumbers=ttsAnchorNumbers(html),sounds=soundAnchors(html);
    if(!numberedAll([...lineNumbers,...sounds.map(mark=>mark.n)]))return undefined;
    const list=requests(await openChat(),index),key=`n${index}:${n}`;
    if(sharedChatInput() && !/<details\b/i.test(html))anchored.delete(index);
    const sound=sounds.findIndex(mark=>mark.n===n);
    if(sound>=0){
      const kind=sounds[sound]!.kind,request=list.filter(r=>r.segment.kind===kind)[sounds.slice(0,sound).filter(mark=>mark.kind===kind).length];
      if(!request)return null;
      const place={message:index,n};places.set(placeKey(request.messageId,request.segment.id),place);
      return {key,illustration:true,play:()=>playSound(request,index,litPlace(place))};
    }
    const at=lineNumbers.indexOf(n);if(at<0)return undefined;
    if(!dialogueOn())return null;
    const matches=matchTtsAnchors(ttsAnchorTexts(html),list.map(r=>r.segment)),shown=new Set<TtsRequest>();
    matches.forEach((found,j)=>{const request=list[found];if(!request)return;shown.add(request);places.set(placeKey(request.messageId,request.segment.id),{message:index,n:lineNumbers[j]!});});
    const request=list[matches[at]??-1];
    if(!request||lineOff(request))return null;
    return {key,illustration:false,play:async(previewOnly?:boolean)=>{
      popup.show(request);
      if(previewOnly||!ttsData().settings.enabled)return;
      // Among the lines on screen, as a bound control plays: the last scan's when it knew this line (it knows what is
      // folded), else the ones this read found a control for.
      const name=(r:TtsRequest)=>`${r.segment.id}\t${r.sourceKey}`,scanned=new Set((anchored.get(index)||[]).map(name));
      const visible=list.filter(scanned.has(name(request))?r=>scanned.has(name(r)):r=>shown.has(r)||isSoundSegment(r.segment));
      await requestPlay(visible,visible.indexOf(request),omniTts.reservePlayback());
    }};
  };
  /**
   * A tap that focused nothing, while a reply is written: the buttons of that reply on screen now are asked where
   * they are, in that one message. undefined: its buttons are not numbered here, and the chat is scanned as before.
   */
  const streamingHit=async(e:HostPoint):Promise<Row|null|undefined>=>{
    const chat=await streamingChat();if(!chat)return undefined;
    let keep=false;
    // Nothing of the reply's was hit. A picture's button has no number: one drawn since the last scan is found by
    // a scan, as before (one question finds whether there is such a one).
    const none=async():Promise<null|undefined>=>{
      if(!streamNumbered)return undefined;
      const unseen=await doc.querySelector('[data-omnitts-image] [data-omnitts-play]:not([x-omnitts-bound])');
      if(!unseen)return null;
      await releaseHost(unseen);return undefined;
    };
    try{
      // A tap anywhere else on the page asks this one box and no more.
      if(!await hitHost(chat,e))return await none();
      const nodes=await safeArray(await chat.querySelectorAll(`[${BUTTON_NUMBER}]`));
      try{
        const at=(await Promise.all(nodes.map(node=>hitHost(node,e)))).indexOf(true);
        if(at<0)return await none();
        const n=(await hostAttributes(nodes[at]!))[BUTTON_NUMBER]||'';
        if(!isButtonNumber(n))return undefined;
        keep=true;return await numberedRow(n,async()=>chat);
      }finally{for(const node of nodes)await releaseHost(node);}
    }finally{if(!keep)await releaseHost(chat);}
  };
  const tapped=async(e:HostPoint):Promise<Row|null|undefined>=>{
    if(!allowed()||underViewer(e))return undefined;
    const focused=await focusedRow();
    if(focused!==undefined)return focused||undefined;
    // Where taps focus, a tap that focused none of ours landed on something else lying over the point (a panel, a
    // menu, a toggle of the message's own). The cast chips are ours too, and a chunk drawn between the tap and this
    // question takes the focus with the node: while a reply streams, the point is asked after all.
    const streaming=replyStreamingNow();
    if(focusTaps()&&!streaming){const chip=await doc.querySelector('[data-omnitts-cast] button:focus');if(!chip)return undefined;await releaseHost(chip);}
    else if(!streaming&&!globalThis.navigator?.maxTouchPoints&&globalThis.matchMedia?.('(hover: hover) and (pointer: fine)').matches){
      // Until the first focused tap, a miss used to measure every dialogue in the chat.
      // During streaming a button may already have been replaced under the pointer.
      try {
        const hit=await doc.querySelector(':is([data-omnitts-kind],[data-omnitts-play],[x-omnitts-play],[data-omnitts-cast] button,[data-omni-bgm],[data-omni-sfx]):hover');
        if(!hit)return undefined;
        await releaseHost(hit);
      } catch { /* keep the coordinate path for older hosts */ }
    }
    const row=await findHit(e,false);
    if(row)return row;
    // The reply being written keeps no button here (each chunk draws them again): the ones on screen now are asked,
    // in that message alone. Every tap on the page while a reply streamed scanned the whole chat here before.
    if(streaming){const hit=await streamingHit(e).catch(()=>undefined);if(hit!==undefined)return hit||undefined;}
    // Where a tap focuses nothing (WebKit: every iPhone browser), a button drawn since the last scan is not known here
    // and the tap fell through without a sound or a word. One question finds whether such a button is on screen; only
    // then is the chat scanned and the point asked again.
    if(!streaming){
      const unseen=await doc.querySelector('[data-omnitts-kind]:not([x-omnitts-bound]),[data-omnitts-play]:not([x-omnitts-bound]),[x-omnitts-play]:not([x-omnitts-bound])');
      if(!unseen)return undefined;
      await releaseHost(unseen);
    }
    // The buttons known are a second old while a reply streams: the ones on screen now are found and asked again.
    await requestScan();
    return findHit(e,false);
  };
  const controls='[data-omnitts-kind],[data-omnitts-play],[x-omnitts-play],[data-omni-bgm],[data-omni-sfx]';
  const directPlay=async(node:SafeElement,e:HostPoint,hover=false)=>{
    if(!allowed()||underViewer(e)||viewerCovering()||chatCovered(e.clientX,e.clientY))return;
    const epoch=++inputEpoch;
    let key=await node.getAttribute('x-omnitts-bound');
    let row:Row|null|undefined=key?rowOf(key):undefined;
    if(sharedChatInput() && await node.matches('[data-omnitts-play],[x-omnitts-play]')){
      // Retain only the clicked illustration, not every image in the history.
      if(!row){
        const bar=await node.getParent();
        try{
          const control=await bar?.querySelector('[data-omnitts-play],[x-omnitts-play]');
          if(!control)return;
          key=await bind(control,true);
          row=rowOf(key);
        }finally{await releaseHost(bar);}
      }
    }else if(sharedChatInput() || !key || !bindings.has(key)){
      const n=(await hostAttributes(node))[BUTTON_NUMBER];
      if(n && isButtonNumber(n))row=await numberedRow(n,async()=>{
        let parent=await node.getParent();
        for(let i=0;parent && i<20;i++){
          if(await parent.matches('.risu-chat'))return parent;
          const prev=parent;parent=await prev.getParent();await releaseHost(prev);
        }
        await releaseHost(parent);return null;
      });
      if(row===undefined){
        if (await node.matches('[data-omnitts-play],[x-omnitts-play]')) pictureDue = true;
        else await changes.touch(node);
        await requestScan(true);
        key=await node.getAttribute('x-omnitts-bound');
        if(key)row=rowOf(key);
      }
    }
    if(!row||epoch!==inputEpoch||disposed)return;
    if(hover){if(!row.illustration && ttsData().settings.hoverPlay)await row.play();return;}
    if(row.illustration||ttsData().settings.clickPlay||popupEnabled())await row.play(!row.illustration&&!ttsData().settings.clickPlay);
  };
  // Keep the listener marks in the same namespace as the playback binding:
  // a host rebuilding a line can strip all three together.
  const liveRow = () => '.risu-chat[data-chat-index="' + liveIndex + '"]';
  const stableControls = () => {
    if (liveIndex < 0) return replyStreamingNow() ? '' : controls;
    return ':is(' + controls + '):not(' + liveRow() + ' *)';
  };
  const playAt=async(node:SafeElement,e:HostPoint,hover=false)=>{
    // A row may have been recycled or edited without a mutation callback.
    noteChatChanged();
    await directPlay(node,e,hover).catch(report);
  };
  const stopDirect = directInput() ? bindChat(()=>sharedChatInput()?controls:stableControls(),
    node => listenAt(node,'click',e=>directPlay(node,e).catch(report)), 'x-omnitts-click',{click:playAt}) : undefined;

  // A streamed line's button can be replaced on every token. Where the message is
  // the only child, its wrapper survives even a redraw of the entire message.
  let stopStream: (() => Promise<void>) | undefined;
  const changeStreamSurface = async () => {
    if (!directInput()) return;
    await stopStream?.();
    stopStream = undefined;
    if (disposed || sharedChatInput()) return;
    if (liveIndex < 0) { refreshChatButtons(); return; }
    const row = liveRow();
    const surface = ':has(> ' + row + ':only-child),' + row + ':not(:only-child),.default-chat-screen > ' + row + ':only-child';
    stopStream = bindChat(surface, node => listenAt(node,'click',async e => {
      if (await node.matches(surface)) await streamClick(node,e).catch(report);
    }), 'x-omnitts-stream');
  };
  const streamClick = async (node: SafeElement, e: HostPoint) => {
    if (liveIndex < 0 || !allowed() || underViewer(e) || viewerCovering() || chatCovered(e.clientX,e.clientY)) return;
    // Risu sends coordinates but no event.target. Test only this reply, at click time.
    const buttons = await safeArray(await node.querySelectorAll(liveRow() + ' :is(' + controls + ')'));
    try {
      const at = (await Promise.all(buttons.map(b => hitHost(b,e)))).indexOf(true);
      const button = buttons[at];
      if (button && !await button.getAttribute('x-omnitts-click')) await directPlay(button,e);
    } finally { await Promise.all(buttons.map(b => releaseHost(b))); }
  };
  if(!stopDirect)await listen('click',e=>{
    if(viewerCovering()||chatCovered(e.clientX,e.clientY))return;
    // Every tap asked for a whole chat scan (for a <details> it might have folded), a tap on the floating viewer
    // too, right as the viewer asked Risu for its own work; the watcher hears a fold itself now.
    const epoch=++inputEpoch;
    void tapped(e).then(row=>{if(epoch===inputEpoch&&row&&(row.illustration||ttsData().settings.clickPlay||popupEnabled()))return row.play(!row.illustration&&!ttsData().settings.clickPlay);}).catch(report);
  });
  // Risu sends every mouseover on its page across the bridge to whoever listens for one: heard only while hover
  // play is switched on.
  const onHover=(e:HostPoint)=>{
    if(!ttsData().settings.enabled||!ttsData().settings.hoverPlay||viewerCovering()||chatCovered(e.clientX,e.clientY))return;const epoch=++inputEpoch;
    void findHit(e,true).then(row=>{if(epoch!==inputEpoch)return;if(!row){hovered='';return;}if(hovered!==row.key){hovered=row.key;return row.play();}}).catch(report);
  };
  let stopHover:(()=>Promise<void>)|undefined;
  let hoverId='',hoverTail:Promise<void>=Promise.resolve();
  const syncHover=():Promise<void>=>hoverTail=hoverTail.catch(()=>{}).then(async()=>{
    const wanted=!disposed&&ttsData().settings.enabled&&ttsData().settings.hoverPlay===true;
    if(directInput()){
      if(wanted&&!stopHover)stopHover=bindChat('[data-omnitts-kind]',node=>listenAt(node,'pointerenter',e=>directPlay(node,e,true).catch(report)),'x-omnitts-hover',{hover:(n,e)=>playAt(n,e,true)});
      else if(!wanted&&stopHover){await stopHover();stopHover=undefined;}
      return;
    }
    if(wanted&&!hoverId)hoverId=await doc.addEventListener('mouseover',onHover);
    else if(!wanted&&hoverId){const id=hoverId;hoverId='';await doc.removeEventListener('mouseover',id);}
  });
  await syncHover();
  // The TTS window's own place, panel, folding, volume and speed change no line, binding or prefetch: the window
  // repaints for them itself (host-viewer.ts listens too). Each of them (every drag of the window, every step of its
  // volume) read the whole chat again before.
  const windowOnly=new Set<string>(['viewerAnchor','panel','minimized','viewer','volume','narrationVolume','rate','rates','toast','characterFilter','characterFolder']);
  const linesKey=()=>{const d=ttsData();return JSON.stringify([Object.entries(d.settings).filter(([key])=>!windowOnly.has(key)),d.characters,d.voices.length]);};
  let lastLinesKey=linesKey();
  const unsubscribe=subscribeTts(()=>{
    void syncVisibility().catch(error=>console.warn('OmniTTS button visibility',error));
    void syncHover().catch(()=>{});
    const key=linesKey();if(key===lastLinesKey)return;lastLinesKey=key;
    lastPrefetch='';bootAttempts=0;if(!sharedChatInput())schedule();
  });
  const unsubscribeSound=subscribeSound(()=>{bootAttempts=0;if(!sharedChatInput())schedule();});
  let spoken: TtsRequest | undefined;
  const unsubscribeState=omniTts.subscribe(()=>{
    const playing = omniTts.player.status === 'playing' ? omniTts.current : undefined;
    if (playing && spoken !== playing) {
      popup.show(playing);
      // Start the foreground line first. Only warm the following lines of that same reply.
      if (!viewerCovering() && !playing.context.chat.isStreaming && ttsData().settings.prefetch) {
        const rows = omniTts.list, index = rows.indexOf(playing);
        if (index >= 0 && index + 1 < rows.length) void omniTts.prefetch(rows.slice(index + 1));
      }
    }
    spoken = playing;
    void syncState().catch(error=>console.warn('OmniTTS playing state',error));});
  // The viewer closed: the chat as it is now, and the line playing marked.
  const unsubscribeScreen = onHostScreenChange(() => {
    if (popupEnabled() && !omniWindowUp()) { bootAttempts=0; if(!sharedChatInput())schedule(0); }
  });
  const unsubscribeUncovered=onViewerUncovered(()=>{lastPrefetch='';if(behind){behind=false;schedule(0,sharedChatInput());}void syncState().catch(error=>console.warn('OmniTTS playing state',error));});
  const seen = new Map<string,string>();
  const output: (arg:ChatOutputListenerArg)=>Promise<void> = async arg=>{
    // The reply is saved: the chat is read again, not the one held while it streamed (chat-output.ts lets that go
    // before anyone here is told).
    if (disposed || !active()) return;
    const settings=ttsData().settings;
    if(sharedChatInput() && !soundOn() && !(settings.enabled && (settings.autoReply || settings.prefetch)))return;
    try { const context=await openChat(); if (String(arg.char?.chaId)!==context.characterId || String(arg.chat?.id)!==context.chatId) return;
      const index=arg.messageIndex;
      changes.include(index);
      // A short reply may finish before the first stream scan set up a temporary listener.
      // There will then be no stream-to-saved transition to reconnect its buttons.
      if (directInput() && !sharedChatInput() && liveIndex < 0) refreshChatButtons();
      let list=requests(context,index); if (!list.length) { schedule(200,true); return; }
      const key=JSON.stringify([context.scope,index]), signature=compactHash(String(context.messages[index]?.data || '')); if (seen.get(key)===signature) return; seen.set(key,signature); if (seen.size>100) seen.delete(seen.keys().next().value!);
      const s=ttsData().settings, reads=s.enabled&&s.autoReply;
      // The reply's music starts now, unless continuous reading reaches its cue itself.
      // With no [[bgm:…]] tag (or with 「메시지 문장 전체」) the reply's text picks the track.
      const bgm=list.find(r=>r.segment.kind==='bgm');
      if (soundReady() && !(bgm && reads&&s.continuous&&soundData().settings.listBgm)) void omniSound.playBgmForReply(String(context.messages[index]?.data||''),bgm?.segment.tags,bgm?.segment.context||'').catch(report);
      // 옴니 뷰어 voices the reply as it is read there (and the chat is behind it): nothing is read from here.
      if (!reads || viewerCovering()) { schedule(200,true); return; }
      // Let Risu render the reply first so panels other modules drew are skipped.
      await sleep(250); changes.include(index); await requestScan(true);
      const shown = anchored.get(index); if (shown?.length) list = shown;
      // Without continuous reading only one row plays: make it a spoken line, not a cue.
      await requestPlay(list, list.findIndex(r=>(s.continuous||!isSoundSegment(r.segment))&&(s.narration || !ttsWithNarration(r.segment, quoteWithNarration(s)))));
    } catch(error) { report(error); }
  };
  // One listener of Risu's for all of Omni (chat-output.ts): Risu does not wait on what is read here.
  await addChatOutputListener(output);
  // ⌖ also centers the line being read in the chat. Near the end of a chat the
  // chat cannot scroll that far, and the browser would push the whole page
  // instead; that shift is detected on the chat screen and undone at once.
  const revealInChat = async () => {
    const current = omniTts.current; if (!current) return;
    const b = [...bindings.values()].find(row => !row.hidden && row.messageId === current.messageId && (row.illustration || row.line === current.segment.id));
    // No node is kept for the reply being written: its button is asked for by its number.
    const place = b ? undefined : places.get(placeKey(current.messageId, current.segment.id));
    const found = place ? await doc.querySelector(placeSelector(place)) : null, control = b?.node ?? found;
    if (!control) return;
    const screen = await doc.querySelector('.default-chat-screen');
    try {
      const page = await doc.getBoundingClientRect(), before = screen ? await screen.getBoundingClientRect() : null;
      await control.scrollIntoView({ block: 'center', inline: 'nearest' });
      const after = screen ? await screen.getBoundingClientRect() : null;
      if (!screen || !before || !after || (Math.abs(after.top - before.top) <= 1 && Math.abs(after.left - before.left) <= 1)) return;
      // Risu's page normally sits at 0,0: return it there exactly. Otherwise
      // keep the whole chat screen in view.
      if (Math.abs(page.top) <= 1 && Math.abs(page.left) <= 1) await doc.scrollIntoView({ block: 'start', inline: 'start' });
      else await screen.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } finally { await releaseHost(screen); await releaseHost(found); }
  };
  await syncVisibility().catch(error=>console.warn('OmniTTS button visibility',error));
  const viewer=await installTtsViewer(doc,revealInChat,refreshReading);flash=viewer.flash;
  if(sharedChatInput())popup.chatVisible(true);
  else await requestScan();
  return async()=>{disposed=true;stopLine();await stopStream?.();await stopDirect?.();popup.dispose();await syncNarrationRule().catch(()=>{});await dropMark().catch(()=>{});await syncHover().catch(()=>{});inputEpoch++;clearTimeout(timer);unsubscribe();unsubscribeSound();unsubscribeState();unsubscribeScreen();unsubscribeUncovered();omniTts.stop();await stopChanges();for(const e of events)await doc.removeEventListener(e.type,e.id,e.options);await removeChatOutputListener(output);for(const b of bindings.values()){await releaseHost(b.node);for(const c of b.chips){await c.stop?.();await releaseHost(c.node);}}bindings.clear();await viewer.dispose();
    await releaseHost(doc);};
}
