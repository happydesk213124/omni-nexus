/**
 * Frozen default configuration and prompt fallbacks.
 *
 * Both files currently carry the user's recommended settings (exported from a
 * live setup, secrets redacted): `default-settings.json` is the first-boot /
 * schema floor, `reset-factory.json` is the 전체 초기화 pack.
 * `POST /v1/settings/reset` copies the factory pack, keeps API keys, window
 * pin and card presets, then resets prompts like the prompts-tab default
 * button. Do not re-run `tools/extract-defaults.mjs` over either file.
 */

import type { Settings } from '../core/types';
import defaultSettings from './default-settings.json';
import resetFactory from './reset-factory.json';
import models from './models.json';
import promptFallbacks from './prompt-fallbacks.json';
import qualityTags from './quality-tags.json';
import ucPresets from './uc-presets.json';
// 조건 태그 starts with one rule, here so that 전체 초기화 and a settings file from before it has the rule too.
import { TAG_RULES_DEFAULT, TAG_RULES_VERSION } from '../domain/tagging/tag-rules';

export const DEFAULT_CONFIG = { ...defaultSettings, card: { ...defaultSettings.card, illustration_enabled: true, tag_rules_version: TAG_RULES_VERSION, tag_rules: TAG_RULES_DEFAULT.map(rule => ({ ...rule })), image_webp_quality: 90, image_webp_lossless: false, image_webp_metadata: true, image_png_original: false, image_png_bake: false, inline_msg_fan_folded: false, floating_tag_bar: false, nai_auto_upscale: false, upscale_button_mode: 'original', location_tag_weight: 1, character_height: true, character_age: true, speech_bubble_weight: 1, speech_huge_text: false, char_command_xnai: false, char_command_lore: false, stream_lines_enabled: false, stream_lines_count: 30, stream_lines_image_min: 0, stream_lines_image_max: 2, stream_inline_tags: false, stream_inline_autogen: true, stream_inline_cast_first: true, stream_inline_asset_meta: true } } as unknown as Settings;

/** Recommended pack applied by 전체 초기화 (not first-boot). */
export const RESET_FACTORY_CONFIG = { ...resetFactory, card: { ...resetFactory.card, illustration_enabled: true, tag_rules_version: TAG_RULES_VERSION, tag_rules: TAG_RULES_DEFAULT.map(rule => ({ ...rule })), image_webp_quality: 90, image_webp_lossless: false, image_webp_metadata: true, image_png_original: false, image_png_bake: false, inline_msg_fan_folded: false, floating_tag_bar: false, nai_auto_upscale: false, upscale_button_mode: 'original', location_tag_weight: 1, character_height: true, character_age: true, speech_bubble_weight: 1, speech_huge_text: false, stream_lines_enabled: false, stream_lines_count: 30, stream_lines_image_min: 0, stream_lines_image_max: 2, stream_inline_tags: false, stream_inline_autogen: true, stream_inline_cast_first: true, stream_inline_asset_meta: true } } as unknown as Settings;

export const PROMPT_FALLBACKS: Readonly<Record<string, string>> = promptFallbacks;

export const QUALITY_TAGS: Readonly<Record<string, string>> = qualityTags;

export const UC_PRESETS: Readonly<Record<string, Record<string, string>>> = ucPresets as Readonly<
  Record<string, Record<string, string>>
>;

export const MODELS: Readonly<Record<string, string>> = models as Readonly<Record<string, string>>;
