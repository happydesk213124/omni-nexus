import { directShot, liteCaptions, liteViewer } from '../domain/prompt/lite';
import { frameEdit } from '../domain/character/frame-settings';
import { framedCaption } from '../domain/character/framed-caption';
import { layers } from '../domain/character/underwear';
import { insertCharacterPlaceholders } from '../domain/prompt/character-placeholders';
/**
 * One shot → one image, plus the record of where that image belongs.
 *
 * Two responsibilities live together here because they share the same input:
 * turning a tagged shot into a NovelAI/ComfyUI request, and writing the
 * "location" sidecar that lets a card be re-attached to its message after the
 * chat is edited, renamed or re-linked.
 *
 * The location shape is frozen. Its fields are read by the gallery, the
 * explorer and the re-bind path, and older rows may be missing any of them, so
 * every read falls back through `location → card meta → default` in that order.
 */

import { QUALITY_TAGS, UC_PRESETS } from '../config/defaults';
import { sceneLocation } from '../domain/prompt/location-weight';
import { normalizeFocusCharacterMode, normalizeFocusPromptMode, normalizeFocusWeight, normalizeNaturalBaseMode } from '../config/schema';
import { API_URL, GLOBAL_SCOPE, IMAGE_KEY, charRefScopeForCharacter, normalizeCharRefScope } from '../core/constants';
import { dbg } from '../core/debug';
import type { JobRequest, NaiSettings, ShotCharacter, StylePreset, TaggedShot } from '../core/types';
import {
  ASSISTANT_PREVIEW_LIMIT,
  cleanText,
  extractPreset,
  joinTags,
  splitTagTokens,
  toInt,
  toOptionalFloat,
} from '../core/util/text';
import type { CharacterInput } from '../domain/character/identity';
import {
  applyFocusOutOfFrame,
  focusIndexesToMeta,
  manualFocusIndexesByGender,
  parseFocusIndexes,
} from '../domain/character/focus';
import { resolveCostumeWear } from '../domain/character/costume';
import { penisTags } from '../domain/character/looks-fields';
import { dedupeShotCharacters, resolveCharacter } from '../domain/character/roster';
import { linesSayUnderage, underageRules, withoutExposureTags } from '../domain/character/underage';
import { applyTagRules, type RuleContext } from '../domain/tagging/tag-rules';
import { castHasMinor } from './cast-ids';
import { gazeByActor } from '../domain/character/gaze';
import { oneViewpoint, overShoulder, cleanViewerCaption, withoutPovTags } from '../domain/character/pov';
import { weightOnlyPov } from '../domain/character/pov-share';
import { isViewpoint, povCutaway, viewpointMainTags, viewpointPrompt } from '../domain/character/pov-hands';
import { actorCenter, bottomCenter, comicPovSlots, isPovCaption, keepActorPlaceholders, needsPovSlot, viewerCenter } from '../domain/character/pov-slot';
import { comicGenOn } from '../domain/comic/kind';
import { decideFrame, resolveView, frameOf, illustrationView, showsWhole } from '../domain/character/frame';
import { frameShowsTorso, sceneActsInView } from '../domain/character/act-tags';
import {
  characterIsUnderage,
  characterMaxLimit,
  resolveCharacterGender,
  resolveWearState,
  emphasizePersonTags,
  normalizePersonTagMode,
  personCountTagsForShot,
  stripPersonCountTags,
  appendNoHumansWhenNoCast,
} from '../domain/character/tags';
import { resolveStoredContentHash } from '../domain/gallery/unlink-match';
import { canvasDimsForShot } from '../domain/nai-meta/aspect.ts';
import { COMFY_PNGINFO_KEY, storedGenerationImageData } from '../domain/nai-meta/generation-data.ts';
import { comicSlotFraming, composeComicSlotCaption } from '../domain/comic/caption';
import { resolveComicUseCoords } from '../domain/comic/coords';
import { normalizeShotKind } from '../domain/comic/kind';
import { resolveComicNaiParams } from '../domain/comic/params';
import { stripComicKomaFromUc, stripComicPageStyleTags, stripComicStyleWords } from '../domain/comic/tags';
import { comicSlotLimit, synthesizeLayout, takeComicGenerationSlots, type ComicPage } from '../domain/comic/page';
import { shouldUseNaiCoords, readNaiCoord } from '../domain/nai/coords';
import {
  captionWithSpeech,
  speechCaptionTagsForShot,
  speechStyleFromCard,
  stripSpokenBubbleSuppression,
} from '../domain/nai/speech';
import { tokensForFamily } from '../domain/nai/keys';
import { naiSamplerForFamily, naiStepsForFamily } from '../domain/nai/samplers';
import {
  cardFlagOn,
  characterReferenceCandidates,
  effectiveCharacterReferenceMode,
  pickPresetForFamily,
  resolveShotRoute,
  shouldPrepareSharedVibe,
  type ShotNaiRoute,
} from '../domain/nai/routing';
import { resolveGenerationSeed } from '../domain/prompt/command-rewrite';
import { naiToComfyEmphasis } from '../domain/prompt/nai-to-comfy';
import { resolveGenerationCfgParams } from '../domain/style-preset-overrides';
import { prepareDirectorReferenceWebp } from '../core/util/image';
import { getCharRefAssetBytes } from './char-ref-module';
import { isReferenceNone, normalizeReferenceType } from '../domain/nai/reference';
import { generateViaComfy, imageBackendKind } from '../providers/comfy/client';
import { generateT2i } from '../providers/nai/client';
import {
  isNaiV5,
  modelToNaia,
  modelForRequest,
  resolveModel,
  supportsDirectorReference,
  supportsVibeTransfer,
  type CharacterReference,
  type T2iRequest,
  type VibeReference,
} from '../providers/nai/payload';
import { imageLocation, putImageLocation } from '../storage/stores';
import { findAssetMessage } from '../storage/asset-message';
import { cardWithPreset } from '../domain/style-presets/binding';
import { getConfig } from './context';
import { castRefChoice, charRefChoice, charRefWhyNot, ensureCharRefVibeEncoded, ensurePresetVibeEncoded, ensureVibeEncoded, getPresetVibeTransfer, getReferenceImageBytes } from './nai-assets';
import { getPrompt } from './settings';
import { comfyRegionImageSources, nightmareSources } from './comfy-images';

/** NAI width/height: accept any positive size up to 5000 (no 832/1216 portrait ceiling). */
function clampNaiDim(value: unknown, fallback: number): number {
  const n = Number(value);
  const base = Number.isFinite(n) && n > 0 ? Math.round(n) : fallback;
  return Math.max(1, Math.min(5000, base));
}

/**
 * One NovelAI character caption. Deliberately anonymous — the provider payload
 * identifies characters by position, and the display name is carried separately
 * in `GenerationMeta.characters`.
 */
export interface NaiCaption {
  ruleContext?: RuleContext;
  prompt: string;
  uc: string;
  center_x: number;
  center_y: number;
}

/** A caption plus the bookkeeping the card row and the reroll path need. */
export interface GenerationCharacter extends NaiCaption {
  wear_state?: string;
  name: string;
  /** Roster id when resolved — used for per-character NAI reference images. */
  id?: string;
  /** Roster scope (`__global__` or chat session id). Required to load a ref. */
  scope?: string;
  /** The tagger's original entry, replayed verbatim when the card is rerolled. */
  raw: ShotCharacter;
}

/** The non-payload half of a plan: what the card row records about the shot. */
export interface GenerationMeta {
  setup: string;
  person: string;
  characters: GenerationCharacter[];
  paragraph: number | undefined;
  /** Tagger shot `focus` (indexes / charN); kept so reroll re-applies out of frame. */
  focus?: unknown;
  /** Kept so a later reroll can reuse NAI5-first V4/V5 routing. */
  complexity?: string;
}

export interface GenerationPlan {
  main: string;
  neg: string;
  captions: NaiCaption[];
  /** 최종 관문에 넘길 값 (underage.ts guardPicture): someone drawn as under 18 is in this picture. */
  minor: boolean;
  meta: GenerationMeta;
  route: ShotNaiRoute;
  use_coords: boolean;
  cfg?: {
    cfg_scale?: number;
    cfg_rescale?: number;
    steps?: number;
    sampler?: string;
    scheduler?: string;
  };
}

/**
 * The payload half of a plan. `rerollCard`'s prompt-override path builds one of
 * these without ever producing a `GenerationMeta`, so `generateImage` asks for
 * no more than it uses.
 */
export type ImageRequest = Pick<GenerationPlan, 'main' | 'neg' | 'captions' | 'minor'> & {
  /** Optional per-shot canvas override (auto_aspect). */
  width?: number;
  height?: number;
  /**
   * Optional fixed seed (shot-tag 시드고정). When missing/0, falls back to
   * `nai.seed`, then a random seed — same as a normal generation.
   */
  seed?: number;
  /**
   * Shot cast with roster ids. V4.5 attaches every stored character ref;
   * explicit `vibe` selects vibe encoding, otherwise stored images use Precise Reference.
   */
  characters?: Array<{ id?: string; name?: string; scope?: string }>;
  sourceCharacterId?: string;
  token?: string;
  model?: string;
  preset?: StylePreset | null;
  use_coords?: boolean;
  cfg?: GenerationPlan['cfg'];
  replay?: T2iRequest;
  /** The picture as it was drawn before (PNG 원본 받아오기): its saved lines are sent as they are, 조건 태그 left out. */
  asSaved?: boolean;
};

export interface GeneratedImage {
  bytes: ArrayBuffer;
  seed: number;
  recipe?: T2iRequest;
}

export interface ShotArgs {
  shot: TaggedShot;
  roster: CharacterInput[];
  /** Chat this shot belongs to — used when a roster row has no scope. */
  sessionId?: string;
  /** Pins the scene tags so a reroll re-renders only the cast. */
  lockedSetup?: string;
  /** Forced route (quota fallback to V4). */
  route?: ShotNaiRoute;
  /** The preset bound to this bot or session (봇·세션 프리셋); Omni's when unset. */
  presetId?: string;
}

// Single-prompt backends already describe the viewpoint in their foreground tags.
function flatCamera(text: string, viewer: string): string {
  if (!viewer || viewer === 'pov') return text;
  return splitTagTokens(text).filter(tag => !/^(?:[\d.]+::)?pov(?:::)?$/i.test(tag.trim())).join(', ');
}

function femaleViewer(viewer: ShotCharacter, stored: CharacterInput | null): boolean {
  const gender = stored && resolveCostumeWear(stored, viewer.costume, stored.active_costume).gender;
  return resolveCharacterGender(viewer, gender ? { ...stored, gender } : stored) === 'f';
}

/** Bind a ref to this roster row only — never fall back session ↔ global. */
function charRefScopeForStored(stored: CharacterInput | null, sessionId: string): string | undefined {
  if (!stored) return undefined;
  return charRefScopeForCharacter(stored.scope, '', sessionId) || undefined;
}

export interface LocationArgs {
  imageId: string;
  sessionId: string;
  request: JobRequest;
  shotIndex: number;
  paragraph: unknown;
  yPercent: number | null;
  line?: number | null;
  contentHash?: string;
  /** When set (e.g. inherited after mid-job hash rebind), overrides request.assistant_text. */
  assistantPreview?: string;
}

/** Written alongside every image; a type alias so it stays an open record. */
export type ImageLocation = {
  version: number;
  image_id: string;
  session_id: string;
  unified_session_id: string;
  character_id: string;
  character_name: string;
  chat_id: string;
  chat_name: string;
  char_index: number;
  chat_index: number;
  message_index: number;
  message_role: string;
  shot_index: number;
  paragraph: number;
  y_percent: number | null;
  line: number | null;
  content_hash: string;
  host_message_id?: string;
  /** Roster cast ids for the shot filename `.c` segment. Memory-only. */
  cast_ids?: string[];
};

/** The location fields a card response carries, resolved against its stored meta. */
export type CardLocationFields = {
  character_id: string;
  chat_id: string;
  character_name: string;
  chat_name: string;
  char_index: number;
  chat_index: number;
  message_index: number;
  message_role: string;
  shot_index: number;
  paragraph: number;
  y_percent: number | null;
  line: number | null;
  content_hash: string;
  host_message_id?: string;
  assistant_preview: string;
  unified_session_id: string;
  location_file: string;
  storage: string;
  storage_key: string;
};

/** Builds the prompt, negative prompt and per-character captions for one shot. */
export async function buildGenerationForShot(args: ShotArgs): Promise<GenerationPlan> {
  const { shot, roster } = args;
  const card = cardWithPreset(getConfig().card, args.presetId);
  const nai = getConfig().nai;
  const charMax = characterMaxLimit(card);
  const direct = directShot(shot);
  const povOn = !direct && !overShoulder(shot.camera);
  const cast = direct ? liteCaptions(shot, charMax) : oneViewpoint(dedupeShotCharacters(shot.characters || [], roster, charMax, povOn), povOn);
  const viewers = povOn ? cast.filter(isViewpoint) : [];
  const chars = viewers.length ? cast.filter(char => !viewers.includes(char)) : cast;
  const naiSlots = imageBackendKind(nai) === 'nai';
  const viewer = naiSlots && chars.length < charMax ? viewers.find(needsPovSlot) : undefined;
  const directView = direct && !!shot.characters?.some(liteViewer);
  const storedOf = (char: ShotCharacter) => cleanText(char.name, 200) ? resolveCharacter(cleanText(char.name, 200), roster) : null;
  // 최종 관문에 넘길 값 (underage.ts guardPicture): someone drawn as under 18 is in this picture, the viewpoint person
  // included. Everyone who shares it is composed dressed as well (`beside_minor`): the gate strips every line of it.
  const guardedCast = directView ? [...chars, ...(shot.characters ?? []).filter(liteViewer)] : [...chars, ...viewers];
  const minor = guardedCast.some(char => characterIsUnderage(storedOf(char), char, underageRules(card)));
  const viewerPrompt = viewer ? viewpointPrompt(storedOf(viewer), viewer, card, minor, 'caption') : undefined;
  const viewerTags = weightOnlyPov(viewerPrompt ? cleanViewerCaption(viewerPrompt.tags)
    : naiSlots ? '' : joinTags(...viewers.map(char => viewpointMainTags(storedOf(char), char, card, minor))), card.pov_weight);
  if (viewers.length) dbg('nai.char_ref.viewpoint', { message: `시점 인물(POV): ${viewers.map(char => cleanText(char.name, 40) || '?').join(', ')} · ${viewer ? '별도 캡션' : viewerTags ? '장면 태그' : '화면 밖 또는 자리 없음'} · 참고 그림 없음` });
  // What of each person the picture shows (frame.ts): the shot's camera speaks for someone who is alone in it.
  const useFrames = card.frame_tags !== false || comicGenOn(card);
  const views = chars.map(char => {
    if (!useFrames) return null;
    const view = resolveView(char, { camera: shot.camera, alone: chars.length === 1 });
    return direct || minor || shot.kind === 'comic' ? view : illustrationView(view);
  });
  const gazes = card.look_key && !direct
    ? gazeByActor(cast, viewers, who => views[chars.indexOf(who)] ?? null) : null;
  const n = Math.max(1, chars.length);
  const personMode = normalizePersonTagMode(card.person_tag_mode, card.auto_person_tags);
  // Only source of person-count tags: cast count (or solo), optionally wrapped N::…::
  const person = direct ? '' : emphasizePersonTags(
    personCountTagsForShot(chars, roster, personMode, null, card.person_tag_solo),
    card.person_tag_weight,
  );
  const [filePos, fileNeg] = extractPreset(await getPrompt('preset_1'));
  const route = args.route || resolveShotRoute(card, nai, shot);
  const active = route.preset as (StylePreset & Record<string, unknown>) | null;
  let stylePos: string;
  let styleNeg: string;
  if (active) {
    stylePos = cleanText(active.positive || active.pos || '');
    styleNeg = cleanText(active.negative || active.neg || '');
  } else {
    stylePos = joinTags(cleanText(card.custom_pos), filePos);
    styleNeg = joinTags(cleanText(card.custom_neg), fileNeg);
  }
  const speechCaps = route.useSpeech ? speechCaptionTagsForShot(shot, chars, speechStyleFromCard(card)) : [];
  const hasSpeech = speechCaps.some(Boolean);
  if (hasSpeech) stylePos = stripSpokenBubbleSuppression(stylePos);
  let situation: unknown = shot.situation || shot.scene;
  const lockedSetup = cleanText(args.lockedSetup || '');
  let setup: string;
  if (lockedSetup) {
    setup = lockedSetup;
  } else {
    // The scene's own tags too: what happens below the waist is said only with someone's hips in the picture.
    setup = sceneActsInView(joinTags(shot.camera, situation, shot.action), views);
  }
  if (!lockedSetup && !povOn) setup = withoutPovTags(setup);
  const naturalMode = normalizeNaturalBaseMode(card.natural_base);
  const naturalCap = route.useV5Natural || naturalMode === 'detailed' ? 600 : 400;
  const natural = naturalMode === 'off' ? '' : cleanText(shot.natural || shot.natural_base || shot.nl || '', naturalCap);
  let fixedPos = cleanText(shot.curation_fixed_positive, 800);
  let fixedNeg = '';
  // Cut foreign person-count tags from body, then prepend our ONE wrapped block.
  // joinTags must not split N::1girl, 1boy:: (see splitTagTokens).
  const location = sceneLocation(shot.location, sceneActsInView(shot.place, views), card.location_tag_weight);
  // Not part of `setup`: a reroll is handed the saved setup back, and these are made again from the shot each time.
  const female = viewers[0] && femaleViewer(viewers[0], storedOf(viewers[0]));
  const sceneTags = female ? povCutaway(setup, frameOf(viewers[0]?.frame)) : setup;
  const camera = location.withoutSharedTags(sceneTags);
  const flatViewer = naiSlots ? '' : viewerTags;
  let body = joinTags(stylePos, location.weighted, natural, flatCamera(camera, flatViewer), flatViewer,
    !naiSlots && female ? "girl's pov" : '', fixedPos);
  if (direct) {
    setup = lockedSetup || String(shot.main);
    if (directView && /\b\d+\+?(?:girls?|boys?|persons?|people)\b/i.test(setup)) {
      // Lite owns its count, but a foreground hand is never an extra person.
      const visible = chars.filter(c => !liteViewer(c)).map(c => ({...c, gender: c.gender || /\b(girl|boy)\b/i.exec(String(c.tags))?.[1]}));
      const cast = shot.kind === 'comic' ? dedupeShotCharacters(visible, roster, charMax) : visible;
      setup = joinTags(personCountTagsForShot(cast, roster), stripPersonCountTags(setup));
    }
    body = joinTags(stylePos, setup, fixedPos);
  } else if (personMode !== 'off') {
    body = stripPersonCountTags(body);
    setup = stripPersonCountTags(setup);
  }
  // Card-level fixed prompts always wrap style/scene (after person tags, before quality).
  const lead = cleanText(card.fixed_prompt_prefix, 8000);
  const trail = cleanText(card.fixed_prompt_suffix, 8000);
  body = joinTags(lead, body, trail);
  let main = person ? (body ? `${person}, ${body}` : person) : body;
  const naiaModel = modelToNaia(route.model || nai.model || 'nai-diffusion-4-5-full');
  if (imageBackendKind(nai) !== 'nightmare' && nai.apply_quality_tags !== false) main += QUALITY_TAGS[naiaModel] || '';
  if (naiSlots) {
    main = withoutPovTags(main, directView || !!viewers.length);
    setup = withoutPovTags(setup, directView || !!viewers.length);
  }
  if (!direct) main = appendNoHumansWhenNoCast(main, chars.length + viewers.length, card.no_humans_when_no_char);
  // ╔══════════════════════════════════════════════════════════════════════════╗
  // ║ [여기부터] 절대 빼거나 약하게 바꾸지 말 것: 미성년으로 그려지는 캐릭터가 있는 컷의 장면 태그 (underage.ts).
  // ╚══════════════════════════════════════════════════════════════════════════╝
  if (chars.some(char => characterIsUnderage(cleanText(char.name, 200) ? resolveCharacter(cleanText(char.name, 200), roster) : null, char, underageRules(card)))) main = withoutExposureTags(main);
  // ╔══════════════════════════════════════════════════════════════════════════╗
  // ║ [여기까지] 위 코드는 절대 빼거나 약하게 바꾸지 말 것.
  // ╚══════════════════════════════════════════════════════════════════════════╝
  // ╔══════════════════════════════════════════════════════════════════════════╗
  // ║ [여기부터] 절대 빼거나 약하게 바꾸지 말 것: 시점 인물은 캡션이 없어도 이 컷의 사람이다. 미성년이면 장면 태그에서 노출을 뺀다 (underage.ts).
  // ╚══════════════════════════════════════════════════════════════════════════╝
  if (viewers.some(char => characterIsUnderage(storedOf(char), char, underageRules(card)))) main = withoutExposureTags(main);
  // ╔══════════════════════════════════════════════════════════════════════════╗
  // ║ [여기까지] 위 코드는 절대 빼거나 약하게 바꾸지 말 것.
  // ╚══════════════════════════════════════════════════════════════════════════╝
  // Frozen UI has no UC preset control; leftover human_focus appended a long UC block on every gen.
  const ucPreset = 'none';
  const neg = joinTags(styleNeg, fixedNeg, (UC_PRESETS[naiaModel] || {})[ucPreset] || '');

  const captions: NaiCaption[] = [];
  const charMeta: GenerationCharacter[] = [];
  for (let idx = 0; idx < chars.length; idx++) {
    const char = chars[idx];
    const name = cleanText(char.name, 200);
    const stored = name ? resolveCharacter(name, roster) : null;
    const view = views[idx] ?? null;
    const actor = gazes?.get(char) ?? char;
    const caption = direct ? (minor ? withoutExposureTags(cleanText(char.tags)) : cleanText(char.tags))
      : framedCaption(stored, actor, view, !!view?.illustrationLower || decideFrame(char.frame).decided,
        { ...card, frame_edits: useFrames ? card.frame_edits : undefined, beside_minor: minor });
    const prompt = direct && liteViewer(char) ? weightOnlyPov(caption, card.pov_weight) : caption;
    const uc = cleanText(char.negative);
    const taggedX = readNaiCoord(char.center_x);
    const taggedY = readNaiCoord(char.center_y);
    // Payload still wants a center even when use_coords is off; do not feed
    // these invented values into the use_coords decision.
    const cx = taggedX ?? (n === 1 ? 0.5 : Math.round((0.1 + (0.8 * idx) / Math.max(1, n - 1)) * 10) / 10);
    const cy = taggedY ?? 0.5;
    const wear = resolveWearState(actor, stored?.wear_state);
    captions.push({ prompt: prompt || 'girl', uc, center_x: cx, center_y: cy,
      ruleContext: { wear: layers(stored, actor, wear, card).state, gender: resolveCharacterGender(actor, stored) } });
    charMeta.push({
      wear_state: wear,
      name: stored?.name || name,
      id: cleanText(stored?.id || '', 80) || undefined,
      scope: charRefScopeForStored(stored, args.sessionId || ''),
      prompt,
      uc,
      center_x: cx,
      center_y: cy,
      raw: char,
    });
  }
  const focusMode = normalizeFocusCharacterMode(card.focus_character);
  const focusPrompt = normalizeFocusPromptMode(card.focus_prompt);
  let appliedFocus: unknown = shot.focus;
  if (!direct && focusMode !== 'off') {
    let focusIdxs: number[] = [];
    if (focusPrompt === 'manual' && (focusMode === 'female' || focusMode === 'male')) {
      focusIdxs = manualFocusIndexesByGender(chars, roster, focusMode);
      appliedFocus = focusIdxs.length ? focusIndexesToMeta(focusIdxs) : '';
    } else if (focusPrompt !== 'manual') {
      focusIdxs = parseFocusIndexes(shot.focus, chars.length);
    }
    if (focusIdxs.length) {
      const focused = applyFocusOutOfFrame(captions, focusIdxs, normalizeFocusWeight(card.focus_weight));
      for (let i = 0; i < captions.length; i++) {
        captions[i] = focused[i]!;
        charMeta[i] = { ...charMeta[i]!, prompt: focused[i]!.prompt };
      }
    }
  }
  // Last thing in the caption, after out-of-frame so the bubble stays at the end.
  // `charMeta` deliberately keeps the speech-free caption: it is what the tag
  // editor shows, and a reroll re-derives the line from `raw.speech` instead.
  if (hasSpeech) {
    for (let i = 0; i < captions.length; i++) {
      const tag = speechCaps[i];
      if (!tag) continue;
      captions[i] = { ...captions[i]!, prompt: captionWithSpeech(captions[i]!.prompt, tag) };
    }
  }
  const taggedPairs = chars.map(actorCenter);
  const coordsEnabled = cardFlagOn(card.nai_use_coords, true);
  // Append only after focus and speech have used the ordinary actor indexes.
  if (viewer) {
    const stored = storedOf(viewer);
    const wear = resolveWearState(viewer, stored?.wear_state);
    // A single ordinary actor can arrive without a center, as in pre-POV shots.
    if (coordsEnabled && chars.length === 1 && !taggedPairs[0]) {
      const point = viewerCenter(chars[0]!, { x: 0.5, y: 0.4 });
      taggedPairs[0] = point;
      for (const row of [captions[0]!, charMeta[0]!]) { row.center_x = point.x; row.center_y = point.y; }
    }
    const point = viewerCenter(viewer, bottomCenter);
    taggedPairs.push(point);
    const entry = { prompt: viewerTags, uc: cleanText(viewer.negative), center_x: point.x, center_y: point.y };
    captions.push({ ...entry, ruleContext: { wear: viewerPrompt?.wearOverride ?? layers(stored, viewer, wear, card).state, gender: resolveCharacterGender(viewer, stored) } });
    charMeta.push({ ...entry, name: stored?.name || viewer.name, id: stored?.id,
      scope: charRefScopeForStored(stored, args.sessionId || ''), raw: viewer, wear_state: wear });
  }
  const use_coords = shouldUseNaiCoords(coordsEnabled, taggedPairs);
  if (viewer || directView) main = keepActorPlaceholders(main, charMeta.map(c => direct ? liteViewer(c.raw!) : c.raw === viewer));
  return {
    ...(imageBackendKind(nai) !== 'nai' ? { main, neg, captions } : insertCharacterPlaceholders(main, neg, captions)),
    minor,
    meta: {
      setup,
      person,
      characters: charMeta,
      paragraph: shot.paragraph,
      focus: appliedFocus,
      ...(cleanText(shot.complexity, 20) ? { complexity: cleanText(shot.complexity, 20) } : {}),
    },
    route,
    use_coords,
  };
}

/** Comic page → V5 plan. Costume is resolved per slot; layout is row/position text. */
export async function buildComicGenerationForShot(args: ShotArgs): Promise<GenerationPlan> {
  const { shot, roster } = args;
  const card = cardWithPreset(getConfig().card, args.presetId);
  const nai = getConfig().nai;
  const page = (shot.comic_page || {}) as Partial<ComicPage>;
  const raw = Array.isArray(shot.characters) ? shot.characters : [];
  // State and costume inheritance live on shot.characters, not on the original cut JSON.
  let offset = 0;
  const originalCuts = page.cuts || [];
  const cuts = originalCuts.map(cut => {
    const end = offset + cut.characters.length;
    const characters = oneViewpoint(raw.slice(offset, end), !overShoulder(cut.base));
    offset = end;
    return { ...cut, characters };
  });
  const everyone = cuts.flatMap(cut => cut.characters).concat(oneViewpoint(raw.slice(offset), true));
  const viewers = everyone.filter(isViewpoint);
  // Comic slots are flattened in cut order. A repeated name may have a different crop in each cut.
  const cutOf = new Map(cuts.flatMap(cut => cut.characters.map(char => [char, cut] as const)));
  const ordinary = takeComicGenerationSlots(everyone.filter(char => !viewers.includes(char)));
  const gazes = new Map<ShotCharacter, ShotCharacter>();
  if (card.look_key) for (const cut of cuts) {
    if (cut.cut_kind === 'cross_section' || !cut.characters.some(char => char.look)) continue;
    const cast = cut.characters.filter(char => ordinary.includes(char) || viewers.includes(char));
    const alone = cast.filter(char => !viewers.includes(char)).length === 1;
    for (const [who, actor] of gazeByActor(cast, viewers, who => comicSlotFraming(who, alone).view)) {
      gazes.set(who, actor);
    }
  }
  const naiSlots = imageBackendKind(nai) === 'nai';
  const povSlots = comicPovSlots(cuts, naiSlots ? comicSlotLimit() - ordinary.length : 0);
  const centers = new Map(povSlots);
  const singlePair = cuts.length === 1 && povSlots.size === 1 && ordinary.length === 1;
  for (const char of ordinary) centers.set(char, singlePair ? viewerCenter(char, {x:0.5, y:0.4}) : actorCenter(char));
  const use_coords = resolveComicUseCoords(card.comic_coords, page.coords,
    [...ordinary, ...povSlots.keys()].map(char => centers.get(char)));
  const slots = cuts.flatMap(cut => {
    const viewer = cut.characters.find(char => povSlots.has(char));
    const others = cut.characters.filter(char => ordinary.includes(char));
    return viewer ? [...others, viewer] : others;
  }).concat(everyone.slice(offset).filter(char => ordinary.includes(char)));
  const resolved = new Map<string, ReturnType<typeof resolveCharacter>>();
  const byName = (name: string) => {
    if (!resolved.has(name)) resolved.set(name, resolveCharacter(name, roster));
    return resolved.get(name) ?? null;
  };
  const storedOf = (char: ShotCharacter) => byName(cleanText(char.name, 200));
  // Resolve outside the cast: a reference follows the most recent outfit without taking a slot or changing counts.
  const references = cuts.map((cut, index) => {
    if (cut.cut_kind !== 'cross_section' || !cut.refs?.length) return [];
    const preceding = cuts.slice(0, index + 1).flatMap(c => c.characters).reverse();
    const matches = new Map<string, NonNullable<ReturnType<typeof byName>>>();
    for (const name of cut.refs) {
      const stored = byName(name);
      if (stored) matches.set(stored.id || stored.name, stored);
    }
    return [...matches].map(([key, stored]) => {
      const actor = preceding.find(char => {
        const match = storedOf(char);
        return match && (match.id || match.name) === key;
      });
      return { stored, actor };
    });
  });
  const minorRef = references.some(group => group.some(ref => characterIsUnderage(ref.stored, ref.actor, underageRules(card))));
  // 최종 관문에 넘길 값 (underage.ts guardPicture): someone drawn as under 18 is on this page, a viewpoint person included.
  const minor = minorRef || [...slots, ...viewers].some(char => characterIsUnderage(storedOf(char), char, underageRules(card)));
  const n = Math.max(1, slots.length);
  // A reflection is an ordinary visible actor. The foreground never adds a person.
  const cast = dedupeShotCharacters(ordinary, roster, 6);
  const personMode = normalizePersonTagMode(card.person_tag_mode, card.auto_person_tags);
  const person = emphasizePersonTags(
    personCountTagsForShot(cast, roster, personMode, null, card.person_tag_solo),
    card.person_tag_weight,
  );
  const [filePos, fileNeg] = extractPreset(await getPrompt('preset_1'));
  const route = args.route || resolveShotRoute(card, nai, { ...shot, kind: 'comic' });
  const active = route.preset as (StylePreset & Record<string, unknown>) | null;
  let stylePos: string;
  let styleNeg: string;
  if (active) {
    stylePos = cleanText(active.positive || active.pos || '');
    styleNeg = cleanText(active.negative || active.neg || '');
  } else {
    stylePos = joinTags(cleanText(card.custom_pos), filePos);
    styleNeg = joinTags(cleanText(card.custom_neg), fileNeg);
  }
  stylePos = stripSpokenBubbleSuppression(stylePos);
  styleNeg = stripComicKomaFromUc(styleNeg);
  const koma = Math.max(1, Math.min(6, Math.floor(Number(page.koma) || slots.length || 1)));
  const location = sceneLocation(page.location || shot.location, shot.place, card.location_tag_weight);
  // Each cut's line, with what the application knows of it: the framing its people are in (a cut whose people carry
  // frames has no `close-up` written by the model any more) and the hands of its viewpoint person.
  const cutLines = cuts.map((cut, index) => {
    const people = cut.characters.filter(char => !viewers.includes(char));
    const framedByField = people.length > 0 && people.every(char => decideFrame(char.frame).decided);
    const views = people.map(char => resolveView(char, { upperCut: cut.cut_kind === 'upperbody' }));
    const said = /close-?up|upper ?body|cowboy shot|full body|lower body/i.test(cut.base);
    const viewer = cut.characters.find(char => viewers.includes(char));
    const visible = frameOf(viewer?.frame);
    const wideViewer = visible && (showsWhole(visible, 'upper') || showsWhole(visible, 'lower'));
    const customCrop = !minor && views.some(view => frameEdit(view, card)?.tags !== undefined);
    const framing = !framedByField || said || wideViewer || customCrop ? '' : views.every(view => view && !frameShowsTorso(view)) ? '2::close-up::'
      : views.every(view => view && !view.parts.has('lower')) ? 'upper body' : '';
    const pov = viewer && !naiSlots ? weightOnlyPov(viewpointMainTags(storedOf(viewer), viewer, card, minor), card.pov_weight) : '';
    const candidates = minor ? [] : (references[index] ?? []).map(({ stored, actor }) =>
      penisTags(resolveCostumeWear(stored, actor?.costume, stored.active_costume).penis_size)).filter(Boolean);
    const detail = candidates.length === 1 ? candidates[0] : '';
    let base = location.withoutSharedTags(overShoulder(cut.base) ? withoutPovTags(cut.base) : cut.base);
    if (detail) base = joinTags(...splitTagTokens(base).filter(tag => !/^penis$/i.test(tag)), detail);
    const female = viewer && femaleViewer(viewer, storedOf(viewer));
    if (female) base = povCutaway(base, visible);
    if (naiSlots) base = withoutPovTags(base, !!viewer);
    return { ...originalCuts[index]!, base: joinTags(framing, flatCamera(base, pov), pov, !naiSlots && female ? "girl's pov" : '') };
  });
  const layout = stripComicStyleWords(cutLines.length
    ? synthesizeLayout(cutLines, card.comic_natural_supplement === true)
    : page.layout || '', card.comic_natural_supplement === true ? 24000 : 4000);
  const comicLead = stripComicPageStyleTags(card.comic_prompt_prefix);
  const comicTrail = stripComicPageStyleTags(card.comic_prompt_suffix);
  const lead = cleanText(card.fixed_prompt_prefix, 8000);
  const trail = cleanText(card.fixed_prompt_suffix, 8000);
  // Author note is comic-LLM instruction only (callComicLlm). NAI main uses prefix/suffix.
  let body = joinTags(
    stylePos,
    location.weighted,
    `${koma}koma`,
    layout,
  );
  // Cut bases come from the LLM, which is told never to write counts — strip
  // them anyway so a disobedient base cannot sneak a global count in.
  body = stripPersonCountTags(body);
  body = joinTags(lead, comicLead, body, comicTrail, trail);
  body = stripComicPageStyleTags(body, card.comic_natural_supplement === true ? 40000 : 8000);
  let main = person ? (body ? `${person}, ${body}` : person) : body;
  const naiaModel = modelToNaia(route.model || nai.model || 'nai-diffusion-5-full');
  if (imageBackendKind(nai) !== 'nightmare' && nai.apply_quality_tags !== false) main += QUALITY_TAGS[naiaModel] || '';
  if (naiSlots) main = withoutPovTags(main, !!viewers.length);
  // A page of the viewpoint person's hands alone has a person in it.
  // Scenery and object cuts already exclude cast. Never turn their absence into a page-wide instruction.
  if (!references.some(group => group.length) && (!cutLines.length || cutLines.some(cut => cut.cut_kind !== 'background' && cut.cut_kind !== 'object'))) {
    main = appendNoHumansWhenNoCast(main, slots.length + viewers.length, card.no_humans_when_no_char);
  }
  if (minorRef) main = withoutExposureTags(main);
  // ╔══════════════════════════════════════════════════════════════════════════╗
  // ║ [여기부터] 절대 빼거나 약하게 바꾸지 말 것: 미성년으로 그려지는 캐릭터가 나오는 만화 페이지의 장면 태그 (underage.ts).
  // ╚══════════════════════════════════════════════════════════════════════════╝
  if (slots.some(char => characterIsUnderage(cleanText(char.name, 200) ? resolveCharacter(cleanText(char.name, 200), roster) : null, char, underageRules(card)))) main = withoutExposureTags(main);
  // ╔══════════════════════════════════════════════════════════════════════════╗
  // ║ [여기까지] 위 코드는 절대 빼거나 약하게 바꾸지 말 것.
  // ╚══════════════════════════════════════════════════════════════════════════╝
  // ╔══════════════════════════════════════════════════════════════════════════╗
  // ║ [여기부터] 절대 빼거나 약하게 바꾸지 말 것: 시점 인물은 캡션이 없어도 이 페이지의 사람이다. 미성년이면 장면 태그에서 노출을 뺀다 (underage.ts).
  // ╚══════════════════════════════════════════════════════════════════════════╝
  if (viewers.some(char => characterIsUnderage(storedOf(char), char, underageRules(card)))) main = withoutExposureTags(main);
  // ╔══════════════════════════════════════════════════════════════════════════╗
  // ║ [여기까지] 위 코드는 절대 빼거나 약하게 바꾸지 말 것.
  // ╚══════════════════════════════════════════════════════════════════════════╝
  const neg = styleNeg;

  const captions: NaiCaption[] = [];
  const charMeta: GenerationCharacter[] = [];
  for (let idx = 0; idx < slots.length; idx++) {
    const char = slots[idx]!;
    const name = cleanText(char.name, 200);
    const stored = name ? resolveCharacter(name, roster) : null;
    const cut = cutOf.get(char);
    const alone = cut?.characters.filter(person => !viewers.includes(person)).length === 1;
    const actor = gazes.get(char) ?? char;
    const viewerPrompt = povSlots.has(char) ? viewpointPrompt(stored, char, card, minor, 'caption') : undefined;
    const prompt = viewerPrompt ? weightOnlyPov(cleanViewerCaption(viewerPrompt.tags), card.pov_weight)
      : joinTags(composeComicSlotCaption(stored, actor, { ...card, alone, beside_minor: minor })) || 'girl';
    const uc = cleanText(char.negative);
    const point = centers.get(char);
    const cx = point?.x ?? (n === 1 ? 0.5 : Math.round((0.1 + (0.8 * idx) / Math.max(1, n - 1)) * 10) / 10);
    const cy = point?.y ?? 0.5;
    const wear = resolveWearState(actor, stored?.wear_state);
    captions.push({ prompt, uc, center_x: cx, center_y: cy,
      ruleContext: { wear: viewerPrompt?.wearOverride ?? layers(stored, actor, wear, card).state, gender: resolveCharacterGender(actor, stored) } });
    charMeta.push({
      wear_state: wear,
      name: stored?.name || name,
      id: cleanText(stored?.id || '', 80) || undefined,
      scope: charRefScopeForStored(stored, args.sessionId || ''),
      prompt,
      uc,
      center_x: cx,
      center_y: cy,
      raw: char,
    });
  }
  if (povSlots.size) main = keepActorPlaceholders(main, slots.map(char => povSlots.has(char)));
  const cfg = resolveComicNaiParams(card, nai, route.preset);
  return {
    ...(imageBackendKind(nai) !== 'nai' ? { main, neg, captions } : insertCharacterPlaceholders(main, neg, captions)),
    minor,
    meta: {
      setup: layout,
      person,
      characters: charMeta,
      paragraph: shot.paragraph,
      complexity: 'dynamic',
    },
    route,
    use_coords,
    cfg,
  };
}

export function isComicShot(shot: TaggedShot | null | undefined): boolean {
  return !(shot && directShot(shot)) && normalizeShotKind(shot?.kind) === 'comic';
}

/**
 * 그림 › 조건 태그 (card.tag_rules, domain/tagging/tag-rules.ts) on the lines about to be sent: every picture of the
 * chat comes through here (a reply's, a comic page, one drawn again), with the main prompt and every caption in hand.
 * Here, and so before the providers' final gate (underage.ts guardPicture): whatever a rule adds is still taken out
 * there for a picture with someone under 18 in it. A rule can also take out the very word that gate reads one by
 * (`drop: loli`), so what the lines said before the rules stands: `minor` only ever turns on here.
 */
function withTagRules(plan: ImageRequest): ImageRequest {
  const rules = getConfig().card?.tag_rules;
  if (plan.asSaved || !rules?.length) return plan;
  const before = [plan.main, ...plan.captions.map(caption => caption.prompt)];
  const ruled = applyTagRules(rules, plan.main, before.slice(1), plan.captions.map(c => c.ruleContext ?? {}));
  if (!ruled.changed) return plan;
  // The body crop rule can reintroduce a head crop after viewer composition.
  const captions = plan.captions.map((caption, i) => {
    const prompt = ruled.captions[i] ?? caption.prompt;
    return { ...caption, prompt: isPovCaption(caption.prompt) ? cleanViewerCaption(prompt) : prompt };
  });
  return {
    ...plan, main: ruled.main, captions, minor: plan.minor || linesSayUnderage(before),
    // A replay sends its own lines over the plan's (they are the same ones): the rules go on those too.
    ...(plan.replay ? { replay: { ...plan.replay, prompt: ruled.main, characters: (plan.replay.characters || []).map((row, i) => (i < captions.length ? { ...row, prompt: captions[i]!.prompt } : row)) } } : {}),
  };
}

/** Runs one generation on the configured backend and returns the bytes and seed. */
export async function generateImage(
  request: ImageRequest,
  shotAspect?: unknown,
  opts?: { useShotAspect?: boolean },
): Promise<GeneratedImage> {
  if(getConfig().card.power===false) throw new Error('Omni Nexus 전원이 꺼져 있어요.');
  if(getConfig().card.illustration_enabled===false) throw new Error('삽화가 꺼져 있어요.');
  const ruled = withTagRules(request);
  // Rule metadata belongs to the shot, never to a provider or its replay payload.
  const plan = { ...ruled, captions: ruled.captions.map(({ ruleContext, ...caption }) => caption) };
  const nai: NaiSettings = getConfig().nai;
  const dims = plan.width && plan.height
    ? { width: clampNaiDim(plan.width, 832), height: clampNaiDim(plan.height, 1216), aspect: 'settings' as const }
    : canvasDimsForShot(
      shotAspect,
      nai,
      Boolean(getConfig().card?.auto_aspect),
      Boolean(opts?.useShotAspect),
    );
  // Both providers type their cast as `ShotCharacter`, which requires a `name`;
  // captions carry none and only the four caption fields are ever read.
  const characters = plan.captions as unknown as ShotCharacter[];
  const resolvedSeed = resolveGenerationSeed(plan.seed, nai.seed);
  const routeModelEarly = cleanText(plan.model) || nai.model || 'nai-diffusion-4-5-full';
  const routeFamily = isNaiV5(routeModelEarly) ? 'v5' : 'v4';
  // A viewer keeps their gallery identity, but a portrait reference would
  // bring their face into the frame. Saved recipes can lack the raw shot.
  const refCast = (plan.characters || []).filter((one, i) => {
    const raw = (one as Partial<GenerationCharacter>).raw;
    return raw ? !liteViewer(raw) : !isPovCaption((one as Partial<GenerationCharacter>).prompt || plan.captions[i]?.prompt);
  });
  if (imageBackendKind(nai) !== 'nai') {
    const card = getConfig().card;
    const active = plan.preset ?? (card.presets || []).find(p => p.id === card.active_preset_id);
    const markers = String(active?.positive || '').match(/@ch\d+@/g) || [];
    const sourceMain = plan.replay ? plan.main.replace(/@ch\d+@/g, '') : plan.main;
    const taggedMain = /@ch\d+@/.test(sourceMain) ? sourceMain : joinTags(sourceMain, ...markers);
    const phoneBackend = imageBackendKind(nai) === 'nightmare';
    const comfyPlan = phoneBackend ? { main: taggedMain, neg: plan.neg, captions: plan.captions }
      : insertCharacterPlaceholders(taggedMain, plan.neg, plan.captions, true);
    const naiSized = {
      ...nai,
      width: dims.width,
      height: dims.height,
      seed: resolvedSeed,
      steps: plan.cfg?.steps ?? naiStepsForFamily(nai, routeFamily),
      sampler: plan.cfg?.sampler ?? naiSamplerForFamily(nai, routeFamily),
      cfg_scale: plan.cfg?.cfg_scale ?? nai.cfg_scale,
      cfg_rescale: plan.cfg?.cfg_rescale ?? nai.cfg_rescale,
      noise_schedule: plan.cfg?.scheduler ?? nai.noise_schedule,
    };
    const comfyRecipe = (seed: number) => ({prompt:plan.main,negative_prompt:plan.neg,
      width:dims.width,height:dims.height,seed,steps:naiSized.steps,
      cfg_scale:Number(naiSized.cfg_scale),cfg_rescale:Number(naiSized.cfg_rescale || 0),
      sampler:naiSized.sampler,scheduler:String(naiSized.noise_schedule || 'native'),model:routeModelEarly,
      var_plus:false,use_coords:Boolean(plan.use_coords),characters});
    const [comfyBytes, comfySeed, phone] = await generateViaComfy(
      naiSized,
      comfyPlan.main,
      comfyPlan.neg,
      comfyPlan.captions as unknown as ShotCharacter[],
      { minor: plan.minor },
      // Every picture the workflow asks for, the one for [[ref]] among them (comfy-images.ts).
      null,
      imageBackendKind(nai) === 'comfy' ? await comfyRegionImageSources(nai, plan, active?.id) : {},
      // ComfyUI writes this into the file it saves, so that file can be kept exactly as delivered (원본으로 저장).
      { phoneReferences: phoneBackend ? nightmareSources(nai, { characters: refCast, sourceCharacterId: plan.sourceCharacterId }, active?.id) : undefined,
        useCoords: Boolean(plan.use_coords), webp: { quality: card.image_webp_quality, lossless: card.image_webp_lossless }, pngInfo: seed => ({ [COMFY_PNGINFO_KEY]: storedGenerationImageData({ version: 1, recipe: comfyRecipe(seed),
        characters: (plan.characters || []).map(c => ({ scope: String(c.scope || ''), id: String(c.id || ''), name: String(c.name || '') })),
        generatedAt: Date.now() }) }) },
    );
    const recipe = comfyRecipe(comfySeed);
    // A phone flow can own its scheduler. Empty strings make the saved shot
    // unreadable by the tag editor even when all the tags survived.
    if (phone) Object.assign(recipe, phone, {
      cfg_rescale: 0, sampler: phone.sampler || 'auto', scheduler: phone.sampler || 'auto',
      characters: characters.map(c => ({ ...c, uc:c.uc ?? '', center_x:c.center_x ?? 0.5, center_y:c.center_y ?? 0.5 })),
    });
    return { bytes: comfyBytes, seed: comfySeed, recipe };
  }
  const routePreset = plan.preset ?? null;

  const routeModel = routeModelEarly;
  const token = cleanText(plan.token)
    || tokensForFamily(nai, routeFamily)[0]
    || cleanText(nai.api_key);
  if (!token) throw new Error('NAI api_key가 설정되지 않았습니다.');
  const characterRefs: CharacterReference[] = [];
  // V5 takes a reference cut to about a megapixel at its own shape; V4.5 one padded onto one of three canvases.
  const refShape = isNaiV5(routeModel) ? 'bucket' as const : 'canvas' as const;
  const refMode = cleanText(nai.image_reference || 'none').toLowerCase();
  // 닮게 할 것 all off ('none') is 안 씀: no picture is read or sent.
  if (!['', 'none', 'off', 'false', '0'].includes(refMode) && !isReferenceNone(nai.image_reference_type)) {
    const refBytes = await getReferenceImageBytes();
    if (refBytes) {
      const refType = normalizeReferenceType(nai.image_reference_type);
      let strength = Number(nai.image_reference_strength ?? 0.6);
      let fidelity = Number(nai.image_reference_fidelity ?? 1.0);
      if (Number.isNaN(strength)) strength = 0.6;
      if (Number.isNaN(fidelity)) fidelity = 1.0;
      try {
        characterRefs.push({
          image: await prepareDirectorReferenceWebp(refBytes, 0.5, refShape),
          type: refType,
          // The payload stops it at what the model takes (1 on V4.5, 5 on V5).
          strength: Math.max(0, Math.min(5, strength)),
          fidelity: Math.max(0, Math.min(1, fidelity)),
        });
      } catch (err) {
        dbg('nai.ref.prepare_fail', { message: String((err as Error)?.message || err) }, 'warn');
      }
    }
  }
  // Active style preset may override CFG; preset vibe image replaces NAI vibe when set.
  const card = getConfig().card;
  const charRefMode = effectiveCharacterReferenceMode(routeModel, card.char_ref_mode);
  const activePreset = (routePreset || pickPresetForFamily(card, routeFamily)) as StylePreset | null;
  const presetId = cleanText(activePreset?.id || card.active_preset_id, 120);
  const cfgParams = resolveGenerationCfgParams(
    {
      ...nai,
      steps: naiStepsForFamily(nai, routeFamily),
      sampler: naiSamplerForFamily(nai, routeFamily),
    },
    activePreset,
  );
  if (plan.cfg) {
    if (plan.cfg.cfg_scale != null) cfgParams.cfg_scale = plan.cfg.cfg_scale;
    if (plan.cfg.cfg_rescale != null) cfgParams.cfg_rescale = plan.cfg.cfg_rescale;
    if (plan.cfg.steps != null) cfgParams.steps = plan.cfg.steps;
    if (plan.cfg.sampler) cfgParams.sampler = plan.cfg.sampler;
    if (plan.cfg.scheduler) cfgParams.scheduler = plan.cfg.scheduler;
  }

  const vibes: VibeReference[] = [];
  let charRefStrength = Number(card.char_ref_strength ?? 0.6);
  let charRefFidelity = Number(card.char_ref_fidelity ?? 1);
  if (Number.isNaN(charRefStrength)) charRefStrength = 0.6;
  if (Number.isNaN(charRefFidelity)) charRefFidelity = 1;
  charRefStrength = Math.max(0.01, Math.min(5, charRefStrength));
  charRefFidelity = Math.max(0.01, Math.min(1, charRefFidelity));
  // What each of the cast wears in this shot decides which stored picture is theirs (a costume may have its own).
  const wornBy = (cid: string, scope: string): unknown => (refCast as Partial<GenerationCharacter>[]).find(one => one.id === cid && one.scope === scope)?.raw?.costume;
  // Each of the cast is drawn after their picture as they say (캐릭터 › 이 캐릭터만: 정밀 참고 · Vibe · 안 씀), else as
  // 닮게 그리기 says; what the model cannot take goes (V5 has no Vibe). A character's own choice works with 닮게 그리기 off.
  const picked: Array<{ cid: string; scope: string; mode: 'image' | 'vibe'; choice: NonNullable<Awaited<ReturnType<typeof charRefChoice>>> }> = [];
  // Who of the cast is drawn after a picture and who is not, and why: said once per picture in 기록, so "only one of
  // them looked like themselves" can be read off the log (no id in the roster, no picture, switched off, unreadable).
  const refLog: string[] = [];
  // The bot whose chat this is: where a shared person's namesake would be (the shot's own bot, else a chat row's roster).
  const botOfCast = cleanText(plan.sourceCharacterId || ((plan.characters || []) as Array<{ scope?: string }>).map(one => normalizeCharRefScope(one?.scope)).find(sc => sc && sc !== GLOBAL_SCOPE) || '', 200);
  const nameOf = (cid: string): string => cleanText(((plan.characters || []) as Array<{ id?: string; name?: string }>).find(one => one.id === cid)?.name || cid, 40);
  for (const one of (plan.characters || []) as Array<{ id?: string; scope?: string; name?: string }>) if (!cleanText(one?.id) || !cleanText(one?.scope)) refLog.push(`${cleanText(one?.name, 40) || '?'}: 캐릭터 목록의 이름 · 별칭과 안 맞음`);
  for (const { id: cid, scope } of characterReferenceCandidates(refCast)) {
    // The copy drawn from, else the same person on the other roster (the chat's or the shared one: castRefChoice).
    const choice = await castRefChoice(scope, cid, nameOf(cid), botOfCast, wornBy(cid, scope)).catch(() => null);
    const mode = choice ? effectiveCharacterReferenceMode(routeModel, choice.use || charRefMode) : 'off';
    if (choice && mode !== 'off') picked.push({ cid, scope, mode, choice });
    // Said in the settings' words: which switch, which roster, which costume (or the mode: Vibe has no place on V5).
    else refLog.push(`${nameOf(cid)}: ${choice ? `이 모델에선 안 씀(${choice.use || charRefMode || '설정'})` : await charRefWhyNot(scope, cid, wornBy(cid, scope)).catch(() => '알 수 없음')}`);
  }
  for (const { cid, scope, choice } of picked.filter(one => one.mode === 'image' && !isReferenceNone(card.char_ref_image_type))) {
    {
      // The costume's picture first; unreadable, the character's 대표 그림 (it was skipped outright before).
      const bytes = await getCharRefAssetBytes(choice.hash) || (choice.alt ? await getCharRefAssetBytes(choice.alt) : null);
      if (!bytes) { refLog.push(`${nameOf(cid)}: 그림을 읽지 못함`); continue; }
      const refType = normalizeReferenceType(card.char_ref_image_type);
      try {
        characterRefs.push({
          image: await prepareDirectorReferenceWebp(bytes, 0.5, refShape),
          type: refType,
          strength: choice.strength ?? charRefStrength,
          fidelity: choice.fidelity ?? charRefFidelity,
        });
        refLog.push(`${nameOf(cid)}: 정밀 참고`);
      } catch (err) {
        refLog.push(`${nameOf(cid)}: 그림을 고치지 못함`);
        dbg(
          'nai.char_ref.prepare_fail',
          { message: String((err as Error)?.message || err), character_id: cid, scope },
          'warn',
        );
      }
    }
  }

  // NAI5 has no Vibe Transfer: a style's own picture (stored as its vibe image, 2.0's 그림체 그림) goes as a Precise
  // Reference of the art style instead, so a NAI5 style is not left without it.
  if (isNaiV5(routeModel) && presetId) {
    const own = await getPresetVibeTransfer(presetId).catch(() => null);
    if (own?.png && own.png.byteLength > 0) {
      let strength = Number(nai.vibe_transfer_strength ?? 0.6);
      let fidelity = Number(own.information_extracted ?? 1);
      if (Number.isNaN(strength)) strength = 0.6;
      if (Number.isNaN(fidelity)) fidelity = 1;
      try {
        characterRefs.push({
          image: await prepareDirectorReferenceWebp(own.png, 0.5, refShape),
          type: 'style',
          strength: Math.max(0.01, Math.min(5, strength)),
          fidelity: Math.max(0.01, Math.min(1, fidelity)),
        });
      } catch (err) {
        dbg('nai.preset_ref.prepare_fail', { message: String((err as Error)?.message || err), preset_id: presetId }, 'warn');
      }
    }
  }

  // Precise Reference and Vibe Transfer cannot be combined. Decide only after
  // collecting actual refs so an empty image-mode cast keeps shared vibes.
  // Encode only on models that accept vibe (V4 / V3) — V5 must not call encode-vibe.
  const naiModel = modelToNaia(routeModel);
  const encodeModel = resolveModel(naiModel);
  if (shouldPrepareSharedVibe(characterRefs.length) && supportsVibeTransfer(naiModel)) {
    try {
      let vibeRow = presetId ? await ensurePresetVibeEncoded(presetId, encodeModel) : null;
      if (!vibeRow) {
        const vibeMode = cleanText(nai.vibe_transfer || 'none').toLowerCase();
        if (!['', 'none', 'off', 'false', '0'].includes(vibeMode)) {
          vibeRow = await ensureVibeEncoded(encodeModel);
        }
      }
      if (vibeRow?.encoded) {
        let strength = Number(nai.vibe_transfer_strength ?? 0.6);
        let ie = Number(nai.vibe_transfer_information_extracted ?? vibeRow.information_extracted ?? 1.0);
        if (Number.isNaN(strength)) strength = 0.6;
        if (Number.isNaN(ie)) ie = 1.0;
        vibes.push({
          encoded: vibeRow.encoded,
          strength: Math.max(0, Math.min(1, strength)),
          information_extracted: Math.max(0, Math.min(1, ie)),
        });
      }
    } catch (err) {
      dbg('nai.vibe.encode_fail', {
        message: String((err as Error)?.message || err),
        encode_model: encodeModel,
        generate_model: resolveModel(routeModel),
      }, 'warn');
    }
  }

  if (shouldPrepareSharedVibe(characterRefs.length) && supportsVibeTransfer(naiModel)) {
    for (const { cid, scope, choice } of picked.filter(one => one.mode === 'vibe')) {
      try {
        const fidelity = choice.fidelity ?? charRefFidelity;
        const row = await ensureCharRefVibeEncoded(scope, cid, fidelity, encodeModel, choice.hash);
        if (!row?.encoded) continue;
        vibes.push({
          encoded: row.encoded,
          // A vibe's strength stops at 1.
          strength: Math.min(1, choice.strength ?? charRefStrength),
          information_extracted: fidelity,
        });
      } catch (err) {
        dbg('nai.vibe.char_ref_encode_fail', {
          message: String((err as Error)?.message || err),
          character_id: cid,
          encode_model: encodeModel,
        }, 'warn');
      }
    }
  }

  // Official NAI: Precise Reference and Vibe Transfer cannot be combined.
  // Prefer director refs when both would be present (global/preset vibe + image mode).
  if (characterRefs.length && vibes.length) {
    dbg('nai.ref.drop_vibes', {
      message: `Precise Reference ${characterRefs.length}개 — 동시 vibe ${vibes.length}개 제외`,
      focus: true,
    });
    vibes.length = 0;
  }

  if (refLog.length || characterRefs.length) dbg('nai.char_ref.cast', { message: `참고 그림 ${characterRefs.length}장 · ${refLog.join(' · ')}`.slice(0, 230) });
  if (characterRefs.length && !supportsDirectorReference(naiModel)) {
    dbg('nai.ref.drop_director', {
      message: `이 모델은 Precise Reference를 아직 안 받음 · ${characterRefs.length}개 제외`,
      focus: true,
    });
    characterRefs.length = 0;
  }
  if (vibes.length && !supportsVibeTransfer(naiModel)) {
    dbg('nai.ref.drop_vibes', {
      message: `이 모델은 Vibe Transfer를 아직 안 받음 · ${vibes.length}개 제외`,
      focus: true,
    });
    vibes.length = 0;
  }

  const req: T2iRequest = {
    prompt: plan.main,
    negative_prompt: plan.neg,
    width: dims.width,
    height: dims.height,
    seed: resolvedSeed,
    steps: cfgParams.steps,
    cfg_scale: cfgParams.cfg_scale,
    cfg_rescale: cfgParams.cfg_rescale,
    sampler: cfgParams.sampler,
    scheduler: cfgParams.scheduler,
    model: modelForRequest(routeModel),
    use_coords: Boolean(plan.use_coords),
    var_plus: Boolean(nai.variety_plus),
    characters,
    ...plan.replay,
    character_refs: characterRefs,
    vibes,
  };
  // SDXL식 강조: NAI 전송 직전에만 N::/{}/[] → () 가중치로 변환.
  // plan.main/neg와 저장 카드는 domain 형태 그대로 둔다.
  if (nai.sdxl_emphasis === true) {
    req.prompt = naiToComfyEmphasis(req.prompt);
    req.negative_prompt = naiToComfyEmphasis(req.negative_prompt);
    req.characters = (req.characters || []).map((c) => ({
      ...c,
      prompt: naiToComfyEmphasis((c as { prompt?: unknown }).prompt),
      uc: naiToComfyEmphasis((c as { uc?: unknown }).uc || ''),
    }));
  }
  dbg('nai.generate.dims', {
    message: `${req.width}x${req.height} · ${resolveModel(routeModel)}`,
    model: resolveModel(routeModel),
    family: routeFamily,
    char_ref: charRefMode,
    encode_model: encodeModel,
    vibe_count: vibes.length,
    aspect: dims.aspect,
    auto_aspect: Boolean(getConfig().card?.auto_aspect) || Boolean(opts?.useShotAspect),
    steps: req.steps,
    focus: true,
  });
  if (!req.seed) req.seed = Math.floor(Math.random() * 4294967295) || 1;
  const apiUrl = cleanText(nai.request_url) || API_URL;
  // `generateT2i` serialises NovelAI generations internally.
  const result = await generateT2i(token, req, apiUrl, { minor: plan.minor }, { timeoutMs: 90000 });
  const {character_refs: _refs, vibes: _vibes, ...recipe} = req;
  return { bytes: result.raw_bytes, seed: req.seed || 0, recipe };
}

/**
 * 원본으로 저장. A NAI PNG carries its own recipe, so a reroll still replays it. A ComfyUI
 * file carries only its workflow, so its recipe travels as Omni data: ComfyUI writes it
 * into the file itself (the request's extra_pnginfo), else it is added on storing
 * (`comfyOriginal`). Either way the pixels are the ones ComfyUI delivered.
 */
export function keepsOriginalPng(): boolean {
  const card = getConfig().card;
  // ComfyUI's file is always kept as delivered: its workflow already chose the format and quality
  // ([[webp_quality]], [[webp_lossless]]), and encoding it again here would only lose from that.
  return comfyOriginal() || card.image_png_original === true || card.image_png_bake === true;
}
/** The kept original is ComfyUI's: it must hold Omni's data, having no recipe of its own. */
export function comfyOriginal(): boolean {
  return imageBackendKind(getConfig().nai) !== 'nai';
}

/** 박제는 PNG 원본: the PNG is stored and baked as delivered; only the chat preview is a WebP. */
export function previewsWebp(): boolean {
  // A ComfyUI PNG is previewed light as well; its WebP is the preview as it is.
  return comfyOriginal() || (getConfig().card.image_png_bake === true && keepsOriginalPng());
}

/** 메타데이터 쓰기 off, for NAI only, for the same reason: ComfyUI has no stealth alpha. */
export function omitsImageData(): boolean {
  return getConfig().card.image_webp_metadata === false && imageBackendKind(getConfig().nai) === 'nai';
}

/** Replay image prompts/settings, with only the seed and current reference inputs changed. */
export async function generateFromNaiReplay(req: T2iRequest, cast: Array<{id?:string;scope?:string;name?:string}> = [], opts: { asSaved?: boolean; contexts?: RuleContext[] } = {}): Promise<GeneratedImage> {
  if (!cleanText(req.model)) throw new Error('이미지 메타에 모델이 없습니다.');
  return generateImage({
    main:req.prompt, neg:req.negative_prompt,
    captions:(req.characters || []).map((c,i)=>({ruleContext:opts.contexts?.[i],prompt:c.prompt || '',uc:c.uc || '',center_x:Number(c.center_x ?? 0.5),center_y:Number(c.center_y ?? 0.5)})), characters:cast,
    width:req.width, height:req.height, seed:req.seed, model:req.model, use_coords:req.use_coords,
    cfg:{steps:req.steps,cfg_scale:req.cfg_scale,cfg_rescale:req.cfg_rescale,sampler:req.sampler,scheduler:req.scheduler},
    replay:req,
    ...(opts.asSaved ? { asSaved: true } : {}),
    // A picture drawn again from its saved prompt: who is in it is read from its cast, as they are now. (A cast that
    // cannot be read: the gate still goes by what the lines say.)
    minor: await castHasMinor(cast),
  });
}

/** The location record for a freshly generated image. */
export function buildImageLocation({
  imageId,
  sessionId,
  request,
  shotIndex,
  paragraph,
  yPercent,
  line = null,
  contentHash = '',
}: LocationArgs): ImageLocation {
  const lineN = Math.floor(Number(line));
  return {
    version: 1,
    image_id: cleanText(imageId, 80),
    session_id: cleanText(sessionId, 200),
    unified_session_id: cleanText(request.unified_session_id || '', 200),
    character_id: cleanText(request.character_id || '', 200),
    character_name: cleanText(request.character_name || '', 200),
    chat_id: cleanText(request.chat_id || '', 200),
    chat_name: cleanText(request.chat_name || '', 200),
    char_index: toInt(request.char_index, -1),
    chat_index: toInt(request.chat_index, -1),
    message_index: toInt(request.message_index, -1),
    message_role: cleanText(request.message_role || request.role || '', 40).toLowerCase(),
    shot_index: toInt(shotIndex, 0),
    paragraph: toInt(paragraph, 0),
    y_percent: yPercent,
    line: Number.isFinite(lineN) && lineN >= 1 ? lineN : null,
    content_hash: cleanText(contentHash || request.content_hash || '', 128),
    ...(() => {
      const host = cleanText(
        request.host_message_id || request.hostMessageId || '',
        160,
      );
      return host ? { host_message_id: host } : {};
    })(),
  };
}

export async function readImageLocation(imageId: string): Promise<Record<string, unknown>> {
  // Metadata-only: this runs once per row when a gallery is listed, so it must not
  // pull the pixels in with it. See `imageLocation` in storage/stores.
  return imageLocation(imageId);
}

export async function locateBakedImage(imageId: string): Promise<Record<string, unknown>> {
  const location = await imageLocation(imageId);
  return await findAssetMessage(imageId, location) || {...location, message_index:-1, content_hash:''};
}

export async function writeImageLocation(imageId: string, location: unknown): Promise<void> {
  const loc = (location || {}) as Record<string, unknown>;
  await putImageLocation(cleanText(imageId, 80), {
    ...loc,
    version: Number(loc.version || 1),
    image_id: cleanText(imageId, 80),
  });
}

/** Location fields for a card response, filling gaps from the card's own meta. */
export async function locationFieldsForCard(imageId: string, meta: unknown = {}): Promise<CardLocationFields> {
  return locationFieldsFrom(imageId, meta, await readImageLocation(imageId));
}

/**
 * The same mapping with the sidecar already in hand.
 *
 * Listings need the raw sidecar as well as these fields, and reading it twice per
 * row is a lookup per card for nothing.
 */
export function locationFieldsFrom(
  imageId: string,
  meta: unknown,
  loc: Record<string, unknown>,
): CardLocationFields {
  const base = (typeof meta === 'object' && meta ? meta : {}) as Record<string, unknown>;
  let yPercent: unknown = loc.y_percent;
  if (yPercent == null) yPercent = base.y_percent ?? base.anchor_percent ?? base.read_percent;
  const hasLoc = Object.keys(loc).length > 0;
  const storageKey = IMAGE_KEY(cleanText(imageId, 80));
  return {
    character_id: cleanText(loc.character_id || base.character_id || '', 200),
    chat_id: cleanText(loc.chat_id || base.chat_id || '', 200),
    character_name: cleanText(loc.character_name || base.character_name || '', 200),
    chat_name: cleanText(loc.chat_name || base.chat_name || '', 200),
    char_index: toInt(loc.char_index ?? base.char_index, -1),
    chat_index: toInt(loc.chat_index ?? base.chat_index, -1),
    message_index: toInt('message_index' in loc ? loc.message_index : base.message_index, -1),
    message_role: cleanText(loc.message_role || base.message_role || '', 40).toLowerCase(),
    shot_index: toInt(loc.shot_index, -1),
    paragraph: toInt('paragraph' in loc ? loc.paragraph : base.paragraph, 0),
    y_percent: toOptionalFloat(yPercent),
    line: (() => {
      const n = Math.floor(Number(loc.line ?? base.line));
      return Number.isFinite(n) && n >= 1 ? n : null;
    })(),
    content_hash: resolveStoredContentHash(loc, base),
    ...(() => {
      const host = cleanText(loc.host_message_id || base.host_message_id || '', 160);
      return host ? { host_message_id: host } : {};
    })(),
    assistant_preview: cleanText(loc.assistant_preview || base.assistant_preview || '', ASSISTANT_PREVIEW_LIMIT),
    unified_session_id: cleanText(loc.unified_session_id || base.unified_session_id || '', 200),
    // UI-compat field: was a sidecar .json path; now an IndexedDB key ref.
    location_file: hasLoc ? `idb:${storageKey}` : '',
    storage: 'indexeddb',
    storage_key: storageKey,
  };
}

/** Merges a card's stored meta with its location into the meta the card row keeps. */
export function cardMetaFromLocation(meta: unknown, location: unknown, pngBytes = 0): Record<string, unknown> {
  const base = (typeof meta === 'object' && meta ? { ...meta } : {}) as Record<string, unknown>;
  const loc = (location || {}) as Record<string, unknown>;
  return {
    ...base,
    character_id: cleanText(loc.character_id || base.character_id || '', 200),
    chat_id: cleanText(loc.chat_id || base.chat_id || '', 200),
    character_name: cleanText(loc.character_name || base.character_name || '', 200),
    chat_name: cleanText(loc.chat_name || base.chat_name || '', 200),
    char_index: toInt(loc.char_index ?? base.char_index, -1),
    chat_index: toInt(loc.chat_index ?? base.chat_index, -1),
    message_index: toInt(loc.message_index ?? base.message_index, -1),
    message_role: cleanText(loc.message_role || base.message_role || '', 40).toLowerCase(),
    content_hash: cleanText(loc.content_hash || base.content_hash || '', 128),
    ...(() => {
      const host = cleanText(loc.host_message_id || base.host_message_id || '', 160);
      return host ? { host_message_id: host } : {};
    })(),
    assistant_preview: cleanText(loc.assistant_preview || base.assistant_preview || '', ASSISTANT_PREVIEW_LIMIT),
    unified_session_id: cleanText(loc.unified_session_id || base.unified_session_id || '', 200),
    y_percent: toOptionalFloat(loc.y_percent ?? base.y_percent),
    line: (() => {
      const n = Math.floor(Number(loc.line ?? base.line));
      return Number.isFinite(n) && n >= 1 ? n : null;
    })(),
    storage: 'indexeddb',
    // Empty when the location carries no image_id — 1.x emitted the bare prefix
    // here too, and the explorer treats it as "no blob key" rather than a miss.
    storage_key: IMAGE_KEY(cleanText(loc.image_id || '', 80)),
    png_bytes: Number(pngBytes) || 0,
  };
}
