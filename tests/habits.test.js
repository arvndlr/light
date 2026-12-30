// Daily habits: streaks that skip rest days, "never miss twice", and safe migration.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { replaceState, migrate, DEFAULTS, S } from '../js/store.js';
import {
  isDue, isDone, toggleHabit, currentStreak, bestStreak, missState, completionRate, todayHabits, habitWeek,
  addHabit, updateHabit, removeHabit, moveHabit, daysLabel, perfectDays, recentDays, STARTER_HABITS,
} from '../js/habits.js';
import { today, addDays, parseKey, weekStart } from '../js/util.js';

const T = today();
const dowOf = (k) => parseKey(k).getDay();
/** A day key n days back that falls on the given weekday (0 = Sunday). */
const lastWeekday = (wd, from = T) => { let k = from; while (dowOf(k) !== wd) k = addDays(k, -1); return k; };

const fresh = (habits, log = {}) => {
  const s = DEFAULTS();
  s.profile = { name: 'Test', goals: [{ t: '', p: 0 }, { t: '', p: 0 }, { t: '', p: 0 }], why: '', created: addDays(T, -60) };
  s.habits = habits; s.habitLog = log;
  replaceState(s);
};
const daily = { id: 'd', name: 'Walk', ic: '🏃', days: [0, 1, 2, 3, 4, 5, 6], from: addDays(T, -60) };
const tickDays = (id, keys) => Object.fromEntries(keys.map((k) => [k, { [id]: 1 }]));

beforeEach(() => fresh([{ ...daily }]));

test('a new install starts with the four 2027 habits', () => {
  const s = DEFAULTS();
  assert.deepEqual(s.habits.map((h) => h.name), ['Morning walk', 'AWS study hour', 'Civil Service review', 'Read before bed']);
  assert.deepEqual(s.habits.find((h) => h.id === 'aws').days, [1, 2, 3, 4, 5], 'AWS hour is weekdays only');
  assert.ok(s.habits.every((h) => h.from === T), 'nothing counts as missed before today');
});

test('migration adds the starter habits once, and keeps Money data untouched', () => {
  const old = { v: 2, profile: { name: 'A', goals: [] }, tx: [{ id: 't1', date: T, type: 'out', amount: 120, cat: 'food' }], loans: [{ id: 'l1', dir: 'owe', who: 'GLoan' }], settings: { budget: 9000 } };
  const m = migrate(old);
  assert.equal(m.habits.length, STARTER_HABITS().length);
  assert.deepEqual(m.habitLog, {});
  assert.equal(m.tx.length, 1); assert.equal(m.tx[0].amount, 120);
  assert.equal(m.loans[0].who, 'GLoan');
  assert.equal(m.settings.budget, 9000);
  // Removing every habit is respected on the next load (no re-seeding).
  assert.equal(migrate({ ...m, habits: [] }).habits.length, 0);
  // Broken entries are cleaned instead of crashing.
  const bad = migrate({ ...m, habits: [null, { id: 'x' }, { id: 'y', name: ' Read ', days: 'oops' }], habitLog: { [T]: 'nope' } });
  assert.deepEqual(bad.habits.map((h) => [h.name, h.days.length]), [['Read', 7]]);
  assert.deepEqual(bad.habitLog, {});
});

test('ticking and unticking', () => {
  const h = S.habits[0];
  assert.equal(toggleHabit(h.id), true); assert.ok(isDone(h, T));
  assert.equal(toggleHabit(h.id), false); assert.ok(!isDone(h, T));
  assert.equal(S.habitLog[T], undefined, 'empty days are removed from the log');
  toggleHabit(h.id, addDays(T, -1), true);
  assert.ok(isDone(h, addDays(T, -1)), 'you can tick a past day you forgot');
});

test('current streak: today only adds once ticked and never breaks it', () => {
  fresh([{ ...daily }], tickDays('d', [addDays(T, -1), addDays(T, -2), addDays(T, -3), addDays(T, -5)]));
  const h = S.habits[0];
  assert.equal(currentStreak(h), 3);
  toggleHabit('d');
  assert.equal(currentStreak(h), 4);
  assert.equal(bestStreak(h), 4);
});

test('weekday habits skip the weekend without breaking the streak', () => {
  const fri = lastWeekday(5, addDays(T, -7)), thu = addDays(fri, -1), mon = addDays(fri, 3);
  fresh([{ id: 'w', name: 'AWS', ic: '☁️', days: [1, 2, 3, 4, 5], from: addDays(T, -60) }], tickDays('w', [thu, fri, mon]));
  const h = S.habits[0];
  assert.equal(isDue(h, addDays(fri, 1)), false, 'Saturday is a rest day');
  assert.equal(currentStreak(h, mon), 3, 'Thu, Fri, then Mon in a row');
  assert.equal(missState(h, addDays(mon, 1)), null, 'nothing missed on Tuesday');
  assert.equal(missState(h, addDays(fri, 3)), null);
});

test('never miss twice: flags one miss, then two in a row, then clears once you are back', () => {
  fresh([{ ...daily }], tickDays('d', [addDays(T, -3)]));
  const h = S.habits[0];
  assert.equal(missState(h), 'twice', 'yesterday and the day before were missed');
  fresh([{ ...daily }], tickDays('d', [addDays(T, -2)]));
  assert.equal(missState(S.habits[0]), 'missed');
  toggleHabit('d');
  assert.equal(missState(S.habits[0]), null, 'ticking today clears the flag');
  fresh([{ ...daily, from: T }]);
  assert.equal(missState(S.habits[0]), null, 'a brand-new habit has nothing to miss');
});

test('a Monday looks back to Friday for a weekday habit', () => {
  const mon = lastWeekday(1, addDays(T, -1)), fri = addDays(mon, -3);
  fresh([{ id: 'w', name: 'Review', ic: '📝', days: [1, 2, 3, 4, 5], from: addDays(T, -60) }], tickDays('w', [addDays(fri, -1)]));
  assert.equal(missState(S.habits[0], mon), 'missed', 'Friday was missed; Thursday was done');
});

test('completion rate, recent days, today and the week summary', () => {
  fresh([{ ...daily }, { id: 'w', name: 'AWS', ic: '☁️', days: [1, 2, 3, 4, 5], from: addDays(T, -60) }], tickDays('d', [addDays(T, -1), addDays(T, -2)]));
  const h = S.habits[0];
  assert.equal(completionRate(h, 4), 67, '2 of the 3 finished days');
  assert.equal(completionRate(h, 1), null, 'an unticked today is not counted yet');
  const r = recentDays(h, 7);
  assert.equal(r.length, 7); assert.ok(r[6].today); assert.ok(r[5].done);
  const t = todayHabits();
  assert.equal(t.due.length + t.rest.length, 2);
  const wk = habitWeek(weekStart(T));
  assert.ok(wk.every((x) => x.due >= x.done));
});

test('perfect days count only days where every planned habit was done', () => {
  fresh([{ ...daily }, { ...daily, id: 'e', name: 'Read' }], { [addDays(T, -1)]: { d: 1, e: 1 }, [addDays(T, -2)]: { d: 1, e: 1 }, [addDays(T, -3)]: { d: 1 } });
  assert.equal(perfectDays(), 2);
});

test('add, rename, reorder and remove habits', () => {
  const h = addHabit({ name: '  Stretch  ', ic: '🧘', days: [1, 3, 5, 3] });
  assert.equal(h.name, 'Stretch'); assert.deepEqual(h.days, [1, 3, 5]); assert.equal(h.from, T);
  updateHabit(h.id, { name: 'Evening stretch', days: [0, 6] });
  assert.equal(h.name, 'Evening stretch'); assert.deepEqual(h.days, [0, 6]);
  updateHabit(h.id, { name: '   ' });
  assert.equal(h.name, 'Evening stretch', 'a blank rename is ignored');
  assert.ok(moveHabit(h.id, -1)); assert.equal(S.habits[0].id, h.id);
  assert.equal(moveHabit(h.id, -1), false, 'already first');
  const r = removeHabit(h.id);
  assert.equal(r.index, 0); assert.equal(S.habits.length, 1);
});

test('day labels', () => {
  assert.equal(daysLabel([0, 1, 2, 3, 4, 5, 6]), 'Every day');
  assert.equal(daysLabel([1, 2, 3, 4, 5]), 'Weekdays');
  assert.equal(daysLabel([6, 0]), 'Weekends');
  assert.equal(daysLabel([0, 1, 3]), 'Mon, Wed, Sun');
});
