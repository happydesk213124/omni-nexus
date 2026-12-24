import type { CardSettings, CharacterRecord, TaggedShot } from '../../core/types';
import { resolveCostumeWear } from '../character/costume';
import { activePovShare } from '../character/pov-share';
import { characterMaxLimit } from '../character/tags';

export function liteRules(card: CardSettings, min: number, max: number, inline: boolean, comic: number): string {
  const pov = activePovShare(card);
  return [
    'NAI draws every tag. Write final English comma tags for visible details only. Repeat registered looks and outfits until changed.',
    'main: count, framing, angle, setting, light. Each person: visible features, clothing, action, expression, gaze. Style and negative added separately.',
    inline ? '' : 'Raw JSON {"scenes":[{"shots":[...]}]}. Place '+min+'–'+max+' shots at relevant L numbers using line.',
    'Shot: {"main":"...","aspect":"portrait|square|landscape","characters":[{"name":"exact name","tags":"...","center_x":0.5,"center_y":0.5}]}. Max '+characterMaxLimit(card)+' slots per image. Centers 0–1 from top left. Scenery: [].',
    'Register new people once in '+(inline?'their first block':'root')+' new_characters: [{name,aliases[],gender,hair_color,hair_style,eye_color,age,height,appearance,face,upper_body,lower_body,hands,attire,bottoms,shoes,accessories'+(card.underwear_enabled?',underwear_top,underwear_bottom':'')+'}]. Stable details only.',
    card.costume ? 'New outfits: new_costumes:[{name,costumes:[{name,...changed look fields}]}]. Select by character.costume.' : '',
    card.natural_base && card.natural_base !== 'off' ? 'Start main with '+(card.natural_base === 'detailed'?'2–3 sentences':'one sentence')+' about visible composition.' : '',
    comic ? 'Comic '+comic+'%: kind="comic". Panel layout and each panel scene in main. Share slots across panels, one per appearance. Separate by coordinates.' : '',
    pov ? 'POV '+pov+'%: through viewer eyes. Put visible viewer parts in main. For hands alone use disembodied hands.' : '',
  ].filter(Boolean).join('\n');
}

export function liteRoster(list: CharacterRecord[], card: CardSettings, text = ''): string {
  const score = (c: CharacterRecord) => Number([c.name,...(c.aliases || [])].some(n=>n && text.includes(n)));
  return [...list].sort((a,b)=>score(b)-score(a)).slice(0,10).map(c=>{
    const worn = card.costume ? resolveCostumeWear(c, undefined) : undefined;
    const row: Record<string,unknown> = {...c,...worn};
    const fields = 'original gender age height hair_color hair_style eye_color appearance face breast_size upper_body lower_body hands attire bottoms shoes accessories wear_state nude_upper nude_lower penis_size'.split(' ');
    if (card.underwear_enabled) fields.push('underwear_top','underwear_bottom','underwear');
    return JSON.stringify({name:c.name,aliases:c.aliases,persona:c.persona_active||undefined,costume:worn?.name,
      ...Object.fromEntries(fields.filter(k=>row[k]).map(k=>[k,row[k]]))});
  }).join('\n');
}

export function directShot(shot: TaggedShot): boolean {
  return shot.lite_direct === true && typeof shot.main === 'string' && !!shot.main.trim();
}
