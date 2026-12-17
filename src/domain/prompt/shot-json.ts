import { jsonrepair } from 'jsonrepair';
import { parseJsonLoose } from '../../core/util/object';

// Restrict forgiving syntax recovery to image prompts, never settings or roster imports.
export function parseShotJson(body: unknown): unknown {
  if (body && typeof body === 'object') return body;
  const text = String(body ?? '').trim();
  try {
    return parseJsonLoose(text);
  } catch (error) {
    const start = text.search(/[\[{]/);
    if (start < 0) throw error;
    try {
      return parseJsonLoose(jsonrepair(text.slice(start).replace(/\s*```$/, '')));
    } catch {
      throw error;
    }
  }
}
