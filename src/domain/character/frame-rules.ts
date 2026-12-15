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
    '- body: neck down, the head cut off (head out of frame): torso, arms and legs.',
    '- chest: chest and belly only, no head, no hips.',
    '- lower: hips and legs only, nothing above the navel. If any of their chest or belly is in the picture it is not lower: body (head cut off) or cowboy (head in).',
    '- feet, hands: only those.',
    'A tight close-up names the spot instead: eyes, mouth, hair, armpits, belly, crotch, anus, ass, thighs. Two may be joined ("chest, hands"; "mouth, hair"). Add back when they are seen from behind and their face does not show ("upper, back").',
    'The app adds framing tags, visible looks and clothes (face keeps the top, upper also keeps bottoms), an expression only with the face in, an act between the legs only with the hips in; a posture always goes. So name the frame the picture really has, and widen it when more must be seen (breast sucking during sex that should still show the sex: "cowboy" or "body", not "chest"). Unsure: leave it out, and everything is sent.',
    'Keep camera angle and perspective. Do not repeat frame tags in action.',
  ].join('\n');
}

/**
 * POV: the viewpoint person. One way to say them (they were also a `pov` list, and a switch beside it): they stay in
 * characters[] so the application knows who they are, and are never drawn as a person.
 */
export function povHowTo(): string {
  return [
    '## POV (per shot)',
    'A shot seen through one person\'s eyes keeps that person in characters[] with `frame` ending in pov: "hands, pov" (their hands show), "lower, pov" (they look down at their own hips and legs), "feet, pov" (only their feet show), "thighs, pov" (their thighs), "mouth, pov" (their lips and tongue: they kiss or lick someone, their mouth at the edge of the picture). Join them when both show ("hands, feet, pov"; "mouth, hands, pov"). Someone kissing, licking, sucking or touching their feet or legs, or kneeling at their feet: their feet or legs are in the picture, so name them in the frame. Everyone else is an ordinary character; camera also gets pov. A shot that is not through their eyes has no pov, and they are drawn in full.',
    'The viewpoint person is not drawn as a person: only what their frame shows is sent (their hands; their lips, and their tongue when their action uses it; their legs and feet with what they wear there; their penis when it is in the picture), and the application adds those clothes and looks itself. Their action is what their hands, mouth or feet do (pov hands, grabbing, headpat, kiss, licking, foot on lap), plus penis only when it is in the picture. Never write their looks, clothes, face, expression, gaze or posture.',
    'Others get looking at viewer only when they look at this person. In `natural`, call this person the viewer and never describe their face or head.',
  ].join('\n');
}

/** POV in a comic page: the same rule, said of a cut. */
export function comicPovHowTo(): string {
  return 'POV cut: a cut seen through one person\'s eyes lists that person among its characters with frame ending in pov ("hands, pov"; "feet, pov" or "lower, pov" when their feet or legs show, as when someone kisses, licks or touches them; "mouth, pov" when their own lips or tongue show, as when they kiss or lick someone). They are not drawn as a person: their action is what their hands, mouth or feet do, and they take no bubble.';
}

// The comic prompt's own lines about framing, word for word as shipped, and what each becomes. A cut used to carry its
// framing in its kind (closeup, upperbody), with rules per kind for the model to keep: which tags to leave out. Those
// tags are the application's to send or hold back, so the model could not keep them. Now a cut's people each carry a
// `frame`, and a close-up is one of its values.
const COMIC_LINES: ReadonlyArray<[string, string]> = [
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

const COMIC_FRAME_LINE = '- cut_kind: normal, background, object or cross_section. For an object alone, use object with item and framing in base, characters = []. Use normal if hands are visible. For each person in normal cuts, use the shared frame rules. Vary the frames across a page.';

/**
 * The comic prompt with a cut's framing said by `frame`. Each shipped line is replaced only while it still stands word
 * for word; a prompt whose action line a user rewrote keeps their lines and gets the frame line after them. The older
 * cut kinds are still read from a reply (comic/page.ts): a rewritten prompt goes on asking for them.
 */
export function upgradeComicPrompt(prompt: unknown): string {
  let text = String(prompt ?? '').replace(/\r\n/g, '\n');
  if (!text.trim()) return text;
  for (const [from, to] of COMIC_LINES) if (text.includes(from)) text = text.replace(from, () => to);
  if (text.includes(COMIC_FRAME_LINE)) return text;
  for (const previous of [COMIC_FRAME_LINE_PREVIOUS, COMIC_FRAME_LINE_BEFORE]) {
    const line = previous.split('\n')[0]!;
    if (text.includes(line)) return text.replace(line, COMIC_FRAME_LINE).replace('\n' + COMIC_FRAME_LINE_PREVIOUS.split('\n')[1], '');
  }
  if (text.includes(COMIC_ACTION_LINE)) return text.replace(COMIC_ACTION_LINE, () => `- name; action = pose/expression.\n${COMIC_FRAME_LINE}`);
  return `${text.trimEnd()}\n${COMIC_FRAME_LINE}`;
}
