// Deep work (after Cal Newport's "Deep Work"): focus blocks, a log of focused minutes,
// "embrace boredom" reps, and an end-of-day shutdown ritual.
// Pure functions of the stored state (S.days[k].deepWork, S.focusLog, S.deep, S.schedule), so they are unit-testable.
import { S } from './store.js';
import { today, addDays, parseKey, uid, minutesOf } from './util.js';
import { blocksOn, blockMins } from './time.js';

export const DEEP_GOAL = 60;          // focused minutes a day, until you change it
export const SHUTDOWN_TIME = '17:00'; // when the shutdown ritual shows up in Today's "Next up"
export const SHUTDOWN_DAYS = [1, 2, 3, 4, 5]; // workdays; other days never break the shutdown streak
export const DURATIONS = [25, 50, 90]; // deep work block lengths offered (50 is the default)
export const DEFAULT_DURATION = 50;

/** Before a block starts: get rid of what pulls you out. Ticks are optional, they never block the timer. */
export const READY_STEPS = [
  { id: 'phone', t: 'Phone in another room', s: 'Out of sight, out of reach. Every quick check leaves part of your mind behind.' },
  { id: 'notif', t: 'Notifications and chats closed', s: 'Messages can wait until the block ends.' },
  { id: 'one', t: 'One clear task', s: 'Write it above, so you know exactly what to work on.' },
];

/** The shutdown ritual: close the workday so your mind can stop working too. */
export const SHUTDOWN_STEPS = [
  { id: 'tasks', t: 'Look over today’s tasks and messages', s: 'Anything that can’t wait? Do it now or write it down.' },
  { id: 'loops', t: 'Write down every open loop', s: 'Once it’s on paper, your brain can let it go.' },
  { id: 'tomorrow', t: 'Plan tomorrow’s deep work', s: 'Pick the one hard task and block a time for it.' },
  { id: 'calendar', t: 'Check tomorrow’s calendar', s: 'No surprises in the morning.' },
];

/** The four rules of the book, one shown per day. */
export const DEEP_RULES = [
  { ic: '🎯', t: 'Work deeply', s: 'Book deep work on your calendar like a meeting with yourself, and keep the appointment.' },
  { ic: '🧘', t: 'Embrace boredom', s: 'When you wait in line, just wait. A mind that gets a phone at every pause forgets how to focus.' },
  { ic: '📵', t: 'Quit the noise', s: 'Keep only the apps that clearly help the things you care about. Drop the rest.' },
  { ic: '🧹', t: 'Drain the shallows', s: 'Batch email, chats and small admin into one or two short blocks a day.' },
  { ic: '🧠', t: 'Attention residue', s: 'Switching tasks leaves part of your attention on the old one. Finish, then switch.' },
  { ic: '🌇', t: 'Shut down on purpose', s: 'End the workday with a ritual, then truly stop. Rest makes tomorrow’s focus possible.' },
];
export const ruleOfDay = (k = today()) => DEEP_RULES[Math.floor(parseKey(k).getTime() / 864e5) % DEEP_RULES.length];

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const store = () => { if (!isObj(S.deep)) S.deep = {}; if (!isObj(S.deep.days)) S.deep.days = {}; return S.deep; };
/** The deep work record of a day: { shut: { stepId: 1 }, shutAt: ms, plan: 'text', bored: 1 }. Created on demand. */
export function deepDay(k = today()) {
  const days = store().days;
  if (!isObj(days[k])) days[k] = {};
  if (!isObj(days[k].shut)) days[k].shut = {};
  return days[k];
}
const peek = (k) => (isObj(S.deep) && isObj(S.deep.days) && isObj(S.deep.days[k]) ? S.deep.days[k] : null);

export const deepGoal = () => Math.max(5, Math.round(+S.settings?.deepGoal || DEEP_GOAL));
export const shutdownTime = () => (/^\d\d:\d\d$/.test(S.settings?.shutdownTime || '') ? S.settings.shutdownTime : SHUTDOWN_TIME);
export const isShutdownDay = (k) => SHUTDOWN_DAYS.includes(parseKey(k).getDay());

// ---------- Focused minutes and sessions ----------
export const deepMinutes = (k) => Math.max(0, +S.days?.[k]?.deepWork || 0);
export const sessionsOn = (k) => (S.focusLog || []).filter((s) => s.date === k);
/** Newest first, at most n. */
export const recentSessions = (n = 8) => (S.focusLog || []).slice(-n).reverse();

/** Days in a row that reached the daily goal (today counts once reached; an unfinished today never breaks it). */
export function goalStreak(end = today(), goal = deepGoal()) {
  let n = 0;
  for (let i = 0; i < 400; i++) {
    const k = addDays(end, -i);
    if (deepMinutes(k) >= goal) n++;
    else if (i > 0) break;
  }
  return n;
}

/** Numbers for the Focus tab. */
export function focusStats(end = today(), goal = deepGoal()) {
  const last = (n) => Array.from({ length: n }, (_, i) => addDays(end, -i));
  const w = last(7).map(deepMinutes), m = last(30).map(deepMinutes);
  const week = w.reduce((a, b) => a + b, 0);
  const log = S.focusLog || [];
  return {
    today: deepMinutes(end),
    goal,
    pct: Math.min(100, Math.round((deepMinutes(end) / goal) * 100)),
    sessionsToday: sessionsOn(end).length,
    week,
    avg7: Math.round(week / 7),
    goalDays7: w.filter((x) => x >= goal).length,
    best30: Math.max(0, ...m),
    longest: log.reduce((a, s) => Math.max(a, +s.mins || 0), 0),
    totalHours: Math.round(log.reduce((a, s) => a + (+s.mins || 0), 0) / 6) / 10,
    streak: goalStreak(end, goal),
  };
}

// ---------- Deep work blocks on the calendar (Time tab schedule, category "deep") ----------
export const deepBlocksOn = (k = today()) => blocksOn(k).filter((b) => b.cat === 'deep');
/** The block happening now, or the next one later today, or null. nowMin = minutes since midnight. */
export function nextDeepBlock(k = today(), nowMin) {
  const bs = deepBlocksOn(k);
  return bs.find((b) => { const s = minutesOf(b.start); return nowMin >= s && nowMin < s + blockMins(b); })
    || bs.find((b) => minutesOf(b.start) > nowMin) || null;
}
/** Add a one-off deep work block to the schedule, like a meeting with yourself. Returns it. */
export function planDeepBlock({ date = addDays(today(), 1), start = '08:00', mins = DEFAULT_DURATION, title = '' } = {}) {
  const s = minutesOf(start), e = (s + Math.max(5, mins)) % 1440;
  const end = `${String(Math.floor(e / 60)).padStart(2, '0')}:${String(e % 60).padStart(2, '0')}`;
  const b = { id: uid(), cat: 'deep', title: String(title || '').trim().slice(0, 60) || 'Deep work', start, end, date };
  (S.schedule ||= []).push(b);
  return b;
}

// ---------- Shutdown ritual ----------
export function toggleShutStep(id, k = today()) {
  const d = deepDay(k);
  if (d.shut[id]) delete d.shut[id]; else d.shut[id] = 1;
  return !!d.shut[id];
}
export const shutStepsDone = (k = today()) => SHUTDOWN_STEPS.filter((s) => peek(k)?.shut?.[s.id]).length;
export const shutdownDone = (k = today()) => !!peek(k)?.shutAt;
/** Say "shutdown complete". Ticks every step too, so the day reads as closed. */
export function completeShutdown(k = today(), at = Date.now()) {
  const d = deepDay(k);
  for (const s of SHUTDOWN_STEPS) d.shut[s.id] = 1;
  d.shutAt = at;
  return d;
}
export function reopenShutdown(k = today()) { const d = deepDay(k); delete d.shutAt; return d; }
export function setTomorrowPlan(text, k = today()) { deepDay(k).plan = String(text || '').trim().slice(0, 100); }
export const tomorrowPlan = (k = today()) => peek(k)?.plan || '';
/** What you planned yesterday for today ("tomorrow's deep work"), shown on the Focus tab. */
export const planForToday = (k = today()) => tomorrowPlan(addDays(k, -1));

/** Workdays in a row with "shutdown complete" (today counts once done; non-workdays are skipped). */
export function shutdownStreak(end = today()) {
  let n = 0;
  for (let i = 0; i < 400; i++) {
    const k = addDays(end, -i);
    if (!isShutdownDay(k) && !shutdownDone(k)) continue;
    if (shutdownDone(k)) n++;
    else if (i > 0) break;
  }
  return n;
}

// ---------- Embrace boredom ----------
export function toggleBored(k = today()) { const d = deepDay(k); if (d.bored) delete d.bored; else d.bored = 1; return !!d.bored; }
export const boredOn = (k = today()) => !!peek(k)?.bored;
export function boredStreak(end = today()) {
  let n = 0;
  for (let i = 0; i < 400; i++) { const k = addDays(end, -i); if (boredOn(k)) n++; else if (i > 0) break; }
  return n;
}
