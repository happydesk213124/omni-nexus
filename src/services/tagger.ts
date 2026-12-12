import { folderListForLlm } from './folders';
import { characterFolderNote } from '../domain/character/create';
import { readModulesDb } from '../storage/host-database';
import { analysisBody } from '../domain/prompt/message-body';
import { streamLineRange, streamLineImageLimits } from '../domain/prompt/stream-lines';
import { TAGGER_LORE_CONTENT_LIMIT, TAGGER_LORE_LIMIT, TAGGER_MESSAGE_LIMIT, TAGGER_REFERENCE_LIMIT } from '../domain/tagging/limits';
import { scenePromptWithoutLegacyLooks } from '../domain/character/prompt-template';
import { comicNaturalInstruction } from '../domain/comic/natural';
import { comicPackForMainTagger } from '../domain/comic/main-pack';
import { comicCloseupCharacterInstruction } from '../domain/comic/caption';
import { frameHowTo, povHowTo, upgradeComicPrompt } from '../domain/character/frame-rules';
import { normalizePovRatio, povThisReply } from '../domain/character/pov-share';
import { bodyFieldsOf } from '../domain/character/body-fields';
import { upgradeWearRule } from '../domain/character/wear-state';
/**
 * The tagging request: prose in, a scene/shot plan out.
 *
 * Almost everything below is prompt assembly, and the assembly *is* the
 * behaviour. Block order, the blank lines between blocks and the exact wording
 * were tuned against real model output, so the concatenations are reproduced
 * character-for-character and must not be reflowed or "tidied". Constraints:
 *
 *  - Stable how-to (tagger/format/inject rules/placement) is the leading
 *    system prefix so consecutive tagger calls can reuse an LLM prompt cache.
 *    Per-message lore, roster lines, asset soup, and the labeled chat are
 *    later user turns (`# Reference: …` then the L1| message).
 *  - The lorebook injection wraps the `lb-xnai.lb.extra` pack in explicit
 *    START/END markers. Without them models treat the ordinary matched lore that
 *    follows as image-tag ground truth and copy lore prose into appearance tags.
 */

import { dbg } from '../core/debug';
import type { CardSettings, CharacterRecord, JobRequest, TaggedShot, TaggerResult } from '../core/types';
import { deepMerge } from '../core/util/object';
import { cleanText, stripCbs } from '../core/util/text';
import { filterTaggerContextMessages, stripBakeTokens } from '../domain/chat-bake';
import { normalizeAssetNaiTagsMode, normalizeFocusCharacterMode, normalizeFocusPromptMode, normalizeNaturalBaseMode, type NaturalBaseMode } from '../config/schema';
import type { FocusCharacterMode, FocusPromptMode } from '../core/types';
import { activeRoster, characterTriggers, dedupeShotCharacters, matchCharactersInText } from '../domain/character/roster';
import { characterHasAppearance, characterMaxLimit, formatWearStateForPrompt } from '../domain/character/tags';
import { normalizeEyeColorSlot, normalizeHairColorSlot } from '../domain/character/looks-fields';
import { ensureCostumes, formatCostumeCatalog } from '../domain/character/costume';
import {
  assembleLorebookForTagger,
  collectTriggeredLoreKeys,
  filledNamesForLoreExtra,
  keysOfLoreEntries,
  loreEntryKeys,
  normalizeLoreExtraMode,
  taggerLoreSources,
} from '../domain/lore/assemble';
import { isCharacterImageExtraLore } from '../domain/lore/extra';
import type { LlmContentPart, LlmMessage } from '../providers/llm/transform';
import { applyComicKindGuard, comicGenOn } from '../domain/comic/kind';
import { attachInlineComicPages } from '../domain/comic/page';
import { resolveShotAspect } from '../domain/nai-meta/aspect';
import { effectiveComicLlmBatch, normalizeComicGenRatio } from '../domain/comic/params';
import { hostHas, risuHost } from '../core/host';
import { mergeTaggerCharUserFields, pickSelectedPersona } from '../domain/tagging/char-user-info';
import { authorNoteSystemContent } from '../domain/tagging/session-note';
import { chatMainTaggerNote, chatNoteSessionId, getSessionAuthorNote, rosterWithSessionOutfits, sessionAuthorNoteLlmContent, sessionAuthorNoteParts } from './session-author-note';
import { formatPrevLocationLine } from '../domain/tagging/location';
import { normalizeComicAspect } from '../domain/comic/aspect';
import { numberMessageLinesForTagger, normalizeShotLines } from '../domain/tagging/shot-line';
import { characterImageInput } from './character-image-input';
import { metadataHasHairAndEyes } from '../domain/nai-meta/look-completeness';
import { compactAssetKey } from '../domain/nai-meta/match';
import { characterPrompt } from './character-prompt';
import { collectAssetNaiTags, collectBestLookAssets, setLastAssetWeightMap, type AssetLookPreview } from './asset-tags';
import { loadTaggerRoster, rosterForSession } from './characters';
import { effectivePresetIdFor } from './preset-bindings';
import { cardWithPreset } from '../domain/style-presets/binding';
import { asksShotComplexity, cardFlagOn, taggerShouldUseV5Rules, normalizeV5NaturalLang, withoutShotComplexity } from '../domain/nai/routing';
import { getConfig } from './context';
import { getPrompt } from './settings';

/** The job request, as the tagger reads it. */
export type TaggerArgs = JobRequest;

/** Replace UI `personality` with the selected Risu persona; fill CharInfo from desc if empty. */
export async function hydrateTaggerCharUser(request: TaggerArgs): Promise<void> {
  const card = getConfig().card || {};
  const charInfoOn = Boolean(card.char_info);
  const userInfoOn = Boolean(card.user_info);
  let hostChar: { description?: unknown; desc?: unknown } | null = null;
  if (charInfoOn && !cleanText(request.character_description)) {
    if (hostHas('getCharacter')) {
      try {
        const c = await risuHost()!.getCharacter!();
        hostChar = c && typeof c === 'object' ? (c as { description?: unknown; desc?: unknown }) : null;
      } catch {
        hostChar = null;
      }
    }
  }
  let hostPersona: { personaPrompt?: unknown; note?: unknown } | null = null;
  if (userInfoOn && hostHas('getDatabase')) {
    try {
      const db = await readModulesDb(['personas', 'selectedPersona']);
      hostPersona = pickSelectedPersona(db);
    } catch {
      hostPersona = null;
    }
  }
  const merged = mergeTaggerCharUserFields({
    charInfoOn,
    userInfoOn,
    requestChar: request.character_description,
    requestPersona: request.persona_description,
    hostChar,
    hostPersona,
  });
  request.character_description = merged.character_description;
  request.persona_description = merged.persona_description;
  dbg('tagger.char_user', {
    char_info: charInfoOn,
    user_info: userInfoOn,
    char_len: merged.character_description.length,
    user_len: merged.persona_description.length,
  });
}

/** Optional switches for the main scene tagger call. */
export interface BuildTaggerOptions {
  signal?: AbortSignal;
  lineImageLimits?: {min:number;max:number};
  /**
   * When true, do not inject the NovelAI asset tag soup.
   * Used after a successful character-looks pre-pass already consumed assets
   * and wrote looks to the roster (lb-xnai sections then auto-trim via filledNames).
   */
  skipAssetInject?: boolean;
}

/** Lore + UI trigger keys used for asset name matching. */
export function assetTriggerPoolForRequest(request: TaggerArgs): string[] {
  const assistant = cleanText(analysisBody(stripBakeTokens(request.assistant_text)), TAGGER_REFERENCE_LIMIT);
  return [
    ...(Array.isArray(request.lore_trigger_keys) ? request.lore_trigger_keys : []),
    ...collectTriggeredLoreKeys(request.lorebook || [], assistant),
  ].map((k) => cleanText(k, 200)).filter(Boolean);
}

/**
 * Collect asset NAI tags when mode is not off; null if off / empty. `triggerKeys` says whose to look for: the reply
 * tagger's own pick (`taggerAssetTriggers`); without it, every lit lore key (the streaming chat state, which has no
 * lorebook pack to follow).
 */
export async function collectAssetTagsForTagger(
  request: TaggerArgs,
  opts: { withPreviews?: boolean; triggerKeys?: readonly string[] } = {},
) {
  const card = deepMerge(getConfig().card, (request.card as Record<string, unknown>) || {});
  if (normalizeAssetNaiTagsMode(card.asset_nai_tags) === 'off') return null;
  try {
    const sessionId = cleanText(request.session_id, 200);
    const sourceSessionIds = Array.isArray(request.source_session_ids)
      ? request.source_session_ids.map((s) => cleanText(s, 200)).filter(Boolean)
      : [];
    const roster = await rosterForSession(
      sessionId,
      cleanText(request.unified_session_id || '', 200),
      cleanText(request.character_id || '', 200),
      sourceSessionIds,
    );
    return await collectAssetNaiTags(opts.triggerKeys ? [...opts.triggerKeys] : assetTriggerPoolForRequest(request), {
      withPreviews: opts.withPreviews === true,
      characterId: cleanText(request.character_id, 200),
      roster,
      lorebook: Array.isArray(request.lorebook) ? request.lorebook : null,
      message: cleanText(analysisBody(stripBakeTokens(request.assistant_text)), TAGGER_REFERENCE_LIMIT),
    });
  } catch (err) {
    setLastAssetWeightMap(new Map());
    dbg('asset-tags.collect.fail', { message: String((err as Error)?.message || err) }, 'warn');
    return null;
  }
}

/** The reply as the tagger reads it, the share its lorebook pack is matched on. */
function taggerReferenceText(request: TaggerArgs): string {
  return cleanText(analysisBody(stripBakeTokens(request.assistant_text)), streamLineRange(request) ? Number.MAX_SAFE_INTEGER : TAGGER_MESSAGE_LIMIT)
    .slice(0, TAGGER_REFERENCE_LIMIT);
}

/**
 * Whose pictures and asset tags the reply tagger may be brought: the people of the lore entries it is given (its
 * lorebook pack's own pick, whether or not the pack is sent). Every lit lore key went before: an entry it was not
 * given (hit once among many, or only in what it never reads, a reply's thoughts) named someone it knew nothing
 * about, so their picture came back unused (with 이미지 분기, an image-model call), and on every tag of the reply,
 * since they were never registered. A request with no lorebook has only the keys it carries.
 */
async function taggerAssetTriggers(request: TaggerArgs, given: { roster?: CharacterRecord[]; referenceText?: string }): Promise<string[]> {
  const lorebook = Array.isArray(request.lorebook) ? request.lorebook : [];
  if (!lorebook.length) return assetTriggerPoolForRequest(request);
  const roster = given.roster ?? await loadTaggerRoster({
    sessionId: cleanText(request.session_id, 200),
    unifiedSessionId: cleanText(request.unified_session_id || '', 200),
    characterId: cleanText(request.character_id || '', 200),
    sourceSessionIds: request.source_session_ids ?? [],
  });
  const sources = taggerLoreSources(lorebook, given.referenceText ?? taggerReferenceText(request), filledNamesForLoreExtra(roster),
    TAGGER_LORE_LIMIT, TAGGER_LORE_CONTENT_LIMIT);
  return keysOfLoreEntries(sources).map((k) => cleanText(k, 200)).filter(Boolean);
}

/**
 * Both generation modes search the same references, including unregistered people: the people of the lore the
 * tagger is given (taggerAssetTriggers). `given`: what the tagger already read (its roster, its reference text).
 */
export async function collectGenerationAssets(request: TaggerArgs, given: { roster?: CharacterRecord[]; referenceText?: string } = {}) {
  const pool = await taggerAssetTriggers(request, given);
  const collected = await collectAssetTagsForTagger(request, { withPreviews: false, triggerKeys: pool });
  if (!collected?.block) setLastAssetWeightMap(new Map());
  const covered = new Set<string>();
  for (const group of collected?.packed.groups || []) {
    if (!metadataHasHairAndEyes([...group.common, ...group.assets.flatMap(asset => asset.unique)])) continue;
    for (const key of [group.trigger, ...group.lore_keys]) covered.add(compactAssetKey(key, 200));
  }
  const roster = await rosterForSession(request.session_id || '', request.unified_session_id || '',
    request.character_id || '', request.source_session_ids || []);
  const missing = pool.filter(key => !covered.has(compactAssetKey(key, 200)));
  const images = await collectBestLookAssets(missing, { roster, characterId: request.character_id });
  dbg('asset-tags.pool', { message: pool.join(', ').slice(0, 300), keys: pool.length, images: images.map(i => `${i.trigger}→${i.name}`) });
  return { collected, images };
}

function formatAppearanceInjectLine(
  c: Partial<CharacterRecord>,
  opts: { withCostumes?: boolean } = {},
): string {
  const name = cleanText(c.name, 200);
  const appearance = cleanText(c.appearance || '', 200);
  const { costumes, active_costume } = ensureCostumes(c);
  const parts = [
    appearance ? `appearance=${appearance}` : '',
  ];
  const hair = normalizeHairColorSlot(c.hair_color, 80);
  const style = cleanText(c.hair_style, 160);
  const eyes = normalizeEyeColorSlot(c.eye_color, 80);
  const height = cleanText(c.height, 40);
  const age = c.age != null && c.age !== '' ? String(c.age) : '';
  if (hair) parts.push(`hair_color=${hair}`);
  if (style) parts.push(`hair_style=${style}`);
  if (eyes) parts.push(`eye_color=${eyes}`);
  if (height) parts.push(`height=${height}`);
  if (age) parts.push(`age=${age}`);
  // 부위별 칸: the tagger reads them as it reads 외형 (they were in that line before they had slots of their own).
  for (const [key, value] of Object.entries(bodyFieldsOf(c))) if (!key.startsWith('nude_')) parts.push(`${key}=${cleanText(value, 120)}`);
  const gender = cleanText(c.gender, 20);
  if (gender) parts.push(`gender=${gender}`);
  if (opts.withCostumes) {
    // The catalog stays whole here, the default's clothes in it: this is where the tagger sees what they wear.
    const catalog = formatCostumeCatalog(costumes);
    if (catalog) parts.push(`costumes: ${catalog}`);
    const current = costumes[active_costume]?.name;
    if (current && active_costume > 0) parts.push(`active_costume=${current}[${active_costume}]`);
  } else {
    const attire = cleanText(c.attire || costumes[active_costume]?.attire || costumes[0]?.attire || '', 160);
    const accessories = cleanText(c.accessories || costumes[active_costume]?.accessories || costumes[0]?.accessories || '', 120);
    if (attire) parts.push(`attire=${attire}`);
    if (accessories) parts.push(`accessories=${accessories}`);
  }
  // The default worn, clothed, goes without saying (the heading says so).
  const wear = formatWearStateForPrompt(c.wear_state);
  if (wear !== 'clothed') parts.push(`wear_state=${wear}`);
  return parts.length ? `${name} ← ${parts.join(' | ')}` : name;
}

/** A reference entry's trigger words shown with it, at most (a long key list is mostly topic words). */
const LORE_TRIGGERS_SHOWN = 12;

function collectLorePayload(
  request: TaggerArgs,
  card: Record<string, unknown>,
  assistant: string,
  rosterEarly: CharacterRecord[],
  opts: { extraOnly?: boolean } = {},
): string {
  if (!card.lorebook) return '';
  const filledNames = filledNamesForLoreExtra(rosterEarly);
  const triggerKeys = Array.isArray(request.lore_trigger_keys) ? request.lore_trigger_keys : null;
  const loreExtraMode = normalizeLoreExtraMode(card.lore_extra);
  const filtered = assembleLorebookForTagger(
    request.lorebook || [],
    assistant,
    filledNames,
    TAGGER_LORE_LIMIT,
    TAGGER_LORE_CONTENT_LIMIT,
    triggerKeys,
    loreExtraMode,
  );
  const extraBlocks: string[] = [];
  const refBlocks: string[] = [];
  for (const entry of filtered) {
    const isExtra = isCharacterImageExtraLore(entry) || entry.always;
    const content = cleanText(entry.content || '', isExtra ? 50000 : TAGGER_LORE_CONTENT_LIMIT);
    if (!content) continue;
    const comment = cleanText(entry.comment || '', 200);
    // A reference entry names the words that light it: the names among them are the aliases a new person is
    // registered with (one left out, that person stayed "unknown" by it and was looked for again on every tag).
    const triggers = isExtra ? '' : loreEntryKeys(entry).slice(0, LORE_TRIGGERS_SHOWN).join(', ');
    const block = `${comment ? `### ${comment}\n` : ''}${triggers ? `Triggers: ${triggers}\n` : ''}${content}`;
    if (isExtra) extraBlocks.push(block);
    else if (!opts.extraOnly) refBlocks.push(block);
  }
  const loreParts: string[] = [];
  if (extraBlocks.length) {
    loreParts.push(
      '## lb-xnai.lb.extra — OFFICIAL PACK (START)\n'
      + 'Until END: lb-xnai pack only (custom prompt + Character Image Tags). '
      + '`### Name` headings here are pack sections, not separate lore.\n\n'
      + extraBlocks.join('\n\n')
      + '\n\n## lb-xnai.lb.extra — OFFICIAL PACK (END)\n'
      + '[END OF lb-xnai.lb.extra] Pack finished — text below is not lb-xnai ground truth.',
    );
  }
  if (refBlocks.length) {
    loreParts.push(
      '## Reference Lorebook (trigger-matched only)\n'
      + 'Naming/context only. Not lb-xnai. Do not copy lore prose into tags. '
      + 'Triggers (reference): words that activate an entry; only names/nicknames among them may become new_characters aliases, never topic words.\n\n'
      + refBlocks.join('\n\n'),
    );
  }
  dbg('job.lore.extra', {
    trigger_keys: Array.isArray(triggerKeys) ? triggerKeys.length : 0,
    injected: extraBlocks.length,
    reference: refBlocks.length,
    extra_only: opts.extraOnly === true,
    sections: filtered
      .filter((e) => isCharacterImageExtraLore(e) || e.always)
      .map((e) => e.key || '')
      .filter(Boolean)
      .join(' | '),
  });
  return loreParts.join('\n\n');
}

async function pushAuthorNoteTurns(
  messages: LlmMessage[],
  sessionId: unknown,
  lane?: { label: string; text: unknown },
  session: 'all' | 'notes' = 'all',
): Promise<void> {
  // Shared and lane author notes stay here so the main tagger and looks
  // pre-pass receive them in every mode.
  // `session: 'notes'`: what the user wrote for the bot and this chat only. What the chat's people wear now changes as
  // it goes, and the caller places it itself, after what stays.
  const globalNote = authorNoteSystemContent("Global Author's Note", await getPrompt('global_author_note'));
  if (globalNote) messages.push({ role: 'system', content: globalNote });
  if (lane) {
    const laneNote = authorNoteSystemContent(lane.label, lane.text);
    if (laneNote) messages.push({ role: 'system', content: laneNote });
  }
  const sessMsg = session === 'notes' ? (await sessionAuthorNoteParts(sessionId)).notes : await sessionAuthorNoteLlmContent(sessionId);
  if (sessMsg) messages.push({ role: 'system', content: sessMsg });
}

function pushReferenceUser(messages: LlmMessage[], title: string, body: string): void {
  const text = cleanText(body, 200000);
  if (!text) return;
  messages.push({ role: 'user', content: `# Reference: ${title}\n${text}` });
}

/** Incomplete roster rows that belong with this looks pre-pass (asset / message match). */
function incompleteTargetsForLooks(
  roster: CharacterRecord[],
  assetNames: string[],
  assistant: string,
): CharacterRecord[] {
  const incomplete = roster.filter((c) => cleanText(c.name, 200) && !characterHasAppearance(c));
  if (!incomplete.length) return [];
  const assetNeedles = assetNames.map((n) => cleanText(n, 200).toLowerCase()).filter(Boolean);
  const byAsset = incomplete.filter((c) => {
    const keys = [c.name, ...characterTriggers(c)].map((t) => cleanText(t, 200).toLowerCase()).filter(Boolean);
    return assetNeedles.some((a) => keys.some((k) => k === a || a.includes(k) || k.includes(a)));
  });
  if (byAsset.length) return byAsset;
  const inMessage = matchCharactersInText(assistant, incomplete);
  if (!inMessage.length) return [];
  const hit = new Set(inMessage.map((c) => cleanText(c.name, 200)).filter(Boolean));
  return incomplete.filter((c) => hit.has(cleanText(c.name, 200)));
}

/**
 * Looks-only pre-pass: asset tags (+ optional images).
 * No chat message, no filled-roster dump or story lore. Manual imports may
 * explicitly supply their selected lb-xnai instructions above every reference.
 * Global, asset and session notes guide appearance extraction in that order.
 */
export async function buildCharacterLooksMessages(
  request: TaggerArgs,
  assetBlock: string,
  assetNames: string[] = [],
  previews: AssetLookPreview[] = [],
  opts: { loreExtraPriority?: string } = {},
): Promise<LlmMessage[]> {
  const sessionId = cleanText(request.session_id, 200);
  const looks = await characterPrompt('batch');
  const messages: LlmMessage[] = [{ role: 'system', content: looks.trim() }];
  const assetHowTo = 'Use the supplied asset references to complete matching characters.';
  if (assetHowTo) {
    messages[0].content = `${messages[0].content}\n\n${assetHowTo}`;
  }
  await pushAuthorNoteTurns(messages, chatNoteSessionId(sessionId, request), {
    label: "Asset Author's Note",
    text: await getPrompt('asset_author_note'),
  });
  if (opts.loreExtraPriority) messages.push({ role: 'system', content: opts.loreExtraPriority });

  const assistant = cleanText(analysisBody(stripBakeTokens(request.assistant_text)), TAGGER_REFERENCE_LIMIT);
  const sourceSessionIds = Array.isArray(request.source_session_ids)
    ? request.source_session_ids.map((s) => cleanText(s, 200)).filter(Boolean)
    : [];
  const rosterEarly: CharacterRecord[] = activeRoster(await rosterForSession(
    sessionId,
    cleanText(request.unified_session_id || '', 200),
    cleanText(request.character_id || '', 200),
    sourceSessionIds,
  ));

  pushReferenceUser(messages, 'NovelAI asset tags', assetBlock);
  // 폴더: the tagger may file the people it registers. No folder, no line: the request is as it was.
  const folders = await folderListForLlm(sessionId, cleanText(request.character_id || '', 200));
  if (folders.length) messages.push({ role: 'user', content: characterFolderNote(folders) });

  const incomplete = incompleteTargetsForLooks(rosterEarly, assetNames, assistant);
  if (incomplete.length) {
    const lines = incomplete.map((char) => {
      const aliases = characterTriggers(char).slice(0, 8).join(', ');
      return `- ${char.name}${aliases ? ` (aliases: ${aliases})` : ''}`;
    });
    pushReferenceUser(
      messages,
      'Incomplete names',
      '## Incomplete (empty appearance) — fill these in `new_characters`\n'
        + 'Use these exact name spellings. Skip anyone already filled on the roster.\n'
        + lines.join('\n'),
    );
  }
  dbg('job.char_looks.targets', {
    assets: assetNames,
    incomplete: incomplete.map((c) => c.name),
  });

  const usablePreviews = (Array.isArray(previews) ? previews : [])
    .filter((p) => p?.dataUrl && /^data:image\//i.test(p.dataUrl))
    .slice(0, 5);

  const userText =
    'Fill `new_characters` for incomplete / asset-matched people from the NovelAI asset block'
    + (incomplete.length ? ' and the Incomplete list' : '')
    + '. Classify explicit tags into the fields specified by the shared character rules, preserving their spelling and emphasis. Return one valid JSON object only.';

  if (usablePreviews.length) {
    const parts: LlmContentPart[] = [{ type: 'text', text: userText }];
    for (const p of usablePreviews) {
      parts.push({
        type: 'text',
        text: [`Image asset_name: ${cleanText(p.name, 200)}`, 'role: selected_asset'].join('\n'),
      });
      parts.push({ type: 'image_url', image_url: { url: p.dataUrl } });
    }
    messages.push({ role: 'user', content: parts });
    dbg('job.char_looks.previews', { count: usablePreviews.length, names: usablePreviews.map((p) => p.name) });
  } else {
    messages.push({ role: 'user', content: userText });
  }
  dbg('asset-tags.inject', { reason: 'char_looks_prepass', assets: assetNames });
  return messages;
}

function appearancePayload(
  card: Record<string, unknown>,
  assistant: string,
  sessionId: string,
  rosterEarly: CharacterRecord[],
): string {
  if (card.char_appearance === false) return '';
  const roster = rosterEarly;
  const filled = roster.filter((c) => characterHasAppearance(c));
  const incomplete = roster.filter((c) => cleanText(c.name, 200) && !characterHasAppearance(c));
  const matched = matchCharactersInText(assistant, roster);
  if (!filled.length && !incomplete.length && !matched.length) return '';
  const matchedFilled = matched.filter((c) => characterHasAppearance(c));
  const matchedIncomplete = matched.filter((c) => !characterHasAppearance(c));
  const withCostumes = card.costume === true
    || card.costume === 'true'
    || card.costume === 1
    || card.costume === '1'
    || card.costume === 'on';
  const detectedBlock = matchedFilled.length
    ? matchedFilled.map((c) => formatAppearanceInjectLine(c, { withCostumes })).filter(Boolean).join('\n')
    : '(none)';
  const incompleteBlock = matchedIncomplete.length
    ? matchedIncomplete
      .map((char) => `- ${char.name} (aliases: ${characterTriggers(char).slice(0, 8).join(', ')}) → empty appearance; full looks required in new_characters`)
      .join('\n')
    : '(none)';
  const povReference = cardFlagOn(card.pov_mode, false)
    ? filled.filter((c) => c.pov_reference === true && !matchedFilled.includes(c))
    : [];
  const persona = filled.filter((c) => c.persona_active === true && !matchedFilled.includes(c) && !povReference.includes(c));
  dbg('job.roster.split', {
    filled: filled.map((c) => c.name),
    incomplete: incomplete.map((c) => c.name),
    matched: matched.map((c) => c.name),
    matched_with_looks: matchedFilled.map((c) => c.name),
    session_id: sessionId,
  });
  return [
    `## Characters in this message (unless a line says otherwise: ${withCostumes ? 'active_costume [0], ' : ''}wear_state=clothed)`,
    detectedBlock,
    '',
    '## Incomplete in this message (empty appearance)',
    incompleteBlock,
    // Apart from the list above: read among those who are here, one who is not would be drawn into the shot.
    ...(povReference.length ? [
      '',
      '## Viewpoint reference (NOT in this message unless the text puts them there)',
      'Read only to know the body of a viewpoint person (see POV). Never add them to a shot for being listed here.',
      povReference.map((c) => formatAppearanceInjectLine(c)).filter(Boolean).join('\n'),
    ] : []),
    // A persona often goes unnamed (you, I), so a name match alone would miss them; apart for the same reason as above.
    ...(persona.length ? [
      '',
      '## The user persona (not named in this message; the text may call them you or I)',
      'Add them to a shot only where the text has them in the frame.',
      persona.map((c) => formatAppearanceInjectLine(c, { withCostumes })).filter(Boolean).join('\n'),
    ] : []),
  ].join('\n');
}

function costumeHowTo(): string {
  return [
    // Sent with every tagging request (every reply, inline): each rule in as few words as it takes. The look fields
    // and the owner-name note are in the shared character rules already; only what costumes add is said here.
    '## Costumes (enabled)',
    'characters[].costume is a string: existing bare name, index string or catalog name[index]; omit only to keep the previous set. Reuse matching catalog clothes, never register them again.',
    'A costume note may start with its owner\'s full name. Compare that name with the person in the story to pick the right costume (default included); keep characters[].name as the exact supplied roster name (no renaming, no owner aliases).',
    'New outfit/transformation: new_costumes=[{name:"exact character name",costumes:[{name:"bare variant id",note:"what the outfit is, not when/where",...lookFields}]}], worn via characters[].costume. Never name a set default0/maid1/name[index].',
    'Index 0 (default) is the base look: never register a base/default/normal/usual look again, nor a set whose note matches a catalog one (wear that by name). Only a genuinely different outfit or form is new.',
    'lookFields: the shared look fields; unchanged ones use [base]. Identity/name/aliases/original/gender stay common; never overwrite default.',
    'A shot\'s attire/bottoms/accessories never change a saved costume: for that shot alone write "[base], tag", never bare tags.',
  ].join('\n');
}

/**
 * The tagger's own rules, shared by the reply tagger and streaming tag
 * generation so both follow one text. `inline` is the streaming form: shots
 * are written into the reply, so the L-line placement and the reference-pack
 * how-tos (lorebook, "Characters in this message") have nothing to point at.
 */
export async function taggerRules(card: CardSettings, opts: { imageMin: number; imageMax: number; assetHow?: boolean; inline?: boolean }): Promise<string> {
  const { imageMin, imageMax, inline = false } = opts;
  // simple · dynamic only when the model picks the version with it (LLM이 알아서); else nothing reads it.
  const complexity = asksShotComplexity(card), asked = (text: string) => complexity ? text : withoutShotComplexity(text);
  const tagger = asked(upgradeWearRule(scenePromptWithoutLegacyLooks(stripCbs(await getPrompt('tagger'))), 'tagger'));
  const fmt = asked(stripCbs(await getPrompt('format')));
  const loreHow = inline ? '' : stripCbs(await getPrompt('lore_inject')).trim();
  const appearanceHow = inline ? '' : stripCbs(await getPrompt('appearance_inject')).trim();
  const withCostumes = card.costume === true;
  const assetHow = opts.assetHow ? 'Use supplied asset tags as references for new_characters.' : '';
  const naturalMode = normalizeNaturalBaseMode(card.natural_base);
  const charMax = characterMaxLimit(card);
  const placement = [
    inline ? '' : 'LINE: `line` is the matching message L#; image goes immediately before it. `paragraph` is 0-based shot order, NOT line. Example: third shot matching L7 uses paragraph:2,line:7; never assign line=1,2,3 by shot order.',
    inline ? '' : imageMin === imageMax
      ? `SHOT COUNT: produce exactly ${imageMax} shot(s) in scenes[].shots (across all scenes).`
      : `SHOT COUNT: produce between ${imageMin} and ${imageMax} shots in scenes[].shots (across all scenes). Prefer the count that fits the message; never fewer than ${imageMin} or more than ${imageMax}.`,
    naturalBaseSystemMessage(naturalMode),
    `CHARACTER CAP: at most ${charMax} characters per shot (char1..char${charMax}). If more are visible, keep the ${charMax} most important; fold extras into situation/place.`,
    focusCharacterSystemMessage(
      normalizeFocusCharacterMode(card.focus_character),
      charMax,
      normalizeFocusPromptMode(card.focus_prompt),
    ),
    'ASPECT (every shot, comic too): portrait 832×1216 tall/standing; square 1024×1024 face/equal crop; landscape 1216×832 wide groups/scenery. Comic layout copies it; unknown means portrait.',
  ].filter(Boolean).join('\n');
  const withMain = comicGenOn(card) && effectiveComicLlmBatch(card) === 'with_main';
  // A cut's framing is said by `frame`: the shipped lines about cut kinds are replaced where they still stand (frame-rules.ts).
  const comicPack = withMain ? upgradeComicPrompt(comicPackForMainTagger(stripCbs(await getPrompt('comic')))).trim() : '';
  // 내 시점 at a share between: its rules are in every reply's, and the reply it is given to is named by one line far
  // below them (`povReplyLine`). They were in the rules of those replies only, so the rules, which lead the request,
  // were another text from one reply to the next by the dice, and nothing after them was a text already read.
  const povShare = cardFlagOn(card.pov_mode, false) ? normalizePovRatio(card.pov_ratio) : 0;
  const povNow = povShare > 0;
  const povNote = povNow ? stripCbs(cleanText(card.pov_author_note, 8000)) : '';
  return [
    `${tagger}\n\n${fmt}`.trim(),
    loreHow,
    appearanceHow,
    await characterPrompt('scene'),
    withCostumes ? costumeHowTo() : '',
    taggerShouldUseV5Rules(card)
      ? v5NaturalHowTo(normalizeV5NaturalLang(card.v5_natural_lang), complexity)
      : '',
    cardFlagOn(card.nai_use_coords, true) ? naiCoordsHowTo() : '',
    cardFlagOn(card.nai5_speech, false) ? naiSpeechHowTo() : '',
    cardFlagOn(card.frame_tags, true) ? frameHowTo() : '',
    // 내 시점's share is of replies, decided before anything is written (pov-share.ts says why never after).
    povNow ? povHowTo() : '',
    povNow && povShare < 100 ? POV_SHARE_RULE : '',
    povNow && povNote ? `# Priority: POV author's note\n${povNote}\nFollow this note for the shots drawn from the user's eyes; if it conflicts with earlier POV rules, this note wins.` : '',
    cardFlagOn(card.genitals_when_visible, false) ? genitalsHowTo() : '',
    comicGenOn(card) ? comicKindHowTo(card.comic_gen_ratio, card.comic_aspect, withMain, inline) : '',
    comicPack,
    withMain ? comicNaturalInstruction(card.comic_natural_supplement === true) : '',
    withMain ? comicCloseupCharacterInstruction(card.comic_closeup_character_half === true, card.comic_closeup_character_weight) : '',
    assetHow,
    placement,
  ].filter(Boolean).join('\n\n');
}

/** Builds the full system/user message list for one tagging call. */
export async function buildTaggerMessages(
  request: TaggerArgs,
  opts: BuildTaggerOptions = {},
): Promise<LlmMessage[]> {
  await hydrateTaggerCharUser(request);
  const sessionId = cleanText(request.session_id, 200);
  const bound = await effectivePresetIdFor(request.character_id, chatNoteSessionId(request.session_id, request as Record<string, unknown>));
  const card = cardWithPreset(deepMerge(getConfig().card, (request.card as Record<string, unknown>) || {}), bound);
  const assetMode = normalizeAssetNaiTagsMode(card.asset_nai_tags);
  const includeAssetHow = !opts.skipAssetInject && assetMode !== 'off';
  const lineLimits=streamLineRange(request) ? opts.lineImageLimits ?? streamLineImageLimits(card) : null;
  const imageMin = lineLimits?.min ?? Math.max(1, Number(card.image_min ?? 1) || 1);
  const imageMax = lineLimits?.max ?? Math.max(imageMin, Number(card.image_max ?? 3) || 3);

  const withMain = comicGenOn(card) && effectiveComicLlmBatch(card) === 'with_main';
  // The order is by how seldom a part changes, for a model that reads cheaply only what begins as its last request
  // did (Gemini and the like, with no cache to name): the rules and notes (the settings'), then the bot and the
  // persona, and only then what a reply or a batch of its lines brings. Where the place before and the chat's own
  // note stood (second, and fourth), nothing after the rules was ever a text read before, the bot's whole
  // description with it.
  const messages: LlmMessage[] = [{ role: 'system', content: await taggerRules(card, { imageMin, imageMax, assetHow: includeAssetHow }) }];

  // The main note: this chat's own pick of its presets (or its bot's), else the note as 프롬프트 has it.
  const noteSession = chatNoteSessionId(sessionId, request);
  await pushAuthorNoteTurns(messages, noteSession, {
    label: "Author's Note",
    text: await chatMainTaggerNote(noteSession) ?? await getPrompt('author_note'),
  }, 'notes');

  if (withMain) {
    const comicNote = cleanText(card.comic_author_note, 8000);
    if (comicNote) {
      messages.push({
        role: 'system',
        content: `# Priority: Comic author's note\n${comicNote}\nIf this conflicts with earlier rules, follow this note (except never emit comic/manga/hatching/thick outlines). Put the page on comic_page, not on the shot root.`,
      });
    }
  }

  if (card.char_info && cleanText(request.character_description)) {
    messages.push({
      role: 'system',
      content: `${await getPrompt('char_inject')}\n## {{char}} Info\n${cleanText(request.character_description, 12000)}`,
    });
  }
  if (card.user_info && cleanText(request.persona_description)) {
    messages.push({
      role: 'system',
      content: `${await getPrompt('char_inject')}\n## {{user}} Info\n${cleanText(request.persona_description, 8000)}`,
    });
  }

  const assistant = cleanText(analysisBody(stripBakeTokens(request.assistant_text)), streamLineRange(request) ? Number.MAX_SAFE_INTEGER : TAGGER_MESSAGE_LIMIT);
  const sourceSessionIds = Array.isArray(request.source_session_ids)
    ? request.source_session_ids.map((s) => cleanText(s, 200)).filter(Boolean)
    : [];
  const unifiedSessionId = cleanText(request.unified_session_id || '', 200);
  const characterId = cleanText(request.character_id || '', 200);
  let rosterEarly: CharacterRecord[] = card.lorebook || card.char_appearance !== false || assetMode !== 'off'
    ? await loadTaggerRoster({
      sessionId,
      unifiedSessionId,
      characterId,
      sourceSessionIds,
    })
    : [];

  const outfitSessionId = chatNoteSessionId(sessionId, request);
  if (outfitSessionId) rosterEarly = rosterWithSessionOutfits(rosterEarly, await getSessionAuthorNote(outfitSessionId));
  const referenceText = assistant.slice(0, TAGGER_REFERENCE_LIMIT);
  // What this message brings: who is in it, the lore it calls, the assets.
  const refs: LlmMessage[] = [];
  pushReferenceUser(refs, 'Lorebook', collectLorePayload(request, card, referenceText, rosterEarly));
  pushReferenceUser(refs, 'Characters in this message', appearancePayload(card, assistant, sessionId, rosterEarly));

  if (!opts.skipAssetInject && assetMode !== 'off') {
    const { collected, images } = await collectGenerationAssets(request, { roster: rosterEarly, referenceText });
    if (collected?.block) pushReferenceUser(refs, 'NovelAI asset tags', collected.block);
    if (assetMode === 'inline') {
      refs.push(...await characterImageInput(images, card.image_analysis_separate === true, {
        continueOnAnalysisFailure: true, signal: opts.signal,
      }));
    }
  } else if (opts.skipAssetInject) {
    dbg('asset-tags.inject.skip', { reason: 'prepass_done' });
  } else if (assetMode === 'off') {
    dbg('asset-tags.inject.skip', { reason: 'off' });
  }

  const chunks: string[] = [];
  const includeMax = Number(card.include_max || 0);
  if (includeMax > 0) {
    // Current message excluded by construction (stripped equality inside);
    // no later dedupe pass. Ships below L-numbered instead.
    for (const { role, body } of filterTaggerContextMessages(request.recent_messages, assistant)) {
      chunks.push(`[${role}]\n${body}`);
    }
  }
  if (assistant) chunks.push(numberMessageLinesForTagger(assistant));
  const userContent = chunks.length ? chunks.join('\n\n') : numberMessageLinesForTagger(assistant);
  if (!userContent) throw new Error('태깅할 메시지 텍스트가 없습니다.');
  // The chat as it stands now: what its people wear, the place before, whether 내 시점 is this reply's. A `user` turn,
  // as the references are: a provider that gathers every `system` turn at the head of the request (our own Anthropic
  // form does, and others) would carry it back up there, before the bot and the reply.
  pushReferenceUser(refs, 'Chat state', [
    (await sessionAuthorNoteParts(noteSession)).worn,
    formatPrevLocationLine(sessionId
      ? await getSessionAuthorNote(sessionId, request).then((r) => (r as { location?: unknown }).location).catch(() => '')
      : ''),
    povReplyLine(card),
  ].filter(Boolean).join('\n'));
  const text: LlmMessage = { role: 'user', content: userContent };
  taggerTexts.add(text);
  const range=streamLineRange(request);
  // A batch of a reply's lines: the reply so far first (the lines before are the last batch's, to the letter, and so
  // read already), and everything that changes with the batch after it, the batch's own lines named last. It all
  // stood before the reply, so no batch began as the one before it past the rules.
  if (!range) { messages.push(...refs, text); return messages; }
  messages.push(text, ...refs);
  messages.push({role:'user',content:`STREAM LINE BATCH: choose shots ONLY from L${range.start} through L${range.end}, inclusive. Keep the global L numbers exactly; never restart at L1. Earlier lines are context only and have already been requested. Do not select or illustrate them again. Produce ${imageMin} to ${imageMax} shots in this new range only; these limits override any general image count in other instructions.${imageMin===0 ? ' If this range has no worthwhile visual moment, return a valid JSON object with scenes: [] instead of inventing a shot. Zero shots is a successful skip.' : ''}`});
  return messages;
}

const taggerTexts = new WeakSet<LlmMessage>();
/** Where the message to tag is in a request `buildTaggerMessages` built (it is last, but for a batch of lines); -1 when not found. */
export function taggerTextIndex(messages: readonly LlmMessage[]): number { return messages.findIndex(row => taggerTexts.has(row)); }

/** Said once in the rules when 내 시점 is a share of replies: which reply it is, `povReplyLine` says. */
const POV_SHARE_RULE = 'POV share: the POV rules above are for a reply marked `pov_this_reply: yes` (a line of its own, after these rules). With `pov_this_reply: no`, or with no such line, no shot is through anyone\'s eyes: write no pov in any frame or camera, and draw everyone in full.';
/**
 * The line that gives or withholds 내 시점 for one reply, by the share's chance: '' when it is off or every reply's
 * (nothing to say). Rolled where the request is built, once for it, before anything is written.
 */
export function povReplyLine(card: { pov_mode?: unknown; pov_ratio?: unknown }, roll?: () => number): string {
  if (!cardFlagOn(card.pov_mode, false)) return '';
  const share = normalizePovRatio(card.pov_ratio);
  if (share <= 0 || share >= 100) return '';
  return `pov_this_reply: ${povThisReply({ pov_mode: true, pov_ratio: share }, roll) ? 'yes' : 'no'}`;
}

/** Flattens the tagger's `scenes[].shots[]` reply into a flat shot list. */
export function flattenShots(tagged: unknown, messageText?: unknown): TaggedShot[] {
  const charMax = characterMaxLimit(getConfig().card);
  const result = tagged as TaggerResult;
  const shots: TaggedShot[] = [];
  for (const scene of result.scenes || []) {
    const place = cleanText(scene.place);
    for (const shot of scene.shots || []) {
      // Roster is not available yet, so this dedupe is name-only;
      // buildGenerationForShot runs it again once the roster is merged.
      const item: TaggedShot = {
        ...shot,
        place,
        aspect: resolveShotAspect(shot.aspect),
        characters: dedupeShotCharacters(shot.characters || [], [], charMax).slice(0, charMax),
      };
      shots.push(item);
    }
  }
  // L numbers refer only to the analysis body.
  const repaired = normalizeShotLines(shots, messageText ?? '');
  applyComicKindGuard(repaired, comicGenOn(getConfig().card));
  if (effectiveComicLlmBatch(getConfig().card) === 'with_main') attachInlineComicPages(repaired);
  return repaired;
}

/**
 * `inline`: the shots are written into the reply, where a block's place is the image's: the comic page's line range
 * and the list of blocks that are not scenes were for reading a finished message, and say nothing there.
 */
function comicKindHowTo(ratioPct: unknown, comicAspect?: unknown, withMain = false, inline = false): string {
  const share = normalizeComicGenRatio(ratioPct);
  const aspectMode = normalizeComicAspect(comicAspect);
  const aspectLock =
    aspectMode === 'landscape'
      ? 'Every comic shot MUST set `aspect` to exactly `landscape` (1216×832). Illustration shots still pick aspect from the scene.'
      : aspectMode === 'portrait'
        ? 'Every comic shot MUST set `aspect` to exactly `portrait` (832×1216). Illustration shots still pick aspect from the scene.'
        : aspectMode === 'square'
          ? 'Every comic shot MUST set `aspect` to exactly `square` (1024×1024). Illustration shots still pick aspect from the scene.'
          : '';
  // 100% is every shot, as 0% is none: "at most" alone, beside the two-panel rule, left most shots illustrations.
  const all = share >= 100;
  return [
    'KIND: every shot MUST set `kind` to `illustration` or `comic`.',
    all
      ? 'Comic ratio is 100%. Every shot MUST be `comic`: even a single still moment is drawn as a comic page. Do not emit `kind: illustration`.'
      : 'Use `comic` only when the moment needs two or more sequential panels (dialogue + continuous action); a single still scene is `illustration`.',
    share === 0
      ? 'Comic ratio is 0%. Every shot MUST be `illustration`. Do not emit `kind: comic`.'
      : all ? '' : `About ${share}% of the shots in this message may be comic (at most); extra comic-worthy beats become illustration.`,
    inline ? '' : 'A comic shot\'s `line` is its start (image above that line, as for an illustration) and `comic_line_end` the last prose line its page covers; the next illustration picks a line after it. Never infer a range from neighboring shots\' lines.',
    inline ? '' : 'Ignore `<img>`, `┣ observation/insight/foreshadow ┫`, `<RP-Guide>`, `<AOS>`, HTML comments and Upcoming lines: they are not scenes.',
    withMain
      ? 'Comic shot characters[].name follows CHARACTER CAP. Its page goes in THAT shot\'s comic_page (not root pages/koma/layout/slots), by the Comic layout rules (locked aspect, location, coords, cuts); cuts ignore CHARACTER CAP but keep the page-wide maximum of 6.'
      : 'Comic shots still list `characters[].name` for who appears; no panel layout here.',
    aspectLock,
  ].filter(Boolean).join(' ');
}

function focusCharacterSystemMessage(
  mode: FocusCharacterMode,
  charMax: number,
  promptMode: FocusPromptMode = 'default',
): string {
  if (mode === 'off' || promptMode === 'manual') return '';
  const prefer =
    mode === 'female'
      ? ' When choosing focus, prefer female characters when it fits.'
      : mode === 'male'
        ? ' When choosing focus, prefer male characters when it fits.'
        : '';
  const values = `Values: 1..${charMax} or charN, single or several — e.g. 1, [1,2], "char1,char3".`;
  if (promptMode === 'always') {
    return [
      `FOCUS (required): every shot MUST set \`focus\` to at least one cast index so the image emphasizes them (others get out of frame).`,
      values,
      'Do not leave focus empty.',
      prefer.trim(),
    ].filter(Boolean).join(' ');
  }
  if (promptMode === 'strong') {
    return [
      `FOCUS: usually set shot \`focus\` to one or more cast indexes when a shot has a clear subject (others get out of frame).`,
      values,
      'Leave focus empty only when everyone should stay fully framed.',
      prefer.trim(),
    ].filter(Boolean).join(' ');
  }
  return [
    `FOCUS (optional): you may set shot \`focus\` to one or more cast indexes so the image emphasizes them (others get out of frame).`,
    values,
    `Use it when a shot benefits from focus; if it's unclear whether focus helps, leave focus empty.`,
    prefer.trim(),
  ].filter(Boolean).join(' ');
}

function v5NaturalHowTo(lang: 'en' | 'ja', complexity: boolean): string {
  const langLine = lang === 'ja'
    ? 'Write V5 `natural` and characters[].action (gaze/pose/hands/face) in Japanese natural language.'
    : 'Write V5 `natural` and characters[].action (gaze/pose/hands/face) in English natural language.';
  // The complexity field itself is defined in the tagger prompt's shot list; only what V5 changes is said here.
  return [
    '## V5 natural (per shot)',
    `V5 shots${complexity ? ' (complexity dynamic or omitted)' : ''}: main \`natural\` = POSITIONS ONLY, who is where (left/right/front/behind, lying, standing, above); no acts, gaze or hands. Gaze, pose, hands, face and solo acts go in characters[].action as one comma string (no gaze/pose/left_hand keys); contact follows the source/target/mutual rules.`,
    "Never Korean or romanized display names in tags. Name others as one fused chunk, hair color + girl/boy + original tag with NO comma: right `looking at red hair girl's makima`, `facing black hair boy's monkey d. luffy`, `sitting on black hair boy's monkey d. luffy's hips`; wrong `looking at makima, red hair`, `facing him`, `on his hips`.",
    'Never him/her/his for other people. OC with no original: `brown hair girl` or `black hair 150cm boy`.',
    // A hair colour beside someone drawn from the neck down draws the head back in (their own caption already goes without it).
    'Someone whose head is cut off (head out of frame) is named by age band + gender alone: `sitting on adult man\'s hips`.',
    langLine,
    `V4 shots${complexity ? ' (complexity=simple)' : ''}: follow the Natural base mode message; English Danbooru-adjacent phrases.`,
  ].join('\n');
}

function naiCoordsHowTo(): string {
  return [
    '## NAI centers (2+ characters only)',
    'With 2+ characters set characters[].center_x/center_y (0–1; x left 0 → right 1, y top 0 → bottom 1), staying in 0.12–0.88; solo: omit or 0.5, 0.5. Never everyone at 0.5, 0.5; spread a standing group left–right.',
    'Story-fit: lying y≈0.72, standing y≈0.5, face/above y≈0.22, left x≈0.2, right x≈0.8. Contact sits by the other person: on belly ≈ same x, y a bit higher; on face ≈ same x, higher still.',
    'Centers MUST match main `natural` positions (never write left and set x=0.8).',
  ].join('\n');
}

function genitalsHowTo(): string {
  return [
    '## pussy / penis only when seen (enabled)',
    'wear_state no longer adds them. Write `pussy` or `penis` in that character\'s characters[].action only when it can be seen in this shot.',
    'Leave it out when bodies overlap and cover it, when the pose or camera angle hides it, or whenever you judge it cannot be seen here. An x-ray or cross-section view shows it: always write it there.',
    'Plain `penis` is enough: the application swaps in that character\'s saved size.',
  ].join('\n');
}

function naiSpeechHowTo(): string {
  return [
    '## Speech (V5 shots)',
    'A character who speaks in this shot gets `speech` (the exact line) and optional `speech_lang` (`korean`/`english`/`japanese`); generation appends `speech bubble, korean text:안돼!!` to their own caption.',
  ].join('\n');
}

function naturalBaseSystemMessage(mode: NaturalBaseMode): string {
  if (mode === 'off') {
    return 'Natural base mode OFF. Omit the `natural` field (or leave it empty). Do not invent natural-language base phrases.';
  }
  if (mode === 'detailed') {
    return [
      'Natural base mode DETAILED. Every shot MUST include `natural`: a compact English phrase for the NovelAI base caption only (NOT Danbooru comma tags, NOT characters[].action).',
      'Framing/vantage when useful (side view, close-up, viewed through, reflected in…), then each visible person left to right (or front to back): hair color + age band + gender (age band + gender alone when their head is cut off), expression, clothing, pose/action as separate details.',
      'Multi-person: NEVER names; use position (left girl, right boy) or hair. Shared action and lighting briefly.',
      'Telegraphic, objective. Example: `side view upper body, left red hair adult woman tense smile in coat pulling right blue hair teen boy startled arms pinned, warm cafe light`. ~12–28 words, English only.',
    ].join(' ');
  }
  if (mode === 'supplement') {
    return [
      'Natural base mode SUPPLEMENT. Every shot MUST include `natural`: telegraphic English sentences for what tags cannot express (composition, framing, actions, atmosphere, lighting), for the NovelAI base caption only (NOT Danbooru comma tags, NOT characters[].action).',
      'Multi-person: NEVER names; identify by position (left girl, bottom boy) or appearance. Give each person expression and clothing as distinct details, plus hair (only with their head in the picture) and pose unless obvious.',
      'Unusual framing welcome (viewed through, reflected in shards of a broken mirror, behind…). Minimal and objective, no interpretation.',
      'Example: `Side view, upper body. Left: adult woman with red hair, tense smile, coat, pulling. Right: teen boy with blue hair, startled face, arms pinned. Warm cafe lighting.` ~2–5 short sentences, English only.',
    ].join(' ');
  }
  // short (default)
  return [
    'Natural base mode SHORT. Every shot MUST include `natural`: a short English natural-language phrase for NovelAI base caption only (NOT Danbooru comma tags, NOT characters[].action).',
    'Include hair color + age band + gender for each visible person (age band + gender alone when their head is cut off), plus the shared action. Example: `red hair adult woman forced hug blue hair boy`. Keep ~6–20 words, English only.',
  ].join(' ');
}
