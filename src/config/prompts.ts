/**
 * Prompt text resolution.
 *
 * Prompts have three tiers, checked in order: the user's stored edit (in the
 * `meta` store, handled by the settings service), the build-time pack injected
 * as `__INLAY_NATIVE_PROMPTS__`, and the fallbacks compiled in here. The middle
 * tier lets the shipped prompts be updated by a build without touching code,
 * and the last tier guarantees generation still works if that injection is ever
 * missing.
 *
 * The injected pack is opaque (`{__enc,__v}`) so the shipped bundle does not
 * carry prompt text as plaintext JSON — see `prompt-codec.ts`.
 */

import { comicPageLine } from '../domain/comic/page-prompt';
import { cleanText } from '../core/util/text';
import { PROMPT_FALLBACKS } from './defaults';
import { decodePromptPack } from './prompt-codec';

function externalPrompts(): Record<string, string> {
  const g = globalThis as { __INLAY_NATIVE_PROMPTS__?: unknown };
  return decodePromptPack(g.__INLAY_NATIVE_PROMPTS__);
}

/** The shipped default text for a prompt key, ignoring any user edit. */
export function promptText(key: string): string {
  const injected = cleanText(externalPrompts()[key]);
  // Older private prompt packs predate size-only updates. Patch only the shipped
  // wording here, before seeding, never a user's stored prompt.
  if (injected && key === 'comic') return injected.split('\n').map(comicPageLine).join('\n');
  if (injected && key === 'tagger') return injected.replace(
    'Filled characters must not appear in new_characters or repeat fixed appearance in shots.',
    'For registered characters, omit fixed looks from shots and skip new_characters except to fill newly confirmed missing sizes.');
  if (injected && key === 'format') return injected
    .replace('"penis_size":"","appearance":', '"penis_size":"","breast_size":"","appearance":')
    .replace('new_characters is [] only when all visible people already have filled looks.',
      'Use new_characters: [] when no registration or missing size update is needed.');
  if (injected && key === 'character_common') return injected.replace(
    '- penis_size: supported anatomy only, never invented.',
    '- penis_size and breast_size: only for adults with explicit reference evidence.');
  if (injected) return injected;
  return PROMPT_FALLBACKS[key] || '';
}
