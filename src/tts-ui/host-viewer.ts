import { omniTts, type TtsRequest } from '../services/tts-runtime';
import { ttsData, updateTtsSettings, subscribeTts } from '../storage/tts-store';
import { directInput, listenAt, pressAt } from '../services/host-input';
import { hostMotion, openTtsSettings, hitHost, releaseHost, safeArray, type HostPoint } from './host-utils';
import { bindTtsDrag } from './host-drag';
import { esc } from './common';
import { withTtsAudio } from './activation';
import type { TtsSegment } from '../core/tts-types';
import { omniSound } from '../services/sound-runtime';
import { soundData, updateSoundSettings, subscribeSound } from '../storage/sound-store';
import { currentTtsContext } from '../services/tts-context';
import { onViewerUncovered, viewerCovering } from '../services/viewer-presence';
import { watchChatScreen } from '../services/chat-screen-watch';
import { focusSoundPanel, setSoundPage } from '../sound-ui/page';
import { parseTtsMessage } from '../domain/tts/segment';
import { voiceTagMode, withoutVoiceTags } from '../domain/tts/voice-tags';
import { resolveTtsSpeaker, ttsWithNarration } from '../domain/tts/identity';
import { deckCard, deckPainter, deckSlots, onDeck } from '../services/sound-deck';
import { hideToast, showToast } from '../services/host-toasts';
import { ttsNoticeCard } from '../domain/tts/notice-words';

/** The BGM bar opens above the header; a top-anchored viewer moves up by this much so the header stays put. */
const BGM_H = 128;
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

const LINE_STYLE='backdrop-filter:none!important;-webkit-backdrop-filter:none!important;box-shadow:none;text-shadow:none;transition:none;display:block;width:100%;box-sizing:border-box;margin:0 0 3px;padding:5px 8px;min-height:30px;border:1px solid var(--nx-line,#ffffff18);border-radius:8px;color:var(--nx-text,#eee);text-align:left;font:inherit;cursor:pointer;';

/**
 * Sound once had a window of its own on the chat when the floating viewer was off. It no longer shows: the deck is the
 * one window, and with it off sound is heard and worked from the messages. The frame is still drawn for the host tests
 * that grew up on it (they switch it on here) until the docked card is tested on its own; then it goes.
 */
let alone = false;
export function ttsWindowAlone(on: boolean): void { alone = on; }

export async function installTtsViewer(doc: SafeDocument, revealInChat: () => Promise<void>, refreshReading: () => Promise<void>): Promise<{dispose:()=>Promise<void>;flash:(message:string)=>void}> {
  const body = await doc.querySelector('body'); if (!body) return {dispose:async()=>{},flash:()=>{}};
  await omniSound.init().catch(error=>console.warn('OmniSound',error));
  const bgmOpen=()=>{try{return soundData().settings.viewerBgm;}catch{return false;}};
  for(const node of await safeArray(await doc.querySelectorAll('[x-omnitts-viewer],[x-omnitts-toast]'))){await node.remove();await releaseHost(node);}
  const own = await doc.createElement('div');
  await own.setAttribute('x-omnitts-viewer','1');
  await body.appendChild(own);await releaseHost(body);
  // Where it paints: its own window, or, while the floating viewer's deck is up, the deck's card slot (sound-deck.ts).
  // Docked there is no frame of its own, no drag and no minimise: the deck is the window.
  let viewer: SafeElement = own;
  const docked = () => viewer !== own;
  const miniActions=new Map<string,{node:SafeElement;run:()=>unknown}>();
  let miniSignature='';
  let inChat = false, disposed=false, clickEpoch=0;
  // When it shows: on the chat screen, with the frozen UI up, and 옴니 뷰어 not over it. It hides when the page is going or
  // Risu has drawn its own settings in place of the chat (__OMNI_HOST_GONE__); the floating viewer tells it when that
  // changes (__OMNI_TTS_REFRESH_VISIBILITY__).
  const shownHere = () => { const blocked=Reflect.get(globalThis,'__OMNI_TTS_HOST_BLOCKED__'),gone=Reflect.get(globalThis,'__OMNI_HOST_GONE__'); return !disposed && inChat && !viewerCovering() && typeof blocked === 'function' && !(typeof gone === 'function' && gone()); };
  // When it works: shown, and no window of ours over it (settings, 크게보기). Those sit higher (z-index 1000 and up, this
  // window 970), so they cover it. It stays drawn under them and takes no press, drag or tick, and nothing has to watch
  // for them to open or close.
  const allowed = () => { const blocked=Reflect.get(globalThis,'__OMNI_TTS_HOST_BLOCKED__'); return shownHere() && typeof blocked === 'function' && !blocked(); };
  const stopButtons=new Map<SafeElement,()=>Promise<void>>();
  const forgetButton=async(node:SafeElement)=>{
    const stop=stopButtons.get(node);stopButtons.delete(node);
    await stop?.();await releaseHost(node);
  };
  const wireButton=async(node:SafeElement,id:string,run:()=>unknown)=>{
    if(!directInput())return;
    const slider=['volume','seek','bgm-seek','bgm-volume','bgm-duck'].includes(id);
    const stop=slider ? await pressAt(doc,node,e=>slideDown(e,id),()=>stopSlide(),()=>stopSlide())
      : await listenAt(node,'click',()=>{if(!disposed&&allowed()&&!drag?.suppressClick&&!drag?.busy)act(run);});
    stopButtons.set(node,stop);
  };
  const actions=new Map<string,{node:SafeElement;run:()=>unknown}>(),events:{type:string;id:string}[]=[];
  let listViewport: SafeElement | undefined;
  let drag:Awaited<ReturnType<typeof bindTtsDrag>>|undefined;
  let painting=false, again=false, signature='', toastSignature='', frameSignature='', stateSignature='', notice='', noticeUntil=0, noticeTimer: ReturnType<typeof setTimeout> | undefined;
  let currentLine = -1, locating = false;
  // The BGM track list, opened from the track name. Not a <select>: SafeDOM gives
  // neither its change event nor its value, so it is a list of rows like ☷.
  let bgmPicking = false, bgmGuessing = false;
  // Docked, 목록 and 설정 are drawn like the deck's own buttons (the 설정 card wears the same sliders), so the row fits
  // one line on a phone; 인물 is left out there, the deck has its own 인물 card right below.
  const LIST_ICON = 'M9 6h11 M9 12h11 M9 18h11 M4.5 6h.01 M4.5 12h.01 M4.5 18h.01', SETTINGS_ICON = 'M4 7h10 M18 7h2 M4 17h4 M12 17h8 M16 5v4 M10 15v4';
  const glyph = (d:string) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="display:block;margin:auto" aria-hidden="true"><path d="${d}"/></svg>`;
  const togglePlay = () => {
    if (omniTts.player.status === 'playing') return omniTts.pause();
    if (omniTts.player.status === 'paused' && omniTts.player.ready) return omniTts.player.resume();
    const reservation = omniTts.reservePlayback();
    return withTtsAudio(async () => {
      await refreshReading();
      if (!disposed && omniTts.playbackReserved(reservation)) await omniTts.replay(reservation);
    }, reservation);
  };
  const act = (f:()=>unknown) => { try { Promise.resolve(f()).catch(error=>omniTts.report(error)); } catch(error) { omniTts.report(error); } };
  const control = (id:string,label:string,title:string,active=false) => `<button data-tts-control="${id}" title="${title}" aria-label="${title}" style="backdrop-filter:none!important;-webkit-backdrop-filter:none!important;box-shadow:none;text-shadow:none;transition:none;color:${active?'var(--nx-accent-ink,#eee)':'var(--nx-text,#eee)'};background:${active?'var(--nx-accent,#7132f599)':'var(--nx-panel2,#11182780)'};border:1px solid var(--nx-line,#ffffff18);border-radius:8px;min-width:36px;min-height:36px;padding:5px;cursor:pointer">${label}</button>`;
  const paint=async()=>{
    if(disposed)return;
    if(painting){again=true;return;} painting=true;
    try {
      const s=ttsData().settings,q=omniTts.queue.status,state=omniTts.player.status;
      // A failed click explains itself; background generation keeps the opt-in toast. Both are a card of the one toast
      // lane (services/host-toasts.ts), in words: it said "음성 생성 2/3 · 대기 4", the 3 being how many may run at once.
      const failing=!!notice&&Date.now()<noticeUntil;
      const shown=s.enabled&&shownHere()&&(failing||(s.toast&&q.active>0));
      const notes=failing?ttsNoticeCard(notice):{title:'대사 목소리 만드는 중',detail:`지금 ${q.active}줄${q.waiting?` · 남은 ${q.waiting}줄`:''}`,tone:'busy' as const};
      // Hidden, it does not follow the queue: every voice made changed its text.
      const toastNext=shown?JSON.stringify(notes):'hidden';
      if(toastNext!==toastSignature){toastSignature=toastNext;await(shown?showToast("tts",notes):hideToast('tts'));}
      if(drag?.busy)return;
      const dock=docked(),card=deckCard(),min=!dock&&s.minimized;
      const bgmLift=!dock&&!min&&bgmOpen()?BGM_H:0;
      const placement=s.viewerAnchor?`right:min(${Math.max(8,s.viewerAnchor.right)}px,calc(100vw - ${min?46:310}px));top:min(${Math.max(8,s.viewerAnchor.top-bgmLift)}px,calc(100dvh - 64px));max-height:calc(100dvh - min(${Math.max(8,s.viewerAnchor.top-bgmLift)}px,calc(100dvh - 64px)) - 8px)`:'right:16px;bottom:16px;max-height:80vh';
      // Docked, it shows while its card is the one open: 대사 with TTS on, 음악 whenever its button is there.
      // With no deck up there is no window: sound's place on the screen is the deck's 대사 and 음악 cards, nowhere else.
      const visible=dock?shownHere()&&((card==='voice'&&s.enabled)||card==='music'):alone&&s.enabled&&s.viewer&&shownHere();
      const frame=dock?`display:${visible?'block':'none'};color:var(--nx-text,#eee);font:12px/1.5 system-ui,sans-serif`:`position:fixed;${placement};z-index:970;will-change:transform;contain:layout style;width:${min?'38px':'min(302px,calc(100vw - 24px))'};overflow:auto;border:1px solid #ffffff26;border-radius:12px;background:rgba(16,22,34,.82);color:#eee;text-shadow:none;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none;user-select:none;-webkit-user-select:none;font:12px/1.5 sans-serif;display:${visible?'block':'none'}`;
      if(frame!==frameSignature){frameSignature=frame;await viewer.setStyleAttribute(frame);}
      // Out of sight nothing inside is drawn: it is drawn afresh, once, when it shows again.
      if(!visible){signature='';stateSignature='';await paintMini();return;}
      // Playback state is painted in place below: re-rendering would reset the list scroll.
      const picking=bgmPicking&&(dock?card==='music':bgmOpen()&&!min);
      // 캐시 작업 lives under 배속·볼륨 now: a panel left open on it opens there.
      const shownPanel=s.panel==='cache'?'audio':s.panel;
      const next=JSON.stringify([dock,card,(dock?card==='music':bgmOpen()&&!min)?bgmState():null,picking?soundData().bgm.map(item=>[item.key,item.name,item.folder]):null,min,s.panel,s.narration,s.continuous,s.rate,s.volume,s.rates,s.panel==='list'?omniTts.list.map(r=>[r.messageId,r.segment.id,r.segment.text]):null,shownPanel==='audio'?[q,omniTts.cache.count,omniTts.cache.bytes]:null]); if(next===signature){await paintState();return;} signature=next;stateSignature='';currentLine=-1;
      for(const action of actions.values())await forgetButton(action.node);actions.clear();
      await releaseHost(listViewport); listViewport = undefined;
      const header=`<div data-tts-header="1" style="display:flex;gap:3px;align-items:center;${dock?'':'cursor:grab;'}touch-action:none;user-select:none;padding:${min?'0':'4px'}">${min?'':`<span data-tts-state="1" style="width:16px;text-align:center">${stateIcon(state)}</span>${control('narration',dock?'나레이션':'▤','나레이션 읽기',s.narration)}${control('audio',`${s.rate}×`,'배속·볼륨',shownPanel==='audio'&&!picking)}${dock?'':control('people','👨‍👩‍👧‍👦','이 메시지의 TTS 캐릭터')}${control('list',dock?glyph(LIST_ICON):'☷','현재 메시지 음성 목록',s.panel==='list'&&!picking)}<span style="flex:1;display:flex;justify-content:center">${dock?'':control('bgm','♪','BGM',bgmOpen())}</span>${control('settings',dock?glyph(SETTINGS_ICON):'⚙','TTS 설정')}`}${dock?'':control('minimize',min?'+':'−',min?'펼치기':'최소화')}</div>`;
      const current=omniTts.current;
      let panel='';
      if(shownPanel==='audio')panel=`<div style="display:flex;gap:4px;flex-wrap:wrap">${s.rates.map((r,i)=>control(`rate-${i}`,`${r}×`,'배속',r===s.rate)).join('')}</div><div style="display:flex;gap:6px;align-items:center;margin-top:7px"><span>볼륨 ${Math.round(s.volume*100)}%</span><button data-tts-control="volume" aria-label="볼륨 조절" role="slider" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(s.volume*100)}" style="flex:1;height:32px;touch-action:none;border:1px solid var(--nx-line,#ffffff30);background:linear-gradient(to right,var(--nx-accent,#7132f5) ${s.volume*100}%,var(--nx-panel2,#283043) 0);border-radius:6px"></button></div><div style="margin-top:7px;color:var(--nx-mute,#9aa3b5);font-size:11px">생성 ${q.active}/${s.concurrency} · 대기 ${q.waiting} · 캐시 ${omniTts.cache.count}개 · ${(omniTts.cache.bytes/1024/1024).toFixed(1)} MB</div>`;
      if(s.panel==='list')panel=`<div data-tts-list-scroll="1" style="max-height:max(0px,min(240px,35dvh,calc(80vh - 170px)));overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;touch-action:pan-y">${omniTts.list.map((r,i)=>s.narration||!ttsWithNarration(r.segment)?`<button data-tts-control="line-${i}" title="재생" aria-label="${esc(lineLabel(r.segment))} 재생" style="${LINE_STYLE}background:var(--nx-panel2,#11182780)">${lineHtml(r.segment)}</button>`:'').join('')}</div>`;
      // The track list stands in for whichever panel is open; closing it brings that one back.
      if(picking)panel=bgmPicker();
      // Fixed rows in a fixed order: the line, the controls, then the seek bar.
      // Panels open below them, so toggling one never moves the player.
      const content=min?'':`<div style="padding:4px 9px 9px"><div data-tts-current="1" style="height:22px;line-height:22px;overflow:hidden">${current?lineHtml(current.segment):''}</div><div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin-top:6px">${control('continuous','↪','다음 구간 이어 읽기',s.continuous)}${control('locate','⌖','목록에서 지금 줄 찾기')}${control('previous','|◀','이전')}${control('play','▶','재생·일시정지')}${control('next','▶|','다음')}${control('regenerate','↻','이 줄 음성 다시 만들기')}${control('stop','■','정지')}</div><div style="display:flex;align-items:center;gap:6px;margin-top:7px"><small data-tts-time="1" style="min-width:58px">0:00</small><button data-tts-control="seek" aria-label="재생 위치" style="flex:1;border:1px solid var(--nx-line,#ffffff24);background:var(--nx-panel2,#283043);height:12px;border-radius:6px"></button></div>${panel?`<div style="border-top:1px solid var(--nx-line,#ffffff24);margin-top:8px;padding-top:7px;overflow:hidden">${panel}</div>`:''}</div>`;
      await viewer.setInnerHTML(dock?(card==='music'?bgmBar()+(picking?`<div style="padding:7px 9px 9px">${bgmPicker()}</div>`:''):header+content):(bgmLift?bgmBar():'')+header+content);
      // The card is as tall as what it holds: the deck reads where it is again.
      if(dock)deckSlots()?.resized();
      listViewport = await viewer.querySelector('[data-tts-list-scroll]') || undefined;
      const bind=async(id:string,callback:()=>unknown)=>{const node=await viewer.querySelector(`[data-tts-control="${id}"]`);if(node){actions.set(id,{node,run:callback});await wireButton(node,id,callback);}};
      await bind('minimize',async()=>{const rect=await own.getBoundingClientRect(),width=await doc.clientWidth();await updateTtsSettings({minimized:!ttsData().settings.minimized,viewerAnchor:ttsData().settings.viewerAnchor||{right:Math.max(8,width-rect.right),top:rect.top+(bgmOpen()?BGM_H:0)}});});
      if(min){await paintMini();return;}
      await bind('settings',openTtsSettings);
      await bind('bgm',()=>{bgmPicking=false;return updateSoundSettings({viewerBgm:!bgmOpen()});});
      await bind('bgm-play',()=>omniSound.toggleBgm());
      // Opening the list fetches the tracks around the current one ahead.
      await bind('bgm-pick',()=>{bgmPicking=!bgmPicking;if(bgmPicking)omniSound.prefetchBgmAround(omniSound.player.bgmKey||soundData().bgm[0]?.key||'');return paint();});
      await bind('bgm-seek',()=>{});
      await bind('bgm-guess',async()=>{
        if(bgmGuessing)return;
        bgmGuessing=true;await paint();
        try{await omniSound.guessBgm(await bgmScene());}
        catch(error){flash(String((error as Error)?.message||error));}
        finally{bgmGuessing=false;await paint();}
      });
      if(picking)for(const [i,item] of soundData().bgm.entries())await bind(`bgm-item-${i}`,async()=>{
        bgmPicking=false;
        // Picking a track means music: BGM turns on with it.
        if(!soundData().settings.bgmEnabled)await updateSoundSettings({bgmEnabled:true});
        await omniSound.play(item);await paint();
      });
      await bind('bgm-volume',()=>{});await bind('bgm-duck',()=>{});await bind('bgm-follow',()=>updateSoundSettings({listBgm:!soundData().settings.listBgm}));await bind('narration',()=>updateTtsSettings({narration:!ttsData().settings.narration}));await bind('continuous',()=>updateTtsSettings({continuous:!ttsData().settings.continuous}));
      for (const name of ['audio','list'] as const) await bind(name, async () => {
        const open = ttsData().settings.panel === 'cache' ? 'audio' : ttsData().settings.panel;
        const shown = open === name && !picking;
        bgmPicking = false;
        if (shown) return updateTtsSettings({panel:''});
        if (name === 'list') await refreshReading();
        if (!disposed) return open === name ? paint() : updateTtsSettings({panel:name});
      });
      // 👨‍👩‍👧‍👦: TTS 캐릭터 with this message's people searched, as 옴니 뷰어's.
      await bind('people',async()=>{const names=await readingPeople();const ui2=Reflect.get(globalThis,'__OMNI_UI2_OPEN__');if(typeof ui2==='function'&&await (ui2 as (spec:{place:string;person?:string;tab?:number})=>Promise<boolean>)(names.length===1?{place:'chars',person:names[0],tab:2}:{place:'chars'}))return;setSoundPage('people');focusSoundPanel('tts-characters',names.join(', '));await openTtsSettings();});
      await bind('locate',async()=>{locating=true;void revealInChat().catch(error=>omniTts.report(error));if(ttsData().settings.panel!=='list')await updateTtsSettings({panel:'list'});else{stateSignature='';await paintState();}});
      await bind('regenerate',()=>withTtsAudio(()=>omniTts.regenerate()));
      await bind('stop',()=>omniTts.stop());await bind('previous',()=>withTtsAudio(()=>omniTts.next(-1)));await bind('next',()=>withTtsAudio(()=>omniTts.next(1)));
      await bind('play',togglePlay);
      // Only what is drawn is looked for: with the list folded every line of the chat was asked for (and found
      // nowhere), and the list being in the signature drew the whole window again at each line a reply finished.
      if(shownPanel==='audio')for(let i=0;i<s.rates.length;i++)await bind(`rate-${i}`,()=>updateTtsSettings({rate:s.rates[i]}));
      if(s.panel==='list')for(let i=0;i<omniTts.list.length;i++)await bind(`line-${i}`,()=>{const list=[...omniTts.list],reservation=omniTts.reservePlayback();return withTtsAudio(()=>omniTts.play(list,i,reservation),reservation);});
      await bind('volume',()=>{});await bind('seek',()=>{});
      await paintState();
    } finally {painting=false;if(again){again=false;void paint();}}
  };
  /** The mini bar of the deck: play, and the line being read (a tap opens 대사). Painted only when it changes. */
  async function paintMini(): Promise<void> {
    const node=deckSlots()?.mini;
    if(!node){miniSignature='';return;}
    // Under 옴니 뷰어 nobody sees it: it is painted when the viewer closes (onViewerUncovered), not on every line read there.
    if(viewerCovering())return;
    const s=ttsData().settings,state=omniTts.player.status,current=omniTts.current;
    const next=JSON.stringify([s.enabled,state==='playing',current?.messageId,current?.segment.id,current?.segment.text]);
    if(next===miniSignature)return;miniSignature=next;
    for(const action of miniActions.values())await forgetButton(action.node);miniActions.clear();
    const round='flex:none;width:30px;height:30px;border-radius:50%;border:0;padding:0;cursor:pointer;font:inherit;line-height:1;';
    await node.setInnerHTML(`<button data-tts-control="mini-play" aria-label="재생·일시정지" style="${round}background:${state==='playing'?'var(--nx-accent,#7132f599)':'var(--nx-panel2,#11182780)'};color:${state==='playing'?'var(--nx-accent-ink,#eee)':'var(--nx-text,#eee)'}">${state==='playing'?'Ⅱ':'▶'}</button><button data-tts-control="mini-line" aria-label="대사 열기" style="flex:1;min-width:0;height:30px;border:0;padding:0;background:none;cursor:pointer;font:inherit;color:var(--nx-mute,#9aa3b5);text-align:left;overflow:hidden">${current?lineHtml(current.segment):'대사'}</button>`);
    const bindMini=async(id:string,run:()=>unknown)=>{const found=await node.querySelector(`[data-tts-control="${id}"]`);if(found){miniActions.set(id,{node:found,run});await wireButton(found,id,run);}};
    await bindMini('mini-play',togglePlay);
    await bindMini('mini-line',()=>deckSlots()?.toggle('voice'));
  }
  async function paintState(): Promise<void> {
    const s=ttsData().settings,state=omniTts.player.status,current=omniTts.current;
    await paintMini();
    if(!docked()&&s.minimized)return;
    const line=current?omniTts.list.findIndex(r=>r.messageId===current.messageId&&r.segment.id===current.segment.id):-1;
    const next=JSON.stringify([state,current?.messageId,current?.segment.id,current?.segment.text,line]);
    if(next===stateSignature)return;stateSignature=next;
    const icon=await viewer.querySelector('[data-tts-state]'),text=await viewer.querySelector('[data-tts-current]');
    try{
      await icon?.setTextContent(stateIcon(state));
      await text?.setInnerHTML(current?lineHtml(current.segment):'');
    }finally{await releaseHost(icon);await releaseHost(text);}
    const play=actions.get('play')?.node;
    if(play){await play.setTextContent(state==='playing'?'Ⅱ':'▶');await play.setStyle('background',state==='playing'?'var(--nx-accent,#7132f599)':'var(--nx-panel2,#11182780)');await play.setStyle('color',state==='playing'?'var(--nx-accent-ink,#eee)':'var(--nx-text,#eee)');}
    if(currentLine!==line){
      const old=actions.get(`line-${currentLine}`)?.node,fresh=actions.get(`line-${line}`)?.node;
      if(old){await old.setStyle('background','var(--nx-panel2,#11182780)');await old.setStyle('color','var(--nx-text,#eee)');}
      if(fresh){await fresh.setStyle('background','var(--nx-accent,#7132f599)');await fresh.setStyle('color','var(--nx-accent-ink,#eee)');}
      currentLine=line;
    }
    if(locating&&s.panel==='list'){
      locating=false;
      // "nearest" only moves the list itself, and not at all when the row is
      // already visible, so the chat page behind never jumps.
      await actions.get(`line-${line}`)?.node.scrollIntoView({block:'nearest',inline:'nearest'});
    }
  }
  function bgmState(){const player=omniSound.player,s=soundData().settings;return [s.bgmEnabled,player.bgmKey,player.bgmPlaying,omniSound.bgmName(),bgmPicking,bgmGuessing,omniSound.bgmLoading,s.bgmVolume,s.duck,s.listBgm];}
  const bgmFill=(p:{current:number;duration:number})=>`linear-gradient(to right,var(--nx-accent,#7132f5) ${p.duration>0?p.current/p.duration*100:0}%,var(--nx-panel2,#283043) 0)`;
  // The TTS module (on whenever the viewer shows) defines omnitts-spin.
  const SPIN='<span aria-hidden="true" style="display:inline-block;box-sizing:border-box;width:13px;height:13px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;vertical-align:-2px;animation:omnitts-spin .8s linear infinite"></span>';
  /** A level slider for the bar, a row of its own: label, value and a track a tap or drag sets. The track is drawn
   * 12px tall in a 26px button, so a finger finds it (two to a row at 10px, they were hard to hit on a phone). */
  const level=(id:string,label:string,value:number,title:string)=>`<div style="display:flex;align-items:center;gap:8px;height:26px"><small style="flex:none;width:68px;white-space:nowrap;line-height:26px">${label} ${Math.round(value*100)}%</small><button data-tts-control="${id}" aria-label="${title}" role="slider" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(value*100)}" style="flex:1;min-width:0;height:26px;padding:7px 0;margin:0;border:0;background:none;cursor:pointer;touch-action:none"><span style="display:block;height:12px;box-sizing:border-box;border:1px solid var(--nx-line,#ffffff24);border-radius:6px;background:linear-gradient(to right,var(--nx-accent,#7132f5) ${value*100}%,var(--nx-panel2,#283043) 0)"></span></button></div>`;
  /**
   * BGM bar: the time and its seek bar on top (like the voice bar), then play,
   * the track (opens the track list) and on/off. Repainted with the viewer; the
   * time ticks separately.
   */
  function bgmBar():string{
    const s=soundData().settings,playing=omniSound.player.bgmPlaying,p=omniSound.player.bgmProgress;
    const name=esc(omniSound.bgmName()||(soundData().bgm.length?'곡 고르기':'BGM 없음'));
    return `<div data-tts-bgm="1" style="height:${BGM_H}px;box-sizing:border-box;padding:6px 9px;border-bottom:1px solid var(--nx-line,#ffffff24)">`
      +`<div style="display:flex;align-items:center;gap:6px;height:14px"><small data-tts-bgm-time="1" style="min-width:58px;line-height:14px">${clock(p.current)} / ${clock(p.duration)}</small><button data-tts-control="bgm-seek" aria-label="BGM 재생 위치" style="flex:1;border:1px solid var(--nx-line,#ffffff24);background:${bgmFill(p)};height:10px;border-radius:5px;padding:0;cursor:pointer"></button></div>`
      +`<div style="display:flex;gap:6px;align-items:center;margin-top:6px">${control('bgm-play',omniSound.bgmLoading?SPIN:playing?'Ⅱ':'▶','BGM 재생·일시정지',playing||!!omniSound.bgmLoading)}`
      +`<button data-tts-control="bgm-pick" title="BGM 곡 고르기" aria-label="BGM 곡 고르기" aria-expanded="${bgmPicking}" style="${LINE_STYLE}flex:1;min-width:0;width:auto;margin:0;min-height:36px;display:flex;align-items:center;gap:4px;background:${bgmPicking?'var(--nx-accent,#7132f599)':'var(--nx-panel2,#11182780)'}"><span style="flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">♪ ${name}</span><span aria-hidden="true">${bgmPicking?'▴':'▾'}</span></button>`
      // BGM on/off lives in the settings. The last button is 「TTS 목록·이어 읽기에 BGM」: reading switches to the track its ♪ rows name.
      +`${control('bgm-guess',bgmGuessing?'…':'⚡','이 메시지로 곡 고르기 (JEV·LLM)',bgmGuessing)}${control('bgm-follow','자동',s.listBgm?'TTS 읽는 위치의 BGM 자동 전환 · 켜짐':'TTS 읽는 위치의 BGM 자동 전환 · 꺼짐',s.listBgm)}</div>`
      +`<div style="display:flex;flex-direction:column;gap:2px;margin-top:4px">${level('bgm-volume','BGM',s.bgmVolume,'BGM 볼륨')}${level('bgm-duck','TTS 중',s.duck,'TTS 재생 중 BGM 크기')}</div></div>`;
  }
  /** The BGM list by folder; the track that plays is marked. */
  function bgmPicker():string{
    const items=soundData().bgm,current=omniSound.player.bgmKey;
    if(!items.length)return '등록된 BGM이 없습니다. BGM·효과음 설정에서 추가해 주세요.';
    const folders=[...soundData().folders.bgm.filter(folder=>items.some(item=>item.folder===folder)),...(items.some(item=>!item.folder||!soundData().folders.bgm.includes(item.folder))?['']:[])];
    const row=(i:number)=>{const item=items[i]!;return `<button data-tts-control="bgm-item-${i}" title="${esc(item.name)} 재생" aria-label="${esc(item.name)} 재생" style="${LINE_STYLE}background:${item.key===current?'var(--nx-accent,#7132f599)':'var(--nx-panel2,#11182780)'}">♪ ${esc(item.name)}${item.tags.length?` <small style="color:var(--nx-mute,#9aa3b5)">${esc(item.tags.slice(0,4).join(', '))}</small>`:''}</button>`;};
    return `<div data-tts-list-scroll="1" style="max-height:max(0px,min(240px,35dvh,calc(80vh - 170px)));overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;touch-action:pan-y">${folders.map(folder=>{
      const rows=items.map((item,i)=>({item,i})).filter(({item})=>folder?item.folder===folder:!item.folder||!soundData().folders.bgm.includes(item.folder)).map(({i})=>row(i)).join('');
      return `<div style="margin:4px 0 3px;color:var(--nx-mute,#9aa3b5);font-size:11px">${esc(folder||'미분류')}</div>${rows}`;
    }).join('')}</div>`;
  }
  /** The TTS characters of the message being read (else the newest reply), in the order they first speak. */
  async function readingPeople():Promise<string[]>{
    let rows:readonly TtsRequest[]=omniTts.list;
    if(!rows.length){
      const context=await currentTtsContext({chatOnly:true}),index=context.messages.map(message=>message.role).lastIndexOf('char');
      rows=index<0?[]:parseTtsMessage(String(context.messages[index]?.data??'')).map(segment=>({context,messageId:'',sourceKey:'',segment}));
    }
    const names:string[]=[];
    for(const row of rows){
      const speaker=row.segment.speaker,person=speaker?resolveTtsSpeaker(speaker,ttsData().characters,row.context.rosterScope):null;
      if(person&&!names.includes(person.name))names.push(person.name);
    }
    return names;
  }
  /** ⚡ reads the reply being read, else the newest reply on screen; the BGM picker does the rest. */
  async function bgmScene():Promise<string>{
    const messages=(await currentTtsContext({chatOnly:true})).messages,current=omniTts.current;
    const reading=current&&messages.find(message=>String(message.chatId||message.id||'')===current.messageId);
    const latest=[...messages].reverse().find(message=>message.role==='char');
    return String((reading||latest)?.data??'');
  }
  /** The time and the seek bar fill, in place. */
  async function paintBgmTime():Promise<void>{
    const node=await viewer.querySelector('[data-tts-bgm-time]'),seek=actions.get('bgm-seek')?.node;
    try{const p=omniSound.player.bgmProgress;await node?.setTextContent(`${clock(p.current)} / ${clock(p.duration)}`);await seek?.setStyle('background',bgmFill(p));}
    finally{await releaseHost(node);}
  }
  function stateIcon(state:string):string{return state==='playing'?'◉':state==='loading'?'◌':state==='paused'?'Ⅱ':'○';}
  const CUE:Partial<Record<TtsSegment['kind'],[string,string,string]>>={bgm:['♪','BGM','var(--nx-mute,#9aa3b5)'],sfx:['▶','효과음','var(--nx-mute,#9aa3b5)']};
  // 대사 중간 감정 태그 are heard, not shown: the list reads like the chat.
  function shownText(segment:TtsSegment):string{const text=segment.spoken??segment.text;const tags=voiceTagMode(ttsData().settings);return tags?withoutVoiceTags(text,tags):text;}
  function lineLabel(segment:TtsSegment):string{const cue=CUE[segment.kind];if(cue)return `${cue[1]}: ${segment.text}`;const text=shownText(segment);return segment.speaker?`${segment.speaker}: ${text}`:segment.monologue?`혼잣말: ${text}`:text;}
  // One line per entry: "speaker: text", narration without a colon, tone as a chip.
  // BGM·효과음 cues are gray rows: what plays there, never read aloud.
  function lineHtml(segment:TtsSegment):string{
    const cue=CUE[segment.kind];
    if(cue)return `<span style="display:flex;align-items:center;gap:6px;min-width:0;width:100%;color:${cue[2]}"><span style="flex:none;width:16px;text-align:center">${cue[0]}</span><span style="flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis"><b>${cue[1]}</b> · ${esc(segment.text)}</span></span>`;
    const tone=segment.tone?`<span style="flex:none;padding:0 6px;border:1px solid var(--nx-line,#ffffff38);border-radius:6px;background:#ffffff12;color:var(--nx-accent-text,#d8c8ff);font-size:10px;line-height:16px">${esc(segment.tone)}</span>`:'';
    return `<span style="display:flex;align-items:center;gap:6px;min-width:0;width:100%"><span style="flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${segment.speaker?`<b>${esc(segment.speaker)}</b>: `:segment.monologue?'<b>혼잣말</b>: ':''}${esc(shownText(segment))}</span>${tone}</span>`;
  }
  const render=()=>{void paint().catch(error=>console.warn('OmniTTS viewer',error));};
  const unsubscribeRuntime=omniTts.subscribe(render),unsubscribeSettings=subscribeTts(render),unsubscribeSound=subscribeSound(render);
  const soundChange=omniSound.player.onChange;omniSound.player.onChange=()=>{soundChange();render();};
  await paint();
  const hit=async(e:HostPoint)=>{
    if(!allowed()||drag?.suppressClick)return;
    const mini=deckSlots()?.mini;
    if(mini&&miniActions.size&&await hitHost(mini,e)){const rows=[...miniActions.entries()],hits=await Promise.all(rows.map(([,a])=>hitHost(a.node,e)));return rows[hits.indexOf(true)];}
    if(!(docked()?deckCard():ttsData().settings.enabled&&ttsData().settings.viewer)||!await hitHost(viewer,e))return;
    const insideList = listViewport ? await hitHost(listViewport,e) : false;
    const rows=[...actions.entries()],hits=await Promise.all(rows.map(([id,a])=>id.startsWith('line-')&&!insideList?false:hitHost(a.node,e)));
    return rows[hits.indexOf(true)];
  };
  // A level being dragged, and the value it is to take: one write at a time, the latest wins (every write repaints
  // the bar over the bridge, so a write per pointer move would queue up behind the finger).
  type Level='volume'|'bgm-volume'|'bgm-duck';
  let sliding:{id:Level;rect:DOMRect}|undefined,want:{id:Level;fraction:number}|undefined,writing=false;
  const pump=()=>{
    if(writing||!want)return;
    // A whole percent: where the finger stopped is a fraction like 0.42731, and the settings showed all of it.
    const id=want.id,fraction=Math.round(want.fraction*100)/100;want=undefined;writing=true;
    const write=id==='bgm-volume'?updateSoundSettings({bgmVolume:fraction}):id==='bgm-duck'?updateSoundSettings({duck:fraction}):updateTtsSettings({volume:fraction});
    void Promise.resolve(write).catch(error=>omniTts.report(error)).finally(()=>{writing=false;pump();});
  };
  // Document-only V3 compatibility path.
  if(!directInput())events.push({type:'click',id:await doc.addEventListener('click',(e:HostPoint)=>{
    const epoch=++clickEpoch;act(async()=>{const row=await hit(e);if(epoch===clickEpoch&&row&&!drag?.busy)await row[1].run();});
  })});
  let slideEpoch=0;
  const slideMotion=hostMotion(doc,e=>{
    if(!sliding)return;
    want={id:sliding.id,fraction:Math.max(0,Math.min(1,(e.clientX-sliding.rect.left)/sliding.rect.width))};pump();
  });
  const stopSlide=()=>{++slideEpoch;sliding=undefined;return slideMotion(false);};
  function slideDown(e:HostPoint,directId?:string){
    const epoch=++slideEpoch;
    act(async()=>{
      if(!allowed()||drag?.busy||!(docked()?deckCard():ttsData().settings.enabled&&ttsData().settings.viewer))return;
      const sliders=(['volume','seek','bgm-seek','bgm-volume','bgm-duck'] as const).flatMap(id=>{const a=actions.get(id);return a?[[id,a] as const]:[];});
      if(!sliders.length||(!directId&&!await hitHost(viewer,e)))return;
      const row=directId?sliders.find(([id])=>id===directId):sliders[(await Promise.all(sliders.map(([,a])=>hitHost(a.node,e)))).indexOf(true)];if(!row)return;
      const rect=await row[1].node.getBoundingClientRect(),fraction=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width));
      if(row[0]==='bgm-volume'||row[0]==='bgm-duck'||row[0]==='volume'){
        // A level follows the pointer until it is let go: a press only set it once, so dragging did nothing.
        if(epoch===slideEpoch && !disposed){sliding={id:row[0],rect};slideMotion(true);}
        want={id:row[0],fraction};pump();
      }
      else if(row[0]==='bgm-seek'){omniSound.player.seekBgm(fraction*omniSound.player.bgmProgress.duration);await paintBgmTime();}else omniTts.player.seek(fraction*omniTts.player.progress.duration);
    });
  }
  if(!directInput()){
  events.push({type:'pointerdown',id:await doc.addEventListener('pointerdown',(e:HostPoint)=>slideDown(e))});
  events.push({type:'pointerup',id:await doc.addEventListener('pointerup',stopSlide)});
  events.push({type:'pointercancel',id:await doc.addEventListener('pointercancel',stopSlide)});
  }
  events.push({type:'keydown',id:await doc.addEventListener('keydown',(e:{key:string})=>act(async()=>{
    const volume=actions.get('volume');if(allowed()&&volume&&['ArrowLeft','ArrowRight'].includes(e.key)&&await volume.node.matches(':focus'))await updateTtsSettings({volume:Math.round((ttsData().settings.volume+(e.key==='ArrowRight'?.05:-.05))*100)/100});
  }))});
  drag=await bindTtsDrag(doc,own,()=>alone&&!docked()&&allowed()&&ttsData().settings.enabled&&ttsData().settings.viewer,paint,()=>!ttsData().settings.minimized&&bgmOpen()?BGM_H:0);
  const apply=()=>{if(!allowed()&&drag?.busy)void drag.cancel();render();};
  // Whether Risu's chat screen is up comes from the one check everyone shares (chat-screen-watch.ts), and only while
  // TTS is on: off, the window shows nothing whatever the screen, so it asks nothing. It looked for the screen itself
  // once a second before (two calls and a release), TTS on or off, and every chat scan did it once more.
  let stopScreenWatch:(()=>void)|undefined;
  const syncScreenWatch=()=>{
    const on=!disposed&&(ttsData().settings.enabled||(docked()&&bgmOn()));
    if(on&&!stopScreenWatch)stopScreenWatch=watchChatScreen(screen=>{inChat=screen.present;apply();});
    else if(!on&&stopScreenWatch){stopScreenWatch();stopScreenWatch=undefined;inChat=false;apply();}
  };
  const refreshSignal=()=>{if(!allowed()&&drag?.busy)void drag.cancel();render();};
  Reflect.set(globalThis,'__OMNI_TTS_REFRESH_VISIBILITY__',refreshSignal);
  // 옴니 뷰어 closed: back at once. The chat stayed where it was beneath it, and the check kept on.
  const unsubscribeUncovered=onViewerUncovered(apply);
  const bgmOn=()=>{try{return soundData().settings.bgmEnabled===true;}catch{return false;}};
  const unsubscribeScreenSetting=subscribeTts(syncScreenWatch),unsubscribeScreenSound=subscribeSound(syncScreenWatch);
  // The deck came, went, or opened another card: what was painted in the place left is let go, and it is painted anew.
  let voiceOpen = false;
  const retarget=async()=>{
    const nowOpen = !!deckSlots() && deckCard() === 'voice';
    if (nowOpen && !voiceOpen && ttsData().settings.panel === 'list') act(refreshReading);
    voiceOpen = nowOpen;
    const next=deckSlots()?.card??own;
    if(next!==viewer){
      for(const action of actions.values())await forgetButton(action.node);actions.clear();
      await releaseHost(listViewport);listViewport=undefined;
      // Its own window is put away while docked; the deck's slot goes with the deck.
      if(viewer===own){await own.setStyleAttribute('display:none');await own.setInnerHTML('');}
      viewer=next;frameSignature='';
    }
    for(const action of miniActions.values())await forgetButton(action.node);miniActions.clear();miniSignature='';
    signature='';stateSignature='';
    syncScreenWatch();render();
  };
  const unsubscribeDeck=onDeck(()=>{void retarget().catch(error=>console.warn('OmniTTS deck',error));});
  deckPainter(true);
  await retarget();
  syncScreenWatch();
  let ticking=false;
  // Twice a second, only while a line plays: its time and seek bar. Nothing here watches whether it may show; that is
  // told (the chat screen, 옴니 뷰어, the floating viewer's hide). Under a window of ours it skips the tick.
  const interval=setInterval(()=>{const s=ttsData().settings;if(!allowed()||ticking||painting||drag?.busy||!s.enabled||(docked()?deckCard()!=='voice':!s.viewer||s.minimized)||omniTts.player.status!=='playing')return;ticking=true;void(async()=>{const progress=omniTts.player.progress,time=await viewer.querySelector('[data-tts-time]'),seek=actions.get('seek')?.node;const format=(n:number)=>`${Math.floor(n/60)}:${String(Math.floor(n%60)).padStart(2,'0')}`;try{if(time)await time.setTextContent(`${format(progress.current)} / ${format(Number.isFinite(progress.duration)?progress.duration:0)}`);if(seek)await seek.setStyle('background',`linear-gradient(to right,var(--nx-accent,#7132f5) ${progress.duration>0?progress.current/progress.duration*100:0}%,var(--nx-panel2,#283043) 0)`);}finally{await releaseHost(time);}})().catch(()=>{}).finally(()=>{ticking=false;});},500);
  // BGM time, once a second while the bar is open and music plays (never during a drag).
  const bgmTick=setInterval(()=>{if(!allowed()||painting||drag?.busy||(docked()?deckCard()!=='music':ttsData().settings.minimized||!bgmOpen())||!omniSound.player.bgmPlaying)return;void paintBgmTime().catch(()=>{});},1000);
  const flash=(message:string)=>{
    notice=message.slice(0,240);noticeUntil=Date.now()+5000;clearTimeout(noticeTimer);
    noticeTimer=setTimeout(()=>{noticeUntil=0;render();},5100);render();
  };
  return {flash,dispose:async()=>{disposed=true;await stopSlide();deckPainter(false);unsubscribeDeck();unsubscribeScreenSound();for(const a of miniActions.values())await forgetButton(a.node);miniActions.clear();unsubscribeUncovered();unsubscribeScreenSetting();stopScreenWatch?.();stopScreenWatch=undefined;clearTimeout(noticeTimer);clickEpoch++;clearInterval(interval);clearInterval(bgmTick);unsubscribeRuntime();unsubscribeSettings();unsubscribeSound();omniSound.player.onChange=soundChange;await drag?.dispose();for(const e of events)await doc.removeEventListener(e.type,e.id);for(const a of actions.values())await forgetButton(a.node);actions.clear();await releaseHost(listViewport);if(Reflect.get(globalThis,'__OMNI_TTS_REFRESH_VISIBILITY__')===refreshSignal)Reflect.deleteProperty(globalThis,'__OMNI_TTS_REFRESH_VISIBILITY__');await own.remove();await releaseHost(own);await hideToast('tts');}};
}
