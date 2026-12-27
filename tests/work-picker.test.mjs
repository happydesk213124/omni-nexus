import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { chromium } from 'playwright';

for(const inSheet of [true,false])test((inSheet?'목록 화면':'하단 팝업')+' 원작 검색은 노트와 분리하고 창을 닫을 때까지 작품과 인물 선택을 유지한다', async () => {
  const bundle = await build({
    stdin:{contents:"export * from './src/ui2/work-picker';export {saveWorkAccess} from './src/storage/work-local';",resolveDir:process.cwd(),loader:'ts'}, bundle:true, write:false, format:'iife', globalName:'Picker',
    plugins:[{name:'picker-fixtures',setup(b){
      b.onLoad({filter:/storage[\\/]works\.ts$/},()=>({contents:
        'export const worksReady=async()=>true,workIndex=async()=>[["a","첫 작품",1,0,0],["b","둘째",1,0,0],["c","셋째",1,0,0]],'+
        'workPeople=async()=>{window.lookups++;return [["rin_a","a","린","","",3],["rin_a_(goth)","a","린","","",2],["rin_a_(idol)","a","린","","",1],["rin_b","b","린","","",2],["rin_c","c","린","","",1]];},'+
        'installWorks=null,removeWorks=null,vectorBlock=null,likelyShards=null;'}));
      b.onLoad({filter:/services[\\/]work-cast\.ts$/},()=>({contents:
        'export const originalWorks=async(s,b)=>[...s?["a","b"]:[],...b?["b","c"]:[]],useAutoWorks=null,setAutoWorks=null,useAutoPosts=null,setAutoPosts=null;'}));
      b.onLoad({filter:/services[\\/]work-import\.ts$/},()=>({contents:`
        export const workUnderwear=()=>false,reviewTargets=async(s,r)=>r;
        export async function importFields(p,o){return {fields:o.reviewed.get(p[0])};}
        export async function fillMissing(p,fields){window.beforeAI={...fields};fields.attire="blue coat";window.ai=(window.ai||0)+1;}
        export async function importWorks(s,r,o){
          window.savedPhoto=o.pictures.get(r[0][0])?.type;
          window.savedFields=o.reviewed.get(r[0][0]);o.saved.add(r[0][0]);return "ok";
        }`}));
      b.onLoad({filter:/providers[\\/]works\.ts$/},()=>({contents:
        'export const workPortrait=async()=>{window.photoReads=(window.photoReads||0)+1;return new Blob([Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aFW0AAAAASUVORK5CYII="),c=>c.charCodeAt(0))],{type:"image/png"})},'+
        'workPosts=async(tag,signal,family,photos)=>{if(tag==="rin_a")window.rinReads=(window.rinReads||0)+1;if(tag==="rin_c")window.fallbackPhotos=photos;if(family)window.loadedFamily=family;if(tag.includes("idol"))throw Error("API 요청 실패 (403)");return [{tags:tag==="rin_c"?["blue eyes","white shirt"]:["blue eyes"]},...photos?[{previewOnly:true,tags:["red hair"]}]:[]]},voyageQueries=null;'}));
      b.onLoad({filter:/storage[\\/]sound-store\.ts$/},()=>({contents:'export const loadSoundData=null;'}));
    }}]
  });
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  try{
    const page=await browser.newPage();
    page.setDefaultTimeout(4000);
    await page.addScriptTag({content:bundle.outputFiles[0].text});
    await page.evaluate(inSheet=>{
      const storage=new Map();
      window.risuai={getLocalPluginStorage:async()=>({getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)})};
      window.lookups=0;
      const root=document.body.attachShadow({mode:'open'});
      root.innerHTML='<div class="u2body"></div>';
      const sheet=inSheet?document.createElement('section'):undefined;
      if(sheet){
        sheet.innerHTML='<header><button data-close="sheet">닫기</button></header><div class="body"></div>';
        root.querySelector('.u2body').append(sheet);
      }
      window.reopen=()=>{
        if(sheet&&!sheet.querySelector('.body'))sheet.insertAdjacentHTML('beforeend','<div class="body"></div>');
        window.view=Picker.openWorks(root,{redraw(){},toast(msg){window.notice=msg;}}, {
          scope:'chat',label:'이 채팅',sessionId:'s',characterId:'bot',changed(){window.refresh=true;}
        },sheet);
      };
      window.reopen();
    },inSheet);
    assert.equal(await page.locator('dialog.on-person').count(),inSheet?0:1);
    const panel=page.locator('.on-person'),query=panel.getByRole('textbox');
    const names=()=>panel.locator('.on-item small').allTextContents();
    await query.waitFor();
    assert.equal(await panel.locator('.on-series-chip').count(),0);
    assert.equal(await panel.locator('.on-link-bot').count(),1,'작품 찾기 옆에 노트 연결 토글');
    assert.deepEqual(await names(),[]);
    await panel.getByText('작품 찾기',{exact:true}).click();
    const works=page.locator('dialog.on-popup:not(.on-person)');
    for(const key of ['a','b'])await works.locator('[data-key='+key+']').click();
    await works.locator('.on-apply').click();
    await panel.locator('[data-key=rin_b]').waitFor();
    assert.equal(await query.count(),1);
    await query.fill('린');
    await panel.locator('[data-filter=a]').click();
    await panel.locator('[data-key=rin_a]').click();
    assert.deepEqual(await names(),['rin_a']);
    await panel.locator('[data-filter=a]').click();
    await panel.locator('[data-key=rin_b]').waitFor();
    assert.deepEqual(await names(),['rin_a','rin_b']);
    await panel.locator('.on-all').click();
    assert.equal(await panel.locator('.on-reset').textContent(),'전체 지우기 2');
    await panel.locator('[data-filter=b]').click();
    await panel.locator('.on-item[data-key=rin_b]').waitFor();
    assert.equal(await panel.locator('.on-all').textContent(),'전체 해제');
    await panel.locator('.on-all').click();
    assert.deepEqual(await panel.locator('.on-pending .on-chip').evaluateAll(els=>els.map(e=>e.dataset.key)),['rin_a']);
    await panel.locator('.on-reset').click();
    assert.equal(await panel.locator('.on-pending .on-chip').count(),0);
    assert(await panel.locator('.on-apply').isDisabled());
    await panel.locator('[data-filter=a]').click();
    await panel.locator('.on-item[data-key=rin_a]').click();
    await panel.getByText('작품 찾기',{exact:true}).click();
    await works.locator('[data-key=c]').click();
    await works.locator('.on-apply').click();
    await panel.locator('[data-key=rin_c]').waitFor();
    assert.equal(await query.inputValue(),'린');
    for(const tag of ['a','b','c'])await panel.locator('[data-remove='+tag+']').click();
    assert.deepEqual(await names(),[]);
    const warning=page.getByRole('dialog',{name:'모든 작품에서 찾을까요?'});
    assert.equal(await warning.count(),0);
    const before=await page.evaluate(()=>window.lookups);
    await query.press('Enter');
    await warning.getByRole('checkbox').check();
    await warning.getByRole('button',{name:'취소'}).click();
    assert.equal(await page.evaluate(()=>window.lookups),before);
    assert.equal(await query.inputValue(),'린');
    await panel.locator('.on-search').click();
    await warning.getByRole('checkbox').check();
    await warning.getByRole('button',{name:'전체 검색'}).click();
    await panel.locator('[data-key=rin_a][aria-pressed=true]').waitFor();
    assert.deepEqual(await names(),['rin_a','rin_b','rin_c']);
    const link=panel.locator('.on-tag-link[data-tag=rin_b]');
    for(const [site,host] of [['safe','safebooru.donmai.us'],['dan','danbooru.donmai.us'],['gel','gelbooru.com']]){
      await page.evaluate(site=>Picker.saveWorkAccess({site,danKey:'private',gelKey:'private'}),site);
      await panel.locator('.on-search').click();
      await panel.locator('.on-tag-link[href*="'+host+'"]').first().waitFor();
      const url=new URL(await link.getAttribute('href'));
      assert.equal(url.hostname,host);
      assert.equal(url.searchParams.get('tags'),'rin_b');
      assert.equal(url.href.includes('private'),false);
      assert.equal(await link.getAttribute('target'),'_blank');
    }
    await link.evaluate(el=>el.addEventListener('click',e=>e.preventDefault(),{once:true}));
    await link.click();
    assert.match(await page.evaluate(()=>window.notice),/휠 클릭/);
    assert.equal(await panel.locator('.on-pending .on-chip').count(),1);
    assert.match(await panel.locator('.on-series').textContent(),/정확한 작품 태그.*작품 찾기/);
    await panel.locator('.on-clear').click();
    assert.deepEqual(await names(),[]);
    assert.equal(await panel.locator('.on-pending [data-key=rin_a]').count(),1);
    await panel.getByText('작품 찾기',{exact:true}).click();
    await works.locator('[data-key=c]').click();
    await works.locator('.on-apply').click();
    await panel.locator('.on-series-chip').waitFor();
    await panel.locator('.on-photo').check();
    await panel.locator('.on-copy').check();
    await panel.locator('.on-posts').check();
    await panel.locator('.on-fill').check();
    await panel.locator('.on-apply').click();
    const review=page.locator('.on-review');
    await review.waitFor();
    assert.equal(await page.locator('.on-ask').count(),0);
    const css=readFileSync('docs/ui-2.0-shell.html','utf8').split('<style>')[1].split('</style>')[0]+readFileSync('src/ui2/work-style.ts','utf8').split('`')[1];
    await review.evaluate((el,text)=>{
      const style=document.createElement('style');style.textContent=text;
      el.getRootNode().append(style);
    },css);
    for(const width of [320,390,1190]){
      await page.setViewportSize({width,height:650});
      await review.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
      const box=await review.locator('.body').first().boundingBox();
      assert(box.height>95,'확인창 본문이 보이지 않음 '+box.height);
    }
    await review.evaluate(el=>{
      const line=el.querySelector('.on-review-tile');
      for(let i=0;i<35;i++)line.after(line.cloneNode(true));
    });
    assert(await review.locator('.body').first().evaluate(el=>el.clientHeight>95&&el.scrollHeight>el.clientHeight));
    assert(await review.locator('footer').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1));
    await review.evaluate(el=>el.querySelectorAll('.on-review-tile:not(:first-child)').forEach(tile=>tile.remove()));
    assert.match(await review.innerText(),/외형 · 의상 없음/);
    assert.equal(await review.locator('.posts-one').getAttribute('aria-pressed'),'true');
    await review.locator('.posts-one').click();
    assert.equal(await review.locator('.posts').getAttribute('aria-pressed'),'false');
    await review.locator('.posts').click();
    assert.equal(await review.locator('.photo-one').getAttribute('aria-pressed'),'true');
    assert.equal(await review.locator('.ai-one').getAttribute('aria-pressed'),'true');
    await review.locator('.photos').click();
    assert.equal(await review.locator('.photo-one').getAttribute('aria-pressed'),'false');
    await review.locator('.photo-one').click();
    assert.equal(await page.evaluate(()=>window.ai),undefined);
    await review.locator('.confirm').click();
    await review.getByText('AI 보완됨').waitFor();
    await review.locator('.review-open').click();
    assert.equal(await review.locator('[name=attire]').inputValue(),'blue coat');
    await review.locator('[name=attire]').fill('white coat');
    await review.locator('.confirm').click();
    await review.locator('.cancel').click();
    await review.waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>window.savedFields),undefined);
    await panel.locator('.on-apply').click();
    await review.locator('.confirm').click();
    await page.waitForFunction(()=>window.refresh);
    assert.equal(await page.evaluate(()=>window.ai),1);
    assert.equal(await page.evaluate(()=>window.savedFields.attire),'white coat');
    assert.equal(await panel.locator('.on-series-chip').count(),1);
    assert.equal(await panel.locator('.on-pending .on-chip').count(),0);
    assert.equal(await page.evaluate(()=>window.savedPhoto),'image/png');
    assert.equal(await page.evaluate(()=>window.beforeAI.eye_color),'blue eyes');
    assert.ok(!await page.evaluate(()=>window.beforeAI.hair_color));
    const firstReads=await page.evaluate(()=>window.rinReads);
    await panel.locator('.on-link-bot').check();
    await panel.locator('.on-link-chat').check();
    await panel.getByText('전체 삭제 3').waitFor();
    await page.setViewportSize({width:320,height:680});
    const geometry=()=>panel.evaluate(el=>{
      const box=s=>el.querySelector(s).getBoundingClientRect();
      const clear=box('.on-clear-series'),rail=box('.on-series'),more=box('.on-more');
      return {oneLine:clear.right<=rail.left&&rail.right<=more.left&&Math.abs(clear.top-rail.top)<3&&Math.abs(more.top-rail.top)<3,
        anchor:[clear.left,clear.top,more.left,more.top],height:rail.height};
    });
    const compact=await geometry();
    assert(compact.oneLine,'작품 삭제·칩·펼치기는 한 줄');
    await panel.locator('.on-more').click();
    assert.equal(await panel.locator('.on-more').getAttribute('aria-expanded'),'true');
    const expanded=await geometry();
    assert.deepEqual(expanded.anchor,compact.anchor);
    assert(expanded.height>compact.height);
    await panel.locator('.on-clear-series').click();
    assert.equal(await panel.locator('.on-series-chip').count(),0);
    await page.evaluate(()=>{window.view.dispose();window.reopen();});
    await query.waitFor();
    await panel.getByText('전체 삭제 3').waitFor();
    for(const key of ['photo','copy','posts','fill','link-bot','link-chat'])assert(await panel.locator('.on-'+key).isChecked());
    await panel.locator('.on-clear-series').click();
    assert.equal(await panel.locator('.on-series-chip,.on-pending .on-chip').count(),0);
    await query.fill('린');
    await query.press('Enter');
    await panel.locator('[data-key=rin_b]').waitFor();
    assert.equal(await warning.count(),0);
    await panel.locator('.on-photo').check();
    await panel.locator('.on-item[data-key=rin_a] img.on-picture').waitFor();
    assert.equal(await page.evaluate(()=>window.rinReads),firstReads,'검색창을 다시 열어도 같은 사진은 게시물부터 재조회하지 않음');
    await page.evaluate(()=>Picker.saveWorkAccess({global:'block'}));
    const previous=await page.evaluate(()=>window.lookups);
    await query.press('Enter');
    await page.waitForFunction(()=>window.notice?.includes('먼저 작품'));
    assert.equal(await page.evaluate(()=>window.lookups),previous);
    assert.equal(await warning.count(),0);
    if(inSheet){
      const app=await browser.newPage({viewport:{width:390,height:650}});
      app.setDefaultTimeout(4000);
      await app.addScriptTag({content:bundle.outputFiles[0].text});
      await app.evaluate(()=>{
        window.lookups=0;
        window.SHELL_API={};
        window.SHELL_HOOKS={mountCharacterWorks:sheet=>Picker.openWorks(document,SHELL_API,{scope:'chat',label:'이 채팅',changed(){}},sheet)};
      });
      await app.setContent(readFileSync('docs/ui-2.0-shell.html','utf8'));
      await app.addStyleTag({content:readFileSync('src/ui2/work-style.ts','utf8').split('`')[1]});
      await app.evaluate(()=>{
        document.body.classList.add('u2body');
        SHELL_API.openSheet('charWorks','원작 캐릭터 가져오기');
      });
      const sheet=app.locator('#sheet');
      await sheet.locator('.on-select').click();
      await app.locator('dialog [data-key=a]').click();
      await app.locator('dialog .on-apply').click();
      await sheet.locator('#on-keyword').fill('린');
      assert.equal(await sheet.locator('.on-person-tile').count(),1);
      const shape=()=>sheet.locator('.on-person-tile').evaluate(tile=>[tile.offsetWidth,tile.offsetHeight,getComputedStyle(tile.parentElement).gridTemplateColumns]);
      const firstShape=await shape();
      assert.equal(await app.evaluate(()=>window.photoReads),undefined);
      await sheet.locator('.on-photo').check();
      await sheet.locator('.on-copy').check();
      await sheet.locator('.on-posts').check();
      await sheet.locator('.on-fill').check();
      await sheet.locator('img.on-picture').waitFor();
      assert.deepEqual(await shape(),firstShape);
      assert.equal(await sheet.locator('.on-tools:not(.on-links) label').first().innerText(),'사진으로 미리보기');
      assert.deepEqual(await app.evaluate(()=>window.loadedFamily),{base:'rin_a',variants:['rin_a_(goth)','rin_a_(idol)']});
      for(const width of [320,390,1024]){
        await app.setViewportSize({width,height:650});
        const controls=await sheet.locator('.on-tools:not(.on-links) input').evaluateAll(inputs=>inputs.map(el=>{
          const r=el.getBoundingClientRect(),label=el.closest('label');
          return r.height>=38&&r.width>=76&&label.scrollWidth<=label.clientWidth+1&&r.right<=innerWidth+1;
        }));
        assert.deepEqual(controls,[true,true,true,true],'버튼 전체를 누를 수 있어야 함 · '+width);
        const widths=await sheet.locator('.on-tools .qtog.on').evaluateAll(items=>items.map(item=>item.getBoundingClientRect().width));
        assert.equal(widths.length,4);
        assert.ok(Math.max(...widths)-Math.min(...widths)<1);
        const geometry=await sheet.locator('.on-person-tile').evaluate(wrap=>{
          const image=wrap.querySelector('img').getBoundingClientRect();
          const tools=['.on-caption','.on-tag-copy','.on-hanger','.on-tick','.on-tag-link'].map(s=>wrap.querySelector(s).getBoundingClientRect());
          return image.width>80&&image.height<=image.width*1.35&&tools.every(r=>r.width>0&&r.left>=image.left-1&&r.right<=image.right+1&&r.bottom<=image.bottom+1&&r.top>=image.top-1)
            &&tools[0].bottom<=tools[1].top&&tools[2].right<=tools[1].left
            &&tools[4].bottom<=tools[1].top&&tools[4].left>=tools[0].right&&tools[4].top>=tools[3].bottom;
        });
        assert(geometry,'타일 안의 제목과 버튼 위치 · '+width);
      }
      await app.setViewportSize({width:390,height:650});
      await app.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text;}}}));
      await sheet.locator('.on-tag-copy').click();
      assert.equal(await app.evaluate(()=>window.copied),'rin_a');
      assert.equal(await sheet.locator('.on-item[aria-pressed=true]').count(),0);
      await sheet.locator('.on-hanger').click();
      const closet=app.locator('dialog.on-closet');
      await closet.waitFor();
      assert.equal(await closet.locator('.closet-entry').count(),3);
      const outfitLink=closet.locator('.on-tag-link[data-tag="rin_a_(goth)"]');
      assert.equal(new URL(await outfitLink.getAttribute('href')).searchParams.get('tags'),'rin_a_(goth)');
      await closet.getByText('API 오류 403',{exact:true}).waitFor();
      assert.equal(await closet.locator('.pic:not(.word)').count(),2);
      const photoReads=await app.evaluate(()=>window.photoReads);
      await closet.getByText('취소',{exact:true}).click();
      await closet.waitFor({state:'detached'});
      await sheet.locator('.on-hanger').click();
      await closet.locator('.pic:not(.word)').nth(1).waitFor();
      assert.equal(await app.evaluate(()=>window.photoReads),photoReads,'옷장을 다시 열면 받아 둔 사진 재사용');
      await closet.locator('.item[aria-label="goth"]').click();
      await closet.locator('footer .pri').click();
      assert.equal(await sheet.locator('.on-hanger span').textContent(),'2/3');
      await sheet.locator('.on-hanger').click();
      await closet.locator('.item[aria-label="idol"]').click();
      await closet.getByText('취소',{exact:true}).click();
      assert.equal(await sheet.locator('.on-hanger span').textContent(),'2/3');
      await sheet.locator('.on-pending .on-chip').click();
      await sheet.locator('.on-photo').uncheck();
      assert.equal(await sheet.locator('img.on-picture').count(),0);
      assert.equal(await sheet.locator('.on-copy').isChecked(),true);
      assert(await sheet.locator('.on-fill').isChecked());
      await sheet.locator('#on-keyword').fill('rin a goth');
      await sheet.locator('.on-search').click();
      await sheet.locator('.on-item[data-preview="rin_a_(goth)"]').waitFor();
      await sheet.locator('.on-hanger').click();
      assert.equal(await closet.locator('.item[aria-label="goth"]').getAttribute('aria-pressed'),'true');
      await closet.getByText('전체 선택',{exact:true}).click();
      await closet.locator('footer .pri').click();
      assert.equal(await sheet.locator('.on-hanger span').textContent(),'3/3');
      await sheet.locator('.on-pending .on-chip').click();
      await sheet.locator('#on-keyword').fill('린');
      await sheet.locator('.on-item[data-key=rin_a]').click();
      const before=await app.evaluate(()=>{
        const body=document.querySelector('#sheet .on-main .body');
        body.style.maxHeight='40px';
        body.scrollTop=50;
        return [body.scrollTop,window.lookups];
      });
      assert.ok(before[0]>0);
      for(const back of ['검색으로','뒤로']){
        await sheet.getByRole('button',{name:'관리',exact:true}).click();
        assert.equal(await sheet.locator('header b').textContent(),'원작 캐릭터 관리');
        await app.evaluate(()=>SHELL_API.redraw());
        await sheet.getByRole('button',{name:back,exact:true}).click();
        assert.equal(await sheet.locator('#on-keyword').inputValue(),'린');
        assert.equal(await sheet.locator('.on-series-chip').count(),1);
        assert.equal(await sheet.locator('.on-item[aria-pressed=true]').count(),1);
        assert.deepEqual(await sheet.locator('.on-main .body').evaluate(el=>[el.scrollTop,window.lookups]),before);
      }
      await sheet.locator('.on-reset').click();
      await sheet.locator('.on-select').click();
      await app.locator('dialog [data-key=c]').click();
      await app.locator('dialog .on-apply').click();
      await sheet.locator('[data-filter=c]').click();
      await sheet.locator('.on-item[data-key=rin_c]').click();
      const lastReads=await app.evaluate(()=>window.photoReads);
      await sheet.locator('.on-apply').click();
      const confirm=app.locator('.on-review');
      await confirm.locator('.confirm').click();
      await confirm.getByText('1명 추가',{exact:true}).waitFor();
      assert.equal(await app.evaluate(()=>window.ai),undefined,'단브루로 채웠으면 AI 생략');
      assert.equal(await app.evaluate(()=>window.photoReads),lastReads);
      assert.equal(await confirm.locator('.confirm').textContent(),'1명 추가');
      for(const width of [320,390,1100]){
        await app.setViewportSize({width,height:620});
        assert(await confirm.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.querySelector('.body').clientHeight>=120));
      }
      await confirm.locator('.confirm').click();
      await app.waitForFunction(()=>window.savedPhoto==='image/png');
      assert.equal(await app.evaluate(()=>window.fallbackPhotos),true);
      assert.equal(await sheet.locator('.on-series-chip').count(),2);
    }
  }finally{await browser.close();}
});
