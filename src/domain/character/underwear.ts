import type { CharacterRecord } from '../../core/types';
import { cleanText, joinTags, splitTagTokens } from '../../core/util/text';
import { parseWearState, TORN_BOTTOM, TORN_TOP, wearFrom, wearOf, type Wear, type WearHalf, type WearState } from './wear-state';

type Person = Partial<CharacterRecord> | null | undefined;

// In a stated list, missing pieces are off. An omitted field instead inherits both halves.
export function readUnderwear(value: unknown): Wear | undefined {
  const text = cleanText(value, 80).toLowerCase();
  const result: Wear = { top: 'off', bottom: 'off' };
  if (text === 'none') return result;
  for (const item of text.split(',')) {
    const match = /^(top|bottom|both)(?:_(half|torn))?$/.exec(item.trim());
    if (!match) return undefined;
    const state = match[2] === 'half' || match[2] === 'torn' ? match[2] : 'on';
    if (match[1] !== 'bottom') result.top = state;
    if (match[1] !== 'top') result.bottom = state;
  }
  return result;
}

export function describeUnderwear({ top, bottom }: Wear): string {
  const part = (name: string, state: WearHalf) => state === 'off' ? '' : state === 'on' ? name : name + '_' + state;
  if (top === bottom) return part('both', top) || 'none';
  return [part('top', top), part('bottom', bottom)].filter(Boolean).join(',');
}

export function parseUnderwear(value: unknown): string | undefined {
  const pieces = readUnderwear(value);
  return pieces && describeUnderwear(pieces);
}

export function hasUnderwear(person: Person): boolean {
  return Boolean(person?.underwear_top || person?.underwear_bottom);
}

// A crop or an outer garment hides a layer without changing what they still wear.
function retained(person: Person, stated: unknown, previous: unknown, before: WearState, now: WearState): Wear {
  const explicit = readUnderwear(stated);
  const prior = readUnderwear(previous);
  const keep = (part: keyof Wear): WearHalf => {
    if (!person?.[part === 'top' ? 'underwear_top' : 'underwear_bottom']) return 'off';
    if (explicit) return explicit[part];
    if (wearOf(before)[part] !== 'on' && wearOf(now)[part] === 'on') return 'on';
    return prior?.[part] ?? 'on';
  };
  return { top: keep('top'), bottom: keep('bottom') };
}

// Interpret a visible opening locally, after resolving the original outfit and any inherited layers.
export function partBottomLayers(person: Person, shot: { underwear?: unknown }, state: WearState) {
  const outer = wearOf(state);
  const inner = retained(person, shot.underwear, person?.underwear, parseWearState(person?.wear_state) || 'clothed', state);
  return {
    state: outer.bottom === 'on' ? wearFrom({ ...outer, bottom:'half' }) : state,
    underwear: describeUnderwear(inner.bottom === 'on' ? { ...inner, bottom:'half' } : inner),
  };
}

// A displaced outer garment over underwear must not trigger the automatic bottomless rule.
export function outerCue(outer: WearState, part: keyof Wear): string {
  const state = wearOf(outer)[part];
  if (state === 'torn') return part === 'top' ? TORN_TOP : TORN_BOTTOM;
  if (state === 'half') return part === 'top' ? 'partially removed top' : 'partially removed bottoms';
  return '';
}

export function layers(person: Person, shot: { underwear?: unknown } | null | undefined, state: WearState, options: unknown) {
  if (!(options as { underwear_enabled?: boolean } | null)?.underwear_enabled || !hasUnderwear(person)) {
    return { state, top: '', bottom: '' };
  }
  const kept = retained(person, shot?.underwear, person?.underwear, parseWearState(person?.wear_state) || 'clothed', state);
  const outer = wearOf(state);
  const top = outer.top !== 'on' && kept.top !== 'off' ? person?.underwear_top || '' : '';
  const bottom = outer.bottom !== 'on' && kept.bottom !== 'off' ? person?.underwear_bottom || '' : '';
  const visible = { top: top ? kept.top : outer.top, bottom: bottom ? kept.bottom : outer.bottom };
  return {
    state: wearFrom(visible),
    details: {
      top: kept.top === 'off' ? '' : person?.underwear_top,
      bottom: kept.bottom === 'off' ? '' : person?.underwear_bottom,
      bottomAside: kept.bottom === 'half',
    },
    top: top && kept.top === 'torn' ? top + ', torn underwear' : top,
    bottom: bottom ? joinTags(bottom, kept.bottom === 'torn' ? 'torn underwear' : kept.bottom === 'half' ? 'panties aside' : '') : '',
  };
}

// Resolve design cues after filtering the outer garment. A strap alone doesn't show the whole layer.
export function garmentDetails(text: string, side: keyof Wear, inner: ReturnType<typeof layers>, inView: boolean): string {
  if (!inner.details || !/strap|visible[ _]through[ _]clothes/i.test(text)) return text;
  const piece = inner.details[side];
  let through = false;
  function expand(tags: string): string {
    return splitTagTokens(tags).flatMap(tag => {
      const group = /^(-?\d+(?:\.\d+)?::)([\s\S]*)::$/.exec(tag);
      if (group) {
        const kept = expand(group[2]);
        return kept ? [group[1] + kept + '::'] : [];
      }
      const word = tag.toLowerCase().replace(/_/g, ' ');
      const strap = side === 'top' ? /^bra straps?$/.test(word) : /^panty straps?$/.test(word);
      const visible = /^(?:(?:bra|panties|underwear) )?visible through clothes$/.test(word);
      if (!strap && !visible) return [tag];
      if (!inView || !piece) return [];
      if (visible) { through = true; return [tag]; }
      const names = splitTagTokens(piece).map(t => t.replace(/^-?\d+(?:\.\d+)?::|::$/g, ''));
      const name = names.find(t => /\b(bra|panties|briefs|boxers|thong)$/i.test(t)) || names[0];
      return name ? [name.replace(/panties$/i, 'panty') + (word.endsWith('s') ? ' straps' : ' strap')] : [];
    }).join(', ');
  }
  const outer = expand(text);
  return through ? joinTags(outer, piece, side === 'bottom' && inner.details.bottomAside ? 'panties aside' : '') : outer;
}

// Ignore pieces repeated as action/prop tags. Only the renderer knows which layer is visible.
export function layerFilter(person: Person, options: unknown, visible: ReturnType<typeof layers>) {
  if (!(options as { underwear_enabled?: boolean } | null)?.underwear_enabled || !hasUnderwear(person)) {
    return (text: string) => text;
  }
  const halves = wearOf(visible.state);
  const coveredTop = person?.underwear_top && halves.top === 'on';
  const coveredBottom = person?.underwear_bottom && halves.bottom === 'on';
  const plain = (tag: string) => tag.toLowerCase().replace(/_/g, ' ').trim();
  const registered = new Set([...splitTagTokens(person?.underwear_top), ...splitTagTokens(person?.underwear_bottom)].map(plain));
  function filter(text: string, explicitUpperAction = false): string {
    return splitTagTokens(text).flatMap(tag => {
      const group = /^(-?\d+(?:\.\d+)?::)([\s\S]*)::$/.exec(tag);
      if (group) {
        const kept = filter(group[2]!, explicitUpperAction);
        return kept ? [group[1] + kept + '::'] : [];
      }
      const word = plain(tag);
      // An explicit upper-frame action can qualify the saved state; never infer it from a garment.
      if (explicitUpperAction && word === 'pussy') return [tag];
      if (registered.has(word) || /\bunderwear$/.test(word)) return [];
      if (person?.underwear_top && /\bbras?$/.test(word)) return [];
      if (person?.underwear_bottom && /\b(panties|briefs|boxers|underpants|thong)$/.test(word)) return [];
      if ((coveredTop || coveredBottom || visible.top || visible.bottom) && /^(completely )?nude$/.test(word)) return [];
      if (coveredTop && /\b(topless|breasts out)$/.test(word)) return [];
      if (coveredBottom && /\b(bottomless|pussy|penis)$/.test(word)) return [];
      return [tag];
    }).join(', ');
  }
  return filter;
}

export function underwearLabel(person: Person, enabled: boolean | undefined): string {
  if (!enabled || !person || !hasUnderwear(person)) return '';
  const registered = describeUnderwear({ top: person.underwear_top ? 'on' : 'off', bottom: person.underwear_bottom ? 'on' : 'off' });
  const wear = parseWearState(person.wear_state) || 'clothed';
  const worn = describeUnderwear(retained(person, person.underwear, undefined, wear, wear));
  return 'UW:' + registered + (registered === worn ? '' : '/' + worn);
}

export function underwearPrompt(people: Person[], enabled: boolean | undefined): string {
  if (!enabled || !people.some(hasUnderwear)) return '';
  return 'UW:registered[/worn] (default all worn). wear_state=outer clothes. UW only: characters[].underwear=top/bottom/both/none, including hidden. Add _half (partly removed) or _torn to top/bottom/both. Mix: top_torn,bottom_half. Unlisted pieces are off. Omit if unchanged. Removing outerwear keeps UW. Naked: completely + none. Restore UW when dressing unless specified.';
}

export function advanceLayer(person: Person, prior: { wear?: unknown; underwear?: unknown } | undefined,
  wear: unknown, underwear: unknown) {
  const before = parseWearState(prior?.wear ?? person?.wear_state) || 'clothed';
  const now = parseWearState(wear) || before;
  return { wear: now, underwear: describeUnderwear(retained(person, underwear, prior?.underwear ?? person?.underwear, before, now)) };
}
