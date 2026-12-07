import { risuHost } from '../core/host';
import { uuid } from '../core/util/text';
import { sleep } from '../core/util/async';
import { ttsData, subscribeTts } from '../storage/tts-store';
import { omniTts, type TtsRequest } from '../services/tts-runtime';
import { currentTtsContext, replyStreamingNow, type TtsChatContext } from '../services/tts-context';
import { addChatOutputListener, removeChatOutputListener } from '../services/chat-output';
import { parseTtsMessage, compactHash, cueLineKey, isSoundSegment, type TtsSoundCues } from '../domain/tts/segment';
import { soundData, soundReady, subscribeSound } from '../storage/sound-store';
import { omniSound } from '../services/sound-runtime';
import { ttsExcludeTerms } from '../domain/tts/filter';
import { matchTtsAnchors, ttsAnchorTexts } from '../domain/tts/anchors';
import { quoteWithNarration, ttsWithNarration } from '../domain/tts/identity';
import { settledWhileStreaming } from '../domain/tts/streaming';
import { revealSegments } from '../domain/tts/base64-words';
import { namedCostumes } from '../domain/tts/costume-cue';
import { costumesOf, refreshCostumeNames } from '../services/costume-names';
import { loadViewerPrefs, viewerPrefs } from '../storage/viewer-prefs';
import { TTS_NARRATION_OFF_CSS, TTS_QUOTE_OFF_CSS } from '../domain/tts/module';
import { illustrationTtsRequests } from '../services/tts-illustration';
import { focusTaps, noteFocusTap, onViewerUncovered, viewerCovering } from '../services/viewer-presence';
import { safeArray, hitHost, hostAttributes, releaseHost, disconnectHost, type HostPoint } from './host-utils';
import { withTtsAudio } from './activation';
import { installTtsViewer } from './host-viewer';

interface Binding { node: SafeElement; play:()=>Promise<void>; chips: {node:SafeElement;play:()=>Promise<void>}[]; message: number; messageId: string; line: string; source: string; illustration: boolean; narration: boolean; quote?: boolean; dead?: boolean; hidden?: boolean; styled?: boolean; state?: string; sound?: boolean; effect?: boolean }
/** BGM markers and effect words become rows of their own while that sound is on. */
function soundCues(): TtsSoundCues | undefined {
  if (!soundReady()) return undefined;
  const s = soundData().settings;
  return s.bgmEnabled || s.sfxEnabled ? { bgm: s.bgmEnabled, sfxRules: s.sfxEnabled ? s.sfxRules : [], storySpan: s.sfxStorySpan } : undefined;
}
const soundOn = () => !!soundCues();
/** Messages a scan reads at once: their calls cross the bridge back to back, a wave never holding Risu long. */
const SCAN_WAVE = 8;
function requests(context: TtsChatContext, index: number): TtsRequest[] {
  const message = context.messages[index]; if (!message || message.role !== 'char') return [];
  const source = String(message.data || '');
  // A cue that named a costume by its name (하린_melony_form) is that person in that costume: the names are read ahead.
  void refreshCostumeNames(context.characterId, context.rosterScope);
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
 * each time that nothing was switched on. With both off none of it is there; switching one on puts it up (and
 * scans the chat, as a start did), switching both off takes it all down.
 */
export async function installTtsHost(): Promise<void> {
  if (installed) return;
  const host = risuHost(); if (!host?.getRootDocument || !host.createMutationObserver) return;
  // What is switched on is in the two stores: read before anything is asked of the page.
  await omniTts.init(); await omniSound.init().catch(error => console.warn('OmniSound', error));
  installed = true;
  let mounted: (() => Promise<void>) | null = null, unloaded = false, tail: Promise<void> = Promise.resolve();
  const sync = (): Promise<void> => tail = tail.catch(() => {}).then(async () => {
    const wanted = !unloaded && (ttsData().settings.enabled || soundOn());
    if (wanted === !!mounted) return;
    if (mounted) { const dispose = mounted; mounted = null; await dispose(); return; }
    mounted = await mountTtsHost(host);
  });
  const failed = (error: unknown) => console.warn('OmniTTS host', error);
  const stops = [subscribeTts(() => { void sync().catch(failed); }), subscribeSound(() => { void sync().catch(failed); })];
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
  const anchored = new Map<number,TtsRequest[]>();
  let visibilityTail: Promise<void> = Promise.resolve(), stateTail: Promise<void> = Promise.resolve();
  // The plugin owns visibility, never a module rule (switching would rewrite the
  // module and redraw every chat). Narration OFF is one <style> outside the chat:
  // a button Risu redraws for each streamed chunk is hidden from its first frame,
  // where hiding it per node let it flash first. A control with no line to read is
  // only known after a scan, so that one is still hidden on the node itself.
  // A quote nobody is named for (b.quote) goes with narration unless 이름 없는 큰따옴표 says 항상 읽기.
  const hidden = (b: Binding) => !b.illustration && !b.sound && (!!b.dead || (!ttsData().settings.narration && (b.narration || (!!b.quote && quoteWithNarration(ttsData().settings)))));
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
      const current = omniTts.current, status = omniTts.player.status;
      const active = status === 'loading' || status === 'playing' || status === 'paused' ? status : '';
      for (const b of bindings.values()) {
        if (disposed) return;
        // ♪ never plays through the voice player; ▶ does, like a line.
        if (b.sound && !b.effect) continue;
        const mine = !!active && !!current && !!b.messageId && b.messageId === current.messageId && (b.illustration || b.line === current.segment.id);
        const want = mine ? active : '';
        if ((b.state || '') !== want) { b.state = want; await b.node.setAttribute('x-omnitts-state', want); }
      }
    });
    return stateTail;
  };
  const bootstrap=()=>{if(bootAttempts<8)schedule(Math.min(5000,400*2**bootAttempts++));};
  // BGM·효과음 buttons work with TTS switched off, so the chat is watched while either is on.
  const active=()=>ttsData().settings.enabled||soundOn();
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
  const bindSound = async (node: SafeElement, request: TtsRequest | undefined, message: number): Promise<string> => {
    let key = await node.getAttribute('x-omnitts-bound');
    if (!key || !bindings.has(key)) { key = uuid(); await node.setAttribute('x-omnitts-bound',key); bindings.set(key,{node,play:async()=>{},chips:[],message:-1,messageId:'',line:'',source:'',illustration:false,narration:false,sound:true}); }
    else await releaseHost(node);
    const b = bindings.get(key)!;
    b.message = message; b.messageId = request?.messageId || ''; b.line = request?.segment.id || ''; b.dead = !request; b.effect = request?.segment.kind === 'sfx';
    b.play = async () => {
      const segment = request?.segment; if (!segment) return;
      if (segment.kind === 'bgm') {
        // ♪ spins until the track is fetched and playing.
        await b.node.setAttribute('x-omnitts-state', 'loading');
        try { if (!await omniSound.playBgmForTags(segment.tags || [], segment.context || '')) throw new Error(soundData().bgm.length ? '이 태그에 맞는 BGM이 없습니다.' : '등록된 BGM이 없습니다. BGM·효과음에서 추가해 주세요.'); }
        finally { await b.node.setAttribute('x-omnitts-state', ''); }
        return;
      }
      if (ttsData().settings.enabled) {
        const reservation = omniTts.reservePlayback();
        const shown = anchored.get(b.message), list = shown?.some(r => r.segment.id === b.line) ? shown : requests(await currentTtsContext({ chatOnly: true }), b.message);
        const index = list.findIndex(r => r.segment.kind === 'sfx' && r.segment.id === b.line);
        if (index < 0) throw new Error('이 효과음의 원문을 찾지 못했습니다. 메시지가 바뀌었다면 잠시 후 다시 눌러 주세요.');
        await withTtsAudio(async () => { if (!await omniTts.playEffect(list, index)) throw new Error(omniTts.notice || `「${segment.text}」에 맞는 효과음이 없습니다.`); }, reservation);
        return;
      }
      if (!await omniSound.playSfxWord(segment.text, segment.context || '')) throw new Error(`「${segment.text}」에 맞는 효과음이 없습니다. 효과음 용어집에서 지정해 주세요.`);
    };
    return key;
  };
  const bind = async (node: SafeElement, illustration: boolean): Promise<string> => {
    let key = await node.getAttribute('x-omnitts-bound');
    if (key && bindings.has(key)) { await releaseHost(node); return key; }
    key = uuid(); await node.setAttribute('x-omnitts-bound',key);
    const b: Binding = {node,play:async()=>{},chips:[],message:-1,messageId:'',line:'',source:'',illustration,narration:false};
    b.play = async () => {
      if (!ttsData().settings.enabled) return;
      const reservation = omniTts.reservePlayback();
      const current = await currentTtsContext({ chatOnly: true });
      if (b.illustration) {
        if (!ttsData().settings.illustration) return;
        const bar = await b.node.getParent(), image = await bar?.getParent();
        try {
          const attrs=image?await hostAttributes(image):{},id=attrs['data-inlay-inline-shot']||attrs['x-inlay-inline-shot'];
          if (!id) throw new Error('삽화 ID를 찾지 못했습니다. 채팅을 다시 열어 주세요.');
          b.messageId = `illustration:${id}`;
          const list = await illustrationTtsRequests(id,current); const cast = await bar?.querySelector('[data-omnitts-cast]');
          try {
            if (cast) { for (const chip of b.chips.splice(0)) await releaseHost(chip.node); await cast.setTextContent(''); for (let i=0;i<list.length;i++) { const chip = await doc.createElement('button'); await chip.setTextContent(list[i].segment.speaker); await chip.setStyleAttribute('box-sizing:border-box;height:36px;padding:0 12px;display:inline-flex;align-items:center;border:1px solid #5ad49b88;border-radius:8px;background:#137448;color:#e4ffec;line-height:1'); b.chips.push({node:chip,play:()=>requestPlay([list[i]],0,omniTts.reservePlayback())}); await cast.appendChild(chip); } }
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
        await requestPlay(list,index,reservation);
      }
    };
    bindings.set(key,b);
    return key;
  };
  const scanOnce = async () => {
    try {
      if (disposed || !active()) return;
      // A remounted chat screen (another bot or chat) gets its own watcher.
      await watchChat();
      const context = await currentTtsContext({ chatOnly: true }).catch(()=>null); if(!context){bootstrap();return;} omniTts.setContext(context);
      if (context.scope !== lastScope) { lastScope = context.scope; lastPrefetch = ''; }
      const live = new Set<string>(), nearby: {distance:number;request:TtsRequest}[] = [];
      const height = await doc.clientHeight();
      const perMessage = new Map<number,TtsRequest[]>();
      // The reply being written: only its finished lines may be voiced ahead.
      const streamingIndex = context.chat.isStreaming === true ? context.messages.length - 1 : -1;
      const unsettled = new Set<TtsRequest>();
      anchored.clear();
      let lines = 0;
      // A message's reads go together, and messages a wave at a time: one after another, every call waited for the
      // last, a scan of a long chat waited over a thousand times (each line's binding, fold and size in turn).
      const readChat = async (chat: SafeElement): Promise<void> => {
        try {
          const [rawNodes, rawSounds] = await Promise.all([ttsData().settings.enabled ? chat.querySelectorAll('[data-omnitts-kind]') : null,
            soundOn() ? chat.querySelectorAll('[data-omni-bgm],[data-omni-sfx]') : null]);
          const [nodes, sounds] = await Promise.all([safeArray(rawNodes), safeArray(rawSounds)]);
          if (!nodes.length && !sounds.length) return;
          lines += nodes.length;
          // One read per message: the rendered line text identifies each control,
          // so the module never has to stamp ids into another module's input.
          const html = await chat.getOuterHTML();
          const index = Number(/\bdata-chat-index="(-?\d+)"/.exec(html.slice(0, html.indexOf('>') + 1))?.[1] ?? NaN);
          const list = Number.isInteger(index) ? perMessage.get(index) ?? requests(context,index) : [];
          if (Number.isInteger(index)) perMessage.set(index,list);
          if (index === streamingIndex) {
            const settled = new Set(settledWhileStreaming(list, String(context.messages[index]?.data ?? '')));
            for (const request of list) if (!settled.has(request)) unsettled.add(request);
          }
          // Sound buttons pair with the message's cues in order, each kind on its own.
          const cuesOf = (kind: 'bgm' | 'sfx') => list.filter(r => r.segment.kind === kind);
          const order = { bgm: 0, sfx: 0 };
          const kinds = await Promise.all(sounds.map(node => node.matches('[data-omni-bgm]')));
          const cues = kinds.map(bgm => { const kind = bgm ? 'bgm' : 'sfx'; return cuesOf(kind)[order[kind]++]; });
          for (const key of await Promise.all(sounds.map((node, j) => bindSound(node, cues[j], index)))) live.add(key);
          if (!nodes.length) return;
          const matches = matchTtsAnchors(ttsAnchorTexts(html), list.map(r => r.segment));
          const shown = new Set<TtsRequest>();
          await Promise.all(nodes.map(async (node, j) => {
            const key = await bind(node, false), b = bindings.get(key)!, request = list[matches[j] ?? -1];
            live.add(key);
            b.message = index; b.messageId = request?.messageId || ''; b.line = request?.segment.id || ''; b.source = request?.sourceKey || ''; b.narration = !!request && ttsWithNarration(request.segment, false); b.quote = !!request && !b.narration && ttsWithNarration(request.segment);
            b.dead = !request;
            await syncVisibility(b);
            if (!request || b.hidden) return;
            // A line inside a folded <details> is not on screen and stays out of
            // the list. Our absolutely placed control still reports a box there,
            // so ask about the fold itself; a zero box covers other hidden panes.
            const [folded, rect] = await Promise.all([b.node.matches('details:not([open]) > :not(summary), details:not([open]) > :not(summary) *'), b.node.getBoundingClientRect()]);
            if (folded || !rect.width || !rect.height) return;
            shown.add(request);
            nearby.push({distance:Math.abs(rect.top+rect.height/2-height/2),request});
          }));
          // Cues keep their place among the lines that are on screen.
          if (shown.size) anchored.set(index, list.filter(r => shown.has(r) || isSoundSegment(r.segment)));
        } finally { await releaseHost(chat); }
      };
      const chats = await safeArray(await doc.querySelectorAll('.risu-chat'));
      for (let at = 0; at < chats.length; at += SCAN_WAVE) await Promise.all(chats.slice(at, at + SCAN_WAVE).map(readChat));
      // The effects on screen are matched and cut ahead, all unknown parts in one request.
      const effects = [...perMessage.values()].flat().filter(r => r.segment.kind === 'sfx');
      if (effects.length) void omniSound.prepareEffects(effects.map(r => ({ text: r.segment.text, context: r.segment.context || '' }))).catch(error => console.warn('OmniSound prepare', error));
      // The tracks the [[bgm:…]] cues on screen would play are fetched before reading reaches them.
      const cues = [...perMessage.values()].flat().filter(r => r.segment.kind === 'bgm' && r.segment.tags?.length);
      if (cues.length) omniSound.prefetchBgmForTags(cues.map(r => ({ tags: r.segment.tags!, scene: r.segment.context || '' })));
      for (const node of await safeArray(await doc.querySelectorAll('[data-omnitts-image] [data-omnitts-play],[x-omnitts-image] [x-omnitts-play]'))) live.add(await bind(node, true));
      for (const [key,b] of bindings) if (!live.has(key)) { await releaseHost(b.node);for (const chip of b.chips) await releaseHost(chip.node); bindings.delete(key); }
      nearby.sort((a,b)=>a.distance-b.distance);
      const reading=nearby[0]?.request;
      let readingList=reading?anchored.get([...anchored.entries()].find(([,list])=>list.includes(reading))?.[0] ?? -1)||[]:[];
      if(!lines){
        // A freshly installed display module may not have re-rendered Risu's
        // existing messages yet. The viewer can still read the original reply.
        const chat=await doc.querySelector('.default-chat-screen');
        try{if(chat&&await chat.clientHeight()>0){let index=context.messages.length-1;while(index>=0&&context.messages[index].role!=='char')index--;readingList=requests(context,index);}}finally{await releaseHost(chat);}
        bootstrap();
      }else bootAttempts=8;
      if (ttsData().settings.enabled) omniTts.reading(readingList);
      await syncState();
      // The line still being written changes with every chunk: it is made once, after the reply ends.
      const selected = nearby.filter(row=>!unsettled.has(row.request)).slice(0,ttsData().settings.prefetch).map(row=>row.request);
      const fingerprint=JSON.stringify([context.scope,selected.map(r=>[r.messageId,r.segment.id,r.segment.text])]);
      // 옴니 뷰어 open over the chat voices what is read there; asking here would cancel that for lines hidden behind it.
      if (viewerCovering()) lastPrefetch='';
      else if (fingerprint !== lastPrefetch) { lastPrefetch=fingerprint; void omniTts.prefetch(selected); }
    } catch (error) { if (ttsData().settings.enabled) console.warn('OmniTTS chat scan',error); }
  };
  const requestScan = (): Promise<void> => {
    if (scanTask) { again = true; return scanTask; }
    scanTask = (async () => { try { do { again = false; await scanOnce(); } while (again && !disposed); } finally { scanTask = undefined; } })();
    return scanTask;
  };
  // While either floating viewer is dragged no scan runs; it waits for the drop.
  const dragging = () => Reflect.get(globalThis,'__OMNI_VIEWER_DRAGGING__') === true;
  // Nor while a scroll hold is putting the view back: a scan reads every message on
  // screen, and those reads would queue in front of the hold's own.
  const scrollHeld = () => { const busy=Reflect.get(globalThis,'__OMNI_SCROLL_BUSY__'); return typeof busy === 'function' && busy() === true; };
  // Behind 옴니 뷰어 the chat is out of sight: no scan (each reads every message and the whole
  // character, and every tap on the viewer asked for one). One runs when it closes.
  let behind = false;
  const schedule = (delay=400) => { if (disposed || timer || !active()) return; if (viewerCovering()) { behind = true; return; } timer=setTimeout(()=>{timer=undefined;if(dragging() || scrollHeld()){schedule(250);return;}void requestScan();},delay); };
  // Like the illustration viewer: watch only the chat screen, and never ask the
  // host about each record. The old whole-page watcher made 2-3 bridge calls per
  // DOM change and then re-read every message, which competed with a drag.
  const watchers: SafeMutationObserver[] = [];
  // A streaming reply changes the chat with every chunk, and a scan reads every message on screen over the bridge:
  // one a second then, not one after another for as long as it streams.
  const onChange = (records: unknown) => { void releaseHost(records).catch(()=>{}); schedule(replyStreamingNow() ? 1000 : 200); };
  // The mark on a watched screen is this instance's own. It used to be "1" for everyone, unmarked as the last step
  // of taking the plugin down; Risu gives that a second before it ends the plugin, and in a long chat the step was not
  // reached. The next instance (an update, a reload) then found the screen marked, watched nothing, and every button
  // drawn after that (a module rewritten, a reply's last render) was one no scan had seen: drawn, and dead to a tap.
  const watchMark = `w${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const watchChat = async () => {
    const screen = await doc.querySelector(`.default-chat-screen:not([x-omnitts-watched="${watchMark}"])`);
    if (!screen) return;
    // A <details> opened or folded changes no node, only its `open`: heard here, so no tap has to ask for a scan.
    try { await screen.setAttribute('x-omnitts-watched',watchMark); const watcher = await host.createMutationObserver!(onChange); await watcher.observe(screen,{childList:true,subtree:true,attributes:true,attributeFilter:['open']}); watchers.push(watcher); }
    finally { await releaseHost(screen); }
  };
  await watchChat();
  const events:{type:string;id:string;options?:AddEventListenerOptions}[]=[];
  const listen=async(type:string,fn:(e:HostPoint)=>void,options?:AddEventListenerOptions)=>{events.push({type,id:await doc.addEventListener(type,fn,options),options});};
  // 옴니 뷰어 lies over the chat: a tap on it reads no line beneath.
  const underViewer=(e:HostPoint)=>{const covers=Reflect.get(globalThis,'__OMNI_VIEWER_COVERS__');return typeof covers==='function'&&!!covers(e.clientX,e.clientY);};
  const findHit=async(e:HostPoint,hover:boolean)=>{
    if(!allowed()||underViewer(e))return;
    const viewer=await doc.querySelector('[x-omnitts-viewer]');
    try{if(viewer&&await hitHost(viewer,e))return;}finally{await releaseHost(viewer);}
    const rows=[...bindings.entries()].filter(([,b])=>!hidden(b)&&!b.dead&&(!hover||!b.sound)&&(b.sound||ttsData().settings.enabled)).flatMap(([key,b])=>[
      ...(!hover||!b.illustration?[{key,node:b.node,play:b.play,illustration:b.illustration||!!b.sound}]:[]),
      ...(!hover?b.chips.map((c,i)=>({key:key+':'+i,node:c.node,play:c.play,illustration:true})):[])
    ]);
    const hits=await Promise.all(rows.map(r=>hitHost(r.node,e)));return rows[hits.indexOf(true)];
  };
  const rowOf=(key:string)=>{const b=bindings.get(key);if(!b||hidden(b)||b.dead||!(b.sound||ttsData().settings.enabled))return null;return {key,node:b.node,play:b.play,illustration:b.illustration||!!b.sound};};
  /**
   * The button the browser gave the tap to (viewer-presence.ts, focusTaps): undefined when none of ours is focused,
   * null when one is but plays nothing. A reply streaming in is drawn again with every chunk, its buttons new
   * nodes each time: one not bound yet is bound by a scan right then, not at the next one a second away.
   */
  const focusedRow=async()=>{
    for(let pass=0;pass<2;pass++){
      const node=await doc.querySelector('[data-omnitts-play]:focus,[x-omnitts-play]:focus,[data-omni-bgm]:focus,[data-omni-sfx]:focus');
      if(!node)return undefined;
      noteFocusTap();
      let key='';try{key=String(await node.getAttribute('x-omnitts-bound')||'');}finally{await releaseHost(node);}
      if(key&&bindings.has(key))return rowOf(key);
      if(!pass)await requestScan();
    }
    return null;
  };
  const tapped=async(e:HostPoint)=>{
    if(!allowed()||underViewer(e))return undefined;
    const focused=await focusedRow();
    if(focused!==undefined)return focused||undefined;
    // Where taps focus, a tap that focused none of ours landed on something else lying over the point (a panel, a
    // menu, a toggle of the message's own). The cast chips are ours too, and a chunk drawn between the tap and this
    // question takes the focus with the node: while a reply streams, the point is asked after all.
    const streaming=replyStreamingNow();
    if(focusTaps()&&!streaming){const chip=await doc.querySelector('[data-omnitts-cast] button:focus');if(!chip)return undefined;await releaseHost(chip);}
    const row=await findHit(e,false);
    if(row)return row;
    // Where a tap focuses nothing (WebKit: every iPhone browser), a button drawn since the last scan is not known here
    // and the tap fell through without a sound or a word. One question finds whether such a button is on screen; only
    // then is the chat scanned and the point asked again.
    if(!streaming){
      const unseen=await doc.querySelector('[data-omnitts-play]:not([x-omnitts-bound]),[x-omnitts-play]:not([x-omnitts-bound])');
      if(!unseen)return undefined;
      await releaseHost(unseen);
    }
    // The buttons known are a second old while a reply streams: the ones on screen now are found and asked again.
    await requestScan();
    return findHit(e,false);
  };
  await listen('click',e=>{
    if(viewerCovering())return;
    // Every tap asked for a whole chat scan (for a <details> it might have folded), a tap on the floating viewer
    // too, right as the viewer asked Risu for its own work; the watcher hears a fold itself now.
    const epoch=++inputEpoch;
    void tapped(e).then(row=>{if(epoch===inputEpoch&&row&&(row.illustration||ttsData().settings.clickPlay))return row.play();}).catch(report);
  });
  // Risu sends every mouseover on its page across the bridge to whoever listens for one: heard only while hover
  // play is switched on.
  const onHover=(e:HostPoint)=>{
    if(!ttsData().settings.hoverPlay||viewerCovering())return;const epoch=++inputEpoch;
    void findHit(e,true).then(row=>{if(epoch!==inputEpoch)return;if(!row){hovered='';return;}if(hovered!==row.key){hovered=row.key;return row.play();}}).catch(report);
  };
  let hoverId='',hoverTail:Promise<void>=Promise.resolve();
  const syncHover=():Promise<void>=>hoverTail=hoverTail.catch(()=>{}).then(async()=>{
    const wanted=!disposed&&ttsData().settings.hoverPlay===true;
    if(wanted&&!hoverId)hoverId=await doc.addEventListener('mouseover',onHover);
    else if(!wanted&&hoverId){const id=hoverId;hoverId='';await doc.removeEventListener('mouseover',id);}
  });
  await syncHover();
  // A scroll is read once it stops: a scan every 0.4 s while it lasted read every message on screen, its calls queued
  // with the scroll's own frames. (A scan due for another reason waits for the stop too.)
  await listen('scroll',()=>{if(timer){clearTimeout(timer);timer=undefined;}schedule(300);},{capture:true,passive:true});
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
    lastPrefetch='';bootAttempts=0;schedule();
  });
  const unsubscribeSound=subscribeSound(()=>{bootAttempts=0;schedule();});
  const unsubscribeState=omniTts.subscribe(()=>{void syncState().catch(error=>console.warn('OmniTTS playing state',error));});
  // The viewer closed: the chat as it is now, and the line playing marked.
  const unsubscribeUncovered=onViewerUncovered(()=>{lastPrefetch='';if(behind){behind=false;schedule(0);}void syncState().catch(error=>console.warn('OmniTTS playing state',error));});
  const seen = new Map<string,string>();
  const output: (arg:ChatOutputListenerArg)=>Promise<void> = async arg=>{
    // The reply is saved: the chat is read again, not the one held while it streamed (chat-output.ts lets that go
    // before anyone here is told).
    if (disposed || !active()) return;
    try { const context=await currentTtsContext({ chatOnly: true }); if (String(arg.char?.chaId)!==context.characterId || String(arg.chat?.id)!==context.chatId) return;
      const index=arg.messageIndex; let list=requests(context,index); if (!list.length) return;
      const key=JSON.stringify([context.scope,index]), signature=compactHash(String(context.messages[index]?.data || '')); if (seen.get(key)===signature) return; seen.set(key,signature); if (seen.size>100) seen.delete(seen.keys().next().value!);
      const s=ttsData().settings, reads=s.enabled&&s.autoReply;
      // The reply's music starts now, unless continuous reading reaches its cue itself.
      // With no [[bgm:…]] tag (or with 「메시지 문장 전체」) the reply's text picks the track.
      const bgm=list.find(r=>r.segment.kind==='bgm');
      if (soundReady() && !(bgm && reads&&s.continuous&&soundData().settings.listBgm)) void omniSound.playBgmForReply(String(context.messages[index]?.data||''),bgm?.segment.tags,bgm?.segment.context||'').catch(report);
      // 옴니 뷰어 voices the reply as it is read there (and the chat is behind it): nothing is read from here.
      if (!reads || viewerCovering()) { schedule(); return; }
      // Let Risu render the reply first so panels other modules drew are skipped.
      await sleep(250); await requestScan();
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
    if (!b) return;
    const screen = await doc.querySelector('.default-chat-screen');
    try {
      const page = await doc.getBoundingClientRect(), before = screen ? await screen.getBoundingClientRect() : null;
      await b.node.scrollIntoView({ block: 'center', inline: 'nearest' });
      const after = screen ? await screen.getBoundingClientRect() : null;
      if (!screen || !before || !after || (Math.abs(after.top - before.top) <= 1 && Math.abs(after.left - before.left) <= 1)) return;
      // Risu's page normally sits at 0,0: return it there exactly. Otherwise
      // keep the whole chat screen in view.
      if (Math.abs(page.top) <= 1 && Math.abs(page.left) <= 1) await doc.scrollIntoView({ block: 'start', inline: 'start' });
      else await screen.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } finally { await releaseHost(screen); }
  };
  await syncVisibility().catch(error=>console.warn('OmniTTS button visibility',error));
  const viewer=await installTtsViewer(doc,revealInChat);flash=viewer.flash;await requestScan();
  return async()=>{disposed=true;await syncNarrationRule().catch(()=>{});await syncHover().catch(()=>{});inputEpoch++;clearTimeout(timer);unsubscribe();unsubscribeSound();unsubscribeState();unsubscribeUncovered();omniTts.stop();for(const watcher of watchers.splice(0))await disconnectHost(watcher);for(const e of events)await doc.removeEventListener(e.type,e.id,e.options);await removeChatOutputListener(output);for(const b of bindings.values()){await releaseHost(b.node);for(const c of b.chips)await releaseHost(c.node);}bindings.clear();await viewer.dispose();
    // The screens it watched are marked so: unmarked, the next time it is put up watches them again.
    for(const screen of await safeArray(await doc.querySelectorAll(`[x-omnitts-watched="${watchMark}"]`))){await screen.setAttribute('x-omnitts-watched','0').catch(()=>{});await releaseHost(screen);}
    await releaseHost(doc);};
}
