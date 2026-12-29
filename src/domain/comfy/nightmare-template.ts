import type { NaiSettings, ShotCharacter } from '../../core/types';
import { comfyPromptPair } from '../prompt/nai-to-comfy';
import { normalizeComfyWorkflowJsonText, substituteComfyPlaceholders, type ComfyPlaceholderValues } from './placeholders';
import { comfyRegionValues } from './regions';
import type { PhoneNode, PhoneModel } from './nightmare';

export interface PhoneGraph { format:number; nodes:PhoneNode[]; defaults?:number; requires?:unknown[] }
const positive = /\[\[\s*(?:pos|main|moss_prompt|char[1-6])\s*\]\]|\{\{\s*risu_prompt\s*\}\}/i;
const source = (wire?:string) => wire?.split(':')[0];
const fields = (value:unknown) => !!value && typeof value === 'object' && !Array.isArray(value);

export function parsePhoneGraph(text: string): PhoneGraph {
  if (!text?.trim()) throw new Error('Nightmare 앱에서 내보낸 플로우 JSON을 넣어 주세요.');
  let graph: PhoneGraph;
  try { graph = JSON.parse(normalizeComfyWorkflowJsonText(text)); }
  catch { throw new Error('플로우 JSON을 읽을 수 없어요. 괄호와 따옴표를 확인해 주세요.'); }
  if (![1,2].includes(graph?.format) || !Array.isArray(graph?.nodes) || !graph.nodes.length) {
    throw new Error('Nightmare 앱의 플로우 JSON이 필요해요. ComfyUI 파일은 ComfyUI에서 열어 주세요.');
  }
  const ids = new Set<string>();
  for (const node of graph.nodes) {
    if (typeof node?.id !== 'string' || !node.id || node.id.includes(':') || ids.has(node.id) || typeof node.type !== 'string' ||
      (node.inputs != null && (!fields(node.inputs) || Object.values(node.inputs).some(v => typeof v !== 'string'))) ||
      (node.params != null && !fields(node.params))) throw new Error('플로우의 노드 번호와 연결 형식을 확인해 주세요.');
    ids.add(node.id);
  }
  for (const n of graph.nodes) for (const id of Object.values(n.inputs || {})) {
    if (!ids.has(source(id)!)) throw new Error('플로우에 연결된 노드가 빠졌어요. 앱에서 다시 내보내 주세요.');
  }
  return graph;
}

export function phoneTargets(nodes: PhoneNode[]) {
  const byId = new Map(nodes.map(n=>[n.id,n]));
  return nodes.flatMap(node => {
    if (!node.type.endsWith('.sample')) return [];
    const prompt = byId.get(source(node.inputs?.prompt) || '');
    return prompt?.type === 'core.prompt' ? [{node,prompt,marked:positive.test(prompt.params?.prompt || '')}] : [];
  });
}

export function phoneWiring(nodes: PhoneNode[], node = phoneTargets(nodes)[0]?.node) {
  if (!node) throw new Error('글 입력이 연결된 그림 생성 플로우를 골라 주세요.');
  const ports = ['reference','reference_2'].map(k => source(node.inputs?.[k]));
  const images = ports.filter((id): id is string => !!id && nodes.some(n => n.id === id && n.type === 'core.image'));
  // A pose or mask sharing a source would silently change with the portrait.
  const shared = images.some(id => nodes.reduce((n, item) =>
    n + Object.values(item.inputs || {}).filter(input => source(input) === id).length, 0) > 1);
  return {node, images, shared};
}

export function templateWiring(graph:PhoneGraph) {
  const target = phoneTargets(graph.nodes).find(t => t.marked);
  if (!target) throw new Error('그림을 그릴 프롬프트에 [[pos]]를 넣거나 「Omni용으로 바꾸기」를 눌러 주세요.');
  return phoneWiring(graph.nodes,target.node);
}

// Only widget values take substitutions. A prompt must never change a wire,
// create a node or supply a file path. The saved template stays untouched.
export function fillPhoneGraph(graph:PhoneGraph, model:PhoneModel, nai:NaiSettings, main:string, captions:readonly ShotCharacter[],
  pair:{prompt:string;negative:string}, seed:number, knobs:Record<string,string>, images: Record<string,string>) {
  const width = Number(knobs.width || nai.width), height = Number(knobs.height || nai.height);
  const values:ComfyPlaceholderValues = {
    ...comfyRegionValues(captions,width,height),
    pos:pair.prompt, moss_prompt:pair.prompt, neg:pair.negative, seed, width, height,
    main:comfyPromptPair(main.replace(/@ch\d+@/g,''),'',nai.nightmare_weights !== false).positive,
    steps:knobs.steps || model.steps || nai.nightmare_steps, cfg:knobs.cfg || model.cfg || nai.nightmare_cfg,
    model:model.id, aspect:knobs.aspect || '1:1', scheduler:knobs.scheduler || model.scheduler || '',
  };
  for (let i=0; i<6; i++) {
    const c = captions[i];
    values['char'+(i+1)] = c ? comfyPromptPair(c.prompt,c.uc,nai.nightmare_weights !== false).positive : '';
  }
  const nodes = graph.nodes.map(n => {
    const params:Record<string,unknown> = {...n.params};
    if (n.type === 'core.image') {
      if (Object.hasOwn(images,n.id)) { delete params.drawing; params.uri = ''; }
      else if (params.uri) throw new Error('파일에 든 휴대폰 사진 경로는 쓸 수 없어요. 사진을 유지하려면 저장한 플로우를 골라 주세요.');
    }
    for (const [key,value] of Object.entries(params)) {
      if (typeof value !== 'string') continue;
      if (key === 'uri' || key === 'drawing' || (!value.includes('[[') && !value.includes('{{'))) continue;
      for (const match of value.matchAll(/\[\[\s*[#/]?(\w+)\s*\]\]/g)) {
        if (!Object.hasOwn(values,match[1]!)) throw new Error('지원하지 않는 자리 표시예요. ' + match[0]);
      }
      const inputs:Record<string,unknown> = {value};
      substituteComfyPlaceholders({widget:{inputs}},values);
      params[key] = String(inputs.value);
    }
    return {id:n.id,type:n.type,params,inputs:n.inputs};
  });
  return {format:graph.format,defaults:graph.defaults,requires:graph.requires,nodes};
}
