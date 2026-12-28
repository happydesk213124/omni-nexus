// docs/ui-2.0-shell.html is the 2.0 settings window: its picture, its plan, and its program.
// This writes src/ui2/shell.generated.ts from it, so the plugin runs the very scripts the shell runs
// (src/ui2/app.ts supplies the real settings through the shell's HOOKS). Edit the shell, never the generated file.
import { readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync('docs/ui-2.0-shell.html', 'utf8').replaceAll('\r\n', '\n');
const between = (open, close, from = 0) => {
  const a = html.indexOf(open, from), b = html.indexOf(close, a + open.length);
  if (a < 0 || b < 0) throw new Error(`[shell ui] missing ${open}`);
  return html.slice(a + open.length, b);
};

// Use the same isolated practice UI for the standalone shell and Risu's shadow tree.
const guideFile = path => readFileSync('docs/' + path, 'utf8').replaceAll('\r\n', '\n');
const guides = [...html.matchAll(/<script src="(ui-guide\/[a-z-]+\.js)"><\/script>/g)].map(m => guideFile(m[1]));
let css = between('<style>', '</style>') + '\n' + guideFile('ui-guide/guide.css');
const swap = (from, to) => { if (!css.includes(from)) throw new Error(`[shell ui] the sheet lost: ${from.slice(0, 60)}`); css = css.replaceAll(from, to); };
// The shell's sheet styles a whole page; in the plugin it styles one shadow tree.
swap(':root[data-mode="light"] {', ':host([data-mode="light"]) {');
swap(':root {', ':host {');
swap('html, body { height: 100%; }\n', '');
swap('body { margin: 0; background: var(--bg); color: var(--text); font: var(--f-m)/1.45 system-ui, "Noto Sans KR", "Apple SD Gothic Neo", sans-serif; }',
  ':host { position: fixed; inset: 0; z-index: 30; display: block; background: var(--bg); color: var(--text); font: var(--f-m)/1.45 system-ui, "Noto Sans KR", "Apple SD Gothic Neo", sans-serif; }');
swap('.app { display: grid; grid-template-columns: 1fr; height: 100dvh; }', '.app { display: grid; grid-template-columns: 1fr; height: 100%; }');

const markup = between('<body>', '<script>').trim();
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]);
if (scripts.length !== 3) throw new Error(`[shell ui] expected the two data scripts and the engine, found ${scripts.length}`);
for (const need of ['const HOOKS =', 'SHELL_API', 'const BIND =']) if (!scripts.join('\n').includes(need)) throw new Error(`[shell ui] the shell lost ${need}`);

const out = `// @ts-nocheck
/* Generated from docs/ui-2.0-shell.html by tools/extract-shell-ui.mjs. The shell is the source: edit it, not this file. */
export const shellCss = ${JSON.stringify(css)};
export const shellMarkup = ${JSON.stringify(markup)};
/**
 * The shell's own scripts, run against the tree they are given. \`document\` is that tree (a shadow root made to
 * look like a document), SHELL_HOOKS is how real settings come in, SHELL_API is filled with the shell's functions.
 */
export function runShell(document, SHELL_HOOKS, SHELL_API) {
${[...guides, ...scripts].join('\n;\n')}
}
`;
writeFileSync('src/ui2/shell.generated.ts', out);
console.log('ok shell ui', css.length, markup.length, scripts.map(script => script.length).join('+'));
