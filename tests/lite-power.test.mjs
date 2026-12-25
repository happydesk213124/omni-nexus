import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {build} from 'esbuild';
import {chromium} from 'playwright';

const built=await build({stdin:{contents:`
  export {getConfig,setConfig} from './src/services/context';
  export {inlineTagRules} from './src/services/inline-tagging';
  export {saveAuthorNotePresets} from './src/services/author-note-presets';
  export {buildTaggerMessages} from './src/services/tagger';
  export {setPrompt,updateSettings} from './src/services/settings';
  export {installPower} from './src/services/power';
  export {inlineShotTagged} from './src/domain/prompt/inline-shots';
  export {taggerRules,flattenShots} from './src/services/tagger';
  export {liteRoster} from './src/domain/prompt/lite';
  export {buildGenerationForShot,isComicShot} from './src/services/generation';
  export {writeHostDatabase} from './src/core/host';
`,resolveDir:process.cwd()},bundle:true,write:false,format:'iife',globalName:'api'});
const storage=new Map();
const db={enabledModules:['other','omni-tts','omni-inline-tags','omni-place','inlay-gallery','omni-bgm']};
const ctx={console,performance,setTimeout,clearTimeout,TextEncoder,TextDecoder,URL,structuredClone,crypto:globalThis.crypto,
  risuai:{pluginStorage:{getItem:async k=>storage.get(k),setItem:async(k,v)=>storage.set(k,v)},
    getDatabase:async()=>structuredClone(db),setDatabase:async patch=>Object.assign(db,patch)}};
runInNewContext(built.outputFiles[0].text,ctx);
const a=ctx.api;
test('Lite inline comic keeps separate appearances, direct tags and disabled prompt lanes',async()=>{
  const cfg=a.getConfig();
  const card={...cfg.card,power:true,lite_mode:true,comic_gen:'off',pov_mode:false,character_max:6,costume:true};
  a.setConfig({...cfg,card});
  const rules=await a.taggerRules(card,{imageMin:1,imageMax:3,inline:true});
  assert.doesNotMatch(rules,/comic|pov|frame|wear_state/i);
  const all=await a.taggerRules({...card,comic_gen:'on',comic_gen_ratio:50,pov_mode:true,pov_ratio:25},{imageMin:1,imageMax:3});
  assert.match(all,/Comic 50%/);assert.match(all,/POV 25%/);
  const roster=[{name:'봄',hair_color:'silver hair',attire:'red jacket',age:28}];
  assert.match(a.liteRoster(roster,card),/silver hair/);
  const chars=[{name:'봄',tags:'hat, smiling',center_x:.2,center_y:.2},{name:'봄',tags:'reading book',center_x:.8,center_y:.8}];
  const [shot]=a.flattenShots(a.inlineShotTagged(JSON.stringify({kind:'comic',main:'train station',characters:chars}),1),'기차가 왔다.');
  assert.equal(a.isComicShot(shot),false);
  const plan=await a.buildGenerationForShot({shot,roster});
  assert.match(plan.main,/train station/);
  assert.deepEqual(Array.from(plan.captions,c=>c.prompt),chars.map(c=>c.tags));
});
test('power toggles restore owned IDs and keep unrelated enabled modules',async()=>{
  a.installPower();
  const set=async patch=>{await a.updateSettings({card:patch});await new Promise(r=>setTimeout(r,35));};
  await set({lite_mode:false});
  await set({lite_mode:true});
  assert.deepEqual([...db.enabledModules].sort(),['inlay-gallery','omni-inline-tags','other']);
  await set({power:false});
  assert.deepEqual([...db.enabledModules],['other']);
  await a.writeHostDatabase({enabledModules:['other','user-choice','omni-tts']});
  assert.deepEqual([...db.enabledModules],['other','user-choice']);
  await set({power:true,lite_mode:false});
  for(const id of ['other','user-choice','omni-tts','omni-inline-tags','omni-place','inlay-gallery','omni-bgm'])assert.ok(db.enabledModules.includes(id),id);
});
test('real CSS signal ignores prose, catches multiple slots, detaches on completion',async()=>{
  const browser=await chromium.launch(process.platform==='win32'?{channel:'msedge'}:{});
  try{
    const p=await browser.newPage();
    await p.setContent('<main class="risu-chat" data-chat-index="4">story</main>');
    await p.addScriptTag({content:`
      let hits=0,reads=0,omniKeywordRun=null;
      const wrap=node=>({node,addClass:c=>node.classList.add(c),setTextContent:t=>node.textContent=t,
        setInnerHTML:h=>node.innerHTML=h,appendChild:n=>node.append(n.node),remove:async()=>node.remove(),
        addEventListener:(type,f)=>{node.addEventListener(type,f);return f},removeEventListener:async(t,f)=>node.removeEventListener(t,f)});
      const t={hostDoc:{createElement:n=>wrap(document.createElement(n)),querySelector:s=>wrap(document.querySelector(s))}};
      const omniRelease=()=>{},omniInlineAutogen=()=>true,omniArmKeywordExpiry=()=>{},omniNewKeywordRun=()=>({inlineMode:true}),
        omniCaptureKeywordTarget=()=>{reads++;return {index:0,id:'m',scope:{chat:{message:[{data:'block'}]}}}},
        __INLAY_STREAM_KW__={inlineShotBlocks:()=>[1]},omniScanInlineRun=()=>hits++,y=console.error;
      globalThis.__INLAY_STREAM_KW__=__INLAY_STREAM_KW__;
      ${readFileSync('tools/vendor-patches/spinner-signal.js','utf8')}
    `});
    await p.evaluate(()=>nxArmSignal(4,{power:true,stream_inline_tags:true}));
    await p.evaluate(()=>document.querySelector('main').append('more text'));
    await p.waitForTimeout(120);
    assert.equal(await p.evaluate(()=>reads),0);
    for(const i of [1,2]){
      await p.evaluate(i=>document.querySelector('main').insertAdjacentHTML('beforeend','<div data-inx-slot="'+i+'"></div>'),i);
      await p.waitForFunction(i=>hits===i,i,{timeout:1800});
    }
    await p.evaluate(()=>nxDisarmSignal());
    await p.waitForFunction(()=>!document.querySelector('[class^=nx-slot-signal]'));
  }finally{await browser.close()}
});

test('Lite prompt routing isolates both taggers and respects comic/POV switches', async()=>{
  const before=a.getConfig();
  const card={...before.card,lite_mode:true,comic_gen:'on',comic_gen_ratio:50,pov_mode:true,pov_ratio:50,
    comic_author_note:'FULL_ONLY',pov_author_note:'FULL_ONLY',asset_nai_tags:'off'};
  const request={assistant_text:'A train arrives.'};
  try{
    for(const key of ['tagger','author_note','format','comic']) await a.setPrompt(key,'FULL_ONLY');
    const keys=['lite_tagger','lite_format','lite_comic','lite_author_note','lite_comic_author_note','lite_pov_author_note','global_author_note'];
    for(const key of keys) await a.setPrompt(key,'CHECK_'+key+'!');
    await a.saveAuthorNotePresets({second:{text:'SECOND_LITE'}},true);
    await a.saveAuthorNotePresets({second:{text:'FULL_ONLY'}});
    for(const enabled of [true,false]){
      a.setConfig({...before,card:{...card,comic_gen:enabled?'on':'off',pov_mode:enabled}});
      for(const body of [await a.inlineTagRules(),JSON.stringify(await a.buildTaggerMessages(request))]){
        assert.doesNotMatch(body,/FULL_ONLY/);
        assert.match(body,/SECOND_LITE/);
        for(const key of keys) assert.equal(body.split('CHECK_'+key+'!').length-1,!enabled && /comic|pov/.test(key)?0:1,key);
      }
    }
    a.setConfig({...before,card:{...card,lite_mode:false}});
    const full=await a.inlineTagRules();
    assert.match(full,/FULL_ONLY/);
    assert.doesNotMatch(full,/CHECK_lite_|SECOND_LITE/);
  }finally{a.setConfig(before)}
});
