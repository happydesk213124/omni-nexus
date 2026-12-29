import type { NaiSettings } from '../core/types';
import { Mutex } from '../core/util/async';
import { sha256Hex } from '../core/util/bytes';
import { dbg } from '../core/debug';
import type { PhoneModel } from '../domain/comfy/nightmare';
import { psGet, psRemove, psSet } from './device-store';

export interface PhoneCatalog {
  models: string[]; samplers: string[];
  details?: PhoneModel[]; flows?: string[]; snap?: boolean; selected?: string;
}

// Keep one snapshot outside settings and their exports. Canvas contents, images
// and credentials do not belong in the picker cache.
const key = 'onx_nightmare_catalog_v1';
const disk = new Mutex();
interface Session {
  url: string; token: string; fingerprint?: string;
  ready: Promise<void>; data?: PhoneCatalog; loading?: Promise<PhoneCatalog>;
}
let active: Session | undefined;
const matches = (nai: NaiSettings) => active && active.url === nai.nightmare_url && active.token === nai.nightmare_api_key;
const strings = (v:unknown): v is string[] => Array.isArray(v) && v.every(s=>typeof s === 'string');
function valid(data: PhoneCatalog | undefined): data is PhoneCatalog {
  return !!data && strings(data.models) && strings(data.samplers)
    && (data.flows === undefined || strings(data.flows))
    && (data.details === undefined || (Array.isArray(data.details) && data.details.every(m =>
      typeof m?.id === 'string' && typeof m.family === 'string' && (!m.features || strings(m.features)))));
}

// Start a local read at boot without blocking the rest of the plugin. A changed
// endpoint invalidates even an in-flight request from the previous connection.
export function syncPhoneCatalog(nai: NaiSettings): void {
  if (matches(nai)) return;
  const previous = active;
  active = undefined;
  if (previous) void disk.run(()=>psRemove(key));
  if (!nai.nightmare_api_key || !nai.nightmare_url) return;
  const session: Session = {url:nai.nightmare_url,token:nai.nightmare_api_key,ready:Promise.resolve()};
  active = session;
  session.ready = disk.run(async () => {
    session.fingerprint = await sha256Hex(new TextEncoder().encode(JSON.stringify([session.url,session.token])));
    if (previous || session !== active) return;
    const raw = await psGet(key);
    const saved = (typeof raw === 'string' ? JSON.parse(raw) : raw) as {fingerprint?:string; data?:PhoneCatalog} | null;
    if (saved?.fingerprint === session.fingerprint && valid(saved.data)) session.data = saved.data;
  }).catch(()=>{ dbg('nightmare.catalog',{message:'목록을 복원하지 못했어요.'},'warn'); });
}

// The UI may open before the local read finishes. Expose only the label
// data and the per-connection readiness promise, never the credentials.
export function cachedPhoneCatalog(nai: NaiSettings) {
  return active && matches(nai) ? {data:active.data, ready:active.ready} : undefined;
}

export async function loadPhoneCatalog(nai: NaiSettings, refresh: boolean,
  discover: (previous?: PhoneCatalog)=>Promise<PhoneCatalog>): Promise<PhoneCatalog> {
  const session = matches(nai) ? active : undefined;
  if (!session) return discover();
  await session.ready;
  if (session !== active) throw new Error('Nightmare 연결이 바뀌었어요. 다시 시도해 주세요.');
  if (session.loading) return session.loading;
  if (!refresh && session.data) return session.data;
  session.loading = discover(session.data).then(async data => {
    if (session !== active) throw new Error('Nightmare 연결이 바뀌었어요. 다시 시도해 주세요.');
    session.data = data;
    if (session.fingerprint) {
      await disk.run(()=>psSet(key,{fingerprint:session.fingerprint,data}))
        .catch(()=>{ dbg('nightmare.catalog',{message:'목록을 이번 실행에서만 사용해요.'},'warn'); });
    }
    return data;
  }).finally(()=>{ session.loading = undefined; });
  return session.loading;
}
