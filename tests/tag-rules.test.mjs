import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { installHost } from '../tools/parity/host.mjs';

// 그림 › 조건 태그 (card.tag_rules): tags that go in with other tags, and come out without them.
const built = await build({ stdin: { contents: `
  export * from './src/domain/tagging/tag-rules';
  export { tagRulesBody, tagRulesAct } from './src/ui2/tag-rules';
  export { speechCaptionTag } from './src/domain/nai/speech';
  export { migrateSettings } from './src/config/schema';
  export { DEFAULT_CONFIG } from './src/config/defaults';
  export { generateImage, generateFromNaiReplay } from './src/services/generation';
  export { getConfig, setConfig } from './src/services/context';
`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error', define: { __PLUGIN_ID__: '"omni-nexus"', __PLUGIN_VERSION__: '"t"' } });
const api = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));
const NSFW = [{ id: 'nsfw', when: '*penis, *nipples', add: 'nsfw, oiled skin', drop: 'nsfw' }];

test('a tag looked for, anywhere in the picture, brings the others into the main prompt once', () => {
  // In a character's caption: the whole picture is one thing to a rule.
  const hit = api.applyTagRules(NSFW, '1girl, bedroom', ['girl, huge penis', 'boy']);
  assert.deepEqual(hit, { main: '1girl, bedroom, nsfw, oiled skin', captions: ['girl, huge penis', 'boy'], changed: true });
  // Run again on its own result (a picture drawn again from its saved prompt): nothing more.
  assert.equal(api.applyTagRules(NSFW, hit.main, hit.captions).changed, false);
  // What is there already is not added twice, emphasis or not; only what is missing goes in.
  assert.equal(api.applyTagRules(NSFW, '2::nsfw::, nipples', []).main, '2::nsfw::, nipples, oiled skin');
  assert.equal(api.applyTagRules(NSFW, '{{nipples}}, NSFW, oiled_skin', []).changed, false);
  // `*penis` is the word in any tag; another word that only holds its letters is not it.
  assert.equal(api.applyTagRules(NSFW, 'penises', []).changed, false);
  // `penis` with no star is that tag alone.
  assert.equal(api.applyTagRules([{ id: 'a', when: 'penis', add: 'nsfw', drop: '' }], 'huge penis', []).changed, false);
  assert.equal(api.applyTagRules([{ id: 'a', when: 'penis', add: 'nsfw', drop: '' }], '1.2::penis::', []).main, '1.2::penis::, nsfw');
});

test('with none of them there, what the rule drops comes out of every line; with nothing to drop the lines are untouched', () => {
  const none = api.applyTagRules(NSFW, 'nsfw, 1girl, 1.3::nsfw, smile::', ['girl, {nsfw}, dress']);
  assert.deepEqual(none, { main: '1girl, 1.3::smile::', captions: ['girl, dress'], changed: true });
  // Not a comma, not a space of a line a rule has nothing to do in is changed.
  const plain = '1girl,  smile ,dress';
  assert.deepEqual(api.applyTagRules(NSFW, plain, ['a ,b']), { main: plain, captions: ['a ,b'], changed: false });
  // An empty drop takes nothing out; a rule switched off, or with nothing to look for, does nothing.
  assert.equal(api.applyTagRules([{ id: 'a', when: '*penis', add: 'nsfw', drop: '' }], 'nsfw, 1girl', []).changed, false);
  assert.equal(api.applyTagRules([{ ...NSFW[0], off: true }], 'nipples', []).changed, false);
  assert.equal(api.applyTagRules([{ id: 'a', when: '', add: 'nsfw', drop: '1girl' }], '1girl', []).changed, false);
  // Rules in order: a later one sees what an earlier one put in.
  const chain = [{ id: 'a', when: 'nipples', add: 'nsfw', drop: '' }, { id: 'b', when: 'nsfw', add: 'uncensored', drop: '' }];
  assert.equal(api.applyTagRules(chain, 'nipples', []).main, 'nipples, nsfw, uncensored');
});

test('saved rules: a fresh install and settings from before have the nsfw rule; an emptied list stays empty', () => {
  const fresh = api.migrateSettings(structuredClone(api.DEFAULT_CONFIG));
  assert.deepEqual(fresh.card.tag_rules.map(rule => [rule.id, rule.add]), [
    ['nsfw', 'nsfw'], ['maleBulge', ''], ['halfBottom','bottomless'], ['halfBottomMain','bottomless'],
    ['bodyCrop','3::out of frame, head out of frame::'], ['torsoCrop','out of frame'], ['bellyCrop','2::out of frame::']
  ]);
  assert.equal(api.applyTagRules(fresh.card.tag_rules, '1girl, nipples', []).main, '1girl, nipples, nsfw');
  assert.equal(api.applyTagRules(fresh.card.tag_rules, '1girl, dress', []).changed, false, 'nothing is dropped by the rule a fresh install has');
  const emptied = structuredClone(api.DEFAULT_CONFIG); emptied.card.tag_rules = [];
  assert.deepEqual(api.migrateSettings(emptied).card.tag_rules, []);
  const messy = api.normalizeTagRules([{ id: 'x y!', when: ' a ,  b ', add: 7, drop: null, off: true }, null, 'no', { when: 'c' }, { id: 'xy', when: 'd' }]);
  assert.deepEqual(messy, [{ id: 'xy', when: 'a , b', add: '7', drop: '', off: true }, { id: 'rule4', when: 'c', add: '', drop: '' }, { id: 'xy_', when: 'd', add: '', drop: '' }]);
  assert.equal(api.tagRuleSummary(NSFW[0]), '*penis, *nipples → 있으면 + nsfw, oiled skin · 없으면 − nsfw');
});

test('a picture on its way out carries the rules; someone under 18 in it still loses every exposure tag, the added ones too', async () => {
  installHost({ promptsDir: 'prompts' });
  const config = api.migrateSettings(structuredClone(api.DEFAULT_CONFIG));
  Object.assign(config.nai, { backend: 'nai', api_key: 'k', model: 'nai-diffusion-4-5-full' });
  config.card.tag_rules = [{ id: 'nsfw', when: '*nipples', add: 'nsfw, oiled skin', drop: 'nsfw' }];
  api.setConfig(config);
  const sent = [];
  const realFetch = globalThis.fetch, native = risuai.nativeFetch;
  const answer = async (_url, init) => { sent.push(JSON.parse(typeof init?.body === 'string' ? init.body : new TextDecoder().decode(init.body))); throw new Error('stop here'); };
  risuai.nativeFetch = answer; globalThis.fetch = answer;
  const plan = (main, captions, minor) => ({ main, neg: 'bad', captions: captions.map(prompt => ({ prompt, uc: '', center_x: 0.5, center_y: 0.5 })), minor, token: 'k', model: 'nai-diffusion-4-5-full', seed: 7 });
  const lines = () => { const body = sent.at(-1), v4 = body.parameters.v4_prompt?.caption; return [body.input, ...(v4?.char_captions || []).map(row => row.char_caption)]; };
  try {
    await api.generateImage(plan('1girl, bedroom', ['girl, nipples'], false)).catch(() => {});
    assert.match(lines()[0], /bedroom, nsfw, oiled skin/, 'the rule\'s tags are in the request');
    assert.ok(lines().slice(1).some(line => /girl, nipples/.test(line)), 'and the caption is among the lines read here');
    await api.generateImage(plan('1girl, nsfw, bedroom', ['girl, dress'], false)).catch(() => {});
    assert.doesNotMatch(lines().join(' | '), /nsfw/, 'with nothing bared, the nsfw the model wrote is dropped');
    config.card.tag_rules = api.TAG_RULES_DEFAULT;
    api.setConfig(config);
    const request = plan('room', ['boy, bulge, smile','boy, bulge, sitting'], false);
    request.captions[0].ruleContext = {wear:'bottom_half',gender:'m'};
    request.captions[1].ruleContext = {wear:'clothed',gender:'m'};
    await api.generateImage(request).catch(() => {});
    assert.match(lines()[1], /boy, smile/);
    assert.match(lines()[2], /boy, bulge, sitting/);
    assert.doesNotMatch(JSON.stringify(sent.at(-1)), /ruleContext|bottom_half/);
    await api.generateImage(plan('room', ['girl, torso, waist, hips, legs', "only boy's body pov, torso, waist, hips, legs"], false)).catch(() => {});
    assert.match(lines()[1], /head out of frame/);
    assert.match(lines()[2], /only boy's body pov/);
    assert.doesNotMatch(lines()[2], /head out of frame/);
    const spoken = plan('room', ['girl, 1.5::partially bottomless::, speech bubble, korean text:잠깐, 기다려!'], false);
    spoken.captions[0].ruleContext = {wear:'bottom_half'};
    await api.generateImage(spoken).catch(() => {});
    assert.equal(lines()[1], 'girl, 1.5::partially bottomless::, bottomless, speech bubble, korean text:잠깐, 기다려!');
    config.card.tag_rules = [{ id: 'nsfw', when: '*nipples', add: 'nsfw, oiled skin', drop: 'nsfw' }];
    api.setConfig(config);
    // Someone under 18: the gate takes out nipples and with it everything the rule added that bares.
    await api.generateImage(plan('1girl, bedroom', ['girl, nipples'], true)).catch(() => {});
    assert.doesNotMatch(lines().join(' | '), /nsfw|nipples/);
    // The gate also reads the lines themselves; a rule that drops the word it reads by does not blind it.
    config.card.tag_rules = [{ id: 'x', when: 'never there', add: '', drop: 'loli' }];
    api.setConfig(config);
    await api.generateImage(plan('1girl, loli, nipples, nude', [], false)).catch(() => {});
    assert.doesNotMatch(lines().join(' | '), /nipples|nude/, 'still guarded, though the rule took the word out');
    // PNG 원본 받아오기: the saved lines as they were, whatever the rules say now.
    config.card.tag_rules = [{ id: 'nsfw', when: '*nipples', add: 'nsfw', drop: '' }];
    api.setConfig(config);
    const saved = { prompt: '1girl, nipples', negative_prompt: 'bad', width: 832, height: 1216, seed: 9, steps: 28, cfg_scale: 5, cfg_rescale: 0, sampler: 'k_euler_ancestral', scheduler: 'karras', model: 'nai-diffusion-4-5-full', characters: [] };
    await api.generateFromNaiReplay(saved, [], { asSaved: true }).catch(() => {});
    assert.equal(lines()[0], '1girl, nipples');
    await api.generateFromNaiReplay(saved, []).catch(() => {});
    assert.equal(lines()[0], '1girl, nipples, nsfw', 'a picture drawn again goes by the rules as they are now');
  } finally { globalThis.fetch = realFetch; risuai.nativeFetch = native; }
  assert.ok(sent.length >= 6, `every request was seen: ${sent.length}`);
});

test('default rule removes bulge only from the male caption with both tags', () => {
  const prompts = ['boy, 2::large bulge, shirt::, 1.5::partially bottomless::', 'girl, bulge, partially bottomless', 'boy, bulge', 'boy, partially bottomless', 'bulge, partially bottomless'];
  const out = api.applyTagRules(api.TAG_RULES_DEFAULT, '1boy, bulge', prompts, [
    {wear:'bottom_half'}, {wear:'half'}, {wear:'clothed'}, {wear:'bottom_half'}, {wear:'bottom_half'}
  ]);
  assert.equal(out.main, '1boy, bulge');
  assert.deepEqual(out.captions, ['boy, 2::shirt::, 1.5::partially bottomless::, bottomless',
    prompts[1]+', bottomless', prompts[2], prompts[3]+', bottomless', prompts[4]+', bottomless']);
});
test('AND checks each target independently and supports both actions on either outcome', () => {
  const rule = {id:'custom', scope:'character', all:true, when:'red, blue', add:'both', remove:'old', otherwise:'missing', drop:'stale'};
  const lines = ['red, old, blue','red, stale','blue, stale'];
  const rules = api.normalizeTagRules([rule]);
  assert.deepEqual(api.applyTagRules(rules,'old',lines), {main:'old',captions:['red, blue, both','red, missing','blue, missing'],changed:true});
  assert.deepEqual(api.applyTagRules([{...rule,scope:'main'}], 'stale',lines), {main:'missing',captions:lines,changed:true});
  assert.deepEqual(api.applyTagRules([{...rule,scope:'global'}], 'old',lines), {main:'both',captions:['red, blue','red, stale','blue, stale'],changed:true});
});

test('wear filters follow the shot, not the visible tags, including combinations and hidden parts', () => {
  const lines = ['bulge', 'boy, bulge, partially bottomless', 'boy, bulge', 'boy, bulge', 'boy, bulge', 'boy, bulge'];
  const states = [{gender:'m',wear:'top_torn_bottom_half'}, {wear:'clothed'}, {wear:'half'}, {wear:'bottom_torn'}, {wear:'completely'}];
  const defaults = api.TAG_RULES_DEFAULT;
  assert.deepEqual(api.applyTagRules(defaults,'',lines,states).captions, ['',lines[1],'boy',lines[3],lines[4],lines[5]]);
  const rules = api.normalizeTagRules([{...defaults[1],wear:['bottom_torn','completely'],drop:'boy'}]);
  assert.deepEqual(api.applyTagRules(rules,'',lines,states).captions, [...lines.slice(0,3),'boy','boy',lines[5]]);
});
test('updates fill missing defaults once alongside edited rules and preserve later deletions', () => {
  const nsfw = api.TAG_RULES_DEFAULT[0];
  const old = {id:'maleBulge',title:'남성 하의 반탈의',scope:'character',gender:'m',all:true,when:'*bulge, *partially bottomless',remove:'*bulge',add:'',drop:''};
  const migrate = tag_rules => api.migrateSettings({card:{tag_rules}}).card;
  const upgraded = migrate([nsfw]);
  assert.deepEqual(upgraded.tag_rules,api.TAG_RULES_DEFAULT);
  assert.deepEqual(migrate([nsfw,old]).tag_rules,api.TAG_RULES_DEFAULT);
  assert.equal(migrate([{...old,off:true}]).tag_rules[0].off,true);
  const previous = api.TAG_RULES_DEFAULT.slice(0,2);
  assert.deepEqual(api.migrateSettings({card:{tag_rules:previous,tag_rules_version:2}}).card.tag_rules,api.TAG_RULES_DEFAULT);
  const edited = [{...previous[0],off:true}, previous[1]];
  assert.deepEqual(api.migrateSettings({card:{tag_rules:edited,tag_rules_version:2}}).card.tag_rules,[...edited,...api.TAG_RULES_DEFAULT.slice(2)]);
  const renamed = {...nsfw,id:'mine',title:'my copy',off:true};
  assert.deepEqual(api.migrateSettings({card:{tag_rules:[renamed],tag_rules_version:3}}).card.tag_rules,
    [renamed,...api.TAG_RULES_DEFAULT.slice(1)]);
  const custom = Array.from({length:20},(_,i)=>({id:'mine'+i,when:'custom'+i,add:'extra',drop:''}));
  const full = api.migrateSettings({card:{tag_rules:custom,tag_rules_version:3}});
  assert.deepEqual(full.card.tag_rules,[...custom,...api.TAG_RULES_DEFAULT]);
  assert.deepEqual(api.migrateSettings(full).card.tag_rules,full.card.tag_rules);
  assert.deepEqual(api.migrateSettings({card:{tag_rules:[],tag_rules_version:3}}).card.tag_rules,api.TAG_RULES_DEFAULT);
  upgraded.tag_rules.splice(2);
  assert.deepEqual(api.migrateSettings({card:upgraded}).card.tag_rules,previous);
  upgraded.tag_rules.pop();
  assert.deepEqual(api.migrateSettings({card:upgraded}).card.tag_rules,[nsfw]);
});

test('crop rules stay per character and preserve the weighted group on repeat', () => {
  const body = 'torso, waist, hips, legs';
  const chest = 'close-up, 2::chest focus::';
  const belly = 'close-up, 2::midriff focus::, 2::midriff::, waist, hips';
  const main = 'pov jeans boy legs, 1.5::partially bottomless::';
  const out = api.applyTagRules(api.TAG_RULES_DEFAULT, main, [body, chest, belly, 'face focus', 'torso']);
  assert.equal(out.main, main+', bottomless');
  assert.deepEqual(out.captions, [body+', 3::out of frame, head out of frame::',
    chest+', out of frame', belly+', 2::out of frame::', 'face focus', 'torso']);
  assert.equal(api.applyTagRules(api.TAG_RULES_DEFAULT, out.main, out.captions).changed, false);
});

test('rules only read and edit tags before dialogue, including weighted comic bubbles', () => {
  const rules = [{id:'edit',scope:'character',when:'coat',remove:'coat',add:'jacket',drop:''},
    {id:'ignore',when:'rain',add:'wet',drop:''}];
  for (const [shape, lang, style] of [['speech bubble','ko',{}],['thought bubble','ja',{weight:1.5,huge:true}],
    ['narration box','en',{weight:2,text:true,huge:true}]]) {
    const speech = api.speechCaptionTag('Wait, rain, coat,  go!',lang,style,shape);
    const result = api.applyTagRules(rules,'room',['coat, '+speech,speech,'speech bubble, coat']);
    assert.equal(result.main,'room');
    assert.deepEqual(result.captions,['jacket, '+speech,speech,'speech bubble, jacket']);
    assert.equal(api.applyTagRules(rules,result.main,result.captions).changed,false);
  }
});

test('a collapsed rule can be deleted beside its switch and stays deleted after reload', async () => {
  const config = structuredClone(api.DEFAULT_CONFIG);
  const prev = globalThis.__OMNI_SETTINGS_ACTIONS__;
  globalThis.__OMNI_SETTINGS_ACTIONS__ = {config:()=>config,save:async patch=>Object.assign(config.card,patch.card)};
  try {
    const html = api.tagRulesBody();
    const action = html.match(/data-act="(조건 태그 지우기 · maleBulge)">삭제<\/button>\s*<button class="sw"/);
    assert.ok(action);
    await api.tagRulesAct(action[1]);
    assert.doesNotMatch(api.tagRulesBody(),/maleBulge/);
    assert.deepEqual(api.migrateSettings(config).card.tag_rules,api.TAG_RULES_DEFAULT.filter(r=>r.id!=='maleBulge'));
    await api.tagRulesAct('기본 규칙 넣기');
    assert.equal(config.card.tag_rules.filter(r=>r.id==='maleBulge').length,1);
  } finally { globalThis.__OMNI_SETTINGS_ACTIONS__ = prev; }
});

test('upgrade splits only the stock chest and belly rule, keeping the switch and later deletions', () => {
  const old = {id:'torsoCrop',title:'가슴 · 배 확대',scope:'character',when:'chest focus, midriff focus',add:'out of frame',drop:''};
  const migrate = (tag_rules, tag_rules_version=4) => api.migrateSettings({card:{tag_rules,tag_rules_version}}).card;
  const split = migrate([old]);
  assert.deepEqual(split.tag_rules.map(r=>[r.when,r.add]),[['chest focus','out of frame'],['midriff focus','2::out of frame::']]);
  assert.deepEqual(migrate([{...old,off:true}]).tag_rules.map(r=>r.off),[true,true]);
  assert.deepEqual(migrate([]).tag_rules,[]);
  const custom = {...old,add:'my crop'};
  assert.deepEqual(migrate([custom]).tag_rules,[custom]);
  assert.deepEqual(migrate([old],3).tag_rules.filter(r=>r.when.includes('midriff')), [split.tag_rules[1]]);
  split.tag_rules.pop();
  assert.deepEqual(api.migrateSettings({card:split}).card.tag_rules,split.tag_rules);
});

test('body crop upgrade omits no head and respects edited, disabled and deleted rules', () => {
  const current = api.TAG_RULES_DEFAULT.find(r=>r.id==='bodyCrop');
  const old = {...current,add:'out of frame, 3::head out of frame, no head::'};
  const last = {...current,add:'3::out of frame::, 3::head out of frame, no head::'};
  assert.deepEqual(api.migrateTagRules([last],6),[current]);
  assert.deepEqual(api.migrateTagRules([{...current,add:'3::out of frame, head out of frame::, no head'}],7),[current]);
  for (const version of [4,5]) {
    const upgrade = rules => api.migrateTagRules(rules,version);
    assert.deepEqual(upgrade([old]),[current]);
    assert.deepEqual(upgrade([{...old,off:true}]),[{...current,off:true}]);
    const edited = {...old,add:'my crop'};
    assert.deepEqual(upgrade([edited]),[edited]);
    assert.deepEqual(upgrade([]),[]);
  }
});
