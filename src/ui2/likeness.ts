import { nightmareHint } from './nightmare';
import type { CardSettings, StylePreset } from '../core/types';
import { isReferenceNone } from '../domain/nai/reference';
import { pickPresetForFamily } from '../domain/nai/routing';
import { getPresetVibePreviewUrl } from '../services/context';
import { family } from './binds';
import { read } from './store';

/**
 * 그림 › 닮게 그리기 › 지금 보내는 것: what a picture is sent with as things are set, by the rules generation.ts follows
 * (services/generation.ts: the character pictures, the one picture for every picture, the style's own picture; NovelAI
 * takes no Vibe beside a Precise Reference, and NAI5 has no Vibe at all). Each line is [state, what, why]:
 * `go` is sent, `off` is not asked for, `drop` is asked for and left out.
 */
export type SentLine = ['go' | 'off' | 'drop', string, string];

const on = (value: unknown): boolean => !['', 'none', 'off', 'false', '0'].includes(String(value ?? '').trim().toLowerCase());

export function likenessSent(): SentLine[] {
  if (read('nai.backend') === 'nightmare') {
    if (read('nai.nightmare_references') === false) return [['off','Nightmare','옴니 참고 그림 꺼짐 · 앱에 설정한 그림은 그대로예요']];
    return [['go','Nightmare',nightmareHint()],
      ['off','참고 순서','입은 코스튬이나 대표 그림 → 모든 그림에 → Vibe 순으로 하나를 써요. 옷만 따로 참고하거나 충실도를 조절할 수 없어요.']];
  }
  const v5 = family() === '5';
  const charMode = String(read('card.char_ref_mode') || 'off');
  const refOn = on(read('nai.image_reference')), vibeOn = on(read('nai.vibe_transfer'));
  const refPic = !!read('nai.reference_preview_url'), vibePic = !!read('nai.vibe_preview_url');
  const card = { presets: read('card.presets'), active_preset_id: read('card.active_preset_id'), secondary_preset_id: read('card.secondary_preset_id') } as Pick<CardSettings, 'presets' | 'active_preset_id' | 'secondary_preset_id'>;
  const preset = pickPresetForFamily(card, v5 ? 'v5' : 'v4') as StylePreset | null;
  const presetPic = !!preset && !!(preset.vibe_preview_url || getPresetVibePreviewUrl(String(preset.id || '')));
  const presetName = preset ? `「${String(preset.name || '스타일')}」` : '';

  // 닮게 할 것 all off is 안 씀 (nothing sent): such a picture neither goes nor pushes a Vibe out.
  const charNone = isReferenceNone(read('card.char_ref_image_type')), refNone = isReferenceNone(read('nai.image_reference_type'));
  const charRef = charMode === 'image' && !charNone, globalRef = refOn && refPic && !refNone, styleRef = v5 && presetPic;
  // A Vibe is left out once any Precise Reference goes (the character ones only when a character in the shot has a picture).
  const precise = charRef || globalRef || styleRef;
  const lines: SentLine[] = [];

  if (charMode === 'image' && charNone) lines.push(['off', '캐릭터 그림 · 정밀 참고', '닮게 할 것을 다 꺼서 안 보내요']);
  else if (charMode === 'image') lines.push(['go', '캐릭터 그림 · 정밀 참고', '그림에 나온 캐릭터마다 1장 (입은 코스튬 그림, 없으면 대표 그림)']);
  else if (charMode === 'vibe') lines.push(v5 ? ['drop', '캐릭터 그림 · Vibe', 'NAI5에는 Vibe가 없어서 빠져요'] : precise ? ['drop', '캐릭터 그림 · Vibe', '정밀 참고와 같이 못 보내서 빠져요'] : ['go', '캐릭터 그림 · Vibe', '그림에 나온 캐릭터마다 1장']);
  // A character may say otherwise for themselves (캐릭터 › 참고 › 이 캐릭터 닮게), with this off too.
  else lines.push(['off', '캐릭터 그림', '안 씀 · 캐릭터 › 참고에서 따로 켠 캐릭터만 보내요']);

  if (refOn && refNone) lines.push(['off', '모든 그림에 · 정밀 참고', '닮게 할 것을 다 꺼서 안 보내요']);
  else if (refOn) lines.push(refPic ? ['go', '모든 그림에 · 정밀 참고', '1장, 매번'] : ['drop', '모든 그림에 · 정밀 참고', '그림을 아직 안 넣었어요']);
  else if (vibeOn) {
    const which = !v5 && presetPic ? `스타일 ${presetName}의 Vibe 그림으로 바뀌어요` : '1장, 매번';
    lines.push(v5 ? ['drop', '모든 그림에 · Vibe', 'NAI5에는 Vibe가 없어서 빠져요'] : precise ? ['drop', '모든 그림에 · Vibe', '정밀 참고와 같이 못 보내서 빠져요'] : vibePic || presetPic ? ['go', '모든 그림에 · Vibe', which] : ['drop', '모든 그림에 · Vibe', '그림을 아직 안 넣었어요']);
  } else lines.push(['off', '모든 그림에', '안 씀']);

  if (presetPic) {
    if (v5) lines.push(['go', `스타일 ${presetName} · 그림체 그림`, '정밀 참고(그림체)로 1장']);
    else if (!vibeOn) lines.push(precise ? ['drop', `스타일 ${presetName} · Vibe 그림`, '정밀 참고와 같이 못 보내서 빠져요'] : ['go', `스타일 ${presetName} · Vibe 그림`, '이 스타일로 그릴 때 1장']);
  }
  // V5 품질 빠르게 (Medium, a distilled model) takes no Precise Reference: everything sent as one is left out there.
  const fast = v5 && String(read('nai.effort_v5') || 'high') === 'medium' && !String(read('nai.model') || '').includes('curated');
  return fast ? lines.map(([state, what, why]): SentLine => (state === 'go' && /정밀 참고|그림체 그림/.test(`${what} ${why}`) ? ['drop', what, 'V5 품질이 「빠르게」라 빠져요 (빠르게는 정밀 참고를 못 받아요)'] : [state, what, why])) : lines;
}
