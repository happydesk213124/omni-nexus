import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({
  stdin: { contents: "export * from './src/ui2/face-edit'; export * from './src/storage/emotion-store';", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, write: false, format: 'esm', platform: 'node',
  plugins: [{ name:'fake-face-storage', setup(b) {
    const stub = (filter, contents) => b.onLoad({filter}, () => ({contents}));
    stub(/compact-store\.ts$/, 'export const compactStore=()=>({load:async()=>({}),snapshot:data=>async()=>{globalThis.saved=structuredClone(data)}})');
    stub(/shot-inlay\.ts$/, 'export const readPicture=async path=>globalThis.pictures.get(path)');
    stub(/emotion-assets\.ts$/, 'export const replaceSprite=async (...args)=>{globalThis.savedFace=args}');
    stub(/sprite-cutout\.ts$/, 'export const cutoutBytes=async (bytes,options)=>{globalThis.cut=[...bytes,options.tolerance];return {result:"cut",bytes:new Uint8Array([9])}}');
    stub(/sprite-editor\.ts$/, 'export const spriteRows=()=>[],spriteSearch=()=>"",cutoutNote=()=>"ok"');
    stub(/lists-chars\.ts$/, 'export const characterSearch=()=>"",onceEach=x=>x');
  }}],
});
const api=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const face={person:{id:'person'},bot:{id:'bot'},face:'happy',costume:1,label:'웃음',path:null};
const act=name=>api.faceEditAct(name,async()=>null);
const open=async target=>{
  api.openFaceEdit(target,()=>{});
  await new Promise(resolve=>setImmediate(resolve));
};
test('new tolerance is saved independently, and editing or restoring a saved face uses the linked asset',async()=>{
  globalThis.pictures=new Map([['cut',Uint8Array.of(9)],['asset',Uint8Array.of(1)]]);
  await api.loadEmotionData();
  await open(face);
  await api.FACE_ASSETS.pick({key:'asset'},new Blob([Uint8Array.of(1)]));
  assert.deepEqual(globalThis.cut,[1,12]);
  await act('앞으로 쓸 기본값 · +');
  assert.equal(globalThis.saved.settings.cutoutTolerance,16);
  await act('누끼 · white');
  assert.deepEqual(globalThis.cut,[1,12]);
  await act('저장');
  assert.equal(globalThis.savedFace[5],'asset');
  await open({...face,path:'cut',from:'asset'});
  await act('누끼 · black');
  assert.deepEqual(globalThis.cut,[1,16]);
  for(const name of ['다시 불러오기','누끼 · none']){
    await open({...face,path:'cut',from:'asset'});
    await act(name);
    await act('저장');
    assert.deepEqual([...globalThis.savedFace[3]],[1]);
    assert.equal(globalThis.savedFace[5],'asset');
  }
  await open({...face,path:'cut',from:'deleted'});
  globalThis.savedFace=null;
  await act('다시 불러오기');
  await act('저장');
  assert.equal(globalThis.savedFace,null);
  api.closeFaceEdit();
});
