import type { CharacterRecord } from '../../core/types';
import { cleanText, splitTagTokens } from '../../core/util/text';
import { parseWearState, wearFrom, wearOf, type WearState } from './wear-state';

type Person = Partial<CharacterRecord> | null | undefined;
type State = 'top' | 'bottom' | 'both' | 'none';

export function parseUnderwear(value: unknown): State | undefined {
  const state = cleanText(value, 20).toLowerCase();
  return state === 'top' || state === 'bottom' || state === 'both' || state === 'none' ? state : undefined;
}

function pieces(top: boolean, bottom: boolean): State {
  return top ? bottom ? 'both' : 'top' : bottom ? 'bottom' : 'none';
}

export function hasUnderwear(person: Person): boolean {
  return Boolean(person?.underwear_top || person?.underwear_bottom);
}

// A crop or an outer garment hides a layer without changing what they still wear.
function retained(person: Person, stated: unknown, previous: unknown, before: WearState, now: WearState): State {
  const explicit = parseUnderwear(stated);
  const prior = parseUnderwear(previous) ?? 'both';
  const on = (part: 'top' | 'bottom') => {
    if (!person?.[part === 'top' ? 'underwear_top' : 'underwear_bottom']) return false;
    if (explicit) return explicit === 'both' || explicit === part;
    return prior === 'both' || prior === part || (wearOf(before)[part] !== 'on' && wearOf(now)[part] === 'on');
  };
  return pieces(on('top'), on('bottom'));
}

export function layers(person: Person, shot: { underwear?: unknown } | null | undefined, state: WearState, options: unknown) {
  if (!(options as { underwear_enabled?: boolean } | null)?.underwear_enabled || !hasUnderwear(person)) {
    return { state, top: '', bottom: '' };
  }
  const kept = retained(person, shot?.underwear, person?.underwear, parseWearState(person?.wear_state) || 'clothed', state);
  const outer = wearOf(state);
  const top = outer.top === 'off' && (kept === 'both' || kept === 'top') ? person?.underwear_top || '' : '';
  const bottom = outer.bottom === 'off' && (kept === 'both' || kept === 'bottom') ? person?.underwear_bottom || '' : '';
  return { state: wearFrom({ top: top ? 'on' : outer.top, bottom: bottom ? 'on' : outer.bottom }), top, bottom };
}

// Ignore pieces repeated as action/prop tags. Only the renderer knows which layer is visible.
export function layerFilter(person: Person, options: unknown, visible: ReturnType<typeof layers>) {
  if (!(options as { underwear_enabled?: boolean } | null)?.underwear_enabled || !hasUnderwear(person)) {
    return (text: string) => text;
  }
  const plain = (tag: string) => tag.toLowerCase().replace(/_/g, ' ').trim();
  const registered = new Set([...splitTagTokens(person?.underwear_top), ...splitTagTokens(person?.underwear_bottom)].map(plain));
  function filter(text: string): string {
    return splitTagTokens(text).flatMap(tag => {
      const group = /^(-?\d+(?:\.\d+)?::)([\s\S]*)::$/.exec(tag);
      if (group) {
        const kept = filter(group[2]!);
        return kept ? [group[1] + kept + '::'] : [];
      }
      const word = plain(tag);
      if (registered.has(word)) return [];
      if (person?.underwear_top && /\bbras?$/.test(word)) return [];
      if (person?.underwear_bottom && /\b(panties|briefs|boxers|underpants|thong)$/.test(word)) return [];
      if ((visible.top || visible.bottom) && /^(completely )?nude$/.test(word)) return [];
      if (visible.top && /^(topless|breasts out|nipples)$/.test(word)) return [];
      if (visible.bottom && /^(bottomless|pussy|(?:.* )?penis)$/.test(word)) return [];
      return [tag];
    }).join(', ');
  }
  return filter;
}

export function underwearPrompt(people: Person[], enabled: boolean | undefined): string {
  if (!enabled) return '';
  const lines = new Set<string>();
  for (const person of people) {
    if (!person || !hasUnderwear(person)) continue;
    const wear = parseWearState(person.wear_state) || 'clothed';
    const worn = retained(person, person.underwear, undefined, wear, wear);
    lines.add([person.name, person.underwear_top && 'top=' + person.underwear_top, person.underwear_bottom && 'bottom=' + person.underwear_bottom, 'currently worn=' + worn].filter(Boolean).join(' | '));
  }
  return lines.size ? [
    'Only for these people: wear_state describes OUTER clothing. Set characters[].underwear (also per cut or POV) to all pieces still worn, even hidden: top/bottom/both/none. Omit to keep. Removing pants alone keeps underwear. Fully naked: wear_state=completely, underwear=none. When dressing, put matching underwear back first unless stated otherwise. The renderer adds visible pieces automatically. Describe only visible layers.',
    ...lines,
  ].join('\n') : '';
}

export function advanceLayer(person: Person, prior: { wear?: unknown; underwear?: unknown } | undefined,
  wear: unknown, underwear: unknown) {
  const before = parseWearState(prior?.wear ?? person?.wear_state) || 'clothed';
  const now = parseWearState(wear) || before;
  return { wear: now, underwear: retained(person, underwear, prior?.underwear ?? person?.underwear, before, now) };
}
