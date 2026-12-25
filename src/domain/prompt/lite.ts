import type { CardSettings, CharacterRecord, TaggedShot } from '../../core/types';
import { resolveCostumeWear } from '../character/costume';
import { activePovShare } from '../character/pov-share';
import { characterMaxLimit } from '../character/tags';

export function liteRules(card: CardSettings, min: number, max: number, inline: boolean, comic: number, texts: { tagger: string; format: string; comic: string; comicNote: string; povNote: string }): string {
  const pov = activePovShare(card);
  return [
    texts.tagger,
    inline ? '' : 'Raw JSON {"scenes":[{"shots":[...]}]}. Place '+min+'–'+max+' shots at relevant L numbers using line.',
    texts.format, 'Max '+characterMaxLimit(card)+' slots per image.',
    'Register new people once in '+(inline?'their first block':'root')+' new_characters: [{name,aliases[],gender,hair_color,hair_style,eye_color,age,height,appearance,face,upper_body,lower_body,hands,attire,bottoms,shoes,accessories'+(card.underwear_enabled?',underwear_top,underwear_bottom':'')+'}]. Stable details only.',
    card.costume ? 'New outfits: new_costumes:[{name,costumes:[{name,...changed look fields}]}]. Select by character.costume.' : '',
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
  const rows = [...list].sort((a, b) => score(b) - score(a)).slice(0, 10).map(c => {
    const worn = card.costume ? resolveCostumeWear(c, undefined) : undefined;
    const look = { ...c, ...worn };
    const fields = [c.name, (c.aliases || []).join(', ')];
    // The spoken cue for an alternate outfit uses its wardrobe number.
    if (worn) fields.push(worn.index ? `${worn.name}[${worn.index}]` : worn.name);
    return [
      ...fields, liteLooks(look), look.attire, look.bottoms, look.shoes, look.accessories, look.wear_state,
      ...(card.underwear_enabled ? [look.underwear_top, look.underwear_bottom, look.underwear] : []),
    ].map(cell).join('|');
  });
  return [header.join('|'), ...rows].join('\n');
}

export function directShot(shot: TaggedShot): boolean {
  return shot.lite_direct === true && typeof shot.main === 'string' && !!shot.main.trim();
}
