import { DEFAULT_CONFIG } from '../config/defaults';
import { soundDefaults } from '../config/sound-defaults';
import { ttsDefaults } from '../config/tts-defaults';
import { emotionDefaults } from '../storage/emotion-store';
import { viewerDefaults } from '../storage/viewer-prefs';
import { baseExpression } from '../domain/emotion/emotions';
import { isReferenceNone, REFERENCE_NONE, referenceParts, referenceTypeOf } from '../domain/nai/reference';
import { soundTags } from '../domain/sound/tags';
import { parseRates } from '../domain/tts/library';
import { defaultModelForEmbedding, shouldAutoReplaceEmbeddingModel } from '../providers/embedding/client';
import { defaultEndpointForProvider, shouldAutoReplaceEndpoint } from '../providers/llm/providers';
import { omniTts } from '../services/tts-runtime';
import { ensurePlaceModule } from '../storage/place-module';
import { ttsData, ttsVolumeOf } from '../storage/tts-store';
import { bundleNow } from './backup';
import { hasVoiceCard } from './chars-voice';
import { noteTyped, pickPreset, presetNow } from './notes';
import { read, report, write, writeMany } from './store';

/**
 * A shell row and the setting it is. The shell's BIND table (docs/ui-2.0-shell.html) names the key; this turns the
 * stored value into what the row shows and back. `special` rows write more than one key, as their 1.x controls did.
 * A key with `{s}` in it belongs to a sheet that serves several connections: `{s}` is the slot of the row that opened it.
 */
export interface ShellRow {
  id: string;
  k: string;
  v?: unknown;
  key?: string | [string, string] | null;
  as?: 'bool' | 'num';
  /** stored = shown / scale (a 0–100 row over a 0–1 setting has scale 100) */
  scale?: number;
  /** the stored switch means the opposite of the row's name */
  invert?: boolean;
  /** [family, key]: while that NovelAI family is the one in use, the row also writes the key the request reads */
  mirror?: [string, string];
  /** the width and height keys of a size row */
  dims?: [string, string];
  /** the base expression a 표정 낱말 row is */
  face?: string;
  /** [path, value, other key]: while `path` holds `value`, a key saved here is also written to the other key */
  alsoWhen?: [string, string, string];
  special?: Special;
  /** what must be on before the row can be changed (see `gated`) */
  gate?: 'faces' | 'costumes' | 'nude' | 'places' | 'tvc';
  slot?: string;
  /** [value, label], and for a tile row a word for a tile with no picture. */
  o?: [string, string, string?][];
  ph?: string;
  min?: number;
  max?: number;
}
type Special = 'theme' | 'doneSound' | 'personTag' | 'comicShare' | 'povShare' | 'family' | 'size' | 'orient' | 'globalRef' | 'keys' | 'key' | 'llmSource' | 'llmProvider' | 'secretText'
  | 'ttsPower' | 'rate' | 'rates' | 'narrVol' | 'tags' | 'showName' | 'trProvider' | 'trLang' | 'slots' | 'stateMemory' | 'twoFlags' | 'placeModule' | 'faceTag' | 'faceWords' | 'orOwn' | 'jevSite' | 'embedSite' | 'deeplPlan' | 'notePreset' | 'noteText' | 'bundle' | 'clipFolder' | 'termSfx' | 'costume' | 'pick' | 'refParts' | 'assetTags' | 'assetInline' | 'naiVer' | 'aspect';

const stateKey = (row: ShellRow) => (row.key as [string, string])[read('card.lite_mode') === true ? 1 : 0];
const VALUE_KINDS = new Set(['sw', 'seg', 'togs', 'sel', 'num', 'range', 'pct', 'text', 'area', 'tint', 'key']);
/** A row that holds a value but names no setting yet: drawn, and plainly not live. */
export const locked = (row: ShellRow): boolean => VALUE_KINDS.has(row.k) && !row.key;

/**
 * A row that cannot be changed yet, exactly as its 1.x control was disabled: the expression rows while 표정 그림 쓰기
 * is off, and 옷마다 따로 / 기본 nude until the 그림 태그 model writes tags as it goes (once on, they can be switched off).
 * Whether a nude picture is shown or drawn for a character is decided elsewhere, per character, every time.
 */
export function gated(row: ShellRow): boolean {
  if (!row.gate) return false;
  // A character's voice rows need its voice card.
  if (row.gate === 'tvc') return !hasVoiceCard();
  if (row.gate === 'places') return read('emo:placeBackgrounds') !== true;
  if (read('emo:enabled') !== true) return true;
  const streaming = read('card.stream_inline_tags') === true;
  if (row.gate === 'costumes') return !(streaming && read('card.costume') === true) && read('emo:costumes') !== true;
  if (row.gate === 'nude') return !streaming && read('emo:nude') !== true;
  return false;
}

/** The row with its keys made whole for the slot it is shown in; undefined while it has a `{s}` and no slot. */
export function forSlot(row: ShellRow, slot: string | undefined): ShellRow | undefined {
  const fill = (key: string): string | undefined => (key.includes('{s}') ? (slot ? key.replace('{s}', slot) : undefined) : key);
  if (!row.key) return row;
  if (Array.isArray(row.key)) { const a = fill(row.key[0]), b = fill(row.key[1]); return a && b ? { ...row, key: [a, b] } : undefined; }
  const key = fill(row.key);
  return key ? { ...row, key, slot } : undefined;
}

/** The picture size every non-comic picture uses while 그림 비율 알아서 is off (generation.ts → canvasDimsForShot). */
const isOn = (value: unknown): boolean => !['', 'none', 'off', 'false', '0'].includes(String(value ?? '').trim().toLowerCase());
const naiDims = (): [number, number] => [Number(read('nai.width')) || 832, Number(read('nai.height')) || 1216];
export const family = (): '5' | '4' => (String(read('nai.model') || '').includes('nai-diffusion-5') ? '5' : '4');
/** The rows where the reader chose 직접 (a size, a model name, a site): it stays chosen even while what is typed equals a listed choice. */
const ownSize = new Set<string>();
const JEV_SITES: Record<string, { url: string; model: string }> = {
  openrouter: { url: 'https://openrouter.ai/api/alpha/decisions', model: 'typesafe/jev-1.13' },
  typesafe: { url: 'https://api.typesafe.ai/v1/systemone', model: 'jev-1.13.0' },
};
/** The reader chose 직접 for the language: the code field stays open while they type a code that is also a listed one. */
let ownLang = false;
const one = (row: ShellRow): string => row.key as string;
const list = (path: string, source = read): unknown[] => { const value = source(path); return Array.isArray(value) ? value : []; };
/** 한꺼번에 만들기 is one row for each engine's own number: the row shows and sets the number of the engine in use. */
const slotsPath = (): string => ({ irodori: 'tts:irodori.concurrency', gemini: 'tts:gemini.concurrency', elevenlabs: 'tts:eleven.concurrency', qwen3: 'tts:qwen3.concurrency', voicevox: 'tts:voicevox.concurrency' } as Record<string, string>)[String(read('tts:engine'))] || 'tts:concurrency';
const DEEPL = { free: 'https://api-free.deepl.com/v2/translate', pro: 'https://api.deepl.com/v2/translate' };

/** The rates the reader can choose from: their own list, and the one in use even if it left the list. */
export function rateOptions(): [string, string][] {
  const rates = [...new Set([...list('tts:rates').map(Number), Number(read('tts:rate') ?? 1)].filter(rate => rate > 0))].sort((a, b) => a - b);
  return rates.map(rate => [String(rate), `${rate}×`]);
}

// The same conversion (including inverted switches and scaled sliders) must
// describe the stored setting and the value offered by the help sheet.
function makeReaders(read: (key: string) => unknown, factory = false) {
  const READ: Record<Special, (row: ShellRow) => unknown> = {
  theme: () => { const saved = read('card.ui_theme'); return saved === 'light' || saved === 'dark' ? saved : 'sys'; },
  doneSound: () => (read('card.image_done_sound') === true ? String(read('card.image_done_sound_type') || 'ding') : 'off'),
  personTag: () => (read('card.auto_person_tags') === false ? 'off' : String(read('card.person_tag_mode') || 'gender')),
  // One slider for two 1.x controls: off is 0, and any share switches it on.
  comicShare: () => (read('card.comic_gen') === 'off' || read('card.comic_gen') === false ? 0 : Number(read('card.comic_gen_ratio') ?? 50)),
  // 내 시점: off is 0; on, its share of scenes including comic cuts (card.pov_ratio, domain/character/pov-share.ts).
  povShare: () => (read('card.pov_mode') === true ? Number(read('card.pov_ratio') ?? 100) : 0),
  family: () => String(read('nai.model') || '').includes('nai-diffusion-5') ? '5' : '4',
  size: row => {
    const size = `${Number(read(row.dims![0]) || 832)}x${Number(read(row.dims![1]) || 1216)}`;
    return (factory || !ownSize.has(row.id)) && (row.o || []).some(([value]) => value === size) ? size : 'custom';
  },
  orient: () => { const width = Number(read('nai.width')) || 832, height = Number(read('nai.height')) || 1216; return width > height ? 'l' : height > width ? 'p' : 's'; },
  // NAI 버전: 항상 V5만 wins over the per-scene choice (domain/nai/routing.ts), so it wins the reading too.
  naiVer: () => (read('card.nai5_only') === true ? 'v5' : read('card.nai4_only') === true ? 'v4' : read('card.nai5_first') === true ? 'auto' : 'preset'),
  // 그림 비율: 알아서 is card.auto_aspect; off, the shape the size in use has.
  aspect: () => (read('card.auto_aspect') === true ? 'auto' : READ.orient({} as ShellRow)),
  // 모든 그림에 · 보내는 방법: the two 1.x switches (참고 이미지, Vibe) as one choice. Both on sent no Vibe anyway
  // (NovelAI takes none beside a Precise Reference), so the reference wins the reading.
  globalRef: () => (isOn(read('nai.image_reference')) ? 'ref' : isOn(read('nai.vibe_transfer')) ? 'vibe' : 'off'),
  // Keys are never read back: the count of stored ones is.
  keys: row => Number(read(`${one(row)}_configured`) || 0),
  // Plugin settings report a stored key as `…_configured`; the device stores hold the key itself.
  key: row => ((one(row).includes(':') ? read(one(row)) : read(`${one(row)}_configured`)) ? 1 : 0),
  // A role either follows the 그림 태그 model or names its own source; one choice for the two keys, as in 1.x.
  llmSource: row => (row.slot !== 'llm' && read(`${row.slot}.follow_main`) === true ? 'follow_main' : String(read(one(row)) || 'custom')),
  llmProvider: row => String(read(one(row)) || 'openrouter'),
  secretText: () => '',
  ttsPower: () => read('tts:enabled') === true,
  rate: () => String(Number(read('tts:rate') ?? 1)),
  rates: () => list('tts:rates',read).join(', '),
  // Unset, the narration is as loud as the voice: read through the same rule the player uses.
  narrVol: () => { try { return Math.round(ttsVolumeOf(factory ? ttsDefaults() : ttsData().settings, 'narration') * 100); } catch { return 95; } },
  tags: row => list(one(row),read).join(', '),
  showName: () => read('tts:hideName') !== true,
  trProvider: () => String(read('tts:translation.provider') || 'off'),
  trLang: () => { const code = String(read('tts:translation.language') || 'ja'); return (factory || !ownLang) && ['ja', 'en'].includes(code) ? code : 'custom'; },
  slots: () => Number(read(slotsPath()) ?? 1),
  // Two switches of 1.x (보던 곳, 화면 가운데) as one choice: neither, either, or both.
  stateMemory: row => read((row.key as [string,string])[read('card.lite_mode') === true ? 1 : 0]) ?? (read('card.lite_mode') === true),
  twoFlags: row => { const [first, second] = row.key as [string, string]; const a = read(first) === true, b = read(second) === true; return a && b ? 'b' : a ? 'l' : b ? 'c' : '0'; },
  placeModule: () => read('view:placeModule') === true,
  // A face's own tags where the reader wrote some; blank means the built-in ones (the row's grey text).
  faceTag: row => String(read(one(row)) || ''),
  // A listed choice, or 직접 with the name typed in the row under it.
  orOwn: row => { const saved = String(read(one(row)) || ''); return (factory || !ownSize.has(row.id)) && (row.o || []).some(([value]) => value === saved) ? saved : 'custom'; },
  // The site is not stored: it is read off the address.
  jevSite: row => { const url = String(read('tts:jev.url') || ''); return !factory && ownSize.has(row.id) ? 'custom' : url.includes('openrouter.ai') ? 'openrouter' : url.includes('typesafe.ai') ? 'typesafe' : 'custom'; },
  embedSite: row => String(read(one(row)) || 'openrouter'),
  deeplPlan: () => (String(read('tts:translation.url') || '').includes('api-free') ? 'free' : 'pro'),
  bundle: () => bundleNow(),
  clipFolder: row => String(read(one(row)) ?? ''),
  termSfx: row => String(read(one(row)) ?? ''),
  costume: row => String(read(one(row)) ?? '0'),
  // A choice whose list is made by the plugin (a character's own level, rate, language, model): the value as it is stored.
  pick: row => String(read(one(row)) ?? ''),
  // 닮게 할 것: the stored reference type as the toggles that are on (c 인물, o 옷, s 그림체).
  refParts: row => { if (isReferenceNone(read(one(row)))) return ''; const parts = referenceParts(read(one(row))); return `${parts.character ? 'c' : ''}${parts.outfit ? 'o' : ''}${parts.style ? 's' : ''}`; },
  // 에셋 태깅 (card.asset_nai_tags: off · inline · prepass): on or off, and whether it rides the main tagging.
  assetTags: () => String(read('card.asset_nai_tags') || 'off') !== 'off',
  assetInline: () => String(read('card.asset_nai_tags') || 'off') === 'inline',
  notePreset: row => presetNow(one(row) === 'ui:noteSecond', one(row)),
  noteText: row => String(read(one(row) === 'prm:author_note' && read('card.lite_mode') === true ? 'prm:lite_author_note' : one(row)) ?? ''),
  faceWords: () => Object.entries((read('emo:words') || {}) as Record<string, string>).map(([word, face]) => `${word}=${face}`).join('\n'),
};

  return READ;
}
export function controlReader(source: (path: string) => unknown) {
  const readers = makeReaders(source);
  return (row: ShellRow): unknown => row.special ? readers[row.special](row) : storedToControl(row, source);
}
const readControl = controlReader(read);
const sources: Record<string, () => unknown> = { tts: ttsDefaults, snd: soundDefaults, emo: emotionDefaults, view: viewerDefaults };
function factoryValue(path: string): unknown {
  const at = path.indexOf(':');
  let value: unknown = at < 0 ? DEFAULT_CONFIG : sources[path.slice(0,at)]?.();
  for (const part of path.slice(at+1).split('.')) {
    if (!value || typeof value !== 'object' || !Object.hasOwn(value,part)) return undefined;
    value = Reflect.get(value,part);
  }
  return value;
}
const FACTORY = makeReaders(factoryValue, true);

export function settingDefault(row?: ShellRow): unknown {
  if (!row?.key || gated(row) || !VALUE_KINDS.has(row.k) || row.k === 'key') return undefined;
  // Personal content, API secrets and action rows have no per-setting reset.
  if (row.special && ['keys','key','secretText','bundle','notePreset','noteText','faceWords'].includes(row.special)) return undefined;
  const paths = Array.isArray(row.key) ? row.key : [row.key];
  if (paths.some(path => path.includes(':') && !Object.hasOwn(sources,path.split(':')[0]!))) return undefined;
  if (!row.special && paths.some(path => factoryValue(path) === undefined)) return undefined;
  const value = row.special ? FACTORY[row.special](row) : storedToControl(row, factoryValue);
  if (typeof value === 'object' && !Array.isArray(value)) return undefined;
  if ((row.k === 'sel' || row.k === 'seg') && !row.o?.some(([v]) => String(v) === String(value))) return undefined;
  return value;
}

const WRITE: Record<Special, (value: unknown, row: ShellRow) => Record<string, unknown>> = {
  theme: value => ({ 'card.ui_theme': value === 'light' || value === 'dark' ? value : 'system' }),
  doneSound: value => (value === 'off' ? { 'card.image_done_sound': false } : { 'card.image_done_sound': true, 'card.image_done_sound_type': value }),
  personTag: value => ({ 'card.person_tag_mode': value, 'card.auto_person_tags': value !== 'off' }),
  comicShare: value => (Number(value) > 0 ? { 'card.comic_gen': 'on', 'card.comic_gen_ratio': Number(value) } : { 'card.comic_gen': 'off' }),
  povShare: value => (Number(value) > 0 ? { 'card.pov_mode': true, 'card.pov_ratio': Number(value) } : { 'card.pov_mode': false }),
  // The request reads nai.model / sampler / steps: choosing a family copies that family's three into them.
  family: value => {
    const tail = value === '5' ? 'v5' : 'v4';
    return {
      'nai.model': String(read(`nai.model_${tail}`) || (tail === 'v5' ? 'nai-diffusion-5-full' : 'nai-diffusion-4-5-full')),
      'nai.sampler': String(read(`nai.sampler_${tail}`) || 'k_euler_ancestral'),
      'nai.steps': Number(read(`nai.steps_${tail}`) || 28),
    };
  },
  size: (value, row) => {
    if (value === 'custom') { ownSize.add(row.id); return {}; }
    ownSize.delete(row.id);
    const [width, height] = String(value).split('x').map(Number);
    return width && height ? { [row.dims![0]]: width, [row.dims![1]]: height } : {};
  },
  // Each picture stays stored: choosing a way only says which one is sent.
  globalRef: value => ({ 'nai.image_reference': value === 'ref' ? 'file' : 'none', 'nai.vibe_transfer': value === 'vibe' ? 'file' : 'none' }),
  // 그림 모양 (그림 비율 알아서 off): only the shape changes, the size the reader set in API 연결 stays. A square turns
  // to the usual 832×1216 / 1216×832, since it has no long side to keep; a square is as big as the picture was.
  orient: value => {
    const [width, height] = naiDims();
    const long = Math.max(width, height), short = Math.min(width, height);
    if (value === 's') { const side = Math.round(Math.sqrt(width * height) / 64) * 64 || 1024; return { 'nai.width': side, 'nai.height': side }; }
    if (long === short) return value === 'l' ? { 'nai.width': 1216, 'nai.height': 832 } : { 'nai.width': 832, 'nai.height': 1216 };
    return value === 'l' ? { 'nai.width': long, 'nai.height': short } : { 'nai.width': short, 'nai.height': long };
  },
  naiVer: value => ({ 'card.nai5_only': value === 'v5', 'card.nai4_only': value === 'v4', 'card.nai5_first': value === 'auto' }),
  aspect: (value, row) => (value === 'auto' ? { 'card.auto_aspect': true } : { 'card.auto_aspect': false, ...WRITE.orient(value, row) }),
  keys: () => ({}),
  key: () => ({}),
  llmSource: (value, row) => (row.slot === 'llm' ? { [one(row)]: value }
    : value === 'follow_main' ? { [`${row.slot}.follow_main`]: true, [one(row)]: 'custom' }
      : { [`${row.slot}.follow_main`]: false, [one(row)]: value }),
  // Choosing a service puts its own address in, unless the reader wrote an address of their own.
  llmProvider: (value, row) => {
    const endpoint = `${row.slot}.endpoint`;
    return { [one(row)]: value, ...(shouldAutoReplaceEndpoint(read(endpoint)) ? { [endpoint]: defaultEndpointForProvider(value) } : {}) };
  },
  // Sent only when something was pasted: a blank keeps the stored one.
  secretText: (value, row) => (String(value || '').trim() ? { [one(row)]: String(value) } : {}),
  // 1.x switches the voice through the player, which stops what is playing before it saves.
  ttsPower: value => { void Promise.resolve(omniTts.power(!!value)).catch(report); return {}; },
  rate: value => ({ 'tts:rate': Number(value) }),
  rates: value => ({ 'tts:rates': parseRates(String(value), list('tts:rates').map(Number)) }),
  narrVol: value => ({ 'tts:narrationVolume': Number(value) / 100 }),
  tags: (value, row) => ({ [one(row)]: soundTags(String(value)) }),
  // Hiding the name hides the emoji before it too, as 1.x does in the same save.
  showName: value => (value ? { 'tts:hideName': false } : { 'tts:hideName': true, 'tts:hideEmoji': true }),
  // The service in use reads `key` and `url`: each service's own key is kept beside them and put back when it is chosen.
  trProvider: value => ({
    'tts:translation.provider': value,
    'tts:translation.key': value === 'google' ? String(read('tts:translation.googleKey') || '') : value === 'deepl' ? String(read('tts:translation.deeplKey') || '') : '',
    'tts:translation.url': value === 'deepl' ? (String(read('tts:translation.url') || '').includes('api-free') ? DEEPL.free : DEEPL.pro) : '',
  }),
  trLang: value => { ownLang = value === 'custom'; return ownLang ? {} : { 'tts:translation.language': value }; },
  slots: value => {
    const path = slotsPath(), slots = Number(value);
    // Fish also has a number for lines made in the background, never above the number made at once.
    return { [path]: slots, ...(path === 'tts:concurrency' && Number(read('tts:background') ?? 0) > slots ? { 'tts:background': slots } : {}) };
  },
  stateMemory: (value, row) => ({ [stateKey(row)]: !!value }),
  twoFlags: (value, row) => { const [first, second] = row.key as [string, string]; return { [first]: value === 'l' || value === 'b', [second]: value === 'c' || value === 'b' }; },
  placeModule: () => ({}),
  orOwn: (value, row) => { if (value === 'custom') { ownSize.add(row.id); return {}; } ownSize.delete(row.id); return { [one(row)]: value }; },
  // Choosing a site puts its address and its model name in, as 1.x does.
  jevSite: (value, row) => { const site = JEV_SITES[String(value)]; if (!site) { ownSize.add(row.id); return {}; } ownSize.delete(row.id); return { 'tts:jev.url': site.url, 'tts:jev.model': site.model }; },
  // A model name the reader typed stays; a service's own default follows the service.
  embedSite: (value, row) => ({ [one(row)]: value, ...(shouldAutoReplaceEmbeddingModel(read('snd:embed.model')) ? { 'snd:embed.model': defaultModelForEmbedding(value) } : {}) }),
  deeplPlan: value => ({ 'tts:translation.url': value === 'free' ? DEEPL.free : DEEPL.pro }),
  bundle: value => ({ 'ui:bundle': value }),
  clipFolder: (value, row) => ({ [one(row)]: value }),
  termSfx: (value, row) => ({ [one(row)]: value }),
  costume: (value, row) => ({ [one(row)]: value }),
  pick: (value, row) => ({ [one(row)]: value }),
  // All three off is 안 씀 (`none`: nothing is sent), and the row stays to pick again.
  refParts: (value, row) => {
    const on = String(value), type = on ? referenceTypeOf({ character: on.includes('c'), outfit: on.includes('o'), style: on.includes('s') }) : REFERENCE_NONE;
    return type ? { [one(row)]: type } : {};
  },
  // Turned on, it rides the main tagging (as it starts); the inline switch picks between the two ways while on.
  assetTags: value => ({ 'card.asset_nai_tags': value ? 'inline' : 'off' }),
  assetInline: value => ({ 'card.asset_nai_tags': value ? 'inline' : 'prepass' }),
  // These two save through the preset rules (notes.ts), not as a plain key: see save().
  notePreset: () => ({}),
  noteText: () => ({}),
  faceTag: (value, row) => {
    const tags = { ...((read('emo:faceTags') || {}) as Record<string, string>) }, text = String(value || '').trim();
    if (text) tags[row.face!] = text; else delete tags[row.face!];
    return { 'emo:faceTags': tags };
  },
  // One `word=face` per line; a line naming no face 1.x knows is left out, as 1.x leaves it out.
  faceWords: value => {
    const words: Record<string, string> = {};
    for (const line of String(value || '').split('\n')) { const [word, face] = line.split('=').map(part => part.trim()); if (word && face && baseExpression(face)) words[word] = face; }
    return { 'emo:words': words };
  },
};

/** What the row shows for what is saved. */
export function shown(row: ShellRow): unknown {
  if (!row.key) return row.v;
  return readControl(row);
}

function storedToControl(row: ShellRow, read: (key:string)=>unknown): unknown {
  if (!row.key) return row.v;
  if (Array.isArray(row.key)) {
    const fallback = Array.isArray(row.v) ? row.v as number[] : [1, 1];
    return [Number(read(row.key[0]) ?? fallback[0]), Number(read(row.key[1]) ?? fallback[1])];
  }
  const saved = read(row.key);
  if (row.k === 'sw') return (saved == null ? !!row.v : !!saved) !== !!row.invert;
  if (row.as === 'bool') return String(saved == null ? row.v : !!saved);
  // A percent is shown whole: a level set by dragging a bar elsewhere (the viewers') was saved with its decimals.
  if (row.k === 'pct') return Math.round(Number(saved ?? (Number(row.v ?? 0) / (row.scale || 1))) * (row.scale || 1));
  if (row.k === 'num' || row.k === 'pct') return Math.round(Number(saved ?? (Number(row.v ?? 0) / (row.scale || 1))) * (row.scale || 1) * 1000) / 1000;
  return String(saved ?? row.v ?? '');
}

/** Saves what the row now shows. */
export function save(row: ShellRow, value: unknown): Promise<boolean> {
  if (!row.key) return Promise.resolve(false);
  // The place module is written to Risu's module list first: the switch is saved only if that worked.
  if (row.special === 'placeModule') {
    return ensurePlaceModule(!!value).then(() => write('view:placeModule', !!value), error => { report(error); return false; });
  }
  if (row.special === 'notePreset' || row.special === 'noteText') {
    const second = one(row) === 'ui:noteSecond';
    const work = row.special === 'notePreset' ? pickPreset(String(value), second, one(row)) : noteTyped(String(value ?? ''), second, one(row));
    return work.then(() => true, error => { report(error); return false; });
  }
  if (row.special) {
    try {
      const patch = WRITE[row.special](value, row);
      return Object.keys(patch).length ? writeMany(patch) : Promise.resolve(true);
    } catch (error) {
      // A value the setting cannot take (a rate outside 0.25–4): the reader is told, and nothing is saved.
      report(error);
      return Promise.resolve(false);
    }
  }
  if (Array.isArray(row.key)) {
    const [low, high] = value as [number, number];
    return writeMany({ [row.key[0]]: Number(low), [row.key[1]]: Number(high) });
  }
  const stored = row.k === 'sw' ? !!value !== !!row.invert
    : row.as === 'bool' ? value === 'true'
      : row.k === 'num' || row.k === 'pct' || row.as === 'num' ? Number(value) / (row.scale || 1)
        : String(value ?? '');
  return writeMany({ [row.key]: stored, ...(row.mirror && row.mirror[0] === family() ? { [row.mirror[1]]: stored } : {}) });
}

export { write };
