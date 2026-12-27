import { titleOf, type Person } from '../domain/character/works';
import { variantLabel, type WorkGroup } from '../domain/character/work-costumes';
import { accessNow } from '../storage/work-local';

const sites={
  safe:['Safebooru','https://safebooru.donmai.us/posts'],
  dan:['Danbooru','https://danbooru.donmai.us/posts'],
  gel:['Gelbooru','https://gelbooru.com/index.php?page=post&s=list'],
} as const;
const site=()=>sites[accessNow()?.site??'safe'];
export const siteName=()=>site()[0];

export function refreshTagLink(link:HTMLAnchorElement){
  const [name,page]=site(),tag=link.dataset.tag!;
  const url=new URL(page);
  url.searchParams.set('tags',tag);
  link.href=url.href;
  link.title=name+'에서 검색 · '+tag;
  link.setAttribute('aria-label',link.title+' (새 탭)');
}

function tagLink(tag:string,toast:(s:string)=>void){
  // A native link leaves middle-click, the browser menu and long-press available inside Risu.
  const link=document.createElement('a');
  link.className='on-tag-link';link.dataset.tag=tag;
  link.target='_blank';link.rel='noopener noreferrer';
  link.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6m0-6L10 14m0-9H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/></svg>';
  refreshTagLink(link);
  link.onclick=e=>{
    e.stopPropagation();
    if(e.button===0&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey)
      toast(matchMedia('(pointer:coarse)').matches?'새 탭이 안 열리면 링크를 길게 누르세요.':'새 탭이 안 열리면 휠 클릭하거나 우클릭 → 새 탭에서 열기를 선택하세요.');
  };
  return link;
}

const copyIcon='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M5 16H4a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2h10a1 1 0 0 1 1 1v1"/></svg>';
const hanger='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 7a3 3 0 1 1 3 3v1L2 18v1h20v-1l-10-7"/></svg>';

export function previewError(error:unknown){
  const message=error instanceof Error?error.message:'';
  const status=message.match(/API 요청 실패 \((\d+)\)/)?.[1];
  return status?'API 오류 '+status:message==='사진 로딩 실패'?message:'조회 실패';
}

function copyButton(tag:string,toast:(s:string)=>void){
  const btn=document.createElement('button');
  btn.type='button';btn.className='on-tag-copy';
  btn.title='태그 복사 · '+tag;btn.setAttribute('aria-label',btn.title);btn.innerHTML=copyIcon;
  btn.onclick=async()=>{
    try{await navigator.clipboard.writeText(tag);toast('태그를 복사했어요.');}
    catch{toast('복사하지 못했어요.');}
  };
  return btn;
}

export function withWorkTools(tile:HTMLButtonElement,g:WorkGroup,open:()=>void,toast:(s:string)=>void){
  // Keep actions outside the selection button, including for keyboard and touch input.
  const wrap=document.createElement('div');wrap.className='on-person-tile';wrap.append(tile);
  if(g.variants.length){
    const btn=document.createElement('button');
    btn.type='button';btn.className='on-hanger';btn.title=titleOf(g.base)+' 옷장';
    btn.setAttribute('aria-label',btn.title);btn.setAttribute('aria-haspopup','dialog');
    btn.innerHTML=hanger+'<span>'+(g.variants.length+1)+'</span>';btn.onclick=open;
    wrap.append(btn);
  }
  wrap.append(tagLink(g.preview[0],toast),copyButton(g.preview[0],toast));
  return wrap;
}

type ClosetOptions={
  root:ShadowRoot; group:WorkGroup; picked:Person[]; single:boolean; signal:AbortSignal;
  toast:(s:string)=>void; commit:(p:Person[])=>void;
  preview?:(tag:string,signal:AbortSignal)=>Promise<Blob|null>;
};
export function openWorkCloset(opts:ClosetOptions){
  const {root,group:g,single,signal}=opts;
  const dlg=document.createElement('dialog');
  dlg.className='sheet on on-popup on-closet'+(opts.preview?'':' on-compact');
  const title=titleOf(g.base)+' · 옷장';
  dlg.setAttribute('aria-label',title);
  dlg.innerHTML='<header><b></b><button class="x" aria-label="닫기">×</button></header>'+
    '<div class="on-selection"><b></b><small></small><button class="btn sm"></button></div>'+
    '<div class="body"><div class="grid picks tiles closet"></div></div>'+
    '<footer><button class="btn">취소</button><button class="btn pri">선택 완료</button></footer>';
  const find=(s:string)=>dlg.querySelector<HTMLElement>(s)!;
  find('header b').textContent=title;
  const rows=[g.base,...g.variants],grid=find('.grid'),all=find('.on-selection button');
  const selected=new Set((opts.picked.length?opts.picked:[g.preview]).map(p=>p[0]));
  if(!single)selected.add(g.base[0]);
  find('small').textContent=single?'현재 코스튬에 적용할 하나를 고르세요.':'기본 포함 · 기존 인물은 새 옷만 추가';
  all.hidden=single;
  const entries=new Map<HTMLElement,string>(),queue=new Set<HTMLElement>();
  const controller=new AbortController(),urls:string[]=[];
  const stop=()=>dlg.close();
  let loading=false;
  async function load(){
    if(loading||!opts.preview)return;
    loading=true;
    try{
      for(const el of queue){
        queue.delete(el);
        if(controller.signal.aborted)return;
        let status='미리보기 없음';
        const blob=await opts.preview(entries.get(el)!,controller.signal).catch(e=>{status=previewError(e);return null;});
        if(controller.signal.aborted)return;
        if(blob){
          const url=URL.createObjectURL(blob);urls.push(url);
          el.textContent='';el.classList.remove('word');el.style.backgroundImage='url("'+url+'")';
        }else el.textContent=status;
        observer?.unobserve(el);
        await new Promise(resolve=>setTimeout(resolve,500));
      }
    }finally{loading=false;}
  }
  const observer=opts.preview&&typeof IntersectionObserver!=='undefined'?new IntersectionObserver(changes=>{
    for(const {target,isIntersecting} of changes){
      if(isIntersecting)queue.add(target as HTMLElement);else queue.delete(target as HTMLElement);
    }
    void load();
  },{root:find('.body'),rootMargin:'60px'}):undefined;
  function update(){
    find('.on-selection b').textContent=selected.size+' / '+rows.length;
    all.textContent=selected.size===rows.length?'기본만':'전체 선택';
    for(const [el,tag] of entries){
      const btn=el.parentElement!,on=selected.has(tag);
      btn.classList.toggle('on',on);btn.setAttribute('aria-pressed',String(on));
      btn.querySelector('i')!.textContent=on?'✓':'';
    }
  }
  all.onclick=()=>{
    if(selected.size===rows.length){selected.clear();selected.add(g.base[0]);}
    else rows.forEach(p=>selected.add(p[0]));
    update();
  };
  for(const [i,p] of rows.entries()){
    const tag=p[0],name=i?variantLabel(p):'기본';
    const entry=document.createElement('div');entry.className='closet-entry';
    entry.innerHTML='<button class="item" type="button"><span class="pic word"></span><i class="badge"></i><b></b></button><div class="closet-tools"></div>';
    const btn=entry.querySelector('button')!,el=btn.querySelector<HTMLElement>('.pic')!;
    btn.title=tag;btn.setAttribute('aria-label',name);el.textContent=opts.preview?'조회 중…':'';
    btn.querySelector('b')!.textContent=name;
    if(!single&&!i)btn.setAttribute('aria-disabled','true');
    btn.onclick=()=>{
      if(single){selected.clear();selected.add(tag);}
      else if(i&&!selected.delete(tag))selected.add(tag);
      update();
    };
    entry.lastElementChild!.append(tagLink(tag,opts.toast),copyButton(tag,opts.toast));grid.append(entry);
    entries.set(el,tag);
    if(observer)observer.observe(el);else if(opts.preview)queue.add(el);
  }
  find('header button').onclick=find('footer button').onclick=stop;
  find('.pri').onclick=()=>{opts.commit(rows.filter(p=>selected.has(p[0])));stop();};
  for(const type of ['click','keydown','cancel'])dlg.addEventListener(type,e=>e.stopPropagation());
  dlg.onclose=()=>{
    signal.removeEventListener('abort',stop);controller.abort();observer?.disconnect();
    for(const url of urls)URL.revokeObjectURL(url);
    dlg.remove();
  };
  signal.addEventListener('abort',stop,{once:true});
  root.querySelector('.u2body')!.append(dlg);update();dlg.showModal();
  if(!observer)void load();
}
