import { garmentDetails, layerFilter, layers, outerCue, partBottomLayers } from './underwear';
/**
 * The same visible parts feed a viewer caption or a single-prompt backend.
 * Preserve contact roles only when the viewer has a caption of their own.
 */
import { cleanText, joinTags, splitTagTokens } from '../../core/util/text.ts';
import type { ShotCharacter } from '../../core/types.ts';
import { expandShotField, ensureCostumes, resolveCostumeWear } from './costume.ts';
import { footwearFilter, frameOf, pairedPovCrop, povLegCrop, povShowsTrunk, showsWhole, shoeKeys, wornInFrame, type Frame, type FramePart } from './frame.ts';
import { HALF_BOTTOM_TAGS, halfTopTags, TORN_TOP, TORN_BOTTOM, resolveWearState, wearOf, type WearState } from './wear-state.ts';
import { actsInView, withoutPostures } from './act-tags.ts';
import { normalizeGender, type CharacterInput } from './identity.ts';
import { normalizePenisSize, penisTags } from './looks-fields.ts';
import { povParts, viewerWearInFrame } from './pov.ts';
import { needsTorsoSlot } from './pov-slot.ts';
import { breastTags, isBreastSizeTag, plainTag } from './body-fields.ts';
import { applyInteractionKeys } from '../nai/action-tags.ts';
import { characterIsUnderage } from './tags.ts';
import { underageRules, withoutExposureTags } from './underage.ts';

export { isViewpoint } from './pov';

const PREFIX = /^(?:source|target|mutual)#\s*/i;
const HAS_PENIS = /\bpenis\b/i;

// Only the viewer's action carries these markers. Contact roles and hand actions stay independent.
function viewpointAction(action: unknown, detail: Frame | null): string {
  const raw = cleanText(action, 4000);
  if (!/(?:hands?|mouth|tongue)#/i.test(raw)) return raw;
  return splitTagTokens(raw).flatMap(tag => {
    const group = /^(-?\d+(?:\.\d+)?)::([\s\S]*)::$/.exec(tag);
    const content = group?.[2] ?? tag;
    if (!/(?:hands?|mouth|tongue)#/i.test(content)) return tag;
    return splitTagTokens(content).map(item => {
      const mark = /^(hands?|mouth|tongue)#\s*/i.exec(item);
      const phrase = item.slice(mark?.[0].length ?? 0).trim();
      if (!phrase) return '';
      const part = mark?.[1]?.toLowerCase();
      if ((part === 'mouth' || part === 'tongue') && detail?.names.includes(part)) {
        const text = phrase.replace(/^-?\d+(?:\.\d+)?::(.*)::$/, '$1').trim()
          .replace(/\s+with disembodied (?:mouth|tongue)$/i, '');
        return '2::' + text + ' with disembodied ' + part + '::';
      }
      const hand = part === 'hands' || part === 'hand';
      const text = hand && !/\bwith\s+(?:(?:both|one|left|right|my|the|his|her|their)\s+)*hands?\b/i.test(phrase)
        ? phrase.replace(/(?:::)?$/, ' with hands$&') : phrase;
      return group ? group[1] + '::' + text + '::' : text;
    });
  }).filter(Boolean).join(', ');
}

/** A worn tag as words of a phrase: a weight, NovelAI's brackets and underscores off. */
const words = (tag: string): string[] => {
  const group = /^-?\d+(?:\.\d+)?::([\s\S]*)::$/.exec(tag.trim());
  if (group) return splitTagTokens(group[1]).flatMap(words);
  const plain = tag.replace(/[{}[\]]/g, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  return plain ? [plain] : [];
};

// Combine isolated parts before adding POV. An independent POV cue can widen a tight crop.
function bodyTags(char: ShotCharacter, worn: ReturnType<typeof resolveCostumeWear>,
  frame: Frame | null, hands: boolean, who: string, outer: WearState, inner: ReturnType<typeof layers>,
  keep: (items: string[]) => string[], minor: boolean, filterLayers: ReturnType<typeof layerFilter>, explicitPenis: string): { tags: string[]; embedded: string } {
  const top = char.attire || worn.attire;
  const bottoms = char.bottoms || worn.bottoms;
  const spots = frame?.only?.get('lower');
  const torso = frame?.parts.has('upper'), legs = frame?.parts.has('lower') && !spots;
  const wide = torso || legs;
  const halves = wearOf(inner.state), clothes = wearOf(outer);
  const legsOnly = povLegCrop(char.frame);
  const build = splitTagTokens(worn.appearance).filter(t => /^(?:slender|slim|muscular|athletic|petite|lean|chubby|toned|skinny|plump|athletic build|delicate build)$/i.test(t));
  const details: string[] = [], result: string[] = [];
  const slot = (key: 'hands' | 'upper_body' | 'lower_body' | 'shoes') => splitTagTokens(cleanText(worn[key], 400));
  const possessive = who ? who + "'s" : '';
  // A crop can emit several phrases. Attach build once to the first limb or torso, never to a preceding genital detail.
  const physique = [...new Set(build)];
  const shoes = shoeKeys(worn.shoes);
  const usedLegwear = new Set<string>();
  let buildPlaced = false;
  function part(items: string[], label: string, traits: string[] = [], state = ''): void {
    // POV embeds clothes inside phrases, so joinTags cannot see duplicates between legs and feet.
    const clothing = [...new Set(keep(items).flatMap(words))];
    if (label !== 'hands' && label !== 'torso' && label !== 'breasts' && label !== 'feet') {
      for (const tag of clothing) usedLegwear.add(tag.toLowerCase());
    }
    const worn = clothing.filter(tag => label !== 'feet' || !usedLegwear.has(tag.toLowerCase())).join(' ');
    const mods = [...new Set(keep(traits).flatMap(words))];
    const named = mods.some(t => t.toLowerCase() === label || t.toLowerCase().endsWith(' ' + label));
    const useBuild = !buildPlaced && label !== 'crotch' && label !== 'hips' && label !== 'waist';
    const descriptors = useBuild ? physique.filter(t => !mods.some(mod => mod === t || mod.startsWith(t + ' '))) : [];
    if (useBuild) buildPlaced = true;
    const body = [...descriptors, state, ...mods, named ? '' : label].filter(Boolean).join(' ');
    const phrase = worn ? body + (label === 'hands' ? ' with ' : ' in ') + worn : body;
    if (wide) result.push([possessive, phrase, 'pov'].filter(Boolean).join(' '));
    else details.push(phrase);
  }
  function on(p: FramePart): string[] {
    if (outer === 'completely') return [];
    const view: Frame = { names: [], parts: new Set([p]), back: false, pov: true };
    const tags = joinTags(wornInFrame(bottoms, 'lower', view, shoes), wornInFrame(top, 'upper', view));
    if (p !== 'upper' && p !== 'lower') return splitTagTokens(tags);
    const visible = !minor && !!frame?.parts.has(p) && !frame.only?.has(p);
    return splitTagTokens(garmentDetails(filterLayers(tags), p === 'upper' ? 'top' : 'bottom', inner, visible));
  }
  function garment(side: 'top' | 'bottom', label: string, extra: string[]): void {
    const upper = side === 'top', half = halves[side];
    const items = clothes[side] === 'off' ? [] : on(upper ? 'upper' : 'lower');
    if (inner[side]) items.push(...splitTagTokens(inner[side]));
    const state = !inner[side] && half === 'off' && wide
      ? inner.state === 'completely' ? 'completely nude' : upper ? 'topless' : 'bottomless' : '';
    part(items, label, extra, state);
    if (inner[side]) result.push(outerCue(outer, side));
    if (half === 'torn') result.push(upper ? TORN_TOP : TORN_BOTTOM);
    if (half === 'half') result.push(upper ? halfTopTags(who === 'girl') : HALF_BOTTOM_TAGS);
  }

  if (hands) {
    const fingers = slot('hands').filter(t => outer !== 'completely' || /\b(?:fingers?|nails?|fingernails?|palms?|claws?)\b/i.test(t));
    part([...fingers, ...on('hands')], 'hands');
  }
  if (wide) {
    const upper = slot('upper_body');
    const lower = slot('lower_body').filter(t => !HAS_PENIS.test(t));
    if (torso && legs && inner.state === 'completely') {
      part([], 'body', [...upper, ...lower], 'completely nude');
    } else {
      if (torso) {
        // Frame parsing shares the chest crop. Keep an explicit close-up distinct in the caption.
        const focused = !minor && who === 'girl' && /\bbreasts?\b/i.test(String(char.frame).replace(/_/g, ' '));
        garment('top', focused ? 'breasts' : 'torso', upper);
      }
      if (legs) garment('bottom', 'legs', lower);
      // An intact waistband can show at the edge, but never ask for an off-screen undress state.
      else if (frame?.names.includes('upper') && clothes.bottom === 'on') {
        const waist = on('lower');
        if (waist.length) part(waist, 'waist');
      }
    }
  }
  if (spots?.has('thighs')) {
    const traits = slot('lower_body').filter(t => /\b(?:legs?|knees?|calves|thighs?)\b/i.test(t));
    const garments = clothes.bottom === 'off' ? [] : on('lower');
    const condition = clothes.bottom === 'half' ? 'partially lowered' : clothes.bottom === 'torn' ? 'torn' : '';
    if (condition && garments.length) garments.unshift(condition);
    part(garments, legsOnly ? 'legs' : 'thighs', traits, clothes.bottom === 'off' ? 'bare' : '');
  }
  // Embed one noun phrase. Extra custom tags and weighted groups keep their own boundaries.
  const embedded = explicitPenis && !wide
    ? splitTagTokens(explicitPenis).find(tag => /^[^:,]+ penis$/i.test(tag)) || 'penis' : '';
  if (embedded) details.push(embedded);
  if (spots?.has('genitals') || spots?.has('ass')) {
    if (!explicitPenis || inner.bottom || (clothes.bottom !== 'off' && frame?.pov && pairedPovCrop(char.frame))) garment('bottom', spots.has('ass') ? 'hips' : 'crotch', []);
    else if (halves.bottom === 'half') result.push(HALF_BOTTOM_TAGS);
    else if (halves.bottom === 'torn') result.push(TORN_BOTTOM);
  }
  if (frame?.parts.has('feet')) part([...on('feet'), ...(outer === 'completely' ? [] : slot('shoes'))], 'feet');
  if (details.length) {
    // One owner for the entire crop, even when several limbs share the same POV tag.
    const isolated = details.length === 1 && !!embedded;
    const prefix = isolated ? '' : buildPlaced ? possessive : [...physique, possessive].filter(Boolean).join(' ');
    result.unshift(['only', prefix, details.join(' and '), 'pov'].filter(Boolean).join(' '));
  }
  return { tags: result, embedded };
}

// A scene-level overlay otherwise attaches to the visible partner. Keep the original weight.
export function povCutaway(tags: string, frame: Frame | null): string {
  if (showsWhole(frame, 'lower')) return tags;
  return tags.replace(/(^|,)(\s*(?:-?[\d.]+::\s*)?)x[-_ ]?ray(?=\s*(?:::)?\s*(?:,|$))/gi, '$1$2cross-section');
}

/** Only a dedicated character caption can pair interaction verbs with another character. */
export function viewpointMainTags(...args: Parameters<typeof viewpointPrompt>): string {
  return viewpointPrompt(...args).tags;
}

export function viewpointPrompt(
  stored: CharacterInput | null | undefined,
  char: ShotCharacter,
  options: Parameters<typeof underageRules>[0] = undefined,
  besideMinor = false,
  destination: 'main' | 'caption' = 'main',
): { tags: string; wearOverride?: WearState } {
  const worn = resolveCostumeWear(stored || {}, char.costume, stored?.active_costume);
  if ([char.attire, char.bottoms, char.accessories].some(value => String(value).includes('['))) {
    const rows = ensureCostumes(stored).costumes;
    char = { ...char, attire: expandShotField(char.attire, worn.attire, 'attire', rows),
      bottoms: expandShotField(char.bottoms, worn.bottoms, 'bottoms', rows),
      accessories: expandShotField(char.accessories, '', 'accessories', rows) };
  }
  // Whose hand it is: a costume of another gender is drawn as that gender (as a caption is).
  const sex = normalizeGender(char.gender) || normalizeGender(worn.gender) || normalizeGender(stored?.gender);
  const who = sex === 'girl' || sex === 'boy' ? sex : '';
  // What is worn goes inside a part's tag, past the tag-by-tag filter below: for someone drawn under 18 it is filtered
  // here first, by the same list.
  const minor = besideMinor || characterIsUnderage(stored, char, underageRules(options));
  const said = frameOf(char.frame), old = povParts(char.pov);
  const footwear = footwearFilter(char.action, said);
  const keep = (items: string[]): string[] => {
    if (!footwear && !minor) return items;
    const tags = footwear ? footwear(items.join(', ')) : items.join(', ');
    return splitTagTokens(minor ? withoutExposureTags(tags) : tags);
  };
  const original = minor ? 'clothed' : resolveWearState(char, stored?.wear_state);
  const dressed = { ...stored, ...worn };
  // Keep the original shot intact: it also feeds continuity and the saved character state.
  const opened = !minor && said?.pov && (who === 'boy' || !!worn.penis_size) && pairedPovCrop(char.frame)
    ? partBottomLayers(dressed, char, original) : undefined;
  const state = opened?.state ?? original;
  const inner = layers(dressed, opened ?? char, state, options);
  const filterLayers = layerFilter(dressed, options, inner);
  const detail = said?.pov && !povShowsTrunk(char.frame) ? said : null;
  const rawAction = viewpointAction(char.action, detail);
  const action = footwear ? footwear(rawAction) : rawAction;
  const caption = destination === 'caption';
  const interaction = caption ? applyInteractionKeys({ ...char, action })
    : { action, tags: joinTags(char.source, char.target, char.mutual) };
  const acts = splitTagTokens(filterLayers(joinTags(char.pose, char.left_hand, char.right_hand, interaction.action, caption ? '' : interaction.tags)))
    .map(tag => caption ? tag.trim() : tag.replace(PREFIX, '').trim()).filter(Boolean)
    // `pov hands` the tagger wrote is said by the hands' own tag.
    .filter(tag => !/^pov(?: hands?)?$/i.test(tag));
  // What of them the shot shows: their frame (`hands, pov`, `lower, pov`), or the older list (hands, and the hips when
  // it names what is there). Their own tags are read against it as anyone's are: no face, no posture.
  if ((said?.pov && !said.parts.size && !said.names.length) || (!said && old?.size === 0)) {
    const overlays = who === 'girl' ? acts.filter(tag => povCutaway(tag, said) !== tag) : [];
    return { tags: joinTags('pov', ...overlays.map(tag => povCutaway(tag, said))) };
  }
  const parts = new Set<FramePart>(said ? said.parts : ['hands', ...(old?.has('penis') || old?.has('bottoms') ? ['lower' as const] : [])]);
  const allowsGenitals = !said || (parts.has('lower') && (!said.only?.has('lower') || said.only.get('lower')?.has('genitals')));
  if (!said && acts.some(tag => HAS_PENIS.test(tag))) parts.add('lower');
  parts.delete('hair'); parts.delete('face');
  const view: Frame = { names: [], parts, back: false, pov: true };
  // 성기 칸 · 직접 입력: the typed tags go with `penis` (looks-fields.ts `penisTags`); for someone drawn as under 18 only
  // a size is read, which the guard below takes out.
  const size = (minor ? normalizePenisSize(worn.penis_size) : penisTags(worn.penis_size)) || 'penis';
  const contacts = caption ? filterLayers(actsInView(interaction.tags, view, ['lower'])) : '';
  const own = splitTagTokens(joinTags(withoutPostures(actsInView(acts.join(', '), view)), contacts))
    .filter(tag => allowsGenitals || !HAS_PENIS.test(tag))
    .map(tag => tag.toLowerCase() === 'penis' ? size : tag);
  const covered = inner.details?.bottom && wearOf(inner.state).bottom === 'on';
  const explicit = !minor && !covered && said?.names.includes('genitals') === true
    && /\bpenis\b/i.test(String(char.frame).replace(/_/g, ' ')) && (who === 'boy' || !!worn.penis_size);
  const shown = explicit || (!said && old?.has('penis') === true) || own.some(tag => HAS_PENIS.test(tag));
  let chest = '';
  const femaleTorso = who === 'girl' && needsTorsoSlot(char);
  if (!minor && femaleTorso) {
    // Older rosters keep size in the upper-body or appearance line. Emit it only once.
    const upper = splitTagTokens(worn.upper_body);
    chest = breastTags(worn.breast_size)
      || [...upper, ...splitTagTokens(worn.appearance)].find(tag => isBreastSizeTag(plainTag(tag)))
      || 'breasts';
    worn.upper_body = upper.filter(tag => !isBreastSizeTag(plainTag(tag)) && plainTag(tag) !== 'breasts').join(', ');
  }
  const body = bodyTags(char, worn, said, parts.has('hands'), who, state, inner, keep, minor, filterLayers, explicit ? size : '');
  const visible = joinTags(...body.tags);
  const details = detail ? [
    detail.parts.has('hands') ? '1.5::disembodied hands::' : '',
    detail.names.includes('thighs') && povLegCrop(char.frame) ? '1.5::disembodied legs::' : '',
    detail.names.includes('feet') ? '1.5::disembodied feet::' : '',
    explicit ? '2::disembodied penis::' : '',
    detail.names.includes('mouth') && !own.some(tag => /\bwith disembodied mouth\b/i.test(tag))
      ? '2::disembodied mouth::' : '',
    detail.names.includes('tongue') && !own.some(tag => /\bwith disembodied tongue\b/i.test(tag))
      ? '2::disembodied tongue::' : '',
  ] : [];
  const extra = joinTags(...(who === 'girl' ? own.map(tag => povCutaway(tag, said)) : own), ...keep(splitTagTokens(filterLayers(char.accessories || ''))),
    !minor && !covered && shown && (explicit || !own.some(tag => HAS_PENIS.test(tag))) ? size : '');
  const remaining = body.embedded ? splitTagTokens(extra).filter(tag =>
    tag.toLowerCase() !== 'penis' && tag.toLowerCase() !== body.embedded.toLowerCase()) : [extra];
  const tags = viewerWearInFrame(joinTags(visible || 'pov', chest, ...remaining, ...details,
    caption && femaleTorso ? '2::hairless::' : ''), char.frame);
  // ╔══════════════════════════════════════════════════════════════════════════╗
  // ║ [여기부터] 절대 빼거나 약하게 바꾸지 말 것: 미성년으로 그려지는 시점 인물은 메인 프롬프트에서도 노출 태그를 뺀다 (underage.ts).
  // ╚══════════════════════════════════════════════════════════════════════════╝
  if (characterIsUnderage(stored, char, underageRules(options))) {
    return { tags: withoutExposureTags(splitTagTokens(tags).filter(tag => !HAS_PENIS.test(tag)).join(', ')) };
  }
  // ╔══════════════════════════════════════════════════════════════════════════╗
  // ║ [여기까지] 위 코드는 절대 빼거나 약하게 바꾸지 말 것.
  // ╚══════════════════════════════════════════════════════════════════════════╝
  return { tags, wearOverride: opened ? inner.state : undefined };
}
