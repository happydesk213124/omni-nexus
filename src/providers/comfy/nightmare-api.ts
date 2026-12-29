import type { NaiSettings } from '../../core/types';
import { withTimeout } from '../../core/util/async';
import { networkFetch, readResponseBytes } from '../nai/http';
import type { PhoneModel, PhoneNode } from '../../domain/comfy/nightmare';
import { fetchJsonCompat } from './json';
import { loadPhoneCatalog, type PhoneCatalog } from '../../storage/nightmare-catalog';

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
async function discover(nai: NaiSettings, previous?: PhoneCatalog): Promise<PhoneCatalog> {
  const ids = await phoneRequest<{model_name?:string;title?:string}[]>(nai,'/sdapi/v1/sd-models');
  if (!Array.isArray(ids)) throw new Error('Nightmare 모델 목록을 읽지 못했어요.');
  const list = await phoneRequest<{name?:string}[]>(nai,'/sdapi/v1/samplers');
  if (!Array.isArray(list)) throw new Error('Nightmare 샘플러 목록을 읽지 못했어요.');
  const models = ids.map(row => String(row?.model_name || row?.title || '')).filter(Boolean);
  const samplers = list.map(row => String(row?.name || '')).filter(Boolean);
  // Older A1111-only servers must still be able to draw with the original API.
  const native = await phoneRequest<{models:PhoneModel[]}>(nai,'/models').catch(() => null);
  if (!Array.isArray(native?.models)) {
    if (previous?.details) throw new Error('Nightmare 모델 정보를 읽지 못해 이전 목록을 유지해요.');
    return {models,samplers};
  }
  const flows = await phoneRequest<FlowCatalog>(nai,'/flows').catch(() => null);
  if (!flows && previous?.flows?.includes('current')) throw new Error('Nightmare 플로우를 읽지 못해 이전 목록을 유지해요.');
  const saved = Array.isArray(flows?.saved) ? flows.saved.filter(s => typeof s === 'string' && s.startsWith('saved:')) : [];
  const details = native.models.filter(m => m && models.includes(m.id) && typeof m.family === 'string')
    .map(({id,family,label,native,dit,features,steps,cfg,scheduler})=>({id,family,label,native,dit,features,steps,cfg,scheduler}));
  return {models,samplers,details,
    flows: flows ? ['current','txt2img','swap_t2i', ...saved] : ['txt2img'],
    snap: !!flows?.recipes?.some(r => r.id === 'snapref' && r.runs_here !== false)};
}
async function currentModel(nai: NaiSettings) {
  return (await phoneRequest<{sd_model_checkpoint:string}>(nai,'/sdapi/v1/options').catch(() => null))?.sd_model_checkpoint;
}

export async function phoneCatalog(nai: NaiSettings, refresh = false, follow = !nai.nightmare_model) {
  let checked = false;
  const catalog = await loadPhoneCatalog(nai,refresh,async previous=>{
    const data = await discover(nai,previous);
    if (data.details && follow) {
      data.selected = await currentModel(nai);
      checked = true;
    }
    return data;
  });
  // Only the app default can change between shots. Named flows and the
  // current canvas still read their actual wiring immediately before use.
  if (catalog.details && follow && !checked) catalog.selected = await currentModel(nai);
  return catalog;
}

export function nightmareCatalog(nai: NaiSettings) { return phoneCatalog(nai, true); }

export async function readPhoneFlow(nai: NaiSettings, flow: string) {
  if (flow !== 'current' && !/^saved:[^/\\]+$/.test(flow)) throw new Error('Nightmare 플로우를 다시 골라 주세요.');
  const {nodes} = await phoneRequest<{nodes:PhoneNode[]}>(nai, '/flows/' + encodeURIComponent(flow));
  if (!Array.isArray(nodes)) throw new Error('Nightmare 플로우를 읽지 못했어요.');
  return nodes;
}
