// Daily habits: tick each day, keep streaks, and never miss twice.
// Pure functions of the stored state (S.habits + S.habitLog), so they are unit-testable.
// A habit only counts on the weekdays it is planned for (e.g. weekdays only), so a rest day never breaks a streak.
import { S } from './store.js';
import { today, addDays, parseKey, uid } from './util.js';
import { STARTER_HABITS, ALL_DAYS, WEEKDAYS } from './habits-seed.js';

export { ALL_DAYS, WEEKDAYS };
/** Emoji choices for a habit (each has a matching line icon where one exists). */
export const HABIT_ICONS = ['🏃', '☁️', '📝', '📖', '💧', '💪', '🧘', '🙏', '🎯', '💰', '😴', '🥗', '🪥', '📵', '🎧', '✍️'];

export { STARTER_HABITS };

const dow = (k) => parseKey(k).getDay();
const logOf = () => (S.habitLog && typeof S.habitLog === 'object' ? S.habitLog : (S.habitLog = {}));
export const habit = (id) => S.habits.find((h) => h.id === id);
export const activeHabits = () => S.habits.filter((h) => !h.archived);

/** Is the habit planned for day k (and did it exist yet)? */
export function isDue(h, k) {
  if (!h || h.archived) return false;
  if (h.from && k < h.from) return false;
  const days = Array.isArray(h.days) && h.days.length ? h.days : ALL_DAYS;
  return days.includes(dow(k));
}
export const isDone = (h, k) => !!logOf()[k]?.[h.id];

/** Tick or untick a habit for a day (today by default). Returns the new state. */
export function toggleHabit(id, k = today(), on) {
  const log = logOf();
  const next = on ?? !log[k]?.[id];
  if (next) (log[k] ||= {})[id] = 1;
  else if (log[k]) { delete log[k][id]; if (!Object.keys(log[k]).length) delete log[k]; }
  return next;
}

/** First day to look at for a habit: when it started, or the earliest tick, or 400 days back. */
function startOf(h, end) {
  if (h.from) return h.from;
  const ticks = Object.keys(logOf()).filter((k) => logOf()[k]?.[h.id]).sort();
  const floor = addDays(end, -400);
  return ticks.length && ticks[0] > floor ? ticks[0] : floor;
}

/**
 * Current streak: planned days done in a row, counting back from today.
 * Today only counts once ticked; an unticked today never breaks the streak (the day isn't over).
 */
export function currentStreak(h, end = today()) {
  const start = startOf(h, end);
  let n = 0;
  for (let k = end; k >= start; k = addDays(k, -1)) {
    if (!isDue(h, k)) continue;
    if (isDone(h, k)) n++;
    else if (k !== end) break;
  }
  return n;
}

/** Longest run of planned days done in a row (rest days don't break it). */
export function bestStreak(h, end = today()) {
  const start = startOf(h, end);
  let best = 0, run = 0;
  for (let k = start; k <= end; k = addDays(k, 1)) {
    if (!isDue(h, k)) continue;
    if (isDone(h, k)) { run++; if (run > best) best = run; } else if (k !== end) run = 0;
  }
  return best;
}

/** The most recent planned day before today (looking back up to a week), or null. */
export function lastDueBefore(h, end = today()) {
  for (let i = 1; i <= 7; i++) {
    const k = addDays(end, -i);
    if (h.from && k < h.from) return null;
    if (isDue(h, k)) return k;
  }
  return null;
}

/**
 * Missed-day check for "never miss twice".
 * 'missed'  = the last planned day was missed (today is the day to get back on track),
 * 'twice'   = the last two planned days were both missed,
 * null      = all good (or the habit is too new to judge).
 */
export function missState(h, end = today()) {
  const prev = lastDueBefore(h, end);
  if (!prev || isDone(h, prev)) return null;
  if (isDone(h, end)) return null; // already back on track today
  const prev2 = lastDueBefore(h, prev);
  return prev2 && !isDone(h, prev2) ? 'twice' : 'missed';
}

/** Last n days for the little dot row: { k, due, done, today }. */
export const recentDays = (h, n = 7, end = today()) =>
  Array.from({ length: n }, (_, i) => { const k = addDays(end, i - n + 1); return { k, due: isDue(h, k), done: isDone(h, k), today: k === end }; });

/** Share of planned days done over the last n days (today counts only if ticked). 0–100, or null if nothing was planned. */
export function completionRate(h, n = 30, end = today()) {
  let due = 0, done = 0;
  for (const d of recentDays(h, n, end)) {
    if (!d.due) continue;
    if (d.today && !d.done) continue;
    due++; if (d.done) done++;
  }
  return due ? Math.round((done / due) * 100) : null;
}

/** Today's habits: what's planned and what's done. */
export function todayHabits(k = today()) {
  const due = activeHabits().filter((h) => isDue(h, k));
  return { due, done: due.filter((h) => isDone(h, k)), rest: activeHabits().filter((h) => !isDue(h, k)) };
}

/** Week summary for the Sunday review: per habit, planned vs done Monday to Sunday of the week holding k. */
export function habitWeek(weekStartKey, end = today()) {
  return activeHabits().map((h) => {
    let due = 0, done = 0;
    for (let i = 0; i < 7; i++) {
      const k = addDays(weekStartKey, i);
      if (k > end || !isDue(h, k)) continue;
      due++; if (isDone(h, k)) done++;
    }
    return { h, due, done };
  }).filter((x) => x.due);
}

/** Days with every planned habit done, counting back from today (today counts once complete). */
export function perfectDays(end = today()) {
  const hs = activeHabits();
  if (!hs.length) return 0;
  const first = hs.map((h) => startOf(h, end)).sort()[0];
  let n = 0;
  for (let k = end; k >= first; k = addDays(k, -1)) {
    const due = hs.filter((h) => isDue(h, k));
    if (!due.length) continue;
    if (due.every((h) => isDone(h, k))) n++;
    else if (k !== end) break;
  }
  return n;
}

/** Add a habit; returns it. */
export function addHabit({ name, ic = '🎯', days = ALL_DAYS, time = '', note = '' }, k = today()) {
  const h = { id: uid(), name: String(name).trim().slice(0, 50), ic, days: [...new Set(days)].sort(), time, note: String(note || '').trim().slice(0, 80), from: k };
  S.habits.push(h);
  return h;
}
export function updateHabit(id, patch) {
  const h = habit(id); if (!h) return null;
  if (patch.name != null) h.name = String(patch.name).trim().slice(0, 50) || h.name;
  if (patch.ic) h.ic = patch.ic;
  if (Array.isArray(patch.days) && patch.days.length) h.days = [...new Set(patch.days)].sort();
  if (patch.time != null) h.time = patch.time;
  if (patch.note != null) h.note = String(patch.note).trim().slice(0, 80);
  return h;
}
/** Remove a habit. Its ticks stay in the log (harmless), so an undo brings the history back. */
export function removeHabit(id) {
  const i = S.habits.findIndex((h) => h.id === id);
  return i < 0 ? null : { item: S.habits.splice(i, 1)[0], index: i };
}
/** Move a habit up (-1) or down (+1) in the list. */
export function moveHabit(id, dir) {
  const i = S.habits.findIndex((h) => h.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= S.habits.length) return false;
  [S.habits[i], S.habits[j]] = [S.habits[j], S.habits[i]];
  return true;
}

/** "Every day" / "Weekdays" / "Weekends" / "Mon, Wed, Fri". */
export function daysLabel(days, names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) {
  const d = [...new Set(days || ALL_DAYS)].sort();
  if (d.length === 7) return 'Every day';
  if (d.join() === '1,2,3,4,5') return 'Weekdays';
  if (d.join() === '0,6') return 'Weekends';
  return [...d.filter((x) => x), ...d.filter((x) => !x)].map((x) => names[x]).join(', ');
}
