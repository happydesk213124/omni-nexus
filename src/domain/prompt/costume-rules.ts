export const visibleThroughClothes = 'If something shows through clothing, tag what shows, e.g. "bra visible through clothes" or "panties visible through clothes".';

/** Both taggers register the same wardrobe, even though only Lite writes final image tags. */
export function costumeRegistration(underwear: boolean): string {
  return [
    'Use new_costumes once for a genuinely new outfit or transformation when first worn. Reuse saved sets via characters[].costume. Temporary wear changes use wear_state.',
    'Omit unchanged physical traits to inherit them. Write each new outfit independently: attire, bottoms, hands, shoes, accessories' + (underwear ? ', underwear_top, underwear_bottom' : '') + '. Omitted clothing stays empty.',
    'To keep a specific field, use [base] for default or [1], [2], [costumeName] for another set. Add extras only to retained items, e.g. "[school], scarf". "" clears a field.',
  ].join('\n');
}
