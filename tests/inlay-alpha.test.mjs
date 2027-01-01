import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { chromium } from 'playwright';

test('inlay tags survive a canvas redraw without file chunks, including separate CHAR and coordinates', async t => {
  const {outputFiles} = await build({stdin:{contents:`
    export {publishImage} from "./src/storage/image-urls";
    export {flushImagePersist} from "./src/storage/stores";
    export {readGenerationImageData, extractNaiMetadata, requireNaiReplayScene} from "./src/domain/nai-meta";
  `,resolveDir:process.cwd()},bundle:true,write:false,format:'iife',globalName:'omni',loader:{'.txt':'text'}});
  const browser = await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  t.after(()=>browser.close());
  const page = await browser.newPage();
  await page.addScriptTag({content:outputFiles[0].text});
  const result = await page.evaluate(async () => {
    const files = [], map = new Map([['onx_folders',{version:1,characters:{},presets:[],pictureStore:'inlay'}]]);
    const bot = {chaId:'bot',name:'bot',additionalAssets:[],chats:[{id:'chat'}]};
    globalThis.risuai = {
      pluginStorage:{getItem:async k=>map.get(k),setItem:async(k,v)=>map.set(k,v),removeItem:async k=>map.delete(k)},
      getCurrentChatIndex:async()=>0,getCurrentCharacterIndex:async()=>0,getCharacterFromIndex:async()=>bot,
      getDatabase:async()=>({characters:[bot],modules:[],enabledModules:[]}),
      readInlay:async()=>null,createInlay:async data=>{
        files.push(data);return '0000000'+files.length+'-aaaa-4bbb-8ccc-dddddddddddd';
      },
    };
    const recipe = {prompt:'1.4::sunset::',negative_prompt:'fog',model:'moss',width:1600,height:1200,
      steps:21,seed:42,sampler:'Euler',scheduler:'auto',cfg_scale:4,use_coords:true,api_key:'not-for-images',
      characters:[{prompt:'red hair',uc:'hat',center_x:.25,center_y:.6},{prompt:'blue hair',uc:'coat',center_x:.7,center_y:.4}]};
    const canvas = new OffscreenCanvas(1600,1200);
    canvas.getContext('2d').fillRect(0,0,1600,1200);
    const source = await (await canvas.convertToBlob()).arrayBuffer();
    const run = async (id,ensureData,inlayMetadata) => {
      await omni.publishImage(id,source,{character_id:'bot',chat_id:'chat',char_index:0},
        {original:true,warmUrl:false,ensureData,inlayMetadata,recipe,characters:[{name:'유나',scope:'bot',id:'u'}]});
      await omni.flushImagePersist();
      const sent = files.at(-1);
      const bitmap = await createImageBitmap(new Blob([sent]));
      const target = new OffscreenCanvas(bitmap.width,bitmap.height);
      target.getContext('2d').drawImage(bitmap,0,0);
      bitmap.close();
      const plain = await (await target.convertToBlob()).arrayBuffer();
      return {area:target.width*target.height, file:omni.readGenerationImageData(sent),
        stripped:omni.readGenerationImageData(plain), alpha:await omni.extractNaiMetadata(plain)};
    };
    const on = await run('on',true,true);
    const off = await run('off',true,false);
    recipe.model = 'nai-diffusion-4-5-full';
    const nai = await run('nai',false,true);
    return {on,scene:omni.requireNaiReplayScene(on.alpha),off,nai,naiOff:await run('naiOff',false,false)};
  });
  assert.ok(result.on.area <= 1024*1024);
  assert.equal(result.on.stripped,null);
  assert.equal(result.on.file.characters[0].name,'유나');
  assert.equal(result.scene.main,'1.4::sunset::');
  assert.equal(result.scene.negative,'fog');
  assert.equal(result.scene.seed,42);
  assert.deepEqual(result.scene.characters,result.on.file.recipe.characters);
  assert.doesNotMatch(JSON.stringify(result.on),/not-for-images/);
  assert.equal(result.off.alpha,null);
  assert.equal(result.off.area,1600*1200);
  assert.equal(result.nai.file?.recipe.model,'nai-diffusion-4-5-full');
  assert.equal(result.nai.file.characters[0].name,'유나');
  assert.deepEqual(result.nai.alpha,{Comment:result.nai.file.recipe});
  assert.doesNotMatch(JSON.stringify(result.nai),/not-for-images/);
  assert.equal(result.naiOff.file,null);
  assert.equal(result.naiOff.alpha,null);
  assert.equal(result.naiOff.area,1600*1200);
});
