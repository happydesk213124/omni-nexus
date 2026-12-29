import { visibleQwenVoices } from '../domain/tts/qwen3-presets';
import { soundData, soundReady } from '../storage/sound-store';
import { ttsData } from '../storage/tts-store';
import { omniTts } from '../services/tts-runtime';
import { comicGenOn } from '../domain/comic/kind';
import { actions, read, write } from './store';
import { psGet, psSet } from '../storage/device-store';
import { VERSION } from '../core/constants';

/** What the home shows that is this reader's own: the quota, the connection chips, the line under each tile. */
interface QuotaKey { ok?: boolean; total?: number; v5_usage?: { pct?: number; label?: string } }
export interface Quota { v5: number; label: string; anlas: string; plan: string }
/** `wait`: being read. `fail`: could not be read. Both keep the box on the home, so nothing jumps when the number arrives. */
export type QuotaState = Quota | { wait: true } | { fail: true } | null;
let quota: Quota | null = null;
let asked = false;
let failed = false;

const naiReady = (): boolean => {
  const nai = (read('nai') || {}) as Record<string, unknown>;
  if (nai.backend === 'nightmare') return Boolean(nai.nightmare_api_key_configured && nai.nightmare_url);
  return nai.backend === 'comfy' ? !!String(nai.comfy_workflow_json || '').trim() : Boolean(nai.api_keys_v5_configured || nai.api_keys_v4_configured || nai.api_key_configured);
};
/**
 * The quota is asked for once per opening of the window; `changed` runs when the answer is in. Until then the last
 * number read stays up (or the empty box, the first time). No box at all where there is nothing to read: ComfyUI, or no key.
 */
export function quotaNow(changed: () => void): QuotaState {
  if (read('nai.backend') !== 'nai' || !naiReady()) return null;
  if (!asked) {
    asked = true;
    failed = false;
    void actions()?.request?.('/v1/nai/quota').then(reply => {
      const keys = ((reply as { keys?: QuotaKey[] }).keys || []).filter(key => key.ok);
      if (!keys.length) { failed = true; changed(); return; }
      const v5 = keys.find(key => key.v5_usage && Number.isFinite(Number(key.v5_usage.pct)));
      const pct = Math.max(0, Math.min(100, Number(v5?.v5_usage?.pct) || 0));
      quota = { v5: pct, label: String(v5?.v5_usage?.label || `${pct}%`), anlas: keys.reduce((sum, key) => sum + (Number(key.total) || 0), 0).toLocaleString(), plan: '' };
      changed();
    }).catch(() => { failed = true; changed(); });
  }
  return quota ?? (failed ? { fail: true } : { wait: true });
}
/** A new opening asks again; the number already read stays up meanwhile. */
export function forgetQuota(): void { asked = false; }

export const status = (): [tone: string, label: string, place: string][] => [
  read('nai.backend') === 'nightmare' ? [naiReady() ? '' : 'warn', naiReady() ? '그림 · Nightmare' : 'Nightmare · 연결 필요', 'link'] :
  naiReady() ? ['', `그림 · ${read('nai.backend') === 'comfy' ? 'ComfyUI' : 'NovelAI'}`, 'link'] : ['warn', '그림 · 키 필요', 'link'],
];

/**
 * The switches beside 빠른 설정, each turned over where it lives: 삽화 gates both generation modes, 만화 its share of the pictures, POV 내 시점, TTS the voices (through the runtime, which stops what plays), BGM and 효과음 their sound settings.
 */
export const quickToggles = (): [string, string, boolean][] => [
  ['art', '삽화', read('card.illustration_enabled') !== false],
  // 만화: some of a reply's pictures drawn as comic pages (how many: 그림 › 그림 종류 › 그림 중 만화).
  ['comic', '만화', comicGenOn({ comic_gen: read('card.comic_gen') }) && Number(read('card.comic_gen_ratio') ?? 50) > 0],
  // 내 시점 (POV): some shots through the user's eyes, their hands in frame (how often: 그림 › 그림 종류 › 내 시점).
  ['pov', 'POV', read('card.pov_mode') === true],
  ['tts', 'TTS', read('tts:enabled') === true],
  ['bgm', 'BGM', read('snd:bgmEnabled') === true],
  ['sfx', '효과음', read('snd:sfxEnabled') === true],
];
export async function quickToggle(id: string): Promise<void> {
  const now = Object.fromEntries(quickToggles().map(([key, , on]) => [key, on]));
  if (id === 'art') await write('card.illustration_enabled', !now.art);
  else if (id === 'pov') await write('card.pov_mode', !now.pov);
  // A share of 0 is no comics either: turned on from there it starts at a third, as 그림 중 만화 offers.
  else if (id === 'comic') { await write('card.comic_gen', now.comic ? 'off' : 'on'); if (!now.comic && !(Number(read('card.comic_gen_ratio')) > 0)) await write('card.comic_gen_ratio', 30); }
  else if (id === 'tts') await omniTts.power(!now.tts);
  else if (id === 'bgm') await write('snd:bgmEnabled', !now.bgm);
  else if (id === 'sfx') await write('snd:sfxEnabled', !now.sfx);
}

const count = (path: string): number => { const list = read(path); return Array.isArray(list) ? list.length : 0; };
const voices = (): number | undefined => { try { const data = ttsData(); return data.voices.length + data.irodoriVoices.length + data.geminiVoices.length + data.elevenVoices.length + visibleQwenVoices(data).length + (data.voicevoxVoices?.length ?? 0); } catch { return undefined; } };
function drawSum(): string {
  if (read('card.illustration_enabled') === false) return '삽화 꺼짐';
  if (read('card.stream_timing') === 'during') {
    if(read('card.stream_inline_autogen')===false)return '태그만 준비';
    return read('card.stream_writer') === 'main' ? '답장 중 · 메인' : read('card.stream_basis')==='keyword' ? '키워드 감지' : '답장 중 · 보조';
  }
  if (read('card.auto_gen_on_reply') === false) return '눌러서 그리기';
  const low = Number(read('card.image_min') ?? 1), high = Number(read('card.image_max') ?? 1);
  return low === high ? `답장마다 ${low}장` : `답장마다 ${low}~${high}장`;
}

/** The line under each home tile: what the place holds or does now, in a few words. */
const SUMS: Record<string, () => string> = {
  draw: drawSum,
  sound: () => [read('tts:enabled') && '목소리', read('snd:bgmEnabled') && '음악', read('snd:sfxEnabled') && '효과음'].filter(Boolean).join(' · ') || '꺼짐',
  viewer: () => '표정 · 배경',
  chars: () => '이 채팅 · 전역',
  styles: () => `${count('card.presets')}개`,
  notes: () => '작가의 노트',
  voices: () => { const total = voices(); return total === undefined ? '' : `${total}개`; },
  bgm: () => (soundReady() ? `${soundData().bgm.length}곡` : ''),
  sfx: () => (soundReady() ? `${soundData().sfx.length}개` : ''),
  gallery: () => '그린 그림',
  link: () => '모델 · 키',
  manage: () => '화면 · 백업',
};
export const sum = (id: string): string => SUMS[id]?.() ?? '';

/**
 * The version, beside the status chips, with a dot until its 업데이트 내역 has been opened once on this device. Kept on
 * the device (not in the settings every device shares): each one says what is new until it was looked at there.
 */
const NEWS_SEEN_KEY = 'omni.news_seen';
let newsSeen: string | null = null;
export async function loadNewsSeen(): Promise<void> {
  try { newsSeen = String((await psGet(NEWS_SEEN_KEY)) || ''); } catch { newsSeen = ''; }
}
/** What the chip says, and whether its dot is on (not until the seen version was read: no dot that comes and goes). */
export const versionChip = (): { text: string; fresh: boolean } => ({ text: VERSION, fresh: newsSeen !== null && newsSeen !== VERSION });
/** True when this was the first look (the home is drawn again then, its dot gone: it is under the sheet, not redrawn). */
export function markNewsSeen(): boolean {
  if (newsSeen === VERSION) return false;
  newsSeen = VERSION;
  void psSet(NEWS_SEEN_KEY, VERSION).catch(() => { /* the dot comes back next time; nothing else is lost */ });
  return true;
}
