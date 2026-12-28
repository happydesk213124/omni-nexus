import { sizeRegistration } from '../character/body-llm';
import { stateGuidance } from '../character/state-memory';
import type { CardSettings, CharacterRecord, ShotCharacter, TaggedShot } from '../../core/types';
import { cardFlagOn } from '../nai/routing';
import { costumeCatalog, resolveCostumeFields } from '../character/costume';
import { activePovShare } from '../character/pov-share';
import { characterMaxLimit } from '../character/tags';
import { inlineBracket, inlineTag } from './inline-shot-pattern';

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
    cast ? 'Before prose, write one opening cast line (counts as zero images): '+inlineTag(bracket,'inxc')+'{"place":"...","new_characters":[]'+(card.costume ? ',"new_costumes":[]' : '')+'}'+inlineTag(bracket,'/inxc') : '',
    'Register new people once ('+registration+'): new_characters:[{name,surname,given_name,surname_variants[],given_name_variants[],aliases[],original,gender,hair_color,hair_style,eye_color,age,height,appearance,face,breast_size,penis_size,upper_body,lower_body,hands,attire,bottoms,shoes,accessories'+uw+'}]. Split names into surname and given_name with Korean and English variants. For known source characters, original = exact Danbooru character tag, otherwise empty. Stable details only.',
    sizeRegistration,
    card.costume ? 'Use exact characters[].costume names. Register new outfits once ('+(cast || !inline ? registration : 'first wearing block')+'): new_costumes:[{name,costumes:[{name,attire,bottoms,shoes,accessories'+uw+',...changed looks}]}].' : '',
    card.costume ? 'New costumes: inherit unchanged physical features with [base]. For a full change, write attire, bottoms, shoes and accessories independently ("" if empty). Use [base] in clothing only when keeping the default item, e.g. "[base], scarf".' : '',
    'Carry state across replies. Keep clothing and wear state across shots until changed explicitly or reasonably implied by time or context. Record changes in characters[]. Off-screen changes omit tags and cost no slot, e.g. {"name":"Mira","wear_state":"clothed"}.',
    'wear_state=clothed (default/redressed), top_half/bottom_half, top_torn/bottom_torn, topless/bottomless (off). Both: half/torn/completely. Combine with commas.',
    card.underwear_enabled ? 'wear=outer only. Registered UW_state → underwear=both/top/bottom/none (still worn), suffix _half or _torn, e.g. "top_half,bottom". Removing outerwear keeps UW. Redressing restores it unless stated.' : '',
    card.natural_base && card.natural_base !== 'off' ? 'main: '+(card.natural_base === 'detailed'?'2–3 sentences':'one sentence')+' on visible composition, then comma tags.' : '',
    comic ? 'Comic '+comic+'%: '+texts.comic : '',
    comic ? texts.comicNote : '',
    pov ? 'POV '+pov+'%: through the viewer’s eyes. Use pov in main. Put viewer traits and actions only in the viewer’s characters[].tags. In main they can transfer to other people.' : '',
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
    const fields = [c.name, (c.aliases || []).join(', ')];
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

/** Keep the full cast for continuity, including changes to an off-screen character. */
export function liteCaptions(shot: TaggedShot, limit: number): ShotCharacter[] {
  return (shot.characters ?? []).filter(c => typeof c.tags === 'string' && c.tags.trim()).slice(0, limit);
}
