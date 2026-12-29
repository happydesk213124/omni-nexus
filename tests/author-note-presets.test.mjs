import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

// 메인 태거 작가의 노트 presets: examples ship read-only, saved rows round-trip, examples never get stored.
const bundle = await build({
  stdin: { contents: `export {mainTaggerNotes,exportAuthorNotePresets,restoreAuthorNotePresets,listAuthorNotePresets,saveAuthorNotePresets,refreshPickedExampleNote} from './src/services/author-note-presets';
export {normalizeAuthorNotePresets,authorNotePresetExamples,noteWordingKey,isFormerQualityNote} from './src/domain/tagging/author-note-presets';
export {read,write} from './src/ui2/store';
export {authorNoteSystemContent,parseSessionAuthorNote} from './src/domain/tagging/session-note';
export {serializeCharacterNote,parseCharacterNote} from './src/domain/tagging/character-note';
export * as notes from './src/ui2/notes';
export {acknowledgePromptDefault} from './src/services/prompt-revisions';
export {loadChatNote, loadNotePresets} from './src/ui2/chatnote';
export {setPrompt,getPrompt,listPrompts,resetPrompt} from './src/services/settings';
export {exportSettingsFile,importSettingsFile,importPromptsFile} from './src/services/settings-transfer';
export {promptText} from './src/config/prompts';`, resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, write: false, format: 'esm', platform: 'node', loader: { '.txt': 'text' },
  define: { __PLUGIN_ID__: '"omni-nexus"', __PLUGIN_VERSION__: '"test"' },
});
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const kv = new Map();
// The shipped pack, as the build injects it.
globalThis.__INLAY_NATIVE_PROMPTS__ = { author_note: readFileSync('prompts/author_note.txt', 'utf8') };
globalThis.risuai = { pluginStorage: { getItem: async k => kv.get(k), setItem: async (k, v) => kv.set(k, v), removeItem: async k => kv.delete(k) } };

test('examples: 퀄리티 향상, the same with 단면도, and the six for 2.0; none about POV (it has a note of its own)', () => {
  const examples = api.authorNotePresetExamples();
  assert.deepEqual(examples.map(row => row.id), ['example-quality', 'example-quality-section', 'example-cinematic', 'example-emotion', 'example-romance', 'example-action', 'example-daily', 'example-scenery']);
  assert.ok(examples.every(row => row.builtin && row.id.startsWith('example-') && row.text.length > 100));
  // POV lives in 내 시점 노트: no example tells the tagger where the viewpoint person goes.
  assert.doesNotMatch(examples.map(row => row.text).join('\n'), /viewpoint person|pov hands|pov crotch/);
  assert.match(examples.find(row => row.id === 'example-cinematic').text, /wide shot[\s\S]*close-up/);
});

test('직접 입력 holds the hand-written note: picking a preset never touches it', async () => {
  await api.setPrompt('author_note', 'my own rules');
  const first = await api.listAuthorNotePresets();
  assert.equal(first.custom, 'my own rules', 'the note written before the update is 직접 입력');
  assert.equal(first.selected, 'custom');
  assert.deepEqual(first.items.filter(row => !row.builtin), [], 'no extra preset is made for it');
  // A pick: the note shows the example, the selection is saved, 직접 입력 stays.
  const pov = first.items.find(row => row.id === 'example-cinematic');
  await api.setPrompt('author_note', pov.text);
  const picked = await api.saveAuthorNotePresets({ selected: 'example-cinematic' });
  assert.equal(picked.custom, 'my own rules');assert.equal(picked.selected, 'example-cinematic');
  const again = await api.listAuthorNotePresets();
  assert.equal(again.custom, 'my own rules', 'going back to 직접 입력 brings the writing back');
  // Typing in 직접 입력 is what changes it.
  assert.equal((await api.saveAuthorNotePresets({ custom: 'edited rules' })).custom, 'edited rules');
  const shipped = first.items.find(row => row.id === 'example-default');
  assert.ok(shipped?.builtin && shipped.name === '기존 노트 (기본값)' && shipped.text === api.promptText('author_note') && shipped.text.length > 0, 'the shipped note is always pickable');
  kv.clear();
});

test('an older save (before 직접 입력) moves 「내 기존 노트」 into 직접 입력 when the note is now an example', async () => {
  const pov = api.authorNotePresetExamples().find(row => row.id === 'example-cinematic');
  await api.saveAuthorNotePresets([{ id: 'kept-x', name: '내 기존 노트', text: 'the note before the update' }]);
  // Simulate the older shape: items only.
  for (const [key, value] of kv) if (value && typeof value === 'object') kv.set(key, { items: value.items });
  await api.setPrompt('author_note', pov.text);
  const listed = await api.listAuthorNotePresets();
  assert.equal(listed.custom, 'the note before the update');
  assert.equal(listed.selected, 'example-cinematic', 'the note on screen is still the example it is');
  kv.clear();
});

// Picking an example copies its text into the note, so rewording 퀄리티 향상 never reached a note picked before.
test('퀄리티 향상 reworded: a note still in its older wording, letter for letter, takes the new one; anything else is left alone', async () => {
  // The ten points as shipped from 2026-12-02 (a checkout may give the file CRLF: the note is the same note).
  const former = readFileSync('tests/fixtures/quality-note-2026-12-02.txt', 'utf8');
  const fresh = api.authorNotePresetExamples().find(row => row.id === 'example-quality').text;
  assert.equal(api.noteWordingKey(former), '2622:a8yw88');
  assert.equal(api.isFormerQualityNote(former), true);
  assert.equal(api.isFormerQualityNote(fresh), false, 'the wording of now is not an older one');
  // The eleven points as shipped on 2026-12-13, before 11 put the tag in the person's own action.
  const last = readFileSync('tests/fixtures/quality-note-2.1.3.txt', 'utf8').trim();
  assert.ok(api.isFormerQualityNote(last));
  assert.doesNotMatch(fresh, /Gaze:|looking at another|looking at girl/);
  assert.doesNotMatch(fresh, /looking at brown hair/);
  const ownAction = 'their own action has "head out of frame"; ';
  assert.match(fresh, /^11 .*heart-shaped pupils/m);
  assert.doesNotMatch(fresh, /head out of frame/);
  const previous = last.replace('With frames on, use "only upper" for a strict waist crop, "upper" if bottoms may show.',
    'bottoms fully out of the picture -> 2::upper body:: in action; bottoms may show -> "upper body shot" instead.');
  assert.equal(api.isFormerQualityNote(previous), true);
  assert.equal(api.isFormerQualityNote(previous.replace(ownAction, '')), true);
  const start = async (note, picker) => { kv.clear(); await api.setPrompt('author_note', note); if (picker) await api.saveAuthorNotePresets(picker); };

  const section = api.authorNotePresetExamples().find(row => row.id === 'example-quality-section');
  for (const preset of [{ id: 'example-quality', text: fresh }, section]) {
    assert.doesNotMatch(preset.text, /Frames on:|first and last visible|wear_state=|source=performer|if natural enabled/);
    assert.match(preset.text, /^2 Continuity: keep pose, position, location and clothing within a scene\./m);
    assert.match(preset.text, /no unmentioned acts/);
    assert.match(preset.text, /^9 Posture: Give each depicted character one posture tag/m);
    assert.doesNotMatch(preset.text, /\bPOV\b|viewer first/i);
    const sharedPosition = 'Always specify the exact shared position in mutual, even in body-part close-ups. Maintain it until the position changes.';
    assert.ok(preset.text.split('\n').find(line => line.startsWith('6 ')).includes(sharedPosition));
    const original = readFileSync('tests/fixtures/quality-note-2.2.12.txt','utf8').replace(/\r\n/g,'\n').trim() + preset.text.slice(fresh.length);
    assert.ok(original.length > preset.text.length);
    await start(original, { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), true);
    assert.equal(await api.getPrompt('author_note'), preset.text);
    await start(original + ' edited', { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), false);
    assert.equal(await api.getPrompt('author_note'), original + ' edited');
    const beforePosition = original.replace(' ' + sharedPosition, '');
    await start(beforePosition, { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), true);
    assert.equal(await api.getPrompt('author_note'), preset.text);
    await start(beforePosition + ' edited', { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), false);
    assert.equal(await api.getPrompt('author_note'), beforePosition + ' edited');
    const recent = beforePosition.replace('Third-person view: protagonist','Non-POV protagonist')
      .replace('Give each depicted character one posture tag in action', 'In POV, put the viewer first in characters and use action for visible movement. For everyone else, give action one posture tag');
    await start(recent, { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), true);
    assert.equal(await api.getPrompt('author_note'), preset.text);
    const priorNote = recent.replace(/^9 Posture: .*$/m, "9 Posture: each non-viewer's action requires one posture tag: standing, sitting, kneeling, squatting, all fours, or lying + on back/on stomach/on side. Required even off-frame, close-up, portrait or face-only; overrides out-of-frame omission. Persist unless message changes it.");
    await start(priorNote, { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), true);
    assert.equal(await api.getPrompt('author_note'), preset.text);
    const previousPosture = priorNote.replace("each non-viewer's action", "each character's action");
    await start(previousPosture, { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), true);
    assert.equal(await api.getPrompt('author_note'), preset.text);
    await start(previousPosture + ' edited', { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), false);
    assert.equal(await api.getPrompt('author_note'), previousPosture + ' edited');
    const previousFrame = previousPosture.replace(/^- Frames on: .*$/m, '- Frames on: frame covers everything visible for each person. "upper" = head to waist. "only upper" = tight upper-body crop above the waist.');
    await start(previousFrame, { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), true);
    assert.equal(await api.getPrompt('author_note'), preset.text);
    await start(previousFrame + ' edited', { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), false);
    assert.equal(await api.getPrompt('author_note'), previousFrame + ' edited');
    const previous = previousFrame.replace(/^2 Continuity: .*$/m, '2 Continuity: keep pose, position, location and clothing within a scene. After time skips or scene changes, infer each from context.');
    await start(previous, { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), true);
    assert.equal(await api.getPrompt('author_note'), preset.text);
    await start(previous + ' edited', { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), false);
    assert.equal(await api.getPrompt('author_note'), previous + ' edited');
    const oldContinuity = previousFrame.replace(/^2 Continuity: .*$/m, '2 Continuity: persist pose, position, location (e.g. bed), wear_state across shots; no random stand/sit jumps or restored clothes.');
    await start(oldContinuity, { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), true);
    assert.equal(await api.getPrompt('author_note'), preset.text);
    await start(oldContinuity + ' edited', { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), false);
    assert.equal(await api.getPrompt('author_note'), oldContinuity + ' edited');
    const lastUpper = oldContinuity.replace(/^- Frames on: .*$/m, '- Frames on: "upper" = head to waist. "only upper" = tight upper-body crop above the waist.');
    await start(lastUpper, { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), true);
    assert.equal(await api.getPrompt('author_note'), preset.text);
    const previousUpper = lastUpper.replace(/^- Frames on: .*$/m, '- Frames on: "only upper" = strict waist crop; "upper" = bottoms may show.');
    await start(previousUpper, { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), true);
    assert.equal(await api.getPrompt('author_note'), preset.text);
    await start(previousUpper + ' edited', { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), false);
    assert.equal(await api.getPrompt('author_note'), previousUpper + ' edited');
    const previousCrop = previousUpper.replace(/^11 .*$/m, '11 Head off-frame → own action: "head out of frame".');
    await start(previousCrop, { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), true);
    assert.equal(await api.getPrompt('author_note'), preset.text);
    const prior = previousCrop.replace(/^- Non-POV protagonist .*$/m, "- Often frame others over the protagonist's shoulder. Rear view → action: 2::back head::, 2::back view::.");
    assert.notEqual(prior, preset.text);
    await start(prior, { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), true);
    assert.equal(await api.getPrompt('author_note'), preset.text);
    await start(prior + ' edited', { custom: '', selected: preset.id });
    assert.equal(await api.refreshPickedExampleNote(), false);
    assert.equal(await api.getPrompt('author_note'), prior + ' edited');
  }
  const shipped = readFileSync('tests/fixtures/quality-note-2.1.6-section.txt','utf8').replace(/\r\n/g,'\n').trim();
  await start(shipped.split('\n12 ')[0], { custom:'', selected:'example-quality' });
  assert.equal(await api.refreshPickedExampleNote(),true);
  assert.equal(await api.getPrompt('author_note'),fresh);
  await start(shipped, { custom:'', selected:section.id });
  assert.equal(await api.refreshPickedExampleNote(),true);
  assert.equal(await api.getPrompt('author_note'),section.text);
  await start(shipped+' edited', { custom:'', selected:section.id });
  assert.equal(await api.refreshPickedExampleNote(),false);
  assert.equal(await api.getPrompt('author_note'),shipped+' edited');
  await start(section.text.replace(fresh, previous), { custom: '', selected: section.id });
  assert.equal(await api.refreshPickedExampleNote(), true);
  assert.equal(await api.getPrompt('author_note'), section.text);

  // Picked, untouched: rewritten, 직접 입력 as it was, the pick as it was; a second start changes nothing.
  await start(former, { custom: 'my own rules', selected: 'example-quality' });
  assert.equal(await api.refreshPickedExampleNote(), true);
  assert.equal(await api.getPrompt('author_note'), fresh);
  const after = await api.listAuthorNotePresets();
  assert.deepEqual([after.custom, after.selected], ['my own rules', 'example-quality']);
  assert.equal(await api.refreshPickedExampleNote(), false);

  // One letter changed: the user's own writing now.
  await start(former.replace('Korean', 'korean'), { custom: '', selected: 'example-quality' });
  assert.equal(await api.refreshPickedExampleNote(), false);
  assert.match(await api.getPrompt('author_note'), /^1 Speech text: korean/);

  // The same words under another pick (직접 입력, another example): not ours to rewrite.
  for (const selected of ['custom', 'example-cinematic']) {
    await start(former, { custom: former, selected });
    assert.equal(await api.refreshPickedExampleNote(), false, selected);
    assert.equal(api.isFormerQualityNote(await api.getPrompt('author_note')), true);
    assert.equal((await api.listAuthorNotePresets()).custom.trim(), former.replace(/\r\n/g, '\n').trim(), '직접 입력 is never touched');
  }

  // A save from before the picker (no pick recorded): rewritten, and the picker then reads the note as that example.
  await start(former, null);
  assert.equal(await api.refreshPickedExampleNote(), true);
  const first = await api.listAuthorNotePresets();
  assert.deepEqual([first.selected, first.custom], ['example-quality', '']);
  kv.clear();
});

test('first run with the untouched shipped note: empty 직접 입력, the shipped note picked', async () => {
  await api.setPrompt('author_note', api.promptText('author_note'));
  const listed = await api.listAuthorNotePresets();
  assert.deepEqual(listed.items.filter(row => !row.builtin), []);
  assert.equal(listed.custom, '');assert.equal(listed.selected, 'example-default');
  kv.clear();
});

test('saved presets round-trip; examples and example ids are never stored', async () => {
  const examples = api.authorNotePresetExamples();
  const saved = await api.saveAuthorNotePresets([
    { id: 'mine', name: '  내   POV ', text: 'a\r\nb' },
    { id: 'example-cinematic', name: 'shadow', text: 'x' },
    { id: 'mine', name: 'dupe', text: 'y' },
    { name: 'no id', text: 'z' },
    ...examples,
  ]);
  const stored = [...kv.values()].find(value => Array.isArray(value?.items));
  assert.equal(typeof stored.custom, 'string', '직접 입력 is kept beside the presets');
  assert.deepEqual(stored.items, [{ id: 'mine', name: '내 POV', text: 'a\nb' }]);
  assert.deepEqual(saved.items.map(row => row.id), ['mine', 'example-default', ...examples.map(row => row.id)]);
  assert.deepEqual((await api.listAuthorNotePresets()).items, saved.items);
});

// Settings files touch the settings row too: only the picker's own row is reset between these.
const resetNotes = () => { for (const key of [...kv.keys()]) if (String(key).includes('author_note_presets')) kv.delete(key); };

test('header EXPORT carries 직접 입력, presets and the pick; IMPORT restores them', async () => {
  await api.setPrompt('author_note', 'note on screen');
  await api.saveAuthorNotePresets({ items: [{ id: 'mine', name: '내 것', text: 'my preset' }], custom: 'my own writing', selected: 'mine' });
  const file = await api.exportSettingsFile();
  const doc = JSON.parse(file);
  assert.deepEqual(doc.author_note_presets, { items: [{ id: 'mine', name: '내 것', text: 'my preset' }], custom: 'my own writing', selected: 'mine' });
  resetNotes();
  await api.setPrompt('author_note', 'something else');
  const result = await api.importSettingsFile(file);
  assert.equal(result.ok, true);
  const listed = await api.listAuthorNotePresets();
  assert.equal(listed.custom, 'my own writing');assert.equal(listed.selected, 'mine');
  assert.deepEqual(listed.items.filter(row => !row.builtin).map(row => row.name), ['내 것']);
  resetNotes();
});

test('an older settings file (no picker) puts its note into 직접 입력 and picks it', async () => {
  await api.setPrompt('author_note', 'current');
  await api.saveAuthorNotePresets({ custom: 'before', selected: 'example-cinematic' });
  const doc = JSON.parse(await api.exportSettingsFile());
  delete doc.author_note_presets; doc.prompts = { ...doc.prompts, author_note: 'the note from the old file' };
  assert.equal((await api.importSettingsFile(JSON.stringify(doc))).ok, true);
  const listed = await api.listAuthorNotePresets();
  assert.equal(await api.getPrompt('author_note'), 'the note from the old file');
  assert.equal(listed.custom, 'the note from the old file', 'the old note is 직접 입력');assert.equal(listed.selected, 'custom');
  // A note that is exactly an example's text picks it and leaves 직접 입력 alone.
  const pov = api.authorNotePresetExamples().find(row => row.id === 'example-cinematic');
  doc.prompts.author_note = pov.text;
  await api.importSettingsFile(JSON.stringify(doc));
  const again = await api.listAuthorNotePresets();
  assert.equal(again.custom, 'the note from the old file');assert.equal(again.selected, 'example-cinematic');
  resetNotes();
});

test('the prompts tab import puts an imported author note into 직접 입력', async () => {
  await api.saveAuthorNotePresets({ custom: 'before', selected: 'custom' });
  await api.importPromptsFile({ prompts: { author_note: 'imported note' } });
  const listed = await api.listAuthorNotePresets();
  assert.equal(listed.custom, 'imported note');assert.equal(listed.selected, 'custom');
  await api.importPromptsFile({ prompts: { tagger: 'x' } });
  assert.equal((await api.listAuthorNotePresets()).custom, 'imported note', 'a file without the note leaves 직접 입력 alone');
  resetNotes();
});

test('home update requires a changed default and a restorable prompt in the current mode', async () => {
  const {notes}=api;
  const pack=globalThis.__INLAY_NATIVE_PROMPTS__;
  let lite=false;
  const load=()=>notes.loadNotes(()=>{});
  globalThis.__OMNI_SETTINGS_ACTIONS__={config:()=>({card:{lite_mode:lite}}),request:async(path,body)=>{
    if(path==='/v1/prompts')return {prompts:await api.listPrompts()};
    if(path.startsWith('/v1/author-note-presets'))return api.listAuthorNotePresets(path.endsWith('?lite=1'));
    const [,key,reset]=path.match(/^\/v1\/prompts\/([^/]+)(\/reset)?$/);
    if(reset)return api.resetPrompt(key);
    return body?api.setPrompt(key,body.text):{text:await api.getPrompt(key)};
  }};
  try {
    for(const {key} of await api.listPrompts()) if(!key.endsWith('author_note'))await api.resetPrompt(key);
    await load();
    assert.equal(notes.hasPromptUpdate(),false);
    await api.setPrompt('tagger','my own rules');
    await load();
    assert.equal(notes.canRestorePrompts(),true);
    assert.equal(notes.hasPromptUpdate(),false,'editing alone is not an update');
    globalThis.__INLAY_NATIVE_PROMPTS__={...pack,tagger:'old full version',lite_format:'old lite version'};
    for(const key of ['tagger','lite_format'])await api.acknowledgePromptDefault(key);
    globalThis.__INLAY_NATIVE_PROMPTS__=pack;
    await load();
    assert.equal(notes.hasPromptUpdate(),true);
    lite=true;
    assert.equal(notes.canRestorePrompts(),false);
    assert.equal(notes.hasPromptUpdate(),false,'already using the shipped text');
    await api.setPrompt('lite_format','old lite version');
    await load();
    assert.equal(notes.hasPromptUpdate(),true);
    await notes.resetAllPrompts();
    assert.equal(notes.hasPromptUpdate(),false);
    assert.equal(await api.getPrompt('tagger'),'my own rules');
    lite=false;
    assert.equal(notes.hasPromptUpdate(),true);
    await notes.resetAllPrompts();
    assert.equal(notes.hasPromptUpdate(),false);
    await api.setPrompt('tagger','new personal edits');
    await load();
    assert.equal(notes.hasPromptUpdate(),false);
  } finally {
    globalThis.__INLAY_NATIVE_PROMPTS__=pack;
    await api.resetPrompt('tagger');await api.resetPrompt('lite_format');
    delete globalThis.__OMNI_SETTINGS_ACTIONS__;
  }
});

test('restore targets edited prompts and the active edited example, keeping saved and personal writing', async () => {
  kv.clear();
  const { notes } = api;
  const original = api.authorNotePresetExamples()[0];
  const user = { id:'mine', name:'My preset', text:'my own version' };
  const load = () => notes.loadNotes(() => {});
  const resets = [];
  globalThis.__OMNI_SETTINGS_ACTIONS__ = { request: async (path, body) => {
    if (path === '/v1/prompts') return { prompts: await api.listPrompts() };
    if (path === '/v1/author-note-presets?lite=1') return body ? api.saveAuthorNotePresets(body, true) : api.listAuthorNotePresets(true);
    if (path === '/v1/author-note-presets') return api.listAuthorNotePresets();
    const [, key, reset] = path.match(/^\/v1\/prompts\/([^/]+)(\/reset)?$/);
    if (reset) { resets.push(key); return api.resetPrompt(key); }
    return body ? api.setPrompt(key, body.text) : {text: await api.getPrompt(key)};
  }};
  try {
    await api.resetPrompt('tagger');
    await api.saveAuthorNotePresets({items:[user], selected:original.id, custom:'my draft'});
    await api.setPrompt('author_note', original.text);
    await api.setPrompt('global_author_note', 'keep this');
    await load();
    assert.equal(notes.canRestorePrompts(), false);
    await notes.noteTyped('edited example');
    assert.equal(notes.canRestorePrompts(), true);
    await notes.resetAllPrompts();
    assert.equal(await api.getPrompt('author_note'), original.text);
    assert.equal(notes.canRestorePrompts(), false);
    await api.saveAuthorNotePresets({selected:user.id});
    await api.setPrompt('author_note', user.text);
    await load();
    assert.equal(notes.canRestorePrompts(), false);
    await api.setPrompt('tagger', 'my edits');
    await load();
    assert.equal(notes.canRestorePrompts(), true);
    await notes.resetAllPrompts();
    assert.deepEqual(resets, ['tagger']);
    assert.equal(await api.getPrompt('tagger'), api.promptText('tagger'));
    assert.equal(await api.getPrompt('global_author_note'), 'keep this');
    assert.equal(await api.getPrompt('author_note'), user.text);
    assert.equal((await api.listAuthorNotePresets()).custom, 'my draft');
    assert.equal(notes.canRestorePrompts(), false);
  } finally { delete globalThis.__OMNI_SETTINGS_ACTIONS__; }
});

test('main notes share presets but keep their drafts, overrides, order and backup independently', async () => {
  kv.clear();
  await api.setPrompt('author_note', 'first');
  assert.deepEqual(await api.mainTaggerNotes(), ['first', '']);
  const items = [{ id: 'mine', name: 'shared', text: 'shared text' }];
  await api.saveAuthorNotePresets({ items, custom: 'first', second: { text: 'second' } });
  const backup = await api.exportAuthorNotePresets();
  await api.saveAuthorNotePresets({ second: { selected: 'mine' } });
  assert.deepEqual(await api.mainTaggerNotes(), ['first', 'shared text']);
  assert.deepEqual(await api.mainTaggerNotes({main_note:'mine'}, {main_note2:'custom'}), ['shared text','second']);
  await api.saveAuthorNotePresets({ second: { text: 'edited' } });
  assert.deepEqual(await api.mainTaggerNotes({main_note:'mine'}), ['shared text','edited']);
  await api.saveAuthorNotePresets({ items: [] });
  assert.deepEqual(await api.mainTaggerNotes(), ['first','second']);
  await api.saveAuthorNotePresets({second:{text:'changed'}});
  await api.restoreAuthorNotePresets(backup);
  assert.deepEqual(await api.mainTaggerNotes(), ['first','second']);
  kv.clear();
});

test('second editor uses the same library, with independent selections and drafts after reopening', async () => {
  kv.clear();
  const { notes } = api;
  globalThis.__OMNI_SETTINGS_ACTIONS__ = { request: async (path, body) => {
    if (path === '/v1/prompts') return { prompts: await api.listPrompts() };
    if (path === '/v1/author-note-presets?lite=1') return body ? api.saveAuthorNotePresets(body, true) : api.listAuthorNotePresets(true);
    if (path === '/v1/author-note-presets') return body ? api.saveAuthorNotePresets(body) : api.listAuthorNotePresets();
    if (path === '/v1/prompts/author_note') return api.setPrompt('author_note', body.text);
    throw Error(path);
  }};
  try {
    await api.setPrompt('author_note', 'first draft');
    await notes.loadNotes(() => {});
    await notes.noteTyped('second draft', true);
    await api.write('ui:noteName2', 'shared');
    await notes.savePreset(true);
    const id = notes.presetNow(true);
    assert.notEqual(id, 'custom');
    assert.equal(notes.presetNow(), 'custom');
    await notes.pickPreset(id);
    await notes.noteTyped('shared update', true);
    await notes.savePreset(true);
    await notes.loadNotes(() => {});
    assert.equal(api.read('prm:author_note'), 'shared update');
    assert.equal(api.read('ui:noteSecond'), 'shared update');
    await notes.deletePreset(true);
    assert.deepEqual(await api.mainTaggerNotes(), ['first draft','second draft']);
    assert.equal(api.read('prm:author_note'), 'first draft');
    assert.equal(api.read('ui:noteSecond'), 'second draft');
  } finally { delete globalThis.__OMNI_SETTINGS_ACTIONS__; kv.clear(); }
});

test('second-only local selections survive and a long first note leaves room for the second', () => {
  const picks = { main_note2: 'second-only' };
  const bot = api.parseCharacterNote(api.serializeCharacterNote({prefix:'',suffix:'',preset_id:'',...picks}));
  assert.equal(bot.main_note2, picks.main_note2);
  assert.equal(api.parseSessionAuthorNote(picks).main_note2, picks.main_note2);
  const first = 'a'.repeat(8000);
  assert.ok(api.authorNoteSystemContent('test', [first, 'tail']).includes(first + '\n\ntail'));
  assert.equal(api.authorNoteSystemContent('test', ['original','']), api.authorNoteSystemContent('test','original'));
});

test('Lite picker, scoped reset and chat overrides stay independent after switching modes',async()=>{
  kv.clear();
  const {notes}=api;
  let lite=false;
  globalThis.__OMNI_SETTINGS_ACTIONS__={config:()=>({card:{lite_mode:lite}}),request:async(path,body)=>{
    if(path==='/v1/prompts')return {prompts:await api.listPrompts()};
    if(path.startsWith('/v1/author-note-presets')){
      const mode=path.endsWith('?lite=1');
      return body?api.saveAuthorNotePresets(body,mode):api.listAuthorNotePresets(mode);
    }
    const [,key,reset]=path.match(/^\/v1\/prompts\/([^/]+)(\/reset)?$/);
    if(reset)return api.resetPrompt(key);
    return body?api.setPrompt(key,body.text):{text:await api.getPrompt(key)};
  }};
  try{
    await api.setPrompt('tagger','KEEP');
    await api.setPrompt('author_note','FULL');
    await api.setPrompt('global_author_note','SHARED');
    await api.setPrompt('lite_tagger','OVERRIDE');
    await api.setPrompt('lite_pov_author_note','my POV');
    await notes.loadNotes(()=>{});
    lite=true;
    assert.ok(notes.presetOptions().some(([id])=>id==='example-lite-quality'));
    assert.ok(!notes.presetOptions().some(([id])=>id==='example-quality'));
    const pov='prm:lite_pov_author_note', comic='prm:lite_comic_author_note';
    const stock=notes.presetOptions(pov).find(([id])=>id.startsWith('example-'));
    assert.ok(stock && !notes.presetOptions(comic).some(([id])=>id===stock[0]));
    await notes.pickPreset(stock[0],false,pov);
    assert.equal(api.read(pov),api.promptText('lite_pov_author_note'));
    await notes.noteTyped('edited example',false,pov);
    await notes.loadNotes(()=>{});
    assert.equal(notes.presetNow(false,pov),stock[0]);
    await notes.resetAllPrompts();
    assert.equal(api.read(pov),api.promptText('lite_pov_author_note'));
    await notes.loadNotes(()=>{});
    await notes.pickPreset('custom',false,pov);
    assert.equal(api.read(pov),'my POV');
    const comicStock=notes.presetOptions(comic).find(([id])=>id.startsWith('example-'));
    assert.ok(comicStock);
    await notes.pickPreset(comicStock[0],false,comic);
    await notes.noteTyped('edited panels',false,comic);
    assert.equal(notes.canRestorePrompts(),true);
    await notes.resetAllPrompts();
    assert.equal(api.read(comic),api.promptText('lite_comic_author_note'));
    assert.equal(api.read(pov),'my POV');
    await notes.pickPreset('custom',false,comic);
    for(const [key,sheet,text] of [[comic,'liteNoteComic','my comic'],[pov,'liteNotePov','my POV']]){
      await notes.noteTyped(text,false,key);
      await api.write('ui:'+sheet+'Name','same');
      await notes.savePreset(false,sheet+'Edit');
      await notes.noteTyped(text+' saved',false,key);
      await notes.savePreset(false,sheet+'Edit');
      assert.equal(notes.presetOptions(key).filter(([,name])=>name.includes('same')).length,1);
    }
    const backup=await api.exportAuthorNotePresets();
    await notes.deletePreset(false,'liteNotePovEdit');
    assert.equal(await api.getPrompt('lite_pov_author_note'),'my POV');
    assert.equal(await api.getPrompt('lite_comic_author_note'),'my comic saved');
    await api.restoreAuthorNotePresets(backup);
    await notes.loadNotes(()=>{});
    for(const [key,expected] of [[comic,'my comic saved'],[pov,'my POV saved']]){
      const id=notes.presetNow(false,key);
      assert.notEqual(id,'custom');
      await notes.pickPreset(id,false,key);
      assert.equal(api.read(key),expected);
    }
    assert.ok(!notes.presetOptions().some(([,name])=>name.includes('same')));
    await notes.noteTyped('LITE');
    await notes.noteTyped('SECOND',true);
    await api.write('ui:noteName2','lite preset');
    await notes.savePreset(true);
    await notes.resetAllPrompts();
    assert.equal(await api.getPrompt('lite_tagger'),api.promptText('lite_tagger'));
    assert.equal(await api.getPrompt('tagger'),'KEEP');
    assert.equal(await api.getPrompt('global_author_note'),'SHARED');
    assert.deepEqual(await api.mainTaggerNotes({}, {},true),['LITE','SECOND']);
    lite=false;
    assert.ok(!notes.presetOptions().some(([,name])=>name.includes('lite preset')));
    assert.deepEqual(await api.mainTaggerNotes(),['FULL','']);
    const ids={main_note:'normal',lite_main_note:'lite',lite_main_note2:'lite2'};
    const bot=api.parseCharacterNote(api.serializeCharacterNote(ids));
    const chat=api.parseSessionAuthorNote(ids);
    for(const [key,id] of Object.entries(ids)){assert.equal(bot[key],id);assert.equal(chat[key],id)}
  }finally{delete globalThis.__OMNI_SETTINGS_ACTIONS__;kv.clear()}
});

test('applying a shared bot note in Lite preserves both main preset choices', async()=>{
  let lite = true;
  const bot = {main_note:'original', lite_main_note:'lite-only', prefix:'shared'};
  globalThis.__OMNI_SETTINGS_ACTIONS__ = {
    config:()=>({card:{lite_mode:lite}}),
    characterTarget:()=>({session_id:'session',character_id:'char'}),
    request:async (url,body)=>{
      if (url.startsWith('/v1/character-author-note')) {
        if (body) Object.assign(bot,JSON.parse(JSON.stringify(body)));
        return bot;
      }
      if (url==='/v1/session-author-note-presets') return {items:[{id:'test',name:'note',prefix:'new'}]};
      return {};
    },
  };
  try {
    await api.loadChatNote();
    await api.loadNotePresets();
    assert.equal(api.read('nte:bot.main_note'),'lite-only');
    assert.ok(await api.write('nte:bot.preset_id','test'));
    assert.equal(bot.prefix,'new');
    lite=false;
    await api.loadChatNote();
    assert.equal(api.read('nte:bot.main_note'),'original');
    assert.equal(api.read('nte:bot.prefix'),'new');
  } finally { delete globalThis.__OMNI_SETTINGS_ACTIONS__; }
});
