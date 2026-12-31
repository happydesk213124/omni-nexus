// Runs inside the UI closure: SafeElement access only. The old fan owns no nodes.
const omniFooterTargets = new Map();
let omniFooterSerial = 0, omniFooterPainting = null, omniFooterObserver = null, omniFooterChanges=0;
let omniFooterTimer=0;
let omniFooterDoc = null, omniFooterRoot = null, omniFooterQueued = false, omniFooterKeyListener=null;
function omniMessageId(row) {
  return String(row?.chatId || row?.id || '');
}
function omniJobMessageId(scope) {
  // An explicit target must never inherit a previously selected message's ID.
  if(Number.isInteger(scope.actionMessageIndex))return String(scope.actionMessageId || '');
  return String(scope.actionMessageId || t.selectedMessage?.hostMessageId || t.selectedMessage?.host_message_id || '');
}
// Initialization only; message HTML is owned by the display module.
function omniScheduleFooter() {
  if (t.unloading || omniFooterQueued) return;
  omniFooterQueued=true;
  omniFooterTimer=setTimeout(()=>{omniFooterQueued=false;omniFooterTimer=0;void omniMountFooters().catch(e=>y('warn','footer.init',String(e)));},250);
}
async function omniMountFooters() {
  if(omniFooterPainting)return omniFooterPainting;
  omniFooterPainting=omniInitModuleControls();
  try {await omniFooterPainting;} finally {omniFooterPainting=null;}
}
async function omniInitModuleControls() {
  if(t.unloading)return;
  const doc=t.hostDoc || await ue();if(!doc)return;
  if(omniFooterDoc===doc && omniFooterRoot)return;
  if(omniFooterKeyListener)await omniFooterRoot?.removeEventListener('keydown',omniFooterKeyListener);
  await omniFooterObserver?.disconnect();await omniRelease(omniFooterObserver);
  await omniRelease(omniFooterRoot);
  omniFooterDoc=doc;t.hostDoc=doc;omniFooterRoot=await doc.querySelector('body');
  if(!omniFooterRoot)return;
  if(!globalThis.__OMNI_INPUT__)omniFooterKeyListener=await omniFooterRoot.addEventListener('keydown',async event=>{
    if(t._nxHostInspectOpen)return;
    if(event.repeat || (event.key!=='Enter' && event.key!==' '))return;
    if(await omniHistoryHit(doc,event,true))return;
    const button=await doc.querySelector('[data-omni-action]:focus,[x-omni-action]:focus');if(!button)return;
    try {const hit=await omniBindModuleButton(button);if(hit)await omniFooterAction(hit.kind,hit.index);} finally {await omniRelease(button);}
  });
  // This observer is for pending image previews only, never for button repair.
  omniFooterObserver=await k.createMutationObserver(records=>{
    void omniRelease(records);if(nxSpinnerPreviews.size)void nxPaintSpinnerPreviews();
  });
  if(nxSpinnerPreviews.size)await omniFooterObserver.observe(omniFooterRoot,{childList:true,subtree:true});
}
function omniMessageToken(index,text) {
  const bytes=new TextEncoder().encode(text);let sum=0;
  for(const byte of bytes)sum=(sum*31+byte)%65521;
  return index+':'+bytes.length+':'+sum;
}
async function omniBindModuleButton(node) {
  const html=await node.getOuterHTML();
  const kind=/data-omni-action="([a-z-]+)"/.exec(html)?.[1] || await node.getAttribute('x-omni-action');
  if(!kind)return null;
  if(!nxMsgFan() || t.unloading)return null;
  let footer=await node.getParent();
  const owned=[];
  try {
    for(let depth=0;footer && depth<5;depth++) {
      owned.push(footer);
      const outer=await footer.getOuterHTML();
      const token=/^<[^>]*data-omni-footer="([0-9:]+)"/.exec(outer)?.[1];
      if(token) {
        const scope=await Z({useOverride:false,chatOnly:true}),index=Number(token.split(':')[0]);
        const row=(scope.chat?.message || scope.chat?.messages || [])[index];
        if(!row || (row.role!=='char' && !(row.role==='user'&&t.backendSettings?.card?.userchat)))return null;
        const currentToken=omniMessageToken(index,String(row.data ?? row.saying ?? ''));
        // Old mounted controls still carry a body token; new controls compute it on click only.
        if(token.includes(':') && currentToken!==token)return null;
        const old=Number(await footer.getAttribute('x-omni-footer'));
        const key=old>0?old:++omniFooterSerial;
        if(!old)await footer.setAttribute('x-omni-footer',String(key));
        if(!token.includes(':')) {
          // The host wrapper supplies identity without hashing prose on every render.
          const hostId=omniMessageId(row).replace(/[\x00-\x1f\x7f"\\]/g,c=>'\\'+c.charCodeAt(0).toString(16)+' ');
          const live=await (t.hostDoc || omniFooterDoc).querySelector('.risu-chat[data-chat-index="'+index+'"][data-chat-id="'+hostId+'"] [x-omni-footer="'+key+'"]');
          if(!live)return null;
          await omniRelease(live);
        }
        // A target is allocated on interaction, not for every displayed message.
        for(const [id,target] of omniFooterTargets)if(!target._floatPin && id!==key)omniFooterTargets.delete(id);
        omniFooterTargets.set(key,{sessionId:scope.sessionId,characterId:scope.characterId,chatId:scope.chatId,charIndex:scope.charIndex,chatIndex:scope.chatIndex,index,hostId:omniMessageId(row),token:currentToken});
        return {kind,index:key,node};
      }
      footer=await footer.getParent();
    }
    return null;
  } finally {for(const item of owned)await omniRelease(item);}
}
async function omniFooterHit(doc,x,y) {
  const nodes=await nxUnwrapSafeNodes(await doc.querySelectorAll('[data-omni-action]:is(:active,:focus-visible),[x-omni-action]:is(:active,:focus-visible)'));
  for(const node of nodes) {
    if(!await hitEl(node,x,y))continue;
    const hit=await omniBindModuleButton(node);if(hit)return hit;
  }
  return null;
}
async function omniFooterAction(kind,key) {
  if(t._nxHostInspectOpen)return;
  if(kind==='stop') {await optimisticStopJobs();return;}
  if(kind==='char'){await omniOpenPeople(key);return;}
  if(kind==='preset'){await omniOpenStyles();return;}
  const target=omniFooterTargets.get(Number(key));if(!target)return;
  if(kind==='note') {
    try {
      await openOmniNote(target,async()=>{
        const scope=await Z({useOverride:false,chatOnly:true});
        if(scope.characterId!==target.characterId || scope.chatId!==target.chatId)throw new Error('대화가 바뀌었습니다. 다시 눌러 주세요.');
        const row=(scope.chat?.message || scope.chat?.messages || [])[target.index];
        const text=String(row?.data ?? row?.saying ?? '');
        if(!row || (target.hostId && omniMessageId(row)!==target.hostId) || (target.token && omniMessageToken(target.index,text)!==target.token))throw new Error('메시지가 바뀌었습니다. 다시 눌러 주세요.');
        return {scope,target:{...target,text}};
      });
    }catch(error){y('error','footer.note',String(error));$e(String(error?.message || error));}
    return;
  }
  const doc=t.hostDoc || omniFooterDoc;
  const pinned=!!target._floatPin;
  const footer=pinned?null:await doc.querySelector('[x-omni-footer="'+key+'"]');if(!footer&&!pinned)return;
  const button=await footer?.querySelector('[data-omni-action="'+kind+'"],[x-omni-action="'+kind+'"]');
  await button?.setAttribute('x-omni-busy','true');
  try {
    const current=await Z({useOverride:false,chatOnly:kind!=='tag'});
    if(current.characterId!==target.characterId || current.chatId!==target.chatId)return;
    const currentRow=(current.chat?.message || current.chat?.messages || [])[target.index];
    if(!pinned && (!currentRow || (target.token && omniMessageToken(target.index,String(currentRow.data ?? currentRow.saying ?? ''))!==target.token)))return;
    if(kind==='counts') {if(pinned){await openSettingsTab('gen_options');return;}await omniToggleCounts(footer,key);return;}
    if(/^(min|max)-(up|down)$/.test(kind)) {await omniChangeCount(kind);return;}
    await omniMessageAction(kind,target,current);
  } catch(error){y('error','footer.action',String(error));$e(String(error?.message || error));}
  finally {await button?.setAttribute('x-omni-busy','false');}
}
// Who a reply names: the people its text calls up (the lookup 1.x's 세션 작가의 노트 filled its 옷 상태 search with).
// `target` is a reply of this chat ({characterId, chatId, index}, `text` when already read); null is the newest reply.
// The 2.0 window's 이 채팅 노트 asks it for its 인물 search (`people` of __OMNI_UI2_OPEN__, else this global).
async function omniMessagePeople(target) {
  const scope=await Z({useOverride:false,chatOnly:true});
  if(target && (scope.characterId!==target.characterId || scope.chatId!==target.chatId))return [];
  const rows=scope.chat?.message || scope.chat?.messages || [];
  const row=target ? rows[target.index] : [...rows].reverse().find(one=>one?.role==='char');
  const text=String((target && target.text) || row?.data || row?.saying || '');
  if(!text)return [];
  const matched=await K('/v1/characters/triggered',{method:'POST',body:{message:text,session_id:scope.sessionId,character_id:scope.characterId||'',
    unified_session_id:scope.unifiedSessionId||('risu_'+ye((scope.characterId||'')+'|__unified__')),source_session_ids:typeof rootChatSessionIds==='function'?rootChatSessionIds(scope):[]}});
  if(matched?.ok===false)return [];
  return [...new Set((matched?.characters||[]).map(c=>String(c?.name||'').trim()).filter(Boolean))];
}
globalThis.__OMNI_MESSAGE_PEOPLE__=omniMessagePeople;
// 👨‍👩‍👧‍👦 on a message's row and in 옴니 뷰어's 태그 tab: 이 채팅 노트's 인물 tab over the chat, its search who that reply
// names, as the floating viewer's 인물 opens it (it opened the whole settings window on the roster, whose search the
// 2.0 window never filled). The roster is for a host without the 2.0 window. No reply (null): the newest one's people.
async function omniOpenPeople(keyOrTarget) {
  const target=keyOrTarget==null?null:typeof keyOrTarget==='object'?keyOrTarget:omniFooterTargets.get(Number(keyOrTarget));
  const ui2=globalThis.__OMNI_UI2_OPEN__;
  const reply=target&&Number.isInteger(target.index)?{characterId:target.characterId,chatId:target.chatId,index:target.index,text:target.text||''}:null;
  if(typeof ui2==='function'&&await ui2({place:'notes',sheet:'note',tab:1,people:()=>omniMessagePeople(reply)}))return;
  await openSettingsTab('characters');
  if(target)void omniSearchMessageCharacters(target);
}
// 📚 (스타일) on a message's row, the deck and 옴니 뷰어's 태그 tab: the 2.0 window at its 스타일 place. Asked of the 1.x
// tab alone it stayed on the home: the window reads where to go from the tab bar it parks, which has no style tab.
async function omniOpenStyles() {
  const ui2=globalThis.__OMNI_UI2_OPEN__;
  if(typeof ui2==='function'&&await ui2({place:'styles'}))return;
  await openSettingsTab('style_presets');
}
// 👨‍👩‍👧‍👦 opens the roster at once; then its search is filled with who this message
// names (the lookup the session note's 옷 상태 uses), comma-separated. Never over what
// the reader is already typing there.
async function omniSearchMessageCharacters(keyOrTarget) {
  try {
    const target=typeof keyOrTarget==='object'?keyOrTarget:omniFooterTargets.get(Number(keyOrTarget));
    if(!target)return;
    const names=await omniMessagePeople({characterId:target.characterId,chatId:target.chatId,index:target.index});
    if(!names.length)return;
    // The roster draws after the tab opens: wait for its tiles, at most 6 s.
    for(let i=0;i<60 && t.uiOpen;i++) {
      const input=document.getElementById('nx-char-search');
      if(input && document.querySelector('[data-ux-character-tile]')) {
        if(document.activeElement===input && input.value.trim())return;
        input.value=names.join(', ');
        input.dispatchEvent(new Event('input',{bubbles:true}));
        return;
      }
      await new Promise(resolve=>setTimeout(resolve,100));
    }
  } catch(error) {if(typeof y==='function')y('warn','footer.char.search',String(error?.message || error));}
}
// Footer, floating viewer and inspect actions share the same request and target checks.
async function omniMessageAction(kind,target,scope) {
    scope ||= await Z({useOverride:false,chatOnly:kind!=='tag'});
    if(scope.characterId!==target.characterId || scope.chatId!==target.chatId)throw new Error('대화가 바뀌었습니다. 다시 눌러 주세요.');
    if(kind==='char') {await omniOpenPeople(target);return;}
    if(kind==='preset') {await omniOpenStyles();return;}
    const row=(scope.chat?.message || scope.chat?.messages || [])[target.index];
    if(!row || (target.hostId && omniMessageId(row)!==target.hostId))throw new Error('메시지가 바뀌었습니다. 다시 눌러 주세요.');
    const text=String(row.data ?? row.saying ?? '');
    if(target.token && omniMessageToken(target.index,text)!==target.token)throw new Error('메시지가 바뀌었습니다. 다시 눌러 주세요.');
    if(kind==='note') {await openOmniNote({...target,text});return;}
    if(kind==='tag') {
      y('info','footer.dispatch','tag');
      await Be({...scope,actionMessageIndex:target.index,actionMessageRole:row.role,actionMessageId:omniMessageId(row)},text,true);return;
    }
    if(kind==='regen') {
      const ids=omniMessageCardIds(text);
      if(!ids.length){$e('이 메시지에 리롤할 이미지가 없습니다.');return;}
      t._rerollStopRequested=false;
      await withImageRerollToast('전체 이미지 리롤 중…',async()=>{
        for(const id of ids) {
          if(t._rerollStopRequested)break;
          await K('/v1/cards/'+encodeURIComponent(id)+'/reroll',{method:'POST',body:{character_id:target.characterId,chat_id:target.chatId,message_index:target.index}});
        }
      });
    }
}
// 옴니 뷰어's 태그 tab: the message controls on the reply on stage (`index`, -1 while it streams), as its own row runs
// them in the chat. true once done (a tag job: once queued; a window: once open), else why not, for the viewer to
// say: this window's toasts are under it, never seen.
globalThis.__OMNI_MESSAGE_ACTION__ = async (kind, index) => {
  try {
    if (kind === 'stop') { await optimisticStopJobs(); return true; }
    if (kind === 'counts') { await openSettingsTab('gen_options'); return true; }
    if (kind === 'preset') { await omniOpenStyles(); return true; }
    const scope = await Z({useOverride:false,chatOnly:kind!=='tag'});
    const rows = scope.chat?.message || scope.chat?.messages || [], at = Number(index);
    const row = Number.isInteger(at) && at >= 0 ? rows[at] : null;
    // The roster and the presets open with no reply too: only the roster's search wants one.
    if (kind === 'char' && !row) { await omniOpenPeople(null); return true; }
    // The 세션 작가의 노트 is the chat's: with no reply yet (a first chat) it opens for the chat, its 캐릭터 list empty.
    if (kind === 'note' && (!row || (row.role !== 'char' && !(row.role === 'user' && t.backendSettings?.card?.userchat)))) {
      await openOmniNote({sessionId:scope.sessionId,characterId:scope.characterId,chatId:scope.chatId}); return true;
    }
    if (!row || (row.role !== 'char' && !(row.role === 'user' && t.backendSettings?.card?.userchat))) return '이 답장을 채팅에서 찾지 못했습니다.';
    const text = String(row.data ?? row.saying ?? '');
    const target = {sessionId:scope.sessionId,characterId:scope.characterId,chatId:scope.chatId,charIndex:scope.charIndex,chatIndex:scope.chatIndex,index:at,hostId:omniMessageId(row),token:omniMessageToken(at,text)};
    if (kind === 'tag') {
      // A job for it already running: nothing is queued (Be answers null), and the viewer says so.
      const job = await Be({...scope,actionMessageIndex:at,actionMessageRole:row.role,actionMessageId:omniMessageId(row)},text,true);
      return job ? true : '이 답장은 이미 작업 중입니다. 끝날 때까지 기다려 주세요.';
    }
    if (kind === 'regen' && !omniMessageCardIds(text).length) return '이 답장에는 리롤할 이미지가 없습니다.';
    await omniMessageAction(kind, target, scope);
    return true;
  } catch (error) { y('error','viewer.message.action',String(error?.message || error)); return String(error?.message || error || '하지 못했습니다.'); }
};
// 🔢 in 옴니 뷰어's 태그 tab and on the 🟪 플로팅 태그: the counts, a step first if one is named, by the chat's own
// serialized writes (omniChangeCount), so every 🔢 range on screen and the settings form show the same numbers.
globalThis.__OMNI_IMAGE_COUNTS__ = async (kind) => {
  if (/^(min|max)-(up|down)$/.test(String(kind || ''))) await omniChangeCount(String(kind));
  const card = t.backendSettings?.card || {}, min = Number(card.image_min || 1);
  return {min, max: Number(card.image_max || min)};
};
function omniMessageCardIds(text) {
  return [...new Set([...String(text).matchAll(/\[\[@inray::([^:\]]+)::[^\]]+\]\]/g)].map(m=>m[1]))];
}
async function omniCardMessageTarget(card) {
  const id=String(card?.id || '');
  if(!id)throw new Error('이미지의 원본 메시지를 찾지 못했습니다.');
  const meta=await globalThis.__OMNI_IMAGE_META__?.(id);
  const owner={...meta?.location,...card},scope=await Z({useOverride:false,chatOnly:true});
  if((owner.character_id && owner.character_id!==scope.characterId) || (owner.chat_id && owner.chat_id!==scope.chatId))throw new Error('대화가 바뀌었습니다. 다시 눌러 주세요.');
  const rows=scope.chat?.message || scope.chat?.messages || [];
  // Saved shot tokens identify the owner even after messages were inserted/deleted
  // or the image left the gallery window. No DOM position or selected-message fallback.
  const matches=[];
  for(let i=0;i<rows.length;i++)if(omniMessageCardIds(rows[i].data ?? rows[i].saying ?? '').includes(id))matches.push(i);
  const hostId=String(owner.host_message_id || '');
  const storedIndex=Number(owner.message_index ?? -1);
  let index=matches.length===1?matches[0]:matches.find(i=>hostId && omniMessageId(rows[i])===hostId);
  if(index==null && matches.includes(storedIndex))index=storedIndex;
  if(index==null && !matches.length && hostId)index=rows.findIndex(row=>omniMessageId(row)===hostId);
  if(index==null && !matches.length && Number.isInteger(storedIndex) && storedIndex>=0 && rows[storedIndex] && owner.content_hash && ye(String(rows[storedIndex].data ?? rows[storedIndex].saying ?? ''))===owner.content_hash)index=storedIndex;
  if(index==null || index<0)throw new Error('이미지의 원본 메시지를 찾지 못했습니다.');
  return {sessionId:scope.sessionId,characterId:scope.characterId,chatId:scope.chatId,index,hostId:omniMessageId(rows[index]),token:omniMessageToken(index,String(rows[index].data ?? rows[index].saying ?? ''))};
}
async function omniCardMessageAction(kind,card) {
  return nxWithScenePreparation(async()=>{
    try {await omniMessageAction(kind,await omniCardMessageTarget(card));}
    catch(error){y('error','inspect.message.action',String(error));$e(String(error?.message || error));}
  },kind==='tag'?'scene':'reroll');
}
async function omniToggleCounts(footer,key) {
  const existing=await footer.querySelector('[x-omni-counts]');
  if(existing){const hidden=await existing.getAttribute('x-omni-hidden')==='1';await existing.setAttribute('x-omni-hidden',hidden?'0':'1');await existing.setStyleAttribute(hidden?'display:flex;gap:6px;align-items:center':'display:none');if(hidden)await omniRefreshCountLabels();return;}
  const doc=t.hostDoc || omniFooterDoc,card=t.backendSettings?.card || {};
  const panel=await H(doc,'div',{className:'x-omni-counts'});await panel.setAttribute('x-omni-counts','1');await panel.setStyleAttribute('display:flex;gap:6px;align-items:center');
  // − n + ~ − m +: each number between its own − and + (it was − + n~m − +, which pair moved which did not read).
  // The range as one text stays, hidden, for what reads it.
  const range=await H(doc,'span',{text:Number(card.image_min || 1)+'~'+Number(card.image_max || card.image_min || 1)});
  await range.setAttribute('x-omni-count-value','range');await range.setStyleAttribute('display:none');await panel.appendChild(range);
  for(const name of ['min','max']) {
    if(name==='max'){const to=await H(doc,'span',{text:'~'});await to.setStyleAttribute('padding:0 4px;opacity:.7');await panel.appendChild(to);}
    for(const [suffix,label] of [['down','−'],['up','+']]) {
      const button=await H(doc,'button',{text:label});
      await button.setAttribute('x-omni-action',name+'-'+suffix);await button.setAttribute('x-omni-target',String(key));await panel.appendChild(button);
      if(suffix==='down'){
        const value=await H(doc,'span',{text:String(name==='min'?Number(card.image_min || 1):Number(card.image_max || card.image_min || 1))});
        await value.setAttribute('x-omni-count-value',name);await value.setStyleAttribute('min-width:1.4em;text-align:center;font-weight:700');await panel.appendChild(value);
      }
    }
  }
  await footer.appendChild(panel);
}
let omniCountWrites=Promise.resolve();
function omniChangeCount(kind, value) {
  const pending=omniCountWrites.catch(()=>{}).then(()=>omniWriteCount(kind, value));omniCountWrites=pending;return pending;
}
async function omniWriteCount(kind, value) {
  const card=t.backendSettings?.card || {}, [name,direction]=kind.split('-');
  const min=Number(card.image_min || 1),max=Number(card.image_max || min);
  const next=value ?? (Number(card['image_'+name] || 1)+(direction==='up'?1:-1));
  if(!Number.isInteger(next) || next<1 || next>99)return;
  const patch={['image_'+name]:next};
  if(name==='min'?next>max:next<min){
    if(value==null)return;
    patch[name==='min'?'image_max':'image_min']=next;
  }
  await pe({card:patch});
  await omniRefreshCountLabels();
}

async function omniRefreshCountLabels() {
  const card=t.backendSettings?.card || {},doc=t.hostDoc || omniFooterDoc;
  if(!doc)return;
  const min=Number(card.image_min || 1),max=Number(card.image_max || card.image_min || 1),said={range:min+'~'+max,min:String(min),max:String(max)};
  for(const name of ['range','min','max'])for(const node of await nxUnwrapSafeNodes(await doc.querySelectorAll('[x-omni-count-value="'+name+'"]'))) {
    try {await node.setTextContent(said[name]);} finally {await omniRelease(node);}
  }
}
async function omniDisposeMessageRuntime() {
  t.unloading=true;
  await omniTouchWork.catch(()=>{});await omniHistoryTouchHide();
  omniStreamDispose();
  await omniObserverWork.catch(()=>{});
  await omniFooterPainting?.catch(()=>{});
  if(t._omniFooterStreamRetry){clearTimeout(t._omniFooterStreamRetry);t._omniFooterStreamRetry=null;}
  try { await nxFloatDispose(); } catch {}
  await omniFooterObserver?.disconnect();
  if(omniFooterKeyListener)await omniFooterRoot?.removeEventListener('keydown',omniFooterKeyListener);
  await omniRelease(omniFooterObserver);omniFooterObserver=null;
  await omniRelease(omniFooterRoot);omniFooterRoot=null;
  const doc=t.hostDoc || omniFooterDoc;
  const refs=omniDomScope();
  try {if(doc)for(const node of await refs.all(await doc.querySelectorAll('[x-omni-counts],[x-omni-footer-root]')))await node.remove();}
  finally {await refs.close();}
  omniFooterTargets.clear();nxSpinnerPreviews.clear();++omniScrollEpoch;
}
