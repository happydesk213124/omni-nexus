import { comicPageLine } from '../comic/page-prompt';
import { noteWordingKey } from '../tagging/author-note-presets';

/**
 * What the tagger is told about framing and the viewpoint person. Placed by code, never in a prompt file: a user who
 * rewrote their prompts still gets a rule the moment it applies to them.
 *
 * A comic uses the same frame vocabulary, even when the illustration setting is off.
 */

export const ASPECT_GUIDE = 'Upper-body shots → square.\nFace close-ups → landscape.';

/** 구도에 맞는 태그만: the tagger is asked to name each person's framing. */
export function frameHowTo(): string {
  return [
    '## Frame (per character, per shot or comic cut)',
    'Choose the camera first. For each person, set frame by the first and last visible body parts. Include everything visible, regardless of the action or point of interest.',
    '- cowboy: default framing, head to thighs. Use when hips or genitals must show with the head.',
    '- upper: head to waist, hips outside. only upper: tight head-and-chest crop.',
    '- full: head to feet (omit frame).',
    '- face: head and shoulders only.',
    '- body: shoulders to feet only when the entire head is outside the picture and both torso and legs show. A visible head from behind still counts as a head.',
    '- chest: shoulders to waist only, entire head and hips outside. belly: below chest to hips only.',
    '- waist view: tight waist-centered crop from chest to hips, no head or feet.',
    '- lower: hips and legs only, torso outside. feet: feet alone. hands: hands alone.',
    'For full (including omitted frame), body, lower or feet, add "barefoot" or "no shoes" to action when appropriate.',
    'Use a detail frame only when the crop isolates it: eyes, mouth, hair, armpits, belly, crotch, anus, ass, thighs. Combine separate visible parts ("chest, hands"; "mouth, hair"). Add back for a rear view ("upper, back").',
    'Example: head to waist while holding a cup → "upper". Only fingers around the cup → "hands".',
    'Match natural to the visible boundaries. Put visible acts in action. For ordinary characters a posture always goes in action.',
  ].join('\n');
}

/**
 * POV: the viewpoint person. One way to say them (they were also a `pov` list, and a switch beside it): they stay in
 * characters[] so the application knows who they are, and are never drawn as a person.
 */
export function povHowTo(natural: 'off' | 'short' | 'detailed' = 'off', comicNatural = false): string {
  return [
    '## POV (per shot or comic cut)',
    'Replace A and B with each character’s exact registered name. List the viewer first, then the other actors.',
    'From the viewer’s eyes, choose distance and tilt toward the focal point. Match each frame to its visible crop, accounting for foreground overlap. Then compose camera (comic base) and natural from these entries.',
    'Use pov only in the viewer frame, never in camera, situation or comic base. Omit head crop tags. Count visible viewer parts together as ONE slot within the limit, not a person. If using positions, set center_x and center_y at the main visible part or contact in the image (for comics, inside its panel on the full page).',
    'Viewer with no visible or active parts: {"name":"A","frame":"pov"}.',
    'Visible parts: "hands, pov", "feet, pov", "legs, pov", "thighs, pov" (thigh close-up), "ass, pov" (rear hip close-up), "torso, pov", "crotch, pov" (clothed or covered), "penis, pov" (visible). Combine as in "hands, penis, pov". Wider: "upper, pov" (to waist), "only upper, pov" (above waist), "body, pov" (torso and legs), "lower, pov" (hips and legs).',
    'If the female viewer’s own breasts are visible or directly involved, use "breasts, pov" for a chest close-up or "torso, pov" for a wider view.',
    'Mirrors or other reflections: keep the viewer first with POV. If reflected, repeat their exact name in a separate entry with the reflected frame and "reflection" in action, without POV.',
    'Assign each action to its performer and each expression to its owner. Viewer action: only movements and interactions of visible body parts or the active parts specified here. Prefix only the matching verb + object. Separate hand actions with commas.',
    'When the viewer uses their mouth or tongue, include the corresponding part even off-frame. Combine with visible parts. "mouth, pov" → "mouth#sucking candy". "tongue, pov" → "tongue#licking ice cream".',
    'For hand contact with the viewer’s unseen head, hair or face, describe the other character’s hand reaching toward the camera in the foreground. If contact must be shown and POV is optional, use third-person framing.',
    'Viewer behind someone → add back to their frame and 2::back view:: to their action; only if they look back over their shoulder, add 2::looking back::.',
    'Keep the actual gaze target. Only for eye contact, compare eye heights: higher subject → looking down at viewer, lower → looking up at viewer, level → looking at viewer. With look enabled, keep the target name in look and the up/down direction in action.',
    'Over-the-shoulder is third person: use "upper, back" for the foreground person instead of pov.',
    (natural !== 'off' || comicNatural) && 'In natural, call the viewpoint person the viewer. Start with camera position and aim (from below → upward, from above → downward). Describe what fills the frame, near edges and background depth as visible.',
    natural === 'short' && 'Short shot example: The camera tilts down over the railing toward the crowd below.',
    (natural === 'detailed' || comicNatural) && `Detailed ${natural === 'detailed' ? 'POV' : 'cuts[].natural'} example (low angle only, adapt to the scene): The camera sits well below the standing man, tilted sharply upward. His upper body fills the upper frame, his face high above the viewer. Rising steam softens the warm overhead lighting, with wet marble walls receding behind him.`,
  ].filter(Boolean).join('\n');
}

// Preserve custom notes in storage and keep the requirement last even after a user adds more text.
const VIEWER_REQUIRED = 'CRITICAL: Every POV illustration and every normal POV comic cut MUST include the viewpoint character in its own characters[0], even when completely unseen. POV rendering requires this character entry.';
export function povNoteMessage(note: string): string {
  const body = note.replaceAll(VIEWER_REQUIRED, '').trim();
  return ["# Priority: POV author's note", body, VIEWER_REQUIRED].filter(Boolean).join('\n');
}

export function comicPovHowTo(natural = false): string {
  return povHowTo('off', natural);
}

// The comic prompt's own lines about framing, word for word as shipped, and what each becomes. A cut used to carry its
// framing in its kind (closeup, upperbody), with rules per kind for the model to keep: which tags to leave out. Those
// tags are the application's to send or hold back, so the model could not keep them. Now a cut's people each carry a
// `frame`, and a close-up is one of its values.
const COMIC_LINES: ReadonlyArray<[string, string]> = [
  ['Maximum 6 character entries per page across all cuts; a person repeated in two cuts counts twice.', 'Maximum 6 visible character captions per page across cuts. Count repeats, exclude the POV viewer.'],
  ['Maximum 6 visible character captions per page across cuts. Count repeats, exclude the POV viewer.',
    'Share 6 character slots across the page. Count each drawn appearance again in each cut (2 + 3 means 1 left).'],
  ['- background: scenery only, characters = []. For cross_section describe the internal view in base.\n', ''],
  ['- name: use the same name in every cut. action: posture, movement and expression for this person. Repeat the current posture even in a close-up. For a POV viewer use the POV rules.',
    '- name: same identity across cuts. action: posture, movement and expression for visible actors, even in close-ups.'],
  ['- background: base = "2::no humans::, <place>"; characters = [].', '- background: base = place; characters = [].'],
  ['- closeup: base = "2::close-up::, woman|man, <body part>, <state>". Character action includes bare close-up plus details; omit clothes/hair/costume/wear_state.\n', ''],
  ['- cross_section: base = "2::cross-section::, <inside>" (e.g. womb, fetus); like closeup with bare cross-section.', '- cross_section: base = "2::cross-section::, <inside>" (e.g. womb, fetus).'],
  ['- upperbody: base = "upperbody, <place/camera>"; normal characters with bare upperbody in action, upper-body clothing/details only, never bottoms/legs/shoes.\n', ''],
  ['- costume = stored name or current outfit Danbooru tags. Retain now_wearing unless prose changes clothes.', '- costume = stored name or current outfit Danbooru tags; only on change.'],
  ['Never emit Nkoma (added by code), comic, manga, hatching or thick outlines.', 'Never emit Nkoma (added by code), comic, manga, hatching or thick outlines, nor looks, clothes or framing tags: the application adds those by frame.'],
  ['"source":"grab","costume":"maid","bubble"', '"source":"grab","bubble"'],
  ['{"name":"B","action":"surprised","target":"grab","costume":"shirt","bubble"', '{"name":"B","frame":"upper","action":"surprised","target":"grab","bubble"'],
];
const COMIC_ACTION_LINE = '- name; action = pose/expression and bare cut-kind tag when required, never weighted or clothing/state tags.';
// The frame line as shipped before `body` (a user may have copied it into their own prompt): replaced, not doubled.
const COMIC_FRAME_LINE_BEFORE = '- frame = how much of them this cut shows: cowboy, upper, chest, face, lower, feet or hands; a tight close-up names the spot: eyes, mouth, hair, armpits, belly, crotch, anus, ass, thighs. Two may be joined ("mouth, hair"); add back when seen from behind. Omit when the whole body shows. A close-up is a frame, not a cut kind.\n';
const COMIC_FRAME_LINE_PREVIOUS = '- frame = how much of them this cut shows: cowboy (head to thighs), upper (head to waist), face (head and shoulders), body (neck down, head cut off), chest (chest and belly only), lower (hips and legs only, nothing above the navel: with the chest or belly in, use body or cowboy), feet or hands; a tight close-up names the spot: eyes, mouth, hair, armpits, belly, crotch, anus, ass, thighs. Two may be joined ("mouth, hair"); add back when seen from behind. Omit when the whole body shows. A close-up is a frame, not a cut kind.\n'
  + '- Vary the frames across a page: one wide cut that shows where everyone is and what they do, then closer ones: a face for the reaction, a tight close-up on the spot the action is about. Never give every cut the same frame.';

const PRIOR_FRAME_LINE = '- cut_kind: normal, background, object or cross_section. For an object alone, use object with item and framing in base, characters = []. Use normal if hands are visible. For each person in normal cuts, use the shared frame rules. Vary the frames across a page.';
const PREVIOUS_CUT_KINDS = '- cut_kind: normal for people (including hands); use the shared frame rules. For background, object and cross_section, describe scenery, the item or the internal view entirely in base with characters: []. Vary the frames across a page.';
const COMIC_FRAME_LINE_BASE = '- cut_kind: normal, background, object or cross_section. For normal people cuts (including hands), use the shared frame rules. For background and object describe the scene or item in base with characters: []. Vary the frames across a page.';
const PRIOR_CONTINUITY = ' Move the camera while keeping posture, relative facing, contact, left/right positions and clothing across cuts and pages until the story changes them.';
const COMIC_CONTINUITY = ' Within a scene, vary the camera while keeping posture, relative facing, contact, left/right positions and clothing consistent.';

/**
 * The comic prompt with a cut's framing said by `frame`. Each shipped line is replaced only while it still stands word
 * for word; a prompt whose action line a user rewrote keeps their lines and gets the frame line after them. The older
 * cut kinds are still read from a reply (comic/page.ts): a rewritten prompt goes on asking for them.
 */
export function upgradeComicPrompt(prompt: unknown, pov = false): string {
  let text = String(prompt ?? '').replace(/\r\n/g, '\n');
  if (!text.trim()) return text;
  for (const [from, to] of COMIC_LINES) if (text.includes(from)) text = text.replace(from, () => to);
  text = text.replace(PRIOR_FRAME_LINE, COMIC_FRAME_LINE_BASE).replace(PREVIOUS_CUT_KINDS, COMIC_FRAME_LINE_BASE);
  // The combined tagger wraps the same stock example in comic_page instead of pages.
  text = text.split('\n').map(comicPageLine).join('\n');
  if (pov) text = text.split('\n').map(line => {
    if (!['526:15301x7', '514:1efvciz'].includes(noteWordingKey(line))) return line;
    const separate = line.trimStart().startsWith('{"pages":');
    const page = {"coords":"position","cuts":[{"cut_kind":"normal","base":"cafe, top panel, eye level","characters":[{"name":"A","frame":"hands, pov","action":"offering cup","center_x":0.35,"center_y":0.42},{"name":"B","frame":"upper","action":"sitting, smiling","center_x":0.5,"center_y":0.3}]},{"cut_kind":"object","base":"bottom inset, steaming cup","characters":[]}]};
    return JSON.stringify(separate ? {pages:[{shot_index:0,...page}]} : {comic_page:page});
  }).join('\n');
  const refRule = '- cross_section: Describe the internal view in base. If a penis should appear, you MUST include "characters":[{"name":"A"}] using its owner’s exact registered name. Without it, the penis may be omitted. This loads saved tags without a slot. Otherwise use "characters":[].';
  const COMIC_FRAME_LINE = COMIC_FRAME_LINE_BASE + COMIC_CONTINUITY + '\n' + refRule;
  if (text.includes(COMIC_FRAME_LINE)) return text;
  const previousFrame = COMIC_FRAME_LINE_BASE + COMIC_CONTINUITY;
  if (text.includes(previousFrame)) return text.replace(previousFrame, COMIC_FRAME_LINE);
  if (text.includes(COMIC_FRAME_LINE_BASE + PRIOR_CONTINUITY)) return text.replace(COMIC_FRAME_LINE_BASE + PRIOR_CONTINUITY, COMIC_FRAME_LINE);
  if (text.includes(COMIC_FRAME_LINE_BASE)) return text.replace(COMIC_FRAME_LINE_BASE, COMIC_FRAME_LINE);
  for (const previous of [COMIC_FRAME_LINE_PREVIOUS, COMIC_FRAME_LINE_BEFORE]) {
    const line = previous.split('\n')[0]!;
    if (text.includes(line)) return text.replace(line, COMIC_FRAME_LINE).replace('\n' + COMIC_FRAME_LINE_PREVIOUS.split('\n')[1], '');
  }
  if (text.includes(COMIC_ACTION_LINE)) return text.replace(COMIC_ACTION_LINE, () => `- name; action = pose/expression.\n${COMIC_FRAME_LINE}`);
  return `${text.trimEnd()}\n${COMIC_FRAME_LINE}`;
}
