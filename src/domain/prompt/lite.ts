import { stateGuidance } from '../character/state-memory';
import type { CardSettings, CharacterRecord, TaggedShot } from '../../core/types';
import { costumeCatalog, resolveCostumeFields } from '../character/costume';
import { activePovShare } from '../character/pov-share';
import { characterMaxLimit } from '../character/tags';

export function liteRules(card: CardSettings, min: number, max: number, inline: boolean, comic: number, texts: { tagger: string; format: string; comic: string; comicNote: string; povNote: string }): string {
  const pov = activePovShare(card);
  return [
    texts.tagger,
    stateGuidance(card),
    inline ? '' : 'Raw JSON {"scenes":[{"shots":[...]}]}. Place '+min+'–'+max+' shots at relevant L numbers using line.',
    texts.format, 'Max '+characterMaxLimit(card)+' slots per image.',
    'Register new people once in '+(inline?'their first block':'root')+' new_characters: [{name,aliases[],gender,hair_color,hair_style,eye_color,age,height,appearance,face,upper_body,lower_body,hands,attire,bottoms,shoes,accessories'+(card.underwear_enabled?',underwear_top,underwear_bottom':'')+'}]. Stable details only.',
    card.costume ? 'On outfit change set characters[].costume to its exact name. Reuse listed outfits. New only: '+(inline?'first wearing block':'root')+' new_costumes:[{name,costumes:[{name,attire,bottoms,shoes,accessories'+(card.underwear_enabled?',underwear_top,underwear_bottom':'')+',...changed looks}]}].' : '',
    'Carry state across replies. In characters[] record changes even when hidden. Repeat visible details in tags. wear → wear_state=clothed (default/redressed), top_half/bottom_half, top_torn/bottom_torn, topless/bottomless (off). Both: half/torn/completely. Combine with commas.',
    card.underwear_enabled ? 'wear=outer only. Registered UW_state → underwear=both/top/bottom/none (still worn), suffix _half or _torn, e.g. "top_half,bottom". Removing outerwear keeps UW. Redressing restores it unless stated.' : '',
    card.natural_base && card.natural_base !== 'off' ? 'Start main with '+(card.natural_base === 'detailed'?'2–3 sentences':'one sentence')+' about visible composition.' : '',
    comic ? 'Comic '+comic+'%: '+texts.comic : '',
    comic ? texts.comicNote : '',
    pov ? 'POV '+pov+'%: through viewer eyes. Put visible viewer parts in main. For hands alone use disembodied hands.' : '',
    pov ? texts.povNote : '',
  ].filter(Boolean).join('\n');
}

// User-entered separators must not create extra people or shift clothing into another column.
const cell = (value: unknown) => String(value ?? '').replace(/\|/g, '｜').replace(/\r\n?|\n/g, ', ');

function liteLooks(c: CharacterRecord): string {
  const withUnit = (value: unknown, unit: string) => /^\d+$/.test(String(value)) ? String(value) + unit : value;
  return [
    c.persona_active && 'user persona', c.original, c.gender, withUnit(c.age, 'yo'), withUnit(c.height, 'cm'),
    c.hair_color, c.hair_style, c.eye_color, c.appearance, c.face, c.breast_size, c.upper_body,
    c.lower_body, c.hands, c.penis_size,
    c.nude_upper && 'nude_upper: ' + c.nude_upper, c.nude_lower && 'nude_lower: ' + c.nude_lower,
  ].filter(Boolean).join(', ');
}

export function liteRoster(list: CharacterRecord[], card: CardSettings, text = ''): string {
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
      const look = catalog && row
        ? { ...c, ...resolveCostumeFields(row, catalog.costumes), gender: row.gender || c.gender } : c;
      return {
        looks: liteLooks(look), top: look.attire, bottoms: look.bottoms, shoes: look.shoes, props: look.accessories,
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
