import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const runtime = name => readFileSync(new URL('../tools/vendor-patches/'+name+'.js', import.meta.url),'utf8');

test('chat and floating viewer share a single host callback through detach and rebind', async () => {
  const source = runtime('float-viewer-input');
  const listen = runInNewContext(source.slice(source.indexOf('const nxDocumentBindings'),source.indexOf('async function nxFloatListen'))+';nxListenMove');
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
    listen(doc,async () => { chat++; }),listen({...doc},() => { viewer++; })
  ]);
  assert.equal(binds,1);
  for(let i=0;i<100;i++) send({clientX:i});
  await stopViewer();
  send({clientX:100});
  assert.deepEqual([chat,viewer,drops],[101,100,0]);
  await stopChat();
  await stopChat();
  assert.equal(drops,1);
  const stop = await listen(doc, () => {});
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

test('moving across chat coalesces history probes and keeps the last hover during a slow read', async ctx => {
  ctx.mock.timers.enable({apis:['setTimeout','Date'],now:1000});
  let calls = 0, finish;
  const doc = {querySelectorAll() { calls++; return new Promise(resolve => {finish=resolve;}); }};
  const t = {hostDoc:doc};
  const hover = runInNewContext(runtime('image-history-runtime')+';omniHistoryHover',{
    t, Date, setTimeout, clearTimeout, nxUnwrapSafeNodes: nodes => nodes
  });
  for(let i=0;i<50;i++) {await hover();ctx.mock.timers.tick(10);}
  assert.equal(calls,0);
  ctx.mock.timers.tick(100);
  assert.equal(calls,1);
  await hover();
  ctx.mock.timers.tick(150);
  assert.equal(calls,1);
  finish([]);
  await new Promise(resolve => setImmediate(resolve));
  ctx.mock.timers.tick(110);
  assert.equal(calls,2);
  finish([]);
  t.uiOpen=true;
  await hover();
  ctx.mock.timers.tick(200);
  assert.equal(calls,2);
});
