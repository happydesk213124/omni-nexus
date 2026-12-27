import { terms, worksOf } from '../domain/character/works';
import { workTarget } from './chatnote';
import { read, write } from './store';
import { listPlace, rosterChanged, workEditor } from './lists-chars';
import type { Ui } from './sheets';
import { workStyle } from './work-style';
import { openWorks, esc, icon } from './work-picker';

type Side='chat'|'bot';
type Local={id:string; text:string;expanded:boolean;folded:boolean};
const reset=(id=''):Local=>({id,text:'',expanded:false,folded:false});
const states={chat:reset(),bot:reset()};
const visibleLimit=5;
const key=(side:Side)=>'nte:'+side+'.original_works';
let saving=false;
function chips(side:Side){
  const state=states[side],tags=worksOf(read(key(side))),count=tags.length;
  const open=count>visibleLimit?state.expanded:count>0&&!state.folded;
  const list=open?tags:tags.slice(0,count>visibleLimit?visibleLimit:0);
  const header='<button class="on-more" aria-expanded="'+open+'" aria-controls="on-tag-list" data-wk="expand" '+(count?'':'disabled')+'>'+
    '<span class="on-list-info"><span>작품 목록 <em>'+count+'개</em></span><small>쉼표로 구분 · 영문 태그 바로 추가</small></span>'+
    '<span class="on-toggle-label">'+(open?'접기':count>visibleLimit?'+'+(count-visibleLimit)+'개 펼치기':'펼치기')+icon('chev')+'</span></button>';
  const scrollable=open&&count>visibleLimit;
  return header+'<div id="on-tag-list" class="on-chips'+(scrollable?' expanded':'')+'"'+(scrollable?' tabindex="0" role="region" aria-label="등록한 작품 목록"':'')+'>'+
    list.map(tag=>'<button class="on-chip" data-wk="remove" data-tag="'+esc(tag)+'" aria-label="'+esc(tag)+' 삭제">'+esc(tag)+icon('x')+'</button>').join('')+'</div>';
}
export function noteWorkField(tab:number):string{
  if(tab!==0&&tab!==2)return '';
  const side=tab===0?'chat':'bot',id=workTarget(side);
  if(id!==states[side].id)states[side]=reset(id);
  const text=states[side].text;
  return '<section id="on-work" data-side="'+side+'"><h2>원작 작품명</h2><div class="card on-work">'+
    '<div class="on-line"><div class="on-input"><input class="field" id="on-query" data-in="on-series-'+side+'" autocomplete="off" enterkeyhint="search" aria-label="원작 작품명" placeholder="작품명 또는 영문 태그" value="'+esc(text)+'">'+
    '<button class="on-clear" aria-label="입력 지우기" data-wk="clear" '+(text?'':'hidden')+'>'+icon('x')+'</button></div>'+
    '<button class="btn" data-wk="add" '+(terms(text).length?'':'disabled')+'>추가</button><button class="btn pri" data-wk="search">검색</button></div>'+
    '<div class="on-saved" aria-label="추가한 작품">'+chips(side)+'</div></div></section>';
}
export function mountWorks(root:ShadowRoot,ui:Ui){
  const style=document.createElement('style');style.textContent=workStyle;root.append(style);
  const active=()=>root.querySelector<HTMLElement>('#on-work')?.dataset.side as Side|undefined;
  function field(){return root.querySelector<HTMLInputElement>('#on-query');}
  function edit(side:Side,text:string){
    states[side].text=text;
    const input=field();
    if(!input||active()!==side)return;
    input.value=text;
    root.querySelector<HTMLButtonElement>('#on-work .on-clear')!.hidden=!text;
    root.querySelector<HTMLButtonElement>('#on-work [data-wk=add]')!.disabled=!terms(text).length;
  }
  async function change(side:Side,values:string[],remove=false){
    const state=states[side];
    if(saving||!state.id||workTarget(side)!==state.id){ui.toast('노트를 불러온 뒤 다시 시도하세요.');return false;}
    const old=worksOf(read(key(side)));
    const next=remove?old.filter(t=>!values.includes(t)):worksOf([...old,...values]);
    if(!remove && values.some(t=>!next.includes(t))) {ui.toast('작품 태그와 개수(최대 500개)를 확인하세요.');return false;}
    const top=root.querySelector('.on-chips')?.scrollTop||0;
    saving=true;
    try{
      if(!await write(key(side),next))return false;
      if(next.length<=visibleLimit)state.expanded=false;
      state.folded=false;
      if(state===states[side]&&active()===side){
        if(!remove)edit(side,'');
        ui.redraw();
        const list=root.querySelector('.on-chips');
        if(list)list.scrollTop=top;
      }
      return true;
    }finally{saving=false;}
  }
  root.addEventListener('input',e=>{
    const side=active();
    if(side&&e.target instanceof HTMLInputElement&&e.target.id==='on-query'){
      e.stopPropagation();edit(side,e.target.value);
    }
  },true);
  root.addEventListener('keydown',e=>{
    if(e instanceof KeyboardEvent&&e.key==='Enter'&&!e.isComposing&&e.keyCode!==229&&e.target===field()){
      e.stopPropagation();e.preventDefault();
      const direct=/^[\x20-\x7e]+$/.test(field()?.value||'');
      root.querySelector<HTMLButtonElement>('#on-work [data-wk='+(direct?'add':'search')+']')?.click();
    }
  },true);
  root.addEventListener('click',e=>{
    const btn=e.target instanceof Element?e.target.closest<HTMLElement>('#on-work [data-wk]'):null;
    const side=active();
    if(!btn||!side)return;
    e.stopPropagation();
    const state=states[side];
    switch(btn.dataset.wk){
      case 'clear':edit(side,'');field()?.focus();break;
      case 'add':
        if(/[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(state.text)){
          ui.toast('한국어 작품명은 검색으로 찾고, 영문 태그는 바로 추가하세요.');
        }else void change(side,terms(state.text));
        break;
      case 'remove':void change(side,[btn.dataset.tag!],true);break;
      case 'expand':
        if(worksOf(read(key(side))).length>visibleLimit)state.expanded=!state.expanded;
        else state.folded=!state.folded;
        root.querySelector('.on-saved')!.innerHTML=chips(side);
        root.querySelector<HTMLButtonElement>('.on-more')?.focus({preventScroll:true});
        break;
      case 'search':
        openWorks(root,ui,{text:state.text,chosen:worksOf(read(key(side))),save:tags=>state===states[side]?change(side,tags):Promise.resolve(false)});
        break;
    }
  },true);
}
export function openCharacterWorks(root:ShadowRoot,ui:Ui,editing=false,panel?:HTMLElement){
  if(editing){
    const target=workEditor();
    if(!target){ui.toast('캐릭터를 먼저 선택하세요.');return;}
    openWorks(root,ui,{...target,editor:target,label:target.name,changed:()=>{}});
    return;
  }
  const {scope,characterId,sessionId,label}=listPlace();
  if(!scope){
    if(panel)panel.querySelector<HTMLElement>('.body')!.textContent='저장할 채팅이나 봇을 먼저 선택하세요.';
    else ui.toast('저장할 채팅이나 봇을 먼저 선택하세요.');
    return;
  }
  return openWorks(root,ui,{scope,bot:characterId,session:sessionId,label,changed:async()=>{
    await rosterChanged(scope);
    ui.closeLayer('sheet');
  }},panel);
}
