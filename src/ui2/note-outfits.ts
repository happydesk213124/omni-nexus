import { getCharRefAssetBytes } from '../services/char-ref-module';
import { readOutfits, setOutfit, wearChoices, wearLabel, type OutfitPerson } from '../image-ui/chat-outfits';
import { wearOf, type WearHalf } from '../domain/character/wear-state';

/**
 * 이 채팅 노트 › 인물: each person of this chat with the costume and the state of dress they have in it, as 1.x's 세션
 * 작가의 노트 had them in its 옷 상태 list. The list is people as rows; one tapped opens under its own row (as a
 * character's row in the settings does), its costumes as picture tiles and its two halves (위 · 아래), each a tap that is
 * saved at once; tapped again, it folds. The same data as the floating viewer's 인물 card (image-ui/chat-outfits.ts).
 *
 * The roster has every shared (전역) person too, so a box above looks through it: it starts with the names of this chat's
 * own people ("린, 서준"), any one of them a match, and its × empties it to show everyone.
 */
let people: OutfitPerson[] = [], loaded = false, loading = false, chosen = '', failed = '';
/** The box is filled with this chat's own names once per opening; after that it says what was typed. */
let seeded = false;
/** The person just opened: their part slides in once, not again on every redraw after a save. */
let fresh = '';
export const NOTE_FIND_FIELD = 'find:노트인물';
const pictures = new Map<string, string>(), reading = new Set<string>();
let changed: () => void = () => {};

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
      .finally(() => { reading.delete(hash); changed(); });
  }
  return '';
}

/** Read when the tab comes up (and again after each change, so it says what was kept). */
export async function loadNoteOutfits(redraw: () => void, again = false): Promise<void> {
  changed = redraw;
  if (loading || (loaded && !again)) return;
  loading = true;
  try { people = (await readOutfits()).people; failed = ''; }
  catch (error) { failed = String((error as Error)?.message || error); }
  finally { loading = false; loaded = true; redraw(); }
}
/** The sheet closed: read afresh next time (another chat may be open then). */
export function forgetNoteOutfits(): void { loaded = false; chosen = ''; seeded = false; }

const matches = (one: OutfitPerson, words: string): boolean => {
  const wanted = words.split(/[,，、]/).map(word => word.trim().toLowerCase()).filter(Boolean);
  return !wanted.length || wanted.some(word => one.name.toLowerCase().includes(word));
};

const pic = (url: string, letter: string): string => `<span class="pic"${url ? ` style="background-image:url('${esc(url)}')"` : ''}>${url ? '' : esc(letter)}</span>`;

/** The tab, with the window's fields (the box's words are kept there, as a list's 찾기 is). */
export function noteOutfitsBody(field: Record<string, unknown>): string {
  if (!loaded || loading) return '<p class="hint">이 채팅의 인물을 읽는 중…</p>';
  if (failed) return `<p class="hint">읽지 못했어요 · ${esc(failed)}</p>`;
  if (!people.length) return '<p class="hint">이 채팅에 등록된 캐릭터가 없어요. 캐릭터에서 넣으면 여기서 옷을 골라요.</p>';
  if (!seeded) { seeded = true; field[NOTE_FIND_FIELD] = [...new Set(people.filter(one => !one.global).map(one => one.name))].join(', '); }
  const words = String(field[NOTE_FIND_FIELD] ?? '');
  const shown = people.filter(one => matches(one, words) || one.id === chosen);
  // The box: the same pill as a list's 찾기, with × at its end while it has words.
  const box = `<label class="find" style="margin:0 0 10px;background:var(--panel-2)"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`
    + `<input placeholder="이름 찾기 · 쉼표로 여럿" data-in="${NOTE_FIND_FIELD}" value="${esc(words)}">`
    + (words ? '<button data-act="노트 인물 찾기 비우기" aria-label="찾기 비우기" style="flex:none;width:28px;height:28px;margin-right:-6px;border-radius:50%;display:grid;place-items:center;font-size:18px;line-height:1;color:var(--mute)">×</button>' : '')
    + '</label>';
  const rows = shown.map(one => {
    const at = Math.max(0, one.costumes.findIndex(look => look.name === one.costume)), open = one.id === chosen;
    return `<div class="row tap" data-act="노트 인물 · ${esc(one.id)}" aria-expanded="${open}"><i class="thumb" style="${picture(one.picture) ? `background-image:url('${esc(picture(one.picture))}');background-size:cover;background-position:top center` : ''}"></i>`
      + `<div class="name"><span>${esc(one.name)}</span>${one.global ? '<em>전역</em>' : ''}<span class="say on">${esc(costumeName(one.costume, at))} · ${esc(wearLabel(one.wear))}</span></div>`
      + `<div class="ctl"><span style="display:inline-block;transition:transform .18s;transform:rotate(${open ? 90 : 0}deg)">›</span></div></div>`
      + (open ? personBody(one) : '');
  }).join('');
  const none = shown.length ? '' : `<p class="hint" style="margin:6px 4px">「${esc(words)}」에 맞는 인물이 없어요 · ×를 누르면 모두 보여요</p>`;
  return `<p class="hint" style="margin:0 4px 10px">이 채팅에서 각자 입은 옷과 옷 상태예요. 누르면 아래에 펼쳐져요.</p>${box}${none}${rows ? `<section><div class="card">${rows}</div></section>` : ''}`;
}

/** What opens under a person's row: their costumes as tiles, then the two halves and 찢어짐. */
function personBody(one: OutfitPerson): string {
  const half = wearChoices(one), now = wearOf(one.wear);
  const tiles = one.costumes.map((look, index) => `<button class="item${look.name === one.costume ? ' on' : ''}" data-act="노트 옷 · ${index}">${pic(picture(look.picture), costumeName(look.name, index).slice(0, 1))}<b>${esc(costumeName(look.name, index))}</b>${look.note ? `<span>${esc(look.note)}</span>` : ''}</button>`).join('');
  const side = (label: string, part: 'top' | 'bottom'): string => {
    const options: [WearHalf, string][] = [['on', '입음'], ...(half.half ? [['half', '풀어짐'] as [WearHalf, string]] : []), ...(half.off ? [['off', '벗음'] as [WearHalf, string]] : [])];
    return `<div class="row"><div class="name"><span>${label}</span></div><div class="ctl"><div class="seg">${options.map(([value, name]) => `<button data-act="노트 ${part === 'top' ? '위' : '아래'} · ${value}" aria-pressed="${now[part] === value && !(value === 'on' && now.torn)}">${name}</button>`).join('')}</div></div></div>`;
  };
  // .kids: the settings' own "opened under a row" look, indented and sliding in.
  const slide = fresh === one.id ? ' fresh' : '';
  fresh = '';
  return `<div class="kids${slide}"><div style="padding:10px 14px 4px"><div style="margin:0 0 6px;font-size:var(--f-s);color:var(--mute)">옷 · 이 채팅에서</div><div class="grid picks" style="margin-top:0">${tiles}</div></div>`
    + `${side('위', 'top')}${side('아래', 'bottom')}`
    + `<div class="row"><div class="name"><span>찢어짐</span></div><div class="ctl"><button class="sw" role="switch" aria-checked="${now.torn}" data-act="노트 찢어짐"></button></div></div></div>`;
}

/** A button of the tab. True when it was one of its own. */
export function noteOutfitsAct(name: string, toast: (text: string) => void): boolean {
  // A row tapped opens under itself; tapped again (or another tapped), it folds.
  if (name.startsWith('노트 인물 · ')) { const id = name.slice('노트 인물 · '.length); chosen = chosen === id ? '' : id; fresh = chosen; changed(); return true; }
  const one = people.find(person => person.id === chosen);
  if (!one) return false;
  const save = (change: Parameters<typeof setOutfit>[1], said = ''): boolean => {
    void setOutfit(one, change).then(() => { if (said) toast(said); return loadNoteOutfits(changed, true); }, error => toast(String((error as Error)?.message || error).slice(0, 140)));
    return true;
  };
  if (name.startsWith('노트 옷 · ')) {
    const index = Number(name.slice('노트 옷 · '.length)), look = one.costumes[index];
    if (!look || look.name === one.costume) return true;
    return save({ costume: look.name }, `${one.name} · ${costumeName(look.name, index)}`);
  }
  const part = /^노트 (위|아래) · (on|half|off)$/.exec(name);
  if (part) return save({ wear: { [part[1] === '위' ? 'top' : 'bottom']: part[2] as WearHalf, torn: false } });
  if (name === '노트 찢어짐') return save({ wear: wearOf(one.wear).torn ? { torn: false } : { top: 'on', bottom: 'on', torn: true } });
  return false;
}
