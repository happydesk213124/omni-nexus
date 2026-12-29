import { fillPhoneGraph, parsePhoneGraph, phoneWiring, withPhoneLoras } from '../../domain/comfy/nightmare-template';
import type { NaiSettings, ShotCharacter } from '../../core/types';
import { base64ToBytes, bytesToBase64Async, isPngBytes } from '../../core/util/bytes';
import { dbg } from '../../core/debug';
import { imageDimensions } from '../../domain/nai/image-output';
import { phoneKnobs, phonePrompt, phoneSupport, pictureParams, referenceGraph, type PhoneReferences } from '../../domain/comfy/nightmare';
import { phoneRequest, phoneResult, phoneCatalog, readPhoneFlow } from './nightmare-api';
export { nightmareCatalog } from './nightmare-api';

export interface NightmareRun {
  model: string; width: number; height: number;
  steps: number; cfg_scale: number; sampler: string; use_coords: boolean;
}
interface NativeReply { results?: {kind:string;url:string;node?:string}[]; failed?: unknown[] }
interface TextReply { images?: string[]; info?: string }

// Runs inside the same guard and image lock as ComfyUI. Choose one route before
// posting. A failed response never means it is safe to submit the job twice.
export async function nightmareImage(nai: NaiSettings, main: string, neg: string,
  captions: readonly ShotCharacter[], seed: number, timeout: number, coords = false,
  references?: PhoneReferences): Promise<[ArrayBuffer, number, NightmareRun]> {
  const flow = nai.nightmare_flow || 'auto';
  const graph = flow === 'custom' ? parsePhoneGraph(nai.nightmare_workflow_json) : null;
  const swap = flow === 'swap_t2i';
  const nodes = graph?.nodes ?? (flow === 'auto' || flow === 'txt2img' || swap ? null : await readPhoneFlow(nai, flow));
  const saved = nodes && phoneWiring(nodes,flow,nai.nightmare_output);
  const node = saved?.node;
  const followsPhone = !nai.nightmare_model && (!node?.params?.model || node.params.model === '[[model]]');
  const catalog = await phoneCatalog(nai,false,followsPhone);
  const explicit = nai.nightmare_model;
  const details = catalog.details || [];
  const graphModel = node?.params?.model;
  const family = graph && node?.type.split('.')[0];
  const matches = (m:typeof details[number]) => m.family.toLowerCase().replaceAll('_','') === family;
  const fallback = family ? details.find(m=>matches(m) && m.id === catalog.selected) || details.find(matches) : null;
  const selected = explicit || (graphModel === '[[model]]' ? '' : graphModel) || fallback?.id || catalog.selected;
  let model = details.find(m => m.id === selected) || (!selected && details.length === 1 ? details[0] : undefined);
  if (swap && !explicit && !phoneSupport(model).swap) model = details.find(m => phoneSupport(m).swap);
  const support = phoneSupport(model);
  if (swap && !support.swap) throw new Error('Nightmare에 설치한 Swap 모델을 골라 주세요.');
  const usePictures = references && nai.nightmare_references !== false && flow !== 'txt2img';
  const capacity = support.ip || catalog.snap ? support.count : 0;
  if (saved?.shared && usePictures && support.count) {
    throw new Error('참고 그림이 다른 입력에도 연결돼 있어요. 앱에서 참고용 이미지 칸을 따로 연결하거나 옴니 참고 그림을 꺼 주세요.');
  }
  const ports = saved?.images ?? ['image','second'];
  const limit = Math.min(capacity, ports.length);
  const pictures = usePictures && limit ? await references(limit, support.style) : [];
  // Clear only unfilled Omni references on this run. Never leave a previous
  // character's photo or drawing in an optional slot on the phone.
  const empty = saved && usePictures && support.count ? ports.slice(pictures.length) : [];
  // A saved layout takes precedence on the phone. A second JSON layout
  // would be interpreted as its literal scene caption.
  let fixedLayout = false;
  if (support.moss && node?.params?.moss_layout) {
    try { fixedLayout = !!JSON.parse(node.params.moss_layout)?.items?.length; } catch { /* no valid boxes */ }
  }
  const pair = phonePrompt(nai,main,neg,captions,coords && !fixedLayout,support.moss);
  const {prompt, negative} = pair;
  const use_coords = !!pair.boxed && (!graph ||
    /\[\[\s*(?:pos|moss_prompt)\s*\]\]|\{\{\s*risu_prompt\s*\}\}/i.test(saved?.prompt.params?.prompt || ''));
  let buffer: ArrayBuffer;
  let used: Record<string,string> = {};
  let name = model?.id || selected || 'Nightmare';
  dbg('nightmare.flow', {message: flow + ' · ' + name + ' · ' +
    (pictures[0]?.style ? '그림체 참고' : '인물 참고 ' + pictures.length + '장') + (use_coords ? ' · MOSS 좌표' : '')});
  if (saved || swap || pictures.length) {
    if (!model) throw new Error('Nightmare에서 모델 목록을 다시 불러오고 모델을 골라 주세요.');
    if (graph && !explicit && !graphModel) (node!.params ||= {}).model = model.id;
    const knobs = phoneKnobs(nai,model,seed,node);
    if (pictures[0]) Object.assign(knobs,pictureParams(model,pictures[0],node));
    const images: Record<string,string> = Object.create(null);
    for (const [i,picture] of pictures.entries()) images[ports[i]!] = await bytesToBase64Async(picture.bytes);
    // Per-node overrides keep unrelated prompts, LoRAs and downstream samplers intact.
    // A root model override resets the entire graph's recipe in Nightmare.
    const override = !!explicit && explicit !== node?.params?.model && node?.params?.model !== '[[model]]';
    if (override && saved?.multiple) {
      throw new Error('여러 단계의 모델이 함께 바뀔 수 있어요. 모델을 「플로우 설정 그대로」로 두고 앱에서 원하는 단계만 바꿔 주세요.');
    }
    const filled = graph && fillPhoneGraph(graph,model,nai,main,captions,pair,seed,knobs,images,empty);
    const blanks = Object.fromEntries(empty.map(id=>[id,{uri:'',drawing:''}]));
    const body = filled ? {
      graph:filled,
      ...(override ? {model:model.id} : {}),
      params:{[node!.id]:knobs},
    } : saved && node ? {
      flow, ...(override ? {model:model.id} : {}),
      params:{...blanks,[saved.prompt.id]:{prompt:withPhoneLoras(saved.prompt.params?.prompt,prompt),negative},[node.id]:knobs},
    } : {
      ...(pictures.length ? {graph:referenceGraph(model,pictures.length)} : {flow}),
      model:model.id, prompt, negative, ...(pictures.length ? {params:{generate:knobs}} : knobs),
    };
    const result = await phoneRequest<NativeReply>(nai,'/run',timeout,{...body,...(pictures.length ? {images} : {})});
    const results = result.results?.filter(r=>r.kind === 'image') || [];
    const only = results.length === 1 ? results[0] : undefined;
    const path = saved?.output && (!only || only.node)
      ? results.find(r=>r.node === saved.output)?.url : only?.url;
    if (!path || result.failed?.length) throw new Error('Nightmare 플로우에서 그림을 완성하지 못했어요. 앱의 실행 기록을 확인해 주세요.');
    buffer = await phoneResult(nai,path,timeout);
    const templateValues = filled?.nodes.find(n=>n.id === node?.id)?.params;
    used = {...(override ? {} : templateValues || node?.params), ...knobs} as Record<string,string>;
  } else {
    const reply = await phoneRequest<TextReply>(nai, '/sdapi/v1/txt2img', timeout, {
      prompt, negative_prompt:negative, seed,
      ...(nai.nightmare_auto_size !== false ? {width:nai.width,height:nai.height} : {}),
      ...(explicit ? { override_settings:{sd_model_checkpoint:explicit} } : {}),
      ...(nai.nightmare_sampler ? { sampler_name:nai.nightmare_sampler } : {}),
      ...(nai.nightmare_custom ? {steps:nai.nightmare_steps,cfg_scale:nai.nightmare_cfg} : {}),
    });
    const image = reply.images?.[0];
    if (typeof image !== 'string' || !image) throw new Error('Nightmare에서 완성된 그림을 받지 못했어요.');
    buffer = base64ToBytes(image.replace(/^data:image\/png;base64,/i, '')).buffer as ArrayBuffer;
    try {
      const info = JSON.parse(reply.info || '{}');
      name = info.sd_model_name || name;
      used = info.used || {};
    } catch { /* the PNG is still usable */ }
  }
  if (buffer.byteLength < 33 || !isPngBytes(new Uint8Array(buffer))) throw new Error('Nightmare 응답이 PNG 그림이 아니에요.');
  const dims = imageDimensions(buffer);
  if (!dims) throw new Error('Nightmare 그림 크기를 확인할 수 없어요.');
  return [buffer, seed, {
    ...dims, model:name, use_coords,
    steps: Number(used.steps ?? (nai.nightmare_custom ? nai.nightmare_steps : model?.steps ?? 0)),
    cfg_scale: Number(used.cfg ?? (nai.nightmare_custom ? nai.nightmare_cfg : model?.cfg ?? 0)),
    sampler: String(used.scheduler || nai.nightmare_sampler || model?.scheduler || ''),
  }];
}
