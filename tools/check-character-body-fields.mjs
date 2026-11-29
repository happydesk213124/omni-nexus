import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// 부위별 칸 through the built UI: the sheet's new inputs are live (each has its twin on the hidden card, or the sheet
// disables it), what is typed is saved with the character, shows again when the sheet is reopened, and an emptied
// slot is gone from the saved row.
const full = await readFile('dist/omninexus.js', 'utf8');
assert.equal(full.split('  await Qa();').length, 2);
const FIELDS = { face: 'freckles', 'upper-body': 'wings', 'lower-body': 'fox tail', hands: 'black gloves', shoes: 'brown boots', 'nude-upper': 'stomach tattoo', 'nude-lower': 'thigh tattoo' };
const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('about:blank');
  await page.evaluate(() => {
    const kv = new Map();
    let bot = { chaId: 'body-bot', name: 'Body bot', globalLore: [], chats: [{ id: 'body-chat', message: [] }] };
    let modules = [];
    globalThis.risuai = { pluginStorage: { getItem: async key => kv.get(key), setItem: async (key, value) => kv.set(key, value) },
      getArgument: async () => '', getDatabase: async () => ({ characters: [structuredClone(bot)], modules: structuredClone(modules), enabledModules: [] }),
      setDatabase: async value => { if (value.modules) modules = structuredClone(value.modules); },
      getCharacterFromIndex: async () => structuredClone(bot), setCharacterToIndex: async (_i, value) => { bot = structuredClone(value); },
      getCurrentCharacterIndex: async () => 0, getCurrentChatIndex: async () => 0, getChatFromIndex: async () => structuredClone(bot.chats[0]) };
  });
  await page.addScriptTag({ type: 'module', content: full.replace('  await Qa();', `
    await le(); await ia(); t.lastScope=await Z(); t.uiOpen=true; t.uiTab='characters';
    const scope=t.lastScope;
    const initial=await globalThis.__INLAY_NATIVE__.fetch('/v1/characters',{method:'POST',body:{session_id:scope.sessionId,character_id:scope.characterId,characters:[
      {id:'harin',name:'하린',gender:'girl',appearance:'girl, pale skin',hair_color:'silver hair',hair_style:'long hair',attire:'shirt',shoes:'sandals'}
    ]}});
    t.charactersSession=initial.characters;t.charactersGlobal=initial.global;
    const actualK=K;
    globalThis.bodyTest={t};
    K=async(url,options,...rest)=>url.includes('/v1/characters/lorefilter')?{ok:true,initialized:true,selected:[],catalog:[]}:actualK(url,options,...rest);
    await P();
  `) });
  await page.waitForFunction(() => globalThis.bodyTest && document.querySelectorAll('.char-card[data-char-id]').length === 1);
  const open = () => page.evaluate(() => __INLAY_SETTINGS_UX__.openCharacterEditor({ id: 'harin', scope: 'session' }));
  const saved = async () => (await page.evaluate(async () => __INLAY_NATIVE__.fetch('/v1/characters?session_id=' + encodeURIComponent(bodyTest.t.lastScope.sessionId), { method: 'GET' }))).characters.find(row => row.id === 'harin');
  const field = name => page.locator(`#nx-char-edit-body [data-char-${name}]`);
  assert.equal(await open(), true);
  // A slot saved before the sheet opened is shown; every new input is live.
  assert.equal(await field('shoes').inputValue(), 'sandals');
  for (const name of [...Object.keys(FIELDS), 'breast-size']) assert.equal(await field(name).isDisabled(), false, name + ' is live');
  assert.deepEqual(await field('breast-size').evaluate(el => [...el.options].map(o => o.value).filter(v => v !== '[base]')),
    ['', 'flat chest', 'small breasts', 'medium breasts', 'large breasts', 'huge breasts', 'gigantic breasts']);
  for (const [name, value] of Object.entries(FIELDS)) { await field(name).fill(value); await field(name).press('Tab'); }
  await field('breast-size').selectOption('large breasts');
  await page.waitForTimeout(300);
  await page.evaluate(() => __OMNI_FLUSH_CHARACTERS__());
  let row = await saved();
  for (const [name, value] of Object.entries(FIELDS)) assert.equal(row[name.replaceAll('-', '_')], value, name + ' is saved');
  assert.equal(row.breast_size, 'large breasts');
  assert.equal(row.hair_style, 'long hair', 'the looks beside them are as they were');
  // Reopened: the sheet shows what was saved.
  await page.getByRole('button', { name: '닫기', exact: true }).last().click().catch(() => {});
  assert.equal(await open(), true);
  for (const [name, value] of Object.entries(FIELDS)) assert.equal(await field(name).inputValue(), value, name + ' shows again');
  assert.equal(await field('breast-size').inputValue(), 'large breasts');
  // Emptied: gone from the saved row, the others kept.
  await field('face').fill(''); await field('face').press('Tab');
  await field('breast-size').selectOption('');
  await page.waitForTimeout(300);
  await page.evaluate(() => __OMNI_FLUSH_CHARACTERS__());
  row = await saved();
  assert.equal(row.face || '', ''); assert.equal(row.breast_size || '', '');
  assert.equal(row.hands, 'black gloves');
  assert.deepEqual(errors, []);
  console.log('[character body fields] PASS: the sheet\'s eight slots are live, saved, shown again and emptied through the built UI');
} finally { await browser.close(); }
