import { getCharRefAssetBytes } from '../services/char-ref-module';
import { readOutfits, setOutfit, wearChoices, wearLabel, type OutfitPerson } from '../image-ui/chat-outfits';
import { wearOf, type WearHalf } from '../domain/character/wear-state';

/**
 * 이 채팅 노트 › 인물: each person of this chat with the costume and the state of dress they have in it, as 1.x's 세션
 * 작가의 노트 had them in its 옷 상태 list. The list is people as rows; one tapped is shown on its own, its costumes as
 * picture tiles and its two halves (위 · 아래) as rows of three, each a tap that is saved at once. The same data as the
 * floating viewer's 인물 card (image-ui/chat-outfits.ts).
 */
let people: OutfitPerson[] = [], loaded = false, loading = false, chosen = '', failed = '';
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
export function forgetNoteOutfits(): void { loaded = false; chosen = ''; }

const pic = (url: string, letter: string): string => `<span class="pic"${url ? ` style="background-image:url('${esc(url)}')"` : ''}>${url ? '' : esc(letter)}</span>`;

export function noteOutfitsBody(): string {
  if (!loaded || loading) return '<p class="hint">이 채팅의 인물을 읽는 중…</p>';
  if (failed) return `<p class="hint">읽지 못했어요 · ${esc(failed)}</p>`;
  if (!people.length) return '<p class="hint">이 채팅에 등록된 캐릭터가 없어요. 캐릭터에서 넣으면 여기서 옷을 골라요.</p>';
  const one = people.find(person => person.id === chosen);
  return one ? personBody(one) : listBody();
}

function listBody(): string {
  const rows = people.map(one => {
    const at = Math.max(0, one.costumes.findIndex(look => look.name === one.costume));
    return `<div class="row tap" data-act="노트 인물 · ${esc(one.id)}"><i class="thumb" style="${picture(one.picture) ? `background-image:url('${esc(picture(one.picture))}');background-size:cover;background-position:top center` : ''}"></i>`
      + `<div class="name"><span>${esc(one.name)}</span>${one.global ? '<em>전역</em>' : ''}<span class="say on">${esc(costumeName(one.costume, at))} · ${esc(wearLabel(one.wear))}</span></div><div class="ctl"><span>고르기</span></div></div>`;
  }).join('');
  return `<p class="hint" style="margin:0 4px 10px">이 채팅에서 각자 입은 옷과 옷 상태예요. 누르면 바꿔요.</p><section><div class="card">${rows}</div></section>`;
}

function personBody(one: OutfitPerson): string {
  const half = wearChoices(one), now = wearOf(one.wear);
  const tiles = one.costumes.map((look, index) => `<button class="item${look.name === one.costume ? ' on' : ''}" data-act="노트 옷 · ${index}">${pic(picture(look.picture), costumeName(look.name, index).slice(0, 1))}<b>${esc(costumeName(look.name, index))}</b>${look.note ? `<span>${esc(look.note)}</span>` : ''}</button>`).join('');
  const side = (label: string, part: 'top' | 'bottom'): string => {
    const options: [WearHalf, string][] = [['on', '입음'], ...(half.half ? [['half', '풀어짐'] as [WearHalf, string]] : []), ...(half.off ? [['off', '벗음'] as [WearHalf, string]] : [])];
    return `<div class="row"><div class="name"><span>${label}</span></div><div class="ctl"><div class="seg">${options.map(([value, name]) => `<button data-act="노트 ${part === 'top' ? '위' : '아래'} · ${value}" aria-pressed="${now[part] === value && !(value === 'on' && now.torn)}">${name}</button>`).join('')}</div></div></div>`;
  };
  return `<div class="pickrow" style="margin:0 0 12px"><button class="btn sm" data-act="노트 인물 목록">‹ 인물</button><b style="flex:1;align-self:center">${esc(one.name)}</b></div>`
    + `<section><h2>옷 · 이 채팅에서</h2><div class="grid picks" style="margin-top:0">${tiles}</div></section>`
    + `<section><h2>옷 상태 · ${esc(wearLabel(one.wear))}</h2><div class="card">${side('위', 'top')}${side('아래', 'bottom')}`
    + `<div class="row"><div class="name"><span>찢어짐</span></div><div class="ctl"><button class="sw" role="switch" aria-checked="${now.torn}" data-act="노트 찢어짐"></button></div></div></div></section>`;
}

/** A button of the tab. True when it was one of its own. */
export function noteOutfitsAct(name: string, toast: (text: string) => void): boolean {
  if (name === '노트 인물 목록') { chosen = ''; changed(); return true; }
  if (name.startsWith('노트 인물 · ')) { chosen = name.slice('노트 인물 · '.length); changed(); return true; }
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
