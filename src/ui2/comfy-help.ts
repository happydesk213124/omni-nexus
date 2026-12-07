/**
 * ComfyUI › 워크플로 › 도움말: what a workflow may hold and what each `[[name]]` is given.
 *
 * It is written as one Markdown text, because that is what 「도움말 복사」 hands over: a reader who cannot place the
 * markers pastes it to a model beside the workflow. The sheet draws the same text with the update notes' cards, so
 * the two never say different things.
 */
export const COMFY_HELP = [
  '# OmniNexus · ComfyUI 워크플로 도움말',
  '',
  'OmniNexus는 워크플로 JSON을 ComfyUI에 그대로 보내요. 보내기 직전에 JSON 안의 `[[이름]]` 자리만 그 그림의 값으로 바꿔요.',
  '직접 고치기 어려우면 아래 「도움말 복사」로 이 글을 복사해서, 워크플로 JSON과 같이 AI에게 붙여 넣고 "이 설명대로 자리표시를 넣어 줘"라고 하면 돼요.',
  '',
  '## 넣는 순서',
  '1. ComfyUI 설정에서 개발자 옵션의 **API 내보내기**를 켜요.',
  '2. Workflow → **Export (API)** 로 JSON을 받아요. 화면 저장용 JSON(`nodes`와 `links`가 있는 것)은 쓸 수 없어요.',
  '3. 「파일에서 불러오기」로 넣거나 「워크플로 내용」에 붙여 넣어요.',
  '4. 「Omni용으로 바꾸기」를 누르면 프롬프트 · 크기 · 시드 자리에 자리표시를 넣고 저장을 WebP로 바꿔요. 찾지 못한 자리만 아래를 보고 직접 넣어요.',
  '5. 「연결 확인」으로 주소와 워크플로를 확인해요.',
  '',
  '## 꼭 지킬 것',
  '- 긍정 프롬프트 칸에 `[[pos]]`가 있어야 해요. MOSS-Image는 `[[moss_prompt]]`가 대신해요.',
  '- 자리표시는 `"seed": "[[seed]]"`처럼 따옴표 안에 적어요. 칸에 자리표시 하나만 있으면 숫자는 숫자로 들어가요.',
  '- 글 사이에 적어도 돼요: `"text": "masterpiece, [[pos]]"`',
  '- 아래에 없는 이름은 바뀌지 않고 그대로 남아요.',
  '',
  '## 프롬프트',
  '- `[[pos]]` 긍정 프롬프트',
  '- `[[neg]]` 부정 프롬프트. 캐릭터별 부정도 여기에 합쳐져요.',
  '- `[[char1]]` ~ `[[char6]]` 캐릭터별 태그. 캐릭터가 없는 칸은 비어요.',
  '- `[[moss_prompt]]` MOSS-Image용 프롬프트 한 덩어리. 캐릭터 위치를 쓰면 캐릭터별 상자가, AI choice면 위치 없는 설명이 들어가요.',
  '- `{{risu_prompt}}` · `{{risu_neg}}` 는 `[[pos]]` · `[[neg]]`와 같아요.',
  '- 강조는 ComfyUI 식으로 바꿔서 보내요: `2::hard::` → `(hard:2)`, `{{happy}}` → `((happy))`',
  '',
  '## 크기 · 시드 · 저장',
  '- `[[width]]` · `[[height]]` 그림 크기. 자동 비율 조절을 켜면 샷에 맞는 크기, 끄면 설정해 둔 크기예요.',
  '- `[[steps]]` · `[[cfg]]` 설정해 둔 Steps · CFG',
  '- `[[seed]]` 그림마다 새 시드. 자리표시가 없어도 `seed` · `noise_seed` 칸의 숫자는 그림마다 새 시드로 바뀌어요.',
  '- `[[webp_quality]]` (1~100) · `[[webp_lossless]]` (true / false) WebP 저장 노드에 넣으면 설정해 둔 WebP 품질 · 무손실이 들어가요.',
  '',
  '## 참고 그림',
  '- `[[ref]]` LoadImage 노드의 image 칸에 넣어요. 넣어 둔 참고 그림을 ComfyUI에 올리고 그 파일 이름이 들어가요. 참고 그림이 없으면 비어요.',
  '- `[[vibe]]` · `[[vibe_weight]]` Vibe 그림의 파일 이름과 세기. 그림이 없으면 빈 그림과 세기 0이 들어가요.',
  '',
  '## 캐릭터 위치 (char1 ~ char6)',
  '- `[[char1_x]]` · `[[char1_y]]` · `[[char1_w]]` · `[[char1_h]]` 캐릭터 자리, 픽셀',
  '- `[[char1_px]]` · `[[char1_py]]` · `[[char1_pw]]` · `[[char1_ph]]` 같은 자리, 0~1',
  '- `[[char1_cx]]` · `[[char1_cy]]` 캐릭터 가운데, 0~1',
  '- `[[char1_mask]]` 그 자리만 칠한 마스크 그림의 파일 이름 (LoadImage용)',
  '- `[[char1_ref]]` · `[[char1_ref_weight]]` 캐릭터 참고 그림의 파일 이름과 세기',
  '- `[[char1_on]]` 캐릭터가 있으면 1, 없으면 0',
  '- `[[char_count]]` 그림에 나온 캐릭터 수',
  '- 캐릭터가 없는 칸에는 빈 그림과 세기 0이 들어가요. 그래서 세 명용 워크플로도 한 명일 때 그대로 돌아요.',
  '',
  '## 값이 없을 때 통째로 지우기',
  '한 칸의 글 안에서 `[[#이름]]` … `[[/이름]]` 으로 감싸면, 그 값이 비었을 때 감싼 곳이 통째로 지워져요. 값이 있으면 감싼 표시만 사라져요.',
  '```',
  '[[#char2]]',
  '## Character 2',
  '[[char2]]',
  '[[/char2]]',
  '```',
].join('\n');

const esc = (text: string): string => text.replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
const inline = (text: string): string => esc(text).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');

/** The help as the sheet shows it: what comes before the first heading on top, then a card a heading. */
export function comfyHelpBody(): string {
  let lead = '', title = '', body = '', list = '', numbered = false, code: string[] | null = null;
  const cards: string[] = [];
  const endList = (): void => { if (list) body += numbered ? `<ol>${list}</ol>` : `<ul>${list}</ul>`; list = ''; };
  const endCard = (): void => {
    endList();
    if (title) cards.push(`<div class="card"><b>${esc(title)}</b>${body}</div>`); else lead += body;
    title = ''; body = '';
  };
  for (const line of COMFY_HELP.split('\n')) {
    // An example is shown as it is written: a `## ` inside one is not a heading.
    if (line.startsWith('```')) { if (code) { body += `<pre>${esc(code.join('\n'))}</pre>`; code = null; } else { endList(); code = []; } continue; }
    if (code) { code.push(line); continue; }
    if (line.startsWith('# ')) continue;
    if (line.startsWith('## ')) { endCard(); title = line.slice(3); continue; }
    const item = /^(- |\d+\. )(.*)$/.exec(line);
    if (item) { const ordered = item[1] !== '- '; if (list && ordered !== numbered) endList(); numbered = ordered; list += `<li>${inline(item[2]!)}</li>`; continue; }
    endList();
    if (line.trim()) body += `<p class="${title ? 'sub' : 'hint'}">${inline(line)}</p>`;
  }
  endCard();
  return `<div class="news help">${lead}${cards.join('')}</div>`;
}
