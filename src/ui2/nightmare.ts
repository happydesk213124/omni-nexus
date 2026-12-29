import type { PhoneCatalog } from '../providers/comfy/nightmare-api';
import { phoneSupport } from '../domain/comfy/nightmare';
import { read } from './store';

let cache: { url: string; data: PhoneCatalog } | undefined;
export function setNightmareCatalog(url: string, data: PhoneCatalog) { cache = {url,data}; }
function current() { return cache && cache.url === read('nai.nightmare_url') ? cache.data : undefined; }
const flows: Record<string,string> = {
  auto:'알아서', current:'현재 캔버스', txt2img:'기본 txt2img', swap_t2i:'Swap txt2img', custom:'직접 입력',
};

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
  '3. 그림이 여러 단계면 보조 모델에 물어보기 전에 확인해요. 모델에는 노드 종류와 연결 관계만 보내요.',
  '## 직접 고르기',
  '- 원하는 프롬프트에 `[[pos]]`를 쓰면 그 칸을 써요. 장면과 인물이 함께 들어가요.',
  '- 부정 태그는 `[[neg]]`, MOSS의 인물 배치는 `[[moss_prompt]]`를 써요.',
  '- 인물을 나누려면 `[[pos]]` 대신 `[[main]]`과 `[[char1]]` ~ `[[char6]]`을 써요.',
  '- `[[seed]]` 시드 · `[[width]]` 가로 · `[[height]]` 세로 · `[[steps]]` 스텝 · `[[cfg]]` 가이던스',
  '## 참고 그림과 LoRA',
  '앱에서 참고 입력에 사진 노드를 따로 연결해 두세요. 옴니가 그 칸에 인물 또는 Vibe 그림을 넣어요. 모델은 플로우 설정 그대로 두면 LoRA와 후처리를 유지해요.',
  '폰에 저장한 사진이나 포즈 파일을 그대로 쓰려면 직접 입력 대신 **현재 캔버스**나 **저장한 플로우**를 고르세요.',
].join('\n');
