import type { NaiSettings, ShotCharacter } from '../../core/types';
import { withTimeout } from '../../core/util/async';
import { base64ToBytes, isPngBytes } from '../../core/util/bytes';
import { imageDimensions } from '../../domain/nai/image-output';
import { comfyPromptPair } from '../../domain/prompt/nai-to-comfy';
import { fetchJsonCompat } from './json';

// Keep credentials out of URLs (including the network log). Use Nightmare's
// A1111 interface, which returns one PNG without a second download or polling.
async function request(nai: NaiSettings, path: string, timeout: number, payload?: object): Promise<unknown> {
  const token = String(nai.nightmare_api_key || '').trim();
  if (!token) throw new Error('Nightmare 앱의 API 토큰을 입력해 주세요.');
  const base = String(nai.nightmare_url || '').trim().replace(/(?:\/sdapi\/v1(?:\/txt2img)?)?\/*$/i, '');
  if (!/^https?:\/\/[^\s/?#@]+$/i.test(base)) throw new Error('Nightmare 서버 주소만 입력해 주세요. 예) http://127.0.0.1:8820');
  const { status, data } = await withTimeout(fetchJsonCompat<unknown>(base + '/sdapi/v1/' + path, {
    method: payload ? 'POST' : 'GET', requestTimeoutMs: timeout, redirect: 'error',
    headers: { Authorization: 'Bearer ' + token, ...(payload ? { 'Content-Type': 'application/json' } : {}) },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  }), timeout, 'Nightmare');
  if (status === 401 || status === 403) throw new Error('Nightmare API 토큰을 확인해 주세요.');
  if (status === 409 || status === 429) throw new Error('Nightmare의 모델 설치 여부와 진행 중인 작업을 확인해 주세요.');
  if (status < 200 || status >= 300) throw new Error(`Nightmare 연결 실패 (HTTP ${status}) · 앱의 API와 서버 주소를 확인해 주세요.`);
  return data;
}

export async function nightmareCatalog(nai: NaiSettings) {
  const models = await request(nai, 'sd-models', 15000);
  if (!Array.isArray(models)) throw new Error('Nightmare 모델 목록을 읽지 못했어요.');
  const samplers = await request(nai, 'samplers', 15000);
  return {
    models: models.map(row => String(row?.model_name || row?.title || '')).filter(Boolean),
    samplers: Array.isArray(samplers) ? samplers.map(row => String(row?.name || '')).filter(Boolean) : [],
  };
}

export interface NightmareRun {
  model: string; width: number; height: number;
  steps: number; cfg_scale: number; sampler: string;
}

/** Called inside the shared image lock, after guardPicture and @chN@ expansion.
 * Unlike a workflow, txt2img takes a single positive and negative prompt. */
export async function nightmareImage(nai: NaiSettings, main: string, neg: string,
  captions: readonly ShotCharacter[], seed: number, timeout: number): Promise<[ArrayBuffer, number, NightmareRun]> {
  const weights = nai.nightmare_weights !== false;
  const pairs = [comfyPromptPair(main, neg, weights), ...captions.map(c => comfyPromptPair(c.prompt, c.uc, weights))];
  const model = nai.nightmare_model;
  const reply = await request(nai, 'txt2img', timeout, {
    prompt: pairs.map(p => p.positive).filter(Boolean).join(', '),
    negative_prompt: pairs.map(p => p.negative).filter(Boolean).join(', '),
    seed, width: nai.width, height: nai.height,
    ...(model ? { override_settings: { sd_model_checkpoint: model } } : {}),
    ...(nai.nightmare_sampler ? { sampler_name: nai.nightmare_sampler } : {}),
    ...(nai.nightmare_custom ? { steps: nai.nightmare_steps, cfg_scale: nai.nightmare_cfg } : {}),
  }) as { images?: unknown[]; info?: string } | null;
  const image = reply?.images?.[0];
  if (typeof image !== 'string' || !image) throw new Error('Nightmare에서 완성된 그림을 받지 못했어요.');
  const bytes = base64ToBytes(image.replace(/^data:image\/png;base64,/i, ''));
  if (!isPngBytes(bytes) || bytes.length < 33) throw new Error('Nightmare 응답이 PNG 그림이 아니에요.');
  // The phone may round to its nearest supported canvas or use a different sampler.
  const buffer = bytes.buffer as ArrayBuffer;
  const dims = imageDimensions(buffer);
  if (!dims) throw new Error('Nightmare 그림 크기를 확인할 수 없어요.');
  let info: { sd_model_name?: string; used?: Record<string, string> } | null = null;
  try { info = JSON.parse(reply?.info || '{}'); } catch { /* the PNG is still usable */ }
  return [buffer, seed, {
    ...dims, model: String(info?.sd_model_name || model || 'Nightmare'),
    steps: Number(info?.used?.steps ?? (nai.nightmare_custom ? nai.nightmare_steps : 0)),
    cfg_scale: Number(info?.used?.cfg ?? (nai.nightmare_custom ? nai.nightmare_cfg : 0)),
    sampler: String(info?.used?.scheduler || nai.nightmare_sampler || ''),
  }];
}
