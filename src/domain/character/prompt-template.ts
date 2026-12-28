/** Retired stock new-character sections are replaced without changing stored edits. */
export function scenePromptWithoutLegacyLooks(text: string): string {
  return text
    .replace('- camera: framing/viewpoint tags.', '- camera: angle, distance and framing.')
    .replace('Follow the supplied shot count, character cap, placement and aspect instructions.', 'Follow image count, placement and aspect instructions.')
    .replace(/^- weapon: "on" when accessories-tab weapons\/props should appear, otherwise omit\/"off"\.\r?\n?/m, '')
    .replace('- attire/bottoms/accessories: only changed tags', '- attire/bottoms: only changed tags')
    .replace('- Shot attire/bottoms/accessories: omit unchanged fields.', '- Shot attire/bottoms: omit unchanged fields.')
    .replace(`- natural: follow the supplied V4/V5 Natural instructions, not comma tags. For V5, positions go here and acts in characters[].action. Never Korean/romanized display names or him/her/his. Attach original without a comma, e.g. looking at red hair girl's makima.`,
      `- natural: follow the supplied composition and language rules.`)
    .replace(`- action: comma-separated gaze, pose, hands, face and emotion tags; omit out-of-frame details. No separate gaze/pose/left_hand/right_hand/eye_expression/mouth_expression/emotion keys.`,
      `- action: visible pose, hands, expression and emotion. Follow the gaze rule below.`)
    .replace(/## New characters \(unknown OR incomplete\)[\s\S]*?(?=## Shots)/,
      '## New characters\nUse the shared character appearance rules.\n\n')
    .replace(/^Separate hair color\/style\/eyes\/height\/age\/anatomy into their slots;.*$/m,
      'Apply the shared character rules to costume fields as well.');
}

export function gazeRule(enabled: boolean): string {
  return enabled
    ? 'Gaze: when eyes are visible and aimed at another person in the same shot or cut, put their exact name in the observing character JSON, e.g. {"name":"A","look":"B","action":"standing"}. Otherwise omit look and use action for directions or objects. Keep contact in source/target/mutual.'
    : 'Gaze: use a simple action tag for visible gaze, e.g. looking at another, looking at girl, looking at boy or looking at viewer.';
}

export const SHOT_PROPS_RULE = 'Shot/cut characters[].accessories: pick only relevant visible props from their equipment as comma-separated tags. Repeat while visible. Omit when unused.';
