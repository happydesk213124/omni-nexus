import { uuid } from '../core/util/text';
import { KIND_SLOTS, voiceKind, type KindSlot } from '../domain/tts/default-slots';
import { IRODORI_STARTERS } from '../domain/tts/irodori-starter';
import { slotStarter } from '../domain/tts/slot-starters';
import { designIrodoriVoice, listIrodoriVoices, uploadIrodoriVoice } from '../providers/tts/irodori';
import { designQwen3Voice, listQwen3Voices, QWEN3_KEY_PREFIX } from '../providers/tts/qwen3';
import { saveTtsData, ttsData, ttsEngine } from '../storage/tts-store';

const legacy = new Set(IRODORI_STARTERS.map(row => row.id));
export function isKindSlot(slot: unknown): slot is KindSlot {
  return KIND_SLOTS.some(kind => kind === slot);
}

export async function makeSlotVoices(ui: { toast(message: string): void; redraw(): void }, stopped: () => boolean, single?: KindSlot): Promise<void> {
  const engine = ttsEngine();
  if (engine !== 'irodori' && engine !== 'qwen3') return;
  const data = ttsData(), settings = data.settings;
  const active = () => data === ttsData() && engine === ttsEngine() && data.settings.defaultOnly &&
    data.settings[engine].url === settings[engine].url;
  const key = (slot: KindSlot) => data.settings.defaultVoices?.[engine]?.[slot] || undefined;
  const todo = single ? [single] : KIND_SLOTS.filter(slot => !key(slot));
  if (!todo.length) { ui.toast('48칸에 이미 목소리가 있어요'); return; }
  const firstKey = single ? key(single) : undefined;
  const ids = new Set(engine === 'irodori' ? await listIrodoriVoices(settings) : (await listQwen3Voices(settings)).map(v => v.fishId));
  let made = 0, filled = 0;
  for (const slot of todo) {
    if (stopped() || !active()) break;
    if (key(slot) !== firstKey) continue;
    const starter = slotStarter(slot, engine);
    const voices = engine === 'irodori' ? data.irodoriVoices : data.qwen3Voices;
    const existing = voices.find(v => ids.has(v.fishId) && legacy.has(v.fishId) && voiceKind(v) === slot);
    // A reroll must leave references and cached audio for the old speaker intact.
    let id = single ? starter.id + '-' + uuid().slice(0, 12) : ids.has(starter.id) ? starter.id : existing?.fishId ?? starter.id;
    if (!ids.has(id)) {
      ui.toast(`목소리 만드는 중 ${filled + 1}/${todo.length} · ${starter.name}`);
      if (engine === 'irodori') {
        const audio = await designIrodoriVoice(starter.caption, settings);
        if (!active()) break;
        id = await uploadIrodoriVoice(audio, 'design.wav', id, settings, 'create');
      } else {
        id = (await designQwen3Voice(settings, id, starter.caption, 'ko')).id;
      }
      made++;
    }
    if (!active()) break;
    let voice = voices.find(v => v.fishId === id);
    if (!voice) {
      voice = { key: engine === 'irodori' ? uuid() : QWEN3_KEY_PREFIX + id, name: starter.name, fishId: id,
        tags: [...starter.tags], gender: starter.gender, folder: '', caption: starter.caption };
      voices.push(voice);
    }
    // The reader may have picked a different voice during the server call.
    if (key(slot) === firstKey) {
      const all = data.settings.defaultVoices;
      data.settings.defaultVoices = { ...all, [engine]: { ...all?.[engine], [slot]: voice.key } };
      filled++;
    }
    await saveTtsData();
    ui.redraw();
  }
  ui.toast(`${filled}칸 배정 · 새 목소리 ${made}개${stopped() || !active() ? ' · 중지했어요' : ''}`);
}
