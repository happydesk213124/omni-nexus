import { normalizeStreamSettings } from './stream-settings';
import { webpQualityPercent } from '../domain/nai/image-output';
import { sanitizeForExport } from '../core/util/export-secrets';
/** Settings migration + export/import. Pure: no storage, no I/O. */

import type { FocusCharacterMode, FocusPromptMode, ReverseBarMode } from '../core/types.ts';
import { cleanText } from '../core/util/text.ts';
import { parseStreamKeywords } from '../domain/prompt/stream-keywords.ts';
import { normalizeLlmRolesSettings } from '../domain/llm/roles.ts';
import { normalizeGuardrailPreset } from '../domain/llm/guardrail-preset';
import { naiStepsForFamily, normalizeNaiSampler, optionalNaiSampler } from '../domain/nai/samplers.ts';
import { normalizeComicCoordsMode } from '../domain/comic/coords.ts';
import { noteWordingKey } from '../domain/tagging/author-note-presets';
import allComic from './settings-preset-all-comic.json';
import defaultSettings from './default-settings.json';
import { normalizePovRatio, normalizePovWeight } from '../domain/character/pov-share.ts';
import { comicGenOn } from '../domain/comic/kind.ts';
import { normalizeComicAspect } from '../domain/comic/aspect.ts';
import { normalizeComicGenRatio, normalizeComicLlmBatch, normalizeComicMaxPages, normalizeComicSchedule } from '../domain/comic/params.ts';
import { normalizeInlineChatTextSide } from '../domain/inline-chat.ts';
import { streamLineImageLimits } from '../domain/prompt/stream-lines';
import { normalizeInlineMsgActions } from '../domain/inline-msg-actions.ts';
import { normalizeImagePressInspect, normalizeToastAnchor } from '../domain/toast-press.ts';
import { normalizeLocationWeight } from '../domain/prompt/location-weight';
import { speechBubbleWeight } from '../domain/nai/speech';
import { isReferenceNone, normalizeReferenceType, REFERENCE_NONE } from '../domain/nai/reference';
import { normalizeFrameEdits } from '../domain/character/frame-settings';
import { migrateTagRules, TAG_RULES_VERSION } from '../domain/tagging/tag-rules';

/** NovelAI base natural-language mode (replaces the old boolean toggle). */
export type NaturalBaseMode = 'off' | 'short' | 'detailed';

export type { FocusCharacterMode, FocusPromptMode, ReverseBarMode };

const FOCUS_CHARACTER_MODES = new Set<FocusCharacterMode>(['off', 'female', 'male', 'auto']);
const FOCUS_PROMPT_MODES = new Set<FocusPromptMode>(['default', 'strong', 'always', 'manual']);

export function normalizeAutoReplyCharLimit(value: unknown): number {
  const limit = value == null || String(value).trim() === '' ? 500 : Number(value);
  return Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 500;
}

export function normalizeAutoReplyCharLimitEnabled(value: unknown): boolean {
  return value === true || value === 'true' || value === 1 || value === '1' || value === 'on';
}

/** Clamp card.focus_weight to 0–5, one decimal (missing/NaN → 2). */
export function normalizeFocusWeight(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 2;
  return Math.max(0, Math.min(5, Math.round(n * 10) / 10));
}

/** Normalize `card.focus_prompt`. Missing/unknown → `default`. */
export function normalizeFocusPromptMode(value: unknown): FocusPromptMode {
  const s = String(value ?? '').toLowerCase().trim();
  if (s === 'stronger' || s === 'hard' || s === 'push') return 'strong';
  if (s === 'force' || s === 'forced' || s === 'must' || s === 'required') return 'always';
  if (s === 'code' || s === 'gender' || s === 'auto_gender') return 'manual';
  if (FOCUS_PROMPT_MODES.has(s as FocusPromptMode)) return s as FocusPromptMode;
  return 'default';
}

/** Normalize `card.focus_character`. Missing/unknown → `off`. */
export function normalizeFocusCharacterMode(value: unknown): FocusCharacterMode {
  if (value === false || value === 'false' || value === 0 || value === '0' || value === 'none') return 'off';
  if (value === true || value === 'true' || value === 1 || value === '1' || value === 'on') return 'auto';
  const s = String(value ?? '').toLowerCase().trim();
  if (s === 'woman' || s === 'women' || s === 'girl' || s === 'girls') return 'female';
  if (s === 'man' || s === 'men' || s === 'boy' || s === 'boys') return 'male';
  if (s === 'llm' || s === 'any' || s === 'free') return 'auto';
  if (FOCUS_CHARACTER_MODES.has(s as FocusCharacterMode)) return s as FocusCharacterMode;
  return 'off';
}

/** How matched Risu asset NAI tags are fed to the tagger. */
export type AssetNaiTagsMode = 'off' | 'inline' | 'prepass';

/** Role-swap option bar (replaces the old boolean toggle). Missing/unknown → `off`. */
const REVERSE_BAR_MODES = new Set<ReverseBarMode>(['off', 'memo', 'authority']);

/**
 * Normalize `card.llm_reverse_bar` from the legacy boolean toggle.
 * Legacy `true` (role-lock trick on) → `authority`, preserving behaviour;
 * `false`/missing/unknown → `off`.
 */
export function normalizeReverseBarMode(value: unknown): ReverseBarMode {
  if (value === true || value === 'true' || value === 1 || value === '1' || value === 'on') return 'authority';
  if (typeof value === 'string' && REVERSE_BAR_MODES.has(value.toLowerCase().trim() as ReverseBarMode)) {
    return value.toLowerCase().trim() as ReverseBarMode;
  }
  return 'off';
}

const NATURAL_BASE_MODES = new Set<NaturalBaseMode>(['off', 'short', 'detailed']);
const ASSET_NAI_TAGS_MODES = new Set<AssetNaiTagsMode>(['off', 'inline', 'prepass']);

/** Clamp card.person_tag_weight to 0–5 (missing/NaN → 3). */
export function normalizePersonTagWeight(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 3;
  return Math.max(0, Math.min(5, Math.round(n)));
}

/**
 * Normalize `card.asset_nai_tags` from legacy booleans / unknown strings.
 * Legacy true / `prepass_vision` → `prepass` (vision-on-looks-LLM was removed).
 */
export function normalizeAssetNaiTagsMode(value: unknown): AssetNaiTagsMode {
  if (value === true || value === 'true' || value === 1 || value === '1' || value === 'on') {
    return 'prepass';
  }
  if (
    value === false
    || value === 'false'
    || value === 0
    || value === '0'
    || value === 'off'
    || value === 'none'
    || value == null
    || value === ''
  ) {
    return 'off';
  }
  const s = String(value).toLowerCase().trim();
  if (s === 'legacy' || s === 'together' || s === 'single') return 'inline';
  if (s === 'split' || s === 'looks') return 'prepass';
  if (s === 'vision' || s === 'split_vision' || s === 'prepass+vision' || s === 'prepass_vision') return 'prepass';
  if (ASSET_NAI_TAGS_MODES.has(s as AssetNaiTagsMode)) return s as AssetNaiTagsMode;
  return 'off';
}

export type MessageSelectGesture = 'single' | 'double' | 'context' | 'longpress';

/** Normalize `card.message_select_gesture`. Missing/unknown → `single`. */
export function normalizeMessageSelectGesture(value: unknown): MessageSelectGesture {
  const v = String(value ?? '').toLowerCase().trim();
  if (v === 'double' || v === 'dbl' || v === '2' || v === 'dblclick') return 'double';
  if (v === 'context' || v === 'right' || v === 'contextmenu' || v === 'rightclick') return 'context';
  if (v === 'longpress' || v === 'long' || v === 'press' || v === 'hold') return 'longpress';
  return 'single';
}

/**
 * Normalize `card.natural_base` from legacy booleans / unknown strings.
 * Missing or unknown → `short` (matches the old default of `true`).
 */
export function normalizeNaturalBaseMode(value: unknown): NaturalBaseMode {
  if (value === false || value === 'false' || value === 'off' || value === 'none') return 'off';
  if (value === true || value === 'true' || value === 'on') return 'short';
  if (value === 'detailed' || value === 'detail') return 'detailed';
  if (value === 'supplement' || value === 'supp') return 'detailed';
  if (typeof value === 'string' && NATURAL_BASE_MODES.has(value as NaturalBaseMode)) {
    return value as NaturalBaseMode;
  }
  return 'short';
}

/** What `migrateSettings` guarantees on the way out — everything else stays as found. */
export interface MigratedSettings {
  card: Record<string, unknown>;
  settings_schema_version: number;
  [key: string]: unknown;
}

/**
 * JSON round trip on purpose: it drops functions, symbols and `undefined`, which
 * is what keeps a live settings object safe to hand to `JSON.stringify` later.
 */
const jsonClone = <T>(value: T): T => JSON.parse(JSON.stringify(value ?? {})) as T;

/** Drop in-memory preset/NAI preview data URLs. They are rebuilt on GET, not stored. */
export function stripEphemeralPreviewUrls(settings: unknown): void {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return;
  const s = settings as Record<string, unknown>;
  const card = s.card && typeof s.card === 'object' && !Array.isArray(s.card)
    ? s.card as Record<string, unknown>
    : null;
  if (Array.isArray(card?.presets)) {
    for (const raw of card.presets) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
      const p = raw as Record<string, unknown>;
      delete p.vibe_preview_url;
      delete p.look_preview_url;
    }
  }
  const nai = s.nai && typeof s.nai === 'object' && !Array.isArray(s.nai)
    ? s.nai as Record<string, unknown>
    : null;
  if (nai) {
    delete nai.vibe_preview_url;
    delete nai.reference_preview_url;
  }
}

// Older installs, backups and live updates from an older settings window can all carry these keys.
export function dropRetiredComicWeight(card: Record<string, unknown>): void {
  delete card.comic_closeup_character_half;
  delete card.comic_closeup_character_weight;
}

/** Bring any stored settings blob up to the current schema (clone in, clone out). */
export function migrateSettings(input: unknown = {}): MigratedSettings {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Settings must be an object');
  const settings = jsonClone(input) as Record<string, unknown>;
  const card = settings.card && typeof settings.card === 'object' && !Array.isArray(settings.card)
    ? settings.card as Record<string, unknown>
    : {};
  settings.card = card;
  if (Number(card.scale_semantics_version || 0) < 2) {
    const legacy = Number(card.inline_thumb_pct);
    // 0% is valid (hide always-image by size); only coerce non-finite → 100.
    card.inline_thumb_pct = Number.isFinite(legacy) ? Math.max(0, legacy / 6) : 100;
    card.scale_semantics_version = 2;
  }
  // Sticky pin: prefer stored %; mark unit/origin so clients and future merges stay consistent.
  const hasPinPct =
    Number.isFinite(Number(card.overlay_x_pct)) ||
    Number.isFinite(Number(card.overlay_y_pct));
  if (hasPinPct || card.overlay_pin_unit === 'pct') {
    card.overlay_pin_unit = 'pct';
    const origin = String(card.overlay_pin_origin || '');
    if (!origin || origin === 'bottom-left') card.overlay_pin_origin = 'bl';
  }
  // lore_extra: boolean → "tags" | "full" | "off"
  const loreExtra = card.lore_extra;
  if (loreExtra === true || loreExtra === 'true' || loreExtra === 'sections') card.lore_extra = 'tags';
  else if (loreExtra === false || loreExtra === 'false' || loreExtra === 'none') card.lore_extra = 'off';
  else if (loreExtra === 'full' || loreExtra === 'tags' || loreExtra === 'off') card.lore_extra = loreExtra;
  else card.lore_extra = 'tags';
  // asset_nai_tags: off | inline | prepass (legacy bool / prepass_vision → prepass)
  card.asset_nai_tags = normalizeAssetNaiTagsMode(card.asset_nai_tags);
  // The 「에셋」 card mode is gone (sprites are emotion assets now); a save that chose it
  // keeps illustrating. Same key, so older builds still read it.
  if (card.mode === 'asset') card.mode = 'illustration';
  card.image_analysis_separate = card.image_analysis_separate === true;
  card.character_height = ![false, 'false', 0, '0', 'off'].includes(card.character_height as string | number | boolean);
  card.character_age = ![false, 'false', 0, '0', 'off'].includes(card.character_age as string | number | boolean);
  card.speech_bubble_weight = speechBubbleWeight(card.speech_bubble_weight ?? 1);
  card.speech_huge_text = card.speech_huge_text === true;
  card.speech_text_weight = card.speech_text_weight === true;
  card.char_command_xnai = card.char_command_xnai === true;
  card.char_command_lore = card.char_command_lore === true;
  // Missing toggle stays off so old saves retain their reply-generation behavior.
  card.auto_gen_char_limit_enabled = normalizeAutoReplyCharLimitEnabled(card.auto_gen_char_limit_enabled);
  card.auto_gen_char_limit = normalizeAutoReplyCharLimit(card.auto_gen_char_limit);
  card.auto_aspect = card.auto_aspect === true || card.auto_aspect === 'true' || card.auto_aspect === 1 || card.auto_aspect === '1';
  card.llm_json_retry =
    card.llm_json_retry === true
    || card.llm_json_retry === 'true'
    || card.llm_json_retry === 1
    || card.llm_json_retry === '1'
    || card.llm_json_retry === 'on';
  // llm_reverse_bar: legacy boolean toggle → "off" | "memo" | "authority"
  // (`true` meant the full role-lock trick, which is now `authority`).
  card.llm_reverse_bar = normalizeReverseBarMode(card.llm_reverse_bar);
  card.llm_guardrail_preset = normalizeGuardrailPreset(card.llm_guardrail_preset);
  // Client Comments inputs (4.5.1 direction / focus): free text, trimmed,
  // capped like the author notes. Empty → the central block is skipped.
  card.client_direction = cleanText(card.client_direction, 8000);
  card.client_focus = cleanText(card.client_focus, 8000);
  card.llm_tag_cal =
    card.llm_tag_cal === true
    || card.llm_tag_cal === 'true'
    || card.llm_tag_cal === 1
    || card.llm_tag_cal === '1'
    || card.llm_tag_cal === 'on';
  // natural_base: legacy boolean → "off" | "short" | "detailed"
  card.natural_base = normalizeNaturalBaseMode(card.natural_base);
  // person_tag_solo: one-character shots use `solo` instead of 1girl/1boy
  card.person_tag_solo =
    card.person_tag_solo === true
    || card.person_tag_solo === 'true'
    || card.person_tag_solo === 1
    || card.person_tag_solo === '1'
    || card.person_tag_solo === 'on';
  card.no_humans_when_no_char =
    card.no_humans_when_no_char === true
    || card.no_humans_when_no_char === 'true'
    || card.no_humans_when_no_char === 1
    || card.no_humans_when_no_char === '1'
    || card.no_humans_when_no_char === 'on';
  // person_tag_weight: NAI emphasis on Inlay person-count tags (0 = plain, 1–5 = N::…::)
  card.person_tag_weight = normalizePersonTagWeight(card.person_tag_weight);
  card.image_webp_quality = webpQualityPercent(card.image_webp_quality);
  card.image_webp_lossless = card.image_webp_lossless === true;
  card.image_webp_metadata = card.image_webp_metadata !== false;
  card.image_png_original = card.image_png_original === true;
  card.image_png_bake = card.image_png_bake === true;
  card.nai_auto_upscale = card.nai_auto_upscale === true;
  card.upscale_button_mode = card.upscale_button_mode === 'upscale' || card.upscale_button_mode === 'upscale_webp' ? card.upscale_button_mode : 'original';
  card.location_tag_weight = normalizeLocationWeight(card.location_tag_weight);
  card.message_select_gesture = normalizeMessageSelectGesture(card.message_select_gesture);
  card.pov_mode = card.pov_mode === true;
  card.pov_ratio = normalizePovRatio(card.pov_ratio);
  card.pov_weight = normalizePovWeight(card.pov_weight);
  // On unless switched off: a close-up drawn with the whole outfit's tags breaks its own framing (frame.ts).
  card.frame_tags = card.frame_tags !== false;
  card.frame_edits = normalizeFrameEdits(card.frame_edits);
  card.pov_hands_only = card.pov_hands_only === true;
  card.genitals_when_visible = card.genitals_when_visible === true;
  // 나이 제한 (1.4.13 removed): the under-18 guard goes by its built-in age and words alone (underage.ts).
  delete card.underage_strict; delete card.underage_age; delete card.underage_tags;
  card.user_info_persona_only = card.user_info_persona_only === true;
  // costume: main-tagger catalog inject (char_looks always builds costumes[])
  card.costume =
    card.costume === true
    || card.costume === 'true'
    || card.costume === 1
    || card.costume === '1'
    || card.costume === 'on';
  card.focus_character = normalizeFocusCharacterMode(card.focus_character);
  card.focus_weight = normalizeFocusWeight(card.focus_weight);
  card.focus_prompt = normalizeFocusPromptMode(card.focus_prompt);
  // Retired curation pipeline: drop the settings block, pin the legacy card flag off.
  // Stored catalog/embedding rows and shot-level curation fields are left inert.
  delete (settings as Record<string, unknown>).curation;
  card.composition_curation = false;
  // llm_roles: autotag / asset_char — missing → follow_main true
  settings.llm_roles = normalizeLlmRolesSettings(settings.llm_roles);
  // Overlay pins are retired: keep sync keys but never paint left-line sticky.
  card.overlay_markers = false;
  card.inline_previews = false;
  card.floating_viewer = card.floating_viewer !== false;
  card.tts_on = card.tts_on === true || card.tts_on === 'true' || card.tts_on === 1 || card.tts_on === '1' || card.tts_on === 'on';
  {
    const rate = Number(card.tts_rate);
    card.tts_rate = Number.isFinite(rate) ? Math.max(0.5, Math.min(2, rate)) : 1;
  }
  card.tts_voice = String(card.tts_voice ?? '').trim().slice(0, 200);
  card.inline_chat_images = true;
  card.persist_chat_images = true;
  card.llm_anchor_percent = false;
  card.omni_helper_prompt = card.omni_helper_prompt === true;
  if (card.persist_chat_images_folded == null) card.persist_chat_images_folded = false;
  else card.persist_chat_images_folded = card.persist_chat_images_folded === true || card.persist_chat_images_folded === 'true' || card.persist_chat_images_folded === 1 || card.persist_chat_images_folded === '1';
  if (card.scroll_hold == null) card.scroll_hold = false;
  else card.scroll_hold = card.scroll_hold === true || card.scroll_hold === 'true' || card.scroll_hold === 1 || card.scroll_hold === '1';
  card.legacy_button_input = card.legacy_button_input === true;
  card.stream_scroll_hold = card.stream_scroll_hold === true || card.stream_scroll_hold === 'true' || card.stream_scroll_hold === 1 || card.stream_scroll_hold === '1';
  card.inline_chat_text_side = normalizeInlineChatTextSide(card.inline_chat_text_side);
  card.inline_msg_actions = normalizeInlineMsgActions(card.inline_msg_actions);
  if (card.inline_msg_fan == null) card.inline_msg_fan = false;
  else card.inline_msg_fan = card.inline_msg_fan === true || card.inline_msg_fan === 'true' || card.inline_msg_fan === 1 || card.inline_msg_fan === '1' || card.inline_msg_fan === 'on';
  card.inline_msg_fan_folded = card.inline_msg_fan_folded === true;
  card.floating_tag_bar = card.floating_tag_bar === true;
  {
    const raw = Number(card.inline_chat_scale_pct);
    card.inline_chat_scale_pct = Number.isFinite(raw) && raw > 0
      ? Math.max(25, Math.min(200, Math.round(raw)))
      : 100;
  }
  {
    const raw = Number(card.inline_chat_dom_radius);
    card.inline_chat_dom_radius = Number.isFinite(raw) && raw > 0
      ? Math.max(3, Math.min(20, Math.round(raw)))
      : 4;
  }
  if (card.progress_toast == null) card.progress_toast = false;
  else card.progress_toast = card.progress_toast === true || card.progress_toast === 'true' || card.progress_toast === 1 || card.progress_toast === '1';
  card.image_done_sound = card.image_done_sound === true || card.image_done_sound === 'true' || card.image_done_sound === 1 || card.image_done_sound === '1';
  if (!['ding', 'soft', 'bell', 'loud'].includes(String(card.image_done_sound_type))) card.image_done_sound_type = 'ding';
  card.toast_anchor = normalizeToastAnchor(card.toast_anchor);
  card.image_press_inspect = normalizeImagePressInspect(card.image_press_inspect);
  {
    const mode = String(card.char_ref_mode || 'off').toLowerCase();
    card.char_ref_mode = mode === 'vibe' || mode === 'image' ? mode : 'off';
    const clamp01 = (raw: unknown, fallback: number) => {
      const n = Number(raw);
      if (!Number.isFinite(n)) return fallback;
      return Math.max(0.01, Math.min(1, n));
    };
    // V5's Strength runs to 5; what a model does not take is cut at the request (providers/nai/payload.ts).
    card.char_ref_strength = Number.isFinite(Number(card.char_ref_strength)) ? Math.max(0.01, Math.min(5, Number(card.char_ref_strength))) : 0.6;
    card.char_ref_fidelity = clamp01(card.char_ref_fidelity, 1);
    {
      // 'none' (닮게 할 것 all off) is kept: it is 안 씀, not a broken type.
      card.char_ref_image_type = isReferenceNone(card.char_ref_image_type) ? REFERENCE_NONE : normalizeReferenceType(card.char_ref_image_type);
    }
  }
  card.unified_winners_only =
    card.unified_winners_only === true
    || card.unified_winners_only === 'true'
    || card.unified_winners_only === 1
    || card.unified_winners_only === '1'
    || card.unified_winners_only === 'on';
  card.stream_keywords = String(card.stream_keywords ?? '').slice(0, 4000);
  card.stream_lines_enabled = ['true', '1', 'on'].includes(String(card.stream_lines_enabled));
  card.stream_inline_tags = ['true', '1', 'on'].includes(String(card.stream_inline_tags));
  // Unset means on: a new switch must not stop images for people who turn tagging on.
  card.stream_inline_autogen = !['false', '0', 'off'].includes(String(card.stream_inline_autogen));
  card.stream_inline_cast_first = !['false', '0', 'off'].includes(String(card.stream_inline_cast_first));
  card.stream_tag_bracket = ['math', 'percent', 'dollar', 'at'].includes(String(card.stream_tag_bracket)) ? card.stream_tag_bracket : 'square';
  card.stream_inline_asset_meta = !['false', '0', 'off'].includes(String(card.stream_inline_asset_meta));
  // The 2.0 window's look: the device's light or dark unless one is chosen, and one of six accents (gold, the mark's).
  card.ui_theme = ['light', 'dark'].includes(String(card.ui_theme)) ? card.ui_theme : 'system';
  card.ui_tint = ['coral', 'rose', 'violet', 'sky', 'green'].includes(String(card.ui_tint)) ? card.ui_tint : 'gold';
  card.ui_width = ['wide', 'wider', 'full'].includes(String(card.ui_width)) ? card.ui_width : 'normal';
  // The whole saved list is opt-in (a listed name is written into the story); filling missing looks is on unless switched off.
  card.stream_roster_all = ['true', '1', 'on'].includes(String(card.stream_roster_all));
  card.stream_fill_looks = !['false', '0', 'off'].includes(String(card.stream_fill_looks));
  card.stream_lines_count = Math.max(2, Math.min(100, Math.floor(Number(card.stream_lines_count)) || 30));
  const lineImages=streamLineImageLimits(card);
  card.stream_lines_image_min=lineImages.min;card.stream_lines_image_max=lineImages.max;
  if (Object.prototype.hasOwnProperty.call(card, 'stream_keywords_enabled')) {
    card.stream_keywords_enabled =
      card.stream_keywords_enabled === true
      || card.stream_keywords_enabled === 'true'
      || card.stream_keywords_enabled === 1
      || card.stream_keywords_enabled === '1'
      || card.stream_keywords_enabled === 'on';
  } else {
    // Pre-toggle saves: non-empty usable needles meant on.
    card.stream_keywords_enabled = parseStreamKeywords(card.stream_keywords).length > 0;
  }
  normalizeStreamSettings(card);
  // Always-on fixed prompt wrappers (empty = unused). Cap keeps settings JSON lean.
  card.fixed_prompt_prefix = String(card.fixed_prompt_prefix ?? '').trim().slice(0, 8000);
  if (card.fixed_prompt_suffix === 'dutch angle, dyanmic veiw,') card.fixed_prompt_suffix = 'dutch angle, dynamic view,';
  card.fixed_prompt_suffix = String(card.fixed_prompt_suffix ?? '').trim().slice(0, 8000);
  card.secondary_preset_id = String(card.secondary_preset_id ?? '').trim().slice(0, 120);
  const flagOn = (raw: unknown, fallback: boolean): boolean => {
    if (raw == null || raw === '') return fallback;
    return raw === true || raw === 'true' || raw === 1 || raw === '1' || raw === 'on';
  };
  card.illustration_enabled = flagOn(card.illustration_enabled, true);
  card.lite_mode = flagOn(card.lite_mode, false);
  card.state_memory = flagOn(card.state_memory, false);
  card.lite_state_memory = flagOn(card.lite_state_memory, true);
  card.underwear_enabled = flagOn(card.underwear_enabled, false);
  card.look_key = flagOn(card.look_key, false);
  card.nai5_first = flagOn(card.nai5_first, false);
  card.nai5_only = flagOn(card.nai5_only, false);
  card.nai4_only = flagOn(card.nai4_only, false);
  card.preset_from_image_filter = flagOn(card.preset_from_image_filter, true);
  card.nai4_fallback = flagOn(card.nai4_fallback, false);
  card.nai5_speech = flagOn(card.nai5_speech, false);
  card.studio_seed_lock = flagOn(card.studio_seed_lock, false);
  card.studio_coords_visible = flagOn(card.studio_coords_visible, true);
  if (card.studio_coord_mode !== 'ai' && card.studio_coord_mode !== 'manual') card.studio_coord_mode = 'image';
  {
    const raw = card.studio_folds && typeof card.studio_folds === 'object' && !Array.isArray(card.studio_folds)
      ? card.studio_folds as Record<string, unknown>
      : {};
    const folds: Record<string, boolean> = {};
    for (const [key, value] of Object.entries(raw)) {
      const id = String(key || '').trim().slice(0, 80);
      if (!id) continue;
      folds[id] = value === true || value === 'true' || value === 1 || value === '1' || value === 'on';
    }
    card.studio_folds = folds;
  }
  {
    const lang = String(card.v5_natural_lang || 'en').toLowerCase().trim();
    card.v5_natural_lang = lang === 'ja' || lang === 'jp' || lang === 'japanese' ? 'ja' : 'en';
  }
  // Missing → on (new toggle; no legacy off).
  card.nai_use_coords = card.nai_use_coords == null || card.nai_use_coords === ''
    ? true
    : flagOn(card.nai_use_coords, true);
  card.comic_gen = comicGenOn(card) ? 'on' : 'off';
  card.comic_natural_supplement = flagOn(card.comic_natural_supplement, false);
  dropRetiredComicWeight(card);
  card.comic_author_note = String(card.comic_author_note ?? defaultSettings.card.comic_author_note).trim().slice(0, 8000);
  if (['4234:8quvgf', '825:ub1drk'].includes(noteWordingKey(card.comic_author_note))) card.comic_author_note = allComic.settings.card.comic_author_note;
  // The POV note accompanies the scene target whenever its share is positive.
  card.pov_author_note = String(card.pov_author_note ?? '').trim().slice(0, 8000);
  // Update only previous stock notes. Keep user edits and blanks.
  if (['1380:11pqldr', '317:1jb5is6', '385:l75l0m', '417:vumk0d', '256:1udjrlc', '457:syhhy5'].includes(noteWordingKey(card.pov_author_note))) card.pov_author_note = defaultSettings.card.pov_author_note;
  card.comic_llm_batch = normalizeComicLlmBatch(card.comic_llm_batch);
  card.comic_schedule = normalizeComicSchedule(card.comic_schedule);
  card.comic_max_pages = normalizeComicMaxPages(card.comic_max_pages);
  if (card.comic_gen_ratio == null || card.comic_gen_ratio === '') {
    card.comic_gen_ratio = card.comic_max_pages === 0 ? 0 : 50;
  } else {
    card.comic_gen_ratio = normalizeComicGenRatio(card.comic_gen_ratio);
  }
  card.comic_coords = normalizeComicCoordsMode(card.comic_coords);
  card.comic_aspect = normalizeComicAspect(card.comic_aspect);
  card.comic_prompt = String(card.comic_prompt ?? '').trim().slice(0, 8000);
  card.comic_uc = String(card.comic_uc ?? '').trim().slice(0, 8000);
  if (card.comic_prompt_prefix == null) {
    card.comic_prompt_prefix = card.comic_prompt;
  } else {
    card.comic_prompt_prefix = String(card.comic_prompt_prefix).trim().slice(0, 8000);
  }
  card.comic_prompt_suffix = String(card.comic_prompt_suffix ?? '').trim().slice(0, 8000);
  {
    const optNum = (v: unknown): number | '' => {
      if (v == null || v === '') return '';
      const n = Number(v);
      return Number.isFinite(n) ? n : '';
    };
    card.comic_steps = optNum(card.comic_steps);
    card.comic_cfg_scale = optNum(card.comic_cfg_scale);
    card.comic_cfg_rescale = optNum(card.comic_cfg_rescale);
    card.comic_sampler = optionalNaiSampler(card.comic_sampler) || '';
  }
  // 조건 태그: settings saved before it existed get the rule a fresh install has; a list emptied by hand stays empty.
  card.tag_rules = migrateTagRules(card.tag_rules, card.tag_rules_version);
  card.tag_rules_version = TAG_RULES_VERSION;
  if (!Array.isArray(card.command_presets)) card.command_presets = [];
  else {
    const out: Array<{ id: string; name: string; cmd: string; cmd_post?: string }> = [];
    for (const raw of card.command_presets) {
      if (!raw || typeof raw !== 'object') continue;
      const p = raw as Record<string, unknown>;
      const id = String(p.id || '').trim().slice(0, 120);
      const name = String(p.name || '').trim().slice(0, 200);
      const cmd = String(p.cmd || p.instruction || '').trim().slice(0, 4000);
      const cmdPost = String(p.cmd_post || p.cmdPost || '').trim().slice(0, 2000);
      if (!id && !name && !cmd) continue;
      out.push({
        id: id || `cmd_${out.length}`,
        name: name || `명령 ${out.length + 1}`,
        cmd,
        ...(cmdPost ? { cmd_post: cmdPost } : {}),
      });
    }
    card.command_presets = out;
  }
  if (Array.isArray(card.presets)) {
    for (const raw of card.presets) {
      if (!raw || typeof raw !== 'object') continue;
      const p = raw as Record<string, unknown>;
      const fam = String(p.model_family || '').toLowerCase();
      p.model_family = fam === 'v5' || fam === '5' || fam === 'nai5' ? 'v5' : 'v4';
      const optNum = (v: unknown): number | null => {
        if (v == null || v === '') return null;
        const n = Number(v);
        return Number.isFinite(n) ? n : null;
      };
      if ('steps' in p) p.steps = optNum(p.steps);
      if ('sampler' in p) p.sampler = optionalNaiSampler(p.sampler);
      if ('scheduler' in p) {
        const s = String(p.scheduler || '').trim();
        p.scheduler = s || null;
      }
    }
  }
  stripEphemeralPreviewUrls(settings);
  {
    const nai = settings.nai && typeof settings.nai === 'object' && !Array.isArray(settings.nai)
      ? settings.nai as Record<string, unknown>
      : {};
    settings.nai = nai;
    const list = (raw: unknown): string[] => {
      if (!Array.isArray(raw)) return [];
      const seen = new Set<string>();
      const out: string[] = [];
      for (const item of raw) {
        const t = String(item || '').trim();
        if (!t || seen.has(t)) continue;
        seen.add(t);
        out.push(t);
      }
      return out;
    };
    nai.api_keys_v5 = list(nai.api_keys_v5);
    nai.api_keys_v4 = list(nai.api_keys_v4);
    // SDXL식 강조 변환 토글. 없는 저장값 → off(기존 동작 유지).
    {
      const v = nai.sdxl_emphasis;
      nai.sdxl_emphasis = v === true || v === 'true' || v === 1 || v === '1' || v === 'on';
    }
    // Frozen UI has no UC preset control; leftover human_focus appended a long UC block.
    nai.uc_preset = 'none';
    const sharedSteps = naiStepsForFamily({ steps: nai.steps }, 'v4');
    const sharedSampler = normalizeNaiSampler(nai.sampler);
    nai.sampler = sharedSampler;
    nai.sampler_v5 = normalizeNaiSampler(nai.sampler_v5 || sharedSampler);
    nai.sampler_v4 = normalizeNaiSampler(nai.sampler_v4 || sharedSampler);
    nai.steps = sharedSteps;
    nai.steps_v5 = nai.steps_v5 == null || nai.steps_v5 === ''
      ? sharedSteps
      : naiStepsForFamily({ steps_v5: nai.steps_v5, steps: sharedSteps }, 'v5');
    nai.steps_v4 = nai.steps_v4 == null || nai.steps_v4 === ''
      ? sharedSteps
      : naiStepsForFamily({ steps_v4: nai.steps_v4, steps: sharedSteps }, 'v4');
    nai.effort_v5 = nai.effort_v5 === 'medium' ? 'medium' : 'high';
  }
  // sticky_layout_v2 was a temporary toggle; v2 is always-on — drop leftover saves.
  if (card && typeof card === 'object' && 'sticky_layout_v2' in card) delete card.sticky_layout_v2;
  {
    const mm = String(card.viewer_minimize_mode || 'buttons');
    // Old modes retired with the galleryUi window: icon → bubble, toolbar/actions → buttons.
    card.viewer_minimize_mode = mm === 'bubble' || mm === 'icon' ? 'bubble' : 'buttons';
  }
  // 그림 창 (the Omni window's picture on its own): off, the picture alone, or the picture beside the deck.
  card.picture_window = card.picture_window === 'alone' || card.picture_window === 'with' ? card.picture_window : 'off';
  settings.settings_schema_version = 2;
  return settings as MigratedSettings;
}

/** Viewer pin + style presets the user asked reset not to wipe. */
const RESET_WINDOW_KEYS = [
  'overlay_x_offset',
  'overlay_y_offset',
  'overlay_x_pct',
  'overlay_y_pct',
  'overlay_pin_unit',
  'overlay_pin_origin',
] as const;

/**
 * Copy the window pin and card presets onto a factory-reset blob.
 * Secrets stay in the settings service.
 */
export function applySettingsResetKeeps(
  previous: Record<string, unknown>,
  next: Record<string, unknown>,
): void {
  const prevCard = previous.card && typeof previous.card === 'object' && !Array.isArray(previous.card)
    ? previous.card as Record<string, unknown>
    : undefined;
  const nextCard = next.card && typeof next.card === 'object' && !Array.isArray(next.card)
    ? next.card as Record<string, unknown>
    : undefined;
  if (!prevCard || !nextCard) return;
  for (const key of RESET_WINDOW_KEYS) {
    if (key === 'overlay_pin_unit' || key === 'overlay_pin_origin') {
      if (typeof prevCard[key] === 'string' && prevCard[key]) nextCard[key] = prevCard[key];
      continue;
    }
    if (Number.isFinite(Number(prevCard[key]))) nextCard[key] = Number(prevCard[key]);
  }
  if (Array.isArray(prevCard.presets)) nextCard.presets = jsonClone(prevCard.presets);
  if ('active_preset_id' in prevCard) nextCard.active_preset_id = prevCard.active_preset_id;
  if ('secondary_preset_id' in prevCard) nextCard.secondary_preset_id = prevCard.secondary_preset_id;
}

/** Sharing is credential-free; device migration requires registering keys again. */
export function exportSettings(input: unknown): string {
  return JSON.stringify(sanitizeForExport(migrateSettings(input), input), null, 2);
}

/**
 * Settings export/import carries the prompts pack as a top-level `prompts`
 * map (`{ key: text }`). Split it off before `importSettings`/`deepMerge` so
 * prompt text can never land in the live config — and from there into the
 * settings blob. Prompts live as `meta` rows because they are too large for
 * that blob; the settings pack only ferries them for backup/restore.
 */
export function splitSettingsDocPrompts(doc: unknown): {
  settings: Record<string, unknown>;
  prompts: Record<string, string> | null;
} {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { settings: {}, prompts: null };
  const { prompts, ...rest } = doc as Record<string, unknown>;
  if (!prompts || typeof prompts !== 'object' || Array.isArray(prompts)) {
    return { settings: rest, prompts: null };
  }
  const map: Record<string, string> = {};
  for (const [k, v] of Object.entries(prompts as Record<string, unknown>)) {
    if (typeof k === 'string' && typeof v === 'string') map[k] = v;
  }
  return { settings: rest, prompts: map };
}

/** Parse and migrate a settings JSON document, rejecting anything that is not an object. */
export function importSettings(text: unknown): MigratedSettings {
  if (typeof text !== 'string') throw new TypeError('Settings JSON must be text');
  if (text.length > 2_000_000) throw new RangeError('Settings JSON is too large');
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new TypeError('Settings JSON must contain an object');
  return migrateSettings(parsed);
}
