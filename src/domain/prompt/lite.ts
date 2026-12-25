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
