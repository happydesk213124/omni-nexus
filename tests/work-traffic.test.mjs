import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const bundle=await build({stdin:{contents:`
  export {danSearch,download} from './src/providers/work-traffic';
  export {previewQueue} from './src/ui2/work-previews';
`,resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
const moduleUrl='data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64');
const flush=()=>new Promise(resolve=>setImmediate(resolve));

test('visible tiles keep searching while eight thumbnail downloads are blocked',async t=>{
  const api=await import(moduleUrl+'#throughput');
  t.mock.timers.enable({apis:['Date','setTimeout'],now:10000});
  const controller=new AbortController(), release=Promise.withResolvers();
  const starts=[],done=[];
  let active=0,peak=0;
  const queue=api.previewQueue(controller.signal,async(tile,signal)=>{
    try {
      await api.danSearch(signal,async()=>{starts.push(Date.now());return {status:200};});
      await api.download(async()=>{
        peak=Math.max(peak,++active);
        await release.promise;
        active--;
        done.push(tile);
      });
    } catch(e){if(!signal.aborted)throw e;}
  });
  for(let tile=1;tile<=31;tile++)queue.show(tile);
  queue.hide(20);
  await flush();
  for(let n=1;n<30;n++){t.mock.timers.tick(100);await flush();}
  release.resolve();await flush();
  assert.equal(peak,8);
  assert.equal(starts.length,30);
  assert.ok(starts.every((time,i)=>time===10000+100*i));
  assert.equal(done.length,30);
  assert.ok(!done.includes(20));
  controller.abort();
});

test('a 429 pauses other Danbooru searches and the retry respects the shared start interval',async t=>{
  const api=await import(moduleUrl+'#cooldown');
  t.mock.timers.enable({apis:['Date','setTimeout'],now:30000});
  const signal=new AbortController().signal,times=[];
  const fetch=async()=>{
    times.push(Date.now());
    return times.length===1?new Response(null,{status:429,headers:{'Retry-After':'3'}}):{status:200};
  };
  const pending=api.danSearch(signal,fetch);
  await flush();
  const other=api.danSearch(signal,fetch);
  t.mock.timers.tick(2999);await flush();
  assert.deepEqual(times,[30000]);
  t.mock.timers.tick(1);await flush();
  t.mock.timers.tick(100);await flush();
  assert.deepEqual(times,[30000,33000,33100]);
  assert.deepEqual((await Promise.all([pending,other])).map(r=>r.status),[200,200]);
});
