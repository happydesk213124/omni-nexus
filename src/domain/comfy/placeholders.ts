/** One node of an API-format workflow: `{ class_type, inputs }` keyed by node id. */
export interface ComfyNode {
  class_type?: string;
  inputs?: Record<string, unknown>;
  [key: string]: unknown;
}

export type ComfyWorkflow = Record<string, ComfyNode>;

/** Placeholder name → replacement. Numbers stay numbers when the value is a whole `[[name]]`. */
export type ComfyPlaceholderValues = Record<string, string | number | boolean>;

/** `[[#name]]…[[/name]]` — drops the whole block when `values[name]` is empty, else keeps the body. */
export function applyComfyConditionalBlocks(text: unknown, values: ComfyPlaceholderValues): string {
  let out = String(text || '');
  // One string can hold several blocks, so repeat until a pass stops changing it.
  for (let i = 0; i < 8; i += 1) {
    const next = out.replace(/\[\[#(\w+)\]\]([\s\S]*?)\[\[\/\1\]\]/g, (_, name: string, body: string) => {
      const v = values[name];
      const keep = v != null && String(v).trim() !== '';
      return keep ? body : '';
    });
    if (next === out) break;
    out = next;
  }
  // Tidy the blank lines left behind by removed character blocks.
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
}

const RISU_MUSTACHE: Record<string, 'pos' | 'neg'> = {
  risu_prompt: 'pos',
  risu_neg: 'neg',
};

function applyRisuMustache(text: string, values: ComfyPlaceholderValues): string {
  return text.replace(/\{\{\s*(risu_prompt|risu_neg)\s*\}\}/gi, (_, name: string) => {
    const key = RISU_MUSTACHE[String(name).toLowerCase()];
    return key != null ? String(values[key] ?? '') : _;
  });
}

/** Substitutes `[[name]]` and `{{risu_prompt}}` / `{{risu_neg}}` in workflow strings. */
export function substituteComfyPlaceholders(wf: ComfyWorkflow, values: ComfyPlaceholderValues): void {
  for (const node of Object.values(wf)) {
    const inputs = node?.inputs;
    if (!inputs || typeof inputs !== 'object') continue;
    for (const key of Object.keys(inputs)) {
      const val = inputs[key];
      if (typeof val !== 'string' || (!val.includes('[[') && !val.includes('{{'))) continue;
      let text = applyComfyConditionalBlocks(val, values);
      const exact = text.match(/^\[\[\s*(\w+)\s*\]\]$/);
      if (exact && exact[1] in values) {
        inputs[key] = values[exact[1]];
        continue;
      }
      text = text.replace(/\[\[\s*(\w+)\s*\]\]/g, (m, name: string) => (name in values ? String(values[name]) : m));
      inputs[key] = applyRisuMustache(text, values);
    }
  }
}

/** Quote a bare marker such as "seed": [[seed]] before parsing JSON. */
export function normalizeComfyWorkflowJsonText(raw: unknown): string {
  let text = String(raw || '');
  // bare [[name]] in a value position → "[[name]]"
  text = text.replace(/(:\s*)\[\[\s*(\w+)\s*\]\](\s*[,}\]])/g, '$1"[[$2]]"$3');
  return text;
}
