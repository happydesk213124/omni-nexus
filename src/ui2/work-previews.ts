import { workPool } from '../core/util/work-pool';

// Re-entering the viewport may race a cancelled request for the same tile.
export function previewQueue(signal:AbortSignal,paint:(tile:HTMLElement,task:AbortSignal)=>Promise<void>){
  const pool=workPool(4);
  const jobs=new Map<HTMLElement,AbortController>();
  signal.addEventListener('abort',()=>{
    for(const job of jobs.values())job.abort();
    jobs.clear();
  },{once:true});
  return {
    show(tile:HTMLElement){
      if(signal.aborted||jobs.has(tile))return;
      const job=new AbortController();
      jobs.set(tile,job);
      void pool(async()=>{
        try{if(!job.signal.aborted)await paint(tile,job.signal);}
        finally{if(jobs.get(tile)===job)jobs.delete(tile);}
      });
    },
    hide(tile:HTMLElement){
      jobs.get(tile)?.abort();
      jobs.delete(tile);
    }
  };
}
