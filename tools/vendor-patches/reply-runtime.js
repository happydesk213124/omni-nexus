// Only committed chat output can start reply auto-generation. Never infer completion from DOM/chunks.
const omniReplySeen = new Set();
// The legacy UI can still hold the previous card while a quick toggle is being saved.
function omniIllustrationsOn() {
  const card=globalThis.__OMNI_CARD_NOW__?.() || t.backendSettings?.card;
  return card?.power!==false && card?.illustration_enabled!==false;
}
function omniReplyCharLimit(raw) {
  const limit=raw==null || String(raw).trim()===''?500:Number(raw);
  return Number.isFinite(limit)?Math.max(0,Math.floor(limit)):500;
}
function omniAutoReply(card) {
  return card.stream_timing==='during' ? card.stream_rescue!==false : card.auto_gen_on_reply;
}
function omniReplyMinChars(card) {
  if(card.stream_timing==='during')return 30;
  return card.auto_gen_char_limit_enabled?Math.max(30,omniReplyCharLimit(card.auto_gen_char_limit)):30;
}
async function onChatOutput(arg) {
  if(typeof nxDisarmSignal==="function")nxDisarmSignal();
  if(t.unloading)return;
  omniStreamOutput();
  void omniStreamScrollEnd();
  stopStreamKeywordTick();
  t._scriptStreaming=false;
  t._scriptStreamPrevLen=0;
  t._scriptStreamText='';
  t._streamKwFired=false;
  const index=arg?.messageIndex;
  const msg=Number.isInteger(index)&&index>=0?arg?.chat?.message?.[index]:null;
  if(!omniIllustrationsOn() || !msg || !isSelectedCharRole(msg.role))return;
  scheduleHashRelinkAfterReply('chatOutput');
  const card=globalThis.__OMNI_CARD_NOW__?.() || t.backendSettings?.card || {};
  const text=String(msg.data ?? msg.content ?? '');
  if (typeof omniCommitStreamReply === 'function' && omniCommitStreamReply(arg,msg,text)) return;
  if(t.unloading || !omniIllustrationsOn() || !omniAutoReply(card) || messageBodyChars(text)<=omniReplyMinChars(card))return;
  const characterId=String(arg.char?.chaId || arg.char?.id || arg.char?.name || `char_${arg.characterIndex}`);
  const chatId=String(arg.chat?.id || arg.chat?.chatId || `chat_${arg.chatIndex}`);
  const key=JSON.stringify([characterId,chatId,msg.chatId || msg.id || index,ye(text)]);
  if(omniReplySeen.has(key) || t._afterGenRunning || t._afterGenTimer || t.jobsInFlight?.size)return;
  omniReplySeen.add(key);
  if(omniReplySeen.size>128)omniReplySeen.delete(omniReplySeen.values().next().value);
  t._afterGenRunning=true;
  // The host awaits listeners: never hold its completion path open for generation.
  void omniGenerateCommittedReply(arg,msg,text,characterId,chatId).catch(error=>{
    y('error','chatOutput.fail',String(error));
  }).finally(()=>{t._afterGenRunning=false;});
}
async function omniGenerateCommittedReply(arg,msg,text,characterId,chatId) {
  if(!(await ve()).enabled)return;
  // Output already carries the character. Avoid the general scope reader,
  // which reloads it and can refresh session settings/gallery as a side effect.
  const [charIndex,chatIndex]=await Promise.all([
    D('getCurrentCharacterIndex',()=>k.getCurrentCharacterIndex?.(),-1),
    D('getCurrentChatIndex',()=>k.getCurrentChatIndex?.(),-1)
  ]);
  if(Number(charIndex)!==arg.characterIndex || Number(chatIndex)!==arg.chatIndex)return;
  // Keep the fresh row check: a message may be edited/replaced while awaiting
  // the host. Reuse this chat for recent-message context as well.
  const chat=await D('getChatFromIndex',()=>k.getChatFromIndex?.(arg.characterIndex,arg.chatIndex),null);
  if(!chat || String(chat.id || chat.chatId || `chat_${arg.chatIndex}`)!==chatId)return;
  const index=arg.messageIndex,row=chat.message?.[index];
  if(!row || String(row.data ?? row.content ?? '')!==text)return;
  const id=msg.chatId || msg.id;
  if(id && String(row.chatId || row.id || '')!==String(id))return;
  const scope={charIndex:arg.characterIndex,chatIndex:arg.chatIndex,characterId,chatId,
    sessionId:`risu_${ye(`${characterId}|${chatId}`)}`,
    unifiedSessionId:`risu_${ye(`${characterId}|__unified__`)}`,
    character:arg.char,chat,characterName:w(arg.char?.name || arg.char?.charName || '',200),
    chatName:w(chat.name || chat.chatName || chat.title || `Chat ${arg.chatIndex}`,200),
    liveChar:true,liveChat:true,unified:false};
  const card=globalThis.__OMNI_CARD_NOW__?.() || t.backendSettings?.card || {};
  if(t.unloading || !omniIllustrationsOn() || !omniAutoReply(card) || messageBodyChars(text)<=omniReplyMinChars(card) || t.jobsInFlight?.size)return;
  const busy=await K('/v1/jobs/busy-message',{method:'POST',body:{session_id:scope.sessionId,character_id:characterId,chat_id:chatId,message_index:index,role:msg.role}});
  const latest=globalThis.__OMNI_CARD_NOW__?.() || t.backendSettings?.card || {};
  if(busy?.busy || t.unloading || !omniIllustrationsOn() || !omniAutoReply(latest) || messageBodyChars(text)<=omniReplyMinChars(latest) || t.jobsInFlight?.size)return;
  // Non-forced generation preserves the existing image/rebind and job-lock safeguards.
  await Be({...scope,actionMessageIndex:index,actionMessageRole:msg.role,actionMessageId:id},text,false);
}
