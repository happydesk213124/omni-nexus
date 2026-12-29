import type { TtsEngine } from './engine-voice';

export interface ClipInfo { engine: TtsEngine; voice: string; model: string; text: string }

/** Read the existing synthesisSignature layouts without exposing server URLs or credentials. */
export function clipInfo(signature: string): ClipInfo | null {
  let row: unknown;
  try { row = JSON.parse(signature); } catch { return null; }
  if (!Array.isArray(row) || row[0] !== 1) return null;
  function pick(engine: TtsEngine, voice: unknown, model: unknown, text: unknown): ClipInfo | null {
    return typeof text === 'string' && typeof voice === 'string' && typeof model === 'string'
      ? { engine, voice, model, text } : null;
  }
  switch (row[1]) {
    case 'irodori': return pick('irodori', row[4], row[3], row[5]);
    case 'qwen3':
    case 'gemini': return pick(row[1], row[4], row[3], row[6]);
    case 'voicevox': return pick('voicevox', row[3], '', row[4]);
    case 'elevenlabs': return pick('elevenlabs', row[3], row[2], row[5]);
    default: return row[7] === 'mp3' ? pick('fish', row[3], row[2], row[5]) : null;
  }
}
