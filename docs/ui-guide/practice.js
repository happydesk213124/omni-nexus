// The same shell markup, rendered with sample data and without the host's event handlers.
function omniPracticeViews(areas,sheets,defaults,views,chat) {
  const values = {}, opened = new Set();
  let sheet;
  const ui = views(values,{
    real:true,
    // The standalone gallery uses colour pairs in the two columns where live items carry URLs.
    items:lib=>lib.items.map(([name,sub,tag])=>[name,sub,tag]),
    foot:({key})=>key==='voice'?[['▶ 듣기'],['설명으로 만들기'],['넣기','pri']]:key==='clip'?[['넣기','pri']]:key==='term'?[['▶ 듣기'],['넣기','pri']]:undefined,
  },opened,()=>sheet,areas,sheets,true);
  const all = (root,sel) => [...root.querySelectorAll(sel)];
  const norm = t => (t||'').replace(/[\s·›＋+▶☆]/g,'');
  const rows = group => (group.sections||[]).flatMap(s=>[...s.rows||[],...s.adv||[]]).flatMap(r=>[r,...r.kids||[]]);
  const character = sheets.char.tabs;
  const appearance = rows(character[1]);
  const practiceCard=(title,items)=>ui.sectionHtml({t:title,rows:items});
  const nameRow = rows(character[0]).find(r=>r.n==='이름');
  const field = (list,n,v) => {
    const row = list.find(r=>r.n===n);
    if(row) values[row.id]=v;
  };
  function screen(state,step) {
    const {tab,at,done,typing}=state;
    const id=Object.keys(areas).find(k=>areas[k].name===tab);
    const edit=(key,tab=0,arg=step.title,from='')=>{
      sheet={key,tab,arg,from};
      return '<div class="sheet on og-editor">'+ui.sheetHtml(sheet)+'</div>';
    };
    const area=(key=id)=>ui.areaHtml(key);
    const work=()=>'<div class="wrap"><h2>원작 캐릭터 가져오기</h2>'+ui.libHtml({...areas.chars.lib,add:'',items:[['한린','기본'],['한린','우비']]})+
      '<div class="acts"><button class="btn">취소</button><button class="btn pri">현재 코스튬에 적용</button></div></div>';
    Object.assign(values,defaults,{power:true,theme:'sys',tint:'coral',tipDone:true,charOnly:'0',ttsOn:true,bgmOn:true});
    sheet=null;
    opened.clear();
    if(id) for(const s of areas[id].sections||[]) if(s.adv?.some(r=>r.n===step.target||r.o?.some(o=>o[1]===step.target))) opened.add(s.key);
    switch(tab) {
      case '홈':
        values.power=!!at||done;
        if(done&&at===2) return area('setup');
        if(done&&at===1) return edit('perms');
        return ui.homeHtml();
      case '빠른 설정':
        Object.assign(values,{qsTts:!at&&!done,qsImage:true});
        if(at===3&&done) return ui.homeHtml();
        break;
      case '그림':
        Object.assign(values,{whenDraw:at||done?'during':'after',whoDraw:at>=2||at===1&&done?'aux':'main',drawBasis:at===2&&(typing||done)?'keyword':'places'});
        break;
      case '소리':
        field(rows(areas.sound),'효과음',true);
        values.ttsOn=!!at||done;
        break;
      case '캐릭터': {
        if((!at&&!done)||at===18&&!typing&&!done||at===19) {
          if(at===19&&done) ui.MULTI['캐릭터']=new Set(areas.chars.lib.items.slice(0,2).map(r=>r[0]));
          else delete ui.MULTI['캐릭터'];
          return area();
        }
        if(at===4&&done||at===5&&!done) return work();
        if(at===16) opened.add(character[2].sections[1].key);
        if(at===18&&(typing||done)) return edit('charFolder');
        const name=state.name||'한린';
        values[nameRow.id]=at>1||at===1&&done?name:'';
        field(rows(character[0]),'다르게 부르는 이름',at>2?'린, Rin':'');
        const second=at>9||at===9&&(typing||done);
        field(appearance,'지금 옷',at===13?'2':second?'1':'0');
        field(appearance,'옷 이름',at===13?'산책복':second?'우비':'기본');
        field(appearance,'언제 입을까','');
        field(appearance,'머리 색',at<=6?'':second?'[base]':'black hair');
        field(appearance,'상의',at<=7?'':at===13?'':at===12?'yellow raincoat':second?'[base]':'white shirt');
        field(appearance,'고정',at>8||at===8&&done);
        const page=at===0?1:at<4?0:at===14?4:at===17?3:at>=15?2:1;
        return edit('char',page,values[nameRow.id]||'New Character');
      }
      case '스타일':
        values.styFamily='v5';
        if(at||typing||done) return edit('style',0,'빗속의 수채화');
        break;
      case '프롬프트':
        if(at===1||!at&&done) return edit('noteEdit2');
        if(at===3||at===2&&done) return edit('note',0,'이 채팅 노트');
        if(at===4&&(typing||done)) return edit('noteText',0,'만화 노트');
        break;
      case '목소리':
        if(at===1||at===2||!at&&done) {
          values.vocLocal='1';
          values.vocDesign=at===2||typing||done?'1':'0';
          values.vocDirect='0';
          if(at===2) values.vocCaption='차분하고 낮은 목소리로 또박또박 말해요.';
          values.vocKind=at===2||typing||done?'design':'direct';
          return edit('voice');
        }
        if(at===3) return edit('char',2,state.name||'한린');
        break;
      case '음악': case '효과음':
        if(at===4) return area('sound');
        if((at||typing||done)&&!(at===3&&done)){
          values.clipKind=id;
          values.clipNew='1';
          values.clipShows=at>1||at===1&&done?'file':'link';
          values.clipFrom=at>1||at===1&&done?'file':'url';
          values.clipWords=at===3?'똑똑, 톡톡':'';
          field(rows(sheets.clip),'이름',tab==='음악'?'비 오는 밤':'노크');
          return edit('clip');
        }
        break;
      case '효과음 낱말':
        if(at===2||at===1&&(typing||done)) return edit('term');
        break;
      case '갤러리':
        if(at>=3) return edit('menu:갤러리');
        if(at===2||at===1&&done) return '<div class="shot og-photo"><div class="over"><button class="btn">'+(done&&at===2?'★':'☆')+' 즐겨찾기</button><button class="btn">저장</button><button class="btn">샷 태그</button></div></div>';
        if(at===1) ui.SEL['갤러리']=areas.gallery.lib.items[0][0];
        else delete ui.SEL['갤러리'];
        return area();
      case 'API 연결':
        if(at===2||at===1&&done) return edit('llm',0,'그림 태그 쓰기');
        if(at===4) return edit('comfy');
        break;
      case '배경':
        if(at===1&&done||at===2) return practiceCard('새 배경',[{n:'장소 태그',k:'text',id:'bgDemo',ph:'cafe, indoors, window, daytime',act:['그리기','배경 그리기']}]);
        break;
      case '채팅 화면': return chat();
    }
    return area();
  }
  function locate(stage,step,state) {
    const {target}=step, key=norm(target);
    const match=el=>[el.textContent,el.getAttribute('aria-label')].some(t=>norm(t)===key);
    if(state.tab==='갤러리'&&state.at===0) return stage.querySelector(state.typing||state.done?'input':'.seg button');
    if(state.tab==='뷰어·감정'&&state.at===4) return stage.querySelector('[data-go="bgs"]');
    const field=all(stage,'textarea,input').find(match);
    if(field) return field;
    const button=all(stage,'button,[role="button"]').find(match);
    const box=all(stage,'.tbox,.row').find(el=>match(el.querySelector('.tbname,.name>span,.tbctlname')||el));
    const row=box?.querySelector('input,textarea,select,button.sw')||box;
    if(step.field&&row) return row;
    if(button) return button;
    const label=all(stage,'.item b, .name>span, .tbname, .tbctlname, .name, option').find(match);
    return row||label?.closest('button,select,.row,.tbox')||label;
  }
  return function render(stage,state,step) {
    const {done,typing,written,tab,at}=state;
    const text=written||step.field;
    if(tab==='캐릭터'&&at===1&&done) state.name=text;
    stage.classList.toggle('og-finished',done);
    const template=stage.ownerDocument.createElement('template');
    template.innerHTML=screen(state,step);
    const body=template.content;
    let goal=locate(body,step,state);
    if(typing||done&&step.field) {
      const name=tab==='캐릭터'&&at===9 ? '코스튬 이름'
        : tab==='목소리'&&at===1 ? '어떤 목소리'
        : tab==='효과음 낱말' ? '낱말' : tab==='프롬프트' ? '글' : tab==='배경' ? '장소 태그' : '이름';
      if(!goal?.matches('input,textarea')) goal=locate(body,{target:name,field:true},state);
      if(tab==='그림') goal=body.querySelector('[data-in="drawKeyword"]');

      if(!goal?.matches('textarea,input')) goal=null;
    }
    // No action, ID, URL or live binding from a template can reach the surrounding settings UI.
    for(const el of all(body,'*')){
      for(const key of el.getAttributeNames()) if(/^(data-|on|id$|for$|href$|src|name$|form|autofocus|aria-controls)/.test(key)) el.removeAttribute(key);
      if(el.matches('button,input,select,textarea,a,[tabindex]')) el.tabIndex=-1;
    }
    stage.replaceChildren(body);
    if(!goal) return;
    if (goal.matches('input[type=range]')) {
      const output=goal.parentElement.querySelector('output');
      const refresh=()=>{ if(output) output.textContent=goal.value+(output.textContent.endsWith('%')?'%':''); };
      goal.addEventListener('input',refresh);
      if(typing||done) {goal.value=text;refresh();}
    }
    if(done){
      goal.classList.add('og-hit');
      if(step.field&&goal.matches('textarea,input')) goal.value=text;
      else if(goal.matches('select')) {
        const choice=all(goal,'option').find(o=>norm(o.textContent)===norm(step.target));
        if(choice) goal.value=choice.value;
      } else if(goal.hasAttribute('aria-checked')) goal.setAttribute('aria-checked',goal.getAttribute('aria-checked')!=='true');
      else if(goal.hasAttribute('aria-pressed')) {
        all(goal.parentElement,'[aria-pressed]').forEach(el=>el.setAttribute('aria-pressed',String(el===goal)));
      }
    } else if(typing) {
      goal.classList.add('og-field');
      goal.tabIndex=0;
      goal.value=step.field;
      goal.setAttribute('aria-label',step.title);
      goal.autocomplete='off';
      if(goal.type!=='range') goal.select?.();
    } else {
      goal.classList.add('og-goal');
      goal.tabIndex=0;
      goal.disabled=false;
      goal.dataset.ogTask='pick';
      goal.setAttribute('aria-label',step.target);
      if(!goal.matches('button')) goal.setAttribute('role','button');
    }
    const bounds=stage.getBoundingClientRect(), box=goal.getBoundingClientRect();
    if(box.bottom>bounds.bottom-12||box.top<bounds.top+12) stage.scrollTop+=box.top-bounds.top+(box.height-bounds.height)/2;
  };
}

function omniSettingSample(row, placeholder, esc) {
  const {n,k,label,enabled,tab}=row;
  const example=String(placeholder || '').slice(0,80);
  const tag=t=>'<span>'+esc(t)+'</span>';
  const sample = (a,b)=>'<div class="og-tags">'+tag(a)+' → '+tag(b)+'</div>';
  if (k==='key'||/주소|로그인|계정|키$|ID$/.test(n)) return sample('•••• ••••',n+' 등록');
  if (k==='io') return sample(row.index?'파일':n,row.index?n:'파일');
  if (k==='img') return '<div class="og-profile">'+omniMediaActor('happy')+tag(n)+'</div>';
  if (k==='nav') return sample(tab,n);
  if (k==='sw') return sample(n,enabled?'적용':'사용 안 함');
  if (label) return sample(n,label);
  if (example) return sample(n,example);
  return sample(tab,n);
}

function omniEditorSample(row,esc) {
  const {n,id,k,label,enabled}=row;
  const pair=(first,second)=>'<div class="og-tags"><span>'+esc(first)+'</span> → <span>'+esc(second)+'</span></div>';
  if (k==='io') return pair(row.index?'백업 파일':n,row.index?n:'백업 파일');
  if (/^work(PhotoCacheMB|Global|Auto)$/.test(id)) {
    if(id==='workPhotoCacheMB')return pair('최근 본 사진',label+'까지 보관');
    if(id==='workGlobal')return pair('작품 없이 이름만 검색',label);
    return pair('새 인물 · 한린', enabled?'노트에 지정한 작품에서 찾기':'입력된 정보 유지');
  }
  if (id==='astOnly'||id==='astMany'||id==='astAdv') return pair('봇 에셋',id==='astOnly'?enabled?'생성 정보가 있는 그림만':'모든 그림':id==='astMany'?enabled?'한린 · 새 옷':'캐릭터 만들기':enabled?'직접 명령 입력':'기본 명령');
  if (/^shot:|^char:|^cfd/.test(id)) {
    const sample={'성':'한','성을 뺀 이름':'린','이름':'한린','성 · 한영 표기':'한, Han','이름 · 한영 표기':'린, Rin','머리 색':'black hair','눈':'brown eyes','머리 모양':'short hair','윗옷':'white shirt','아래옷':'blue skirt','하는 일':'waving','외형':'short hair','장면 태그':'beach, sunset','스타일 태그 직접':'watercolor','시드':'4281','소품 · 무기':'umbrella'};
    if (Object.hasOwn(sample,n)) return '<div class="og-profile">'+omniMediaActor('happy')+'<div><b>한린</b><p>'+esc(n)+' · '+esc(sample[n])+'</p></div></div>';
  }
  if (k==='nav' && /^(tagger|comic|format|prefill|jailbreak|전처리|preset_|lore|command_|char_|appearance_)/.test(n)) {
    const job=n.startsWith('comic')?'컷 구성':n.startsWith('format')?'출력 형식':n.startsWith('lore')?'로어북 정보':n.startsWith('command_')?'수정 요청':'그림 태그 지침';
    return pair(job,n+' 편집');
  }
  return '';
}
