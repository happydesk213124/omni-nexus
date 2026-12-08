/**
 * The pictures a ComfyUI workflow can ask for: a region mask and a reference
 * picture for each character, the one picture sent with every image (`[[ref]]`)
 * and the shared vibe picture.
 *
 * Only the holes the workflow actually contains are uploaded. A hole whose image
 * does not exist (no character in that slot, no reference stored for it, switched
 * off) still gets a real file — a black one — because LoadImage fails validation on
 * an empty name, and a workflow built for three characters must still run for one.
 * Its `_strength` and `_fidelity` are then 0, which is what a workflow wires into
 * the IPAdapter weight. (`[[ref]]` was left empty once: a workflow that held it
 * stopped at LoadImage for every picture drawn with no reference, an example
 * picture among them.)
 *
 * Each picture has the two numbers the settings take, 세기 and 충실도, as
 * `_strength` (0–5) and `_fidelity` (0–1). `_weight` is the older name: the
 * strength stopped at 1, as it was given before.
 */
import { u8ToArrayBuffer } from '../../core/util/bytes.ts';
import { encodeMaskPng } from '../../core/util/png-mask.ts';
import { characterRegions, comfyImageHoles, COMFY_REGION_SLOTS, pixelBox, type RegionCaption } from '../../domain/comfy/regions.ts';

export interface ComfyRegionImages {
  /** Reference picture per caption index; null where the character has none. */
  charRefs?: ReadonlyArray<ArrayBuffer | null>;
  /** The same order: a character's own 세기 · 충실도, and whether they are drawn after the mood alone (Vibe). */
  charRefOptions?: ReadonlyArray<{ strength?: number; fidelity?: number; vibe?: boolean } | null>;
  vibe?: ArrayBuffer | null;
  /** The one picture sent with every image (모든 그림에 › 정밀 참고), for `[[ref]]`. */
  all?: ArrayBuffer | null;
  /** 세기 of a character's reference with none of their own (`[[charN_ref_strength]]`). */
  refWeight?: number;
  /** 충실도 of a character's reference with none of their own (`[[charN_ref_fidelity]]`). */
  refFidelity?: number;
  /** `[[vibe_strength]]` · `[[vibe_fidelity]]` when a vibe picture exists. */
  vibeWeight?: number;
  vibeFidelity?: number;
  /** `[[ref_strength]]` · `[[ref_fidelity]]` when that picture exists. */
  allStrength?: number;
  allFidelity?: number;
}

/** Puts one file into ComfyUI's input folder and returns the name LoadImage takes. */
export type ComfyUpload = (bytes: ArrayBuffer, label: string) => Promise<string>;

const clamp = (n: unknown, fallback: number, max: number) => {
  const v = Number(n);
  return Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : fallback;
};
/** 세기 goes to 5 (what NovelAI 5 takes), 충실도 to 1. */
const STRENGTH_MAX = 5;

/** A picture's two numbers under `name`, and its older `_weight` where it had one; all 0 when the picture is not there. */
function numbers(name: string, has: boolean, strength: unknown, fidelity: unknown, older = true): Record<string, number> {
  const s = has ? clamp(strength, 0.6, STRENGTH_MAX) : 0;
  return { [`${name}_strength`]: s, [`${name}_fidelity`]: has ? clamp(fidelity, 1, 1) : 0, ...(older ? { [`${name}_weight`]: Math.min(1, s) } : {}) };
}

/** Uploads what the workflow asks for and returns the placeholder values naming them. */
export async function comfyRegionImageValues(
  workflowJson: unknown,
  captions: readonly RegionCaption[],
  width: number,
  height: number,
  images: ComfyRegionImages,
  upload: ComfyUpload,
): Promise<Record<string, string | number>> {
  const holes = comfyImageHoles(workflowJson);
  const values: Record<string, string | number> = {};
  let blank = '';
  const blankName = async () => {
    blank ||= await upload(u8ToArrayBuffer(encodeMaskPng(64, 64, null)), 'blank');
    return blank;
  };
  const boxes = characterRegions(captions);
  for (let n = 1; n <= COMFY_REGION_SLOTS; n += 1) {
    const i = n - 1;
    if (holes.masks.has(n)) {
      values[`char${n}_mask`] = i < captions.length
        ? await upload(u8ToArrayBuffer(encodeMaskPng(width, height, pixelBox(boxes[i]!, width, height))), `char${n}-mask`)
        : await upload(u8ToArrayBuffer(encodeMaskPng(width, height, null)), `char${n}-mask`);
    }
    const ref = i < captions.length ? images.charRefs?.[i] : null;
    const hasRef = Boolean(ref && ref.byteLength > 0);
    const own = hasRef ? images.charRefOptions?.[i] : null;
    Object.assign(values, numbers(`char${n}_ref`, hasRef, own?.strength ?? images.refWeight, own?.fidelity ?? images.refFidelity));
    values[`char${n}_ref_vibe`] = hasRef && own?.vibe === true ? 1 : 0;
    if (holes.refs.has(n)) values[`char${n}_ref`] = hasRef ? await upload(ref!, `char${n}-ref`) : await blankName();
  }
  const hasVibe = Boolean(images.vibe && images.vibe.byteLength > 0);
  Object.assign(values, numbers('vibe', hasVibe, images.vibeWeight, images.vibeFidelity));
  if (holes.vibe) values.vibe = hasVibe ? await upload(images.vibe!, 'vibe') : await blankName();
  const hasAll = Boolean(images.all && images.all.byteLength > 0);
  Object.assign(values, numbers('ref', hasAll, images.allStrength, images.allFidelity, false));
  if (holes.ref) values.ref = hasAll ? await upload(images.all!, 'ref') : await blankName();
  return values;
}
