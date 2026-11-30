import { ttsSettingsHtml, ttsHelp } from '../tts-ui/mount';
import { ttsHelpTip } from '../tts-ui/help';
import { soundHelpTip } from '../sound-ui/help';
import preview from './preview-panes.json';
import { presetModelBadge } from './preset-tiles';

type PreviewPack = { panes: Record<string, string>; overlays: string; chrome: string; help?: {tips:Record<string,{title:string;body:string}>;aliases:Record<string,string>} };

export function previewChrome(): string {
  return pack.chrome || '';
}

const pack = preview as PreviewPack;

/** Each tab's preview markup as shipped, before vendor values are copied in: what 설정 검색 indexes. */
export function previewPanes(): Readonly<Record<string, string>> {
  return pack.panes;
}

function copyNode(dst: Element, src: Element): void {
  // Provider-dependent values can be hidden inputs where the preview has a select.
  // Keep their native type/value so role switches cannot save an empty fallback.
  if (src instanceof HTMLInputElement && src.type === 'hidden' && !(dst instanceof HTMLInputElement)) {
    dst.replaceWith(src.cloneNode(true));
    return;
  }
  // Event delegation uses data attributes as well as ids; layout remains preview-owned.
  for (const attr of src.getAttributeNames()) {
    if (attr.startsWith('data-')) dst.setAttribute(attr, src.getAttribute(attr) || '');
  }
  if (dst.matches('input,select,textarea,button')) dst.toggleAttribute('disabled', src.hasAttribute('disabled'));

  if (dst instanceof HTMLInputElement && src instanceof HTMLInputElement) {
    dst.type = src.type;
    // This tree is serialized before mounting: properties alone are lost.
    if (dst.type === 'checkbox' || dst.type === 'radio') dst.toggleAttribute('checked', src.checked);
    else if (dst.type !== 'file') dst.setAttribute('value', src.value);
    return;
  }
  if (dst instanceof HTMLSelectElement && src instanceof HTMLSelectElement) {
    if (src.options.length) dst.innerHTML = src.innerHTML;
    for (const option of dst.options) option.toggleAttribute('selected', option.value === src.value);
    return;
  }
  if (dst instanceof HTMLTextAreaElement && src instanceof HTMLTextAreaElement) {
    dst.textContent = src.value;
    return;
  }
  if (dst instanceof HTMLButtonElement && src instanceof HTMLButtonElement) {
    // Labels and icons belong to the preview, not the vendor renderer.
    return;
  }
  dst.innerHTML = src.innerHTML;
}

export function tabHtml(tab: string, vendorHtml: string, settings?: {card?: Record<string, unknown>; nai?: Record<string, unknown>}): string {
  if (tab === 'curation') return ttsSettingsHtml();
  const pane = pack.panes[tab];
  if (!pane || typeof vendorHtml !== 'string') return vendorHtml;
  const vendor = document.createElement('div');
  vendor.innerHTML = vendorHtml;
  if (tab === 'changelog') {
    // Release notes are maintained by the build, not the static preview.
    vendor.querySelectorAll<HTMLElement>('.card').forEach(entry => {
      entry.classList.replace('card', 'block');
    });
    return `<section class="pane active" id="changelog"><div class="stack">${vendor.innerHTML}</div></section>`;
  }
  const out = document.createElement('div');
  out.innerHTML = pane;
  for (const key of ['character_height', 'character_age']) {
    const input = out.querySelector<HTMLInputElement>('#nx-' + key.replaceAll('_', '-'));
    if (input) input.toggleAttribute('checked', settings?.card?.[key] !== false);
  }
  if (tab === 'comic_gen') {
    const anchor = out.querySelector('#nx-comic-llm-batch')?.closest('label, .row');
    anchor?.insertAdjacentHTML('afterend', '<label class="row"><span class="row-text"><b>자연어 보충 설명</b></span><span class="sw"><input id="nx-comic-natural-supplement" type="checkbox"></span></label>');
    out.querySelector('#nx-comic-natural-supplement')?.closest('label')?.insertAdjacentHTML('afterend', '<div class="row"><span class="row-text"><b>close-up 캐릭터 태그 약화</b><small>선행 외형만 입력한 가중치(0~1)로 감쌉니다. 코스튬·옷 상태·후행의 강조는 유지합니다.</small></span><textarea id="nx-comic-character-weight" rows="1" inputmode="decimal" aria-label="close-up 외형 가중치" style="width:48px;min-height:0;height:28px;resize:none;padding:3px 6px">0.5</textarea><label class="sw"><input id="nx-comic-character-half" type="checkbox" aria-label="close-up 캐릭터 태그 약화"></label></div>');
  }
  if (tab === 'models') {
    const bar = out.querySelector('#nx-llm-role-tabs');
    const stack = bar?.parentElement;
    if (bar && stack) {
      const template = [...stack.children].filter(el => el !== bar).map(el => el.outerHTML).join('');
      [...stack.children].filter(el => el !== bar).forEach(el => el.remove());
      for (const [role, prefix] of [['main','nx-llm'],['autotag','nx-llm-autotag'],['asset_char','nx-llm-asset'],['comic','nx-llm-comic']]) {
        const body = document.createElement('div');
        body.dataset.uxLlmRole = role;
        body.innerHTML = template.replaceAll('nx-llm-', prefix + '-').replaceAll('nx-test-llm', 'nx-test-' + prefix.slice(3)).replaceAll('nx-test-result-llm', 'nx-test-result-' + prefix.slice(3));
        body.hidden = role !== (vendor.querySelector('[data-llm-role].active')?.getAttribute('data-llm-role') || 'main');
        body.dataset.llmPrefix = prefix;
        stack.appendChild(body);
      }

    }
  }
  const overlays = document.createElement('div');
  overlays.innerHTML = pack.overlays || '';
  const prefixes = tab === 'characters' ? ['nx-char-', 'nx-risu-']
    : tab === 'explorer' ? ['nx-ex-']
    : tab === 'style_presets' || tab === 'card' ? ['nx-preset-'] : [];
  for (const node of [...overlays.children]) {
    if (prefixes.some(prefix => node.id.startsWith(prefix))) out.appendChild(node);
  }
  const used = new Set<string>();
  // Retired duplicate Client Comments inputs; session author notes are the
  // supported per-chat guidance field.
  for (const id of ['nx-client-direction', 'nx-client-focus']) {
    vendor.querySelector('#' + id)?.closest('label')?.remove();
    out.querySelector('#' + id)?.closest('label')?.remove();
  }
  out.querySelectorAll('[id]').forEach((dst) => {
    const id = dst.id;
    if (!id) return;
    const src = vendor.querySelector(`#${CSS.escape(id)}`);
    if (!src) return;
    used.add(id);
    copyNode(dst, src);
    const help = src.closest('[data-nx-help-id]');
    if (help) dst.setAttribute('data-nx-help-id', help.getAttribute('data-nx-help-id') || id);
  });
  const pick = (id: string, value: unknown): void => {
    const select = out.querySelector<HTMLSelectElement>('#' + id);
    if (!select) return;
    const current = [...select.options].some(option => option.value === value) ? String(value) : select.options[0]?.value;
    for (const option of select.options) option.toggleAttribute('selected', option.value === current);
  };
  const v5Model = (nai: Record<string, unknown>): unknown => {
    const active = String(nai.model || '');
    return nai.model_v5 || (active.includes('nai-diffusion-5') ? active : 'nai-diffusion-5-full');
  };
  if (tab === 'models' && settings?.nai) {
    const nai = settings.nai;
    const active = String(nai.model || '');
    pick('nx-nai-model-v5', v5Model(nai));
    pick('nx-nai-model-v4', nai.model_v4 || (!active.includes('nai-diffusion-5') ? active : 'nai-diffusion-4-5-full'));
    pick('nx-nai-effort-v5', nai.effort_v5 === 'medium' ? 'medium' : 'high');
    // The vendor page draws ComfyUI's fields only while ComfyUI is the backend, so on NovelAI they are not filled
    // from it. They are still in this page, hidden, and the form's save sends whatever they hold: left empty, the
    // next save under NovelAI wrote that emptiness over the stored workflow, and the default address over the saved one.
    const workflow = out.querySelector<HTMLTextAreaElement>('#nx-comfy-workflow');
    if (workflow && !vendor.querySelector('#nx-comfy-workflow')) workflow.textContent = String(nai.comfy_workflow_json ?? '');
    const address = out.querySelector<HTMLInputElement>('#nx-comfy-url');
    if (address && !vendor.querySelector('#nx-comfy-url') && String(nai.comfy_url ?? '').trim()) address.setAttribute('value', String(nai.comfy_url));
  }
  if (tab === 'gen_options' && settings?.nai) {
    const nai = settings.nai;
    pick('nx-gen-effort-v5', nai.effort_v5 === 'medium' ? 'medium' : 'high');
    // Shown only where Effort does anything, the same rule as on 모델 설정.
    const row = out.querySelector<HTMLElement>('#nx-gen-effort-v5')?.closest<HTMLElement>('.row');
    if (row) row.hidden = nai.backend === 'comfy' || v5Model(nai) !== 'nai-diffusion-5-full';
  }
  if (tab === 'characters') {
    const slot = out.querySelector('#nx-lorefilter-slot');
    const lorefilter = vendor.querySelector('#nx-lorefilter');
    if (slot && lorefilter) {
      const clone = lorefilter.cloneNode(true) as Element;
      slot.replaceChildren(clone);
      for (const node of [clone, ...clone.querySelectorAll('[id]')]) if (node.id) used.add(node.id);
    }
    const peek = vendor.querySelector('#nx-lorefilter-peek');
    if (peek && !out.querySelector('#nx-lorefilter-peek')) {
      const clone = peek.cloneNode(true) as Element;
      out.appendChild(clone);
      for (const node of [clone, ...clone.querySelectorAll('[id]')]) if (node.id) used.add(node.id);
    }
  }
  // These controls moved out of the vendor dashboard. Its generation form has
  // no matching nodes, so the preview defaults must never become saved values.
  const card = settings?.card;
  out.querySelector<HTMLInputElement>('#nx-image-webp-quality')?.setAttribute('value', String(card?.image_webp_quality ?? 90));
  out.querySelector<HTMLInputElement>('#nx-nai-auto-upscale')?.toggleAttribute('checked', card?.nai_auto_upscale === true);
  const locationWeight = out.querySelector<HTMLInputElement>('#nx-location-tag-weight');
  if (locationWeight) locationWeight.setAttribute('value', String(card?.location_tag_weight ?? 1));
  out.querySelector<HTMLInputElement>('#nx-speech-bubble-weight')?.setAttribute('value', String(card?.speech_bubble_weight ?? 1));
  if (card) for (const [id, key, defaultOn] of [
    ['nx-appearance', 'char_appearance', true],
    ['nx-pov-mode', 'pov_mode', false],
    ['nx-frame-tags', 'frame_tags', false],
    ['nx-genitals-when-visible', 'genitals_when_visible', false],
    ['nx-userinfo-persona-only', 'user_info_persona_only', false],
    ['nx-llm-json-retry', 'llm_json_retry', false],
    ['nx-llm-tag-cal', 'llm_tag_cal', false],
    ['nx-preprocess', 'preprocessing', false],
    ['nx-stream-keywords-on', 'stream_keywords_enabled', false],
    ['nx-stream-lines-on', 'stream_lines_enabled', false],
    ['nx-stream-inline-on', 'stream_inline_tags', false],
    ['nx-stream-inline-autogen', 'stream_inline_autogen', true],
    ['nx-stream-inline-cast', 'stream_inline_cast_first', true],
    ['nx-stream-inline-asset-meta', 'stream_inline_asset_meta', true],
    ['nx-stream-roster-all', 'stream_roster_all', false],
    ['nx-stream-fill-looks', 'stream_fill_looks', true],
    ['nx-omni-helper', 'omni_helper_prompt', false],
    ['nx-speech-huge-text', 'speech_huge_text', false],
    ['nx-speech-text-weight', 'speech_text_weight', false],
    ['nx-image-webp-lossless', 'image_webp_lossless', false],
    ['nx-image-webp-metadata', 'image_webp_metadata', true],
    ['nx-image-png-original', 'image_png_original', false],
    ['nx-image-png-bake', 'image_png_bake', false],
    ['nx-floating-tag', 'floating_tag_bar', false],
    ['nx-inline-msg-fan-fold', 'inline_msg_fan_folded', false],
    ['nx-auto-gen-char-limit-on', 'auto_gen_char_limit_enabled', false],
  ] as const) {
    out.querySelector<HTMLInputElement>('#' + id)?.toggleAttribute('checked', card[key] == null ? defaultOn : Boolean(card[key]));
  }
  // Role-swap is an option bar (off/memo/authority), not a checkbox. When the
  // vendor dashboard has no matching node, fall back to the stored mode.
  if (card) {
    const preset = out.querySelector<HTMLSelectElement>('#nx-llm-guardrail-preset');
    const upscaleMode = out.querySelector<HTMLSelectElement>('#nx-upscale-button-mode');
    const tagBracket = out.querySelector<HTMLSelectElement>('#nx-stream-tag-bracket');
    if (tagBracket) for (const option of tagBracket.options) option.toggleAttribute('selected', option.value === (['math', 'percent', 'dollar', 'at'].includes(String(card.stream_tag_bracket)) ? card.stream_tag_bracket : 'square'));
    if (upscaleMode) for (const option of upscaleMode.options) option.toggleAttribute('selected', option.value === (card.upscale_button_mode === 'upscale' || card.upscale_button_mode === 'upscale_webp' ? card.upscale_button_mode : 'original'));
    if (preset) for (const option of preset.options) option.toggleAttribute('selected', option.value === (card.llm_guardrail_preset || 'none'));
    const reverseBar = out.querySelector<HTMLSelectElement>('#nx-llm-reverse-bar');
    if (reverseBar && !vendor.querySelector('#nx-llm-reverse-bar')) {
      const stored = card.llm_reverse_bar;
      const mode = stored === 'memo' || stored === 'authority'
        ? stored
        : (stored === true || stored === 'true' || stored === 'on' ? 'authority' : 'off');
      reverseBar.value = mode;
      for (const option of reverseBar.options) option.toggleAttribute('selected', option.value === mode);
    }
  }
  const keywords = out.querySelector('#nx-stream-keywords');
  const streamCount=out.querySelector<HTMLInputElement>('#nx-stream-lines-count');
  if(card && streamCount)streamCount.setAttribute('value',String(card.stream_lines_count ?? 30));
  for(const [id,key,fallback] of [['nx-stream-lines-image-min','stream_lines_image_min',0],['nx-stream-lines-image-max','stream_lines_image_max',2]] as const) {
    const input=out.querySelector<HTMLInputElement>('#'+id);
    if(card && input)input.setAttribute('value',String(card[key] ?? fallback));
  }
  for (const id of ['nx-inline-chat', 'nx-persist-chat']) {
    const input = out.querySelector<HTMLInputElement>('#' + id);
    if (input) { input.setAttribute('checked', ''); input.setAttribute('disabled', ''); }
  }
  for (const key of ['char_looks', 'autotag', 'asset_tags_inject']) {
    vendor.querySelector('#nx-prompt-' + key)?.remove();
  }
  if (card && keywords) keywords.textContent = String(card.stream_keywords || '');
  // ComfyUI's file is kept as delivered, so NovelAI's three storing switches do nothing there; the lossless switch
  // is a ComfyUI marker and does nothing for NovelAI. Each backend shows only the switches that act.
  const comfy = settings?.nai?.backend === 'comfy';
  for (const [id, forComfy] of [['nx-image-webp-lossless', true], ['nx-image-webp-metadata', false], ['nx-image-png-original', false], ['nx-image-png-bake', false]] as const) {
    const row = out.querySelector<HTMLElement>('#' + id)?.closest<HTMLElement>('.row');
    if (row) row.hidden = forComfy !== comfy;
  }
  if (tab === 'dashboard' && card) {
    const charLimit = out.querySelector<HTMLInputElement>('#nx-auto-gen-char-limit');
    if (charLimit) charLimit.setAttribute('value', String(card.auto_gen_char_limit ?? 500));
    const sound = out.querySelector<HTMLSelectElement>('#nx-image-done-sound');
    const soundType = ['ding', 'soft', 'bell', 'loud'].includes(String(card.image_done_sound_type)) ? String(card.image_done_sound_type) : 'ding';
    if (sound) for (const option of sound.options) option.toggleAttribute('selected', option.value === (card.image_done_sound === true ? soundType : 'off'));
  }
  const chipRow = vendor.querySelector('.preset-chip-row');
  const tiles = out.querySelector('#nx-preset-chips');
  if (chipRow && tiles && !tiles.childElementCount) {
    tiles.innerHTML = chipRow.innerHTML;
    used.add('nx-preset-chips');
  }
  tiles?.querySelectorAll<HTMLElement>('.preset-chip').forEach(el => {
    el.classList.add('preset-tile');
    // The 2순위 tile keeps its green mark across repaints; nothing else ever painted it.
    const secondId = typeof card?.secondary_preset_id === 'string' ? card.secondary_preset_id : '';
    el.classList.toggle('second', !!secondId && el.dataset.presetSelect === secondId);
    // Isolate the name so live edits never replace the thumbnail or progress UI.
    const text = [...el.childNodes].filter(node => node.nodeType === Node.TEXT_NODE);
    const label = document.createElement('span');
    label.dataset.presetLabel = '1';
    label.textContent = text.map(node => node.textContent || '').join('');
    text.forEach(node => node.remove());
    el.append(label);
    const presets = Array.isArray(card?.presets) ? card.presets as {id?: unknown; model_family?: unknown}[] : [];
    const preset = presets.find(p => String(p?.id) === el.dataset.presetSelect);
    if (preset) el.append(presetModelBadge(preset.model_family));
    el.title = label.textContent;
    el.setAttribute('aria-label', label.textContent);
  });
  out.querySelectorAll('[data-llm-role="curator"], [data-ux-llm-role="curator"], [data-llm-pane="curator"]').forEach(el => el.remove());
  out.querySelectorAll('#nx-img-backend-bar button,#nx-llm-role-tabs button').forEach(el => el.classList.add('btn-ghost'));
  const grid = vendor.querySelector('.explorer-grid, .explorer-win');
  const ex = out.querySelector('#nx-explorer-grid');
  if (grid && ex && !ex.childElementCount) ex.innerHTML = grid.innerHTML;
  const folders = vendor.querySelector('#nx-explorer-folders');
  const foldOut = out.querySelector('#nx-explorer-folders');
  if (folders && foldOut) foldOut.innerHTML = folders.innerHTML;
  if (tab === 'explorer') {
    for (const id of ['nx-explorer-lightbox','nx-explorer-ctx','nx-explorer-tip','nx-explorer-marquee']) {
      const source = vendor.querySelector('#' + id);
      if (source && !out.querySelector('#' + id)) out.appendChild(source.cloneNode(true));
    }
  }
  if (tab === 'explorer' && document.querySelector('body > #nx-explorer-lightbox')) {
    out.querySelector('#nx-explorer-lightbox')?.remove();
    vendor.querySelector('#nx-explorer-lightbox')?.remove();
  }
  const keep = document.createElement('div');
  keep.hidden = true;
  keep.className = 'nx-vendor-keep';
  vendor.querySelectorAll('[id]').forEach((el) => {
    if (!el.id || used.has(el.id) || out.querySelector(`#${CSS.escape(el.id)}`)) return;
    const clone = el.cloneNode(true) as Element;
    // Ancestors may contain ids already mounted in the visible preview.
    clone.querySelectorAll('[id]').forEach((child) => {
      if (out.querySelector(`#${CSS.escape(child.id)}`) || keep.querySelector(`#${CSS.escape(child.id)}`)) child.remove();
    });
    if (!keep.querySelector(`#${CSS.escape(el.id)}`)) keep.appendChild(clone);
  });
  vendor.querySelectorAll('[data-nx-debug-panel]').forEach(button => keep.appendChild(button.cloneNode(true)));
  if (keep.childElementCount) out.appendChild(keep);
  // Serialized DOM keeps attributes but loses listeners. Never carry binding flags.
  for (const node of out.querySelectorAll('*')) for (const attr of node.getAttributeNames()) {
    if (/^data-nx-.*bound$/.test(attr) || attr === 'data-nx-bound') node.removeAttribute(attr);
  }
  return out.innerHTML;
}

export function previewHelp(id: string): {title:string;body:string} | undefined {
  const tts = ttsHelpTip(id) || soundHelpTip(id);
  if (tts) return tts;
  if (id === 'curation' || id.startsWith('tts-')) return ttsHelp;
  const help=pack.help;
  return help?.tips[help.aliases[id] || id];
}
