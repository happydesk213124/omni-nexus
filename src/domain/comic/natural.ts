/** Shared by separate comic calls and pages requested with the main tagger. */
export function comicNaturalInstruction(enabled: boolean): string {
  return enabled
    ? 'Comic natural supplement ON: keep each cuts[].base as the existing place/camera/composition/lighting comma tags. Also write cuts[].natural: 2–5 short English sentences about the visible composition of this cut only. Describe focus, relative placement, depth, perspective and light. Use spatial references such as left, foreground or center. Keep individual actions and expressions in characters[].action. This field is separate from shot-level natural.'
    : 'Comic natural supplement OFF: omit cuts[].natural; keep the existing cut base tags.';
}
