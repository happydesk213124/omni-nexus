import { isPovCaption, comicPovSlots } from '../character/pov-slot';
import { cleanViewerCaption, isViewpoint, viewerWearInFrame } from '../character/pov';
import { sizeRegistration } from '../character/body-llm';
import { promptAliases } from '../character/identity';
import { stateGuidance } from '../character/state-memory';
import type { CardSettings, CharacterRecord, ShotCharacter, TaggedShot } from '../../core/types';
import { joinTags } from '../../core/util/text';
import { cardFlagOn } from '../nai/routing';
import { costumeCatalog, resolveCostumeFields } from '../character/costume';
import { activePovShare } from '../character/pov-share';
import { characterMaxLimit } from '../character/tags';
import { inlineBracket, inlineTag } from './inline-shot-pattern';
import { costumeRegistration, visibleThroughClothes } from './costume-rules';

export function liteImageCount(min: number, max: number): string {
  return min === max ? String(min) : min + '–' + max;
}

export function liteRules(card: CardSettings, min: number, max: number, inline: boolean, comic: number, texts: { tagger: string; format: string; comic: string; comicNote: string; povNote: string }): string {
  const pov = activePovShare(card);
  const cast = inline && card.stream_inline_cast_first !== false;
  const bracket = inlineBracket(card.stream_tag_bracket);
  const registration = cast ? 'opening cast' : inline ? 'first appearance' : 'root';
  const uw = card.underwear_enabled ? ',underwear_top,underwear_bottom' : '';
  return [
    texts.tagger,
    stateGuidance(card),
    inline ? '' : 'Raw JSON {"scenes":[{"shots":[...]}]}. Place '+liteImageCount(min,max)+(max === 1 && min === 1 ? ' shot' : ' shots')+' at relevant L numbers using line.',
    texts.format, 'Max '+characterMaxLimit(card)+' slots per image.',
    'Set location to place tags on the first shot and every scene change. Include the setting in every main. Favor square for upper body, landscape for faces, portrait for full figures.',
    cardFlagOn(card.no_humans_when_no_char) ? 'Add no humans to main only for empty scenes with no people or body parts visible.' : '',
    cast ? 'Inside the visible reply, after any required headers and before prose, write one opening cast line (counts as zero images): '+inlineTag(bracket,'inxc')+'{"place":"...","new_characters":[]'+(card.costume ? ',"new_costumes":[]' : '')+'}'+inlineTag(bracket,'/inxc')+' Omit any empty list.' : '',
    'Register new people once ('+registration+'): new_characters:[{name,surname,given_name,surname_variants[],given_name_variants[],aliases[],original,gender,hair_color,hair_style,eye_color,age,height,appearance,face,breast_size,penis_size,upper_body,lower_body,hands,attire,bottoms,shoes,accessories'+uw+'}]. Split names into surname and given_name with Korean and English variants. For known source characters, original = exact Danbooru character tag, otherwise empty. Stable details only.',
    sizeRegistration,
    card.costume ? 'Use exact characters[].costume names. '+(cast || !inline ? registration : 'first wearing block')+': new_costumes:[{name,costumes:[{name,...outfit fields,...changed looks}]}].' : '',
    card.costume ? costumeRegistration(!!card.underwear_enabled) : '',
    'Carry state across replies. Keep clothing and wear state across shots until changed explicitly or reasonably implied by time or context. Record changes in characters[]. Off-screen changes omit tags and cost no slot, e.g. {"name":"Mira","wear_state":"clothed"}.',
    'wear_state=clothed (default/redressed), top_half/bottom_half, top_torn/bottom_torn, topless/bottomless (off). Both: half/torn/completely. Combine with commas.',
    card.underwear_enabled ? 'wear=outer only. Registered UW_state → underwear=both/top/bottom/none (still worn), suffix _half or _torn, e.g. "top_half,bottom". Removing outerwear keeps UW. Redressing restores it unless stated.' : '',
    card.underwear_enabled ? visibleThroughClothes : '',
    card.natural_base && card.natural_base !== 'off' ? 'main: '+(card.natural_base === 'detailed'?'2–3 sentences':'one sentence')+' on visible composition, then comma tags.' : '',
    comic ? 'Comic '+comic+'%: '+texts.comic : '',
    comic ? texts.comicNote : '',
    pov ? 'POV '+pov+'%: only in viewer tags, never main or person counts. Viewer overrides the gender-first rule: no standalone girl/boy or head crop. Visible parts share one final slot per panel within the limit. Omit unseen viewer.' : '',
    pov ? texts.povNote : '',
  ].filter(Boolean).join('\n');
}

// User-entered separators must not create extra people or shift clothing into another column.
const cell = (value: unknown) => String(value ?? '').replace(/\|/g, '｜').replace(/\r\n?|\n/g, ', ');

function liteLooks(c: CharacterRecord, works:boolean): string {
  const omit=works&&c.original ? [!c.hair_color&&'hair color',!c.hair_style&&'hairstyle',!c.eye_color&&'eye color'].filter(Boolean) : [];
  const withUnit = (value: unknown, unit: string) => /^\d+$/.test(String(value)) ? String(value) + unit : value;
  return [
    c.persona_active && 'user persona', c.original, c.gender, withUnit(c.age, 'yo'), withUnit(c.height, 'cm'),
    c.hair_color, c.hair_style, c.eye_color, c.appearance, c.face, c.breast_size, c.upper_body,
    c.lower_body, c.hands, c.penis_size,
    c.nude_upper && 'nude_upper: ' + c.nude_upper, c.nude_lower && 'nude_lower: ' + c.nude_lower,
    omit.length&&'omit: '+omit.join('/'),
  ].filter(Boolean).join(', ');
}

export function liteRoster(list: CharacterRecord[], card: CardSettings, text = '', folderLooks?: (rows: CharacterRecord[]) => CharacterRecord[], works=false): string {
  if (!list.length) return '';
  const score = (c: CharacterRecord) => Number([c.name, ...(c.aliases || [])].some(n => n && text.includes(n)));
  const header = ['name', 'aliases'];
  if (card.costume) header.push('costume');
  header.push('looks', 'top', 'bottoms', 'shoes', 'props', 'wear');
  if (card.underwear_enabled) header.push('UW_top', 'UW_bottom', 'UW_state');
  const alternatives: string[] = [];
  const rows = [...list].sort((a, b) => score(b) - score(a)).slice(0, 10).map(c => {
    const catalog = card.costume ? costumeCatalog(c) : undefined;
    const outfit = (index: number) => {
      const row = catalog?.costumes[index];
      const resolved = catalog && row
        ? { ...c, ...resolveCostumeFields(row, catalog.costumes), original:row.work_tag?.replaceAll('_',' ') || c.original, gender: row.gender || c.gender } : c;
      // Costume overrides would erase folder defaults if joined before resolving links.
      const look = folderLooks ? folderLooks([resolved])[0]! : resolved;
      return {
        looks: liteLooks(look,works), top: look.attire, bottoms: look.bottoms, shoes: look.shoes, props: look.accessories,
        ...(card.underwear_enabled ? { UW_top: look.underwear_top, UW_bottom: look.underwear_bottom } : {}),
      };
    };
    const active = catalog?.active_costume ?? 0;
    const worn = outfit(active);
    const fields = [c.name, promptAliases(c).join(', ')];
    if (catalog) {
      const name = catalog.costumes[active]!.name;
      fields.push(active ? `${name}[${active}]` : name);
      // Keep each person on one row. Other outfits reuse identical fields, including [base] links.
      catalog.costumes.forEach((row, index) => {
        if (index === active) return;
        const other = outfit(index);
        const diff = (Object.keys(other) as (keyof typeof other)[])
          .filter(key => cell(other[key]) !== cell(worn[key]))
          .map(key => key + '=' + (cell(other[key]) || '-'));
        alternatives.push([cell(c.name), `${row.name}[${index}]`, ...(row.note ? [cell(row.note)] : []), ...diff].join('|'));
      });
    }
    return [
      ...fields, worn.looks, worn.top, worn.bottoms, worn.shoes, worn.props, c.wear_state,
      ...(card.underwear_enabled ? [worn.UW_top, worn.UW_bottom, c.underwear] : []),
    ].map(cell).join('|');
  });
  if (alternatives.length) rows.push('Other costumes (changes from current; - clears):', ...alternatives);
  return [header.join('|'), ...rows].join('\n');
}

export function directShot(shot: TaggedShot): boolean {
  return shot.lite_direct === true && typeof shot.main === 'string' && !!shot.main.trim();
}

export function liteViewer(c: ShotCharacter): boolean {
  return isViewpoint(c) || isPovCaption(String(c.tags || ''));
}

/** Work on the rendering copy only. Off-screen entries still carry state to the next shot. */
export function liteCaptions(shot: TaggedShot, limit: number): ShotCharacter[] {
  const shown = (shot.characters ?? []).filter(c => typeof c.tags === 'string' && c.tags.trim());
  if (!shown.some(liteViewer)) return shown.slice(0, limit);

  const comic = shot.kind === 'comic';
  const ordinary = shown.filter(c => !liteViewer(c)).slice(0, limit);
  // Lite has a flat list. Each viewer closes its panel. A supplied panel number
  // disambiguates cuts without a viewer; existing unnumbered prompts still work.
  const panels = new Map<number, { characters: ShotCharacter[]; viewer?: ShotCharacter }>();
  let next = 1;
  for (const c of shown) {
    const index = comic ? Number((c as { panel?: number }).panel) || next : 1;
    if (!panels.has(index)) panels.set(index, { characters: [] });
    const panel = panels.get(index)!;
    const isViewer = liteViewer(c);
    next = index + Number(isViewer);
    if (!isViewer) {
      if (ordinary.includes(c)) panel.characters.push(c);
      continue;
    }
    // An empty camera cue cannot reserve the last slot ahead of a visible part.
    const tags = cleanViewerCaption(String(c.tags));
    if (!tags || /^(?:(?:boy|girl)['’]s )?pov$/i.test(tags)) continue;
    if (!panel.viewer) {
      panel.viewer = { ...c, tags };
    } else if (panel.viewer.name === c.name) {
      panel.viewer.tags = joinTags(panel.viewer.tags, tags);
      panel.viewer.center_x ??= c.center_x;
      panel.viewer.center_y ??= c.center_y;
    }
  }
  const cuts = [...panels.values()];
  for (const cut of cuts) if (cut.viewer) cut.characters.push(cut.viewer);
  const points = comicPovSlots(cuts, limit - ordinary.length, liteViewer, liteViewer);
  return cuts.flatMap(({ characters, viewer }) => {
    if (!viewer) return characters;
    const point = points.get(viewer);
    if (!point) return characters.slice(0, -1);
    viewer.tags = viewerWearInFrame(String(viewer.tags), viewer.frame);
    viewer.center_x = point.x;
    viewer.center_y = point.y;
    return characters;
  });
}
