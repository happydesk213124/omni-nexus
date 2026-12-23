import { composeCharacterCaptionTags, nudeForbidden, personCountTagsForShot } from '../domain/character/tags.ts';
import { isTorsoCaption } from '../domain/character/pov-slot.ts';
import { resolveCharacter } from '../domain/character/roster.ts';
import { normalizeGender, type CharacterInput } from '../domain/character/identity.ts';
import { formatAgeCaption, formatHeightCaption, lookSlotMissingFromAppearance, normalizeEyeColorSlot, normalizeHairColorSlot } from '../domain/character/looks-fields.ts';
import { QUALITY_TAGS } from '../config/defaults.ts';
import { GLOBAL_SCOPE } from '../core/constants.ts';
import { cleanText, joinTags, splitTagTokens } from '../core/util/text.ts';
import { peelMain, peelStudioCharFields, peelSpeechTail, splitStudioCostume, splitLookAndCostume } from './peel.ts';
import { resolveCostumeWear } from '../domain/character/costume.ts';
import { weightCharacterPrompt, stripCharacterEmphasis, readCharacterWeightGroup } from '../domain/prompt/character-weight';
import { WEAR_STATES, isDressed, wearFrom, parseWearState, wearTagsForWearState, wrapWearCatalogTags, type WearState } from '../domain/character/wear-state';

export const CHAR_SLOTS: Array<[number, number]> = [
  [0.3, 0.5], [0.7, 0.5], [0.5, 0.28], [0.22, 0.78], [0.78, 0.78], [0.5, 0.55],
];

export interface StudioChar {
  rosterId: string;
  charName: string;
  costume: string;
  costumeName: string;
  costumeTags: string;
  costumeBottoms: string;
  costumeNote: string;
  tags: string;
  post: string;
  uc: string;
  x: number;
  y: number;
  auto: boolean;
  lock: boolean;
  halfWeight?: boolean;
  appearanceWeight?: number;
  wearState?: WearState;
  slim: Record<string, unknown>;
}

export interface StudioTab {
  id: string;
  kind: 'main' | 'llm' | 'char';
  label: string;
}

export interface StudioState {
  cardId: string;
  comic: boolean;
  sessionId: string;
  characterId: string;
  imageUrl: string;
  metaError: string;
  active: string;
  tabs: StudioTab[];
  main: {
    presetId: string;
    presetName: string;
    presetPrompt: string;
    post: string;
    neg: string;
    presetPane: 'pos' | 'neg';
    autoPerson: boolean;
    personMode: '' | 'off' | 'gender' | 'girls' | 'people';
    personWeight: string;
    personSolo: boolean;
    quality: boolean;
  };
  gen: {
    model: string;
    imageModel: string;
    effort: 'high' | 'medium';
    /** The picture is redrawn by ComfyUI, which has no Effort: its workflow decides steps and sampler. */
    comfy?: boolean;
    w: number;
    h: number;
    steps: string;
    cfg: number;
    rescale: number;
    sampler: string;
    scheduler: string;
    seed: number;
    seedLock: boolean;
  };
  llm: { presetId: string; presetName: string; cmd: string; cmdPost: string };
  chars: Record<string, StudioChar>;
  fold: Record<string, boolean>;
  history: Array<{ url: string; seed: number; id?: string }>;
  historySel: number;
  coordMode: 'ai' | 'manual';
  coordVisible: boolean;
  leftFold: boolean;
  rightFold: boolean;
  peek: boolean;
  loop: boolean;
  busy: number;
  selChar: string;
}

export interface AssembledChar {
  no: number;
  name: string;
  prompt: string;
  uc: string;
  center_x: number;
  center_y: number;
  slim: Record<string, unknown>;
}

export interface Assembled {
  main: string;
  neg: string;
  chars: AssembledChar[];
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function rosterList(payload: Record<string, unknown>): CharacterInput[] {
  const session = Array.isArray(payload.characters) ? payload.characters : [];
  const global = Array.isArray(payload.global) ? payload.global : [];
  return [...session, ...global].filter((c) => c && typeof c === 'object') as CharacterInput[];
}

export function emptyState(): StudioState {
  return {
    cardId: '',
    comic: false,
    sessionId: '',
    characterId: '',
    imageUrl: '',
    metaError: '',
    active: 'main',
    tabs: [
      { id: 'main', kind: 'main', label: 'main' },
      { id: 'llm', kind: 'llm', label: 'LLM 명령수정' },
    ],
    main: {
      presetId: '',
      presetName: '',
      presetPrompt: '',
      post: '',
      neg: '',
      presetPane: 'pos',
      autoPerson: false,
      personMode: '',
      personWeight: '',
      personSolo: false,
      quality: true,
    },
    gen: {
      model: '', imageModel: '', effort: 'high', w: 832, h: 1216, steps: '', cfg: 5, rescale: 0,
      sampler: '', scheduler: '', seed: 0, seedLock: false,
    },
    llm: { presetId: '', presetName: '', cmd: '', cmdPost: '' },
    chars: {},
    fold: {},
    history: [],
    historySel: -1,
    coordMode: 'ai',
    coordVisible: false,
    leftFold: false,
    rightFold: true,
    peek: false,
    loop: false,
    busy: 0,
    selChar: '',
  };
}

export function charList(state: StudioState): Array<StudioChar & { tab: StudioTab; i: number; id: string }> {
  return state.tabs
    .filter((t) => t.kind === 'char')
    .map((tab, i) => ({ tab, i, id: tab.id, ...state.chars[tab.id]! }))
    .filter((c) => c && state.chars[c.id]);
}

/** Picker fills the saved look slots; clothing stays in its editable columns. */
export function studioCharacterLookTags(stored: CharacterInput | null | undefined, costume?: string): string {
  if (!stored) return '';
  const look = resolveCostumeWear(stored, costume);
  const appearance = cleanText(look.appearance, 4000);
  return joinTags(
    appearance,
    lookSlotMissingFromAppearance(normalizeHairColorSlot(look.hair_color), appearance),
    cleanText(look.hair_style, 400),
    lookSlotMissingFromAppearance(normalizeEyeColorSlot(look.eye_color), appearance),
    formatHeightCaption(look.height, normalizeGender(stored.gender || stored.sex)),
    formatAgeCaption(look.age),
  );
}

/** The leading image group signals half mode; wardrobe stays image-derived. */
export function studioCharacterCaptionFields(input: {
  caption: unknown;
  stored?: CharacterInput | null;
  costume?: unknown;
  slim?: Record<string, unknown> | null;
}): { tags: string; costumeTags: string; post: string; halfWeight: boolean; appearanceWeight?: number } {
  const { stored, costume, slim } = input;
  const group = readCharacterWeightGroup(input.caption);
  const body = group?.body;
  const halfWeight = group !== null;
  if (!stored) return { tags: '', costumeTags: '', post: body ?? String(input.caption || ''), halfWeight, appearanceWeight: group?.weight };
  const wear = resolveCostumeWear(stored, costume);
  const look = composeCharacterCaptionTags(stored, {
    costume,
    wear_state: studioCaptionWearState(body ?? input.caption, slim?.wear_state ?? asRecord(slim?.raw).wear_state),
  });
  const fields = peelStudioCharFields({
    // A state token is staging data, not a literal positive tag such as `clothed`.
    slim: halfWeight || !slim ? null : { ...slim, wear_state: undefined },
    caption: body ?? input.caption,
    lookTags: joinTags(look, stripCharacterEmphasis(look)),
    costumeAttire: joinTags(wear.attire, wear.bottoms, stripCharacterEmphasis(joinTags(wear.attire, wear.bottoms))),
  });
  // An older image may wear clothes no longer in the roster. Keep those in the
  // wardrobe column so an explicit complete-undress selection can remove them.
  const tail = peelSpeechTail(fields.post);
  const extra = splitLookAndCostume(tail.body, joinTags(wear.attire, wear.bottoms));
  fields.costumeTags = joinTags(fields.costumeTags, extra.costumeTags);
  fields.post = [extra.tags, tail.speech].filter(Boolean).join(', ');
  if (halfWeight) {
    const weighted = new Map(splitTagTokens(look).map(tag => [stripCharacterEmphasis(tag).toLowerCase(), tag]));
    const restore = (text: string) => splitTagTokens(text).map(tag => weighted.get(tag.toLowerCase()) || tag).join(', ');
    const originalLook = splitLookAndCostume(studioCharacterLookTags(stored, cleanText(costume)),
      joinTags(wear.attire, wear.bottoms)).tags;
    const keys = new Set(splitTagTokens(stripCharacterEmphasis(originalLook)).map(tag => tag.toLowerCase()));
    fields.tags = joinTags(originalLook, restore(splitTagTokens(fields.tags).filter(tag => !keys.has(tag.toLowerCase())).join(', ')));
  }
  return { ...fields, halfWeight, appearanceWeight: group?.weight };
}

export function studioCaptionWearState(caption: unknown, saved?: unknown): WearState {
  const explicit = parseWearState(saved);
  if (explicit) return explicit;
  const tags = new Set(splitTagTokens(stripCharacterEmphasis(caption)).map(tag => tag.toLowerCase()));
  if (tags.has('completely nude')) return 'completely';
  const bottomTorn = tags.has('torn bottom') || tags.has('torn bottoms');
  if (tags.has('torn clothes') || tags.has('torn top') || bottomTorn || tags.has('partially topless') || tags.has('partially bottomless')) {
    const torn = tags.has('torn clothes') ? 'torn' : 'on';
    return wearFrom({
      top: tags.has('torn top') ? 'torn' : tags.has('topless') ? 'off' : tags.has('partially topless') || tags.has('open clothes') ? 'half' : torn,
      bottom: bottomTorn ? 'torn' : tags.has('bottomless') ? 'off' : tags.has('partially bottomless') || tags.has('clothes pull') ? 'half' : torn,
    });
  }
  if (tags.has('topless')) return 'topless';
  if (tags.has('bottomless')) return 'bottomless';
  // A caption from before the states were halves: `nude` there was undressed with the clothes on.
  if (tags.has('nude') || (tags.has('nsfw') && [...tags].some(tag => /^(?:nipples|pussy|(?:\w+ )?penis)$/.test(tag)))) return 'half';
  return 'clothed';
}

/** Only an explicit wardrobe selection rebuilds wear tags; opening/toggling never does. */
export function applyStudioWearState(c: StudioChar, stored: CharacterInput | null | undefined, value: unknown): void {
  // Someone the guard keeps clothed (unknown, or under 18 in any costume: nudeForbidden) is never undressed here either.
  const asked = parseWearState(value) || 'clothed';
  const next: WearState = nudeForbidden(stored) && !isDressed(asked) ? 'clothed' : asked;
  const normalized = normalizeGender(stored?.gender || stored?.sex);
  const gender = normalized === 'girl' ? 'f' : normalized === 'boy' ? 'm' : null;
  // (`nude`: the state tag of captions made before the states were halves.)
  const generated = new Set(['clothed', 'torn', 'completely', 'nude', 'open clothes', 'clothes pull', 'torn clothes', 'torn bottoms', ...splitTagTokens(stripCharacterEmphasis(
    WEAR_STATES.filter(state => state !== 'clothed').map(state => wearTagsForWearState('', state, gender, stored?.penis_size)).join(', '),
  )).map(tag => tag.toLowerCase())]);
  const removeState = (text: string): string => splitTagTokens(text).flatMap(tag => {
    const match = /^(-?\d+(?:\.\d+)?)::([\s\S]*)::$/.exec(tag);
    if (match) {
      const body = removeState(match[2]!);
      return body ? [`${match[1]}::${body}::`] : [];
    }
    return generated.has(stripCharacterEmphasis(tag).toLowerCase()) ? [] : [tag];
  }).join(', ');
  c.tags = removeState(c.tags);
  c.post = removeState(c.post);
  let upper = removeState(c.costumeTags), lower = removeState(c.costumeBottoms);
  if (!upper && !lower && next !== 'completely') {
    const wear = resolveCostumeWear(stored, c.costume);
    upper = wear.attire; lower = wear.bottoms;
  }
  c.costumeTags = wearTagsForWearState(upper, next, gender, stored?.penis_size);
  c.costumeBottoms = wrapWearCatalogTags(lower, next);
  c.wearState = next;
  c.slim.wear_state = next;
}

function personTag(state: StudioState, roster: CharacterInput[]): string {
  const m = state.main;
  if (!m.autoPerson || m.personMode === 'off' || !m.personMode) return '';
  const list = charList(state).filter(c =>
    (c.rosterId || String(c.tags || '').trim() || String(c.post || '').trim()) &&
    !isTorsoCaption(joinOrRaw(c.tags, c.costumeTags, c.costumeBottoms, c.post)));
  const n = list.length;
  if (!n) return '';
  const wrap = (t: string) => {
    const w = Number(m.personWeight);
    return Number.isFinite(w) && w >= 1 ? `${w}::${t}::` : t;
  };
  if (m.personSolo && n === 1) return wrap('solo');
  if (m.personMode === 'people') return wrap(`${n}people`);
  if (m.personMode === 'girls') return wrap(n === 1 ? '1girl' : `${n}girls`);
  const cast = list.map(c => {
    const scope = cleanText(c.slim.scope, 200);
    const stored = (c.rosterId ? roster.find(row => cleanText(row.id, 80) === c.rosterId
      && (!scope || cleanText(row.scope, 200) === scope)) : undefined)
      || resolveCharacter(c.charName, roster);
    return {
      name: c.charName,
      gender: normalizeGender(c.slim.gender ?? stored?.gender ?? stored?.sex) || undefined,
      appearance: stripCharacterEmphasis(joinTags(stored?.appearance, c.tags, peelSpeechTail(c.post).body)),
    };
  });
  const tags = personCountTagsForShot(cast, [], 'gender');
  return tags ? wrap(tags) : '';
}

/** One filled field is the file text — do not retokenize it. */
function joinOrRaw(...parts: unknown[]): string {
  const filled = parts.map((p) => (p == null ? '' : String(p))).filter((s) => s.trim());
  if (filled.length <= 1) return filled[0] || '';
  return joinTags(...parts);
}

function verbatimPrompt(value: unknown, limit: number): string {
  if (value == null) return '';
  return String(value).replace(/\x00/g, '').slice(0, limit);
}

function qualityTail(state: StudioState): string {
  if (!state.main.quality) return '';
  const model = state.gen.model || '';
  const key = Object.keys(QUALITY_TAGS).find((k) => model.toLowerCase().includes(k.replace('naid', '')))
    || (model.includes('nai-diffusion-4-5') || model.includes('4.5') ? 'naid4.5f' : '')
    || (model.includes('nai-diffusion-4') ? 'naid4f' : 'naid5f');
  return String(QUALITY_TAGS[key] || QUALITY_TAGS.naid5f || '').replace(/^,/, '').trim();
}

export function assemble(state: StudioState, roster: CharacterInput[]): Assembled {
  const quality = qualityTail(state);
  const main = joinOrRaw(personTag(state, roster), state.main.presetPrompt, state.main.post, quality);
  const chars = charList(state).map((c) => {
    const prompt = joinOrRaw(c.halfWeight ? weightCharacterPrompt(c.tags, c.appearanceWeight) : c.tags,
      c.costumeTags, c.costumeBottoms, c.post);
    if (!prompt && !String(c.uc || '').trim()) return null;
    const stored = c.rosterId ? roster.find((row) => cleanText(row.id, 80) === c.rosterId) : undefined;
    return {
      no: c.i + 1,
      name: c.charName || '',
      prompt: prompt || 'girl',
      uc: c.uc,
      center_x: c.x,
      center_y: c.y,
      slim: {
        ...c.slim,
        id: stored?.id,
        scope: stored?.scope,
        name: c.charName || undefined,
        costume: c.costume || c.costumeName || undefined,
        action: c.post || undefined,
        wear_state: c.wearState || c.slim.wear_state || asRecord(c.slim.raw).wear_state || undefined,
        center_x: c.x,
        center_y: c.y,
      },
    };
  }).filter((c): c is NonNullable<typeof c> => !!c && !!c.prompt);
  return { main, neg: state.main.neg, chars };
}

export function studioUsesV5Full(state: StudioState): boolean {
  // Effort is NovelAI's. Under ComfyUI a picture once drawn at Medium would otherwise send Medium's fixed
  // 14 steps and sampler into the workflow on every edit.
  if (state.gen.comfy) return false;
  const model = state.gen.model || state.gen.imageModel;
  return model === 'nai-diffusion-5-full' || model === 'nai-diffusion-5-full-medium';
}

export function assembleOverrides(state: StudioState, roster: CharacterInput[]): Record<string, unknown> {
  const a = assemble(state, roster);
  const v5Full = studioUsesV5Full(state);
  const medium = v5Full && state.gen.effort === 'medium';
  const model = v5Full ? `nai-diffusion-5-full${medium ? '-medium' : ''}` : state.gen.model;
  return {
    main_prompt: a.main,
    negative_prompt: a.neg,
    characters: a.chars.map((c) => ({
      id: c.slim.id,
      scope: c.slim.scope,
      name: c.name,
      prompt: c.prompt,
      uc: c.uc,
      center_x: state.coordMode === 'ai' ? undefined : c.center_x,
      center_y: state.coordMode === 'ai' ? undefined : c.center_y,
      costume: c.slim.costume || undefined,
      wear_state: c.slim.wear_state || undefined,
      action: c.slim.action || undefined,
    })),
    seed: state.gen.seedLock && state.gen.seed > 0 ? state.gen.seed : undefined,
    ...(model ? { model } : {}),
    width: state.gen.w,
    height: state.gen.h,
    ...(medium ? { steps: 14 } : String(state.gen.steps || '').trim() ? { steps: state.gen.steps } : {}),
    cfg_scale: state.gen.cfg,
    cfg_rescale: medium ? 0 : state.gen.rescale,
    ...(medium ? { sampler: 'k_euler_ancestral' } : state.gen.sampler ? { sampler: state.gen.sampler } : {}),
    ...(state.gen.scheduler ? { scheduler: state.gen.scheduler } : {}),
    use_coords: state.coordMode !== 'ai',
  };
}

/** Map PNG / settings model ids onto the two studio family buttons. */
export function studioModelChoice(raw: unknown): string {
  const s = cleanText(raw, 200).toLowerCase();
  if (!s) return '';
  if (s.includes('4-5') || s.includes('4.5') || s.includes('v4.5')) return 'nai-diffusion-4-5-full';
  if (s.includes('nai-diffusion-5') || s.includes('v5') || s.includes('nai diffusion 5')) {
    return 'nai-diffusion-5-full';
  }
  return cleanText(raw, 200);
}

export function hasPlacedCoords(chars: Array<{ center_x?: unknown; center_y?: unknown; x?: unknown; y?: unknown }>): boolean {
  return chars.some((c) => {
    const x = Number(c.center_x ?? c.x);
    const y = Number(c.center_y ?? c.y);
    return Number.isFinite(x) && Number.isFinite(y) && (x !== 0.5 || y !== 0.5);
  });
}

let seq = 0;
export function nextId(prefix: string): string {
  seq += 1;
  return `${prefix}${seq}`;
}

export function hydrateFromNai(args: {
  state: StudioState;
  nai: Record<string, unknown>;
  settings: Record<string, unknown>;
  rosterPayload: Record<string, unknown>;
  card: Record<string, unknown>;
}): void {
  const { state, nai, settings, rosterPayload, card } = args;
  const cardCfg = asRecord(settings.card);
  const presets = Array.isArray(cardCfg.presets) ? cardCfg.presets : [];
  const roster = rosterList(rosterPayload);
  const mainText = verbatimPrompt(nai.main_prompt, 8000);
  const peeled = peelMain(mainText, presets as Array<{ id?: unknown; name?: unknown; positive?: unknown; negative?: unknown }>);
  const hit = presets.find((p) => p && typeof p === 'object' && cleanText((p as Record<string, unknown>).id, 120) === peeled.preset.id) as Record<string, unknown> | undefined;
  if (peeled.preset.id) {
    state.main.presetId = peeled.preset.id;
    state.main.presetName = peeled.preset.name || cleanText(hit?.name, 200);
    state.main.presetPrompt = peeled.preset.positive || cleanText(hit?.positive, 8000);
    state.main.post = peeled.post;
    state.main.neg = peeled.preset.negative || verbatimPrompt(nai.negative_prompt, 8000);
    state.main.autoPerson = Boolean(peeled.person);
    state.main.personMode = peeled.personMode || '';
    state.main.personWeight = peeled.personWeight;
    state.main.personSolo = peeled.personSolo;
    state.main.quality = peeled.quality;
  } else {
    state.main.presetId = '';
    state.main.presetName = '';
    state.main.presetPrompt = '';
    state.main.post = mainText;
    state.main.neg = verbatimPrompt(nai.negative_prompt, 8000);
    state.main.autoPerson = false;
    state.main.personMode = '';
    state.main.personWeight = '';
    state.main.personSolo = false;
    state.main.quality = false;
  }

  const kind = cleanText(card.kind || asRecord(card.meta).kind, 20);
  state.comic = kind === 'comic';

  const rawChars = Array.isArray(nai.characters) ? nai.characters : [];
  state.chars = {};
  state.tabs = [
    { id: 'main', kind: 'main', label: 'main' },
    { id: 'llm', kind: 'llm', label: 'LLM 명령수정' },
  ];
  let slotNo = 0;
  rawChars.slice(0, 6).forEach((raw) => {
    const ch = asRecord(raw);
    const caption = verbatimPrompt(ch.prompt, 4000);
    const uc = verbatimPrompt(ch.uc, 2000);
    const rawName = cleanText(ch.name, 200);
    if (!caption && !uc && !rawName) return;
    const id = nextId('c');
    const slot = CHAR_SLOTS[slotNo] || [0.5, 0.5];
    slotNo += 1;
    const rosterId = cleanText(ch.id, 80);
    const scope = cleanText(ch.scope, 200);
    const castId = cleanText(ch.cast_id, 80);
    // cast_id is globally unique, unlike the bot/chat aliases of row.scope. A
    // dropped file names its people by the scope they were saved under (the bot
    // id), while this roster may list the same row under a chat alias: an id
    // that is unique here still counts, and the name is the last resort.
    const sameId = rosterId ? roster.filter((row) => cleanText(row.id, 80) === rosterId) : [];
    const stored = (castId ? roster.find(row => cleanText(row.cast_id, 80) === castId) : undefined)
      || sameId.find((row) => !scope || cleanText(row.scope, 200) === scope)
      || (sameId.length === 1 ? sameId[0] : undefined)
      || (rawName ? resolveCharacter(rawName, roster) : null);
    const name = stored ? (stored.name || rawName) : '';
    const costumePick = ch.costume ?? asRecord(ch.raw).costume;
    const costumes = Array.isArray(stored?.costumes) ? stored.costumes : [];
    const wear = resolveCostumeWear(stored, costumePick);
    const cos = costumes.find((c) => cleanText(c.name, 200) === wear.name) || costumes[wear.index];
    const peeledChar = studioCharacterCaptionFields({ caption, stored, costume: costumePick, slim: ch });
    state.chars[id] = {
      rosterId: cleanText(stored?.id || stored?.name, 80),
      charName: name,
      costume: cleanText(cos?.name || costumePick, 200),
      costumeName: cleanText(cos?.name || costumePick, 200),
      ...splitStudioCostume(peeledChar.costumeTags, wear.bottoms),
      costumeNote: cleanText(cos?.note, 400),
      tags: peeledChar.tags,
      post: peeledChar.post,
      uc,
      x: Number(ch.center_x ?? slot[0]),
      y: Number(ch.center_y ?? slot[1]),
      auto: false,
      lock: false,
      halfWeight: peeledChar.halfWeight,
      appearanceWeight: peeledChar.appearanceWeight ?? 0.5,
      wearState: studioCaptionWearState(caption, ch.wear_state ?? asRecord(ch.raw).wear_state),
      slim: { ...ch, prompt: undefined },
    };
    state.tabs.push({
      id,
      kind: 'char',
      label: `C${slotNo}${name ? ` ${name}` : ''}`,
    });
  });
  state.selChar = state.tabs.find((t) => t.kind === 'char')?.id || '';
  const model = studioModelChoice(nai.model);
  if (model) {
    state.gen.model = model;
    state.gen.imageModel = cleanText(nai.model, 200);
    state.gen.effort = state.gen.imageModel.includes('-medium') ? 'medium' : 'high';
  }
  const width = Math.floor(Number(nai.width));
  const height = Math.floor(Number(nai.height));
  if (Number.isFinite(width) && width >= 64) state.gen.w = width;
  if (Number.isFinite(height) && height >= 64) state.gen.h = height;
  if (nai.steps != null && nai.steps !== '') state.gen.steps = String(Math.floor(Number(nai.steps)) || '');
  const cfg = Number(nai.cfg_scale);
  if (Number.isFinite(cfg)) state.gen.cfg = cfg;
  const rescale = Number(nai.cfg_rescale);
  if (Number.isFinite(rescale)) state.gen.rescale = rescale;
  if (cleanText(nai.sampler, 80)) state.gen.sampler = cleanText(nai.sampler, 80);
  if (cleanText(nai.scheduler, 80)) state.gen.scheduler = cleanText(nai.scheduler, 80);
  const seed = Math.floor(Number(nai.seed));
  if (Number.isFinite(seed) && seed > 0) state.gen.seed = seed;
  const placed = hasPlacedCoords(Object.values(state.chars));
  // Explicit user choice must survive importing an image with fixed centers.
  state.coordMode = cardCfg.studio_coord_mode === 'ai' || cardCfg.studio_coord_mode === 'manual'
    ? cardCfg.studio_coord_mode : placed ? 'manual' : 'ai';
  state.coordVisible = cardCfg.studio_coords_visible !== false;
}

export function mergedRoster(payload: Record<string, unknown>): CharacterInput[] {
  return rosterList(payload);
}

/** Session vs global is by id/scope — a shared display name is not enough. */
export function studioRowIsGlobal(
  row: CharacterInput | null | undefined,
  globals: unknown[],
): boolean {
  if (!row) return false;
  const scope = cleanText(row.scope, 200);
  if (scope === GLOBAL_SCOPE || scope === 'global') return true;
  const id = cleanText(row.id, 80);
  if (!id) return false;
  return globals.some((g) => {
    if (!g || typeof g !== 'object') return false;
    return cleanText((g as CharacterInput).id, 80) === id;
  });
}

function rowKey(row: CharacterInput): string {
  return cleanText(row.id, 80) || cleanText(row.name, 200);
}

/** Union session lists (first id wins). Last non-empty `global` list is kept. */
export function mergeStudioRosterPayloads(
  ...parts: Array<Record<string, unknown> | null | undefined>
): Record<string, unknown> {
  const seen = new Set<string>();
  const characters: CharacterInput[] = [];
  let global: unknown[] = [];
  for (const part of parts) {
    if (!part) continue;
    if (Array.isArray(part.global) && part.global.length) global = part.global;
    const rows = Array.isArray(part.characters) ? part.characters : [];
    for (const raw of rows) {
      if (!raw || typeof raw !== 'object') continue;
      const row = raw as CharacterInput;
      const key = rowKey(row);
      if (key) {
        if (seen.has(key)) continue;
        seen.add(key);
      }
      characters.push(row);
    }
  }
  return { characters, global };
}
