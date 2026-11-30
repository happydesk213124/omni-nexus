/** Line icons, one path each, drawn in the text colour. Names match the places they stand for. */
const PATHS: Record<string, string> = {
  home: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z',
  draw: 'M4 5h16v14H4z M4 16l5-5 4 4 3-3 4 4 M8.5 9.5h.01',
  sound: 'M4 10v4h3l5 4V6L7 10z M16 9a4 4 0 0 1 0 6 M18.5 6.5a8 8 0 0 1 0 11',
  viewer: 'M3 5h18v14H3z M3 9h18 M6 7h.01 M9 7h.01',
  chars: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 20a8 8 0 0 1 16 0',
  styles: 'M4 20c3 0 5-1 5-4a3 3 0 0 0-3-3c-2 0-3 2-3 4 0 1-.5 2-1.5 2.5 M10 14l9-9a2 2 0 0 1 2.8 2.8l-9 9',
  notes: 'M4 20l4-1 11-11-3-3L5 16z M14 7l3 3 M4 20h16',
  voices: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z M6 11a6 6 0 0 0 12 0 M12 17v4',
  bgm: 'M9 18V6l10-2v12 M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z M19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  sfx: 'M12 3l1.8 5.2L19 6l-2.2 5.2L22 13l-5.2 1.8L19 20l-5.2-2.2L12 23l-1.8-5.2L5 20l2.2-5.2L2 13l5.2-1.8L5 6l5.2 2.2z',
  gallery: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
  link: 'M9 3v5 M15 3v5 M6 8h12v3a6 6 0 0 1-12 0z M12 17v4',
  manage: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M4 12h2 M18 12h2 M12 4v2 M12 18v2 M6.3 6.3l1.4 1.4 M16.3 16.3l1.4 1.4 M6.3 17.7l1.4-1.4 M16.3 7.7l1.4-1.4',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M20 20l-4-4',
  back: 'M15 5l-7 7 7 7',
  chev: 'M9 5l7 7-7 7',
  x: 'M6 6l12 12 M18 6L6 18',
  bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
};

export const ic = (name: string, size = 20): string =>
  `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[name] || PATHS.home}"/></svg>`;

/** The mark: a rosette drawn here, so it looks the same on every device (the emoji 🏵️ does not). It takes the accent. */
export const logo = (size = 22): string =>
  `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${[0, 45, 90, 135, 180, 225, 270, 315].map(turn => `<circle cx="12" cy="4.7" r="3.5" transform="rotate(${turn} 12 12)" fill="var(--accent)"/>`).join('')}<circle cx="12" cy="12" r="5.4" fill="var(--accent)"/><circle cx="12" cy="12" r="3" fill="var(--accent-ink)" opacity=".55"/></svg>`;
