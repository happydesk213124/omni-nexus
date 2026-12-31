/**
 * One NAI shot for 예제샷 / 헤더 참고 생성. Does not write vibe or look_hash.
 */

import { API_URL } from '../core/constants';
import type { ApiResult, CharacterRecord, StylePreset } from '../core/types';
import { bytesToBase64 } from '../core/util/bytes';
import { cleanText, joinTags } from '../core/util/text';
import { ensureCostumes, resolveCostumeFields } from '../domain/character/costume';
import { formatAgeCaption, formatHeightCaption } from '../domain/character/looks-fields';
import { breastTags, normalizeBreastSize } from '../domain/character/body-fields';
import { normalizeGender } from '../domain/character/identity';
import { characterIsUnderage, nudeForbidden } from '../domain/character/tags';
import { underageRules, withoutExposureTags } from '../domain/character/underage';
import { tokensForFamily } from '../domain/nai/keys';
import { naiSamplerForFamily, naiStepsForFamily } from '../domain/nai/samplers';
import { findPresetById, modelForFamily, normalizeNaiFamily, type NaiFamily } from '../domain/nai/routing';
import { REFERENCE_SHOT_NEGATIVE, joinCharacterPreviewPrompt, joinExampleShotPrompt, joinReferenceShotPrompt } from '../domain/style-presets/look-prompt';
import { resolveGenerationCfgParams } from '../domain/style-preset-overrides';
import { generateViaComfy, imageBackendKind } from '../providers/comfy/client';
import { generateT2i } from '../providers/nai/client';
import { modelForRequest, type T2iRequest } from '../providers/nai/payload';
import { pngToDataUrl } from '../storage/image-urls';
import { getConfig } from './context';

function asChar(raw: unknown): Partial<CharacterRecord> {
  return raw && typeof raw === 'object' && !Array.isArray(raw)
    ? raw as Partial<CharacterRecord>
    : {};
}

/**
 * The full-body shot's person count from 성별: 1girl · 1boy (기타 · 미정 say none). The bare `girl` / `boy` a save puts
 * in the looks (syncGenderIntoAppearance) says the same, so it goes where the count tag comes in.
 */
export function withPersonCount(tags: string, gender: unknown): string {
  const g = normalizeGender(gender), count = g === 'girl' ? '1girl' : g === 'boy' ? '1boy' : '';
  if (!count) return tags;
  const rest = tags.split(',').map(tag => tag.trim()).filter(tag => tag && !['girl', 'boy', '1girl', '1boy'].includes(tag.toLowerCase().replace(/_/g, ' ')));
  return joinTags(count, rest.join(', '));
}

function requirePreset(presetId: string): StylePreset {
  const presets = getConfig().card?.presets;
  const row = Array.isArray(presets) ? findPresetById(presets, presetId) : null;
  if (!row) throw new Error('프리셋을 찾지 못했습니다');
  return row;
}

function activePresetId(want: string): string {
  const card = getConfig().card || {};
  const presets = Array.isArray(card.presets) ? card.presets : [];
  if (want && findPresetById(presets, want)) return want;
  const active = cleanText(card.active_preset_id, 120);
  if (active && findPresetById(presets, active)) return active;
  const first = presets[0] as { id?: unknown } | undefined;
  return cleanText(first?.id, 120);
}

/**
 * `wear`: the costume on now ('active'), the default one ('default': 감정 에셋's), or a costume by its number in the list.
 * `undressed`: 감정 에셋's 기본 nude, the clothes (상의·하의) and 무기/기타 left out; the nude tags are its own to add.
 * `genitals: false`: the 성기 칸 left out (a costume's own picture is of its clothes, for the 옷장).
 */
export function characterPreviewTags(rec: Partial<CharacterRecord>, wear: 'active' | 'default' | number = 'active', opts: { accessories?: boolean; undressed?: boolean; genitals?: boolean } = {}): string {
  const { costumes, active_costume } = ensureCostumes(rec);
  const worn = typeof wear === 'number' ? costumes[wear] || costumes[0]! : wear === 'default' ? costumes[0]! : costumes[active_costume] || costumes[0]!;
  const look = resolveCostumeFields(worn, costumes);
  const gender = cleanText(rec.gender, 20), card = getConfig().card;
  const guarded = characterIsUnderage(rec, { age: look.age, appearance: look.appearance }, underageRules(card));
  const tags = joinTags(
    rec.original,
    look.appearance,
    look.hair_color,
    look.hair_style,
    look.eye_color,
    card.character_height === false ? '' : formatHeightCaption(look.height, gender === 'girl' || gender === 'boy' || gender === 'other' ? gender : ''),
    card.character_age === false ? '' : formatAgeCaption(look.age),
    opts.genitals === false ? '' : look.penis_size,
    // 부위별 칸: the whole person is in a preview, so every slot that applies goes.
    look.face, guarded ? normalizeBreastSize(look.breast_size) : breastTags(look.breast_size), look.upper_body, look.lower_body,
    opts.undressed ? joinTags(look.nude_upper, look.nude_lower) : joinTags(look.hands, look.shoes),
    opts.undressed ? '' : look.attire,
    opts.undressed ? '' : look.bottoms,
    opts.accessories === false || opts.undressed ? '' : look.accessories,
  );
  // ╔══════════════════════════════════════════════════════════════════════════╗
  // ║ [여기부터] 절대 빼거나 약하게 바꾸지 말 것: 미리보기·감정 에셋도 미성년으로 그려지는 캐릭터의 노출 태그를 뺀다 (underage.ts).
  // ╚══════════════════════════════════════════════════════════════════════════╝
  return guarded ? withoutExposureTags(tags) : tags;
  // ╔══════════════════════════════════════════════════════════════════════════╗
  // ║ [여기까지] 위 코드는 절대 빼거나 약하게 바꾸지 말 것.
  // ╚══════════════════════════════════════════════════════════════════════════╝
}

export async function generateCharacterPreview(body: Record<string, unknown>): Promise<ApiResult> {
  const id = activePresetId(cleanText(body.preset_id || body.presetId || '', 120));
  if (!id) throw new Error('preset_id required');
  const row = requirePreset(id);
  const rec = asChar(body.character || body.form);
  const family: NaiFamily = normalizeNaiFamily(body.model_family ?? row.model_family);
  const cfg = getConfig();
  const nai = cfg.nai;
  const token = tokensForFamily(nai, family)[0] || '';
  if (imageBackendKind(nai) === 'nai' && !token) throw new Error('NAI API 키가 설정되지 않았습니다.');
  const familyNai = {
    ...nai,
    steps: naiStepsForFamily(nai, family),
    sampler: naiSamplerForFamily(nai, family),
  };
  const params = resolveGenerationCfgParams(familyNai, {
    cfg_scale: row.cfg_scale,
    cfg_rescale: row.cfg_rescale,
    steps: row.steps,
    sampler: row.sampler,
    scheduler: row.scheduler,
  });
  const model = modelForRequest(modelForFamily(nai, family));
  // `costume`: a costume by its number in the list (a costume's own picture); missing is the costume on now.
  const costume = body.costume == null || body.costume === '' ? NaN : Number(body.costume);
  // `wardrobe`: a costume's own picture (코스튬 카드 › 그리기), for the 옷장: its clothes, no 성기 칸.
  const looks = characterPreviewTags(rec, Number.isInteger(costume) && costume >= 0 ? costume : 'active', body.wardrobe === true ? { genitals: false } : {});
  // framing:'reference' is what the 외형 side draws (a costume's 그리기, the 참고 그림): it says who, 1girl · 1boy, first.
  const rawPrompt = joinCharacterPreviewPrompt(joinTags(row.positive, body.framing === 'reference' ? withPersonCount(looks, rec.gender ?? rec.sex) : looks));
  // 최종 관문에 넘길 값 (underage.ts guardPicture): the one person a preview draws, in any costume they have.
  const guard = { minor: nudeForbidden(rec, underageRules(cfg.card)) };
  // preview-shot (vibe/참고용) and example-shot share one framing. The frozen
  // UI never sends an opt-out, so default to the example tail; pass
  // framing:'none' or example_shot:false only for an unframed raw prompt.
  const wantExample = body.framing !== 'none' && body.example_shot !== false;
  // framing:'reference' is the full-body shot made to be a reference: a tall canvas of NovelAI's own reference shape
  // (2:3), at the size that still draws for free.
  const reference = body.framing === 'reference';
  const prompt = reference ? joinReferenceShotPrompt(rawPrompt) : wantExample ? joinExampleShotPrompt(rawPrompt) : rawPrompt;
  const negative = reference ? joinTags(String(row.negative || ''), REFERENCE_SHOT_NEGATIVE) : String(row.negative || '');
  const req: T2iRequest = {
    prompt,
    negative_prompt: negative,
    width: reference ? 832 : 1024,
    height: reference ? 1216 : 1024,
    seed: Math.floor(Math.random() * 4294967295) || 1,
    steps: params.steps,
    cfg_scale: params.cfg_scale,
    cfg_rescale: params.cfg_rescale,
    sampler: params.sampler,
    scheduler: params.scheduler,
    model,
    var_plus: false,
    characters: [],
  };
  if (imageBackendKind(nai) !== 'nai') {
    const [bytes] = await generateViaComfy(
      { ...nai, width: req.width, height: req.height, seed: req.seed, steps: req.steps, sampler: req.sampler },
      prompt,
      negative,
      [],
      guard,
    );
    const preview = pngToDataUrl(bytes);
    return {
      ok: true,
      preset_id: id,
      preview_url: preview,
      image_b64: bytesToBase64(bytes),
      bytes: bytes.byteLength,
    };
  }
  const apiUrl = cleanText(nai.request_url) || API_URL;
  const result = await generateT2i(token, req, apiUrl, guard, { timeoutMs: 180000 });
  const preview = pngToDataUrl(result.raw_bytes);
  return {
    ok: true,
    preset_id: id,
    preview_url: preview,
    image_b64: bytesToBase64(result.raw_bytes),
    bytes: result.raw_bytes.byteLength,
  };
}
