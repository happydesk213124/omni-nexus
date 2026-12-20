import type { ShotCharacter } from '../../core/types';
import { cleanText } from '../../core/util/text';

// Both taggers sometimes return a single object. Keep the full actor for the shared caption builder.
export function shotCharacters(input: unknown): ShotCharacter[] {
  return (Array.isArray(input) ? input : [input])
    .filter((row): row is Record<string, unknown> => !!row && typeof row === 'object' && !Array.isArray(row))
    .map(row => ({
      ...row,
      name: cleanText(row.name, 200),
      ...(row.costume == null && row.outfit != null ? { costume: cleanText(row.outfit, 4000) } : {}),
      ...(Array.isArray(row.frame) ? { frame: row.frame.join(', ') } : {}),
    }));
}
