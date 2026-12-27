import type { Ui } from './sheets';
import { titleOf, type Work, type Person } from '../domain/character/works';
import { installWorks, worksReady, removeWorks, workIndex } from '../storage/works';
import { originalWorks, useAutoWorks, setAutoWorks } from '../services/work-cast';
import { searchWorks, searchPeople } from '../services/work-search';
import { importWorks } from '../services/work-import';
import { workPortrait } from '../providers/works';

type Options={text:string;chosen:string[];save:(tags:string[])=>Promise<boolean>}|
  {scope:string;session:string;bot:string;label:string;changed:()=>unknown};
export const esc=(v:string)=>v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const paths={x:'M6 6l12 12M18 6L6 18',chev:'m9 5 7 7-7 7',search:'M20 20l-5-5M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0',check:'m4 12 5 5L20 6'};
export function icon(name:keyof typeof paths){
  return '<svg class="ic" width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
}
function field(id:string,label:string,button:string){
  return '<div class="on-line"><div class="on-input"><input class="field" id="'+id+'" autocomplete="off" enterkeyhint="search" aria-label="'+label+'" placeholder="'+label+'"><button class="on-clear" hidden aria-label="입력 지우기">'+icon('x')+'</button></div>'+button+'</div>';
}
type Row=Person|Work;
const person=(row:Row):row is Person=>row.length===6;
const label=(r:Row)=>person(r)?titleOf(r):r[1].split('|')[0]||r[0].replaceAll('_',' ');

export function openWorks(root:ShadowRoot,ui:Ui,opts:Options){
  const people='scope' in opts;
  const title=people?'원작 캐릭터 가져오기':'원작 작품명 검색';
  const popup=document.createElement('dialog');
  popup.className='sheet on on-popup'+(people?' on-person':'');
  popup.setAttribute('aria-label',title);
  popup.innerHTML='<header><b>'+title+'</b><button class="on-setup">작품 DB</button><button class="x" aria-label="닫기">'+icon('x')+'</button></header>'+
    '<div class="on-config"><p>작품 DB를 확인하고 있어요.</p></div>'+
    '<div class="on-main" hidden><div class="on-work">'+
    (people?'<div class="on-line"><div class="on-series" role="group" aria-label="검색할 작품"></div><button class="btn on-select">작품 찾기</button></div>':'')+
    field('on-keyword',people?'캐릭터 이름 또는 태그 · 쉼표로 구분':'작품명 또는 영문 태그','<button class="btn pri on-search" aria-label="검색">'+icon('search')+'</button>')+'</div>'+
    (people?'<div class="on-tools"><label title="화면에 보이는 태그만 Safebooru에 보내요"><input type="checkbox" class="on-photo">단보루 미리보기</label>'+
      '<label><input type="checkbox" class="on-copy" disabled>사진도 저장</label><label title="외형 모델에 선택한 캐릭터 태그를 보내요"><input type="checkbox" class="on-fill">AI로 빈칸 보완</label></div>':'')+
    '<div class="on-selection"><b></b><div class="on-pending"></div></div><div class="on-hint" role="status"></div>'+
    '<div class="body"></div><footer><button class="btn on-cancel">취소</button><button class="btn pri on-apply" disabled>추가</button></footer></div>';
  const find=<T extends HTMLElement=HTMLElement>(s:string)=>popup.querySelector<T>(s)!;
  const input=(s:string)=>find<HTMLInputElement>(s);
  const main=find('.on-main'),config=find('.on-config'),setup=find<HTMLButtonElement>('.on-setup');
  const keyword=input('#on-keyword'),photo=input('.on-photo'),copy=input('.on-copy');
  const series=new Set<string>(),titles=new Map<string,string>();
  let activeSeries='';
  const body=find('.body'),hint=find('.on-hint'),apply=find<HTMLButtonElement>('.on-apply');
  const chosen=new Set('chosen' in opts?opts.chosen:[]);
  const selected=new Map<string,Row>(),pics=new Map<string,Blob>(),urls=new Map<string,string>();
  let ready=false,busy=false,request=new AbortController(),results:Row[]=[];
  let observer:IntersectionObserver|undefined;
  const close=()=>{if(!busy)popup.close();};
  popup.addEventListener('cancel',e=>{e.stopPropagation();if(busy)e.preventDefault();});
  popup.onclose=()=>{
    request.abort();observer?.disconnect();
    for(const url of urls.values())URL.revokeObjectURL(url);
    popup.remove();
  };
  for(const type of ['input','click','keydown','change'])popup.addEventListener(type,e=>e.stopPropagation());
  find('.x').onclick=find('.on-cancel').onclick=close;
  function progress(text:string){hint.textContent=text;}
  function lock(value:boolean){
    busy=value;main.inert=value;setup.disabled=value;
    find<HTMLButtonElement>('.x').disabled=value;
  }
  function update(){
    const n=selected.size;
    find('.on-selection b').textContent='선택 '+n;
    const rail=find('.on-pending');
    rail.innerHTML=[...selected].map(([k,r])=>'<button class="on-chip" data-key="'+esc(k)+'" aria-label="'+esc(k)+' 선택 취소">'+esc(label(r))+icon('x')+'</button>').join('')||'여러 번 검색해도 선택이 남아요.';
    rail.scrollLeft=rail.scrollWidth;
    apply.disabled=n===0;
    apply.textContent=('scope' in opts?opts.label.replace(/ 캐릭터$/,'')+'에 '+n+'명 가져오기':n+'개 추가');
    for(const tile of body.querySelectorAll<HTMLElement>('.on-item'))tile.setAttribute('aria-pressed',String(selected.has(tile.dataset.key!)));
    for(const [key,url] of urls)if(!selected.has(key)&&!results.some(r=>r[0]===key)){
      URL.revokeObjectURL(url);urls.delete(key);pics.delete(key);
    }
  }
  find('.on-pending').onclick=e=>{
    const key=(e.target as Element).closest<HTMLElement>('[data-key]')?.dataset.key;
    if(key){selected.delete(key);update();}
  };
  function render(){
    observer?.disconnect();body.innerHTML='';body.scrollTop=0;
    const grid=document.createElement('div');grid.className='on-choices'+(people?' on-person-grid':'');
    body.append(grid);
    if(!results.length){grid.outerHTML='<div class="on-empty">검색 결과가 없어요. 다른 이름으로 찾아보세요.</div>';return;}
    let count=0;
    const more=document.createElement('button');more.className='btn';more.textContent='더 보기';
    const pending=new Set<HTMLElement>(),visible=new Set<HTMLElement>();
    const displayed=new Map<string,HTMLElement>();
    // Offscreen images retain decoded pixels even when the list scrolls out of view.
    function trimPreviews(){
      if(urls.size<=64+selected.size)return;
      for(const [key,url] of urls){
        const tile=displayed.get(key);
        if(selected.has(key)||(tile&&visible.has(tile)))continue;
        if(tile){
          const slot=document.createElement('span');slot.className='on-picture';slot.textContent='조회 중…';
          tile.querySelector('.on-picture')?.replaceWith(slot);
          displayed.delete(key);
        }
        URL.revokeObjectURL(url);urls.delete(key);pics.delete(key);
        if(urls.size<=64+selected.size)break;
      }
    }
    const signal=request.signal;
    let fetching=false;
    async function fetchImages(){
      if(fetching)return;
      fetching=true;
      try{
        for(const tile of pending){
          pending.delete(tile);
          if(signal.aborted||!photo.checked)break;
          const tag=tile.dataset.key!;
          const cached=urls.has(tag);
          if(!cached){
            const blob=await workPortrait(tag,signal).catch(()=>null);
            if(signal.aborted||!photo.checked)break;
            if(blob){pics.set(tag,blob);urls.set(tag,URL.createObjectURL(blob));}
          }
          const url=urls.get(tag),slot=tile.querySelector<HTMLElement>('.on-picture')!;
          if(url){
            const img=new Image();img.className='on-picture';img.alt='';img.src=url;slot.replaceWith(img);
            displayed.set(tag,tile);
            if(observer)trimPreviews();
          }else{slot.textContent='미리보기 없음';observer?.unobserve(tile);visible.delete(tile);}
          if(!cached)await new Promise(resolve=>setTimeout(resolve,500));
        }
      }finally{fetching=false;}
    }
    if(typeof IntersectionObserver!=='undefined')observer=new IntersectionObserver(entries=>{
      if(signal.aborted)return;
      for(const entry of entries){
        const tile=entry.target as HTMLElement;
        if(tile===more){if(entry.isIntersecting)append();continue;}
        if(entry.isIntersecting){
          visible.add(tile);
          if(!displayed.has(tile.dataset.key!))pending.add(tile);
        }else{visible.delete(tile);pending.delete(tile);}
      }
      void fetchImages();
    },{root:body,rootMargin:'100px'});
    function append(){
      observer?.unobserve(more);
      for(const r of results.slice(count,count+36)){
        const tag=r[0],tile=document.createElement('button');count++;
        tile.className='on-item';tile.dataset.key=tag;tile.disabled=chosen.has(tag);
        tile.setAttribute('aria-pressed',String(selected.has(tag)));
        tile.innerHTML=(people&&photo.checked?'<span class="on-picture">조회 중…</span>':'')+
          '<span class="on-title">'+esc(label(r))+'</span><small>'+esc(tag)+'</small>'+
          '<span class="on-bottom">'+(tile.disabled?'추가됨':person(r)?esc(r[1]||'기타'):r[2]+'명')+
          '<span class="on-check">'+icon('check')+'</span></span>';
        tile.onclick=()=>{if(!selected.delete(tag))selected.set(tag,r);update();};
        grid.append(tile);
        if(people&&photo.checked){
          if(observer)observer.observe(tile);else pending.add(tile);
        }
      }
      if(count<results.length){body.append(more);observer?.observe(more);}else more.remove();
      if(!observer)void fetchImages();
    }
    more.onclick=append;append();
  }
  function stop(){
    request.abort();observer?.disconnect();request=new AbortController();
    return request.signal;
  }
  function showSeries(){
    const rail=find('.on-series');
    const all=series.size>1?'<button class="on-chip" data-filter="" aria-pressed="'+!activeSeries+'">전체</button>':'';
    rail.innerHTML=all+[...series].map(tag=>{
      const key=esc(tag),name=esc(titles.get(tag)||tag);
      const filter=series.size===1?'<span class="on-series-name" title="'+key+'">'+name+'</span>':
        '<button class="on-series-name" data-filter="'+key+'" title="'+key+'" aria-pressed="'+(activeSeries===tag)+'">'+name+'</button>';
      return '<span class="on-series-chip">'+filter+
        '<button data-remove="'+key+'" aria-label="'+name+' 검색에서 제외" title="이 창에서만 제외">'+icon('x')+'</button></span>';
    }).join('')||'<span>정확한 작품 태그는 ‘작품 찾기’로</span>';
  }
  async function refreshSeries(revealLast=false){
    showSeries();
    if(!series.size)return;
    try{
      for(const row of await workIndex())if(series.has(row[0]))titles.set(row[0],label(row));
      if(!popup.open)return;
      showSeries();
      if(revealLast){
        const rail=find('.on-series');rail.scrollLeft=rail.scrollWidth;
      }
    }catch{ /* Keep the exact tags visible. search() reports DB errors. */ }
  }
  async function search(){
    if(busy||!ready||main.hidden)return;
    const signal=stop();
    progress('검색 중…');body.innerHTML='';results=[];
    try{
      if(people&&!series.size&&!keyword.value.trim()){
        progress('이름만 검색하면 모든 작품에서 찾아요.');update();return;
      }
      const found=people?{rows:await searchPeople(activeSeries?[activeSeries]:[...series],keyword.value,signal,progress),notice:'선택한 의상 태그를 JEV로 분류해요. 연결이 없으면 기기에서 분류해요.'}:await searchWorks(keyword.value,signal);
      if(signal.aborted)return;
      results=found.rows;progress(found.notice);render();update();
    }catch(e){if(!signal.aborted)progress((e as Error).message);}
  }
  find('.on-search').onclick=()=>void search();
  function setText(el:HTMLInputElement,v:string){
    el.value=v;(el.nextElementSibling as HTMLElement).hidden=!v;
  }
  for(const el of popup.querySelectorAll<HTMLInputElement>('.on-input input')){
    el.oninput=()=>{(el.nextElementSibling as HTMLElement).hidden=!el.value;};
    (el.nextElementSibling as HTMLElement).onclick=()=>{setText(el,'');el.focus();void search();};
    el.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();void search();}};
  }
  if('scope' in opts){
    photo.onchange=()=>{stop();copy.disabled=!photo.checked;if(!photo.checked)copy.checked=false;if(results.length)render();else void search();};
    find('.on-series').onclick=e=>{
      const button=(e.target as Element).closest('button');
      if(!button)return;
      const {filter,remove}=button.dataset;
      if(remove){
        series.delete(remove);
        if(activeSeries===remove||series.size<2)activeSeries='';
        showSeries();
      }else if(filter!==undefined&&series.size>1){
        if(!filter&&!activeSeries)return;
        activeSeries=activeSeries===filter?'':filter;
        for(const el of popup.querySelectorAll<HTMLElement>('[data-filter]'))
          el.setAttribute('aria-pressed',String(el.dataset.filter===activeSeries));
      }else return;
      void search();
    };
    find('.on-select').onclick=()=>openWorks(root,ui,{text:'',chosen:[...series],save:async tags=>{
      for(const tag of tags)series.add(tag);
      activeSeries='';void refreshSeries(true);
      void search();return true;
    }});
  }else setText(keyword,opts.text);
  apply.onclick=async()=>{
    if(!selected.size||busy)return;
    const signal=stop();lock(true);
    try{
      if('scope' in opts){
        const rows=[...selected.values()].filter(person);
        const pictures=new Map<string,Blob>();
        if(copy.checked)for(const p of rows){
          progress('선택한 사진 확인 중 · '+titleOf(p));
          const pic=pics.get(p[0])||await workPortrait(p[0],signal).catch(()=>null);
          if(pic)pictures.set(p[0],pic);
        }
        const text=await importWorks(opts.scope,rows,{pictures,fill:input('.on-fill').checked,signal,progress});
        popup.close();await Promise.resolve(opts.changed()).catch(()=>ui.toast('저장했어요. 캐릭터 목록을 다시 열어 주세요.'));ui.redraw();
        ui.toast(text+(copy.checked&&pictures.size<rows.length?' · 일부 사진 없음':''));
      }else if(await opts.save([...selected.keys()]))popup.close();
      else progress('노트를 저장하지 못했어요. 채팅과 작품 개수를 확인하세요.');
    }catch(e){progress((e as Error).message);}finally{lock(false);}
  };
  async function settings(){
    stop();main.hidden=true;config.hidden=false;
    setup.textContent=ready?'검색으로':'작품 DB';setup.disabled=!ready;
    const enabled=!ready||await useAutoWorks();
    config.innerHTML='<b>'+(ready?'작품 DB 사용 중':'작품 DB를 한 번만 불러오세요')+'</b>'+
      '<p>OmniWorks-v1.omnidb · 작품 24,824개 · 플러그인 저장소 약 19MB<br>직접 입력한 작품 태그는 파일 없이도 쓸 수 있어요.</p>'+
      '<label><input type="checkbox" class="on-auto" '+(enabled?'checked':'')+'>새 원작 인물 자동 분류</label>'+
      '<p>등록할 때 JEV에 의상 태그만 보내요. 일치하지 않는 작품명은 검색 시 Voyage로 보내요. 각 API가 연결된 경우에만 사용하며 요금이 발생할 수 있어요. 미리보기를 켜면 Safebooru에 인물 태그를 보내요.</p>'+
      '<input type="file" accept=".omnidb,application/octet-stream" hidden><button class="btn pri on-file">DB 불러오기</button> '+
      '<button class="btn on-remove">DB만 삭제</button><p role="status"></p><p>StoryAura · Danbooru Dataset CSV (MIT)</p>';
    const status=find('.on-config [role=status]'),auto=input('.on-auto'),file=input('.on-config input[type=file]');
    const save=async(job:()=>Promise<void>)=>{
      lock(true);config.inert=true;
      try{await job();return true;}catch(e){status.textContent=(e as Error).message;return false;}
      finally{lock(false);config.inert=false;setup.disabled=!ready;}
    };
    if(ready)auto.onchange=()=>void save(async()=>{try{await setAutoWorks(auto.checked);}catch(e){auto.checked=!auto.checked;throw e;}});
    find('.on-file').onclick=()=>file.click();
    file.onchange=async()=>{
      const f=file.files?.[0];if(!f)return;
      file.value='';
      if(await save(async()=>{
        await installWorks(f,n=>{status.textContent='저장 중 · '+n+'%';});
        ready=true;await setAutoWorks(auto.checked);
      }))show();
    };
    const remove=find('.on-remove');
    remove.onclick=()=>{
      if(!remove.dataset.confirm){remove.dataset.confirm='1';remove.textContent='한 번 더 누르면 삭제';return;}
      void save(async()=>{await removeWorks();await setAutoWorks(false);ready=false;await settings();});
    };
  }
  function show(){
    main.hidden=false;config.hidden=true;setup.disabled=false;setup.textContent='작품 DB';
    if(popup.open&&!busy){
      if(people)void refreshSeries();
      void search();
    }
  }
  setup.disabled=true;
  setup.onclick=()=>{if(main.hidden)show();else void settings();};
  root.querySelector('.u2body')!.append(popup);
  popup.showModal();update();
  void (async()=>{
    if('scope' in opts)for(const tag of await originalWorks(opts.session,opts.bot))series.add(tag);
    ready=await worksReady();if(!popup.open)return;
    if(ready)show();else await settings();
  })().catch(e=>{config.textContent=(e as Error).message;});
}
