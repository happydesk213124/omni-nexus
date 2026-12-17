import type { TtsRequest } from '../services/tts-runtime';
import { popupEnabled } from '../services/emotion-popup-settings';
import { currentEmotionBot, findSprite, makeSprite, spriteLooks, type EmotionBot } from '../services/emotion-assets';
import { makeSpeakerLooks, makeUnlistedSpeaker } from '../services/speaker-looks';
import { rosterIdOf } from '../domain/emotion/face-owner';
import { refreshCostumeNames, rosterOwnerOf, rosterSpeaker } from '../services/costume-names';
import { speakerCostume } from '../services/speaker-costume';
import { resolveTtsSpeaker } from '../domain/tts/identity';
import { baseExpression, DEFAULT_EXPRESSION, expressionOfTone } from '../domain/emotion/emotions';
import { emotionData, subscribeEmotion } from '../storage/emotion-store';
import { onFolderDataChange } from '../storage/folder-data';
import { ttsData } from '../storage/tts-store';
import { readPicture } from '../storage/shot-inlay';
import { viewerPrefs } from '../storage/viewer-prefs';
import { onViewerCoverChange, viewerCovering, omniWindowUp, onHostScreenChange } from '../services/viewer-presence';
import { mountPortrait, type Portrait } from '../viewer/emotion-window';
import { screenImage, screenImageKept, SPRITE_BOX } from '../viewer/shrink';

async function portraitSource(path: string): Promise<string> {
  const outline = viewerPrefs().outline;
  const kept = screenImageKept(path, outline);
  if (kept) return kept;
  const raw = await readPicture(path);
  const bytes = raw instanceof Uint8Array ? raw : raw instanceof ArrayBuffer ? new Uint8Array(raw) : null;
  if (!bytes?.length) throw new Error('감정 에셋을 읽지 못했어요.');
  return screenImage(path, bytes, SPRITE_BOX, outline);
}

export function createEmotionPopup(doc: SafeDocument, report: (error: unknown) => void) {
  let window: ReturnType<typeof mountPortrait> | undefined, bot: EmotionBot | null = null;
  let portrait = { name: '', personId: '', face: '', costume: 0 };
  let epoch = 0, key = '', message = '', disposed = false;
  let make: (() => void) | undefined;
  const faces = new Map<string, string>();
  let away = false;
  const covered = () => away || viewerCovering() || omniWindowUp();
  const enabled = () => !disposed && popupEnabled();
  function reset() {
    epoch++; key = message = portrait.name = ''; bot = null; make = undefined; faces.clear();
    void window?.then(w => w.dispose()).catch(report);
    window = undefined;
  }
  const check = () => {
    if (!key) return;
    if (!enabled()) return reset();
    void window?.then(w => w.cover(covered())).catch(report);
  };
  const stops = [subscribeEmotion(check), onFolderDataChange(check), onViewerCoverChange(check), onHostScreenChange(check)];
  const act = (what: 'sheet' | 'note' | 'close' | 'make') => {
    if (what === 'close') return reset();
    if (!enabled() || covered()) return;
    if (what === 'make') return make?.();
    const open = Reflect.get(globalThis, '__OMNI_UI2_OPEN__');
    const { name: speaker, personId, face, costume } = portrait;
    const target = what === 'note'
      ? { place: 'notes', sheet: 'note', tab: 1, people: async () => [speaker] }
      : { place: 'chars', person: speaker, personId, face, costume, tab: 3 };
    if (typeof open === 'function') void Promise.resolve(open(target)).catch(report);
  };
  async function show(request: TtsRequest) {
    const { segment, context, messageId } = request;
    if (segment.kind !== 'dialogue' || !segment.speaker || !enabled() || viewerCovering()) return;
    const next = JSON.stringify([context.scope, messageId, segment.id, segment.speaker, segment.tone, segment.costume, segment.text]);
    if (next === key) return;
    key = next; make = undefined;
    const mine = ++epoch, active = () => epoch === mine && enabled();
    const { rosterScope, characterId } = context;
    const who = bot?.id === characterId ? bot : await currentEmotionBot();
    if (!active()) return;
    if (!who || who.id !== characterId) return reset();
    bot = who;
    await refreshCostumeNames(who.id, rosterScope);
    if (!active()) return;
    let person = resolveTtsSpeaker(segment.speaker, ttsData().characters, rosterScope) ?? rosterSpeaker(who.id, segment.speaker);
    const speaker = person?.name || segment.speaker;
    const gender = person?.gender === 'unknown' ? rosterSpeaker(who.id, speaker)?.gender : person?.gender;
    if (message !== messageId) { faces.clear(); message = messageId; }
    const face = expressionOfTone(segment.tone, emotionData().settings.words) || faces.get(speaker) || DEFAULT_EXPRESSION;
    faces.set(speaker, face);
    const costume = speakerCostume(person, who.id, segment.costume);
    const p: Portrait = { name: speaker, face: baseExpression(face)?.label || face, gender, action: '' };
    const paint = async () => {
      if (!active()) return;
      const target = await (window ??= mountPortrait(doc, act));
      if (active()) await target.cover(covered());
      if (active()) {
        const owner = person && (rosterOwnerOf(who.id, person.id) || person.id);
        portrait = { name: p.name, personId: rosterIdOf(owner || ''), face, costume };
        await target.show({ ...p });
      }
    };
    const generate = async (manual: boolean) => {
      if (!active() || !p.action) return;
      const choice = p.action;
      let retry = choice;
      p.action = ''; p.message = choice === '외형 생성' ? '외형 만드는 중…' : '그리는 중…';
      try {
        await paint();
        if (!active()) return;
        if (choice === '외형 생성') {
          const seen = { said: [segment.text], sessionId: context.sessionId };
          if (!person) person = await makeUnlistedSpeaker(p.name, who, rosterScope, seen);
          else await makeSpeakerLooks(person, who, seen);
          retry = '감정 생성';
          p.gender = person.gender;
        }
        if (!person || !popupEnabled()) return;
        const made = await makeSprite(person, face, who, manual, costume);
        if (!active()) return;
        p.src = await portraitSource(made.path);
        p.action = '리롤'; p.message = '';
      } catch (error) {
        p.action = retry; p.message = String((error as Error)?.message || error);
      }
      await paint();
    };
    const sprite = person && await findSprite(person, face, who, costume);
    if (!active()) return;
    if (sprite) {
      try { p.src = await portraitSource(sprite.path); }
      catch { p.message = '그림을 읽지 못했어요.'; }
    }
    if (!active()) return;
    // An existing Omni drawing already has an owner. Resolve looks on demand for bot assets.
    const looks = sprite?.source === 'omni' || (person && await spriteLooks(person, who, costume));
    if (!active()) return;
    p.action = !looks ? '외형 생성' : sprite ? '리롤' : '감정 생성';
    make = () => { void generate(true).catch(report); };
    if (!sprite && looks && emotionData().settings.autoGenerate) await generate(false);
    else await paint();
  }
  return {
    show(r: TtsRequest) {
      const job = show(r), started = epoch;
      void job.catch(error => { if (epoch === started) { reset(); report(error); } });
    },
    chatVisible(visible: boolean) {
      if (away === !visible) return;
      away = !visible;
      check();
    },
    reset,
    dispose() { disposed = true; stops.forEach(stop => stop()); reset(); },
  };
}
