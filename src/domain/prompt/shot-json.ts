import { jsonrepair } from 'jsonrepair';
import { parseJsonLoose } from '../../core/util/object';
import { maskThoughts } from './message-body';

// Restrict forgiving syntax recovery to image prompts, never settings or roster imports.
export function parseShotJson(body: unknown): unknown {
  if (body && typeof body === 'object') return body;
  // A reasoning block can contain its own JSON draft. Hide it before both extraction and repair.
  const text = maskThoughts(String(body ?? '')).trim();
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
