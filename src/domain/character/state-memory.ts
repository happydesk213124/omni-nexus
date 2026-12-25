import type { CardSettings } from '../../core/types';

export type CharacterStates = Record<string, { name: string; text: string }>;
export function remembersState(card: CardSettings): boolean {
  return card.lite_mode ? card.lite_state_memory !== false : card.state_memory === true;
}

export function stateGuidance(card: CardSettings): string {
  if (!remembersState(card)) return '';
  return [
    'On lasting appearance changes only, use characters[].state: ["+ponytail","-bun"] in that shot or cut. Omit if unchanged. Undo temporary changes with "-ponytail" when resolved.',
    (card.lite_mode ? 'Keep identity consistent. ' : 'Keep identity and hair color/style consistent. ') +
      'Where a current state conflicts, usually favor it for that detail only. Keep changes out of permanent looks.',
    'Carry visible effects into ' + (card.lite_mode ? 'tags' : 'action') + ' until resolved. Optional story dates (YYMMDD after a state) are context only. Remove by name without the date.',
  ].join('\n');
}

const pieces = (raw: unknown): string[] => (Array.isArray(raw) ? raw : [raw])
  .flatMap(v => typeof v === 'string' ? v.split(/[,，、\n]/) : [])
  .map(v => v.replace(/\s+/g, ' ').trim()).filter(Boolean);

// Dates belong to the event, not its identity. Removing a state never requires knowing its date.
const key = (text: string) => text.replace(/\s+(?:\d{6}|\d{8}|\d{4}-\d\d-\d\d)$/, '').toLowerCase();
export const stateChanges = (raw: unknown) => pieces(raw).filter(v => /^[+-]\s*[^+\-\s]/.test(v));

export function applyStates(previous: string, changes: unknown): string {
  const values = new Map(pieces(previous).map(text => [key(text), text]));
  for (const change of stateChanges(changes)) {
    const text = change.slice(1).trim(), id = key(text);
    if (change[0] === '-') values.delete(id);
    else if (!values.has(id) || id !== text.toLowerCase()) values.set(id, text);
  }
  return [...values.values()].join(', ');
}

export function setState(states: CharacterStates, id: string, name: string, raw: unknown): void {
  if (!id || !name || Object.hasOwn(Object.prototype, id) || id === 'prototype') return;
  const text = applyStates('', pieces(raw).map(v => '+' + v.replace(/^\+\s*/, '')));
  if (text) states[id] = { name, text };
  else delete states[id];
}

export function parseStates(raw: unknown): CharacterStates {
  const states: CharacterStates = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [id, item] of Object.entries(raw)) {
      if (item && typeof item.name === 'string') setState(states, id, item.name, item.text);
    }
  }
  return states;
}

export function stateReference(states?: CharacterStates): string {
  const entries = Object.values(states ?? {});
  return entries.length ? 'Current appearance states (this chat):\n' +
    entries.map(row => row.name + ' | ' + row.text).join('\n') : '';
}
