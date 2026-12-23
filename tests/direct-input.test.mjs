import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';

test('SafeDOM direct input ignores blank clicks, survives replacement and isolates document-only hosts',async()=>{
  const built=await build({stdin:{contents:`import {installHostInput} from './src/services/host-input';
    window.installHostInput=installHostInput;`,resolveDir:process.cwd()},bundle:true,write:false,format:'iife'});
  const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  const errors=[];
  async function open(legacy=false,broken=false) {
    const page=await browser.newPage();
    page.setDefaultTimeout(5000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.setContent('<main><div class="default-chat-screen" style="height:300px"><div id="rows"><button data-omni-action="tag">tag</button><div data-inlay-inline-shot="42"><div class="inray-clip"><div class="inray-image-plane">image</div><button data-inray-fav="42">fav</button><button data-inray-del="42">delete</button><button data-inray-fs="42">open</button><button data-inray-refresh="42">reroll</button><button data-inray-history="pin">pin</button></div></div></div></div></main>');
    await page.addScriptTag({content:built.outputFiles[0].text});
    await page.evaluate(async({legacy,broken,source})=>{
      window.calls=[];window.wired=new WeakSet();window.stats={cb:0,read:0,active:0};
      let serial=0;
      class Safe {
        constructor(el){this.el=el;this.ids=new Map();}
        async createElement(tag){return new Safe(document.createElement(tag));}
        async matches(selector){stats.read++;return this.el.matches(selector);}
        async getParent(){return this.el.parentElement?new Safe(this.el.parentElement):null;}
        async getOuterHTML(){stats.read++;return this.el.outerHTML;}
        async getBoundingClientRect(){stats.read++;return this.el.getBoundingClientRect();}
        async querySelector(s){stats.read++;const el=this.el.querySelector(s);return el?new Safe(el):null;}
        async querySelectorAll(s){stats.read++;return [...this.el.querySelectorAll(s)].map(el=>new Safe(el));}
        async setAttribute(name,value){if(!name.startsWith('x-'))throw Error(name);this.el.setAttribute(name,value);}
        async addEventListener(type,fn,opt) {
          const el=broken?document:this.el, id=String(++serial);
          const listener=e=>{stats.cb++;fn({type,clientX:e.clientX,clientY:e.clientY,button:e.button,buttons:e.buttons});};
          el.addEventListener(type,listener,opt);stats.active++;if(type==='click')wired.add(el);
          this.ids.set(id,()=>{el.removeEventListener(type,listener,opt);stats.active--;});return id;
        }
        async removeEventListener(type,id){this.ids.get(id)?.();this.ids.delete(id);}
      }
      const doc=new Safe(document.documentElement);
      window.risuai={getRootDocument:async()=>doc,onUnload:async fn=>{window.shutdown=fn;},
        createMutationObserver:async fn=>{const ob=new MutationObserver(fn);return {observe:async(n,o)=>ob.observe(n.el,o),disconnect:async()=>ob.disconnect()};}};
      await window.installHostInput(legacy);
      if(legacy)return;
      Object.assign(window,{t:{},omniBindModuleButton:async n=>({kind:n.el.dataset.omniAction,index:1}),
        runMsgChipAction:kind=>calls.push(kind),omniRelease:()=>{},omniHistoryHit:()=>calls.push('history'),
        omniChatImageAction:(doc,ev,node,kind)=>calls.push(kind)});
      window.stop=new Function(source+';return nxBindChatControls')()(window.__OMNI_INPUT__,doc,
        ev=>calls.push(ev.nxKind),()=>calls.push('up'),()=>calls.push('cancel'));
    },{legacy,broken,source:readFileSync('tools/vendor-patches/direct-input.js','utf8')});
    if(!legacy)await page.waitForFunction(()=>stats.active>=12);
    return page;
  }
  try{
    const page=await open();
    const before=await page.evaluate(()=>({...stats}));
    for(let i=0;i<20;i++)await page.mouse.click(200,240);
    assert.deepEqual(await page.evaluate(()=>stats),before);
    for(const name of ['tag','fav','open','reroll','pin'])await page.getByText(name,{exact:true}).click();
    await page.mouse.move(10,35);await page.mouse.down();await page.mouse.move(300,230);await page.mouse.up();
    assert.deepEqual(await page.evaluate(()=>calls),['tag','fav','fs','up','refresh','up','history','image','up']);
    const retire=await page.evaluate(()=>{
      const node=document.querySelector('#rows');
      window.oldButton=node.querySelector('button');
      node.innerHTML='<button data-omni-action="next">next</button>';
      return stats.active;
    });
    await page.waitForFunction(n=>stats.active<n,retire);
    await page.evaluate(()=>{oldButton.click();document.querySelector('button').click();});
    assert.deepEqual(await page.evaluate(()=>calls.slice(9)),['next']);
    await page.evaluate(()=>{
      const button=document.querySelector('button');
      button.replaceWith(button.cloneNode(true));
    });
    await page.waitForFunction(()=>wired.has(document.querySelector('button')));
    await page.getByText('next',{exact:true}).click();
    assert.deepEqual(await page.evaluate(()=>calls.slice(9)),['next','next']);
    await page.evaluate(async()=>{await stop();await shutdown();});
    assert.equal(await page.evaluate(()=>stats.active),0);
    const unsafe=await open(false,true);
    await unsafe.getByText('fav',{exact:true}).click();
    assert.ok(await unsafe.evaluate(()=>stats.cb>5),'old host sends one click to unrelated buttons');
    assert.deepEqual(await unsafe.evaluate(()=>calls),[],'never run delete, reroll or favorite on unrelated clicks');
    const compat=await open(true,true);
    assert.equal(await compat.evaluate(()=>typeof window.__OMNI_INPUT__),'undefined');
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
