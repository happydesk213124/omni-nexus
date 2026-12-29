import { prepareCharacterUpsert, type UpsertOptions } from '../domain/character/save-record';
import { syncGenderIntoAppearance } from '../domain/character/tags';
import { activeRoster, mergeSessionAndGlobalRoster } from '../domain/character/roster';
import { readCharacterRoster, mutateCharacterRoster } from '../storage/character-roster';
import { missingNameParts, registrationMatch, savedNameMatcher, selectPersona } from '../domain/character/save-identity';
import { describeCharacterCostumes } from '../domain/character/save-costumes';
import { appendGeneratedCostumes, applyOutfitChoices, distinctPerson, initialOutfits, namesakeOutfits, type OutfitChoice } from '../domain/character/generated-outfits';
import { characterRefUse } from '../domain/character/costume';
/**
 * Bot-owned character rosters. Storage resolves chat aliases to one disabled
 * character-lore entry; it never reads legacy plugin/global roster rows.
 * Identity normalization remains in domain/character. Scene wear lives on shots.
 */

import { autoOutfits, enrichNewCast } from './work-cast';
import { GLOBAL_SCOPE, charRefScopeForCharacter } from '../core/constants';
import { dbg } from '../core/debug';
import { compactAssetKey } from '../domain/nai-meta/match.ts';
import type { ApiResult, CharacterRecord, ShotCharacter, TaggerResult } from '../core/types';
import { cleanText, joinTags, normalizeAlias, parseAliasList, writeSessionId } from '../core/util/text';
import { characterMatchesIdentity, inferGenderFromExactTags, normalizeGender, ASSET_LOOKS_PRIORITY } from '../domain/character/identity';
import type { CharacterInput, MigratedCharacter } from '../domain/character/identity';
import {
  characterTriggers,
  matchCharactersInText,
  normalizeCharacterRecord,
  pickUnifiedWinners,
  resolveCharacter,
  scanLinkedChatsForRosterMerge,
} from '../domain/character/roster';
import {
  characterHasAppearance,
  incomingLooksForIncomplete,
  fullTags,
  normalizeTaggedLookBuckets,
  parseWearState,
  wearLocked,
} from '../domain/character/tags';
import {
  collectCostumePairs,
  ensureCostumes,
  mergeCostumeLists,
  resolveCostumeIndex,
  isCatalogPick,
  type CostumePair,
} from '../domain/character/costume';
import { sanitizeHash } from '../domain/character/char-ref-store';
import { sanitizeCastId } from '../domain/gallery/cast-ids.ts';
import { normalizeEyeColorSlot, normalizeHairColorSlot, normalizePenisSize, PENIS_SLOT_MAX } from '../domain/character/looks-fields';
import { bodyFieldsOf, normalizeBreastSize } from '../domain/character/body-fields';
import { isUnderageAge } from '../domain/character/underage';
import { settleBodyLooks } from '../domain/character/body-llm';
import { restoreAssetTagWeights } from '../domain/nai-meta/prompt-tags.ts';
import { idbDelete, idbGetAll, idbPut } from '../storage/stores';
import { getLastAssetWeightMap } from './asset-tags';
import { getCharRefPreviewUrl, getConfig, getExamplePreviewUrl } from './context';
import { personaGlobals } from './persona-global';
import { fileNewCharacter } from './folders';
import { seedCharRefsFromLooks } from './nai-assets';

export interface ReplaceOptions {
  prune?: boolean;
  rootSessionIds?: unknown[];
}

/** Mirrors the `_runJob` call site: the tagger's own arguments, in order. */
export interface MergeRosterArgs {
  castTrace?: (stage: string, message: string, warn?: boolean) => void;
  outfitChoices?: OutfitChoice[];
  noteSessionId?: string;
  sessionId: string;
  /** Mutated in place: `new_characters` is rewritten with the shot-derived additions. */
  tagged: TaggerResult;
  /** Every character of every shot, flattened. */
  shotChars: ShotCharacter[];
  /** Threaded through to `rosterForSession`, which ignores it. */
  unifiedSessionId?: string;
  characterId?: string;
  sourceSessionIds?: unknown[];
  /** When true (char_looks prepass), bump written rows to ASSET_LOOKS_PRIORITY. */
  assetLooks?: boolean;
  /** Compact trigger/name → NAI identity tag; wins over LLM `original` when set. */
  originalHints?: Record<string, string>;
  /** An image job: roster writes wait for the bake's character write (character-roster). */
  bufferWrites?: boolean;
}

interface SessionEditCount {
  sessions: number;
}

const asRoster = (rows: readonly CharacterInput[]): CharacterRecord[] => rows as CharacterRecord[];

// ── reads ──────────────────────────────────────────────────────────────────

export async function listCharacters(scope: string): Promise<CharacterRecord[]> {
  return characterRosterView(await readCharacterRoster(scope), scope);
}

function characterRosterView(stored: CharacterRecord[], scope: string): CharacterRecord[] {
  const rows = stored.map<CharacterRecord>(row=>({...row,scope}))
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }));
  const out: CharacterRecord[] = [];
  for (const row of rows) {
    let aliases: unknown = row.aliases;
    if (typeof aliases === 'string') {
      try {
        aliases = JSON.parse(aliases);
      } catch {
        aliases = parseAliasList(aliases);
      }
    }
    const appearance = cleanText(row.appearance || '', 4000);
    const attire = row.attire || '';
    const bottoms = row.bottoms || '';
    const accessories = row.accessories || '';
    let gender = normalizeGender(row.gender ?? row.sex);
    // Reads stay pure: infer legacy gender for this view, then persist it only
    // when the row is next explicitly written.
    if (!gender) {
      const inferred = inferGenderFromExactTags(appearance, attire, accessories);
      if (inferred) gender = inferred;
    }
    const ensured = { ...ensureCostumes(row), costumes: describeCharacterCostumes(row, true) };
    const rec: CharacterRecord = {
      id: row.id,
      name: row.name,
      aliases: Array.isArray(aliases) ? (aliases as string[]) : parseAliasList(aliases),
      surname: row.surname || '',
      given_name: row.given_name || '',
      surname_variants: parseAliasList(row.surname_variants),
      given_name_variants: parseAliasList(row.given_name_variants),
      priority: Number(row.priority || 0),
      attire_locked: wearLocked(row.attire_locked),
      bottoms_locked: wearLocked(row.bottoms_locked),
      accessories_locked: wearLocked(row.accessories_locked),
      schema_version: Number(row.schema_version || 1),
      original: row.original || '',
      appearance,
      attire,
      bottoms,
      accessories,
      ...(row.underwear_top ? { underwear_top: row.underwear_top } : {}),
      ...(row.underwear_bottom ? { underwear_bottom: row.underwear_bottom } : {}),
      costumes: ensured.costumes,
      active_costume: ensured.active_costume,
      gender,
      wear_state: parseWearState(row.wear_state) || undefined,
      updated_at: row.updated_at,
      scope: row.scope,
    };
    const hairColor = normalizeHairColorSlot(row.hair_color || '', 120);
    const hairStyle = cleanText(row.hair_style || '', 400);
    const eyeColor = normalizeEyeColorSlot(row.eye_color || '', 120);
    const height = cleanText(row.height || '', 80);
    const penisSize = cleanText(row.penis_size || '', PENIS_SLOT_MAX);
    if (hairColor) rec.hair_color = hairColor;
    if (hairStyle) rec.hair_style = hairStyle;
    if (eyeColor) rec.eye_color = eyeColor;
    if (height) rec.height = height;
    if (row.age != null && row.age !== '') rec.age = row.age;
    if (penisSize) rec.penis_size = penisSize;
    // 부위별 칸 (body-fields.ts): only the ones filled in.
    Object.assign(rec, bodyFieldsOf(row));
    const castId = sanitizeCastId(row.cast_id);
    if (castId) rec.cast_id = castId;
    if (row.disabled === true) rec.disabled = true;
    if (row.pov_reference === true) rec.pov_reference = true;
    // This character's own reference rows (how, and a Strength and Fidelity of their own): only when set.
    const refUse = characterRefUse(row.ref_use);
    if (refUse) rec.ref_use = refUse;
    if (Number(row.ref_strength) > 0) rec.ref_strength = Number(row.ref_strength);
    if (Number(row.ref_fidelity) > 0) rec.ref_fidelity = Number(row.ref_fidelity);
    rec.tags = fullTags(rec);
    const cid = cleanText(rec.id, 200);
    if (cid) {
      const refScope = charRefScopeForCharacter(rec.scope, scope, scope);
      const hash = sanitizeHash(row.ref_hash);
      if (hash) rec.ref_hash = hash;
      rec.ref_configured = Boolean(hash);
      rec.ref_preview_url = hash ? getCharRefPreviewUrl(refScope, cid) : '';
      const ex = sanitizeHash(row.example_hash);
      if (ex) {
        rec.example_hash = ex;
        rec.example_configured = true;
        rec.example_preview_url = getExamplePreviewUrl(refScope, cid);
      }
    }
    out.push(rec);
  }
  return out;
}

// ── per-character global toggles ───────────────────────────────────────────

export async function getDisabledGlobals(characterId: string): Promise<string[]> {
  void characterId;return [];
}

export async function setDisabledGlobals(characterId: string, disabledKeys: unknown[]): Promise<ApiResult> {
  void disabledKeys;return {ok:true,character_id:characterId,disabled_globals:[]};
}

/** A toggle may have been stored under the id or the name, in either case. */
function globalCharKeys(char: { id?: unknown; name?: unknown }): string[] {
  const keys: string[] = [];
  for (const raw of [char.id, char.name]) {
    const text = cleanText(raw, 200);
    if (!text) continue;
    keys.push(text);
    const low = text.toLowerCase();
    if (low !== text) keys.push(low);
  }
  return [...new Set(keys)];
}

function globalToggleKeyDisabled(char: { id?: unknown; name?: unknown }, disabled: Set<string> | undefined): boolean {
  if (!disabled?.size) return false;
  for (const key of globalCharKeys(char)) {
    if (disabled.has(key)) return true;
  }
  return false;
}

export async function getDisabledGlobalsSet(characterId: string): Promise<Set<string>> {
  const list = await getDisabledGlobals(characterId);
  return new Set(list);
}

export async function globalEnabledMap(characterId: string): Promise<Record<string, boolean>> {
  const disabled = await getDisabledGlobalsSet(characterId);
  const out: Record<string, boolean> = {};
  for (const char of await listCharacters(GLOBAL_SCOPE)) {
    const enabled = !globalToggleKeyDisabled(char, disabled);
    for (const key of globalCharKeys(char)) out[key] = enabled;
    // Unconditional, so a nameless row writes an empty-string key. The UI looks
    // rows up by name and never asks for "", so the stray entry is inert.
    out[cleanText(char.name, 200)] = enabled;
  }
  return out;
}

// ── session roster ─────────────────────────────────────────────────────────

/**
 * Writes target the character unified id when the caller has one.
 */
export function rosterStoreSessionId(sessionId: string, unifiedSessionId = ''): string {
  return writeSessionId({ sessionId, unifiedSessionId });
}

export async function listMergedSessionCharacters(sourceSessionIds: unknown[] = []): Promise<CharacterRecord[]> {
  const collected: CharacterRecord[] = [];
  const seen = new Set<string>();
  for (const raw of sourceSessionIds || []) {
    const sid = cleanText(raw, 200);
    if (!sid || sid === GLOBAL_SCOPE || seen.has(sid)) continue;
    seen.add(sid);
    collected.push(...(await listCharacters(sid)));
  }
  return collected;
}

export async function listUnifiedViewCharacters(sourceSessionIds: unknown[] = []): Promise<CharacterRecord[]> {
  const collected = await listMergedSessionCharacters(sourceSessionIds);
  if (getConfig()?.card?.unified_winners_only) {
    return asRoster(pickUnifiedWinners(collected, characterHasAppearance));
  }
  return collected;
}

/**
 * The roster a chat sees: its own rows plus every global the character has not
 * switched off. With `unified_chat_priority` the session half is the linked
 * chats concatenated. `unified_winners_only` then keeps one row per name.
 */
export async function rosterForSession(
  sessionId: string,
  _unifiedSessionId = '',
  characterId = '',
  _sourceSessionIds: unknown[] = [],
  offLocal?: CharacterRecord[],
): Promise<CharacterRecord[]> {
  const globals = await listCharacters(GLOBAL_SCOPE);
  // Two identical names make identity resolution ambiguous even if the unused
  // persona is filtered later. Exclude it before any name lookups.
  const active = activeRoster(globals);
  if (sessionId === GLOBAL_SCOPE) return active;
  const local = await listCharacters(characterId || _unifiedSessionId || sessionId);
  offLocal?.push(...local.filter(row => row.disabled));
  return mergeSessionAndGlobalRoster(activeRoster(local), await personaGlobals(active), {
    hasAppearance: characterHasAppearance, samePerson: savedNameMatcher(),
  }) as CharacterRecord[];
}

/** Same arguments `buildTaggerMessages` threads into `rosterForSession`. */
export interface TaggerRosterArgs {
  sessionId?: string;
  unifiedSessionId?: string;
  characterId?: string;
  sourceSessionIds?: unknown[];
}

/**
 * Roster the main tagger injects (merged session/unified + enabled globals,
 * without changing saved triggers). The message-chip picker must call this —
 * not the raw GET session+global lists.
 */
export async function loadTaggerRoster(args: TaggerRosterArgs = {}): Promise<CharacterRecord[]> {
  const sessionId = cleanText(args.sessionId || '', 200);
  const unifiedSessionId = cleanText(args.unifiedSessionId || '', 200);
  const characterId = cleanText(args.characterId || '', 200);
  const sourceSessionIds = args.sourceSessionIds ?? [];
  // Built once. It was built again through absorbAliasesOntoLatinPeers, which only reads this same roster (it
  // writes nothing), and each build reads the open bot whole when no job holds it: the note's names, twice over.
  const roster = await rosterForSession(sessionId, unifiedSessionId, characterId, sourceSessionIds);
  // 비활성화 characters are never offered to the tagger.
  return roster.length ? activeRoster(roster) : roster;
}

/** Characters the tagger would list as "Characters in this message". */
export async function matchTriggeredCharacters(
  args: TaggerRosterArgs & { message?: unknown },
): Promise<CharacterRecord[]> {
  const roster = await loadTaggerRoster(args);
  return matchCharactersInText(cleanText(args.message, 20000), roster) as CharacterRecord[];
}

export async function matchTriggeredCharactersPayload(
  body: Record<string, unknown> | null | undefined,
): Promise<Record<string, unknown>> {
  const rec = body && typeof body === 'object' ? body : {};
  const characters = await matchTriggeredCharacters({
    message: rec.message ?? rec.text ?? rec.assistant_text ?? '',
    sessionId: String(rec.session_id || rec.sessionId || ''),
    unifiedSessionId: String(rec.unified_session_id || rec.unifiedSessionId || ''),
    characterId: String(rec.character_id || rec.characterId || ''),
    sourceSessionIds: (rec.source_session_ids || rec.sourceSessionIds || []) as unknown[],
  });
  return { ok: true, characters };
}

// ── writes ─────────────────────────────────────────────────────────────────

function editableFields(raw: unknown): unknown {
  if (getConfig().card.underwear_enabled || !raw || typeof raw !== 'object') return raw;
  const { underwear_top, underwear_bottom, ...rest } = raw as CharacterRecord;
  return rest;
}

function commitRow(rows: CharacterRecord[], next: NonNullable<ReturnType<typeof prepareCharacterUpsert>>, raw: unknown, restoring = false): CharacterRecord[] {
  const others = rows.filter(row => !next.replacedIds.has(row.id));
  const previous = rows.find(row => row.id === next.saved.id);
  return selectPersona(others, next.saved, previous, (raw as CharacterInput).disabled === false, restoring, next.saved.scope === GLOBAL_SCOPE);
}

/**
 * Several people saved in one write of the roster (a character file read in). One at a time reads the roster and
 * writes it for each: a bot's roster is in its lorebook, so that was the whole bot written once a person.
 * In the order given: who was saved, or null for a row that is no character.
 */
export async function upsertCharacters(scope: string, raws: readonly unknown[], opts: UpsertOptions & {createOnly?:boolean} = {}): Promise<Array<CharacterRecord | null>> {
  const scopeKey = cleanText(scope, 200) || GLOBAL_SCOPE;
  let saved: Array<CharacterRecord | null> = raws.map(() => null);
  if (!raws.some(raw => normalizeCharacterRecord(raw))) return saved;
  await mutateCharacterRoster(scopeKey, rows => {
    let now = rows;
    saved = raws.map(raw => {
      const next = normalizeCharacterRecord(raw) ? prepareCharacterUpsert(scopeKey, editableFields(raw), characterRosterView(now, scopeKey), Date.now() / 1000, opts) : null;
      if (!next) return null;
      if(opts.createOnly && now.some(other=>next.replacedIds.has(other.id)||other.id===next.saved.id||
        (other.original && normalizeAlias(other.original)===normalizeAlias(next.saved.original))))return null;
      now = commitRow(now, next, raw);
      return now[now.length - 1]!;
    });
    return now;
  });
  return saved;
}

export async function upsertCharacter(scope: string, raw: unknown, opts: UpsertOptions & { buffer?: boolean; registerNew?: boolean } = {}): Promise<CharacterRecord | null> {
  if (!normalizeCharacterRecord(raw)) return null;
  const scopeKey = cleanText(scope, 200) || GLOBAL_SCOPE;
  let saved: CharacterRecord | null = null;
  await mutateCharacterRoster(scopeKey, rows => {
    // Two image blocks can finish the same missing-looks request together.
    // Only the first one still owns a new identity when the write lock opens.
    if (opts.registerNew) {
      const found = registrationMatch(raw as CharacterInput, rows);
      if (found !== undefined) {
        saved = found ? { ...found, scope: scopeKey } : null;
        return rows;
      }
    }
    const next = prepareCharacterUpsert(scopeKey, editableFields(raw), characterRosterView(rows, scopeKey), Date.now() / 1000, opts);
    if (!next) return rows;
    const updated = commitRow(rows, next, raw);
    saved = updated[updated.length - 1]!;
    return updated;
  }, { buffer: opts.buffer });
  return saved;
}

/**
 * Drop attire/accessories on appearance-empty session rows that match a global character.
 * Those rows are wardrobe overlays and otherwise keep shadowing a manual global clear
 * (e.g. removing "airpods in one ear" from global while a chat overlay still has it).
 */
export async function deleteCharacter(scope: string, id: string): Promise<boolean> {
  const scopeKey = cleanText(scope, 200) || GLOBAL_SCOPE;
  const idKey = cleanText(id, 80);
  if (!idKey) return false;
  await idbDelete('characters', { scope: scopeKey, id: idKey });
  return true;
}

const characterMatchesDeleteRef = (char: CharacterInput, ref: CharacterInput): boolean =>
  !!characterMatchesIdentity(char, ref);

/** Anything object-shaped carrying an id or a name is a usable reference. */
function refList(value: unknown[]): CharacterInput[] {
  return (Array.isArray(value) ? value : []).filter((r): r is CharacterInput => {
    if (!r || typeof r !== 'object') return false;
    const rec = r as CharacterInput;
    return Boolean(rec.id || rec.name);
  });
}

async function originScopeForUnifiedRow(
  raw: CharacterInput,
  sessionIds: unknown[],
): Promise<string> {
  const roots = [...new Set(
    (sessionIds || []).map((s) => cleanText(s, 200)).filter((sid) => sid && sid !== GLOBAL_SCOPE),
  )];
  const hinted = cleanText((raw as { scope?: unknown }).scope, 200);
  if (hinted && roots.includes(hinted)) return hinted;
  const id = cleanText(raw.id, 80);
  if (id) {
    const idHits: string[] = [];
    for (const sid of roots) {
      const hit = (await listCharacters(sid)).find((c) => cleanText(c.id, 80) === id);
      if (hit) idHits.push(sid);
    }
    if (idHits.length === 1) return idHits[0]!;
  }
  const nameHits: string[] = [];
  for (const sid of roots) {
    const list = await listCharacters(sid);
    if (resolveCharacter(raw.name, list) || (id && list.some((c) => cleanText(c.id, 80) === id))) {
      nameHits.push(sid);
    }
  }
  if (nameHits.length === 1) return nameHits[0]!;
  return '';
}

/**
 * Delete matching roster rows from root chat sessions (unified view delete → roots).
 * Never creates rows.
 */
export async function deleteMatchingInSessions(
  sessionIds: unknown[],
  deletedRefs: unknown[],
  skipSessionId = '',
): Promise<SessionEditCount & { deleted: number }> {
  const refs = refList(deletedRefs);
  if (!refs.length) return { deleted: 0, sessions: 0 };
  const skip = cleanText(skipSessionId, 200);
  let deleted = 0;
  let sessions = 0;
  const touched = new Set<string>();
  for (const ref of refs) {
    const sid = await originScopeForUnifiedRow(ref, sessionIds);
    if (!sid || sid === skip) continue;
    const list = await listCharacters(sid);
    for (const char of list) {
      if (!characterMatchesDeleteRef(char, ref) && cleanText(char.id, 80) !== cleanText(ref.id, 80)) continue;
      await deleteCharacter(sid, char.id);
      deleted += 1;
      touched.add(sid);
    }
  }
  sessions = touched.size;
  return { deleted, sessions };
}

export async function patchExistingInSessions(
  sessionIds: unknown[],
  characters: unknown[],
  skipSessionId = '',
): Promise<SessionEditCount & { updated: number }> {
  const rows = refList(characters);
  if (!rows.length) return { updated: 0, sessions: 0 };
  const skip = cleanText(skipSessionId, 200);
  let updated = 0;
  const touched = new Set<string>();
  for (const raw of rows) {
    const sid = await originScopeForUnifiedRow(raw, sessionIds);
    if (!sid || sid === skip) continue;
    const list = await listCharacters(sid);
    const existing = (cleanText(raw.id, 80) ? list.find((c) => cleanText(c.id, 80) === cleanText(raw.id, 80)) : null)
      || resolveCharacter(raw.name, list)
      || (Array.isArray(raw.aliases) ? raw.aliases.map((a) => resolveCharacter(a, list)).find(Boolean) : null);
    if (!existing) continue;
    const rec = await upsertCharacter(sid, {
      ...raw,
      id: existing.id,
      name: existing.name || raw.name,
    });
    if (rec) {
      updated += 1;
      touched.add(sid);
    }
  }
  return { updated, sessions: touched.size };
}

export async function replaceCharacters(
  scope: string,
  characters: unknown[],
  opts: ReplaceOptions = {},
): Promise<CharacterRecord[]> {
  const scopeKey = cleanText(scope, 200) || GLOBAL_SCOPE;
  const prune = opts.prune === true;
  const inputRows = (characters || []).filter((row): row is CharacterInput => Boolean(row && typeof row === 'object' && !Array.isArray(row)));
  const savedIds = new Set<string>();
  await mutateCharacterRoster(scopeKey, rows => {
    const retained = prune ? new Set(inputRows.map(row => cleanText(row.id, 80))) : null;
    let next = retained ? rows.filter(row => retained.has(row.id)) : rows;
    for (const raw of inputRows) {
      const result = prepareCharacterUpsert(scopeKey, raw, characterRosterView(next, scopeKey), Date.now() / 1000);
      if (!result) continue;
      next = commitRow(next, { ...result, saved: { ...result.saved, wear_state: undefined } }, raw, true);
      savedIds.add(result.saved.id);
    }
    if (prune) next = next.filter(row => savedIds.has(row.id));
    return next;
  });
  return (await listCharacters(scopeKey)).filter(row => savedIds.has(row.id));
}

// ── payloads ───────────────────────────────────────────────────────────────

export async function getCharactersPayload(sessionId: string, characterId = ''): Promise<Record<string, unknown>> {
  const sid = cleanText(sessionId, 200);
  const cid = cleanText(characterId, 200);
  const [session, globalChars] = await Promise.all([
    sid ? listCharacters(sid) : Promise.resolve([]),
    listCharacters(GLOBAL_SCOPE),
  ]);
  const disabled = new Set<string>();
  const appearance = Object.fromEntries(session.map((c) => [c.name, fullTags(c)]));
  return {
    ok: true,
    session_id: sid,
    character_id: cid,
    characters: session,
    global: globalChars,
    appearance,
    disabled_globals: [...disabled].sort(),
    global_enabled: {},
  };
}

export async function unifyCharacterSessions(
  targetSessionId: string,
  sourceSessionIds: unknown[],
  includeTarget = true,
): Promise<ApiResult> {
  const target = cleanText(targetSessionId, 200);
  if (!target) return { ok: false, error: { code: 'bad_request', message: 'target_session_id required' } };
  void sourceSessionIds;void includeTarget;
  return {...await getCharactersPayload(target),merged:0,sources:[]};
}

export async function getAppearance(sessionId: string): Promise<Record<string, string>> {
  return Object.fromEntries((await listCharacters(sessionId)).map((c) => [c.name, fullTags(c)]));
}

export async function setAppearance(sessionId: string, mapping: unknown): Promise<ApiResult> {
  const chars = Object.entries((mapping || {}) as Record<string, unknown>).map(([name, tags]) => ({ name, tags }));
  await replaceCharacters(sessionId, chars);
  return { ok: true, appearance: await getAppearance(sessionId) };
}

// ── tagger merge ───────────────────────────────────────────────────────────

/**
 * Copy aliases from latin-given peers onto appearance-filled hosts (asset refs).
 * Does not delete or fold donor rows. Persist before LLM trigger inject.
 */
export async function absorbAliasesOntoLatinPeers(args: {
  sessionId?: string;
  unifiedSessionId?: string;
  characterId?: string;
  sourceSessionIds?: unknown[];
}): Promise<CharacterRecord[]> {
  const sessionId = cleanText(args.sessionId || '', 200);
  const unifiedSessionId = cleanText(args.unifiedSessionId || '', 200);
  const characterId = cleanText(args.characterId || '', 200);
  const sourceSessionIds = args.sourceSessionIds ?? [];
  // Keep this bridge entry readable without silently expanding saved triggers.
  return rosterForSession(sessionId, unifiedSessionId, characterId, sourceSessionIds);
}

// Pass just the missing fields. The live default is filled under the storage lock.
function fillSizeSlots(saved: CharacterRecord, incoming: Pick<CharacterRecord, 'age' | 'penis_size' | 'breast_size'>): Partial<CharacterRecord> {
  if (isUnderageAge(saved.age) || isUnderageAge(incoming.age)) return {};
  const sizes: Pick<Partial<CharacterRecord>, 'breast_size' | 'penis_size'> = {};
  const chest = normalizeBreastSize(incoming.breast_size);
  const size = normalizePenisSize(incoming.penis_size);
  const base = saved.costumes?.[0];
  if (chest && !saved.breast_size && !base?.breast_size) sizes.breast_size = chest;
  if (size && !saved.penis_size && !base?.penis_size) sizes.penis_size = size;
  return sizes;
}

/**
 * Folds the tagger's `new_characters` and every shot's cast back into the roster,
 * then returns the roster the generator should use.
 *
 * Re-read after writes so later shots and costumes see the same saved identities.
 */
export async function mergeRosterFromTagged(args: MergeRosterArgs): Promise<CharacterRecord[]> {
  const { sessionId, tagged, shotChars } = args;
  const unifiedSessionId = args.unifiedSessionId ?? '';
  const sourceSessionIds = args.sourceSessionIds ?? [];
  const characterId = cleanText(args.characterId || '', 200);
  const assetLooks = !!args.assetLooks;
  const assetPriorityFloor = assetLooks ? ASSET_LOOKS_PRIORITY : 0;
  // An image job's roster writes wait for its bake's character write (character-roster).
  const writeOpts = { buffer: !!args.bufferWrites, preserveWardrobe: true };
  const originalHints = args.originalHints && typeof args.originalHints === 'object' ? args.originalHints : {};
  const originalFromHint = (raw: unknown): string => {
    if (!raw || typeof raw !== 'object') return '';
    const rec = raw as CharacterInput;
    const keys = [rec.name, ...(rec.aliases || []), ...characterTriggers(rec)];
    let best = '';
    for (const k of keys) {
      const ck = compactAssetKey(k, 200);
      const hit = ck ? originalHints[ck] : '';
      if (hit && hit.length > best.length) best = hit;
    }
    return best;
  };
  // Autotag / new chars always land on the live chat — never the unified cache.
  const writeSessionId = cleanText(sessionId || '', 200);
  const readRoster = (): Promise<CharacterRecord[]> =>
    rosterForSession(sessionId, unifiedSessionId, characterId, sourceSessionIds);

  // Disabled globals are private alternatives, not a ban on that name in this chat.
  const off: CharacterRecord[] = [];
  let roster = await rosterForSession(sessionId, unifiedSessionId, characterId, sourceSessionIds, off);
  const trace = args.castTrace;
  trace?.('roster',`조회 ${roster.length}명 · 비활성 ${off.length}명`);
  const isOff = (name: unknown): boolean => off.length > 0 &&
    off.some(row => resolveCharacter(cleanText(name, 200), [row])) &&
    !resolveCharacter(name, activeRoster(roster));
  // Same gate as roster reads: priority off must not see sibling chats as "already exists".
  const pool = scanLinkedChatsForRosterMerge(getConfig()?.card?.unified_chat_priority, sourceSessionIds)
    ? await listMergedSessionCharacters([writeSessionId, ...sourceSessionIds])
    : [];
  // Several legacy chat scopes can now read the same bot-owned roster.
  // Avoid counting one saved id several times as competing candidates.
  const poolForMatch = () => {
    if (!pool.length) return roster;
    const ids = new Set(roster.filter(row => row.scope !== GLOBAL_SCOPE).map(row => row.id));
    const candidates = [...roster];
    for (const row of pool) {
      if (row.disabled || ids.has(row.id)) continue;
      ids.add(row.id);
      candidates.push(row);
    }
    return candidates;
  };
  const uw = getConfig().card.underwear_enabled;
  const linkOutfits = assetLooks ? undefined : autoOutfits(args.noteSessionId||sessionId,characterId,!!uw);
  const newList = (tagged.new_characters || []).map(row => {
    if (uw || !row) return row;
    const clean = editableFields(row) as typeof row;
    if (Array.isArray(row.costumes)) clean.costumes = row.costumes.map(c => editableFields(c) as typeof c);
    return clean;
  });
  const savedCostumeOwners = new Set<string>();
  const namesakes = new Map<string, MigratedCharacter>();
  const choices = args.outfitChoices ?? [];
  const owners = new Map<string, CharacterRecord | null>();
  const covered = new Set(newList.map((raw) => normalizeAlias(raw?.name)));
  for (const row of activeRoster(poolForMatch())) {
    const key = normalizeAlias(row.name);
    if (key && characterHasAppearance(row)) covered.add(key);
  }
  // Per-shot props never seed or extend the saved equipment list.
  const shotLookFallbacks = new Map<string, { appearance: string; attire: string; bottoms: string }>();
  for (const char of shotChars || []) {
    const name = cleanText(char.name, 200);
    if (!name || isOff(name)) continue;
    const key = normalizeAlias(name);
    const shotApp = joinTags(char.label, char.age, char.appearance, char.body);
    const shotAttire = cleanText(char.attire || '');
    const shotBottoms = cleanText((char as { bottoms?: unknown }).bottoms || '');
    if (covered.has(key)) {
      if (shotApp || shotAttire || shotBottoms) {
        const previous = shotLookFallbacks.get(key);
        shotLookFallbacks.set(key, {
          appearance: joinTags(previous?.appearance, shotApp),
          attire: joinTags(previous?.attire, shotAttire),
          bottoms: joinTags(previous?.bottoms, shotBottoms),
        });
      }
      continue;
    }
    const existing = resolveCharacter(name, activeRoster(poolForMatch()));
    if (existing && characterHasAppearance(existing)) continue;
    if (!shotApp && !shotAttire && !shotBottoms) continue;
    newList.push({
      name,
      aliases: parseAliasList(char.aliases) || [name],
      original: cleanText(char.original || char.original_tag || '', 400),
      appearance: shotApp,
      attire: shotAttire,
      bottoms: shotBottoms,
      surname: cleanText(char.surname, 200),
      given_name: cleanText(char.given_name, 200),
      surname_variants: parseAliasList(char.surname_variants),
      given_name_variants: parseAliasList(char.given_name_variants),
    });
    covered.add(key);
  }
  if (!assetLooks) {
    const pending = newList.filter(row => row && row.name
      && !originalFromHint(row) && registrationMatch(row, poolForMatch()) === undefined && !isOff(row.name));
    await enrichNewCast(pending as Record<string, unknown>[], args.noteSessionId||sessionId, characterId, !!uw)
      .catch(()=>dbg('works.auto.skip',{message:'Original data unavailable'},'warn'));
  }
  if (typeof tagged === 'object') tagged.new_characters = newList;

  for (const raw of newList) {
    const rec = normalizeCharacterRecord(raw);
    if (!rec || isOff(rec.name)) { trace?.('skip',rec?'비활성 인물':'인물 형식 오류',true); continue; }
    const hinted = originalFromHint(raw) || originalFromHint(rec);
    if (hinted) rec.original = hinted;
    const weightMap = getLastAssetWeightMap();
    if (weightMap.size) {
      rec.appearance = restoreAssetTagWeights(rec.appearance, weightMap);
      rec.attire = restoreAssetTagWeights(rec.attire, weightMap);
      rec.bottoms = restoreAssetTagWeights(rec.bottoms || '', weightMap);
      rec.accessories = restoreAssetTagWeights(rec.accessories, weightMap);
    }
    const buckets = normalizeTaggedLookBuckets(rec, shotLookFallbacks.get(normalizeAlias(rec.name)));
    rec.appearance = buckets.appearance;
    rec.attire = buckets.attire;
    rec.bottoms = buckets.bottoms;
    rec.accessories = buckets.accessories;
    // 부위별 칸: what a model still wrote into 외형 (a chest, a tail) or into 상의 (gloves) goes to its slot (body-llm.ts).
    Object.assign(rec, settleBodyLooks(rec as unknown as Record<string, unknown>));
    const key = normalizeAlias(rec.name);
    const candidates = poolForMatch();
    const existing = registrationMatch(rec, candidates);
    // An alias alone can trigger a shot, never a write to its owner.
    if (existing === null || (!existing && !rec.given_name && !rec.surname && resolveCharacter(rec.name, activeRoster(candidates)))) {
      owners.set(key, null);
      trace?.('skip','동명이인 또는 별칭만 일치',true);
      continue;
    }
    if (existing) {
      owners.set(key, existing);
      trace?.('match','기존 인물 일치');
      for (const shot of shotChars || []) {
        if (normalizeAlias(shot.name) === key) shot.name = existing.name;
      }
    }
    if (existing && characterHasAppearance(existing) && distinctPerson(existing, rec)) {
      namesakes.set(key, rec);
      continue;
    }
    const sizes = existing ? fillSizeSlots(existing, raw) : {};
    if (existing && characterHasAppearance(existing)) {
      // Do not turn a second guess about the same person's looks into a new default outfit.
      const names = { ...missingNameParts(rec, existing), ...sizes };
      if (Object.keys(names).length) {
        await upsertCharacter(existing.scope === GLOBAL_SCOPE ? GLOBAL_SCOPE : (existing.scope || writeSessionId), { id: existing.id, name: existing.name, ...names }, writeOpts);
        roster = await readRoster();
      }
      continue;
    }
    if (!existing && raw.costumes?.length) {
      const outfits = collectCostumePairs({new_characters:[raw]})[0]?.costumes ?? [];
      raw.costumes = rec.costumes = initialOutfits(linkOutfits ? await linkOutfits(rec.original, [], outfits) : outfits);
    }
    const newApp = cleanText(rec.appearance || '');
    const newAttire = cleanText(rec.attire || '');
    const newBottoms = cleanText(rec.bottoms || '');
    const newAccessories = cleanText(rec.accessories || '');
    if (existing) {
      const fill = incomingLooksForIncomplete(existing, {
        appearance: newApp,
        attire: newAttire,
        bottoms: newBottoms,
        accessories: newAccessories,
      });
      const writeScope = existing.scope === GLOBAL_SCOPE ? GLOBAL_SCOPE : (existing.scope || writeSessionId);
      await upsertCharacter(writeScope, {
        id: existing.id,
        name: existing.name,
        ...(fill?.appearance ? { appearance: fill.appearance } : {}),
        ...(!existing.attire && fill?.attire ? { attire: fill.attire } : {}),
        ...(!existing.bottoms && fill?.bottoms ? { bottoms: fill.bottoms } : {}),
        ...(!existing.accessories && fill?.accessories ? { accessories: fill.accessories } : {}),
        ...(!existing.original && hinted ? { original: hinted } : {}),
        ...(!existing.hair_color && cleanText(rec.hair_color || '') ? { hair_color: rec.hair_color } : {}),
        ...(!existing.hair_style && cleanText(rec.hair_style || '') ? { hair_style: rec.hair_style } : {}),
        ...(!existing.eye_color && cleanText(rec.eye_color || '') ? { eye_color: rec.eye_color } : {}),
        ...(!existing.height && cleanText(rec.height || '') ? { height: rec.height } : {}),
        ...(!existing.age && rec.age != null && rec.age !== '' ? { age: rec.age } : {}),
        ...sizes,
        ...Object.fromEntries(Object.entries(bodyFieldsOf(rec)).filter(([key, value]) => key !== 'breast_size' && value && !existing[key as keyof CharacterRecord])),
        ...(!existing.gender && rec.gender ? { gender: rec.gender } : {}),
        ...missingNameParts(rec, existing),
      }, writeOpts);
      roster = await readRoster();
      continue;
    }
    const costumes = mergeCostumeLists(
      // Seed the editor's default from the new identity before normalizing
      // costumes. An empty seed makes missing look slots explicitly empty,
      // so the editor later clears the correctly saved top-level fields.
      ensureCostumes({ ...rec, appearance: syncGenderIntoAppearance(newApp, rec.gender), costumes: [], active_costume: 0 }).costumes,
      Array.isArray(raw.costumes) && raw.costumes.length
        ? raw.costumes
        : [{ name: 'default', attire: newAttire, bottoms: newBottoms, accessories: newAccessories }],
      { protectDefault: false },
    );
    const appearance = newApp || '';
    const attire = newAttire || costumes[0]?.attire || '';
    const bottoms = newBottoms || costumes[0]?.bottoms || '';
    const accessories = newAccessories || costumes[0]?.accessories || '';
    const { appearance: _dropApp, attire: _dropAtt, bottoms: _dropBot, accessories: _dropAcc, ...rest } = rec;
    void _dropApp;
    void _dropAtt;
    void _dropBot;
    void _dropAcc;
    const created = await upsertCharacter(writeSessionId, {
      ...rest,
      id: undefined,
      costumes,
      active_costume: 0,
      attire_locked: wearLocked(rec.attire_locked),
      bottoms_locked: wearLocked(rec.bottoms_locked),
      accessories_locked: wearLocked(rec.accessories_locked),
      priority: Math.max(assetPriorityFloor, Number(rec.priority || 0)),
      ...(appearance ? { appearance } : {}),
      ...(attire ? { attire } : {}),
      ...(bottoms ? { bottoms } : {}),
      ...(accessories ? { accessories } : {}),
    }, { ...writeOpts, registerNew: true });
    owners.set(key, created);
    trace?.('person',created ? '새 인물 반영' : '인물 추가 결과 없음',!created);
    savedCostumeOwners.add(rec.name);
    roster = await readRoster();
    // 폴더: a new person the LLM filed (`folder`, a name from the list it was shown) goes into that folder.
    const wish = cleanText((raw as { folder?: unknown } | null)?.folder, 80), made = wish ? created : null;
    if (made?.id) await fileNewCharacter(writeSessionId, writeSessionId === GLOBAL_SCOPE ? '' : characterId, made.id, wish).catch(() => undefined);
  }

  const saveCostumes = async (pairs: CostumePair[], fromShot = false): Promise<void> => {
    for (const pair of pairs) {
      const key = normalizeAlias(pair.name);
      const owner = owners.get(key);
      if (owner === null || isOff(pair.name)) { trace?.('skip','의상 대상 불명확 또는 비활성',true); continue; }
      const existing = owner
        ? poolForMatch().find(c => !c.disabled && c.id === owner.id && c.scope === owner.scope)
        : resolveCharacter(pair.name, activeRoster(roster));
      if (!existing) { trace?.('skip','의상 주인을 목록에서 찾지 못함',true); continue; }
      const list = ensureCostumes(existing).costumes;
      const donor = fromShot ? undefined : namesakes.get(key);
      const pending = pair.costumes.filter(c => donor ||
        ((!fromShot && !isCatalogPick(c)) || resolveCostumeIndex(list, c.name) < 0));
      if (!uw) for (const c of pending) c.underwear_top = c.underwear_bottom = '';
      if (!pending.length && !donor) { trace?.('skip','이미 보유한 의상'); continue; }
      const incoming = donor ? namesakeOutfits(donor, pending)
        : linkOutfits ? await linkOutfits(existing.original,list,pending) : pending;
      if (!incoming.length) { trace?.('skip','분류 후 추가할 의상 없음',true); continue; }
      const writeScope = existing.scope === GLOBAL_SCOPE ? GLOBAL_SCOPE : (existing.scope || writeSessionId);
      // Original-tag lookup can outlive another shot or a manual edit. Append to
      // the live wardrobe under the roster lock, never replace it with our snapshot.
      await mutateCharacterRoster(writeScope, rows => {
        const live = rows.find(row => row.id === existing.id && !row.disabled);
        if (!live) { trace?.('skip','저장 직전 대상 인물 없음',true); return rows; }
        const costumes = appendGeneratedCostumes(live, incoming, choices, donor?.name);
        if (!costumes) { trace?.('skip','중복 또는 유효한 신규 의상 없음'); return rows; }
        trace?.('outfit',`옷장 ${list.length}벌 → ${costumes.length}벌`);
        const saved = { ...live, costumes, updated_at: Date.now() / 1000 };
        return rows.map(row => row === live ? saved : row);
      }, writeOpts);
      roster = await readRoster();
    }
  };
  const newCostumes = (tagged as { new_costumes?: unknown }).new_costumes;
  const registrations = collectCostumePairs({
    new_costumes: newCostumes,
    // These designs were already snapshotted above. Re-merging by costume name
    // here would overwrite an existing named costume after preserving it.
    new_characters: tagged.new_characters?.filter(row => !savedCostumeOwners.has(cleanText(row.name))),
  });
  for (const [key, donor] of namesakes) {
    if (!registrations.some(pair => normalizeAlias(pair.name) === key)) registrations.push({name:donor.name,costumes:[]});
  }
  await saveCostumes(registrations);
  applyOutfitChoices(shotChars, choices);
  // A shot wears a costume, it does not rewrite one: clothes written on a shot are for that picture, and only a costume
  // nobody has yet is registered from them. By pick, not by name: `maid[1]` and `1` are the saved one too.
  await saveCostumes(collectCostumePairs({ shots: [{ characters: (shotChars || []).filter(char => {
    const existing = resolveCharacter(cleanText(char.name, 200), roster);
    return !existing || resolveCostumeIndex(ensureCostumes(existing).costumes, char.costume) < 0;
  }) }] }), true);

  const seededRoster = await readRoster();
  await seedCharRefsFromLooks(seededRoster, characterId).catch((err) => {
    dbg('char_ref.seed.merge.fail', { message: String((err as Error)?.message || err) }, 'warn');
  });
  return activeRoster(await readRoster());
}

// ── one-time migrations ────────────────────────────────────────────────────

/** Seeds the roster from the pre-roster `appearance:<session>` meta rows. */
export async function migrateAppearanceToCharacters(): Promise<void> {
  // Omni is not released; legacy roster migration is a separate future feature.
  return;
}

/** Lifts schema-1 rows to the surname/given-name identity model. */
export async function migrateCharacterIdentity(): Promise<void> {
  const rows = await idbGetAll('characters');
  for (const row of rows) {
    if (Number(row.schema_version || 0) >= 2) continue;
    const rec = normalizeCharacterRecord(row);
    if (!rec) continue;
    await idbPut('characters', {
      ...row,
      ...rec,
      scope: row.scope,
      updated_at: row.updated_at || Date.now() / 1000,
    });
  }
}
