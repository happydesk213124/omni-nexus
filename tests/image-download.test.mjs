import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { PNG_1X1, zipStore } from '../tools/parity/host.mjs';

const bundle = await build({entryPoints:['src/providers/nai/http.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const api = await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const header = size => new Headers({'Content-Length':String(size)});
const tick = () => new Promise(resolve=>setImmediate(resolve));
test('a complete local ZIP entry works only at its exact size',async()=>{
  const bytes=zipStore('image.png',PNG_1X1);
  assert.deepEqual(await api.readResponseBytes(bytes),bytes);
  await assert.rejects(api.readResponseBytes(bytes.slice(0,-1)),/수신/);
  await assert.rejects(api.readResponseBytes({data:bytes,headers:{'Content-Length':bytes.byteLength+1}}),/수신/);
});
function download(size) {
  let stream;
  const body = new ReadableStream({start(c){stream=c;}});
  const result = api.readResponseBytes({body,headers:size ? header(size) : undefined});
  return {stream,result};
}

test('a 59 second pause cannot finish a half downloaded image',async t=>{
  t.mock.timers.enable({apis:['Date','setInterval'],now:1000});
  const {stream,result}=download(8192);
  stream.enqueue(new Uint8Array(4096));
  await tick();
  t.mock.timers.tick(59000);
  await tick();
  stream.enqueue(new Uint8Array(4096));
  stream.close();
  assert.equal((await result).byteLength,8192);
});

test('idle without a complete file fails even with no Content-Length',async t=>{
  t.mock.timers.enable({apis:['Date','setInterval'],now:1000});
  const {stream,result}=download();
  stream.enqueue(new Uint8Array(256));
  await tick();
  const failure=assert.rejects(result,/수신|타임아웃/);
  t.mock.timers.tick(61000);
  await failure;
});

test('even 99 percent is incomplete on EOF, read error, forced stop and buffered responses',async()=>{
  for(const end of ['eof','error','force']){
    const {stream,result}=download(100);
    stream.enqueue(new Uint8Array(99));
    await tick();
    if(end==='eof')stream.close();
    if(end==='error')stream.error(Error('connection lost'));
    if(end==='force')api.forceFinishNaiBody();
    await assert.rejects(result, /수신|connection lost/);
  }
  for(const shape of [{arrayBuffer:async()=>new ArrayBuffer(99)},{data:new Uint8Array(99)},{bytes:async()=>new Uint8Array(99)}]){
    await assert.rejects(api.readResponseBytes({...shape,headers:header(100)}),/수신/);
  }
});

test('a complete PNG needs no host close signal, a truncated PNG cannot pass as complete',async t=>{
  t.mock.timers.enable({apis:['Date','setInterval'],now:1000});
  const {stream,result}=download();
  stream.enqueue(PNG_1X1);
  await tick();
  t.mock.timers.tick(1000);
  assert.deepEqual(new Uint8Array(await result),PNG_1X1);
  await assert.rejects(api.readResponseBytes(PNG_1X1.slice(0,-5)), /수신/);
  await assert.rejects(api.readResponseBytes({headers:header(PNG_1X1.length+1),data:PNG_1X1}), /수신/);
});
