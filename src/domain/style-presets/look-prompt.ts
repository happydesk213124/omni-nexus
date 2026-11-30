/** Fixed framing belongs to the generated sample, never the saved preset. */
export const PRESET_LOOK_TAIL = '2::1girl, solo, orange hair, blue eyes, dress::';
export const EXAMPLE_SHOT_TAIL = '4::solo, portrait, white background::';
/**
 * A picture drawn to be a reference (Precise Reference, Vibe). NovelAI's own advice for one: "a full body shot of a
 * standing character in a neutral pose on a basic background", the character as large as the canvas lets it be.
 */
export const REFERENCE_SHOT_TAIL = '4::solo, full body, standing, white background::, straight-on, looking at viewer, arms at sides, simple background';
export const REFERENCE_SHOT_NEGATIVE = 'cropped, close-up, portrait, multiple views, out of frame, text, speech bubble';
export function joinCharacterPreviewPrompt(pos: unknown): string {
  return String(pos ?? '').replace(/\s+/g, ' ').trim();
}
function appendOnce(pos: unknown, tail: string): string {
  const base = joinCharacterPreviewPrompt(pos);
  if (!base) return tail;
  if (base.toLowerCase().includes(tail.toLowerCase())) return base;
  return base.replace(/,\s*$/, '') + ', ' + tail;
}
export function joinExampleShotPrompt(pos: unknown): string { return appendOnce(pos, EXAMPLE_SHOT_TAIL); }
export function joinReferenceShotPrompt(pos: unknown): string { return appendOnce(pos, REFERENCE_SHOT_TAIL); }
export function joinPresetLookPrompt(pos: unknown): string { return appendOnce(pos, PRESET_LOOK_TAIL); }
