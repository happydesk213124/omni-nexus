import { cleanText } from '../../core/util/text';

/** What a reply shows of one speaker: their own lines, and the narration just before each (where they are described). */
export interface SpeakerSeen { said: string[]; story: string[] }

/**
 * 외형 없음 · 눌러서 만들기 (옴니 뷰어): what the character LLM is asked for a TTS speaker no illustration character
 * draws. Their name is kept exactly as the TTS character has it, since that is how their faces find them again;
 * the looks come from the lorebook, the voice card (gender, and the age and personality 첫 대사 이모지 left in its
 * tags) and what the story shows of them.
 */
/** The lines of a reply that name someone, newest last: where the story shows them. */
export function linesNaming(text: unknown, name: unknown, limit = 6): string[] {
  const who = cleanText(name, 200).toLowerCase();
  if (!who) return [];
  return String(text ?? '').split(/\r?\n/).map(line => cleanText(line, 600)).filter(line => line && line.toLowerCase().includes(who)).slice(-limit);
}

/**
 * 외형 없는 인물은 보조 모델로 채우기 (스트리밍 태그): what the character LLM is asked for someone a streaming block
 * draws who is registered nowhere and whose looks the block did not write. The request the Omni viewer makes for a
 * speaker with no looks, from the other end: their name as the block wrote it (that is how the picture finds them),
 * what the picture says of them, and the lines of the reply that name them. The lorebook is added by the caller.
 */
export function shotLooksInstruction(input: { name: string; gender?: unknown; shown?: unknown; story?: readonly string[] }): string {
  const name = cleanText(input.name, 200).replace(/"/g, '');
  const gender = cleanText(input.gender, 20), shown = cleanText(input.shown, 600);
  const story = (input.story || []).map(line => cleanText(line, 600)).filter(Boolean).slice(0, 6);
  return [
    `Create exactly one character, "${name}". Keep "${name}" as their name, exactly as written.`,
    gender ? `Gender: ${gender}.` : '',
    shown ? `A picture is about to show them: ${shown}.` : '',
    story.length ? `The story around them:\n${story.map(line => `- ${line}`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n');
}

export function speakerLooksInstruction(input: { name: string; gender?: string; tags?: readonly string[] } & Partial<SpeakerSeen>): string {
  const name = cleanText(input.name, 200).replace(/"/g, '');
  const gender = input.gender === 'female' || input.gender === 'male' ? input.gender : '';
  const tags = [...new Set((input.tags || []).map(tag => cleanText(tag, 60)).filter(Boolean))].slice(0, 20);
  const said = (input.said || []).map(line => cleanText(line, 300)).filter(Boolean).slice(0, 6);
  const story = (input.story || []).map(line => cleanText(line, 600)).filter(Boolean).slice(0, 6);
  const card = [gender && `gender ${gender}`, tags.length && `tags ${tags.join(', ')}`].filter(Boolean).join('; ');
  return [
    `Create exactly one character, "${name}". Keep "${name}" as their name, exactly as written.`,
    card ? `Their voice card: ${card}.` : '',
    said.length ? `What they say in the story:\n${said.map(line => `- ${line}`).join('\n')}` : '',
    story.length ? `The story around their lines:\n${story.map(line => `- ${line}`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n');
}
