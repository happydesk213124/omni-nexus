/**
 * What the tagger is told about framing and the viewpoint person. Placed by code, never in a prompt file: a user who
 * rewrote their prompts still gets a rule the moment it applies to them.
 *
 * A comic uses the same frame vocabulary, even when the illustration setting is off.
 */

/** 구도에 맞는 태그만: the tagger is asked to name each person's framing. */
export function frameHowTo(): string {
  return [
    '## Frame (per character, per shot or comic cut)',
    '`frame`: which part of that person is inside the picture. Look at where the picture cuts them and pick the one value that covers everything of them that shows:',
    '- full: head to feet (the default: leave the key out).',
    '- cowboy: head to thighs, feet cut off.',
    '- upper: upper body, bottoms may peek in. only upper: strictly above the waist, no bottoms visible.',
    '- face: head and shoulders only (a face close-up, a portrait).',
    '- body: shoulders to feet, emphasizing torso, waist and legs.',
    '- chest: shoulders to waist, chest in focus. belly: below chest to hips, midriff in focus.',
    '- lower: hips and legs only. For a wider crop use body (shoulders to feet) or cowboy (head to thighs).',
    '- feet, hands: only those.',
    'A tight close-up names the spot instead: eyes, mouth, hair, armpits, belly, crotch, anus, ass, thighs. Two may be joined ("chest, hands"; "mouth, hair"). Add back when they are seen from behind and their face does not show ("upper, back").',
    'The app adds framing tags, visible looks and clothes (face keeps the top, upper also keeps bottoms), an expression only with the face in, an act between the legs only with the hips in; a posture always goes. So name the frame the picture really has, and widen it when more must be seen (breast sucking during sex that should still show the sex: "cowboy" or "body", not "chest"). Unsure: leave it out, and everything is sent.',
    'Keep camera angle and perspective. Describe visible regions and crop boundaries in natural. Use frame for framing, action for visible acts and posture.',
  ].join('\n');
}

/**
 * POV: the viewpoint person. One way to say them (they were also a `pov` list, and a switch beside it): they stay in
 * characters[] so the application knows who they are, and are never drawn as a person.
 */
export function povHowTo(): string {
  return [
    '## POV (per shot or comic cut)',
    'For first person put "pov" in camera (comic: cut base) AND include exactly one viewer in that shot or cut’s characters[], even when invisible. Use their exact roster name.',
    'Example (A sees B): {"characters":[{"name":"B","frame":"cowboy"},{"name":"A","frame":"pov"}]}. Replace A and B with actual names.',
    'Viewer frame: "pov" if unseen. If visible, specify the parts: "hands, pov", "upper, pov" (waist visible), "only upper, pov" (no bottoms), "body, pov" (shoulders to feet), "lower, pov", "feet, pov", "thighs, pov", "mouth, pov"; combine as needed.',
    'For the viewer only: action describes visible movement, omit posture, looks, gaze and dialogue. In natural call them the viewer. Others look at viewer only for eye contact. Over-the-shoulder is third person: use "upper, back" for the foreground person instead of pov.',
  ].join('\n');
}

export function comicPovHowTo(): string {
  return povHowTo();
}

// The comic prompt's own lines about framing, word for word as shipped, and what each becomes. A cut used to carry its
// framing in its kind (closeup, upperbody), with rules per kind for the model to keep: which tags to leave out. Those
// tags are the application's to send or hold back, so the model could not keep them. Now a cut's people each carry a
// `frame`, and a close-up is one of its values.
const COMIC_LINES: ReadonlyArray<[string, string]> = [
  ['Maximum 6 character entries per page across all cuts; a person repeated in two cuts counts twice.', 'Maximum 6 visible character captions per page across cuts. Count repeats, exclude the POV viewer.'],
  ['Count repeats, exclude the POV viewer.', 'Count repeats. The POV viewer stays in characters[] but uses no caption slot.'],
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

const COMIC_FRAME_LINE_BASE = '- cut_kind: normal, background, object or cross_section. For an object alone, use object with item and framing in base, characters = []. Use normal if hands are visible. For each person in normal cuts, use the shared frame rules. Vary the frames across a page.';
const COMIC_CONTINUITY = ' Move the camera while keeping posture, relative facing, contact, left/right positions and clothing across cuts and pages until the story changes them.';

/**
 * The comic prompt with a cut's framing said by `frame`. Each shipped line is replaced only while it still stands word
 * for word; a prompt whose action line a user rewrote keeps their lines and gets the frame line after them. The older
 * cut kinds are still read from a reply (comic/page.ts): a rewritten prompt goes on asking for them.
 */
export function upgradeComicPrompt(prompt: unknown): string {
  let text = String(prompt ?? '').replace(/\r\n/g, '\n');
  if (!text.trim()) return text;
  for (const [from, to] of COMIC_LINES) if (text.includes(from)) text = text.replace(from, () => to);
  const COMIC_FRAME_LINE = COMIC_FRAME_LINE_BASE + COMIC_CONTINUITY;
  if (text.includes(COMIC_FRAME_LINE)) return text;
  if (text.includes(COMIC_FRAME_LINE_BASE)) return text.replace(COMIC_FRAME_LINE_BASE, COMIC_FRAME_LINE);
  for (const previous of [COMIC_FRAME_LINE_PREVIOUS, COMIC_FRAME_LINE_BEFORE]) {
    const line = previous.split('\n')[0]!;
    if (text.includes(line)) return text.replace(line, COMIC_FRAME_LINE).replace('\n' + COMIC_FRAME_LINE_PREVIOUS.split('\n')[1], '');
  }
  if (text.includes(COMIC_ACTION_LINE)) return text.replace(COMIC_ACTION_LINE, () => `- name; action = pose/expression.\n${COMIC_FRAME_LINE}`);
  return `${text.trimEnd()}\n${COMIC_FRAME_LINE}`;
}
