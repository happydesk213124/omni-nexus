import { comicPageLine } from './page-prompt';
import { LAST_COMIC_WEAR_RULE, PREVIOUS_COMIC_WEAR_RULE, WEAR_RULE_224, WEAR_RULE_COMIC } from '../character/wear-state';
import { noteWordingKey } from '../tagging/author-note-presets';

/**
 * The comic prompt as the main tagger gets it (만화 페이지 메인 태거와 함께). The same prompt also drives the separate
 * comic call, which needs every line; beside the main tagger's rules some of it is said twice, on every request. A line
 * is dropped or shortened only when it is still the shipped default word for word: a line the user rewrote is theirs
 * and goes as written. tests/comic-main-pack.test.mjs fails when prompts/comic.txt stops carrying these lines.
 */
const norm = (line: string) => line.trim().replace(/\s+/g, ' ');

/** Shipped line → what the main tagger gets instead ('' drops it). */
export const COMIC_MAIN_REPLACEMENTS: ReadonlyArray<readonly [string, string]> = [
  // The page lands in the shot's comic_page (the comic kind rules say so), never as a JSON of its own.
  ['Return raw JSON with pages, without markdown/commentary. Lay out each supplied comic shot as one page; follow supplied ordering. Copy its locked aspect (portrait/square/landscape).',
    'Lay out each comic shot as one page using the shot aspect.'],
  // The location rule (only on a change, one indoor/outdoor tag) is the shot's.
  ['Each page has shot_index, aspect, coords, cuts; optional location only on a change from prev_location, ending in exactly one indoor/outdoor tag.',
    'comic_page has coords and cuts. Include location only on a change.'],
  ['Each cut has cut_kind, base (English comma tags for place, panel size/region, camera and light), characters.',
    'Each cut is one shot: cut_kind, base (place, panel size/region, camera, light, situation), characters[] as in illustrations. Use bubble/text for dialogue.'],
  ['- name: use the same name in every cut. action: posture, movement and expression for this person. Repeat the current posture even in a close-up. For a POV viewer use the POV rules.', ''],
  ['- costume: stored name or outfit tags only on change. Cropping never changes an outfit.', ''],
  // The shot characters' contact and wear_state rules, word for word in meaning.
  ['- Contact verbs: doer source, receiver target with the SAME active verb, never passive voice. Shared acts use mutual on both entries. At most one of these keys per entry; omit without contact; keep contact out of action.',
    '- source/target/mutual: as for shot characters.'],
  [WEAR_RULE_COMIC,
    '- wear_state: as for shot characters, earlier cuts counted.'],
  ['Copy each supplied shot_index exactly. Keep the supplied page order.', ''],
  // The comic kind rules carry the same list for the separate tagger; written into the reply it means nothing.
  ['Ignore <img>, observation/insight/foreshadow blocks, <RP-Guide>, <AOS>, HTML comments and Upcoming lines.', ''],
];

const REPLACE = new Map<string,string>();
for (const [from, to] of COMIC_MAIN_REPLACEMENTS) {
  REPLACE.set(norm(from), to);
  REPLACE.set(norm(comicPageLine(from)), to);
}
REPLACE.set(PREVIOUS_COMIC_WEAR_RULE, '- wear_state: as for shot characters, earlier cuts counted.');
REPLACE.set(WEAR_RULE_224, '- wear_state: as for shot characters, earlier cuts counted.');
REPLACE.set(LAST_COMIC_WEAR_RULE, '- wear_state: as for shot characters, earlier cuts counted.');
REPLACE.set('- wear_state = clothed/torn/top_half/bottom_half/half/topless/bottomless/completely (half = clothes on but opened or pulled aside; completely = naked; no nude; "topless, bottom_half" when the halves differ); only on change from previous state or earlier entries for that person.', '- wear_state: as for shot characters, earlier cuts counted.');
// A custom pack may still contain the previous unedited wear rule.
REPLACE.set('- wear_state = clothed/torn/topless/bottomless/nude/completely; only on change from previous state or earlier entries for that person.',
  '- wear_state: as for shot characters, earlier cuts counted.');

export function comicPackForMainTagger(text: string): string {
  return text.split(/\r?\n/).flatMap(line => {
    // Only unwrap the bundled example. User examples may describe another schema.
    if (line.trimStart().startsWith('{"pages":[') && ['526:15301x7','546:w0rx2y'].includes(noteWordingKey(line))) {
      const [page] = JSON.parse(line).pages;
      delete page.shot_index;
      delete page.aspect;
      return [JSON.stringify({comic_page:page})];
    }
    const to = REPLACE.get(norm(line));
    return to === undefined ? [line] : to ? [to] : [];
  }).join('\n');
}
