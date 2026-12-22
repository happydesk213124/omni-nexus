import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const runtime = name => readFileSync(new URL('../tools/vendor-patches/'+name+'.js', import.meta.url),'utf8');

test('chat and floating viewer share a single host callback through detach and rebind', async () => {
  const source = runtime('float-viewer-input');
  const listen = runInNewContext(source.slice(source.indexOf('const nxDocumentBindings'),source.indexOf('async function nxFloatListen'))+';nxListenDocument');
  let binds = 0, drops = 0, send;
  const doc = {
    async addEventListener(kind, fn, options) {
      assert.equal(kind, 'pointermove');
      assert.equal(options,true);
      send = fn;
      return ++binds;
    },
    async removeEventListener(kind, id, options) {
      assert.equal(id,binds);
      assert.equal(options,true);
      drops++;
    }
  };
  let chat = 0, viewer = 0;
  const [stopChat,stopViewer] = await Promise.all([
    listen(doc,'pointermove',async () => { chat++; }),listen({...doc},'pointermove',() => { viewer++; })
  ]);
  assert.equal(binds,1);
  for(let i=0;i<100;i++) send({clientX:i});
  await stopViewer();
  send({clientX:100});
  assert.deepEqual([chat,viewer,drops],[101,100,0]);
  await stopChat();
  await stopChat();
  assert.equal(drops,1);
  const stop = await listen(doc,'pointermove', () => {});
  await stop();
  assert.deepEqual([binds,drops],[2,2]);
});

test('folding removes picture tracking without interrupting scroll gesture cancellation', async () => {
  const source = runtime('float-viewer-input');
  const listen = runInNewContext(source.slice(source.indexOf('const nxDocumentBindings'),source.indexOf('async function nxFloatListen'))+';nxListenDocument');
  const callbacks = new Map(), events = [];
  const doc = {
    async addEventListener(kind, fn) {
      assert.equal(callbacks.has(kind),false);
      callbacks.set(kind,fn);
      return kind;
    },
    async removeEventListener(kind) {callbacks.delete(kind);}
  };
  const stop = await listen(doc,'scroll',()=>events.push('gesture'));
  const fold = await listen({...doc},'scroll',()=>events.push('image'));
  const end = await listen(doc,'scrollend',()=>events.push('end'));
  callbacks.get('scroll')({});
  callbacks.get('scrollend')({});
  await fold();
  callbacks.get('scroll')({});
  assert.deepEqual(events,['gesture','image','end','gesture']);
  await Promise.all([stop(),end()]);
  assert.equal(callbacks.size,0);
});

test('the movement subscription ends even if the host has not returned its listener ID yet',async()=>{
  const source=runtime('float-viewer-input');
  const gate=runInNewContext(source.slice(source.indexOf('const nxDocumentBindings'),source.indexOf('async function nxFloatListen'))+';nxInputGate');
  let moves=0, finish, send, removed=0;
  const doc={addEventListener(kind,fn){send=fn;return new Promise(resolve=>{finish=resolve;});},
    async removeEventListener(kind,id){assert.equal(id,'move');removed++;}};
  const toggle=gate(doc,'pointermove',()=>{moves++;});
  toggle(true);
  send({});
  const off=toggle(false);
  send({});
  finish('move');
  await off;
  assert.equal(moves,1);
  assert.equal(removed,1);
});

test('a delayed history read cannot paint over another picture',async()=>{
  let id='a', calls=0, painted=0, finish;
  const press=runInNewContext(runtime('image-history-runtime')+';omniHistoryPressed',{
    t:{},K:()=>{calls++;return new Promise(resolve=>{finish=resolve;});}
  });
  const node={getAttribute:async key=>key==='x-inlay-inline-shot'?id:null,querySelector(){painted++;}};
  assert.equal(calls,0);
  const pending=press(node,id);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls,1);
  id='b';
  finish({cards:[{id:'a'}]});
  await pending;
  assert.equal(painted,0);
});
