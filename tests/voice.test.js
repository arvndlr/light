// Voice log: what you say becomes suggestions for the right tab, saved only when you confirm, with undo.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { replaceState, DEFAULTS, S, migrate } from '../js/store.js';
import { parseVoice, applyVoice, clauses, wordsToDigits, durationOf, voiceLogOn } from '../js/voice.js';
import { today, addDays } from '../js/util.js';
import { isDone, habit } from '../js/habits.js';

const T = today();
beforeEach(() => {
  const s = DEFAULTS();
  s.profile = { name: 'Test', goals: [{ t: 'Get AWS certified', p: 10 }, { t: '', p: 0 }, { t: '', p: 0 }], why: '', created: addDays(T, -10) };
  s.loans = [{ id: 'g', dir: 'owe', who: 'GLoan', total: 18000, created: T }];
  s.tx = [{ id: 'b', date: T, type: 'borrow', amount: 18000, cat: 'borrow', loanId: 'g' }];
  s.days[T] = { water: 1, exercise: 0, deepWork: 0, hygAM: {}, hygPM: {}, morning: { priorities: [{ t: 'Finish resort booking demo' }, { t: 'Grade CPET quizzes' }] } };
  replaceState(s);
});
const summary = (text, o) => parseVoice(text, { h: 8, ...o }).items.map((i) => [i.kind, i.type || i.name || '', i.cat || '', i.qty ?? '']);

test('number words and amounts', () => {
  assert.equal(wordsToDigits('two hundred and fifty'), '250');
  assert.equal(wordsToDigits('isang daan'), '100');
  assert.equal(wordsToDigits('1,500 and 2k'), '1500 and 2000');
  assert.equal(durationOf('worked for an hour'), 60);
  assert.equal(durationOf('studied 1.5 hours'), 90);
  assert.equal(durationOf('naglakad ng 30 minuto'), 30);
});

test('a sentence splits into clauses, but "spent 200 at Jollibee" stays whole', () => {
  assert.deepEqual(clauses('Walked 20 minutes, drank water and spent 150 on lunch'), ['walked 20 minutes', 'drank water', 'spent 150 on lunch']);
  assert.deepEqual(clauses('spent 200 at Jollibee'), ['spent 200 at jollibee']);
  assert.deepEqual(clauses('gumastos ng 200 sa pamasahe at 300 sa pagkain'), ['gumastos ng 200 sa pamasahe', '300 sa pagkain']);
});

test('spending goes to Money with a category, in English and Tagalog', () => {
  assert.deepEqual(summary('I spent 500 for family'), [['money', 'out', 'family', 500]]);
  assert.deepEqual(summary('spent 150 on lunch'), [['money', 'out', 'food', 150]]);
  assert.deepEqual(summary('spent two hundred fifty at Jollibee'), [['money', 'out', 'fastfood', 250]]);
  assert.deepEqual(summary('gumastos ako ng 200 sa pamasahe at 300 sa pagkain'), [['money', 'out', 'transport', 200], ['money', 'out', 'food', 300]]);
  assert.deepEqual(summary('nagbayad ng kuryente ₱1,500'), [['money', 'out', 'bills', 1500]]);
});

test('earning, saving and loan payments', () => {
  assert.deepEqual(summary('I got paid 7,500 from Rush'), [['money', 'in', 'salary', 7500]]);
  assert.deepEqual(summary('natanggap ko ang sweldo 7500'), [['money', 'in', 'salary', 7500]]);
  assert.deepEqual(summary('received 10000 commission from a client'), [['money', 'in', 'side', 10000]]);
  assert.deepEqual(summary('binigay ni mama 500'), [['money', 'in', 'gift', 500]]);
  assert.deepEqual(summary('saved 1000'), [['money', 'save', 'savings', 1000]]);
  const pay = parseVoice('nagbayad ako ng 3000 sa GLoan').items[0];
  assert.equal(pay.type, 'pay'); assert.equal(pay.loanId, 'g'); assert.equal(pay.qty, 3000);
});

test('water, habits, exercise and focus', () => {
  assert.deepEqual(summary('drank 3 glasses of water'), [['water', '', '', 3]]);
  assert.deepEqual(summary('uminom ako ng tubig'), [['water', '', '', 1]]);
  assert.deepEqual(summary('I walked for 20 minutes'), [['habit', 'Morning walk', '', ''], ['exercise', '', '', 20]]);
  assert.deepEqual(summary('nag-aral para sa civil service'), [['habit', 'Civil Service review', '', '']]);
  const f = parseVoice('worked on the resort booking demo for 2 hours').items.find((i) => i.kind === 'focus');
  assert.equal(f.qty, 120); assert.equal(f.label, 'resort booking demo');
});

test('priorities need "done" words to start ticked; hygiene and goals match by name', () => {
  const w = parseVoice('worked on the resort booking demo for 2 hours').items.find((i) => i.kind === 'prio');
  assert.equal(w.on, false, 'working on it is not finishing it');
  const d = parseVoice('finished grading the CPET quizzes').items.find((i) => i.kind === 'prio');
  assert.equal(d.on, true); assert.equal(d.i, 1);
  assert.deepEqual(summary('brushed my teeth and naligo').filter((x) => x[0] === 'hyg').map((x) => x[1]), ['Brush teeth', 'Shower']);
  assert.ok(parseVoice('studied AWS for an hour').items.some((i) => i.kind === 'goal' && i.name === 'Get AWS certified'));
});

test('saving files only the kept items, keeps a dated log entry, and undo puts everything back', () => {
  const before = JSON.stringify(S);
  const { items } = parseVoice('walked 20 minutes, drank 2 glasses of water, spent 150 on lunch and paid 3000 to GLoan', { h: 8 });
  const keep = items.filter((i) => i.kind !== 'exercise');
  const undo = applyVoice('walked 20 minutes, drank 2 glasses of water, spent 150 on lunch and paid 3000 to GLoan', keep);
  assert.equal(S.days[T].water, 3);
  assert.equal(S.days[T].exercise, 0, 'unticked item is not filed');
  assert.ok(isDone(habit('walk'), T));
  assert.ok(S.tx.some((t) => t.type === 'out' && t.amount === 150 && t.cat === 'food'));
  assert.ok(S.tx.some((t) => t.type === 'pay' && t.amount === 3000 && t.loanId === 'g'));
  assert.equal(voiceLogOn(T).length, 1);
  undo();
  assert.equal(JSON.stringify(S), before);
});

test('"yesterday" files to yesterday, and habits already ticked are not suggested again', () => {
  const y = addDays(T, -1);
  const it = parseVoice('naglakad ako kahapon').items.find((i) => i.kind === 'habit');
  assert.equal(it.dk, y);
  applyVoice('walked', parseVoice('walked this morning').items);
  assert.ok(!parseVoice('walked again').items.some((i) => i.kind === 'habit'));
});

test('old backups without a voice log still load', () => {
  const s = DEFAULTS(); delete s.voiceLog;
  assert.deepEqual(migrate(s).voiceLog, []);
});
