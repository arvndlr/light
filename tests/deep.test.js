// Focus tab (Deep Work) and Atomic Habits additions: shutdown ritual, boredom reps, deep blocks,
// focus stats, identity votes, the two-minute version and the one-time migration.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { replaceState, migrate, DEFAULTS, S } from '../js/store.js';
import {
  focusStats, goalStreak, planDeepBlock, deepBlocksOn, nextDeepBlock, toggleShutStep, shutStepsDone, completeShutdown, shutdownDone,
  reopenShutdown, shutdownStreak, isShutdownDay, setTomorrowPlan, planForToday, toggleBored, boredStreak, deepGoal, ruleOfDay, DEEP_RULES,
} from '../js/deep.js';
import { toggleHabit, isDone, isMini, currentStreak, votes, compound, stackLine, addHabit, updateHabit, STARTER_HABITS, missState } from '../js/habits.js';
import { today, addDays, parseKey } from '../js/util.js';

const T = today();
const fresh = (extra = {}) => {
  const s = DEFAULTS();
  s.profile = { name: 'Test', goals: [{ t: '', p: 0 }, { t: '', p: 0 }, { t: '', p: 0 }], why: '', created: addDays(T, -60) };
  Object.assign(s, extra);
  replaceState(s);
};
beforeEach(() => fresh());

test('focus stats: today, week, goal streak and longest block', () => {
  fresh({
    days: { [T]: { deepWork: 70 }, [addDays(T, -1)]: { deepWork: 60 }, [addDays(T, -2)]: { deepWork: 20 }, [addDays(T, -3)]: { deepWork: 90 } },
    focusLog: [{ date: addDays(T, -3), mins: 90, full: true }, { date: T, mins: 50, full: true }, { date: T, mins: 20 }],
  });
  const st = focusStats(T, 60);
  assert.equal(st.today, 70);
  assert.equal(st.week, 240);
  assert.equal(st.sessionsToday, 2);
  assert.equal(st.longest, 90);
  assert.equal(st.goalDays7, 3);
  assert.equal(st.streak, 2, 'two days in a row at goal; the 20-minute day breaks it');
  assert.equal(st.pct, 100);
});

test('goal streak: an unfinished today does not break it', () => {
  fresh({ days: { [T]: { deepWork: 10 }, [addDays(T, -1)]: { deepWork: 60 }, [addDays(T, -2)]: { deepWork: 75 } } });
  assert.equal(goalStreak(T, 60), 2);
});

test('deep goal comes from settings, with a sensible floor', () => {
  assert.equal(deepGoal(), 60);
  S.settings.deepGoal = 120; assert.equal(deepGoal(), 120);
  S.settings.deepGoal = 0; assert.equal(deepGoal(), 60);
});

test('booking deep work adds a one-off "deep" block to the schedule', () => {
  const b = planDeepBlock({ date: addDays(T, 1), start: '08:00', mins: 50, title: 'Write the lecture' });
  assert.deepEqual({ cat: b.cat, start: b.start, end: b.end, date: b.date, title: b.title }, { cat: 'deep', start: '08:00', end: '08:50', date: addDays(T, 1), title: 'Write the lecture' });
  assert.equal(deepBlocksOn(addDays(T, 1)).length, 1);
  assert.equal(deepBlocksOn(T).length, 0);
  planDeepBlock({ date: T, start: '23:30', mins: 90 });
  assert.equal(deepBlocksOn(T)[0].end, '01:00', 'wraps past midnight');
  assert.equal(deepBlocksOn(T)[0].title, 'Deep work');
});

test('next deep block: the one happening now, else the next one today', () => {
  planDeepBlock({ date: T, start: '09:00', mins: 50, title: 'A' });
  planDeepBlock({ date: T, start: '14:00', mins: 90, title: 'B' });
  assert.equal(nextDeepBlock(T, 8 * 60).title, 'A');
  assert.equal(nextDeepBlock(T, 9 * 60 + 20).title, 'A');
  assert.equal(nextDeepBlock(T, 12 * 60).title, 'B');
  assert.equal(nextDeepBlock(T, 18 * 60), null);
});

test('shutdown ritual: steps, complete, reopen, and tomorrow’s plan', () => {
  assert.equal(shutStepsDone(T), 0);
  assert.equal(toggleShutStep('tasks'), true);
  assert.equal(shutStepsDone(T), 1);
  assert.equal(toggleShutStep('tasks'), false);
  assert.equal(shutdownDone(T), false);
  setTomorrowPlan('  Finish the capstone login page  ');
  completeShutdown(T, 123);
  assert.equal(shutdownDone(T), true);
  assert.equal(shutStepsDone(T), 4, 'completing ticks every step');
  assert.equal(planForToday(addDays(T, 1)), 'Finish the capstone login page');
  reopenShutdown(T);
  assert.equal(shutdownDone(T), false);
});

test('shutdown streak counts workdays and skips weekends', () => {
  // Find the most recent Monday, then shut down Mon–Fri of the week before it and that Monday.
  let mon = T; while (parseKey(mon).getDay() !== 1) mon = addDays(mon, -1);
  const prevMon = addDays(mon, -7);
  for (let i = 0; i < 5; i++) completeShutdown(addDays(prevMon, i), 1);
  completeShutdown(mon, 1);
  assert.equal(isShutdownDay(addDays(prevMon, 5)), false, 'Saturday is not a workday');
  assert.equal(shutdownStreak(mon), 6, 'the weekend does not break it');
  assert.equal(shutdownStreak(addDays(mon, 1)), 6, 'an unfinished today does not break it');
  assert.equal(shutdownStreak(addDays(mon, 2)), 0, 'a missed workday does');
});

test('boredom reps keep a streak', () => {
  toggleBored(addDays(T, -2)); toggleBored(addDays(T, -1)); toggleBored(T);
  assert.equal(boredStreak(T), 3);
  toggleBored(addDays(T, -1));
  assert.equal(boredStreak(T), 1);
});

test('rule of the day rotates through the book’s ideas', () => {
  assert.ok(DEEP_RULES.includes(ruleOfDay(T)));
  assert.notEqual(ruleOfDay(T), ruleOfDay(addDays(T, 1)));
});

test('a corrupt deep store is repaired instead of crashing', () => {
  const m = migrate({ v: 3, deep: 'oops', profile: null });
  assert.deepEqual(m.deep, { days: {} });
  const m2 = migrate({ v: 3, deep: { days: [] } });
  assert.deepEqual(m2.deep.days, {});
});

// ---------- Atomic Habits ----------
const daily = (extra = {}) => ({ id: 'd', name: 'Read', ic: '📖', days: [0, 1, 2, 3, 4, 5, 6], from: addDays(T, -60), ...extra });

test('the two-minute version counts as done and keeps the streak', () => {
  fresh({ habits: [daily({ mini: 'Read one page' })], habitLog: { [addDays(T, -1)]: { d: 1 } } });
  const h = S.habits[0];
  toggleHabit('d', T, true, true);
  assert.equal(isDone(h, T), true);
  assert.equal(isMini(h, T), true);
  assert.equal(isMini(h, addDays(T, -1)), false);
  assert.equal(currentStreak(h), 2);
});

test('the two-minute version clears the "never miss twice" warning', () => {
  fresh({ habits: [daily()], habitLog: {} });
  const h = S.habits[0];
  assert.equal(missState(h), 'twice');
  toggleHabit('d', T, true, true);
  assert.equal(missState(h), null);
});

test('identity votes and the 1% compound', () => {
  const log = {};
  for (let i = 0; i < 10; i++) log[addDays(T, -i)] = { d: 1 };
  log[addDays(T, -40)] = { d: 1 };
  fresh({ habits: [daily({ identity: 'I am a reader' })], habitLog: log });
  const h = S.habits[0];
  assert.equal(votes(h, 30), 10);
  assert.equal(votes(h, 365), 11);
  assert.equal(compound(h), Math.round(1.01 ** 11 * 10) / 10);
  fresh({ habits: [daily()], habitLog: {} });
  assert.equal(compound(S.habits[0]), 1);
});

test('habit stacking line and new fields are saved and trimmed', () => {
  const h = addHabit({ name: 'Walk', identity: '  I am   someone who moves ', cue: 'After I wake up', mini: 'Shoes on' });
  assert.equal(h.identity, 'I am someone who moves');
  assert.equal(stackLine(h), 'After I wake up → Walk');
  updateHabit(h.id, { cue: '', mini: 'Step outside' });
  assert.equal(h.cue, ''); assert.equal(h.mini, 'Step outside');
  assert.equal(stackLine(h), '');
});

test('new installs start with Atomic Habits on the 2027 routine', () => {
  const s = DEFAULTS();
  assert.equal(s.habits.find((h) => h.id === 'read').identity, 'I am a reader');
  assert.ok(s.habits.every((h) => h.identity && h.cue && h.mini));
  assert.equal(s.atomicSeeded, true);
});

test('migration adds identity, cue and two-minute version once, only to starter habits you kept', () => {
  const starters = STARTER_HABITS().map(({ identity, cue, mini, ...h }) => ({ ...h, from: T }));
  starters[1].name = 'Cloud study'; // renamed by you: left alone
  const own = { id: 'mine', name: 'Pray', ic: '🙏', days: [0, 1, 2, 3, 4, 5, 6], from: T };
  const m = migrate({ v: 3, habits: [...starters, own], habitLog: {} });
  assert.equal(m.habits.find((h) => h.id === 'read').mini, 'Read one page');
  assert.equal(m.habits.find((h) => h.id === 'walk').cue, 'After I wake up and drink a glass of water');
  assert.equal(m.habits.find((h) => h.id === 'aws').identity, undefined);
  assert.equal(m.habits.find((h) => h.id === 'mine').identity, undefined);
  // Once seeded, clearing a field stays cleared.
  m.habits.find((h) => h.id === 'read').identity = '';
  delete m.habits.find((h) => h.id === 'walk').cue;
  const again = migrate(JSON.parse(JSON.stringify(m)));
  assert.equal(again.habits.find((h) => h.id === 'read').identity, '');
  assert.equal(again.habits.find((h) => h.id === 'walk').cue, undefined);
});
