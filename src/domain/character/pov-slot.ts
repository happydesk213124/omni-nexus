import type { ShotCharacter } from '../../core/types';
import { readNaiCoord, type CoordPair } from '../nai/coords';
import { frameOf } from './frame';
import { isViewpoint, povParts } from './pov';

// Chest-specific traits never apply to a viewer's isolated limbs.
export function needsTorsoSlot(actor: ShotCharacter): boolean {
  return isViewpoint(actor) && !!frameOf(actor.frame)?.names.some(name =>
    name === 'chest' || name === 'upper' || name === 'onlyUpper' || name === 'upperShot' || name === 'body');
}

// The invisible viewer still supplies identity and gaze, but needs no caption.
export function needsPovSlot(actor: ShotCharacter): boolean {
  if (!isViewpoint(actor)) return false;
  const frame = frameOf(actor.frame);
  return frame ? frame.names.length > 0 : !!povParts(actor.pov)?.size;
}

// Saved recipes and Lite have only text. Never rely on a forced head crop to recognize the viewer.
export function isPovCaption(prompt?: string): boolean {
  return !!prompt && /(?:^|[\s,:_{[(])pov(?=$|[\s,:_}\])])|\bdisembodied[ _](?:hands?|feet|legs?|mouth|tongue|penis)\b/i.test(prompt);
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

// Preserve each supplied axis. A partial viewer position must not turn off the
// page's other positions. Panel boundaries use only the ordinary actors.
export function viewerCenter(viewer: ShotCharacter, fallback: CoordPair): CoordPair {
  return { x: readNaiCoord(viewer.center_x) ?? fallback.x, y: readNaiCoord(viewer.center_y) ?? fallback.y };
}

export function comicPovSlots(cuts: Array<{characters: ShotCharacter[]}>, free: number,
  visible = needsPovSlot, viewerOf: (c: ShotCharacter) => boolean = isViewpoint) {
  const result = new Map<ShotCharacter, CoordPair | null>();
  const panels = cuts.map(cut => ({
    points: cut.characters.filter(c => !viewerOf(c)).map(actorCenter).filter((p): p is CoordPair => p !== null),
    viewer: cut.characters.find(visible),
  }));
  const rows = panels.flatMap(p => p.points.map(point => point.y));
  for (const [index, {viewer, points}] of panels.entries()) {
    if (!viewer || result.size >= free) continue;
    const supplied = actorCenter(viewer);
    if (supplied) { result.set(viewer, supplied); continue; }
    if (panels.length === 1) { result.set(viewer, viewerCenter(viewer, bottomCenter)); continue; }
    if (!points.length) {
      // A viewer-only panel has no subject to anchor to. Use its reading-order band.
      result.set(viewer, viewerCenter(viewer, { x: bottomCenter.x, y: (index + bottomCenter.y) / panels.length }));
      continue;
    }
    const x = points.reduce((sum, p) => sum + p.x, 0) / points.length;
    const low = Math.max(...points.map(p => p.y));
    const below = rows.filter(y => y > low + 0.06);
    const edge = below.length ? (low + Math.min(...below)) / 2 : 1;
    result.set(viewer, viewerCenter(viewer, { x, y: low + (edge - low) * 0.85 }));
  }
  return result;
}
