// A small practice screen, built from lesson fixtures only. The real forms auto-save.
function omniPractice(state, step, esc, button) {
  const {done,typing,tab,at,written} = state;
  const {scene,choices,target,field} = step;
  const isChar=tab==='캐릭터';
  const actor = omniMediaActor(done?'happy':'');
  const choice = (item,i,inside='') => {
    const goal=item===target;
    return '<button type="button" data-og-task="pick" value="'+i+'"'+(typing||done?' disabled':'')+
      (goal?' class="'+(done?'og-hit':'og-goal')+'"':'')+'>'+inside+esc(item)+'</button>';
  };
  let keys='<div class="og-actions">'+choices.map((item,i)=>choice(item,i)).join('')+'</div>';
  const visual = (n,index=0,id='',enabled=true) => omniVisual({n,index,id,key:'',tab,enabled,label:choices[index]||target,k:'seg'},String(index),esc);
  const tag = text=>'<span>'+esc(text)+'</span>';
  let preview='';
  if (isChar && at===0 && !done) {
    return '<div class="og-actions og-toolbar"><span>이름 · 별칭 · 외형</span>'+choice(choices[1],1)+choice(choices[2],2)+'</div>'+
      '<div class="og-scope"><b>이 채팅</b>전역 캐릭터<span>다른 채팅</span></div><div class="og-cards">'+choice(target,0,'<strong>＋</strong>')+
      '<div>'+actor+'하늘</div><div>'+actor+'유나</div></div>';
  }
  if (tab==='그림') {
    const i=choices.indexOf(target);
    preview = [()=>visual('생성 시점',done?0:1,'whenDraw'),()=>visual('태그 작성',done?1:0,'whoDraw'),
      ()=>visual('생성 기준',done?1:0,'drawBasis'),()=>visual('태그 완성 시 자동으로 그리기',0,'drawNow',!done),
      ()=>visual('그림 비율',done?i:2),()=>visual('캐릭터를 닮게',done?1:0,'charRef',done),
      ()=>visual('저장 형식',done?1:0)][at]?.() || '';
  }
  if (isChar && at>=6 && at<=13) {
    const rain=at>11 || (at===11&&done);
    const outfit=at>=9 ? '1 · 우비' : '기본';
    const lock=at>8 || (at===8&&done);
    preview='<div class="og-profile og-dress'+(rain?' og-rain':'')+'">'+actor+
      '<div><b>한린 · '+(at===13?'산책복':outfit)+'</b><p>머리 색　'+(at===6&&!done?'—':at>=9?'[base]':'black hair')+
      '</p><p>상의　'+(at<7||at===7&&!done?'—':at===13&&done?'[1]':rain?'yellow raincoat':at>=9?'[base]':'white shirt')+
      (lock?' · 고정':'')+'</p></div></div>';
  }
  if (isChar && at===19) preview='<div class="og-cards">'+['한린','진우','동료'].map((name,i)=>'<div>'+(i===2?'▰':actor)+(i!==2&&done?'✓ ':'')+name+'</div>').join('')+'</div>';
  if (tab==='스타일') preview=visual(at===2?'뺄 태그':'넣을 태그',done?1:0,'',done);
  if (tab==='프롬프트') preview=at===4?visual('만화 노트',0,'noteComic'):at>=2?'<div class="og-tags">'+tag('이 채팅 노트')+' → '+tag(done?'cafe, window, rain':'기본 장소')+'</div>':visual('메인 태거 노트 1',0,'noteMain');
  if (tab==='갤러리' && at===2) preview='<div class="og-gallery"><div class="ogm-sunset">'+actor+'</div><div class="ogm-sunset">'+actor+'</div></div><div class="og-tags">'+tag(done?'★ 즐겨찾기':'☆ 전체 그림')+'</div>';
  if (!preview && scene==='audio') {
    preview='<div class="og-track">'+actor+'<div><b>'+esc(isChar?'한린':tab)+'</b><div class="og-bars">'+
      Array.from({length:32},(_,i)=>'<i style="height:'+(6+(i*17%24))+'px;animation-delay:-'+i*80+'ms"></i>').join('')+'</div></div></div>';
  }
  if (!preview && scene==='gallery') preview='<div class="og-gallery">'+[0,1,2].map((_,i)=>'<div class="ogm-sunset">'+(i===1?actor:'')+'</div>').join('')+'</div>';
  if (!preview && (isChar || scene==='cards')) {
    const name = isChar?'한린':tab;
    const label = isChar ? (at===0?'New Character':name) : name;
    preview='<div class="og-profile">'+actor+'<div><b>'+esc(label)+'</b><p>'+esc(isChar?(at<3?'이름 · 외형 · 목소리 · 감정 · 참고':at<6?'이 채팅 · 전역 캐릭터':at<13?'옷장 · 기본 · 우비 · 산책복':step.title):step.title)+'</p></div></div>';
  }
  if (!preview && scene==='chat') preview='<div class="og-chat">'+actor+'<div><b>한린</b><p>바닷가에 도착했어요.</p><span>▶　대사　 그림　 인물</span></div></div>';
  if (!preview && scene==='prompt') preview='<div class="og-tags">'+tag('노을이 지는 바다')+' → '+tag('beach, sunset')+'</div>';
  if (!preview && scene==='storage') preview='<div class="og-tags">'+tag(tab)+' → '+tag(done?target:'저장할 곳')+'</div>';
  if (!preview) preview='<div class="og-sample"><b>'+esc(tab)+'</b><span>›</span>'+esc(step.title)+'</div>';
  if (done && isChar && !at) keys='<div class="og-scope"><span>이름</span><b>외형</b><span>목소리</span><span>감정</span><span>참고</span></div>';
  if (typing) keys+='<div class="og-edit"><input class="og-field" aria-label="'+esc(target)+'" maxlength="90" placeholder="'+esc(field)+'" value="'+(state.playing?esc(field):'')+'">'+button('submit','확인')+'</div>';
  if (done && field) keys+='<div class="og-tags">'+tag(target)+' → '+tag(written||field)+'</div>';
  return keys+'<div class="og-result'+(done?' og-finished':'')+'">'+preview+'</div>';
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
