import { getConfig } from '../services/context';
import { outputChoice, parsePhoneGraph, phoneOutputs } from '../domain/comfy/nightmare-template';
import type { PhoneNode } from '../domain/comfy/nightmare';
import { readPhoneFlow } from '../providers/comfy/nightmare-api';
import { cachedPhoneCatalog } from '../storage/nightmare-catalog';
import { phoneSupport } from '../domain/comfy/nightmare';
import { actions, read } from './store';

function connection() {
  const nai = getConfig().nai;
  return nai.nightmare_url === read('nai.nightmare_url') ? cachedPhoneCatalog(nai) : undefined;
}
const current = () => connection()?.data;
export function watchNightmareRestore(redraw:()=>void) {
  const session = cachedPhoneCatalog(getConfig().nai);
  if (session && !session.data) void session.ready.then(()=>{ if (current()) redraw(); });
}
export function nightmareFoot(): [string,string][] {
  return [[current() ? '목록 다시 불러오기' : '연결 확인 · 목록 불러오기', 'pri']];
}
const flows: Record<string,string> = {
  auto:'알아서', current:'현재 캔버스', txt2img:'기본 txt2img', swap_t2i:'Swap txt2img', custom:'직접 입력',
};

type Option = [string,string];
let phoneList: { session:Promise<void>; flow:string; choices:Option[] } | undefined;
function outputOptions(flow:string, nodes:PhoneNode[]): Option[] {
  const byId = new Map(nodes.map(n=>[n.id,n.type]));
  return phoneOutputs(nodes).map(n=>{
    const input = (n.inputs?.media || n.inputs?.image || '').split(':')[0]!;
    return [outputChoice(flow,n.id), n.id + (byId.has(input) ? ' · ' + byId.get(input) : '')];
  });
}

// Only a deliberate flow change or connection check reads the canvas.
// Cache labels, never the phone's paths, photos or prompt text.
export async function refreshNightmareOutputs() {
  const selected = String(read('nai.nightmare_flow') || '');
  if (selected !== 'current' && !selected.startsWith('saved:')) return;
  await actions()?.flush?.();
  const nai = getConfig().nai;
  const flow = nai.nightmare_flow, session = connection()?.ready;
  if (flow !== selected) return;
  phoneList = undefined;
  const nodes = await readPhoneFlow(nai,flow);
  if (session && read('nai.nightmare_flow') === flow && session === connection()?.ready) {
    phoneList = {session,flow,choices:outputOptions(flow,nodes)};
  }
}

export function nightmareOutputs(): Option[] {
  const flow = String(read('nai.nightmare_flow') || 'auto');
  let options: Option[] = [];
  if (flow === 'custom') {
    try { options = outputOptions(flow,parsePhoneGraph(String(read('nai.nightmare_workflow_json') || '')).nodes); }
    catch { return []; }
  } else if (phoneList && phoneList.session === connection()?.ready && phoneList.flow === flow) options = [...phoneList.choices];
  else if (flow !== 'current' && !flow.startsWith('saved:')) return [];
  const selected = String(read('nai.nightmare_output') || '');
  const active = selected.startsWith(outputChoice(flow,''));
  if (options.length < 2 && !active) return [];
  if (active && !options.some(([id])=>id === selected)) options.push([selected,selected.slice(outputChoice(flow,'').length)+' · 다시 확인']);
  return [['','알아서'],...options];
}

export function nightmareOptions(key: string): [string, string][] {
  const data = current();
  const selected = String(read(key) || '');
  if (key === 'nai.nightmare_flow') {
    const items = ['auto', ...(data ? data.flows || ['txt2img'] : Object.keys(flows)),'custom',selected];
    return Array.from(new Set(items.filter(Boolean)), value => [value,flows[value] || value.replace(/^saved:/,'저장 · ')]);
  }
  const model = key === 'nai.nightmare_model';
  const list = (model ? data?.models : data?.samplers) || [];
  const flow = String(read('nai.nightmare_flow') || '');
  const follow = flow === 'custom' || flow === 'current' || flow.startsWith('saved:');
  const choices: [string,string][] = [['',follow ? '플로우 설정 그대로' : '앱 기본값']];
  for (const value of new Set([...list,selected].filter(Boolean))) {
    choices.push([value, (model && data?.details?.find(m => m.id === value)?.label) || value]);
  }
  return choices;
}

export function nightmareHint() {
  const data = current();
  const flow = String(read('nai.nightmare_flow') || 'auto');
  if (flow === 'txt2img') return '태그만 사용';
  if (flow === 'custom' || flow === 'current' || flow.startsWith('saved:')) return '플로우 참고 칸 사용';
  if (!data) return '모델 연결 전';
  const id = read('nai.nightmare_model') || data.selected;
  if (!id && data.details) return '생성할 때 앱 모델 확인';
  const support = phoneSupport(data.details?.find(m => m.id === id));
  if (flow === 'swap_t2i' && !support.swap) return 'IP-Adapter 지원 시 1장';
  if (support.ip) return 'IP-Adapter 1장';
  if (data.snap && support.anima) return '인물 2장 또는 그림체 1장';
  if (data.snap && support.moss) return '인물 1장 · 좌표 지원';
  return support.moss ? 'MOSS 좌표만 지원' : '태그만 사용';
}

export const NIGHTMARE_HELP = [
  'Nightmare 앱에서 내보낸 플로우 JSON을 써요. ComfyUI 파일과 따로 저장해요.',
  '## 처음 한 번',
  '1. 플로우에서 **직접 입력**을 고르고 파일을 불러오거나 JSON을 붙여 넣어요.',
  '2. **Omni용으로 바꾸기**를 누르면 예시 문구와 시드 자리에 옴니 표시를 넣어요. 바꾼 직후 되돌릴 수 있어요.',
  '3. 그릴 칸이 여러 개면 Risu 보조 모델이 연결 구조만 보고 골라요. 호출 비용이 들 수 있어요. 사진과 프롬프트 내용은 보내지 않아요. 변환한 뒤에는 다시 호출하지 않아요.',
  '4. **가져올 그림**은 출력이 여러 개일 때 보여요. 한 그림을 보정했다면 완성본을 가져와요. 서로 다른 그림이면 원하는 출력을 직접 골라 주세요.',
  '모델과 샘플러, 플로우 목록은 리스를 다시 켜도 남아요. 앱에서 모델을 설치하거나 플로우를 바꾼 뒤에는 **목록 다시 불러오기**를 눌러요.',
  '## 직접 고르기',
  '- 원하는 프롬프트에 `[[pos]]`를 쓰면 그 칸을 써요. 장면과 인물이 함께 들어가요.',
  '- 부정 태그는 `[[neg]]`, MOSS의 인물 배치는 `[[moss_prompt]]`를 써요.',
  '- 인물을 나누려면 `[[pos]]` 대신 `[[main]]`과 `[[char1]]` ~ `[[char6]]`을 써요.',
  '- `[[seed]]` 시드 · `[[width]]` 가로 · `[[height]]` 세로 · `[[steps]]` 스텝 · `[[cfg]]` 가이던스',
  '## 참고 그림과 LoRA',
  '앱에서 참고 입력에 사진 노드를 따로 연결해 두세요. 옴니가 그 칸에 인물 또는 Vibe 그림을 넣어요. 사진이 부족하면 남는 참고 칸을 이번에만 비워요. 프롬프트에 넣은 LoRA도 유지해요. 여러 단계의 모델은 앱에서 바꿔 주세요.',
  '폰에 저장한 사진이나 포즈 파일을 그대로 쓰려면 직접 입력 대신 **현재 캔버스**나 **저장한 플로우**를 고르세요.',
].join('\n');
