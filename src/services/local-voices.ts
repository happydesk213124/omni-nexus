import type { TtsVoice } from '../core/tts-types';
import { isStockQwenVoice, visibleQwenVoices } from '../domain/tts/qwen3-presets';
import { cloneFishId } from './fish-clones';
import { dbg } from '../core/debug';
import { listQwen3Voices, qwen3Ready } from '../providers/tts/qwen3';
import { listVoicevoxVoices, voicevoxReady } from '../providers/tts/voicevox';
import { saveTtsData, ttsData, updateTtsSettings } from '../storage/tts-store';

/**
 * The voices of the two local engines of the one-click packs (Qwen3-TTS, VOICEVOX), as this plugin keeps them: read
 * from the server, a voice already listed keeping what the reader changed of it (its name, tags, gender), one a card
 * speaks with kept even when the server no longer has it. Returns how many were new.
 */
type Local = 'qwen3' | 'voicevox';
const LIST: Record<Local, 'qwen3Voices' | 'voicevoxVoices'> = { qwen3: 'qwen3Voices', voicevox: 'voicevoxVoices' };
const KEY: Record<Local, 'qwen3Key' | 'voicevoxKey'> = { qwen3: 'qwen3Key', voicevox: 'voicevoxKey' };

export async function loadLocalVoiceList(engine: Local, automatic = false): Promise<number> {
  const data = ttsData(), settings = data.settings;
  const listed: TtsVoice[] = engine === 'qwen3' ? await listQwen3Voices(settings) : await listVoicevoxVoices(settings);
  const held = data[LIST[engine]] ?? [], have = new Map(held.map(v => [v.fishId, v])), offered = new Set(listed.map(v => v.fishId));
  // Background discovery only adds clones. A partial server list must not break saved assignments.
  if (engine === 'qwen3' && automatic) {
    const keys = new Set(held.map(v => v.key));
    const added = listed.filter(v => !isStockQwenVoice(v) && !have.has(v.fishId) && !keys.has(v.key)).slice(0, Math.max(0, 2000 - held.length));
    if (added.length) { held.push(...added); await saveTtsData(); }
    return added.length;
  }
  const bound = new Set(data.characters.map(c => c[KEY[engine]]).filter(Boolean)), fallback = settings[engine].voice.trim();
  // Fish aliases can share one server id. Keep each local row, including those not yet spoken.
  const linked = held.filter(v => cloneFishId(v.fishId));
  const gone = held.filter(v => !cloneFishId(v.fishId) && !offered.has(v.fishId) && (bound.has(v.key) || v.fishId === fallback));
  const fresh = listed.filter(v => {
    const old = have.get(v.fishId);
    return !old || (engine === 'qwen3' && !data.settings.qwenPresetsShown && isStockQwenVoice(old));
  }).length;
  if (engine === 'qwen3') data.settings.qwenPresetsShown = true;
  const native = listed.filter(v => !have.has(v.fishId) || !cloneFishId(v.fishId)).map(v => have.get(v.fishId) ?? v);
  // A preset converted to a Fish clone retains its key for cards; the server may still list the old preset.
  const linkedKeys = new Set(linked.map(v => v.key));
  for (const v of native) if (linkedKeys.has(v.key)) v.key = 'native:' + v.key;
  data[LIST[engine]] = [...native, ...gone, ...linked].slice(0, engine === 'qwen3' ? 2000 : 1000);
  // VOICEVOX has no voice of its own: with none chosen, the first one read speaks a line with no voice.
  if (engine === 'voicevox' && !settings.voicevox.voice.trim() && data.voicevoxVoices[0]) await updateTtsSettings({ voicevox: { ...settings.voicevox, voice: data.voicevoxVoices[0].fishId } });
  await saveTtsData();
  return fresh;
}

const asked = new Set<Local>();
/**
 * Once a session, by itself, when that engine is chosen and holds no voice yet: the server's list, so a cast has voices
 * to be given without a visit to the voice list. A server that is off is not asked again until the next session.
 */
export function ensureLocalVoiceList(engine: Local): Promise<void> {
  const data = ttsData(), settings = data.settings;
  const ready = engine === 'qwen3' ? qwen3Ready(settings) : voicevoxReady(settings);
  if (settings.engine !== engine || asked.has(engine) || !ready || (engine === 'qwen3' ? visibleQwenVoices(data) : data.voicevoxVoices).some(v => !cloneFishId(v.fishId))) return Promise.resolve();
  asked.add(engine);
  return loadLocalVoiceList(engine, true).then(count => { dbg('tts.local', { message: `${engine} 목소리 ${count}개를 불러왔습니다.` }); },
    error => { dbg('tts.local', { message: `${engine} 목소리 목록: ${String((error as Error)?.message || error)}` }, 'warn'); });
}
