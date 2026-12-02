import { risuHost } from '../../core/host';
import { base64ToBytes } from '../../core/util/bytes';

export interface TtsResponse {
  ok?: boolean;
  status?: number;
  data?: unknown;
  json?: () => Promise<unknown>;
  arrayBuffer?: () => Promise<ArrayBuffer>;
  headers?: { get: (key: string) => string | null };
  finish?: () => void;
}
/** The user's own Irodori-TTS server reads the same codes differently: a key is optional, a voice is a file on it. */
const IRODORI_HINTS: Record<number, string> = {
  400: ' · Irodori 서버가 요청을 거절했습니다. 목소리 ID와 모델 이름을 확인해 주세요',
  401: ' · Irodori 서버의 API 키(IRODORI_API_KEY)와 같은 값을 넣어 주세요',
  404: ' · Irodori 서버에 그 목소리가 없거나 주소가 다릅니다. 서버 주소와 목소리 ID를 확인해 주세요',
  500: ' · Irodori 서버 안에서 오류가 났습니다. mp3는 서버에 FFmpeg가 있어야 합니다(없으면 출력 형식을 wav로)',
  503: ' · Irodori 서버가 앞선 생성을 기다리다 시간을 넘겼습니다. 잠시 뒤 다시 시도해 주세요',
};
/** Gemini TTS: the Gemini API (an AI Studio key) or Vertex AI. */
const GEMINI_HINTS: Record<number, string> = {
  400: ' · Gemini가 요청을 거절했습니다. 모델 이름과 목소리를 확인해 주세요',
  401: ' · Gemini API 키(또는 Vertex 서비스 계정)를 확인해 주세요',
  403: ' · 이 키(서비스 계정)로는 이 모델을 쓸 수 없습니다. API 사용 설정과 권한을 확인해 주세요',
  404: ' · 그 모델이나 목소리가 없습니다. 모델 이름(Vertex는 지역도)을 확인해 주세요',
  429: ' · Gemini 요청 한도에 걸렸습니다. 동시 생성 수를 줄이거나 잠시 뒤 다시 시도해 주세요',
  500: ' · Gemini 서버 오류입니다. 잠시 뒤 다시 시도해 주세요',
  503: ' · Gemini 서버가 바쁩니다. 잠시 뒤 다시 시도해 주세요',
};
/** ElevenLabs: its API key, the voices of that account, a monthly character quota. */
const ELEVEN_HINTS: Record<number, string> = {
  400: ' · ElevenLabs가 요청을 거절했습니다. 모델 이름과 목소리 ID를 확인해 주세요',
  401: ' · ElevenLabs API 키를 확인해 주세요(크레딧을 다 썼을 때도 이 코드가 옵니다)',
  402: ' · 이 요금제로는 쓸 수 없는 목소리나 모델입니다',
  403: ' · 이 키로는 쓸 수 없는 요청입니다. 키의 권한(Text to Speech, Voices 읽기)을 확인해 주세요',
  404: ' · 그 목소리가 이 계정에 없습니다. ElevenLabs 목소리 탭에서 목록을 다시 불러와 주세요',
  422: ' · ElevenLabs가 요청 내용을 받아들이지 않았습니다. 모델 이름과 목소리 ID를 확인해 주세요',
  429: ' · ElevenLabs 요청 한도에 걸렸습니다. 동시 생성 수를 줄이거나 잠시 뒤 다시 시도해 주세요',
  500: ' · ElevenLabs 서버 오류입니다. 잠시 뒤 다시 시도해 주세요',
  503: ' · ElevenLabs 서버가 바쁩니다. 잠시 뒤 다시 시도해 주세요',
};
/** Qwen3-TTS on the user's PC (the one-click pack's server). */
const QWEN3_HINTS: Record<number, string> = {
  400: ' · Qwen3-TTS 서버가 요청을 거절했습니다. 대사 길이와 목소리를 확인해 주세요',
  404: ' · Qwen3-TTS 서버에 그 목소리가 없습니다. 목소리 목록을 서버에서 다시 불러와 주세요',
  500: ' · Qwen3-TTS 서버 안에서 오류가 났습니다. 그래픽카드 메모리가 모자라면 모델을 0.6B로 바꿔 보세요',
};
/** VOICEVOX ENGINE on the user's PC. */
const VOICEVOX_HINTS: Record<number, string> = {
  403: ' · VOICEVOX 엔진이 이 페이지를 막았습니다. 엔진을 --cors_policy_mode all 로 켜 주세요 (원클릭 bat은 그렇게 켭니다)',
  404: ' · VOICEVOX 엔진에 그 목소리(스타일)가 없습니다. 목소리 목록을 다시 불러와 주세요',
  422: ' · VOICEVOX 엔진이 요청을 받아들이지 않았습니다. 목소리 ID를 확인해 주세요',
};
export type TtsService = 'fish' | 'irodori' | 'gemini' | 'elevenlabs' | 'qwen3' | 'voicevox';
/** The servers the user runs: plain http is allowed, and a failure with no answer says that server is off. */
const OWN_SERVERS: Partial<Record<TtsService, string>> = { irodori: 'Irodori 서버', qwen3: 'Qwen3-TTS 서버', voicevox: 'VOICEVOX 엔진' };
/** Fish's own reading of the common failures, so the toast says what to fix. */
function ttsStatusHint(status: number | undefined, service: TtsService = 'fish'): string {
  if (service === 'qwen3') return status ? QWEN3_HINTS[status] || '' : ' · Qwen3-TTS 서버에 닿지 못했습니다. start-qwen3-tts.bat 창이 켜져 있는지, 주소가 맞는지 확인해 주세요';
  if (service === 'voicevox') return status ? VOICEVOX_HINTS[status] || '' : ' · VOICEVOX 엔진에 닿지 못했습니다. start-voicevox.bat 창이 켜져 있는지, 주소가 맞는지 확인해 주세요';
  if (service === 'gemini') return status ? GEMINI_HINTS[status] || '' : '';
  if (service === 'elevenlabs') return status ? ELEVEN_HINTS[status] || '' : '';
  if (service === 'irodori') return status ? IRODORI_HINTS[status] || '' : ' · Irodori 서버에 닿지 못했습니다. 서버가 켜져 있는지, 주소가 맞는지 확인해 주세요. 브라우저에서 여는 Risu라면 서버를 IRODORI_CORS_ORIGINS=["*"] 설정으로 띄워야 합니다';
  const hints: Record<number, string> = {
    401: ' · API 키를 확인해 주세요',
    402: ' · Fish API 잔액이 없습니다. 웹 구독(Plus 등)과 별개로 API 크레딧을 충전해야 합니다. 무료로 쓰려면 모델을 s2.1-pro-free로 바꿔 주세요',
    403: ' · 이 키로는 쓸 수 없는 요청입니다',
    429: ' · 동시 요청 한도에 걸렸습니다. 잠시 뒤 다시 시도됩니다',
    503: ' · Fish 서버가 바쁩니다. 잠시 뒤 다시 시도해 주세요',
  };
  return status ? hints[status] || '' : '';
}
export class TtsHttpError extends Error {
  /** `detail`: what the service itself said was wrong (Google's error message), when it said. */
  constructor(readonly status: number | undefined, readonly service: TtsService = 'fish', readonly detail = '') {
    super(`음성 API 요청 실패 (${status || 'network'})${ttsStatusHint(status, service)}${detail ? ` · ${detail}` : ''}`);
    this.name = 'TtsHttpError';
  }
}
/**
 * What a refusal's body says is wrong: Google answers `{ error: { message, status } }`. Read for Gemini (a 400 there
 * is "something in the request", and only the message says what) and for ElevenLabs, which answers
 * `{ detail: { status, message } }` (quota_exceeded, voice_not_found …) or, for a field it refuses, a list
 * `{ detail: [{ loc, msg }] }`. Never thrown from.
 */
async function refusalDetail(response: TtsResponse): Promise<string> {
  try {
    const body: unknown = response.json ? await response.json() : typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
    const top = objectValue(Array.isArray(body) ? body[0] : body), detail = top.detail;
    const said = (row: Record<string, unknown>) => [typeof row.status === 'string' ? row.status : '', typeof row.message === 'string' ? row.message : typeof row.msg === 'string' ? row.msg : ''].filter(Boolean).join(': ');
    const text = typeof detail === 'string' ? detail : Array.isArray(detail) ? detail.map(row => said(objectValue(row))).filter(Boolean).join(' | ') : detail ? said(objectValue(detail)) : said(objectValue(top.error));
    return text.replace(/\s+/g, ' ').slice(0, 300);
  } catch { return ''; }
}
/**
 * `service` 'irodori': the user's own server, usually this PC or one on the LAN, so plain http is allowed (as for
 * ComfyUI and Ollama) and a failure is read as that server's. Every other call stays HTTPS only.
 */
export async function ttsFetch(url: string, options: RequestInit = {}, service: TtsService = 'fish'): Promise<TtsResponse> {
  let endpoint: URL;
  try { endpoint = new URL(url); } catch { throw new Error('API 주소가 올바른 URL이 아닙니다.'); }
  const own = !!OWN_SERVERS[service];
  if (!(endpoint.protocol === 'https:' || (own && endpoint.protocol === 'http:')) || endpoint.username || endpoint.password) throw new Error(own ? `${OWN_SERVERS[service]} 주소는 인증 정보가 없는 http(s) URL이어야 합니다.` : 'API 주소는 인증 정보가 없는 HTTPS URL이어야 합니다.');
  const host = risuHost();
  if (!host?.nativeFetch) throw new Error('Risu nativeFetch API를 사용할 수 없습니다.');
  const controller = new AbortController();
  const relay = () => controller.abort();
  options.signal?.addEventListener('abort', relay, { once: true });
  if (options.signal?.aborted) controller.abort();
  const timer = setTimeout(() => controller.abort(), 90_000);
  const finish = () => { clearTimeout(timer); options.signal?.removeEventListener('abort', relay); };
  try {
    // No race that releases a Fish slot before the transport has actually settled.
    // Risu nativeFetch defaults to POST, unlike browser fetch. Metadata and free
    // translation must explicitly use GET or Risu rejects the missing body.
    const request:RequestInit & {requestTimeoutMs:number}={method:'GET',...options,signal:controller.signal,requestTimeoutMs:90_000};
    const response: TtsResponse = await host.nativeFetch(url, request);
    if (response.ok === false || (response.status != null && response.status >= 400)) throw new TtsHttpError(response.status, service, service === 'gemini' || service === 'elevenlabs' || service === 'qwen3' || service === 'voicevox' ? await refusalDetail(response) : '');
    return { ok:response.ok, status:response.status, data:response.data, headers:response.headers,
      json:response.json ? () => response.json!() : undefined, arrayBuffer:response.arrayBuffer ? () => response.arrayBuffer!() : undefined, finish };
  } catch(error) {
    finish();
    // A server that is off or unreachable throws from the transport with no status: say whose it was.
    if (own && !(error instanceof TtsHttpError) && !controller.signal.aborted) throw new TtsHttpError(undefined, service);
    throw error;
  }
}
export async function ttsJson(response: TtsResponse): Promise<unknown> {
  try {
  if (response.json) return await response.json();
  if (typeof response.data === 'string') return JSON.parse(response.data);
  if (response.data && typeof response.data === 'object') return response.data;
  throw new Error('API JSON 응답이 올바르지 않습니다.');
  } finally { response.finish?.(); }
}
export async function ttsBytes(response: TtsResponse): Promise<ArrayBuffer> {
  // Keep this reader independent of the image transport's progress/force-finish globals.
  try {
  if (response.arrayBuffer) return await response.arrayBuffer();
  if (response.data instanceof ArrayBuffer) return response.data;
  if (response.data instanceof Uint8Array) return response.data.slice().buffer as ArrayBuffer;
  if (typeof response.data === 'string') return base64ToBytes(response.data).slice().buffer as ArrayBuffer;
  throw new Error('Risu에서 음성 바이너리 응답을 읽지 못했습니다.');
  } finally { response.finish?.(); }
}
export function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
