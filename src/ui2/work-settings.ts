import {accessNow,loadWorkAccess,saveWorkAccess} from '../storage/work-local';
import {installNames,hasNames,removeNames} from '../storage/work-names';
import {installWorks,worksReady,removeWorks} from '../storage/works';
import {useAutoWorks,setAutoWorks,useAutoPosts,setAutoPosts} from '../services/work-cast';
import {addStore} from './store';
import type {Ui} from './sheets';

let auto:boolean|undefined,posts:boolean|undefined;
let legacy=false,names=false,busy=false;
async function installed(){
  legacy=await worksReady();
  names=legacy&&await hasNames();
}
export function workFiles(){
  return '<section class="on-config"><h2>작품 DB</h2><div class="card" style="padding:12px 14px">'+
    '<p>'+(legacy?'직접 불러온 작품 DB를 사용해요.':'작품 24,824개 · 처음에 목록과 임베딩 약 6.6MB를 받아요. 캐릭터 정보는 필요할 때만 이 기기에 저장해요.')+'</p>'+
    '<p>Voyage를 연결하면 정확히 일치하지 않는 이름을 보내 비슷한 결과도 찾아요. 요금이 발생할 수 있어요.</p>'+
    '<button class="btn" data-work-file="remove">'+(legacy?'작품·이름 DB와 캐시 삭제':'이 기기의 작품 캐시 삭제')+'</button>'+
    '<details><summary>오프라인 파일 불러오기</summary><p>기존 OmniWorks-v1.omnidb와 이름 DB를 사용할 수 있어요.</p>'+
    '<button class="btn" data-work-file="works">DB 불러오기</button> '+
    (legacy?'<button class="btn" data-work-file="names">'+(names?'이름 DB 삭제':'이름 DB 불러오기')+'</button>':'')+
    '<p>StoryAura · Danbooru Dataset CSV (MIT)</p></details></div></section>';
}
export function mountWorkSettings(root:ShadowRoot,ui:Ui){
  addStore('work',{
    get:()=>({...accessNow(),auto,posts}),
    set:async patch=>{
      if('auto' in patch){await setAutoWorks(!!patch.auto);auto=!!patch.auto;}
      else if('posts' in patch){await setAutoPosts(!!patch.posts);posts=!!patch.posts;}
      else await saveWorkAccess(patch);
    },
  });
  void Promise.allSettled([loadWorkAccess(),installed(),
    useAutoWorks().then(v=>{auto??=v;}),useAutoPosts().then(v=>{posts??=v;})
  ]).then(()=>ui.redraw());
  async function execute(job:()=>Promise<void>){
    if(busy)return;
    busy=true;
    try{await job();await installed();ui.redraw();ui.toast('작품 DB를 업데이트했어요.');}
    catch(e){ui.toast((e as Error).message);}
    finally{busy=false;}
  }
  root.addEventListener('click',e=>{
    const btn=e.target instanceof Element?e.target.closest<HTMLButtonElement>('[data-work-file]'):null;
    if(!btn)return;
    e.stopPropagation();
    if(busy){ui.toast('작품 DB를 변경하고 있어요.');return;}
    const action=btn.dataset.workFile;
    if(action==='remove'||(action==='names'&&names)){
      if(!btn.dataset.confirm){btn.dataset.confirm='1';btn.textContent='한 번 더 누르면 삭제';return;}
      void execute(action==='remove'?removeWorks:removeNames);
      return;
    }
    const input=document.createElement('input');
    input.type='file';input.accept=action==='names'?'.bin,application/octet-stream':'.omnidb,application/octet-stream';
    input.onchange=()=>{
      const f=input.files?.[0];if(!f)return;
      const install=action==='names'?installNames:installWorks;
      void execute(()=>install(f,n=>ui.toast('DB 저장 중 · '+n+'%')));
    };
    input.click();
  },true);
}
