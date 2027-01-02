import { frameOf, illustrationView, type Frame } from '../domain/character/frame';
import { framedCaption } from '../domain/character/framed-caption';
import { FRAME_KEYS, FRAME_TAG_LIMIT, frameDefaults, normalizeFrameEdits, splitSizeDefault, type FrameKey, type FrameFlag, type FrameEdit } from '../domain/character/frame-settings';
import { read, write } from './store';
import { esc } from './lists';

const names: Record<FrameKey,string> = {
  full:'전신', cowboy:'허벅지 위', upper:'상반신', onlyUpper:'상반신만', chest:'가슴', belly:'허리', body:'목 아래',
  lower:'하반신', face:'얼굴', eyes:'눈', mouth:'입', hair:'머리', hands:'손', feet:'발', armpits:'겨드랑이',
  genitals:'사타구니', ass:'엉덩이', thighs:'허벅지', anus:'항문', portrait:'인물 사진', faceFocus:'얼굴 강조', upperShot:'상반신 샷',
};
const labels:Record<FrameFlag,string> = {
  hairColor:'머리색', hairStyle:'머리 모양', face:'얼굴', eyes:'눈 색', breast:'가슴 크기', upperBody:'상체 특징',
  lowerBody:'하체 특징', hands:'손', shoes:'신발', top:'상의', bottom:'하의', bottomHalf:'하의 반풀림',
  bottomOff:'하의 벗음', male:'남성 성기', female:'여성 성기', lowerActs:'하체 행동',
};
const path = 'card.frame_edits';
const keys = Object.keys(names) as FrameKey[];
// Rapid switches and closing/reopening the sheet must not let an older save win.
let pending: FrameEdit[] | undefined;
let queue = Promise.resolve();

export function mountFrameEditor(root: HTMLElement, toast:(text:string)=>void):void {
  let edits = pending ?? normalizeFrameEdits(read(path));
  let key:FrameKey = 'upper';
  let confirm: 'one'|'all'|undefined;
  let gender = 'girl', wear = 'clothed';
  const overrides = ():FrameEdit => edits.find(e => e.name === key) ?? {name:key};
  const current = () => ({...frameDefaults(key), ...overrides()});
  const find = <T extends HTMLElement>(selector:string) => root.querySelector<T>(selector)!;
  const preview = () => {
    const frame = FRAME_KEYS[key];
    const sample = {name:'예시',age:'28',gender, hair_color:'brown hair',hair_style:'short hair',eye_color:'blue eyes',
      face:'freckles', upper_body:'abs', lower_body:'long legs', hands:'gloves', shoes:'boots',
      attire:'white shirt',bottoms:'jeans',breast_size:gender==='girl'?'medium breasts':''};
    const renderTags = (view:Frame|null) => framedCaption(sample,
      {name:sample.name,frame,wear_state:wear,action:'legs apart'}, view,true,
      {frame_edits:edits,character_age:false,genitals_when_visible:read('card.genitals_when_visible')}) || '추가할 태그가 없어요.';
    const original = frameOf(frame), illustration = illustrationView(original);
    const example = find('[data-preview]');
    if (illustration?.illustrationLower) {
      example.innerText = `삽화 · ${renderTags(illustration)}\n만화 · ${renderTags(original)}`;
    } else example.textContent = renderTags(original);
  };
  const tools = () => {
    const bar = find('[data-reset-tools]');
    bar.innerHTML = confirm ? `<b>${confirm==='all'?'전체 구도':names[key]} 초기화할까요?</b><button class="btn sm" data-reset="cancel">취소</button><button class="btn sm pri" data-reset="ok">초기화</button>` :
      `<select aria-label="구도" data-frame-select>${keys.map(k=>`<option value="${k}" ${k===key?'selected':''}>${names[k]} · ${FRAME_KEYS[k]}${edits.some(e=>e.name===k)?' *':''}</option>`).join('')}</select>
       <button class="btn sm" data-reset="one" ${edits.some(e=>e.name===key)?'':'disabled'}>초기화</button>
       <button class="btn sm" data-reset="all" ${edits.length?'':'disabled'}>전체 초기화</button>`;
  };
  const save = (next:FrameEdit[]) => {
    edits = pending = next;
    queue = queue.then(async () => {
      if (pending !== next) return;
      const ok = await write(path,next);
      if (pending !== next) return;
      pending = undefined;
      if (!ok) {
        toast('저장하지 못했어요. 이전 값으로 돌아가요.');
        edits = normalizeFrameEdits(read(path));
        if (root.isConnected) render();
      }
    });
  };
  const update = (patch:Partial<FrameEdit>) => {
    const edit = normalizeFrameEdits([{...overrides(),...patch}]);
    save([...edits.filter(e=>e.name!==key),...edit]);
    preview();
  };
  const group = (values: Required<FrameEdit>,title:string, fields:FrameFlag[]) => `<p class="hint">${title}</p><div class="card fe-grid">${fields.map(f=>
    `<button role="switch" aria-checked="${values[f]}" data-flag="${f}">${labels[f]}<span aria-hidden="true" class="sw" aria-checked="${values[f]}"></span></button>`).join('')}</div>`;
  function render() {
    const values = current();
    const defaults = splitSizeDefault(key)
      ? '입력칸의 기본값은 만화 기준이에요. 삽화는 하반신 구도에 out of frame을 더해요. ' + (key==='feet' ? '발도 강조해요. ' : '') : '';
    root.innerHTML = `<div class="fe-head fe-tools" data-reset-tools></div>
      <label class="hint" for="frameTagsInput">${FRAME_KEYS[key]} · ${defaults}비워 두면 구도 태그를 추가하지 않아요.</label>
      <textarea id="frameTagsInput" class="field" rows="2" spellcheck="false" maxlength="${FRAME_TAG_LIMIT}" placeholder="예) close-up, 1.5::face focus::">${esc(values.tags)}</textarea>
      ${group(values,'외형과 행동',['hairColor','hairStyle','face','eyes','breast','hands','upperBody','lowerBody','top','bottom','shoes','lowerActs'])}
      ${splitSizeDefault(key) ? '<p class="hint">가슴 크기는 기본으로 삽화에만 넣어요. 직접 바꾸면 삽화와 만화에 함께 적용해요.</p>' : ''}
      ${group(values,'옷 상태에 따라 자동으로 붙일 태그',['bottomHalf','bottomOff','male','female'])}
      <p class="hint">하체 행동을 끄면 AI가 적은 하체 행동 태그도 걸러요.</p>
      <div class="fe-head"><b>예시 인물</b>
      <select aria-label="예시 성별" data-gender><option value="girl">여성</option><option value="boy">남성</option></select>
      <select aria-label="예시 옷 상태" data-wear><option value="clothed">입음</option><option value="bottom_half">하의 반풀림</option><option value="bottomless">하의 벗음</option></select></div>
      <div class="card fe-preview" data-preview></div>
      <p class="hint">삽화와 만화에 함께 적용해요. 예시는 조건 태그를 적용하기 전이에요.</p>`;
    find<HTMLSelectElement>('[data-gender]').value=gender;
    find<HTMLSelectElement>('[data-wear]').value=wear;
    tools();
    preview();
  }
  root.onchange = event => {
    const el = event.target;
    if (el instanceof HTMLTextAreaElement) return save(edits);
    if (!(el instanceof HTMLSelectElement)) return;
    if (el.hasAttribute('data-frame-select')) {
      key = el.value as FrameKey;
      render();
      root.parentElement!.scrollTop = 0;
      return;
    }
    if (el.hasAttribute('data-gender')) gender = el.value;
    if (el.hasAttribute('data-wear')) wear = el.value;
    preview();
  };
  root.oninput = event => {
    const el = event.target;
    if (!(el instanceof HTMLTextAreaElement)) return;
    // Preview while typing, persist on blur (including a click on the close button).
    edits = normalizeFrameEdits([...edits.filter(e=>e.name!==key),{...overrides(),tags:el.value}]);
    confirm = undefined;
    tools();
    preview();
  };
  root.onclick = event => {
    const button = (event.target as HTMLElement).closest('button');
    if (!button) return;
    const flag = button.dataset.flag as FrameFlag | undefined;
    if (flag) {
      const on = !current()[flag];
      update({[flag]:on});
      button.setAttribute('aria-checked',String(on));
      button.querySelector('span')!.setAttribute('aria-checked',String(on));
    }
    const reset = button.dataset.reset;
    if (reset==='ok' && confirm) {
      save(confirm==='all' ? [] : edits.filter(e=>e.name!==key));
      confirm = undefined;
      render();
      return;
    }
    confirm = reset==='one'||reset==='all' ? reset : undefined;
    tools();
  };
  render();
}
