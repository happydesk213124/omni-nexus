// Only presentation data crosses this boundary. Only a confirmed reset may edit the actual setting.
function omniGuide(doc, esc, oldExample, logo, tints, practiceViews) {
  let panel, source, study, timer, catalog, practice;
  const progress = new Map(), hintCache = new WeakMap();
  const find = s => panel.querySelector(s);
  const hint = row => {
    if (!hintCache.has(row)) hintCache.set(row,describe(row));
    return hintCache.get(row);
  };
  function describe(row) {
    if (!row.n || row.k === 'info') return '';
    const note = omniVisualHint(row) || omniMediaHint(row) || omniFieldHint(row);
    if (note) return esc(note);
    if (row.k === 'io') return '이 항목만 파일로 옮기거나 다시 불러와요.';
    if (row.k === 'nav') return '';
    if (row.k === 'key') return '서비스에서 발급한 키를 등록해요. 키는 다른 사람에게 알려 주지 마세요.';
    if (!row.secret && row.ph && ['text','area'].includes(row.k)) return '예시 · '+esc(row.ph);
    return '';
  }
  function close() {
    if (!panel) return false;
    clearTimeout(timer);
    source?.classList.remove('og-current');
    panel.close();
    panel.remove();
    panel = study = practice = null;
    if (source?.isConnected) source.focus({preventScroll:true});
    source = null;
    return true;
  }
  function mount(trigger, tutorial) {
    close();
    source = trigger;
    source?.classList.add('og-current');
    const dialog = panel = doc.createElement('dialog');
    dialog.className = 'og-root' + (tutorial ? ' og-course' : '');
    dialog.setAttribute('aria-labelledby','og-title');
    dialog.innerHTML = '<style>'+omniVisualCss()+omniMediaCss()+'</style><div class="og-head"><div><small></small><strong id="og-title"></strong></div><button class="round" type="button" data-og-close aria-label="닫기">✕</button></div><div class="og-body"></div>';
    doc.body.append(dialog);
    for (const type of ['input','change','click','pointerdown','pointermove','pointerup','keydown','dblclick','contextmenu']) {
      dialog.addEventListener(type, e=>e.stopPropagation());
    }
    dialog.addEventListener('cancel', e=>{e.preventDefault();close();});
    dialog.addEventListener('click', e=>{
      if (e.target.closest('[data-og-close]')) close();
      else if (e.target === dialog) {
        const b = dialog.getBoundingClientRect();
        if (e.clientX<b.left || e.clientX>b.right || e.clientY<b.top || e.clientY>b.bottom) close();
      }
    });
    dialog.showModal();
    dialog.addEventListener('keydown', e=>{
      if (e.key==='Escape' && !e.isComposing) { e.preventDefault(); close(); }
    });
  }
  function drag(e) {
    const actor = e.target.closest('[data-og-drag]');
    if (!actor) return;
    const b = actor.parentElement.getBoundingClientRect();
    actor.setPointerCapture(e.pointerId);
    actor.onpointermove = p=>{
      if (p.pointerId!==e.pointerId) return;
      actor.style.left = Math.max(10,Math.min(90,100*(p.clientX-b.x)/b.width))+'%';
      actor.style.top = Math.max(18,Math.min(82,100*(p.clientY-b.y)/b.height))+'%';
    };
    actor.onlostpointercapture = ()=>{ actor.onpointermove = null; };
  }
  function open(row,tab,say,current,info,trigger,reset) {
    mount(trigger,false);
    const {k,n,id} = row;
    const number = ['num','pct','range'].includes(k);
    const unit = esc(row.unit || (k==='pct'?'%':''));
    const min = Number(row.min ?? 0), max = Number(row.max ?? (k==='pct'?100:Math.max(10,Number(row.v||0)*2)));
    const options = k==='sw' ? [['0','끄기'],['1','켜기']] :
      ['seg','sel','togs'].includes(k) ? row.o.map(([v,t])=>[String(v),String(t)]) :
      ['btn','chips'].includes(k) ? row.o.map(([t],i)=>[String(i),String(t)]) :
      k==='tint' ? Object.entries(tints).map(([key,t])=>[key,t.name]) :
      k==='io' ? [['0','내보내기'],['1','불러오기']] : [];
    const initial = k==='sw' ? (current?'1':'0') : String(current);
    let index = Math.max(0,options.findIndex(([v])=>v===initial));
    const chosen=new Set(k==='togs' ? options.filter(([v])=>initial.includes(v)).map(([v])=>v) : []);
    let sample = k==='range' ? Number(current?.[1])||3 : number ? Math.min(max,Math.max(min,Number(current)||0)) : 0;
    const title = String(n).replace(/<[^>]+>/g,'');
    find('small').textContent = tab+' · 미리보기';
    find('strong').textContent = title;
    if (reset) {
      const value = reset.value;
      const label = k==='sw' ? (value?'켜기':'끄기') : k==='range' ? value.join(' ~ ')+unit :
        k==='togs' ? options.filter(([v])=>String(value).includes(v)).map(([,t])=>t).join(' · ') || '안 씀' :
        options.find(([v])=>v===String(value))?.[1] ?? (String(value)===''?'빈칸':String(value)+unit);
      offerReset(reset,label,JSON.stringify(current)===JSON.stringify(value));
    }
    const opts = options.map(([,label],i)=>'<button type="button" data-og-option="'+i+'">'+esc(label)+'</button>').join('');
    const controls = number ? '<label class="og-range"><input type="range" aria-label="'+esc(title)+'" min="'+min+'" max="'+max+'" step="'+(row.step||1)+'" value="'+sample+'"><output></output></label>' :
      opts ? '<div class="og-options">'+opts+'</div>' : '';
    find('.og-body').innerHTML = (say?'<p class="og-hint">'+esc(String(say).replace(/<[^>]+>/g,''))+'</p>':'')+
      controls+'<div class="og-preview" aria-live="polite"></div><div class="og-bottom"><span>실제 설정은 바뀌지 않아요.</span><button type="button" data-og-replay>↻ 다시 보기</button></div>';
    function render() {
      let [value,label] = options[index] || [number?String(sample):'',number?sample+unit:''];
      if(k==='togs') {
        value=[...chosen].join('');
        label=options.filter(([v])=>chosen.has(v)).map(([,t])=>t).join(' · ') || '안 씀';
      }
      const enabled = k==='sw' ? index===1 : !/^(안 씀|없음|끄기|꺼짐|사용 안 함|자동 아님)$/.test(label) && (!number||sample>0);
      panel.querySelectorAll('[data-og-option]').forEach((btn,i)=>btn.setAttribute('aria-pressed',k==='togs'?chosen.has(options[i][0]):i===index));
      if (number) find('output').textContent = label;
      if (info?.sayFor && find('.og-hint')) find('.og-hint').textContent = info.sayFor(value) || say;
      const model = {n:title, id, k, info:row.info, key:String(row.key||''), tab, enabled, index, label, o:options};
      let html = omniEditorSample(model,esc) || omniVisual(model,value,esc) || omniMedia(model,value,esc);
      if (!html) {
        const demo = info?.demoFor?.(value) || info?.demo;
        if (demo) html = '<div class="demo'+(demo.still?' still':enabled?' on':'')+'">'+oldExample(demo)+'</div>';
        else html = omniSettingSample(model,row.secret ? null : row.ph,esc);
      }
      const stage = find('.og-preview');
      stage.innerHTML = html;
      stage.querySelector('.demo .sw')?.setAttribute('aria-checked',enabled);
      if (!matchMedia('(prefers-reduced-motion:reduce)').matches) stage.animate?.([{opacity:.55,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:150});
    }
    render();
    panel.addEventListener('pointerdown',drag);
    panel.addEventListener('input',e=>{if(e.target.type==='range'){sample=Number(e.target.value);render();}});
    panel.addEventListener('click',e=>{
      const button = e.target.closest('[data-og-option]');
      if (button) {
        index=Number(button.dataset.ogOption);
        if(k==='togs') {
          const v=options[index][0];
          if(!chosen.has(v)) chosen.add(v);
          else if(chosen.size>1||row.none) chosen.delete(v);
        }
        render();
      }
      if (e.target.closest('[data-og-replay]')) render();
    });
  }
  // Only this explicit confirmation may write. The sample controls remain local.
  function offerReset(reset,label,same) {
    const dialog = panel;
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'btn sm';
    button.textContent = '기본값으로';
    button.dataset.ogReset = '';
    button.setAttribute('aria-expanded','false');
    const box = doc.createElement('div');
    box.className = 'og-restore';
    box.hidden = true;
    box.innerHTML = '<p>기본값　<b>'+esc(label)+'</b><br>'+(same?'이미 기본값이에요.':'이 설정만 되돌릴까요?')+'</p><div><button class="btn" type="button">'+(same?'닫기':'취소')+'</button>'+(same?'':'<button class="btn pri" type="button" data-og-confirm>확인</button>')+'</div>';
    find('[data-og-close]').before(button);
    find('.og-head').after(box);
    const toggle = () => {
      box.hidden = !box.hidden;
      button.setAttribute('aria-expanded',String(!box.hidden));
      (box.hidden ? button : box.querySelector('button')).focus({preventScroll:true});
    };
    button.onclick = toggle;
    box.querySelector('button').onclick = toggle;
    const confirm = box.querySelector('[data-og-confirm]');
    if(confirm) confirm.onclick = async () => {
      confirm.disabled = true;
      try {
        if (await reset.apply()) { if(panel===dialog) close(); return; }
      } catch { /* Leave the original setting and keep the preview open. */ }
      box.querySelector('p').textContent = '저장하지 못했어요. 다시 시도해 주세요.';
      confirm.disabled = false;
    };
  }
  function start(tab) {
    catalog ??= omniLessons();
    if (!Object.hasOwn(catalog,tab)) tab='홈';
    mount(doc.querySelector('[data-og-start]'),true);
    practice=practiceViews();
    study = {tab, at:progress.get(tab)||0, playing:false, done:false};
    panel.addEventListener('click',e=>{
      if (!study) return;
      const btn=e.target.closest('[data-og-task]');
      if (!btn) return;
      const action=btn.dataset.ogTask;
      const steps=catalog[study.tab], step=steps[study.at];
      clearTimeout(timer);
      if (action==='play') {
        study.playing=!study.playing;
        if (study.done && study.at===steps.length-1) {study.at=0;study.done=false;}
      } else {
        study.playing=false;
        if (action==='finish') {progress.delete(study.tab);close();return;}
        if (action==='pick') {
          if (step.field && !find('.og-field')) { study.typing=true; lesson(); return; }
          study.done=true;
        } else if (action==='submit') {
          study.written=find('.og-field').value.trim() || step.field;
          study.done=true;
        } else {
          study.at=Math.min(steps.length-1,Math.max(0,study.at+(action==='back'?-1:1)));
          study.done=false;
        }
        study.typing=false;
      }
      lesson();
    });
    panel.addEventListener('mousedown',e=>{if(e.target.closest('.og-stage')&&!e.target.closest('.og-field')) e.preventDefault();});
    panel.addEventListener('change',e=>{
      if (!e.target.matches('.og-list select')) return;
      if(e.target.dataset.ogTab!=null) {study.tab=e.target.value;study.at=progress.get(study.tab)||0;}
      else study.at=Number(e.target.value);
      study.playing=study.typing=study.done=false;
      lesson();
    });
    panel.addEventListener('keydown',e=>{
      if ((e.key==='Enter'||e.key===' ')&&e.target.matches('.og-goal:not(button)')) { e.preventDefault(); e.target.click(); return; }
      if (e.key==='Enter'&&!e.isComposing && e.target.matches('.og-field')) {
        e.preventDefault();
        find('[data-og-task="submit"]').click();
      }
    });
    lesson();
  }
  function lesson() {
    clearTimeout(timer);
    const {tab,at,done,typing}=study, steps=catalog[tab], step=steps[at], last=at===steps.length-1;
    if (!done) study.written='';
    progress.set(tab,at);
    if (done&&last) study.playing=false;
    const button=(task,name,attrs='')=>'<button type="button" data-og-task="'+task+'" '+attrs+'>'+esc(name)+'</button>';
    const option=(v,t,on)=>'<option value="'+esc(v)+'"'+(on?' selected':'')+'>'+esc(t)+'</option>';
    find('small').textContent='튜토리얼 · 연습 화면';
    find('strong').textContent=step.title;
    find('.og-body').innerHTML='<div class="og-list"><select data-og-tab aria-label="튜토리얼 탭">'+Object.keys(catalog).map(t=>option(t,t,t===tab)).join('')+
      '</select><select aria-label="단계 선택">'+steps.map((s,i)=>option(i,(i+1)+'. '+s.title,i===at)).join('')+'</select></div>'+
      '<div class="og-stage"></div>'+
      '<div class="og-talk"><div>'+logo(22)+'<b>옴니</b><small>'+(at+1)+' / '+steps.length+'</small>'+button('play',study.playing?'Ⅱ 일시 정지':'▶ 자동 재생')+
      '</div><p class="og-line" role="status">'+esc(done?(study.written&&step.field?step.result.replaceAll(step.field,()=>study.written):step.result):typing?'예시를 입력하거나 그대로 확인을 눌러 보세요.':step.text)+'</p>'+
      '<div>'+button('back','이전',at===0?'disabled':'')+(typing?button('submit','확인','class="og-next"'):button(last?'finish':'next',last?'마치기':done?'다음':'건너뛰기','class="og-next"'))+'</div></div>';
    practice(find('.og-stage'),study,step);
    if (!study.playing) {
      const focus = typing ? '.og-field' : done ? '.og-next' : '.og-goal';
      find(focus)?.focus({preventScroll:true});
    }
    if (study.playing) find('[data-og-task="play"]').focus({preventScroll:true});
    if (study.playing) timer=setTimeout(()=>{
      if (!panel?.isConnected || !study?.playing) return;
      if (done) {study.at++;study.done=false;}
      else if(step.field&&!typing) study.typing=true;
      else {study.typing=false;study.done=true;}
      lesson();
    },typing?1800:done?4100:3300);
  }
  return {hint,open,start,close};
}
