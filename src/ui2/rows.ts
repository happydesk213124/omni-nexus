import { ic } from './icons';
import { read } from './store';
import type { Row, Section } from './types';

/** The one row component and its controls. Markup only: app.ts listens and saves. */
export const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

const ROWS = new Map<string, Row>();
export const rowById = (id: string): Row | undefined => ROWS.get(id);

/** Gives every row an id (its place in the data) and remembers it, so an event can find its row. */
export function register(rows: readonly Row[] | undefined, path: string): void {
  (rows || []).forEach((row, at) => {
    row.id ||= `${path}.${at}`;
    ROWS.set(row.id, row);
    register(row.kids, row.id);
  });
}

const first = (row: Row): string => (Array.isArray(row.bind) ? row.bind[0] : row.bind) as string;

/** What the control shows: a switch's truth, a choice's stored value as text, a number, or text. */
export function shown(row: Row): unknown {
  if (!row.bind) return undefined;
  if (row.k === 'range') {
    const [low, high] = row.bind as readonly [string, string];
    return [Number(read(low) ?? 1), Number(read(high) ?? 1)];
  }
  const stored = read(first(row)) ?? row.def;
  if (row.k === 'sw') return row.invert ? !stored : !!stored;
  if (row.k === 'num' || row.k === 'pct') return Number(stored ?? 0);
  return stored == null ? '' : String(stored);
}

/** The value to save for what the control now shows. */
export function stored(row: Row, value: unknown): unknown {
  if (row.k === 'sw') return row.invert ? !value : !!value;
  if (row.k === 'num' || row.k === 'pct') return Number(value);
  if (row.as === 'bool') return value === 'true';
  if (row.as === 'num') return Number(value);
  return value;
}

const kidsOn = (row: Row): boolean => {
  if (!row.kids?.length) return false;
  const value = shown(row);
  return row.on ? row.on.includes(String(value)) : !!value && value !== '0' && value !== 'off';
};

function control(row: Row): string {
  const id = row.id!, value = shown(row);
  switch (row.k) {
    case 'sw': return `<button class="sw" role="switch" aria-checked="${!!value}" data-sw="${id}"></button>`;
    case 'seg': return `<div class="seg">${(row.o || []).map(([val, label]) => `<button data-set="${id}" data-val="${esc(val)}" aria-pressed="${String(value) === val}">${esc(label)}</button>`).join('')}</div>`;
    case 'sel': return `<select data-in="${id}">${(row.o || []).map(([val, label]) => `<option value="${esc(val)}"${String(value) === val ? ' selected' : ''}>${esc(label)}</option>`).join('')}</select>`;
    case 'num': return `<div class="step"><button data-step="${id}" data-by="-1" aria-label="줄이기">−</button><output>${esc(value)}</output><button data-step="${id}" data-by="1" aria-label="늘리기">+</button></div>${row.unit ? `<span>${esc(row.unit)}</span>` : ''}`;
    case 'range': { const [low, high] = value as [number, number]; return `<div class="step"><button data-step="${id}" data-at="0" data-by="-1" aria-label="적게">−</button><output>${low} ~ ${high}</output><button data-step="${id}" data-at="1" data-by="1" aria-label="많게">+</button></div><span>${esc(row.unit || '')}</span>`; }
    case 'pct': return `<input type="range" min="${row.min ?? 0}" max="${row.max ?? 100}" step="${row.step ?? 1}" value="${esc(value)}" data-in="${id}"><output style="min-width:38px;text-align:right">${esc(value)}${esc(row.unit ?? '%')}</output>`;
    case 'text': return `<input class="field" value="${esc(value)}" placeholder="${esc(row.ph || '')}" data-in="${id}">`;
    case 'area': return `<textarea class="field" placeholder="${esc(row.ph || '')}" data-in="${id}">${esc(value)}</textarea>`;
    case 'act': return `<button class="btn sm ${row.tone || ''}" data-act="${esc(row.act || '')}">${esc(row.note || row.n)}</button>`;
    case 'nav': return `<span>${esc(row.note || '')}</span>${ic('chev', 18)}`;
    default: return '';
  }
}

export interface Draw { open: ReadonlySet<string>; explained: ReadonlySet<string>; fresh: string }

export function rowHtml(row: Row, draw: Draw): string {
  const wide = row.k === 'area' || (row.k === 'seg' && (row.n + (row.o || []).map(option => option[1]).join('')).length > 16);
  const tap = row.k === 'nav' ? ` tap" data-go="${esc(row.go || '')}` : '';
  const explained = draw.explained.has(row.id!);
  return `<div class="row${wide ? ' col' : ''}${tap}" data-id="${row.id}"><div class="name"${row.say && row.k !== 'nav' ? ` data-say="${row.id}"` : ''}><span>${esc(row.n)}</span>${row.note && row.k !== 'nav' && row.k !== 'act' ? `<em>${esc(row.note)}</em>` : ''}${row.say ? `<span class="say${explained ? ' on' : ''}">${esc(row.say)}</span>` : ''}${row.old ? `<span class="old">예전: ${esc(row.old)}</span>` : ''}</div><div class="ctl">${control(row)}</div></div>`
    + (kidsOn(row) ? `<div class="kids${draw.fresh === row.id ? ' fresh' : ''}">${row.kids!.map(kid => rowHtml(kid, draw)).join('')}</div>` : '');
}

export function sectionHtml(section: Section, draw: Draw): string {
  const key = section.key!, open = draw.open.has(key);
  return `<section id="${key}"><h2>${esc(section.t)}</h2><div class="card">${section.rows.map(row => rowHtml(row, draw)).join('')}`
    + (section.adv?.length ? `${open ? `<div class="advrows${draw.fresh === key ? ' fresh' : ''}">${section.adv.map(row => rowHtml(row, draw)).join('')}</div>` : ''}<button class="adv" data-adv="${key}" aria-expanded="${open}">${open ? '접기' : `고급 ${section.adv.length}개`} ${ic('chev', 14)}</button>` : '')
    + `</div></section>`;
}
