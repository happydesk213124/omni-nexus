import { parsePhoneGraph, phoneRoute, withPhoneLoras } from '../domain/comfy/nightmare-template';
import { callLlm } from '../providers/llm/client';
import { parseLlmJson } from '../providers/tts/translation';
import { getConfig } from './context';

// Only a candidate number comes back from the model. It cannot rewrite the
// graph. Do not send widget values, filenames, prompt text, images or node ids.
export async function convertNightmareForOmni(raw: string, asking?: () => void | Promise<void>, output = '') {
  const graph = parsePhoneGraph(raw);
  const {targets} = phoneRoute(graph.nodes,'custom',output);
  const options = targets.filter((t,i) => targets.findIndex(other => other.prompt === t.prompt) === i);
  if (!options.length) throw new Error('그림 생성 노드에 연결된 프롬프트가 없어요. Nightmare에서 연결을 확인해 주세요.');
  let target = options.find(t=>t.marked);
  let asked = false;
  if (!target && options.length === 1) target = options[0];
  if (!target) {
    await asking?.();
    const ids = new Map(graph.nodes.map((n,i)=>[n.id,i]));
    const refs = graph.nodes.map(n => ({
      type:/^[a-z0-9_.-]{1,64}$/i.test(n.type) ? n.type : 'other',
      sources:Object.values(n.inputs || {}).map(w=>ids.get(w.split(':')[0]!)),
    }));
    try {
      const reply = parseLlmJson(await callLlm({...getConfig().llm,source:'aux'},[
        {role:'system',content:'Pick the primary text-to-image sampler in this Nightmare graph, before refiners. Nodes are zero indexed. Return only {"choice":0} with a zero-based index in the candidates array. Use -1 if unsure.'},
        {role:'user',content:JSON.stringify({nodes:refs,candidates:options.map(t=>ids.get(t.node.id))})},
      ])) as {choice?:unknown};
      const i = reply?.choice;
      if (typeof i === 'number' && Number.isInteger(i) && i >= 0) target = options[i];
      asked = true;
    } catch { /* An ambiguous flow must not be saved with a guessed target. */ }
    if (!target) throw new Error('그림을 그릴 칸을 정하지 못했어요. 원하는 프롬프트 칸에 [[pos]]를 넣어 주세요. 원본은 그대로예요.');
  }
  const changes:string[] = [];
  const prompt = target.prompt.params ||= {};
  if (!target.marked) {
    prompt.prompt = withPhoneLoras(prompt.prompt, target.node.type === 'moss.sample' ? '[[moss_prompt]]' : '[[pos]]');
    changes.push('긍정 프롬프트 → '+prompt.prompt);
  }
  if (!/\[\[\s*neg\s*\]\]|\{\{\s*risu_neg\s*\}\}/i.test(prompt.negative || '')) {
    prompt.negative = '[[neg]]';
    changes.push('부정 프롬프트 → [[neg]]');
  }
  const params = target.node.params ||= {};
  if (params.seed !== '[[seed]]') {
    params.seed = '[[seed]]';
    changes.push('시드 → [[seed]]');
  }
  return {changes,asked,text:JSON.stringify(graph,null,2)};
}
