import { NAI_SIZE_PRESETS, upscaleAnlas } from '../domain/nai/image-output';
import { shareableJson } from '../services/export';
import { cleanText, joinTags } from '../core/util/text.ts';
import { resolveCharacter } from '../domain/character/roster.ts';
import { nudeForbidden } from '../domain/character/tags';
import type { CharacterInput } from '../domain/character/identity.ts';
import { peelMain, peelStudioCharFields, splitStudioCostume } from './peel.ts';
import { createPanelMemory, rememberSelection } from './panel-memory';
import {
  CHAR_SLOTS,
  assemble,
  assembleOverrides,
  charList,
  emptyState,
  hydrateFromNai,
  mergeStudioRosterPayloads,
  mergedRoster,
  nextId,
  studioCharacterLookTags,
  applyStudioWearState,
  studioCaptionWearState,
  studioCharacterCaptionFields,
  studioRowIsGlobal,
  studioUsesV5Full,
  type StudioChar,
  type StudioTab,
} from './model.ts';
import { readCharacterWeightGroup, normalizeCharacterWeight } from '../domain/prompt/character-weight';
import {
  commandRewrite,
  deleteHistoryRevision,
  loadNaiFromImage,
  loadNaiPrompt,
  loadNaiQuota,
  loadRoster,
  loadSettings,
  loadHistory,
  saveCharacter,
  saveSettings,
  studioCommit,
  studioGenerate,
  studioPost,
} from './api.ts';
import { formatStudioQuota, studioQuotaFillPct } from './quota.ts';
import { replaceInlinePhotoAfterSave } from './replace-inline.ts';
import { tagStudioCss } from './styles.ts';
import { getConfig } from '../services/context';
import { lookVars, uiLook } from '../domain/ui-tint';

const MODELS: Array<[string, string]> = [
  ['', ''],
  ['nai-diffusion-4-5-full', 'V4.5'],
  ['nai-diffusion-5-full', 'V5'],
];
const SAMPLERS: Array<[string, string]> = [
  ['', '이미지 값'],
  ['k_euler_ancestral', 'Euler Ancestral'],
  ['k_euler', 'Euler'],
  ['k_dpmpp_2s_ancestral', 'DPM++ 2S Ancestral'],
  ['k_dpmpp_2m_sde', 'DPM++ 2M SDE'],
  ['k_dpmpp_2m', 'DPM++ 2M'],
  ['k_dpmpp_sde', 'DPM++ SDE'],
];
const SCHEDULERS: Array<[string, string]> = [
  ['', '이미지 값'], ['karras', 'Karras'], ['native', 'Native'], ['exponential', 'Exponential'],
];
// '' adds nothing, as 'off' does: a blank box said nothing of that.
const PERSON_MODES: Array<[string, string]> = [
  ['', '안 넣기'], ['gender', '성별대로 (1girl, 1boy)'], ['girls', 'girls (2girls)'], ['people', 'people (2people)'], ['off', '안 넣기'],
];
const WEIGHTS: Array<[string, string]> = [
  ['', '없음'], ['0', '0'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'],
];
/** What a tab says (its id stays): 장면 is the whole picture's tags, 말로 고치기 asks the model to change them. */
const TAB_NAMES: Record<string, string> = { main: '장면', llm: '말로 고치기' };

type StyleRow = Record<string, unknown>;
type CmdRow = { id: string; name: string; cmd: string; cmd_post: string };
type CostumeRow = { name: string; attire: string; bottoms?: string; note: string; accessories: string };
type NativeImg = { ensureImageUrl?: (id: string) => Promise<string> };

let activeClose: (() => void) | null = null;

export function closeTagStudio(): void {
  if (activeClose) activeClose();
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function esc(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c
  ));
}

function opts(pairs: Array<[string, string]>, value: string): string {
  return pairs.map(([v, t]) => (
    `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(t)}</option>`
  )).join('');
}

function errMsg(res: Record<string, unknown>, fallback: string): string {
  const err = asRecord(res.error);
  const msg = cleanText(err.message || res.error || res.message, 400);
  return msg || fallback;
}

function clipLabel(name: string): string {
  return name.length > 6 ? name.slice(0, 6) : name;
}

function namedStyle(list: StyleRow[]): StyleRow[] {
  return list.filter((p) => cleanText(p.id, 120));
}

function namedCmd(list: CmdRow[]): CmdRow[] {
  return list.filter((p) => p.id);
}

function costumesOf(row: CharacterInput | null | undefined): CostumeRow[] {
  const raw = Array.isArray(row?.costumes) ? row.costumes : [];
  const out: CostumeRow[] = [];
  for (const c of raw) {
    if (!c || typeof c !== 'object') continue;
    const rec = c as unknown as Record<string, unknown>;
    out.push({
      ...rec,
      name: cleanText(rec.name, 200),
      attire: cleanText(rec.attire, 4000),
      bottoms: cleanText(rec.bottoms, 4000),
      note: cleanText(rec.note, 400),
      accessories: cleanText(rec.accessories, 4000),
    });
  }
  return out;
}

async function resolveCardUrl(id: string, fallback: string): Promise<string> {
  const n = (globalThis as { __INLAY_NATIVE__?: NativeImg }).__INLAY_NATIVE__;
  try {
    const url = await n?.ensureImageUrl?.(id);
    if (url) return url;
  } catch {
    /* card.image_url is enough to paint */
  }
  return fallback;
}

const SHELL = `
  <header class="top">
    <div class="title">
      <b>샷 태그 수정</b>
      <span id="sub">불러오는 중…</span>
    </div>
    <button class="btn" id="close" type="button">닫기</button>
  </header>
  <div class="stage" id="stage">
    <aside class="side" id="left">
      <button class="foldbar" id="leftFold" type="button">▼</button>
      <div class="who">
        <div class="tabrow" id="tabrow1">
          <div class="tabscroll" id="tabsBar"></div>
          <div class="tabscroll" id="charTabsBar"></div>
        </div>
        <div class="addrow">
          <div class="pick" id="charPickWrap">
            <select id="charPick" aria-label="등록된 캐릭터를 이 샷에 넣기"></select>
          </div>
          <button class="tabadd" id="tabAdd" type="button" title="이 샷에 빈 인물 칸을 하나 더해요 (캐릭터 목록에는 아무것도 생기지 않아요)">＋ 빈 칸</button>
        </div>
      </div>
      <div class="body" id="panel"><p class="hint">불러오는 중…</p></div>
    </aside>
    <main class="center" id="center">
      <div class="cbar">
        <button class="btn sm" data-act="auto" type="button">AI 좌표</button>
        <button class="btn sm" data-act="grid" type="button">좌표보기</button>
        <button class="btn sm" data-act="fit" type="button">화면맞춤</button>
        <button class="btn sm" data-act="peek" type="button">조립</button>
        <button class="btn sm" data-act="upscale" type="button" title="PNG 원본 받아오기 · NAI 업스케일(Anlas 소모)">🆙 업스케일</button>
      </div>
      <div class="viewport" id="viewport">
        <div class="frame" id="frame"><canvas id="cv"></canvas></div>
        <div class="dots" id="dots"></div>
      </div>
      <div class="peek" id="peek">
        <h4>조립 미리보기</h4>
        <pre id="assembled"></pre>
      </div>
      <div class="readout">
        <span>확대 <b id="zoom">100%</b></span>
        <span>좌표 <b id="coord">—</b></span>
      </div>
      <div class="spinveil" id="spinveil"><div class="spin" aria-hidden="true"></div></div>
      <button class="handle l" id="hL" type="button">◀</button>
    </main>
    <aside class="side right" id="rightPane">
      <button class="handle r" id="hR" type="button">◀</button>
      <div class="rhead">
        <span>이미지 히스토리</span>
        <span class="count" id="hcount">0</span>
        <button class="btn sm hclose" id="hClose" type="button">닫기</button>
      </div>
      <div class="hgrid" id="hgrid"></div>
      <div class="rfoot">
        <button class="btn" id="zip" type="button">히스토리 zip으로 받기</button>
      </div>
    </aside>
  </div>
  <div class="floor">
    <nav class="tools" id="tools">
      <button class="btn sm" data-act="auto" type="button">AI 좌표</button>
      <button class="btn sm" data-act="grid" type="button">좌표보기</button>
      <button class="btn sm" data-act="fit" type="button">화면맞춤</button>
      <button class="btn sm" data-act="peek" type="button">조립</button>
      <button class="btn sm" data-act="upscale" type="button" title="PNG 원본 받아오기 · NAI 업스케일(Anlas 소모)">🆙 업스케일</button>
      <button class="btn sm" data-act="history" type="button">히스토리</button>
      <button class="btn sm loop" id="loop" type="button" aria-pressed="false"><i class="tick" aria-hidden="true"></i><b>연속생성</b></button>
      <button class="btn sm talk" data-act="talk" type="button" title="바꾸고 싶은 것을 말로 적으면 모델이 태그를 고쳐요">말로 고치기</button>
    </nav>
    <footer class="foot">
      <button class="btn loop deskonly" id="loopDesk" type="button" aria-pressed="false"><i class="tick" aria-hidden="true"></i><b>연속생성</b></button>
      <button class="btn talk deskonly" data-act="talk" type="button" title="바꾸고 싶은 것을 말로 적으면 모델이 태그를 고쳐요">말로 고치기</button>
      <button class="btn mobset" data-act="settings" type="button">설정</button>
      <button class="gen" id="gen" type="button">생성</button>
      <button class="btn" id="save" type="button">저장</button>
      <button class="btn" id="load" type="button" title="이미지 파일의 메타데이터로 태그를 채웁니다">불러오기</button>
      <button class="btn" id="cancel" type="button">취소</button>
      <input id="loadFile" type="file" accept="image/png,image/webp,image/jpeg,.png,.webp,.jpg,.jpeg" hidden>
    </footer>
  </div>
  <div class="ask" id="ask" hidden>
    <div class="askbox">
      <p id="askMsg">삭제할까요?</p>
      <div class="inline">
        <button class="btn" id="askNo" type="button">아니오</button>
        <button class="btn warn" id="askYes" type="button">예</button>
      </div>
    </div>
  </div>
`;

export async function openTagStudio(card: unknown): Promise<void> {
  if (activeClose) activeClose();
  document.getElementById('nx-card-tag-modal')?.remove();
  document.getElementById('nx-tag-studio')?.remove();

  const rec = asRecord(card);
  const cardId = cleanText(rec.id, 80);
  const sessionId = cleanText(rec.session_id, 200);
  const characterId = cleanText(rec.character_id, 200);
  const fallbackUrl = cleanText(rec.image_url, 2_000_000);

  const root = document.createElement('div');
  root.id = 'nx-tag-studio';
  // The reader's look (관리 › 화면): light or dark, and their tint as the accent.
  const look = uiLook(getConfig().card as { ui_theme?: unknown; ui_tint?: unknown }, typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches);
  root.dataset.mode = look.light ? 'light' : 'dark';
  root.setAttribute('style', lookVars(look));
  const style = document.createElement('style');
  style.textContent = tagStudioCss();
  root.append(style);
  root.insertAdjacentHTML('beforeend', SHELL);
  document.body.append(root);

  const state = emptyState();
  const replacePanel = createPanelMemory();
  state.cardId = cardId;
  state.sessionId = sessionId;
  state.characterId = characterId;
  state.comic = cleanText(rec.kind || asRecord(rec.meta).kind, 20) === 'comic';
  const seed0 = Number(rec.seed);
  if (Number.isFinite(seed0) && seed0 > 0) state.gen.seed = Math.floor(seed0);
  if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
    state.rightFold = true;
  } else {
    state.rightFold = false;
  }

  let rosterPayload: Record<string, unknown> = { characters: [], global: [] };
  let roster: CharacterInput[] = [];
  let cardSettings: Record<string, unknown> = {};
  let stylePresets: StyleRow[] = [];
  let commandPresets: CmdRow[] = [];
  let quotaLabel = '탭해서 할당량 새로고침';
  let quotaFill = -1;
  let quotaBusy = false;
  let currentUrl = fallbackUrl;
  let loaded: HTMLImageElement | null = null;
  let dragging = false;
  // A history tile being read back: its metadata replaces the tags when it lands.
  let metaLoading = false;
  let historyTicket = 0;
  let loopTimer: ReturnType<typeof setInterval> | null = null;
  const view = { scale: 1, x: 0, y: 0 };
  const cleanups: Array<() => void> = [];

  const $ = <T extends Element>(sel: string, r: ParentNode = root): T | null => r.querySelector(sel);
  const $$ = <T extends Element>(sel: string, r: ParentNode = root): T[] => [...r.querySelectorAll<T>(sel)];

  const cv = $('#cv') as HTMLCanvasElement;
  const ctx = cv.getContext('2d');
  const viewport = $('#viewport') as HTMLElement;
  const frame = $('#frame') as HTMLElement;
  const dotsEl = $('#dots') as HTMLElement;
  const leftEl = $('#left') as HTMLElement;
  const rightEl = $('#rightPane') as HTMLElement;

  function on<K extends keyof HTMLElementEventMap>(
    el: EventTarget,
    type: K,
    fn: (e: HTMLElementEventMap[K]) => void,
    opts?: AddEventListenerOptions,
  ): void {
    el.addEventListener(type, fn as EventListener, opts);
    cleanups.push(() => el.removeEventListener(type, fn as EventListener, opts));
  }

  function closeStudio(): void {
    if (loopTimer) {
      clearInterval(loopTimer);
      loopTimer = null;
    }
    for (const fn of cleanups.splice(0)) fn();
    root.remove();
    if (activeClose === closeStudio) activeClose = null;
    settle();
  }

  let settled = false;
  let settle: () => void = () => { /* assigned below */ };
  const closed = new Promise<void>((resolve) => {
    settle = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
  });
  activeClose = closeStudio;

  function toast(msg: string): void {
    root.querySelector('.toast')?.remove();
    const n = document.createElement('div');
    n.className = 'toast';
    n.textContent = msg;
    root.append(n);
    window.setTimeout(() => n.remove(), 2600);
  }

  function askYesNo(msg: string): Promise<boolean> {
    return new Promise((resolve) => {
      const box = $('#ask') as HTMLElement;
      const yes = $('#askYes') as HTMLButtonElement;
      const no = $('#askNo') as HTMLButtonElement;
      const label = $('#askMsg') as HTMLElement;
      label.textContent = msg;
      box.hidden = false;
      const done = (ok: boolean) => {
        box.hidden = true;
        yes.onclick = null;
        no.onclick = null;
        box.onclick = null;
        resolve(ok);
      };
      yes.onclick = () => done(true);
      no.onclick = () => done(false);
      box.onclick = (e) => { if (e.target === box) done(false); };
    });
  }

  function styleById(id: string): StyleRow | undefined {
    return stylePresets.find((p) => cleanText(p.id, 120) === id);
  }

  function cmdById(id: string): CmdRow | undefined {
    return commandPresets.find((p) => p.id === id);
  }

  function rosterById(id: string): CharacterInput | null {
    if (!id) return null;
    return roster.find((r) => cleanText(r.id, 80) === cleanText(id, 80)) || null;
  }

  function rowIsGlobal(row: CharacterInput | null | undefined): boolean {
    const globals = Array.isArray(rosterPayload.global) ? rosterPayload.global : [];
    return studioRowIsGlobal(row, globals);
  }

  function liveUiRuntime(): Record<string, unknown> {
    const g = globalThis as { INLAY_NEXUS_RUNTIME?: unknown };
    return asRecord(g.INLAY_NEXUS_RUNTIME);
  }

  function liveUiScope(): { sessionId: string; characterId: string; unified: boolean } {
    const last = asRecord(liveUiRuntime().lastScope);
    return {
      sessionId: cleanText(last.sessionId, 200),
      characterId: cleanText(last.characterId, 200),
      unified: last.unified === true,
    };
  }

  function liveUiRoster(): Record<string, unknown> | null {
    const t = liveUiRuntime();
    const session = Array.isArray(t.charactersSession) ? t.charactersSession : null;
    const global = Array.isArray(t.charactersGlobal) ? t.charactersGlobal : null;
    if (!session && !global) return null;
    return { characters: session || [], global: global || [] };
  }

  function liveChar(id: string): StudioChar | undefined {
    return state.chars[id];
  }

  function activeCharId(): string {
    if (state.active && state.chars[state.active]) return state.active;
    return state.selChar;
  }

  /** The character a slot is linked to, by name: the roster's when it is one of them, else the name typed; '' for none. */
  function linkedName(tabId: string): string {
    const ch = state.chars[tabId];
    const stored = rosterById(ch?.rosterId || '') || (ch?.charName ? resolveCharacter(ch.charName, roster) : null);
    return stored?.name || ch?.charName || '';
  }

  function relabel(): void {
    let i = 0;
    for (const t of state.tabs) {
      if (t.kind !== 'char') continue;
      i += 1;
      const name = linkedName(t.id);
      t.label = name ? `C${i} ${clipLabel(name)}` : `C${i}`;
    }
  }

  async function persistCard(patch: Record<string, unknown>): Promise<void> {
    cardSettings = { ...cardSettings, ...patch };
    // Only what changed goes: the copy read when the studio opened is stale by now, and sent whole it put back
    // whatever was switched elsewhere meanwhile (홈's 삽화 went off again after a section was folded here).
    await saveSettings({ card: { ...patch } });
  }

  function applyNaiPayload(nai: Record<string, unknown>): void {
    const restoreSelection = rememberSelection(state);
    hydrateFromNai({
      state,
      nai,
      settings: { card: cardSettings },
      rosterPayload,
      card: rec,
    });
    restoreSelection();
    relabel();
    renderAll();
  }

  function readDroppedImage(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('이미지를 읽지 못했습니다.'));
      reader.readAsDataURL(file);
    });
  }

  async function ingestDroppedFile(file: File): Promise<void> {
    if (!file.type.startsWith('image/') && !/\.(png|webp|jpe?g)$/i.test(file.name)) {
      toast('이미지 파일만 넣을 수 있습니다.');
      return;
    }
    setBusy(true);
    try {
      const url = await readDroppedImage(file);
      if (!url) throw new Error('이미지를 읽지 못했습니다.');
      state.imageUrl = url;
      currentUrl = url;
      await showImage(url);
      const nai = await loadNaiFromImage(url, file.name);
      if (nai.ok === false || nai.error) {
        toast(errMsg(nai, '이미지 메타를 읽지 못했습니다.'));
        return;
      }
      applyNaiPayload(nai);
      toast('이미지 메타를 넣었습니다.');
    } catch (err) {
      toast(String((err as Error)?.message || err));
    } finally {
      setBusy(false);
    }
  }

  function paintQuota(): void {
    const fill = quotaFill >= 0
      ? `<span class="qbar"><i style="width:${Math.max(0, Math.min(100, quotaFill))}%"></i></span>`
      : '';
    const html = `${esc(quotaLabel)}${fill}`;
    $$('.quota').forEach((el) => { el.innerHTML = html; });
  }

  async function refreshQuota(): Promise<void> {
    if (quotaBusy) return;
    quotaBusy = true;
    quotaLabel = '조회 중…';
    paintQuota();
    try {
      const res = await loadNaiQuota();
      quotaLabel = formatStudioQuota(res);
      quotaFill = studioQuotaFillPct(res);
    } catch (err) {
      quotaLabel = String((err as Error)?.message || err);
      quotaFill = -1;
    } finally {
      quotaBusy = false;
      paintQuota();
    }
  }

  async function refreshRoster(payload?: Record<string, unknown>): Promise<void> {
    const fetched = payload && (Array.isArray(payload.characters) || Array.isArray(payload.global))
      ? payload
      : await loadRoster(state.sessionId, state.characterId);
    rosterPayload = mergeStudioRosterPayloads(fetched, liveUiRoster());
    roster = mergedRoster(rosterPayload);
  }

  function setBusy(on: boolean): void {
    state.busy += on ? 1 : -1;
    if (state.busy < 0) state.busy = 0;
    $('#spinveil')?.classList.toggle('on', state.busy > 0);
  }

  function applyView(): void {
    frame.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
    const zoom = $('#zoom');
    if (zoom) zoom.textContent = `${Math.round(view.scale * 100)}%`;
    dotsEl.style.left = `${view.x}px`;
    dotsEl.style.top = `${view.y}px`;
    dotsEl.style.width = `${cv.width * view.scale}px`;
    dotsEl.style.height = `${cv.height * view.scale}px`;
  }

  function fitView(): void {
    const vp = viewport.getBoundingClientRect();
    const pad = 44;
    const w = Math.max(64, cv.width);
    const h = Math.max(64, cv.height);
    view.scale = Math.min((vp.width - pad * 2) / w, (vp.height - pad * 2) / h, 1.6);
    view.x = (vp.width - w * view.scale) / 2;
    view.y = (vp.height - h * view.scale) / 2;
    applyView();
  }

  function drawStage(): void {
    if (!ctx) return;
    cv.width = Math.max(64, Number(state.gen.w) || 832);
    cv.height = Math.max(64, Number(state.gen.h) || 1216);
    if (loaded) {
      ctx.drawImage(loaded, 0, 0, cv.width, cv.height);
    } else {
      ctx.fillStyle = '#15161c';
      ctx.fillRect(0, 0, cv.width, cv.height);
    }
    fitView();
  }

  function showImage(url: string): Promise<void> {
    currentUrl = url;
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        loaded = img;
        state.gen.w = img.naturalWidth || img.width || state.gen.w;
        state.gen.h = img.naturalHeight || img.height || state.gen.h;
        drawStage();
        resolve();
      };
      img.onerror = () => resolve();
      img.src = url;
    });
  }

  function canvasDataUrl(): string {
    if (state.historySel >= 0) {
      const hit = state.history[state.historySel];
      if (hit?.url) return hit.url;
    }
    try {
      return cv.toDataURL('image/png');
    } catch {
      return currentUrl;
    }
  }

  function assembleText(): string {
    const a = assemble(state, roster);
    return [
      `MAIN\n${a.main || '(빈 칸)'}`,
      '',
      `NEG\n${a.neg || '(빈 칸)'}`,
      '',
      a.chars.map((c) => {
        const pos = state.coordMode === 'ai' ? 'NAI AI choice' : `${c.center_x.toFixed(2)}, ${c.center_y.toFixed(2)}`;
        return `CHAR ${c.no} ${c.name} [${pos}]\n${c.prompt}${c.uc ? `\nUC ${c.uc}` : ''}`;
      }).join('\n\n') || 'CHAR\n(없음)',
    ].join('\n');
  }

  function secOpen(id: string): boolean {
    return !state.fold[id];
  }

  function sec(id: string, head: string, bodyHtml: string): string {
    return `<section class="sec ${secOpen(id) ? '' : 'fold'}" data-sec="${esc(id)}">
      <div class="h" data-foldhit="${esc(id)}">${head}<i class="arrow" aria-hidden="true"></i></div>
      <div class="c">${bodyHtml}</div>
    </section>`;
  }

  function optionBar(args: {
    nameAttr: string;
    nameValue: string;
    placeholder: string;
    selectAttr: string;
    options: string;
    saveAct: string;
    delAct: string;
    extra?: string;
    noteAttr?: string;
    noteValue?: string;
    notePlaceholder?: string;
    /** The caret opens this action (a popup) instead of the native list. */
    popAct?: string;
    /** What 저장 · 삭제 say when it must be plain where they write (a character: the roster, not this shot). */
    saveLabel?: string;
    delLabel?: string;
  }): string {
    return `<div class="optstack">
      <div class="optbar">
        <div class="optcombo">
          <input type="text" ${args.nameAttr} value="${esc(args.nameValue)}" placeholder="${esc(args.placeholder)}" />
          <div class="optcaret"><span>▾</span>${args.popAct
            ? `<button type="button" data-act="${esc(args.popAct)}" aria-label="목록 열기"></button>`
            : `<select ${args.selectAttr}>${args.options}</select>`}</div>
        </div>
        <button class="btn sm" data-act="${esc(args.saveAct)}" type="button">${esc(args.saveLabel || '저장')}</button>
        <button class="btn sm warn" data-act="${esc(args.delAct)}" type="button">${esc(args.delLabel || '삭제')}</button>
        ${args.extra || ''}
      </div>
      ${args.noteAttr
        ? `<input class="optnote" type="text" ${args.noteAttr} value="${esc(args.noteValue || '')}" placeholder="${esc(args.notePlaceholder || '언제 쓸지')}" />`
        : ''}
    </div>`;
  }

  /**
   * The preset list as image tiles, the name inside each image at the bottom: a long
   * list of similar names is easier to pick by sight. A preset without a look image
   * keeps the tile, empty above its name.
   */
  function styleTiles(): string {
    const current = state.main.presetId;
    const tiles = namedStyle(stylePresets).map((p) => {
      const id = cleanText(p.id, 120), name = cleanText(p.name, 200) || '이름 없음';
      const raw = typeof p.look_preview_url === 'string' ? p.look_preview_url : '';
      const thumb = /^(?:data:image\/|blob:|https?:)/.test(raw) ? raw : '';
      return `<button class="stile${id === current ? ' on' : ''}" data-style-pick="${esc(id)}" type="button" title="${esc(name)}">`
        + `${thumb ? `<img src="${esc(thumb)}" alt="" loading="lazy" />` : '<i class="noimg"></i>'}<span><b>${esc(name)}</b></span></button>`;
    }).join('');
    return `<div class="stiles"><button class="stile add${current ? '' : ' on'}" data-style-pick="__add__" type="button"><i class="noimg">＋</i><span><b>추가</b></span></button>${tiles}</div>`;
  }

  /** Opens under the name box, like the list it replaces. Picking, the backdrop or Esc closes it. */
  function openStylePop(): void {
    closeStylePop();
    const combo = $<HTMLElement>('#panel .optcombo');
    const pop = document.createElement('div');
    pop.className = 'spop';
    pop.id = 'stylePop';
    pop.innerHTML = `<div class="spop-card" role="dialog" aria-label="이미지 프리셋">${styleTiles()}</div>`;
    root.append(pop);
    const card = pop.firstElementChild as HTMLElement;
    const place = () => {
      const r = combo?.getBoundingClientRect();
      const width = Math.min(window.innerWidth - 16, Math.max(r?.width || 0, 380));
      card.style.width = width + 'px';
      card.style.left = Math.max(8, Math.min((r?.left ?? 8), window.innerWidth - width - 8)) + 'px';
      card.style.top = Math.min((r?.bottom ?? 60) + 6, window.innerHeight - 160) + 'px';
      card.style.maxHeight = Math.max(160, window.innerHeight - ((r?.bottom ?? 60) + 6) - 12) + 'px';
    };
    const showPicked = () => card.querySelector<HTMLElement>('.stile.on')?.scrollIntoView({ block: 'nearest' });
    place();
    showPicked();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); closeStylePop(); } };
    document.addEventListener('keydown', onKey, true);
    popCleanup = () => document.removeEventListener('keydown', onKey, true);
    // Look images are read on demand; tiles fill in when they land.
    void hydrateStyleLooks().then((changed) => {
      if (!changed || !pop.isConnected) return;
      card.innerHTML = styleTiles();
      showPicked();
    });
  }

  let popCleanup: (() => void) | null = null;
  function closeStylePop(): void {
    popCleanup?.(); popCleanup = null;
    root.querySelector('#stylePop')?.remove();
  }

  async function hydrateStyleLooks(): Promise<boolean> {
    const native = (globalThis as { __INLAY_NATIVE__?: { hydrateSettingsPreviews?: (tab: string) => Promise<boolean> } }).__INLAY_NATIVE__;
    try { await native?.hydrateSettingsPreviews?.('style_presets'); } catch { return false; }
    if (!namedStyle(stylePresets).some((p) => cleanText(p.look_hash, 80) && !p.look_preview_url)) return false;
    const fresh = asRecord(asRecord(await loadSettings().catch(() => ({}))).card).presets;
    if (!Array.isArray(fresh)) return false;
    let changed = false;
    for (const row of stylePresets) {
      const hit = fresh.find((p) => cleanText(asRecord(p).id, 120) === cleanText(row.id, 120));
      const url = hit ? asRecord(hit).look_preview_url : undefined;
      if (typeof url === 'string' && url && url !== row.look_preview_url) { row.look_preview_url = url; changed = true; }
    }
    return changed;
  }

  function optAdd(listHtml: string): string {
    return `<option value="__add__">＋ 추가</option>${listHtml}`;
  }

  function genSettings(): string {
    const g = state.gen;
    const ratio = `${g.w}x${g.h}`;
    const preset = Object.entries(NAI_SIZE_PRESETS).find(([, sizes]) => sizes.some(([w,h]) => w === g.w && h === g.h))?.[0] || 'Custom';
    const sizes = NAI_SIZE_PRESETS[preset as keyof typeof NAI_SIZE_PRESETS] || NAI_SIZE_PRESETS.Normal;
    const v5Full = studioUsesV5Full(state);
    const medium = v5Full && g.effort === 'medium';
    return `<div class="seg">
        ${MODELS.filter(([v]) => v).map(([v, t]) => (
          `<button class="${g.model === v ? 'on' : ''}" data-model="${esc(v)}" type="button">${esc(t)}</button>`
        )).join('')}
        <button class="${g.model === '' ? 'on' : ''}" data-model="" type="button">이미지 값</button>
      </div>
      <div class="inline"><label class="k">해상도<select data-resolution-preset aria-label="해상도 프리셋">${opts([...Object.keys(NAI_SIZE_PRESETS), 'Custom'].map(v => [v, v === 'Custom' ? '직접 입력' : v] as [string,string]), preset)}</select></label></div>
      <div class="seg">${sizes.map(([w,h], i) => `<button class="${ratio === `${w}x${h}` ? 'on' : ''}" data-size="${w}x${h}" type="button">${['가로','세로','정사각'][i]}</button>`).join('')}</div>
      <div class="inline">
        <input type="number" data-g="w" value="${esc(g.w)}" />
        <span class="hint">×</span>
        <input type="number" data-g="h" value="${esc(g.h)}" />
      </div>
      <div class="g3">
        <label class="k">steps<input type="number" data-g="steps" value="${esc(medium ? 14 : g.steps)}" placeholder="이미지" ${medium ? 'disabled title="Medium은 14 Steps 고정"' : ''} /></label>
        <label class="k">cfg<input type="number" step="0.1" data-g="cfg" value="${esc(g.cfg)}" /></label>
        <label class="k">rescale<input type="number" step="0.1" data-g="rescale" value="${esc(medium ? 0 : g.rescale)}" ${medium ? 'disabled title="Medium은 CFG rescale 미사용"' : ''} /></label>
      </div>
      <div class="inline seed-row">
        <button class="btn sm ${g.seedLock ? 'on' : ''}" data-act="seedLock" type="button">고정 ${g.seedLock ? '켬' : '끔'}</button>
        <input type="text" data-g="seed" value="${esc(g.seed)}" placeholder="시드" aria-label="시드" />
        ${v5Full ? `<select data-g="effort" aria-label="Effort" title="Effort · Medium: 14 Steps, Euler Ancestral 고정 · 부정 프롬프트·CFG rescale 미사용">${opts([['high', 'High'], ['medium', 'Medium']], g.effort)}</select>` : ''}
      </div>
      <div class="g2">
        <label class="k">샘플러<select data-g="sampler" ${medium ? 'disabled title="Medium은 Euler Ancestral 고정"' : ''}>${opts(SAMPLERS, medium ? 'k_euler_ancestral' : g.sampler)}</select></label>
        <label class="k">스케줄<select data-g="scheduler">${opts(SCHEDULERS, g.scheduler)}</select></label>
      </div>
      <button class="quota" data-act="quotaRefresh" type="button">${esc(quotaLabel)}${
        quotaFill >= 0
          ? `<span class="qbar"><i style="width:${Math.max(0, Math.min(100, quotaFill))}%"></i></span>`
          : ''
      }</button>`;
  }

  function panelMain(): string {
    const m = state.main;
    const negPane = m.presetPane === 'neg';
    return [
      sec('preset',
        `<span class="name">스타일</span>
        ${metaLoading ? '<span class="metaload" role="status"><i aria-hidden="true"></i>메타 불러오는 중…</span>' : ''}`,
        `${optionBar({
          nameAttr: 'data-m="presetName"',
          nameValue: m.presetName,
          placeholder: '스타일 이름',
          selectAttr: 'data-opt="style"',
          options: optAdd(namedStyle(stylePresets).map((p) => {
            const id = cleanText(p.id, 120);
            return `<option value="${esc(id)}"${id === m.presetId ? ' selected' : ''}>${esc(cleanText(p.name, 200))}</option>`;
          }).join('')),
          saveAct: 'styleSave',
          delAct: 'styleDel',
          popAct: 'stylePop',
        })}
        <div class="seg">
          <button class="${negPane ? '' : 'on'}" data-act="presetPos" type="button">앞에 붙는 태그</button>
          <button class="${negPane ? 'on' : ''}" data-act="presetNeg" type="button">네거티브</button>
        </div>
        ${negPane
          ? `<textarea class="t big" data-m="neg" placeholder="이 그림에서 빼고 싶은 것 (네거티브).">${esc(m.neg)}</textarea>`
          : `<textarea class="t big" data-m="presetPrompt" placeholder="이 스타일이 맨 앞에 붙이는 태그.">${esc(m.presetPrompt)}</textarea>`}
        <div class="inline personrow">
          <span class="k">인원 태그 (2girls …)</span>
          <span class="grow"></span>
          <button class="btn sm ${m.autoPerson ? 'on' : ''}" data-act="autoPerson" type="button">${m.autoPerson ? '켬' : '끔'}</button>
        </div>
        ${m.autoPerson ? `<div class="g2">
          <label class="k">어떻게<select data-m="personMode">${opts(PERSON_MODES.filter(([v]) => v !== 'off' || m.personMode === 'off'), m.personMode)}</select></label>
          <label class="k">강조<select data-m="personWeight">${opts(WEIGHTS, m.personWeight)}</select></label>
        </div>
        <label class="chk"><input type="checkbox" data-m="personSolo" ${m.personSolo ? 'checked' : ''}/> 1명이면 solo</label>` : ''}`,
      ),
      sec('post', `<span class="name">장면 태그</span>`,
        `<textarea class="t big" data-m="post" placeholder="장면·구도·배경. 프리셋에 없는 것들.">${esc(m.post)}</textarea>`),
      sec('gset', `<span class="name">설정</span>`, genSettings()),
    ].join('');
  }

  function panelLlm(): string {
    const l = state.llm;
    return [
      sec('llm',
        `<span class="name">말로 고치기</span>
        <span class="grow"></span>
        <button class="btn sm" data-act="llmExport" type="button">내보내기</button>
        <button class="btn sm" data-act="llmImport" type="button">가져오기</button>`,
        `${optionBar({
          nameAttr: 'data-l="presetName"',
          nameValue: l.presetName,
          placeholder: '자주 쓰는 말 이름',
          selectAttr: 'data-opt="llm"',
          options: optAdd(namedCmd(commandPresets).map((p) => (
            `<option value="${esc(p.id)}"${p.id === l.presetId ? ' selected' : ''}>${esc(p.name)}</option>`
          )).join('')),
          saveAct: 'llmSave',
          delAct: 'llmDel',
        })}
        <label class="k">어떻게 고칠까
          <textarea class="t big" data-l="cmd" placeholder="예: 옷만 교복으로 바꾸고 구도는 그대로.">${esc(l.cmd)}</textarea>
        </label>
        <label class="k">꼭 지킬 것
          <textarea class="t" data-l="cmdPost" placeholder="예: 인원수는 그대로.">${esc(l.cmdPost)}</textarea>
        </label>
        <button class="btn on" data-act="llmRun" type="button">태그 고쳐 받기</button>
        <p class="hint">글 모델이 태그 칸만 고쳐요. 그림은 그리지 않아요. 고친 뒤 「생성」을 누르면 그려요.</p>`,
      ),
      sec('llmPeek', `<span class="name">조립 미리보기</span>`,
        `<pre class="pre" id="assembledLlm">${esc(assembleText())}</pre>`),
    ].join('');
  }

  function panelChar(tabId: string): string {
    const c = liveChar(tabId);
    if (!c) return `<p class="hint">없는 칸입니다.</p>`;
    const tab = state.tabs.find((t) => t.id === tabId);
    const stored = rosterById(c.rosterId) || (c.charName ? resolveCharacter(c.charName, roster) : null);
    const costumes = costumesOf(stored).filter((x) => x.name);
    const costume = costumes.find((x) => x.name === (c.costume || c.costumeName))
      || { name: c.costumeName || '', attire: c.costumeTags || '', note: c.costumeNote || '', accessories: '' };
    const coordBody = state.coordMode === 'ai'
      ? `<p class="hint">AI 좌표. 생성할 때 NAI API에 AI choice를 넣습니다. 그림 위 점은 좌표보기에서만 나옵니다.</p>`
      : `<div class="g2">
          <label class="k">x<input type="number" step="0.05" min="0" max="1" data-c="x" data-tab="${esc(tabId)}" value="${c.x.toFixed(2)}"/></label>
          <label class="k">y<input type="number" step="0.05" min="0" max="1" data-c="y" data-tab="${esc(tabId)}" value="${c.y.toFixed(2)}"/></label>
        </div>
        <p class="hint">${state.coordVisible ? '그림 위 C1~C6를 끌어서 옮겨도 됩니다.' : '점·격자는 숨겼습니다. 숫자는 그대로 생성에 넣습니다.'}</p>`;

    // Two different things were both called 삭제 here. This tab is one person of THIS SHOT: 이 샷에서 빼기 takes the
    // tab away and nothing else. The row under it is the registered character (설정 › 캐릭터) the tab is filled from:
    // its 저장 · 삭제 write to that list, for every chat, and say so.
    return [
      `<section class="sec">
        <div class="slot"><b>${esc(tab?.label || 'C')}</b><span class="grow">이 샷의 인물</span><button class="btn sm warn" id="tabDelete" type="button" title="이 샷에서만 빼요. 캐릭터 목록에는 그대로 있어요.">이 샷에서 빼기</button></div>
        <div class="c">
          <label class="k">등록된 캐릭터 (캐릭터 목록)</label>
          ${optionBar({
            nameAttr: `data-c="charName" data-tab="${esc(tabId)}"`,
            nameValue: stored?.name || c.charName || '',
            placeholder: '캐릭터 이름',
            selectAttr: `data-opt="char" data-tab="${esc(tabId)}"`,
            options: optAdd(roster.filter((x) => cleanText(x.id, 80) || cleanText(x.name, 200)).map((x) => {
              const id = cleanText(x.id || x.name, 80);
              return `<option value="${esc(id)}"${id === c.rosterId || cleanText(x.name, 200) === c.charName ? ' selected' : ''}>${esc(x.name || id)}</option>`;
            }).join('')),
            saveAct: 'charSave',
            delAct: 'charDel',
            saveLabel: '목록에 저장',
            delLabel: '목록에서 삭제',
          })}
          <p class="hint">「목록에 저장 · 목록에서 삭제」는 캐릭터 목록 자체를 바꿔요. 이 샷에서만 빼려면 위의 「이 샷에서 빼기」.</p>
        </div>
      </section>`,
      sec('ap', `<span class="name">외모</span><span class="hint">강조</span><textarea class="t wnum" rows="1" inputmode="decimal" data-c="appearanceWeight" data-tab="${esc(tabId)}" aria-label="외모 태그 강조">${normalizeCharacterWeight(c.appearanceWeight)}</textarea><button class="btn sm ${c.halfWeight ? 'on' : ''}" data-act="charHalfWeight" type="button" aria-pressed="${c.halfWeight === true}" title="외모 태그의 원래 강조를 빼고 적은 값으로 감싸요">약화</button>`,
        `<textarea class="t big" data-c="tags" data-tab="${esc(tabId)}" placeholder="1girl, long hair, blue eyes …">${esc(c.tags)}</textarea>`),
      sec('po', `<span class="name">이 그림에서만 (표정 · 동작)</span>`,
        `<textarea class="t" data-c="post" data-tab="${esc(tabId)}" placeholder="이 샷에서만 더할 것. 표정·상태 같은 것.">${esc(c.post)}</textarea>
         <label class="k">네거티브
          <textarea class="t" data-c="uc" data-tab="${esc(tabId)}" style="min-height:56px">${esc(c.uc)}</textarea>
         </label>`),
      sec('costume',
        `<span class="name">코스튬</span><select class="t" data-c="wearState" data-tab="${esc(tabId)}" aria-label="옷 상태">${opts([
          ['clothed', '입음'], ['top_torn', '위 찢어짐'], ['bottom_torn', '아래 찢어짐'], ['torn', '위아래 찢어짐'],
          // Only someone the guard lets undress is offered more (nudeForbidden; applyStudioWearState holds to it too).
          ...(nudeForbidden(stored) ? [] : [
            ['top_half', '위 풀어짐'], ['bottom_half', '아래 풀어짐'], ['half', '위아래 풀어짐'],
            ['top_torn_bottom_half', '위 찢어짐 · 아래 풀어짐'], ['top_half_bottom_torn', '위 풀어짐 · 아래 찢어짐'],
            ['top_torn_bottomless', '위 찢어짐 · 아래 벗음'], ['topless_bottom_torn', '위 벗음 · 아래 찢어짐'],
            ['topless', '위 벗음'], ['bottomless', '아래 벗음'],
            ['topless_bottom_half', '위 벗음 · 아래 풀어짐'], ['top_half_bottomless', '위 풀어짐 · 아래 벗음'], ['completely', '다 벗음'],
          ] as Array<[string, string]>),
        ] as Array<[string, string]>, c.wearState || 'clothed')}</select>`,
        `${optionBar({
          nameAttr: `data-c="costumeName" data-tab="${esc(tabId)}"`,
          nameValue: c.costumeName || costume.name || '',
          placeholder: '코스튬 이름',
          selectAttr: `data-opt="costume" data-tab="${esc(tabId)}"`,
          options: optAdd(costumes.map((x, i) => (
            `<option value="${esc(x.name)}"${x.name === (c.costume || costume.name) ? ' selected' : ''}>${esc(x.name)}[${i}]${x.note ? ` · ${esc(x.note)}` : ''}</option>`
          )).join('')),
          saveAct: 'costumeSave',
          delAct: 'costumeDel',
          noteAttr: `data-c="costumeNote" data-tab="${esc(tabId)}"`,
          noteValue: c.costumeNote || costume.note || '',
          notePlaceholder: '언제 쓸지 · 예: 수영장',
          extra: `<button class="btn sm" data-act="costumeDefault" type="button">기본값으로</button>`,
        })}
        <div class="g2 costume-fields">
          <label class="k">상의<textarea class="t" data-c="costumeTags" data-tab="${esc(tabId)}" placeholder="school uniform, blue tie …">${esc(c.costumeTags)}</textarea></label>
          <label class="k">하의<textarea class="t" data-c="costumeBottoms" data-tab="${esc(tabId)}" placeholder="pleated skirt, jeans …">${esc(c.costumeBottoms)}</textarea></label>
        </div>
        <label class="chk"><input type="checkbox" data-c="lock" data-tab="${esc(tabId)}" ${c.lock ? 'checked' : ''}/> 룩 고정</label>`,
      ),
      sec('xy', `<span class="name">좌표</span>`, coordBody),
      sec('gs', `<span class="name">설정</span>`, genSettings()),
    ].join('');
  }

  function tabBtn(t: StudioTab): string {
    const on = state.active === t.id ? 'on' : '';
    const label = TAB_NAMES[t.id] || t.label;
    const lab = `<span class="lab">${esc(label)}</span>`;
    return `<button class="whotab ${on}" data-tab="${esc(t.id)}" type="button" title="${esc(label)}">${lab}</button>`;
  }

  function renderTabs(): void {
    const bar = $('#tabsBar');
    const charBar = $('#charTabsBar');
    const remove = $('#tabDelete') as HTMLButtonElement | null;
    const pick = $('#charPick') as HTMLSelectElement | null;
    if (!bar || !charBar) return;
    // 말로 고치기 is not a part of the shot like 장면 and the people, so it is a tool beside 연속생성, not a tab.
    const mains = state.tabs.filter((t) => t.kind === 'main');
    const chars = state.tabs.filter((t) => t.kind === 'char');
    bar.innerHTML = mains.map(tabBtn).join('');
    root.querySelectorAll('[data-act="talk"]').forEach((b) => b.classList.toggle('on', state.active === 'llm'));
    charBar.innerHTML = chars.map(tabBtn).join('');
    if (remove) remove.disabled = !chars.some((t) => t.id === state.active);
    if (pick) {
      const pairs: Array<[string, string]> = [['', '등록된 캐릭터에서…'], ...roster
        .filter((r) => cleanText(r.id, 80) || cleanText(r.name, 200))
        .map((r): [string, string] => [cleanText(r.id || r.name, 80), cleanText(r.name, 200) || cleanText(r.id, 80)])];
      pick.innerHTML = opts(pairs, '');
    }
  }

  function renderPanel(): void {
    const t = state.tabs.find((x) => x.id === state.active) || state.tabs[0];
    const hostEl = $('#panel') as HTMLElement | null;
    if (!hostEl || !t) return;
    replacePanel(hostEl, t.kind, t.kind === 'main' ? panelMain() : t.kind === 'llm' ? panelLlm() : panelChar(t.id));
  }

  function renderHistory(): void {
    const count = $('#hcount');
    const grid = $('#hgrid');
    if (count) count.textContent = String(state.history.length);
    if (!grid) return;
    grid.replaceChildren();
    state.history.forEach((h, i) => {
      const el = document.createElement('div');
      el.className = `hitem${state.historySel === i ? ' on' : ''}`;
      el.dataset.h = String(i);
      const img = document.createElement('img');
      img.alt = '';
      img.src = h.url;
      const b = document.createElement('b');
      b.textContent = [h.id?.match(/_([rs]\d+)$/)?.[1] || (h.id ? '원본' : ''), h.seed ? `seed ${h.seed}` : ''].filter(Boolean).join(' · ');
      el.append(img, b);
      if (metaLoading && state.historySel === i) el.classList.add('loading');
      if (h.id) {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'hdel';
        del.dataset.hdel = String(i);
        del.title = '삭제';
        del.setAttribute('aria-label', '이 이미지를 히스토리에서 삭제');
        del.textContent = '✕';
        el.append(del);
      }
      grid.append(el);
    });
  }

  function renderPeek(): void {
    const text = assembleText();
    const overlay = $('#assembled');
    if (overlay) overlay.textContent = text;
    const side = $('#assembledLlm');
    if (side) side.textContent = text;
    $('#peek')?.classList.toggle('on', state.peek);
    $$('[data-act=peek]').forEach((b) => b.classList.toggle('on', state.peek));
  }

  function renderDots(): void {
    const manual = state.coordMode === 'manual';
    const show = manual && state.coordVisible;
    dotsEl.classList.toggle('hide', !show);
    dotsEl.classList.toggle('grid', show);
    if (show) {
      dotsEl.replaceChildren();
      for (const c of charList(state)) {
        const el = document.createElement('div');
        el.className = ['dot', state.selChar === c.tab.id ? 'sel' : ''].filter(Boolean).join(' ');
        el.setAttribute('role', 'button');
        // Whose slot it is, under its number, when it is linked to someone: C1 alone says nothing on a busy picture.
        const name = linkedName(c.tab.id);
        el.setAttribute('aria-label', name ? `C${c.i + 1} ${name}` : `C${c.i + 1}`);
        el.dataset.dot = c.tab.id;
        el.dataset.label = `C${c.i + 1}`;
        if (name) {
          const who = document.createElement('span');
          who.className = 'dot-name';
          who.textContent = clipLabel(name);
          el.append(who);
        }
        el.draggable = false;
        el.style.left = `${c.x * 100}%`;
        el.style.top = `${c.y * 100}%`;
        dotsEl.append(el);
      }
    } else {
      dotsEl.replaceChildren();
    }
    const coord = $('#coord');
    if (coord) {
      if (!manual) {
        coord.textContent = 'NAI AI choice';
      } else {
        const c = charList(state).find((x) => x.tab.id === state.selChar);
        coord.textContent = c ? `${c.x.toFixed(2)}, ${c.y.toFixed(2)}` : '—';
      }
    }
    $$('[data-act=auto]').forEach((b) => b.classList.toggle('on', state.coordMode === 'ai'));
    $$('[data-act=grid]').forEach((b) => {
      b.classList.toggle('on', manual && state.coordVisible);
      b.classList.toggle('ok', manual && !state.coordVisible);
    });
    $$('[data-act=history]').forEach((b) => b.classList.toggle('on', !rightEl.classList.contains('collapsed')));
    $$('[data-act=peek]').forEach((b) => b.classList.toggle('on', state.peek));
  }

  function syncLeftFold(): void {
    leftEl.classList.toggle('collapsed', state.leftFold);
    const bar = $('#leftFold');
    if (bar) bar.textContent = state.leftFold ? '▲' : '▼';
    const hL = $('#hL');
    if (hL) hL.textContent = state.leftFold ? '▶' : '◀';
  }

  function syncRightFold(): void {
    rightEl.classList.toggle('collapsed', state.rightFold);
    const hR = $('#hR');
    if (hR) hR.textContent = state.rightFold ? '◀' : '▶';
    const close = $('#hClose');
    if (close) close.textContent = '닫기';
  }

  function renderAll(): void {
    const sub = $('#sub');
    if (sub) sub.textContent = state.cardId || '';
    renderTabs();
    renderPanel();
    renderDots();
    renderPeek();
    renderHistory();
    syncLeftFold();
    syncRightFold();
  }

  function canDragCoords(): boolean {
    return state.coordMode === 'manual' && state.coordVisible;
  }

  function dragDot(el: HTMLElement, e: PointerEvent): void {
    const tabId = el.dataset.dot || '';
    const c = liveChar(tabId);
    if (!c) return;
    const pid = e.pointerId;
    state.selChar = tabId;
    dragging = true;
    root.classList.add('is-dragging');
    e.stopPropagation();
    e.preventDefault();
    document.getSelection()?.removeAllRanges();
    try { el.setPointerCapture(pid); } catch { /* capture is optional */ }
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return;
      ev.preventDefault();
      const r = dotsEl.getBoundingClientRect();
      if (!r.width || !r.height) return;
      c.x = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
      c.y = Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height));
      el.style.left = `${c.x * 100}%`;
      el.style.top = `${c.y * 100}%`;
      const coord = $('#coord');
      if (coord) coord.textContent = `${c.x.toFixed(2)}, ${c.y.toFixed(2)}`;
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return;
      c.x = Math.round(c.x * 10) / 10;
      c.y = Math.round(c.y * 10) / 10;
      el.style.left = `${c.x * 100}%`;
      el.style.top = `${c.y * 100}%`;
      const coord = $('#coord');
      if (coord) coord.textContent = `${c.x.toFixed(2)}, ${c.y.toFixed(2)}`;
      try { el.releasePointerCapture(pid); } catch { /* already released */ }
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      root.classList.remove('is-dragging');
      window.setTimeout(() => { dragging = false; }, 0);
      renderPeek();
      renderPanel();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    move(e);
  }

  function applyStylePreset(p: StyleRow): void {
    state.main.presetId = cleanText(p.id, 120);
    state.main.presetName = cleanText(p.name, 200);
    state.main.presetPrompt = cleanText(p.positive, 8000);
    state.main.neg = cleanText(p.negative, 8000);
    // The preset's model and settings come with it; a field it leaves empty keeps the
    // current value (that preset follows the model settings there).
    state.gen.model = p.model_family === 'v5' ? 'nai-diffusion-5-full' : 'nai-diffusion-4-5-full';
    const num = (value: unknown) => value == null || value === '' ? NaN : Number(value);
    const cfg = num(p.cfg_scale), rescale = num(p.cfg_rescale), steps = num(p.steps);
    if (Number.isFinite(cfg)) state.gen.cfg = cfg;
    if (Number.isFinite(rescale)) state.gen.rescale = rescale;
    if (Number.isFinite(steps) && steps > 0) state.gen.steps = String(Math.floor(steps));
    if (cleanText(p.sampler, 80)) state.gen.sampler = cleanText(p.sampler, 80);
    if (cleanText(p.scheduler, 80)) state.gen.scheduler = cleanText(p.scheduler, 80);
    renderPanel();
    renderPeek();
  }

  function applyLlmPreset(p: CmdRow): void {
    state.llm.presetId = p.id;
    state.llm.presetName = p.name;
    state.llm.cmd = p.cmd;
    state.llm.cmdPost = p.cmd_post;
    renderPanel();
  }

  async function saveStylePreset(): Promise<void> {
    const name = cleanText(state.main.presetName, 200);
    if (!name) return toast('프리셋 이름을 적어 주세요.');
    if (!await askYesNo(`「${name}」 스타일을 저장할까요?`)) return;
    const cur = styleById(state.main.presetId);
    if (cur && cleanText(cur.id, 120)) {
      cur.name = name;
      cur.positive = state.main.presetPrompt;
      cur.negative = state.main.neg;
    } else {
      const id = nextId('p');
      stylePresets.push({ id, name, positive: state.main.presetPrompt, negative: state.main.neg });
      state.main.presetId = id;
      state.main.presetName = name;
    }
    try {
      await persistCard({ presets: stylePresets });
      toast('스타일을 저장했습니다.');
    } catch (err) {
      toast(String((err as Error).message || err));
    }
    renderPanel();
  }

  /**
   * ＋ 추가: a new preset from what is on screen: the name in the box, this 선행 and
   * negative, the current settings, and the picture shown as its look image. A name
   * left as the picked preset's own gets a number, so the two stay apart.
   */
  async function addStylePresetFromImage(): Promise<void> {
    const picked = styleById(state.main.presetId);
    let name = cleanText(state.main.presetName, 200) || '새 프리셋';
    if (stylePresets.some((p) => cleanText(p.name, 200) === name)) {
      let n = 2;
      while (stylePresets.some((p) => cleanText(p.name, 200) === `${name} ${n}`)) n++;
      name = `${name} ${n}`;
    }
    if (!await askYesNo(`「${name}」 프리셋을 새로 만들까요? 지금 앞에 붙는 태그와 설정, 이 그림으로 만들어요.`)) return;
    const id = nextId('p');
    const v5 = state.gen.model ? state.gen.model.includes('diffusion-5') : picked?.model_family === 'v5';
    const steps = Math.floor(Number(state.gen.steps));
    const row: StyleRow = {
      id, name, positive: state.main.presetPrompt, negative: state.main.neg, model_family: v5 ? 'v5' : 'v4',
      cfg_scale: state.gen.cfg, cfg_rescale: state.gen.rescale,
      ...(Number.isFinite(steps) && steps > 0 ? { steps } : {}),
      ...(state.gen.sampler ? { sampler: state.gen.sampler } : {}),
      ...(state.gen.scheduler ? { scheduler: state.gen.scheduler } : {}),
    };
    stylePresets.push(row);
    state.main.presetId = id;
    state.main.presetName = name;
    renderPanel();
    try {
      await persistCard({ presets: stylePresets });
      const image = await imageDataUrl(state.imageUrl);
      if (image) {
        const look = await studioPost('/v1/presets/look', { preset_id: id, image_b64: image });
        // Kept on the row: the next preset save sends the whole list back.
        if (cleanText(look.look_hash, 80)) row.look_hash = cleanText(look.look_hash, 80);
        if (typeof look.preview_url === 'string' && look.preview_url) row.look_preview_url = look.preview_url;
      }
      toast(image ? `「${name}」 프리셋을 이 이미지로 만들었습니다.` : `「${name}」 프리셋을 만들었습니다. 이미지는 넣지 못했습니다.`);
    } catch (err) {
      toast(String((err as Error).message || err));
    }
  }

  async function imageDataUrl(url: string): Promise<string> {
    if (!url) return '';
    if (/^data:image\//.test(url)) return url;
    try {
      const blob = await (await fetch(url)).blob();
      return await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(blob);
      });
    } catch { return ''; }
  }

  async function deleteStylePreset(): Promise<void> {
    const cur = styleById(state.main.presetId);
    if (!cur || !cleanText(cur.id, 120)) return toast('고른 프리셋이 없습니다.');
    if (!await askYesNo(`「${cleanText(cur.name, 200)}」 프리셋을 삭제할까요?`)) return;
    stylePresets = stylePresets.filter((p) => cleanText(p.id, 120) !== cleanText(cur.id, 120));
    state.main.presetId = '';
    state.main.presetName = '';
    try {
      await persistCard({ presets: stylePresets });
      toast('스타일을 지웠습니다.');
    } catch (err) {
      toast(String((err as Error).message || err));
    }
    renderPanel();
  }

  async function saveLlmPreset(): Promise<void> {
    const name = cleanText(state.llm.presetName, 200);
    if (!name) return toast('명령 프리셋 이름을 적어 주세요.');
    if (!await askYesNo(`「${name}」 명령 프리셋을 저장할까요?`)) return;
    const cur = cmdById(state.llm.presetId);
    if (cur && cur.id) {
      cur.name = name;
      cur.cmd = state.llm.cmd;
      cur.cmd_post = state.llm.cmdPost;
    } else {
      const id = nextId('l');
      commandPresets.push({ id, name, cmd: state.llm.cmd, cmd_post: state.llm.cmdPost });
      state.llm.presetId = id;
      state.llm.presetName = name;
    }
    try {
      await persistCard({ command_presets: commandPresets });
      toast('명령 프리셋을 저장했습니다.');
    } catch (err) {
      toast(String((err as Error).message || err));
    }
    renderPanel();
  }

  async function deleteLlmPreset(): Promise<void> {
    const cur = cmdById(state.llm.presetId);
    if (!cur?.id) return toast('고른 명령 프리셋이 없습니다.');
    if (!await askYesNo(`「${cur.name}」 명령 프리셋을 삭제할까요?`)) return;
    commandPresets = commandPresets.filter((p) => p.id !== cur.id);
    state.llm.presetId = '';
    state.llm.presetName = '';
    try {
      await persistCard({ command_presets: commandPresets });
      toast('명령 프리셋을 지웠습니다.');
    } catch (err) {
      toast(String((err as Error).message || err));
    }
    renderPanel();
  }

  function exportLlmPresets(): void {
    const list = namedCmd(commandPresets).map((p) => ({
      id: p.id, name: p.name, cmd: p.cmd, cmd_post: p.cmd_post,
    }));
    if (!list.length) return toast('내보낼 명령 프리셋이 없습니다.');
    const blob = new Blob([shareableJson({ kind: 'inlay-llm-presets', presets: list })], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'llm-presets.json';
    a.click();
    URL.revokeObjectURL(a.href);
    toast(`${list.length}개 명령 프리셋을 내보냈습니다.`);
  }

  function importLlmPresets(): void {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'application/json,.json';
    inp.addEventListener('change', async () => {
      const f = inp.files?.[0];
      if (!f) return;
      let data: unknown;
      try { data = JSON.parse(await f.text()); }
      catch { return toast('JSON을 읽지 못했습니다.'); }
      const recData = asRecord(data);
      const raw = Array.isArray(data) ? data : recData.presets;
      if (!Array.isArray(raw)) return toast('명령 프리셋 목록이 없습니다.');
      let n = 0;
      for (const row of raw) {
        const item = asRecord(row);
        const name = cleanText(item.name, 200);
        if (!name) continue;
        const cmd = cleanText(item.cmd || item.instruction, 4000);
        const cmdPost = cleanText(item.cmd_post || item.cmdPost, 2000);
        const hit = namedCmd(commandPresets).find((p) => p.name === name);
        if (hit) {
          hit.cmd = cmd;
          hit.cmd_post = cmdPost;
        } else {
          commandPresets.push({ id: nextId('l'), name, cmd, cmd_post: cmdPost });
        }
        n += 1;
      }
      if (!n) return toast('가져온 명령 프리셋이 없습니다.');
      try {
        await persistCard({ command_presets: commandPresets });
        toast(`${n}개 명령 프리셋을 가져왔습니다.`);
      } catch (err) {
        toast(String((err as Error).message || err));
      }
      renderPanel();
    });
    inp.click();
  }

  async function persistCharacter(row: Record<string, unknown>): Promise<Record<string, unknown>> {
    const global = rowIsGlobal(row as CharacterInput);
    const res = await saveCharacter({
      session_id: state.sessionId,
      character_id: state.characterId,
      scope: global ? '__global__' : (state.sessionId || '__global__'),
      character: row,
      stamp_card_id: state.cardId,
    });
    if (res.ok === false) throw new Error(errMsg(res, '캐릭터를 저장하지 못했습니다.'));
    await refreshRoster(res);
    return res;
  }

  async function saveChar(): Promise<void> {
    const id = activeCharId();
    const c = liveChar(id);
    if (!c) return;
    const stored = rosterById(c.rosterId) || (c.charName ? resolveCharacter(c.charName, roster) : null);
    const name = cleanText(c.charName || stored?.name, 200);
    if (!name) return toast('캐릭터 이름을 적어 주세요.');
    if (!await askYesNo(`「${name}」 캐릭터를 캐릭터 목록에 저장할까요?`)) return;
    const costumes = costumesOf(stored);
    try {
      await persistCharacter({
        ...asRecord(stored),
        id: stored?.id || c.rosterId || undefined,
        name,
        appearance: c.tags,
        costumes: costumes.length ? costumes : [{ name: 'default', attire: '', note: '', accessories: '' }],
      });
      const next = resolveCharacter(name, roster);
      if (next) {
        c.rosterId = cleanText(next.id || next.name, 80);
        c.charName = next.name || name;
      } else {
        c.charName = name;
      }
      relabel();
      toast('캐릭터를 저장했습니다.');
      renderAll();
    } catch (err) {
      toast(String((err as Error).message || err));
    }
  }

  async function deleteChar(): Promise<void> {
    const id = activeCharId();
    const c = liveChar(id);
    const stored = rosterById(c?.rosterId || '') || (c?.charName ? resolveCharacter(c.charName, roster) : null);
    if (!stored?.id && !stored?.name) return toast('고른 캐릭터가 없습니다.');
    if (!await askYesNo(`「${stored.name || stored.id}」 캐릭터를 캐릭터 목록에서 삭제할까요? 모든 그림에서 없어져요. 이 샷에서만 빼려면 「이 샷에서 빼기」를 눌러 주세요.`)) return;
    try {
      if (rowIsGlobal(stored)) {
        const globals = (Array.isArray(rosterPayload.global) ? rosterPayload.global : [])
          .filter((g) => {
            if (!g || typeof g !== 'object') return false;
            const recG = g as CharacterInput;
            return cleanText(recG.id, 80) !== cleanText(stored.id, 80);
          });
        const res = await saveCharacter({ global: globals });
        if (res.ok === false) throw new Error(errMsg(res, '캐릭터를 지우지 못했습니다.'));
        await refreshRoster(res);
      } else {
        const session = (Array.isArray(rosterPayload.characters) ? rosterPayload.characters : [])
          .filter((g) => {
            if (!g || typeof g !== 'object') return false;
            const recG = g as CharacterInput;
            return cleanText(recG.id, 80) !== cleanText(stored.id, 80);
          });
        const res = await saveCharacter({
          session_id: state.sessionId,
          character_id: state.characterId,
          characters: session,
        });
        if (res.ok === false) throw new Error(errMsg(res, '캐릭터를 지우지 못했습니다.'));
        await refreshRoster(res);
      }
      const gone = cleanText(stored.id, 80);
      for (const ch of Object.values(state.chars)) {
        if (cleanText(ch.rosterId, 80) === gone) {
          ch.rosterId = '';
          ch.charName = '';
        }
      }
      relabel();
      toast('캐릭터를 지웠습니다.');
      renderAll();
    } catch (err) {
      toast(String((err as Error).message || err));
    }
  }

  async function saveCostume(): Promise<void> {
    const id = activeCharId();
    const c = liveChar(id);
    const stored = rosterById(c?.rosterId || '') || (c?.charName ? resolveCharacter(c?.charName || '', roster) : null);
    if (!stored?.id && !stored?.name) return toast('먼저 캐릭터를 저장하세요.');
    const name = cleanText(c?.costumeName, 200);
    if (!name || !c) return toast('코스튬 이름을 적어 주세요.');
    if (!await askYesNo(`「${name}」 코스튬을 저장할까요?`)) return;
    const list = costumesOf(stored);
    let slot = list.find((x) => x.name === c.costume);
    if (!slot || !c.costume) {
      slot = { name, attire: c.costumeTags || '', bottoms: c.costumeBottoms || '', note: c.costumeNote || '', accessories: '' };
      list.push(slot);
    } else {
      slot.name = name;
      slot.attire = c.costumeTags || '';
      slot.bottoms = c.costumeBottoms || '';
      slot.note = c.costumeNote || '';
    }
    c.costume = name;
    c.costumeName = name;
    try {
      await persistCharacter({
        ...asRecord(stored),
        id: stored.id,
        name: stored.name,
        costumes: list,
      });
      toast('코스튬을 저장했습니다.');
      renderPanel();
      renderPeek();
    } catch (err) {
      toast(String((err as Error).message || err));
    }
  }

  async function deleteCostume(): Promise<void> {
    const id = activeCharId();
    const c = liveChar(id);
    const stored = rosterById(c?.rosterId || '') || (c?.charName ? resolveCharacter(c?.charName || '', roster) : null);
    if ((!stored?.id && !stored?.name) || !c?.costume) return toast('고른 코스튬이 없습니다.');
    if (!await askYesNo(`「${c.costume}」 코스튬을 삭제할까요?`)) return;
    let list = costumesOf(stored).filter((x) => x.name !== c.costume);
    if (!list.some((x) => x.name)) list = [{ name: 'default', attire: '', note: '', accessories: '' }];
    const next = list.find((x) => x.name);
    c.costume = next?.name || '';
    c.costumeName = next?.name || '';
    c.costumeTags = next?.attire || '';
    c.costumeBottoms = next?.bottoms || '';
    c.costumeNote = next?.note || '';
    try {
      await persistCharacter({
        ...asRecord(stored),
        id: stored.id,
        name: stored.name,
        costumes: list,
      });
      toast('코스튬을 지웠습니다.');
      renderPanel();
      renderPeek();
    } catch (err) {
      toast(String((err as Error).message || err));
    }
  }

  async function costumeDefault(): Promise<void> {
    const id = activeCharId();
    const c = liveChar(id);
    const stored = rosterById(c?.rosterId || '') || (c?.charName ? resolveCharacter(c?.charName || '', roster) : null);
    if ((!stored?.id && !stored?.name) || !c?.costume) return toast('고른 코스튬이 없습니다.');
    const list = costumesOf(stored);
    const i = list.findIndex((x) => x.name === c.costume);
    if (i < 0) return toast('고른 코스튬이 없습니다.');
    const [slot] = list.splice(i, 1);
    if (!slot) return;
    const empty = list.findIndex((x) => !x.name);
    if (empty === 0) list.splice(1, 0, slot);
    else list.unshift(slot);
    try {
      await persistCharacter({
        ...asRecord(stored),
        id: stored.id,
        name: stored.name,
        costumes: list,
        attire: slot.attire,
        bottoms: slot.bottoms,
        accessories: slot.accessories,
        promote_costume_default: true,
      });
      toast('이 코스튬을 기본으로 두었습니다.');
      renderPanel();
    } catch (err) {
      toast(String((err as Error).message || err));
    }
  }

  function onOptPick(kind: string, value: string, tabId: string): void {
    if (kind === 'style') {
      if (value === '__add__') {
        void addStylePresetFromImage();
        return;
      }
      const p = styleById(value);
      if (p) applyStylePreset(p);
      return;
    }
    if (kind === 'llm') {
      if (value === '__add__') {
        state.llm.presetId = '';
        state.llm.presetName = '';
        renderPanel();
        return;
      }
      const p = cmdById(value);
      if (p) applyLlmPreset(p);
      return;
    }
    if (kind === 'char') {
      const c = liveChar(tabId);
      if (!c) return;
      if (value === '__add__') {
        c.rosterId = '';
        c.charName = '';
        c.tags = '';
        c.costume = '';
        c.costumeName = '';
        c.costumeTags = '';
        c.costumeBottoms = '';
        c.costumeNote = '';
        relabel();
        renderAll();
        return;
      }
      const r = rosterById(value) || resolveCharacter(value, roster);
      c.rosterId = cleanText(r?.id || value, 80);
      c.charName = r?.name || '';
      const first = costumesOf(r).find((x) => x.name);
      c.costume = first?.name || '';
      c.costumeName = c.costume;
      c.costumeTags = first?.attire || '';
      c.costumeBottoms = first?.bottoms || '';
      c.costumeNote = first?.note || '';
      c.tags = studioCharacterLookTags(r, c.costume);
      applyStudioWearState(c, r, c.wearState || 'clothed');
      relabel();
      renderAll();
      return;
    }
    if (kind === 'costume') {
      const c = liveChar(tabId);
      const r = rosterById(c?.rosterId || '') || (c?.charName ? resolveCharacter(c.charName, roster) : null);
      if (!c) return;
      if (value === '__add__') {
        c.costume = '';
        c.costumeName = '';
        c.costumeTags = '';
        c.costumeBottoms = '';
        c.costumeNote = '';
        renderPanel();
        return;
      }
      const slot = costumesOf(r).find((x) => x.name === value);
      c.costume = value;
      c.costumeName = value;
      c.costumeTags = slot?.attire || '';
      c.costumeBottoms = slot?.bottoms || '';
      c.costumeNote = slot?.note || '';
      applyStudioWearState(c, r, c.wearState || 'clothed');
      renderPanel();
      renderPeek();
    }
  }

  function applyRewrite(res: Record<string, unknown>): void {
    const mainText = cleanText(res.main_prompt, 8000);
    const peeled = peelMain(mainText, stylePresets);
    const hit = stylePresets.find((p) => cleanText(p.id, 120) === peeled.preset.id);
    state.main.presetId = peeled.preset.id;
    state.main.presetName = peeled.preset.name || cleanText(hit?.name, 200);
    state.main.presetPrompt = peeled.preset.positive || cleanText(hit?.positive, 8000);
    state.main.post = peeled.post;
    state.main.neg = peeled.preset.negative || cleanText(res.negative_prompt, 8000);
    state.main.autoPerson = Boolean(peeled.person);
    state.main.personMode = peeled.personMode || '';
    state.main.personWeight = peeled.personWeight;
    state.main.personSolo = peeled.personSolo;
    state.main.quality = peeled.quality;
    const rows = Array.isArray(res.characters) ? res.characters : [];
    charList(state).forEach((c, i) => {
      const ch = liveChar(c.id);
      if (!ch) return;
      const row = asRecord(rows[i]);
      const prompt = cleanText(row.prompt, 4000);
      if ('uc' in row) ch.uc = cleanText(row.uc, 2000);
      if (row.name) ch.charName = cleanText(row.name, 200);
      const stored = rosterById(ch.rosterId) || (ch.charName ? resolveCharacter(ch.charName, roster) : null);
      if (readCharacterWeightGroup(prompt) !== null) {
        const fields = studioCharacterCaptionFields({ caption: prompt, stored, costume: ch.costume,
          slim: { wear_state: row.wear_state || ch.wearState } });
        ch.tags = fields.tags;
        Object.assign(ch, splitStudioCostume(fields.costumeTags, ch.costumeBottoms));
        ch.post = fields.post;
        ch.halfWeight = true;
        ch.appearanceWeight = fields.appearanceWeight;
        ch.wearState = studioCaptionWearState(prompt, row.wear_state || ch.wearState);
        return;
      }
      const look = joinTags(stored?.appearance, ch.tags, ch.costumeTags, ch.costumeBottoms);
      const peeled = peelStudioCharFields({
        slim: null,
        caption: prompt || joinTags(ch.tags, ch.costumeTags, ch.costumeBottoms, ch.post),
        lookTags: look,
        costumeAttire: joinTags(ch.costumeTags, ch.costumeBottoms),
      });
      ch.tags = peeled.tags;
      Object.assign(ch, splitStudioCostume(peeled.costumeTags, ch.costumeBottoms));
      ch.post = peeled.post;
    });
    relabel();
  }

  async function runLlm(): Promise<void> {
    const instruction = [state.llm.cmd, state.llm.cmdPost].map((s) => String(s || '').trim()).filter(Boolean).join('\n');
    const a = assemble(state, roster);
    setBusy(true);
    try {
      const res = await commandRewrite(state.cardId, {
        main_prompt: a.main,
        negative_prompt: a.neg,
        characters: a.chars.map((c) => ({
          name: c.name,
          prompt: c.prompt,
          uc: c.uc,
          center_x: c.center_x,
          center_y: c.center_y,
        })),
        instruction,
        look_locked: charList(state).map((c) => c.lock),
        preset_id: state.main.presetId,
      });
      if (res.ok === false) {
        toast(errMsg(res, 'LLM 호출에 실패했습니다.'));
        return;
      }
      applyRewrite(res);
      toast('프롬프트를 고쳤습니다.');
      renderAll();
    } catch (err) {
      toast(String((err as Error).message || err));
    } finally {
      setBusy(false);
    }
  }

  // New pixels and dimensions don't replace the prompt. Keep the live editor and its undo stack.
  function renderImageResult(): void {
    const settings = $('#panel [data-sec="gset"] > .c, #panel [data-sec="gs"] > .c');
    if (settings) settings.innerHTML = genSettings();
    renderDots();
    renderPeek();
    renderHistory();
  }

  async function generate(opts: { quiet?: boolean } = {}): Promise<void> {
    if (state.busy) return;
    if (state.coordMode === 'ai' && !opts.quiet) {
      toast('생성 요청에 NAI AI choice 좌표를 넣습니다.');
    }
    setBusy(true);
    try {
      const res = await studioGenerate(state.cardId, assembleOverrides(state, roster));
      if (res.ok === false) {
        stopLoop();
        toast(errMsg(res, state.metaError || '생성에 실패했습니다.'));
        return;
      }
      const url = cleanText(res.image_data_url, 20_000_000);
      const seed = Number(res.seed) || 0;
      if (!url) {
        stopLoop();
        toast('생성 결과가 없습니다.');
        return;
      }
      if (!state.gen.seedLock && seed > 0) state.gen.seed = seed;
      const saved = asRecord(res.card);
      state.history.unshift({ url, seed, id: cleanText(saved.id, 80) });
      state.historySel = 0;
      await showImage(url);
      renderImageResult();
    } catch (err) {
      stopLoop();
      toast(String((err as Error).message || err));
    } finally {
      setBusy(false);
    }
  }

  // 🆙 follows 생성 옵션 → 🆙 버튼 방식: by default the same picture again as NAI's
  // PNG, for no Anlas; or NAI's upscale, twice the size, kept as PNG or WebP.
  const upscaleSpendsAnlas = (): boolean => cardSettings.upscale_button_mode === 'upscale' || cardSettings.upscale_button_mode === 'upscale_webp';
  const upscaleLabel = (): string => upscaleSpendsAnlas() ? '🆙 업스케일' : '🆙 PNG 원본';
  function paintUpscaleButtons(): void {
    $$<HTMLButtonElement>('[data-act="upscale"]').forEach(b => {
      b.textContent = upscaleLabel();
      b.title = upscaleSpendsAnlas() ? (cardSettings.upscale_button_mode === 'upscale_webp' ? 'NAI 업스케일 · 가로세로 2배 · Anlas 소모 · WebP 압축 저장' : 'NAI 업스케일 · 가로세로 2배 · Anlas 소모 · PNG 원본 저장') : 'PNG 원본 받아오기 · 같은 시드로 다시 받아 PNG 그대로 저장';
    });
  }

  function fileOnly(res: Record<string, unknown>): boolean {
    if (!res.downloadOnly) return false;
    toast(res.requested ? '파일 다운로드 요청 · 갤러리 ⋯에서 다시 받을 수 있어요' : '갤러리 ⋯에서 파일을 직접 받아 주세요');
    void refreshQuota();
    return true;
  }

  async function fetchOriginal(): Promise<void> {
    if (state.busy || !loaded) return;
    stopLoop();
    setBusy(true);
    const buttons = $$<HTMLButtonElement>('[data-act="upscale"]');
    buttons.forEach(b => { b.textContent = 'PNG 원본 받는 중…'; });
    try {
      const res = await studioPost(`/v1/cards/${encodeURIComponent(state.cardId)}/original`, {
        ...assembleOverrides(state, roster), source_id:state.history[state.historySel]?.id, history_only:true,
      });
      if (res.ok === false) throw new Error(errMsg(res, 'PNG 원본을 받지 못했습니다'));
      if (fileOnly(res)) return;
      const saved = asRecord(res.card);
      const id = cleanText(saved.id, 80);
      const url = await resolveCardUrl(id, cleanText(saved.image_url, 40_000_000));
      if (!url) throw new Error('PNG 원본을 불러오지 못했습니다.');
      state.gen.w = Number(saved.width) || cv.width;
      state.gen.h = Number(saved.height) || cv.height;
      state.history.unshift({ url, id, seed:Number(saved.seed) || 0 });
      state.historySel = 0;
      await showImage(url);
      renderImageResult();
      toast('PNG 원본을 받았습니다 · 저장하면 채팅 이미지가 교체됩니다.');
      void refreshQuota();
    } catch (err) { toast(String((err as Error).message || err)); }
    finally { setBusy(false); paintUpscaleButtons(); }
  }

  async function upscale(): Promise<void> {
    if (state.busy || !loaded) return;
    const cost = upscaleAnlas(loaded.naturalWidth, loaded.naturalHeight);
    if (!cost) { toast('업스케일은 3,145,728픽셀 이하에서 가능합니다.'); return; }
    stopLoop();
    setBusy(true);
    const buttons = $$<HTMLButtonElement>('[data-act="upscale"]');
    buttons.forEach(b => { b.textContent = `업스케일 중… (${cost} Anlas)`; });
    try {
      const res = await studioPost(`/v1/cards/${encodeURIComponent(state.cardId)}/upscale`, {
        ...assembleOverrides(state, roster), image_data_url:canvasDataUrl(),
        source_id:state.history[state.historySel]?.id, history_only:true,
      });
      if (res.ok === false) throw new Error(errMsg(res, '업스케일 실패'));
      if (fileOnly(res)) return;
      const saved = asRecord(res.card);
      const id = cleanText(saved.id, 80);
      const url = await resolveCardUrl(id, cleanText(saved.image_url, 40_000_000));
      if (!url) throw new Error('업스케일 이미지를 불러오지 못했습니다.');
      state.gen.w = Number(saved.width) || cv.width * 2;
      state.gen.h = Number(saved.height) || cv.height * 2;
      state.history.unshift({ url, id, seed:Number(saved.seed) || 0 });
      state.historySel = 0;
      await showImage(url);
      renderImageResult();
      toast('업스케일 완료 · 저장하면 채팅 이미지가 교체됩니다.');
      void refreshQuota();
    } catch (err) { toast(String((err as Error).message || err)); }
    finally { setBusy(false); paintUpscaleButtons(); }
  }

  async function commitAndClose(): Promise<void> {
    if (state.busy) return;
    setBusy(true);
    try {
      const canvasUrl = canvasDataUrl();
      const res = await studioCommit(state.cardId, {
        ...assembleOverrides(state, roster),
        image_data_url: canvasUrl,
        revision_id: state.history[state.historySel]?.id,
      });
      if (res.ok === false) {
        toast(errMsg(res, '저장에 실패했습니다.'));
        return;
      }
      const card = res.card && typeof res.card === 'object' ? res.card as Record<string, unknown> : {};
      // Commit publishes under a new card id (like a reroll): flip the inline
      // slot to the new photo, anchored at the old card. Fall back to the
      // canvas we just committed only when the server echo is empty.
      await replaceInlinePhotoAfterSave(
        cleanText(card.id, 80) || state.cardId,
        cleanText(card.image_url, 20_000_000) || canvasUrl,
        state.cardId,
      );
      closeStudio();
    } catch (err) {
      toast(String((err as Error).message || err));
    } finally {
      setBusy(false);
    }
  }

  /**
   * The tile is picked at once and its picture shown; the tags follow when that
   * image's metadata has been read (the preset header says so meanwhile). A
   * later pick wins over one still loading.
   */
  async function selectHistory(i: number): Promise<void> {
    const h = state.history[i];
    if (!h) return;
    const ticket = ++historyTicket;
    state.historySel = i;
    metaLoading = !!h.id;
    renderHistory();
    renderPanel();
    const [nai] = await Promise.all([
      h.id ? loadNaiPrompt(h.id).catch((err: unknown) => ({ ok: false, error: { message: String((err as Error)?.message || err) } })) : null,
      showImage(h.url),
    ]);
    if (ticket !== historyTicket) return;
    metaLoading = false;
    const meta = nai ? asRecord(nai) : null;
    if (meta && (meta.ok === false || meta.error)) toast(errMsg(meta, '이 이미지의 메타를 읽지 못했습니다.'));
    else if (meta) { applyNaiPayload(meta); return; }
    renderAll();
  }

  async function deleteHistoryAt(i: number): Promise<void> {
    const h = state.history[i];
    if (!h?.id) return;
    if (!await askYesNo('이 이미지를 히스토리에서 지울까요?')) return;
    setBusy(true);
    try {
      const res = asRecord(await deleteHistoryRevision(h.id));
      if (res.ok === false || res.error) { toast(errMsg(res, '지우지 못했습니다.')); return; }
      const at = state.history.indexOf(h);
      if (at < 0) return;
      state.history.splice(at, 1);
      if (state.historySel > at) state.historySel -= 1;
      else if (state.historySel === at) {
        state.historySel = Math.min(at, state.history.length - 1);
        if (state.historySel >= 0) void selectHistory(state.historySel);
      }
      renderAll();
      toast('히스토리에서 지웠습니다.');
    } finally {
      setBusy(false);
    }
  }

  function downloadHistory(): void {
    if (!state.history.length) return toast('받을 게 없습니다.');
    state.history.forEach((h, i) => {
      window.setTimeout(() => {
        const a = document.createElement('a');
        a.href = h.url;
        a.download = `studio-${String(i + 1).padStart(2, '0')}.png`;
        a.click();
      }, i * 180);
    });
    toast(`${state.history.length}장을 순서대로 내려받습니다. (히스토리만)`);
  }

  function setLoopUi(on: boolean): void {
    state.loop = on;
    ['#loop', '#loopDesk'].forEach((sel) => {
      const b = $(sel);
      if (!b) return;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  function stopLoop(): void {
    if (loopTimer) {
      clearInterval(loopTimer);
      loopTimer = null;
    }
    setLoopUi(false);
  }

  function toggleLoop(): void {
    if (loopTimer) {
      stopLoop();
      return;
    }
    loopTimer = setInterval(() => { void generate({ quiet: true }); }, 2600);
    setLoopUi(true);
    void generate();
  }

  function toggleHistory(): void {
    state.rightFold = !state.rightFold;
    syncRightFold();
    renderDots();
    window.setTimeout(fitView, 240);
  }

  function toggleLeft(): void {
    state.leftFold = !state.leftFold;
    syncLeftFold();
    window.setTimeout(fitView, 240);
  }

  function addCharTab(rosterId: string): void {
    if (charList(state).length >= 6) return toast('캐릭터 칸은 6개까지');
    const id = nextId('c');
    const r = rosterById(rosterId) || resolveCharacter(rosterId, roster);
    const firstCos = costumesOf(r).find((x) => x.name);
    const slot = CHAR_SLOTS[charList(state).length] || [0.5, 0.5];
    state.chars[id] = {
      rosterId: cleanText(r?.id || rosterId, 80),
      charName: r?.name || '',
      costume: firstCos?.name || '',
      costumeName: firstCos?.name || '',
      costumeTags: firstCos?.attire || '',
      costumeBottoms: firstCos?.bottoms || '',
      costumeNote: firstCos?.note || '',
      tags: studioCharacterLookTags(r, firstCos?.name),
      post: '',
      uc: '',
      x: slot[0],
      y: slot[1],
      auto: true,
      lock: false,
      appearanceWeight: 0.5,
      wearState: studioCaptionWearState('', r?.wear_state),
      slim: {},
    };
    if (state.chars[id]!.wearState !== 'clothed') applyStudioWearState(state.chars[id]!, r, state.chars[id]!.wearState);
    state.tabs.push({ id, kind: 'char', label: '' });
    relabel();
    state.active = id;
    state.selChar = id;
    renderAll();
  }

  function act(name: string): void {
    switch (name) {
      case 'charHalfWeight': {
        const c = liveChar(state.active);
        if (!c) return;
        c.halfWeight = !c.halfWeight;
        renderPanel();
        renderPeek();
        break;
      }
      case 'grid':
        if (state.coordMode !== 'manual') {
          state.coordMode = 'manual';
          state.coordVisible = true;
          toast('좌표보기. C1~C6를 끌어서 옮기세요.');
        } else {
          state.coordVisible = !state.coordVisible;
          toast(state.coordVisible ? '좌표·격자를 다시 보여 줍니다.' : '좌표·격자만 숨겼습니다. 생성에는 그대로 넣습니다.');
        }
        renderDots();
        renderPanel();
        void persistCard({ studio_coord_mode: state.coordMode, studio_coords_visible: state.coordVisible }).catch(() => toast('좌표보기 설정을 저장하지 못했습니다.'));
        break;
      case 'fit':
        fitView();
        break;
      case 'upscale':
        void (upscaleSpendsAnlas() ? upscale() : fetchOriginal());
        return;
      case 'peek':
        state.peek = !state.peek;
        renderPeek();
        break;
      case 'auto':
        state.coordMode = 'ai';
        renderDots();
        renderPanel();
        void persistCard({ studio_coord_mode: state.coordMode }).catch(() => toast('AI 좌표 설정을 저장하지 못했습니다.'));
        toast('AI 좌표. 생성할 때 NAI API에 AI choice를 넣습니다.');
        break;
      case 'history':
        toggleHistory();
        break;
      case 'talk':
        state.leftFold = false;
        syncLeftFold();
        state.active = 'llm';
        renderAll();
        break;
      case 'settings': {
        state.leftFold = false;
        syncLeftFold();
        state.active = 'main';
        state.fold.gset = false;
        renderAll();
        window.requestAnimationFrame(() => {
          const secEl = $('[data-sec=gset]');
          if (!secEl) return;
          secEl.classList.remove('fold');
          secEl.scrollIntoView({ block: 'center' });
        });
        break;
      }
      case 'autoPerson':
        state.main.autoPerson = !state.main.autoPerson;
        // Turned on with no way picked, it added nothing: it starts by each one's gender (1girl, 1boy).
        if (state.main.autoPerson && (!state.main.personMode || state.main.personMode === 'off')) state.main.personMode = 'gender';
        renderPanel();
        renderPeek();
        break;
      case 'quotaRefresh':
        void refreshQuota();
        break;
      case 'seedLock':
        state.gen.seedLock = !state.gen.seedLock;
        void saveSettings({ card: { studio_seed_lock: state.gen.seedLock } }).catch(() => {});
        renderPanel();
        break;
      case 'presetPos':
        state.main.presetPane = 'pos';
        renderPanel();
        break;
      case 'presetNeg':
        state.main.presetPane = 'neg';
        renderPanel();
        break;
      case 'stylePop':
        openStylePop();
        break;
      case 'styleSave':
        void saveStylePreset();
        break;
      case 'styleDel':
        void deleteStylePreset();
        break;
      case 'llmRun':
        void runLlm();
        break;
      case 'llmSave':
        void saveLlmPreset();
        break;
      case 'llmDel':
        void deleteLlmPreset();
        break;
      case 'llmExport':
        exportLlmPresets();
        break;
      case 'llmImport':
        importLlmPresets();
        break;
      case 'charSave':
        void saveChar();
        break;
      case 'charDel':
        void deleteChar();
        break;
      case 'costumeSave':
        void saveCostume();
        break;
      case 'costumeDel':
        void deleteCostume();
        break;
      case 'costumeDefault':
        void costumeDefault();
        break;
      default:
        break;
    }
  }

  function onEdit(e: Event): void {
    const el = e.target;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) return;
    const num = (v: string, d: number) => (v === '' ? d : Number.isFinite(Number(v)) ? Number(v) : d);

    if (el.dataset.m) {
      const k = el.dataset.m;
      if (k === 'personSolo' && el instanceof HTMLInputElement) state.main.personSolo = el.checked;
      else if (k === 'presetName') state.main.presetName = el.value;
      else if (k === 'presetPrompt') state.main.presetPrompt = el.value;
      else if (k === 'post') state.main.post = el.value;
      else if (k === 'neg') state.main.neg = el.value;
      else if (k === 'personMode') {
        const v = el.value;
        state.main.personMode = v === 'off' || v === 'gender' || v === 'girls' || v === 'people' ? v : '';
      } else if (k === 'personWeight') state.main.personWeight = el.value;
      renderPeek();
      return;
    }
    if (el.dataset.l) {
      const k = el.dataset.l;
      if (k === 'presetName') state.llm.presetName = el.value;
      else if (k === 'cmd') state.llm.cmd = el.value;
      else if (k === 'cmdPost') state.llm.cmdPost = el.value;
      return;
    }
    if (el.dataset.g) {
      const k = el.dataset.g;
      if (k === 'w' || k === 'h') {
        state.gen[k] = num(el.value, 832) || 832;
        drawStage();
      } else if (k === 'steps') state.gen.steps = el.value;
      else if (k === 'seed') state.gen.seed = num(el.value, 0);
      else if (k === 'cfg' || k === 'rescale') state.gen[k] = num(el.value, 0);
      else if (k === 'sampler') state.gen.sampler = el.value;
      else if (k === 'scheduler') state.gen.scheduler = el.value;
      else if (k === 'effort') {
        state.gen.effort = el.value === 'medium' ? 'medium' : 'high';
        renderPanel();
      }
      renderPeek();
      return;
    }
    if (el.dataset.c) {
      const tabId = el.dataset.tab || '';
      const c = liveChar(tabId);
      if (!c) return;
      const k = el.dataset.c;
      if (k === 'appearanceWeight') {
        c.appearanceWeight = normalizeCharacterWeight(el.value);
        if (e.type === 'change') el.value = String(c.appearanceWeight);
        renderPeek();
        return;
      }
      if (k === 'wearState') {
        const stored = rosterById(c.rosterId) || (c.charName ? resolveCharacter(c.charName, roster) : null);
        applyStudioWearState(c, stored, el.value);
        renderPanel(); renderPeek();
        return;
      }
      if ((k === 'lock' || k === 'auto') && el instanceof HTMLInputElement) {
        if (k === 'lock') c.lock = el.checked;
        else c.auto = el.checked;
        renderDots();
        renderPanel();
        renderPeek();
        return;
      }
      if (k === 'charName' || k === 'costumeName' || k === 'costumeTags' || k === 'costumeBottoms' || k === 'costumeNote') {
        c[k] = el.value;
        // The dot on the picture carries the name under its number.
        if (k === 'charName') renderDots();
        renderPeek();
        return;
      }
      if (k === 'x' || k === 'y') {
        c[k] = Math.min(1, Math.max(0, Number(el.value) || 0));
        renderDots();
        renderPeek();
        return;
      }
      if (k === 'tags') c.tags = el.value;
      else if (k === 'post') c.post = el.value;
      else if (k === 'uc') c.uc = el.value;
      renderPeek();
    }
  }

  function bindPanel(): void {
    cleanups.push(closeStylePop);
    on(root, 'click', (e) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      const fold = t.closest('[data-foldhit]');
      if (fold instanceof HTMLElement && !t.closest('[data-foldhit] select, [data-foldhit] button, [data-foldhit] textarea')) {
        const id = fold.dataset.foldhit || '';
        state.fold[id] = !fold.parentElement?.classList.contains('fold');
        fold.parentElement?.classList.toggle('fold', !!state.fold[id]);
        void persistCard({ studio_folds: { ...state.fold } }).catch(() => {});
        return;
      }
      const pick = t.closest('[data-style-pick]');
      if (pick instanceof HTMLElement) {
        closeStylePop();
        onOptPick('style', pick.dataset.stylePick || '', '');
        return;
      }
      if (t.id === 'stylePop') { closeStylePop(); return; }
      const a = t.closest('[data-act]');
      if (a instanceof HTMLElement && a.dataset.act) {
        act(a.dataset.act);
        return;
      }
      const del = t.closest('#tabDelete');
      if (del instanceof HTMLButtonElement) {
        e.stopPropagation();
        const id = state.active;
        if (!state.tabs.some((tab) => tab.id === id && tab.kind === 'char')) return;
        state.tabs = state.tabs.filter((tab) => tab.id !== id);
        delete state.chars[id];
        if (state.active === id) state.active = 'main';
        if (state.selChar === id) state.selChar = state.tabs.find((tab) => tab.kind === 'char')?.id || '';
        relabel();
        renderAll();
        return;
      }
      const tab = t.closest('[data-tab]');
      if (tab instanceof HTMLElement && tab.classList.contains('whotab')) {
        state.active = tab.dataset.tab || 'main';
        const found = state.tabs.find((x) => x.id === state.active);
        if (found?.kind === 'char') state.selChar = found.id;
        renderAll();
        return;
      }
      const model = t.closest('[data-model]');
      if (model instanceof HTMLElement) {
        state.gen.model = model.dataset.model || '';
        renderPanel();
        return;
      }
      const size = t.closest('[data-size]');
      if (size instanceof HTMLElement && size.dataset.size) {
        const [w, h] = size.dataset.size.split('x').map(Number);
        state.gen.w = w || 832;
        state.gen.h = h || 1216;
        drawStage();
        renderPanel();
        return;
      }
      const dot = t.closest('[data-dot]');
      if (dot instanceof HTMLElement) {
        if (dragging) return;
        state.selChar = dot.dataset.dot || '';
        state.active = dot.dataset.dot || state.active;
        renderAll();
        return;
      }
      const hdel = t.closest('[data-hdel]');
      if (hdel instanceof HTMLElement) {
        void deleteHistoryAt(Number(hdel.dataset.hdel));
        return;
      }
      const h = t.closest('[data-h]');
      if (h instanceof HTMLElement) {
        const i = Number(h.dataset.h);
        if (!Number.isFinite(i) || !state.history[i]) return;
        void selectHistory(i);
      }
    });

    on(root, 'input', onEdit);
    on(root, 'change', (e) => {
      const t = e.target;
      if (!(t instanceof HTMLElement)) return;
      if (t instanceof HTMLSelectElement && t.hasAttribute('data-resolution-preset')) {
        const sizes = NAI_SIZE_PRESETS[t.value as keyof typeof NAI_SIZE_PRESETS];
        if (sizes) {
          const orientation = state.gen.w === state.gen.h ? 2 : state.gen.w > state.gen.h ? 0 : 1;
          const [w,h] = sizes[orientation] || sizes[1]!;
          state.gen.w = w; state.gen.h = h;
          drawStage(); renderPanel();
        }
        return;
      }
      const opt = t.closest('[data-opt]');
      if (opt instanceof HTMLSelectElement) {
        onOptPick(opt.dataset.opt || '', opt.value, opt.dataset.tab || '');
        return;
      }
      onEdit(e);
    });
  }

  function bindViewport(): void {
    on(viewport, 'dragenter', (e) => {
      e.preventDefault();
      viewport.classList.add('dropok');
    });
    on(viewport, 'dragover', (e) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      viewport.classList.add('dropok');
    });
    on(viewport, 'dragleave', (e) => {
      if (e.target === viewport) viewport.classList.remove('dropok');
    });
    on(viewport, 'drop', (e) => {
      e.preventDefault();
      viewport.classList.remove('dropok');
      const file = e.dataTransfer?.files?.[0];
      if (file) void ingestDroppedFile(file);
    });

    on(viewport, 'wheel', (e) => {
      e.preventDefault();
      const r = viewport.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      const next = Math.min(8, Math.max(0.1, view.scale * (e.deltaY < 0 ? 1.15 : 0.87)));
      view.x = mx - (mx - view.x) * (next / view.scale);
      view.y = my - (my - view.y) * (next / view.scale);
      view.scale = next;
      applyView();
    }, { passive: false });

    on(root, 'selectstart', (e) => {
      if (dragging || (e.target instanceof Element && e.target.closest('.dot, #dots'))) e.preventDefault();
    });
    on(root, 'dragstart', (e) => {
      if (e.target instanceof Element && e.target.closest('.dot, #dots')) e.preventDefault();
    });

    on(dotsEl, 'pointerdown', (e) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      const dot = t.closest('[data-dot]');
      if (!(dot instanceof HTMLElement)) return;
      e.preventDefault();
      e.stopPropagation();
      document.getSelection()?.removeAllRanges();
      if (canDragCoords()) {
        dragDot(dot, e);
        return;
      }
      state.selChar = dot.dataset.dot || '';
      renderDots();
    });

    // One finger (or the mouse) moves the picture; two fingers pinch it bigger or smaller around the point between
    // them, and moving both moves it too. The viewport is touch-action: none, so the page itself never zooms here.
    const fingers = new Map<number, { x: number; y: number }>();
    let grab: { sx: number; sy: number } | null = null;
    let pinch: { dist: number; mx: number; my: number; scale: number; vx: number; vy: number } | null = null;
    const pair = () => {
      const [a, b] = [...fingers.values()];
      const r = viewport.getBoundingClientRect();
      return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top };
    };
    const startGrab = () => {
      const [p] = [...fingers.values()];
      grab = p ? { sx: p.x - view.x, sy: p.y - view.y } : null;
    };
    on(viewport, 'pointerdown', (e) => {
      if (e.target instanceof Element && e.target.closest('[data-dot]')) return;
      if (dragging) return;
      viewport.setPointerCapture(e.pointerId);
      viewport.classList.add('grabbing');
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 2) {
        const p = pair();
        pinch = { ...p, scale: view.scale, vx: view.x, vy: view.y };
        grab = null;
      } else if (fingers.size === 1) {
        pinch = null;
        startGrab();
      }
    });
    on(viewport, 'pointermove', (e) => {
      if (!fingers.has(e.pointerId)) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && fingers.size >= 2) {
        const p = pair();
        const next = Math.min(8, Math.max(0.1, pinch.scale * (p.dist / pinch.dist)));
        const k = next / pinch.scale;
        view.x = p.mx - (pinch.mx - pinch.vx) * k;
        view.y = p.my - (pinch.my - pinch.vy) * k;
        view.scale = next;
        applyView();
      } else if (grab) {
        view.x = e.clientX - grab.sx;
        view.y = e.clientY - grab.sy;
        applyView();
      }
    });
    const lift = (e: PointerEvent) => {
      if (!fingers.delete(e.pointerId)) return;
      if (fingers.size < 2) pinch = null;
      // The finger left behind after a pinch carries on moving from where the picture is now, without a jump.
      if (fingers.size === 1) startGrab();
      if (fingers.size === 0) {
        grab = null;
        viewport.classList.remove('grabbing');
      }
    };
    on(viewport, 'pointerup', lift);
    on(viewport, 'pointercancel', lift);

    on(viewport, 'dblclick', () => fitView());

    let seen = '';
    const ro = new ResizeObserver(() => {
      const r = viewport.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const key = `${Math.round(r.width)}x${Math.round(r.height)}`;
      if (key === seen) return;
      seen = key;
      fitView();
    });
    ro.observe(viewport);
    cleanups.push(() => ro.disconnect());
  }

  function bindId(id: string, type: string, fn: EventListener): void {
    const el = $(`#${id}`);
    if (!el) return;
    el.addEventListener(type, fn);
    cleanups.push(() => el.removeEventListener(type, fn));
  }

  function bindChrome(): void {
    bindId('close', 'click', () => closeStudio());
    bindId('leftFold', 'click', () => toggleLeft());
    bindId('hL', 'click', () => toggleLeft());
    bindId('hR', 'click', () => toggleHistory());
    bindId('hClose', 'click', () => toggleHistory());
    bindId('tabAdd', 'click', () => addCharTab((($('#charPick') as HTMLSelectElement | null)?.value) || ''));
    const charPick = $('#charPick') as HTMLSelectElement | null;
    if (charPick) {
      const fn = () => {
        if (!charPick.value) return;
        addCharTab(charPick.value);
        charPick.value = '';
      };
      charPick.addEventListener('change', fn);
      cleanups.push(() => charPick.removeEventListener('change', fn));
    }
    const gen = $('#gen');
    if (gen) {
      const fn = () => { void generate(); };
      gen.addEventListener('click', fn);
      cleanups.push(() => gen.removeEventListener('click', fn));
      (gen as HTMLElement).title = '생성 (Ctrl+Enter)';
    }
    // Ctrl+Enter (⌘+Enter) draws from any field, as the 생성 button does. Not while a
    // Korean syllable is still being composed: that Enter belongs to the IME.
    on(document, 'keydown', (e) => {
      if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.isComposing || e.repeat || !root.isConnected) return;
      e.preventDefault();
      e.stopPropagation();
      void generate();
    }, { capture: true });
    const save = $('#save');
    if (save) {
      const fn = () => { void commitAndClose(); };
      save.addEventListener('click', fn);
      cleanups.push(() => save.removeEventListener('click', fn));
    }
    const load = $('#load');
    const loadFile = $('#loadFile') as HTMLInputElement | null;
    if (load && loadFile) {
      const pick = () => loadFile.click();
      const picked = () => {
        const file = loadFile.files?.[0];
        loadFile.value = '';
        if (file) void ingestDroppedFile(file);
      };
      load.addEventListener('click', pick);
      loadFile.addEventListener('change', picked);
      cleanups.push(() => { load.removeEventListener('click', pick); loadFile.removeEventListener('change', picked); });
    }
    const cancel = $('#cancel');
    if (cancel) {
      cancel.addEventListener('click', closeStudio);
      cleanups.push(() => cancel.removeEventListener('click', closeStudio));
    }
    const loop = $('#loop');
    if (loop) {
      loop.addEventListener('click', toggleLoop);
      cleanups.push(() => loop.removeEventListener('click', toggleLoop));
    }
    const loopDesk = $('#loopDesk');
    if (loopDesk) {
      loopDesk.addEventListener('click', toggleLoop);
      cleanups.push(() => loopDesk.removeEventListener('click', toggleLoop));
    }
    const zip = $('#zip');
    if (zip) {
      zip.addEventListener('click', downloadHistory);
      cleanups.push(() => zip.removeEventListener('click', downloadHistory));
    }
  }

  bindPanel();
  bindViewport();
  bindChrome();
  syncLeftFold();
  syncRightFold();
  drawStage();

  void (async () => {
    if (!cardId) {
      toast('카드가 없습니다.');
      const sub = $('#sub');
      if (sub) sub.textContent = '';
      renderAll();
      return;
    }
    const [naiRes, settingsRes, rosterRes, imageUrl] = await Promise.all([
      loadNaiPrompt(cardId).catch((err: unknown) => ({
        ok: false,
        error: { message: String((err as Error)?.message || err) },
      })),
      loadSettings().catch(() => ({})),
      loadRoster(sessionId, characterId).catch(() => ({ characters: [], global: [] })),
      resolveCardUrl(cardId, fallbackUrl),
    ]);

    cardSettings = { ...asRecord(asRecord(settingsRes).card) };
    state.gen.comfy = ['comfy', 'nightmare'].includes(String(asRecord(asRecord(settingsRes).nai).backend));
    paintUpscaleButtons();
    const rawPresets = Array.isArray(cardSettings.presets) ? cardSettings.presets : [];
    stylePresets = rawPresets.filter((p): p is StyleRow => !!p && typeof p === 'object');
    const rawCmds = Array.isArray(cardSettings.command_presets) ? cardSettings.command_presets : [];
    commandPresets = rawCmds
      .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
      .map((p) => ({
        id: cleanText(p.id, 120),
        name: cleanText(p.name, 200),
        cmd: cleanText(p.cmd || p.instruction, 4000),
        cmd_post: cleanText(p.cmd_post || p.cmdPost, 2000),
      }))
      .filter((p) => p.id || p.name || p.cmd);
    state.gen.seedLock = cardSettings.studio_seed_lock === true
      || cardSettings.studio_seed_lock === 'true'
      || cardSettings.studio_seed_lock === 1
      || cardSettings.studio_seed_lock === '1'
      || cardSettings.studio_seed_lock === 'on';
    const folds = cardSettings.studio_folds;
    if (folds && typeof folds === 'object' && !Array.isArray(folds)) {
      const next: Record<string, boolean> = {};
      for (const [key, value] of Object.entries(folds as Record<string, unknown>)) {
        const id = cleanText(key, 80);
        if (!id) continue;
        next[id] = value === true || value === 'true' || value === 1 || value === '1' || value === 'on';
      }
      state.fold = next;
    }
    const live = liveUiScope();
    if (!state.characterId && live.characterId) state.characterId = live.characterId;
    if (!state.sessionId && live.sessionId && !live.unified) {
      state.sessionId = live.sessionId;
    }
    let liveFetched: Record<string, unknown> | null = null;
    if (live.sessionId && live.sessionId !== sessionId) {
      liveFetched = await loadRoster(live.sessionId, live.characterId || characterId)
        .catch(() => null);
    }
    await refreshRoster(mergeStudioRosterPayloads(rosterRes, liveFetched));

    const nai = asRecord(naiRes);
    if (nai.ok === false || nai.error) {
      state.metaError = errMsg(nai, '이미지 메타를 읽지 못했습니다.');
      toast(state.metaError);
    } else {
      hydrateFromNai({
        state,
        nai,
        settings: settingsRes,
        rosterPayload,
        card: rec,
      });
      relabel();
    }

    state.imageUrl = imageUrl;
    const history = await loadHistory(cardId).catch(() => ({})) as Record<string, unknown>;
    if (Array.isArray(history.cards)) {
      const rows = history.cards as Array<Record<string, unknown>>;
      for (const row of rows) {
        const id = cleanText(row.id, 80);
        const url = id === cardId ? imageUrl : await resolveCardUrl(id, '');
        if (url) state.history.push({ id, url, seed: Number(row.seed) || 0 });
      }
      state.historySel = state.history.findIndex(row => row.id === cardId);
    }
    if (imageUrl) await showImage(imageUrl);
    else drawStage();
    renderAll();
    void refreshQuota();
  })();

  return closed;
}
