/**
 * The 2.0 settings window is drawn from data: places (`Area`) hold sections of rows, and a row says which
 * setting it reads and writes. docs/ui-2.0-shell.html is the picture this data has to match.
 */
export type Kind = 'sw' | 'seg' | 'sel' | 'num' | 'pct' | 'text' | 'area' | 'range' | 'nav' | 'act';

export interface Row {
  /** the name the reader sees; one name means one thing everywhere */
  n: string;
  k: Kind;
  /** the settings path read and written, e.g. `card.auto_gen_reply`; a range names its low and high keys */
  bind?: string | readonly [string, string];
  /** how a choice is stored when it is not a plain string: `sel`/`seg` values arrive as text */
  as?: 'bool' | 'num';
  /** the stored switch means the opposite of the name (a "hide" key under a "show" name) */
  invert?: boolean;
  /** shown while the key has never been saved */
  def?: unknown;
  o?: readonly (readonly [string, string])[];
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  ph?: string;
  note?: string;
  /** rows that only matter while this one is on (or holds one of `on`) */
  kids?: readonly Row[];
  on?: readonly string[];
  /** the label this row had in 1.x: the search finds either name */
  old?: string;
  /** one sentence, shown when the name is tapped */
  say?: string;
  /** another place to go to */
  go?: string;
  /** an action by name (see app.ts ACTIONS) */
  act?: string;
  tone?: 'pri' | 'bad';
  id?: string;
}

export interface Section { t: string; rows: readonly Row[]; adv?: readonly Row[]; key?: string }

/** A 1.x screen shown inside the 2.0 frame until its own 2.0 screen exists: the vendor tab, and for the sound slot its page and panel. */
export interface Page { label: string; tab: string; sound?: string; panel?: string }

export interface Area {
  name: string;
  icon: string;
  sections?: Section[];
  pages?: readonly Page[];
  /** the lists this place uses, shown at its top */
  links?: readonly string[];
  old?: string;
}
