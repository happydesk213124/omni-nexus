import { VERSION } from '../core/constants';
import { HOST_PERMISSIONS, hostPermissions, risuHost, type HostPermission } from '../core/host';
import type { LlmSettings, NaiSettings } from '../core/types';
import { activePovShare } from '../domain/character/pov-share';
import { comicGenOn } from '../domain/comic/kind';
import { BAKE_ATTEMPTS, IMAGE_IDLE_MS, INLINE_STATE_BUDGET_MS, INLAY_SAVE_SECONDS, ROSTER_WRITE_WAIT_MS, TAGGING_IDLE_SECONDS, taggingTimeoutSeconds } from '../domain/jobs/timeouts';
import { quickNaiVerOf } from '../domain/quick-setup';
import { getConfig } from '../services/context';
import { loadFolderData } from '../storage/folder-data';
import { read } from './store';
import { controlReader, type ShellRow } from './binds';
import { reportFields } from './shell.generated';

// A public post can outlive the plugin. Only emit fixed labels and bounded numbers.
// In particular, a provider can put a private address or a key in its model name.
const unknown = '미확인';
const flag = (value: unknown): string => value === true ? '켬' : value === false ? '끔' : unknown;
const count = (value: unknown, max: number, unit = ''): string =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max ? value + unit : unknown;
const label = (value: unknown, names: Record<string, string>, other = unknown): string =>
  typeof value === 'string' && Object.hasOwn(names, value) ? names[value] : other;

const permissionNames: Record<HostPermission, string> = {
  db: '읽기', dbWrite: '쓰기', mainDom: '화면', replacer: '요청·답장', inlay: '인레이',
};
function environment(): string[] {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent || '';
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iOS'
    : /Windows/i.test(ua) ? 'Windows' : /Macintosh/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : unknown;
  const browser = /SamsungBrowser/i.test(ua) ? '삼성 인터넷' : /; wv\)/i.test(ua) ? 'WebView'
    : /Firefox|FxiOS/i.test(ua) ? 'Firefox' : /Edg(?:e|A|iOS)?\//i.test(ua) ? 'Edge'
      : /Chrome|CriOS/i.test(ua) ? 'Chrome 계열' : /Safari/i.test(ua) ? 'Safari 계열' : unknown;
  const version = risuHost()?.apiVersion;
  const api = typeof version === 'string' && /^\d{1,2}(?:\.\d{1,2}){0,2}$/.test(version) ? version : unknown;
  // Opening the permission sheet would re-request all permissions. Use only the last answers.
  const states = hostPermissions();
  return [
    `Omni Nexus ${VERSION} · Risu API ${api} · ${os} · ${browser}`,
    'Risu 권한  ' + HOST_PERMISSIONS.map(key => permissionNames[key] + ' ' +
      label(states.get(key), { yes: '허용', no: '거부', none: '해당 없음' })).join(' · '),
  ];
}

function tagger(llm: LlmSettings): string {
  if (llm.source !== 'custom') return label(llm.source, {
    main: 'Risu 메인', aux: 'Risu 보조', memory: 'Risu 장기기억', translate: 'Risu 번역', emotion: 'Risu 감정', other: 'Risu 기타',
  });
  const provider = label(llm.provider, {
    openrouter: 'OpenRouter', openai: 'OpenAI', google_ai: 'Google AI Studio', vertex: 'Vertex AI',
    anthropic_compatible: 'Anthropic 호환', lmstudio: 'LM Studio', ollama: 'Ollama',
  }, '직접 연결');
  const name = typeof llm.model === 'string' ? llm.model : '';
  const family = /deepseek/i.test(name) ? 'DeepSeek' : /gemini/i.test(name) ? 'Gemini' : /claude/i.test(name) ? 'Claude'
    : /gpt-/i.test(name) ? 'GPT' : /qwen/i.test(name) ? 'Qwen' : '기타';
  return `${provider} (${family}) · 추론 ${label(llm.reasoning_effort, {
    default: '기본', none: '끔', minimal: '최소', low: '낮음', medium: '중간', high: '높음', xhigh: '매우 높음',
  })}`;
}

function imageModel(nai: NaiSettings): string {
  if (nai.backend === 'comfy') return `ComfyUI · 강조 변환 ${flag(nai.sdxl_emphasis)}`;
  if (nai.backend === 'nightmare') {
    const flow = label(nai.nightmare_flow, { auto: '자동', current: '현재', custom: '직접 입력', txt2img: '기본' }, '기타');
    return `Nightmare · 플로우 ${flow} · 참고 그림 ${flag(nai.nightmare_references)} · 해상도 자동 ${flag(nai.nightmare_auto_size)} · 강조 변환 ${flag(nai.nightmare_weights)}`;
  }
  const model = label(nai.model, {
    'nai-diffusion-5-full': 'V5 Full', 'nai-diffusion-5-curated': 'V5 Curated',
    'nai-diffusion-4-5-full': 'V4.5 Full', 'nai-diffusion-4-5-curated': 'V4.5 Curated',
    'nai-diffusion-4-full': 'V4 Full', 'nai-diffusion-4-curated-preview': 'V4 Curated', 'nai-diffusion-3': 'V3',
  }, '기타');
  const selection = label(quickNaiVerOf(getConfig().card), {
    v5: '항상 V5', v4: '항상 V4.5', auto: '장면별', preset: '프리셋에 따름',
  });
  return `NovelAI ${model} · 버전 선택 ${selection}`;
}

async function storage(): Promise<string> {
  // A slow host must not cost the reader the rest of the locally available settings.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 3500); });
  const f = await Promise.race([loadFolderData().catch(() => null), timeout]).finally(() => clearTimeout(timer));
  if (!f) return '저장 설정  ' + unknown;
  return `저장 설정  채팅 그림 ${f.pictureStore === 'inlay' ? '인레이' : '에셋'} · 감정·배경 ${f.spriteStore === 'inlay' ? '인레이' : '에셋'} · 캐릭터 ${f.rosterStore === 'plugin' ? '플러그인' : '로어북'} · 노트 ${f.noteStore === 'plugin' ? '플러그인' : '로어북'}`;
}

type Field = ShellRow & { group: string; n: string; unit?: string };
function display(row: Field, value: unknown): string {
  if (row.k === 'sw') return flag(value);
  if (row.k === 'range') return Array.isArray(value) ? value.map(n => count(n, 100)).join('~') : unknown;
  if (row.k === 'pct' || row.k === 'num') {
    return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER
      ? value + (row.unit?.split(' · ')[0] || (row.k === 'pct' ? '%' : '')) : unknown;
  }
  // Dynamic choices may contain personal data. Only return labels from the static shell.
  if (row.k === 'togs') return row.o?.filter(([key]) => String(value).includes(key)).map(([,title]) => title).join('+') || '없음';
  return row.o?.find(([key]) => String(key) === String(value))?.[1] || '기타';
}

function detailedSettings(): string[] {
  const config = getConfig();
  const source = (path: string): unknown => {
    if (path.includes(':')) return read(path);
    const [section, field] = path.split('.');
    return section === 'card' || section === 'nai' ? Reflect.get(config[section], field) : undefined;
  };
  const value = controlReader(source);
  const groups = new Map<string, string[]>();
  for (const row of reportFields as Field[]) {
    const group = groups.get(row.group) ?? [];
    let shown = unknown;
    try {
      // A side store can still be loading when the reader opens the report.
      if ([row.key].flat().every(path => path && (!path.includes(':') || source(path) != null))) {
        shown = display(row, value(row));
      }
    } catch { /* Never include error text from a store in a public report. */ }
    group.push(row.n + ' ' + shown);
    groups.set(row.group, group);
  }
  return [...groups].map(([group, fields]) => group + '  ' + fields.join(' · '));
}

/** Snapshot on demand. Selected storage is a preference, not proof that a particular shot used it. */
export async function reportSettings(): Promise<string> {
  const { card: c, nai, llm } = getConfig();
  const during = c.stream_timing === 'during';
  const writer = c.stream_writer === 'main' ? '메인' : c.stream_basis === 'keyword' ? '보조 (키워드)' : '보조 (위치 지정)';
  const timing = !during ? `답장 후 · ${c.auto_gen_on_reply === false ? '수동' : '자동'}`
    : `답장 중 · ${writer} · 자동 그리기 ${flag(c.stream_inline_autogen)} · 누락 보완 ${flag(c.stream_rescue)}`;
  const low = count(c.image_min, 100), high = count(c.image_max, 100);
  const ratio = c.auto_aspect === true ? '자동 비율' : count(nai.width, 32768) + '×' + count(nai.height, 32768);
  const comic = comicGenOn(c) ? count(c.comic_gen_ratio, 100, '%') : '끔';
  const pov = activePovShare(c);
  const engine = label(read('tts:engine'), {
    fish: 'Fish', irodori: 'Irodori', gemini: 'Gemini', elevenlabs: 'ElevenLabs', qwen3: 'Qwen3', voicevox: 'VOICEVOX',
  });
  const on = (key: string) => flag(read(key));
  return [
    ...environment(),
    `전원 ${flag(c.power)} · Lite ${flag(c.lite_mode)} · 삽화 ${flag(c.illustration_enabled)} · TTS ${on('tts:enabled')} · BGM ${on('snd:bgmEnabled')} · 효과음 ${on('snd:sfxEnabled')}`,
    `생성  ${timing} · 한 답장 ${low === high ? low : low + '~' + high}장 · 최대 ${count(c.character_max, 100)}명`,
    `태거 설정  ${tagger(llm)} · JSON 재시도 ${flag(c.llm_json_retry)}`,
    `대기 한도  메인 요청 전 인물·에셋 합계 ${INLINE_STATE_BUDGET_MS / 1000}초 · 태거 ${count(taggingTimeoutSeconds(llm.timeout_seconds), 86400, '초')} · 수신 중단 ${TAGGING_IDLE_SECONDS}초 · 인레이 저장 ${INLAY_SAVE_SECONDS}초`,
    `그림 처리  이전 컷 인물 등록 ${ROSTER_WRITE_WAIT_MS / 1000}초 · 이미지 수신 중단 ${IMAGE_IDLE_MS / 1000}초 · 분홍 칸·원문 충돌 시 박제 최대 ${BAKE_ATTEMPTS}회`,
    `그림 설정  ${imageModel(nai)} · ${ratio} · 만화 ${comic} · 내 시점 ${pov ? pov + '%' : '끔'}`,
    `채팅 그림  박제 ${flag(c.persist_chat_images)} · 완료음 ${flag(c.image_done_sound)}`,
    `목소리  ${engine} · 자동 읽기 ${on('tts:autoReply')} · 연속 ${on('tts:continuous')} · 마우스 올려 읽기 ${on('tts:hoverPlay')} · 캐시 ${count(read('tts:cacheMb'), Number.MAX_SAFE_INTEGER, 'MB')}`,
    `뷰어  자동 진행 ${on('view:auto')} · 음성 ${on('view:voice')} · 배경 음악 ${on('snd:viewerBgm')} · 효과음 ${on('view:sfx')} · 효과음 글자 ${on('view:sfxText')} · 요소 ${on('view:elements')} · 삽화 크기 ${count(read('view:cgSize'),4)} · 팝업 ${on('emo:popup')}`,
    `답장 중 생성 동작  메인 태깅 ${flag(c.stream_inline_tags)} · 위치 지정 ${flag(c.omni_helper_prompt)} · 키워드 ${flag(c.stream_keywords_enabled)}`,
    `캐릭터 명령  lb-xnai 참조 ${flag(c.char_command_xnai)} · 로어북 참조 ${flag(c.char_command_lore)}`,
    `작업실  시드 고정 ${flag(c.studio_seed_lock)} · 좌표 표시 ${flag(c.studio_coords_visible)}`,
    '', '[세부 설정 · 사용하지 않는 항목의 저장값 포함]',
    ...detailedSettings(),
    await storage(),
  ].join('\n');
}
