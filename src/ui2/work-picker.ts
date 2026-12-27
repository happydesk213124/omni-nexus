import { previewQueue } from './work-previews';
import { workPool } from '../core/util/work-pool';
import type { Ui } from './sheets';
import { titleOf, type Work, type Person } from '../domain/character/works';
import { accessNow, loadWorkAccess, saveWorkAccess } from '../storage/work-local';
import { workPhotos } from '../storage/work-photo-cache';
import { packTitles } from '../storage/work-packs';
import { worksReady, workIndex } from '../storage/works';
import { searchWorks, searchPeople } from '../services/work-search';
import { originalWorks } from '../services/work-cast';
import { importWorks,importFields,reviewTargets,workUnderwear } from '../services/work-import';
import { reviewWorks,type WorkDraft } from './work-review';
import { missingFields,storedLooks } from '../domain/character/work-fields';
import { workPortrait,workPosts,type WorkPost } from '../providers/works';
import { variantLabel,type WorkGroup } from '../domain/character/work-costumes';
import { openWorkCloset,withWorkTools,previewError,refreshTagLink,siteName } from './work-closet';

type Options={text:string;chosen:string[];save:(tags:string[])=>Promise<boolean>}|
  {scope:string;label:string;sessionId?:string;characterId?:string;editor?:{name:string;apply:(original:string,fields:Record<string,string>)=>Promise<void>};changed:()=>unknown};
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
function ask(root:ShadowRoot,title:string,content:string,cancel:string,confirm:string,signal?:AbortSignal):Promise<'yes'|'remember'|'no'|null>{
  const dlg=document.createElement('dialog');
  dlg.className='sheet on on-popup on-ask';
  dlg.setAttribute('aria-label',title);
  dlg.innerHTML='<header><b>'+title+'</b><button aria-label="닫기" class="x">'+icon('x')+'</button></header>'+
    '<div class="body">'+content+'</div><footer><button class="btn skip">'+cancel+'</button><button class="btn pri fetch">'+confirm+'</button></footer>';
  for(const type of ['click','keydown','cancel'])dlg.addEventListener(type,e=>e.stopPropagation());
  root.querySelector('.u2body')!.append(dlg);
  return new Promise(resolve=>{
    const abort=()=>dlg.close();
    signal?.addEventListener('abort',abort,{once:true});
    dlg.onclose=()=>{
      signal?.removeEventListener('abort',abort);
      dlg.remove();
      resolve(dlg.returnValue==='yes'?(dlg.querySelector('input:checked')?'remember':'yes'):dlg.returnValue==='no'?'no':null);
    };
    dlg.querySelector<HTMLButtonElement>('.x')!.onclick=()=>dlg.close();
    dlg.querySelector<HTMLButtonElement>('.skip')!.onclick=()=>dlg.close('no');
    dlg.querySelector<HTMLButtonElement>('.fetch')!.onclick=()=>dlg.close('yes');
    dlg.showModal();
  });
}
async function askPostTags(root:ShadowRoot,rows:Person[],editing:boolean,variants:Set<string>){
  const missing=rows.map(p=>[variants.has(p[0])?p[0].replaceAll('_',' '):titleOf(p),gap(p)]).filter(([,g])=>g);
  if(!missing.length)return false;
  const answer=await ask(root,siteName()+' 태그로 보완할까요?',
    '<p>선택한 '+rows.length+'개 중 '+missing.length+'개에 빈칸이 있어요.</p>'+
    missing.map(([name,g])=>'<div class="on-missing"><span>'+esc(name)+'</span><small>'+esc(g)+' 태그 없음</small></div>').join('')+
    '<p>캐릭터 태그를 보내 그림 최대 30장에 자주 붙은 태그로 외형이나 옷 정보를 채워요.</p>',
    '그대로 '+(editing?'적용':'추가'),'태그 가져오기');
  return answer===null?null:answer==='yes';
}
async function confirmGlobal(root:ShadowRoot,ui:Ui,signal:AbortSignal){
  const {global}=await loadWorkAccess();
  if(signal.aborted)return false;
  if(global==='allow')return true;
  if(global==='block'){ui.toast('전체 검색이 꺼져 있어요. 먼저 작품을 골라 주세요.');return false;}
  const legacy=await worksReady();
  if(signal.aborted)return false;
  const answer=await ask(root,'모든 작품에서 찾을까요?',
    '<p>'+(legacy?'기존 DB의 모든 작품에서 이름을 찾아요.':'처음엔 전체 이름 색인 약 10.1MB를 받고, 검색 후보가 있는 파일만 추가로 받아요. 받은 파일은 이 기기에서 재사용해요.')+'</p>'+
    '<p>‘작품 찾기’로 범위를 좁히면 더 빨라요.</p>'+
    '<label><input type="checkbox"> 이 기기에서 다시 보지 않기</label>',
    '취소','전체 검색',signal);
  if(answer==='remember')await saveWorkAccess({global:'allow'}).catch(()=>ui.toast('다시 보지 않기 설정을 저장하지 못했어요.'));
  return answer==='yes'||answer==='remember';
}
export function openWorks(root:ShadowRoot,ui:Ui,opts:Options,panel?:HTMLElement){
  const people='scope' in opts;
  const editor=people?opts.editor:undefined;
  const title=editor?'단브루에서 외형 불러오기':people?'원작 캐릭터 가져오기':'원작 작품명 검색';
  const dialog=panel?null:document.createElement('dialog');
  const popup=dialog??document.createElement('div');
  let suspended=false;
  const isOpen=()=>dialog?dialog.open:popup.isConnected||suspended;
  popup.className=(panel?'on-page':'sheet on')+' on-popup'+(people?' on-person':'');
  popup.setAttribute('aria-label',title);
  popup.innerHTML=(panel?'':'<header><b>'+title+'</b><button class="x" aria-label="닫기">'+icon('x')+'</button></header>')+
    '<div class="on-config"><p>작품 DB를 확인하고 있어요.</p></div>'+
    '<div class="on-main" hidden><div class="on-work">'+
    (people?'<div class="on-tools on-links" role="group" aria-label="노트 작품 연결">'+
      '<label class="qtog"><input type="checkbox" class="on-link-bot">캐릭터 노트</label>'+
      '<label class="qtog"><input type="checkbox" class="on-link-chat">채팅 노트</label>'+
      '<button class="btn on-select">작품 찾기</button></div>'+
      '<div class="on-series-head"><button class="btn sm on-clear-series" title="이 창에서만 작품 전체 삭제" hidden></button>'+
      '<div class="on-series" role="group" aria-label="검색할 작품"></div>'+
      '<button class="on-more" aria-expanded="false" hidden></button></div>':'')+
    field('on-keyword',people?'캐릭터 이름 또는 태그 · 쉼표로 구분':'작품명 또는 영문 태그','<button class="btn pri on-search" aria-label="검색">'+icon('search')+'</button>')+'</div>'+
    (people?'<div class="on-tools" role="group" aria-label="가져오기 옵션">'+
      '<label class="qtog" title="선택한 사이트에 화면에 보이는 캐릭터 태그만 보내요"><input type="checkbox" class="on-photo"><span>사진으로 미리보기</span></label>'+
      '<label class="qtog" title="확인 화면에서 저장할 사진을 다시 고를 수 있어요"><input type="checkbox" class="on-copy">사진도 저장</label>'+
      '<label class="qtog" title="외형 모델에 선택한 캐릭터 태그를 보내요"><input type="checkbox" class="on-fill"><span>AI로 빈칸 보완</span></label></div>':'')+
    '<div class="on-selection">'+(editor?'<b></b>':'<button class="btn sm on-reset" title="모든 검색에서 고른 항목을 비워요" disabled>선택 0</button>')+
    '<div class="on-pending"></div>'+(editor?'':'<button class="btn sm on-all" title="현재 검색 결과에만 적용해요" disabled>전체 선택</button>')+
    '</div><div class="on-hint" role="status"></div>'+
    '<div class="body"></div><footer><button class="btn on-cancel">취소</button><button class="btn pri on-apply" disabled>추가</button></footer></div>';
  const find=<T extends HTMLElement=HTMLElement>(s:string)=>popup.querySelector<T>(s)!;
  const input=(s:string)=>find<HTMLInputElement>(s);
  const main=find('.on-main'),config=find('.on-config');
  const keyword=input('#on-keyword'),photo=input('.on-photo'),copy=input('.on-copy');
  // Link settings survive reopening, but changes to the search scope never edit a note.
  const series=new Set<string>(),titles=new Map<string,string>();
  const manual=new Set<string>(),excluded=new Set<string>();
  const bot=input('.on-link-bot'),chat=input('.on-link-chat'),fill=input('.on-fill');
  let expanded=false,linkVersion=0;
  let activeSeries='';
  const body=find('.body'),hint=find('.on-hint'),apply=find<HTMLButtonElement>('.on-apply');
  const chosen=new Set('chosen' in opts?opts.chosen:[]);
  const selected=new Map<string,Row>(),pics=new Map<string,Blob>(),urls=new Map<string,string>();
  let groups=new Map<string,WorkGroup>();
  const families=new Map<string,{base:string;variants:string[]}>();
  function remember(g:WorkGroup){
    const base=g.base[0],previous=families.get(base);
    if(!g.variants.length&&!previous)return;
    const variants=[...new Set([...(previous?.variants??[]),...g.variants.map(p=>p[0])])];
    if(previous?.variants.length===variants.length)return;
    const family={base,variants};
    for(const tag of [base,...variants]){
      families.set(tag,family);
      metadata.delete(tag);
    }
  }
  const extras=new Map<string,Person[]>();
  const pickedRows=()=>[...selected].flatMap(([key,r])=>person(r)?[r,...(extras.get(key)??[])]:[]);
  function pick(g:WorkGroup,picks:Person[]){
    remember(g);
    if(editor){selected.clear();extras.clear();}
    selected.set(g.base[0],picks[0]);
    extras.set(g.base[0],picks.slice(1));
  }
  function pickResult(row:Row){
    const g=groups.get(row[0]);
    if(g)pick(g,editor||g.preview===g.base?[g.preview]:[g.base,g.preview]);
    else selected.set(row[0],row);
  }
  function unpick(key:string){selected.delete(key);extras.delete(key);update();}
  function closet(g:WorkGroup){
    remember(g);
    const key=g.base[0],r=selected.get(key);
    const shown=new Map<string,Blob>();
    const picks=r&&person(r)?[r,...(extras.get(key)??[])]:[];
    const known=new Set([key,...g.variants.map(p=>p[0])]);
    const variants=[...g.variants,...picks.filter(p=>!known.has(p[0]))];
    openWorkCloset({root,group:{...g,variants},single:!!editor,signal:request.signal,toast:s=>ui.toast(s),
      picked:picks,commit:rows=>{
        for(const [tag,blob] of shown)if(rows.some(p=>p[0]===tag))pics.set(tag,blob);
        pick(g,rows);update();
      },
      preview:photo.checked?async(tag,signal)=>{
        const blob=await portrait(tag,signal);
        if(blob)shown.set(tag,blob);
        return blob;
      }:undefined});
  }
  function badge(tile:HTMLElement){
    const key=tile.dataset.key!,count=groups.get(key)?.variants.length;
    const counter=tile.parentElement?.querySelector('.on-hanger span');
    if(count&&counter)counter.textContent=(selected.has(key)?1+(extras.get(key)?.length??0)+'/':'')+(count+1);
  }
  const metadata=new Map<string,{rows:WorkPost[];photos:boolean}>();
  const drafts=new Map<string,WorkDraft>();
  async function portrait(tag:string,signal:AbortSignal){
    signal.throwIfAborted();
    return pics.get(tag)??workPhotos.read(accessNow()?.site??'safe',tag,async()=>{
      const rows=await posts(tag,signal,true);
      return workPortrait(rows,signal);
    });
  }
  async function posts(tag:string,signal:AbortSignal,photos=photo.checked||copy.checked){
    const cached=metadata.get(tag);
    if(cached&&(!photos||cached.photos))return cached.rows;
    const data=await workPosts(tag,signal,families.get(tag),photos);
    signal.throwIfAborted();
    metadata.set(tag,{rows:data,photos});
    if(metadata.size>64)for(const key of metadata.keys()){
      if(!selected.has(key)){metadata.delete(key);break;}
    }
    return data;
  }
  let ready=false,busy=false,request=new AbortController(),results:Row[]=[];
  let observer:IntersectionObserver|undefined;
  const close=()=>{if(!busy){if(dialog)dialog.close();else ui.closeLayer('back');}};
  const dispose=()=>{
    suspended=false;
    request.abort();observer?.disconnect();
    for(const url of urls.values())URL.revokeObjectURL(url);
    popup.remove();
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
    busy=value;main.inert=value;
    if(dialog)find<HTMLButtonElement>('.x').disabled=value;
  }
  const all=popup.querySelector<HTMLButtonElement>('.on-all');
  const reset=popup.querySelector<HTMLButtonElement>('.on-reset');
  const available=()=>results.filter(row=>!chosen.has(row[0]));
  if(reset)reset.onclick=()=>{selected.clear();extras.clear();update();};
  if(all)all.onclick=()=>{
    // Include rows not mounted by the scrolling grid. Keep earlier wardrobe picks intact.
    const rows=available(),clear=rows.every(row=>selected.has(row[0]));
    for(const r of rows){
      if(clear){selected.delete(r[0]);extras.delete(r[0]);}
      else if(!selected.has(r[0]))pickResult(r);
    }
    update();
  };
  function update(){
    const n=selected.size;
    if(reset&&all){
      reset.disabled=!n;
      reset.textContent=n?'전체 지우기 '+n:'선택 0';
      const rows=available();
      all.disabled=!rows.length;
      all.textContent=rows.length&&rows.every(row=>selected.has(row[0]))?'전체 해제':'전체 선택';
    }else find('.on-selection b').textContent='선택 '+n;
    const rail=find('.on-pending');
    rail.innerHTML=[...selected].map(([k,r])=>{
      const count=extras.get(k)?.length;
      const detail=count?' +'+count:editor&&person(r)&&k!==r[0]?' · '+variantLabel(r):'';
      return '<button class="on-chip" data-key="'+esc(k)+'" aria-label="'+esc(k)+' 선택 취소">'+esc(label(r)+detail)+icon('x')+'</button>';
    }).join('')||(editor?'현재 코스튬에 적용할 한 명을 고르세요.':'여러 번 검색해도 선택이 남아요.');
    rail.scrollLeft=rail.scrollWidth;
    apply.disabled=n===0;
    apply.textContent=editor?'현재 코스튬에 적용':('scope' in opts?opts.label.replace(/ 캐릭터$/,'')+'에 '+n+'명 가져오기':n+'개 추가');
    for(const tile of body.querySelectorAll<HTMLElement>('.on-item')){
      const picked=selected.has(tile.dataset.key!);
      tile.setAttribute('aria-pressed',String(picked));
      if(panel)tile.classList.toggle('on',picked);
      badge(tile);
    }
    const visible=new Set(results.map(r=>groups.get(r[0])?.preview[0]??r[0]));
    const keep=new Set(pickedRows().map(p=>p[0]));
    for(const [tag,family] of families)if(!groups.has(family.base)&&!selected.has(family.base))families.delete(tag);
    for(const [key,url] of urls)if(!visible.has(key)){URL.revokeObjectURL(url);urls.delete(key);}
    for(const key of pics.keys())if(!urls.has(key)&&!keep.has(key))pics.delete(key);
  }
  find('.on-pending').onclick=e=>{
    const key=(e.target as Element).closest<HTMLElement>('[data-key]')?.dataset.key;
    if(key)unpick(key);
  };
  let changePhotos=()=>{};
  function render(){
    changePhotos=()=>{};
    observer?.disconnect();body.innerHTML='';body.scrollTop=0;
    const grid=document.createElement('div');grid.className=panel?'grid picks lore on-person-grid':'on-choices'+(people?' on-person-grid':'');
    if(people)grid.classList.add('on-portraits');
    body.append(grid);
    if(!results.length){grid.outerHTML='<div class="on-empty">검색 결과가 없어요. 다른 이름으로 찾아보세요.</div>';return;}
    let count=0;
    const more=document.createElement('button');more.className='btn';more.textContent='더 보기';
    const visible=new Set<HTMLElement>();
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
    const previews=previewQueue(signal,async(tile,task)=>{
      const tag=tile.dataset.preview!;
      let status='미리보기 없음';
      if(!urls.has(tag)){
        const group=groups.get(tile.dataset.key!);
        if(group)remember(group);
        const blob=await portrait(tag,task).catch(e=>{status=previewError(e);return null;});
        if(task.aborted)return;
        if(blob){pics.set(tag,blob);urls.set(tag,URL.createObjectURL(blob));}
      }
      const url=urls.get(tag),slot=tile.querySelector<HTMLElement>('.on-picture')!;
      if(url){
        const img=new Image();img.className='on-picture';img.alt='';img.src=url;slot.replaceWith(img);
        displayed.set(tag,tile);
        if(observer)trimPreviews();
      }else{slot.textContent=status;observer?.unobserve(tile);visible.delete(tile);}
    });
    if(typeof IntersectionObserver!=='undefined')observer=new IntersectionObserver(entries=>{
      if(signal.aborted)return;
      for(const entry of entries){
        const tile=entry.target as HTMLElement;
        if(tile===more){if(entry.isIntersecting)append();continue;}
        if(!photo?.checked)continue;
        if(entry.isIntersecting){
          visible.add(tile);
          if(!displayed.has(tile.dataset.preview!))previews.show(tile);
        }else{visible.delete(tile);previews.hide(tile);}
      }
    },{root:body,rootMargin:'100px'});
    changePhotos=()=>{
      if(!people||signal.aborted)return;
      displayed.clear();visible.clear();
      for(const tile of grid.querySelectorAll<HTMLElement>('.on-item')){
        observer?.unobserve(tile);previews.hide(tile);
        const slot=document.createElement('span');slot.className='on-picture';
        slot.textContent=photo.checked?'조회 중…':'';
        tile.querySelector('.on-picture')?.replaceWith(slot);
        if(photo.checked){if(observer)observer.observe(tile);else previews.show(tile);}
      }
      if(!photo.checked){
        for(const url of urls.values())URL.revokeObjectURL(url);
        urls.clear();update();
      }
    };
    function append(){
      observer?.unobserve(more);
      for(const r of results.slice(count,count+36)){
        const tag=r[0],tile=document.createElement('button');count++;
        tile.className=panel?'on-item loretile':'on-item';tile.dataset.key=tag;tile.disabled=chosen.has(tag);
        tile.setAttribute('aria-pressed',String(selected.has(tag)));
        const group=groups.get(tag),shown=group?.preview??r;
        tile.dataset.preview=shown[0];
        const missing=person(shown)?gap(shown):'';
        const preview=people?'<span class="on-picture">'+(photo.checked?'조회 중…':'')+'</span>':'';
        if(group){
          const work=titles.get(r[1])||r[1]||'기타';
          tile.title=shown[0]+' · '+work+(missing?' · '+missing+' 태그 없음':'');
          tile.setAttribute('aria-label',label(r)+' · '+tile.title);
          tile.innerHTML=preview+'<i class="on-tick">'+icon('check')+'</i>'+
            (missing?'<em class="on-absent">'+esc(missing)+' 없음</em>':'')+
            '<div class="on-caption"><b>'+esc(label(r))+'</b><small>'+esc(shown[0])+'</small></div>'+
            '<div class="on-work-name">'+esc(work)+'</div>';
        }else tile.innerHTML=preview+
          '<span class="on-title">'+esc(label(r))+'</span><small>'+esc(shown[0])+'</small>'+
          '<span class="on-bottom">'+(tile.disabled?'추가됨':person(r)?esc(r[1]||'기타'):r[2]+'명')+
          '<span class="on-check">'+icon('check')+'</span></span>'+
          (missing?'<span class="on-gap">'+missing+' 태그 없음</span>':'');
        tile.onclick=()=>{
          if(selected.has(tag))unpick(tag);
          else {pickResult(r);update();}
        };
        grid.append(group?withWorkTools(tile,group,()=>closet(group),s=>ui.toast(s)):tile);
        if(group)badge(tile);
        if(people&&photo.checked){
          if(observer)observer.observe(tile);else previews.show(tile);
        }
      }
      if(count<results.length){body.append(more);observer?.observe(more);}else more.remove();
    }
    more.onclick=append;append();
  }
  function stop(){
    request.abort();observer?.disconnect();request=new AbortController();
    return request.signal;
  }
  function showSeries(){
    const rail=find('.on-series');
    const more=find('.on-more'),clear=find('.on-clear-series');
    if(series.size<2)expanded=false;
    clear.hidden=!series.size;
    more.hidden=series.size<2;
    more.setAttribute('aria-expanded',String(expanded));
    more.innerHTML='<span class="on-toggle-label">'+(expanded?'접기':'펼치기')+icon('chev')+'</span>';
    clear.textContent='전체 삭제 '+series.size;
    rail.classList.toggle('expanded',expanded);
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
        const rail=find('.on-series');if(expanded)rail.scrollTop=rail.scrollHeight;else rail.scrollLeft=rail.scrollWidth;
      }
    }catch{ /* Keep the exact tags visible. search() reports DB errors. */ }
  }
  async function search(explicit=false){
    if(busy||!ready||main.hidden)return;
    const signal=stop(),query=keyword.value;
    body.innerHTML='';results=[];
    if(all){all.disabled=true;all.textContent='전체 선택';}
    try{
      if(people&&!series.size){
        update();
        progress('노트의 작품은 바뀌지 않아요. 이름만 검색하면 모든 작품에서 찾아요.');
        // Removing the last chip or prefilling the editor name must never start a global lookup.
        if(!explicit||!query.trim())return;
        if(!await confirmGlobal(root,ui,signal)||signal.aborted||!isOpen()||keyword.value!==query)return;
      }
      progress('검색 중…');
      let notice=editor?'원작 태그와 불러온 항목만 바꿔요. 이름과 나머지 칸은 유지해요.':'';
      const families=new Map<string,WorkGroup>();
      const found=people?{rows:await searchPeople(activeSeries?[activeSeries]:[...series],keyword.value,signal,progress,s=>{notice=s;},families),notice}:await searchWorks(keyword.value,signal);
      if(signal.aborted)return;
      groups=families;
      results=found.rows;progress(found.notice);render();update();
    }catch(e){if(!signal.aborted)progress((e as Error).message);}
  }
  find('.on-search').onclick=()=>void search(true);
  function setText(el:HTMLInputElement,v:string){
    el.value=v;(el.nextElementSibling as HTMLElement).hidden=!v;
  }
  for(const el of popup.querySelectorAll<HTMLInputElement>('.on-input input')){
    el.oninput=()=>{(el.nextElementSibling as HTMLElement).hidden=!el.value;};
    (el.nextElementSibling as HTMLElement).onclick=()=>{setText(el,'');el.focus();void search();};
    el.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();void search(true);}};
  }
  async function linkNotes(){
    if(!('scope' in opts))return;
    const version=++linkVersion;
    const session=chat.checked?opts.sessionId||'':'',character=bot.checked?opts.characterId||'':'';
    const tags=session||character?await originalWorks(session,character):[];
    if(version!==linkVersion||!isOpen())return;
    series.clear();
    for(const tag of [...tags,...manual])if(!excluded.has(tag))series.add(tag);
    activeSeries='';
    void refreshSeries();
    void search();
  }
  if('scope' in opts){
    if(editor)setText(keyword,editor.name);
    const options={photo,copy,fill,bot,chat};
    for(const el of Object.values(options))el.onchange=()=>{
      el.parentElement!.classList.toggle('on',el.checked);
      const picker={photo:photo.checked,copy:copy.checked,fill:fill.checked,bot:bot.checked,chat:chat.checked};
      void saveWorkAccess({picker}).catch(()=>ui.toast('가져오기 설정을 저장하지 못했어요.'));
      if(el===photo)changePhotos();
      if(el===bot||el===chat){excluded.clear();void linkNotes();}
    };
    find('.on-more').onclick=()=>{expanded=!expanded;showSeries();};
    find('.on-clear-series').onclick=()=>{
      for(const tag of series)excluded.add(tag);
      manual.clear();series.clear();activeSeries='';expanded=false;
      showSeries();void search();
    };
    find('.on-series').onclick=e=>{
      const button=(e.target as Element).closest('button');
      if(!button)return;
      const {filter,remove}=button.dataset;
      if(remove){
        series.delete(remove);manual.delete(remove);excluded.add(remove);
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
      for(const tag of tags){series.add(tag);manual.add(tag);excluded.delete(tag);}
      activeSeries='';void refreshSeries(true);
      void search();return true;
    }});
  }else setText(keyword,opts.text);
  apply.onclick=async()=>{
    if(!selected.size||busy)return;
    const signal=request.signal;lock(true);
    try{
      if('scope' in opts){
        const rows=pickedRows();
        const targets=editor?rows:await reviewTargets(opts.scope,rows);
        signal.throwIfAborted();
        if(!targets.length){ui.toast('이미 등록된 캐릭터와 코스튬이에요.');return;}
        const variants=new Set([...extras.values()].flat().map(p=>p[0]));
        const fresh=targets.filter(p=>!drafts.has(p[0]));
        const useTags=await askPostTags(root,fresh,!!editor,variants);
        if(useTags===null)return;
        const fetchTags=useTags?async(tag:string)=>(await posts(tag,signal)).filter(post=>!post.previewOnly).map(post=>post.tags):undefined;
        for(const p of fresh){
          signal.throwIfAborted();
          const db=storedLooks(p,workUnderwear());
          const {fields}=await importFields(p,{pictures:new Map(),fill:false,signal,progress,fetchTags});
          const sources=new Map(Object.keys(fields).filter(k=>fields[k]).map(k=>[k,db[k]===fields[k]?'DB':siteName()]));
          drafts.set(p[0],{person:p,fields,sources});
        }
        signal.throwIfAborted();
        const review=targets.map(p=>drafts.get(p[0])!);
        const photos=await reviewWorks({root,signal,rows:review,variants,editing:!!editor,skipped:rows.length-targets.length,
          copy:copy.checked,fill:fill.checked,portrait:photo.checked?portrait:undefined});
        if(!photos){progress('선택한 항목을 다시 확인할 수 있어요.');return;}
        signal.throwIfAborted();
        const pictures=new Map<string,Blob>();
        if(photos.size){
          // Bound queued work for bulk imports, with room for both network stages.
          const check=workPool(18);
          await Promise.all(targets.filter(p=>photos.has(p[0])).map(p=>check(async()=>{
            progress('선택한 사진 확인 중 · '+titleOf(p));
            const pic=await portrait(p[0],signal).catch(()=>null);
            if(pic)pictures.set(p[0],pic);
          })));
        }
        const saved=new Set<string>(),reviewed=new Map(review.map(d=>[d.person[0],d.fields]));
        const options={pictures,fill:false,signal,progress,reviewed,saved};
        signal.throwIfAborted();
        let text:string;
        if(editor){
          const result=await importFields(rows[0],options);
          await editor.apply(rows[0][0].replaceAll('_',' '),result.fields);
          text='현재 코스튬에 적용했어요'+(result.gap?' · '+result.gap+' 태그 없음':'')+
            (result.failed?' · AI 보완 실패':'')+(result.noImage?' · 사진 저장 실패':'');
          dialog?.close();
        }else{
          text=await importWorks(opts.scope,rows,options);
          for(const key of saved){
            for(const p of extras.get(key)??[])drafts.delete(p[0]);
            selected.delete(key);extras.delete(key);drafts.delete(key);
          }
          update();
        }
        await Promise.resolve(opts.changed()).catch(()=>ui.toast('저장했어요. 캐릭터 목록을 다시 열어 주세요.'));
        ui.redraw();
        const message=text+(pictures.size<photos.size?' · 일부 사진 없음':'');
        progress(message);ui.toast(message);
      }else if(await opts.save([...selected.keys()]))dialog?.close();
      else progress('노트를 저장하지 못했어요. 채팅과 작품 개수를 확인하세요.');
    }catch(e){progress((e as Error).message);}finally{lock(false);}
  };
  async function prepare(){
    config.innerHTML='<p role="status">작품 목록 준비 중 · 처음 한 번 약 6.6MB</p>';
    try{
      if(people){
        const {picker}=await loadWorkAccess();
        if(!isOpen())return;
        for(const [k,el] of Object.entries({photo,copy,fill,bot,chat})){
          el.checked=picker[k as keyof typeof picker];
          el.parentElement!.classList.toggle('on',el.checked);
        }
      }
      if(!await worksReady())await packTitles(s=>{if(isOpen())config.firstElementChild!.textContent=s;});
      if(!isOpen())return;
      ready=true;main.hidden=false;config.hidden=true;
      if(people)await linkNotes();
      else void search();
    }catch(e){
      if(!isOpen())return;
      config.innerHTML='<p role="status"></p><button class="btn on-retry">다시 시도</button><p>관리 › 원작 캐릭터 관리에서 DB를 확인해 주세요.</p>';
      find('.on-config [role=status]').textContent=(e as Error).message;
      find('.on-retry').onclick=()=>void prepare();
    }
  }
  if(panel){
    panel.querySelector('.body')!.replaceWith(popup);
  }else{
    root.querySelector('.u2body')!.append(popup);
    dialog!.showModal();
  }
  update();
  void prepare().catch(e=>{config.textContent=(e as Error).message;});
  // Keep the live picker under 관리, including already loaded pages and one-off filters.
  let top=0,chipLeft=0,pendingLeft=0,site='';
  function suspend(){
    suspended=true;
    top=body.scrollTop;
    chipLeft=find('.on-series').scrollLeft;
    pendingLeft=find('.on-pending').scrollLeft;
    site=siteName();
    popup.remove();
  }
  function resume(){
    if(!panel||!suspended)return;
    suspended=false;
    panel.querySelector('.body')!.replaceWith(popup);
    if(site!==siteName()){
      metadata.clear();pics.clear();drafts.clear();
      for(const url of urls.values())URL.revokeObjectURL(url);
      urls.clear();
      if(photo.checked&&results.length){stop();render();}
      else for(const link of body.querySelectorAll<HTMLAnchorElement>('.on-tag-link'))refreshTagLink(link);
    }
    body.scrollTop=top;
    find('.on-series').scrollLeft=chipLeft;
    find('.on-pending').scrollLeft=pendingLeft;
  }
  return {dispose,busy:()=>busy,mounted:()=>popup.isConnected,suspend,resume};
}
