import { focusSoundPanel, setSoundPage, setSoundPlaceTitle, soundPage } from '../sound-ui/page';

/**
 * The home's twelve places. The frozen UI still owns the tabs and paints one at a time; a place is one
 * or more of those tabs, reached through the place's chips. Rows say which place shows them (`data-in`
 * in the preview), so one tab can serve two places without a control ever leaving the tab that saves it.
 */
interface Page { label: string; tab: string; sound?: string; panel?: string }
interface Area { name: string; pages: readonly Page[] }

export const AREAS: Readonly<Record<string, Area>> = {
  draw: { name: '그림', pages: [{ label: '생성 옵션', tab: 'gen_options' }, { label: '자동 · 참고 · 저장', tab: 'dashboard' }, { label: '만화', tab: 'comic_gen' }] },
  sound: { name: '소리', pages: [{ label: '목소리', tab: 'curation', sound: 'tts', panel: 'tts-settings' }, { label: '음악 · 효과음', tab: 'curation', sound: 'sound', panel: 'sound-settings' }] },
  viewer: { name: '옴니 뷰어', pages: [{ label: '옴니 뷰어', tab: 'curation', sound: 'asset', panel: 'emo-viewer' }] },
  chars: { name: '캐릭터', pages: [{ label: '외형', tab: 'characters' }, { label: '목소리', tab: 'curation', sound: 'people', panel: 'tts-characters' }] },
  styles: { name: '스타일', pages: [{ label: '스타일', tab: 'style_presets' }] },
  prompts: { name: '프롬프트', pages: [{ label: '작가의 노트 · 프롬프트', tab: 'prompts' }, { label: '역바 · 태칼', tab: 'gen_options' }] },
  voices: { name: '목소리', pages: [{ label: '목소리', tab: 'curation', sound: 'tts', panel: 'tts-voices' }] },
  bgm: { name: '음악', pages: [{ label: '음악', tab: 'curation', sound: 'sound', panel: 'sound-bgm' }] },
  sfx: { name: '효과음', pages: [{ label: '효과음', tab: 'curation', sound: 'sound', panel: 'sound-sfx' }, { label: '낱말', tab: 'curation', sound: 'sound', panel: 'sound-glossary' }] },
  gallery: { name: '갤러리', pages: [{ label: '갤러리', tab: 'explorer' }] },
  link: { name: 'API 연결', pages: [{ label: '그림 · 글', tab: 'models' }, { label: '소리', tab: 'curation', sound: 'models', panel: 'tts-models' }] },
  manage: { name: '관리', pages: [{ label: '화면', tab: 'dashboard' }, { label: '백업 · 문제 해결', tab: 'debug' }, { label: '업데이트', tab: 'changelog' }] },
};

let area = '';
let at = 0;
let started = false;
/**
 * Whether the reader picked the place (a tile or a chip). Only then are another place's rows hidden: a tab opened
 * any other way (a search result, a chat button, the window's own first tab) shows all of its rows.
 */
let chosen = false;
/** True while a chip presses a tab button on the reader's behalf: that press is not a choice of the button's own place. */
let routing = false;

export const currentArea = (): string => area;
/** A new settings window: no place chosen yet, and the home may show again. */
export function resetAreas(): void { area = ''; at = 0; started = false; chosen = false; }

const here = (page: Page, tab: string): boolean => page.tab === tab && (tab !== 'curation' || !page.sound || page.sound === soundPage());

/** The place and page a painted tab belongs to: the chosen place if the tab is one of its pages, else the first that has it. */
function settle(tab: string): void {
  const own = AREAS[area]?.pages.findIndex(page => here(page, tab)) ?? -1;
  if (own >= 0) { if (!here(AREAS[area]!.pages[at] ?? AREAS[area]!.pages[0]!, tab)) at = own; return; }
  // The place whose own tile opens this tab first (관리 for the dashboard), then any place that has it as a page.
  const entries = Object.entries(AREAS);
  chosen = false;
  const lead = entries.find(([, entry]) => here(entry.pages[0]!, tab));
  if (lead) { area = lead[0]; at = 0; return; }
  for (const [id, entry] of entries) {
    const found = entry.pages.findIndex(page => here(page, tab));
    if (found >= 0) { area = id; at = found; return; }
  }
}

/** Opens a page of a place through the tab button the frozen UI already listens on. */
function open(id: string, index: number): void {
  const page = AREAS[id]?.pages[index];
  if (!page) return;
  area = id; at = index; chosen = true;
  if (page.sound) setSoundPage(page.sound);
  // Every sound page names its panel: one left over from an earlier visit would otherwise decide.
  if (page.tab === 'curation' && page.panel) focusSoundPanel(page.panel);
  const buttons = [...document.querySelectorAll<HTMLElement>(`#nx-tabs [data-nx-tab="${page.tab}"]`)];
  const button = buttons.find(el => !page.sound || el.getAttribute('data-sound-page') === page.sound) ?? buttons[0];
  if (!button) return;
  routing = true;
  try {
    button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    button.click();
  } finally { routing = false; }
  repaintIfOpen(page.tab);
}

/** A place chosen on the tab that is already open: the frozen UI has nothing to repaint, so the marks are redrawn here. */
function repaintIfOpen(tab: string): void {
  if (document.getElementById('nx-main')?.getAttribute('data-nx-ux-tab') !== tab) return;
  queueMicrotask(() => { if (document.getElementById('nx-main')?.getAttribute('data-nx-ux-tab') === tab) paintAreas(tab); });
}

export function bindAreas(): void {
  if (document.documentElement.dataset.nxAreas) return;
  document.documentElement.dataset.nxAreas = '1';
  setSoundPlaceTitle(() => AREAS[area]?.name);
  // The frozen UI switches tabs on pointerdown and paints at once: the place has to be known before that.
  const choose = (event: Event): void => {
    const tile = (event.target as Element | null)?.closest?.('#nx-tabs [data-area]');
    if (!tile || routing) return;
    const id = tile.getAttribute('data-area') || '';
    if (!AREAS[id]) return;
    area = id; at = 0; chosen = true;
    const panel = tile.getAttribute('data-open-panel') || AREAS[id]!.pages[0]!.panel;
    if (tile.getAttribute('data-nx-tab') === 'curation' && panel) focusSoundPanel(panel);
    repaintIfOpen(tile.getAttribute('data-nx-tab') || '');
  };
  document.addEventListener('pointerdown', choose, true);
  document.addEventListener('click', choose, true);
  document.addEventListener('click', event => {
    const chip = (event.target as Element | null)?.closest?.<HTMLElement>('#nx-area-chips [data-area-page]');
    if (chip) open(area, Number(chip.dataset.areaPage));
  });
}

/** After every paint: mark the place, name it in the header, filter the rows, and draw the place's chips. */
export function paintAreas(tab: string): void {
  settle(tab);
  const entry = AREAS[area];
  const main = document.getElementById('nx-main');
  if (!entry || !main) return;
  main.setAttribute('data-nx-area', chosen ? area : '');
  for (const tile of document.querySelectorAll<HTMLElement>('#nx-tabs [data-area]')) {
    // Its own mark: `.active` and aria-current stay the frozen UI's, which reads them back to know the open tab.
    tile.toggleAttribute('data-on', tile.getAttribute('data-area') === area);
  }
  const line = document.getElementById('nx-version-line');
  if (line) line.textContent = entry.name;
  document.getElementById('nx-area-chips')?.remove();
  if (entry.pages.length > 1) {
    const chips = document.createElement('div');
    chips.id = 'nx-area-chips';
    chips.className = 'nx-area-chips';
    entry.pages.forEach((page, index) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.dataset.areaPage = String(index);
      chip.setAttribute('aria-pressed', String(index === at));
      chip.textContent = page.label;
      chips.append(chip);
    });
    main.prepend(chips);
  }
  // A phone opens on the home (the places) when the window was opened plainly; opened on a tab for a reason
  // (a chat button's 캐릭터 or 프리셋, a person's voice), that tab is what shows.
  if (!started) {
    started = true;
    if (tab === 'dashboard' && window.matchMedia?.('(max-width: 768px)').matches) document.documentElement.classList.add('nx-nav-open');
    void paintQuota();
  }
}

/** A row another place shows (a search result, say): move to the place that has it. */
export function showAreaFor(target: Element): void {
  const host = target.closest('[data-in]');
  const places = (host?.getAttribute('data-in') || '').split(' ').filter(Boolean);
  if (!places.length || places.includes(area)) return;
  area = places[0]!; chosen = true;
  const tab = document.getElementById('nx-main')?.getAttribute('data-nx-ux-tab') || '';
  at = Math.max(0, AREAS[area]?.pages.findIndex(page => page.tab === tab) ?? 0);
  paintAreas(tab);
}

interface QuotaKey { ok?: boolean; family?: string; total?: number; v5_usage?: { pct?: number; label?: string } }

/** The V5 share and the Anlas left, on the home: what is looked at before drawing. Read once per opening. */
async function paintQuota(): Promise<void> {
  const box = document.getElementById('nx-home-top');
  const actions = Reflect.get(globalThis, '__OMNI_SETTINGS_ACTIONS__') as { request?: (path: string) => Promise<{ keys?: QuotaKey[] }> } | undefined;
  if (!box || !actions?.request) return;
  try {
    const keys = ((await actions.request('/v1/nai/quota')).keys || []).filter(key => key.ok);
    if (!keys.length || !box.isConnected) return;
    const v5 = keys.find(key => key.v5_usage && Number.isFinite(Number(key.v5_usage.pct)));
    const anlas = keys.reduce((sum, key) => sum + (Number(key.total) || 0), 0);
    const pct = Math.max(0, Math.min(100, Number(v5?.v5_usage?.pct) || 0));
    const card = document.createElement('div');
    card.className = 'nx-quota';
    const line = document.createElement('div');
    line.className = 'nx-quota-line';
    const name = document.createElement('span');
    name.textContent = v5 ? 'V5 할당량' : 'Anlas';
    const value = document.createElement('b');
    value.textContent = v5 ? String(v5.v5_usage?.label || `${pct}%`) : anlas.toLocaleString();
    line.append(name, value);
    card.append(line);
    if (v5) {
      const bar = document.createElement('i'), fill = document.createElement('span');
      fill.style.width = `${pct}%`;
      bar.append(fill);
      const sub = document.createElement('span');
      sub.textContent = `Anlas ${anlas.toLocaleString()}`;
      card.append(bar, sub);
    }
    box.replaceChildren(card);
  } catch { /* no key, or the request failed: the home simply has no quota line */ }
}
