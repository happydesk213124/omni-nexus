import { noteWordingKey } from '../tagging/author-note-presets';

// The separate model receives a locked canvas. Neither it nor the combined
// model needs to echo its dimensions in the page they return.
export function comicPageLine(line: string): string {
  const trimmed = line.trim();
  if (trimmed === 'Return raw JSON with pages, without markdown/commentary. Lay out each supplied comic shot as one page; follow supplied ordering. Copy its locked aspect (portrait/square/landscape).') return 'Return raw JSON with pages, without markdown/commentary. Lay out each supplied comic shot as one page; follow supplied ordering. Use the supplied shot aspect for framing.';
  if (trimmed === 'Each page has shot_index, aspect, coords, cuts; optional location only on a change from prev_location, ending in exactly one indoor/outdoor tag.') return 'Each page has shot_index, coords, cuts; optional location only on a change from prev_location, ending in exactly one indoor/outdoor tag.';
  if (trimmed.startsWith('{') && ['546:w0rx2y', '549:12mge6r'].includes(noteWordingKey(trimmed))) {
    const sample = line.replace('"aspect":"portrait",', '');
    return trimmed.startsWith('{"pages":') ? sample : sample.replace('"shot_index":0,', '');
  }
  return line;
}
