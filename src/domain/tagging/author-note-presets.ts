// Reusable texts for the main tagger's author's note (`author_note`).
// The examples are written against the tagger's real output contract
// (prompts/tagger.txt, format.txt): `camera` lands in the main prompt, each
// entry of `characters[]` becomes its own NAI character caption with the
// registered looks prepended, and 1girl/1boy are counted from that cast only.

export interface AuthorNotePreset {
  id: string;
  name: string;
  text: string;
  builtin?: boolean;
}

export const AUTHOR_NOTE_PRESET_TEXT_LIMIT = 20_000;
const LIMIT_ITEMS = 100;

/** Stored rows only; examples are never persisted, so a later release can improve them. */
export function normalizeAuthorNotePresets(raw: unknown): AuthorNotePreset[] {
  const rec = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as { items?: unknown } : null;
  const rows = Array.isArray(raw) ? raw : Array.isArray(rec?.items) ? rec.items : [];
  const out: AuthorNotePreset[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const id = String(r.id ?? '').trim().slice(0, 80);
    const name = String(r.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
    // An example id must never be shadowed by a stored row.
    if (!id || !name || seen.has(id) || id.startsWith('example-')) continue;
    seen.add(id);
    out.push({ id, name, text: String(r.text ?? '').replace(/\r\n/g, '\n').trim().slice(0, AUTHOR_NOTE_PRESET_TEXT_LIMIT) });
    if (out.length >= LIMIT_ITEMS) break;
  }
  return out;
}

// English on purpose: the note rides along on every tagging call, and English costs a fraction of the tokens Korean
// does. Names stay Korean; they are UI labels. POV is not here: it has a note of its own (프롬프트 › 내 시점 (pov) 노트),
// read only on the replies drawn through the user's eyes.
type Example = [id: string, name: string, text: string];
// The user's quality pass (2026-12-13: their own wording made shorter, no instruction dropped; 11 names a person
// whose head is cut off without their hair, and has that person's own action say `head out of frame`: the tagger wrote
// it in camera alone, so their own caption went without it). English by request, it rides along on every tagging call.
const QUALITY = `Goal: intensely arousing images with striking composition and mood.
1 Speech: Korean, ≤6 chars, fits context.
2 Continuity: pose, sex position, location (e.g. bed) and wear_state carry across shots; no random stand/sit jumps, no clothes coming back.
3 Main prompt (natural language): layout, poses, hand positions, actions, camera, like a hand-made render. Camera view (upper body, dutch angle, from above...) in BOTH main and character prompts; vary angles, pick the exact one (high/low). Face focus -> close-up. Aroused/ecstatic faces: often heart eyes, as "heart-shaped pupils" + a detailed expression.
4 Character tags:
- appearance: always hair_color + hair_style (unknown: infer, blue clothes -> blue hair); never expressions.
- expression/gaze/pose -> action ("looking at brown hair boy").
- With frames on, use "only upper" for a strict waist crop, "upper" if bottoms may show.
- seen from behind -> 2::back head::, 2::back view:: in action.
- register every new character/animal/creature/monster; original = Danbooru "character (series)".
5 Contact: source = performer, target = receiver, the EXACT same English verb (no passive, no names, never "being sucked"); mutual = both at once. Expression/gaze/posture stay in action; no unmentioned acts.
6 NSFW: position + NSFW tags in mutual; carry positions over from prior shots; insertion -> "deep penetration"; facing -> "face to face"; when x-ray would make the shot hotter, 2::x-ray:: in the receiver's action (judge per shot, not always).
7 Structure: spread "line" (L12, L15...) evenly, no bias; exact location ("on bed") so no one stands by accident; character coords far apart (real hitboxes): too close merges tags into malformed bodies.
8 Dynamic scenes: "motion blur".
9 Posture: every character's action has one posture tag (standing, sitting, kneeling, squatting, all fours, or lying + on back / on stomach / on side), even in close-up, portrait or face-only shots with the body out of frame; "omit out-of-frame details" never applies to posture. Keep the previous shot's posture unless the message changes it.
10 Ongoing penetration: once started, it continues in every later shot until the message ends it (pulls out, finishes, separates). Meanwhile BOTH participants' action has "deep penetration, 2::sex::", even in a close-up or a shot about another act (kissing, breast sucking, groping). The source/target/mutual key stays with that other act; penetration is plain tags in action, never dropped for lack of a key.
11 Head cut off (head out of frame): their own action has "head out of frame"; natural and other people's actions name that person by age + gender only ("adult man", "adult woman").`;
// The user's junction / cross-section rules (2026-12-13), made shorter the same way. A pick of its own: they cost
// tokens on every tagging call and are not for every chat.
const QUALITY_SECTION = `12 Junction / cross-section: in sex with vaginal or anal penetration, creampie, or tongue inserted into vagina or anus, add a dedicated junction or cross-section panel when it fits the sequence.
- These panels: extreme close-up on the junction point; insertion clearly shown (shaft gripped by labia/anus, or tongue tip entering); side view or slight low angle preferred; simple or blurred background.
- Internal shots: cutaway or cross-section showing the penis or semen inside the vagina or anus. Creampie (vaginal or anal): semen coats the inner walls and the penis surface. Vaginal creampie: semen may be near the cervix, never only on the uterus with clean vaginal walls; naturally spread.
- Oral/fellatio: a mouth-and-throat cutaway or cross-section is allowed when it fits; never a vaginal or anal cross-section in an oral panel.
- Other panels: the normal framing rules above.`;
const EXAMPLES: Example[] = [
  ['quality', '퀄리티 향상', QUALITY],
  ['quality-section', '퀄리티 향상 + 단면도', `${QUALITY}\n${QUALITY_SECTION}`],
  ['cinematic', '영화 같은 연출', `[Cinematic]
Cut the reply's shots like a film: no two neighbouring shots share a framing or an angle.
- Opening or a new place: wide shot or full body from a readable angle (from above, from side); location names the place, the time and the light.
- Action: cowboy shot or upper body; dutch angle for tension, foreshortening for depth, motion blur for big movement.
- Emotional peak: close-up or portrait, depth of field, blurry background.
- Dialogue: from behind the listener, then a frontal shot of the speaker.
- With frames on, each person's frame follows the camera: full in the wide shot, upper or face in the close ones.
- Light: one or two that fit the time and source: backlighting, rim lighting, sunlight, light rays, sunset, moonlight, dim lighting.
- Never invent events, people or props for the staging.`],
  ['emotion', '감정 · 표정', `[Emotion]
Pick the reaction moments: the face after a line lands, not only the one who speaks.
- camera: close-up, portrait or upper body; one or two people; with frames on, frame face or upper.
- action names the feeling exactly: light blush, tearing up, trembling lips, furrowed brow, wide eyes, smirk, gentle smile, pout, biting lip.
- Every person's action has a gaze: looking at viewer, looking at another, looking away, looking down, averting eyes.
- A telling gesture when the text has one: hand on own chest, covering mouth, clenched fist, fidgeting, hugging own arms.
- Light that carries the mood: soft lighting, backlighting, light catching the tears.
- No feeling or line the text does not have.`],
  ['romance', '설렘 · 스킨십', `[Romance]
Prefer the moments two people touch or nearly touch.
- camera: the two close in frame (upper body, cowboy shot, close-up); from side to show the distance between them.
- Contact through source/target with the same verb: holding hands, headpat, hand on another's cheek, hug, leaning on shoulder; mutual when both do it at once (eye contact, holding hands).
- The reaction goes on the one receiving it: blush, flustered, shy smile, closed eyes, looking away.
- Soft light that fits the time: sunset, warm lighting, backlighting, bokeh, light particles.
- Only the touch the text has.`],
  ['action', '액션', `[Action]
Show the key action as setup -> impact -> reaction, each a shot of its own.
- camera: setup full body or cowboy shot; impact dutch angle, from below, foreshortening, close-up; reaction upper body.
- action names the motion: running, jumping, lunging, swinging, dodging, kicking, fighting stance, outstretched arm, dynamic pose.
- Speed and force as things you can see: motion blur, speed lines, impact lines, debris, dust cloud, sparks.
- Weapons and props on whoever holds them; keep sides, direction of travel and props the same across shots.
- Never merge two moments into one shot.`],
  ['daily', '일상 · 생활감', `[Everyday]
Draw the ordinary moments with the life in them.
- Prefer shots where the hands are busy with something the text has: cooking, eating, reading, holding a phone, carrying a bag, drinking from a cup.
- camera at eye level, cowboy shot or upper body; alternate a wide shot of the room with a closer one.
- location with the lived-in details the text gives: messy desk, kitchen counter, sofa, window light, plants.
- Relaxed postures in action: sitting, leaning, lying on sofa, stretching; natural expressions (light smile, yawning, half-closed eyes).
- Light that fits the hour: morning light, afternoon sun, lamp light at night.`],
  ['scenery', '장소 · 분위기', `[Scenery]
Give the place shots of its own when the text describes it or the scene moves.
- camera: wide shot, scenery, very wide shot; from above from a height, from below toward the sky or buildings.
- location names structure, material, time, weather and light: night sky, starry sky, sunset, overcast, rain, fog, snow, cherry blossoms, city lights, light rays.
- People present are small in it (very wide shot, from behind); with no one present leave characters empty (no humans is added for you).
- No people, buildings or props the text does not have.`],
];

export function authorNotePresetExamples(): AuthorNotePreset[] {
  return EXAMPLES.map(([id, name, text]) => ({ id: `example-${id}`, name, text, builtin: true }));
}

/** A wording as a short key, its length and an FNV-1a of it: an older shipped wording is known by this without being carried. */
export function noteWordingKey(text: unknown): string {
  const note = String(text ?? '').replace(/\r\n/g, '\n').trim();
  let hash = 0x811c9dc5;
  for (let i = 0; i < note.length; i++) { hash ^= note.charCodeAt(i); hash = Math.imul(hash, 0x01000193); }
  return `${note.length}:${(hash >>> 0).toString(36)}`;
}
/**
 * Every wording 퀄리티 향상 shipped with before this one. Picking an example
 * copies its text into the note, so a reworded example never reached a note picked earlier. A note that is one of these
 * letter for letter is that copy, untouched: it takes the wording of now (services/author-note-presets.ts). A note
 * edited by one letter is the user's own writing, matches none and is left alone.
 */
const QUALITY_FORMER: ReadonlySet<string> = new Set(['2693:1kbg58c', '1484:196ijq1', '1625:kv40mt', '1717:1ccoaxs', '1843:139mwo7', '2622:a8yw88', '2651:a8j4yj']);
export const QUALITY_EXAMPLE_ID = 'example-quality';
export const isFormerQualityNote = (text: unknown): boolean => QUALITY_FORMER.has(noteWordingKey(text));

/** Only refresh the combined preset when both its old main text and unchanged section match. */
export function formerQualityPick(text: string): string {
  const note = text.replace(/\r\n/g, '\n').trim();
  if (isFormerQualityNote(note)) return QUALITY_EXAMPLE_ID;
  const suffix = '\n' + QUALITY_SECTION;
  return note.endsWith(suffix) && isFormerQualityNote(note.slice(0, -suffix.length)) ? 'example-quality-section' : '';
}
