import { AREAS, HOME } from './areas';
import { ui2Css } from './css';
import { adopt, closeWindow, park, show, showing, vendorTab } from './embed';
import { ic, logo } from './icons';
import { esc, register, rowById, sectionHtml, shown, stored, type Draw } from './rows';
import { actions, onSaveError, read, write } from './store';
import { applyLook, lookHtml } from './look';
import type { Area, Row } from './types';

/**
 * The 2.0 settings window: a home of places, a page per place, rows that save as they change.
 * It draws inside a shadow tree over the 1.x chrome; the 1.x pane is slotted in where a place still shows a 1.x screen.
 */
let host: HTMLElement | null = null;
let root: ShadowRoot | null = null;
let view: { area: string; page: number } = { area: '', page: 0 };
let query = '';
let fresh = '';
let showOld = false;
let showSay = false;
const open = new Set<string>(), explained = new Set<string>();
const drawState = (): Draw => ({ open, explained, fresh });
const $ = <T extends Element = HTMLElement>(selector: string): T | null => root?.querySelector<T>(selector) ?? null;

for (const [id, area] of Object.entries(AREAS)) (area.sections || []).forEach((section, at) => {
  section.key = `${id}/${at}`;
  register(section.rows, section.key);
  register(section.adv, `${section.key}+`);
});

/** A place's pages: its own rows first (if it has any), then each 1.x screen it still shows. */
const pagesOf = (area: Area): string[] => [...(area.sections?.length ? ['설정'] : []), ...(area.pages || []).map(page => page.label)];
const embedOf = (area: Area, page: number) => area.pages?.[page - (area.sections?.length ? 1 : 0)];

function tile(id: string): string {
  const area = AREAS[id];
  return area ? `<button class="tile" data-go="${id}">${ic(area.icon, 24)}<b>${esc(area.name)}</b></button>` : '';
}

function homeHtml(): string {
  const on = read('card.enabled') !== false;
  return `<div class="wrap"><div class="status"><div class="line">${logo(30)}<b>${on ? '켜져 있어요' : '꺼져 있어요'}</b><button class="sw" role="switch" aria-checked="${on}" data-power></button></div><div id="quota"></div></div>`
    + `<div class="tiles home">${HOME.map(tile).join('')}</div><h2>보기</h2>${lookHtml()}`
    + `<h2>검사용</h2><div class="card"><div class="row"><div class="name"><span>예전 이름 같이 보기</span></div><div class="ctl"><button class="sw" role="switch" aria-checked="${showOld}" data-flag="old"></button></div></div></div></div>`;
}

function areaHtml(id: string): string {
  const area = AREAS[id]!;
  const pages = pagesOf(area);
  const chips = pages.length > 1 ? `<div class="jump" id="pages">${pages.map((label, at) => `<button class="chip plain" data-page="${at}" aria-pressed="${at === view.page}">${esc(label)}</button>`).join('')}</div>` : '';
  if (embedOf(area, view.page)) return `<div class="wrap embedwrap">${chips}</div><div class="embed"><slot name="embed"></slot></div>`;
  const links = area.links ? `<div class="tiles links">${area.links.map(tile).join('')}</div>` : '';
  const sections = area.sections || [];
  const jump = sections.length > 2 ? `<div class="jump" id="jump">${sections.map((section, at) => `<button class="chip plain" data-jump="${section.key}" aria-pressed="${at === 0}">${esc(section.t)}</button>`).join('')}</div>` : '';
  return `<div class="wrap">${chips}${links}${jump}${sections.map(section => sectionHtml(section, drawState())).join('')}</div>`;
}

function searchHtml(): string {
  const words = query.toLowerCase();
  const hits: string[] = [];
  const item = (title: string, where: string, old: string | undefined, attrs: string): string => `<button class="hit" ${attrs}>${esc(title)}<em>${esc(where)}${old ? ` · 예전: ${esc(old)}` : ''}</em></button>`;
  for (const [id, area] of Object.entries(AREAS)) {
    if (`${area.name} ${area.old || ''}`.toLowerCase().includes(words)) hits.push(item(area.name, '홈', area.old, `data-go="${id}"`));
    const walk = (rows: readonly Row[] | undefined, key: string, title: string, adv: boolean): void => (rows || []).forEach(row => {
      if (`${row.n} ${row.old || ''}`.toLowerCase().includes(words)) hits.push(item(row.n, `${area.name} › ${title}${adv ? ' › 고급' : ''}`, row.old, `data-found="${row.id}" data-area="${id}" data-sec="${key}" data-advd="${adv ? 1 : ''}"`));
      walk(row.kids, key, title, adv);
    });
    for (const section of area.sections || []) { walk(section.rows, section.key!, section.t, false); walk(section.adv, section.key!, section.t, true); }
  }
  return `<div class="wrap"><h2>${hits.length}개 찾음</h2>${hits.length ? `<div class="card">${hits.slice(0, 60).join('')}</div>` : `<div class="empty">없어요</div>`}</div>`;
}

function draw(): void {
  if (!root || !host) return;
  applyLook(host);
  const app = $('.app')!;
  app.classList.toggle('show-old', showOld);
  app.classList.toggle('show-say', showSay);
  const area = AREAS[view.area];
  $('#back')!.style.display = area ? '' : 'none';
  $('#title')!.innerHTML = area ? esc(area.name) : `${logo(22)}Omni Nexus`;
  $('#help')!.setAttribute('aria-pressed', String(showSay));
  $('#page')!.innerHTML = query ? searchHtml() : area ? areaHtml(view.area) : homeHtml();
  $('#rail')!.innerHTML = `<div class="brand">${logo(24)}Omni Nexus</div><button data-go="" aria-current="${area ? 'false' : 'page'}">${ic('home')}홈</button>`
    + HOME.map(id => `<button data-go="${id}" aria-current="${view.area === id ? 'page' : 'false'}">${ic(AREAS[id]!.icon)}${esc(AREAS[id]!.name)}</button>`).join('');
  fresh = '';
  if (!area && !query) void paintQuota();
  spy();
}

function redraw(): void {
  const main = $('#main')!, top = main.scrollTop;
  draw();
  main.scrollTop = top;
}

/** Shows a place: its own rows, or the 1.x screen it still uses (with the frozen UI moved to that tab). */
function go(id: string, page = 0): void {
  view = { area: AREAS[id] ? id : '', page };
  query = '';
  const box = $<HTMLInputElement>('#q');
  if (box) box.value = '';
  const embed = AREAS[view.area] && embedOf(AREAS[view.area]!, view.page);
  if (embed) { if (!showing(embed)) show(embed); } else park();
  draw();
  $('#main')!.scrollTop = 0;
}

function toast(text: string): void {
  const el = $('#toast')!;
  el.textContent = text;
  el.classList.add('on');
  window.setTimeout(() => el.classList.remove('on'), 1800);
}

function jumpTo(key: string): void {
  const main = $('#main')!, target = root!.getElementById(key);
  if (!target) return;
  main.scrollTop += target.getBoundingClientRect().top - main.getBoundingClientRect().top - ($('#top')!.offsetHeight + ($('#jump')?.offsetHeight || 0) + 4);
  spy();
}

function spy(): void {
  const bar = $('#jump'), main = $('#main');
  if (!bar || !main) return;
  const line = $('#top')!.offsetHeight + bar.offsetHeight + 24;
  let now = bar.firstElementChild as HTMLElement | null;
  for (const chip of bar.children) {
    const section = root!.getElementById((chip as HTMLElement).dataset.jump || '');
    if (section && section.getBoundingClientRect().top - main.getBoundingClientRect().top <= line) now = chip as HTMLElement;
  }
  if (main.scrollTop + main.clientHeight >= main.scrollHeight - 2) now = bar.lastElementChild as HTMLElement | null;
  for (const chip of bar.children) chip.setAttribute('aria-pressed', String(chip === now));
  if (now) bar.scrollLeft = now.offsetLeft - (bar.clientWidth - now.offsetWidth) / 2;
}

async function save(row: Row, value: unknown, at?: number): Promise<void> {
  if (!row.bind) return;
  const path = Array.isArray(row.bind) ? row.bind[at ?? 0]! : (row.bind as string);
  await write(path, value);
  redraw();
}

interface QuotaKey { ok?: boolean; total?: number; v5_usage?: { pct?: number; label?: string } }
let quota: QuotaKey[] | null = null;
async function paintQuota(): Promise<void> {
  try { quota ||= (((await actions()?.request?.('/v1/nai/quota')) as { keys?: QuotaKey[] } | undefined)?.keys || []).filter(key => key.ok); } catch { quota = []; }
  const box = $('#quota');
  if (!box || !quota?.length) return;
  const v5 = quota.find(key => key.v5_usage && Number.isFinite(Number(key.v5_usage.pct)));
  const anlas = quota.reduce((sum, key) => sum + (Number(key.total) || 0), 0).toLocaleString();
  const pct = Math.max(0, Math.min(100, Number(v5?.v5_usage?.pct) || 0));
  box.innerHTML = v5
    ? `<button class="quota" data-go="link"><span>V5 할당량</span><b>${esc(v5.v5_usage?.label || `${pct}%`)}</b><div class="seek"><i style="width:${pct}%"></i></div><em>Anlas ${anlas}</em></button>`
    : `<button class="quota" data-go="link"><span>Anlas</span><b>${anlas}</b></button>`;
}

function onClick(event: Event): void {
  const hit = (selector: string): HTMLElement | null => (event.target as Element).closest<HTMLElement>(selector);
  let el: HTMLElement | null;
  if ((el = hit('[data-sw]'))) { const row = rowById(el.dataset.sw!); if (row) { fresh = row.id!; void save(row, stored(row, !shown(row))); } return; }
  if ((el = hit('[data-set]'))) { const row = rowById(el.dataset.set!); if (row) { fresh = row.id!; void save(row, stored(row, el.dataset.val)); } return; }
  if ((el = hit('[data-step]'))) {
    const row = rowById(el.dataset.step!); if (!row) return;
    const by = Number(el.dataset.by) * (row.step || 1);
    if (row.k === 'range') {
      const pair = [...(shown(row) as [number, number])], at = Number(el.dataset.at);
      pair[at] = Math.max(row.min ?? 0, Math.min(row.max ?? 99, pair[at]! + by));
      void save(row, pair[at], at).then(() => { if (pair[0]! > pair[1]!) void save(row, pair[at], at ? 0 : 1); });
    } else void save(row, Math.min(row.max ?? 99999, Math.max(row.min ?? 0, Math.round((Number(shown(row)) + by) * 100) / 100)));
    return;
  }
  if ((el = hit('[data-adv]'))) { const key = el.dataset.adv!; open.has(key) ? open.delete(key) : open.add(key); fresh = key; redraw(); return; }
  if ((el = hit('[data-page]'))) return go(view.area, Number(el.dataset.page));
  if ((el = hit('[data-jump]'))) return jumpTo(el.dataset.jump!);
  if ((el = hit('[data-power]'))) { void write('card.enabled', read('card.enabled') === false).then(redraw); return; }
  if ((el = hit('[data-flag]'))) { if (el.dataset.flag === 'old') showOld = !showOld; else showSay = !showSay; redraw(); return; }
  if ((el = hit('[data-look]'))) { void write(`card.${el.dataset.look}`, el.dataset.val).then(redraw); return; }
  if ((el = hit('[data-close]'))) return closeWindow();
  if ((el = hit('[data-found]'))) {
    const { found, area, sec, advd } = el.dataset;
    if (advd) open.add(sec!);
    go(area!);
    const row = root!.querySelector<HTMLElement>(`[data-id="${CSS.escape(found!)}"]`);
    row?.scrollIntoView({ block: 'center' });
    row?.classList.add('flash');
    return;
  }
  if ((el = hit('[data-act]'))) return toast(`${el.dataset.act} · 아직 연결되지 않았어요`);
  if ((el = hit('[data-go]'))) return go(el.dataset.go || '');
  if ((el = hit('[data-say]'))) { const id = el.dataset.say!; explained.has(id) ? explained.delete(id) : explained.add(id); fresh = id; redraw(); }
}

function onChange(event: Event): void {
  const el = event.target as HTMLInputElement;
  const row = el.dataset?.in ? rowById(el.dataset.in) : undefined;
  if (row) void save(row, stored(row, el.value));
}

function onInput(event: Event): void {
  const el = event.target as HTMLInputElement;
  if (el.id === 'q') { query = el.value.trim(); $('#page')!.innerHTML = query ? searchHtml() : AREAS[view.area] ? areaHtml(view.area) : homeHtml(); return; }
  if (el.type === 'range' && el.nextElementSibling) el.nextElementSibling.textContent = el.value + (rowById(el.dataset.in || '')?.unit ?? '%');
}

/** The place a tab the window was opened on belongs to (a chat button's 캐릭터, a person's voice). */
function placeFor(tab: string): { area: string; page: number } | null {
  for (const [id, area] of Object.entries(AREAS)) {
    const at = (area.pages || []).findIndex(page => showing(page) || (page.tab === tab && tab !== 'curation'));
    if (at >= 0) return { area: id, page: at + (area.sections?.length ? 1 : 0) };
  }
  return null;
}

/** Called after every paint of the frozen UI: builds the 2.0 window once per opening and keeps the 1.x pane slotted. */
export function paintUi2(tab: string): void {
  const shell = document.getElementById('nx-shell');
  if (!shell) return;
  if (!host || !host.isConnected) {
    host = document.createElement('div');
    host.id = 'nx-ui2';
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${ui2Css}</style><div class="app"><nav class="rail" id="rail"></nav><main id="main"><div class="top" id="top"><button class="round back" id="back" data-go="" aria-label="홈으로">${ic('back')}</button><h1 id="title"></h1><label class="find">${ic('search', 18)}<input id="q" type="search" placeholder="설정 찾기"></label><button class="round" id="help" data-flag="say" aria-label="설명 전부 보기">?</button><button class="round" data-close aria-label="설정 닫기">${ic('x', 18)}</button></div><div id="page"></div></main></div><div class="toast" id="toast"></div>`;
    root.addEventListener('click', onClick);
    root.addEventListener('change', onChange);
    root.addEventListener('input', onInput);
    $('#main')!.addEventListener('scroll', spy, { passive: true });
    onSaveError((_path, error) => toast(`저장하지 못했어요 · ${String((error as Error)?.message || error)}`));
    shell.append(host);
    // Opened plainly (the frozen UI's first tab) the window starts at the home; opened on a tab for a reason, at that tab's place.
    view = (tab !== 'dashboard' && placeFor(tab)) || { area: '', page: 0 };
    query = '';
    quota = null;
  }
  adopt(host);
  const area = AREAS[view.area];
  if (!(area && embedOf(area, view.page))) park();
  if (vendorTab() === tab) draw();
}

/**
 * Whether the 2.0 window draws. An automated browser keeps the 1.x window, which the existing checks drive,
 * unless the page asks for 2.0 (`globalThis.__OMNI_UI2__ = true`): 2.0 has its own checks.
 */
export function ui2Enabled(): boolean {
  const asked = Reflect.get(globalThis, '__OMNI_UI2__');
  return asked === true || (asked !== false && !navigator.webdriver);
}
