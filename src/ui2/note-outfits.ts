import { characterNameSearch } from '../domain/character/name-search';
import { getCharRefAssetBytes } from '../services/char-ref-module';
import { outfitInner, readOutfits, setOutfit, wearLabel, type OutfitPerson } from '../image-ui/chat-outfits';
import { WEAR_STATES, wearFrom, wearOf, type WearHalf, type WearState } from '../domain/character/wear-state';
import { spritePicture } from './sprite-pictures';
import { personTile } from './person-tile';

/**
 * 이 채팅 노트 › 인물: each person of this chat with the costume and the state of dress they have in it, as 1.x's 세션
 * 작가의 노트 had them in its 옷 상태 list. The list is people as rows; a row tapped is picked, and a bar at the foot of
 * the list (as a character picked in the settings has its 수정 · 삭제) holds its 의상 and 옷 상태, each saved as it is
 * chosen; tapped again, the person opens in the 캐릭터 sheet (as a folder opens on a second tap), and the bar's 수정 ·
 * 삭제 do the same as the character list's. The same data as the floating viewer's 인물 card (image-ui/chat-outfits.ts).
 *
 * The roster has every shared (전역) person too, so a box above looks through it. As 1.x's 옷 상태 search was, it starts
 * with who the reply it was opened from names ("린, 서준": the people its text calls up, `/v1/characters/triggered`),
 * the newest reply when it was opened from a menu; any one name a match, and its × empties it to show everyone.
 */
let people: OutfitPerson[] = [], loaded = false, loading = false, chosen = '', failed = '';
/** A person was opened to be edited (or removed): read again when the tab shows next, as names and costumes may differ. */
let stale = false;
/** The box is filled with the reply's names once per opening; after that it says what was typed. */
let seeded = false;
type AskPeople = () => Promise<string[]>;
/** Who to ask for the reply's names (set by whoever opened the note); the names once they came. */
let ask: AskPeople | null = null, found: string[] | null = null, asking = false;
/** The note is being opened from a reply (or the floating viewer's): its names are asked for when the tab shows. */
export function notePeopleFrom(from: AskPeople | null): void { ask = from; found = null; asking = false; seeded = false; }
/** The frozen UI's lookup of who a reply names, null being the newest reply (tools/vendor-patches/message-runtime.js). */
const newestPeople: AskPeople = async () => {
  const read = Reflect.get(globalThis, '__OMNI_MESSAGE_PEOPLE__');
  return typeof read === 'function' ? ((await read(null)) as string[]) || [] : [];
};
export const NOTE_FIND_FIELD = 'find:노트인물';
const pictures = new Map<string, string>(), reading = new Set<string>();
let changed: () => void = () => {};
/** Pictures come in together: one redraw for the lot, a moment after the first, not one whole redraw per picture. */
let redrawSoon: ReturnType<typeof setTimeout> | null = null;
const pictureCame = (): void => { if (!redrawSoon) redrawSoon = setTimeout(() => { redrawSoon = null; changed(); }, 50); };

const esc = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
const costumeName = (name: string, index: number): string => (index === 0 && (!name || name === 'default') ? '기본' : name || `옷 ${index + 1}`);

/** A picture of the roster by its hash, as an object URL once read (the sheet is drawn again then). */
function picture(hash: string): string {
  if (!hash) return '';
  const kept = pictures.get(hash);
  if (kept !== undefined) return kept;
  if (!reading.has(hash)) {
    reading.add(hash);
    void getCharRefAssetBytes(hash).then(bytes => { pictures.set(hash, bytes?.byteLength ? URL.createObjectURL(new Blob([bytes])) : ''); }, () => { pictures.set(hash, ''); })
      .finally(() => { reading.delete(hash); pictureCame(); });
  }
  return '';
}

/** A person in a costume: the costume's picture, else its 기본 expression picture (감정 에셋), else theirs. */
const lookOf = (one: OutfitPerson, at: number): string => picture(one.costumes[at]?.picture || '') || spritePicture({ id: one.id, name: one.name }, at, pictureCame) || picture(one.picture);

/**
 * The reply's names, asked for once per opening. Asked first, as the tab comes up and beside the read of the people:
 * it is Risu's to answer (the chat, then `/v1/characters/triggered`), and asked after the list was drawn it waited in
 * line behind every picture that list called for. The sheet never waits on it: the list shows meanwhile.
 */
function askNames(): void {
  if (found !== null || asking) return;
  asking = true;
  const from = ask ?? newestPeople;
  ask = null;
  void from().then(names => { found = [...new Set((names || []).map(name => String(name).trim()).filter(Boolean))]; }, () => { found = []; })
    .finally(() => { asking = false; changed(); });
}

/** Read when the tab comes up (and again after each change, so it says what was kept). */
export async function loadNoteOutfits(redraw: () => void, again = false): Promise<void> {
  changed = redraw;
  askNames();
  if (loading || (loaded && !again)) return;
  loading = true;
  try { people = (await readOutfits()).people; failed = ''; }
  catch (error) { failed = String((error as Error)?.message || error); }
  finally { loading = false; loaded = true; redraw(); }
}
/** The sheet closed: read afresh next time (another chat may be open then). */
export function forgetNoteOutfits(): void { stale = false; loaded = false; chosen = ''; pickingCostume = innerSelected = switchVisible = sliding = false; seeded = false; found = null; asking = false; }

/** The tab, with the window's fields (the box's words are kept there, as a list's 찾기 is). */
export function noteOutfitsBody(field: Record<string, unknown>): string {
  if (stale && !loading) { stale = false; void loadNoteOutfits(changed, true); }
  if (!loaded) return '<p class="hint">이 채팅의 인물을 읽는 중…</p>';
  if (failed) return `<p class="hint">읽지 못했어요 · ${esc(failed)}</p>`;
  if (!people.length) return '<p class="hint">이 채팅에 등록된 캐릭터가 없어요. 캐릭터에서 넣으면 여기서 옷을 골라요.</p>';
  askNames();
  // Filled once, and never over what was typed meanwhile; nobody named leaves it empty (everyone shows).
  if (found !== null && !seeded) { seeded = true; if (!String(field[NOTE_FIND_FIELD] ?? '').trim()) field[NOTE_FIND_FIELD] = found.join(', '); }
  const words = String(field[NOTE_FIND_FIELD] ?? '');
  const searches = words.split(/[,，、]/).map(word => word.trim()).filter(Boolean).map(word => characterNameSearch(word));
  const shown = people.filter(one => !searches.length || one.id === chosen || searches.some(match => match(one)));
  // No picture is read while the names are still being found and nothing is typed: everyone shows until then, and their
  // pictures (shared people's too) would be asked of Risu ahead of the names, for tiles the names then hide. The names
  // in, only the people they leave are read (everyone, when the reply names nobody).
  const holdPictures = found === null && !words.trim();
  // The box: the same pill as a list's 찾기, with the same × at its end while it has words.
  const box = `<label class="find" style="flex:none;margin:0 0 10px;background:var(--panel-2)"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`
    + `<input placeholder="${found === null ? '이 답장에 나온 인물을 찾는 중…' : '이름 찾기 · 쉼표로 여럿'}" data-in="${NOTE_FIND_FIELD}" value="${esc(words)}">`
    + '<button class="wipe" data-wipe aria-label="찾기 비우기">×</button>'
    + '</label>';
  // Tiles, as 캐릭터's: the picture fills the tile, the name and what they wear on it (a row each was a list of
  // thumbnails beside the 2.0 lists' tiles everywhere else).
  const rows = shown.map(one => {
    const at = Math.max(0, one.costumes.findIndex(look => look.name === one.costume)), on = one.id === chosen;
    const images = one.tileImages;
    const shot = holdPictures ? '' : personTile(one, at, images, {
      current: at ? one.costumes[at]?.picture || '' : images.base, base: images.base,
      pictures, byHash: picture, changed: pictureCame,
    });
    return `<button class="item${on ? ' on' : ''}" data-act="노트 인물 · ${esc(one.id)}" aria-pressed="${on}"><span class="pic"${shot ? ` style="background-image:url('${esc(shot)}')"` : ''}>`
      + `${one.global ? '<i class="tag">전역</i>' : ''}${shot ? '' : esc([...one.name][0] || '')}</span><b>${esc(one.name)}</b><span>${esc(costumeName(one.costume, at))} · ${esc(wearLabel(one.wear))}</span></button>`;
  }).join('');
  const none = shown.length ? '' : `<p class="hint" style="margin:6px 4px">「${esc(words)}」에 맞는 인물이 없어요 · ×를 누르면 모두 보여요</p>`;
  const one = people.find(person => person.id === chosen);
  switchVisible = field.underwearEnabled === true && !!one?.inner;
  if (!switchVisible) innerSelected = false;
  // A column the sheet's height at least: a short list leaves the bar at the foot, not under the last row mid-sheet.
  return `<div style="min-height:100%;display:flex;flex-direction:column"><p class="hint" style="margin:0 4px 10px">이 채팅에서 각자 입은 옷과 옷 상태예요. 누르면 아래에서 바꾸고, 한 번 더 누르면 캐릭터를 수정해요.</p>${box}${none}${rows ? `<div class="grid notegrid">${rows}</div>` : ''}${one ? barHtml(one, field.stateMemory === true) : ''}</div>`;
}

/** The bar's costume choice (a tile) and its state of dress (a chip), as the window's `changed` would hear them. */
export const NOTE_COSTUME_FIELD = 'noteCostume', NOTE_WEAR_FIELD = 'noteWear';

/** The costume tiles are up over the bar (its picture was tapped). */
let pickingCostume = false;
let innerSelected = false, switchVisible = false, sliding = false;
const CHIPS: [WearHalf, string][] = [['on', '입음'], ['half', '풀어짐'], ['off', '벗음'], ['torn', '찢어짐']];

/**
 * The person picked, in a bar at the foot of the list (the 2.0 lists' selection bar: what 수정 · 삭제 sit in for a
 * character), as the reader drew it: the costume's picture on the left, then 위 and 아래, each a row of chips (입음 ·
 * 풀어짐 · 벗음 · 찢어짐). The picture opens the costumes as picture tiles over the bar, a scroll of their own, one tap
 * to wear one. Each is saved as it is chosen. It folded open under the row before and pushed the list down.
 */
function barHtml(one: OutfitPerson, stateEnabled: boolean): string {
  const index = Math.max(0, one.costumes.findIndex(look => look.name === one.costume));
  const face = lookOf(one, index);
  const inner = innerSelected ? one.inner : undefined;
  const now = inner?.worn ?? wearOf(one.wear);
  // Someone kept clothed is offered only their clothes on, whole or torn (wearChoices).
  const chips = one.clothedOnly ? CHIPS.filter(([chip]) => chip === 'on' || chip === 'torn') : CHIPS;
  const half = (label: string, part: 'top' | 'bottom'): string => `<div class="nbhalf"><b>${label}</b><div class="nbchips">${chips.map(([chip, name]) => {
    const disabled = inner && !inner.registered[part];
    const on = !disabled && now[part] === chip;
    return `<button class="${on ? 'on' : ''}" data-act="노트 ${label} · ${chip}" aria-pressed="${on}"${disabled ? ' disabled title="등록된 속옷이 없어요"' : ''}>${name}</button>`;
  }).join('')}</div></div>`;
  // The tiles scroll inside a box of their own: the grid itself as the scroller squeezed its rows and the tiles lay
  // over each other.
  const costumes = pickingCostume
    ? `<div class="nbpop"><header><b>${esc(one.name)} · 옷 고르기</b><button class="btn sm" data-act="노트 옷 닫기">닫기</button></header><div class="nbscroll"><div class="nbtiles">${one.costumes.map((look, at) => {
      const shot = picture(look.picture) || spritePicture({ id: one.id, name: one.name }, at, changed);
      return `<button class="nbtile${at === index ? ' on' : ''}" data-act="노트 옷 · ${at}"${shot ? ` style="background-image:url('${esc(shot)}')"` : ''}>${shot ? '' : `<i>${esc(costumeName(look.name, at).slice(0, 1))}</i>`}<span>${esc(costumeName(look.name, at))}</span></button>`;
    }).join('')}</div></div></div>`
    : '';
  // 수정 · 삭제 over the chips, as a character picked in the list has them.
  const toggle = switchVisible ? `<button type="button" class="nblayer${innerSelected ? ' inner' : ''}${sliding ? ' slide' : ''}" data-act="노트 전환" role="switch" aria-label="속옷 상태 편집" aria-checked="${innerSelected}">
    <span>옷</span><span>속옷</span>
  </button>` : '';
  sliding = false;
  const acts = `<div class="nbacts"><b>${esc(one.name)}${one.global ? ' · 전역' : ''}</b>${toggle}<button class="btn sm pri" data-act="노트 인물 수정">수정</button><button class="btn sm bad" data-act="노트 인물 삭제">삭제</button></div>`;
  const state = stateEnabled ? `<label class="nbstate">상태<input data-in="noteState:${esc(one.id)}" data-tags="1" aria-label="${esc(one.name)} 상태" placeholder="예: ponytail, tanned · 쉼표로 구분" value="${esc(one.stateText)}"></label>` : '';
  return `<div class="libbar notebar">${costumes}${acts}${state}`
    + `<button class="nbpick" data-act="노트 옷 고르기" aria-label="옷 고르기" aria-expanded="${pickingCostume}"${face ? ` style="background-image:url('${esc(face)}')"` : ''}><em>${pickingCostume ? '▾' : '▴'}</em><span>${esc(costumeName(one.costume, index))}</span></button>`
    + `<div class="nbhalves">${half('위', 'top')}${half('아래', 'bottom')}</div></div>`;
}

/** A choice of the bar: saved for the picked person at once. True when it was one of its own. */
export function noteOutfitsChange(id: string, value: unknown, toast: (text: string) => void): boolean {
  if (id.startsWith('noteState:')) {
    const person = people.find(p => p.id === id.slice('noteState:'.length));
    if (!person) return true;
    const text = String(value ?? '').split(/[,，、]/).map(v => v.trim()).filter(Boolean).join(', ');
    const before = person.stateText;
    if (text === (before ?? '')) return true;
    person.stateText = text;
    void setOutfit(person, { stateText: text }).catch(error => {
      if (person.stateText === text) person.stateText = before;
      toast(String((error as Error)?.message || error).slice(0, 140));
      changed();
    });
    return true;
  }
  if (id !== NOTE_COSTUME_FIELD && id !== NOTE_WEAR_FIELD) return false;
  const one = people.find(person => person.id === chosen);
  if (!one) return true;
  // Not saved: said, and the bar goes back to what is kept.
  const fail = (error: unknown): void => { toast(String((error as Error)?.message || error).slice(0, 140)); void loadNoteOutfits(changed, true); };
  if (id === NOTE_COSTUME_FIELD) {
    const at = Number(value), look = one.costumes[at];
    if (!look || look.name === one.costume) return true;
    // Shown at once (the select would spring back until the save came back), then read again as kept.
    const before = { ...one };
    one.costume = look.name;
    one.inner = outfitInner(one, at);
    void setOutfit(before, { costume: look.name }).then(() => { toast(`${one.name} · ${costumeName(look.name, at)}`); return loadNoteOutfits(changed, true); }, fail);
    return true;
  }
  const state = String(value) as WearState;
  if (!WEAR_STATES.includes(state) || state === one.wear) return true;
  const before = { ...one };
  one.wear = state;
  void setOutfit(before, { wear: wearOf(state) }).then(() => toast(`${one.name} · ${wearLabel(state)}`), fail);
  return true;
}

/** What the tab asks of the window: open a person in the 캐릭터 sheet, or take them out after asking. */
export interface NoteKit { toast: (text: string) => void; edit: (id: string, global: boolean) => void; remove: (id: string, global: boolean, name: string) => void }
/** A person was opened or removed from here: the list is read again when it shows. */
export const noteOutfitsStale = (): void => { stale = true; };

/** A button of the tab. True when it was one of its own. */
export function noteOutfitsAct(name: string, kit: NoteKit): boolean {
  const toast = kit.toast;
  // A tile tapped is the one the bar is about; tapped again, it opens to be edited.
  if (name.startsWith('노트 인물 · ')) {
    const id = name.slice('노트 인물 · '.length), one = people.find(person => person.id === id);
    if (chosen === id && one) { kit.edit(one.id, one.global); return true; }
    chosen = id; pickingCostume = innerSelected = sliding = false; changed(); return true;
  }
  const picked = people.find(person => person.id === chosen);
  if (name === '노트 전환') {
    if (switchVisible && picked?.inner) {
      innerSelected = !innerSelected;
      sliding = true;
      changed();
    }
    return true;
  }
  if (name === '노트 인물 수정') { if (picked) kit.edit(picked.id, picked.global); return true; }
  if (name === '노트 인물 삭제') { if (picked) kit.remove(picked.id, picked.global, picked.name); return true; }
  if (name === '노트 옷 고르기') { pickingCostume = !pickingCostume; changed(); return true; }
  if (name === '노트 옷 닫기') { pickingCostume = false; changed(); return true; }
  // A costume tile: worn at once, and the tiles go.
  if (name.startsWith('노트 옷 · ')) { pickingCostume = false; noteOutfitsChange(NOTE_COSTUME_FIELD, name.slice('노트 옷 · '.length), toast); changed(); return true; }
  // A chip of 위 or 아래: that half as chosen (the other as it is).
  const chip = /^노트 (위|아래) · (on|half|off|torn)$/.exec(name);
  const one = people.find(person => person.id === chosen);
  if (chip && one) {
    const now = wearOf(one.wear), part = chip[1] === '위' ? 'top' : 'bottom', value = chip[2] as WearHalf;
    if (innerSelected) {
      if (!switchVisible || !one.inner?.registered[part] || one.inner.worn[part] === value) return true;
      const before = one.inner.worn;
      one.inner.worn = { ...before, [part]: value };
      void setOutfit(one, { underwear: one.inner.worn }).catch(error => {
        toast(String(error?.message || error).slice(0, 140));
        void loadNoteOutfits(changed, true);
      });
      changed();
      return true;
    }
    const next = wearFrom({ ...now, [part]: value });
    noteOutfitsChange(NOTE_WEAR_FIELD, next, toast);
    changed();
    return true;
  }
  return false;
}
