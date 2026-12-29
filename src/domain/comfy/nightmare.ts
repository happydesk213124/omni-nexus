import type { NaiSettings, ShotCharacter } from '../../core/types';
import { insertCharacterPlaceholders } from '../prompt/character-placeholders';
import { comfyPromptPair } from '../prompt/nai-to-comfy';
import { mossPrompt } from './moss-layout';
import { regionCenters, COMFY_REGION_SLOTS } from './regions';

export interface PhoneModel {
  id: string; family: string; label?: string; native?: string; dit?: boolean;
  features?: string[]; steps?: number; cfg?: number; scheduler?: string;
}
export interface PhoneNode {
  id: string; type: string; params?: Record<string, string>; inputs?: Record<string, string>;
  widgets?: Array<{ name: string; options?: string[]; min?: number; max?: number }>;
}
export interface PhonePicture {
  bytes: ArrayBuffer; style: boolean; strength: number;
}
export type PhoneReferences = (limit: number, style: boolean) => Promise<PhonePicture[]>;

export function phoneSupport(model?: PhoneModel) {
  const family = model?.family;
  const swap = family === 'SDXL_SWAP' || family === 'SD15_SWAP';
  const ip = swap && !!model?.features?.includes('ip');
  const anima = family === 'ANIMA_DIT', moss = family === 'MOSS';
  return { swap, ip, anima, moss, count: anima ? 2 : moss || ip ? 1 : 0, style: anima || ip };
}

// Treat a channel preset's @chN@ as an insertion point only in a flat prompt.
// Consuming it earlier would leave MOSS with no separate captions to box.
export function phonePrompt(nai: NaiSettings, main: string, neg: string, captions: readonly ShotCharacter[],
  coords: boolean, moss: boolean) {
  const weights = nai.nightmare_weights !== false;
  const rows = captions.map(c => ({ prompt: String(c.prompt || ''), uc: String(c.uc || '') }));
  const place = coords && rows.filter(c => c.prompt).length > 1;
  if (!moss && place) {
    for (const [i, {x,y}] of regionCenters(captions).entries()) {
      const where = [y < .33 ? 'top' : y > .67 ? 'bottom' : '', x < .4 ? 'left' : x > .6 ? 'right' : ''].filter(Boolean);
      if (where.length && rows[i]!.prompt) rows[i]!.prompt += ', on the ' + where.join(' ');
    }
  }
  const input = moss ? { main: main.replace(/@ch\d+@/g, ''), neg, captions: rows }
    : insertCharacterPlaceholders(main, neg, rows, true);
  const scene = comfyPromptPair(input.main, input.neg, weights);
  const people = input.captions.map((c, i) => ({
    ...comfyPromptPair(c.prompt, c.uc, weights), center_x: captions[i]?.center_x, center_y: captions[i]?.center_y,
  }));
  const negative = [scene, ...people].map(p => p.negative).filter(Boolean).join(', ');
  if (!moss) return { prompt: [scene, ...people].map(p => p.positive).filter(Boolean).join(', '), negative };
  const prompt = mossPrompt(scene.positive, people, coords, nai.width, nai.height);
  const boxed = coords && people.slice(0,COMFY_REGION_SLOTS).filter(c => c.positive.trim()).length > 1;
  // The phone can snap our requested size to its grid. Give it the source
  // dimensions so it rescales the centred boxes at the actual render size.
  return { prompt: boxed
    ? JSON.stringify({ ...JSON.parse(prompt), width: nai.width, height: nai.height }) : prompt, negative, boxed };
}

const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));
const schedulers: Record<string, string> = {
  'Euler': 'euler', 'LCM': 'lcm', 'Euler A': 'euler_a', 'DPM++ 2M': 'dpm', 'DPM++ 2M SDE': 'dpm_sde', 'DPM++ 3M': 'dpm3',
  'DPM++ 3M SDE': 'dpm3_sde', 'DPM++ SDE (2x slower)': 'dpmpp_sde', 'LCM Trailing (DMD2)': 'lcm_trailing',
};

export function phoneKnobs(nai: NaiSettings, model: PhoneModel, seed: number, node?: PhoneNode) {
  const knobs: Record<string, string> = {};
  function set(key: string, value: string | number) {
    const w = node?.widgets?.find(w => w.name === key);
    if (node?.widgets && !w) return;
    if (w?.options?.length && key !== 'aspect' && !w.options.includes(String(value))) return;
    knobs[key] = String(typeof value === 'number' ? clamp(value, w?.min ?? -Infinity, w?.max ?? Infinity) : value);
  }
  set('seed', seed);
  if (nai.nightmare_custom) {
    set('steps', clamp(nai.nightmare_steps, 1, 60));
    set('cfg', clamp(nai.nightmare_cfg, 1, 20));
  }
  const sampler = nai.nightmare_sampler;
  if (sampler) {
    const scheduler = schedulers[sampler];
    const dit = model.dit || model.family === 'ANIMA_DIT' || model.family === 'MOSS';
    if (dit && scheduler === 'dpm') set('scheduler','dpm++2m');
    else if (dit && scheduler === 'dpm_sde') set('scheduler','dpm++2m_sde');
    else if (scheduler && (!dit || ['euler','euler_a','lcm'].includes(scheduler))) set('scheduler', scheduler);
  }
  if (nai.nightmare_auto_size !== false) {
    if (['SDXL_SWAP','SDXL','ANIMA'].includes(model.family)) {
      const ratios = ['1:1','9:7','7:9','4:3','3:4','3:2','2:3','5:3','3:5','16:9','9:16'];
      const delta = (r: string) => { const [w,h] = r.split(':').map(Number); return Math.abs(Math.log(w! * nai.height / (h! * nai.width))); };
      set('aspect', ratios.sort((a,b) => delta(a) - delta(b))[0]!);
    } else if (model.dit || ['ANIMA_DIT','MOSS'].includes(model.family)) {
      const grid = (n: number) => clamp(Math.round(n / 64) * 64, 512, 2048);
      set('width', grid(nai.width));
      set('height', grid(nai.height));
    }
  }
  return knobs;
}

export function pictureParams(model: PhoneModel, picture: PhonePicture, node?: PhoneNode): Record<string, string> {
  const { ip, anima } = phoneSupport(model);
  if (ip) return { ip_adapter: !picture.style && node?.params?.ip_adapter === 'face' ? 'face' : 'plus',
    ip_scale: String(clamp(picture.strength, 0, 1.5)) };
  return { ...(anima ? {ref_takes: picture.style ? 'style' : 'character'} : {}),
    ref_strength: String(clamp(picture.strength, .1, 2)) };
}

// Nightmare's share format. A fresh graph avoids leaving even an empty second
// reference wire on one-person shots. Never edit the phone's saved canvas.
export function referenceGraph(model: PhoneModel, count: number) {
  const types: Record<string, string> = { ANIMA_DIT: 'animadit', MOSS: 'moss', SDXL_SWAP: 'sdxlswap', SD15_SWAP: 'sd15swap' };
  const nodes: PhoneNode[] = [{ id: 'prompt', type: 'core.prompt' }, { id: 'image', type: 'core.image' }];
  if (count > 1) nodes.push({id:'second',type:'core.image'});
  const params: Record<string,string> = {model:model.id};
  if (model.family === 'SD15_SWAP' && model.native && /^\d+x\d+$/.test(model.native)) {
    const [width,height] = model.native.split('x');
    Object.assign(params, {width,height});
  }
  nodes.push({id:'generate',type:types[model.family]+'.sample',params,
    inputs:{ prompt:'prompt',reference:'image',...(count > 1 ? { reference_2:'second' } : {}) }},
    {id:'output',type:'core.output',inputs:{media:'generate'}});
  return {format:2,defaults:1,nodes,requires:[]};
}
