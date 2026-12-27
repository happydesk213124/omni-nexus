import { workPool } from '../core/util/work-pool';
import type { FetchLikeResponse } from './nai/http';

function wait(ms:number,signal:AbortSignal){
  return new Promise<void>((resolve,reject)=>{
    const cancel=()=>{clearTimeout(timer);reject(signal.reason);};
    const timer=setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve();},ms);
    signal.addEventListener('abort',cancel,{once:true});
  });
}

// Serialize only start times, so a slow response doesn't hold the next search.
// Share the burst across the list, wardrobe, imports and automatic tag lookups.
export function requestGate(interval:number){
  const start=workPool(1);
  let last=-Infinity, burst=0, pausedUntil=0;
  return async (signal:AbortSignal,fetch:()=>Promise<FetchLikeResponse>)=>{
    for(let attempt=0;;attempt++){
      await start(async()=>{
        for(;;){
          signal.throwIfAborted();
          const now=Date.now();
          // Long provider lockouts must not strand a whole import behind the first tile.
          if(pausedUntil-now>30000)throw Error('API 요청 실패 (429)');
          if(now-last>=5000)burst=0;
          const gap=interval&&burst>=10?1000:interval;
          const delay=Math.max(last+gap,pausedUntil)-now;
          if(delay<=0){last=now;burst++;return;}
          await wait(delay,signal);
        }
      });
      signal.throwIfAborted();
      const response=await fetch();
      if(response.status!==429)return response;
      const retry=response.headers?.get?.('Retry-After')?.trim();
      const now=Date.now();
      const until=retry&&/^\d+$/.test(retry)?now+Number(retry)*1000:Date.parse(retry||'');
      burst=10;
      pausedUntil=Math.max(pausedUntil,Number.isFinite(until)?Math.max(now+1000,until):now+5000);
      if(attempt||pausedUntil-now>30000)return response;
    }
  };
}

export const danSearch=requestGate(200);
export const gelSearch=requestGate(500);
export const thumbnail=requestGate(0);
export const download=workPool(4);
