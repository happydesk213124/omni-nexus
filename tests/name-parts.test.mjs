import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

async function load(entry) {
  const built = await build({ entryPoints: [entry], bundle: true, write: false, format: 'esm' });
  return import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));
}

test('말로 고치기 sees 성 · 이름 · 표기, and fills them as replaced values with a line each in the log', async () => {
  const edit = await load('src/domain/character/command-edit.ts');
  const before = { id: 'c1', name: '김민수', surname: '', given_name: '', surname_variants: [], given_name_variants: [], costumes: [{ name: 'default' }] };
  const shown = edit.characterCommandSnapshot(before);
  for (const key of ['surname', 'given_name', 'surname_variants', 'given_name_variants']) assert.ok(key in shown, `${key} is in what the model sees`);
  const delta = { surname: '김', given_name: '민수', surname_variants: ['Kim', 'kim'], given_name_variants: 'Minsu, Min-su' };
  const after = edit.applyCharacterCommandDeltas(before, delta);
  assert.equal(after.surname, '김');
  assert.equal(after.given_name, '민수');
  assert.deepEqual(after.surname_variants, ['Kim'], 'one spelling once, whatever its case');
  assert.deepEqual(after.given_name_variants, ['Minsu', 'Min-su'], 'a comma line is a list');
  const log = edit.formatCommandDeltaLog(delta);
  assert.match(log, /성 {2}→ 김/);
  assert.match(log, /성을 뺀 이름 {2}→ 민수/);
  assert.match(log, /이름 · 한영 표기 {2}→ Minsu, Min-su/);
  assert.equal(edit.applyCharacterCommandDeltas({ ...before, surname: '김' }, { hair_color: { add: ['black hair'] } }).surname, '김', 'left out, a name part stays');
});

test('새 캐릭터 asks for the split and both spellings in the variants, not aliases only', async () => {
  const { characterCreateMessages } = await load('src/domain/character/create.ts');
  const { namePartRules, commandNamePartRules } = await load('src/domain/character/name-llm.ts');
  const system = characterCreateMessages({ instruction: '김민수', sharedPrompt: 'shared', notes: [], roster: [], lore: [] })[0].content;
  assert.match(system, /surname_variants and given_name_variants/);
  assert.doesNotMatch(system, /English spelling\/transliteration in aliases/);
  for (const rule of [namePartRules(), commandNamePartRules()]) assert.match(rule, /김민수 → surname "김", given_name "민수", surname_variants \["Kim"\], given_name_variants \["Minsu"\]/);
});
