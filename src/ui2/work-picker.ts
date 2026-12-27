import type { Ui } from './sheets';
import { titleOf, type Work, type Person } from '../domain/character/works';
import { packTitles } from '../storage/work-packs';
import { installWorks, worksReady, removeWorks, workIndex } from '../storage/works';
import { originalWorks, useAutoWorks, setAutoWorks } from '../services/work-cast';
import { searchWorks, searchPeople } from '../services/work-search';
import { importWorks,importFields } from '../services/work-import';
import { hasNames,installNames,removeNames } from '../storage/work-names';
import { missingFields,storedLooks } from '../domain/character/work-fields';
import { useAutoPosts,setAutoPosts } from '../services/work-cast';
import { workPortrait,workPosts,type WorkPost } from '../providers/works';

type Options={text:string;chosen:string[];save:(tags:string[])=>Promise<boolean>}|
  {scope:string;session:string;bot:string;label:string;editor?:{name:string;apply:(original:string,fields:Record<string,string>)=>Promise<void>};changed:()=>unknown};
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

function gap(p:Person){return missingFields(storedLooks(p,true));}
function askPostTags(root:ShadowRoot,rows:Person[],editing:boolean):Promise<boolean|null>{
  const missing=rows.map(p=>[titleOf(p),gap(p)]).filter(([,g])=>g);
  if(!missing.length)return Promise.resolve(false);
  const dlg=document.createElement('dialog');
  dlg.className='sheet on on-popup on-ask';
  dlg.setAttribute('aria-label','캐릭터 정보 보완');
  dlg.innerHTML='<header><b>단브루 태그로 보완할까요?</b><button aria-label="닫기" class="x">'+icon('x')+'</button></header>'+
    '<div class="body"><p>선택한 '+rows.length+'명 중 '+missing.length+'명의 정보가 부족해요.</p>'+
    missing.map(([name,g])=>'<div class="on-missing"><span>'+esc(name)+'</span><small>'+esc(g)+' 태그 없음</small></div>').join('')+
    '<p>단브루에 캐릭터 태그를 보내 단독 게시물 최대 30개에서 자주 쓰인 태그를 찾아요.</p></div>'+
    '<footer><button class="btn skip">그대로 '+(editing?'적용':'추가')+'</button><button class="btn pri fetch">태그 가져오기</button></footer>';
  for(const type of ['click','keydown','cancel'])dlg.addEventListener(type,e=>e.stopPropagation());
  root.querySelector('.u2body')!.append(dlg);
  return new Promise(resolve=>{
    dlg.onclose=()=>{dlg.remove();resolve(dlg.returnValue?dlg.returnValue==='yes':null);};
    dlg.querySelector<HTMLButtonElement>('.x')!.onclick=()=>dlg.close();
    dlg.querySelector<HTMLButtonElement>('.skip')!.onclick=()=>dlg.close('no');
    dlg.querySelector<HTMLButtonElement>('.fetch')!.onclick=()=>dlg.close('yes');
    dlg.showModal();
  });
}
export function openWorks(root:ShadowRoot,ui:Ui,opts:Options,panel?:HTMLElement){
  const people='scope' in opts;
  const editor=people?opts.editor:undefined;
  const title=editor?'단브루에서 외형 불러오기':people?'원작 캐릭터 가져오기':'원작 작품명 검색';
  const dialog=panel?null:document.createElement('dialog');
  const popup=dialog??document.createElement('div');
  const isOpen=()=>dialog?dialog.open:popup.isConnected;
  popup.className=(panel?'on-page':'sheet on')+' on-popup'+(people?' on-person':'');
  popup.setAttribute('aria-label',title);
  popup.innerHTML=(panel?'<button class="on-setup">작품 DB</button>':'<header><b>'+title+'</b><button class="on-setup">작품 DB</button><button class="x" aria-label="닫기">'+icon('x')+'</button></header>')+
    '<div class="on-config"><p>작품 DB를 확인하고 있어요.</p></div>'+
    '<div class="on-main" hidden><div class="on-work">'+
    (people?'<div class="on-line"><div class="on-series" role="group" aria-label="검색할 작품"></div><button class="btn on-select">작품 찾기</button></div>':'')+
    field('on-keyword',people?'캐릭터 이름 또는 태그 · 쉼표로 구분':'작품명 또는 영문 태그','<button class="btn pri on-search" aria-label="검색">'+icon('search')+'</button>')+'</div>'+
    (people?'<div class="on-tools"><label title="화면에 보이는 태그만 Safebooru에 보내요"><input type="checkbox" class="on-photo">단브루 미리보기</label>'+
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
  const metadata=new Map<string,WorkPost[]>();
  async function posts(tag:string,signal:AbortSignal){
    const cached=metadata.get(tag);
    if(cached)return cached;
    const data=await workPosts(tag,signal);
    signal.throwIfAborted();
    metadata.set(tag,data);
    if(metadata.size>64)for(const key of metadata.keys()){
      if(!selected.has(key)){metadata.delete(key);break;}
    }
    return data;
  }
  let ready=false,busy=false,request=new AbortController(),results:Row[]=[];
  let observer:IntersectionObserver|undefined;
  const close=()=>{if(!busy){if(dialog)dialog.close();else ui.closeLayer('back');}};
  const dispose=()=>{
    request.abort();observer?.disconnect();
    for(const url of urls.values())URL.revokeObjectURL(url);
    setup.remove();popup.remove();
  };
  if(dialog){
    dialog.addEventListener('cancel',e=>{e.stopPropagation();if(busy)e.preventDefault();});
    dialog.onclose=dispose;
    find('.x').onclick=close;
  }
  for(const type of ['input','click','keydown','change'])popup.addEventListener(type,e=>{
    if(panel&&type==='keydown'&&(e as KeyboardEvent).key==='Escape')return;
    e.stopPropagation();
  });
  find('.on-cancel').onclick=close;
  function progress(text:string){hint.textContent=text;}
  function lock(value:boolean){
    busy=value;main.inert=value;setup.disabled=value;
    if(dialog)find<HTMLButtonElement>('.x').disabled=value;
  }
  function update(){
    const n=selected.size;
    find('.on-selection b').textContent='선택 '+n;
    const rail=find('.on-pending');
    rail.innerHTML=[...selected].map(([k,r])=>'<button class="on-chip" data-key="'+esc(k)+'" aria-label="'+esc(k)+' 선택 취소">'+esc(label(r))+icon('x')+'</button>').join('')||(editor?'현재 코스튬에 적용할 한 명을 고르세요.':'여러 번 검색해도 선택이 남아요.');
    rail.scrollLeft=rail.scrollWidth;
    apply.disabled=n===0;
    apply.textContent=editor?'현재 코스튬에 적용':('scope' in opts?opts.label.replace(/ 캐릭터$/,'')+'에 '+n+'명 가져오기':n+'개 추가');
    for(const tile of body.querySelectorAll<HTMLElement>('.on-item')){
      const picked=selected.has(tile.dataset.key!);
      tile.setAttribute('aria-pressed',String(picked));
      if(panel)tile.classList.toggle('on',picked);
    }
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
    const grid=document.createElement('div');grid.className=panel?'grid picks lore on-person-grid':'on-choices'+(people?' on-person-grid':'');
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
            const blob=await posts(tag,signal).then(rows=>workPortrait(rows,signal)).catch(()=>null);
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
        tile.className=panel?'on-item loretile':'on-item';tile.dataset.key=tag;tile.disabled=chosen.has(tag);
        tile.setAttribute('aria-pressed',String(selected.has(tag)));
        const missing=person(r)?gap(r):'';
        const preview=people&&photo.checked?'<span class="on-picture">조회 중…</span>':'';
        if(panel&&person(r)){
          tile.classList.toggle('on',selected.has(tag));
          tile.title=tag;
          tile.innerHTML='<i class="check">'+icon('check')+'</i>'+preview+
            '<b>'+esc(label(r))+'</b><span>'+esc(tag)+'</span><em>'+esc(titles.get(r[1])||r[1]||'기타')+'</em>'+
            (missing?'<em class="on-gap">'+missing+' 태그 없음</em>':'');
        }else tile.innerHTML=preview+
          '<span class="on-title">'+esc(label(r))+'</span><small>'+esc(tag)+'</small>'+
          '<span class="on-bottom">'+(tile.disabled?'추가됨':person(r)?esc(r[1]||'기타'):r[2]+'명')+
          '<span class="on-check">'+icon('check')+'</span></span>'+
          (missing?'<span class="on-gap">'+missing+' 태그 없음</span>':'');
        tile.onclick=()=>{if(!selected.delete(tag)){if(editor)selected.clear();selected.set(tag,r);}update();};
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
      if(!isOpen())return;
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
      let notice=editor?'원작 태그와 불러온 항목만 바꿔요. 이름과 나머지 칸은 유지해요.':'';
      const found=people?{rows:await searchPeople(activeSeries?[activeSeries]:[...series],keyword.value,signal,progress,s=>{notice=s;}),notice}:await searchWorks(keyword.value,signal);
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
    if(editor)setText(keyword,editor.name);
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
        const useTags=await askPostTags(root,rows,!!editor);
        if(useTags===null){lock(false);render();return;}
        const pictures=new Map<string,Blob>();
        if(copy.checked)for(const p of rows){
          progress('선택한 사진 확인 중 · '+titleOf(p));
          const pic=pics.get(p[0])||await posts(p[0],signal).then(data=>workPortrait(data,signal)).catch(()=>null);
          if(pic)pictures.set(p[0],pic);
        }
        const options={pictures,fill:input('.on-fill').checked,signal,progress,fetchTags:useTags?
          async(tag:string)=>(await posts(tag,signal)).map(post=>post.tags):undefined};
        let text:string;
        if(editor){
          const result=await importFields(rows[0],options);
          await editor.apply(rows[0][0].replaceAll('_',' '),result.fields);
          text='현재 코스튬에 적용했어요'+(result.gap?' · '+result.gap+' 태그 없음':'')+
            (result.failed?' · AI 보완 실패':'')+(result.noImage?' · 사진 저장 실패':'');
        }else text=await importWorks(opts.scope,rows,options);
        dialog?.close();busy=false;await Promise.resolve(opts.changed()).catch(()=>ui.toast('저장했어요. 캐릭터 목록을 다시 열어 주세요.'));ui.redraw();
        ui.toast(text+(copy.checked&&pictures.size<rows.length?' · 일부 사진 없음':''));
      }else if(await opts.save([...selected.keys()]))dialog?.close();
      else progress('노트를 저장하지 못했어요. 채팅과 작품 개수를 확인하세요.');
    }catch(e){progress((e as Error).message);}finally{lock(false);}
  };
  async function settings(){
    stop();main.hidden=true;config.hidden=false;
    setup.textContent=ready?'검색으로':'작품 DB';setup.disabled=!ready;
    const legacy=await worksReady(),enabled=await useAutoWorks();
    const names=legacy&&await hasNames(),online=await useAutoPosts();
    config.innerHTML='<b>'+(legacy?'기존 작품 DB 사용 중':ready?'작품 DB · 기기 저장소':'작품 DB 준비')+'</b>'+
      '<p>작품 24,824개 · 처음에 목록과 임베딩 약 6.6MB를 받아요. 작품을 고르면 필요한 인물 정보만 이 기기에 저장해요. 작품 없이 검색하면 전체 이름 색인을 추가로 받아요.</p>'+
      (!ready?'<button class="btn pri on-retry">작품 DB 받기</button>':'')+
      '<label><input type="checkbox" class="on-auto" '+(enabled?'checked':'')+'>새 원작 인물 자동 분류</label>'+
      '<label><input type="checkbox" class="on-posts" '+(online?'checked':'')+'>새 인물의 빈칸도 단브루에서 보완</label>'+
      '<p>자동 분류는 노트에 작품 칩이 있을 때만 작동해요. 미리보기와 태그 보완에는 Safebooru에 캐릭터 태그를 보내요.</p>'+
      '<p>Voyage를 연결하면 일치하지 않는 작품명과 인물 이름을 보내 유사 검색해요. 요금이 발생할 수 있어요.</p>'+
      '<details><summary>오프라인 파일 불러오기</summary><p>기존 OmniWorks-v1.omnidb와 이름 DB를 사용할 수 있어요.</p>'+
      '<input type="file" accept=".omnidb,application/octet-stream" hidden><button class="btn on-file">DB 불러오기</button> '+
      (legacy?'<input class="on-name-file" type="file" accept=".bin,application/octet-stream" hidden><button class="btn on-names">'+(names?'이름 DB 삭제':'이름 DB 불러오기')+'</button>':'')+
      '</details><hr><button class="btn on-remove">'+(legacy?'작품·이름 DB와 캐시 삭제':'이 기기의 작품 캐시 삭제')+'</button><p role="status"></p><p>StoryAura · Danbooru Dataset CSV (MIT)</p>';
    const status=find('.on-config [role=status]'),auto=input('.on-auto'),file=input('.on-config input[type=file]:not(.on-name-file)'),onlineToggle=input('.on-posts');
    const save=async(job:()=>Promise<void>)=>{
      lock(true);config.inert=true;
      try{await job();return true;}catch(e){status.textContent=(e as Error).message;return false;}
      finally{lock(false);config.inert=false;setup.disabled=!ready;}
    };
    onlineToggle.disabled=!auto.checked;
    if(!ready)find('.on-retry').onclick=()=>void prepare();
    auto.onchange=()=>void save(async()=>{try{await setAutoWorks(auto.checked);}catch(e){auto.checked=!auto.checked;throw e;}finally{onlineToggle.disabled=!auto.checked;}});
    onlineToggle.onchange=()=>void save(async()=>{try{await setAutoPosts(onlineToggle.checked);}catch(e){onlineToggle.checked=!onlineToggle.checked;throw e;}});
    if(legacy){
      const pick=input('.on-name-file'),namesButton=find('.on-names');
      namesButton.onclick=async()=>{
        if(!names)return pick.click();
        if(!namesButton.dataset.confirm){namesButton.dataset.confirm='1';namesButton.textContent='한 번 더 누르면 삭제';return;}
        if(await save(removeNames))await settings();
      };
      pick.onchange=async()=>{
        const data=pick.files?.[0];if(!data)return;
        pick.value='';
        if(await save(()=>installNames(data,n=>{status.textContent='이름 DB 저장 중 · '+n+'%';})))await settings();
      };
    }
    find('.on-file').onclick=()=>file.click();
    file.onchange=async()=>{
      const f=file.files?.[0];if(!f)return;
      file.value='';
      if(await save(async()=>{
        await installWorks(f,n=>{status.textContent='저장 중 · '+n+'%';});
        ready=true;await setAutoWorks(auto.checked);await setAutoPosts(onlineToggle.checked);
      }))show();
    };
    const remove=find('.on-remove');
    remove.onclick=()=>{
      if(!remove.dataset.confirm){remove.dataset.confirm='1';remove.textContent='한 번 더 누르면 삭제';return;}
      void save(async()=>{await removeWorks();ready=false;await settings();});
    };
  }
  function show(){
    main.hidden=false;config.hidden=true;setup.disabled=false;setup.textContent='작품 DB';
    if(isOpen()&&!busy){
      if(people)void refreshSeries();
      void search();
    }
  }
  async function prepare(){
    setup.disabled=true;
    config.innerHTML='<p role="status">작품 목록 준비 중 · 처음 한 번 약 6.6MB</p>';
    try{
      if(!await worksReady())await packTitles(s=>{if(isOpen())config.firstElementChild!.textContent=s;});
      ready=true;
      if(isOpen())show();
    }catch(e){
      if(!isOpen())return;
      await settings();
      find('.on-config [role=status]').textContent=(e as Error).message;
    }
  }
  setup.disabled=true;
  setup.onclick=()=>{if(main.hidden)show();else void settings();};
  if(panel){
    panel.querySelector('header [data-close="sheet"]')!.before(setup);
    panel.querySelector('.body')!.replaceWith(popup);
  }else{
    root.querySelector('.u2body')!.append(popup);
    dialog!.showModal();
  }
  update();
  void (async()=>{
    if('scope' in opts)for(const tag of await originalWorks(opts.session,opts.bot))series.add(tag);
    if(isOpen())await prepare();
  })().catch(e=>{config.textContent=(e as Error).message;});
  return {dispose,busy:()=>busy};
}
