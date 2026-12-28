function omniMedia(row,value,esc) {
  const { n = '', key = '', id = '', tab = '', index = 0, label = '' } = row;
  const on = row.enabled !== false, choice = esc(String(label)), num = Math.max(0, Number(value) || 0);
  const is = name => key === name;
  const base = body => `<div class="ogm-demo">${body}</div>`;
  const line = (text, extra = '') => `<div class="ogm-line ${extra}">${text}</div>`;
  const tag = text => `<span class="ogm-tag">${text}</span>`;
  const muted = text => `<span class="ogm-mute">${text}</span>`;
  const flow = (left,right) => line(`${left}<span class="ogm-send">→</span>${tag(right)}`);
  const chat = text => line(`<span class="ogm-icon">하</span><div>${text}</div>`);
  const meter = pct => `<span class="ogm-track"><span style="width:${Math.min(100,pct)}%"></span></span>`;
  const scene = '<div class="ogm-sunset"></div>';
  const photo = `<div class="ogm-photo">${scene}</div>`;
  const wave = (name, active = true, level = 85, speed = 1) => {
    const bars = [3,7,12,8,18,11,5,9,6,3,7,16,21,11,7,13,9,5,3,7,14,17,12,9,4,8,12,8,4,3];
    return line(`${active ? 'Ⅱ' : '▶'} ${name}<span class="ogm-wave" style="--ogm-time:${2.8/speed}s">${bars.map(h => `<i style="height:${2+h*level/100}px"></i>`).join('')}</span>`,active && level ? '' : 'ogm-idle');
  };
  const serif = '해가 지기 전에 갈까요?';
  if (tab === '빠른 설정') {
    const setting = (key, enabled = on) => omniMedia({...row, key, tab:'소리', enabled},value,esc);
    const art = (id,n,v=value,enabled=on) => omniVisual({id,n,enabled,index,label}, v,esc);
    switch (n) {
      case '한 번에 고르기': {
        const selected = choice || '그림만';
        const pictures = index===0 || index===2 || index===3, speech = index>0 && index<4;
        return base(line(tag(selected) + '적용 전 미리보기') + chat(serif) + (pictures ? photo : '') + (speech ? wave('하린') : '') + (index===3 ? line('음악 · 효과음 · 뷰어') : ''));
      }
      case '삽화': return base(chat(serif) + (on ? art('', '한 그림에 최대','1') : muted('글만 표시')));
      case '내 시점 (POV)': return art('mixPov','',on ? '100' : '0');
      case '내 시점은': return art('mixPov','');
      case '만화 말풍선': return art('', '그림에 대사 넣기',value,value === 'true');
      case '옴니 뷰어': return on ? setting('emo:enabled') : base(chat(serif));
      case '그림 모드': return base(flow('외형 · 장소 · 동작',value==='true'?'AI가 조합':'Omni가 조합') + line(photo + tag('sunset, smile')));
      case '그림 태그 생성':
        if (value==='keyword') return art('drawKeyword','');
        if (value==='tagger') return omniVisual({id:'whenDraw',index:1,enabled:true},'1',esc);
        return base(flow('메인 모델',value==='places'?'그림 자리 표시':'답장과 태그 작성') + line(photo + tag(value==='places'?'보조 모델이 태깅':'sunset, smile')));
      case '감지할 키워드': return art('drawKeyword','');
      case '퀄리티 향상 프롬프트': return base(flow('작가의 노트',value==='off'?'기존 내용 유지':value==='section'?'구도 · 인물 · 단면도':'구도 · 인물 · 연속성') + line(muted('그림 태그 모델') + photo));
      case '읽는 것': return setting('tts:narration',value==='true');
      case '목소리로 읽는 때': return setting('tts:autoReply',value==='true');
      case '목소리': return setting('tts:enabled');
      case '목소리 고르는 방식': return setting('tts:defaultOnly',value==='default');
      case '배경 음악': return setting('snd:bgmEnabled');
      case '효과음': return setting('snd:sfxEnabled');
      case '효과음 고르는 법': return setting('snd:sfxMatcher');
      case '보조 모델': return base(flow('답장 뒤 태그 요청',value==='custom'?'OpenRouter':choice) + line(photo + tag('sunset, smile')));
      case '모델 이름': return base(flow('OpenRouter','google/gemini-2.5-flash') + line('빈칸일 때 쓰는 모델'));
      case '알아서 고르기': return base(flow('해 질 무렵',value==='off'?'보조 모델 · 낱말':choice) + wave('노을'));
      case '캐릭터 정보 · 목소리 배정': return setting('rst:place');
      case '이 채팅 노트 · 캐릭터 노트': return setting('sto:note');
      case '채팅 그림': return setting('sto:picture');
      case '감정 에셋 · 배경 그림': return setting('sto:sprite');
      case 'NovelAI':
      case 'OpenRouter':
      case 'Fish Audio':
        return base(flow('키 ••••••••',esc(n)) + (n==='NovelAI'?photo:n==='Fish Audio'?wave('하린'):line(tag('보조 모델') + '목소리 · 배경 선택')));
    }
  }
  if (id === 'tint' || is('card.ui_tint')) {
    const palette = {gold:'#e8b84f',coral:'#ff9a6b',rose:'#f08aa6',violet:'#a98bff',sky:'#6cc4f5',green:'#6fd49a'};
    const selected = Object.hasOwn(palette,value) ? palette[value] : Object.values(palette)[index] || palette.gold;
    return base(line(Object.values(palette).map(color=>`<span style="display:block;width:20px;height:20px;border-radius:50%;background:${color};${color===selected?'outline:2px solid var(--text);outline-offset:2px':''}"></span>`).join('')) + `<div style="--accent:${selected};--accent-ink:#191722">${line('<span class="ogm-icon">✓</span>Omni Nexus' + meter(70) + `<span style="background:${selected};color:#191722;border-radius:8px;padding:4px 10px">적용</span>`)}</div>`);
  }
  if (/^sto:(picture|sprite|note)$|^rst:place$/.test(key) || /^sto(Picture|Sprite|Note|Roster)$/.test(id)) {
    const dest = choice || (index ? '따로 저장' : '봇에 저장');
    if (is('sto:picture') || id === 'stoPicture')
      return base(line(`${photo}기존 그림 ${muted('제자리에 유지')}`) + flow(`${photo}새 그림`,dest));
    if (is('sto:sprite') || id === 'stoSprite')
      return base(flow(index ? '봇 에셋 원본 유지' : '그림 파일 올리기',dest) + flow('새 표정 · 배경',dest));
    return base(flow(is('sto:note') || id === 'stoNote' ? '채팅 노트 · 바닷가' : '하린 · 목소리 03',dest)
      + line(index ? '기존 로어북에 원본 유지' : '되돌릴 때 플러그인 사본 정리'));
  }
  if (/scroll_hold$/.test(key) || /읽던 자리 지키기|답장이 끝날 때도/.test(n)) {
    return base(`<div class="ogm-scroll"><div class="${on ? 'ogm-hold' : 'ogm-jump'}">
      <div class="ogm-insert">${is('card.stream_scroll_hold') ? '…하린이 손을 내밀었다.' : photo}</div>
      ${chat(tag('여기서 기다릴게요.'))}${line(muted('파도 소리가 들려왔다.'))}
      </div></div>` + line(on ? '읽던 줄을 그대로 봐요.' : '읽던 줄이 밀릴 수 있어요.'));
  }
  if (tab === '갤러리' || /갤러리 ZIP|고른 그림 ZIP/.test(n)) {
    return base(line(`★ ${photo}${photo}${photo}`) + flow('선택한 그림 2장',/불러오기/.test(n) ? '현재 봇에 복사' : '갤러리 ZIP'));
  }
  if (tab === '관리' || /^ui:backupKeys$|^tts:viewer$/.test(key) || row.k === 'io') {
    if (is('ui:backupKeys') || row.k === 'io')
      return base(flow(esc(n || '모든 설정'),'백업 파일') + line(is('ui:backupKeys') ? (on ? 'API 키 포함 · 공유 주의' : 'API 키 제외') : muted('내보내기  ⇄  불러오기')));
    if (id === 'stoOptimize') return base(flow('저장 기록','압축 · 분할') + line(photo + '그림 원본 유지'));
    if (id === 'stoClean') return base(flow('지운 채팅의 노트','정리 대상') + line(photo + '봇과 그림은 유지'));
    if (/bundle/i.test(key)) return base(flow(choice || '주말용 설정', '설정 묶음') + line('그림 · 소리 · 뷰어'));
    if (/^card\.(progress_toast|toast_anchor|image_done_sound_type)$/.test(key)) {
      const pos = ({tl:'left:4px;top:4px',bl:'left:4px;bottom:4px',tr:'right:4px;top:4px',br:'right:4px;bottom:4px'})[value] || 'top:4px;left:50%;transform:translateX(-50%)';
      return base(`<div class="ogm-notice">${scene}${on ? `<span style="${pos}">${tag(is('card.image_done_sound_type') ? `완성 · ${choice}` : '그리는 중  1 / 2')}</span>` : ''}</div>`);
    }
    if (/inline_chat|picture_favorites|chat_images_folded|image_press_inspect/.test(key)) {
      const width = is('card.inline_chat_scale_pct') ? Math.min(100,num/3) : (is('card.image_press_inspect') && index ? 100 : 58);
      const image = is('card.persist_chat_images_folded') && on ? tag('▸ 그림') : `<div style="width:${width}%">${photo}</div>`;
      const words = chat(serif + (is('card.picture_favorites') && on ? '   ★' : ''));
      return base(value === 'before' ? image + words : words + image);
    }
    if (/inline_msg_fan|legacy_button_input|show_risu_settings_button/.test(key))
      return base((is('card.show_risu_settings_button') ? line('Risu 설정') : chat(serif)) + line(is('card.inline_msg_fan_folded') && on ? tag('⋯') : on || is('card.inline_msg_fan_folded') ? tag('Omni') + '  ✦   ▤   ⚙' : muted('기본 메뉴')));
    if (/viewer|picture_window/.test(key) || n === '창 자리') {
      if (is('card.picture_window')) return base((value === 'alone' ? '' : line(tag('Omni') + '대사　음악')) + (value === 'off' ? photo : line(tag('그림 창') + photo)));
      if (is('card.viewer_minimize_mode')) return base(chat(serif) + line(value === 'bubble' ? tag('✦') : tag('그림') + tag('대사') + tag('음악')));
      const open = !is('card.floating_viewer') || on;
      return base(chat(serif) + (open ? line(tag('Omni') + (is('tts:viewer') && !on ? '' : '대사　음악')) + (is('card.picture_window') && !on ? '' : photo) : ''));
    }
    if (/^theme$|^pcWidth$/.test(id) || is('card.ui_width')) {
      const style = id === 'pcWidth' || is('card.ui_width') ? `width:${[62,75,88,100][index] || 100}%` : value === 'light' ? 'background:#f7f4ed;color:#302620' : value === 'dark' ? 'background:#1b1916;color:#fff' : '';
      return base(`<div class="ogm-panel" style="${style}">${line('Omni Nexus　' + tag(choice))}${line('그림　 목소리　 설정')}</div>`);
    }
    if (is('card.debug_panel')) return base(chat(serif) + (on ? line(tag('기록') + '태깅 → 그림 생성') : ''));
    if (row.k === 'btn') return base(flow(esc(n || '선택한 항목'),choice || '확인'));
    return '';
  }
  if (tab === 'API 연결' || is('tts:engine') || /^(tts:(fish|qwen3|voicevox|irodori|gemini|eleven|jev)\.|snd:(embed\.|elevenKey))/.test(key)) {
    // Never interpolate live credentials, endpoint fields or service account data.
    const route = is('tts:engine') ? choice : /tts:|목소리/.test(key + n) ? '음성 모델' : /효과음|음악|snd:eleven/.test(n + key) ? 'ElevenLabs' : /그림|NovelAI|ComfyUI|nai\.|comfy\./.test(n + key) ? '그림 모델' : /JEV|뜻 비교|embed/.test(n + key) ? '목록에서 선택' : /번역/.test(n) ? '번역' : '모델';
    if (/할당량|한도/.test(n)) return base(line('V5 ' + meter(68) + '68%') + flow('한도 소진',on && /V4/.test(n) ? 'V4로 전환' : '남은 양 0%'));
    if (/목소리 만드는 곳/.test(n) || is('tts:engine')) return base(flow('하린의 대사',choice) + wave('목소리'));
    if (/쓸 곳|NAI 버전/.test(n)) return base(flow('그림 요청',choice) + photo);
    if (/뜻 비교|JEV/.test(n)) return base(flow('고요한 저녁',route) + wave('노을'));
    return base(flow('Omni',route) + line((row.k === 'key' || /key|secret|account/i.test(key)) ? 'API 키　••••••••' : /sel|seg|pct|num/.test(row.k) ? choice : esc(n)) + line(muted('연결 예시') + meter(on ? 100 : 0)));
  }
  if (tab === '뷰어·감정' || tab === '배경' || /^(view:|emo:|sto:popup)/.test(key)) {
    if (/^emo:nude/.test(key)) return base(flow('표정 그림',on ? (is('emo:nudeAll') ? '모든 옷에 적용' : '별도 세트') : '기본 세트'));
    if (/열기/.test(n)) return base(flow(n.includes('☰') ? '☰ 메뉴' : '채팅 버튼', choice) + (index ? photo : ''));
    if (is('sto:popup') && !on) return base(chat('▶　' + serif));
    const size = is('view:textSize') ? [12,14,17,20][index] || 14 : 14;
    const duration = is('view:speed') ? [0,.7,1.65,3][index] || 0 : 1.2;
    const backdrop = !(is('emo:placeBackgrounds') && !on || is('view:bgPick') && value === 'off');
    const person = !(is('emo:enabled') && !on || is('emo:autoGenerate') && !on);
    const edge = is('view:outline') ? `${value.includes('w') ? 'drop-shadow(0 0 2px white)' : ''} ${value.includes('k') ? 'drop-shadow(0 0 3px black)' : ''}` : '';
    const caption = is('view:revealBase64') && !on ? 'risu64 …' : serif;
    const notes = {
      'emo:autoGenerate': on ? '없는 표정 그리기' : '그림 없음',
      'emo:costumes': on ? '교복 · 사복 따로' : '같은 표정 사용',
      'emo:useExisting': on ? '봇 그림 사용' : '봇 그림 제외',
      'emo:dropAccessories': on ? '소품 제외' : '소품 포함',
      'view:stageReach': '대사 뒤 ' + choice,
      'view:placeModule': on ? '장소 · 해안 산책로' : '',
      'view:bgPick': choice, 'emo:bgPreset': choice,
      'sto:popup': '▶ 대사 재생',
    };
    const note = /faceTags\./.test(key) ? esc(n) : Object.hasOwn(notes,key) ? notes[key] : '해안 산책로';
    const pose = is('view:breathe') && on ? 'ogm-breathe' : is('view:bounce') && on ? 'ogm-bounce' : '';
    return base(`<div class="ogm-stage" style="--ogm-blur:${is('view:bgBlur') ? Math.min(num,12) : 0}px">
      ${backdrop ? scene : ''}<span class="ogm-stamp">${note}</span>
      ${person ? `<div class="ogm-person ${pose}" style="filter:${edge || 'none'};${is('emo:autoCutout') && !on ? 'background:#f7eae0' : ''}">${omniMediaActor(key)}</div>` : ''}
      <div class="ogm-caption">${is('view:backTile') && on ? '◀　' : ''}하린
        <div style="animation-duration:${duration}s;font-size:${size}px">${caption}</div>
      </div></div>`);
  }
  if (!/^(소리|목소리|효과음|효과음 낱말|음악)$/.test(tab) && !/^(tts|snd|voc|trm|clip|mrk):/.test(key) && !/목소리|효과음|배경 음악|Fish 주소/.test(n)) return '';
  if (/Mb$/.test(key) || (row.k === 'btn' && /^(목소리|음악)$/.test(n))) {
    const used = is('snd:maxFileMb') ? 12 : /음악/.test(n) ? 61 : 84;
    return base(line(`${used} MB ${meter(num ? 100*used/num : 0)} ${row.k === 'btn' ? '비우기' : choice}`) + line(muted(row.k === 'btn' ? '저장한 소리 정리' : '저장 공간 예시')));
  }
  if (/prefetch|concurrency/.test(key)) return base(wave('첫 대사') + line(muted(is('tts:prefetch') ? '다음 줄 준비' : '동시 요청') + tag(choice) + meter(num*20)));
  if (/^snd:(bgm|duck|crossfade|listBgm|youtube)/.test(key) || tab === '음악' || /배경 음악/.test(n)) {
    if (is('snd:crossfadeMs')) return base(line('노을 → 별빛　' + tag(choice)) + `<div class="ogm-fade" style="--ogm-over:${Math.min(45,num*4.5)}%"><i>노을</i><i>별빛</i></div>`);
    if (is('snd:duck')) return base(line('음악 ' + meter(100)) + line('대사 중 ' + meter(num) + choice) + wave('하린'));
    const playing = !/bgmEnabled|youtubeBgm/.test(key) || on;
    const cue = is('snd:bgmPrompt') && !on ? '' : '[[bgm:노을]]';
    const source = is('snd:bgmBasis') ? [cue, '해가 졌다.', cue + ' 해가 졌다.'][index] : is('snd:bgmMatcher') ? choice : /youtube/.test(key) ? (is('snd:youtubeHidden') && on ? '영상 숨김' : 'YouTube') : cue;
    return base(line(photo + `<div>${muted(source)}<br>해안 산책로</div>`) + wave(is('snd:listBgm') && on ? '별빛' : '노을',playing,is('snd:bgmVolume') ? Math.min(100,num) : 75));
  }
  if (/^(snd:|trm:|clip:|mrk:)/.test(key) || /효과음/.test(tab + n)) {
    const active = !(is('snd:sfxAutoPlay') && value === 'button') && (!/sfxEnabled|listSfx|trm:enabled/.test(key) || on);
    const cue = is('snd:sfxCue') && !on ? '똑똑' : '§똑똑§';
    const source = is('snd:sfxAutoCreate') ? (on ? '새 소리 생성 · ElevenLabs' : '일치하는 소리 없음') : is('snd:sfxMatcher') ? choice : is('snd:sfxStorySpan') ? '앞뒤 ' + choice : is('snd:sfxHint') && on ? '문을 두드리는 소리' : '노크';
    if (is('snd:sfxTrim')) return base(line((on ? '' : muted('무음')) + tag('똑똑') + (on ? '' : muted('무음'))) + wave('노크'));
    if (is('snd:sfxNormalize')) return base(wave('노크',true,on ? 80 : 24) + wave('문 닫힘',true,on ? 80 : 100));
    if (is('snd:sfxFirst')) return base(chat((on ? '▶　⋯　' : '⋯　▶　') + cue));
    if (is('trm:enabled')) return base(flow('똑똑 · 똑똑똑',on ? '노크' : '이 묶음 건너뛰기'));
    return base(chat(`문 너머에서 ${tag(cue)}`) + flow('똑똑',source) + wave(/MaxSec|Duration/.test(key) ? choice : '노크',active && !(is('snd:sfxAutoCreate') && !on),is('snd:sfxVolume') ? Math.min(num,100) : 90));
  }
  if (/skip|omit|exclude/.test(key)) {
    const [part, rest] = ({
      'tts:skipChars':['네', ''],
      'tts:skipSymbolOnly':['…?!',''],
      'tts:omitParenText':['(소곤소곤) ','이리 와요.'],
      'tts:excludeText':['상태창 · 체력 80',''],
      'tts:omitCharacters':['*','조심해요!'],
      'tts:omitRegex':['[안내] ','출발합니다.']
    })[key] || ['…',''];
    const skip = is('tts:skipChars') ? num >= 1 : on;
    return base(chat((skip ? `<s>${part}</s>` : part) + rest) + flow('읽을 말', (skip ? '' : part) + rest || '건너뛰기'));
  }
  if (/^tts:translation/.test(key)) {
    const out = value === 'off' ? '같이 가요.' : value === 'en' ? 'Let’s go together.' : is('tts:translation.provider') || value === 'ja' ? '一緒に行こう。' : choice || '번역문';
    return base(chat('같이 가요.') + wave(out));
  }
  if (/^voc:|autoAssign|selector|assignWithChat|cueEmoji|jevNote|defaultOnly|defaultOverCard/.test(key) || tab === '목소리' || /목소리 바꾸기|옷마다 다른 목소리/.test(n)) {
    const source = is('tts:selector') ? choice : is('tts:assignWithChat') && on ? '하린 + 대화 내용' : is('tts:cueEmoji') && on ? '👩 하린' : '하린';
    const voice = /default/.test(key) && on ? '기본 목소리' : /옷마다/.test(n) && on ? '사복 · 다정한 02' : '차분한 03';
    return base(chat(serif) + flow(source,is('tts:autoAssign') && !on ? '자동 배정 끔' : voice) + wave('미리 듣기'));
  }
  const playing = !/enabled|autoReply|narration$|clickPlay|hoverPlay|illustration/.test(key) || on;
  if (is('tts:narration')) return base(wave('바람이 잦아들었다.',on) + wave('“같이 가요.”'));
  if (is('tts:enabled') && !on) return base(chat(serif));
  if (is('tts:autoReply')) return base(chat('새 답장 · ' + serif) + wave(on ? '자동 재생' : '누르면 재생',on));
  if (is('tts:clickPlay') || is('tts:hoverPlay')) return base(chat(tag(is('tts:clickPlay') ? '▶ 클릭' : '↖ 마우스 올림') + ' ' + serif) + wave(on ? '재생' : '대기',on));
  if (is('tts:rates')) return base(line('배속 ' + ['0.8×','1×','1.2×','1.5×'].map(tag).join('')) + wave('하린'));
  const name = is('tts:hideName') && !on ? '' : '하린 ';
  const tone = is('tts:hideTone') && !on ? '' : '(soft) ';
  const emoji = is('tts:hideEmoji') && !on ? '' : '👩 ';
  const content = is('tts:illustration') ? photo + '말풍선 · 같이 가요!' : /narration/i.test(key) ? '바람이 잦아들었다.' : is('tts:inlineTags') && on ? '저기… (laugh) 봐요!' : serif;
  if (is('tts:bareQuote')) return base(line(muted('나레이션 끔')) + wave('“같이 가요.”', value === 'always'));
  if (/toneAccent|tts:tone$/.test(key)) return base(flow('Fish', ({off:'지시 없음', ja:'japanese tone', ko:'korean tone', en:'english tone', auto:'번역 언어에 맞춤'})[value] || 'soft tone') + wave(serif));
  if (is('tts:thoughtEcho')) return base(chat('‘들렸을까?’') + line('들렸을까' + Array.from({length:Math.min(index,3)},(_,i)=>`<span style="opacity:${.75-.2*i}">…까</span>`).join('')));
  const rate = is('tts:rate') ? Math.min(4,Math.max(.5,num)) : 1;
  const level = /volume/i.test(key) ? Math.min(100,num) : 80;
  return base(chat(`${muted(emoji + name + tone)}${is('tts:toast') && on ? tag('소리 준비 중') : ''}<br>${is('tts:controlGutter') && on ? '▶　' : ''}${playing ? tag(content) : content}`)
    + wave(is('tts:rate') || /volume/i.test(key) ? choice : '대사',playing,level,rate)
    + (is('tts:continuous') ? wave('다음 줄',on) : /normalize/.test(key) ? wave('작은 소리',true,on ? 80 : 20) : ''));
}

function omniMediaHint(row) {
  const {key = '', n = '', tab = '', k = ''} = row;
  if (tab === '빠른 설정' || /^qs[A-Z]/.test(row.id || '') || /^qs:/.test(key)) {
    const quickHints = {
      '한 번에 고르기':'여러 기능을 한꺼번에 골라 두고 적용 전에 확인해요.',
      '삽화':'답장의 장면을 그림으로 만들어 채팅에 붙여요.',
      '내 시점 (POV)':'내 눈으로 보듯 손이나 발만 화면에 들어오는 장면을 섞어요.',
      '옴니 뷰어':'장소 배경과 인물 표정을 대사에 맞춰 보여 줘요.',
      '그림 모드':'기본은 Omni가, Lite는 AI가 그림 태그를 조합해요.',
      '그림 태그 생성':'답장 도중이나 끝난 뒤에 어느 모델이 그림 태그를 쓸지 정해요.',
      '감지할 키워드':'첫 키워드 앞까지만 읽고 그림을 준비해요.',
      '내 시점은':'만화 컷까지 포함해 내 시점으로 그릴 장면의 비율을 정해요.',
      '만화 말풍선':'만화에 대사를 넣을지 정해요.',
      '퀄리티 향상 프롬프트':'그림 태그를 만들 때 쓸 작가의 노트를 골라요.',
      '읽는 것':'목소리로 대사만 읽거나 장면 설명까지 읽어요.',
      '목소리로 읽는 때':'새 답장을 바로 읽거나 ▶를 누를 때만 읽어요.',
      '목소리':'인물별 목소리로 대사를 읽어 줘요.',
      '배경 음악':'장면에 어울리는 음악을 재생해요.',
      '효과음':'답장 속 소리 낱말에 맞춰 효과음을 재생해요.',
      '효과음 고르는 법':'글자나 앞뒤 문맥으로 어울리는 효과음을 찾아요.',
      '보조 모델':'태그 작성과 캐릭터 등록 같은 추가 작업을 맡겨요.',
      '모델 이름':'OpenRouter에서 사용할 보조 모델의 이름을 적어요.',
      '알아서 고르기':'인물의 목소리나 장면의 배경과 곡을 고를 방법이에요.',
      '캐릭터 정보 · 목소리 배정':'인물별 외형과 목소리 정보를 저장할 곳을 정해요.',
      '이 채팅 노트 · 캐릭터 노트':'채팅별 메모와 인물별 노트를 저장할 곳을 골라요.',
      '채팅 그림':'앞으로 그릴 그림의 저장 위치만 바꿔요.',
      '감정 에셋 · 배경 그림':'표정과 배경을 저장할 곳을 정하고 기존 그림도 옮길 수 있어요.',
      'NovelAI':'삽화와 뷰어용 그림을 만들 때 쓸 NovelAI 키예요.',
      'OpenRouter':'직접 고른 보조 모델이나 JEV, 임베딩을 쓸 때 필요해요.',
      'Fish Audio':'대사를 음성으로 바꾸는 Fish Audio 키예요.',
    };
    if (Object.hasOwn(quickHints,n)) return quickHints[n];
  }
  const hints = {
    'tts:enabled':'채팅의 대사를 캐릭터별 목소리로 읽어요.',
    'tts:rate':'배속이 높을수록 한 줄을 더 빨리 읽어요.',
    'tts:volume':'대사를 읽는 목소리의 크기를 조절해요.',
    'tts:narrationVolume':'상황을 설명하는 나레이션의 음량만 조절해요.',
    'tts:clickPlay':'채팅의 ▶를 누르면 그 줄을 읽어요.',
    'tts:skipSymbolOnly':'글자 없이 …, ?! 같은 기호만 있는 줄은 건너뛰어요.',
    'tts:jevNote':'JEV가 새 인물의 목소리를 고를 때 참고할 내용을 적어요.',
    'tts:translation.language':'대사를 어떤 언어로 바꿔 읽을지 골라요.',
    'tts:toast':'목소리를 준비하는 동안 진행 상황을 알려 줘요.',
    'tts:cacheMb':'한번 만든 목소리를 다시 쓰기 위해 저장할 공간이에요.',
    'snd:bgmEnabled':'장면에 어울리는 음악을 대사 뒤에 깔아요.',
    'snd:bgmVolume':'배경 음악의 평소 음량을 정해요.',
    'snd:bgmCacheMb':'다시 재생할 음악을 얼마까지 저장할지 정해요.',
    'snd:maxFileMb':'소리 파일 하나에 허용할 최대 용량이에요.',
    'snd:sfxEnabled':'똑똑 같은 소리 낱말에 맞춰 효과음을 재생해요.',
    'snd:sfxVolume':'노크나 발소리 같은 효과음의 크기를 조절해요.',
    'snd:sfxDuration':'새로 만들 효과음의 길이를 초 단위로 정해요.',
    'snd:youtubeHidden':'유튜브 음악을 재생하면서 영상 창은 숨겨요.',
    'view:textSize':'뷰어 아래 대사 창의 글씨 크기를 바꿔요.',
    'view:speed':'대사가 한 글자씩 나타나는 속도를 바꿔요.',
    'view:breathe':'인물이 숨을 쉬듯 천천히 움직여요.',
    'view:bounce':'인물이 말할 때 살짝 뛰어올라요.',
    'view:bgBlur':'배경만 흐리게 해서 인물과 대사를 더 또렷하게 보여 줘요.',
    'emo:dropAccessories':'표정 그림을 그릴 때 무기와 소품을 나타내는 태그를 빼요.',
    'emo:bgPrefix':'새 배경을 그릴 때 장면 설명 앞에 붙일 태그예요.',
    'card.ui_width':'PC에서 설정 창이 차지하는 가로 폭을 바꿔요.',
    'card.inline_chat_scale_pct':'채팅에 붙인 그림이 보이는 크기를 바꿔요.',
    'card.inline_chat_text_side':'답장 글 앞이나 뒤에 그림을 붙여요.',
    'card.toast_anchor':'그림 진행 알림을 띄울 화면 위치를 정해요.',
    'card.image_done_sound_type':'그림이 완성됐을 때 울릴 알림음을 골라요.',
    'card.show_risu_settings_button':'Risu 설정에서 바로 Omni를 열 수 있어요.',
    'card.inline_msg_fan_folded':'메시지 버튼 줄을 처음엔 접어서 보여 줘요.',
    'ui:bundleName':'나중에 설정 묶음을 찾기 쉽게 이름을 붙여요.',
  };
  if (Object.hasOwn(hints,key)) return hints[key];
  if (k === 'io') return `${n || '설정'} 항목을 파일로 내보내거나 다시 불러와요.`;
  if (!/^(소리|목소리|음악|효과음|효과음 낱말|뷰어·감정|배경|관리|API 연결|갤러리)$/.test(tab) && !/^(tts|snd|emo|voc|trm|clip|view):/.test(key)) return '';
  if (k === 'key') return '선택한 서비스에서 발급받은 인증 키를 넣어요.';
  if (/^emo:faceTags/.test(key)) return '이 표정을 그릴 때 모델에 보낼 묘사예요.';
  if (/\.url$|\.endpoint$/.test(key)) return '요청을 보낼 서버 주소를 적어요.';
  if (/\.model$/.test(key)) return '연결한 서비스에서 사용할 모델을 정해요.';
  if (/\.voice$/.test(key)) return '이 서비스에서 사용할 목소리를 골라요.';
  const names = {
    '밝기':'설정 창을 밝게 보거나 어둡게 볼 수 있어요.',
    '색':'설정 창의 버튼과 선택 표시 색을 바꿔요.',
    '창 자리':'화면 밖으로 나간 창을 다시 찾을 때 써요.',
    '기록':'문제가 생긴 시점의 처리 과정을 확인해요.',
    '업데이트 내역':'버전마다 달라진 내용을 확인해요.',
    '목소리 연결':'선택한 음성 서비스에 필요한 키나 서버 주소를 설정해요.',
    '번역 연결':'대사를 읽기 전에 번역할 서비스의 연결 정보를 설정해요.',
    'NovelAI':'NovelAI에서 그림을 만드는 데 필요한 연결 정보를 설정해요.',
    'ComfyUI':'그림을 만들 ComfyUI 서버와 워크플로를 설정해요.',
    'JEV':'목록에서 어울리는 항목을 고르는 모델을 연결해요.',
    '뜻 비교':'표현이 달라도 뜻이 가까운 항목을 찾도록 임베딩 모델을 연결해요.',
    'V5 할당량':'NovelAI에서 남은 V5 사용량을 확인해요.',
    '효과음 표시 모양':'소리 낱말의 앞뒤에 붙일 기호를 정해요.',
    '낱말 → 효과음':'똑똑, 똑똑똑처럼 같은 소리로 재생할 낱말을 묶어요.',
    '이 봇 감정 에셋':'현재 봇에서 사용하는 표정 그림을 비워요.',
    '감정 에셋 만들기':'캐릭터를 골라 표정별 그림을 만들어요.',
    '고른 그림 ZIP으로':'갤러리에서 선택한 그림만 묶어서 저장해요.',
    '갤러리 ZIP 불러오기':'저장했던 그림 묶음을 현재 봇으로 복사해요.',
  };
  if (Object.hasOwn(names,n)) return names[n];
  if (tab === '소리' && k === 'btn' && /^(음악|목소리)$/.test(n)) return `재생을 위해 임시로 저장한 ${n} 파일을 비워요.`;
  return '';
}

function omniMediaActor(key) {
  const sad = /sad|cry|angry|disgust|scared|tired/.test(key);
  const happy = /laugh|happy|love/.test(key);
  return `<svg viewBox="0 0 120 135" width="120" height="135" aria-hidden="true">
    <path fill="#342849" d="M15 121Q20 91 16 55C9 -10 106 -17 104 53Q102 86 115 120Z"/>
    <path fill="#95cadd" d="M4 135Q7 89 61 90Q114 89 119 135"/>
    <path fill="#fff2e8" d="M38 92L59 121L83 92L65 88L59 96L52 88Z"/>
    <path fill="#ffddc9" d="M26 53Q25 29 58 22Q97 20 95 54C95 104 28 102 26 53"/>
    <path fill="#493857" d="M19 57Q14 7 57 6Q104 4 99 60Q78 50 68 22L64 43L58 29Q46 48 19 57"/>
    <path stroke="#f9c584" stroke-width="3" d="M83 29L95 19M87 34L99 24"/>
    <path stroke="#39294a" stroke-width="4" fill="none" stroke-linecap="round" d="${happy ? 'M36 61Q41 51 47 61M71 61Q76 51 82 61' : 'M42 56V62M77 56V62'}"/>
    <path stroke="#b25456" stroke-width="2" fill="none" d="M53 74Q59 ${sad ? 66 : 81} 66 74"/>
    <path stroke="#ffab9e" stroke-width="4" d="M31 68H43M76 68H88"/>
    <path fill="#ffaf80" d="M60 113L46 105V120L60 115L74 120V105Z"/>
  </svg>`;
}

function omniMediaCss() {
  return `
.og-root .ogm-demo{background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:14px;padding:10px;font-size:13px;line-height:1.55;word-break:keep-all;overflow-wrap:anywhere;overflow:hidden}
.og-root .ogm-line{display:flex;align-items:center;gap:9px;min-height:30px;padding:4px 2px}
.og-root .ogm-line>div{min-width:0}
.og-root .ogm-tag,.og-root .ogm-icon{display:inline-block;border-radius:8px;background:color-mix(in srgb,var(--accent) 15%,var(--panel));color:var(--accent-text);padding:3px 8px;font-weight:650}
.og-root .ogm-icon{background:var(--accent);color:var(--accent-ink);border-radius:50%;flex:none}
.og-root .ogm-mute,.og-root .ogm-idle,.og-root .ogm-demo s{color:var(--mute);font-size:12px}
.og-root .ogm-send{animation:ogmSend .9s ease-out both;color:var(--accent-text)}
.og-root .ogm-track,.og-root .ogm-wave{flex:1;min-width:36px}
.og-root .ogm-track{height:7px;border-radius:10px;background:var(--panel-2);overflow:hidden}
.og-root .ogm-track>span{display:block;height:100%;background:var(--accent);transform-origin:left;animation:ogmFill 1s ease-out both}
.og-root .ogm-wave{position:relative;display:flex;align-items:center;justify-content:space-between;height:26px;color:var(--accent);animation:ogmPlay var(--ogm-time) linear both}
.og-root .ogm-idle .ogm-wave{animation:none;color:var(--line)}
.og-root .ogm-wave i{width:2%;background:currentColor;border-radius:6px}
.og-root .ogm-photo,.og-root .ogm-stage,.og-root .ogm-notice,.og-root .ogm-scroll{position:relative;overflow:hidden;border-radius:10px}
.og-root .ogm-photo{flex:1;max-width:100%;height:68px;min-width:38px}
.og-root .ogm-photo:nth-child(2){filter:hue-rotate(40deg)}
.og-root .ogm-photo:nth-child(3){filter:hue-rotate(-30deg)}
.og-root .ogm-sunset{position:absolute;inset:-2px;filter:blur(var(--ogm-blur,0));background:radial-gradient(circle at 72% 49%,#fff6bf 0 7%,transparent 7.5%),linear-gradient(#656bb2,#ef9f95 47%,#ffd194 62%,#866e9b 63%,#304674)}
.og-root .ogm-sunset:after{content:'';position:absolute;inset:0;background:#34325b;clip-path:polygon(0 32%,20% 54%,30% 49%,46% 64%,0 69%,0 100%,100% 100%,100% 48%,88% 56%,81% 66%,100% 69%,100% 86%,0 94%)}
.og-root .ogm-stage{height:194px;background:#1b1923;color:#fff}
.og-root .ogm-stamp,.og-root .ogm-caption{position:absolute;left:7px;background:#171326df;padding:4px 9px;border-radius:7px;font-size:11px}
.og-root .ogm-stamp{top:7px}
.og-root .ogm-stamp:empty{display:none}
.og-root .ogm-caption{bottom:7px;right:7px;color:#ffe1aa}
.og-root .ogm-caption>div{color:white;animation:ogmPlay 1s steps(15) both}
.og-root .ogm-person{position:absolute;bottom:36px;left:calc(50% - 60px);transform-origin:bottom}
.og-root .ogm-breathe{animation:ogmBreathe 1.2s ease-in-out alternate 4}
.og-root .ogm-bounce{animation:ogmJump .5s ease-in-out alternate 2}
.og-root .ogm-notice{height:110px}
.og-root .ogm-notice>span{position:absolute;white-space:nowrap}
.og-root .ogm-panel{margin:auto;padding:7px;border:1px solid var(--line);border-radius:10px}
.og-root .ogm-scroll{height:128px}
.og-root .ogm-insert{height:54px;overflow:hidden}
.og-root .ogm-hold .ogm-insert{animation:ogmPlay .8s .4s both}
.og-root .ogm-jump .ogm-insert{animation:ogmInsert .8s .4s both}
.og-root .ogm-fade{display:grid;grid-template-columns:100%;gap:4px}
.og-root .ogm-fade i{width:calc(50% + var(--ogm-over));border-radius:5px;background:var(--accent);color:var(--accent-ink);padding:4px;animation:ogmPlay .9s both;font-style:normal}
.og-root .ogm-fade i+i{justify-self:end;text-align:right;background:#90bbaa;color:#10231c}
@keyframes ogmSend{from{transform:translateX(-7px);opacity:0}}
@keyframes ogmPlay{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0)}}
@keyframes ogmFill{from{transform:scaleX(0)}}
@keyframes ogmBreathe{to{transform:scaleY(1.05)}}
@keyframes ogmJump{to{transform:translateY(-18px)}}
@keyframes ogmInsert{from{height:0}}
@media(prefers-reduced-motion:reduce){.og-root .ogm-demo *{animation:none!important}}
`;
}
