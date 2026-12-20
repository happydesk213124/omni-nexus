import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// 캐릭터 ⋯ › 모델에게 맡기기 (domain/character/roster-agent.ts): what the model is shown, what it may ask for, and its
// ops as changes over the lists.
const built = await build({ stdin: { contents: "export * from './src/domain/character/roster-agent';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const api = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

const person = (id, name, more = {}) => ({ id, name, original: '', aliases: [name], surname: '', given_name: '', surname_variants: [], given_name_variants: [], appearance: '', attire: '', accessories: '', ...more });
const state = () => ({
  rows: [
    person('a', '린', { aliases: ['린', 'Rin'], gender: 'girl', age: 17, appearance: 'girl, blue eyes', attire: 'school uniform, red ribbon', costumes: [{ name: 'default', attire: 'school uniform, red ribbon', bottoms: '', accessories: '' }, { name: 'swimsuit', attire: 'bikini', bottoms: '', accessories: '' }] }),
    person('b', '세나', { gender: 'girl', attire: 'School Uniform', hair_style: 'long hair' }),
    person('c', '진우', { gender: 'boy', attire: 'hoodie', disabled: true }),
  ],
  folders: [{ id: 'f1', name: '학생회', members: ['a'], memo: '학생회 사람들' }],
});
const id = (() => { let n = 0; return () => `new${++n}`; })();
const run = (ops, now = state()) => { const plan = api.agentChanges(ops, now, id); return { ...plan, after: plan.changes.reduce((s, change) => change.apply(s), now) }; };

test('legacy POV reference stays private and cannot be edited by the roster agent', () => {
  const now = state();
  now.rows[0].pov_reference = true;
  assert.doesNotMatch(api.agentSystem(''), /pov_reference/);
  assert.equal('pov_reference' in api.agentRecord(now, 1), false);
  const result = run([{op:'edit', n:1, deltas:{disabled:true, pov_reference:false}}], now);
  assert.equal(result.after.rows[0].disabled, true);
  assert.equal(result.after.rows[0].pov_reference, true);
});

test('the index is a line per character and carries no looks: name, other names, folder, costume names', () => {
  const lines = api.agentIndex(state());
  assert.deepEqual(lines, ['1 | 린 | aka Rin | girl 17yo | folder: 학생회 | costumes: default, swimsuit', '2 | 세나 | girl', '3 | 진우 | boy | disabled']);
  const first = api.agentFirstMessage({ request: '정리', earlier: [], label: '이 채팅 캐릭터', state: state() });
  assert.ok(!first.includes('school uniform') && !first.includes('blue eyes'), 'no record text goes with the index');
});

test('find says who has a text and where; open gives the records asked for and holds back what does not fit', () => {
  const now = state();
  assert.deepEqual(api.agentFind(now, 'UNIFORM'), ['1 린: attire, costume default', '2 세나: attire']);
  assert.deepEqual(api.agentFind(now, 'nothing'), []);
  const all = api.agentOpen(now, 'all');
  assert.deepEqual(all.records.map(row => row.n), [1, 2, 3]);
  assert.equal(all.records[0].folder, '학생회');
  assert.ok(!('id' in all.records[0]) && !('attire_locked' in all.records[0]), 'no id, and nothing said of a slot that is as it always is');
  const tight = api.agentOpen(now, [1, 2, 3, 9], 10);
  assert.deepEqual([tight.records.map(row => row.n), tight.left], [[1], [2, 3]], 'the first always goes; one that is not there is passed by');
});

test('a reply: reads and ops, whatever shape the model gives the lists', () => {
  const reply = api.parseAgentReply({ say: '봤어요', find: 'uniform, ribbon', open: ['2', 2, 0, 'x'], ops: [{ op: 'delete', n: [3] }] });
  assert.deepEqual([reply.find, reply.open, reply.ops.length], [['uniform', 'ribbon'], [2], 1]);
  assert.equal(api.parseAgentReply({ open: 'all' }).open, 'all');
  assert.throws(() => api.parseAgentReply('글'));
});

test('edit: tags by delta, aliases taken out and put in, the switches; a name is never emptied', () => {
  const { changes, after } = run([{ op: 'edit', n: 1, deltas: { name: '', hair_style: { add: ['twintails'] }, aliases: { add: ['린짱'], remove: ['rin'] }, disabled: true } }, { op: 'edit', n: 2, deltas: {} }, { op: 'edit', n: 9, deltas: { name: 'x' } }]);
  assert.equal(changes.length, 1, 'an edit that changes nothing, or of nobody, is no line of the plan');
  assert.match(changes[0].detail, /별칭 {2}\+ 린짱/);
  const rin = after.rows[0];
  assert.deepEqual([rin.name, rin.hair_style, rin.aliases, rin.disabled], ['린', 'twintails', ['린', '린짱'], true]);
});

test('replace: one wording across many, inside the tags, costumes too; whoever has none of it is left out', () => {
  assert.equal(api.swapTags('school uniform, red ribbon, School Uniform skirt', 'school uniform', 'casual clothes'), 'casual clothes, red ribbon, casual clothes skirt');
  assert.equal(api.swapTags('scar, scar on cheek, mole', 'scar on cheek', ''), 'scar, mole');
  const { changes, notes, after } = run([{ op: 'replace', n: 'all', from: 'school uniform', to: 'casual clothes', in: 'outfit' }, { op: 'replace', n: 'all', from: 'kimono', to: 'yukata' }]);
  assert.deepEqual(changes.map(change => change.title), ['린: school uniform → casual clothes', '세나: school uniform → casual clothes']);
  assert.equal(notes.length, 1, 'a wording nobody has is said, not planned');
  assert.deepEqual([after.rows[0].attire, after.rows[0].costumes[0].attire, after.rows[1].attire, after.rows[2].attire], ['casual clothes, red ribbon', 'casual clothes, red ribbon', 'casual clothes', 'hoodie']);
});

test('folders: made when missing, members moved (one folder each), edited, deleted; a character deleted leaves its folder too', () => {
  const { changes, after } = run([{ op: 'folder', name: '수영부', memo: '수영부 부원', members: [1, 2] }, { op: 'folder', name: ' 학생회 ', members: [3] }, { op: 'folder_edit', folder: '학생회', name: '임원', looks: { attire: 'armband' } }, { op: 'delete', n: [2] }, { op: 'folder_delete', folder: '없음' }]);
  assert.equal(changes.length, 4);
  assert.deepEqual(after.folders.map(folder => [folder.name, folder.members, folder.memo, folder.attire]), [['임원', ['c'], '학생회 사람들', 'armband'], ['수영부', ['a'], '수영부 부원', undefined]]);
  assert.deepEqual(after.rows.map(row => row.id), ['a', 'c']);
  const out = run([{ op: 'unfile', n: [1, 2] }]);
  assert.deepEqual([out.changes.length, out.after.folders[0].members], [1, []]);
});

test('a change finds its people as the lists are when it is applied: one gone since does nothing, an unticked line is simply not run', () => {
  const plan = api.agentChanges([{ op: 'edit', n: 2, deltas: { hair_style: { add: ['bob cut'] } } }, { op: 'folder', name: '새 폴더', members: [2] }, { op: 'add', name: '하루', description: 'short hair' }], state(), id);
  const later = { ...state(), rows: state().rows.filter(row => row.id !== 'b') };
  const after = plan.changes.reduce((now, change) => change.apply(now), later);
  assert.deepEqual([after.rows.length, after.folders.at(-1).name, after.folders.at(-1).members], [2, '새 폴더', []]);
  assert.deepEqual(plan.changes.at(-1).add, { name: '하루', description: 'short hair' });
});

test('voices: the model says who and which way, never which voice; the index says who has one', () => {
  const now = state(), voices = { a: '시노부 (귀멸의 칼날)' };
  assert.match(api.agentIndex(now, voices)[0], /\| voice: 시노부 \(귀멸의 칼날\)$/);
  assert.match(api.agentIndex(now, voices)[1], /\| no voice$/);
  assert.ok(!api.agentIndex(now)[1].includes('voice'), 'nothing is said of voices while the sound side is not read');
  const plan = api.agentChanges([{ op: 'voice', n: 'all' }, { op: 'voice', n: [1, 2], how: 'clear' }, { op: 'voice', n: [1], how: 'fill' }, { op: 'voice', n: [1, 3], how: 'repick' }], now, id, voices);
  assert.deepEqual(plan.changes.map(change => [change.title, change.voice]), [
    ['목소리 붙이기 · 2명', { ids: ['b', 'c'], how: 'fill' }],
    ['목소리 비우기 · 1명', { ids: ['a'], how: 'clear' }],
    ['목소리 다시 고르기 · 2명', { ids: ['a', 'c'], how: 'repick' }],
  ]);
  assert.deepEqual(plan.notes, ['목소리가 없는 캐릭터가 없어요'], 'filling someone who has a voice is said, not planned');
  assert.deepEqual(plan.changes[0].apply(now), now, 'the roster itself is not touched');
  assert.ok(!api.agentSystem('').includes('시노부'), 'the voice library is never part of what the model is told');
});
