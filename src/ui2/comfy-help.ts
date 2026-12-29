import { COMFY_HELP } from '../domain/comfy/help';

/**
 * ComfyUI › 워크플로 › 도움말: the guide (domain/comfy/help.ts) drawn with the update notes' cards. 「도움말 복사」 hands
 * over the same text as Markdown, so the sheet and the copy never say different things.
 */
export { COMFY_HELP };

const esc = (text: string): string => text.replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] || char));
const inline = (text: string): string => esc(text).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');

/** The help as the sheet shows it: what comes before the first heading on top, then a card a heading. */
export function comfyHelpBody(guide = COMFY_HELP): string {
  let lead = '', title = '', body = '', list = '', numbered = false, code: string[] | null = null;
  const cards: string[] = [];
  const endList = (): void => { if (list) body += numbered ? `<ol>${list}</ol>` : `<ul>${list}</ul>`; list = ''; };
  const endCard = (): void => {
    endList();
    if (title) cards.push(`<div class="card"><b>${esc(title)}</b>${body}</div>`); else lead += body;
    title = ''; body = '';
  };
  for (const line of guide.split('\n')) {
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
