import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const built = await build({ stdin: { contents: "export * from './src/domain/quick-setup';export {authorNotePresetExamples} from './src/domain/tagging/author-note-presets';export {paneBody,reviewGroups} from './src/settings-ux/quick-setup-view';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const api = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

const helper = { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'openai/gpt-4o-mini' };
const base = { features: ['image'], naiKey: '', fishKey: '', routerKey: '', tagMode: 'stream', helper: 'aux', helperModel: '', picker: 'off', images: 3, comicShare: 50, speech: true, quality: 'off', ttsAuto: false, narration: true, sfxMatcher: 'auto' };
const plan = (extra, opened) => api.planQuickSetup({ ...base, ...extra }, helper, opened);

test('⚡ 빠른 설정: illustrations by streaming tags, two to three a reply, the helper model as Risu has it', () => {
  const p = plan({});
  assert.deepEqual(p.settings.card, { power: true, illustration_enabled: true, image_min: 2, image_max: 3, stream_timing:"during",stream_writer:"main",stream_basis:"places",stream_keywords_enabled:false,omni_helper_prompt:false,stream_inline_tags: true, stream_inline_autogen: true, comic_gen: 'off' });
  assert.equal(p.settings.nai, undefined, 'no key typed: the saved one stays');
  assert.deepEqual(p.settings.llm, { source: 'aux' });
  assert.deepEqual(p.tts, { enabled: false, selector: 'llm' });
  assert.deepEqual(p.sound, { bgmEnabled: false, sfxEnabled: false });
  assert.equal(p.emotion.enabled, false);
  assert.equal(p.viewer.bgPick, 'auto');
  assert.deepEqual(plan({ tagMode: 'tagger', images: 1 }).settings.card, { power: true, illustration_enabled: true, image_min: 1, image_max: 1, stream_timing:"after",stream_writer:"aux",stream_basis:"places",stream_keywords_enabled:false,omni_helper_prompt:false,stream_inline_tags: false, auto_gen_on_reply: true, comic_gen: 'off' });
  const voice = plan({ features: ['tts'], quality: 'section' });
  assert.deepEqual(voice.settings.card, { power: true, illustration_enabled: false });
  assert.equal(voice.tts.enabled, true);
  assert.equal(voice.quality, 'off');
  assert.deepEqual(plan({ features: [] }).settings.card, { power: false, illustration_enabled: false });
});

test('Quick Lite chooses only the drawing mode and preserves the full prompt', () => {
  const old = { ...base, lite: false, quality: 'section' };
  const lite = { ...old, lite: true };
  assert.equal(plan(lite, old).settings.card.lite_mode, true);
  assert.equal(plan(lite, old).quality, 'off');
  assert.equal(plan(old, lite).settings.card.lite_mode, false);
  assert.equal(plan(old, lite).quality, 'section');
  assert.ok(!('lite_mode' in plan(lite, lite).settings.card));
  assert.ok(!('lite_mode' in plan({ ...lite, features: [] }, old).settings.card));
  const lines = api.reviewGroups(lite, old, '')[0].lines;
  assert.ok(lines.some(x => x.label === '그림 모드' && x.value === 'Lite' && x.changed));
  assert.ok(!lines.some(x => x.label === '퀄리티 향상'));
});

test('내 시점 (POV): written with the pictures; an answer from before the question leaves it alone', () => {
  assert.equal(plan({ pov: true }).settings.card.pov_mode, true);
  assert.equal(plan({ pov: false }).settings.card.pov_mode, false);
  assert.ok(!('pov_mode' in plan({}).settings.card), 'no pov answer: 내 시점 stays as saved');
  // Nothing drawn: the drawing switches are not written at all.
  assert.ok(!('pov_mode' in plan({ features: [], pov: true }).settings.card));
});

test('comics: a share of the pictures, all of them at 전부; with 삽화 off nothing draws, comics included', () => {
  assert.equal(plan({ features: ['image', 'comic'] }).settings.card.comic_gen_ratio, 50);
  assert.equal(plan({ features: ['image', 'comic'], comicShare: 100 }).settings.card.comic_gen_ratio, 100);
  const all = plan({ features: ['image', 'comic'], comicShare: 100, speech: false }).settings.card;
  assert.deepEqual([all.power, all.comic_gen, all.comic_gen_ratio, all.comic_llm_batch, all.nai5_speech], [true, 'on', 100, 'with_main', false]);
  // 만화 is under 삽화: on its own it draws nothing.
  const alone = plan({ features: ['comic'], comicShare: 50 }).settings.card;
  assert.deepEqual([alone.power, 'comic_gen' in alone, 'comic_gen_ratio' in alone], [false, false, false]);
  // Finer shares, and finer counts: one, one to two, two to three, three to four.
  assert.equal(plan({ features: ['image', 'comic'], comicShare: 25 }).settings.card.comic_gen_ratio, 25);
  assert.equal(plan({ features: ['image', 'comic'], comicShare: 75 }).settings.card.comic_gen_ratio, 75);
  assert.deepEqual([1, 2, 3, 4].map(images => { const c = plan({ images }).settings.card; return [c.image_min, c.image_max]; }), [[1, 1], [1, 2], [2, 3], [3, 4]]);
  assert.deepEqual([[1, 1], [1, 2], [2, 2], [2, 3], [3, 3], [1, 3], [3, 4], [4, 6]].map(([min, max]) => api.quickImagesOf(min, max)), [1, 2, 2, 3, 3, 2, 4, 4]);
  assert.deepEqual([0, 10, 40, 50, 70, 90, 100].map(api.quickComicShareOf), [50, 25, 50, 50, 75, 100, 100]);
});

// Three answers are coarser than the settings behind them. Opened and applied untouched, the sheet leaves them be:
// a saved 3~3 is not turned into 2~3, a saved 40% not into 50%, a saved JEV effect matcher not into 자동.
test('an answer left as the sheet opened it is not written over a finer saved value', () => {
  const opened = { ...base, features: ['image', 'comic', 'sfx'] };
  const same = plan({ features: ['image', 'comic', 'sfx'] }, opened);
  assert.equal('image_min' in same.settings.card, false);
  assert.equal('comic_gen_ratio' in same.settings.card, false);
  assert.equal('sfxMatcher' in same.sound, false);
  const moved = plan({ features: ['image', 'comic', 'sfx'], images: 4, comicShare: 75, sfxMatcher: 'embedding-only' }, opened);
  assert.deepEqual([moved.settings.card.image_min, moved.settings.card.image_max, moved.settings.card.comic_gen_ratio, moved.sound.sfxMatcher], [3, 4, 75, 'embedding-only']);
  // A saved 100% opens as 만화 전부 and, untouched, is not written again.
  const allOpened = { ...base, features: ['image', 'comic'], comicShare: 100 };
  assert.equal('comic_gen_ratio' in plan({ features: ['image', 'comic'], comicShare: 100 }, allOpened).settings.card, false);
  assert.equal(plan({ features: ['image', 'comic'], comicShare: 100 }, opened).settings.card.comic_gen_ratio, 100, '전부 picked: all of them');
});

test('sound is asked apart: BGM and effects each on their own, how TTS reads, how an effect is matched', () => {
  const p = plan({ features: ['tts', 'sfx'], ttsAuto: true, narration: false, sfxMatcher: 'tag' });
  assert.deepEqual(p.tts, { enabled: true, selector: 'llm', autoReply: true, narration: false });
  assert.deepEqual(p.sound, { bgmEnabled: false, sfxEnabled: true, sfxMatcher: 'tag' });
  assert.deepEqual(plan({ features: ['bgm'] }).sound, { bgmEnabled: true, sfxEnabled: false }, 'effects off: their matcher is not touched');
  assert.equal('autoReply' in plan({ features: ['bgm'] }).tts, false, 'TTS off: how it reads is not touched');
  // 목소리 고르는 방식: 기본 목소리 is tts defaultOnly; an answer from before the question writes nothing; TTS off touches nothing.
  assert.equal(plan({ features: ['tts'], voicePick: 'default' }).tts.defaultOnly, true);
  assert.equal(plan({ features: ['tts'], voicePick: 'model' }).tts.defaultOnly, false);
  assert.equal('defaultOnly' in p.tts || 'defaultOnly' in plan({ features: ['bgm'], voicePick: 'default' }).tts, false);
  // Read from 기본 목소리, no voice is picked by a model: alone, it asks for no picker and no OpenRouter key.
  const alone = { ...base, features: ['tts'], picker: 'jev', voicePick: 'default' };
  assert.equal(api.quickPicks(alone), false);
  assert.equal(api.quickKeyNeeds(alone).find(row => row.key === 'routerKey').needed, false);
  assert.equal(api.quickPicks({ ...alone, voicePick: 'model' }), true);
  assert.equal(api.quickPicks({ ...alone, features: ['tts', 'bgm'] }), true, 'a track is still picked');
  // 임베딩만 needs the embedding: the OpenRouter key goes there even with the picker off.
  assert.equal(plan({ features: ['sfx'], sfxMatcher: 'embedding-only', routerKey: 'or-key' }).sound.embedKey, 'or-key');
});

test('steps and keys follow the answers: nothing to ask is passed over, and only the keys called for are asked', () => {
  const a = extra => ({ ...base, ...extra });
  assert.deepEqual(api.QUICK_STEPS.filter(step => !api.quickStepSkipped(step, a({ features: ['tts'] }))), ['features', 'sound', 'models', 'keys', 'review']);
  assert.deepEqual(api.QUICK_STEPS.filter(step => !api.quickStepSkipped(step, a({ features: ['image'] }))), ['features', 'draw', 'models', 'keys', 'review']);
  assert.deepEqual(api.QUICK_STEPS.filter(step => !api.quickStepSkipped(step, a({ features: [] }))), ['features', 'models', 'keys', 'review']);
  const needs = answers => Object.fromEntries(api.quickKeyNeeds(answers).map(row => [row.key, row.needed ? row.why : false]));
  assert.deepEqual(needs(a({ features: ['image', 'comic', 'viewer'] })), { naiKey: '삽화·만화 · 옴니 뷰어 스탠딩', routerKey: false, fishKey: false });
  assert.deepEqual(needs(a({ features: ['tts'], picker: 'jev' })), { naiKey: false, routerKey: 'JEV', fishKey: 'TTS 음성' });
  assert.deepEqual(needs(a({ features: ['sfx'], sfxMatcher: 'embedding-only', helper: 'custom' })), { naiKey: false, routerKey: '보조 모델 · 임베딩', fishKey: false });
  assert.deepEqual(needs(a({ features: ['image'], picker: 'jev' })), { naiKey: '삽화', routerKey: false, fishKey: false }, 'a picker with nothing to pick for asks no key');
  // A typed key that does not look like the service's keys is hinted at, never refused; empty is fine.
  assert.equal(api.quickKeyLooksRight('naiKey', 'pst-' + 'a'.repeat(40)), true);
  assert.equal(api.quickKeyLooksRight('naiKey', 'sk-or-v1-abc'), false);
  assert.equal(api.quickKeyLooksRight('routerKey', 'sk-or-v1-' + 'b'.repeat(40)), true);
  assert.equal(api.quickKeyLooksRight('fishKey', 'f'.repeat(32)), true);
  assert.equal(api.quickKeyLooksRight('fishKey', 'short'), false);
  assert.equal(api.quickKeyLooksRight('fishKey', ''), true);
});

test('one OpenRouter key: the helper model, JEV or embedding; keys typed are written, empty ones keep the saved', () => {
  const custom = plan({ helper: 'custom', routerKey: ' or-key ', naiKey: 'nai-key' });
  assert.deepEqual(custom.settings.llm, { source: 'custom', provider: 'openrouter', endpoint: helper.endpoint, model: helper.model, api_key: 'or-key' });
  assert.deepEqual(custom.settings.nai, { api_key: 'nai-key' });
  assert.equal(plan({ helper: 'custom', helperModel: 'google/gemini-2.5-flash' }).settings.llm.model, 'google/gemini-2.5-flash');
  const jev = plan({ features: ['tts', 'viewer'], picker: 'jev', routerKey: 'or-key', fishKey: 'fish' });
  assert.deepEqual(jev.tts, { enabled: true, selector: 'jev', autoReply: false, narration: true, fishKey: 'fish', jevKey: 'or-key' });
  assert.equal(jev.viewer.bgPick, 'jev');
  assert.equal(jev.emotion.enabled, true);
  const embedding = plan({ features: ['bgm', 'sfx'], picker: 'embedding', routerKey: 'or-key' });
  assert.deepEqual(embedding.sound, { bgmEnabled: true, sfxEnabled: true, sfxMatcher: 'auto', embedKey: 'or-key' });
  assert.equal(embedding.tts.selector, 'embedding');
});

test('퀄리티 향상: its text, and about how many tokens it adds', () => {
  const quality = api.authorNotePresetExamples().find(row => row.id === api.QUALITY_PRESET_ID);
  assert.ok(quality, 'the example is there to pick');
  assert.match(quality.text, /^1 Goal: striking composition and mood\./);
  assert.ok(quality.text.includes("- Third-person view: protagonist watching others → prefer over-the-shoulder. Frontal face-to-face → nearer character's action: 2::back head::, 2::back view::."));
  assert.match(quality.text, /^8 Dynamic scenes → "motion blur"\.$/m);
  // Eleven points (2026-12-13, the user's wording made shorter): 9 keeps a posture in every action, 10 an ongoing
  // penetration in every later shot, 11 keeps the expression cue.
  assert.match(quality.text, /^9 Posture: Give each depicted character one posture tag/m);
  assert.match(quality.text, /never dropped for lack of key\.$/m);
  assert.match(quality.text, /^11 .*heart-shaped pupils/m);
  assert.doesNotMatch(quality.text, /looking at another|looking at girl|looking at brown hair|natural and other people's actions/);
  assert.doesNotMatch(quality.text, /"cowboy" = default|"upper" = head to waist|Omit frame|first and last visible body parts/);
  assert.match(quality.text, /Vary angles in camera; close-up for face focus/);
  assert.doesNotMatch(quality.text, /bottoms may show/);
  assert.doesNotMatch(quality.text, /cross-section/, 'the junction rules are the other pick');
  const tokens = api.estimateTokens(quality.text);
  assert.ok(tokens > 400 && tokens < 1200, String(tokens));
  assert.equal(api.estimateTokens('abcd'.repeat(10)), 10);
  assert.equal(api.estimateTokens('가나다'), 3);
});

test('퀄리티 향상 프롬프트 is one of three: 선택 안 함, 퀄리티 향상, 퀄리티 향상 + 단면도', () => {
  const examples = api.authorNotePresetExamples();
  const quality = examples.find(row => row.id === api.QUALITY_PRESET_IDS.quality), section = examples.find(row => row.id === api.QUALITY_PRESET_IDS.section);
  assert.equal(api.QUALITY_PRESET_IDS.quality, api.QUALITY_PRESET_ID);
  assert.equal(section?.name, '퀄리티 향상 + 단면도');
  // The second is the first with the junction / cross-section rules after it, word for word.
  assert.ok(section.text.startsWith(`${quality.text}\n12 Junction/cross-section:`));
  assert.match(section.text, /never vaginal\/anal cross-section in oral panel\./);
  assert.ok(api.estimateTokens(section.text) > api.estimateTokens(quality.text) + 100);
  // The answer the picked preset reads as: anything else (직접 입력, another example, a saved preset) is 선택 안 함.
  assert.deepEqual(['example-quality', 'example-quality-section', 'custom', 'example-cinematic', 'mine', undefined].map(api.quickQualityOf), ['quality', 'section', 'off', 'off', 'off', 'off']);
  assert.deepEqual(['off', 'quality', 'section'].map(quality => plan({ quality }).quality), ['off', 'quality', 'section']);
  // An answer from before the choice (a switch): on was 퀄리티 향상.
  assert.deepEqual([true, false, undefined].map(quality => plan({ quality }).quality), ['quality', 'off', 'off']);
  // The sheet asks it as three buttons, the picked one pressed, each note with its own token count; the review says which.
  const view = quality => ({ step: 'draw', answers: { ...base, quality }, initial: { ...base }, saved: {}, checks: {}, shown: {}, qualityTokens: { quality: 700, section: 900 }, helperDefault: '' });
  const buttons = html => [...html.matchAll(/data-qs-choice="quality" data-value="([^"]+)" aria-pressed="(true|false)"/g)].map(hit => [hit[1], hit[2]]);
  assert.deepEqual(buttons(api.paneBody(view('section'))), [['off', 'false'], ['quality', 'false'], ['section', 'true']]);
  assert.deepEqual(buttons(api.paneBody(view('off'))), [['off', 'true'], ['quality', 'false'], ['section', 'false']]);
  assert.match(api.paneBody(view('off')), /약 700 토큰 더 씀[\s\S]*약 900 토큰 더 씀/);
  const line = quality => api.reviewGroups({ ...base, quality }, base, '')[0].lines.find(row => row.label === '퀄리티 향상');
  assert.deepEqual(['off', 'quality', 'section'].map(quality => [line(quality).value, line(quality).changed]), [['선택 안 함', false], ['퀄리티 향상', true], ['퀄리티 향상 + 단면도', true]]);
});

test('내 시점 비율: 가끔 · 반반 · 자주 · 전부 is the share of replies; one left as it opened keeps a finer saved share', () => {
  assert.equal(plan({ pov: true, povShare: 50 }).settings.card.pov_ratio, 50);
  assert.equal(plan({ pov: true, povShare: 100 }).settings.card.pov_ratio, 100);
  assert.ok(!('pov_ratio' in plan({ pov: true, povShare: 25 }, { ...base, pov: true, povShare: 25 }).settings.card), 'untouched: a saved 30% stays 30%');
  assert.ok(!('pov_ratio' in plan({ pov: false, povShare: 75 }).settings.card), 'off: the share is not written');
  assert.deepEqual([0, 10, 30, 40, 70, 90, 100, undefined].map(api.quickPovShareOf), [25, 25, 25, 50, 75, 100, 100, 100]);
});
