import { titleOf, type Person } from '../domain/character/works';
import { variantLabel } from '../domain/character/work-costumes';
import { missingFields } from '../domain/character/work-fields';
import { fillMissing,workUnderwear } from '../services/work-import';
import { previewQueue } from './work-previews';

type Fields=Record<string,string>;
export type WorkDraft={person:Person;fields:Fields;sources:Map<string,string>;attempted?:boolean};
type Options={
  root:ShadowRoot;signal:AbortSignal;rows:WorkDraft[];variants:Set<string>;skipped:number;
  editing:boolean;copy:boolean;fill:boolean;
  portrait?:(tag:string,signal:AbortSignal)=>Promise<Blob|null>;
};
const labels:Fields={gender:'성별',hair_color:'머리 색',hair_style:'머리 스타일',eye_color:'눈 색',face:'얼굴',
  appearance:'외형',upper_body:'상체',lower_body:'하체',breast_size:'가슴 크기',attire:'상의',bottoms:'하의',
  shoes:'신발',hands:'손',accessories:'액세서리',underwear_top:'위 속옷',underwear_bottom:'아래 속옷'};

// A draft only has tags. Reference assets and roster entries are created after confirmation.
export function reviewWorks(opts:Options):Promise<Set<string>|null>{
  const {rows,signal,root}=opts;
  const dialog=document.createElement('dialog');
  dialog.className='sheet on on-popup on-review';
  dialog.setAttribute('aria-label','가져올 태그 확인');
  dialog.innerHTML='<header><b>가져올 태그 확인</b><button class="x" aria-label="닫기">×</button></header>'+
    '<div class="on-tools"><button class="qtog gaps"></button><button class="qtog photos">사진 전체 저장</button><button class="qtog ai">AI 일괄 보완</button></div>'+
    '<div class="on-hint" role="status"></div><div class="body"><div class="on-review-grid"></div></div>'+
    '<div class="body on-edit-tags" hidden></div>'+
    '<footer><button class="btn cancel">취소</button><button class="btn pri confirm"></button></footer>';
  const find=<T extends HTMLElement=HTMLElement>(s:string)=>dialog.querySelector<T>(s)!;
  const main=find('.body'),grid=find('.on-review-grid'),form=find('.on-edit-tags'),hint=find('.on-hint');
  const ok=find<HTMLButtonElement>('.confirm'),cancel=find('.cancel'),filter=find('.gaps');
  const fields=Object.keys(labels).filter(k=>!k.startsWith('underwear_')||workUnderwear());
  const items=rows.map(d=>({...d,draft:d,copy:opts.copy,ai:opts.fill&&!d.attempted&&!!missingFields(d.fields),status:''}));
  type Item=typeof items[number];
  const captions=items.map(({person:p})=>titleOf(p)+(opts.variants.has(p[0])?' · '+variantLabel(p):''));
  const outfits=items.filter(i=>opts.variants.has(i.person[0])).length;
  const countLabel=[items.length>outfits?(items.length-outfits)+'명':'',outfits?'코스튬 '+outfits+'개':''].filter(Boolean).join(' · ');
  const tasks=new AbortController(),urls=new Map<HTMLElement,string>();
  const previews=previewQueue(tasks.signal,async(el,job)=>{
    if(urls.has(el))return;
    const img=await opts.portrait!(el.dataset.tag!,job).catch(()=>null);
    if(job.aborted||!img)return;
    const url=URL.createObjectURL(img);
    urls.set(el,url);el.style.backgroundImage='url("'+url+'")';
  });
  function unload(el:HTMLElement){
    previews.hide(el);
    const url=urls.get(el);
    if(url){URL.revokeObjectURL(url);el.style.backgroundImage='';urls.delete(el);}
  }
  const observer=opts.portrait&&typeof IntersectionObserver!=='undefined'?new IntersectionObserver(entries=>{
    for(const entry of entries){
      const el=entry.target as HTMLElement;
      if(entry.isIntersecting)previews.show(el);else unload(el);
    }
  },{root:main,rootMargin:'100px'}):undefined;
  let gapsOnly=false,editing:Item|undefined,running=false,top=0;
  const toggle=(button:HTMLElement,on:boolean)=>{
    button.classList.toggle('on',on);button.setAttribute('aria-pressed',String(on));
  };
  const tiles=items.map((item,index)=>{
    const tile=document.createElement('div');
    tile.className='on-review-tile';
    tile.innerHTML='<button class="review-open"><small></small><b></b><span></span></button>'+
      '<div><button class="qtog photo-one">사진</button><button class="qtog ai-one">AI</button></div>';
    const show=tile.querySelector('button')!;
    show.title=item.person[0];show.dataset.tag=item.person[0];
    show.querySelector('b')!.textContent=captions[index];
    show.querySelector('span')!.textContent=item.person[0];
    show.setAttribute('aria-label',captions[index]+' 태그 수정');
    show.onclick=()=>edit(item,index);
    const photo=tile.querySelector<HTMLButtonElement>('.photo-one')!,ai=tile.querySelector<HTMLButtonElement>('.ai-one')!;
    photo.setAttribute('aria-label',captions[index]+' 사진 저장');
    ai.setAttribute('aria-label',captions[index]+' AI 보완');
    photo.onclick=()=>{item.copy=!item.copy;update();};
    ai.onclick=()=>{item.ai=!item.ai;update();};
    grid.append(tile);
    if(observer)observer.observe(show);else if(opts.portrait)previews.show(show);
    return {tile,photo,ai,state:show.querySelector('small')!};
  });
  const incomplete=(i:Item)=>!!missingFields(i.fields);
  function update(){
    const gaps=items.filter(incomplete),count=items.filter(i=>i.ai).length;
    if(!gaps.length)gapsOnly=false;
    toggle(filter,gapsOnly);filter.textContent='빈칸 '+gaps.length;
    toggle(find('.photos'),items.every(i=>i.copy));
    toggle(find('.ai'),!!gaps.length&&gaps.every(i=>i.ai));
    find<HTMLButtonElement>('.ai').disabled=!gaps.length;
    for(const [index,{tile,state,photo,ai}] of tiles.entries()){
      const item=items[index],gap=missingFields(item.fields);
      tile.hidden=gapsOnly&&!gap;
      state.textContent=item.status||(gap?gap+' 없음':item.draft.attempted?'AI 보완됨':'');
      toggle(photo,item.copy);toggle(ai,item.ai);ai.disabled=!gap;
    }
    const n=items.filter(i=>i.copy).length;
    hint.textContent=(opts.skipped?'이미 등록된 항목 '+opts.skipped+'개 제외 · ':'')+'사진 저장 '+n+'/'+items.length+
      (count?' · AI 보완 후 태그를 확인하세요.':' · 타일을 눌러 태그를 고칠 수 있어요.');
    ok.textContent=count?'AI 보완 '+count+'개':opts.editing?'현재 코스튬에 적용':countLabel+' 추가';
  }
  filter.onclick=()=>{gapsOnly=!gapsOnly;update();main.scrollTop=0;};
  find('.photos').onclick=()=>{
    const on=!items.every(i=>i.copy);
    for(const item of items)item.copy=on;
    update();
  };
  find('.ai').onclick=()=>{
    const on=items.some(i=>incomplete(i)&&!i.ai);
    for(const item of items)item.ai=on&&incomplete(item);
    update();
  };
  function edit(item:Item,index:number){
    editing=item;top=main.scrollTop;
    main.hidden=true;find('.on-tools').hidden=true;form.hidden=false;
    find('header b').textContent=captions[index];hint.textContent=item.person[0];
    cancel.textContent='돌아가기';ok.textContent='수정 반영';
    form.replaceChildren();
    for(const key of fields){
      const label=document.createElement('label'),input=document.createElement('textarea');
      input.rows=2;input.value=item.fields[key]||'';input.name=key;input.setAttribute('aria-label',labels[key]);
      const source=item.sources.get(key);
      label.textContent=labels[key]+(source?' · '+source:'');
      if(source==='AI')label.className='from-ai';
      label.append(input);form.append(label);
    }
    form.scrollTop=0;
  }
  function back(){
    editing=undefined;form.hidden=true;main.hidden=false;find('.on-tools').hidden=false;
    find('header b').textContent='가져올 태그 확인';cancel.textContent='취소';update();main.scrollTop=top;
  }
  async function complete(selected:Item[]){
    running=true;main.inert=true;find('.on-tools').inert=true;ok.disabled=true;
    let failed=0;
    for(const [n,item] of selected.entries()){
      if(tasks.signal.aborted)return;
      const state=tiles[items.indexOf(item)].state;
      state.textContent='보완 중…';hint.textContent='AI 보완 중 · '+(n+1)+' / '+selected.length;
      const before={...item.fields};
      try{
        await fillMissing(item.person,item.fields,tasks.signal);
        let changed=false;
        for(const key of fields)if(item.fields[key]&&!before[key]){item.sources.set(key,'AI');changed=true;}
        item.status=changed?'AI 보완됨':'보완할 정보 없음';
        item.draft.attempted=true;
      }catch{item.status='AI 보완 실패';failed++;}
      item.ai=false;state.textContent=item.status;
    }
    running=false;main.inert=false;find('.on-tools').inert=false;ok.disabled=false;update();
    if(failed)hint.textContent='AI 보완 실패 '+failed+'개 · 다시 선택하거나 직접 수정하세요.';
  }
  for(const type of ['click','keydown','input','change','cancel'])dialog.addEventListener(type,e=>e.stopPropagation());
  dialog.oncancel=e=>{if(editing){e.preventDefault();back();}};
  return new Promise(resolve=>{
    const close=()=>dialog.close();
    signal.addEventListener('abort',close,{once:true});
    dialog.onclose=()=>{
      signal.removeEventListener('abort',close);tasks.abort();observer?.disconnect();
      for(const el of urls.keys())unload(el);
      dialog.remove();
      resolve(dialog.returnValue==='save'?new Set(items.filter(i=>i.copy).map(i=>i.person[0])):null);
    };
    cancel.onclick=find('.x').onclick=()=>editing?back():close();
    ok.onclick=()=>{
      if(running)return;
      if(editing){
        for(const input of form.querySelectorAll('textarea')){
          const value=input.value.trim(),key=input.name;
          if(value===(editing.fields[key]||''))continue;
          if(value)editing.fields[key]=value;else delete editing.fields[key];
          editing.sources.set(key,'직접 수정');
        }
        if(!incomplete(editing))editing.ai=false;
        editing.status='';back();return;
      }
      const selected=items.filter(i=>i.ai);
      if(selected.length)void complete(selected);else dialog.close('save');
    };
    root.querySelector('.u2body')!.append(dialog);update();dialog.showModal();
  });
}
