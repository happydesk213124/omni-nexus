/**
 * What the tagger is told about `frame` (frame.ts). Placed by code, never in a prompt file: a user who rewrote their
 * tagger prompt must still get the rule the moment they switch 구도에 맞는 태그만 on.
 */

/** 구도에 맞는 태그만: the field itself. */
export function frameHowTo(): string {
  return [
    '## Frame (per character, per shot)',
    '`frame`: how much of that person the picture shows, in one word: full (whole body; the default, leave the key out), upper (waist up), chest (torso only, no head), face (head only), lower (hips and legs), feet, hands. Two may be joined ("upper, hands"). Add back when they are seen from behind and their face does not show ("upper, back", "full, back").',
    'The application sends only the saved looks of what the frame shows (hair, eyes, top, bottoms, gloves, shoes, body parts), so name the frame the picture really has and never restate their looks. Unsure, or most of the body shows: leave it out.',
    'Write the framing in camera or their action too, as tags (close-up, breast focus, lower body, from behind).',
  ].join('\n');
}

/** POV with 구도에 맞는 태그만 on: the viewpoint person is named by their frame, in place of the older `pov` list. */
export function framePovHowTo(): string {
  return [
    '## POV (per shot)',
    'A shot seen through one person\'s eyes keeps that person in characters[] with a `frame` that ends in pov: "hands, pov" (only their hands show), "lower, pov" (they look down at themselves), "chest, pov". Everyone else in it is an ordinary character; camera also gets pov. A shot that is not through their eyes has no pov, and they are drawn in full.',
    'Their hair, eyes, face, height and age are left out for you, and their skin and build are added for you. Never write their looks.',
    'Their action holds only what is visible: pov hands, what the hands do; penis only when it is in the picture. No face, expression, or gaze.',
    'Their center_x 0.5, center_y 1.0: the bottom edge, past the usual center range. Others keep their own centers, so coordinates stay valid.',
    'Others get looking at viewer only when they look at this person. In `natural`, call this person the viewer and never describe their face or head.',
  ].join('\n');
}

/** POV 손만: one line under whichever POV rule is in the prompt. `framed`: the frame rule is, not the `pov` list. */
export function povHandsOnlyHowTo(framed: boolean): string {
  return [
    'POV hands only: of the viewpoint person the picture shows their hands and nothing else: no arms\' sleeves, torso, legs or clothes.',
    framed ? 'Their frame is always "hands, pov".' : 'Their `pov` is none, or penis when it is in the picture.',
    'Their action is what their hands do (pov hands, grabbing, headpat), plus penis only when it is in the picture.',
  ].join(' ');
}

/** 만화: a cut's people carry the same field, and a close-up names what it closes in on. */
export function comicFrameHowTo(): string {
  return 'Comic cuts: a cut character may carry `frame` as a shot character does (upper, chest, face, lower, feet, hands; plus back). A closeup or cross_section cut names what it closes in on: with a frame the application keeps that part\'s saved looks (a chest close-up keeps their top and chest size) instead of dropping every look, so do not restate them. Without one such a cut sends no looks, as before.';
}
