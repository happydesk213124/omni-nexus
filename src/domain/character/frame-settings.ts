import { FRAME_PARTS, frameOf, framingTags, dressView, isUpperCrop, showsSpot, type Frame, type FrameName, type FramePart } from './frame';
import { splitTagTokens } from '../../core/util/text';

// One editable key per canonical frame. Tongue belongs only to the viewer.
export const FRAME_KEYS = {
  full:'full', cowboy:'cowboy', upper:'upper', onlyUpper:'only upper', chest:'chest', belly:'belly',
  body:'body', lower:'lower', face:'face', eyes:'eyes', mouth:'mouth', hair:'hair',
  hands:'hands', feet:'feet', armpits:'armpits', genitals:'crotch', ass:'ass', thighs:'thighs', anus:'anus',
  portrait:'portrait', faceFocus:'face focus', upperShot:'upper body shot',
} satisfies Record<Exclude<FrameName,'tongue'>,string>;
export type FrameKey = keyof typeof FRAME_KEYS;
export const FRAME_FLAGS = ['hairColor','hairStyle','face','eyes','breast','upperBody','lowerBody','hands','shoes',
  'top','bottom','bottomHalf','bottomOff','male','female','lowerActs'] as const;
export type FrameFlag = typeof FRAME_FLAGS[number];
export type FrameEdit = { name: FrameKey; tags?: string } & Partial<Record<FrameFlag,boolean>>;
export interface FrameOptions { frame_edits?: FrameEdit[]; lite_mode?: boolean }
export const FRAME_TAG_LIMIT = 1000;

// These crops show size by default in illustrations only. A user toggle explicitly sets both formats.
export const splitSizeDefault = (name: FrameKey): boolean => name === 'lower' || name === 'feet';

export function frameDefaults(name: FrameKey): Required<FrameEdit> {
  const frame = frameOf(FRAME_KEYS[name]);
  const wear = dressView(frame,'wear'), body = dressView(frame,'body');
  const has = (view: Frame | null, part: FramePart) => !view || view.parts.has(part);
  const hair = has(frame,'hair') || name === 'chest';
  const lower = has(frame,'lower') || isUpperCrop(frame);
  const genitals = showsSpot(frame,'genitals');
  return { name, tags: framingTags(frame), hairColor: hair, hairStyle: hair, face: has(body,'face'), eyes: showsSpot(frame,'eyes'),
    breast: splitSizeDefault(name) || showsSpot(body,'belly'), upperBody: has(body,'upper'), lowerBody: has(body,'lower'), hands: has(body,'hands'),
    shoes: has(body,'feet'), top: has(wear,'upper'), bottom: has(wear,'lower'), bottomHalf: lower, bottomOff: lower,
    male: genitals || isUpperCrop(frame), female: genitals,
    lowerActs: lower && !frame?.only?.get('lower')?.has('thighs') };
}

// Only deviations travel in backups. A missing tag list follows the shipped defaults, an empty one is intentional.
export function normalizeFrameEdits(raw: unknown): FrameEdit[] {
  if (!Array.isArray(raw)) return [];
  const out = new Map<FrameKey,FrameEdit>();
  for (const item of raw.slice(0,64)) {
    if (!item || typeof item.name !== 'string' || !Object.hasOwn(FRAME_KEYS,item.name)) continue;
    const name = item.name as FrameKey, base = frameDefaults(name), edit: FrameEdit = {name};
    if (typeof item.tags === 'string') {
      const tags = item.tags.slice(0,FRAME_TAG_LIMIT).trim();
      if (tags !== base.tags) edit.tags = tags;
    }
    for (const key of FRAME_FLAGS) {
      if (typeof item[key] !== 'boolean') continue;
      if (item[key] !== base[key] || (key === 'breast' && splitSizeDefault(name))) edit[key] = item[key];
    }
    if (Object.keys(edit).length > 1) out.set(name,edit);
  }
  return [...out.values()];
}

export function frameEdit(frame: Frame | null, options: FrameOptions): FrameEdit | undefined {
  if (!options.frame_edits?.length || options.lite_mode || frame?.pov) return;
  const primary = frame?.names[0] ?? 'full';
  return options.frame_edits.find(edit => edit.name === primary);
}

export function editedFrameTags(view:Frame|null, edit:FrameEdit, caption:string):string {
  if (edit.tags === undefined) return framingTags(view,caption);
  const tags = splitTagTokens(edit.tags);
  if (view?.back && !tags.includes('from behind')) tags.push('from behind');
  const present = new Set(splitTagTokens(caption));
  return tags.filter(t => !present.has(t)).join(', ');
}

// Change only the requested slots, never the underlying camera or the next cut's view.
export function editedView(view:Frame|null, edit:FrameEdit|undefined, wear:boolean):Frame|null {
  if (!edit) return view;
  const fields = wear ? [edit.top,edit.bottom] : [edit.upperBody,edit.lowerBody,edit.breast,edit.eyes,edit.hairStyle,edit.hairColor];
  if ([...fields,edit.hands,edit.shoes,edit.face].every(v => v === undefined)) return view;
  const parts = new Set<FramePart>(view?.parts ?? FRAME_PARTS);
  const change = (part:FramePart, value:boolean|undefined) => {
    if (value === true) parts.add(part);
    if (value === false) parts.delete(part);
  };
  change('upper',wear ? edit.top : edit.upperBody);
  change('lower',wear ? edit.bottom : edit.lowerBody);
  change('hands',edit.hands);
  change('feet',edit.shoes);
  if (!view?.back) change('face',edit.face);
  return {...(view ?? {names:['full'] as FrameName[],back:false,pov:false}),parts};
}
