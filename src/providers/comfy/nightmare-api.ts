import type { NaiSettings } from '../../core/types';
import { withTimeout } from '../../core/util/async';
import { networkFetch, readResponseBytes } from '../nai/http';
import type { PhoneModel, PhoneNode } from '../../domain/comfy/nightmare';
import { fetchJsonCompat } from './json';

function connection(nai: NaiSettings) {
  const token = String(nai.nightmare_api_key || '').trim();
  if (!token) throw new Error('Nightmare 앱의 API 토큰을 입력해 주세요.');
  const base = String(nai.nightmare_url || '').trim().replace(/(?:\/sdapi\/v1(?:\/txt2img)?)?\/*$/i, '');
  if (!/^https?:\/\/[^\s/?#@]+$/i.test(base)) throw new Error('Nightmare 서버 주소만 입력해 주세요. 예) http://127.0.0.1:8820');
  return {base, Authorization: 'Bearer ' + token};
}

export async function phoneRequest<T>(nai: NaiSettings, path: string, timeout = 15000, payload?: object): Promise<T> {
  const {base, Authorization} = connection(nai);
  const { status, data } = await withTimeout(fetchJsonCompat<T>(base + path, {
    method: payload ? 'POST' : 'GET', requestTimeoutMs: timeout, redirect: 'error',
    headers: { Authorization, ...(payload ? { 'Content-Type': 'application/json' } : {}) },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  }), timeout, 'Nightmare');
  if (status === 401 || status === 403) throw new Error('Nightmare API 토큰을 확인해 주세요.');
  const error = (data as {error?: unknown} | null)?.error;
  if (status < 200 || status >= 300 || error || !data) {
    if (/8 elite/i.test(String(error))) throw new Error('이 기기에서는 MOSS 인물 참고를 쓸 수 없어요. 옴니 참고 그림을 꺼 주세요.');
    if (/snapref|ip.adapter|download/i.test(String(error))) {
      throw new Error('Nightmare 앱에서 해당 모델의 참고 그림 기능을 한 번 실행해 필요한 파일을 설치해 주세요.');
    }
    if (status === 409 || status === 429) throw new Error('Nightmare에서 진행 중인 작업과 모델 설치를 확인해 주세요.');
    throw new Error('Nightmare 요청 실패 (HTTP ' + status + ') · ' +
      (payload ? '앱에서 모델과 플로우의 입력·출력 연결을 확인해 주세요.' : '서버 주소와 앱의 API를 확인해 주세요.'));
  }
  return data;
}

// Do not follow a URL supplied by a remote flow with our Authorization header.
export async function phoneResult(nai: NaiSettings, path: string, timeout: number) {
  if (!/^\/results\/[\w-]+\/[\w-]+\.png$/i.test(path)) throw new Error('Nightmare 결과 경로를 확인할 수 없어요.');
  const {base, Authorization} = connection(nai);
  const response = await withTimeout(networkFetch(base + path, {
    method:'GET', requestTimeoutMs:timeout, redirect:'error', headers:{Authorization},
  }), timeout, 'Nightmare');
  if (!response || response.ok === false || Number(response.status) >= 300) throw new Error('Nightmare 그림을 받지 못했어요.');
  return readResponseBytes(response, { deadline:Date.now()+timeout });
}

interface FlowCatalog {
  recipes?: {id:string; runs_here?:boolean}[];
  saved?: string[];
}
export interface PhoneCatalog {
  models: string[]; samplers: string[];
  details?: PhoneModel[]; flows?: string[]; snap?: boolean; selected?: string;
}

// Cache connection metadata only. A named flow or the canvas can change its
// wiring in the phone, so read its schema immediately before running it.
let last: {url:string; key:string; time:number; selectedAt:number; catalog:Promise<PhoneCatalog>} | undefined;
async function discover(nai: NaiSettings): Promise<PhoneCatalog> {
  const ids = await phoneRequest<{model_name?:string;title?:string}[]>(nai,'/sdapi/v1/sd-models');
  if (!Array.isArray(ids)) throw new Error('Nightmare 모델 목록을 읽지 못했어요.');
  const list = await phoneRequest<{name?:string}[]>(nai,'/sdapi/v1/samplers');
  const models = ids.map(row => String(row?.model_name || row?.title || '')).filter(Boolean);
  const samplers = Array.isArray(list) ? list.map(row => String(row?.name || '')).filter(Boolean) : [];
  // Older A1111-only servers must still be able to draw with the original API.
  const native = await phoneRequest<{models:PhoneModel[]}>(nai,'/models').catch(() => null);
  if (!Array.isArray(native?.models)) return {models,samplers};
  const flows = await phoneRequest<FlowCatalog>(nai,'/flows').catch(() => null);
  const selected = await currentModel(nai);
  const saved = Array.isArray(flows?.saved) ? flows.saved.filter(s => typeof s === 'string' && s.startsWith('saved:')) : [];
  const details = native.models.filter(m => m && models.includes(m.id) && typeof m.family === 'string');
  return {models,samplers,details,selected,
    flows: flows ? ['current','txt2img','swap_t2i', ...saved] : ['txt2img'],
    snap: !!flows?.recipes?.some(r => r.id === 'snapref' && r.runs_here !== false)};
}
async function currentModel(nai: NaiSettings) {
  return (await phoneRequest<{sd_model_checkpoint:string}>(nai,'/sdapi/v1/options').catch(() => null))?.sd_model_checkpoint;
}

export async function phoneCatalog(nai: NaiSettings, refresh = false) {
  if (refresh || !last || last.url !== nai.nightmare_url || last.key !== nai.nightmare_api_key || Date.now()-last.time > 300000) {
    const entry = {url:nai.nightmare_url, key:nai.nightmare_api_key, time:Date.now(), selectedAt:Date.now(), catalog:discover(nai)};
    last = entry;
    try { return await entry.catalog; }
    catch (error) { if (last === entry) last = undefined; throw error; }
  }
  const cache = last;
  const catalog = await cache.catalog;
  if (catalog.details && !nai.nightmare_model && Date.now()-cache.selectedAt > 30000) {
    catalog.selected = await currentModel(nai);
    cache.selectedAt = Date.now();
  }
  return catalog;
}

export function nightmareCatalog(nai: NaiSettings) { return phoneCatalog(nai, true); }

export async function readPhoneFlow(nai: NaiSettings, flow: string) {
  if (flow !== 'current' && !/^saved:[^/\\]+$/.test(flow)) throw new Error('Nightmare 플로우를 다시 골라 주세요.');
  const {nodes} = await phoneRequest<{nodes:PhoneNode[]}>(nai, '/flows/' + encodeURIComponent(flow));
  const node = nodes?.find(n => n.type?.endsWith('.sample') && nodes.some(p => p.id === n.inputs?.prompt && p.type === 'core.prompt'));
  if (!node) throw new Error('글로 그림을 만드는 Nightmare 플로우를 골라 주세요.');
  const ports = ['reference','reference_2'].map(k => node.inputs?.[k]);
  const images = ports.filter((id): id is string => !!id && nodes.some(n => n.id === id && n.type === 'core.image'));
  // An image node can feed a pose or a mask too. Replacing it would silently
  // change those inputs, even though the saved graph itself is untouched.
  const shared = images.some(id => nodes.reduce((n, item) =>
    n + Object.values(item.inputs || {}).filter(input => input === id).length, 0) > 1);
  return {node, images, shared};
}
