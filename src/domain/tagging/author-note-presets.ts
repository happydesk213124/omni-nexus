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
// The quality note follows the active shot and gaze settings.
const QUALITY = `1 Goal: striking composition and mood.
2 Continuity: keep pose, position, location and clothing within a scene. New scene/time skip: infer staging; write wear_state="clothed" for each character at first appearance, even if redressing is unstated, unless current context indicates otherwise.
3 Main prompt: if natural enabled, describe visible composition, spacing, light. Vary angles in camera; close-up for face focus. Heart eyes: "heart-shaped pupils" + detailed expression.
4 Character tags:
- appearance: always hair_color + hair_style; infer unknowns (blue clothes → blue hair); never expressions.
- Expression/pose → action. Gaze: exact name in separate field if enabled; else "looking at another" or "looking at girl".
- Frames on: frame covers everything visible for each person. "cowboy" = default, head to thighs, for hips or genitals visible with the head. "upper" = head to waist, hips outside. "only upper" = tight head-and-chest crop. Omit frame for head to feet.
- Third-person view: protagonist watching others → prefer over-the-shoulder. Frontal face-to-face → nearer character's action: 2::back head::, 2::back view::.
- Register every new character/animal/creature/monster; original = Danbooru "character (series)".
5 Contact: source=performer, target=receiver; EXACT same English verb, no passive/names. mutual=both simultaneously. Expression/posture → action; no unmentioned acts.
6 NSFW: position + NSFW tags in mutual; carry positions from prior shots. Always specify the exact shared position in mutual, even in body-part close-ups. Maintain it until the position changes. insertion → "deep penetration"; facing → "face to face". If x-ray hotter, 2::x-ray:: in receiver's action (judge per shot, not always).
7 Structure: spread "line" (L12, L15...) evenly, no bias. Exact location ("on bed") to prevent accidental standing. Space character coords by real hitboxes; avoid tag merging/malformed bodies.
8 Dynamic scenes → "motion blur".
9 Posture: Give each depicted character one posture tag in action: standing, sitting, kneeling, squatting, all fours, or lying + on back/on stomach/on side. Required even off-frame, close-up, portrait or face-only; overrides out-of-frame omission. Persist unless message changes it.
10 Ongoing penetration: once started, continues every later shot until message ends it (pulls out, finishes, separates). BOTH actions have "deep penetration, 2::sex::", even in close-up or other-act shot (kissing, breast sucking, groping). source/target/mutual key stays with other act; penetration plain tags in action, never dropped for lack of key.
11 Describe only visible body regions. Define crop boundaries by the first and last visible body parts.`;
const QUALITY_SECTION = `12 Junction/cross-section: for sex with vaginal/anal penetration, creampie, or tongue in vagina/anus, add dedicated junction or cross-section panel when fits sequence.
- These panels: extreme close-up on junction; insertion clear (shaft gripped by labia/anus, or tongue tip entering); side or slight low angle preferred; simple/blurred background.
- Internal: cutaway/cross-section showing penis or semen inside vagina/anus. Creampie (vaginal/anal): semen coats inner walls + penis surface. Vaginal creampie: semen near cervix ok, never only on uterus with clean vaginal walls; naturally spread.
- Oral/fellatio: mouth-and-throat cutaway/cross-section allowed if fits; never vaginal/anal cross-section in oral panel.
- Other panels: normal framing rules.`;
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
- For visible eyes use the active gaze rule. Direction examples: looking at viewer, looking away, looking down.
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
const QUALITY_FORMER: ReadonlySet<string> = new Set(['2670:10hz2hw', '2693:1kbg58c', '1484:196ijq1', '1625:kv40mt', '1717:1ccoaxs', '1843:139mwo7', '2622:a8yw88', '2651:a8j4yj', '2574:j8rzf4', '2169:1f917eq', '2211:1m95l3h', '2262:y2f8d2', '2279:nfqk94', '2328:19jvmrr', '2330:ur1dyf', '2449:104xm06', '2560:1pyt3z7', '2561:gsmbvk', '2638:3hnt2c', '2577:1lrax1c']);
export const QUALITY_EXAMPLE_ID = 'example-quality';
export const isFormerQualityNote = (text: unknown): boolean => QUALITY_FORMER.has(noteWordingKey(text));

/** Only refresh the combined preset when both its old main text and unchanged section match. */
export function formerQualityPick(text: string): string {
  const note = text.replace(/\r\n/g, '\n').trim();
  if (isFormerQualityNote(note)) return QUALITY_EXAMPLE_ID;
  const split = note.indexOf('\n12 ');
  if (split < 0 || !isFormerQualityNote(note.slice(0, split))) return '';
  const section = note.slice(split + 1);
  return section === QUALITY_SECTION || noteWordingKey(section) === '883:1mf1kgy' ? 'example-quality-section' : '';
}
