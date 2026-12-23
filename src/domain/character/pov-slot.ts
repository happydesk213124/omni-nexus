import type { ShotCharacter } from '../../core/types';
import { joinTags } from '../../core/util/text';
import { readNaiCoord, type CoordPair } from '../nai/coords';
import { frameOf, povLegCrop } from './frame';
import { isViewpoint } from './pov';

// "torso" is normalized to chest. Testing parts.has('upper') here would also
// move belly and other detail crops that should remain in the scene prompt.
export function needsTorsoSlot(actor: ShotCharacter): boolean {
  return isViewpoint(actor) && !!frameOf(actor.frame)?.names.some(name =>
    name === 'chest' || name === 'upper' || name === 'onlyUpper' || name === 'upperShot' || name === 'body');
}

// A lower crop uses the same foreground placement without inheriting upper-body traits.
export function needsPovSlot(actor: ShotCharacter): boolean {
  if (needsTorsoSlot(actor)) return true;
  const frame = frameOf(actor.frame);
  return isViewpoint(actor) && !!frame?.names.some(name =>
    name === 'ass' || (name === 'thighs' && !povLegCrop(actor.frame)));
}

export const torsoCaption = (parts: string): string => joinTags(parts, 'head out of frame');
export function isTorsoCaption(prompt?: string): boolean {
  return !!prompt && /\bpov\b/i.test(prompt) && /\bhead out of frame\b/i.test(prompt);
}
export const bottomCenter: CoordPair = { x: 0.5, y: 0.85 };

// Style placeholders refer to the pre-existing actors. Inserting a viewer
// must not expand their body back into MAIN in place of the first actor.
export function keepActorPlaceholders(main: string, viewerSlots: boolean[]): string {
  const actors = viewerSlots.flatMap((viewer, i) => viewer ? [] : [i + 1]);
  return main.replace(/@ch(\d+)@/g, (_, n: string) => {
    const slot = actors[Number(n) - 1];
    return slot ? `@ch${slot}@` : '';
  });
}

export function actorCenter(actor: ShotCharacter): CoordPair | null {
  const x = readNaiCoord(actor.center_x), y = readNaiCoord(actor.center_y);
  return x == null || y == null ? null : { x, y };
}

// Comic coordinates refer to the whole page. The nearest row below this cut
// bounds its foreground. Without actor coordinates leave placement to NAI.
export function comicTorsoSlots(cuts: Array<{characters: ShotCharacter[]}>, free: number) {
  const result = new Map<ShotCharacter, CoordPair | null>();
  const panels = cuts.map(cut => {
    const people = cut.characters.filter(c => !isViewpoint(c));
    const points = people.map(actorCenter).filter((p): p is CoordPair => p !== null);
    return { people, points, viewer: cut.characters.find(needsPovSlot) };
  });
  for (const panel of panels) {
    const { viewer, people, points } = panel;
    if (!viewer || !people.length || result.size >= free) continue;
    if (panels.length === 1) { result.set(viewer, bottomCenter); continue; }
    if (!points.length) { result.set(viewer, null); continue; }
    const x = points.reduce((sum, p) => sum + p.x, 0) / points.length;
    const low = Math.max(...points.map(p => p.y));
    const below = panels.flatMap(p => p.points).map(p => p.y).filter(y => y > low + 0.06);
    const edge = below.length ? (low + Math.min(...below)) / 2 : 1;
    result.set(viewer, { x, y: low + (edge - low) * 0.85 });
  }
  return result;
}
