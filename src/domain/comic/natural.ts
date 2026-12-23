/** Shared by separate comic calls and pages requested with the main tagger. */
export function comicNaturalInstruction(enabled: boolean): string {
  return enabled
    ? 'Comic natural supplement ON: keep each cuts[].base as place/camera/composition/lighting comma tags. Write cuts[].natural separately: 2–5 short English sentences about the visible composition of this cut only. Establish camera position and angle, then subject placement and scale within the panel, then depth and light. Identify subjects by position or role. Keep individual actions and expressions in characters[].action and contact in source/target/mutual.'
    : 'Comic natural supplement OFF: omit cuts[].natural; keep the existing cut base tags.';
}
