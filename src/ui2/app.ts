import { NIGHTMARE_HELP, nightmareFoot, nightmareHint, nightmareOptions, nightmareOutputs, refreshNightmareOutputs, watchNightmareRestore } from './nightmare';
import { mountWorkSettings,workFiles } from './work-settings';
import { workPhotos } from '../storage/work-photo-cache';
import { mountWorks, noteWorkField, openCharacterWorks } from './works';
import { openImagePeek } from '../char-command/peek';
import { risuHost } from '../core/host';
import { quickSetupPlace } from '../settings-ux/quick-setup';
import { forSlot, gated, locked, rateOptions, save, shown, settingDefault, type ShellRow } from './binds';
import { closeWindow, park } from './embed';
import { offerUpdateNotice } from './update-notice';
import { forgetQuota, loadNewsSeen, markNewsSeen, quickToggle, quickToggles, quotaNow, status, sum, versionChip } from './home';
import { moveBody, NEW_FOLDER, pickFile, saveFile, type ListTools, type Provider } from './lists';
import { clipFile, clipKind, clipNew, clipSource, folderOptions, SOUND_LISTS } from './lists-sound';
import { FACE_LIST, faceCostumePicture, faceCostumes, facesReady, loadFaces, onFaces } from './chars-faces';
import { charGains, charLanguages, charRates, chooseVoice, hasVoiceCard, voiceAct, voiceCostumes, voicePicksBody } from './chars-voice';
import { CHAR_ASSETS, CHAR_LIST, charPicture, chatOpen, voiceOnlyOpen, COSTUME_PICTURE_ASSETS, costumeOptions, costumePicture, costumeSource, costumeState, editPerson, editingExampleStatus, findCharacter, folderTitle, holdCharacterTiles, listIsGlobal, loadCharacters, looksFromPicture, onCharacters, onRosterMove, openFolder, otherPicked, removePerson } from './lists-chars';
import { gallerySelection, loadPlaces, NEW_PLACE_FIELD, onPictures, PLACE_LIST, placeBody, SHOT_LIST } from './lists-pictures';
import { clearPictureFiles, downloadPictureFile, recentPictureFiles } from '../storage/picture-downloads';
import { onStyleLooks, STYLE_ASSETS, STYLE_LIST, styleFromPicture, styleLookById, stylePicture } from './lists-style';
import { prepareVoice, sourceAction, voiceMode, internalVoiceId, startSlotVoices, VOICE_LIST, voiceClones, voiceDesigns, voiceEngine, voiceHasCaption, voiceNew, voicePage } from './lists-voice';
import { effectOptions, WORD_LIST } from './lists-words';
import { psGet, psSet } from '../storage/device-store';
import { loadFolderData, onFolderDataChange } from '../storage/folder-data';
import { applyProposals, askFor, askScope, proposalsBody, propose, toggleProposal } from './ask';
import { agentAct, agentBody, agentBusy, openAgent } from './chars-agent';
import { importBody, loadImport, makeFromText, runImport, toggleImport } from './chars-make';
import { importLore, keepLore, loreBody, loreBusy, loreFoot, loreHasSet, loreTap, openLore, prescanLore, scanLore } from './chars-lore';
import { chooseFile, exportAct, exportBody, fileAct, fileBody, fileRunning, openExport, runExport, runFile } from './chars-file';
import { loadChatNote, loadNotePresets, NOTE_PRESET_FIELD, noteHasBefore, noteMainOptions, notePickOptions, notePresetAct, notePresetsBody, noteStyles, onChatNote } from './chatnote';
import { onPlayState } from './play-state';
import { forgetTell, loadTellPresets, tellAct, tellBelow, tellPresetChips } from './tell';
import { forgetNoteSound, loadNoteSound, NOTE_SOUND_FIND, NOTE_SOUND_JEV, noteSoundAct, noteSoundBody, saveNoteSoundJev } from './note-sound';
import { forgetNoteOutfits, loadNoteOutfits, NOTE_FIND_FIELD, noteOutfitsAct, noteOutfitsBody, noteOutfitsChange, noteOutfitsStale, notePeopleFrom } from './note-outfits';
import { COMFY_HELP, comfyHelpBody } from './comfy-help';
import { clearLog, clearScroll, logBody, logText, newsBody, probeBody, probeText, runProbe, scrollBody, scrollText } from './news';
import { mountFrameEditor } from './frame-editor';
import { mountReport } from './error-report';
import { getEventCount } from '../core/debug';
import { DEBUG_MAX } from '../core/constants';
import { mountAssets, assetModules, assetsAct, assetsBelow, assetsCanCheck, assetsGoBack, assetsHasOptions, assetsOpen, assetsSearch, closeAssets, loadAssets, openAssets } from './assets';
import { closeFaceEdit, FACE_ASSETS, faceEditAct, faceEditBody, faceEditFoot, faceEditImage, faceEditOpen, faceEditTitle, openFaceEdit } from './face-edit';
import { adoptPicked, adoptRunning, botsAct, botsBody, loadBots } from './chars-bots';
import { cleanPicked, loadOrphans, orphansBody, orphansPicked, pickedLines, toggleOrphan, toggleOrphanGroup } from './orphans';
import { loadPerms, permsBody, permsChip } from './perms';
import { tagRulesAct, tagRulesBody, tagRulesChange } from './tag-rules';
import { askRosterMove } from './roster-move';
import { askNoteMove, askSpriteMove, placeFlags, watchPlaces } from './store-place';
import { avatarRoot } from './bot-avatars';
import { optimization } from './storage-optimization';
import { askWork, workAct, workBody, workFoot } from './work';
import { applySetup, checkSetupKey, loadSetup, resetSetup, setupFlags, setupKeyOf, setupPreset, setupReady, setupRows, setupTail } from './setup';
import { canRestorePrompts, hasPromptUpdate, loadNotes, presetOptions } from './notes';
import { runShell, shellCss, shellMarkup } from './shell.generated';
import { act as backupAct, bundleOptions, loadBundles } from './backup';
import { act as buttonAct, cacheNote, drawPicture } from './buttons';
import { likenessSent, type SentLine } from './likeness';
import { isKindSlot } from '../services/slot-voices';
import { canMakeSlots, canFillSlots, defaultVoiceEngine, fillSlotsFromPresets, kindsFilled, showSlot, SLOT_ID, setSlot, slotEmptied, slotLabel, slotFromFish, slotLanguages, slotOf, slotPage, slotRates, slotScope, slotState, slotVoice, type Slot } from './default-voices';
import { fishImportAct, fishImportBody, offerFishImport, prepareFishImport } from './fish-import';
import { ttsEngine } from '../storage/tts-store';
import { audition } from '../tts-ui/common';
import { act, body, confirm, done, seen, sheetBelow, slotNow, state, type Sheet, type Ui } from './sheets';
import { onSaveError, read, watchStores, write } from './store';
import { loadVoiceUsage, VoiceCachePanel } from './voice-cache';
import { nightmarePlan, nightmareTipsAct } from './nightmare-tips';

/** An action of the bar under a list: its label, how it acts ('open' a sheet, 'bad' a delete, 'row' a new line named by the label), the sheet and its tab. */
type BarAct = [string, string?, string?, number?];
const VOICE_ROW: BarAct[] = [['목소리', 'row'], ['자동']];

/**
 * The 2.0 settings window is docs/ui-2.0-shell.html itself: its sheet, its markup and its scripts run here in a
 * shadow tree over the 1.x chrome, and this file gives them the real settings through the shell's HOOKS.
 * What the shell draws is therefore what the plugin shows. A row the shell's BIND table does not name yet is
 * drawn "준비 중". It is the only settings window: the frozen UI runs under it (it saves the settings and hosts the
 * chat's deck), parked on a tab with no form.
 */
interface Api extends Ui { draw: () => void; go: (id: string) => void; SCOPE: Record<string, number>; openSheet: (key: string, arg: string, tab?: number) => void }

/** A tab the window is opened on for a reason (a chat button's 캐릭터 or 스타일) whose place is all the shell's now. */
const TAB_PLACE: Record<string, string> = { characters: 'chars', style_presets: 'styles' };
/** The lists that are shell lists already, by the name the shell gives each list. */
const LISTS: Record<string, Provider> = { ...SOUND_LISTS, 스타일: STYLE_LIST, 목소리: VOICE_LIST, 낱말: WORD_LIST, 배경: PLACE_LIST, 갤러리: SHOT_LIST, 캐릭터: CHAR_LIST };
/** The list a place shows (for the buttons under it), and the list a sheet opened from that place edits. */
/** 목소리 sheet: what a voice is found by, per engine (its name in the row, and an example). */
const VOICE_SOURCE: Record<string, [string, string]> = {
  fish: ['가져올 곳', 'Fish 목소리 ID나 fish.audio 링크'], irodori: ['목소리 ID', '서버에 있는 voice ID'],
  gemini: ['목소리 이름', 'Kore 같은 이름, 만든 목소리면 voice_…'], elevenlabs: ['목소리 ID', 'ElevenLabs voice ID'],
  qwen3: ['목소리 이름', 'Sohee 같은 기본 목소리나 복제한 목소리 ID'], voicevox: ['스타일 번호', 'VOICEVOX 스타일 ID (숫자)'],
};
const LIST_OF: Record<string, string> = { bgm: '음악', sfx: '효과음', styles: '스타일', voices: '목소리', words: '낱말', bgs: '배경', gallery: '갤러리', chars: '캐릭터' };
const THEME: ShellRow = { id: 'theme', k: 'seg', key: 'card.ui_theme', special: 'theme' };

let host: HTMLElement | null = null;
let api: Api | null = null;
let area = '';
/** 빠른 설정 is on show (it reads the settings when it comes on show), and whether this drawing drew it. */
let setupOpen = false, setupSeen = false;
/** Whether the home is what is drawn (a place's page says otherwise when it is drawn). */
let atHome = true;
/** Every choice a 글 모델 sheet can offer; the first is only for the roles that can follow the 그림 태그 model. */
let sources: [string, string, string?][] | undefined;
/** The character sheet whose 표정 tab was last read for (who the bot is, which costumes), so it is read once per visit. */
let facesFor: Sheet | null = null;
let incomingCostume: number | undefined;
let faceLoading: Promise<void> | undefined;
/** What the window itself remembers on this device (not a setting of the plugin): the hint was closed. */
const UI2_KEY = 'onx_ui2';
const kept: { tipDone?: boolean } = {};
/** The sheet last seen on top: a list's edit sheet is told once what it is opening for. */
let opened: Sheet | null = null;
let voiceCache: VoiceCachePanel | undefined;
function closeVoiceCache() {
  voiceCache?.close();
  voiceCache = undefined;
}
/** Sheets already told what they are for. A sheet that comes back on top when the one over it closes (a confirm, a key sheet) is not opening again. */
const prepared = new WeakSet<Sheet>();

/** A folder's tile (and a folder ticked in 선택 모드) is `folder:<id>`. */
const BOX = 'folder:';
/** What a bar's 활성화 is about: the one picked (a folder: everything in it), or with nothing picked everything 선택 모드 has ticked. */
function switched(ui: Api, key: string, picked: string | null): string[] {
  const list = LISTS[key];
  if (picked === null) return tools(ui, key).chosen();
  return picked.startsWith(BOX) ? list?.within?.(picked.slice(BOX.length)) || [] : [picked];
}
function tools(ui: Api, key: string): ListTools {
  return {
    toast: ui.toast, redraw: ui.redraw, save: saveFile, file: pickFile,
    confirm: (question, run) => confirm(question, run, ui),
    // A folder ticked stands for what is in it (내보내기, 폴더로, 활성화, a character's 목소리 line); 삭제 alone tells the two apart.
    chosen: () => [...new Set([...(ui.MULTI[key] || [])].flatMap(id => (id.startsWith(BOX) ? LISTS[key]?.within?.(id.slice(BOX.length)) || [] : [id])))],
    ticked: () => [...(ui.MULTI[key] || [])].filter(id => !id.startsWith(BOX)),
    tickedFolders: () => [...(ui.MULTI[key] || [])].filter(id => id.startsWith(BOX) && id.length > BOX.length).map(id => id.slice(BOX.length)),
    clear: () => { ui.MULTI[key] = null; },
    close: () => ui.closeLayer('sheet'),
    typed: field => ui.V[field],
    scope: at => { ui.SCOPE[key] = at; ui.SEL[key] = undefined; ui.redraw(); },
  };
}
const listNow = (): Provider | undefined => LISTS[LIST_OF[area] || ''];
/** The list whose item a sheet edits: a style sheet is always a style's; a sound sheet is of the sound list it was opened from. */
const listOf = (sheet: Sheet | null | undefined): Provider | undefined => (sheet?.key === 'style' ? STYLE_LIST : sheet?.key === 'char' ? CHAR_LIST : sheet?.key === 'voice' ? VOICE_LIST : sheet?.key === 'term' ? WORD_LIST : sheet?.key === 'clip' ? listNow() : undefined);


const live = (row: ShellRow | undefined): ShellRow | undefined => (row && api ? forSlot(row, slotNow(api.R)) : row);

let otherShown = false;
const listItems = (lib: { menuKey?: string; sheet?: string }, query: { key: string; find: string; scope: number }) => (lib.menuKey ? LISTS[lib.menuKey] : lib.sheet === 'faceEdit' && opened?.key === 'char' ? FACE_LIST : undefined)?.items(query);
function recentDownloads(): string {
  const rows = recentPictureFiles();
  if (!rows.length) return '';
  return `<section><h3>최근 그림 다시 받기</h3>
    <p class="sub">Anlas를 다시 쓰지 않아요. 최근 파일은 최대 30분 동안 보관하며 용량이 차거나 플러그인을 다시 열면 사라져요.</p>
    <div style="display:grid;gap:6px">${rows.map(({key, label}) =>
      `<button class="btn sm" data-act="그림 다시 받기" data-file-key="${key}">↓ ${label}</button>`).join('')}
    <button class="btn sm" data-act="임시 파일 비우기">임시 파일 비우기</button></div></section>`;
}

// Storage replies often settle together during the first paint of the window.
let pendingRefresh = false;
function refreshLoaded(): void {
  if (pendingRefresh || !host?.isConnected) return;
  pendingRefresh = true;
  requestAnimationFrame(() => {
    pendingRefresh = false;
    if (host?.isConnected) api?.redraw();
  });
}

const HOOKS = {
  workField: noteWorkField,
  real: true,
  defaultValue: (row: ShellRow) => settingDefault(live(row)),
  async resetValue(row: ShellRow): Promise<boolean> {
    const selected = live(row);
    const value = settingDefault(selected);
    return selected && value !== undefined ? save(selected, value) : false;
  },
  canRestorePrompts,
  hasPromptUpdate,
  /** The last sheet closed: the note shown on its own goes with it, and a window opened for a sheet alone (sheetClosed). */
  closed(): void { closeVoiceCache(); if (assetsOpen()) closeAssets(); sheetClosed(); },
  mountAssets,
  mountFrameEditor(panel: HTMLElement) { mountFrameEditor(panel, text => api?.toast(text)); },
  mountReport(panel: HTMLElement) { mountReport(panel, text => api?.toast(text)); },
  mountCharacterWorks(panel:HTMLElement) {
    if(host?.shadowRoot && api)return openCharacterWorks(host.shadowRoot,api,false,panel);
  },
  sync({ V, R, sheet, stack }: { V: Record<string, unknown>; R: Record<string, ShellRow>; sheet?: Sheet | null; stack?: Sheet[] }): void {
    // Drawn again in the same turn as the sheet closed: a place was gone to, and the window stays (sheetClosed).
    closing = false;
    // A character's sheet up, or one on its way: the list's tiles behind it read no picture.
    holdCharacterTiles(personComing || !!stack?.some(under => under.key === 'char'));
    seen(sheet, stack);
    opened = sheet ?? null;
    if (voiceCache && !stack?.some(layer => layer.key === 'voiceCache')) closeVoiceCache();
    if (sheet?.key === 'voiceCache' && api) voiceCache ??= new VoiceCachePanel(api, () => {
      queueMicrotask(() => host?.shadowRoot?.querySelector('#sheet .body')?.scrollTo(0,0));
    });
    if (sheet && !prepared.has(sheet)) {
      if (sheet.key === 'fishImport') prepareFishImport();
      prepared.add(sheet); listOf(sheet)?.open?.(String(sheet.arg || ''));
      // The voice list opened to fill a 기본 목소리 slot opens on that slot's gender (the narration's, on 전체).
      if (sheet.key === 'voices' && stack?.at(-2)?.key === 'defVoice' && api) api.SCOPE['목소리'] = slotScope(slotOf(String(stack.at(-2)?.arg || '')));
      // A row that names the 기본 목소리 tab (소리's, the engine sheet's) opens the list on it.
      else if (sheet.key === 'voices' && sheet.arg === '기본 목소리' && api) api.SCOPE['목소리'] = 3;
      if (sheet.key === 'note') { void loadChatNote(); void loadNotePresets(); }
      if (sheet.key === 'charFolder') openFolder(String(sheet.arg || ''));
      // 업데이트 내역 seen: the version chip's dot goes (on this device).
      if (sheet.key === 'news' && markNewsSeen()) setTimeout(() => { if (host?.isConnected) api?.redraw(); }, 0);
      if (sheet.key === 'charExport') void openExport(() => { if (host?.isConnected) api?.redraw(); });
      if (sheet.key === 'charImport') openLore(() => { if (host?.isConnected) api?.redraw(); });
      if (sheet.key === 'charAgent') openAgent();
      if (sheet.key === 'personaImport') void loadImport(() => { if (host?.isConnected) api?.redraw(); });
      if (sheet.key === 'orphans') void loadOrphans(() => { if (host?.isConnected) api?.redraw(); });
      // Risu 권한: every permission is asked again as the sheet opens, its lines filling in as Risu answers.
      if (sheet.key === 'perms') loadPerms(() => { if (host?.isConnected) api?.redraw(); });
      if (sheet.key === 'charBots') void loadBots(() => { if (host?.isConnected) api?.redraw(); });
      if (sheet.key === 'assets') {
        // From a character: the costume card's ✎ › 에셋 puts the picture in as the costume's own; 불러오기 › 에셋 reads its looks.
        // From 표정 편집 the picture is that face's, and the sheet goes back to it.
        const char = stack?.some(under => under.key === 'char');
        openAssets(stack?.at(-2)?.key === 'faceEdit' ? FACE_ASSETS : char && sheet.arg === '코스튬 그림' ? COSTUME_PICTURE_ASSETS : char ? CHAR_ASSETS : STYLE_ASSETS);
        if (api) api.V['find:assets'] = assetsSearch();
        void loadAssets(() => { if (host?.isConnected) api?.redraw(); });
      }
      // 모델에게 정리 맡기기: for the list of the place it was opened from.
      if (sheet.key === 'sort') askFor(LIST_OF[area] || '');
    }
    // What the clip sheet shows depends on what it is for: a new sound (by address, file or made) or one that exists.
    V.clipNew = clipNew() ? '1' : '0';
    V.clipKind = clipKind();
    V.clipShows = clipNew() ? (clipSource() === 'url' ? 'link' : clipSource()) : clipSource();
    if (R.clipFolder && sheet?.key === 'clip') R.clipFolder.o = folderOptions();
    if (R.clipPick) (R.clipPick as ShellRow & { note?: string }).note = clipFile();
    if (sheet?.key === 'worksManage' && R.workPhotoUsage) {
      const used = workPhotos.usedMB;
      (R.workPhotoUsage as ShellRow & { note?: string }).note = `${workPhotos.count}장 · ${used && used < 0.1 ? '0.1 MB 미만' : used.toFixed(1) + ' MB'}`;
    }
    // What the voice cache holds now, beside its 비우기.
    for (const row of Object.values(R) as (ShellRow & { n?: string; note?: string })[]) if (row.k === 'btn' && row.id.startsWith('sound/') && (row.n === '목소리' || row.n === '음악')) row.note = cacheNote(row.n) ?? '';
    if (R.termSfx && sheet?.key === 'term') R.termSfx.o = effectOptions();
    V.agentBusy = agentBusy() ? '1' : '0';
    if (sheet?.key === 'sort') { const about = askScope(); V.askHasSource = about.source ? '1' : '0'; if (R.askInfo) (R.askInfo as ShellRow & { n?: string }).n = about.scope; if (R.askText) R.askText.ph = about.example; }
    // 이 채팅 노트: the styles there are, for the chat (which may follow its bot) and for the bot.
    if (sheet?.key === 'assets') { V.astCheck = assetsCanCheck() ? '1' : '0'; V.astChar = assetsHasOptions() ? '1' : '0'; if (R.astModule) R.astModule.o = assetModules(); }
    else if (assetsOpen() && !stack?.some(under => under.key === 'assets')) closeAssets();
    // 표정 편집 lets its picture go once it is not open (closed, saved or let go), so the next face starts clean.
    if (faceEditOpen() && !stack?.some(under => under.key === 'faceEdit')) closeFaceEdit();
    if (sheet?.key === 'voice' || sheet?.key === 'defVoice') {
      const slot = sheet.key === 'defVoice' ? slotOf(String(sheet.arg || '')) : undefined;
      prepareVoice(sheet, slot);
      const mode = voiceMode();
      V.vocLocal = mode ? '1' : '0';
      V.slotEditor = mode || ttsEngine() === 'fish' ? '1' : '0';
      V.vocLinked = mode === 'fish' ? '1' : '0';
      V.vocDirect = !mode || mode === 'direct' ? '1' : '0';
      V.vocReplace = mode === 'fish' && !voiceNew() ? '1' : '0';
      V.vocInternal = V.slotvocInternal = internalVoiceId();
      V.vocInternalOn = mode && mode !== 'direct' && internalVoiceId() ? '1' : '0';
      // The sheet follows the engine in use: what a voice is found by, its description (Irodori · Gemini keep one), Fish's 정보 채우기.
      const engine = voiceEngine(), source = VOICE_SOURCE[engine] || VOICE_SOURCE.fish!;
      V.vocDesign = (mode ? mode === 'design' && voiceDesigns() : voiceDesigns() || (voiceHasCaption() && !voiceNew())) ? '1' : '0';
      for (const id of ['vocKind', 'slotvocKind']) {
        const row = R[id];
        if (row) row.o = [['fish','Fish Audio'], ['direct','직접 등록'], ...(voiceDesigns() ? [['design','설명으로 생성'] as [string,string]] : [])];
      }
      V.vocFish = engine === 'fish' ? '1' : '0';
      // 녹음으로 복제: a new voice on a server of the user's own; what is said in it helps Qwen3-TTS alone.
      V.vocClone = mode === 'direct' && voiceClones() ? '1' : '0';
      V.vocWords = mode === 'direct' && voiceClones() && engine === 'qwen3' ? '1' : '0';
      // A Fish voice has a page of its own (fish.audio/m/<id>): a link beside the box, once what is typed is a voice's id.
      const page = voicePage();
      for (const id of ['vocFishInput','slotvocFishInput']) if (R[id]) Object.assign(R[id], { link: page ? [page, 'Fish Audio에서 열기'] : null });
      for (const id of ['vocSource','slotvocSource']) if (R[id]) Object.assign(R[id], { n: source[0], ph: source[1], link: page ? [page, 'Fish Audio에서 열기'] : null });
    }
    // 목소리 ⋯ shows the list tools of the engine in use.
    if (sheet?.key === 'menu:목소리') V.vocEngine = voiceEngine();
    // 이 채팅 노트 › 인물: read when that tab comes up; forgotten once the note is not open, so another chat is read afresh.
    if (sheet?.key === 'note' && sheet.tab === 1) void loadNoteOutfits(() => { if (host?.isConnected) api?.redraw(); });
    // Its search box too: the next opening fills it with that reply's names, not what was typed last time.
    // 이 채팅 노트 › 소리: the music list and the bot's choices, read when that tab comes up.
    if (sheet?.key === 'note' && sheet.tab === 3) void loadNoteSound(() => { if (host?.isConnected) api?.redraw(); });
    // 말로 고치기: its 프리셋, read once (a chip's 4th item is its act, chipsHtml); what the model answered is let go
    // once the sheet is not open.
    if (sheet?.key === 'tell') { loadTellPresets(() => { if (host?.isConnected) api?.redraw(); }); if (R.tellPresets) R.tellPresets.o = tellPresetChips() as unknown as ShellRow['o']; }
    if (!stack?.some(under => under.key === 'tell')) forgetTell();
    if (!stack?.some(under => under.key === 'note')) { forgetNoteOutfits(); V[NOTE_FIND_FIELD] = ''; forgetNoteSound(); V[NOTE_SOUND_FIND] = ''; }
    if (sheet?.key === 'note') {
      if (R.noteChatStyle) R.noteChatStyle.o = noteStyles('chat');
      if (R.noteBotStyle) R.noteBotStyle.o = noteStyles('bot');
      // 메인 태거 노트 프리셋 · 노트 프리셋: lists that come up; 앞에 붙일 말 only for a note that still has one.
      for (const tab of ['chat', 'bot'] as const) {
        const side = tab === 'chat' ? 'Chat' : 'Bot', main = R[`note${side}Main`], pick = R[`note${side}Pick`];
        if (main) main.o = noteMainOptions(tab);
        const main2 = R[`note${side}Main2`];
        if (main2) main2.o = noteMainOptions(tab, true);
        if (pick) pick.o = notePickOptions(tab);
        V[`note${side}Old`] = noteHasBefore(tab) ? '1' : '0';
      }
    }
    // 기본 목소리: the engine its slots are for, over the section.
    V.dfvEngine = defaultVoiceEngine();
    // 프리셋으로 채우기: only where it has something to do (Fish, with the 48 kinds on show).
    V.dfvMake = canMakeSlots() ? '1' : '0';
    V.dfvFill = canFillSlots() ? '1' : '0';
    // A slot's sheet: whose 빠르기 · 번역 · 모델 its rows are, and the model only while Fish speaks.
    if (sheet?.key === 'defVoice') {
      const selected = slotOf(String(sheet.arg || ''));
      V.dfvRoll = canMakeSlots() && isKindSlot(selected) ? '1' : '0';
      showSlot(selected);
      // The list under it (the 목소리 screen, or its sheet) is on 기본 목소리 again: picking a voice moved the list to
      // 여 · 남, and going back would land there, a tab away from the next slot to fill.
      if (api) api.SCOPE['목소리'] = 3;
      if (R.dfvRate) R.dfvRate.o = slotRates();
      if (R.dfvLanguage) R.dfvLanguage.o = slotLanguages();
      V.dfvFish = ttsEngine() === 'fish' ? '1' : '0';
      // 가져올 곳: the id of the voice the slot holds, and the link to its page (Fish).
      const held = slotOf(String(sheet.arg || '')), page = slotPage(held);
      if (R.dfvSource) Object.assign(R.dfvSource, { link: page ? [page, 'Fish Audio에서 열기'] : null });
    }
    if (sheet?.key === 'char') {
      V.charVoice = hasVoiceCard() ? '1' : '0';
      // 목소리만: the sheet is the card's (이름 · 목소리); it opens on 이름, whichever tab the list asked for.
      V.charOnly = voiceOnlyOpen() ? '1' : '0';
      if (voiceOnlyOpen() && sheet.tab !== 0 && sheet.tab !== 2) sheet.tab = 0;
      V.faceReady = facesReady() ? '0' : '1';
      // 이 캐릭터만 › 이 캐릭터 닮게: what 설정대로 is now, and 세기 · 충실도 only while this character is drawn after a picture.
      const shared = String(read('card.char_ref_mode') || 'off'), own = String(V.chrRefUse ?? '');
      const sharedName = shared === 'image' ? '정밀 참고' : shared === 'vibe' ? 'Vibe' : '안 씀';
      V.chrRefOn = (own || shared) !== 'off' ? '1' : '0';
      if (R.chrRefUse) R.chrRefUse.o = [['', `설정대로 · ${sharedName}`], ['image', '정밀 참고'], ['vibe', 'Vibe'], ['off', '안 씀']];
      if (R.chrRefStrength) R.chrRefStrength.ph = `비우면 설정대로 (${String(read('card.char_ref_strength') ?? 0.6)})`;
      if (R.chrRefFidelity) R.chrRefFidelity.ph = `비우면 설정대로 (${String(read('card.char_ref_fidelity') ?? 1)})`;
      if (sheet.tab === 3 && facesFor !== sheet) { facesFor = sheet; faceLoading = loadFaces(incomingCostume); }
      if (sheet.tab !== 3) facesFor = null;
      // 외형: 가슴 or 성기 beside 키 · 나이 by who they are in this costume; past the default costume 성별 left empty is
      // the character's, 「기본과 같게」 (an empty tag field is nothing: '[base]' is what follows the default).
      const worn = costumeState();
      V.chrSex = worn.male ? 'm' : 'f';
      for (const row of Object.values(R)) {
        if (row.key === 'chr:costumeGender' && row.o?.length) row.o[row.o.length - 1] = ['', worn.index ? '기본과 같게' : '미정'];
      }
      for (const row of Object.values(R)) {
        if (row.special === 'costume') row.o = costumeOptions();
        if (row.key === 'tvc:gain') row.o = charGains();
        if (row.key === 'tvc:rate') row.o = charRates();
        if (row.key === 'tvc:language') row.o = charLanguages();
        if (row.key === 'tvc:costumeAt') row.o = voiceCostumes();
        if (row.key === 'fce:costume') row.o = faceCostumes();
      }
    }
    const slot = slotNow(R);
    const outputs = sheet?.key === 'nightmare' ? nightmareOutputs() : [];
    V.nmHasOutputs = outputs.length ? '1' : '0';
    for (const row of Object.values(R)) {
      if (!row.key) continue;
      const whole = forSlot(row, slot);
      if (!whole) continue;
      // Only the three image roles can follow the 그림 태그 model.
      if (row.special === 'llmSource' && row.o) { sources ||= row.o; row.o = slot?.startsWith('llm_roles.') ? sources : sources.filter(([value]) => value !== 'follow_main'); }
      if (row.key === 'nai.nightmare_flow' || row.key === 'nai.nightmare_model' || row.key === 'nai.nightmare_sampler') row.o = nightmareOptions(row.key);
      if (row.key === 'nai.nightmare_references') Object.assign(row, {note:nightmareHint()});
      if (row.special === 'rate') row.o = rateOptions();
      if (row.special === 'bundle') row.o = bundleOptions();
      // Every place that shows the note picker shares one list of choices: it is refilled in place.
      if (row.special === 'notePreset' && row.o) row.o.splice(0, row.o.length, ...presetOptions(row.key));
      if (row.special === 'secretText') row.ph = (String(whole.key).includes(':') ? read(String(whole.key)) : read(`${String(whole.key).replace(/_json$/, '')}_configured`)) ? '넣어 둔 것이 있어요 · 새로 붙여 넣으면 바뀌어요' : '붙여 넣기';
      V[row.id] = shown(whole);
      if (row.key === 'nai.nightmare_output' && outputs.length) {
        row.o = outputs;
        if (!outputs.some(([id])=>id === V[row.id])) V[row.id] = '';
      }
    }
    // 빠른 설정: which questions show, and what each key's row says now.
    Object.assign(V, setupFlags(), placeFlags());
    setupRows(R);
    setupSeen = false;
    if (kept.tipDone) V.tipDone = true;
    V.power = read('card.power') !== false;
    V.liteMode = read('card.lite_mode') === true;
    V.theme = shown(THEME);
    V.tint = String(read('card.ui_tint') || 'gold');
    atHome = true;
    // A page of 2.0's own is showing unless page() says otherwise: the frozen UI then sits on its formless tab.
    queueMicrotask(() => { if (host?.isConnected) park(); if (!setupSeen) setupOpen = false; });
  },
  changed(id: string, value: unknown): void {
    if (id === 'tipDone') { kept.tipDone = true; void psSet(UI2_KEY, kept).catch(() => { /* the hint comes back next time: nothing is lost */ }); return; }
    if (id === 'power' || id === 'liteMode') { void write(id === 'power' ? 'card.power' : 'card.lite_mode', !!value).then(()=>api?.redraw()); return; }
    if (id === 'tint') { void write('card.ui_tint', String(value)); return; }
    // 조건 태그: a rule's box, saved when it is left.
    if (tagRulesChange(id, value, text => api?.toast(text))) return;
    // 이 채팅 노트 › 소리 › JEV에게 전할 말: saved when the box is left.
    if (id === NOTE_SOUND_JEV) { void saveNoteSoundJev(String(value ?? '')).then(() => api?.toast('저장했어요'), error => api?.toast(String((error as Error)?.message || error).slice(0, 140))); return; }
    // 이 채팅 노트 › 인물: the bar's 의상 and 옷 상태 for the person picked.
    if (api && noteOutfitsChange(id, value, api.toast)) return;
    // 기본 목소리 › 가져올 곳: a Fish link or id fills the slot (and the list, where the voice is new to it).
    if (id === 'dfvSource') {
      const slot = slotOf(String(opened?.arg || ''));
      if (slot) void slotFromFish(slot, String(value ?? '')).then(said => { if (said) { api?.toast(said); api?.redraw(); } }, error => api?.toast(String((error as Error)?.message || error).slice(0, 140)));
      return;
    }
    const row = id === 'theme' ? THEME : live(api?.R[id]);
    if (!row?.key) return;
    if (row.key === 'tts:cacheMb' && (!Number.isSafeInteger(Number(value)) || Number(value) < 1)) {
      api?.toast('1 이상의 숫자를 MB 단위로 입력해 주세요');
      api?.redraw();
      return;
    }
    if (row.key === 'nai.backend' && value === 'nightmare' && read('nai.backend') !== value) {
      void save(row, value).then(ok => {
        api?.redraw();
        if (ok && host?.isConnected && read('nai.backend') === value && !opened && area === 'link')
          api?.openSheet('nightmareTips', 'Nightmare 추천 설정');
      });
      return;
    }
    if (row.key === 'nai.nightmare_flow') {
      void save(row,value).then(async ok=>{
        api?.redraw();
        if (!ok || !read('nai.nightmare_api_key_configured')) return;
        await refreshNightmareOutputs();
        api?.redraw();
      }).catch(error=>api?.toast(String(error.message || error)));
      return;
    }
    // 기본 목소리만 쓰기, switched on the first time, fills its 48 by itself (storage/tts-store.ts updateTtsSettings):
    // said where they are on show (Fish), as 프리셋으로 채우기 says what it did.
    const kinds = row.key === 'tts:defaultOnly' && value && ttsEngine() === 'fish' ? kindsFilled() : -1;
    void save(row, value).then(() => { const filled = kinds < 0 ? 0 : kindsFilled() - kinds; if (filled > 0) api?.toast(`48칸 중 ${filled}칸을 프리셋 목소리로 채웠어요`); api?.redraw(); });
  },
  locked: (row: ShellRow): boolean | 'gate' => (gated(row) ? 'gate' : locked(row)),
  act(name: string, el: Element, sheet: Sheet | null, event?: MouseEvent): boolean {
    if (sheet?.key === 'voiceCache' && voiceCache) { voiceCache.act(name, el); return true; }
    if (sheet?.key === 'nightmareTips' && api) { nightmareTipsAct(api, name); return true; }
    if (sheet?.key === 'worksManage' && name === '사진 캐시 비우기') {
      workPhotos.clear();
      api?.redraw();
      api?.toast('미리보기 사진 캐시를 비웠어요.');
      return true;
    }
    if(name==='단브루 외형 불러오기' && host?.shadowRoot && api){
      openCharacterWorks(host.shadowRoot,api,true);
      return true;
    }
    if (sheet?.key === 'menu:갤러리' && name === '그림 다시 받기') {
      const sent = downloadPictureFile(Number(el.getAttribute('data-file-key')));
      api?.toast(sent ? '파일 다운로드를 요청했어요' : '파일이 만료됐거나 다운로드가 차단됐어요');
      if (!sent) api?.redraw();
      return true;
    }
    if (sheet?.key === 'menu:갤러리' && name === '임시 파일 비우기') {
      clearPictureFiles();
      api?.redraw();
      return true;
    }
    if (sheet?.key === 'update224All' && name === '조건 태그 보기' && api) {
      api.go('draw');
      api.openSheet('tagRules', '조건 태그');
      return true;
    }
    if (api && (sheet?.key === 'defVoice' || sheet?.key === 'voice') && sourceAction(name, tools(api, '목소리'))) return true;
    if (api && (sheet?.key === 'fishImport' || sheet?.key === 'fishWelcome')) return fishImportAct(api, name);
    if (name === '저장 데이터 최적화' && api) { askWork(api, optimization); return true; }
    if (name === '설정 닫기') { closeWindow(); return true; }
    // 이 채팅 노트 › 이 노트의 스타일 고르기 › 스타일 설정: the 스타일 place, where a style is made and edited. The note shown
    // on its own over the chat has no window behind it: the window is opened at that place.
    if (name === '스타일 설정' && sheet?.key === 'note') { if (settingsShown() && !alone) api?.go('styles'); else void openAt({ place: 'styles' }); return true; }
    // 표정 편집: 누끼, 허용 범위, a file, 저장 (back to the faces) and 취소.
    if (sheet?.key === 'faceEdit' && faceEditOpen() && api) {
      const ui = api;
      if (name === '표정 크게 보기') {
        const url = el.querySelector('img')?.src;
        if (url) openImagePeek(url, null, { zoom: true });
        return true;
      }
      void faceEditAct(name, pickFile).then(reply => {
        if (!reply) { ui.toast(`${name} · 아직 연결되지 않았어요`); return; }
        if (reply.done) ui.closeLayer('back');
        if (reply.said) ui.toast(reply.said);
        ui.redraw();
      }, error => ui.toast(String((error as Error)?.message || error).slice(0, 160)));
      return true;
    }
    // 기록: what the sheet shows is copied as text, or the log is emptied.
    if (name === '기록 복사') { void navigator.clipboard?.writeText(logText()).then(() => api?.toast('기록을 복사했어요'), () => api?.toast('복사하지 못했어요')); return true; }
    if (name === '기록 비우기') { clearLog(); api?.redraw(); api?.toast('기록을 비웠어요'); return true; }
    // ComfyUI › 워크플로 › 도움말: the sheet over this one (뒤로 comes back to the workflow).
    if (name === '도움말' && sheet?.key === 'nightmare') { api?.openSheet('nightmareHelp', 'Nightmare 도움말'); return true; }
    if (name === '도움말' && sheet?.key === 'comfy') { api?.openSheet('comfyHelp', 'ComfyUI 도움말'); return true; }
    // ComfyUI › 도움말: the text as Markdown, to paste to a model beside the workflow.
    if (name === '도움말 복사' && (sheet?.key === 'comfyHelp' || sheet?.key === 'nightmareHelp')) { void navigator.clipboard?.writeText(sheet.key === 'nightmareHelp' ? NIGHTMARE_HELP : COMFY_HELP).then(() => api?.toast('도움말을 복사했어요'), () => api?.toast('복사하지 못했어요 · 글을 길게 눌러 긁어 주세요')); return true; }
    // 스크롤 기록 · 태그 진단: what the sheet shows is copied as text; the scroll record is emptied; the last reply is looked at.
    if (name === '스크롤 기록 복사' || name === '진단 복사') {
      const text = name === '진단 복사' ? probeText() : scrollText();
      if (!text) { api?.toast('복사할 것이 없어요'); return true; }
      void navigator.clipboard?.writeText(text).then(() => api?.toast('복사했어요'), () => api?.toast('복사하지 못했어요'));
      return true;
    }
    if (name === '스크롤 기록 비우기') { clearScroll(); api?.redraw(); api?.toast('스크롤 기록을 비웠어요'); return true; }
    // A list's ⋯ › 파일로: that list exported or added to from a file, there (it sent the reader to 관리 › 백업). The
    // character list is the scope on show (이 채팅 or 전역).
    if (sheet?.key === 'menu:캐릭터' && api && (name === '내보내기' || name === '불러오기')) {
      // 캐릭터: the people picked, with their voice cards, faces and pictures (chars-file.ts), in a sheet of its own.
      const ui = api;
      if (name === '내보내기') { ui.closeLayer('sheet'); ui.openSheet('charExport', '내보내기'); return true; }
      void chooseFile(() => { if (host?.isConnected) api?.redraw(); }).then(found => { if (found) { ui.closeLayer('sheet'); ui.openSheet('charFile', '불러오기'); } }, error => ui.toast(String((error as Error)?.message || error).slice(0, 160)));
      return true;
    }
    // 목소리 ⋯ › 기본 목소리: 프리셋 · 내보내기 · 불러오기 (the slots, not the list: lists-voice.ts).
    if (sheet?.key === 'menu:목소리' && api && name.startsWith('기본 목소리 ')) return VOICE_LIST.act(name, tools(api, '목소리')) === true;
    if (sheet?.key.startsWith('menu:') && api && (name === '내보내기' || name === '불러오기')) {
      const kinds: Record<string, string> = { 스타일: '스타일', 캐릭터: listIsGlobal() ? '캐릭터 · 전역' : '캐릭터 · 이 채팅', 목소리: '목소리 목록', 음악: '음악 목록', 효과음: '효과음 목록' };
      const kind = kinds[sheet.key.slice('menu:'.length)], ui = api;
      if (kind) return backupAct(`${kind} ${name}`, '', { toast: ui.toast, redraw: ui.redraw, go: ui.go, confirm: (question, run) => confirm(question, run, ui) });
    }
    // A 기본 목소리 slot's sheet: hear the voice it holds, or take it away (the engine's own default speaks then).
    if (sheet?.key === 'defVoice' && api) {
      const slot = slotOf(String(sheet.arg || '')), ui = api;
      if (!slot) return false;
      if (name === '이 칸만 새로 만들기') { startSlotVoices(ui, slot); return true; }
      if (name === '▶ 듣기') { const voice = slotVoice(slot); if (!voice) { ui.toast('아직 고른 목소리가 없어요'); return true; } void audition(voice.fishId, 0, { engine: ttsEngine() }).catch(error => ui.toast(String((error as Error)?.message || error).slice(0, 140))); return true; }
      if (name === '비우기') { void setSlot(slot, '').then(() => { ui.toast(`비웠어요 · ${slotEmptied(slot)}`); ui.redraw(); }); return true; }
    }
    // 인물: a person opens in the 캐릭터 sheet over the note (back comes to it), or is taken out of their roster.
    if (sheet?.key === 'note' && api) {
      const ui = api, fail = (error: unknown): void => ui.toast(String((error as Error)?.message || error).slice(0, 140));
      const kit = {
        toast: ui.toast,
        edit: (id: string, global: boolean): void => {
          void editPerson(id, global).then(found => { if (!found) { ui.toast('캐릭터 목록에서 찾지 못했어요'); return; } noteOutfitsStale(); ui.openSheet('char', id); }, fail);
        },
        remove: (id: string, global: boolean, who: string): void => {
          confirm(global ? `전역 캐릭터 「${who}」 지우기 · 모든 채팅에서 빠져요` : `「${who}」 지우기`, async () => { await removePerson(id, global); noteOutfitsStale(); ui.toast('지웠어요'); ui.redraw(); }, ui);
        },
      };
      if (noteOutfitsAct(name, kit)) return true;
    }
    if (sheet?.key === 'note' && api && name.startsWith('노트 소리')) {
      const ui = api;
      // A tick in 곡 고르기 keeps the list where it was (drawn again, it would start from the top).
      const root = el.getRootNode() as ParentNode, kept = el.closest('.tilescroll')?.scrollTop ?? 0;
      void noteSoundAct(name).then(said => {
        if (said) ui.toast(said);
        ui.redraw();
        const list = root.querySelector('.tilepop .tilescroll');
        if (list && kept) list.scrollTop = kept;
      }, error => ui.toast(String((error as Error)?.message || error).slice(0, 140)));
      return true;
    }
    if (sheet?.key === 'note' && api && /^노트 (프리셋|메인) · |^노트 프리셋 저장/.test(name)) {
      const ui = api;
      void notePresetAct(name, ui.V[NOTE_PRESET_FIELD]).then(said => { if (said) { if (name.startsWith('노트 프리셋 저장')) ui.V[NOTE_PRESET_FIELD] = ''; ui.toast(said); ui.redraw(); } }, error => ui.toast(String((error as Error)?.message || error).slice(0, 140)));
      return true;
    }
    if (name === '마지막 답장으로 진단') { void runProbe(() => { if (host?.isConnected) api?.redraw(); }); return true; }
    if (!api) return false;
    const ui = api;
    // ▶ on a tile: the list the tile is in plays it (a list in a sheet too, such as the voices opened from a character).
    const lib = el.closest<HTMLElement>('[data-pick]')?.dataset.pick || '';
    if (el.matches('[data-play]') && LISTS[lib]) return LISTS[lib]!.act(name, tools(ui, lib));
    // The costume card's ⤢ (or its bare picture), and a 옷장 tile's: the picture large, nothing picked.
    const zoom = sheet?.key === 'char' ? /^코스튬 크게 보기(?: · (\d+))?$/.exec(name) : null;
    if (zoom) {
      const url = zoom[1] ? costumePicture(Number(zoom[1])) : charPicture('코스튬 그림') || charPicture('코스튬 기본 표정');
      if (url) openImagePeek(url, null); else ui.toast('아직 그림이 없어요 · ✎로 그리거나 골라요');
      return true;
    }
    // A picture row's picture opens it large, over the window.
    const big = el.matches('button.thumb') ? /^(.+) 크게 보기$/.exec(name) : null;
    if (big) { const url = HOOKS.thumb({ n: big[1] }); if (url) openImagePeek(url, null); return true; }
    // 폴더로 under a list: the same sheet an item's ⋯ opened.
    const filed = !sheet ? /^(.+) · 폴더로$/.exec(name) : null;
    if (filed && listNow()?.move) { ui.openSheet('item', filed[1]!); return true; }
    // 빠른 설정: the buttons of the place. Nothing is saved before 적용.
    if (area === 'setup' && !sheet) {
      const key = setupKeyOf(name);
      if (key) { checkSetupKey(key); return true; }
      if (setupPreset(name)) { ui.redraw(); return true; }
      if (name === '처음대로') { resetSetup(); ui.redraw(); return true; }
      if (name === '적용') {
        void applySetup().then(done => {
          if (!done) return;
          // The roster place is asked and moved in front of the reader; the page stays until that is done.
          // 표정 · 배경 after it, once that sheet is closed: one question at a time.
          // 노트 last, the same way.
          const notes = done.notes ? () => askNoteMove(ui, done.notes!) : undefined;
          const sprites = done.sprites ? () => askSpriteMove(ui, done.sprites!, undefined, notes) : notes;
          if (done.move) { askRosterMove(ui, done.move, undefined, sprites); return; }
          if (sprites) { sprites(); return; }
          ui.toast(done.count ? `적용했어요 · ${done.count}개 바꿈` : '바뀐 것이 없어요'); ui.go('home');
        },
          error => { ui.redraw(); ui.toast(`적용하지 못했어요 · ${String((error as Error)?.message || error)}`); });
        return true;
      }
    }
    // 캐릭터 ⋯: the model writes a character from a description, or from lorebook entries and personas picked in the sheet.
    if (sheet?.key === 'charMake' && name === '캐릭터 만들기') {
      ui.toast('캐릭터를 만드는 중…');
      void makeFromText(String(read('ui:charAsk') || ''), listIsGlobal()).then(async said => { await write('ui:charAsk', ''); ui.closeLayer('sheet'); ui.toast(said); ui.redraw(); }, error => ui.toast(String((error as Error)?.message || error).slice(0, 160)));
      return true;
    }
    // A Risu picture is picked: the job the sheet was opened for takes it, says what it did, and the sheets close.
    if (sheet?.key === 'assets' && assetsAct(name, said => { ui.closeLayer(assetsGoBack() ? 'back' : 'sheet'); ui.toast(said); ui.redraw(); })) return true;
    // 다른 봇에서 가져오기: a bot, then the people ticked in its roster.
    if (sheet?.key === 'charBots') {
      if (botsAct(name)) { ui.redraw(); return true; }
      if (name === '고른 캐릭터 가져오기') {
        // Said at the foot of the window as it goes, and kept there until the next (as a file read in).
        if (adoptRunning()) { ui.toast('가져오는 중이에요', true); return true; }
        ui.toast('가져오는 중…', true);
        void adoptPicked(listIsGlobal(), text => ui.toast(text, true)).then(said => { ui.closeLayer('sheet'); ui.toast(said); ui.redraw(); }, error => ui.toast(String((error as Error)?.message || error).slice(0, 160)));
        return true;
      }
    }
    // A job's sheet (work.ts): 취소, the yes, 닫기.
    if (sheet?.key === 'work' && workAct(name)) return true;
    // 조건 태그: a new rule, the first one back, a rule switched or taken out.
    if (sheet?.key === 'tagRules') {
      const done = tagRulesAct(name);
      if (done) { void done.then(said => { if (said) ui.toast(said); ui.redraw(); }, error => ui.toast(String((error as Error)?.message || error).slice(0, 140))); return true; }
    }
    if (sheet?.key === 'perms' && name === '다시 검사') { loadPerms(() => { if (host?.isConnected) api?.redraw(); }); return true; }
    // 안 쓰는 캐릭터 기억: everything found starts ticked; what is left ticked is deleted after a yes.
    if (sheet?.key === 'orphans') {
      if (name.startsWith('안 쓰는 기억 · ')) { if (toggleOrphan(name.slice('안 쓰는 기억 · '.length))) ui.redraw(); return true; }
      if (name.startsWith('안 쓰는 기억 묶음 · ')) { if (toggleOrphanGroup(name.slice('안 쓰는 기억 묶음 · '.length))) ui.redraw(); return true; }
      if (name === '고른 것 지우기') {
        if (!orphansPicked()) { ui.toast('지울 것을 골라 주세요'); return true; }
        askWork(ui, {
          title: `${orphansPicked()}개 지우기`, question: '플러그인 저장소에서 아래 것을 지워요. 봇과 그림 파일은 그대로예요. 지운 것은 되돌릴 수 없어요.',
          lines: pickedLines(), go: '지우기', tone: 'bad', run: cleanPicked,
          then: () => { void loadOrphans(() => api?.redraw()); },
        });
        return true;
      }
    }
    // 말로 고치기 (a character): its 프리셋 list, and the model's plan as a log, each in a popup over the sheet.
    if (sheet?.key === 'tell' && (name === '모델에게 시키기' || name.startsWith('말로 고치기 · ') || name.startsWith('말 프리셋'))) {
      // What is in the box now, typed or not yet saved (the box saves when it is left).
      const text = (): string => String(ui.V.tellText ?? read('ui:tellText') ?? '');
      void tellAct(name, {
        text, lore: () => (ui.V.tellLore ?? read('ui:tellLore')) !== false,
        setText: async words => { ui.V.tellText = words; await write('ui:tellText', words); },
        redraw: () => { if (host?.isConnected) ui.redraw(); }, toast: ui.toast,
        done: () => { ui.closeLayer('back'); ui.redraw(); },
      });
      return true;
    }
    // 모델에게 정리 맡기기: the request goes to the model; its changes are a second sheet to tick, then one apply.
    if (sheet?.key === 'sort' && name === '정리안 받기') {
      ui.toast('정리안을 받는 중…');
      void propose(String(read('ui:askText') || ''), String(read('ui:askSource') || '')).then(count => { if (count) ui.openSheet('sortPick', '정리안'); else ui.toast('바꿀 것이 없다는 답이에요'); }, error => ui.toast(String((error as Error)?.message || error).slice(0, 160)));
      return true;
    }
    // 캐릭터 ⋯ › 모델에게 맡기기: the box's words go to the model; its plan is ticked and applied in the talk itself.
    if (sheet?.key === 'charAgent' && agentAct(name, {
      text: () => String(ui.V.agentText ?? read('ui:agentText') ?? ''),
      // The box keeps what is typed in it across a redraw while it is in use, so it is emptied (or filled) itself too.
      setText: async words => { ui.V.agentText = words; const box = host?.shadowRoot?.querySelector<HTMLTextAreaElement>('[data-in="agentText"]'); if (box) box.value = words; await write('ui:agentText', words); },
      redraw: () => { if (host?.isConnected) ui.redraw(); }, toast: ui.toast,
    })) return true;
    if (sheet?.key === 'sortPick') {
      if (name.startsWith('정리안 · ')) { if (toggleProposal(Number(name.slice('정리안 · '.length)))) ui.redraw(); return true; }
      if (name === '고른 것 적용') {
        void applyProposals().then(async count => { await write('ui:askText', ''); await write('ui:askSource', ''); ui.closeLayer('sheet'); ui.toast(`${count}개를 적용했어요`); ui.redraw(); }, error => ui.toast(String((error as Error)?.message || error).slice(0, 160)));
        return true;
      }
    }
    if (sheet?.key === 'charExport') {
      if (exportAct(name)) return true;
      if (name === '파일로 내보내기') {
        ui.toast('파일을 만드는 중…');
        void runExport().then(said => { ui.closeLayer('sheet'); ui.toast(said); }, error => ui.toast(String((error as Error)?.message || error).slice(0, 160)));
        return true;
      }
    }
    if (sheet?.key === 'charFile') {
      if (fileAct(name)) return true;
      if (name === '고른 캐릭터 불러오기') {
        // Each step is said at the foot of the window as it goes, and stays there until the next (a big file takes a while).
        if (fileRunning()) { ui.toast('불러오는 중이에요', true); return true; }
        ui.toast('불러오는 중…', true);
        void runFile(text => ui.toast(text, true)).then(said => { ui.closeLayer('sheet'); ui.toast(said); ui.redraw(); }, error => ui.toast(String((error as Error)?.message || error).slice(0, 160)));
        return true;
      }
    }
    // 로어북 관리 및 가져오기 (chars-lore.ts): tiles ticked (with Shift, all between), 스캔, 캐릭터 로어 in and out, 가져오기.
    if (sheet?.key === 'charImport') {
      const fail = (error: unknown): void => ui.toast(String((error as Error)?.message || error).slice(0, 160));
      if (loreTap(name, !!event?.shiftKey)) { ui.redraw(); return true; }
      if (name === '로어북 스캔') {
        const run = async (): Promise<void> => { ui.toast('로어북을 스캔하는 중…', true); await scanLore().then(said => { ui.toast(said); ui.redraw(); }, fail); };
        // What was put in by hand goes with a scan: asked first when there is any.
        if (loreHasSet()) confirm('캐릭터 로어를 스캔 결과로 바꾸기', run, ui); else void run();
        return true;
      }
      if (name === '캐릭터 로어에 넣기' || name === '캐릭터 로어에서 빼기') { void keepLore(name === '캐릭터 로어에 넣기').then(said => { ui.toast(said); ui.redraw(); }, fail); return true; }
      if (name === '고른 것 가져오기') {
        if (loreBusy()) { ui.toast('하는 중이에요', true); return true; }
        ui.toast('캐릭터로 만드는 중…', true);
        void importLore(listIsGlobal()).then(said => { ui.closeLayer('sheet'); ui.toast(said); ui.redraw(); }, fail);
        return true;
      }
    }
    if (sheet?.key === 'personaImport') {
      if (name.startsWith('가져올 것 · ')) { if (toggleImport(name.slice('가져올 것 · '.length))) ui.redraw(); return true; }
      if (name === '고른 것 가져오기') {
        ui.toast('캐릭터로 만드는 중…');
        void runImport(listIsGlobal()).then(said => { ui.closeLayer('sheet'); ui.toast(said); ui.redraw(); }, error => ui.toast(String((error as Error)?.message || error).slice(0, 160)));
        return true;
      }
    }
    // The row a button sits on says what it is about (two rows can both have a 비우기).
    const where = String((ui.R[el.closest<HTMLElement>('[data-id]')?.dataset.id || ''] as { n?: string } | undefined)?.n || '');
    if (buttonAct(name, where, sheet ? sheet.key : atHome ? 'home' : area, { toast: ui.toast, redraw: ui.redraw, confirm: (question, run) => confirm(question, run, ui), work: spec => askWork(ui, spec) })) return true;
    if (sheet?.key === 'char' && voiceAct(name, { toast: ui.toast, redraw: ui.redraw })) return true;
    // The 표정 tab's buttons, and the three under a picked face.
    if (sheet?.key === 'char' && sheet.tab === 3 && FACE_LIST.act(name, tools(ui, 'faceEdit-list'))) return true;
    const list = listNow();
    if (listOf(sheet)?.sheetAct?.(name, tools(ui, LIST_OF[area] || '')) === true) return true;
    // 선택 모드 › 폴더로: the same sheet a single item's ⋯ opens, for everything ticked.
    if (list?.move && !sheet && name === '폴더로 옮기기') { ui.openSheet('item', '*'); return true; }
    // The toolbar opens the same folder form as the move sheet, without a selection.
    if (list?.addFolder && sheet?.key === 'item' && name === '새 폴더 만들기') {
      void list.addFolder(String(ui.V[NEW_FOLDER] || '')).then(() => { ui.V[NEW_FOLDER] = ''; ui.closeLayer('sheet'); ui.toast('폴더를 만들었어요'); ui.redraw(); }, error => ui.toast(String((error as Error)?.message || error).slice(0, 140)));
      return true;
    }
    // A list whose items have no folders: its small sheets (a new background, the sample places) and one item's ⋯.
    if (list && !list.move && sheet?.key === 'item') {
      const kit = tools(ui, LIST_OF[area] || '');
      if (list.itemAct?.(name, String(sheet.arg || ''), kit) || list.act(name, kit)) return true;
    }
    if (list?.move && sheet?.key === 'item') {
      const key = LIST_OF[area] || '', kit = tools(ui, key);
      const ids = sheet.arg === '*' ? kit.chosen() : [String(sheet.arg || '')];
      const moved = async (folder: string): Promise<void> => { await list.move!(ids, folder); kit.clear(); kit.close(); ui.toast(`${ids.length}개 옮겼어요`); ui.redraw(); };
      const fail = (error: unknown): void => ui.toast(String((error as Error)?.message || error).slice(0, 140));
      if (name.startsWith('폴더로:')) { void moved(name.slice(4)).catch(fail); return true; }
      // The sheet's first rows: to the other list (캐릭터: 전역 캐릭터로 · 이 채팅으로), as a tile set down on that tab.
      const tab = /^탭으로:(\d+)$/.exec(name);
      if (tab && list.toTab) { void list.toTab(ids, Number(tab[1])).then(said => { kit.clear(); kit.close(); ui.toast(said); ui.redraw(); }, fail); return true; }
      if (name === '새 폴더로' && list.addFolder) { void list.addFolder(String(ui.V[NEW_FOLDER] || '')).then(folder => { ui.V[NEW_FOLDER] = ''; return moved(folder); }).catch(fail); return true; }
    }
    // 활성화 (the bar's switch): on while everything it is about is on; a press turns it all off, or all on.
    const sw = list?.isOn && list.setOn && !sheet ? /^(.+) · 활성화$/.exec(name) : null;
    if (sw && list) {
      const ids = switched(ui, LIST_OF[area]!, sw[1] === '고른 것' ? null : sw[1]!).filter(id => list.isOn!(id) !== undefined);
      if (!ids.length) { ui.toast(sw[1] === '고른 것' ? '고른 것이 없어요' : '켜고 끌 것이 없어요'); return true; }
      const on = !ids.every(id => list.isOn!(id));
      void list.setOn!(ids, on).then(() => {
        const limited = on && ids.some(id => list.isOn!(id) === false);
        ui.toast(limited ? '같은 이름의 전역 캐릭터는 한 명만 켤 수 있어요' : (ids.length > 1 ? ids.length + '개를 ' : '') + (on ? '켰어요' : '껐어요'));
        ui.redraw();
      }, error => ui.toast(String((error as Error)?.message || error).slice(0, 140)));
      return true;
    }
    if (list && !sheet && list.act(name, tools(ui, LIST_OF[area]!))) return true;
    // 소리 › 기본 목소리만 쓰기 › 빈 칸: the empty kinds take the nearest sample voice.
    if (!sheet && area === 'sound' && name === '기본 목소리 48종 만들기') { startSlotVoices(ui); return true; }
    if (!sheet && area === 'sound' && name === '프리셋으로 채우기') { void fillSlotsFromPresets().then(said => { ui.toast(said); ui.redraw(); }, error => ui.toast(String((error as Error)?.message || error).slice(0, 140))); return true; }
    if (!sheet && area === 'manage') {
      // The row a button sits on says what it is about: two rows have a 처음으로.
      const where = String((ui.R[el.closest<HTMLElement>('[data-id]')?.dataset.id || ''] as { n?: string } | undefined)?.n || '');
      // What is kept for nobody (rosters, folders, picture records): a sheet to tick, the ticked ones deleted after a yes.
      if (where === '안 쓰는 기억') { ui.openSheet('orphans', '안 쓰는 기억'); return true; }
      if (backupAct(name, where, { toast: ui.toast, redraw: ui.redraw, go: ui.go, confirm: (question, run) => confirm(question, run, ui) })) return true;
    }
    return act(name, sheet, ui);
  },
  done: (): boolean => done(),
  nav(name: string): boolean {
    if(name==='단브루에서 원작 캐릭터 가져오기' && host?.shadowRoot && api){
      api.openSheet('charWorks','원작 캐릭터 가져오기');
      return true;
    }
    // The first tile of two lists is not "add one": 배경 asks for a place to draw, 갤러리 starts picking several.
    if (api && !opened && area === 'bgs' && name === '새 배경') { api.openSheet('item', 'bg+'); return true; }
    if (api && !opened && area === 'gallery' && name === '선택 모드') { api.MULTI['갤러리'] = api.MULTI['갤러리'] ? null : new Set(); api.redraw(); return true; }
    if (api && opened?.key === 'menu:배경' && name === '샘플 장소로 그리기') { api.closeLayer('sheet'); api.openSheet('item', 'bg-samples'); return true; }
    // A row of a list's ⋯ menu.
    if (opened?.key.startsWith('menu:') && api) {
      const list = listNow();
      if (list?.act(name, tools(api, LIST_OF[area] || ''))) return true;
    }
    if (name === 'V5 할당량') { forgetQuota(); api?.redraw(); api?.toast('할당량을 다시 읽어요'); return true; }
    return false;
  },
  body(sheet: Sheet): string | undefined {
    if (!api) return undefined;
    if (sheet.key === 'voiceCache') return voiceCache?.body();
    if (sheet.key === 'nightmareTips') return nightmarePlan().html;
    if (sheet.key === 'faceEdit' && faceEditOpen()) return faceEditBody();
    if (sheet.key === 'news') return newsBody();
    if (sheet.key === 'nightmareHelp') return comfyHelpBody(NIGHTMARE_HELP);
    if (sheet.key === 'comfyHelp') return comfyHelpBody();
    if (sheet.key === 'charImport') return loreBody();
    if (sheet.key === 'personaImport') return importBody();
    if (sheet.key === 'charExport') return exportBody();
    if (sheet.key === 'charFile') return fileBody();
    if (sheet.key === 'orphans') return orphansBody();
    if (sheet.key === 'perms') return permsBody();
    if (sheet.key === 'tagRules') return tagRulesBody();
    if (sheet.key === 'work') return workBody();
    if (sheet.key === 'charBots') return botsBody();
    if (sheet.key === 'fishImport') return fishImportBody();
    if (sheet.key === 'sortPick') return proposalsBody();
    if (sheet.key === 'charAgent') return agentBody();
    if (sheet.key === 'log') return logBody();
    if (sheet.key === 'scrollLog') return scrollBody();
    if (sheet.key === 'tagProbe') return probeBody();
    if (sheet.key === 'note' && sheet.tab === 1) return noteOutfitsBody(api.V);
    if (sheet.key === 'note' && sheet.tab === 3) return noteSoundBody(api.V);
    const list = listNow();
    if (sheet.key === 'item' && list?.move) return moveBody(list, api.V[NEW_FOLDER], sheet.arg === '+');
    // A list with no folders: the place sheets, or the one thing an item's ⋯ can do.
    if (sheet.key === 'item' && list) return placeBody(String(sheet.arg || ''), api.V[NEW_PLACE_FIELD]) ?? `<section><h2>이것</h2><div class="card"><div class="row"><div class="name"><span>지우기</span></div><div class="ctl"><button class="btn sm bad" data-act="삭제">삭제</button></div></div></div></section>`;
    return body(sheet, api);
  },
  items: (lib: { menuKey?: string; sheet?: string }, query: { key: string; find: string; scope: number }) => {
    // With no chat open, 캐릭터 opens on 다른 채팅 (once): there is no 이 채팅 to show, and a bot is picked there instead.
    if (lib.menuKey === '캐릭터' && api && query.scope === 0 && !chatOpen() && !otherShown) {
      otherShown = true; api.SCOPE['캐릭터'] = 2; query = { ...query, scope: 2 };
      setTimeout(() => api?.redraw(), 0);
    }
    return listItems(lib, query);
  },
  gallerySelection,
  costumeSource,
  pick(key: string, id: string): boolean {
    // A folder of 캐릭터 is picked with one tap (its buttons come up: 수정 · 들어가기 · 복제 · 삭제) and opened with a second.
    if (key === '캐릭터' && api && /^folder:./.test(id)) { if (api.SEL[key] !== id) return false; api.SEL[key] = undefined; }
    // A face already picked and tapped again opens its editor (the 1.x window), not the shell's mock sheet.
    if (key === 'faceEdit-list' && api && opened?.key === 'char') { if (api.SEL[key] !== id) return false; FACE_LIST.act(`${id} · 편집`, tools(api, key)); return true; }
    if (LISTS[key]?.pick?.(id) === true) return true;
    // A picture tapped again once it is the one picked (갤러리, 배경) opens it large, as its bar's 크게 보기 does: these
    // lists have no sheet to open, and the shell said 「아직 연결되지 않았어요」.
    if (api && ((key === '갤러리' && !api.MULTI[key]) || key === '배경') && api.SEL[key] === id && !/^(folder|more):/.test(id) && LISTS[key]?.act(`${id} · 크게 보기`, tools(api, key))) return true;
    // In a character picker, take the current voice from a default slot before the library can open its editor.
    if (key === '목소리' && opened?.key === 'voices' && sheetBelow()?.key === 'char') {
      const picker = opened;
      const voiceKey = id.startsWith(SLOT_ID) ? slotVoice(id.slice(SLOT_ID.length) as Slot)?.key : id;
      if (!voiceKey) { api?.toast('이 칸은 비어 있어요. 다른 목소리를 골라 주세요.'); return true; }
      void chooseVoice(voiceKey).then(done => {
        if (opened !== picker) return;
        if (!done) { api?.toast('캐릭터 카드나 목소리를 찾지 못했어요'); return; }
        api?.closeLayer('back');
        const overridden = read('tts:defaultOnly') && read('tts:defaultOverCard');
        api?.toast(overridden ? '저장했어요. 재생에는 「목소리를 정한 캐릭터도」 설정이 우선해요.' : '목소리를 정했어요');
        api?.redraw();
      }).catch(() => api?.toast('목소리를 저장하지 못했어요'));
      return true;
    }
    // Picking for a slot: the slots themselves are no voice to pick.
    if (key === '목소리' && id.startsWith(SLOT_ID) && opened?.key === 'voices' && sheetBelow()?.key === 'defVoice') { api?.toast('여 · 남 · 전체 탭에서 목소리를 골라요'); return true; }
    // 목소리 › 기본 목소리: a slot's tile opens its sheet, as a character's 목소리 tab.
    if (key === '목소리' && id.startsWith(SLOT_ID) && api) { const label = slotLabel(id.slice(SLOT_ID.length)); if (label) api.openSheet('defVoice', label); return true; }
    // The voice list opened from a slot's sheet: a tap fills the slot and goes back.
    if (key === '목소리' && opened?.key === 'voices' && sheetBelow()?.key === 'defVoice' && !id.startsWith(SLOT_ID)) {
      const slot = slotOf(String(sheetBelow()?.arg || ''));
      if (slot) void setSlot(slot, id).then(() => { api?.closeLayer('back'); api?.toast('기본 목소리를 정했어요'); api?.redraw(); });
      return true;
    }
    return false;
  },
  title(sheet: Sheet): string | undefined {
    // 말로 고치기 is about the character whose sheet it was opened from, by name.
    if (sheet.key === 'tell' && sheetBelow()?.key === 'char') return `${CHAR_LIST.title?.() || '캐릭터'} · 말로 고치기`;
    if (sheet.key === 'faceEdit') return faceEditTitle();
    if (sheet.key === 'charFolder') return folderTitle();
    if (sheet.key !== 'item' || !listNow()) return listOf(sheet)?.title?.();
    if (listNow()!.move) return sheet.arg === '+' ? '새 폴더' : listNow()!.sendTo?.().length ? '옮기기' : '폴더로 옮기기';
    return sheet.arg === 'bg+' ? '새 배경' : sheet.arg === 'bg-samples' ? '샘플 장소' : '더 보기';
  },
  foot: (sheet: Sheet): [string, string?][] | undefined => {
    if (sheet.key === 'voiceCache') return voiceCache?.foot();
    if (sheet.key === 'nightmareTips') return nightmarePlan().foot;
    return sheet.key === 'nightmare' ? nightmareFoot() : sheet.key === 'work' ? workFoot() : sheet.key === 'charImport' ? loreFoot() : sheet.key === 'faceEdit' && faceEditOpen() ? faceEditFoot() : listOf(sheet)?.foot?.();
  },
  // 그림 › 모든 그림에 › 지금 보내는 것
  sent: (): SentLine[] => likenessSent(),
  /**
   * A picture pasted (from the clipboard, into a box) or dropped (from the files). On the costume card it is read as
   * 내 파일 is: its looks go in, and it becomes the costume's picture if it has none. On the styles it becomes a style
   * from its NovelAI settings, one style per picture, as 그림 파일에서 스타일 읽기.
   */
  image: (spot: string, files: File[]): boolean => {
    const ui = api;
    if (!ui) return false;
    const fail = (error: unknown): void => ui.toast(String((error as Error)?.message || error).slice(0, 160));
    if (spot === 'faceEdit' && opened?.key === 'faceEdit') { void faceEditImage(files[0]!).catch(fail); return true; }
    if (spot === 'costume' && opened?.key === 'char') {
      ui.toast('그림에서 외형을 읽는 중…');
      void looksFromPicture(files[0]!).then(said => { ui.toast(said); ui.redraw(); }, fail);
      return true;
    }
    if (spot === 'lib:styles' || (spot.startsWith('lib:') && area === 'styles')) {
      void (async () => {
        const made: string[] = [];
        for (const [n, file] of files.entries()) {
          ui.toast(files.length > 1 ? `그림에서 스타일을 읽는 중… ${n + 1} / ${files.length}` : '그림에서 스타일을 읽는 중…');
          const name = file.name && file.name !== 'image.png' ? file.name.replace(/\.[a-z0-9]+$/i, '') : '';
          made.push(await styleFromPicture(file, name));
        }
        ui.toast(made.length > 1 ? `스타일 ${made.length}개를 만들었어요` : `「${made[0]}」 스타일을 만들었어요`); ui.redraw();
      })().catch(fail);
      return true;
    }
    return false;
  },
  thumb: (row: { n?: string }): string => (opened?.key === 'style' ? stylePicture(String(row.n || '')) : opened?.key === 'char' ? charPicture(String(row.n || '')) : drawPicture(String(row.n || ''))),
  thumbStatus: (row: { n?: string }): string => opened?.key === 'char' && row.n === '예시 그림' ? editingExampleStatus() : '',
  // A tile row's picture: 이 채팅 노트's styles show their 참고컷.
  tile: (row: { id?: string; key?: string }, value: string): string => (row.id === 'noteChatStyle' || row.id === 'noteBotStyle' ? styleLookById(value) : row.key === 'chr:costume' ? costumePicture(Number(value)) : row.key === 'fce:costume' ? faceCostumePicture(value) : ''),
  // 목소리만 (chars-voiceonly.ts): a voice card with no roster person has 이름 and 목소리 alone.
  tabs: (key: string): number[] | undefined => (key === 'char' && voiceOnlyOpen() ? [0, 2] : undefined),
  // 캐릭터: no new character where there is no roster yet (이 채팅 with no chat open, 다른 채팅 before a bot is picked).
  canAddFolder: (key: string): boolean => !!LISTS[key]?.addFolder,
  canAdd: (key: string, scope: number): boolean => !(key === '캐릭터' && ((scope === 0 && !chatOpen()) || (scope === 2 && !otherPicked()))),
  // A list shows only the buttons that work: 캐릭터's 참고컷 and 목소리 buttons come with those tabs.
  // While TTS is on a character picked has a second line, 목소리: 자동 (a voice picked the way 소리 설정 says: JEV, the
  // 글 모델 or 임베딩), the 목소리 tab to pick one from the list, or theirs taken off. A folder and 전역 캐릭터 ↔ 이 채팅
  // have no button of their own: the bar's ⋯ opens 옮기기, or the tile is dragged onto the folder or the tab (dropTab).
  acts: (name: string | undefined, own: BarAct[] | undefined, lib?: { sheet?: string }, picked?: string): BarAct[] | undefined => (name === '캐릭터' && String(picked || '').startsWith('folder:') ? [['수정', 'open', 'charFolder'], ['들어가기'], ['복제'], ['삭제', 'bad']] : name === '캐릭터' && String(picked || '').startsWith('voice:') ? [['수정', 'open'], ['캐릭터로 만들기'], ['삭제', 'bad'], ...(read('tts:enabled') === true ? [...VOICE_ROW, ['목록', 'open', 'char', 2] as BarAct, ['비우기'] as BarAct] : [])] : name === '캐릭터' ? [['수정', 'open'], ['참고컷 생성'], ['복제'], ['삭제', 'bad'], ...(read('tts:enabled') === true ? [...VOICE_ROW, ['목록', 'open', 'char', 2] as BarAct, ['비우기'] as BarAct] : [])] : lib?.sheet === 'faceEdit' ? [['그리기'], ['편집'], ['지우기']] : own),
  // 선택 모드: the same line, for everyone ticked.
  // 활성화: true (on) · false (off) for the bar's switch, undefined where the list or the one picked has none. Nothing
  // ticked yet in 선택 모드 shows it on, so the bar does not change shape with the first tick.
  onState: (key: string, picked: string | null): boolean | undefined => {
    const list = LISTS[key];
    if (!api || !list?.isOn || !list.setOn) return undefined;
    const known = switched(api, key, picked).map(id => list.isOn!(id)).filter(on => on !== undefined);
    return known.length ? known.every(Boolean) : picked === null ? true : undefined;
  },
  multiActs: (name: string | undefined): BarAct[] => {
    if (name !== '캐릭터') return [];
    const actions: BarAct[] = [['참고컷 생성']];
    if (read('tts:enabled') === true) actions.push(...VOICE_ROW, ['비우기']);
    return actions;
  },
  quota: () => quotaNow(refreshLoaded),
  status,
  // The version chip beside them, its dot on until 업데이트 내역 was opened on this device.
  version: versionChip,
  // Risu 권한 beside it: marked while Risu refuses one of the permissions the plugin works by.
  perms: permsChip,
  // The switches beside 빠른 설정 (삽화 · TTS · BGM · 효과음); a failed switch says why.
  quickToggles,
  // A tile's ▶ while it loads or plays (the list knows).
  playState: (key: string, id: string): string => LISTS[key]?.playState?.(id) || '',
  quickToggle: (id: string): Promise<void> => quickToggle(id).catch(error => api?.toast(String((error as Error)?.message || error).slice(0, 140))),
  sum,
  // 기본 목소리's rows (소리, and a slot's sheet) end in the voice the slot holds.
  state: (row: ShellRow & { n?: string; note?: string }): string | [string, string] => {
    if (row.n === '기록') return `${getEventCount()} / ${DEBUG_MAX}개`;
    const slot = row.id === 'dfvPick' ? slotOf(String(opened?.arg || '')) : slotOf(String(row.n || '')) && /^dfv/.test(String(row.id || '')) ? slotOf(String(row.n || '')) : undefined;
    return slot ? slotState(slot) : state(row);
  },
  top(id: string): string { area = id; return ''; },
  below: (sheet: Sheet): string | undefined => sheet.key === 'worksManage' ? workFiles() : sheet.key === 'menu:갤러리' ? recentDownloads() :
    (sheet.key === 'tell' ? tellBelow(String(api?.V.tellText ?? read('ui:tellText') ?? '')) : sheet.key === 'assets' ? assetsBelow(String(api?.V['find:assets'] || '')) : sheet.key === 'char' && sheet.tab === 2 ? voicePicksBody() : sheet.key === 'note' && sheet.tab === 0 ? notePresetsBody(api?.V[NOTE_PRESET_FIELD], 'chat') : sheet.key === 'note' && sheet.tab === 2 ? notePresetsBody(api?.V[NOTE_PRESET_FIELD], 'bot') : undefined),
  /** A tile set down on a folder goes in it (on ‹ 전체, out of its folder); on another tile it takes its place where the list has an order of its own. */
  // `ids`: a ticked tile dragged in 선택 모드 takes every ticked tile along (the folders among them stay where they are).
  drop(key: string, id: string, onto: string, ids?: string[]): boolean {
    const list = LISTS[key];
    if (!list || !api) return false;
    const ui = api, fail = (error: unknown): void => ui.toast(String((error as Error)?.message || error).slice(0, 140));
    const all = (ids?.length ? ids : [id]).filter(one => !one.startsWith(BOX) && !one.startsWith('more:'));
    if (!all.length) { ui.toast('폴더는 옮기지 않아요'); return true; }
    const many = all.length > 1 ? `${all.length}개를 ` : '';
    if (onto.startsWith(BOX) && list.move) {
      const folder = onto.slice(BOX.length);
      // What went into a folder is no longer on show: its ticks go with it.
      void list.move(all, folder).then(() => { for (const one of all) ui.MULTI[key]?.delete(one); ui.toast(folder ? `${many}폴더에 넣었어요` : `${many}폴더 밖으로 뺐어요`); ui.redraw(); }, fail);
      return true;
    }
    if (onto.startsWith(BOX) || onto.startsWith('more:')) return true;
    if (list.reorder) { void list.reorder(all, onto).then(() => ui.redraw(), fail); return true; }
    ui.toast(list.move ? '폴더 위에 놓으면 그 폴더에 들어가요' : '이 목록은 순서를 바꾸지 않아요');
    return true;
  },
  /** A tile set down on a tab goes to that tab's list (캐릭터: 전역 캐릭터 ↔ 이 채팅), where the list says the tab takes it. */
  tabTakes: (key: string, scope: number): boolean => LISTS[key]?.tabTakes?.(scope) === true,
  dropTab(key: string, id: string, scope: number, ids?: string[]): boolean {
    const list = LISTS[key];
    if (!api || !list?.toTab || list.tabTakes?.(scope) !== true) return false;
    const ui = api, all = (ids?.length ? ids : [id]).filter(one => !one.startsWith(BOX) && !one.startsWith('more:'));
    if (!all.length) { ui.toast('폴더는 옮기지 않아요'); return true; }
    // What went to the other list is no longer on show: its ticks go with it.
    void list.toTab(all, scope).then(said => { for (const one of all) ui.MULTI[key]?.delete(one); ui.toast(said); ui.redraw(); }, error => ui.toast(String((error as Error)?.message || error).slice(0, 140)));
    return true;
  },
  tail: (id: string): string | undefined => (id === 'setup' ? setupTail(api?.R || {}) : undefined),
  page(id: string): string | null {
    atHome = false;
    if (id === 'sound') loadVoiceUsage(() => { if (host?.isConnected && area === 'sound') api?.redraw(); });
    // A visit to 배경 reads its two lists again: the bot may have changed, and pictures may have been drawn since.
    if (id === 'voices' && !opened && voiceEngine()) queueMicrotask(() => {
      if (api && area === 'voices' && !opened && !atHome && host?.isConnected) offerFishImport(api);
    });
    if (id !== area && id === 'bgs') void loadPlaces();
    // 캐릭터 come to: the bot's lorebook is scanned for its people ahead of 로어북 관리 및 가져오기, once (chars-lore.ts).
    if (id !== area && id === 'chars') { void loadCharacters(true); setTimeout(prescanLore, 800); }
    area = id;
    // 빠른 설정 starts from the settings as they are, every time it is come to.
    if (id === 'setup') {
      setupSeen = true;
      if (!setupOpen) { setupOpen = true; void loadSetup(() => { if (host?.isConnected) api?.redraw(); }); }
      return setupReady() ? null : '<div class="wrap"><p class="hint">지금 설정을 읽는 중…</p></div>';
    }
    return null;
  },
};

/**
 * A button outside the window (the 옴니 뷰어's 설정, a speaker's name) asks for one of its places, or a person's sheet
 * there on one of its tabs. The window opens, or is already open, and goes there. False when the 1.x window is in use.
 */
interface Wanted { place: string; person?: string; personId?: string; face?: string; costume?: number; tab?: number; sheet?: string; people?: () => Promise<string[]>; outside?: boolean }
let wanted: Wanted | null = null;
async function openAt(spec: Wanted): Promise<boolean> {
  // 이 채팅 노트's 인물 search: who the reply it was opened from names (none given: the newest reply's).
  if (spec.sheet === 'note') notePeopleFrom(typeof spec.people === 'function' ? spec.people : null);
  // 이 채팅 노트 with the settings window shut: the sheet on its own over the chat, at once.
  if (spec.sheet === 'note' && !settingsShown() && await openAlone(spec)) return true;
  const openTab = Reflect.get(globalThis, '__OMNI_OPEN_SETTINGS__');
  if (typeof openTab !== 'function') return false;
  // The window opened for this sheet alone (it was shut): closing the sheet shuts it again (sheetClosed).
  wanted = { ...spec, outside: !settingsShown() };
  const opening = Promise.resolve((openTab as (tab: string) => Promise<void>)('dashboard'));
  const done: Promise<void> = opening.then(() => {}, () => {});
  windowOpening = done;
  void done.then(() => { if (windowOpening === done) windowOpening = null; });
  await opening;
  if (wanted && host?.isConnected) arrive();
  return true;
}
/**
 * The settings window's opening, while it is under way. The sheet is up before it ends (the window goes up early), and
 * its 닫기 does nothing until the window is done: a sheet closed that soon shuts the window once it is (sheetClosed).
 */
let windowOpening: Promise<void> | null = null;
function arrive(): void {
  const spec = wanted, ui = api;
  wanted = null;
  if (!spec || !ui) return;
  // A person to open: the list behind the sheet reads no picture meanwhile (see holdCharacterTiles).
  const visit = ++arrival;
  personComing = !!spec.person;
  sheetFromOutside = false;
  ui.go(spec.place);
  // A sheet of the place (이 채팅 노트 from the ✒️ under a reply, the side menu or the deck).
  if (spec.sheet) {
    ui.openSheet(spec.sheet, spec.sheet === 'note' ? '이 채팅 노트' : spec.sheet, spec.tab ?? 0);
    sheetFromOutside = !!spec.outside;
  }
  openPerson(ui, spec, visit);
}

function openPerson(ui: Api, spec: Wanted, visit: number): void {
  if (!spec.person) return;
  const fromNote = spec.sheet === 'note';
  const root = host?.shadowRoot;
  const busy = document.createElement('div');
  if (spec.face && root) {
    busy.setAttribute('role', 'status');
    busy.style.cssText = 'position:absolute;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;gap:10px;background:#121118db;color:white;font-size:14px';
    const ring = document.createElement('i');
    ring.style.cssText = 'width:20px;height:20px;border:2px solid #ffffff40;border-top-color:white;border-radius:50%;animation:playspin .8s linear infinite';
    busy.append(ring, `${spec.person} 감정 불러오는 중…`);
    root.append(busy);
  }
  void findCharacter(spec.person, spec.personId).then(async found => {
    if (visit !== arrival || !host?.isConnected) return;
    if (!found) {
      if (!fromNote) ui.V['find:캐릭터'] = spec.person;
      if (spec.face) ui.toast('등록된 인물을 찾지 못해 이름으로 검색했어요');
      return;
    }
    if (fromNote) {
      if (!await editPerson(found.id, found.global) || visit !== arrival || opened?.key !== 'note' || !host?.isConnected) return;
      noteOutfitsStale();
    } else {
      ui.SCOPE['캐릭터'] = found.global ? 1 : 0;
      ui.redraw();
    }
    if (spec.face) ui.SEL['faceEdit-list'] = spec.face;
    incomingCostume = spec.costume;
    try { ui.openSheet('char', found.id, spec.face ? 3 : spec.tab); }
    finally { incomingCostume = undefined; }
    sheetFromOutside = !!spec.outside;
    if (spec.face) await faceLoading;
  }).catch(() => ui.toast('캐릭터를 열지 못했어요')).finally(() => {
    busy.remove();
    if (visit !== arrival) return;
    personComing = false;
    if (!host?.isConnected) return;
    ui.redraw();
    if (spec.face && opened?.key === 'char' && opened.tab === 3) {
      root?.querySelector('.item.on[data-pick="faceEdit-list"]')?.scrollIntoView({ block: 'nearest' });
    }
  });
}
let arrival = 0;
/** A person is being looked up to open in their sheet (the viewers' 수정): the list behind it holds its pictures. */
let personComing = false;
/**
 * The sheet open now came from outside the window (the viewers' 수정, a note from the chat) and the window was opened for
 * it: closing it (✕, Esc, or ✕ on a sheet over it) closes the window too, rather than leaving the settings to be shut
 * after it. Not when a place was gone to instead (the rail, a card): the window is in use then.
 */
let sheetFromOutside = false, closing = false;
function sheetClosed(): void {
  if (alone) { endAlone(); return; }
  if (!sheetFromOutside) return;
  sheetFromOutside = false;
  // A place gone to closes the sheet and draws the place at once, in the same turn (go(): sync runs, and says so).
  closing = true;
  queueMicrotask(() => { if (!closing) return; closing = false; void Promise.resolve(windowOpening).then(() => closeWindow()); });
}
Reflect.set(globalThis, '__OMNI_UI2_OPEN__', openAt);

/**
 * 이 채팅 노트 on its own: it was the whole settings window opened (the frozen UI painted under it first) for one sheet.
 * Now the same window, its page hidden and its back clear, shows only the sheet: on the right on a wide screen, from
 * the bottom on a phone (the shell's sheet is both already). It is drawn before anything is read; the note fills in as
 * it comes. Closing the sheet closes it; the settings window opened meanwhile takes the window over as it is.
 */
let alone = false;
const settingsShown = (): boolean => { const read = Reflect.get(globalThis, '__OMNI_TTS_SETTINGS_OPEN__'); return typeof read === 'function' && !!read(); };
async function openAlone(spec: Wanted): Promise<boolean> {
  const risu = risuHost();
  if (typeof risu?.showContainer !== 'function') return false;
  const made = host ?? build();
  if (!api) return false;
  if (made.parentElement !== document.body) document.body.append(made);
  // The frozen UI's window stays in the page once shut: hidden while the note is over the chat, so the chat shows.
  document.getElementById('nx-shell')?.style.setProperty('visibility', 'hidden');
  if (!alone) { forgetQuota(); void loadNotes(() => { if (host?.isConnected) api?.redraw(); }); }
  api.go('notes');
  alone = true;
  made.classList.add('alone');
  api.openSheet('note', '이 채팅 노트', spec.tab ?? 0);
  openPerson(api, spec, ++arrival);
  try { await risu.showContainer('fullscreen'); } catch (error) { endAlone(); throw error; }
  return true;
}
function endAlone(): void {
  if (!alone) return;
  alone = false;
  host?.classList.remove('alone');
  if (host?.parentElement === document.body) host.remove();
  document.getElementById('nx-shell')?.style.removeProperty('visibility');
  if (!settingsShown()) void Promise.resolve(risuHost()?.hideContainer?.()).catch(() => { /* already hidden */ });
}


function build(): HTMLElement {
  const made = document.createElement('div');
  made.id = 'nx-ui2';
  const root = made.attachShadow({ mode: 'open' });
  avatarRoot(root);
  // .alone: only the sheet, over the chat (see openAlone).
  root.innerHTML = `<style>${shellCss}.u2body { height: 100%; } :host(.alone) { background: transparent; } :host(.alone) .app { display: none; } :host(.early) { position: fixed; inset: 0; z-index: 2147483000; display: block; }</style><div class="u2body">${shellMarkup}</div>`;
  watchStores(() => { if (host?.isConnected) api?.redraw(); });
  watchNightmareRestore(() => { if (host?.isConnected) api?.redraw(); });
  onFolderDataChange(() => { if (host?.isConnected) api?.redraw(); });
  onPictures(() => { if (host?.isConnected) api?.redraw(); });
  onCharacters(() => { if (host?.isConnected) api?.redraw(); });
  // 저장하는 곳 tapped in 캐릭터 ⋯: asked, then moved in the work sheet.
  onRosterMove(place => { if (api) askRosterMove(api, place); });
  watchPlaces(() => api);
  onChatNote(() => { if (host?.isConnected) api?.redraw(); });
  onFaces(() => { if (host?.isConnected) api?.redraw(); }, target => { openFaceEdit(target, () => { if (host?.isConnected) api?.redraw(); }); api?.openSheet('faceEdit', target.label); });
  onStyleLooks(() => {
    if (!host?.isConnected) return;
    if (opened?.key !== 'note') { api?.redraw(); return; }
    // Keep the picker, its scroll position and the focused tile mounted while previews arrive.
    root.querySelectorAll<HTMLElement>('[data-note-style]').forEach(pic => {
      if (pic.style.backgroundImage) return;
      const url = styleLookById(pic.dataset.noteStyle || '');
      if (!url) return;
      pic.style.backgroundImage = `url(${JSON.stringify(url)})`;
      pic.textContent = '';
      pic.classList.remove('word');
    });
  });
  onPlayState(() => { if (host?.isConnected) api?.redraw(); });
  void psGet(UI2_KEY).then(saved => { if (saved && typeof saved === 'object' && (saved as { tipDone?: unknown }).tipDone === true) { kept.tipDone = true; if (host?.isConnected) api?.redraw(); } }).catch(() => { /* the hint shows: the default */ });
  onSaveError(error => api?.toast(`저장하지 못했어요 · ${String((error as Error)?.message || error)}`));
  // The shell's scripts ask a document for their nodes: this is that document, for the shadow tree.
  const view = {
    querySelector: (selector: string) => root.querySelector(selector),
    querySelectorAll: (selector: string) => root.querySelectorAll(selector),
    getElementById: (id: string) => root.getElementById(id),
    addEventListener: (type: string, listener: EventListener, options?: AddEventListenerOptions | boolean) => root.addEventListener(type, listener, options),
    createElement: (tag: string) => document.createElement(tag),
    get activeElement() { return root.activeElement; },
    body: root.querySelector<HTMLElement>('.u2body')!,
    documentElement: made,
  };
  const shell = {} as Api;
  host = made;
  runShell(view, HOOKS, shell);
  api = shell;
  mountWorkSettings(root,shell);
  mountWorks(root,shell);
  // ⚡ and a first install open the place, not the 1.x sheet.
  quickSetupPlace(() => api?.go('setup'));
  return made;
}

/**
 * The settings window is opening and the 2.0 window was made before: it goes on the page at once, over everything, at
 * the home (or where it was asked to go), before the 1.x pane is painted; paintUi2 then moves it into that pane. False
 * the first time (nothing made yet: it is made with the pane) or while a note is shown on its own.
 */
Reflect.set(globalThis, '__OMNI_UI2_EARLY__', (): boolean => {
  if (!host || !api || alone) return false;
  forgetQuota();
  host.classList.add('early');
  document.body.append(host);
  if (wanted) arrive(); else api.go('home');
  return true;
});

/** Called after every paint of the frozen UI: puts the 2.0 window over it and keeps the 1.x pane slotted. */
export function paintUi2(tab: string): void {
  const shell = document.getElementById('nx-shell');
  if (!shell) return;
  const made = host ?? build();
  // Put up early (see __OMNI_UI2_EARLY__): it is in the pane now, and already where it was to go.
  const early = made.classList.contains('early');
  made.classList.remove('early');
  // The note shown on its own, and now the settings window: the window is the settings' again, the note open in it.
  if (alone) { alone = false; made.classList.remove('alone'); }
  shell.style.removeProperty('visibility');
  if (made.parentElement !== shell) {
    // A new opening of the window: the same shell, back at the home unless it was opened on a tab for a reason.
    shell.append(made);
    if (!early) forgetQuota();
    void loadNotes(refreshLoaded);
    void loadNewsSeen().then(refreshLoaded);
    void loadBundles(refreshLoaded);
    void loadFolderData().then(refreshLoaded, () => {
      if (host?.isConnected) api?.toast('저장 위치를 읽지 못했어요. 설정을 다시 열어 주세요.');
    });
    // Already at its place if it went up early (going there again would throw away a scroll begun meanwhile).
    const homeVisit = !wanted && (tab === 'dashboard' || !TAB_PLACE[tab]);
    if (wanted) arrive(); else if (early && (tab === 'dashboard' || !TAB_PLACE[tab])) api?.redraw(); else api?.go((tab !== 'dashboard' && TAB_PLACE[tab]) || 'home');
    if (homeVisit) void offerUpdateNotice(includePrompts => {
      if (!api || !made.isConnected || !atHome || opened || alone || wanted) return false;
      api.openSheet(includePrompts ? 'update224All' : 'update224', '2.2.4 업데이트');
      return true;
    });
    return;
  }
  if (wanted) arrive(); else api?.redraw();
}


