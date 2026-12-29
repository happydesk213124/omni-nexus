import type { PhoneCatalog } from '../providers/comfy/nightmare-api';
import { phoneSupport } from '../domain/comfy/nightmare';
import { read } from './store';

let cache: { url: string; data: PhoneCatalog } | undefined;
export function setNightmareCatalog(url: string, data: PhoneCatalog) { cache = {url,data}; }
function current() { return cache && cache.url === read('nai.nightmare_url') ? cache.data : undefined; }
const flows: Record<string,string> = {
  auto:'알아서', current:'현재 캔버스', txt2img:'기본 txt2img', swap_t2i:'Swap txt2img',
};

export function nightmareOptions(key: string): [string, string][] {
  const data = current();
  const selected = String(read(key) || '');
  if (key === 'nai.nightmare_flow') {
    const items = ['auto', ...(data ? data.flows || ['txt2img'] : Object.keys(flows)),selected];
    return Array.from(new Set(items.filter(Boolean)), value => [value,flows[value] || value.replace(/^saved:/,'저장 · ')]);
  }
  const model = key === 'nai.nightmare_model';
  const list = (model ? data?.models : data?.samplers) || [];
  const flow = String(read('nai.nightmare_flow') || '');
  const follow = flow === 'current' || flow.startsWith('saved:');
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
  if (flow === 'current' || flow.startsWith('saved:')) return '플로우 참고 칸 사용';
  if (!data) return '모델 연결 전';
  const id = read('nai.nightmare_model') || data.selected;
  const support = phoneSupport(data.details?.find(m => m.id === id));
  if (flow === 'swap_t2i' && !support.swap) return 'IP-Adapter 지원 시 1장';
  if (support.ip) return 'IP-Adapter 1장';
  if (data.snap && support.anima) return '인물 2장 또는 그림체 1장';
  if (data.snap && support.moss) return '인물 1장 · 좌표 지원';
  return support.moss ? 'MOSS 좌표만 지원' : '태그만 사용';
}
