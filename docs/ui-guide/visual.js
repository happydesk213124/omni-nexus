/* All artwork and prompts below are fixtures. Keep the simulation independent of V and the host. */
function omniVisual(row, value, esc) {
  const {n='', id='', key='', info, enabled:on, index:i=0, label=''} = row;
  const num = Number.parseFloat(value) || 0;
  const note = t => '<div class="ogv-caption">'+esc(t)+'</div>';
  const pill = (t, state='') => '<span class="ogv-pill '+(state ? 'ogv-'+state : '')+'">'+esc(t)+'</span>';
  const tags = (...args) => '<div class="ogv-tags">'+args.join('')+'</div>';
  const mark = t => pill(t,'yes');
  const maybe = (t, show=on) => pill(t,show?'yes':'no');
  const scene = (content, text='') => '<div class="ogv-box">'+content+(text ? note(text) : '')+'</div>';
  const pair = (a,b,from,to) => '<div class="ogv-pair"><div>'+a+note(from)+'</div><span aria-hidden="true">→</span><div>'+b+note(to)+'</div></div>';
  const sky = `<svg aria-hidden="true" class="ogv-sky" viewBox="0 0 320 140" preserveAspectRatio="xMidYMid slice">
    <circle cx="231" cy="60" r="25" fill="#fff4c4"/><circle cx="231" cy="60" r="32" fill="none" stroke="#fff4c459"/>
    <path fill="#ffe6cda3" d="M40 41q14-6 26-4q16-9 32 0l37 5zM196 51l47-5q15-8 28-1l25 5z"/>
    <path d="M0 67L28 54 54 65 97 56 158 77 202 66 241 72 306 54 320 58V105H0Z" fill="#946687"/>
    <path d="M0 82q67-42 144 9q90-17 113-8l63-13V105H0Z" fill="#544b77"/>
    <path d="M0 95H320V140H0Z" fill="#756997"/><path d="M195 97h74m-61 4h44m-47 4h29m-13 4h29m-25 4h10" stroke="#ffc59e" stroke-width="2"/>
    <path d="M0 102H320M0 105H320M0 121H320M15 105v35m62-35v35m63-35v35m60-35v35m63-35v35" stroke="#353352" stroke-width="2"/>
    <path d="M20 0q103 55 181 0q65 31 119 14" fill="none" stroke="#392d53"/>
    <path d="M43 13h.1m33 10h.1m34 5h.1m31-4h.1m33-11h.1m56 0h.1m38 7h.1m38-1h.1" stroke="#fff0af" stroke-width="5" stroke-linecap="round"/>
  </svg>`;
  function person(boy=false, coat=false, detail=true, bun=false) {
    const hair=boy?'#313450':'#863d52', cloth=coat?'#ffc962':boy?'#69bac4':'#ff886d';
    return `<svg class="ogv-person" aria-hidden="true" viewBox="0 0 96 130" stroke="#362942" stroke-linejoin="round" stroke-width="2">
      ${boy?'':bun?'<circle cx="17" cy="17" r="15" fill="#863d52"/><circle cx="78" cy="17" r="15" fill="#863d52"/>':'<path fill="#632f49" d="M16 45Q11 85 3 90Q49 105 92 87Q78 68 80 37Z"/>'}
      <path fill="#32334e" d="M28 93H67L72 124H55L48 106L42 124H24Z"/>
      <path fill="#ffdab8" d="M18 82Q8 99 19 102Q25 103 26 92L70 89Q74 107 82 98Q84 93 79 84Z"/>
      <path fill="${cloth}" d="M36 61Q18 63 11 90L25 95L30 77L25 101Q48 105 72 101L66 78L71 95L85 91Q77 61 59 61Z"/>
      <path fill="#fff2da" d="M31 63L47 80L66 63M48 80V101"/><path fill="none" stroke="#ffffff88" stroke-width="3" d="M16 82L26 86M69 86L80 82"/>
      <path fill="#ffdab8" d="M17 37C9 33 7 51 22 51C28 72 70 72 75 51C90 49 85 33 79 37Q78 7 46 7Q16 7 17 37Z"/>
      <path fill="${hair}" d="${boy?'M17 48L8 27L16 28Q11 2 47 7L61 2L58 8Q88 5 79 46L69 28L59 36L58 24L34 34L33 27Z':'M16 49Q0 4 46 4Q91 3 80 50L69 31L55 29L51 19L48 29L26 32L23 54Z'}"/>
      <path d="M26 18Q34 13 42 13" fill="none" stroke="#ffffff48" stroke-width="4" stroke-linecap="round"/>
      <g class="ogv-eyes">
        <path d="M35 40v6M61 40v6" stroke-width="5" stroke-linecap="round"/>
        <path stroke="#fff" d="M34 40h1m25 0h1"/>
      </g>
      <path stroke="#f59e91" d="M26 50h8m27 0h8" stroke-width="4"/>
      <path d="M43 52q5 5 10 0" fill="none" stroke-linecap="round"/>
      ${detail&&!boy?'<path fill="#ffdf71" stroke-width="1.3" d="M72 12l2 6 7 1-6 4 2 7-6-5-6 4 3-7-5-4h7z"/>':''}
      <path fill="#fff2db" d="M24 119H43V128H16Q16 122 24 119ZM54 119H72Q80 122 80 128H54Z"/>
    </svg>`;
  }
  const actor=(boy, left, height, coat, detail, drag=false, bun=false)=>`<div ${drag?'data-og-drag="'+(boy?'진우':'린')+'"':''} class="ogv-actor" style="left:${left}%;top:${drag?53:13+height/2}%;height:${height}%">${person(boy,coat,detail,bun)}</div>`;
  const pic=(body='',style='')=>'<div class="ogv-pic '+style+'">'+sky+body+'</div>';
  const solo=(boy=false,coat=false,detail=true,style='')=>pic(actor(boy,50,118,coat,detail),style);
  const duo=(a=97,b=97)=>pic(actor(false,32,a)+actor(true,68,b));
  const speech = (large=false,strong=false)=>'<div class="ogv-talk'+(large?' ogv-big':'')+(strong?' ogv-heavy':'')+'">저기 봐!</div>';
  const page=()=>'<div class="ogv-page">'+pic(actor(false,40,151)+speech())+pic()+solo(true)+'</div>';
  const pov=()=>pic(actor(false,50,118)+'<svg aria-hidden="true" viewBox="0 0 260 140" class="ogv-sky"><path d="M12 143L56 108Q52 83 57 83Q60 83 65 95L81 72Q90 67 84 80L76 94Q94 87 87 103L69 121L48 143" fill="#ffdab8" stroke="#362942" stroke-width="2"/><path d="M2 143L51 109L70 124L48 143" fill="#69bac4" stroke="#362942" stroke-width="2"/></svg>');
  const pics=[solo,pic,()=>solo(true),()=>solo(false,true)];
  if (n==='에셋 태깅') {
    return scene(solo()+tags(pill('린 · 외형 없음'),pill('→'),on?mark('red hair, long hair'):pill('비워 둠')),
      on?'에셋에 저장된 NovelAI 태그로 외형을 채워요.':'에셋에서 외형을 가져오지 않아요.');
  }
  if (n==='메인 태깅에 포함') {
    return scene(solo()+tags(...(on?[mark('① 외형 + 장면 태그')]:[pill('① 외형 준비'),pill('→'),mark('② 장면 태그')])),
      on?'메인 모델을 한 번만 불러요.':'외형부터 따로 준비해요.');
  }
  if (n==='그림은 따로 읽기') {
    return scene(solo()+tags(pill('그림 정보 없음'),maybe('그림 보고 외형 읽기'),on?mark('red hair'):''),
      on?'그림을 읽는 모델을 한 번 더 불러요.':'그림을 따로 보내지 않아요.');
  }
  if (n==='속옷 사용') {
    return scene(tags(pill('기본 코스튬'),pill('여행복'))+note('같은 속옷 설정을 공유해요.')+
      tags(maybe('상의 태그',on),maybe('하의 태그',on)),on?'겉옷에 가린 부분은 태그를 넣지 않아요.':'저장한 태그는 남고 그림에 사용하지 않아요.');
  }
  if (n==='성기 태그는 보일 때만') {
    return scene(tags(pill('화면 안'),pill('→'),mark('✓ 보이는 부위'))+
      tags(pill('가려진 부위'),pill('→'),on?maybe('부위 태그',false):pill('기본 규칙 적용')),
      on?'가려진 부위의 태그는 제외해요.':'보이는 부위만 고르는 추가 조건을 꺼요.');
  }
  if (n==='조건 태그') {
    return scene(tags(pill('sunset'),pill('→'),mark('＋ warm light'))+duo()+tags(mark('sunset'),mark('warm light'),pill('ocean')),
      '노을 장면을 찾으면 따뜻한 빛을 추가하는 규칙이에요.');
  }
  if (['Steps','샘플러','가이던스','리스케일','스케줄'].includes(n)) {
    const comic=key.startsWith('card.comic_');
    const sample={Steps:'28',가이던스:'5',리스케일:'0.4',샘플러:'Euler',스케줄:'karras'}[n];
    const usingDefault=comic&&!value&&row.k==='sel';
    const chosen=usingDefault?'그림 설정 따름':label||sample;
    const explanation={Steps:'단계별로 노이즈를 줄여 그림을 완성해요.',샘플러:'노이즈를 줄이는 계산 방법이에요.',
      가이던스:'높일수록 태그의 지시를 강하게 반영해요.',리스케일:'과한 색과 명암을 줄이는 정도예요.',스케줄:'단계마다 줄일 노이즈의 양을 정해요.'}[n];
    return scene('<div class="ogv-process">'+(comic?page():duo())+'</div>'+
      tags(pill(comic?'만화':'그림'),mark(n+' · '+chosen)),comic&&row.k==='text'?'입력 예시예요. 비우면 그림 설정을 따라요.':explanation);
  }
  if (n==='V5 품질') {
    const quick=value==='medium'||i===1;
    return scene(duo()+tags(mark(quick?'14 Steps':'설정한 Steps'),mark(quick?'Euler Ancestral':'설정한 샘플러'))+
      tags(maybe('네거티브',!quick),maybe('정밀 참고',!quick)),quick?'NAI5 Full의 빠른 생성 예시예요.':'설정한 옵션으로 그려요.');
  }
  if (n==='🆙 버튼이 하는 일') {
    const larger=i!==0;
    return scene(pair(solo(),solo(),'768 × 1024',larger?'1536 × 2048':'768 × 1024')+
      tags(mark(i===2?'해변.webp':'해변.png'),pill(larger?'확대 · Anlas 사용':'PNG 원본')));
  }
  if (n==='가벼운 모델용 전처리') {
    return scene('<div class="ogv-chat">“노을 봐!” 린과 진우가 바다를 바라봤다.</div>'+
      tags(pill('답장 원문'),maybe('요약 · 두 사람과 노을'),mark('장면 태그'))+duo(),
      on?'모델을 한 번 더 불러 요약을 만들고 원문과 함께 읽어요.':'원문을 바로 태깅해요.');
  }
  if (/^프롬프트 · 기본 예제( \(Lite\))?$/.test(n)) {
    const lite=n.endsWith('(Lite)');
    return scene(tags(pill(lite?'Lite 지시문 3개':'수정한 프롬프트'),pill('선택한 기본 예제'))+
      tags(mark('↓ 이 버전의 원문으로 복원'))+tags(pill('✓ 직접 입력한 노트 유지'),pill('✓ 내 프리셋 유지')),
      '따로 저장하지 않은 수정 내용은 초기화하면 사라져요.');
  }
  if (info==='coords'||n==='인물 좌표 정하기') {
    return scene(on ? pic('<div class="ogv-grid"></div>'+actor(false,27,76,false,true,true)+actor(true,73,76,false,true,true),'ogv-stage') : duo(96,85),
      on ? '두 사람을 끌어서 자리를 바꿔 보세요.' : '좌표 없이 NovelAI가 배치해요.');
  }
  if (info==='frame'||n==='화면에 보이는 것만') {
    return scene(pic(actor(false,50,84)+(on?'<div class="ogv-cut"></div>':''),'ogv-stage')+
      tags(mark('red hair'),mark('smile'),on?maybe('shoes',false):pill('구도 자동 판단')), on?'얼굴만 잡은 장면이라 신발 태그를 빼요.':'구도를 따로 적도록 요청하지 않아요.');
  }
  if (['whenDraw','whoDraw','drawBasis','drawKeyword','drawNow','drawStart','drawRescue'].includes(id)) {
    const end=id==='whenDraw' ? i===1 : id==='drawStart'||id==='drawRescue';
    const stop=id==='drawRescue'&&!on, wait=id==='drawNow'&&!on, manual=id==='drawStart'&&i===1;
    const keyword=id==='drawKeyword'||(id==='drawBasis'&&i===1);
    const caption={whenDraw:end?'답장 완료 → 전체 읽기 → 장면 선택':'첫 장면 준비 → 답장 계속',whoDraw:i===1?'메인 모델이 쓴 글 → 보조 모델이 태그 작성':'메인 모델이 글과 태그를 함께 작성',drawBasis:keyword?'첫 키워드 앞까지만 태깅':'그림 자리를 기준으로 태깅', drawKeyword:'첫 번째 ‘상태창’에서 한 번만 태깅',drawNow:wait?'태그 준비 완료 · 분홍 칸에서 시작':'태그 완성 → 바로 그리기',drawStart:manual?'선택한 답장에서 직접 시작':'새 답장이 끝나면 시작',drawRescue:stop?'그림 자리가 없으면 그대로 마쳐요.':'그림 자리가 0개라 답장 후 태깅해요.'}[id];
    const line=(t,s)=>'<div class="ogv-type" style="animation-delay:'+s+'s">'+t+'</div>';
    const art=stop?'':manual?tags(mark('＋ 태그 생성')):wait?'<div class="ogv-wait">그림 대기 · 1장</div>':'<div class="ogv-reveal">'+duo()+'</div>';
    return scene('<div class="ogv-chat" style="--ogv-at:'+(end?1.75:keyword?1.2:0.72)+'s">'+line('린과 진우가 바닷가에 도착했다.',0)+
      (keyword?line(mark('상태창')+'  해 질 무렵',0.7):'')+art+line('“오늘 노을, 정말 예쁘다!”',end?0.8:1.5)+'</div>',caption);
  }
  if (id==='drawBatch') {
    const batch=Math.max(1,num), calls=Math.ceil(5/batch);
    return scene(duo()+tags(...Array.from({length:calls},(_,j)=>mark(Array.from({length:Math.min(batch,5-batch*j)},(_,k)=>batch*j+k+1).join(' · ')))),'그림 자리 5개 → 보조 모델 '+calls+'회 호출');
  }
  if (id==='count'||n==='한 답장에') {
    const count=Math.max(1,Number((String(value).match(/\d+/g)||[]).pop())||1);
    return scene('<div class="ogv-strip">'+Array.from({length:Math.min(count,4)},(_,j)=>pics[j]()).join('')+'</div>','최대 '+count+'장'+(count>4?' 중 4장 예시':''));
  }
  if (n==='짧은 답장은 건너뛰기'||key==='card.auto_gen_char_limit') {
    const skip= n==='짧은 답장은 건너뛰기'?on:num>=120;
    return scene('<div class="ogv-chat">“오늘 노을, 정말 예쁘다!” …</div>'+(skip?'':duo())+tags(pill('답장 120자'),mark(skip?'건너뛰기':'그리기')));
  }
  if (n==='한 그림에 최대') {
    const count=Math.min(6,Math.max(1,num));
    return scene(pic(Array.from({length:count},(_,j)=>actor(j%2===1,100*(j+.5)/count,Math.min(95,221/count),j>1,j<4)).join('')),'한 장에 최대 '+count+'명');
  }
  if (n==='앞 대화 읽기') return scene(tags(maybe('그제 · 바다 약속',num>=2),maybe('어제 · 해변 도착',num>=1),mark('지금 · 노을'))+duo(), '지금 답장과 앞 대화 최대 '+num+'개');
  if (n==='태그 괄호') {
    const [open,close]=[['[[',']]'],['⟦','⟧'],['%%','%%'],['$$','$$'],['@@','@@']][i]||['[[',']]'];
    return scene(duo()+tags(mark(open),pill('그림 태그'),mark(close)));
  }
  if (id==='mixComic'||id==='mixPov'||id==='qsComicShare'||n==='만화'||n==='내 시점 (pov)') {
    const isPov=id==='mixPov'||n==='내 시점 (pov)', share=Math.min(100,Math.max(0,num));
    const sample=isPov?pov():page(), a=isPov?'일반 시점':'삽화', b=isPov?'내 시점':'만화';
    const demo=share===0?duo():share===100?sample:pair(isPov?pic(actor(false,27,74)+actor(true,73,74)):solo(),sample,a+' '+(100-share)+'%',b+' '+share+'%');
    return scene(demo+'<div class="ogv-meter"><div style="width:'+share+'%"></div></div>',share===0?a+'만':share===100?b+'만':'장면에 따라 비율이 달라질 수 있어요.');
  }
  if (n==='그림 비율'||n==='만화 모양') {
    const comic=n==='만화 모양', oriented=(body,kind)=>'<div class="ogv-photo ogv-'+kind+'">'+body+'</div>';
    return scene(i===0?pair(oriented(comic?page():duo(),'wide'),oriented(comic?page():solo(),'tall'),'두 사람 · 가로','한 사람 · 세로'):oriented(comic?page():i===1?duo():solo(),['','wide','tall','square'][i]),label);
  }
  if (n==='만화 태그 요청'||n==='그리는 순서'||n==='칸 자리') {
    const explain={'만화 태그 요청':['메인 태그 → 만화 2장 한 번에','메인 태그 → 만화 1 → 만화 2','메인 태그 + 만화 2장 함께'],'그리는 순서':['삽화를 그리면서 만화 태그 준비','태그 모두 완성 → 그리기'],'칸 자리':['모델이 배치 방식을 골라요.','칸마다 인물 좌표를 지정해요.','NovelAI가 인물을 배치해요.']};
    return scene(page(),explain[n][i]);
  }
  if (['그림에 대사 넣기','글씨 크게','대사도 같이 세게','말풍선 세기'].includes(n)) {
    const show=n!=='그림에 대사 넣기'||on, emph=n==='대사도 같이 세게'&&on;
    return scene(pic(actor(false,32,129)+(show?speech(n==='글씨 크게'&&on,emph||n==='말풍선 세기'&&num>1):''))+
      tags(maybe(n==='말풍선 세기'?'speech bubble × '+num:'speech bubble',show),pill('“저기 봐!”',show?emph?'yes':'':'no')));
  }
  if (n==='중심 인물'||key==='card.focus_weight'||key==='card.focus_prompt') {
    const h=n==='중심 인물'&&i===0?96:key==='card.focus_weight'?88+Math.min(5,num)*10:135;
    return scene(i===2&&n==='중심 인물'?duo(85,h):duo(h,h===96?96:85),n==='중심 인물'&&i===0?'두 사람을 함께':key==='card.focus_weight'?'강조 세기 × '+num:label);
  }
  if (n==='누굴 보는지') {
    const look='looking at another';
    if (!on) return scene(duo()+tags(pill('린'),mark(look)),'린이 누군가를 봐요. 상대는 지정하지 않아요.');
    const gaze = mutual => pic(actor(false,25,108)+actor(true,75,108)+
      '<span class="ogv-gaze-line" aria-hidden="true">'+(mutual?'↔':'→')+'</span>',mutual?'ogv-gaze ogv-mutual':'ogv-gaze');
    return scene(gaze(false)+note('린이 진우를 봐요.')+
      tags(pill('린'),mark('source#'+look))+tags(pill('진우'),mark('target#'+look))+
      gaze(true)+note('린과 진우가 서로 마주 봐요.')+tags(pill('둘 다'),mark('mutual#'+look)));
  }
  if (n==='문장 설명'||n==='문장 언어') {
    const text=n==='문장 언어'?(i===1?'二人が海辺に立っている。':'Two people stand by the sea.'):
      ['','Two people stand by the sea.','A woman stands on the left and a man on the right. The sun sets over the sea behind them.'][i];
    return scene(duo()+tags(text?mark(text):'',pill('sunset'),pill('ocean')));
  }
  if (n==='사람 수 태그') return scene(duo()+tags(maybe(['1girl, 1boy','2girls','2people','인원수'][i],i!==3),pill('sunset')));
  if (n==='사람 수 태그 세기'||n==='장소 태그 세기') return scene(duo()+tags(mark((n.startsWith('장소')?'beach':'1girl, 1boy')+' × '+num),pill('sunset')));
  if (n==='혼자면 solo'||n==='아무도 없으면 no humans') {
    const one=n==='혼자면 solo';
    return scene((one?solo():pic())+tags(maybe(one?'solo':'no humans'),pill('sunset'),pill('ocean')));
  }
  if (['맨 앞','품질 태그 앞','앞에 붙일 태그','뒤에 붙일 태그','넣을 태그','뺄 태그'].includes(n)) {
    const first=n==='맨 앞'||n==='앞에 붙일 태그', comic=n.includes('붙일');
    return scene((comic?page():duo())+tags(first?mark('warm light'):'',pill(comic?'comic':'watercolor'),pill('sunset'),
      first?'':n==='뺄 태그'?maybe('blur',false):mark('warm light'),pill('best quality')));
  }
  if (id==='refSent') return scene(duo()+tags(mark('정밀 참고 · 린'),maybe('Vibe',false)),'정밀 참고를 보내면 Vibe는 빠져요.');
  if (info==='ref'||/^(allRef|allVibe|chrRef|charRef)/.test(id)||/card\.char_ref_/.test(key)||['대표 그림','이 코스튬일 때 참고 그림','정밀 참고 그림','Vibe 그림','닮게 할 것','이 캐릭터 닮게','캐릭터를 닮게'].includes(n)) {
    const off=label==='안 씀'||value==='off', vibe=label==='Vibe'||value==='vibe'||/^allVibe/.test(id)||n==='Vibe 그림';
    const parts=n==='닮게 할 것', common=/^allRef/.test(id), partial=parts&&/^[cos]*$/.test(value);
    const style=!off&&(vibe||(parts?partial?value.includes('s'):label.includes('그림체'):common));
    const looks=!off&&!vibe&&(parts?partial?value.includes('c'):label.includes('인물'):!common);
    const outfit=!off&&!vibe&&(parts?partial?value.includes('o'):label.includes('옷'):!common);
    const amount=row.k==='num', detailed=!amount||num>=.7;
    const result=solo(!looks,outfit,detailed,style?'ogv-cool':'');
    const desc=off?'태그만 사용':vibe?'색감 · 분위기':parts?[looks?'인물':'',outfit?'옷':'',style?'그림체':''].filter(Boolean).join(' · ')||'안 씀':common?'그림체':'정밀 참고';
    return scene(pair(solo(false,true,true,'ogv-cool'),result,common||vibe?'참고 그림':'코스튬 그림',desc)+
      (amount?tags(mark(n+' '+num)):''));
  }
  if (id==='stateMemory') {
    const hair=()=>pic(actor(false,50,118,false,true,false,true));
    return scene(pair(hair(),on?hair():solo(),'머리를 양쪽으로 묶음','다음 장면 예시'));
  }
  if (n==='한 번 잡힌 외형 이어 쓰기') {
    return scene(pair(solo(false,true),solo(false,on),'첫 장면','다음 장면 예시'));
  }
  if (n==='옷'||n==='키(신장)'||n==='나이'&&row.k==='sw') {
    return scene(solo(false,n==='옷'&&on)+tags(pill('red hair'),maybe(n==='옷'?'yellow jacket':n==='나이'?'24 years old':'162 cm')));
  }
  if (row.k==='costume'||['코스튬','지금 옷','언제 입을까','코스튬 이름','코스튬 그림','상의','윗옷','어느 코스튬'].includes(n)) {
    return scene(pair(solo(),solo(false,true),'린 · 기본','린 · 여행'), '여행 장면에서는 노란 재킷을 입어요.');
  }
  if (info==='fill'||n==='처음 보는 인물은 외형부터 만들기') {
    return scene(solo()+tags(pill('린'),maybe('red hair'),maybe('star hair ornament')),on?'첫 등장 → 외형 준비 → 그리기':'외형을 먼저 만들지 않아요.');
  }
  if (info==='rosterAll'||n==='새 캐릭터를 목록 맨 앞에'||n==='전역 캐릭터는 지금 페르소나만') {
    const first=n==='새 캐릭터를 목록 맨 앞에';
    return scene(duo()+tags(first&&on?mark('린 · 새 인물'):'',pill('진우'),first?on?'':mark('린 · 새 인물'):maybe('하늘',info==='rosterAll'?on:!on)),first?'모델에 알려 주는 순서':info==='rosterAll'?'진우는 대화에 등장했고 하늘은 목록에만 있어요.':'현재 페르소나는 진우예요.');
  }
  const input={'로어북':'노을이 유명한 해변','캐릭터 설명':'린 · 붉은 머리','내 페르소나':'나 · 검은 머리','에셋 정보 참고':'smile, red hair'};
  if (Object.hasOwn(input,n)) return scene(tags(maybe(input[n]),pill('대화 · 해 질 무렵'))+duo(),on?'태그를 쓸 때 함께 참고해요.':'이 정보는 따로 보내지 않아요.');
  if (n==='로어북 추가 태그') return scene(duo()+tags(maybe('red hair',i<2),maybe('ocean',i===1),pill('sunset')));
  if (n==='저장하는 곳'&&/캐릭터|roster/.test(row.tab+' '+key)) return scene(solo()+tags(pill('린 · 외형'),mark(i===0?'봇 로어북':'플러그인 저장소')));
  if (['머리 색','머리 모양','눈','얼굴','외형 태그 전부','다르게 부르는 이름','쓰는 곳'].includes(n)) {
    const data={'머리 색':'red hair','머리 모양':'long hair','눈':'brown eyes','얼굴':'blush','외형 태그 전부':'red hair, long hair, blush','다르게 부르는 이름':'린 · Rin','쓰는 곳':label};
    return scene(solo()+tags(pill('린'),mark(data[n])));
  }
  const noteId=({'만화 노트 (Lite)':'noteComic','내 시점 (pov) 노트 (Lite)':'notePov'})[n]||id;
  if (/^note(Main2?|Pov|Comic)$/.test(noteId)||['이 채팅 노트','에셋 태거 노트','전체 공통 노트'].includes(n)) {
    const samples={noteMain:'해 질 무렵의 빛을 살려 줘.',noteMain2:'배경에 바다가 보이게 해 줘.',notePov:'내가 손을 뻗은 모습을 넣어 줘.',noteComic:'마지막 칸은 진우의 표정을 크게 그려 줘.','이 채팅 노트':'지금은 해변에 도착한 직후야.','에셋 태거 노트':'별 모양 머리핀을 기록해 줘.','전체 공통 노트':'장소와 시간을 확인해 줘.'};
    return scene(tags(mark(samples[noteId]||samples[n]))+(noteId==='notePov'?pov():noteId==='noteComic'?page():n==='에셋 태거 노트'?solo():duo()));
  }
  if (n==='태그가 깨지면 다시 요청') return scene(tags(maybe('불완전한 응답',false),on?mark('재요청 → 태그 완성'):pill('요청 종료'))+(on?duo():''));
  if (n==='두 배로 키우기') return scene(pair(solo(),solo(),'768 × 1024',on?'1536 × 2048':'768 × 1024'),on?'확대에 Anlas를 사용해요.':'원래 크기로 유지해요.');
  if (['저장 형식','화질','그림 정보 같이 저장','채팅에 남길 땐 PNG','무손실 WebP'].includes(n)&&/image_|그림/.test(key+' '+row.tab)) {
    const png=n==='저장 형식'?i===1:n==='채팅에 남길 땐 PNG'&&on;
    return scene(duo()+tags(mark('해변.'+(png?'png':'webp')),n==='화질'?pill('화질 '+num+'%'):n==='그림 정보 같이 저장'?maybe('린 · 여행 · 18시'):n==='무손실 WebP'?maybe('무손실'):''));
  }
  return '';
}

function omniVisualHint(row) {
  const {n, key, id, tab, k} = row;
  if (n==='만화 노트 (Lite)') return 'Lite 모드로 만화의 컷을 구성할 때 전달할 지시예요.';
  if (n==='내 시점 (pov) 노트 (Lite)') return 'Lite 모드에서 내 눈으로 보는 장면에 적용할 지시예요.';
  if (n==='프롬프트 · 기본 예제'||n==='프롬프트 · 기본 예제 (Lite)') return '현재 모드의 지시문과 선택한 기본 예제를 초기 내용으로 되돌려요.';
  if (k==='costume') return '기본 외형을 바탕으로 상황마다 달라지는 옷과 생김새를 저장해요.';
  if (k==='group'&&row.kids) return row.kids.map(omniVisualHint).filter(Boolean).join(' ');
  const field={
    name:'답장에 이 이름이 나오면 저장한 외형과 연결해요.',
    scope:'이 봇의 채팅에서만 쓸지 다른 봇에서도 같은 인물로 쓸지 정해요.',
    aliases:'별명과 다른 표기를 쉼표로 나누면 같은 인물로 알아봐요.',
    surname:'한진우라면 성인 ‘한’을 적어요.',
    surname_variants:'성이 다르게 쓰일 때도 알아보도록 Han, HAN처럼 적어요.',
    given_name:'한진우라면 성을 뺀 ‘진우’를 적어요.',
    given_name_variants:'이름의 다른 표기를 Jinwoo, Jin-woo처럼 나눠 적어요.',
    original:'그림 모델이 알아볼 수 있는 원작 캐릭터 태그를 적어요.',
    hair_color:'머리카락의 색을 red hair처럼 적어요.',
    hair_style:'머리 길이와 묶는 모양을 long hair, ponytail처럼 적어요.',
    eye_color:'눈동자 색을 amber eyes처럼 적어요.',
    face:'주근깨나 눈 밑 점처럼 얼굴에서 보이는 특징을 적어요.',
    height:'키를 170cm, tall처럼 적어 인물 간 키 차이를 표현해요.',
    age:'이 캐릭터가 몇 살로 보일지 정해요.',
    breast_size:'상체를 그릴 때 참고할 가슴 크기를 골라요.',
    upper_body:'날개나 팔 문신처럼 상체에 있는 특징을 적어요.',
    lower_body:'꼬리처럼 하체가 보일 때 넣을 외형을 적어요.',
    hands:'장갑이나 손톱 색처럼 손에 보이는 특징을 적어요.',
    shoes:'부츠나 양말처럼 발에 착용한 것을 적어요.',
    nude_upper:'상의를 벗은 장면에서만 추가할 상체 특징을 적어요.',
    nude_lower:'하의를 벗은 장면에서만 추가할 하체 특징을 적어요.',
    penis_size:'필요한 경우에만 해당 신체 특징을 선택해요.',
    appearance:'다른 칸에 들어가지 않는 피부색이나 체형 등의 특징을 적어요.',
    costume:'수정할 코스튬을 고르면 아래에 해당 외형이 표시돼요.',
    costumeName:'기본 옷과 구별할 이름을 적어요. 예를 들어 ‘여행복’으로 구분해요.',
    note:'‘해변을 여행할 때’처럼 이 옷을 고를 상황을 적어요.',
    attire:'재킷이나 셔츠처럼 위에 입는 옷을 적어요.',
    bottoms:'바지나 치마처럼 아래에 입는 옷을 적어요.',
    accessories:'가방이나 검처럼 이 코스튬에 딸린 소품을 적어요.',
    underwear_top:'모든 코스튬에 공통으로 쓰는 속옷 상의를 적어요.',
    underwear_bottom:'모든 코스튬에 공통으로 쓰는 속옷 하의를 적어요.',
    refStrength:'이 인물만 참고 그림을 따르는 정도를 바꿔요. 비우면 공통 설정을 써요.',
    refFidelity:'이 인물만 참고 그림에서 가져올 세부 정보의 양을 정해요.',
    costumeRef:'현재 코스튬의 그림과 대표 그림 중 무엇을 참고할지 골라요.',
  };
  if (String(key).startsWith('chr:')) {
    if (String(key).endsWith('_locked')) return '다른 장면에서도 이 칸에 적은 옷이나 소품을 유지해요.';
    return field[String(key).slice(4)]||'';
  }
  if (key==='card.auto_gen_char_limit') return '답장의 글자 수가 이 값 이하면 자동으로 그리지 않아요.';
  if (id==='noteBody') return '이 노트를 사용할 때 모델에 덧붙일 지시를 적어요.';
  if (n==='불러오기'&&/캐릭터|외형|이름/.test(tab)) return '로어북이나 그림, 설명에서 이름과 생김새를 가져와요.';
  if (n==='예시 그림'&&/캐릭터|참고/.test(tab)) return '목록에서 인물을 구분하는 그림이에요. 그림을 그릴 때 모델에 보내지는 않아요.';
  if (n==='이름'&&tab==='스타일') return '스타일 목록에서 알아보기 쉬운 이름을 붙여요.';
  if (n==='모델'&&tab==='스타일') return '이 스타일에 사용할 NovelAI 버전을 골라요.';
  if (n==='글'&&/노트|프롬프트/.test(tab)) return '태그를 만들 때 모델에 전달할 지시를 적어요.';
  return ({
    '키(신장)':'저장한 키를 태그에 넣어 인물의 키 차이를 표현해요.',
    '혼자면 solo':'인물이 한 명인 장면에 solo 태그를 붙여요.',
    '아무도 없으면 no humans':'풍경처럼 사람이 없는 장면에 no humans 태그를 붙여요.',
    '글씨 크게':'그림 속 말풍선 글자를 크게 써 달라고 요청해요.',
    '앞에 붙일 태그':'만화를 그릴 때만 프롬프트 맨 앞에 붙일 태그를 적어요.',
    '뒤에 붙일 태그':'만화를 그릴 때만 프롬프트 뒤에 덧붙일 태그를 적어요.',
    'Steps':'그림을 완성할 때까지 노이즈를 제거하는 단계 수예요. 늘리면 시간이 더 걸려요.',
    '샘플러':'각 단계에서 노이즈를 줄여 그림을 만드는 계산 방식을 골라요.',
    '스케줄':'그림을 그리는 단계마다 노이즈를 얼마나 줄일지 정해요.',
    '가이던스':'태그의 지시를 얼마나 강하게 따르도록 할지 정해요.',
    '리스케일':'가이던스를 높였을 때 색과 명암이 과해지는 현상을 줄여요.',
    '쓰는 순서':'여러 스타일을 함께 쓸 때 먼저 적용할 스타일을 정해요.',
    '넣을 태그':'이 스타일로 그릴 때마다 추가할 색감이나 화풍을 적어요.',
    '뺄 태그':'이 스타일에서 피하고 싶은 요소를 네거티브 프롬프트에 넣어요.',
    '프리셋':'저장한 지시문을 불러와 노트에 사용해요.',
    '어느 코스튬':'별도 목소리를 지정할 코스튬을 골라요.',
    '코스튬마다 다른 목소리':'같은 인물도 입은 옷에 따라 다른 목소리로 읽게 해요.',
    '감정 에셋':'대사에 맞춰 바꿔 보여 줄 표정 그림을 등록해요.',
    '자동 교체':'이 캐릭터의 목소리를 자동으로 바꿀 수 있는지 정해요.',
  })[n]||'';
}

function omniVisualCss() {
  return `
.og-root .ogv-box {display:grid;grid-template-columns:minmax(0,1fr);width:100%;max-width:430px;gap:9px;margin:auto;color:var(--text);font-size:13px;line-height:1.5;word-break:keep-all;overflow-wrap:anywhere}
.og-root .ogv-pic {position:relative;overflow:hidden;isolation:isolate;border-radius:10px;height:136px;background:linear-gradient(165deg,#634989 2%,#ef8997 35%,#ffce89 60%,#957da5)}
.og-root .ogv-cool {filter:hue-rotate(-56deg) saturate(.84)}
.og-root .ogv-stage {height:176px}
.og-root .ogv-process {animation:ogv-develop 1.25s ease-out both}
.og-root .ogv-sky, .og-root .ogv-person {position:absolute;inset:0;display:block;width:100%;height:100%;pointer-events:none}
.og-root .ogv-actor {position:absolute;transform:translate(-50%,-50%);aspect-ratio:96/130;filter:drop-shadow(0 3px 2px #261b3333)}
.og-root .ogv-gaze {height:104px}
.og-root .ogv-gaze .ogv-actor:first-of-type .ogv-eyes {transform:translateX(6px)}
.og-root .ogv-mutual .ogv-actor:last-of-type .ogv-eyes {transform:translateX(-6px);animation:ogv-glance .25s .65s backwards}
@keyframes ogv-glance {from{transform:translateX(0)}}
.og-root .ogv-gaze-line {position:absolute;inset:35% 40% auto;background:#261b33cc;border-radius:20px;text-align:center;color:#fff1cc;font:bold 24px/28px sans-serif;animation:ogv-ink .65s ease-out both}
.og-root .ogv-mutual .ogv-gaze-line {animation:ogv-pop .4s .7s both}
.og-root .ogv-grid {position:absolute;inset:0;background-image:linear-gradient(to right,#fff6 1px,transparent 1px),linear-gradient(#fff6 1px,transparent 1px);background-size:20% 20%}
.og-root .ogv-actor[data-og-drag] {cursor:grab;touch-action:none;user-select:none;border-radius:14px;outline:1px dashed #fffd;outline-offset:2px;background:#ffffff12}
.og-root .ogv-actor[data-og-drag]:active {cursor:grabbing;outline:2px solid white;z-index:3}
.og-root .ogv-cut {position:absolute;left:50%;top:11%;transform:translateX(-50%);width:115px;height:51%;box-shadow:0 0 0 260px #120c2e99;border:2px dashed white;border-radius:8px;animation:ogv-cut .75s ease-out both}
.og-root .ogv-caption {font-size:12px;text-align:center;color:var(--mute);font-weight:500;line-height:1.5}
.og-root .ogv-tags {display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:5px}
.og-root .ogv-pill {display:inline-block;max-width:100%;border-radius:6px;background:var(--panel-2);padding:4px 8px;color:var(--text);font-size:12px;font-weight:550;line-height:1.45;text-align:left}
.og-root .ogv-yes {color:var(--accent-text,var(--accent));background:color-mix(in srgb,var(--accent) 13%,transparent);animation:ogv-pop .36s ease-out both}
.og-root .ogv-no {color:var(--mute);text-decoration:line-through}
.og-root .ogv-pair {display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:7px;align-items:center;color:var(--accent);font-size:17px}
.og-root .ogv-pair>div {display:grid;gap:6px;min-width:0}
.og-root .ogv-pair>div:last-child {animation:ogv-pop .45s .25s both}
.og-root .ogv-pair .ogv-pic {height:119px}
.og-root .ogv-pair .ogv-page {height:119px}
.og-root .ogv-pair .ogv-talk,.og-root .ogv-tall .ogv-talk,.og-root .ogv-square .ogv-talk {display:none}
.og-root .ogv-strip {display:flex;gap:5px;align-items:center;justify-content:center}
.og-root .ogv-strip .ogv-pic {flex:auto;height:112px;animation:ogv-pop .42s both}
.og-root .ogv-strip .ogv-pic:nth-child(2){animation-delay:.15s}
.og-root .ogv-strip .ogv-pic:nth-child(3){animation-delay:.3s}
.og-root .ogv-strip .ogv-pic:nth-child(4){animation-delay:.45s}
.og-root .ogv-talk {position:absolute;top:13%;right:9%;background:#fffdf9;color:#281b36;box-shadow:0 0 0 2px #342942;border-radius:50%;padding:12px;font-size:14px;font-weight:750;white-space:nowrap;animation:ogv-pop .35s .48s both}
.og-root .ogv-talk:after {content:'';position:absolute;bottom:-5px;left:18%;width:12px;height:12px;background:#fffdf9;transform:skew(-27deg) rotate(28deg);border-bottom:2px solid #342942;border-right:2px solid #342942}
.og-root .ogv-big {font-size:21px}
.og-root .ogv-heavy {font-weight:900;box-shadow:0 0 0 4px #342942}
.og-root .ogv-page {display:grid;grid-template-columns:1.3fr 1fr;grid-template-rows:1fr 1fr;height:151px;gap:3px;padding:3px;background:#fffef3;border-radius:6px;overflow:hidden;filter:saturate(.64) contrast(1.09)}
.og-root .ogv-page>.ogv-pic {height:100%;min-height:0;border:1.5px solid #241a38;border-radius:2px;animation:ogv-pop .38s both}
.og-root .ogv-page>.ogv-pic:first-child {grid-row:span 2}
.og-root .ogv-page>.ogv-pic:nth-child(2){animation-delay:.19s}
.og-root .ogv-page>.ogv-pic:nth-child(3){animation-delay:.38s}
.og-root .ogv-page .ogv-talk {font-size:12px;padding:9px;right:4%}
.og-root .ogv-meter {height:6px;border-radius:4px;background:color-mix(in srgb,var(--text) 15%,transparent);overflow:hidden}
.og-root .ogv-meter>div {height:100%;background:var(--accent);animation:ogv-ink .65s both}
.og-root .ogv-photo {width:100%;margin:auto;display:flex;align-items:center;justify-content:center;animation:ogv-pop .35s both}
.og-root .ogv-wide {aspect-ratio:1.6;max-width:256px}
.og-root .ogv-tall {aspect-ratio:.68;max-width:116px}
.og-root .ogv-square {aspect-ratio:1;max-width:155px}
.og-root .ogv-photo>.ogv-pic,.og-root .ogv-photo>.ogv-page {width:100%;height:100%}
.og-root .ogv-chat {padding:11px;border-radius:10px;background:var(--panel-2);text-align:left;display:grid;gap:7px;grid-template-columns:minmax(0,1fr)}
.og-root .ogv-chat .ogv-pic {height:104px}
.og-root .ogv-type {width:fit-content;animation:ogv-ink .7s steps(18) both}
.og-root .ogv-wait {display:grid;place-items:center;height:72px;border-radius:8px;color:#aa345e;background:#ffe3ed;border:1px dashed #d85d94;font-weight:700}
.og-root .ogv-chat .ogv-tags,.og-root .ogv-wait,.og-root .ogv-reveal {animation:ogv-pop .24s var(--ogv-at) both}
.og-root .ogv-reveal {background:linear-gradient(120deg,#806993,#ffe2cb,#806993);border-radius:10px}
.og-root .ogv-reveal .ogv-pic {animation:ogv-ink .77s calc(var(--ogv-at) + .13s) both}
@keyframes ogv-ink {from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0)}}
@keyframes ogv-pop {from{opacity:0;transform:translateY(4px) scale(.96)}to{opacity:1;transform:none}}
@keyframes ogv-cut {from{height:80%;width:75%}}
@keyframes ogv-develop {from{filter:blur(7px) saturate(.25)}to{filter:none}}
@media(prefers-reduced-motion:reduce){.og-root .ogv-box * {animation:none!important}}
`;
}
