import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { installHost } from '../tools/parity/host.mjs';
import { png } from './fixtures/upscale-image.mjs';

const built = await build({ stdin: { contents: `
  export { openDb, idbPut, idbGet } from './src/storage/stores';
  export { upsertCharacter } from './src/services/characters';
  export { putCharRefAsset } from './src/services/char-ref-module';
  export { setPresetVibeTransfer, setVibeTransfer, setReferenceImage } from './src/services/nai-assets';
  export { convertNightmareForOmni } from './src/services/nightmare-convert';
  export { getConfig, setConfig } from './src/services/context';
  export { phoneCatalog } from './src/providers/comfy/nightmare-api';
  export { nightmareOptions, nightmareHint, nightmareFoot, watchNightmareRestore } from './src/ui2/nightmare';
  export { updateSettings, publicSettings, exportSettingsJson } from './src/services/settings';
  export { generateImage } from './src/services/generation';
  export { nightmareCatalog } from './src/providers/comfy/nightmare';
  export { imageGenTokens } from './src/providers/comfy/client';
  export { requireNaiReplayScene } from './src/domain/nai-meta/replay';
`, resolveDir: process.cwd() }, bundle:true, write:false, format:'esm', platform:'node', loader:{'.txt':'text'} });
const host = installHost({promptsDir:'prompts'});
const bundle = 'data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64');
const api = await import(bundle);
const base = 'http://127.0.0.1:8820';
const token = 'mock-token-for-phone';
const plan = { main:'style, @ch1@, 1.2::sunset, sky::', neg:'watermark', seed:42, minor:false,
  captions:[{prompt:'red hair, -2::hat::',uc:'glasses'}, {prompt:'{blue eyes}',uc:'freckles'}] };

test('Nightmare lists models, sends one guarded prompt and keeps the original tags for editing', async () => {
  const calls = [];
  globalThis.risuai.nativeFetch = async (url, opts) => {
    if (url === base+'/models') return Response.json({}, {status:404});
    assert.ok(url.startsWith(base + '/sdapi/v1/'));
    assert.equal(opts.headers.Authorization, 'Bearer ' + token);
    assert.ok(!url.includes(token));
    if (url.endsWith('/sd-models')) return Response.json([{model_name:'book'}]);
    if (url.endsWith('/samplers')) return {ok:true,status:200,data:'[{"name":"Euler"}]'};
    assert.equal(url,base+'/sdapi/v1/txt2img');
    calls.push(JSON.parse(opts.body));
    return Response.json({images:[png(64,96).toString('base64')],info:JSON.stringify({sd_model_name:'book',used:{steps:'8',cfg:'1'}})});
  };
  await api.updateSettings({nai:{backend:'nightmare', nightmare_api_key:token,comfy_workflow_json:'not valid json'}});
  const nai = api.getConfig().nai;
  assert.equal(nai.nightmare_url,base);
  assert.equal(api.publicSettings().nai.backend,'nightmare');
  assert.deepEqual(api.imageGenTokens('nightmare',['do-not-use']),['']);
  assert.deepEqual(await api.nightmareCatalog(nai),{models:['book'],samplers:['Euler']});
  const result = await api.generateImage(plan,'portrait');
  assert.equal(calls.length,1);
  const sent = calls[0];
  assert.equal(sent.seed,42);
  for (const key of ['steps','cfg_scale','sampler_name','override_settings']) assert.ok(!(key in sent));
  assert.match(sent.prompt,/style, .*\(sunset:1\.2\), \(sky:1\.2\)/);
  assert.equal(sent.prompt.match(/red hair/g).length,1);
  assert.match(sent.prompt,/\(blue eyes\)/);
  assert.doesNotMatch(sent.prompt,/@ch|::|hat|best quality/);
  assert.match(sent.negative_prompt,/watermark.*\(hat:2\).*freckles/);
  assert.equal(result.recipe.prompt,plan.main);
  assert.equal(result.recipe.model,'book');
  assert.deepEqual([result.recipe.width,result.recipe.height,result.recipe.steps],[64,96,8]);
  assert.equal(api.requireNaiReplayScene(result.recipe).main,plan.main);
  await api.updateSettings({nai:{nightmare_weights:false,nightmare_custom:true,nightmare_steps:11,nightmare_cfg:3.5,nightmare_model:'book',nightmare_sampler:'Euler'}});
  await api.generateImage({...plan,main:'1.2::sunset::, nude',minor:true});
  const custom = calls[1];
  assert.doesNotMatch(custom.prompt,/::|nude|[{}()]/);
  assert.match(custom.negative_prompt,/hat/);
  assert.deepEqual([custom.steps,custom.cfg_scale,custom.sampler_name,custom.override_settings.sd_model_checkpoint],[11,3.5,'Euler','book']);
});

test('Nightmare token is private and never reused after changing the host', async () => {
  await api.updateSettings({nai:{nightmare_api_key:token}});
  assert.equal(api.publicSettings().nai.nightmare_api_key_configured,true);
  assert.ok(!JSON.stringify(api.publicSettings()).includes(token));
  assert.ok(!(await api.exportSettingsJson()).includes(token));
  globalThis.risuai.nativeFetch = async () => Response.json({}, {status:401});
  await assert.rejects(api.generateImage(plan), /토큰/);
  await api.updateSettings({nai:{nightmare_url:'http://phone.test:8820'}});
  assert.equal(api.publicSettings().nai.nightmare_api_key_configured,false);
  let called = false;
  globalThis.risuai.nativeFetch = async () => { called=true; };
  await assert.rejects(api.generateImage(plan),/토큰/);
  assert.equal(called,false);
});

test('Nightmare routes references, Vibe and MOSS layout by phone capabilities', async () => {
  await risuai.setCharacterToIndex(0, {chaId:'owner',name:'Owner',chats:[{id:'chat',message:[]}]});
  await api.openDb();
  const models = [{id:'anima',family:'ANIMA_DIT',dit:true}, {id:'moss',family:'MOSS',dit:true},
    {id:'swap',family:'SDXL_SWAP',features:['ip']}, {id:'plain',family:'SDXL_SWAP',features:[]}];
  const posts = [], resultPath = '/results/r1/output.png';
  let resultUrl = resultPath, snap = true, shared = false;
  const give = async (name, size) => {
    const scope = 'owner';
    const {id} = await api.upsertCharacter(scope,{name,appearance:'brown hair'});
    const bytes = png(size,64);
    const ref = await api.putCharRefAsset(bytes);
    await api.idbPut('characters',{...await api.idbGet('characters',{scope,id}),ref_hash:ref.hash});
    return {name,scope,id,png:bytes.toString('base64')};
  };
  const a = await give('Mina',72), b = await give('Yuna',80);
  const shot = {...plan, use_coords:true, characters:[a,b],sourceCharacterId:'owner',
    captions:plan.captions.map((c,i)=>({...c,center_x:i ? .75 : .25,center_y:.5}))};
  const set = async nai => api.updateSettings({nai});
  await set({backend:'nightmare',nightmare_url:base});
  await set({nightmare_api_key:token,nightmare_model:'',nightmare_flow:'auto',nightmare_sampler:'',
    nightmare_weights:true,nightmare_custom:false,nightmare_auto_size:true,nightmare_references:true});
  api.getConfig().card.char_ref_mode='image';
  globalThis.risuai.nativeFetch = async (url, opts) => {
    assert.equal(opts.headers.Authorization,'Bearer '+token);
    assert.ok(url.startsWith(base+'/'));
    const path = url.slice(base.length);
    switch (path) {
      case '/sdapi/v1/sd-models': return Response.json(models.map(m=>({model_name:m.id})));
      case '/sdapi/v1/samplers': return Response.json([]);
      case '/sdapi/v1/options': return Response.json({sd_model_checkpoint:'anima'});
      case '/models': return Response.json({models});
      case '/flows': return Response.json({recipes:[{id:'snapref',runs_here:snap}],saved:['current','saved:my flow']});
      case '/flows/current':
      case '/flows/saved%3Amy%20flow': return Response.json({nodes:[
        {id:'subject',type:'core.image'}, {id:'pose',type:'core.image'}, {id:'words',type:'core.prompt'},
        {id:'one',type:'sdxlswap.sample',inputs:{prompt:'words',reference:'subject',control:shared?'subject':'pose'},
          params:{model:'swap',loras:'custom',cfg:'4'},widgets:[{name:'seed'},{name:'aspect'}]},
        {id:'refiner',type:'sdxlswap.sample',inputs:{prompt:'words'}}]});
      case '/run':
        posts.push(JSON.parse(opts.body));
        return Response.json({run:'r1',results:[{kind:'image',url:resultUrl}]});
      case resultPath: return new Response(png(80,64));
      case '/sdapi/v1/txt2img':
        posts.push(JSON.parse(opts.body));
        return Response.json({images:[png(64,96).toString('base64')]});
      default: throw Error(path);
    }
  };
  const catalog = await api.nightmareCatalog(api.getConfig().nai);
  assert.ok(catalog.flows.includes('saved:my flow'));
  const result = await api.generateImage(shot,'portrait');
  assert.equal(result.recipe.model,'anima');
  assert.equal(result.recipe.width,80);
  const first = posts.at(-1);
  assert.deepEqual(first.images,{image:a.png,second:b.png});
  assert.equal(first.params.generate.ref_takes,'character');
  assert.match(first.prompt,/red hair, on the left/);
  assert.equal(first.graph.nodes.find(n=>n.type==='animadit.sample').inputs.reference_2,'second');
  const costume = png(116,64);
  const alt = await api.putCharRefAsset(costume);
  const row = await api.idbGet('characters',{scope:a.scope,id:a.id});
  await api.idbPut('characters',{...row,costumes:[{name:'default'},{name:'jacket',image_hash:alt.hash}]});
  await api.generateImage({...shot,characters:[{...a,raw:{costume:'jacket'}},b]});
  assert.equal(posts.at(-1).images.image,costume.toString('base64'));
  await set({nightmare_model:'moss'});
  const layout = await api.generateImage(shot,'portrait');
  const moss = posts.at(-1), json = JSON.parse(moss.prompt);
  assert.equal(layout.recipe.use_coords,true);
  assert.equal(json.items.length,2);
  assert.match(json.items[0].caption,/red hair/);
  assert.doesNotMatch(json.summary.caption,/@ch|red hair/);
  assert.equal(json.bbox_format,'yxyx');
  assert.ok(json.items[0].bbox[1] < json.items[1].bbox[1]);
  assert.deepEqual(moss.images,{image:a.png});
  await api.generateImage({...shot,use_coords:false,characters:[{...a,prompt:"girl's hands pov"},b],captions:[{prompt:"girl's hands pov"},shot.captions[1]]});
  assert.doesNotMatch(posts.at(-1).prompt,/bbox/);
  assert.deepEqual(posts.at(-1).images,{image:b.png});
  await set({nightmare_model:'swap'});
  await api.generateImage(shot);
  assert.equal(posts.at(-1).params.generate.ip_adapter,'plus');
  assert.equal(posts.at(-1).graph.nodes.find(n=>n.id==='generate').type,'sdxlswap.sample');
  for (const flow of ['current','saved:my flow']) {
    await set({nightmare_flow:flow,nightmare_model:'',nightmare_auto_size:false});
    await api.generateImage(shot);
    const saved = posts.at(-1);
    assert.equal(saved.flow,flow);
    assert.deepEqual(saved.images,{subject:a.png});
    assert.deepEqual(Object.keys(saved.params).sort(),['one','words']);
    assert.match(saved.params.words.prompt,/red hair/);
    for (const k of ['model','prompt','negative','graph','loras']) assert.ok(!(k in saved));
    for (const k of ['model','cfg','steps','loras','aspect']) assert.ok(!(k in saved.params.one));
  }
  shared = true;
  const beforeShared = posts.length;
  await assert.rejects(api.generateImage(shot),/다른 입력/);
  assert.equal(posts.length,beforeShared);
  await set({nightmare_references:false});
  await api.generateImage(shot);
  assert.equal(posts.at(-1).images,undefined);
  shared = false;
  await set({nightmare_references:true});
  resultUrl = 'https://other.test/leak.png';
  const before = posts.length;
  await assert.rejects(api.generateImage(shot),/결과 경로/);
  assert.equal(posts.length,before+1);
  resultUrl = resultPath;
  await set({nightmare_flow:'auto',nightmare_model:'plain'});
  await api.generateImage(shot);
  assert.equal(posts.at(-1).images,undefined);
  assert.ok('negative_prompt' in posts.at(-1));
  await set({nightmare_model:'anima',image_reference:'none'});
  const image = size => new Uint8Array(png(size,64)).buffer;
  await api.setVibeTransfer(image(88),{strength:.55});
  await api.generateImage(plan);
  assert.equal(posts.at(-1).params.generate.ref_takes,'style');
  assert.equal(posts.at(-1).params.generate.ref_strength,'0.55');
  assert.equal(posts.at(-1).images.image,png(88,64).toString('base64'));
  await api.setPresetVibeTransfer('p',image(96));
  await api.generateImage({...plan,preset:{id:'p'}});
  assert.equal(posts.at(-1).images.image,png(96,64).toString('base64'));
  await api.setReferenceImage(image(104));
  await api.generateImage(plan);
  assert.equal(posts.at(-1).images.image,png(104,64).toString('base64'));
  await api.generateImage({...shot,minor:true,main:'nude'});
  assert.equal(posts.at(-1).images,undefined);
  assert.doesNotMatch(posts.at(-1).prompt,/nude/);
  await set({nightmare_references:false});
  await api.generateImage(shot);
  assert.equal(posts.at(-1).images,undefined);
  snap=false;
  await set({nightmare_references:true});
  await api.nightmareCatalog(api.getConfig().nai);
  await api.generateImage(shot);
  assert.equal(posts.at(-1).images,undefined);
});

test('Nightmare custom flow substitutes only widget values and keeps the other backend separate', async () => {
  const original = api.getConfig().nai.comfy_workflow_json;
  const raw = JSON.stringify({format:2,defaults:1,requires:[],nodes:[
    {id:'text',type:'core.prompt',params:{prompt:'old scene',negative:'old negative'}},
    {id:'gen',type:'moss.sample',inputs:{prompt:'text'},params:{model:'moss',seed:'1',steps:'17',loras:'my-settings'}},
    {id:'out',type:'core.output',inputs:{media:'gen:image'}}]});
  let asks = 0;
  const result = await api.convertNightmareForOmni(raw,()=>{asks++});
  assert.equal(asks,0);
  assert.equal(result.asked,false);
  assert.equal(JSON.parse(result.text).nodes[0].params.prompt,'[[moss_prompt]]');
  assert.equal((await api.convertNightmareForOmni(result.text)).changes.length,0);
  await assert.rejects(api.convertNightmareForOmni('{"1":{"class_type":"KSampler"}}'),/ComfyUI/);
  const calls = [];
  risuai.nativeFetch=async (url,opts)=>{
    if (url===base+'/sdapi/v1/sd-models') return Response.json([{model_name:'moss'}]);
    if (url===base+'/sdapi/v1/samplers') return Response.json([]);
    if (url===base+'/models') return Response.json({models:[{id:'moss',family:'MOSS',dit:true}]});
    if (url===base+'/flows') return Response.json({recipes:[],saved:[]});
    if (url===base+'/sdapi/v1/options') return Response.json({sd_model_checkpoint:'moss'});
    if (url===base+'/run') {
      calls.push(JSON.parse(opts.body));
      return Response.json({results:[{kind:'image',url:'/results/abc/out.png'}]});
    }
    if (url===base+'/results/abc/out.png') return new Response(png(80,64));
    throw Error('unexpected request');
  };
  await api.updateSettings({nai:{backend:'nightmare',nightmare_url:base}});
  await api.updateSettings({nai:{nightmare_api_key:token,nightmare_flow:'custom',nightmare_custom:false,
    nightmare_weights:true,nightmare_auto_size:false,nightmare_model:'',nightmare_workflow_json:result.text}});
  await api.nightmareCatalog(api.getConfig().nai);
  await api.generateImage({...plan,use_coords:true});
  assert.equal(calls.length,1);
  const sent = calls[0];
  for(const key of ['flow','model','prompt','negative']) assert.ok(!(key in sent));
  const [p,g,out] = sent.graph.nodes;
  assert.equal(JSON.parse(p.params.prompt).items.length,2);
  assert.match(p.params.negative,/watermark/);
  assert.equal(g.params.loras,'my-settings');
  assert.equal(g.params.steps,'17');
  assert.equal(g.params.seed,'42');
  assert.equal(out.inputs.media,'gen:image');
  assert.equal(api.getConfig().nai.comfy_workflow_json,original);
  assert.equal(api.getConfig().nai.nightmare_workflow_json,result.text);
  const manual = JSON.parse(result.text);
  manual.nodes[0].params.prompt='style [[main]] / [[char1]] [[#char3]]unused [[char3]][[/char3]]';
  await api.updateSettings({nai:{nightmare_workflow_json:JSON.stringify(manual)}});
  await api.generateImage(plan);
  const prompt = calls.at(-1).graph.nodes[0].params.prompt;
  assert.match(prompt,/style .*sunset.*red hair/);
  assert.doesNotMatch(prompt,/unused|blue eyes|\[\[/);
  await api.updateSettings({nai:{nightmare_workflow_json:'{}'}});
  await assert.rejects(api.generateImage(plan),/Nightmare/);
  assert.equal(calls.length,2);
});

test('Nightmare model can only pick an existing prompt and sees no private inputs', async () => {
  const flow = {format:2,nodes:[
    {type:'core.prompt',id:'private-id-a',params:{prompt:'secret one'}},
    {type:'core.prompt',id:'private-id-b',params:{prompt:'secret two'}},
    {type:'animadit.sample',id:'g',inputs:{prompt:'private-id-a'},params:{model:'private-model'}},
    {type:'animadit.sample',id:'h',inputs:{prompt:'private-id-b'}},
    {type:'core.image',id:'pic',params:{uri:'file:///private-file',drawing:'private-drawing'}}]};
  const queries = [];
  const prev = risuai.runLLMModel;
  const llm = api.getConfig().llm, source = llm.source;
  try {
    llm.source='main';
    risuai.runLLMModel=async q=>{queries.push(q);return {type:'success',result:'{"choice":1,"edits":[["g","model","inject"]]}'};};
    const text = JSON.stringify(flow);
    const result = await api.convertNightmareForOmni(text);
    assert.equal(queries.length,1);
    assert.equal(queries[0].mode,'otherAx');
    assert.equal(llm.source,'main');
    assert.doesNotMatch(JSON.stringify(queries),/private-|secret /);
    const nodes = JSON.parse(result.text).nodes;
    assert.equal(nodes[0].params.prompt,'secret one');
    assert.equal(nodes[1].params.prompt,'[[pos]]');
    assert.equal(nodes[2].params.model,'private-model');
    await api.convertNightmareForOmni(result.text);
    assert.equal(queries.length,1);
    risuai.runLLMModel=async()=>({type:'success',result:'{"choice":44}'});
    await assert.rejects(api.convertNightmareForOmni(text),/원본/);
  } finally { risuai.runLLMModel=prev; llm.source=source; }
});

test('Nightmare preserves inline LoRA on conversion and uses the selected branch and final output', async () => {
  const nodes = [
    {id:'unused',type:'core.prompt',params:{prompt:'ignore'}},
    {id:'other',type:'animadit.sample',inputs:{prompt:'unused'},params:{model:'anima'}},
    {id:'start',type:'core.prompt',params:{prompt:'old shot, <lora:cat:0.55> <lyco:style>'}},
    {id:'a',type:'core.image',params:{uri:'old'}},
    {id:'b',type:'core.image',params:{uri:'old2',drawing:'oldmask'}},
    {id:'gen',type:'animadit.sample',inputs:{prompt:'start',reference:'a',reference_2:'b'},params:{model:'anima'}},
    {id:'first',type:'core.output',inputs:{media:'gen:image'}},
    {id:'up',type:'image.upscale',inputs:{image:'gen:image'}},
    {id:'finished',type:'core.output',inputs:{media:'up'}},
  ];
  const posts=[], downloaded=[];
  let active='anima', reads=0;
  const models=[{id:'anima',family:'ANIMA_DIT',dit:true},{id:'moss',family:'MOSS',dit:true}];
  risuai.nativeFetch=async (url,opts)=>{
    const path=url.slice(base.length);
    switch(path){
      case '/sdapi/v1/sd-models':return Response.json(models.map(m=>({model_name:m.id})));
      case '/sdapi/v1/samplers':return Response.json([]);
      case '/models':return Response.json({models});
      case '/sdapi/v1/options':reads++;return Response.json({sd_model_checkpoint:active});
      case '/flows':return Response.json({recipes:[{id:'snapref'}]});
      case '/flows/current':return Response.json({nodes});
      case '/run':
        posts.push(JSON.parse(opts.body));
        return Response.json({results:['first','finished','alt'].map(node=>({node,kind:'image',url:'/results/run/'+node+'.png'}))});
      case '/sdapi/v1/txt2img':
        posts.push(JSON.parse(opts.body));
        return Response.json({images:[png(80,64).toString('base64')]});
      default:downloaded.push(path);return new Response(png(80,64));
    }
  };
  const set = async nai => api.updateSettings({nai});
  const mockPortrait=png(112,64);
  await api.setReferenceImage(mockPortrait);
  await set({nightmare_flow:'current',nightmare_model:'',nightmare_references:true,nightmare_auto_size:false,image_reference:'ref'});
  await api.nightmareCatalog(api.getConfig().nai);
  const sample=async()=>api.generateImage({...plan,use_coords:true});
  await sample();
  const saved=posts.at(-1);
  assert.equal(downloaded.at(-1),'/results/run/finished.png');
  assert.equal(saved.params.unused,undefined);
  assert.match(saved.params.start.prompt,/<lora:cat:0.55> <lyco:style>/);
  assert.doesNotMatch(saved.params.start.prompt,/old shot/);
  assert.deepEqual(saved.images,{a:mockPortrait.toString('base64')});
  assert.deepEqual(saved.params.b,{uri:'',drawing:''});
  assert.equal(nodes[4].params.uri,'old2');
  const made=await api.convertNightmareForOmni(JSON.stringify({format:2,nodes}));
  assert.equal(made.asked,false);
  const graph=JSON.parse(made.text);
  assert.match(graph.nodes[2].params.prompt,/<lora:cat:0.55> <lyco:style>/);
  assert.equal(graph.nodes[0].params.prompt,'ignore');
  await set({nightmare_flow:'custom',nightmare_workflow_json:made.text});
  await sample();
  const custom=posts.at(-1);
  assert.deepEqual(custom.images,saved.images);
  assert.equal(custom.graph.nodes[4].params.uri,'');
  assert.equal(custom.graph.nodes[4].params.drawing,undefined);
  assert.equal(downloaded.at(-1),'/results/run/finished.png');
  nodes.push({id:'alt',type:'core.output',inputs:{media:'other'}});
  await set({nightmare_flow:'current'});
  const count=posts.length;
  await assert.rejects(sample(),/가져올 그림/);
  assert.equal(posts.length,count);
  await set({nightmare_output:'current/alt'});
  await sample();
  assert.equal(downloaded.at(-1),'/results/run/alt.png');
  assert.match(posts.at(-1).params.unused.prompt,/sunset/);
  assert.equal(posts.at(-1).params.start,undefined);
  await set({nightmare_flow:'auto',nightmare_references:false});
  await sample();
  active='moss';
  await sample();
  assert.ok(reads>=3);
  assert.equal(JSON.parse(posts.at(-1).prompt).items.length,2);
});

test('Nightmare restores the last good lists across restarts and only follows the live model on demand', async t => {
  const calls = [];
  let model = 'moss', offline = false;
  globalThis.risuai.nativeFetch = async url => {
    const path = new URL(url).pathname;
    calls.push(path);
    if (offline) return Response.json({}, {status:503});
    switch (path) {
      case '/sdapi/v1/sd-models': return Response.json([{model_name:model}]);
      case '/sdapi/v1/samplers': return Response.json([{name:'Euler'}]);
      case '/models': return Response.json({models:[{id:model,family:'MOSS',label:'Phone model',privatePath:'local-only'}]});
      case '/flows': return Response.json({recipes:[{id:'snapref'}],saved:['saved:my flow']});
      case '/sdapi/v1/options': return Response.json({sd_model_checkpoint:model});
      default: throw Error(path);
    }
  };
  const settings = structuredClone(api.getConfig());
  Object.assign(settings.nai,{nightmare_model:'moss',nightmare_flow:'auto',nightmare_sampler:'',nightmare_api_key:'first-phone-secret'});
  api.setConfig(structuredClone(settings));
  await api.nightmareCatalog(api.getConfig().nai);
  const snapshot = JSON.stringify([...host.legacyStorage].filter(([key])=>key==='onx_nightmare_catalog_v1'));
  assert.match(snapshot,/Phone model/);
  assert.doesNotMatch(snapshot,/first-phone-secret|local-only/);
  calls.length = 0;
  const restart = await import(bundle+'#restart');
  restart.setConfig(structuredClone(settings));
  globalThis.__OMNI_SETTINGS_ACTIONS__ = {config:()=>restart.publicSettings()};
  t.after(()=>{delete globalThis.__OMNI_SETTINGS_ACTIONS__;});
  const nai = restart.getConfig().nai;
  offline = true;
  await new Promise(resolve=>restart.watchNightmareRestore(resolve));
  assert.equal(restart.nightmareFoot()[0][0],'목록 다시 불러오기');
  const restored = await restart.phoneCatalog(nai);
  assert.deepEqual(calls,[]);
  assert.ok(restart.nightmareOptions('nai.nightmare_model').some(([id,label])=>id==='moss' && label==='Phone model'));
  assert.ok(restart.nightmareOptions('nai.nightmare_sampler').some(([id])=>id==='Euler'));
  assert.ok(restart.nightmareOptions('nai.nightmare_flow').some(([id])=>id==='saved:my flow'));
  assert.match(restart.nightmareHint(),/인물 1장/);
  await assert.rejects(restart.nightmareCatalog(nai),/503/);
  calls.length = 0;
  t.mock.method(Date,'now',()=>2e12);
  assert.deepEqual(await restart.phoneCatalog(nai),restored);
  assert.deepEqual(calls,[]);
  offline = false;
  assert.equal((await restart.phoneCatalog({...nai,nightmare_model:''})).selected,'moss');
  assert.deepEqual(calls,['/sdapi/v1/options']);
  model = 'new';
  await restart.nightmareCatalog(nai);
  assert.deepEqual((await restart.phoneCatalog(nai)).models,['new']);
  await restart.updateSettings({nai:{nightmare_api_key:'second-token'}});
  assert.equal(restart.nightmareFoot()[0][0],'연결 확인 · 목록 불러오기');
  assert.ok(!restart.nightmareOptions('nai.nightmare_sampler').some(([id])=>id==='Euler'));
  model = 'other';
  assert.deepEqual((await restart.phoneCatalog(restart.getConfig().nai)).models,['other']);
  await restart.updateSettings({nai:{nightmare_url:'https://different.test'}});
  assert.ok(!restart.nightmareOptions('nai.nightmare_flow').some(([id])=>id==='saved:my flow'));
});
