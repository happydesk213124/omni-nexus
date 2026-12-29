/**
 * Gathers the pictures a ComfyUI workflow can ask for per shot: each character's
 * reference picture, the one picture sent with every image and the vibe picture.
 * Nothing is read unless the workflow has the matching `[[charN_ref]]` / `[[ref]]` /
 * `[[vibe]]` hole, so a workflow without them costs nothing extra.
 *
 * Which picture is whose, and how strongly, is what NovelAI is told (generation.ts):
 * the costume worn in the shot before the 대표 그림, a character's or a costume's
 * 안 씀, a character's own 세기 · 충실도, the same person on the other roster. Only
 * a character's reference was read here once, by its roster row alone: a costume's
 * picture, a character switched off and their own numbers never reached ComfyUI.
 *
 * One thing is ComfyUI's own: 캐릭터마다 참고 그림 쓰기 left at 안 씀 does not hold
 * the pictures back. A workflow that holds `[[charN_ref]]` is the asking; NovelAI
 * has no such place and goes by the switch.
 */
import type { NaiSettings } from '../core/types';
import { GLOBAL_SCOPE, normalizeCharRefScope } from '../core/constants';
import { dbg } from '../core/debug';
import { cleanText } from '../core/util/text';
import { comfyImageHoles } from '../domain/comfy/regions';
import type { PhoneReferences, PhonePicture } from '../domain/comfy/nightmare';
import { isReferenceNone, referenceParts } from '../domain/nai/reference';
import type { ComfyRegionImages } from '../providers/comfy/region-images';
import { getConfig } from './context';
import { getCharRefAssetBytes } from './char-ref-module';
import { castRefChoice, charRefWhyNot, getPresetVibeTransfer, getReferenceImageBytes, getVibeImageBytes } from './nai-assets';

interface CastEntry { id?: string; scope?: string; name?: string; raw?: { costume?: unknown } }

const switchedOff = (mode: unknown): boolean => ['', 'none', 'off', 'false', '0'].includes(cleanText(mode || 'none').toLowerCase());

async function castBytes(choice: {hash:string; alt?:string}) {
  return await getCharRefAssetBytes(choice.hash).catch(() => null) || (choice.alt ? await getCharRefAssetBytes(choice.alt).catch(() => null) : null);
}

export async function comfyRegionImageSources(
  nai: NaiSettings,
  plan: { characters?: readonly CastEntry[]; sourceCharacterId?: unknown },
  presetId: unknown,
): Promise<ComfyRegionImages> {
  const holes = comfyImageHoles(nai.comfy_workflow_json);
  const card = getConfig().card;
  const out: ComfyRegionImages = {
    refWeight: Number(card.char_ref_strength ?? 0.6),
    refFidelity: Number(card.char_ref_fidelity ?? 1),
    vibeWeight: Number(nai.vibe_transfer_strength ?? 0.6),
    vibeFidelity: Number(nai.vibe_transfer_information_extracted ?? 1),
    allStrength: Number(nai.image_reference_strength ?? 0.6),
    allFidelity: Number(nai.image_reference_fidelity ?? 1),
  };
  if (holes.refs.size) {
    // The cast is in caption order (both are built in one loop), so index N-1 is charN.
    const cast = (plan.characters || []).slice(0, 6);
    // The bot whose chat this is: where a shared person's namesake would be (as generation.ts finds it).
    const bot = cleanText(plan.sourceCharacterId || cast.map(one => normalizeCharRefScope(one?.scope)).find(sc => sc && sc !== GLOBAL_SCOPE) || '', 200);
    const said: string[] = [];
    const rows = await Promise.all(cast.map(async (c, i) => {
      const id = cleanText(c?.id, 200), scope = cleanText(c?.scope, 200), name = cleanText(c?.name, 40) || id || '?';
      if (!holes.refs.has(i + 1)) return null;
      if (!id || !scope) { said.push(`${name}: 캐릭터 목록의 이름 · 별칭과 안 맞음`); return null; }
      const worn = c?.raw?.costume;
      const choice = await castRefChoice(scope, id, name, bot, worn).catch(() => null);
      if (!choice) { said.push(`${name}: ${await charRefWhyNot(scope, id, worn).catch(() => '알 수 없음')}`); return null; }
      // The costume's picture first; unreadable, the character's 대표 그림.
      const bytes = await castBytes(choice);
      if (!bytes) { said.push(`${name}: 그림을 읽지 못함`); return null; }
      // 이 캐릭터만 › Vibe, else 캐릭터마다 참고 그림 쓰기 › Vibe: told to the workflow as [[charN_ref_vibe]].
      const vibe = (choice.use || cleanText(card.char_ref_mode).toLowerCase()) === 'vibe';
      said.push(`${name}: ${vibe ? 'Vibe' : '참고 그림'}`);
      return { bytes, options: { strength: choice.strength, fidelity: choice.fidelity, vibe } };
    }));
    out.charRefs = rows.map(row => row?.bytes ?? null);
    out.charRefOptions = rows.map(row => row?.options ?? null);
    // Who is drawn after a picture and who is not, and why, once per picture (as NovelAI's 기록 line says it).
    if (said.length) dbg('comfy.char_ref', { message: said.join(' / ') });
  }
  if (holes.ref) {
    // 모든 그림에 › 안 씀, or 닮게 할 것 all off: no picture is read or sent, as with NovelAI. (It was sent whenever
    // one was stored, switched off or not.)
    if (!switchedOff(nai.image_reference) && !isReferenceNone(nai.image_reference_type)) out.all = await getReferenceImageBytes().catch(() => null);
  }
  if (holes.vibe) {
    // Same order NovelAI uses: the preset's own vibe picture, else Omni's when vibe is on.
    const id = cleanText(presetId, 120);
    const own = id ? await getPresetVibeTransfer(id).catch(() => null) : null;
    let vibe: ArrayBuffer | null = own?.png || null;
    if (vibe) { const extracted = Number(own?.information_extracted); if (Number.isFinite(extracted) && extracted > 0) out.vibeFidelity = extracted; }
    if (!vibe && !switchedOff(nai.vibe_transfer)) vibe = await getVibeImageBytes().catch(() => null);
    out.vibe = vibe;
  }
  return out;
}

// The phone reads a single style OR portraits. Resolve only the files that
// could be used, after the provider knows the model and the available ports.
export function nightmareSources(nai: NaiSettings, plan: { characters: readonly CastEntry[]; sourceCharacterId?: unknown },
  presetId: unknown): PhoneReferences {
  const card = getConfig().card;
  return async (limit, style) => {
    const portraits: PhonePicture[] = [];
    const seen = new Set<string>();
    const bot = cleanText(plan.sourceCharacterId || plan.characters.map(c => normalizeCharRefScope(c.scope)).find(s => s && s !== GLOBAL_SCOPE), 200);
    let charStyle: (() => Promise<ArrayBuffer | null>) | undefined;
    let styleStrength = Number(nai.vibe_transfer_strength ?? .6);
    for (const c of plan.characters) {
      if (!c.id || !c.scope) continue;
      const choice = await castRefChoice(c.scope,c.id,c.name,bot,c.raw?.costume).catch(() => null);
      if (!choice || seen.has(choice.hash)) continue;
      const mode = choice.use || card.char_ref_mode;
      const strength = Number(choice.strength ?? card.char_ref_strength ?? .6);
      if (switchedOff(mode) || !(strength > 0)) continue;
      const parts = referenceParts(card.char_ref_image_type);
      if (mode === 'vibe' || (!parts.character && parts.style && !isReferenceNone(card.char_ref_image_type))) {
        if (style && !charStyle) {
          charStyle = () => castBytes(choice);
          styleStrength = strength;
        }
        continue;
      }
      if (isReferenceNone(card.char_ref_image_type) || !parts.character) continue;
      const bytes = await castBytes(choice);
      if (!bytes?.byteLength) continue;
      portraits.push({bytes, strength, style:false});
      seen.add(choice.hash);
      if (portraits.length === limit) break;
    }
    if (portraits.length) return portraits;
    const parts = referenceParts(nai.image_reference_type);
    const strength = Number(nai.image_reference_strength ?? .6);
    if (!switchedOff(nai.image_reference) && !isReferenceNone(nai.image_reference_type) && strength > 0 &&
      (parts.character || (style && parts.style))) {
      const bytes = await getReferenceImageBytes().catch(() => null);
      if (bytes?.byteLength) return [{bytes,strength,style:!parts.character}];
    }
    if (!style) return [];
    if (charStyle) {
      const bytes = await charStyle();
      if (bytes?.byteLength) return [{bytes,style:true,strength:styleStrength}];
    }
    const vibeStrength = Number(nai.vibe_transfer_strength ?? .6);
    if (!(vibeStrength > 0)) return [];
    const id = cleanText(presetId,120);
    const own = id ? await getPresetVibeTransfer(id).catch(() => null) : null;
    const bytes = own?.png || (!switchedOff(nai.vibe_transfer) ? await getVibeImageBytes().catch(() => null) : null);
    return bytes?.byteLength ? [{bytes,style:true,strength:vibeStrength}] : [];
  };
}
