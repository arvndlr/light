// Light — UI layer: rendering, navigation, modals, check-in wizards, focus timer.
// Domain logic lives in core.js; persistence in store.js.
import C from './content.js';
import { S, save, day, snapshotDaily, backupInfo, replaceState, resetState, DEFAULTS } from './store.js';
import {
  minutesOf, hhmm, $, $$, esc, pad, parseKey, addDays, today, clamp, avg, sum, uid, hour, lastN, fmtDate, round1, daily, weekStart,
} from './util.js';
import {
  DOMAINS, HABITS, CATS_OUT, CATS_IN, CATS_SAVE, BAD_CATS, catInfo, balances, loanStatus, setCashNow, moneyLeaks, MONEY_TRAPS, balanceHistory, curShort, cur, goals, sleepHours, hygRatio, txOn, spentOn,
  jokesOn, savedTotal, monthTotals, slipsOn, habitStreak, checkinStreak, scores, rangeScores, computeXP, levelOf, xpFor,
  titleOf, quests, BADGES, awardBadges, chestReady, rollChest, reviewDue, latestReview, weekSummary, recommendations,
  projection, insights, buildICS, heatmapKeys,
} from './core.js';
import { ring, lineChart, barChart, heatmap, areaChart } from './charts.js';
import { icon, ico, iconize, iconFor } from './icons.js';
import { LEVELS, GROUPS, EXERCISES, WORKOUTS, WEEK_PLAN, exercise, workout, workoutSteps, workoutMinutes, suggestWorkout, levelInfo } from './fitness.js';
import { dayPlan } from './plan.js';
import { me, VALUES, valuesCheck, STRENGTH_QS, scoreStrengths, topStrengths, strengthInfo, TRAITS as BIG5, TRAIT_QS, scoreTraits, goodDayFormula, identitySentence, ID_TEMPLATES, identityProgress } from './me.js';
import { native, isAndroidWeb, APK_URL, syncScreen, screenOn, screenAvg, appCat, nudgeReady, nudgeCfg, nudgeCandidates, nudgeWeek, pushNudge, NUDGE_LIMITS } from './screen.js';
import { TIME_CATS, KINDS, timeCat, blockMins, fmtHM, blocksOn, dayMinutes, timeSummary, timeInsights, timeFuture, starterSchedule } from './time.js';
import { DISCLAIMER, RED_FLAGS, EMERGENCY, IMMUNITY, ASTHMA_BASICS, TRIGGERS, EXERCISE_TIPS, FOODS, MYTHS, BREATHING, breathing, SYMPTOMS, asthmaControl } from './health.js';
import { figureSVG, hasFigure, poseCount, animateFigures } from './figures.js';
import { setLang, LANGS, locale, tr, getLang } from './i18n.js';
import { TABS, MORE_INFO, isMain, inMore, shownTabs, moreTabs } from './nav.js';
import { setLocale, getLocale } from './util.js';
import { parseVoice, applyVoice, voiceLogOn, micKind, listen, stopListening, isListening, onDeviceStatus, installOnDevice } from './voice.js';
import {
  habit, activeHabits, isDue, isDone, toggleHabit, currentStreak, bestStreak, missState, lastDueBefore, recentDays, completionRate,
  todayHabits, habitWeek, perfectDays, addHabit, updateHabit, removeHabit, moveHabit, daysLabel, HABIT_ICONS, ALL_DAYS, WEEKDAYS, STARTER_HABITS,
  isMini, votes, compound, FOUR_LAWS, atomicTip,
} from './habits.js';
import {
  READY_STEPS, SHUTDOWN_STEPS, DURATIONS, DEFAULT_DURATION, ruleOfDay, deepGoal, shutdownTime, isShutdownDay, focusStats, recentSessions,
  deepBlocksOn, nextDeepBlock, planDeepBlock, toggleShutStep, shutStepsDone, shutdownDone, completeShutdown, reopenShutdown, setTomorrowPlan,
  tomorrowPlan, planForToday, shutdownStreak, toggleBored, boredOn, boredStreak, deepDay,
} from './deep.js';
import {
  DAYS_AHEAD, connected, clientId, validClientId, inAndroidShell, hasToken, preload, connect, sync as gcalFetch, pushBlock, disconnect as gcalDisconnect,
  agenda, eventsOn, eventForBlock, clashes, errorText, layoutDay, freeGaps, dayItems, colorOf, DEFAULT_COLOR,
} from './gcal.js';
import { pickKind, nudge, dwellSignal, splitJoke, SIGNAL, pickIndex, pruneSeen, TOPICS, topicKinds } from './feed.js';

const APP_VERSION = '3.18.0';

// ---------- Feedback: toast, haptics, confetti, notifications ----------
// One toast at a time, at the top. Its look follows what it says: success (green), heads-up (amber),
// problem (red) or reward (accent, with the XP as a chip). Tap or swipe up to dismiss; touching it pauses the timer.
let toastT = null, toastLeft = 0, toastAt = 0;
const LEAD_EMOJI = /^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*\uFE0F?)\s*/u;
const TOAST_IC = { ok: 'checkCircle', warn: 'alert', err: 'alert', xp: 'sparkles', info: 'bell' };
function toastType(text, lead) {
  if (lead === '⚠️' || lead === '⚠' || /^(Could not|Couldn’t|Couldn't|That file is not|Something went wrong)/.test(text)) return 'err';
  if (/^(Enter |Please |Write |Pick |Set a |Type |Start and end|Nothing to|Daily challenge cap)/.test(text)) return 'warn';
  if (/\+\d+ (bonus )?XP|^🎉|^🏅/.test(text) || ['🎉', '🏅', '💪', '🏆', '🔥'].includes(lead)) return 'xp';
  return 'ok';
}
function hideToast() {
  const t = $('#toast');
  clearTimeout(toastT);
  t.classList.remove('show', 'paused');
}
function toast(msg, { undo, action, ms, type } = {}) {
  const t = $('#toast');
  const act = undo ? { label: 'Undo', fn: undo } : action;
  // Split "🎤 Joke saved · +10 XP" into an icon, the words and an XP chip (translate first, so Taglish keys still match).
  let lead = '', svg = '', text = String(msg);
  const sv = text.match(/^\s*(<svg[\s\S]*?<\/svg>)\s*/);
  if (sv) { svg = sv[1]; text = text.slice(sv[0].length); } else { const m = text.match(LEAD_EMOJI); if (m) { lead = m[1]; text = text.slice(m[0].length); } }
  const kind = type || toastType(text, lead);
  text = tr(text);
  let xp = '';
  const xm = text.match(/\s*(?:·\s*)?\+(\d+)(?: bonus)? XP$/);
  if (xm && xm.index > 0) { xp = `+${xm[1]} XP`; text = text.slice(0, xm.index).replace(/[\s·]+$/, ''); }
  const ic = svg || (lead && iconFor(lead) ? icon(iconFor(lead), 18) : lead ? `<span class="t-emo">${lead}</span>` : icon(TOAST_IC[kind], 18));
  const wasShown = t.classList.contains('show');
  t.className = `toast tt-${kind}`;
  t.setAttribute('role', kind === 'err' ? 'alert' : 'status');
  t.innerHTML = `<span class="t-ic" aria-hidden="true">${ic}</span><span class="t-msg" data-i18n-skip>${text}</span>${xp ? `<span class="t-xp">${xp}</span>` : ''}${act ? `<button class="toast-btn" type="button">${esc(tr(act.label))}</button>` : ''}<i class="t-bar" aria-hidden="true"></i>`;
  if (act) t.querySelector('.toast-btn').onclick = (e) => { e.stopPropagation(); hideToast(); act.fn(); };
  toastLeft = ms || (act ? 6000 : kind === 'err' ? 5000 : Math.min(5000, 2600 + text.length * 25));
  t.style.setProperty('--t-ms', `${toastLeft}ms`);
  void t.offsetWidth; // restart the countdown bar and the entrance
  t.classList.add('show');
  if (wasShown) t.classList.add('bump');
  if (kind === 'err' || kind === 'warn') buzz([18, 40, 18]);
  clearTimeout(toastT);
  toastAt = Date.now();
  toastT = setTimeout(hideToast, toastLeft);
}
{ // Tap to dismiss (when there's no button), swipe up to dismiss, hold to pause.
  const t = $('#toast');
  let y0 = null;
  const pause = () => { if (!t.classList.contains('show') || t.classList.contains('paused')) return; clearTimeout(toastT); toastLeft -= Date.now() - toastAt; t.classList.add('paused'); };
  const resume = () => { if (!t.classList.contains('paused')) return; t.classList.remove('paused'); toastAt = Date.now(); toastT = setTimeout(hideToast, Math.max(1200, toastLeft)); };
  t.addEventListener('pointerdown', (e) => { y0 = e.clientY; pause(); });
  t.addEventListener('pointermove', (e) => { if (y0 != null && e.clientY - y0 < 0) t.style.translate = `0 ${e.clientY - y0}px`; });
  const end = (e) => {
    const dy = y0 == null ? 0 : e.clientY - y0; y0 = null; t.style.translate = '';
    if (dy < -24 || (Math.abs(dy) < 6 && !t.querySelector('.toast-btn') && e.type === 'pointerup')) hideToast(); else resume();
  };
  t.addEventListener('pointerup', end);
  t.addEventListener('pointercancel', end);
  t.addEventListener('mouseenter', pause);
  t.addEventListener('mouseleave', resume);
  t.addEventListener('animationend', () => t.classList.remove('bump'));
}
const buzz = (p = 12) => { if (S.settings.haptics && navigator.vibrate && navigator.userActivation?.hasBeenActive !== false) try { navigator.vibrate(p); } catch { /* unsupported */ } };
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const fx = $('#fx'), ctx = fx.getContext('2d');
let parts = [], fxRunning = false;
function burst(el) {
  if (reducedMotion()) return;
  const dpr = window.devicePixelRatio || 1;
  fx.width = innerWidth * dpr; fx.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const r = el?.getBoundingClientRect ? el.getBoundingClientRect() : null;
  const ox = r ? r.left + r.width / 2 : innerWidth / 2, oy = r ? r.top + r.height / 2 : innerHeight / 3;
  const colors = ['#ffd166', '#ff9f43', '#3ddc97', '#6ea8ff', '#ff7eb6', '#b48cff'];
  for (let i = 0; i < 90; i++) {
    const a = Math.random() * Math.PI * 2, s = 3 + Math.random() * 7;
    parts.push({ x: ox, y: oy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 4, life: 60 + Math.random() * 40, c: colors[i % colors.length], sz: 3 + Math.random() * 4, rot: Math.random() * 6 });
  }
  if (!fxRunning) { fxRunning = true; requestAnimationFrame(fxLoop); }
}
function fxLoop() {
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter((p) => p.life > 0);
  for (const p of parts) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.25; p.vx *= 0.98; p.life--; p.rot += 0.2;
    ctx.save(); ctx.globalAlpha = Math.min(1, p.life / 30); ctx.fillStyle = p.c; ctx.translate(p.x, p.y); ctx.rotate(p.rot);
    ctx.fillRect(-p.sz / 2, -p.sz / 2, p.sz, p.sz * 0.6); ctx.restore();
  }
  if (parts.length) requestAnimationFrame(fxLoop); else { fxRunning = false; ctx.clearRect(0, 0, innerWidth, innerHeight); }
}
function notify(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const opts = { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png' };
  navigator.serviceWorker?.getRegistration().then((r) => (r ? r.showNotification(title, opts) : new Notification(title, opts))).catch(() => {});
}

/** Save + award badges. Every mutation goes through here. */
function persist() {
  if (!save()) toast('⚠️ Could not save — storage may be full. Export a backup in Settings.', { ms: 6000 });
  const fresh = awardBadges();
  if (fresh.length) {
    save();
    const b = fresh[fresh.length - 1];
    setTimeout(() => { toast(`🏅 Badge unlocked: ${b.ic} ${b.n} · +50 XP`); burst(); buzz([30, 40, 30]); }, 450);
  }
}

// ---------- Rendering ----------
const UI = { foReady: {}, tab: 'today', range: 30, domain: 'overall', grow: 'fitness', hyg: null, fitGroup: 'All', mType: 'out', mCat: 'food', mLoanAct: 'pay', mLoan: null, mMonth: null, mRange: 30, tDay: null, tRange: 7, tbCat: 'learn', scView: 'today', scAll: false, me: 'who', quiz: null, valSel: [] };
/** Simple mode (the default): only the everyday essentials show. Settings → "Show more features" brings the rest back. */
const simple = () => S.settings.simple !== false;
const firstName = () => (S.profile?.name || 'friend').split(' ')[0];

/**
 * Re-render the current screen. The feed is stateful (scroll position, loaded cards),
 * so a plain render() while it's mounted only refreshes the nav; pass { full: true } to rebuild it.
 */
function render({ full = false } = {}) {
  const nav = $('#nav'), view = $('#view');
  try {
    if (!S.profile) {
      nav.innerHTML = ''; nav.classList.add('hide'); $('#sos').classList.add('hide');
      document.body.classList.remove('feed-mode');
      view.innerHTML = viewOnboard();
      return;
    }
    nav.classList.remove('hide');
    // Simple mode: the floating Urge button lives in Today's quick row instead, so it never covers a card.
    $('#sos').classList.toggle('hide', simple());
    document.body.classList.toggle('simple', simple());
    // Phones: four main tabs + More. Laptops: the side rail shows every tab (the extra ones are hidden on phones by CSS).
    const moreOn = inMore(UI.tab);
    nav.innerHTML = `<img class="nav-logo" src="icons/icon.svg" alt="Light">` + shownTabs(simple()).map(([id, ic, n]) =>
      `<button class="nav-btn ${isMain(id) ? '' : 'nav-extra'} ${UI.tab === id ? 'on' : ''}" data-act="tab" data-tab="${id}" ${UI.tab === id ? 'aria-current="page"' : ''}><span class="ic">${icon(ic, 22)}</span>${n}</button>`).join('')
      + `<button class="nav-btn nav-more ${moreOn ? 'on' : ''}" data-act="more-tabs" aria-haspopup="dialog" ${moreOn ? 'aria-current="page"' : ''}><span class="ic">${icon('grid', 22)}</span><span data-i18n-skip>${moreLabel()}</span></button>`;
    document.body.classList.toggle('feed-mode', UI.tab === 'feed');
    if (UI.tab === 'feed' && !full && $('#feed-stage')) return;
    view.innerHTML = iconize(({ today: viewToday, habits: viewHabits, focus: viewFocus, money: viewMoney, time: viewTime, calendar: viewCalendar, feed: viewFeed, me: viewMe, grow: viewGrow })[UI.tab]());
    if (UI.tab === 'feed') feedInit();
    animateFigures();
    // Year calendars open on this week (today sits at the right edge), so you don't have to swipe to find it.
    for (const w of view.querySelectorAll('.heat-wrap')) w.scrollLeft = w.scrollWidth;
  } catch (err) {
    // Error boundary: never leave the user with a blank screen, and never touch their data.
    console.error(err);
    view.innerHTML = `<div class="card stack" style="margin-top:20px"><h2>😵 Something went wrong on this screen</h2>
      <p class="small muted">Your data is safe. Try another tab or reload. If it keeps happening, export a backup from Settings.</p>
      <div class="row wrap"><button class="btn primary" onclick="location.reload()">Reload</button><button class="btn" data-act="tab" data-tab="today">Go to Today</button><button class="btn" data-act="export">Export backup</button></div>
      <details class="tiny muted"><summary>Technical details</summary><pre style="white-space:pre-wrap">${esc(err && err.stack || err)}</pre></details></div>`;
  }
}
// "More" already means "Marami" (a quantity) elsewhere in Tagalog, so the nav label is set here.
const moreLabel = () => (getLang() === 'tl' ? 'Iba pa' : 'More');
/** The More sheet: the pages that aren't on the bottom bar, plus Settings. */
function openMoreTabs() {
  const tile = ([id, ic, n]) => `<button class="card more-tile ${UI.tab === id ? 'on' : ''}" data-act="tab" data-tab="${id}" ${UI.tab === id ? 'aria-current="page"' : ''}>
    <span class="mt-ic">${icon(ic, 22)}</span><strong>${n}</strong><span class="tiny muted">${MORE_INFO[id]}</span></button>`;
  openModal(`<div class="row between"><h2 data-i18n-skip>${moreLabel()}</h2><button type="button" class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <div class="more-grid">${moreTabs(simple()).map(tile).join('')}</div>
    ${simple() ? `<p class="tiny muted more-hint">Time, Feed, Me and Grow are tucked away to keep Light simple. Your data there is safe. Turn on “Show more features” in Settings to bring them back.</p>` : ''}
    <button class="btn ghost more-settings" data-act="settings">${icon('settings', 16)}Settings</button>`, { label: 'More pages' });
}

// ---------- Routing: the URL remembers where you are (refresh, back button) ----------
const GROW_TABS = ['fitness', 'health', 'comedy', 'eq', 'glow', 'freedom', 'journal', 'badges'];
function routeFromHash() {
  const [tab, sub] = location.hash.replace(/^#\/?/, '').split('/');
  const r = { tab: TABS.some((t) => t[0] === tab) ? tab : tab === 'stats' ? 'me' : 'today' };
  if (GROW_TABS.includes(sub)) r.grow = sub;
  if (tab === 'stats') r.me = 'stats';
  else if (r.tab === 'me' && ['who', 'future', 'stats'].includes(sub)) r.me = sub;
  return r;
}
const hashFor = () => `#/${UI.tab}${UI.tab === 'grow' ? '/' + UI.grow : UI.tab === 'me' ? '/' + (UI.me || 'who') : ''}`;
function syncHash(replace = false) {
  const h = hashFor();
  if (location.hash === h) return;
  history[replace ? 'replaceState' : 'pushState'](null, '', h);
}

const go = (tab, extra = {}, { push = true } = {}) => {
  if (UI.tab === 'feed' && tab !== 'feed') { const prev = feed.items[feed.active]; if (prev && prev.kind !== 'pause') nudge(S.feedPrefs, prev.kind, dwellSignal(Date.now() - feed.activeAt)); save(); }
  Object.assign(UI, extra, { tab }); if (S.profile) syncHash(!push); render({ full: true }); window.scrollTo(0, 0);
  const v = $('#view');
  v.classList.remove('view-enter'); void v.offsetWidth; v.classList.add('view-enter'); // page-enter animation on tab change only
  // Safety net: if the browser skips/pauses animations (background tab, power saver), never leave content invisible.
  clearTimeout(go.t); go.t = setTimeout(() => v.classList.remove('view-enter'), 900);
  if (tab !== 'feed') v.focus({ preventScroll: true });
};

// ---------- Theme ----------
const ACCENTS = [['sunrise', 'Sunrise'], ['ocean', 'Ocean'], ['aurora', 'Aurora'], ['forest', 'Forest']];
const prefersLight = window.matchMedia('(prefers-color-scheme: light)');
function applyTheme() {
  const t = S.settings.theme || 'dark';
  const resolved = t === 'auto' ? (prefersLight.matches ? 'light' : 'dark') : t;
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.accent = S.settings.accent || 'sunrise';
  $('meta[name="theme-color"]')?.setAttribute('content', resolved === 'light' ? '#f5f4f0' : '#080b16');
}
prefersLight.addEventListener?.('change', () => { if (S.settings.theme === 'auto') applyTheme(); });

// ----- Language -----
const langSeg = () => `<div class="seg" role="radiogroup" aria-label="Language" data-i18n-skip>${LANGS.map(([v, n]) => `<button type="button" role="radio" aria-checked="${(S.settings.lang || 'en') === v}" class="${(S.settings.lang || 'en') === v ? 'on' : ''}" data-act="set-lang" data-v="${v}">${n}</button>`).join('')}</div>`;

// ----- Onboarding -----
function viewOnboard() {
  return `<div class="onboard stack">
    <div class="ob-hero">
      <img class="ob-logo" src="icons/icon.svg" alt="" width="104" height="104">
      <h1>Welcome to Light</h1>
      <p class="ob-tag">Grow a little every day.</p>
    </div>
    <div class="ob-why">
      <div><span aria-hidden="true">🌱</span><strong>Grow</strong><span>Small daily steps for focus, health, money and character</span></div>
      <div><span aria-hidden="true">🪞</span><strong>Know yourself</strong><span>Your values, strengths and what makes a good day</span></div>
      <div><span aria-hidden="true">🌅</span><strong>Become</strong><span>See who you’re becoming from how you spend your time</span></div>
    </div>
    <p class="center muted small">10 minutes in the morning, 10 at night. Everything stays private on this device.</p>
    <div class="card"><div class="lbl" data-i18n-skip>Language · Wika</div>${langSeg()}</div>
    <form class="card stack" data-form="onboard" novalidate>
      <div><label class="lbl" for="ob-name">What should I call you?</label><input type="text" id="ob-name" placeholder="Your name" autocomplete="given-name" required></div>
      <div><label class="lbl" for="ob-g1">Your 3 biggest goals for this year</label>
        <input type="text" id="ob-g1" placeholder="e.g. Get promoted / land a better job">
        <input type="text" id="ob-g2" placeholder="e.g. Lose 8 kg and get fit" style="margin-top:8px" aria-label="Goal 2">
        <input type="text" id="ob-g3" placeholder="e.g. Save 50,000 and stop gambling" style="margin-top:8px" aria-label="Goal 3"></div>
      <div><label class="lbl" for="ob-why">Why do these goals matter to you? (you'll see this when urges hit)</label>
        <textarea id="ob-why" placeholder="e.g. I want my family to be proud. I want to feel free and confident."></textarea></div>
      <div class="grid">
        <div><label class="lbl" for="ob-cur">Currency symbol</label><input type="text" id="ob-cur" value="${esc(S.settings.currency)}" maxlength="4"></div>
        <div><label class="lbl" for="ob-budget">Monthly spending budget</label><input type="number" id="ob-budget" value="${S.settings.budget}" min="0" inputmode="decimal"></div>
        <div><label class="lbl" for="ob-bed">Usual bedtime</label><input type="time" id="ob-bed" value="${S.settings.bedTime}"></div>
        <div><label class="lbl" for="ob-wake">Usual wake time</label><input type="time" id="ob-wake" value="${S.settings.wakeTime}"></div>
      </div>
      <button class="btn primary block" type="submit">Begin my journey ✨</button>
      <button class="btn ghost block small" type="button" data-act="import">I have a backup — restore it</button>
      <input type="file" id="import-file" accept="application/json,.json" class="hide">
    </form>
  </div>`;
}

// ----- Today -----
/** The single most useful thing to do right now — one decision instead of a wall of options. */
function nextUp() {
  const k = today(), d = S.days[k] || {}, st = S.settings, h = hour();
  if (S.timer) return null;
  if (!d.morning && h < 14) return { ic: '🌅', kick: 'Next up', t: 'Morning check-in', s: '10 minutes to set up a great day', act: 'open-morning', cta: 'Start' };
  const nowMin = h * 60 + new Date().getMinutes();
  if (isShutdownDay(k) && !shutdownDone(k) && nowMin >= minutesOf(shutdownTime()) && h < 22) return { ic: '🌇', kick: 'End the workday', t: 'Shutdown ritual', s: 'Close open loops, plan tomorrow, then stop thinking about work', act: 'tab', tab: 'focus', cta: 'Open' };
  if (h >= 18 && !d.evening) return { ic: '🌙', kick: 'Next up', t: 'Evening check-in', s: 'Close the day honestly · up to 200 XP', act: 'open-evening', cta: 'Start' };
  const p = d.morning?.priorities?.find((x) => x.t?.trim() && !x.done);
  if (p && h < 20) return { ic: '🎯', kick: 'Focus on', t: p.t, s: 'Start a focus session and protect it', act: 'focus', cta: 'Focus' };
  if ((d.water || 0) < st.waterTarget) return { ic: '💧', kick: 'Quick win', t: `Drink a glass of water (${d.water || 0}/${st.waterTarget})`, s: '+5 XP · takes 30 seconds', act: 'water+', cta: '+1' };
  if (simple()) return { ic: '✨', kick: 'All caught up', t: 'You’re winning today', s: 'Nothing else needs you right now.' };
  if (h >= 20 && hygRatio(d, 'hygPM') < 1) return { ic: '🪥', kick: 'Wind down', t: 'Night routine', s: 'Look after future-you', act: 'hyg-pm', cta: 'Open' };
  if (!jokesOn(k) && !d.evening?.funny) return { ic: '😂', kick: 'Comedy rep', t: 'Write one joke today', s: daily(C.comedy).p, act: 'go-comedy', cta: 'Write' };
  return { ic: '✨', kick: 'All caught up', t: 'You’re winning today', s: 'Explore the feed or go live your life', act: 'tab', tab: 'feed', cta: 'Feed' };
}
function nextUpHTML() {
  const n = nextUp();
  if (!n) return '';
  const inner = `<span class="nu-ic" aria-hidden="true">${n.ic}</span>
    <span class="grow"><span class="nu-kick">${n.kick}</span><strong class="nu-t">${esc(n.t)}</strong><span class="nu-s">${esc(n.s)}</span></span>`;
  if (!n.act) return `<div class="card next-up calm">${inner}</div>`;
  return `<button class="card next-up" data-act="${n.act}" ${n.tab ? `data-tab="${n.tab}"` : ''}>${inner}
    <span class="nu-cta">${n.cta} ${icon('arrowRight', 15)}</span></button>`;
}
function focusCardHTML() {
  if (S.timer) {
    return `<button class="card focus-live" data-act="focus"><span class="big" aria-hidden="true">⏱️</span><span class="grow" style="text-align:left"><strong>Focusing: ${esc(S.timer.label || 'Deep work')}</strong><br><span class="small muted"><span data-timer-text>${timerLeftText()}</span> left · tap to open</span></span></button>`;
  }
  const d = S.days[today()] || {};
  return `<button class="card focus-start" data-act="focus"><span class="big" aria-hidden="true">⏱️</span><span class="grow" style="text-align:left"><strong>Start a focus session</strong><br><span class="small muted">${d.deepWork || 0} of ${deepGoal()} min focused today</span></span><span class="pill gold">Start</span></button>`;
}
/** Today's focus in one card: the running session, the next deep work block you booked, or a quick start. */
function focusNextHTML() {
  const k = today(), m = nowMins(), nb = S.timer ? null : nextDeepBlock(k, m);
  if (!nb) return focusCardHTML();
  const s = minutesOf(nb.start), live = m >= s;
  return `<button class="card focus-start" data-act="deep-block-start" data-id="${nb.id}"><span class="big" aria-hidden="true">🎯</span><span class="grow" style="text-align:left"><strong>${esc(nb.title || 'Deep work')}</strong><br><span class="small muted">${live ? 'Your focus block is on now' : `Next focus block at ${fmtClock(s)}`} · ${fmtHM(blockMins(nb))}</span></span><span class="pill gold">Start</span></button>`;
}
/** Section header: emoji token (turned into a line icon), title, optional right-side action. */
const secH = (ic, title, right = '', id = '') => `<div class="sec"${id ? ` id="${id}"` : ''}><h2>${ic} ${title}</h2>${right}</div>`;
/** Next streak milestone, for the little progress rings on streak cards. */
const MILESTONES = [3, 7, 14, 30, 60, 90, 180, 365];
const nextMilestone = (n) => MILESTONES.find((m) => m > n) || n + 100;

const fmtClock = (m) => new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString(getLocale() || [], { hour: 'numeric', minute: '2-digit' });
/** Time-of-day plan built from your wake/bed times (see plan.js). */
function planHTML() {
  const p = dayPlan();
  const cur = p.blocks[p.current];
  if (!cur) return '';
  const nxt = p.blocks[p.current + 1] || p.blocks[0];
  const item = (x) => `<button class="plan-item ${x.done ? 'done' : ''}" data-act="${x.act}" data-k="${x.id}"${x.w ? ` data-w="${x.w}"` : ''}${x.tab ? ` data-tab="${x.tab}"` : ''}>
      <span class="q-ic" aria-hidden="true">${x.done ? '✅' : x.ic}</span>
      <span class="grow"><span class="pi-t">${esc(x.t)}</span>${x.s && !x.done ? `<span class="pi-s">${esc(x.s)}</span>` : ''}</span>
      <span class="pi-go" aria-hidden="true">${x.done ? '' : icon(x.act === 'plan-tick' ? 'check' : 'arrowRight', 16)}</span></button>`;
  const pct = Math.round((cur.doneCount / cur.items.length) * 100);
  return `${secH('🧭', 'Right now', `<span class="tiny muted">${fmtClock(cur.from)} – ${fmtClock(cur.to)}</span>`)}
  <section class="card plan-card">
    <div class="plan-head"><span class="nu-ic plan-ic">${ico(cur.ic, 24)}</span><div class="grow"><strong>${cur.title}</strong><div class="tiny muted">${cur.doneCount} of ${cur.items.length} done</div></div><span class="pill gold">${pct}%</span></div>
    <div class="xpbar thin" style="margin:12px 0 8px"><i style="width:${pct}%"></i></div>
    ${cur.items.map(item).join('')}
    <details class="plan-day"><summary>${icon('calendar', 15)}<span class="pd-txt">Coming up: <strong>${nxt.title}</strong> at ${fmtClock(nxt.from)}</span><span class="pd-more">Full day</span></summary>
      <ol class="plan-tl">${p.blocks.map((b) => `<li class="${b.current ? 'now' : b.past ? 'past' : ''}"><span class="pt-time">${fmtClock(b.from)}</span><span class="grow"><strong>${b.title}</strong><span class="tiny muted"> · ${b.doneCount}/${b.items.length}</span><span class="pt-items tiny muted">${b.items.map((x) => esc(x.t)).join(' · ')}</span></span></li>`).join('')}</ol>
    </details>
  </section>`;
}
/** Simple Today: the one place for your day. Next step, voice log, habits, focus, quick logs and goals. */
function viewTodaySimple() {
  const k = today(), d = S.days[k] || {}, st = S.settings, y = addDays(k, -1), h = hour();
  const greet = h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const gs = goals(), water = d.water || 0;
  const pr = (d.morning?.priorities || []).map((p, i) => ({ ...p, i })).filter((p) => p.t?.trim());
  const missedYesterday = S.profile.created <= y && !S.days[y]?.evening && h < 15;
  const qa = (act, ic, tint, label, extra = '') => `<button class="qa" data-act="${act}" ${extra}><span class="qa-ic" style="--qa:${tint}">${icon(ic, 20)}</span>${label}</button>`;
  return `
  <header class="today-head">
    <div class="grow"><div class="muted small">${fmtDate(k, { weekday: 'long', month: 'long', day: 'numeric' })}</div><h1>${greet}, ${esc(firstName())}</h1></div>
    <button class="icon-btn" data-act="settings" aria-label="Settings">${icon('settings', 20)}</button>
  </header>

  ${nextUpHTML()}
  ${missedYesterday ? `<button class="card banner-btn" data-act="open-evening-y"><span class="ico" aria-hidden="true">🕰️</span> <span><strong>Yesterday's evening check-in is missing.</strong> <span class="small muted">Log it now so your stats stay true.</span></span></button>` : ''}
  ${reviewDue() ? `<button class="card banner-btn" data-act="open-weekly"><span class="ico" aria-hidden="true">🗓️</span> <span><strong>Your weekly review is ready.</strong> <span class="small muted">See your week and pick one thing to improve.</span></span></button>` : ''}
  ${voiceCardHTML()}

  <nav class="quick q4" aria-label="Quick log">
    ${qa('water+', 'droplet', 'var(--blue)', `Water ${water}/${st.waterTarget}`)}
    ${qa('quick-add', 'wallet', 'var(--amber)', 'Spend', 'data-v="out"')}
    ${qa('log-exercise', 'activity', 'var(--good)', 'Move')}
    ${qa('sos', 'wind', 'var(--bad)', 'Urge')}
  </nav>

  ${habitsStripHTML()}

  ${secH('⏱️', 'Focus', `<span class="tiny muted">${d.deepWork || 0} of ${deepGoal()} min</span>`)}
  ${focusNextHTML()}

  ${secH('🎯', 'Goals', '<button class="btn sm ghost" data-act="settings">Edit</button>')}
  <div class="card">
    ${d.morning?.goal ? `<div class="today-goal"><span class="tiny muted">Today’s goal</span><strong>${esc(d.morning.goal)}</strong></div>` : ''}
    ${gs.length ? `<div class="goal-list">${gs.map((g) => `<div><div class="row between small"><span>${esc(g.t)}</span><span class="muted">${g.p}%</span></div><div class="xpbar thin"><i style="width:${g.p}%"></i></div></div>`).join('')}</div>` : '<div class="small muted">Add your goals in Settings.</div>'}
    ${pr.length ? `<div class="small muted" style="margin:16px 0 8px">Top priorities</div>` + pr.map((p) =>
      `<button class="check ${p.done ? 'on' : ''}" data-act="prio" data-i="${p.i}" aria-pressed="${!!p.done}"><span class="box" aria-hidden="true">${p.done ? '✓' : ''}</span><span>${esc(p.t)}</span></button>`).join('') : ''}
  </div>

  <div class="grid checkins">
    <button class="card checkin-card ${d.morning ? 'done' : ''}" data-act="open-morning"><span class="big" aria-hidden="true">🌅</span><span><strong>Morning</strong><br><span class="small muted">${d.morning ? 'Done · tap to edit' : '10-min check-in'}</span></span></button>
    <button class="card checkin-card ${d.evening ? 'done' : ''}" data-act="open-evening"><span class="big" aria-hidden="true">🌙</span><span><strong>Evening</strong><br><span class="small muted">${d.evening ? 'Done · tap to edit' : '10-min check-in'}</span></span></button>
  </div>`;
}
function viewToday() {
  if (simple()) return viewTodaySimple();
  const k = today(), d = S.days[k] || {}, st = S.settings, y = addDays(k, -1);
  const xp = computeXP(), lvl = levelOf(xp), lo = xpFor(lvl), hi = xpFor(lvl + 1);
  const q = quests(), qd = q.filter((x) => x.done).length, pct = Math.round((qd / q.length) * 100);
  const h = hour();
  const greet = h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const w = daily(C.wisdom), lesson = daily(C.eq, 1), glow = daily(C.glow.do, 2), avoid = daily(C.glow.avoid, 5);
  const gs = goals();
  const pr = (d.morning?.priorities || []).map((p, i) => ({ ...p, i })).filter((p) => p.t?.trim());
  const hygTab = UI.hyg || (h < 15 ? 'hygAM' : 'hygPM');
  const streak = checkinStreak();
  const missedYesterday = S.profile.created <= y && !S.days[y]?.evening && h < 15;
  const lr = latestReview();
  const water = d.water || 0;
  const todo = q.filter((x) => !x.done), done = q.filter((x) => x.done);
  const questRow = (x) => {
    const tag = x.act && !x.done ? 'button' : 'div';
    return `<${tag} class="quest ${x.done ? 'done' : ''} ${tag === 'button' ? 'quest-btn' : ''}" ${tag === 'button' ? `data-act="${x.act}"` : ''}>
      <div class="q-ic" aria-hidden="true">${x.done ? '✅' : x.ic}</div><div class="grow q-t small">${x.t}${x.done ? '<span class="sr-only"> (done)</span>' : ''}</div><div class="q-xp">+${x.xp}</div></${tag}>`;
  };
  const stat = (ic, v, l) => `<div class="hstat"><span class="hstat-ic">${icon(ic, 16)}</span><strong>${v}</strong><span>${l}</span></div>`;

  return `
  <header class="today-head">
    <button class="avatar" data-act="settings" aria-label="Profile and settings">${esc((firstName()[0] || '✨').toUpperCase())}</button>
    <div class="grow"><div class="muted small">${fmtDate(k, { weekday: 'long', month: 'long', day: 'numeric' })}</div><h1>${greet}, ${esc(firstName())}</h1></div>
    <button class="icon-btn" data-act="settings" aria-label="Settings">${icon('settings', 20)}</button>
  </header>

  <section class="card hero today-hero" aria-label="Your progress today">
    <div class="hero-top">
      <div class="orb-wrap"><div class="orb" style="opacity:${0.72 + pct / 360}"></div>
        <div class="orb-ring">${ring(pct, 'var(--gold)', 112, 6, '', `${pct}% of today's quests done`)}</div><div class="orb-num" aria-hidden="true">${pct}<small>%</small></div></div>
      <div class="grow">
        <div class="tiny muted hero-kick">Level ${lvl}</div>
        <div class="hero-title">${titleOf(lvl)}</div>
        <div class="xpbar" style="margin:12px 0 8px" role="progressbar" aria-label="XP to next level" aria-valuemin="0" aria-valuemax="${hi - lo}" aria-valuenow="${xp - lo}"><i style="width:${((xp - lo) / (hi - lo)) * 100}%"></i></div>
        <div class="tiny muted">${hi - xp} XP to level ${lvl + 1}</div>
      </div>
    </div>
    <div class="hero-stats">
      ${stat('flame', streak, streak === 1 ? 'day streak' : 'day streak')}
      ${stat('checkCircle', `${qd}/${q.length}`, 'quests')}
      ${stat('droplet', `${water}/${st.waterTarget}`, 'water')}
      ${stat('timer', `${d.deepWork || 0}m`, 'focus')}
    </div>
  </section>

  ${nextUpHTML()}
  ${voiceCardHTML()}
  ${habitsStripHTML()}
  ${chestReady() ? `<button class="card chest-card" data-act="chest"><span class="chest-ic" aria-hidden="true">🎁</span><span class="grow" style="text-align:left"><strong>Daily reward unlocked!</strong><br><span class="small muted">You completed both check-ins. Open your chest.</span></span><span class="pill gold">Open</span></button>` : ''}
  ${missedYesterday ? `<button class="card banner-btn" data-act="open-evening-y"><span class="ico" aria-hidden="true">🕰️</span> <span><strong>Yesterday's evening check-in is missing.</strong> <span class="small muted">Log it now so your stats stay true.</span></span></button>` : ''}
  ${reviewDue() ? `<button class="card banner-btn" data-act="open-weekly"><span class="ico" aria-hidden="true">🗓️</span> <span><strong>Your weekly review is ready.</strong> <span class="small muted">See your week, update goals, pick one thing to improve · +100 XP</span></span></button>` : ''}

  ${planHTML()}

  <nav class="quick" aria-label="Quick actions">
    <button class="qa" data-act="water+"><span class="qa-ic" style="--qa:var(--blue)">${icon('droplet', 20)}</span>Water</button>
    <button class="qa" data-act="focus"><span class="qa-ic" style="--qa:var(--accent)">${icon('timer', 20)}</span>Focus</button>
    <button class="qa" data-act="log-exercise"><span class="qa-ic" style="--qa:var(--good)">${icon('activity', 20)}</span>Move</button>
    <button class="qa" data-act="quick-add" data-v="out"><span class="qa-ic" style="--qa:var(--amber)">${icon('wallet', 20)}</span>Spend</button>
    <button class="qa" data-act="go-comedy"><span class="qa-ic" style="--qa:var(--pink)">${icon('mic', 20)}</span>Joke</button>
    <button class="qa" data-act="sos"><span class="qa-ic" style="--qa:var(--bad)">${icon('wind', 20)}</span>Urge</button>
  </nav>

  <div class="grid checkins">
    <button class="card checkin-card ${d.morning ? 'done' : ''}" data-act="open-morning"><span class="big" aria-hidden="true">🌅</span><span><strong>Morning</strong><br><span class="small muted">${d.morning ? 'Done · tap to edit' : '10-min check-in'}</span></span></button>
    <button class="card checkin-card ${d.evening ? 'done' : ''}" data-act="open-evening"><span class="big" aria-hidden="true">🌙</span><span><strong>Evening</strong><br><span class="small muted">${d.evening ? 'Done · tap to edit' : '10-min check-in'}</span></span></button>
  </div>

  ${secH('📖', 'Today’s guide', '<span class="tiny muted swipe-hint">swipe →</span>')}
  <div class="guide" role="list">
    <article class="guide-card" role="listitem" style="--tint:var(--accent)"><div class="g-kick">${icon('sparkle', 14)} Wisdom</div><div class="quote">“${esc(w.q)}”</div><div class="quote-a">— ${esc(w.a)}</div></article>
    <article class="guide-card" role="listitem" style="--tint:var(--violet)"><div class="g-kick">${icon('heart', 14)} EQ lesson</div><h3>${esc(lesson.t)}</h3><p class="small">${esc(lesson.b)}</p></article>
    <article class="guide-card" role="listitem" style="--tint:var(--teal)"><div class="g-kick">${icon('sparkles', 14)} Glow-up</div><p class="small"><strong>Do:</strong> ${esc(glow)}</p><p class="small" style="margin-top:8px"><strong>Avoid:</strong> ${esc(avoid)}</p></article>
  </div>

  ${secH('🎯', 'Focus', '<button class="btn sm ghost" data-act="settings">Edit goals</button>')}
  <div class="card">
    ${d.morning?.goal ? `<div class="today-goal"><span class="tiny muted">Today’s goal</span><strong>${esc(d.morning.goal)}</strong>${d.morning.goalAction ? `<span class="small">${icon('arrowRight', 14)} ${esc(d.morning.goalAction)}</span>` : ''}</div>` : ''}
    ${gs.length ? `<div class="goal-list">${gs.map((g) => `<div><div class="row between small"><span>${esc(g.t)}</span><span class="muted">${g.p}%</span></div><div class="xpbar thin"><i style="width:${g.p}%"></i></div></div>`).join('')}</div>` : '<div class="small muted">Add your goals in Settings.</div>'}
    ${lr?.nextWeek && weekStart(today()) > lr.week ? `<div class="insight small" style="margin-top:12px">This week’s commitment: <strong>${esc(lr.nextWeek)}</strong></div>` : ''}
    ${pr.length ? `<div class="small muted" style="margin:16px 0 8px">Top priorities</div>` + pr.map((p) =>
      `<button class="check ${p.done ? 'on' : ''}" data-act="prio" data-i="${p.i}" aria-pressed="${!!p.done}"><span class="box" aria-hidden="true">${p.done ? '✓' : ''}</span><span>${esc(p.t)}</span></button>`).join('')
      : `<button class="btn sm" style="margin-top:16px" data-act="open-morning">Set today's top 3 priorities</button>`}
  </div>
  ${focusCardHTML()}

  ${secH('🗺️', 'Daily quests', `<span class="pill gold">${qd}/${q.length}</span>`)}
  <div class="card">
    <div class="xpbar thin" style="margin:0 0 8px" aria-hidden="true"><i style="width:${pct}%"></i></div>
    ${todo.map(questRow).join('') || '<div class="empty" style="padding:14px">Every quest done. Legendary.</div>'}
    ${done.length ? `<details class="done-list"><summary>${icon('checkCircle', 16)} Completed (${done.length})</summary>${done.map(questRow).join('')}</details>` : ''}
  </div>

  <div class="grid duo">
    <section>
      ${secH('💧', 'Water', `<span class="muted small">${(water * 0.25).toFixed(2).replace(/\.?0+$/, '')} L</span>`)}
      <div class="card water-card">
        <div class="water-num"><strong>${water}</strong><span>/ ${st.waterTarget} glasses</span></div>
        <div class="glasses" role="img" aria-label="${water} of ${st.waterTarget} glasses">${Array.from({ length: Math.max(st.waterTarget, water) }, (_, i) => `<span class="glass ${i < water ? 'full' : ''}"></span>`).join('')}</div>
        <div class="row" style="margin-top:12px"><button class="round-btn minus" data-act="water-" aria-label="Remove a glass">−</button><button class="btn primary grow" data-act="water+">${icon('plus', 18)} Add a glass</button></div>
      </div>
    </section>
    <section>
      ${secH('🪥', 'Hygiene', `<div class="seg mini" role="tablist"><button role="tab" aria-selected="${hygTab === 'hygAM'}" class="${hygTab === 'hygAM' ? 'on' : ''}" data-act="hygtab" data-v="hygAM">${icon('sun', 14)}AM</button><button role="tab" aria-selected="${hygTab === 'hygPM'}" class="${hygTab === 'hygPM' ? 'on' : ''}" data-act="hygtab" data-v="hygPM">${icon('moon', 14)}PM</button></div>`, 'hyg-sec')}
      <div class="card"><div class="hyg-grid">${st[hygTab].map((it) => { const on = d[hygTab]?.[it]; return `<button class="hchip ${on ? 'on' : ''}" data-act="hyg" data-l="${hygTab}" data-item="${esc(it)}" aria-pressed="${!!on}"><span class="hbox" aria-hidden="true">${on ? icon('check', 14) : ''}</span><span>${esc(it)}</span></button>`; }).join('')}</div>
        <div class="tiny muted" style="margin-top:12px">${Math.round(hygRatio(d, hygTab) * 100)}% done</div></div>
    </section>
  </div>

  ${secH('🛡️', 'Freedom streaks', '<button class="btn sm ghost" data-act="go-freedom">Details</button>')}
  <div class="grid g4 streaks">${HABITS.map((hb) => {
    const s = habitStreak(hb.id), m = nextMilestone(s.current);
    return `<div class="card streak"><div class="streak-ring">${ring((s.current / m) * 100, 'var(--accent)', 58, 5)}<span class="ic" aria-hidden="true">${hb.ic}</span></div><div class="n">${s.current}</div><div class="tiny muted">days · ${hb.name.toLowerCase()}</div><div class="tiny streak-next">next: ${m}</div></div>`;
  }).join('')}</div>

  ${secH('💡', 'Recommended for you')}
  <div class="card tips">${recommendations().map(([ic, t]) => `<div class="quest"><div class="q-ic" aria-hidden="true">${ic}</div><div class="grow small">${t}</div></div>`).join('')}</div>

  <div class="card joke-card">
    <div class="g-kick" style="--tint:var(--pink)">${icon('smile', 14)} Joke of the day</div>
    <p>${esc(daily(C.jokes))}</p>
    <button class="btn sm" data-act="go-comedy">${icon('pen', 15)} Write your own · +10 XP</button>
  </div>`;
}

// ----- Money -----
const TX_TYPES = [['out', 'Spent'], ['in', 'Received'], ['save', 'Savings'], ['loan', 'Loans']];
const LOAN_ACTS = [['pay', 'Pay a loan'], ['borrow', 'I borrowed'], ['lend', 'I lent'], ['collect', 'Got paid back']];
const TX_STYLE = { out: ['−', 'amt-out'], pay: ['−', 'amt-out'], lend: ['−', 'amt-out'], in: ['+', 'amt-in'], collect: ['+', 'amt-in'], borrow: ['+', 'amt-in'], save: ['→', 'amt-save'] };
const loanById = (id) => S.loans.find((l) => l.id === id);
const monthLabel = (mk) => new Date(+mk.slice(0, 4), +mk.slice(5, 7) - 1, 1).toLocaleDateString(getLocale(), { month: 'long', year: 'numeric' });
const shiftMonth = (mk, n) => { const d = new Date(+mk.slice(0, 4), +mk.slice(5, 7) - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };

function txRow(t) {
  const ci = catInfo(t.cat), [sg, cls] = TX_STYLE[t.type] || ['', ''];
  const loan = t.loanId ? loanById(t.loanId) : null;
  const title = t.note || (loan ? `${ci[2]} · ${loan.who}` : ci[2]);
  return `<button class="tx tx-btn" data-act="edit-tx" data-id="${t.id}" aria-label="Edit ${esc(title)}"><div class="cat" aria-hidden="true">${ico(ci[1], 20)}</div>
    <div class="grow"><div>${esc(title)}</div><div class="tiny muted">${fmtDate(t.date)} · ${ci[2]}${loan && t.note ? ` · ${esc(loan.who)}` : ''}</div></div>
    <div class="${cls}">${sg}${cur(t.amount)}</div><span class="tx-edit" aria-hidden="true">${icon('pen', 14)}</span></button>`;
}
function loanCard(l) {
  const pct = l.total ? Math.min(100, (l.paid / l.total) * 100) : 0;
  const owe = l.dir === 'owe';
  return `<div class="loan ${l.done ? 'done' : ''} ${l.overdue ? 'overdue' : ''}">
    <div class="row between"><div class="grow"><div class="loan-who"><span>${owe ? 'You owe' : 'Owes you'}</span> · <strong>${esc(l.who)}</strong></div>
      <div class="tiny muted">${l.done ? '✓ Paid off' : `${cur(l.left)} left of ${cur(l.total)}`}${l.due && !l.done ? ` · ${l.overdue ? '⚠ overdue since' : 'due'} ${fmtDate(l.due)}` : ''}</div></div>
      <button class="icon-btn xs" data-act="edit-loan" data-id="${l.id}" aria-label="Edit loan ${esc(l.who)}">${icon('pen', 14)}</button></div>
    <div class="xpbar loan-bar" style="margin-top:12px"><i style="width:${pct}%"></i></div>
    ${l.done ? '' : `<button class="btn sm" style="margin-top:12px" data-act="loan-pay" data-id="${l.id}">${owe ? 'Record a payment' : 'They paid me'}</button>`}
  </div>`;
}

const BAL_RANGES = [[30, '30 days', 1], [90, '3 months', 3], [365, '1 year', 7]];
function balanceCard(k) {
  const [days, , step] = BAL_RANGES.find((r) => r[0] === UI.mRange) || BAL_RANGES[0];
  const hist = balanceHistory(days, step, k);
  const first = hist[0].v, now = hist[hist.length - 1].v, diff = Math.round((now - first) * 100) / 100;
  const lo = hist.reduce((m, p) => (p.v < m.v ? p : m)), hi = hist.reduce((m, p) => (p.v > m.v ? p : m));
  const opt = days > 90 ? { month: 'short' } : { month: 'short', day: 'numeric' };
  const pts = hist.map((p) => ({ v: p.v, label: fmtDate(p.k, opt), tip: `${fmtDate(p.k)}: ${cur(p.v)}` }));
  const color = now < 0 ? 'var(--bad)' : 'var(--teal)';
  const none = !S.tx.length && !b0();
  return `<div class="card bal-card">
    <div class="row between"><div class="small muted">${icon('trending', 15)} Balance over time</div>
      <span class="small bal-diff ${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}">${diff > 0 ? '▲ +' : diff < 0 ? '▼ ' : ''}${diff ? cur(diff) : 'No change'}</span></div>
    <div class="seg mini bal-seg" role="tablist" aria-label="Chart range">${BAL_RANGES.map(([v, n]) => `<button type="button" role="tab" aria-selected="${days === v}" class="${days === v ? 'on' : ''}" data-act="m-range" data-v="${v}">${n}</button>`).join('')}</div>
    ${none ? '<div class="empty">Add records or set your balance to see how your money moves over time.</div>'
      : areaChart(pts, { color, fmt: curShort, id: 'bal', label: `Balance over the last ${days} days` })}
    ${none ? '' : `<div class="grid g3 money-3 bal-stats">
      <div><div class="tiny muted">Lowest</div><strong class="small">${cur(lo.v)}</strong><div class="tiny muted">${fmtDate(lo.k, { month: 'short', day: 'numeric' })}</div></div>
      <div><div class="tiny muted">Highest</div><strong class="small">${cur(hi.v)}</strong><div class="tiny muted">${fmtDate(hi.k, { month: 'short', day: 'numeric' })}</div></div>
      <div><div class="tiny muted">Now</div><strong class="small">${cur(now)}</strong><div class="tiny muted">today</div></div></div>`}
  </div>`;
}
const b0 = () => S.settings.moneyStart != null;
function viewMoney() {
  const k = today(), st = S.settings;
  const { month, out, inc, saved } = monthTotals(k);
  const dt = parseKey(k), dim = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate(), dleft = dim - dt.getDate() + 1;
  const left = st.budget - out, perDay = Math.max(0, left / dleft);
  const byCat = {};
  for (const t of month.filter((t) => t.type === 'out')) byCat[t.cat] = (byCat[t.cat] || 0) + +t.amount;
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const maxCat = cats[0]?.[1] || 1;
  const days14 = lastN(14).map((x) => ({ label: fmtDate(x, { day: 'numeric' }), v: spentOn(x) }));
  const b = balances(), leaks = moneyLeaks(k);
  const sv = b.savings, sg = st.savingsGoal;
  const mk = UI.mMonth || k.slice(0, 7);
  const list = S.tx.filter((t) => t.date.startsWith(mk)).sort((a, b2) => (b2.date + b2.id).localeCompare(a.date + a.id));
  const active = b.loans.filter((l) => !l.done), paidOff = b.loans.filter((l) => l.done);
  const sm = simple(), addSec = `<div class="sec" id="money-add"><h2>➕ Add</h2></div>
  ${addTxForm(k)}`;

  return `
  ${sm ? '<div class="page-head"><h1>Money</h1></div>' : `<div class="row between page-head"><h1>Money</h1><button class="btn sm primary" data-act="quick-add" data-v="out">${icon('plus', 15)} Add record</button></div>
  <div class="quick-add-row" role="group" aria-label="Add a record">
    <button class="chip sm" data-act="quick-add" data-v="out">${icon('minus', 14)}Spent</button>
    <button class="chip sm" data-act="quick-add" data-v="in">${icon('plus', 14)}Received</button>
    <button class="chip sm" data-act="quick-add" data-v="save">${icon('bank', 14)}Saved</button>
    <button class="chip sm" data-act="quick-add" data-v="loan">${icon('card', 14)}Loan payment</button>
  </div>`}
  <div class="card money-hero">
    <div class="row between"><div class="small muted">${icon('wallet', 15)} Money you have</div>
      <button class="btn sm ghost" data-act="set-balance">${icon('pen', 14)} ${b.set ? 'Update' : 'Set balance'}</button></div>
    <div class="big-num money-cash ${b.cash < 0 ? 'neg' : ''}">${cur(b.cash)}</div>
    <div class="tiny muted">Cash, bank & e-wallets${b.set ? '' : ' · set your balance to make this exact'}</div>
    <div class="grid g3 money-3 money-split">
      <div><div class="tiny muted">Savings</div><strong class="amt-save">${cur(b.savings)}</strong></div>
      <div><div class="tiny muted">You owe</div><strong style="color:${b.owe > 0 ? 'var(--bad)' : 'inherit'}">${cur(b.owe)}</strong></div>
      <div><div class="tiny muted">Owed to you</div><strong class="amt-in">${cur(b.owed)}</strong></div>
    </div>
    <div class="money-net"><span class="small muted">Net worth</span><strong>${cur(b.net)}</strong></div>
  </div>

  ${sm ? addSec : balanceCard(k)}

  <div class="card">
    <div class="row between"><div><div class="small muted">Spent in ${dt.toLocaleDateString(getLocale(), { month: 'long' })}</div><div class="big-num">${cur(out)}</div></div>
      ${ring(st.budget ? (out / st.budget) * 100 : 0, out > st.budget ? 'var(--bad)' : 'var(--amber)', 72, 8, st.budget ? Math.round((out / st.budget) * 100) + '%' : '–', 'Share of monthly budget used')}</div>
    <div class="grid g3 money-3" style="margin-top:12px">
      <div><div class="tiny muted">Budget left</div><strong style="color:${left < 0 ? 'var(--bad)' : 'var(--good)'}">${cur(left)}</strong></div>
      <div><div class="tiny muted">Safe per day</div><strong>${cur(Math.round(perDay))}</strong></div>
      <div><div class="tiny muted">Income</div><strong class="amt-in">${cur(inc)}</strong></div>
    </div>
  </div>

  ${sm && !leaks.length ? '' : `<div class="sec"><h2>⚠️ Avoid</h2><span class="muted small">${leaks.length ? `${leaks.length} from your records` : 'looking good'}</span></div>
  <div class="card avoid-card">
    ${leaks.length ? leaks.map((x) => `<div class="leak sev-${x.sev}"><span class="leak-ic" aria-hidden="true">${ico(x.ic, 18)}</span><span class="small">${x.t}</span></div>`).join('')
      : `<div class="small muted">No money leaks found in your records this month. Keep logging — Light will warn you when something starts draining your money.</div>`}
    <details class="traps"><summary class="small"><strong>Common money traps</strong></summary>
      ${MONEY_TRAPS.map(([ic, t]) => `<div class="leak"><span class="leak-ic" aria-hidden="true">${ico(ic, 18)}</span><span class="small">${t}</span></div>`).join('')}</details>
  </div>`}

  <div class="card">
    <div class="row between"><div><div class="small muted">🏦 ${esc(st.savingsName || 'Savings')}</div><div class="big-num" style="font-size:1.4rem">${cur(sv)}${sg ? ` <span class="small muted">of ${cur(sg)}</span>` : ''}</div></div>
      ${sg ? ring((sv / sg) * 100, 'var(--teal)', 60, 7, Math.min(100, Math.round((sv / sg) * 100)) + '%', 'Savings goal progress') : `<button class="btn sm" data-act="settings">Set a goal</button>`}</div>
    ${saved ? `<div class="tiny muted" style="margin-top:8px">${cur(saved)} saved this month</div>` : ''}
  </div>

  ${sm ? '' : addSec}

  <div class="sec"><h2>🤝 Loans</h2><span class="muted small">${active.length ? `${active.length} active` : ''}</span></div>
  <div class="card">${active.length ? active.map(loanCard).join('') : '<div class="small muted">No active loans. Record money you borrowed or lent under Add → Loans, and track every payment until it’s paid off.</div>'}
    ${paidOff.length ? `<details class="traps"><summary class="small"><strong>Paid off (${paidOff.length})</strong></summary>${paidOff.map(loanCard).join('')}</details>` : ''}</div>

  <div class="sec"><h2>📊 Where it goes</h2></div>
  <div class="card">${cats.length ? cats.map(([c, v]) => { const ci = catInfo(c); return `<div class="bar-row"><span class="small bar-lbl">${ico(ci[1], 16)} ${ci[2]}</span><span class="bar"><i style="width:${(v / maxCat) * 100}%;background:${BAD_CATS.includes(c) ? 'var(--bad)' : 'var(--amber)'}"></i></span><span class="small bar-val">${cur(v)}</span></div>`; }).join('') : '<div class="empty">No spending logged this month yet.</div>'}</div>

  ${sm ? '' : `<div class="card"><div class="small muted" style="margin-bottom:8px">Daily spending — last 14 days (line = daily budget)</div>${barChart(days14, { color: 'var(--amber)', target: st.budget / 30, fmt: (v) => cur(Math.round(v)), label: 'Daily spending, last 14 days' })}</div>`}

  <div class="sec"><h2>🧾 Records</h2><span class="muted small">tap one to edit</span></div>
  <div class="card">
    <div class="row between month-nav"><button class="icon-btn xs" data-act="m-month" data-v="-1" aria-label="Previous month">${icon('chevronUp', 16, 'rot-l')}</button>
      <strong class="small">${monthLabel(mk)} · ${list.length} entries</strong>
      <button class="icon-btn xs" data-act="m-month" data-v="1" aria-label="Next month" ${mk >= k.slice(0, 7) ? 'disabled' : ''}>${icon('chevronUp', 16, 'rot-r')}</button></div>
    ${list.length ? list.map(txRow).join('') : '<div class="empty">Nothing yet. Every entry makes you more aware.</div>'}</div>

  ${sm ? '' : `<div class="sec"><h2>💡 Money wisdom</h2></div>
  <div class="card">${esc(daily(C.money))}</div>`}`;
}

function addTxForm(k) {
  const st = S.settings, t = UI.mType;
  const seg = `<div class="seg seg4" role="tablist">${TX_TYPES.map(([v, n]) => `<button type="button" role="tab" aria-selected="${t === v}" class="${t === v ? 'on' : ''}" data-act="mtype" data-v="${v}">${n}</button>`).join('')}</div>`;
  const amount = (ph) => `<div class="row" style="margin-top:12px"><input type="number" id="m-amt" aria-label="Amount" placeholder="${ph}" inputmode="decimal" min="0" step="any" class="grow" required><input type="date" id="m-date" aria-label="Date" value="${k}" max="${k}" style="width:auto"></div>`;
  const note = `<input type="text" id="m-note" aria-label="Note" placeholder="Note (optional)" style="margin-top:12px" maxlength="120">`;
  const submit = (label) => `<button class="btn primary block" style="margin-top:12px" type="submit">${label}</button>`;
  if (t !== 'loan') {
    const catList = { out: CATS_OUT, in: CATS_IN, save: CATS_SAVE }[t];
    if (!catList.find((c) => c[0] === UI.mCat)) UI.mCat = catList[0][0];
    return `<form class="card" data-form="addtx" novalidate>${seg}${amount(`Amount (${esc(st.currency)})`)}
      <div class="chips" style="margin-top:12px" role="radiogroup" aria-label="Category">${catList.map(([id, ic, n]) => `<button type="button" role="radio" aria-checked="${UI.mCat === id}" class="chip ${UI.mCat === id ? 'on' : ''}" data-act="mcat" data-v="${id}">${ico(ic, 16)}${n}</button>`).join('')}</div>
      ${note}${submit('Add')}</form>`;
  }
  const act = UI.mLoanAct;
  const acts = `<div class="chips" style="margin-top:12px" role="radiogroup" aria-label="Loan action">${LOAN_ACTS.map(([v, n]) => `<button type="button" role="radio" aria-checked="${act === v}" class="chip ${act === v ? 'on' : ''}" data-act="mloan-act" data-v="${v}">${ico(catInfo(v)[1], 16)}${n}</button>`).join('')}</div>`;
  if (act === 'borrow' || act === 'lend') {
    return `<form class="card" data-form="addtx" novalidate>${seg}${acts}${amount(act === 'borrow' ? 'Amount borrowed' : 'Amount lent')}
      <input type="text" id="m-who" aria-label="${act === 'borrow' ? 'Borrowed from' : 'Lent to'}" placeholder="${act === 'borrow' ? 'Borrowed from (person, bank, app)' : 'Lent to (name)'}" style="margin-top:12px" maxlength="60" required>
      <div class="grid" style="margin-top:12px">
        <div><label class="lbl" for="m-total">Total to repay (optional)</label><input type="number" id="m-total" placeholder="with interest" inputmode="decimal" min="0" step="any"></div>
        <div><label class="lbl" for="m-due">Due date (optional)</label><input type="date" id="m-due"></div>
      </div>${note}${submit(act === 'borrow' ? 'Add loan' : 'Add money lent')}</form>`;
  }
  const dir = act === 'pay' ? 'owe' : 'owed';
  const open = balances().loans.filter((l) => l.dir === dir && !l.done);
  if (!open.find((l) => l.id === UI.mLoan)) UI.mLoan = open[0]?.id || null;
  const sel = open.find((l) => l.id === UI.mLoan);
  return `<form class="card" data-form="addtx" novalidate>${seg}${acts}
    ${open.length ? `<div class="chips" style="margin-top:12px" role="radiogroup" aria-label="Which loan">${open.map((l) => `<button type="button" role="radio" aria-checked="${UI.mLoan === l.id}" class="chip ${UI.mLoan === l.id ? 'on' : ''}" data-act="mloan" data-v="${l.id}" data-left="${l.left}">${esc(l.who)} · ${cur(l.left)}</button>`).join('')}</div>
      ${amount(sel ? `Amount (${cur(sel.left)} left)` : 'Amount')}${note}${submit(act === 'pay' ? 'Record payment' : 'Record money received')}`
    : `<div class="small muted" style="margin-top:12px">${act === 'pay' ? 'No loans to pay. Add one with “I borrowed”.' : 'Nobody owes you right now. Add one with “I lent”.'}</div>`}</form>`;
}

function openBalance() {
  const b = balances();
  openModal(`<form data-form="balance" novalidate><div class="row between"><h2>💰 Money you have</h2><button type="button" class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <p class="small muted">How much money do you have right now? Add up your wallet, bank accounts and e-wallets (GCash, Maya…). Don’t include savings you track separately.</p>
    <label class="lbl" for="bal-v">Cash on hand now (${esc(S.settings.currency)})</label>
    <input type="number" id="bal-v" inputmode="decimal" step="any" value="${b.set ? b.cash : ''}" placeholder="e.g. 12500" required>
    <p class="tiny muted" style="margin-top:8px">Your records stay the same — Light adjusts your starting balance so the total matches.</p>
    <button class="btn primary block" style="margin-top:12px" type="submit">Save balance</button></form>`, { label: 'Money you have' });
  setTimeout(() => $('#bal-v')?.focus(), 50);
}

function openTxEdit(id) {
  const t = S.tx.find((x) => x.id === id); if (!t) return;
  const loan = t.loanId ? loanById(t.loanId) : null;
  const catList = { out: CATS_OUT, in: CATS_IN, save: CATS_SAVE }[t.type];
  openModal(`<form data-form="edit-tx" data-id="${t.id}" novalidate><div class="row between"><h2>✏️ Edit record</h2><button type="button" class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    ${catList ? `<div class="seg" role="radiogroup" aria-label="Type">${TX_TYPES.filter(([v]) => v !== 'loan').map(([v, n]) => `<button type="button" role="radio" aria-checked="${t.type === v}" class="${t.type === v ? 'on' : ''}" data-act="etx-type" data-v="${v}">${n}</button>`).join('')}</div>`
      : `<div class="pill">${ico(catInfo(t.type)[1], 14)} ${catInfo(t.type)[2]}${loan ? ` · ${esc(loan.who)}` : ''}</div>`}
    <div class="row" style="margin-top:12px"><input type="number" id="e-amt" aria-label="Amount" value="${t.amount}" inputmode="decimal" min="0" step="any" class="grow" required><input type="date" id="e-date" aria-label="Date" value="${t.date}" max="${today()}" style="width:auto"></div>
    <div id="e-cats">${catList ? editCats(t.type, t.cat) : ''}</div>
    <input type="text" id="e-note" aria-label="Note" placeholder="Note (optional)" value="${esc(t.note || '')}" style="margin-top:12px" maxlength="120">
    <div class="row" style="margin-top:16px;gap:10px"><button type="button" class="btn ghost" data-act="del-tx" data-id="${t.id}">${icon('x', 15)} Delete</button><button class="btn primary grow" type="submit">Save changes</button></div></form>`, { label: 'Edit record', onClose: render });
}
const editCats = (type, cat) => {
  const list = { out: CATS_OUT, in: CATS_IN, save: CATS_SAVE }[type];
  const sel = list.find((c) => c[0] === cat) ? cat : list[0][0];
  return `<div class="chips" style="margin-top:12px" role="radiogroup" aria-label="Category">${list.map(([id, ic, n]) => `<button type="button" role="radio" aria-checked="${sel === id}" class="chip ${sel === id ? 'on' : ''}" data-act="etx-cat" data-v="${id}">${ico(ic, 16)}${n}</button>`).join('')}</div>`;
};

function openLoanEdit(id) {
  const l = loanById(id); if (!l) return;
  const s = loanStatus(l);
  openModal(`<form data-form="edit-loan" data-id="${l.id}" novalidate><div class="row between"><h2>🤝 ${l.dir === 'owe' ? 'Loan you owe' : 'Money owed to you'}</h2><button type="button" class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <div class="grid g3" style="margin-bottom:12px"><div><div class="tiny muted">${l.dir === 'owe' ? 'Borrowed' : 'Lent'}</div><strong>${cur(s.principal)}</strong></div><div><div class="tiny muted">Paid</div><strong class="amt-in">${cur(s.paid)}</strong></div><div><div class="tiny muted">Left</div><strong>${cur(s.left)}</strong></div></div>
    <label class="lbl" for="l-who">${l.dir === 'owe' ? 'Borrowed from' : 'Lent to'}</label><input type="text" id="l-who" value="${esc(l.who)}" maxlength="60" required>
    <div class="grid"><div><label class="lbl" for="l-total">Total to repay</label><input type="number" id="l-total" value="${+l.total || ''}" placeholder="${s.principal}" inputmode="decimal" min="0" step="any"></div>
      <div><label class="lbl" for="l-due">Due date</label><input type="date" id="l-due" value="${l.due || ''}"></div></div>
    <label class="lbl" for="l-note">Note</label><input type="text" id="l-note" value="${esc(l.note || '')}" maxlength="120">
    <p class="tiny muted" style="margin-top:8px">To change an amount, edit its record in Records below.</p>
    <div class="row" style="margin-top:16px;gap:10px"><button type="button" class="btn ghost" data-act="del-loan" data-id="${l.id}">${icon('x', 15)} Delete loan</button><button class="btn primary grow" type="submit">Save</button></div></form>`, { label: 'Edit loan' });
}

// ----- Time: your schedule, where your hours go, insights, who you're becoming (logic in time.js) -----
const WD = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const dayName = (dk, k) => (dk === k ? 'Today' : dk === addDays(k, -1) ? 'Yesterday' : dk === addDays(k, 1) ? 'Tomorrow' : fmtDate(dk));
const nowMins = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const inBlock = (b, m) => { const s = minutesOf(b.start), e = s + blockMins(b); return (m >= s && m < e) || (m + 1440 >= s && m + 1440 < e); };
const repLabel = (b) => !b.rep?.length ? '' : b.rep.length === 7 ? 'Every day' : b.rep.join() === '1,2,3,4,5' ? 'Weekdays' : b.rep.join() === '0,6' ? 'Weekends' : b.rep.map((d) => fmtDate(addDays('2023-01-01', d), { weekday: 'short' })).join(' ');

function timeBar(mins, total = 1440) {
  const parts = ['invest', 'need', 'drain'].map((kd) => [kd, mins[kd] || 0]);
  const free = Math.max(0, total - sum(parts.map((p) => p[1])));
  return `<div class="tbar" role="img" aria-label="How the day is split">${parts.map(([kd, v]) => v ? `<i style="width:${(v / total) * 100}%;background:${KINDS[kd][1]}" title="${KINDS[kd][0]}: ${fmtHM(v)}"></i>` : '').join('')}${free ? `<i class="free" style="width:${(free / total) * 100}%"></i>` : ''}</div>
  <div class="tlegend">${parts.map(([kd, v]) => `<span><b style="background:${KINDS[kd][1]}"></b>${KINDS[kd][0]} <strong>${fmtHM(v)}</strong></span>`).join('')}<span><b class="free"></b>Unplanned <strong>${fmtHM(free)}</strong></span></div>`;
}


// Screen time card (Android app only; the browser shows how to get it on Android phones).
function refreshScreen(force = false) {
  if (!native() || (!force && Date.now() - (S.screenAt || 0) < 120000)) return;
  if (syncScreen() === 'ok') save();
}
function screenCard(k) {
  const n = native();
  if (!n) return isAndroidWeb() ? `<div class="card sc-get"><div class="row" style="gap:12px;align-items:flex-start"><span class="leak-ic" aria-hidden="true">${ico('📱', 18)}</span>
      <div><strong class="small">Track screen time automatically</strong><p class="tiny muted" style="margin-top:4px">Install the Light Android app and see exactly how many minutes go to TikTok, Facebook, YouTube, games and every other app — counted in your Time page and insights.</p>
      <div class="row wrap" style="gap:8px;margin-top:12px"><a class="btn sm primary" href="${APK_URL}">${icon('download', 14)} Get the Android app</a><button class="btn sm ghost" data-act="sc-how">How it works</button></div></div></div></div>` : '';
  if (!n.hasUsageAccess()) return `<div class="card sc-get"><div class="row" style="gap:12px;align-items:flex-start"><span class="leak-ic" aria-hidden="true">${ico('📱', 18)}</span>
      <div><strong class="small">See your screen time per app</strong><p class="tiny muted" style="margin-top:4px">Allow Light in <strong>Usage access</strong>, then come back. Light only reads how long each app was open — never what you do in it — and it stays on this phone.</p>
      <button class="btn sm primary" style="margin-top:12px" data-act="sc-allow">${icon('lock', 14)} Allow usage access</button></div></div></div>`;
  const week = UI.scView === 'week', sa = screenAvg(7, k);
  const list = week ? sa.apps : screenOn(k), total = sum(list.map((a) => a.m));
  const leaks = sum(list.filter((a) => timeCat(a.cat)[3] === 'drain').map((a) => a.m));
  const shown = UI.scAll ? list : list.slice(0, 8), max = list[0]?.m || 1;
  const ago = S.screenAt ? Math.round((Date.now() - S.screenAt) / 60000) : null;
  return `<div class="sec"><h2>📱 Screen time</h2><button class="icon-btn xs" data-act="sc-refresh" aria-label="Refresh screen time">${icon('refresh', 15)}</button></div>
  <div class="card">
    <div class="seg mini bal-seg" role="tablist" aria-label="Screen time range">${[['today', 'Today'], ['week', '7-day average']].map(([v, n2]) => `<button type="button" role="tab" aria-selected="${(UI.scView || 'today') === v}" class="${(UI.scView || 'today') === v ? 'on' : ''}" data-act="sc-view" data-v="${v}">${n2}</button>`).join('')}</div>
    ${list.length ? `<div class="row between" style="align-items:baseline"><div class="big-num" style="font-size:1.6rem">${fmtHM(total)}</div><span class="small" style="color:${leaks ? 'var(--bad)' : 'var(--muted)'}">${fmtHM(leaks)} on time leaks</span></div>
      <div class="tiny muted" style="margin:2px 0 12px">${week ? `per day · ${sa.days} ${sa.days === 1 ? 'day' : 'days'}` : 'on your phone today'}</div>
      ${shown.map((a) => { const ci = timeCat(a.cat); return `<div class="sc-row"><button class="sc-app" data-act="app-cat" data-p="${esc(a.p)}" data-n="${esc(a.n)}" aria-label="Change category for ${esc(a.n)}">
        <span class="small sc-name" data-i18n-skip>${esc(a.n)}</span><span class="sc-cat k-${ci[3]}">${ico(ci[1], 12)} ${ci[2]}</span></button>
        <span class="bar"><i style="width:${(a.m / max) * 100}%;background:${KINDS[ci[3]][1]}"></i></span><span class="small bar-val">${fmtHM(a.m)}</span></div>`; }).join('')}
      ${list.length > 8 ? `<button class="btn sm ghost block" style="margin-top:8px" data-act="sc-all">${UI.scAll ? 'Show less' : `Show all ${list.length} apps`}</button>` : ''}
      <div class="tiny muted" style="margin-top:8px">Tap an app to change its category${ago != null ? ` · updated ${ago < 1 ? 'just now' : ago + ' min ago'}` : ''}</div>`
      : '<div class="empty">No app use recorded yet today.</div>'}
  </div>
  ${nudgeCard(k)}`;
}

// "Open Light instead?" — the phone shows a card over the apps you choose.
const limitLabel = (m) => m ? `${fmtHM(m)} a day` : 'No limit';
function nudgeWords() {
  const w = { title: 'Open Light instead?', opening: 'You’re opening {app}.', used: 'You’ve used {app} for {used} today.', over: 'You’re past your {limit} {app} limit — {used} today.',
    light: 'Open Light · 60 seconds', cont: 'Continue to {app} · {min} min', contOver: 'Continue · {min} min', chose: 'This week you chose Light {n} times. Make it one more.' };
  for (const k2 of Object.keys(w)) w[k2] = tr(w[k2]);
  return w;
}
function syncNudge() {
  if (!nudgeReady()) return;
  const idn = me().ids[0];
  const line = idn ? `You’re becoming: ${idn.t}` : S.profile?.why ? `Remember why: ${S.profile.why}` : '';
  pushNudge(nudgeWords(), line ? tr(line) : '');
}
function nudgeCard(k) {
  const c = nudgeCfg(), apps = Object.values(c.apps);
  const head = '<div class="sec"><h2>🛡️ Open Light instead?</h2></div>';
  if (!nudgeReady()) return `${head}<div class="card sc-get"><p class="small">When you open TikTok, Facebook or YouTube, Light can show a gentle card: “You’ve used TikTok for 1h 20m today. 60 seconds of Light instead?”</p>
    <p class="tiny muted" style="margin-top:8px">Install the latest Light app to turn this on. Your data stays — just install it over the old one.</p>
    <a class="btn sm primary" style="margin-top:12px" href="${APK_URL}">${icon('download', 14)} Update the Light app</a></div>`;
  if (!c.on || !apps.length) return `${head}<div class="card"><p class="small">Choose the apps that steal your time. When you open one, Light shows a card over it: take 60 seconds of Light, or continue for a while. Set a daily limit and it comes back when you reach it.</p>
    <button class="btn sm primary" style="margin-top:12px" data-act="ng-setup">${ico('🛡️', 14)} Choose apps</button></div>`;
  const wk = nudgeWeek(7, k), n = native();
  const warn = !n.canOverlay() ? `<div class="ng-warn small"><span>Light can’t show its card over other apps yet, so it sends a notification instead.</span> <button class="btn sm" data-act="ng-overlay">Allow</button></div>` : '';
  return `${head}<div class="card">
    ${warn}
    <div class="chips ng-apps">${apps.map((a) => `<span class="chip sm on"><span data-i18n-skip>${esc(a.n)}</span>${a.limit ? ` · ${fmtHM(a.limit)}` : ''}</span>`).join('')}</div>
    ${wk.shown ? `<div class="ng-stat"><div class="big-num" style="font-size:1.6rem">${wk.light}<span class="small muted"> / ${wk.shown}</span></div><div class="small">times you chose Light this week</div></div>`
      : '<p class="tiny muted" style="margin-top:8px">On. Open one of these apps and Light will be there.</p>'}
    <div class="row wrap" style="gap:8px;margin-top:12px"><button class="btn sm" data-act="ng-setup">${icon('pen', 14)} Change apps and limits</button><button class="btn sm ghost" data-act="ng-off">Turn off</button></div>
  </div>`;
}
function openNudgeSetup() {
  const c = nudgeCfg(), list = nudgeCandidates();
  openModal(`<div class="row between"><h2>🛡️ Open Light instead?</h2><button type="button" class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <p class="small muted" style="margin:8px 0 12px">Pick the apps that waste your time. A limit brings the card back when you reach it.</p>
    ${list.length ? `<div class="ng-list">${list.map((a) => { const on = !!c.apps[a.p], lim = c.apps[a.p]?.limit || 0;
      return `<div class="ng-row" data-p="${esc(a.p)}" data-n="${esc(a.n)}"><label class="ng-pick"><input type="checkbox" ${on ? 'checked' : ''}><span class="small" data-i18n-skip>${esc(a.n)}</span>${a.m >= 1 ? `<span class="tiny muted">${fmtHM(Math.round(a.m))}/day</span>` : ''}</label>
        <select class="ng-lim" aria-label="Daily limit for ${esc(a.n)}">${NUDGE_LIMITS.map((m) => `<option value="${m}" ${m === lim ? 'selected' : ''}>${limitLabel(m)}</option>`).join('')}</select></div>`; }).join('')}</div>`
      : '<div class="empty">No social, video or game apps in your screen time yet. Use your phone for a day, then come back.</div>'}
    ${!native().canOverlay() ? '<div class="ng-warn small" style="margin-top:12px">After you save, allow Display over other apps for Light, so the card can appear over TikTok and the others.</div>' : ''}
    <button class="btn primary block" style="margin-top:16px" data-act="ng-save">${icon('check', 16)} Save</button>`, { label: 'Open Light instead' });
}
function openNudgeLanding(raw) {
  const [, name = 'that app', used = '0'] = raw.split('|');
  const idn = me().ids[0], b = BREATHING[0];
  buzz([20, 30, 20]);
  openModal(`<div class="row between"><h2>🌱 You chose Light</h2><button type="button" class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <p class="small" style="margin:8px 0 4px" data-i18n-skip>${esc(tr(`You chose Light over ${name}${+used >= 1 ? ` (${fmtHM(+used)} today)` : ''}. That’s a vote for the person you’re becoming.`))}</p>
    <p class="tiny muted" style="margin-bottom:12px">Spend the next 60 seconds on something that gives back:</p>
    <div class="ng-opts">
      <button class="card routine" data-act="ng-breathe"><span class="r-emoji" aria-hidden="true">🫧</span><strong>Breathe</strong><span class="tiny muted">${esc(b.n)} · ${b.mins} min</span></button>
      <button class="card routine" data-act="ng-feed"><span class="r-emoji" aria-hidden="true">✨</span><strong>Scroll something good</strong><span class="tiny muted">Your Light feed</span></button>
      ${idn ? `<button class="card routine" data-act="ng-vote" data-id="${idn.id}"><span class="r-emoji" aria-hidden="true">🗳️</span><strong>Cast a vote</strong><span class="tiny muted" data-i18n-skip>${esc(idn.t)}</span></button>`
        : '<button class="card routine" data-act="ng-future"><span class="r-emoji" aria-hidden="true">🗳️</span><strong>Future me</strong><span class="tiny muted">Choose who you’re becoming</span></button>'}
    </div>`, { label: 'You chose Light' });
}
function checkNudgeLanding() {
  let raw = '';
  try { raw = native()?.takeNudge?.() || ''; } catch { raw = ''; }
  if (raw && S.profile) openNudgeLanding(raw);
}
function openAppCat(p, name) {
  const cur0 = S.settings.appCats?.[p] || appCat({ p, c: '' });
  openModal(`<div class="row between"><h2>📱 <span data-i18n-skip>${esc(name)}</span></h2><button type="button" class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <p class="small muted" style="margin:8px 0 12px">What is this app time for you? Time leaks count against you; learning and work count as invested or essential.</p>
    <div class="chips">${TIME_CATS.map(([id, ic, n2, kd]) => `<button type="button" class="chip sm k-${kd} ${cur0 === id ? 'on' : ''}" data-act="set-app-cat" data-p="${esc(p)}" data-v="${id}">${ico(ic, 14)}${n2}</button>`).join('')}</div>`, { label: 'App category' });
}
function viewTime() {
  const k = today(), dk = UI.tDay || k;
  refreshScreen();
  const blocks = blocksOn(dk), dm = dayMinutes(dk);
  const kindsDay = { invest: 0, need: 0, drain: 0 };
  for (const [c, v] of Object.entries(dm)) kindsDay[timeCat(c)[3]] += v;
  const sm = timeSummary(UI.tRange, k), ins = timeInsights(k), fut = timeFuture(k);
  const cats = Object.entries(sm.avg).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]);
  const maxC = cats[0]?.[1] || 1, now = nowMins();
  const blockIds = new Set(blocks.map((b) => b.cat));
  const d = S.days[dk] || {};
  const tracked = [
    ['deep', '⏱️', 'Focus sessions', d.deepWork], ['exercise', '🏃', 'Exercise', d.exercise], ['social', '📱', 'Social media', d.evening?.socialMin],
    ['sleep', '😴', 'Sleep (from check-in)', dm.sleep && !blockIds.has('sleep') ? dm.sleep : 0],
  ].filter(([c, , , v]) => v > 0 && (c === 'sleep' || !blockIds.has(c) || v > sum(blocks.filter((b) => b.cat === c).map(blockMins))));

  const row = (b) => { const ci = timeCat(b.cat), live = dk === k && inBlock(b, now);
    return `<button class="tblock ${live ? 'live' : ''} k-${ci[3]}" style="--c:${ci[4]}" data-act="edit-block" data-id="${b.id}">
      <span class="tb-time"><strong>${esc(b.start)}</strong><span>${esc(b.end)}</span></span>
      <span class="tb-main"><span class="tb-title">${ico(ci[1], 16)} ${esc(b.title || ci[2])}</span><span class="tiny muted">${fmtHM(blockMins(b))}${b.rep?.length ? ` · ${repLabel(b)}` : ''}${live ? ' · <strong class="tb-now">now</strong>' : ''}</span></span>
      <span class="tx-edit" aria-hidden="true">${icon('pen', 14)}</span></button>`; };

  return `
  <h1>Time</h1>
  <p class="muted small">Everyone gets 24 hours. Spend them like money — invest them.</p>
  <div class="card time-hero" style="margin-top:16px">
    <div class="row between"><div class="small muted">${icon('clock', 15)} ${dayName(dk, k)} · your 24 hours</div></div>
    <div class="big-num money-cash">${fmtHM(kindsDay.invest)} <span class="small muted">invested</span></div>
    ${timeBar(kindsDay)}
  </div>
  ${screenCard(k)}

  <div class="sec"><h2>🗓️ Schedule</h2><button class="btn sm primary" data-act="add-block">${icon('plus', 14)} Add</button></div>
  <div class="card">
    <div class="row between month-nav"><button class="icon-btn xs" data-act="t-day" data-v="-1" aria-label="Previous day">${icon('chevronUp', 16, 'rot-l')}</button>
      <strong class="small">${dayName(dk, k)}${dk !== k ? ` · ${fmtDate(dk, { weekday: 'short' })}` : ''}</strong>
      <button class="icon-btn xs" data-act="t-day" data-v="1" aria-label="Next day">${icon('chevronUp', 16, 'rot-r')}</button></div>
    ${blocks.length ? blocks.map(row).join('') : `<div class="empty">${S.schedule.length ? 'Nothing scheduled this day.' : 'Plan your day in blocks — work, learning, family, rest. Light shows where your hours really go.'}</div>
      <div class="row wrap" style="justify-content:center;gap:8px">${S.schedule.length ? `<button class="btn sm" data-act="copy-yday">${icon('copy', 14)} Copy the day before</button>` : `<button class="btn sm primary" data-act="starter-sched">${icon('sparkles', 14)} Start with a typical day</button>`}</div>`}
    ${tracked.length ? `<div class="t-tracked"><div class="tiny muted">Tracked by Light</div>${tracked.map(([, ic, n, v]) => `<span class="chip sm">${ico(ic, 14)}${n} · ${fmtHM(v)}</span>`).join('')}</div>` : ''}
  </div>

  <div class="sec"><h2>📊 Where your time goes</h2></div>
  <div class="card">
    <div class="seg mini bal-seg" role="tablist" aria-label="Range">${[[7, '7 days'], [30, '30 days']].map(([v, n]) => `<button type="button" role="tab" aria-selected="${UI.tRange === v}" class="${UI.tRange === v ? 'on' : ''}" data-act="t-range" data-v="${v}">${n}</button>`).join('')}</div>
    ${sm.days ? `<div class="tiny muted" style="margin-bottom:8px">Average per day · ${sm.days} ${sm.days === 1 ? 'day' : 'days'} with records</div>
      ${timeBar(sm.kinds)}
      <div style="margin-top:12px">${cats.map(([c, v]) => { const ci = timeCat(c); return `<div class="bar-row"><span class="small bar-lbl">${ico(ci[1], 16)} ${ci[2]}</span><span class="bar"><i style="width:${(v / maxC) * 100}%;background:${KINDS[ci[3]][1]}"></i></span><span class="small bar-val">${fmtHM(v)}</span></div>`; }).join('')}</div>`
      : '<div class="empty">Add your schedule and in a day or two you’ll see where your hours go.</div>'}
  </div>

  <div class="sec"><h2>💡 Insights</h2><span class="muted small">${ins.length ? 'from your last 7 days' : ''}</span></div>
  <div class="card">${ins.length ? ins.map((x) => `<div class="leak sev-${x.sev === 1 ? 'ok' : x.sev}"><span class="leak-ic" aria-hidden="true">${ico(x.ic, 18)}</span><span class="small">${x.t}</span></div>`).join('')
    : '<div class="small muted">Log at least 2 days and Light will tell you how you use your day — your time leaks, your best hours and how you compare to last week.</div>'}</div>

  <div class="sec"><h2>🔮 What you could become</h2></div>
  ${fut.need ? `<div class="card empty">Track your time for ${fut.need} days and Light will show who your hours are turning you into. (${fut.have}/${fut.need} days)</div>` : `
  <div class="card become">
    <div class="row"><div style="font-size:2.4rem" aria-hidden="true">${fut.persona[0]}</div><div><div class="tiny muted">At this pace you're</div><h2>${esc(fut.persona[1])}</h2></div></div>
    <p class="small" style="margin-top:8px">${esc(fut.persona[2])}</p>
    ${fut.paths.map((p) => { const ci = timeCat(p.c); return `<div class="path">
      <div class="row between"><strong class="small">${ico(ci[1], 16)} ${ci[2]}</strong><span class="tiny muted">${fmtHM(p.perDay)}/day</span></div>
      <div class="path-grid"><div><div class="tiny muted">1 year</div><strong>${p.yr} h</strong><div class="tiny">${p.lvl1 ? esc(p.lvl1[1]) : 'Getting started'}</div></div>
        <div><div class="tiny muted">5 years</div><strong>${p.five} h</strong><div class="tiny">${p.lvl5 ? esc(p.lvl5[1]) : 'Getting started'}</div></div></div>
      <div class="tiny muted">You become ${esc(p.ident)}${p.mastery && p.mastery <= 40 ? ` · mastery (10,000 h) in about ${p.mastery} years` : ''}.</div></div>`; }).join('')}
    ${fut.drainMin >= 15 ? `<div class="path drain"><strong class="small">${ico('⚠️', 16)} Time leaks cost you ${fut.drainDays} full days a year</strong>
      ${fut.swap ? `<div class="tiny muted" style="margin-top:4px">Swap half of it for learning and you gain ${fut.swap} hours of growth a year.</div>` : ''}</div>` : ''}
  </div>`}`;
}

function blockForm(b, dk) {
  const cat = b?.cat || UI.tbCat || 'learn', rep = b?.rep || [];
  return `<form data-form="block" data-id="${b?.id || ''}" data-day="${dk}" novalidate><div class="row between"><h2>${b ? '✏️ Edit block' : '➕ Add to your schedule'}</h2><button type="button" class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <div class="chips tb-cats" role="radiogroup" aria-label="Category">${TIME_CATS.map(([id, ic, n, kd]) => `<button type="button" role="radio" aria-checked="${cat === id}" class="chip sm k-${kd} ${cat === id ? 'on' : ''}" data-act="tb-cat" data-v="${id}">${ico(ic, 14)}${n}</button>`).join('')}</div>
    <label class="lbl" for="b-title">What</label><input type="text" id="b-title" value="${esc(b?.title || '')}" placeholder="e.g. Python course, gym, family dinner" maxlength="60">
    <div class="grid"><div><label class="lbl" for="b-start">Start time</label><input type="time" id="b-start" value="${b?.start || ''}" required></div>
      <div><label class="lbl" for="b-end">End time</label><input type="time" id="b-end" value="${b?.end || ''}" required></div></div>
    <div class="lbl">Repeat</div>
    <div class="row between wd-row" role="group" aria-label="Repeat on">${WD.map((w, i) => `<button type="button" class="wd ${rep.includes(i) ? 'on' : ''}" data-act="tb-day" data-v="${i}" aria-pressed="${rep.includes(i)}" aria-label="${fmtDate(addDays('2023-01-01', i), { weekday: 'long' })}">${w}</button>`).join('')}</div>
    <div class="row wrap" style="gap:6px;margin-top:8px">${[['once', 'Just this day'], ['all', 'Every day'], ['wk', 'Weekdays'], ['we', 'Weekends']].map(([v, n]) => `<button type="button" class="chip sm" data-act="tb-quick" data-v="${v}">${n}</button>`).join('')}</div>
    <div class="row" style="margin-top:16px;gap:10px">${b ? `${b.rep?.length ? `<button type="button" class="btn ghost" data-act="skip-block" data-id="${b.id}" data-day="${dk}">Skip ${dayName(dk, today()).toLowerCase()}</button>` : ''}<button type="button" class="btn ghost" data-act="del-block" data-id="${b.id}">${icon('x', 15)} Delete</button>` : ''}<button class="btn primary grow" type="submit">Save</button></div></form>`;
}
const openBlock = (id) => { const b = id ? S.schedule.find((x) => x.id === id) : null; if (id && !b) return; openModal(blockForm(b, UI.tDay || today()), { label: b ? 'Edit block' : 'Add block' }); };

// ----- Habits: tick each day, keep streaks, never miss twice (logic in habits.js) -----
const hbTime = (t) => (t ? fmtClock(minutesOf(t)) : '');
const hbWhen = (h) => [hbTime(h.time), h.days?.length === 7 ? '' : daysLabel(h.days)].filter(Boolean).join(' · ');
const streakWord = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
/** Day dots for the last 7 days: tap one to fix a day you forgot to tick. */
function hbWeekRow(h) {
  return `<div class="hb-week" role="group" aria-label="Last 7 days for ${esc(h.name)}">${recentDays(h, 7).map((d) => {
    const st = d.done ? 'done' : !d.due ? 'off' : d.today ? 'now' : 'miss';
    const lbl = `${fmtDate(d.k, { weekday: 'long', month: 'short', day: 'numeric' })}: ${d.done ? 'done' : !d.due ? 'rest day' : d.today ? 'not yet' : 'missed'}`;
    return `<button class="hb-day ${st}" data-act="habit-tick" data-id="${h.id}" data-k="${d.k}" aria-pressed="${d.done}" aria-label="${esc(lbl)}"><span class="hb-dl">${fmtDate(d.k, { weekday: 'narrow' })}</span><span class="hb-dot" aria-hidden="true">${d.done ? icon('check', 12) : ''}</span></button>`;
  }).join('')}</div>`;
}
function hbCard(h, k) {
  const due = isDue(h, k), done = isDone(h, k), cs = currentStreak(h), best = bestStreak(h), rate = completionRate(h, 30), miss = missState(h);
  const when = hbWhen(h), mini = done && isMini(h, k), v30 = votes(h, 30), x = compound(h);
  return `<article class="card hb-card ${done ? 'done' : ''} ${!due ? 'rest' : ''} ${miss ? 'miss-' + miss : ''}">
    <div class="hb-top">
      <button class="hb-main" data-act="habit-tick" data-id="${h.id}" aria-pressed="${done}" aria-label="${esc(h.name)}: ${done ? 'done today, tap to undo' : due ? 'tap when done' : 'rest day, tap to log anyway'}">
        <span class="hb-ic" aria-hidden="true">${ico(h.ic, 22)}</span>
        <span class="grow hb-txt"><strong>${esc(h.name)}</strong><span class="tiny muted">${esc(when || (due ? 'Today' : 'Rest day'))}${!due ? ' · rest day today' : ''}${mini ? ' · two-minute version' : ''}</span>${h.cue ? `<span class="tiny hb-cue">${icon('refresh', 12)} ${esc(h.cue)}</span>` : ''}</span>
        <span class="hb-check" aria-hidden="true">${done ? icon('check', 22) : ''}</span>
      </button>
      <button class="icon-btn xs hb-edit" data-act="habit-edit" data-id="${h.id}" aria-label="Edit ${esc(h.name)}">${icon('pen', 15)}</button>
    </div>
    ${miss ? `<div class="hb-warn small">${icon('alert', 15)} <span class="grow">${miss === 'twice' ? 'Missed twice in a row. Start again today, even a small version counts.' : `Missed ${lastDueBefore(h) === addDays(k, -1) ? 'yesterday' : fmtDate(lastDueBefore(h), { weekday: 'long' })}. Do it today so you never miss two in a row.`}${h.mini && due ? `<button class="btn sm hb-mini-btn" data-act="habit-mini" data-id="${h.id}">${icon('timer', 14)} Two-minute version: ${esc(h.mini)}</button>` : ''}</span></div>` : ''}
    ${!miss && !done && due && h.mini ? `<button class="hb-mini small" data-act="habit-mini" data-id="${h.id}">${icon('timer', 14)} <span class="grow">Short on time? Do the two-minute version: <strong>${esc(h.mini)}</strong></span></button>` : ''}
    <div class="hb-meta"><span class="hb-streak ${cs ? 'on' : ''}">${icon('flame', 14)} ${streakWord(cs)}</span><span class="tiny muted">Best ${best}${rate != null ? ` · ${rate}% in 30 days` : ''}</span>${x > 1 && !simple() ? `<span class="tiny muted" title="1% better each time you did it this year">${icon('trending', 12)} ${x}× better</span>` : ''}</div>
    ${h.identity ? `<div class="tiny hb-id">${icon('user', 12)} <span><strong>${esc(h.identity)}</strong> · ${v30} ${v30 === 1 ? 'vote' : 'votes'} in 30 days</span></div>` : ''}
    ${hbWeekRow(h)}
  </article>`;
}
function viewHabits() {
  const k = today();
  const t = todayHabits(k), list = activeHabits();
  const n = t.due.length, dn = t.done.length, pct = n ? Math.round((dn / n) * 100) : 0;
  const perfect = perfectDays(k);
  const order = [...t.due.filter((h) => !isDone(h, k)), ...t.due.filter((h) => isDone(h, k))];
  const misses = list.filter((h) => missState(h)).length;
  const head = !list.length ? 'Add your first habit'
    : !n ? 'Rest day: nothing planned today'
    : dn === n ? 'All done today. Well played.'
    : `${n - dn} to go today`;
  return `
  <div class="row between page-head"><h1>Habits</h1><button class="btn sm primary" data-act="habit-new">${icon('plus', 15)} Add habit</button></div>
  <p class="small muted page-sub">${simple() ? 'Tick each one when it’s done. Missing once is normal; just never miss twice.' : 'Tick each one when it\'s done. Every tick is a vote for who you\'re becoming. Missing once is normal; just never miss twice.'}</p>

  ${list.length ? `<section class="card hb-hero" aria-label="Today's habits">
    ${ring(pct, dn === n && n ? 'var(--good)' : 'var(--accent)', 84, 8, n ? `${dn}/${n}` : '–', `${dn} of ${n} habits done today`)}
    <div class="grow"><div class="hero-title" style="font-size:1.15rem">${head}</div>
      <div class="hb-hero-stats">
        <span>${icon('flame', 15)} <strong>${perfect}</strong> ${perfect === 1 ? 'perfect day' : 'perfect days'} in a row</span>
        ${misses ? `<span class="hb-hero-warn">${icon('alert', 15)} <strong>${misses}</strong> to get back on track</span>` : ''}
      </div></div>
  </section>` : ''}

  ${order.length ? secH('✅', 'Today', `<span class="tiny muted">${fmtDate(k, { weekday: 'long' })}</span>`) + order.map((h) => hbCard(h, k)).join('') : ''}
  ${t.rest.length ? secH('😴', 'Rest day today', '<span class="tiny muted">streaks are safe</span>') + t.rest.map((h) => hbCard(h, k)).join('') : ''}
  ${!list.length ? `<div class="card empty-state stack center"><div style="font-size:2.4rem" aria-hidden="true">🌱</div><strong>No habits yet</strong><p class="small muted">Start with one small thing you want to do every day.</p>
    <div class="row wrap" style="justify-content:center"><button class="btn primary" data-act="habit-new">Add a habit</button><button class="btn" data-act="habit-starters">Use my 2027 routine</button></div></div>` : ''}

  ${list.length && !simple() ? `${secH('🎯', 'Atomic Habits')}
  <div class="card stack hb-atomic"><div class="quote small">${esc(atomicTip(k))}</div>
    <div class="hb-laws">${FOUR_LAWS.map((l, i) => `<div class="hb-law"><span class="hb-law-n" aria-hidden="true">${i + 1}</span><span><strong class="small">${l.t}</strong><span class="tiny muted">${l.s}</span></span></div>`).join('')}</div>
    <div class="tiny muted">Edit a habit to give it an identity, a cue (“After I…”) and a two-minute version.</div></div>
  <div class="card small muted hb-tip">${icon('bulb', 16)} <span>Tap a day in the row to fix one you forgot to tick. Your Sunday weekly review shows how each habit went.</span></div>` : ''}`;
}

const HB_QUICK = [['all', 'Every day', ALL_DAYS], ['wk', 'Weekdays', WEEKDAYS], ['we', 'Weekends', [0, 6]]];
function habitForm(h) {
  const days = h?.days || ALL_DAYS, ic = h?.ic || '🎯';
  const i = h ? S.habits.findIndex((x) => x.id === h.id) : -1;
  return `<form data-form="habit" data-id="${h?.id || ''}" novalidate><div class="row between"><h2>${h ? '✏️ Edit habit' : '➕ New habit'}</h2><button type="button" class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <label class="lbl" for="hb-name">Habit</label><input type="text" id="hb-name" value="${esc(h?.name || '')}" placeholder="e.g. Morning walk, 20 push-ups, read 10 pages" maxlength="50" required>
    <div class="lbl">Icon</div>
    <div class="chips hb-icons" role="radiogroup" aria-label="Icon">${HABIT_ICONS.map((e) => `<button type="button" role="radio" aria-checked="${e === ic}" class="chip sm ${e === ic ? 'on' : ''}" data-act="hb-ic" data-v="${e}" aria-label="${e}">${ico(e, 18)}</button>`).join('')}</div>
    <div class="lbl">Days</div>
    <div class="row between wd-row" role="group" aria-label="Repeat on">${WD.map((w, d) => `<button type="button" class="wd hb-wd ${days.includes(d) ? 'on' : ''}" data-act="hb-day" data-v="${d}" aria-pressed="${days.includes(d)}" aria-label="${fmtDate(addDays('2023-01-01', d), { weekday: 'long' })}">${w}</button>`).join('')}</div>
    <div class="row wrap" style="gap:6px;margin-top:8px">${HB_QUICK.map(([v, n]) => `<button type="button" class="chip sm" data-act="hb-quick" data-v="${v}">${n}</button>`).join('')}</div>
    <div class="grid" style="margin-top:4px"><div><label class="lbl" for="hb-time">Time (optional)</label><input type="time" id="hb-time" value="${esc(h?.time || '')}"></div>
      <div><label class="lbl" for="hb-note">Note (optional)</label><input type="text" id="hb-note" value="${esc(h?.note || '')}" maxlength="80" placeholder="e.g. 20 minutes"></div></div>
    <details class="hb-make" ${h?.identity || h?.cue || h?.mini || !h ? 'open' : ''}><summary class="lbl">Make it stick (Atomic Habits)</summary>
      <label class="lbl" for="hb-identity">Who does this make you?</label><input type="text" id="hb-identity" value="${esc(h?.identity || '')}" maxlength="60" placeholder="e.g. I am a reader">
      <div class="tiny muted">Make it attractive: each tick is a vote for this person.</div>
      <label class="lbl" for="hb-cue">After I… (habit stacking)</label><input type="text" id="hb-cue" value="${esc(h?.cue || '')}" maxlength="60" placeholder="e.g. After I pour my morning coffee">
      <div class="tiny muted">Make it obvious: tie it to something you already do every day.</div>
      <label class="lbl" for="hb-mini">Two-minute version</label><input type="text" id="hb-mini" value="${esc(h?.mini || '')}" maxlength="60" placeholder="e.g. Read one page">
      <div class="tiny muted">Make it easy: on hard days, do just this. It still counts and keeps the streak.</div>
    </details>
    ${h ? `<div class="row wrap" style="gap:6px;margin-top:14px"><button type="button" class="btn sm ghost" data-act="hb-move" data-id="${h.id}" data-v="-1" ${i <= 0 ? 'disabled' : ''}>${icon('chevronUp', 14)} Move up</button><button type="button" class="btn sm ghost" data-act="hb-move" data-id="${h.id}" data-v="1" ${i >= S.habits.length - 1 ? 'disabled' : ''}>${icon('chevronUp', 14, 'rot-d')} Move down</button></div>` : ''}
    <div class="row" style="margin-top:16px;gap:10px">${h ? `<button type="button" class="btn ghost danger" data-act="habit-del" data-id="${h.id}">${icon('x', 15)} Remove</button>` : ''}<button class="btn primary grow" type="submit">${h ? 'Save' : 'Add habit'}</button></div></form>`;
}
const openHabit = (id) => { const h = id ? habit(id) : null; if (id && !h) return; openModal(habitForm(h), { label: h ? 'Edit habit' : 'New habit' }); };
/** Compact strip on Today: tick today's habits without leaving the screen. */
// ----- Voice log: say what you did, Light files it (rules in voice.js, all on the phone) -----
function voiceCardHTML() {
  const n = voiceLogOn().length;
  return `<button class="card voice-card" data-act="voice-open">
    <span class="voice-mic-ic" aria-hidden="true">${icon('mic', 24)}</span>
    <span class="grow"><strong>Tell Light what you did</strong><br><span class="small muted">${n ? `${n} ${n === 1 ? 'entry' : 'entries'} today · tap to add more` : 'Say it or type it. Light files it under the right tab.'}</span></span>
  </button>`;
}
const VOICE_MONEY = { out: ['Spent', 'Money'], in: ['Received', 'Money'], save: ['Saved', 'Money · savings'], pay: ['Paid', 'Money · loans'], collect: ['Got back', 'Money · loans'] };
function voiceCatSelect(it, i) {
  const list = it.type === 'out' ? CATS_OUT : it.type === 'in' ? CATS_IN : it.type === 'save' ? CATS_SAVE : null;
  if (!list) return '';
  return `<select class="v-cat" data-vc="${i}" aria-label="Category">${list.map(([id, ic, n]) => `<option value="${id}" ${id === it.cat ? 'selected' : ''}>${ic} ${n}</option>`).join('')}</select>`;
}
function voiceItemHTML(it, i) {
  const k = today(), when = it.dk && it.dk !== k ? `<span class="pill">Yesterday</span> ` : '';
  const qty = (unit, step = 1) => `<input type="number" class="v-qty" data-vq="${i}" value="${it.qty}" min="0" step="${step}" inputmode="decimal" aria-label="${unit}">`;
  let main = '', sub = '', edit = '';
  if (it.kind === 'money') {
    const [verb, where] = VOICE_MONEY[it.type] || ['Money', 'Money'];
    main = `<span>${verb}</span> ${it.who ? `<span data-i18n-skip>${esc(it.who)}</span>` : ''}`;
    const sg = S.settings.savingsGoal;
    sub = `<span>${where}</span>${it.type === 'out' ? ' · <span>counts toward this month’s budget</span>' : it.type === 'save' && sg ? ` · <span>counts toward</span> <span data-i18n-skip>${esc(S.settings.savingsName || 'savings goal')}</span>` : ''}`;
    edit = `<label class="v-amt"><span aria-hidden="true">${esc(S.settings.currency)}</span>${qty('Amount', 'any')}</label>${voiceCatSelect(it, i)}`;
  } else if (it.kind === 'water') { main = '<span>Glasses of water</span>'; sub = '<span>Today · Water</span>'; edit = qty('Glasses'); }
  else if (it.kind === 'exercise') { main = '<span>Minutes of exercise</span>'; sub = '<span>Today · Move</span>'; edit = qty('Minutes', 5); }
  else if (it.kind === 'focus') { main = `<span>Minutes of focused work</span>${it.label ? ` · <span data-i18n-skip>${esc(it.label)}</span>` : ''}`; sub = '<span>Focus · deep work</span>'; edit = qty('Minutes', 5); }
  else if (it.kind === 'habit') { main = `<span>Tick habit</span> <span data-i18n-skip>“${esc(it.name)}”</span>`; sub = '<span>Habits</span>'; }
  else if (it.kind === 'prio') { main = `<span>Mark priority done</span> <span data-i18n-skip>“${esc(it.name)}”</span>`; sub = '<span>Today’s top priorities</span>'; }
  else if (it.kind === 'hyg') { main = `<span>Tick</span> <span data-i18n-skip>“${esc(it.name)}”</span>`; sub = `<span>${it.list === 'hygAM' ? 'Morning hygiene' : 'Night hygiene'}</span>`; }
  else if (it.kind === 'goal') { main = `<span>Goal progress</span> <span data-i18n-skip>“${esc(it.name)}”</span>`; sub = `<span>Goals</span> · ${it.from}% → ${clamp(it.from + (+it.qty || 0))}%`; edit = `${qty('Percent', 5)}<span class="tiny muted">%</span>`; }
  return `<div class="v-item ${it.on ? 'on' : ''}">
    <button class="v-tick" data-act="voice-item" data-i="${i}" aria-pressed="${!!it.on}" aria-label="File this"><span class="hbox" aria-hidden="true">${it.on ? icon('check', 14) : ''}</span></button>
    <span class="v-ic" aria-hidden="true">${it.ic}</span>
    <div class="grow"><div class="v-main">${when}${main}</div><div class="tiny muted">${sub}</div>${edit ? `<div class="v-edit">${edit}</div>` : ''}</div>
  </div>`;
}
function renderVoiceItems() {
  const box = $('#v-items'), v = UI.voice; if (!box || !v) return;
  const its = v.items;
  box.innerHTML = !v.text.trim() ? ''
    : `<div class="small muted v-head">${its.length ? 'Light will file these. Untick or change anything first.' : 'Nothing to file yet. It will still be saved in your log.'}</div>`
      + its.map(voiceItemHTML).join('')
      + (v.unmatched.length && its.length ? `<div class="tiny muted v-rest"><span>Kept in your log only:</span> <span data-i18n-skip>${esc(v.unmatched.join(' · '))}</span></div>` : '');
  const btn = $('#v-save'); if (btn) btn.textContent = its.filter((x) => x.on).length ? `Save and file ${its.filter((x) => x.on).length}` : 'Save to my log';
}
function voiceReparse() {
  const v = UI.voice; if (!v) return;
  const old = Object.fromEntries(v.items.map((it) => [it.key, it]));
  const r = parseVoice(v.text);
  // Keep your edits (unticked items, changed amounts) for suggestions that are still there.
  v.items = r.items.map((it) => (old[it.key] && old[it.key].src === `${it.qty}|${it.cat || ''}` ? { ...it, on: old[it.key].on, qty: old[it.key].qty, cat: old[it.key].cat, src: old[it.key].src } : { ...it, src: `${it.qty}|${it.cat || ''}` }));
  v.unmatched = r.unmatched;
  renderVoiceItems();
}
let voiceT = null;
const voiceHint = () => {
  const m = micKind();
  return m === 'native' ? 'Tap the mic and talk. Your phone turns it into text, offline if its offline speech pack is on.'
    : m === 'browser' ? 'Tap the mic and talk. In Chrome this may need internet. Offline, use your keyboard’s mic in the box (Gboard works offline once offline voice typing is on).'
      : 'Use your keyboard’s mic in the box to talk. Gboard works offline once offline voice typing is on.';
};
const VOICE_ERR = {
  offline: 'This browser needs internet for voice right now. Tap the box and use your keyboard’s mic instead.',
  denied: 'Light can’t use the mic. Allow the microphone for Light, or use your keyboard’s mic in the box.',
  nospeech: 'I didn’t catch that. Tap the mic and try again.',
  unsupported: 'Voice isn’t built into this browser. Use your keyboard’s mic in the box.',
  busy: 'The mic is busy. Try again in a moment.',
};
function openVoice() {
  UI.voice = { text: '', items: [], unmatched: [] };
  const k = today(), earlier = voiceLogOn(k).slice(-5).reverse();
  const tm = (ms) => new Date(ms).toLocaleTimeString(getLocale() || [], { hour: 'numeric', minute: '2-digit' });
  openModal(`<div class="row between"><h2>🎙️ What did you do?</h2><button class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <p class="small muted" style="margin:8px 0 12px">Say it like you’d tell a friend, for example: “Walked 20 minutes, drank 2 glasses of water, spent 150 on lunch.” Nothing is filed until you tap Save.</p>
    <div class="v-input">
      <textarea id="v-text" rows="3" placeholder="Tap the mic, or type here" aria-label="What did you do?"></textarea>
      ${micKind() !== 'none' ? `<button class="v-mic" id="v-mic" data-act="voice-mic" aria-label="Start talking">${icon('mic', 24)}</button>` : ''}
    </div>
    <div id="v-status" class="tiny muted v-status" role="status" aria-live="polite">${voiceHint()}</div>
    <div id="v-pack"></div>
    <div id="v-items" class="v-items"></div>
    <button class="btn primary block" id="v-save" data-act="voice-save" style="margin-top:14px">Save to my log</button>
    ${earlier.length ? `<div class="small muted" style="margin:18px 0 8px">Earlier today</div><div class="v-log">${earlier.map((e) => `<div class="v-log-row"><span class="tiny muted">${tm(e.at)}</span><span class="small" data-i18n-skip>${esc(e.text)}</span></div>`).join('')}</div>` : ''}`,
  { label: 'Voice log', onClose: () => { stopListening(); UI.voice = null; render(); } });
  // In Chrome, offer the offline speech pack when the browser can download one.
  if (micKind() === 'browser') onDeviceStatus(S.settings.lang).then((st) => {
    const el = $('#v-pack'); if (!el || st !== 'downloadable') return;
    el.innerHTML = `<button class="btn sm" data-act="voice-pack" style="margin-top:8px">${icon('download', 15)} Get offline voice for this browser</button>`;
  });
}
function setVoiceText(t) {
  const ta = $('#v-text'); if (!ta || !UI.voice) return;
  ta.value = t; UI.voice.text = t; voiceReparse();
}

function habitsStripHTML() {
  const k = today(), t = todayHabits(k);
  if (!t.due.length) return '';
  const dn = t.done.length;
  return `${secH('✅', 'Habits', `<button class="btn sm ghost" data-act="tab" data-tab="habits">${dn}/${t.due.length} done ${icon('arrowRight', 14)}</button>`)}
  <div class="card hb-strip">${t.due.map((h) => { const on = isDone(h, k), m = missState(h); return `<button class="hb-chip ${on ? 'on' : ''} ${m ? 'warn' : ''}" data-act="habit-tick" data-id="${h.id}" aria-pressed="${on}"><span class="hbox" aria-hidden="true">${on ? icon('check', 14) : ''}</span><span class="grow">${esc(h.name)}</span><span class="tiny ${m && !on ? 'hb-warn-t' : 'muted'}">${m && !on ? 'missed last time' : `${icon('flame', 12)}${currentStreak(h)}`}</span></button>`; }).join('')}</div>`;
}

// ----- Focus: deep work blocks, embrace boredom and the shutdown ritual (ideas from "Deep Work"; logic in deep.js) -----
function viewFocus() {
  const k = today(), st = focusStats(k), now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
  const rule = ruleOfDay(k), planned = planForToday(k), blocks = deepBlocksOn(k), nb = nextDeepBlock(k, nowMin);
  const sess = recentSessions(6), lbl = (x) => fmtDate(x, { day: 'numeric' });
  const pts = lastN(14, k).map((x) => ({ label: lbl(x), v: S.days[x]?.deepWork || 0 }));
  const shutOn = isShutdownDay(k), shut = shutdownDone(k), sDone = shutStepsDone(k), sStreak = shutdownStreak(k), dd = S.deep?.days?.[k] || {};
  const bored = boredOn(k), bStreak = boredStreak(k);
  const tmrBlocks = deepBlocksOn(addDays(k, 1));
  const gOn = connected(), tmrEvents = gOn ? eventsOn(addDays(k, 1)).filter((e) => !e.light) : [];
  const stat = (ic, v, l) => `<div class="hstat"><span class="hstat-ic">${icon(ic, 16)}</span><strong>${v}</strong><span>${l}</span></div>`;
  const blockRow = (b) => {
    const s = minutesOf(b.start), live = nowMin >= s && nowMin < s + blockMins(b), past = nowMin >= s + blockMins(b);
    const onG = gOn && eventForBlock(b), cl = gOn && !past ? clashes(b, k) : [];
    return `<div class="quest ${past ? 'done' : ''}"><div class="q-ic" aria-hidden="true">🎯</div><div class="grow"><strong class="small q-t">${esc(b.title || 'Deep work')}</strong><div class="tiny muted">${fmtClock(s)} · ${fmtHM(blockMins(b))}${live ? ' · now' : ''}${onG ? ' · on Google Calendar' : ''}</div>${cl.length ? `<div class="tiny gc-clash">Overlaps ${esc(cl[0].t)}${cl.length > 1 ? ` and ${cl.length - 1} more` : ''}</div>` : ''}</div>${gOn && !onG && !past ? `<button class="icon-btn" data-act="gcal-push" data-id="${b.id}" aria-label="Add to Google Calendar" title="Add to Google Calendar">${icon('calendar', 17)}</button>` : ''}${!past && !S.timer ? `<button class="btn sm ${live ? 'primary' : ''}" data-act="deep-block-start" data-id="${b.id}">Start</button>` : ''}</div>`;
  };
  return `
  <div class="row between page-head"><h1>Focus</h1><button class="btn sm primary" data-act="focus">${icon('timer', 15)} Start</button></div>
  <p class="small muted page-sub">Deep work: your hardest, most valuable work, done with full attention and no phone.</p>

  <section class="card hb-hero" aria-label="Deep work today">
    ${ring(st.pct, st.today >= st.goal ? 'var(--good)' : 'var(--accent)', 84, 8, `${st.today}m`, `${st.today} of ${st.goal} focused minutes today`)}
    <div class="grow"><div class="hero-title" style="font-size:1.15rem">${st.today >= st.goal ? 'Daily goal reached. Well done.' : `${st.goal - st.today} min to your daily goal`}</div>
      <div class="hb-hero-stats">
        <span>${icon('flame', 15)} <strong>${st.streak}</strong> ${st.streak === 1 ? 'day' : 'days'} at goal</span>
        <span>${icon('clock', 15)} <strong>${fmtHM(st.week)}</strong> this week</span>
      </div></div>
  </section>

  ${S.timer ? focusCardHTML() : planned ? `<button class="card next-up" data-act="focus"><span class="nu-ic" aria-hidden="true">🎯</span><span class="grow"><span class="nu-kick">You planned this yesterday</span><strong class="nu-t">${esc(planned)}</strong><span class="nu-s">Start a ${DEFAULT_DURATION}-minute deep work block on it</span></span><span class="nu-cta">Start ${icon('arrowRight', 15)}</span></button>` : focusCardHTML()}

  ${secH('🗓️', 'Deep work on your calendar', `<span class="row" style="gap:6px"><button class="btn sm ghost" data-act="tab" data-tab="calendar">${icon('calendar', 14)} ${gOn ? 'Calendar' : 'Google Calendar'}</button><button class="btn sm ghost" data-act="deep-plan" data-v="today">${icon('plus', 14)} Book time</button></span>`)}
  <div class="card">${blocks.length ? blocks.map(blockRow).join('') : `<div class="small muted">No deep work booked today. Book it like a meeting with yourself, and keep it.</div>`}
    ${nb && !S.timer && minutesOf(nb.start) > nowMin ? `<div class="tiny muted" style="margin-top:8px">Next block at ${fmtClock(minutesOf(nb.start))}.</div>` : ''}</div>

  ${secH('🌇', 'Shutdown ritual', `<span class="tiny muted">${shutOn ? `after ${fmtClock(minutesOf(shutdownTime()))}` : 'rest day'}</span>`)}
  <div class="card stack sd-card ${shut ? 'sd-done' : ''}">
    ${shut ? `<div class="row" style="gap:12px"><span class="big" aria-hidden="true">✅</span><div class="grow"><strong>Shutdown complete</strong><div class="small muted">at ${new Date(dd.shutAt).toLocaleTimeString(getLocale() || [], { hour: 'numeric', minute: '2-digit' })}. Work can wait until tomorrow.${dd.plan ? ` Tomorrow: ${esc(dd.plan)}.` : ''}</div></div></div>
      <div class="row between"><span class="tiny muted">${icon('flame', 12)} ${sStreak} ${sStreak === 1 ? 'workday' : 'workdays'} in a row</span><button class="btn sm ghost" data-act="shut-reopen">Reopen</button></div>`
    : `<div class="small muted">End the workday on purpose, so your mind can rest and come back sharp.</div>
      <div>${SHUTDOWN_STEPS.map((x) => { const on = !!dd.shut?.[x.id]; return `<button class="check ${on ? 'on' : ''}" data-act="shut-step" data-v="${x.id}" aria-pressed="${on}"><span class="box" aria-hidden="true">${on ? '✓' : ''}</span><span class="grow"><span class="small" style="font-weight:650">${x.t}</span><br><span class="tiny muted">${x.s}</span></span></button>`; }).join('')}</div>
      <div><label class="lbl" for="sd-plan">Tomorrow’s deep work</label><input type="text" id="sd-plan" value="${esc(tomorrowPlan(k))}" maxlength="100" placeholder="e.g. Finish the login page for the capstone"></div>
      ${tmrBlocks.length ? `<div class="tiny muted">Booked for tomorrow: ${tmrBlocks.map((b) => `${fmtClock(minutesOf(b.start))} ${esc(b.title || 'Deep work')}`).join(', ')}</div>` : `<button class="btn sm" data-act="deep-plan" data-v="tomorrow">${icon('calendar', 14)} Book tomorrow’s deep work block</button>`}
      ${gOn ? `<button class="tiny muted gc-link" data-act="tab" data-tab="calendar">${icon('calendar', 12)} Tomorrow on Google Calendar: ${tmrEvents.length ? `${tmrEvents.length} ${tmrEvents.length === 1 ? 'event' : 'events'}, first ${tmrEvents[0].allDay ? 'all day' : `at ${fmtClock(tmrEvents[0].s)}`}` : 'nothing yet'}${S.gcal?.at ? ` (synced ${agoText(S.gcal.at)})` : ''}</button>` : ''}
      <button class="btn primary block" data-act="shut-done">Shutdown complete</button>
      <div class="tiny muted center">${sDone}/${SHUTDOWN_STEPS.length} steps · ${sStreak} ${sStreak === 1 ? 'workday' : 'workdays'} in a row</div>`}
  </div>

  ${simple() ? '' : `  ${secH('🧘', 'Embrace boredom')}
  <button class="check ${bored ? 'on' : ''}" data-act="bored-tick" aria-pressed="${bored}"><span class="box" aria-hidden="true">${bored ? '✓' : ''}</span><span class="grow"><span class="small" style="font-weight:650">I waited without reaching for my phone today</span><br><span class="tiny muted">In a line, on a ride, before a meeting. ${bStreak ? `${bStreak} ${bStreak === 1 ? 'day' : 'days'} in a row.` : 'Your focus muscle grows in those quiet minutes.'}</span></span></button>

  ${secH('📈', 'Your deep work', `<span class="tiny muted">goal ${st.goal} min/day</span>`)}
  <div class="card">${barChart(pts, { color: 'var(--accent)', target: st.goal, fmt: (v) => v + ' min', label: 'Focused minutes, last 14 days' })}
    <div class="hero-stats" style="margin-top:10px">${stat('target', `${st.goalDays7}/7`, 'days at goal')}${stat('clock', `${st.avg7}m`, 'daily average')}${stat('timer', `${st.longest}m`, 'longest block')}${stat('trophy', `${st.totalHours}h`, 'all time')}</div></div>
  ${sess.length ? `<div class="card" style="margin-top:12px">${sess.map((x) => `<div class="quest"><div class="q-ic" aria-hidden="true">${x.full ? '✅' : '⏱️'}</div><div class="grow"><strong class="small">${esc(x.label || 'Deep work')}</strong><div class="tiny muted">${fmtDate(x.date)} · ${x.mins} min${x.ready === READY_STEPS.length ? ' · phone away' : ''}</div></div></div>`).join('')}</div>` : ''}

  <div class="card stack" style="margin-top:16px"><div class="row" style="gap:10px"><span class="big" aria-hidden="true">${rule.ic}</span><div class="grow"><div class="tiny muted">Deep work idea of the day</div><strong>${rule.t}</strong></div></div><div class="small muted">${rule.s}</div></div>`}`;
}
/** Book a deep work block on the schedule, like a meeting with yourself. */
function openDeepPlan(when = 'tomorrow', startAt = '') {
  const plan = when === 'tomorrow' ? (($('#sd-plan')?.value || tomorrowPlan()).trim()) : planForToday();
  const def = when === 'today' ? hhmm(Math.ceil((new Date().getHours() * 60 + new Date().getMinutes() + 5) / 15) * 15) : S.settings.wakeTime && minutesOf(S.settings.wakeTime) < 480 ? '08:00' : hhmm(minutesOf(S.settings.wakeTime || '07:00') + 90);
  const startDef = /^\d\d:\d\d$/.test(startAt) ? startAt : def;
  openModal(`<form data-form="deepblock" novalidate><div class="row between"><h2>🗓️ Book deep work</h2><button type="button" class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <p class="small muted">Treat it like a meeting with yourself. It shows up on your Time schedule.</p>
    <div class="seg" role="radiogroup" aria-label="Day">${[['today', 'Today'], ['tomorrow', 'Tomorrow']].map(([v, n]) => `<button type="button" role="radio" aria-checked="${v === when}" class="${v === when ? 'on' : ''}" data-act="dp-day" data-v="${v}">${n}</button>`).join('')}</div>
    <label class="lbl" for="dp-title">What will you work on?</label><input type="text" id="dp-title" value="${esc(plan)}" maxlength="60" placeholder="e.g. Write the CPET 240 lecture">
    <label class="lbl" for="dp-start">Start</label><input type="time" id="dp-start" value="${startDef}">
    <div class="lbl">Length</div>
    <div class="seg" role="radiogroup" aria-label="Length">${DURATIONS.map((m) => `<button type="button" role="radio" aria-checked="${m === DEFAULT_DURATION}" class="${m === DEFAULT_DURATION ? 'on' : ''}" data-act="dp-len" data-v="${m}">${m} min</button>`).join('')}</div>
    ${connected() ? `<label class="check" style="margin-top:12px"><input type="checkbox" id="dp-gcal" class="sr-only" ${S.gcal.auto !== false ? 'checked' : ''}><span class="box" aria-hidden="true"></span><span>Also add it to my Google Calendar</span></label>` : ''}
    <button class="btn primary block" style="margin-top:16px" type="submit">Book it</button></form>`, { label: 'Book deep work' });
  if (connected()) preload();
}

// ----- Calendar: your Google Calendar next to Light's deep work (logic and sign-in in gcal.js) -----
// Signed out, this page makes no network request. Connected, it shows a copy of the next 14 days that also works offline.
let gBusy = false, gPushing = false, gAutoAt = 0;
const agoText = (ms) => { const m = Math.max(0, Math.round((Date.now() - ms) / 6e4)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
const GC_STEPS = [
  'In Google Cloud Console, create a project (any name, e.g. “Light”).',
  'Turn on the Google Calendar API for it (APIs & Services → Library).',
  'Set up the OAuth consent screen: External, app name Light, your email, and add yourself as a test user.',
  'Create an OAuth client ID of type “Web application”, with this page’s address as an authorized JavaScript origin (below).',
  'Copy the client ID (it ends in .apps.googleusercontent.com) and paste it here.',
];
async function gcalConnect() {
  if (gBusy) return;
  gBusy = true; render();
  try { await connect(); await gcalFetch(); persist(); buzz(); toast(`📅 Google Calendar connected${S.gcal.email ? ` · ${esc(S.gcal.email)}` : ''}`); }
  catch (e) { toast(`⚠️ ${errorText(e)}`, { ms: 6000 }); }
  finally { gBusy = false; render(); }
}
async function gcalRefresh({ quiet = false } = {}) {
  if (gBusy) return;
  if (!hasToken() && quiet) return;
  gBusy = true; if (!quiet) render();
  try { await connect(); await gcalFetch(); persist(); if (!quiet) toast('📅 Calendar up to date'); }
  catch (e) { if (!quiet) toast(`⚠️ ${errorText(e)}`, { ms: 6000 }); }
  finally { gBusy = false; if (UI.tab === 'calendar' || UI.tab === 'focus') render(); }
}
/** Put a booked deep work block on Google Calendar. Asks Google for permission to add events the first time. */
async function gcalPush(b, okMsg = '📅 Added to your Google Calendar') {
  if (gPushing) return;
  gPushing = true;
  try { await connect({ write: true }); await pushBlock(b); persist(); toast(okMsg); }
  catch (e) { save(); toast(`⚠️ Booked in Light, but not on Google Calendar yet. ${errorText(e)}`, { ms: 7000 }); }
  finally { gPushing = false; render(); }
}
const CAL_PX = 0.8; // day timeline: pixels per minute (48px an hour)
const evTime = (it) => (it.allDay ? 'All day' : it.cont ? `until ${fmtClock(it.e)}` : it.e > it.s ? `${fmtClock(it.s)} – ${fmtClock(it.e)}` : fmtClock(it.s));
const isDeepItem = (it) => it.kind === 'light' || !!it.light;
const itemColor = (it) => (isDeepItem(it) ? 'var(--accent)' : colorOf(it));
const itemTitle = (it) => (it.kind === 'light' ? it.b.title || 'Deep work' : it.light ? it.t.replace(/^Deep work: /, '') || 'Deep work' : it.t);
const itemAct = (it, d) => `data-act="cal-item" data-kind="${it.kind}" data-id="${esc(it.kind === 'light' ? it.b.id : it.id)}" data-k="${d}"`;
const itemCls = (it) => `${isDeepItem(it) ? 'deep' : ''} ${it.kind === 'light' ? 'local' : ''} ${it.clash?.length ? 'clash' : ''}`;
/** All-day events as chips above the timeline. */
const allDayChip = (it, d) => `<button class="cal-allday" style="--ev:${itemColor(it)}" ${itemAct(it, d)}>${esc(itemTitle(it))}</button>`;

function calDayView(k, sel, items) {
  const timed = items.filter((x) => !x.allDay), allDay = items.filter((x) => x.allDay);
  const isToday = sel === k, nowM = nowMins();
  let from = Math.min(7 * 60, ...timed.map((x) => x.s)), to = Math.max(21 * 60, ...timed.map((x) => x.e));
  if (isToday) { from = Math.min(from, nowM); to = Math.max(to, nowM + 30); }
  from = Math.floor(from / 60) * 60; to = Math.min(1440, Math.ceil(to / 60) * 60);
  // A free stretch long enough for a deep work block, today (from now on) or tomorrow, before the workday ends.
  const canBook = isToday || sel === addDays(k, 1);
  const gFrom = Math.max(8 * 60, isToday ? Math.ceil((nowM + 5) / 15) * 15 : 0), gTo = isShutdownDay(sel) ? minutesOf(shutdownTime()) : 20 * 60;
  const gap = canBook ? freeGaps(timed, gFrom, gTo, DEFAULT_DURATION)[0] : null;
  const y = (m) => Math.round((m - from) * CAL_PX);
  const hours = []; for (let m = from; m < to; m += 60) hours.push(`<div class="cal-hour" style="top:${y(m)}px"><span>${fmtClock(m).replace(':00', '')}</span></div>`);
  const cards = layoutDay(timed).map((it) => {
    const h = Math.max(22, Math.round((Math.min(it.e, to) - Math.max(it.s, from)) * CAL_PX) - 2), w = 100 / it.cols;
    return `<button class="cal-ev ${itemCls(it)}" style="--ev:${itemColor(it)};top:${y(Math.max(it.s, from))}px;height:${h}px;left:calc(${it.col * w}% + 2px);width:calc(${w}% - 4px)" ${itemAct(it, sel)}>
      <strong>${isDeepItem(it) ? '🎯 ' : ''}${esc(itemTitle(it))}</strong>${h >= 38 ? `<span>${evTime(it)}${it.loc ? ` · ${esc(it.loc)}` : ''}</span>` : ''}</button>`;
  }).join('');
  const slot = gap ? `<button class="cal-slot" style="top:${y(gap.s)}px;height:${Math.max(30, Math.round(Math.min(gap.e - gap.s, 120) * CAL_PX) - 2)}px" data-act="cal-slot" data-k="${sel}" data-start="${hhmm(gap.s)}">${icon('plus', 14)}<span>Free until ${fmtClock(gap.e)} · Book deep work</span></button>` : '';
  const now = isToday && nowM >= from && nowM < to ? `<div class="cal-now" style="top:${y(nowM)}px" aria-hidden="true"></div>` : '';
  const g = items.filter((x) => !isDeepItem(x)).length, deepMin = items.filter(isDeepItem).reduce((a, x) => a + (x.allDay ? 0 : x.e - x.s), 0);
  const clash = items.find((x) => x.clash?.length);
  return `<div class="row between cal-dayhead"><div><strong>${dayName(sel, k)}</strong> <span class="tiny muted">${fmtDate(sel)}</span></div>
      <span class="tiny muted">${g} ${g === 1 ? 'event' : 'events'}${deepMin ? ` · ${fmtHM(deepMin)} deep work` : ''}</span></div>
    ${clash ? `<button class="card cal-warn" ${itemAct(clash, sel)}>${icon('alert', 16)}<span>Your deep work at ${fmtClock(clash.s)} overlaps ${esc(clash.clash[0].t)}. Tap for details.</span></button>` : ''}
    ${allDay.length ? `<div class="cal-alldays">${allDay.map((it) => allDayChip(it, sel)).join('')}</div>` : ''}
    <div class="card cal-grid-card"><div class="cal-grid" style="height:${y(to)}px">${hours.join('')}<div class="cal-lane">${slot}${cards}${now}</div></div>
      ${!timed.length && !gap ? `<div class="cal-empty small muted">Nothing on your calendar this day.</div>` : ''}</div>
    ${canBook ? `<button class="btn block" style="margin-top:12px" data-act="deep-plan" data-v="${isToday ? 'today' : 'tomorrow'}">${icon('plus', 14)} Book deep work ${isToday ? 'today' : 'tomorrow'}</button>` : ''}`;
}

function calWeekView(k, ag, week) {
  const start = addDays(k, week * 7), BAR0 = 6 * 60, BAR = 18 * 60;
  const rows = Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((d) => {
    const items = ag[d] || [], timed = items.filter((x) => !x.allDay);
    const segs = timed.map((x) => { const a = Math.max(BAR0, x.s), b = Math.min(BAR0 + BAR, x.e); return b > a ? `<i style="--ev:${itemColor(x)};left:${((a - BAR0) / BAR) * 100}%;width:${Math.max(1.2, ((b - a) / BAR) * 100)}%"></i>` : ''; }).join('');
    const chips = items.slice(0, 3).map((x) => `<span class="cal-mini ${isDeepItem(x) ? 'deep' : ''}" style="--ev:${itemColor(x)}"><b>${x.allDay ? 'All day' : fmtClock(x.s)}</b> ${esc(itemTitle(x))}</span>`).join('');
    return `<button class="card cal-wrow ${d === k ? 'today' : ''}" data-act="cal-day" data-v="${d}" data-view="day">
      <div class="cal-wdate"><span>${fmtDate(d, { weekday: 'short' })}</span><strong>${parseKey(d).getDate()}</strong></div>
      <div class="grow cal-wbody">${items.length ? chips + (items.length > 3 ? `<span class="tiny muted">+${items.length - 3} more</span>` : '') : '<span class="tiny muted">Free day</span>'}
        <div class="cal-bar" aria-hidden="true">${segs}</div></div></button>`;
  }).join('');
  const range = `${fmtDate(start, { month: 'short', day: 'numeric' })} – ${fmtDate(addDays(start, 6), { month: 'short', day: 'numeric' })}`;
  return `<div class="row between cal-dayhead"><button class="icon-btn" data-act="cal-week" data-v="0" ${week ? '' : 'disabled'} aria-label="Previous 7 days">${icon('chevronUp', 18)}</button>
      <div class="center"><strong>${week ? 'The 7 days after' : 'Next 7 days'}</strong><div class="tiny muted">${range}</div></div>
      <button class="icon-btn" data-act="cal-week" data-v="1" ${week ? 'disabled' : ''} aria-label="Next 7 days">${icon('chevronUp', 18)}</button></div>
    <div class="cal-week">${rows}</div>
    <div class="cal-legend tiny muted"><span><i style="--ev:${DEFAULT_COLOR}"></i>Google event</span><span><i class="deep"></i>Deep work</span><span>6 AM to midnight</span></div>`;
}

/** Details of one item: a Google event or a Light deep work block. */
function openCalItem(el) {
  const k = el.dataset.k, items = dayItems(k);
  const it = items.find((x) => (el.dataset.kind === 'light' ? x.kind === 'light' && x.b.id === el.dataset.id : x.kind === 'g' && x.id === el.dataset.id));
  if (!it) return;
  const block = it.kind === 'light' ? it.b : it.light ? (S.schedule || []).find((b) => b.id === it.light) : null;
  const canStart = block && k === today() && !it.allDay && nowMins() < it.e && !S.timer;
  openModal(`<div class="row between"><h2 class="cal-sheet-t" style="--ev:${itemColor(it)}">${isDeepItem(it) ? '🎯 ' : ''}${esc(itemTitle(it))}</h2><button type="button" class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <div class="stack" style="margin-top:12px">
      <div class="row" style="gap:10px">${icon('clock', 16)}<span class="small">${dayName(k, today())}, ${fmtDate(k)} · ${evTime(it)}</span></div>
      ${it.loc ? `<div class="row" style="gap:10px">${icon('compass', 16)}<span class="small">${esc(it.loc)}</span></div>` : ''}
      <div class="row" style="gap:10px">${icon('calendar', 16)}<span class="small muted">${it.kind === 'light' ? 'Deep work in Light only' : it.light ? 'Deep work from Light, on Google Calendar' : 'Google Calendar event'}</span></div>
      ${it.clash?.length ? `<div class="card soft small gc-clash-card">${icon('alert', 16)} Overlaps ${it.clash.map((c) => `${esc(c.t)} (${evTime(c)})`).join(', ')}</div>` : ''}
      ${canStart ? `<button class="btn primary block" data-act="deep-block-start" data-id="${block.id}">${icon('timer', 15)} Start deep work</button>` : ''}
      ${it.kind === 'light' ? `<button class="btn block" data-act="gcal-push" data-id="${it.b.id}" ${gPushing ? 'disabled' : ''}>${icon('plus', 14)} Add to Google Calendar</button>` : ''}
      ${it.link ? `<a class="btn block" href="${esc(it.link)}" target="_blank" rel="noopener noreferrer">Open in Google Calendar</a>` : ''}
    </div>`, { label: 'Calendar item' });
}
/** Calendar settings: account, sync, auto-add, disconnect. */
function openCalMenu() {
  const g = S.gcal || {};
  openModal(`<div class="row between"><h2>📅 Calendar settings</h2><button type="button" class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <div class="stack" style="margin-top:12px">
      <div class="card"><strong class="small" data-i18n-skip>${esc(g.email || 'Google Calendar')}</strong><div class="tiny muted">${g.at ? `Synced ${agoText(g.at)}` : 'Not synced yet'} · your main calendar, next ${DAYS_AHEAD} days</div></div>
      <button class="check ${g.auto !== false ? 'on' : ''}" data-act="gcal-auto" aria-pressed="${g.auto !== false}"><span class="box" aria-hidden="true">${g.auto !== false ? '✓' : ''}</span><span class="grow"><span class="small" style="font-weight:650">Add deep work I book to Google Calendar</span><br><span class="tiny muted">You can still untick it each time you book.</span></span></button>
      <button class="btn danger ghost block" data-act="gcal-disconnect">Disconnect Google Calendar</button>
    </div>`, { label: 'Calendar settings', onClose: render });
}
function calConnectedView(k) {
  const g = S.gcal || {}, online = navigator.onLine !== false;
  const ag = Object.fromEntries(agenda(k, DAYS_AHEAD).map((d) => [d.k, d.items]));
  const last = addDays(k, DAYS_AHEAD - 1);
  if (!UI.calDay || UI.calDay < k || UI.calDay > last) UI.calDay = k;
  const view = UI.calView === 'week' ? 'week' : 'day', sel = UI.calDay;
  const status = !online ? `Offline · synced ${g.at ? agoText(g.at) : 'earlier'}` : gBusy ? 'Syncing…' : g.at ? `Synced ${agoText(g.at)}` : 'Not synced yet';
  const strip = Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(k, i)).map((d) => {
    const items = ag[d] || [], dots = [...new Set(items.slice(0, 3).map(itemColor))];
    return `<button class="cal-chip ${d === sel ? 'on' : ''} ${d === k ? 'today' : ''}" data-act="cal-day" data-v="${d}" aria-pressed="${d === sel}" aria-label="${fmtDate(d)}, ${items.length} ${items.length === 1 ? 'item' : 'items'}">
      <span>${d === k ? 'Today' : fmtDate(d, { weekday: 'short' })}</span><strong>${parseKey(d).getDate()}</strong><i>${dots.map((c) => `<b style="--ev:${c}"></b>`).join('')}</i></button>`;
  }).join('');
  return `<div class="row between page-head"><div><h1>Calendar</h1><div class="tiny muted cal-status">${status}</div></div>
      <div class="row" style="gap:6px"><button class="icon-btn" data-act="gcal-refresh" ${gBusy || !online ? 'disabled' : ''} aria-label="Refresh">${icon('refresh', 18)}</button>
      <button class="icon-btn" data-act="gcal-menu" aria-label="Calendar settings">${icon('settings', 18)}</button></div></div>
    <div class="seg" role="radiogroup" aria-label="View">${[['day', 'Day'], ['week', 'Week']].map(([v, n]) => `<button type="button" role="radio" aria-checked="${view === v}" class="${view === v ? 'on' : ''}" data-act="cal-view" data-v="${v}">${n}</button>`).join('')}</div>
    ${view === 'day' ? `<div class="cal-strip" role="group" aria-label="Days">${strip}</div>${calDayView(k, sel, ag[sel] || [])}` : calWeekView(k, ag, UI.calWeek ? 1 : 0)}`;
}
function viewCalendar() {
  const g = S.gcal || {}, on = connected(), online = navigator.onLine !== false, id = clientId(), k = today();
  const head = (right = '') => `<div class="row between page-head"><h1>Calendar</h1>${right}</div>
    <p class="small muted page-sub">Your Google Calendar for the next ${DAYS_AHEAD} days, side by side with the deep work you book in Light.</p>`;
  if (inAndroidShell() && !on) {
    return `${head()}<section class="card stack"><h2>${icon('calendar', 18)} Open Light in Chrome to connect</h2>
      <p class="small muted">Google doesn’t allow its sign-in inside apps like the Light Android app. Open <strong>arvndlr.github.io/light</strong> in Chrome (or install it from there with ⋮ → Install app), and connect Google Calendar on this page.</p>
      <p class="tiny muted">The Android app keeps its own data, so the calendar shows where you connected it.</p></section>`;
  }
  if (!on) {
    preload();
    const setup = `<details class="card stack" ${id ? '' : 'open'}><summary><strong>${id ? 'Change the Google client ID' : 'One-time setup (about 10 minutes)'}</strong></summary>
      <p class="small muted">Light has no server, so you make your own free Google sign-in key once. Light never sees your password.</p>
      <ol class="small gc-steps">${GC_STEPS.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>
      <div class="tiny muted">Authorized JavaScript origin for this copy of Light: <code data-i18n-skip>${esc(location.origin)}</code></div>
      <div class="tiny muted">Full steps: README → Google Calendar, at github.com/arvndlr/light.</div>
      <form data-form="gcal-client" novalidate><label class="lbl" for="gc-client">Google client ID</label>
        <input type="text" id="gc-client" value="${esc(S.settings.gcalClientId || '')}" placeholder="1234567890-abc.apps.googleusercontent.com" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="200">
        <button class="btn block" style="margin-top:10px" type="submit">Save client ID</button></form></details>`;
    return `${head()}
    <section class="card stack"><h2>${icon('calendar', 18)} Connect Google Calendar</h2>
      <p class="small muted">See your meetings and classes next to your deep work, spot clashes before you book, and put deep work blocks on your Google Calendar with one tap.</p>
      <ul class="small gc-steps"><li>Light reads events on calendars you own.</li><li>It asks to add events only the first time you send a deep work block to Google.</li><li>Your sign-in stays in this browser. No other server is involved, and Light keeps working offline.</li></ul>
      ${id ? `<button class="btn primary block" data-act="gcal-connect" ${gBusy || !online ? 'disabled' : ''}>${gBusy ? 'Connecting…' : 'Connect Google Calendar'}</button>${online ? '' : '<div class="tiny muted center">You’re offline. Connect to the internet first.</div>'}` : '<div class="tiny muted">Do the one-time setup below first.</div>'}
    </section>${setup}`;
  }
  // Quietly refresh a stale copy while the sign-in is still good (at most once every 5 minutes, even if it fails).
  if (online && hasToken() && !gBusy && Date.now() - gAutoAt > 5 * 6e4 && (!g.at || Date.now() - g.at > 5 * 6e4)) { gAutoAt = Date.now(); setTimeout(() => gcalRefresh({ quiet: true }), 0); }
  else preload();
  return calConnectedView(k);
}

// ----- Feed: immersive, personalized "For You" reels (algorithm in feed.js) -----
const FEED_BATCH = 6, CLAIM_CAP = 15, TIME_CHECK_EVERY = 25;
const feed = { items: [], active: -1, activeAt: 0, lastKind: null, views: 0, startedAt: 0, obs: null, tap: { t: 0, i: -1 }, mode: 'foryou', topic: 'all', menu: null };
// bg = color palette class (see "Reels feed" in styles.css); ic = line icon for the topic chip and avatar.
const KIND_META = {
  wisdom: { tag: 'Wisdom', handle: 'light.wisdom', tags: '#mindset #stoic', bg: 'g-gold', ic: 'sparkle' },
  challenge: { tag: 'Real-life challenge', handle: 'light.challenge', tags: '#discipline #irl', bg: 'g-green', ic: 'flame' },
  eq: { tag: 'EQ lesson', handle: 'light.eq', tags: '#emotionalintelligence', bg: 'g-violet', ic: 'heart' },
  joke: { tag: 'Laugh', handle: 'light.comedy', tags: '#joke #lol', bg: 'g-pink', ic: 'smile' },
  comedy: { tag: 'Comedy school', handle: 'light.comedy', tags: '#standup #funny', bg: 'g-pink', ic: 'mic' },
  glow: { tag: 'Glow-up', handle: 'light.glowup', tags: '#selfcare #grooming', bg: 'g-teal', ic: 'sparkles' },
  avoid: { tag: 'Avoid this', handle: 'light.glowup', tags: '#stayhandsome', bg: 'g-red', ic: 'ban' },
  money: { tag: 'Money', handle: 'light.money', tags: '#savings #finance', bg: 'g-amber', ic: 'coin' },
  prompt: { tag: 'Reflect', handle: 'light.journal', tags: '#journal #selfawareness', bg: 'g-blue', ic: 'pen' },
  quiz: { tag: 'Quick quiz', handle: 'light.quiz', tags: '#brain #learn', bg: 'g-indigo', ic: 'target' },
  poll: { tag: 'This or that', handle: 'light.you', tags: '#knowyourself', bg: 'g-violet', ic: 'compass' },
  breathe: { tag: 'Reset', handle: 'light.calm', tags: '#breathe #calm', bg: 'g-blue', ic: 'wind' },
  you: { tag: 'Your progress', handle: 'you', tags: '#yourjourney', bg: 'g-gold', ic: 'trophy' },
  fact: { tag: 'Did you know?', handle: 'light.science', tags: '#science #health', bg: 'g-cyan', ic: 'bulb' },
  story: { tag: 'Story', handle: 'light.stories', tags: '#inspiration #mindset', bg: 'g-sunset', ic: 'bookOpen' },
  tech: { tag: 'Tech', handle: 'light.tech', tags: '#tech #ai #iot #networking #coding', bg: 'g-tech', ic: 'cpu' },
  techquiz: { tag: 'Tech quiz', handle: 'light.tech', tags: '#tech #quiz #learn', bg: 'g-tech', ic: 'cpu' },
  word: { tag: 'Word of the day', handle: 'light.words', tags: '#vocabulary #communication', bg: 'g-rose', ic: 'book' },
};
const poolFor = (k) => ({ wisdom: C.wisdom, challenge: C.challenges, eq: C.eq, joke: C.jokes, comedy: C.comedy, glow: C.glow.do, avoid: C.glow.avoid, money: C.money, prompt: C.prompts, quiz: C.quiz, poll: C.polls, breathe: [1], fact: C.facts, word: C.words, story: C.stories, tech: C.tech, techquiz: C.techQuiz })[k];

/** Personal cards built from your own data — the feed talks about YOU, not strangers. */
function youCard() {
  const k = today(), d = S.days[k] || {}, st = S.settings, out = [];
  if ((d.water || 0) < st.waterTarget) out.push({ id: 'you:water', big: '💧', title: `${d.water || 0} of ${st.waterTarget} glasses today`, body: 'One glass right now = sharper focus in 10 minutes.', action: { act: 'feed-water', label: '+1 glass' } });
  const sk = checkinStreak();
  if (sk >= 2) out.push({ id: 'you:streak', big: '🔥', title: `${sk}-day streak`, body: d.evening ? 'You showed up again today. That’s who you are now.' : 'Don’t break the chain — tonight’s evening check-in keeps it alive.' });
  const xp = computeXP(), lvl = levelOf(xp);
  out.push({ id: 'you:level', big: '🏆', title: `Level ${lvl} · ${titleOf(lvl)}`, body: `${xpFor(lvl + 1) - xp} XP to level ${lvl + 1}. Every real-life action counts.`, progress: (xp - xpFor(lvl)) / (xpFor(lvl + 1) - xpFor(lvl)) });
  const best = HABITS.map((h) => ({ h, s: habitStreak(h.id).current })).sort((a, b) => b.s - a.s)[0];
  if (best?.s > 0) out.push({ id: 'you:free', big: best.h.ic, title: `${best.s} days free`, body: `of ${best.h.name.toLowerCase()}. Your brain is rewiring. Keep going.` });
  const p = d.morning?.priorities?.find((x) => x.t?.trim() && !x.done);
  if (p) out.push({ id: 'you:prio', big: '🎯', title: 'Your #1 right now', body: p.t, action: { act: 'focus', label: 'Start a focus session' } });
  const pj = projection();
  if (!pj.need) out.push({ id: 'you:future', big: pj.persona[0], title: `Future you: ${pj.persona[1]}`, body: pj.persona[2] });
  return out.length ? { kind: 'you', id: 'you', data: out[Math.floor(Math.random() * out.length)] } : null;
}
function nextItem() {
  const allowed = topicKinds(feed.topic);
  for (let guard = 0; guard < 5; guard++) {
    const kind = pickKind(S.feedPrefs, Math.random, feed.lastKind, allowed);
    feed.lastKind = kind;
    if (kind === 'you') { const y = youCard(); if (y) return y; continue; }
    const pool = poolFor(kind);
    const idx = pickIndex(pool.length, kind, S.feedSeen);
    const id = `${kind}:${idx}`;
    S.feedSeen[id] = Date.now(); // remembered across sessions — no repeats until a kind's whole pool is seen
    return { kind, id, data: pool[idx] };
  }
  return { kind: 'wisdom', id: 'wisdom:0', data: C.wisdom[0] };
}
/** Saved cards, newest first, rebuilt from their ids. */
function savedItems() {
  return [...S.saved].reverse().map((s) => {
    const [kind, idx] = String(s.id || '').split(':');
    const pool = poolFor(kind);
    return pool && pool[+idx] != null ? { kind, id: s.id, data: pool[+idx] } : null;
  }).filter(Boolean);
}
/** Plain-text version of a card, for share/save/reflect. */
function itemText(it) {
  const d = it.data;
  switch (it.kind) {
    case 'wisdom': return `“${d.q}” — ${d.a}`;
    case 'eq': case 'comedy': return `${d.t}: ${d.b}`;
    case 'quiz': case 'poll': case 'techquiz': return d.q;
    case 'tech': return `${d.f} — ${d.t}: ${d.b}`;
    case 'you': return `${d.title}. ${d.body}`;
    case 'breathe': return 'A 30-second breathing reset.';
    case 'word': return `${d.w}: ${d.d} — “${d.ex}”`;
    case 'story': return `${d.t} — ${d.teaser}`;
    default: return String(d);
  }
}
/** Word-by-word reveal: each word animates in when the card becomes active. */
const words = (text) => esc(text).split(/\s+/).map((w, i) => `<span class="w" style="--i:${Math.min(i, 40)}">${w}</span>`).join(' ');
/** Estimated read time, drives the thin progress line at the top of each card. */
const readMs = (it) => clamp(itemText(it).split(/\s+/).length * 290 + 1200, 3500, 16000);

function specialReel(i, bg, art, title, text, actions) {
  return `<section class="reel ${bg}" data-i="${i}" aria-label="${esc(title)}">
    <div class="r-inner center"><div class="r-art">${art}</div><div class="r-title">${esc(title)}</div>
      <div class="r-text sm">${words(text)}</div><div class="r-opts two">${actions}</div></div></section>`;
}
function reelHTML(it, i) {
  if (it.kind === 'pause') {
    const mins = Math.max(1, Math.round((Date.now() - feed.startedAt) / 60000));
    return specialReel(i, 'g-green', icon('compass', 56), `${i} cards · ${mins} min`, 'Nice session. The best dopamine is in real life — do one quest, then come back for more.',
      `<button class="r-cta" data-act="tab" data-tab="today">Do a quest</button><button class="r-cta ghost" data-act="feed-next">Keep exploring</button>`);
  }
  if (it.kind === 'empty') {
    return specialReel(i, 'g-violet', icon('bookmark', 56), 'Nothing saved yet', 'Tap Save on the cards you love. They’ll live here so you can come back to them anytime.',
      `<button class="r-cta" data-act="feed-mode" data-v="foryou">Back to For You</button>`);
  }
  const m = KIND_META[it.kind], d = it.data, liked = !!S.feedLikes[it.id];
  const saved = S.saved.some((s) => s.id === it.id);
  let body = '';
  switch (it.kind) {
    case 'wisdom': body = `<div class="r-quote">${words(`“${d.q}”`)}</div><div class="r-author">— ${esc(d.a)}</div>`; break;
    case 'challenge': body = `<div class="r-text">${words(d)}</div><button class="r-cta" data-act="claim">${icon('check', 18)} I did it · +10 XP</button><div class="r-sub" data-claims>${S.claims[today()] || 0}/${CLAIM_CAP} today</div>`; break;
    case 'eq': case 'comedy': body = `<div class="r-label">${esc(d.t)}</div><div class="r-text">${words(d.b)}</div>${it.kind === 'comedy' ? `<button class="r-cta ghost" data-act="go-comedy">${icon('pen', 16)} Try it: ${esc(d.p)}</button>` : ''}`; break;
    case 'joke': {
      const sp = splitJoke(d);
      body = sp ? `<div class="r-text">${words(sp[0])}</div><button class="r-cta ghost r-punch-btn" data-act="punch">Tap for the punchline</button><div class="r-text r-punch" hidden>${esc(sp[1])}</div>` : `<div class="r-text">${words(d)}</div>`;
      break;
    }
    case 'prompt': body = `<div class="r-label">Think about it</div><div class="r-text">${words(d)}</div><button class="r-cta" data-act="reflect">${icon('pen', 16)} Write your answer · +10 XP</button>`; break;
    case 'tech': body = `<div class="r-label">${esc(d.f)}</div><div class="r-title r-tech-t">${esc(d.t)}</div><div class="r-text sm">${words(d.b)}</div>`; break;
    case 'quiz': case 'techquiz': {
      const done = it.id in S.quiz;
      body = `<div class="r-label">${it.kind === 'techquiz' ? `${esc(d.f)} · ` : ''}${done ? 'Answered before' : '+5 XP if you get it right'}</div><div class="r-text">${words(d.q)}</div>
        <div class="r-opts">${d.o.map((o, j) => `<button class="r-opt" data-act="quiz" data-j="${j}"><span class="r-opt-k">${'ABC'[j]}</span>${esc(o)}</button>`).join('')}</div><div class="r-why" hidden>${esc(d.why)}</div>`;
      break;
    }
    case 'poll': body = `<div class="r-label">Pick one</div><div class="r-text">${words(d.q)}</div><div class="r-opts two">${d.o.map((o, j) => `<button class="r-opt" data-act="poll" data-j="${j}">${esc(o.t)}</button>`).join('')}</div><div class="r-why" hidden></div>`; break;
    case 'fact': body = `<div class="r-text">${words(d)}</div>`; break;
    case 'story': {
      const read = !!S.storiesRead[it.id];
      body = `<div class="r-label">${esc(d.kind)} · ${storyMins(d)} min read${read ? ' · read ✓' : ''}</div><div class="r-title r-story-t">${esc(d.t)}</div><div class="r-text sm">${words(d.teaser)}</div>
        <button class="r-cta" data-act="read-story">${icon('bookOpen', 18)} ${read ? 'Read again' : 'Read full story'}</button>`;
      break;
    }
    case 'word': body = `<div class="r-word">${esc(d.w)}</div><div class="r-text sm">${words(d.d)}</div><div class="r-example">“${esc(d.ex)}”</div><div class="r-sub">Use it once today — new words stick when you say them.</div>`; break;
    case 'breathe': body = `<div class="r-breath" aria-hidden="true"><span>Breathe</span></div><div class="r-sub">In for 4 · out for 6. Let your shoulders drop.</div>`; break;
    case 'you': body = `<div class="r-big">${d.big}</div><div class="r-title">${esc(d.title)}</div><div class="r-text sm">${words(d.body)}</div>${d.progress != null ? `<div class="xpbar" style="margin-top:16px"><i style="width:${d.progress * 100}%"></i></div>` : ''}${d.action ? `<button class="r-cta" data-act="${d.action.act}">${esc(d.action.label)}</button>` : ''}`; break;
    default: body = `<div class="r-text">${words(d)}</div>`;
  }
  const hint = i === 0 && feed.mode === 'foryou' && S.settings.feedHint !== false
    ? `<div class="r-hint" aria-hidden="true">${icon('chevronUp', 22)}<span>Swipe up for more</span></div>` : '';
  return `<section class="reel ${m.bg}" data-i="${i}" style="--read:${readMs(it)}ms" aria-label="${esc(m.tag)}, card ${i + 1}">
    <div class="r-progress" aria-hidden="true"><i></i></div>
    <div class="r-inner"><div class="r-topic">${icon(m.ic, 14)}<span>${m.tag}</span></div>${body}</div>
    <div class="rail">
      <button class="r-btn ${liked ? 'on' : ''}" data-act="like" aria-pressed="${liked}"><span class="r-ic">${icon('heart', 26, liked ? 'filled' : '')}</span><span>Like</span></button>
      <button class="r-btn" data-act="reflect"><span class="r-ic">${icon('message', 24)}</span><span>Reflect</span></button>
      <button class="r-btn ${saved ? 'on' : ''}" data-act="feed-save" aria-pressed="${saved}"><span class="r-ic">${icon('bookmark', 24, saved ? 'filled' : '')}</span><span>${saved ? 'Saved' : 'Save'}</span></button>
      <button class="r-btn" data-act="share" data-b="${esc(itemText(it))}"><span class="r-ic">${icon('share', 24)}</span><span>Share</span></button>
      <button class="r-btn r-more" data-act="feed-more" aria-label="More options"><span class="r-ic">${icon('more', 22)}</span></button>
    </div>
    <div class="caption"><span class="cap-av">${icon(m.ic, 18)}</span><div class="grow"><strong>@${m.handle}</strong><div class="tiny">${m.tags}</div></div></div>
    ${hint}
  </section>`;
}
function viewFeed() {
  const tab = (v, label, extra = '') => `<button role="tab" aria-selected="${feed.mode === v}" class="${feed.mode === v ? 'on' : ''}" data-act="feed-mode" data-v="${v}">${label}${extra}</button>`;
  return `<div class="feed-top">
      <div class="feed-tabs" role="tablist" aria-label="Feed">${tab('foryou', 'For You')}${tab('saved', 'Saved', S.saved.length ? ` <span class="ft-count">${S.saved.length}</span>` : '')}</div>
      <div class="row"><button class="icon-btn glass-btn" data-act="refeed" aria-label="Refresh feed">${icon('refresh', 19)}</button><button class="sos-mini" data-act="sos">Urge?</button></div>
    </div>
    ${feed.mode === 'foryou' ? `<div class="feed-topics" role="radiogroup" aria-label="Topics">${TOPICS.map(([id, n, , ic]) => `<button role="radio" aria-checked="${feed.topic === id}" class="ft-chip ${feed.topic === id ? 'on' : ''}" data-act="feed-topic" data-v="${id}">${icon(ic, 14)}${n}</button>`).join('')}</div>` : ''}
    <div id="feed-stage" class="feed-stage" tabindex="0" aria-label="Feed. Swipe up, or use the arrow keys, to see the next card. Double-tap to like."></div>
    <div id="heart-layer" aria-hidden="true"></div>`;
}
function appendReels(n) {
  const stage = $('#feed-stage'); if (!stage || feed.mode !== 'foryou') return;
  let html = '';
  for (let k = 0; k < n; k++) {
    const i = feed.items.length;
    const it = i > 0 && i % TIME_CHECK_EVERY === 0 ? { kind: 'pause', id: 'pause' } : nextItem();
    feed.items.push(it);
    html += reelHTML(it, i);
  }
  stage.insertAdjacentHTML('beforeend', html);
  if (feed.obs) $$('.reel', stage).slice(-n).forEach((r) => feed.obs.observe(r));
}
function feedInit() {
  Object.assign(feed, { items: [], active: -1, views: 0, startedAt: Date.now(), lastKind: null });
  S.feedSeen = pruneSeen(S.feedSeen);
  feed.obs?.disconnect();
  const stage = $('#feed-stage');
  feed.obs = 'IntersectionObserver' in window
    ? new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) activateReel(+e.target.dataset.i); }, { root: stage, threshold: 0.6 })
    : null;
  if (feed.mode === 'saved') {
    const items = savedItems();
    feed.items = items.length ? items : [{ kind: 'empty', id: 'empty' }];
    stage.innerHTML = feed.items.map(reelHTML).join('');
    if (feed.obs) $$('.reel', stage).forEach((r) => feed.obs.observe(r));
  } else appendReels(FEED_BATCH);
  stage.focus({ preventScroll: true });
}
const isSpecial = (it) => !it || it.kind === 'pause' || it.kind === 'empty';
/** Called when a card becomes the one on screen: animate it, learn from time spent on the previous one, preload more. */
function activateReel(i) {
  if (i === feed.active) return;
  const now = Date.now(), prev = feed.items[feed.active];
  if (!isSpecial(prev)) nudge(S.feedPrefs, prev.kind, dwellSignal(now - feed.activeAt));
  feed.active = i; feed.activeAt = now; feed.views++;
  $$('.reel.active').forEach((r) => r.classList.remove('active'));
  $(`.reel[data-i="${i}"]`)?.classList.add('active');
  if (i >= 1 && S.settings.feedHint !== false) { S.settings.feedHint = false; $$('.r-hint').forEach((h) => h.remove()); } // first swipe learned
  if (feed.views % 5 === 0) save();
  if (i >= feed.items.length - 3) appendReels(FEED_BATCH);
}
const reelOf = (el) => { const r = el.closest('.reel'); return r ? { r, it: feed.items[+r.dataset.i] } : {}; };
function scrollReel(dir) {
  const st = $('#feed-stage'); if (!st) return;
  st.scrollTo({ top: Math.max(0, feed.active + dir) * st.clientHeight, behavior: reducedMotion() ? 'auto' : 'smooth' });
}
function heartPop(x, y) {
  const h = document.createElement('div');
  h.className = 'heart-pop'; h.innerHTML = icon('heart', 96, 'filled');
  h.style.left = x + 'px'; h.style.top = y + 'px';
  $('#heart-layer')?.appendChild(h);
  setTimeout(() => h.remove(), 900);
}
function setLike(r, it, on) {
  const btn = $('[data-act="like"]', r);
  if (!!S.feedLikes[it.id] === on) return;
  if (on) S.feedLikes[it.id] = today(); else delete S.feedLikes[it.id];
  nudge(S.feedPrefs, it.kind, on ? SIGNAL.like : SIGNAL.unlike);
  persist();
  btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on);
  $('.r-ic', btn).innerHTML = icon('heart', 26, on ? 'filled' : '');
  if (on) { btn.classList.remove('bump'); void btn.offsetWidth; btn.classList.add('bump'); buzz(10); }
}
const storyMins = (d) => Math.max(1, Math.round([d.teaser, ...d.body].join(' ').split(/\s+/).length / 200));
/** Full-story reading view. Finishing (or reading for 20s+) marks it read: +5 XP, and the feed learns you like stories. */
function openStory(it) {
  const d = it.data, saved = S.saved.some((x) => x.id === it.id), done = !!S.storiesRead[it.id];
  feed.menu = it; feed.storyAt = Date.now();
  openModal(`<article class="story">
    <div class="row between"><span class="g-kick" style="--tint:var(--amber)">${icon('bookOpen', 14)} ${esc(d.kind)} · ${storyMins(d)} min read</span><button class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <h2 class="story-t">${esc(d.t)}</h2>
    <p class="story-lead">${esc(d.teaser)}</p>
    ${d.body.map((x) => `<p>${esc(x)}</p>`).join('')}
    <div class="story-box" style="--tint:var(--violet)"><div class="g-kick">${icon('bulb', 14)} The lesson</div><p>${esc(d.lesson)}</p></div>
    <div class="story-box" style="--tint:var(--good)"><div class="g-kick">${icon('target', 14)} Try this today</div><p>${esc(d.act)}</p></div>
    <div class="grid story-actions">
      <button class="btn" data-act="story-save" aria-pressed="${saved}">${icon('bookmark', 18, saved ? 'filled' : '')} <span>${saved ? 'Saved' : 'Save'}</span></button>
      <button class="btn" data-act="story-reflect">${icon('pen', 18)} Reflect</button>
    </div>
    <button class="btn primary block" style="margin-top:12px" data-act="story-done">${icon('check', 18)} ${done ? 'Done' : 'Finished reading · +5 XP'}</button>
  </article>`, { label: d.t, onClose: () => { if (Date.now() - (feed.storyAt || 0) > 20000) markStoryRead(it, false); render(); } });
}
function markStoryRead(it, celebrate) {
  if (!it || it.kind !== 'story' || S.storiesRead[it.id]) return;
  S.storiesRead[it.id] = today();
  nudge(S.feedPrefs, 'story', SIGNAL.read);
  persist();
  if (celebrate) { toast(`${icon('bookOpen', 16)} Story read · +5 XP`); buzz(15); }
  const r = $(`.reel[data-i="${feed.items.indexOf(it)}"]`);
  if (r) { const lbl = $('.r-label', r); if (lbl && !lbl.textContent.includes('read ✓')) lbl.textContent += ' · read ✓'; const b = $('[data-act="read-story"]', r); if (b) b.innerHTML = `${icon('bookOpen', 18)} Read again`; }
}
function openReflect(it) {
  const prompt = itemText(it);
  openModal(`<form data-form="reflect" data-kind="${it.kind}" novalidate><div class="row between"><h2>💬 Reflect</h2><button type="button" class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <div class="card small" style="margin:12px 0">${esc(prompt)}</div>
    <label class="lbl" for="rf-text">What does this mean for you? How will you use it today?</label>
    <textarea id="rf-text" placeholder="Write freely…" maxlength="2000"></textarea><input type="hidden" id="rf-prompt" value="${esc(prompt)}">
    <button class="btn primary block" style="margin-top:12px" type="submit">Save to journal · +10 XP</button></form>`, { label: 'Reflect', onClose: render });
  $('#rf-text').focus();
}
function toggleSave(it) {
  const i = S.saved.findIndex((x) => x.id === it.id);
  if (i >= 0) S.saved.splice(i, 1); else { S.saved.push({ id: it.id, tag: KIND_META[it.kind].tag, body: itemText(it) }); nudge(S.feedPrefs, it.kind, SIGNAL.save); }
  persist();
  const on = i < 0;
  const tab = $('.feed-tabs [data-v="saved"]'); // keep the Saved tab's counter live
  if (tab) tab.innerHTML = `Saved${S.saved.length ? ` <span class="ft-count">${S.saved.length}</span>` : ''}`;
  const rb = $(`.reel[data-i="${feed.items.indexOf(it)}"] [data-act="feed-save"]`);
  if (rb) { rb.classList.toggle('on', on); rb.setAttribute('aria-pressed', on); rb.innerHTML = `<span class="r-ic">${icon('bookmark', 24, on ? 'filled' : '')}</span><span>${on ? 'Saved' : 'Save'}</span>`; }
  toast(on ? '📌 Saved — find it in Feed → Saved' : 'Removed from saved');
  return on;
}
function openFeedMenu(it) {
  feed.menu = it;
  const m = KIND_META[it.kind];
  const row = (act, ic, t, s) => `<button class="menu-row" data-act="${act}">${icon(ic, 22)}<span class="grow"><strong>${t}</strong><span class="tiny muted">${s}</span></span></button>`;
  openModal(`<div class="row between"><h2>${icon(m.ic, 18, 'h-ic')}${esc(m.tag)}</h2><button class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <div class="menu-list">
      ${row('more-like', 'heart', 'More like this', `Show more ${m.tag.toLowerCase()} cards`)}
      ${row('less-like', 'thumbDown', 'Not interested', `Show fewer ${m.tag.toLowerCase()} cards`)}
      ${row('copy-card', 'copy', 'Copy text', 'Paste it in a note or message')}
    </div>`, { label: 'Card options', onClose: render });
}
// Double-tap anywhere on a card to like it (like video apps).
document.addEventListener('pointerup', (e) => {
  const r = e.target.closest('.reel');
  if (!r || e.target.closest('button, textarea, input, a')) return;
  const now = Date.now(), i = +r.dataset.i;
  if (now - feed.tap.t < 320 && feed.tap.i === i) {
    const it = feed.items[i];
    if (!isSpecial(it)) { setLike(r, it, true); heartPop(e.clientX, e.clientY); }
    feed.tap.t = 0;
  } else feed.tap = { t: now, i };
});

// ----- Stats -----
const trendTag = (d) => (d == null || isNaN(d) ? '' : d > 0 ? `<span class="trend-up">▲ ${d}</span>` : d < 0 ? `<span class="trend-down">▼ ${Math.abs(d)}</span>` : '<span class="muted">● 0</span>');
// ----- Me: who I am, future me, stats (logic in me.js) -----
const ME_TABS = [['who', 'user', 'Who I am'], ['future', 'compass', 'Future me'], ['stats', 'chart', 'Stats']];
const AGREE = [[1, 'Not me at all'], [2, 'Not really'], [3, 'Sometimes'], [4, 'Mostly me'], [5, 'Totally me']];
const LVL_DOT = ['var(--bad)', 'var(--amber)', 'var(--good)'];

function viewMe() {
  const name = firstName(), lvl = levelOf(computeXP()), sentence = identitySentence(S.profile?.name || name);
  const tab = UI.me || 'who';
  const body = tab === 'future' ? meFuture() : tab === 'stats' ? viewStats() : meWho();
  return `
  <div class="me-head">
    <div class="me-avatar" aria-hidden="true">${esc((S.profile?.name || '?').trim().charAt(0).toUpperCase())}</div>
    <div class="grow"><h1>${esc(S.profile?.name || 'Me')}</h1><div class="small muted">Level ${lvl} · ${titleOf(lvl)}</div></div>
  </div>
  ${sentence ? `<p class="me-sentence">${esc(sentence)}</p>` : ''}
  <div class="seg me-seg" role="tablist" aria-label="Me sections">${ME_TABS.map(([id, ic, n]) => `<button role="tab" aria-selected="${tab === id}" class="${tab === id ? 'on' : ''}" data-act="me-tab" data-v="${id}">${icon(ic, 15)}${n}</button>`).join('')}</div>
  <div class="me-body">${body}</div>`;
}

function meWho() {
  const m = me(), { top, edge } = topStrengths(3), vc = valuesCheck(), f = goodDayFormula();
  const keys = lastN(30), ins = insights(keys);
  const traitsDone = Object.keys(m.traits).length > 0;
  const cta = (act, ic, t, s, mins, v = '') => `<button class="me-cta" data-act="${act}"${v ? ` data-v="${v}"` : ''}><span class="leak-ic" aria-hidden="true">${ico(ic, 18)}</span><span class="grow"><strong class="small">${t}</strong><span class="tiny muted">${s}</span></span><span class="tiny muted">${mins}</span></button>`;
  const lived = vc.filter((v) => v.r);
  const gap = lived.find((v) => v.r.lvl === 0);
  return `
  <div class="sec"><h2>🧭 What matters to you</h2>${m.values.length ? '<button class="btn sm ghost" data-act="me-values">Edit</button>' : ''}</div>
  ${m.values.length ? `<div class="card">
      ${vc.map((v, i) => `<div class="val-row"><span class="val-rank">${i + 1}</span><span class="small grow"><strong>${ico(v.ic, 15)} ${v.n}</strong>${v.r ? `<span class="tiny muted val-ev">${esc(v.r.t)}</span>` : v.measurable ? '<span class="tiny muted val-ev">not enough data yet</span>' : ''}</span>
        ${v.r ? `<span class="val-dot" style="background:${LVL_DOT[v.r.lvl]}" title="${['Barely in your days', 'Some', 'Strong'][v.r.lvl]}"></span>` : ''}</div>`).join('')}
      ${gap ? `<div class="insight small" style="margin-top:12px">${esc(`You say ${gap.n.toLowerCase()} matters to you, but it barely shows in your days (${gap.r.t}). What’s one small thing you could do for it today?`)}</div>`
        : lived.length ? '<div class="insight small" style="margin-top:12px;border-left-color:var(--good)">Your days match what you say matters. That’s integrity — keep going.</div>' : ''}
    </div>`
    : `<div class="card">${cta('me-values', '🧭', 'Find your values', 'Pick the 5 things that matter most to you. Light checks if your days match.', '1 min')}</div>`}

  <div class="sec"><h2>💎 Your strengths</h2>${top.length ? '<button class="btn sm ghost" data-act="me-quiz" data-v="strengths">Retake</button>' : ''}</div>
  ${top.length ? `<div class="card">
      <div class="grid g3 money-3">${top.map((id, i) => { const s = strengthInfo(id); return `<div class="str-card ${i === 0 ? 'first' : ''}"><div style="font-size:1.6rem" aria-hidden="true">${s[1]}</div><strong class="small">${s[2]}</strong></div>`; }).join('')}</div>
      ${edge ? `<div class="tiny muted" style="margin-top:12px">${esc(`Growth edge: ${strengthInfo(edge)[2]} — your lowest score. Light’s Grow pages can help you build it.`)}</div>` : ''}
    </div>`
    : `<div class="card">${cta('me-quiz', '💎', 'Discover your strengths', '20 quick statements. Find what you’re naturally great at.', '3 min', 'strengths')}</div>`}

  <div class="sec"><h2>🧬 Your personality</h2>${traitsDone ? '<button class="btn sm ghost" data-act="me-quiz" data-v="traits">Retake</button>' : ''}</div>
  ${traitsDone ? `<div class="card">${BIG5.map(([id, ic, n, , hi, lo]) => { const v = m.traits[id] ?? 50; return `<div class="trait">
      <div class="row between"><strong class="small">${ico(ic, 15)} ${n}</strong><span class="tiny muted">${v}</span></div>
      <span class="bar trait-bar"><i style="width:${Math.max(4, v)}%"></i></span><div class="tiny muted">${v >= 60 ? hi : v <= 40 ? lo : 'Balanced — a bit of both, depending on the situation.'}</div></div>`; }).join('')}</div>`
    : `<div class="card">${cta('me-quiz', '🧬', 'Personality snapshot', '10 statements on the five big personality traits.', '2 min', 'traits')}</div>`}

  <div class="sec"><h2>✨ Your formula for a good day</h2>${f.days ? `<span class="muted small">from ${f.days} days</span>` : ''}</div>
  <div class="card">${f.need ? `<div class="small muted">Check in (mood) on ${f.need} days and Light will find what your best days have in common. (${f.have}/${f.need})</div>` : `
    ${f.lifts.length ? `<div class="tiny muted" style="margin-bottom:8px">Your mood is higher on days when…</div>${f.lifts.map((x) => `<div class="leak sev-ok"><span class="leak-ic" aria-hidden="true">${ico(x.ic, 18)}</span><span class="small grow">${x.t}</span><strong class="small amt-in">+${x.lift}</strong></div>`).join('')}`
      : '<div class="small muted">No clear pattern yet — keep checking in and trying different things.</div>'}
    ${f.drags.length ? `<div class="tiny muted" style="margin:12px 0 8px">Surprisingly, your mood is lower when…</div>${f.drags.map((x) => `<div class="leak sev-2"><span class="leak-ic" aria-hidden="true">${ico(x.ic, 18)}</span><span class="small grow">${x.t}</span><strong class="small" style="color:var(--bad)">${x.lift}</strong></div>`).join('')}` : ''}
    ${f.best ? `<div class="tiny muted" style="margin-top:12px">Best day of your week: <strong>${f.best}</strong> · hardest: <strong>${f.worst}</strong></div>` : ''}`}</div>

  <div class="sec"><h2>🧩 Know yourself</h2><span class="muted small">last 30 days</span></div>
  <div class="card"><div class="small muted" style="margin-bottom:8px">Bad-habit days</div>${ins.slipCounts.map(({ h, n: c }) => `<div class="bar-row"><span class="small bar-lbl">${ico(h.ic, 16)} ${h.name}</span><span class="bar"><i style="width:${(c / Math.max(1, keys.length)) * 100}%;background:var(--bad)"></i></span><span class="small bar-val">${c} day${c === 1 ? '' : 's'}</span></div>`).join('')}</div>
  <div class="card">${ins.lines.map((t) => `<div class="insight small">${t}</div>`).join('')}</div>`;
}

function meFuture() {
  const m = me(), k = today();
  const letters = m.letters.slice().sort((a, b) => a.open.localeCompare(b.open));
  const idCard = (idn) => {
    const p = identityProgress(idn, k);
    const proj = idn.kind === 'time'
      ? `<div class="path-grid"><div><div class="tiny muted">1 year</div><strong>${p.yr} h</strong><div class="tiny">${p.lvl1 ? esc(p.lvl1[1]) : 'Getting started'}</div></div><div><div class="tiny muted">5 years</div><strong>${p.five} h</strong><div class="tiny">${p.lvl5 ? esc(p.lvl5[1]) : 'Getting started'}</div></div></div>`
      : idn.kind === 'money' ? `<div class="path-grid"><div><div class="tiny muted">1 year</div><strong>${cur(p.yr)}</strong><div class="tiny">saved or paid off</div></div><div><div class="tiny muted">5 years</div><strong>${cur(p.five)}</strong><div class="tiny">at this pace</div></div></div>`
        : `<div class="tiny muted" style="margin:8px 0">At this pace: about <strong>${p.yr}</strong> clean days in the next year.</div>`;
    return `<div class="card id-card">
      <div class="row between"><div class="row" style="gap:10px"><span class="id-ic" aria-hidden="true">${idn.ic}</span><div><div class="tiny muted">I am becoming</div><strong>${esc(idn.t)}</strong></div></div>
        <button class="icon-btn xs" data-act="del-id" data-id="${idn.id}" aria-label="Remove ${esc(idn.t)}">${icon('x', 14)}</button></div>
      <div class="id-dots" aria-label="Votes in the last 14 days">${p.dots.map((on, i) => `<i class="${on ? 'on' : ''} ${i === 13 ? 'today' : ''}"></i>`).join('')}</div>
      <div class="grid g3 money-3"><div><div class="tiny muted">This week</div><strong class="small">${p.fmt(p.week)}</strong></div><div><div class="tiny muted">30 days</div><strong class="small">${p.fmt(p.month)}</strong></div><div><div class="tiny muted">Streak</div><strong class="small">${p.streak} ${p.streak === 1 ? 'day' : 'days'}</strong></div></div>
      ${proj}${p.early ? '<div class="tiny muted">Early estimate — it gets more accurate after 2 weeks.</div>' : ''}
      <button class="btn sm block" data-act="id-vote" data-id="${idn.id}">${icon('check', 14)} ${idn.kind === 'time' ? 'Cast today’s vote: add 30 min to my schedule' : idn.kind === 'money' ? 'Cast today’s vote: save or pay something' : 'Cast today’s vote: stay clean tonight'}</button>
    </div>`;
  };
  return `
  <div class="sec"><h2>🔮 Future you — 1 year</h2></div>
  ${viewProjection()}

  <div class="sec"><h2>🌱 Who you’re becoming</h2><button class="btn sm primary" data-act="add-id">${icon('plus', 14)} Add</button></div>
  <p class="small muted" style="margin:-4px 0 10px">Every action is a vote for the person you want to become. Choose who that is.</p>
  ${m.ids.length ? m.ids.map(idCard).join('') : `<div class="card empty">Pick who you want to become — a software engineer, fit and strong, debt-free, a great parent. Light counts every hour and peso you put in and shows where it leads in 1 and 5 years.
    <div style="margin-top:12px"><button class="btn sm primary" data-act="add-id">${icon('plus', 14)} Choose who I’m becoming</button></div></div>`}

  <div class="sec"><h2>✉️ Letters to future you</h2><button class="btn sm" data-act="write-letter">${icon('pen', 14)} Write</button></div>
  <div class="card">${letters.length ? letters.map((l) => l.open <= k
      ? `<div class="letter open"><div class="tiny muted">Written ${fmtDate(l.date, { month: 'short', day: 'numeric', year: 'numeric' })}</div><p class="small" data-i18n-skip>${esc(l.text).replace(/\n/g, '<br>')}</p></div>`
      : `<div class="letter sealed"><span class="leak-ic" aria-hidden="true">${icon('lock', 16)}</span><span class="small grow">Sealed letter · opens ${fmtDate(l.open, { month: 'long', day: 'numeric', year: 'numeric' })}</span></div>`).join('')
    : '<div class="small muted">Write to yourself one year from now: who you hope to be, what you’re struggling with, what you want to remember. Light keeps it sealed until then.</div>'}</div>`;
}

// Quizzes: one statement per screen, tap an answer to go on.
function openQuiz(kind) { UI.quiz = { kind, i: 0, ans: [] }; showQuiz(); }
function showQuiz() {
  const q = UI.quiz, list = q.kind === 'strengths' ? STRENGTH_QS : TRAIT_QS, x = list[q.i];
  openModal(`<div class="row between"><h2>${q.kind === 'strengths' ? '💎 Your strengths' : '🧬 Personality snapshot'}</h2><button type="button" class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <div class="quiz-prog" aria-hidden="true"><i style="width:${(q.i / list.length) * 100}%"></i></div>
    <div class="tiny muted">${q.i + 1} / ${list.length} · How much is this you?</div>
    <p class="quiz-q">${esc(x.q)}</p>
    <div class="quiz-opts">${AGREE.map(([v, n]) => `<button type="button" class="quiz-opt ${q.ans[q.i] === v ? 'on' : ''}" data-act="quiz-ans" data-v="${v}">${n}</button>`).join('')}</div>
    ${q.i ? `<button type="button" class="btn sm ghost" style="margin-top:12px" data-act="quiz-back">${icon('chevronUp', 14, 'rot-l')} Back</button>` : ''}`, { label: 'Quiz' });
}
function openValues() {
  UI.valSel = me().values.slice();
  showValues();
}
function showValues() {
  const sel = UI.valSel;
  openModal(`<div class="row between"><h2>🧭 What matters most?</h2><button type="button" class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <p class="small muted" style="margin:8px 0 12px">Tap up to 5, most important first.</p>
    <div class="chips">${VALUES.map(([id, ic, n]) => { const i = sel.indexOf(id); return `<button type="button" class="chip ${i >= 0 ? 'on' : ''}" data-act="val-pick" data-v="${id}" aria-pressed="${i >= 0}">${i >= 0 ? `<b class="val-num">${i + 1}</b>` : ico(ic, 16)}${n}</button>`; }).join('')}</div>
    <button class="btn primary block" style="margin-top:16px" data-act="save-values" ${sel.length ? '' : 'disabled'}>Save ${sel.length ? `(${sel.length})` : ''}</button>`, { label: 'Values' });
}
function openAddIdentity() {
  const have = new Set(me().ids.map((x) => x.k));
  openModal(`<form data-form="identity" novalidate><div class="row between"><h2>🌱 Who are you becoming?</h2><button type="button" class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <div class="id-grid">${ID_TEMPLATES.filter((t) => !have.has(t.k)).map((t) => `<button type="button" class="id-pick" data-act="add-id-t" data-k="${t.k}"><span aria-hidden="true">${t.ic}</span>${t.t}</button>`).join('')}</div>
    <div class="lbl" style="margin-top:16px">Or your own</div>
    <input type="text" id="id-t" placeholder="e.g. Nurse, Chef, Pilot, Teacher" maxlength="40">
    <div class="tiny muted" style="margin:12px 0 8px">What time builds it?</div>
    <div class="chips">${TIME_CATS.filter((c) => c[3] === 'invest' || c[0] === 'work').map(([id, ic, n]) => `<button type="button" class="chip sm" data-act="id-cat" data-v="${id}" aria-pressed="false">${ico(ic, 14)}${n}</button>`).join('')}</div>
    <button class="btn primary block" style="margin-top:16px" type="submit">Add</button></form>`, { label: 'Add identity' });
}
function openLetter() {
  openModal(`<form data-form="letter" novalidate><div class="row between"><h2>✉️ Dear future me…</h2><button type="button" class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <textarea id="lt-text" rows="8" placeholder="Who do you hope to be? What are you working on? What do you want to remember?" maxlength="4000" style="margin-top:12px"></textarea>
    <div class="lbl">Open it in</div>
    <div class="seg" role="radiogroup" aria-label="Open in">${[[90, '3 months'], [182, '6 months'], [365, '1 year']].map(([d, n], i) => `<button type="button" role="radio" aria-checked="${i === 2}" class="${i === 2 ? 'on' : ''}" data-act="lt-when" data-v="${d}">${n}</button>`).join('')}</div>
    <button class="btn primary block" style="margin-top:16px" type="submit">${icon('lock', 15)} Seal the letter</button></form>`, { label: 'Letter to future me' });
}
const nextHalfHour = () => { const d = new Date(); let m = d.getHours() * 60 + d.getMinutes(); m = Math.ceil((m + 1) / 30) * 30; const hm = (x) => `${String(Math.floor((x % 1440) / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; return [hm(m), hm(m + 30)]; };

function viewStats() {
  const n = UI.range, keys = lastN(n), prev = lastN(n, addDays(today(), -n));
  const sc = rangeScores(keys), ps = rangeScores(prev);
  const dAvg = (arr, id) => (arr.length ? Math.round(avg(arr.map((s) => s[id]))) : null);
  const overall = dAvg(sc, 'overall');
  const st = S.settings, dom = UI.domain;
  const domInfo = DOMAINS.find((d) => d.id === dom) || { name: 'Overall', hex: 'var(--accent)' };
  const lbl = (k) => fmtDate(k, { day: 'numeric' });
  const pts = keys.map((k) => ({ label: lbl(k), v: scores(k)?.[dom] ?? null }));
  const k14 = keys.slice(-14);
  const sleepPts = k14.map((k) => ({ label: lbl(k), v: sleepHours(S.days[k]?.morning) ?? 0 }));
  const waterPts = k14.map((k) => ({ label: lbl(k), v: S.days[k]?.water || 0 }));
  const focusPts = k14.map((k) => ({ label: lbl(k), v: S.days[k]?.deepWork || 0 }));
  const moodPts = keys.map((k) => { const d = S.days[k]; const ms = [d?.morning?.mood, d?.evening?.mood].filter(Boolean); return { label: lbl(k), v: ms.length ? avg(ms) : null }; });
  const reviews = Object.entries(S.reviews).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6);

  return `
  <div class="seg" role="tablist" style="margin-top:4px">${[7, 30, 90].map((r) => `<button role="tab" aria-selected="${UI.range === r}" class="${UI.range === r ? 'on' : ''}" data-act="range" data-v="${r}">${r} days</button>`).join('')}</div>

  ${!sc.length ? `<div class="card empty" style="margin-top:16px">📈 Your stats appear after your first check-in. Do your morning check-in to begin!</div>` : `
  <div class="card hero" style="margin-top:16px">
    ${ring(overall, 'var(--gold)', 110, 10, overall, `Life score ${overall}`)}
    <div class="grow"><strong>Life Score</strong><div class="small muted">Average of all 6 areas over ${sc.length} tracked day${sc.length === 1 ? '' : 's'}.</div>
      ${ps.length ? trendTag(overall - dAvg(ps, 'overall')) + ' <span class="tiny muted">vs previous ' + n + ' days</span>' : ''}</div>
  </div>
  <div class="grid g3" style="margin-top:16px">${DOMAINS.map((d) => { const v = dAvg(sc, d.id), pv = dAvg(ps, d.id); return `<button class="card ring-card ${UI.domain === d.id ? 'sel' : ''}" style="--sel:${d.hex}" data-act="domain" data-v="${d.id}" aria-pressed="${UI.domain === d.id}">${ring(v, d.color, 64, 7, v)}<div class="small">${d.ic} ${d.name}</div>${pv != null ? `<div class="tiny">${trendTag(v - pv)}</div>` : ''}</button>`; }).join('')}</div>
  <div class="card"><div class="row between"><strong>${domInfo.name} score</strong>${dom !== 'overall' ? '<button class="btn sm ghost" data-act="domain" data-v="overall">Show overall</button>' : '<span class="tiny muted">Tap an area above</span>'}</div>${lineChart(pts, { color: domInfo.hex, label: `${domInfo.name} score over ${n} days` })}</div>`}

  <div class="sec"><h2>🗓️ Your year in light</h2><span class="tiny muted">daily Life Score</span></div>
  <div class="card">${heatmap(heatmapKeys(26), (k) => scores(k)?.overall ?? null)}
    <div class="legend" style="margin-top:8px"><span>Less</span>${[0, 1, 2, 3, 4, 5].map((n) => `var(--heat-${n})`).map((c) => `<i style="background:${c}"></i>`).join('')}<span>More</span></div></div>

  <div class="sec"><h2>🗓️ Weekly reviews</h2><button class="btn sm" data-act="open-weekly">${S.reviews[weekStart(today())] ? 'Edit this week' : 'Do review'}</button></div>
  <div class="card">${reviews.length ? reviews.map(([wk, r]) => `<div class="insight small" style="border-left-color:var(--gold)"><strong>Week of ${fmtDate(wk, { month: 'short', day: 'numeric' })}</strong>${r.avg != null ? ` · score ${r.avg}` : ''}${r.focusHabit ? ` · focus: ${esc(r.focusHabit)}` : ''}${r.proud ? `<br>🏆 ${esc(r.proud)}` : ''}${r.nextWeek ? `<br>➡️ ${esc(r.nextWeek)}` : ''}</div>`).join('') : '<div class="empty">Weekly reviews turn data into direction. Do your first one this weekend.</div>'}</div>

  <div class="sec"><h2>⏱️ Focused work</h2><span class="muted small">goal ${deepGoal()} min/day</span></div>
  <div class="card">${barChart(focusPts, { color: 'var(--accent)', target: deepGoal(), fmt: (v) => v + ' min', label: 'Focused minutes, last 14 days' })}</div>
  <div class="sec"><h2>😴 Sleep</h2><span class="muted small">goal ${st.sleepTarget}h</span></div>
  <div class="card">${barChart(sleepPts, { color: 'var(--blue)', target: st.sleepTarget, max: Math.max(10, st.sleepTarget + 2), fmt: (v) => v + 'h', label: 'Sleep hours, last 14 days' })}</div>
  <div class="sec"><h2>💧 Water</h2><span class="muted small">goal ${st.waterTarget} glasses</span></div>
  <div class="card">${barChart(waterPts, { color: 'var(--teal)', target: st.waterTarget, max: Math.max(st.waterTarget + 2, ...waterPts.map((p) => p.v)), label: 'Glasses of water, last 14 days' })}</div>
  <div class="sec"><h2>🙂 Mood</h2></div>
  <div class="card">${lineChart(moodPts, { color: 'var(--violet)', max: 5, min: 1, ticks: [1, 3, 5], label: 'Mood over time' })}</div>`;
}
function viewProjection() {
  const p = projection();
  if (p.need) return `<div class="card empty">🔮 Check in on at least ${p.need} days and Light will project who you're becoming in one year — health, money, career, mind and character. (${p.have}/${p.need} days)</div>`;
  return `<div class="card">
    <div class="row"><div style="font-size:2.4rem" aria-hidden="true">${p.persona[0]}</div><div><div class="tiny muted">In one year you're becoming</div><h2>${p.persona[1]}</h2></div></div>
    <p class="small" style="margin:12px 0 16px">${p.persona[2]}</p>
    <div class="proj"><span class="h">Area</span><span class="h">Now</span><span class="h">1 year</span>
      ${p.rows.map((r) => `<span><span class="ico">${ico(r.d.ic, 16)}</span> ${r.d.name}</span><strong>${r.now}</strong><span>${r.proj} ${trendTag(r.proj - r.now)}</span>`).join('')}
      <span><strong>Overall</strong></span><strong>${p.nowOverall}</strong><strong style="color:var(--gold)">${p.projOverall}</strong>
    </div>
    <div class="small muted" style="margin:16px 0 8px">Your next 12 months, if you keep today's pace:</div>
    ${p.facts.map(([ic, t]) => `<div class="row small" style="padding:4px 0"><span class="ico fact-ic" aria-hidden="true">${ico(ic, 18)}</span><span>${t}</span></div>`).join('')}
    <div class="tiny muted" style="margin-top:12px">Projection uses your last 30 days of trends. It's a mirror, not a prophecy — change today and the projection changes with you.</div>
  </div>`;
}

// ----- Grow -----
const GROW_META = {
  fitness: { ic: 'dumbbell', n: 'Fitness', tint: 'var(--amber)', sub: 'Build your physique at home — no gym needed' },
  health: { ic: 'lungs', n: 'Health', tint: 'var(--cyan)', sub: 'Stronger immunity and easier breathing' },
  comedy: { ic: 'mic', n: 'Comedy', tint: 'var(--pink)', sub: 'Become the funniest version of you' },
  eq: { ic: 'heart', n: 'EQ', tint: 'var(--violet)', sub: 'Understand feelings — yours and theirs' },
  glow: { ic: 'sparkle', n: 'Glow-up', tint: 'var(--teal)', sub: 'Look sharp, feel sharp' },
  freedom: { ic: 'shield', n: 'Freedom', tint: 'var(--good)', sub: 'Break free from what pulls you down' },
  journal: { ic: 'bookOpen', n: 'Journal', tint: 'var(--blue)', sub: 'Think on paper, grow in life' },
  badges: { ic: 'trophy', n: 'Badges', tint: 'var(--accent)', sub: 'Proof of the person you’re becoming' },
};
const COMEDY_RANKS = [[0, 'Rookie'], [5, 'Class clown'], [20, 'Open-mic regular'], [50, 'Feature act'], [100, 'Headliner']];
/** Tinted hero card used at the top of each Grow section. */
const growHero = (tint, kicker, title, body = '', extra = '') => `<section class="card g-hero" style="--tint:${tint}">
  <div class="g-kick">${kicker}</div><h2 class="g-title">${title}</h2>${body ? `<p class="small g-body">${body}</p>` : ''}${extra}</section>`;
const listItem = (ic, t, cls = '') => `<li class="g-li ${cls}"><span class="g-li-ic">${icon(ic, 16)}</span><span>${t}</span></li>`;

function viewGrow() {
  const meta = GROW_META[UI.grow] || GROW_META.comedy;
  const refl = Object.values(S.days).filter((d) => d.evening?.eq?.trim()).length;
  const got = BADGES.filter((b) => S.badges[b.id]).length;
  const body = { fitness: growFitness, health: growHealth, comedy: growComedy, eq: growEQ, glow: growGlow, freedom: growFreedom, journal: growJournal, badges: growBadges }[UI.grow]();
  const stat = (ic, v, l, tab) => `<button class="gstat" data-act="growtab" data-v="${tab}"><span class="hstat-ic">${icon(ic, 16)}</span><strong>${v}</strong><span>${l}</span></button>`;
  return `<header class="page-head"><h1>Grow</h1><p class="muted small">${esc(meta.sub)}</p></header>
  <div class="grow-stats">
    ${stat('mic', S.jokes.length, 'jokes', 'comedy')}
    ${stat('heart', refl, 'reflections', 'eq')}
    ${stat('dumbbell', S.workouts.filter((w) => !w.partial).length, 'workouts', 'fitness')}
    ${stat('trophy', `${got}/${BADGES.length}`, 'badges', 'badges')}
  </div>
  <div class="grow-tabs" role="tablist" aria-label="Grow sections">${GROW_TABS.map((id) => { const m = GROW_META[id]; return `<button role="tab" aria-selected="${UI.grow === id}" class="gt ${UI.grow === id ? 'on' : ''}" style="--tint:${m.tint}" data-act="growtab" data-v="${id}">${icon(m.ic, 16)}${m.n}</button>`; }).join('')}</div>
  <div class="grow-body">${body}</div>`;
}
function growFitness() {
  const st = S.settings, lvl = st.fitLevel || 'beginner', k = today(), li = LEVELS.findIndex((l) => l.id === lvl);
  const week = lastN(7);
  const done7 = S.workouts.filter((x) => week.includes(x.date) && !x.partial);
  const mins7 = sum(week.map((x) => S.days[x]?.exercise || 0));
  const now = new Date();
  const doneToday = S.workouts.filter((x) => x.date === k && !x.partial).map((x) => x.id);
  const sug = suggestWorkout({ weekday: now.getDay(), minutesNow: now.getHours() * 60 + now.getMinutes(), wake: minutesOf(st.wakeTime), bed: minutesOf(st.bedTime), doneIds: doneToday });
  const grp = UI.fitGroup || 'All';
  const dots = week.map((x) => {
    const ok = S.workouts.some((w) => w.date === x && !w.partial) || (S.days[x]?.exercise || 0) >= 20;
    return `<div class="wk-dot ${ok ? 'on' : ''} ${x === k ? 'today' : ''}"><i>${ok ? icon('check', 13) : ''}</i><span>${fmtDate(x, { weekday: 'narrow' })}</span></div>`;
  }).join('');
  const lvlSeg = `<div class="seg" role="radiogroup" aria-label="Fitness level">${LEVELS.map((l) => `<button role="radio" aria-checked="${lvl === l.id}" class="${lvl === l.id ? 'on' : ''}" data-act="fit-level" data-v="${l.id}">${l.n}</button>`).join('')}</div>`;
  const routineCard = (w) => `<button class="card routine" data-act="start-workout" data-w="${w.id}"><span class="r-emoji" aria-hidden="true">${w.ic}</span><strong>${w.n}</strong><span class="tiny muted">${workoutMinutes(w, lvl)} min · ${w.focus}</span>${doneToday.includes(w.id) ? `<span class="routine-done">${icon('check', 12)} done today</span>` : ''}</button>`;
  const exList = EXERCISES.filter((e) => grp === 'All' || e.g === grp);
  return growHero('var(--amber)', `${icon('dumbbell', 14)} This week`, `${done7.length} workout${done7.length === 1 ? '' : 's'} · ${mins7} min`, 'Aim for 3–5 workouts a week. No equipment needed.',
      `<div class="wk-dots">${dots}</div><div class="lbl" style="margin-top:16px">Your level</div>${lvlSeg}`) + `
  ${sug ? `<section class="card today-wo">
      <div class="g-kick" style="--tint:var(--amber)">${icon('timer', 14)} Recommended right now</div>
      <div class="row" style="margin-top:12px"><span class="r-emoji big" aria-hidden="true">${sug.ic}</span><div class="grow"><h2>${sug.n}</h2><div class="small muted">${workoutMinutes(sug, lvl)} min${sug.rounds > 1 ? ` · ${sug.rounds} rounds` : ''} · ${sug.focus}</div></div></div>
      <p class="small" style="margin-top:12px">${esc(sug.desc)}</p>
      <div class="chips" style="margin-top:12px">${sug.moves.map((m) => `<span class="chip sm">${esc(exercise(m).n)}</span>`).join('')}</div>
      <button class="btn primary block" style="margin-top:16px" data-act="start-workout" data-w="${sug.id}">${icon('play', 18)} Start guided workout</button></section>`
    : `<div class="card soft" style="--tint:var(--good)"><strong>${icon('checkCircle', 16)} Training done for today.</strong><p class="small muted" style="margin-top:4px">Recovery is where muscles grow. Sleep well tonight.</p></div>`}
  ${secH('🏋️', 'Routines', `<span class="pill">${WORKOUTS.length}</span>`)}
  <div class="grid routines">${WORKOUTS.map(routineCard).join('')}</div>
  ${secH('📚', 'Exercise library', `<span class="pill">${exList.length}</span>`)}
  <div class="chips fit-groups">${['All', ...GROUPS].map((g) => `<button class="chip ${grp === g ? 'on' : ''}" data-act="fit-group" data-v="${esc(g)}">${esc(g)}</button>`).join('')}</div>
  <div class="card acc" style="margin-top:12px">${exList.map((e) => `<details><summary><span class="grow">${esc(e.n)}<span class="ex-g">${esc(e.g)}</span></span><span class="pill gold">${esc(e.reps[li])}</span></summary>${hasFigure(e.id) ? `<div class="ex-fig">${figureDemo(e.id, e.n)}</div>` : ''}<ol class="how">${e.how.map((x) => `<li>${esc(x)}</li>`).join('')}</ol><p class="small tip">${icon('bulb', 14)} ${esc(e.tip)}</p></details>`).join('')}</div>
  ${secH('📜', 'Recent workouts', S.workouts.length ? `<span class="pill">${S.workouts.length}</span>` : '')}
  <div class="card">${S.workouts.length ? [...S.workouts].reverse().slice(0, 8).map((x) => { const w = workout(x.id); return `<div class="tx"><div class="cat" aria-hidden="true">${w?.ic || '💪'}</div><div class="grow"><div>${esc(w?.n || 'Workout')}${x.partial ? ' <span class="pill">partial</span>' : ''}</div><div class="tiny muted">${fmtDate(x.date)} · ${x.mins} min · ${levelInfo(x.level).n}</div></div></div>`; }).join('')
    : `<div class="empty"><div class="empty-ic">${icon('dumbbell', 30)}</div>Your finished workouts will show up here. Start with the Morning wake-up — it only takes a few minutes.</div>`}</div>
  <div class="card soft small muted" style="--tint:var(--amber)">${icon('heart', 16)} Warm up, move with control and stop if anything hurts sharply. If you have a health condition, check with a doctor before starting a new routine.</div>`;
}
function growHealth() {
  const st = S.settings, d = S.days[today()] || {}, a = d.asthma || {};
  const week = lastN(7);
  const ctl = asthmaControl(week.map((x) => S.days[x]?.asthma?.logged ? S.days[x].asthma : undefined));
  const li = (x) => `<div class="quest"><div class="q-ic" aria-hidden="true">${x.ic}</div><div class="grow"><strong class="small">${esc(x.t)}</strong><div class="tiny muted hl-b">${esc(x.b)}</div></div></div>`;
  const msg = { unknown: ['Log a few days to see your weekly asthma check.', 'var(--muted)'], good: ['Looks well controlled this week — keep doing what you’re doing.', 'var(--good)'], check: ['Your asthma may not be well controlled this week. Talk to your doctor about your treatment and action plan.', 'var(--amber)'] }[ctl.status];
  const dots = week.map((x) => { const l = S.days[x]?.asthma; const lv = l?.logged ? Math.max(l.sym || 0, l.night ? 2 : 0) : -1; return `<div class="wk-dot as-${lv}"><i>${lv === 0 ? icon('check', 12) : ''}</i><span>${fmtDate(x, { weekday: 'narrow' })}</span></div>`; }).join('');
  const asthmaCards = st.asthma ? `
  ${secH('🫁', 'Today’s asthma check', a.logged ? '<span class="pill good">logged</span>' : '<span class="tiny muted">30 seconds</span>')}
  <section class="card">
    <div class="lbl" style="margin-top:0">Reliever puffs today</div>
    <div class="stepper"><button class="round-btn minus" data-act="asthma-puff" data-s="-1" aria-label="One less puff">−</button><div class="v" aria-live="polite">${a.puffs || 0}</div><button class="round-btn" data-act="asthma-puff" data-s="1" aria-label="One more puff">+</button></div>
    <div class="lbl">Symptoms today (wheeze, cough, tight chest, breathless)</div>
    <div class="chips" role="radiogroup" aria-label="Symptoms">${SYMPTOMS.map((n, i) => `<button role="radio" aria-checked="${a.sym === i}" class="chip ${a.sym === i ? 'on' : ''}" data-act="asthma-sym" data-v="${i}">${n}</button>`).join('')}</div>
    <button class="check ${a.night ? 'on' : ''}" data-act="asthma-night" style="margin-top:12px" aria-pressed="${!!a.night}"><span class="box" aria-hidden="true">${a.night ? '✓' : ''}</span><span>Asthma woke me up last night</span></button>
    ${a.sym === 3 ? `<div class="insight small" style="border-left-color:var(--bad);margin-top:12px"><strong>Severe symptoms:</strong> follow your action plan now. If it isn’t helping, get emergency help — call 911.</div>` : ''}
  </section>
  <section class="card">
    <div class="row between"><strong>Last 7 days</strong><span class="tiny muted">${ctl.logged}/7 logged</span></div>
    <div class="wk-dots as-dots">${dots}</div>
    <div class="as-stats">
      <div class="hstat"><strong>${ctl.relieverDays}</strong><span>reliever days</span></div>
      <div class="hstat"><strong>${ctl.symptomDays}</strong><span>symptom days</span></div>
      <div class="hstat"><strong>${ctl.nightDays}</strong><span>night wakings</span></div>
    </div>
    <p class="small" style="margin-top:12px;color:${msg[1]};font-weight:650">${msg[0]}</p>
    <p class="tiny muted" style="margin-top:4px">A common guideline check: symptoms or reliever use on more than 2 days a week, or any night waking, means it’s worth reviewing your treatment.</p>
  </section>` : `
  <section class="card soft" style="--tint:var(--cyan);margin-top:12px">
    <strong>Do you have asthma?</strong>
    <p class="small muted" style="margin-top:4px">Turn on asthma tracking for a 30-second daily check, a weekly control summary, and inhaler reminders in Today’s plan.</p>
    <button class="btn primary" style="margin-top:12px" data-act="asthma-on">${icon('lungs', 18)} Turn on asthma tracking</button>
  </section>`;
  return growHero('var(--cyan)', `${icon('lungs', 14)} Immunity & easy breathing`, 'Breathe easier, get sick less', esc(DISCLAIMER)) + `
  <section class="card red-flags">
    <div class="g-kick" style="--tint:var(--bad)">${icon('bell', 14)} Get emergency help if…</div>
    <ul class="g-list" style="margin-top:12px">${RED_FLAGS.map((t) => listItem('x', esc(t), 'bad')).join('')}</ul>
    <p class="small" style="margin-top:12px;font-weight:650">${esc(EMERGENCY)}</p>
  </section>
  ${asthmaCards}
  ${secH('🌊', 'Breathing exercises')}
  <div class="grid g3 br-grid">${BREATHING.map((b) => `<button class="card routine" data-act="breathe-start" data-b="${b.id}"><span class="r-emoji" aria-hidden="true">${b.ic}</span><strong>${b.n}</strong><span class="tiny muted">${b.mins} min · in ${b.inhale}s, out ${b.exhale}s</span></button>`).join('')}</div>
  ${secH('🛡️', 'Daily immunity habits')}
  <div class="card">${IMMUNITY.map(li).join('')}</div>
  ${secH('📝', 'Asthma basics')}
  <div class="card">${ASTHMA_BASICS.map(li).join('')}</div>
  ${secH('🧭', 'Know your triggers', '<span class="tiny muted">notice which ones affect you</span>')}
  <div class="grid trig-grid">${TRIGGERS.map((x) => `<div class="card trig"><span class="trig-e" aria-hidden="true">${x.ic}</span><strong class="small">${esc(x.t)}</strong><span class="tiny muted">${esc(x.b)}</span></div>`).join('')}</div>
  ${secH('🏃', 'Exercising with asthma')}
  <div class="card"><ul class="g-list">${EXERCISE_TIPS.map((t) => listItem('check', esc(t), 'good')).join('')}</ul>
    <button class="btn sm" style="margin-top:12px" data-act="growtab" data-v="fitness">${icon('dumbbell', 16)} Home workouts</button></div>
  <div class="grid duo">
    <section>${secH('🥗', 'Eat more')}<div class="card"><ul class="g-list">${FOODS.more.map((t) => listItem('check', esc(t), 'good')).join('')}</ul></div></section>
    <section>${secH('🚫', 'Eat less')}<div class="card"><ul class="g-list">${FOODS.less.map((t) => listItem('ban', esc(t), 'bad')).join('')}</ul></div></section>
  </div>
  ${secH('💡', 'Myths vs facts')}
  <div class="card acc">${MYTHS.map((x) => `<details><summary>Myth: ${esc(x.m)}</summary><p class="small"><strong>Fact:</strong> ${esc(x.f)}</p></details>`).join('')}</div>
  <div class="card soft small muted" style="--tint:var(--cyan)">${icon('heart', 16)} ${esc(DISCLAIMER)}${st.asthma ? ` <button class="btn sm ghost" data-act="asthma-off">Turn off asthma tracking</button>` : ''}</div>`;
}
// ---------- Guided breathing exercise ----------
let brTimer = null;
function openBreathingEx(id) {
  const b = breathing(id); if (!b) return;
  const total = b.mins * 60000, start = Date.now(), cycle = (b.inhale + b.hold + b.exhale) * 1000;
  openModal(`<div class="center"><div class="row between"><h2>${esc(b.n)}</h2><button class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <p class="small muted" style="margin-top:8px;text-align:left">${esc(b.d)}</p>
    <div class="breath bx" id="bx" aria-live="polite"><span id="bx-t">Breathe in</span></div>
    <div class="big-num" id="bx-left">${b.mins}:00</div><div class="tiny muted">remaining</div>
    <p class="tiny muted" style="margin-top:16px">Stop if you feel dizzy or more breathless, and use your reliever as your action plan says.</p></div>`, { label: b.n, onClose: () => clearInterval(brTimer) });
  let phase = '';
  const tick = () => {
    const el = $('#bx'); if (!el) { clearInterval(brTimer); return; }
    const t = Date.now() - start, left = Math.max(0, total - t);
    $('#bx-left').textContent = `${Math.floor(left / 60000)}:${pad(Math.floor(left / 1000) % 60)}`;
    if (left <= 0) { clearInterval(brTimer); el.className = 'breath bx'; $('#bx-t').textContent = 'Well done'; toast(`${icon('lungs', 16)} Breathing exercise complete`); buzz(30); return; }
    const c = t % cycle;
    const [p, dur] = c < b.inhale * 1000 ? ['in', b.inhale] : c < (b.inhale + b.hold) * 1000 ? ['hold', b.hold] : ['out', b.exhale];
    if (p !== phase) {
      phase = p;
      el.style.transitionDuration = `${dur}s`;
      el.className = `breath bx ${p === 'out' ? 'out' : 'in'}`;
      $('#bx-t').textContent = p === 'in' ? 'Breathe in' : p === 'hold' ? 'Hold gently' : id === 'pursed' ? 'Out through pursed lips' : 'Breathe out slowly';
      if (p === 'in') buzz(8);
    }
  };
  clearInterval(brTimer); brTimer = setInterval(tick, 100); tick();
}
function growComedy() {
  const c = daily(C.comedy), n = S.jokes.length;
  const ri = COMEDY_RANKS.reduce((a, r, i) => (n >= r[0] ? i : a), 0);
  const next = COMEDY_RANKS[ri + 1];
  const prog = next ? ((n - COMEDY_RANKS[ri][0]) / (next[0] - COMEDY_RANKS[ri][0])) * 100 : 100;
  return growHero('var(--pink)', `${icon('mic', 14)} Comedian rank`, COMEDY_RANKS[ri][1],
      next ? `${n} joke${n === 1 ? '' : 's'} written · ${next[0] - n} more to <strong>${next[1]}</strong>` : `${n} jokes — you’re a headliner.`,
      `<div class="xpbar" style="margin-top:12px"><i style="width:${prog}%;background:linear-gradient(90deg,var(--pink),var(--accent))"></i></div>`) + `
  <form class="card" data-form="addjoke" novalidate>
    <div class="g-kick" style="--tint:var(--pink)">${icon('sparkle', 14)} Today’s technique</div>
    <h3 style="margin:8px 0 4px">${esc(c.t)}</h3><p class="small muted">${esc(c.b)}</p>
    <label class="lbl" for="joke-in">${esc(c.p)}</label><textarea id="joke-in" placeholder="Write your joke here…" maxlength="1000"></textarea>
    <button class="btn primary block" style="margin-top:12px" type="submit">${icon('plus', 18)} Add to my notebook · +10 XP</button></form>
  <div class="card soft" style="--tint:var(--pink)"><div class="g-kick">${icon('smile', 14)} Joke of the day</div><p style="margin-top:8px">${esc(daily(C.jokes))}</p><p class="tiny muted" style="margin-top:8px">Tell one joke to a real person today. Watching faces is how comedians learn.</p></div>
  ${secH('📒', 'My joke notebook', n ? `<span class="pill">${n}</span>` : '')}
  <div class="card">${n ? [...S.jokes].reverse().map((j) => `<div class="tx"><div class="grow"><div style="white-space:pre-wrap">${esc(j.text)}</div><div class="tiny muted">${fmtDate(j.date)}</div></div><button class="icon-btn xs" data-act="deljoke" data-id="${j.id}" aria-label="Delete joke">${icon('x', 14)}</button></div>`).join('') : `<div class="empty"><div class="empty-ic">${icon('mic', 30)}</div>Your first joke is the hardest. It doesn’t have to be good — it has to be written.</div>`}</div>
  ${secH('📚', 'All techniques', `<span class="pill">${C.comedy.length}</span>`)}
  <div class="card acc">${C.comedy.map((x) => `<details><summary>${esc(x.t)}</summary><p class="small">${esc(x.b)}</p><p class="small muted">Practice: ${esc(x.p)}</p></details>`).join('')}</div>`;
}
function growEQ() {
  const l = daily(C.eq, 1);
  const emo = {};
  for (const d of Object.values(S.days)) if (d.evening?.emotion) emo[d.evening.emotion] = (emo[d.evening.emotion] || 0) + 1;
  const total = sum(Object.values(emo)) || 1;
  const refl = Object.entries(S.days).filter(([, d]) => d.evening?.eq?.trim()).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 10);
  return growHero('var(--violet)', `${icon('heart', 14)} Today’s lesson`, esc(l.t), esc(l.b)) + `
  ${secH('🎨', 'Your emotional palette')}
  <div class="card">${Object.keys(emo).length ? Object.entries(emo).sort((a, b) => b[1] - a[1]).map(([e, n]) => `<div class="bar-row"><span class="small bar-lbl">${esc(e)}</span><span class="bar"><i style="width:${(n / total) * 100}%;background:linear-gradient(90deg,var(--violet),var(--pink))"></i></span><span class="small bar-val">${n}</span></div>`).join('') : `<div class="empty"><div class="empty-ic">${icon('palette', 30)}</div>Name your strongest emotion in each evening check-in to see your palette.</div>`}</div>
  ${secH('🪞', 'Recent reflections')}
  <div class="card">${refl.length ? `<ol class="timeline">${refl.map(([k, d]) => `<li><div class="tiny muted">${fmtDate(k)}${d.evening.emotion ? ` · <span class="pill">${esc(d.evening.emotion)}</span>` : ''}</div><div class="small">${esc(d.evening.eq)}</div></li>`).join('')}</ol>` : `<div class="empty"><div class="empty-ic">${icon('pen', 30)}</div>Your EQ reflections from evening check-ins will appear here.</div>`}</div>
  ${secH('📚', 'All lessons', `<span class="pill">${C.eq.length}</span>`)}
  <div class="card acc">${C.eq.map((x) => `<details><summary>${esc(x.t)}</summary><p class="small">${esc(x.b)}</p></details>`).join('')}</div>`;
}
function growGlow() {
  const hyg = lastN(14).map((k) => ({ label: fmtDate(k, { day: 'numeric' }), v: Math.round(hygRatio(S.days[k]) * 100) }));
  const avg14 = Math.round(avg(hyg.map((x) => x.v)));
  const tile = (hid, label) => { const s = habitStreak(hid), m = nextMilestone(s.current); return `<div class="card streak"><div class="streak-ring">${ring((s.current / m) * 100, 'var(--teal)', 58, 5)}<span class="ic" aria-hidden="true">${HABITS.find((h) => h.id === hid).ic}</span></div><div class="n">${s.current}</div><div class="tiny muted">${label}</div></div>`; };
  return growHero('var(--teal)', `${icon('sparkle', 14)} Your glow score`, `${avg14}%`, 'Average hygiene routine completion over the last 14 days.',
      `<div style="margin-top:12px">${barChart(hyg, { color: 'var(--teal)', max: 100, target: 100, fmt: (v) => v + '%', label: 'Hygiene completion, last 14 days' })}</div>`) + `
  <div class="grid">${tile('fastfood', 'days without fast food')}${tile('soda', 'days without soda')}</div>
  <div class="grid duo">
    <section>${secH('✅', 'Do this')}<div class="card"><ul class="g-list">${C.glow.do.map((t) => listItem('check', esc(t), 'good')).join('')}</ul></div></section>
    <section>${secH('🚫', 'Avoid this')}<div class="card"><ul class="g-list">${C.glow.avoid.map((t) => listItem('ban', esc(t), 'bad')).join('')}</ul></div></section>
  </div>
  <div class="card soft small muted" style="--tint:var(--teal)">${icon('settings', 16)} Edit your morning & night routines in Settings.</div>`;
}
function growFreedom() {
  const recent = [...S.sos].reverse().slice(0, 12);
  const won = S.sos.filter((s) => s.result === 'won').length;
  return growHero('var(--good)', `${icon('shield', 14)} Why you’re doing this`, esc(S.profile.why || 'Add your “why” in Settings'), 'This is your anchor when urges hit. Read it out loud.') + `
  <div class="grid g4 streaks">${HABITS.map((h) => {
    const s = habitStreak(h.id), m = nextMilestone(s.current);
    return `<div class="card streak"><div class="streak-ring">${ring((s.current / m) * 100, 'var(--good)', 58, 5)}<span class="ic" aria-hidden="true">${h.ic}</span></div><div class="n">${s.current}</div><div class="tiny muted">${h.name}</div><div class="tiny streak-next">best ${s.best} · next ${m}</div></div>`;
  }).join('')}</div>
  <button class="card urge-cta" data-act="sos"><span class="nu-ic">${icon('wind', 26)}</span><span class="grow"><strong>I have an urge right now</strong><span class="small">Urges peak and pass within minutes. Surf the wave.</span></span>${icon('arrowRight', 18)}</button>
  ${secH('📜', 'Urge log', S.sos.length ? `<span class="pill good">${won} beaten</span>` : '')}
  <div class="card">${recent.length ? recent.map((s) => { const h = HABITS.find((x) => x.id === s.type) || { ic: '🌀', name: 'Other' }; return `<div class="tx"><div class="cat" aria-hidden="true">${h.ic}</div><div class="grow"><div>${h.name}</div><div class="tiny muted">${fmtDate(s.date)} ${s.t || ''}</div></div><span class="pill ${s.result === 'won' ? 'good' : 'bad'}">${s.result === 'won' ? 'Beat it' : 'Slipped'}</span></div>`; }).join('') : `<div class="empty"><div class="empty-ic">${icon('wind', 30)}</div>When an urge hits, tap “Urge?” — every urge you surf shows up here.</div>`}</div>
  <div class="grid duo">
    <div class="card soft" style="--tint:var(--bad)"><div class="g-kick">${icon('dice', 14)} About gambling</div><p class="small" style="margin-top:8px">Gambling apps are engineered to keep you playing. If it feels out of control: block gambling sites and apps, ask your bank to block gambling transactions, use self-exclusion programs, let someone you trust help with money for a while, and contact a local gambling or mental-health helpline. Asking for help is strength.</p></div>
    <div class="card soft" style="--tint:var(--blue)"><div class="g-kick">${icon('phoneOff', 14)} Make social media harder</div><ul class="g-list" style="margin-top:8px">${['Log out after each use', 'Delete apps — use the browser only', 'Turn on grayscale', 'Set app limits in Digital Wellbeing / Screen Time', 'Put Light where your social apps used to be'].map((t) => listItem('check', t)).join('')}</ul></div>
  </div>`;
}
function growJournal() {
  const p = daily(C.prompts);
  return `<form class="card g-hero" style="--tint:var(--blue)" data-form="addjournal" data-p="${esc(p)}" novalidate>
    <div class="g-kick">${icon('pen', 14)} Today’s prompt</div><h2 class="g-title" style="font-size:1.2rem">${esc(p)}</h2>
    <textarea id="journal-in" aria-label="Journal entry" placeholder="Write freely…" style="margin-top:12px"></textarea>
    <button class="btn primary block" style="margin-top:12px" type="submit">${icon('check', 18)} Save entry · +10 XP</button></form>
  ${S.saved.length ? `${secH('🔖', 'Saved from the feed', `<button class="btn sm ghost" data-act="tab" data-tab="feed">Open in feed</button>`)}<div class="card">${[...S.saved].reverse().map((s, i) => `<div class="tx"><div class="grow"><div class="tiny muted">${esc(s.tag)}</div><div class="small">${esc(s.body)}</div></div><button class="icon-btn xs" data-act="delsaved" data-i="${S.saved.length - 1 - i}" aria-label="Remove saved card">${icon('x', 14)}</button></div>`).join('')}</div>` : ''}
  ${secH('📓', 'Entries', S.journal.length ? `<span class="pill">${S.journal.length}</span>` : '')}
  <div class="card">${S.journal.length ? `<ol class="timeline">${[...S.journal].reverse().map((j) => `<li><div class="tiny muted">${fmtDate(j.date)} · ${esc(j.prompt)}</div><div class="small" style="white-space:pre-wrap">${esc(j.text)}</div></li>`).join('')}</ol>` : `<div class="empty"><div class="empty-ic">${icon('bookOpen', 30)}</div>No entries yet. Five honest minutes is all it takes.</div>`}</div>`;
}
function growBadges() {
  const got = BADGES.filter((b) => S.badges[b.id]).length;
  const sorted = [...BADGES].sort((a, b) => (!!S.badges[b.id]) - (!!S.badges[a.id]));
  return growHero('var(--accent)', `${icon('trophy', 14)} Collection`, `${got} of ${BADGES.length} badges`, 'Each badge is worth +50 XP.',
      `<div class="xpbar" style="margin-top:12px"><i style="width:${(got / BADGES.length) * 100}%"></i></div>`) + `
  <div class="grid g3 badges">${sorted.map((b) => `<div class="card badge ${S.badges[b.id] ? '' : 'locked'}"><div class="bic" aria-hidden="true">${b.ic}</div><div class="small"><strong>${b.n}</strong></div><div class="tiny muted">${b.d}</div>${S.badges[b.id] ? `<div class="tiny badge-date">${icon('check', 12)} ${fmtDate(S.badges[b.id])}</div>` : `<div class="tiny badge-lock">${icon('lock', 12)} Locked</div>`}</div>`).join('')}</div>`;
}

// ---------- Modal (accessible: focus trap, Escape, focus restore) ----------
let modalOnClose = null, lastFocus = null;
function openModal(html, { onClose, label = 'Dialog' } = {}) {
  const m = $('#modal');
  if (m.hidden) lastFocus = document.activeElement;
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(label)}" tabindex="-1">${iconize(html)}</div>`;
  m.hidden = false; modalOnClose = onClose || null;
  document.body.classList.add('modal-open');
  $('.sheet', m).focus({ preventScroll: true });
}
function closeModal() {
  const m = $('#modal');
  if (m.hidden) return;
  m.hidden = true; m.innerHTML = '';
  document.body.classList.remove('modal-open');
  const f = modalOnClose; modalOnClose = null;
  if (f) f();
  if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
}
const modalOpen = () => !$('#modal').hidden;

// ---------- Check-in wizards ----------
const FACES = ['😞', '😕', '😐', '🙂', '😄'];
const ENERGY = ['🪫', '😪', '😐', '⚡', '🚀'];
const SLEEPF = ['😵', '🥱', '😐', '😌', '😴'];
const STRESS = ['😌', '🙂', '😐', '😟', '😫'];
const URGE = ['🟢', '🟡', '🟠', '🔴', '🌋'];
const SCALE_WORDS = ['very low', 'low', 'okay', 'good', 'great'];
const TRAITS = ['Disciplined', 'Patient', 'Funny', 'Kind', 'Brave', 'Focused', 'Calm', 'Grateful', 'Honest', 'Confident'];
const EMOTIONS = ['Joy', 'Calm', 'Gratitude', 'Pride', 'Love', 'Excitement', 'Stress', 'Anger', 'Fear', 'Sadness', 'Loneliness', 'Shame', 'Envy', 'Boredom', 'Frustration'];
const IMPROVE = ['Sleep earlier', 'Less social media', 'More water', 'Exercise more', 'No fast food', 'No soda', 'Stay gambling-free', 'Spend less', 'More focused work', 'Tell more jokes', 'Be more patient', 'Better hygiene'];

let wiz = null, wizTimer = null;
const STEPS = {
  morning: () => {
    const w = daily(C.wisdom);
    return [
      { title: `Good morning, ${esc(firstName())} ☀️`, sub: 'Ten minutes to set up a great day. Breathe in. Let\'s go.', fields: [{ type: 'info', html: `<div class="card"><div class="quote">“${esc(w.q)}”</div><div class="quote-a">— ${esc(w.a)}</div></div>` }] },
      { title: 'How did you sleep?', fields: [{ type: 'sleep' }, { type: 'scale', key: 'sleepQ', label: 'Sleep quality', faces: SLEEPF }] },
      { title: 'How are you feeling?', fields: [{ type: 'scale', key: 'mood', label: 'Mood' }, { type: 'scale', key: 'energy', label: 'Energy', faces: ENERGY }] },
      { title: 'Gratitude 🙏', sub: 'Three things you\'re grateful for. This trains your brain to notice the good.', fields: [{ type: 'text', key: 'gratitude', ph: '1. \n2. \n3. ' }] },
      { title: 'Goal focus 🎯', sub: 'Which goal will you move forward today?', fields: [{ type: 'goal' }, { type: 'text', key: 'goalAction', label: 'One concrete action for it today', ph: 'e.g. Apply to 2 jobs · Study 45 minutes · Cook lunch at home', rows: 2 }] },
      { title: 'Top 3 priorities ✅', sub: 'If you only did these three things, today would be a win.', fields: [{ type: 'list3' }] },
      { title: 'Who will you be today?', sub: 'Pick a character trait to practice.', fields: [{ type: 'chips', key: 'intention', opts: TRAITS, label: 'Trait' }, { type: 'text', key: 'intentionText', label: 'How will you show it?', ph: 'e.g. I\'ll pause 6 seconds before reacting when stressed.', rows: 2 }] },
      { title: 'Morning routine 🪥', sub: 'Look sharp, feel sharp.', fields: [{ type: 'check', key: 'hygAM' }] },
      { title: 'Body check 💧', fields: [{ type: 'num', key: 'water', label: 'Glasses of water so far — drink one now!', step: 1, max: 30 }, { type: 'num', key: 'weight', label: `Weight (${S.settings.weightUnit}) — optional`, step: 0.1, max: 400, optional: true }] },
      { title: 'You\'re ready ✨', fields: [{ type: 'summary' }] },
    ];
  },
  evening: () => [
    { title: wiz.k === today() ? `Good evening, ${esc(firstName())} 🌙` : `Catching up: ${fmtDate(wiz.k)} 🕰️`, sub: 'Let\'s close the day with honesty. No judgment — just awareness.', fields: [{ type: 'info', html: `<div class="card small muted">Honest data = better recommendations and a truer projection of your future. Slips are information, not failure.</div>` }] },
    { title: 'Your priorities', sub: 'Tick what you got done.', fields: [{ type: 'review' }] },
    { title: 'Work & body', fields: [{ type: 'num', key: 'deepWork', label: 'Focused work / study (minutes)', step: 15, max: 960 }, { type: 'num', key: 'exercise', label: 'Exercise / walking (minutes)', step: 5, max: 600 }] },
    { title: 'Food & drinks', fields: [{ type: 'num', key: 'water', label: 'Glasses of water today', step: 1, max: 30 }, { type: 'yesno', key: 'fastFood', label: 'Did you eat fast food today?' }, { type: 'yesno', key: 'soda', label: 'Did you drink soft drinks / soda?' }] },
    { title: 'Screens & urges', fields: [{ type: 'num', key: 'socialMin', label: 'Minutes on social media (check Screen Time / Digital Wellbeing)', step: 5, max: 1440 }, { type: 'yesno', key: 'gambled', label: 'Did you gamble today?' }, { type: 'scale', key: 'urges', label: 'How strong were your urges today?', faces: URGE }] },
    { title: 'Money today 💰', sub: 'Log what you spent. 30 seconds of awareness.', fields: [{ type: 'money' }] },
    { title: 'How did today feel?', fields: [{ type: 'scale', key: 'mood', label: 'Mood' }, { type: 'scale', key: 'stress', label: 'Stress', faces: STRESS }] },
    { title: 'Emotional intelligence ❤️', sub: 'Name your strongest emotion today.', fields: [{ type: 'chips', key: 'emotion', opts: EMOTIONS, label: 'Emotion' }, { type: 'text', key: 'eq', label: 'What triggered it? How did you respond? What would your best self do?', rows: 3 }] },
    { title: 'Comedy rep 😂', sub: 'What was the funniest moment today? Or turn something annoying into a joke.', fields: [{ type: 'text', key: 'funny', ph: 'The funniest thing today was…' }, { type: 'toggle', key: 'saveJoke', label: 'Also save it to my joke notebook' }] },
    { title: 'Win & lesson 🏆', fields: [{ type: 'text', key: 'win', label: 'Biggest win today (big or small)', rows: 2 }, { type: 'text', key: 'lesson', label: 'One thing to do better tomorrow', rows: 2 }] },
    { title: 'Night routine 🌙', fields: [{ type: 'check', key: 'hygPM' }] },
    { title: 'Day complete 🌟', fields: [{ type: 'summary' }] },
  ],
  weekly: () => [
    { title: 'Weekly review 🗓️', sub: 'Your week at a glance. Look at it like a coach, not a critic.', fields: [{ type: 'week' }] },
    { title: 'Proudest moment 🏆', fields: [{ type: 'text', key: 'proud', label: 'What are you most proud of this week?', ph: 'Big or small — it counts.' }] },
    { title: 'Goal progress 🎯', sub: 'How far along is each goal? Be honest — this powers your projection.', fields: [{ type: 'goalp' }] },
    { title: 'One thing to improve', sub: 'Pick ONE. Focus beats force.', fields: [{ type: 'chips', key: 'focusHabit', opts: IMPROVE, label: 'Focus for next week' }] },
    { title: 'Your commitment ✍️', fields: [{ type: 'text', key: 'nextWeek', label: 'Next week I will…', ph: 'e.g. Be in bed by 10:30 on weeknights', rows: 2 }] },
    { title: 'Week sealed ✨', fields: [{ type: 'summary' }] },
  ],
};

function openWizard(type, k = today()) {
  const d = day(k), st = S.settings;
  const key = type === 'weekly' ? weekStart(k) : k;
  if (!wiz || wiz.type !== type || wiz.key !== key) {
    let base;
    if (type === 'morning') {
      base = { bed: st.bedTime, wake: st.wakeTime, sleepQ: 0, mood: 0, energy: 0, gratitude: '', goal: '', goalAction: '', priorities: [], intention: '', intentionText: '', weight: '', ...(d.morning || {}) };
      base.priorities = JSON.parse(JSON.stringify(base.priorities || []));
      while (base.priorities.length < 3) base.priorities.push({ t: '', done: false });
    } else if (type === 'evening') {
      base = { socialMin: 0, fastFood: null, soda: null, gambled: null, urges: 0, mood: 0, stress: 0, emotion: '', eq: '', funny: '', saveJoke: true, win: '', lesson: '', ...(d.evening || {}) };
      base.priorities = JSON.parse(JSON.stringify(d.morning?.priorities || []));
    } else {
      base = { proud: '', focusHabit: '', nextWeek: '', ...(S.reviews[key] || {}) };
      base.goals = JSON.parse(JSON.stringify(S.profile.goals));
    }
    Object.assign(base, { water: d.water || 0, exercise: d.exercise || 0, deepWork: d.deepWork || 0, hygAM: { ...d.hygAM }, hygPM: { ...d.hygPM } });
    wiz = { type, k, key, step: 0, draft: base, start: Date.now(), xpBefore: computeXP() };
  }
  wiz.steps = STEPS[type]();
  openModal('<div id="wiz"></div>', { label: `${type} check-in`, onClose: () => { clearInterval(wizTimer); render(); } });
  renderWizard();
  clearInterval(wizTimer);
  wizTimer = setInterval(() => { const t = $('#wiz-timer'); if (t) t.textContent = elapsed(); }, 1000);
}
const elapsed = () => { const s = Math.floor((Date.now() - wiz.start) / 1000); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };

function renderWizard(keepScroll = false) {
  const host = $('#wiz'); if (!host || !wiz) return;
  const sheet = host.closest('.sheet'), scroll = sheet.scrollTop;
  const st = wiz.steps[wiz.step], last = wiz.step === wiz.steps.length - 1;
  if (last) commitWizard();
  host.innerHTML = `
    <div class="wiz-top"><button class="icon-btn" data-act="wiz-close" aria-label="Close (your answers are kept)">${icon('x', 18)}</button>
      <div class="prog" role="progressbar" aria-label="Step ${wiz.step + 1} of ${wiz.steps.length}" aria-valuemin="1" aria-valuemax="${wiz.steps.length}" aria-valuenow="${wiz.step + 1}"><i style="width:${((wiz.step + 1) / wiz.steps.length) * 100}%"></i></div>
      <span class="pill timer" id="wiz-timer" aria-label="Time spent">${elapsed()}</span></div>
    <div class="wiz-body">
      <h2 class="wiz-title" id="wiz-title">${st.title}</h2>${st.sub ? `<div class="muted small" style="margin-bottom:16px">${st.sub}</div>` : '<div style="height:10px"></div>'}
      ${st.fields.map(fieldHTML).join('')}
    </div>
    <div class="wiz-foot">
      ${wiz.step > 0 && !last ? '<button class="btn" data-act="wiz-back">Back</button>' : ''}
      <button class="btn primary" data-act="${last ? 'wiz-done' : 'wiz-next'}">${last ? 'Finish ✨' : wiz.step === wiz.steps.length - 2 ? 'Complete' : 'Next'}</button>
    </div>`;
  sheet.setAttribute('aria-labelledby', 'wiz-title');
  sheet.scrollTop = keepScroll ? scroll : 0;
}

function fieldHTML(f) {
  const D = wiz.draft, st = S.settings;
  const id = 'f-' + (f.key || f.type);
  const lbl = f.label ? `<label class="lbl" for="${id}" id="${id}-l">${f.label}</label>` : '';
  switch (f.type) {
    case 'info': return f.html;
    case 'scale': { const faces = f.faces || FACES; return `<div style="margin-bottom:16px">${f.label ? `<div class="lbl" id="${id}-l">${f.label}</div>` : ''}<div class="scale" role="radiogroup" aria-labelledby="${id}-l">${faces.map((e, i) => `<button role="radio" aria-checked="${D[f.key] === i + 1}" class="${D[f.key] === i + 1 ? 'on' : ''}" data-act="wset" data-k="${f.key}" data-v="${i + 1}" aria-label="${i + 1} of 5, ${SCALE_WORDS[i]}">${e}</button>`).join('')}</div></div>`; }
    case 'sleep': { const h = sleepHours(D); return `<div class="grid"><div><label class="lbl" for="f-bed">Went to bed</label><input type="time" id="f-bed" data-w="bed" value="${D.bed}"></div><div><label class="lbl" for="f-wake">Woke up</label><input type="time" id="f-wake" data-w="wake" value="${D.wake}"></div></div>
      <div class="center" style="margin:12px 0" aria-live="polite"><span class="big-num" id="sleep-h">${h ?? '–'}</span> <span class="muted">hours · goal ${st.sleepTarget}h</span></div>`; }
    case 'text': return `<div style="margin-bottom:12px">${lbl}<textarea id="${id}" ${f.label ? '' : `aria-labelledby="wiz-title"`} data-w="${f.key}" rows="${f.rows || 4}" style="min-height:${(f.rows || 4) * 26}px" placeholder="${esc(f.ph || '')}" maxlength="2000">${esc(D[f.key] || '')}</textarea></div>`;
    case 'num': return `<div style="margin-bottom:16px">${lbl}<div class="stepper"><button class="round-btn minus" data-act="wstep" data-k="${f.key}" data-s="-${f.step}" data-max="${f.max}" aria-label="Decrease">−</button>
      <input type="number" id="${id}" class="v" data-w="${f.key}" data-num="1" value="${D[f.key] === '' || D[f.key] == null ? '' : D[f.key]}" step="${f.step}" min="0" max="${f.max}" inputmode="decimal" ${f.optional ? 'placeholder="—"' : ''}>
      <button class="round-btn" data-act="wstep" data-k="${f.key}" data-s="${f.step}" data-max="${f.max}" aria-label="Increase">+</button></div></div>`;
    case 'yesno': return `<div style="margin-bottom:16px"><div class="lbl" id="${id}-l">${f.label}</div><div class="yesno" role="radiogroup" aria-labelledby="${id}-l"><button role="radio" aria-checked="${D[f.key] === true}" class="y ${D[f.key] === true ? 'on' : ''}" data-act="wset" data-k="${f.key}" data-v="true">Yes</button><button role="radio" aria-checked="${D[f.key] === false}" class="n ${D[f.key] === false ? 'on' : ''}" data-act="wset" data-k="${f.key}" data-v="false">No 💪</button></div></div>`;
    case 'toggle': return `<button class="check ${D[f.key] ? 'on' : ''}" data-act="wtoggle" data-k="${f.key}" aria-pressed="${!!D[f.key]}"><span class="box" aria-hidden="true">${D[f.key] ? '✓' : ''}</span><span>${f.label}</span></button>`;
    case 'chips': return `<div style="margin-bottom:12px"><div class="chips" role="radiogroup" aria-label="${esc(f.label || 'Options')}">${f.opts.map((o) => `<button role="radio" aria-checked="${D[f.key] === o}" class="chip ${D[f.key] === o ? 'on' : ''}" data-act="wset" data-k="${f.key}" data-v="${esc(o)}" data-str="1">${esc(o)}</button>`).join('')}</div></div>`;
    case 'goal': return `<div class="chips" role="radiogroup" aria-label="Goal" style="margin-bottom:8px">${goals().map((g) => `<button role="radio" aria-checked="${D.goal === g.t}" class="chip ${D.goal === g.t ? 'on' : ''}" data-act="wset" data-k="goal" data-v="${esc(g.t)}" data-str="1">🎯 ${esc(g.t)}</button>`).join('') || '<div class="small muted">Add goals in Settings.</div>'}</div>`;
    case 'list3': return D.priorities.slice(0, 3).map((p, i) => `<label class="lbl" for="f-prio${i}">Priority ${i + 1}${i === 0 ? ' — the most important' : ''}</label><input type="text" id="f-prio${i}" data-w="prio" data-i="${i}" value="${esc(p.t)}" maxlength="140" placeholder="${['e.g. Finish the report', 'e.g. 30-min workout', 'e.g. Call mom'][i]}">`).join('');
    case 'review': { const pr = D.priorities.map((p, i) => ({ ...p, i })).filter((p) => p.t?.trim()); return pr.length ? pr.map((p) => `<button class="check ${p.done ? 'on' : ''}" data-act="wprio" data-i="${p.i}" aria-pressed="${!!p.done}"><span class="box" aria-hidden="true">${p.done ? '✓' : ''}</span><span>${esc(p.t)}</span></button>`).join('') : '<div class="card small muted">No priorities were set that morning — that\'s okay. Set them in tomorrow\'s morning check-in.</div>'; }
    case 'check': return st[f.key].map((it) => `<button class="check ${D[f.key][it] ? 'on' : ''}" data-act="wchk" data-k="${f.key}" data-item="${esc(it)}" aria-pressed="${!!D[f.key][it]}"><span class="box" aria-hidden="true">${D[f.key][it] ? '✓' : ''}</span><span>${esc(it)}</span></button>`).join('');
    case 'money': return moneyStepHTML();
    case 'week': return weekStepHTML();
    case 'goalp': return D.goals.map((g, i) => (g.t?.trim() ? `<div style="margin-bottom:16px"><div class="row between"><label class="small" for="f-gp${i}">${esc(g.t)}</label><strong id="gp-v${i}">${g.p}%</strong></div><input type="range" id="f-gp${i}" min="0" max="100" step="5" value="${g.p}" data-w="goalp" data-i="${i}"></div>` : '')).join('') || '<div class="small muted">Add goals in Settings first.</div>';
    case 'summary': return summaryHTML();
  }
  return '';
}
function moneyStepHTML() {
  const list = txOn(wiz.k);
  return `<div class="row"><input type="number" id="w-amt" aria-label="Amount" placeholder="Amount (${esc(S.settings.currency)})" inputmode="decimal" class="grow"><select id="w-cat" aria-label="Category" style="width:auto">${CATS_OUT.map(([id, ic, n]) => `<option value="${id}">${ic} ${n}</option>`).join('')}</select></div>
    <input type="text" id="w-note" aria-label="Note" placeholder="What was it? (optional)" style="margin-top:8px" maxlength="120">
    <button class="btn block" style="margin-top:8px" data-act="wtx">+ Add expense</button>
    <div style="margin-top:12px" aria-live="polite">${list.length ? list.map((t) => { const ci = catInfo(t.cat); return `<div class="tx"><div class="cat" aria-hidden="true">${ico(ci[1], 20)}</div><div class="grow small">${esc(t.note || ci[2])}</div><div class="${t.type === 'in' ? 'amt-in' : 'amt-out'}">${t.type === 'in' ? '+' : '−'}${cur(t.amount)}</div></div>`; }).join('') + `<div class="row between" style="margin-top:8px"><span class="muted small">Spent today</span><strong>${cur(spentOn(wiz.k))}</strong></div>` : '<div class="muted small center">Nothing logged today yet. Spent nothing? Amazing — just tap Next.</div>'}</div>`;
}
/** Habits in the weekly review: planned vs done for each, Monday to today. */
function weekHabitsHTML(k) {
  const rows = habitWeek(weekStart(k), k);
  if (!rows.length) return '';
  return `<div class="card hb-review" style="margin-top:12px"><div class="row between"><strong class="small">${icon('checkCircle', 15)} Habits this week</strong><span class="tiny muted">done / planned</span></div>
    ${rows.map(({ h, due, done }) => `<div class="bar-row"><span class="small bar-lbl">${ico(h.ic, 16)} ${esc(h.name)}</span><span class="bar"><i style="width:${(done / due) * 100}%;background:${done === due ? 'var(--good)' : done / due >= 0.6 ? 'var(--accent)' : 'var(--bad)'}"></i></span><span class="small bar-val">${done}/${due}</span></div>`).join('')}</div>`;
}
function weekStepHTML() {
  const w = weekSummary(wiz.k);
  if (!w.tracked) return '<div class="card small muted">No check-ins this week yet — that\'s okay. The review still helps you aim next week.</div>' + weekHabitsHTML(wiz.k);
  const stat = (ic, v, l) => `<div class="card streak"><div class="ic" aria-hidden="true">${ic}</div><div class="n" style="font-size:1.3rem">${v}</div><div class="tiny muted">${l}</div></div>`;
  const slips = HABITS.filter((h) => w.slips[h.id]).map((h) => `${h.ic} ${h.name}: ${w.slips[h.id]} day${w.slips[h.id] === 1 ? '' : 's'}`);
  return `<div class="card hero">${ring(w.avg, 'var(--gold)', 84, 8, w.avg, 'Average life score this week')}<div><strong>Average Life Score</strong><div class="small muted">${w.tracked}/7 days tracked</div>${w.prevAvg != null ? `<div class="small">${trendTag(w.avg - w.prevAvg)} vs last week</div>` : ''}</div></div>
    <div class="grid g3" style="margin-top:12px">${stat('😴', w.sleep != null ? w.sleep + 'h' : '–', 'avg sleep')}${stat('💧', w.water, 'glasses/day')}${stat('🏃', w.exercise, 'min exercise')}${stat('⏱️', w.focus, 'min focused')}${stat('💸', cur(Math.round(w.spent)), 'spent')}${stat('😂', w.jokes, 'jokes')}</div>
    ${w.best ? `<div class="insight small" style="margin-top:12px;border-left-color:var(--gold)">⭐ Best day: <strong>${fmtDate(w.best.k)}</strong> (score ${w.best.s.overall}). What made it great? Do more of that.</div>` : ''}
    ${slips.length ? `<div class="insight small" style="border-left-color:var(--bad)">${slips.join(' · ')}</div>` : '<div class="insight small" style="border-left-color:var(--good)">🛡️ Zero slips this week. That\'s discipline.</div>'}
    ${weekHabitsHTML(wiz.k)}
    ${w.wins.length ? `<div class="card small" style="margin-top:12px"><div class="tiny muted">Your wins this week</div>${w.wins.map((x) => `<div>🏆 ${esc(x)}</div>`).join('')}</div>` : ''}`;
}
function summaryHTML() {
  const k = wiz.k, d = S.days[k];
  const gained = computeXP() - wiz.xpBefore;
  const head = (ic, extra = '') => `<div class="center" style="margin:12px 0"><div style="font-size:3rem" aria-hidden="true">${ic}</div><div class="pill gold">+${gained} XP</div><div class="small muted" style="margin-top:8px">${extra || `Finished in ${elapsed()}`}</div></div>`;
  if (wiz.type === 'morning') {
    const pr = (d.morning?.priorities || []).filter((p) => p.t?.trim());
    return head('🌅') + `<div class="card stack">${d.morning.goal ? `<div><div class="tiny muted">Goal focus</div><strong>${esc(d.morning.goal)}</strong>${d.morning.goalAction ? `<div class="small">→ ${esc(d.morning.goalAction)}</div>` : ''}</div>` : ''}
        ${pr.length ? `<div><div class="tiny muted">Top priorities</div>${pr.map((p, i) => `<div>${i + 1}. ${esc(p.t)}</div>`).join('')}</div>` : ''}
        ${d.morning.intention ? `<div><div class="tiny muted">Today I practice</div><strong>${esc(d.morning.intention)}</strong></div>` : ''}
        <div><div class="tiny muted">Avoid today</div><div class="small">📵 Mindless scrolling · 🍔 Fast food · 🥤 Soda · 🎲 Gambling</div></div>
        <div><div class="tiny muted">Today's laugh</div><div class="small">${esc(daily(C.jokes))}</div></div></div>
      <button class="btn block" style="margin-top:12px" data-act="focus-from-wiz">⏱️ Start a focus session on priority #1</button>`;
  }
  if (wiz.type === 'weekly') {
    const r = S.reviews[wiz.key];
    return head('🗓️', 'Review saved') + `<div class="card stack">${r.focusHabit ? `<div><div class="tiny muted">Next week's focus</div><strong>${esc(r.focusHabit)}</strong></div>` : ''}${r.nextWeek ? `<div><div class="tiny muted">Commitment</div>${esc(r.nextWeek)}</div>` : ''}<div class="small muted">You'll see your commitment on the Today screen all week.</div></div>`;
  }
  const s = scores(k) || {};
  return head('🌟', `Life score ${k === today() ? 'today' : 'that day'}: <strong style="color:var(--gold)">${s.overall ?? '–'}</strong>`) +
    `<div class="grid g3">${DOMAINS.map((dm) => `<div class="card ring-card">${ring(s[dm.id] || 0, dm.color, 54, 6, s[dm.id] ?? 0)}<div class="tiny">${ico(dm.ic, 14)} ${dm.name}</div></div>`).join('')}</div>
    <div class="card small" style="margin-top:12px">${HABITS.map((h) => `${h.ic} ${habitStreak(h.id).current}d`).join(' · ')} <span class="muted">— freedom streaks</span></div>
    ${chestReady(k) && k === today() ? '<div class="card small center">🎁 You unlocked today\'s reward chest — open it on the Today screen!</div>' : ''}
    <div class="card small muted">Sleep well. Phone away from the bed. See you in the morning ☀️</div>`;
}
function commitWizard() {
  const D = wiz.draft;
  if (wiz.type === 'weekly') {
    S.reviews[wiz.key] = { at: Date.now(), proud: D.proud, focusHabit: D.focusHabit, nextWeek: D.nextWeek, avg: weekSummary(wiz.k).avg };
    S.profile.goals = D.goals.map((g) => ({ t: g.t, p: clamp(+g.p || 0) }));
    persist();
    return;
  }
  const d = day(wiz.k);
  d.water = +D.water || 0; d.exercise = +D.exercise || 0; d.deepWork = +D.deepWork || 0;
  d.hygAM = { ...D.hygAM }; d.hygPM = { ...D.hygPM };
  if (wiz.type === 'morning') {
    d.morning = { done: true, at: Date.now(), bed: D.bed, wake: D.wake, sleepQ: D.sleepQ, mood: D.mood, energy: D.energy, gratitude: D.gratitude,
      goal: D.goal, goalAction: D.goalAction, priorities: D.priorities.map((p) => ({ t: (p.t || '').trim(), done: !!p.done })),
      intention: D.intention, intentionText: D.intentionText, weight: D.weight === '' || D.weight == null ? null : +D.weight || null };
  } else {
    if (d.morning) d.morning.priorities = D.priorities;
    const prev = d.evening || {};
    d.evening = { done: true, at: Date.now(), fastFood: !!D.fastFood, soda: !!D.soda, gambled: !!D.gambled, socialMin: +D.socialMin || 0, urges: D.urges,
      mood: D.mood, stress: D.stress, emotion: D.emotion, eq: D.eq, funny: D.funny, win: D.win, lesson: D.lesson, saveJoke: D.saveJoke, jokeId: prev.jokeId || null };
    const joke = S.jokes.find((j) => j.id === d.evening.jokeId);
    if (D.saveJoke && D.funny?.trim()) {
      if (joke) joke.text = D.funny.trim();
      else { const id = uid(); S.jokes.push({ id, date: wiz.k, text: D.funny.trim() }); d.evening.jokeId = id; }
    }
  }
  persist();
}

// ---------- Focus timer (survives reloads: stored as start + duration) ----------
const timerLeftMs = () => (S.timer ? Math.max(0, S.timer.start + S.timer.dur - Date.now()) : 0);
const timerLeftText = () => { const s = Math.ceil(timerLeftMs() / 1000); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
const readyBtn = (r) => { const on = !!UI.foReady[r.id]; return `<button type="button" class="check ${on ? 'on' : ''}" data-act="fo-ready" data-v="${r.id}" aria-pressed="${on}"><span class="box" aria-hidden="true">${on ? '✓' : ''}</span><span class="grow"><span class="small" style="font-weight:650">${r.t}</span><br><span class="tiny muted">${r.s}</span></span></button>`; };
function openFocus(label, mins) {
  if (S.timer) { renderFocusRunning(); return; }
  const pr = S.days[today()]?.morning?.priorities?.find((p) => p.t?.trim() && !p.done);
  const def = label || planForToday() || pr?.t || S.days[today()]?.morning?.goalAction || '';
  const lens = [...new Set([15, ...DURATIONS, ...(mins ? [mins] : [])])].sort((a, b) => a - b), pick = mins || DEFAULT_DURATION;
  openModal(`<div class="row between"><h2>⏱️ Deep work block</h2><button class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <p class="small muted">One hard task, full attention. When the timer ends, your minutes are logged automatically.</p>
    <label class="lbl" for="fo-label">What will you focus on?</label><input type="text" id="fo-label" value="${esc(def)}" placeholder="e.g. Finish the report" maxlength="80">
    <div class="lbl">Before you start</div>
    <div id="fo-ready">${READY_STEPS.map(readyBtn).join('')}</div>
    <div class="lbl">Length · tap to start</div>
    <div class="grid g4">${lens.map((m) => `<button class="btn ${m === pick ? 'primary' : ''}" data-act="focus-start" data-v="${m}">${m} min</button>`).join('')}</div>
    <div class="tiny muted center" style="margin-top:12px">${S.focusLog.length} sessions completed so far</div>`, { label: 'Deep work block', onClose: render });
}
function renderFocusRunning() {
  const t = S.timer, total = t.dur;
  openModal(`<div class="row between"><h2>⏱️ ${esc(t.label || 'Deep work')}</h2><button class="icon-btn" data-act="modal-close" aria-label="Minimize timer">–</button></div>
    <div class="focus-ring" id="focus-ring">${ring(100 - (timerLeftMs() / total) * 100, 'var(--gold)', 220, 12)}<div class="focus-time" data-timer-text aria-live="off">${timerLeftText()}</div></div>
    <div class="quote small center" style="margin:8px 0 8px">“${esc(daily(C.wisdom, 7).q)}”</div>
    <div class="tiny muted center" style="margin-bottom:16px">Phone away. If a thought pulls at you, write it down and come back to the task.</div>
    <div class="grid"><button class="btn" data-act="focus-cancel">Cancel</button><button class="btn primary" data-act="focus-stop">Stop & log</button></div>
    <div class="tiny muted center" style="margin-top:12px">You can close this — the timer keeps running.</div>`, { label: 'Focus timer running', onClose: render });
}
function finishFocus(full) {
  const t = S.timer; if (!t) return;
  const mins = full ? Math.round(t.dur / 60000) : Math.floor((Date.now() - t.start) / 60000);
  S.timer = null;
  const k = today();
  if (mins >= 1) { const d = day(k); d.deepWork = (d.deepWork || 0) + mins; S.focusLog.push({ date: k, mins, label: t.label, full, ...(t.ready != null ? { ready: t.ready } : {}) }); }
  persist();
  document.title = 'Light';
  if (modalOpen() && $('#focus-ring')) closeModal(); else render();
  if (full) { burst(); buzz([80, 60, 80]); toast(`⏱️ Focus complete! ${mins} min logged · +5 XP`); notify('Focus session complete ✨', `${mins} minutes on "${t.label || 'deep work'}". Take a 5-minute break.`); }
  else toast(mins >= 1 ? `Logged ${mins} focused minute${mins === 1 ? '' : 's'}.` : 'Session ended (under a minute — not logged).');
}
setInterval(() => {
  if (!S.timer) return;
  const txt = timerLeftText();
  $$('[data-timer-text]').forEach((e) => { e.textContent = txt; });
  const arc = $('#focus-ring .ring-arc');
  if (arc) { const c = +arc.getAttribute('stroke-dasharray'); arc.setAttribute('stroke-dashoffset', c * (timerLeftMs() / S.timer.dur)); }
  document.title = `⏱ ${txt} · Light`;
  if (timerLeftMs() <= 0) finishFocus(true);
}, 1000);

/** Exercise demo: animated, or (with "reduce motion" on) the key poses side by side. */
function figureDemo(id, name) {
  const label = `${esc(name)} demonstration`;
  if (!reducedMotion()) return figureSVG(id, { label });
  return `<div class="fig-steps" role="img" aria-label="${label}">${Array.from({ length: poseCount(id) }, (_, i) => figureSVG(id, { still: true, pose: i })).join(`<span class="fig-arrow" aria-hidden="true">${icon('arrowRight', 16)}</span>`)}</div>`;
}
// ---------- Guided home workout (interval timer with voice cues) ----------
let wp = null, wpTimer = null;
function speak(text) {
  if (!wp?.voice || !text || !('speechSynthesis' in window)) return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 1.05; speechSynthesis.speak(u); } catch { /* unsupported */ }
}
const wpLeft = () => (wp.paused ? wp.left : Math.max(0, wp.endsAt - Date.now()));
function openWorkout(id) {
  const w = workout(id); if (!w) return;
  const level = S.settings.fitLevel || 'beginner';
  const steps = workoutSteps(w, level);
  wp = { w, level, steps, i: 0, endsAt: Date.now() + steps[0].secs * 1000, paused: false, left: 0, start: Date.now(), voice: S.settings.fitVoice !== false, done: null, cue: false };
  openModal('<div id="wp"></div>', { label: `${w.n} workout`, onClose: () => { clearInterval(wpTimer); try { speechSynthesis.cancel(); } catch { /* */ } wp = null; render(); } });
  renderWP();
  speak(`${w.n}. Get ready: ${exercise(steps[0].ex).n}`);
  clearInterval(wpTimer); wpTimer = setInterval(tickWP, 250);
}
function renderWP() {
  const host = $('#wp'); if (!host || !wp) return;
  if (wp.done) {
    host.innerHTML = `<div class="center wp-done"><div class="empty-ic" style="width:84px;height:84px">${icon('trophy', 44)}</div>
      <h2>${wp.done.full ? 'Workout complete!' : 'Workout saved'}</h2>
      <p class="muted">${esc(wp.w.n)} · ${wp.done.mins} min added to today${wp.done.full ? ' · +25 XP' : ''}</p>
      <p class="small" style="margin:16px 0">${wp.done.full ? 'Drink a glass of water and stretch for a minute. Your future self says thanks.' : 'Every minute counts. Finish the full routine next time for bonus XP.'}</p>
      <button class="btn primary block" data-act="modal-close">Done</button></div>`;
    return;
  }
  const st = wp.steps[wp.i], ex = exercise(st.ex), L = levelInfo(wp.level);
  const works = wp.steps.filter((x) => x.phase === 'work').length;
  const workIdx = wp.steps.slice(0, wp.i + 1).filter((x) => x.phase === 'work').length;
  const next = wp.steps.slice(wp.i + 1).find((x) => x.phase === 'work');
  const phase = { prep: 'Get ready', work: 'Go!', rest: 'Rest' }[st.phase];
  host.innerHTML = `<div class="row between">
      <div><div class="tiny muted">${esc(wp.w.n)} · ${L.n}</div><strong>Round ${st.round}/${wp.w.rounds} · move ${Math.max(workIdx, 1)}/${works}</strong></div>
      <div class="row"><button class="icon-btn" data-act="wp-voice" aria-label="${wp.voice ? 'Mute voice cues' : 'Turn on voice cues'}">${icon(wp.voice ? 'bell' : 'bellOff', 18)}</button><button class="icon-btn" data-act="wp-end" aria-label="End workout">${icon('x', 18)}</button></div></div>
    <div class="prog" style="margin:12px 0 8px"><i style="width:${(wp.i / wp.steps.length) * 100}%"></i></div>
    <div class="wp-phase ${st.phase}">${phase}</div>
    <div class="wp-name">${st.phase === 'rest' ? '<span class="muted">Next:</span> ' : ''}${esc(ex.n)}</div>
    <div class="wp-stage ${hasFigure(st.ex) ? 'has-fig' : ''}">${hasFigure(st.ex) ? `<div class="wp-fig">${figureDemo(st.ex, ex.n)}</div>` : ''}<div class="focus-ring wp-ring ${st.phase}" id="wp-ring">${ring(100, 'var(--wp-c)', 200, 12)}<div class="focus-time" id="wp-time" aria-live="off">${Math.ceil(wpLeft() / 1000)}</div></div></div>
    <ol class="how small">${ex.how.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
    <p class="tiny muted tip">${icon('bulb', 12)} ${esc(ex.tip)}</p>
    ${next && st.phase === 'work' ? `<div class="wp-next tiny">Up next: <strong>${esc(exercise(next.ex).n)}</strong></div>` : ''}
    <div class="grid" style="margin-top:16px"><button class="btn" data-act="wp-pause">${icon(wp.paused ? 'play' : 'pause', 18)} ${wp.paused ? 'Resume' : 'Pause'}</button><button class="btn primary" data-act="wp-skip">${icon('skip', 18)} Skip</button></div>`;
  updateWP();
  animateFigures();
}
function updateWP() {
  const st = wp.steps[wp.i], left = wpLeft();
  const t = $('#wp-time'); if (t) t.textContent = Math.ceil(left / 1000);
  const arc = $('#wp-ring .ring-arc');
  if (arc) { const c = +arc.getAttribute('stroke-dasharray'); arc.setAttribute('stroke-dashoffset', c * (1 - left / (st.secs * 1000))); }
}
function tickWP() {
  if (!wp || wp.done || wp.paused) return;
  const left = wpLeft();
  updateWP();
  if (left <= 3000 && !wp.cue) { wp.cue = true; buzz(15); }
  if (left <= 0) advanceWP();
}
function advanceWP() {
  wp.i++; wp.cue = false;
  if (wp.i >= wp.steps.length) { finishWP(true); return; }
  const st = wp.steps[wp.i];
  wp.endsAt = Date.now() + st.secs * 1000; wp.paused = false;
  buzz([40, 30, 40]);
  renderWP();
  speak(st.phase === 'rest' ? `Rest. Next up: ${exercise(st.ex).n}` : exercise(st.ex).n);
}
function finishWP(full) {
  const mins = Math.max(1, Math.round((Date.now() - wp.start) / 60000));
  S.workouts.push({ id: wp.w.id, date: today(), mins, level: wp.level, ...(full ? {} : { partial: true }) });
  const d = day(); d.exercise = (d.exercise || 0) + mins;
  persist();
  wp.done = { mins, full };
  clearInterval(wpTimer);
  if (full) { speak('Workout complete. Great job!'); burst(); buzz([60, 40, 60, 40, 120]); }
  renderWP();
}

// ---------- Urge surfing ----------
let sosTimer = null, sosType = null;
function openSOS() { sosType = null; openModal('<div id="sos-body"></div>', { label: 'Urge help', onClose: () => clearInterval(sosTimer) }); renderSOS(0); }
function renderSOS(stage) {
  const b = $('#sos-body'); if (!b) return;
  clearInterval(sosTimer);
  if (stage === 0) {
    b.innerHTML = `<div class="row between"><h2>🌊 Surf the urge</h2><button class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
      <p class="muted small">You opened this instead of giving in. That already counts. What's pulling at you?</p>
      <div class="grid">${[...HABITS, { id: 'other', name: 'Something else', ic: '🌀' }].map((h) => `<button class="card center" data-act="sos-type" data-v="${h.id}"><div style="font-size:2rem" aria-hidden="true">${h.ic}</div><div class="small">${h.name}</div></button>`).join('')}</div>`;
    return;
  }
  const alts = C.alternatives[sosType] || C.alternatives.other;
  const s = HABITS.find((h) => h.id === sosType);
  let left = 90;
  b.innerHTML = `<div class="row between"><h2>Breathe with the circle</h2><button class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <p class="muted small">Urges rise, peak and fall like a wave — usually within minutes. You don't have to act. Just watch it pass.</p>
    <div class="breath" id="breath" aria-live="polite">Breathe in</div>
    <div class="center"><span class="big-num" id="sos-left">${left}</span><span class="muted"> sec</span></div>
    ${s ? `<div class="card center small" style="margin-top:12px">Current streak: <strong>${habitStreak(s.id).current} days</strong> free of ${s.name.toLowerCase()}. Protect it.</div>` : ''}
    <div class="card"><div class="tiny muted">Remember why</div><div class="small">${esc(S.profile.why || goals().map((g) => g.t).join(' · '))}</div></div>
    <div class="card"><div class="tiny muted" style="margin-bottom:8px">Do this instead</div>${alts.map((a) => `<div class="small" style="padding:3px 0">• ${esc(a)}</div>`).join('')}</div>
    <div class="grid" style="margin-top:16px"><button class="btn" data-act="sos-slip">I slipped</button><button class="btn primary" data-act="sos-won">I beat it 💪</button></div>`;
  let phase = 0, tick = 0;
  const br = $('#breath');
  const cycle = () => { phase = (phase + 1) % 2; br.className = 'breath ' + (phase ? 'in' : 'out'); br.textContent = phase ? 'Breathe in' : 'Breathe out'; };
  setTimeout(cycle, 50);
  sosTimer = setInterval(() => {
    left = Math.max(0, left - 1); tick++;
    const el = $('#sos-left'); if (el) el.textContent = left;
    if ((phase === 1 && tick % 10 === 4) || (phase === 0 && tick % 10 === 0)) cycle();
    if (left === 0) { clearInterval(sosTimer); if (el) el.parentElement.innerHTML = '<strong style="color:var(--good)">The wave has passed. You did it.</strong>'; buzz(40); }
  }, 1000);
}
function logSOS(result) {
  const t = new Date();
  S.sos.push({ date: today(), t: `${pad(t.getHours())}:${pad(t.getMinutes())}`, type: sosType || 'other', result });
  persist(); closeModal();
  if (result === 'won') { toast('💪 Urge defeated! +20 XP'); burst(); buzz([30, 40, 30]); }
  else toast('Logged. One slip doesn\'t erase your progress — the next choice is a fresh start. ❤️', { ms: 5000 });
}

// ---------- Other modals ----------
function openChest() {
  if (!chestReady()) return;
  const r = rollChest();
  S.chests[today()] = r;
  persist();
  const tierTxt = { common: 'Common', rare: '✨ Rare', legendary: '🌟 LEGENDARY' }[r.tier];
  openModal(`<div class="center chest-open"><div class="chest-big" aria-hidden="true">🎁</div><div class="pill gold" style="margin:12px 0">${tierTxt} reward</div>
    <h2>+${r.xp} XP</h2><div class="card" style="margin-top:16px;text-align:left">${esc(r.item)}</div>
    <p class="small muted">Come back tomorrow — complete both check-ins to open another chest.</p>
    <button class="btn primary block" data-act="modal-close">Awesome</button></div>`, { label: 'Daily reward', onClose: render });
  burst(); buzz([40, 50, 40, 50, 80]);
  if (r.tier !== 'common') setTimeout(() => burst(), 350);
}
function quickNum(key, title, step) {
  const d = day();
  openModal(`<div class="row between"><h2>${title}</h2><button class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <div class="stepper" style="margin:20px 0"><button class="round-btn minus" data-act="qn" data-s="-${step}" aria-label="Decrease">−</button><input type="number" id="qn-v" class="v" aria-label="Minutes" value="${d[key] || 0}" min="0" inputmode="numeric"><button class="round-btn" data-act="qn" data-s="${step}" aria-label="Increase">+</button></div>
    <div class="chips" style="margin-bottom:16px">${[10, 20, 30, 45, 60, 90].map((m) => `<button class="chip" data-act="qn-set" data-v="${m}">${m} min</button>`).join('')}</div>
    <button class="btn primary block" data-act="qn-save" data-k="${key}">Save</button>`, { label: title, onClose: render });
}
let installEvt = null;
/** Settings switch for simple mode. On = every page and card; off (the default) = only the everyday essentials. */
function moreFeaturesBtn() {
  const on = !simple();
  return `<button type="button" class="check ${on ? 'on' : ''}" data-act="set-simple" aria-pressed="${on}"><span class="box" aria-hidden="true">${on ? '✓' : ''}</span><span class="grow"><span class="small" style="font-weight:650">Show more features</span><br><span class="tiny muted">Time, Feed, Me, Grow, levels, quests, guides and charts. Leave it off to keep Light simple. Nothing is deleted either way.</span></span></button>`;
}
function openSettings() {
  const st = S.settings, p = S.profile, bk = backupInfo();
  openModal(`<div class="row between"><h2>⚙️ Settings</h2><button class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <div class="sec" style="margin-top:16px"><h2>🎨 Appearance</h2><span class="tiny muted">changes apply instantly</span></div>
    <div class="card stack">
      ${moreFeaturesBtn()}
      <div><div class="lbl" data-i18n-skip>Language · Wika</div>${langSeg()}</div>
      <div class="seg" role="radiogroup" aria-label="Theme">${[['auto', 'contrast', 'Auto'], ['dark', 'moon', 'Dark'], ['light', 'sun', 'Light']].map(([v, ic, n]) => `<button type="button" role="radio" aria-checked="${st.theme === v}" class="${st.theme === v ? 'on' : ''}" data-act="set-theme" data-v="${v}">${icon(ic, 16)}${n}</button>`).join('')}</div>
      <div class="swatches" role="radiogroup" aria-label="Accent color">${ACCENTS.map(([v, n]) => `<button type="button" role="radio" aria-checked="${st.accent === v}" class="swatch ${st.accent === v ? 'on' : ''}" data-act="set-accent" data-v="${v}" data-accent-preview="${v}"><i aria-hidden="true"></i><span>${n}</span></button>`).join('')}</div>
    </div>
    <div class="sec"><h2>👤 You & your goals</h2></div>
    <form data-form="settings" novalidate>
    <label class="lbl" for="s-name">Name</label><input type="text" id="s-name" value="${esc(p.name)}" maxlength="40">
    <div class="lbl">Goals</div>${[0, 1, 2].map((i) => `<input type="text" id="s-g${i}" aria-label="Goal ${i + 1}" value="${esc(p.goals[i]?.t || '')}" style="margin-bottom:8px" placeholder="Goal ${i + 1}" maxlength="100">`).join('')}
    <label class="lbl" for="s-why">Your why</label><textarea id="s-why" maxlength="600">${esc(p.why || '')}</textarea>
    <div class="grid">
      <div><label class="lbl" for="s-cur">Currency</label><input type="text" id="s-cur" value="${esc(st.currency)}" maxlength="4"></div>
      <div><label class="lbl" for="s-budget">Monthly budget</label><input type="number" id="s-budget" value="${st.budget}" min="0"></div>
      <div><label class="lbl" for="s-sname">Savings goal name</label><input type="text" id="s-sname" value="${esc(st.savingsName)}" maxlength="40"></div>
      <div><label class="lbl" for="s-sgoal">Savings goal amount</label><input type="number" id="s-sgoal" value="${st.savingsGoal || ''}" min="0" placeholder="e.g. 50000"></div>
      <div><label class="lbl" for="s-water">Water goal (glasses)</label><input type="number" id="s-water" value="${st.waterTarget}" min="1" max="30"></div>
      <div><label class="lbl" for="s-sleep">Sleep goal (hours)</label><input type="number" id="s-sleep" value="${st.sleepTarget}" min="4" max="12" step="0.5"></div>
      <div><label class="lbl" for="s-bed">Target bedtime</label><input type="time" id="s-bed" value="${st.bedTime}"></div>
      <div><label class="lbl" for="s-wake">Target wake time</label><input type="time" id="s-wake" value="${st.wakeTime}"></div>
      <div><label class="lbl" for="s-deep">Deep work goal (min/day)</label><input type="number" id="s-deep" value="${deepGoal()}" min="5" max="600" step="5"></div>
      <div><label class="lbl" for="s-shut">Workday shutdown time</label><input type="time" id="s-shut" value="${shutdownTime()}"></div>
    </div>
    <details class="set-more"><summary class="lbl">More settings</summary>
    <div class="grid">
      <div><label class="lbl" for="s-social">Social media limit (min/day)</label><input type="number" id="s-social" value="${st.socialLimit}" min="0"></div>
      <div><label class="lbl" for="s-wu">Weight unit</label><select id="s-wu"><option ${st.weightUnit === 'kg' ? 'selected' : ''}>kg</option><option ${st.weightUnit === 'lb' ? 'selected' : ''}>lb</option></select></div>
    </div>
    <label class="lbl" for="s-am">Morning routine (one per line)</label><textarea id="s-am">${esc(st.hygAM.join('\n'))}</textarea>
    <label class="lbl" for="s-pm">Night routine (one per line)</label><textarea id="s-pm">${esc(st.hygPM.join('\n'))}</textarea>
    <label class="check" style="margin-top:12px"><input type="checkbox" id="s-haptics" ${st.haptics ? 'checked' : ''} class="sr-only"><span class="box" aria-hidden="true"></span><span>Vibration feedback (Android)</span></label>
    </details>
    <button class="btn primary block" style="margin-top:16px" type="submit">Save settings</button>
    </form>
    <div class="sec"><h2>🔔 Reminders</h2></div>
    <div class="card small stack">
      <div class="muted">Add daily check-in reminders (${st.wakeTime} + 15 min and ${st.bedTime} − 1 h) and a Sunday weekly review to your phone's calendar. Works with Google Calendar, Apple Calendar and Outlook.</div>
      <button class="btn block" data-act="ics">📅 Add reminders to my calendar</button>
      <button class="btn block" data-act="tab" data-tab="calendar">🗓️ Google Calendar sync${connected() ? ' (connected)' : ''}</button>
      ${'Notification' in window && Notification.permission !== 'granted' ? '<button class="btn block" data-act="notif">🔔 Allow focus-timer notifications</button>' : ''}
    </div>
    <div class="sec"><h2>📱 Install & backup</h2></div>
    <div class="card small stack">
      ${installEvt ? '<button class="btn block" data-act="install">⬇️ Install Light as an app</button>' : '<div class="muted"><strong>Install:</strong> Android/Chrome: ⋮ → “Install app”. iPhone: Safari → Share → “Add to Home Screen”. Laptop: install icon in the address bar.</div>'}
      <div class="muted">Your data lives only on this device. Export a backup regularly, and use Import to move it to another device.</div>
      <div class="grid"><button class="btn" data-act="export">Export backup</button><button class="btn" data-act="import">Import backup</button></div>
      <input type="file" id="import-file" accept="application/json,.json" class="hide">
      ${bk?.data ? `<button class="btn ghost" data-act="restore-auto">↩️ Restore automatic snapshot (${fmtDate(bk.date)})</button>` : ''}
      <button class="btn danger ghost" data-act="reset">Erase all data</button>
      <button class="btn ghost" data-act="check-update">${icon('refresh', 15)} Check for updates</button>
      <div class="tiny muted center">Light v${APP_VERSION} · ${Object.keys(S.days).length} days tracked</div>
    </div>`, { label: 'Settings', onClose: render });
}
function download(name, text, type) {
  if (native()?.saveFile) { if (!native().saveFile(name, text, type)) toast('Could not save the file'); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- Actions ----------
function markRadio(act, el) { $$(`[data-act="${act}"]`).forEach((b) => { b.classList.toggle('on', b === el); b.setAttribute('aria-checked', b === el); }); }
function addCelebrate(el, msg) { burst(el); buzz(); toast(msg); }
function removeWithUndo(arr, idx, label) {
  const [item] = arr.splice(idx, 1);
  persist(); render();
  toast(`${label} deleted`, { undo: () => { arr.splice(idx, 0, item); persist(); render(); } });
}
const A = {
  tab: (el) => { closeModal(); go(el.dataset.tab); },
  'more-tabs': () => openMoreTabs(),
  'voice-open': () => openVoice(),
  'voice-mic': () => {
    if (isListening()) { stopListening(); return; }
    const ta = $('#v-text'), base = ta?.value.trim() || '', st = $('#v-status'), mic = $('#v-mic');
    mic?.classList.add('live'); mic?.setAttribute('aria-label', 'Stop'); if (st) st.textContent = 'Listening… speak now.';
    buzz(10);
    listen(S.settings.lang, {
      onText: (t) => setVoiceText(base ? `${base}. ${t}` : t),
      onEnd: (err) => {
        const m = $('#v-mic'); m?.classList.remove('live'); m?.setAttribute('aria-label', 'Start talking');
        const s2 = $('#v-status'); if (s2) s2.textContent = err ? VOICE_ERR[err] || VOICE_ERR.unsupported : voiceHint();
      },
    });
  },
  'voice-pack': async (el) => {
    el.disabled = true; el.textContent = 'Downloading…';
    const ok = await installOnDevice(S.settings.lang);
    const box = $('#v-pack'); if (box) box.innerHTML = `<div class="tiny muted" style="margin-top:8px">${ok ? 'Offline voice is ready in this browser.' : 'This browser couldn’t download offline voice. Your keyboard’s mic still works offline.'}</div>`;
  },
  'voice-item': (el) => { const it = UI.voice?.items[+el.dataset.i]; if (!it) return; it.on = !it.on; buzz(8); renderVoiceItems(); },
  'voice-save': () => {
    const v = UI.voice; if (!v) return;
    const text = ($('#v-text')?.value || '').trim();
    if (!text) { toast('Say or type what you did first'); $('#v-text')?.focus(); return; }
    stopListening();
    if (text !== v.text.trim()) { clearTimeout(voiceT); v.text = text; voiceReparse(); }
    const items = v.items.filter((it) => it.on);
    const undo = applyVoice(text, items);
    persist(); closeModal(); buzz(); if (items.length) burst();
    toast(items.length ? `🎙️ Saved · filed ${items.length} ${items.length === 1 ? 'thing' : 'things'}` : '🎙️ Saved to your log', { undo: () => { undo(); persist(); render(); } });
  },
  'open-morning': () => openWizard('morning'),
  'open-evening': () => openWizard('evening'),
  'open-evening-y': () => openWizard('evening', addDays(today(), -1)),
  'open-weekly': () => openWizard('weekly'),
  'water+': () => {
    const d = day(); d.water = (d.water || 0) + 1; persist(); buzz();
    const undo = () => { const d2 = day(); d2.water = Math.max(0, (d2.water || 0) - 1); persist(); render(); };
    if (d.water === S.settings.waterTarget) { burst(); toast('💧 Water goal reached! +10 bonus XP', { undo }); } else toast(`💧 Glass ${d.water} of ${S.settings.waterTarget} · +5 XP`, { undo });
    render();
  },
  'water-': () => { const d = day(); d.water = Math.max(0, (d.water || 0) - 1); persist(); render(); },
  hyg: (el) => { const d = day(); const l = el.dataset.l, it = el.dataset.item; d[l][it] = !d[l][it]; persist(); buzz(); if (d[l][it] && hygRatio(d, l) === 1) addCelebrate(el, l === 'hygAM' ? '🪥 Morning routine complete!' : '🌙 Night routine complete!'); render(); },
  hygtab: (el) => { UI.hyg = el.dataset.v; render(); },
  prio: (el) => { const p = day().morning?.priorities?.[+el.dataset.i]; if (!p) return; p.done = !p.done; persist(); if (p.done) addCelebrate(el, '✅ +10 XP — nice!'); render(); },
  'log-exercise': () => quickNum('exercise', '🏃 Minutes of exercise today', 5),
  focus: () => openFocus(),
  'focus-from-wiz': () => { const lbl = wiz?.draft?.priorities?.[0]?.t; wiz = null; closeModal(); openFocus(lbl); },
  'focus-start': (el) => {
    const mins = +el.dataset.v;
    S.timer = { start: Date.now(), dur: mins * 60000, label: $('#fo-label').value.trim(), ready: READY_STEPS.filter((r) => UI.foReady[r.id]).length };
    UI.foReady = {};
    persist(); buzz(20);
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    renderFocusRunning();
  },
  'focus-stop': () => finishFocus(false),
  'fo-ready': (el) => { UI.foReady[el.dataset.v] = !UI.foReady[el.dataset.v]; const r = READY_STEPS.find((x) => x.id === el.dataset.v); if (r) el.outerHTML = readyBtn(r); buzz(8); },
  'deep-block-start': (el) => { const b = deepBlocksOn().find((x) => x.id === el.dataset.id); if (!b) return; openFocus(b.title, blockMins(b)); },
  'deep-plan': (el) => openDeepPlan(el.dataset.v || 'tomorrow'),
  'gcal-connect': () => gcalConnect(),
  'gcal-refresh': () => gcalRefresh(),
  'gcal-push': (el) => { const b = (S.schedule || []).find((x) => x.id === el.dataset.id); if (!b) return; if (modalOpen()) closeModal(); gcalPush(b); },
  'gcal-auto': () => { S.gcal.auto = S.gcal.auto === false; persist(); if (modalOpen()) openCalMenu(); else render(); },
  'gcal-menu': () => openCalMenu(),
  'cal-view': (el) => { UI.calView = el.dataset.v; render(); },
  'cal-day': (el) => { UI.calDay = el.dataset.v; if (el.dataset.view) UI.calView = el.dataset.view; render(); if (el.dataset.view) window.scrollTo(0, 0); else $(`.cal-chip.on`)?.scrollIntoView?.({ inline: 'center', block: 'nearest' }); },
  'cal-week': (el) => { UI.calWeek = +el.dataset.v; render(); },
  'cal-item': (el) => openCalItem(el),
  'cal-slot': (el) => openDeepPlan(el.dataset.k === today() ? 'today' : 'tomorrow', el.dataset.start),
  'gcal-disconnect': () => {
    if (!confirm('Disconnect Google Calendar? Light forgets the calendar copy on this device. Your Google Calendar itself stays as it is.')) return;
    gcalDisconnect(); persist(); if (modalOpen()) closeModal(); render(); toast('Google Calendar disconnected');
  },
  'dp-day': (el) => markRadio('dp-day', el),
  'dp-len': (el) => markRadio('dp-len', el),
  'shut-step': (el) => { toggleShutStep(el.dataset.v); persist(); buzz(8); render(); },
  'shut-done': () => {
    const p = $('#sd-plan'); if (p) setTomorrowPlan(p.value);
    completeShutdown(); persist(); burst(); buzz([40, 30, 40]);
    const n = shutdownStreak();
    render(); toast(`🌇 Shutdown complete. Work can wait until tomorrow · ${n} ${n === 1 ? 'day' : 'days'} in a row`, { ms: 5000 });
  },
  'shut-reopen': () => { reopenShutdown(); persist(); render(); },
  'bored-tick': () => { const on = toggleBored(); persist(); buzz(on ? 18 : 8); render(); if (on) toast(`🧘 Boredom rep done · ${boredStreak()} ${boredStreak() === 1 ? 'day' : 'days'} in a row`); },
  'focus-cancel': () => { if (!confirm('Cancel this session without logging it?')) return; S.timer = null; persist(); document.title = 'Light'; closeModal(); },
  chest: () => openChest(),
  qn: (el) => { const i = $('#qn-v'); i.value = Math.max(0, (+i.value || 0) + +el.dataset.s); },
  'qn-set': (el) => { $('#qn-v').value = el.dataset.v; },
  'qn-save': (el) => { const d = day(); d[el.dataset.k] = Math.max(0, +$('#qn-v').value || 0); persist(); closeModal(); toast('Saved 💪'); },
  'go-comedy': () => go('grow', { grow: 'comedy' }),
  'go-freedom': () => go('grow', { grow: 'freedom' }),
  settings: () => openSettings(),
  'check-update': async () => {
    if (updReady) { applyUpdate(); return; }
    if (!('serviceWorker' in navigator)) { toast('Reload the page to get the newest version.'); return; }
    toast('Checking for updates…', { type: 'info' });
    const ran = await checkUpdate(true);
    if (!ran) { toast('Couldn’t check right now. Try again when you’re online.'); return; }
    setTimeout(() => { if (!updReady) toast('You have the latest version ✓'); }, 6000);
  },
  'set-lang': (el) => { if ((S.settings.lang || 'en') === el.dataset.v) return; S.settings.lang = el.dataset.v; save(); location.reload(); },
  'set-simple': (el) => { S.settings.simple = !simple(); save(); el.outerHTML = moreFeaturesBtn(); render(); buzz(); toast(simple() ? 'Simple mode on. Extras are tucked away.' : 'All features are back.'); },
  'set-theme': (el) => { S.settings.theme = el.dataset.v; save(); applyTheme(); markRadio('set-theme', el); },
  'set-accent': (el) => { S.settings.accent = el.dataset.v; save(); applyTheme(); markRadio('set-accent', el); buzz(); },
  'start-workout': (el) => openWorkout(el.dataset.w),
  'breathe-start': (el) => openBreathingEx(el.dataset.b),
  'go-health': () => go('grow', { grow: 'health' }),
  'asthma-on': () => { S.settings.asthma = true; persist(); render(); toast(`${icon('lungs', 16)} Asthma tracking on — reminders added to Today’s plan`); },
  'asthma-off': () => { S.settings.asthma = false; persist(); render(); toast('Asthma tracking off'); },
  'asthma-puff': (el) => { const d = day(); d.asthma = { ...(d.asthma || {}), logged: true }; d.asthma.puffs = Math.max(0, (d.asthma.puffs || 0) + +el.dataset.s); persist(); render(); },
  'asthma-sym': (el) => { const d = day(); d.asthma = { ...(d.asthma || {}), logged: true, sym: +el.dataset.v }; persist(); buzz(8); render(); },
  'asthma-night': () => { const d = day(); d.asthma = { ...(d.asthma || {}), logged: true }; d.asthma.night = !d.asthma.night; persist(); render(); },
  'wp-pause': () => {
    if (!wp) return;
    if (wp.paused) { wp.endsAt = Date.now() + wp.left; wp.paused = false; } else { wp.left = wpLeft(); wp.paused = true; try { speechSynthesis.cancel(); } catch { /* */ } }
    renderWP();
  },
  'wp-skip': () => { if (wp && !wp.done) advanceWP(); },
  'wp-end': () => {
    if (!wp) return;
    if (wp.done || Date.now() - wp.start < 120000) { closeModal(); return; }
    if (confirm('End the workout and log the minutes you did?')) finishWP(false);
  },
  'wp-voice': () => { wp.voice = !wp.voice; S.settings.fitVoice = wp.voice; save(); if (!wp.voice) { try { speechSynthesis.cancel(); } catch { /* */ } } renderWP(); },
  'fit-level': (el) => { S.settings.fitLevel = el.dataset.v; save(); render(); },
  'fit-group': (el) => { UI.fitGroup = el.dataset.v; render(); },
  'plan-tick': (el) => {
    const d = day(); d.plan ||= {};
    const k = el.dataset.k; d.plan[k] = !d.plan[k];
    persist(); if (d.plan[k]) addCelebrate(el, 'Nice — ticked off ✓'); render();
  },
  'hyg-am': () => { UI.hyg = 'hygAM'; render(); $('#hyg-sec')?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' }); },
  'hyg-pm': () => { UI.hyg = 'hygPM'; render(); $('#hyg-sec')?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' }); },
  'modal-close': () => closeModal(),
  sos: () => openSOS(),
  'sos-type': (el) => { sosType = el.dataset.v; renderSOS(1); },
  'sos-won': () => logSOS('won'),
  'sos-slip': () => logSOS('slip'),
  // Wizard
  'wiz-close': () => closeModal(),
  'wiz-next': () => { wiz.step = Math.min(wiz.steps.length - 1, wiz.step + 1); renderWizard(); },
  'wiz-back': () => { wiz.step = Math.max(0, wiz.step - 1); renderWizard(); },
  'wiz-done': () => {
    const t = wiz.type; wiz = null; closeModal(); burst(); buzz([30, 40, 30]);
    toast({ morning: '🌅 Morning check-in complete — go win the day!', evening: '🌙 Evening check-in complete — rest well!', weekly: '🗓️ Weekly review saved — new week, new light.' }[t]);
  },
  wset: (el) => { const k = el.dataset.k; let v = el.dataset.v; if (!el.dataset.str) v = v === 'true' ? true : v === 'false' ? false : +v; wiz.draft[k] = wiz.draft[k] === v && el.dataset.str ? '' : v; buzz(8); renderWizard(true); },
  wtoggle: (el) => { wiz.draft[el.dataset.k] = !wiz.draft[el.dataset.k]; renderWizard(true); },
  wstep: (el) => { const k = el.dataset.k; wiz.draft[k] = clamp(round1((+wiz.draft[k] || 0) + +el.dataset.s), 0, +el.dataset.max); renderWizard(true); },
  wprio: (el) => { const p = wiz.draft.priorities[+el.dataset.i]; p.done = !p.done; buzz(8); renderWizard(true); },
  wchk: (el) => { const o = wiz.draft[el.dataset.k]; o[el.dataset.item] = !o[el.dataset.item]; buzz(8); renderWizard(true); },
  wtx: () => {
    const amt = +$('#w-amt').value;
    if (!(amt > 0)) { toast('Enter an amount'); $('#w-amt').focus(); return; }
    S.tx.push({ id: uid(), date: wiz.k, type: 'out', amount: amt, cat: $('#w-cat').value, note: $('#w-note').value.trim() });
    persist(); renderWizard(true); toast('Logged 🧾');
  },
  // Habits
  'habit-tick': (el) => {
    const id = el.dataset.id, k = el.dataset.k || today(), h = habit(id); if (!h) return;
    const on = toggleHabit(id, k);
    persist(); render(); buzz(on ? 18 : 8);
    if (!on) return;
    const t = todayHabits();
    if (k === today() && t.due.length && t.done.length === t.due.length) { const pd = perfectDays(); burst(); toast(`🎉 Every habit done today · ${pd} perfect ${pd === 1 ? 'day' : 'days'} in a row`); }
    else if (k === today()) { const n = currentStreak(h); toast(h.identity ? `🔥 ${n} ${n === 1 ? 'day' : 'days'} in a row · a vote for “${h.identity}”` : `🔥 ${h.name}: ${n} ${n === 1 ? 'day' : 'days'} in a row`); }
    else toast(`✓ ${h.name} logged for ${fmtDate(k, { weekday: 'long' })}`);
  },
  'habit-mini': (el) => {
    const h = habit(el.dataset.id); if (!h) return;
    toggleHabit(h.id, today(), true, true);
    persist(); render(); buzz(18);
    const n = currentStreak(h);
    toast(`🔥 Two-minute version counts. ${h.name}: ${n} ${n === 1 ? 'day' : 'days'} in a row`);
  },
  'habit-new': () => openHabit(),
  'habit-edit': (el) => openHabit(el.dataset.id),
  'habit-starters': () => { for (const h of STARTER_HABITS()) if (!habit(h.id)) S.habits.push({ ...h, from: today() }); persist(); render(); toast('✓ Your 2027 routine is set up'); },
  'habit-del': (el) => {
    const r = removeHabit(el.dataset.id); if (!r) return;
    closeModal(); persist(); render();
    toast(`${r.item.name} removed`, { undo: () => { S.habits.splice(r.index, 0, r.item); persist(); render(); } });
  },
  'hb-ic': (el) => markRadio('hb-ic', el),
  'hb-day': (el) => { const on = !el.classList.contains('on'); el.classList.toggle('on', on); el.setAttribute('aria-pressed', on); },
  'hb-quick': (el) => { const d = HB_QUICK.find((q) => q[0] === el.dataset.v)?.[2] || ALL_DAYS; $$('[data-act="hb-day"]').forEach((b) => { const on = d.includes(+b.dataset.v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); },
  'hb-move': (el) => { if (moveHabit(el.dataset.id, +el.dataset.v)) { persist(); render(); openHabit(el.dataset.id); } },
  'quick-add': (el) => {
    const t = el.dataset.v || 'out';
    if (t === 'loan') Object.assign(UI, { mType: 'loan', mLoanAct: 'pay' }); else UI.mType = t;
    if (UI.tab !== 'money') go('money'); else render();
    requestAnimationFrame(() => { $('#money-add')?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' }); setTimeout(() => $('#m-amt')?.focus({ preventScroll: true }), 350); });
  },
  // Money
  mtype: (el) => { UI.mType = el.dataset.v; render(); },
  mcat: (el) => { UI.mCat = el.dataset.v; $$('[data-act="mcat"]').forEach((b) => { b.classList.toggle('on', b === el); b.setAttribute('aria-checked', b === el); }); },
  deltx: (el) => removeWithUndo(S.tx, S.tx.findIndex((t) => t.id === el.dataset.id), 'Entry'),
  'mloan-act': (el) => { UI.mLoanAct = el.dataset.v; render(); },
  mloan: (el) => {
    UI.mLoan = el.dataset.v;
    $$('[data-act="mloan"]').forEach((b) => { b.classList.toggle('on', b === el); b.setAttribute('aria-checked', b === el); });
    const a = $('#m-amt'); if (a) a.placeholder = `Amount (${cur(+el.dataset.left)} left)`;
  },
  'm-month': (el) => { UI.mMonth = shiftMonth(UI.mMonth || today().slice(0, 7), +el.dataset.v); render(); },
  'set-balance': () => openBalance(),
  'me-tab': (el) => { UI.me = el.dataset.v; syncHash(); render(); window.scrollTo(0, 0); },
  'me-values': () => openValues(),
  'val-pick': (el) => {
    const v = el.dataset.v, s = UI.valSel, i = s.indexOf(v);
    if (i >= 0) s.splice(i, 1); else if (s.length < 5) s.push(v); else { toast('Pick up to 5 — remove one first'); return; }
    showValues();
  },
  'save-values': () => { const m = me(); m.values = UI.valSel.slice(); m.at.values = today(); persist(); closeModal(); render(); buzz(); toast('🧭 Values saved'); },
  'me-quiz': (el) => openQuiz(el.dataset.v),
  'quiz-ans': (el) => {
    const q = UI.quiz; if (!q) return;
    const list = q.kind === 'strengths' ? STRENGTH_QS : TRAIT_QS;
    q.ans[q.i] = +el.dataset.v;
    if (q.i < list.length - 1) { q.i++; showQuiz(); return; }
    const m = me();
    if (q.kind === 'strengths') m.strengths = scoreStrengths(q.ans); else m.traits = scoreTraits(q.ans);
    m.at[q.kind] = today(); UI.quiz = null;
    persist(); closeModal(); render(); burst(); toast(q.kind === 'strengths' ? `💎 Your top strength: ${strengthInfo(topStrengths(1).top[0])[2]}` : '🧬 Personality snapshot saved');
  },
  'quiz-back': () => { const q = UI.quiz; if (q && q.i > 0) { q.i--; showQuiz(); } },
  'add-id': () => openAddIdentity(),
  'add-id-t': (el) => {
    const t = ID_TEMPLATES.find((x) => x.k === el.dataset.k); if (!t) return;
    me().ids.push({ id: uid(), ...t, created: today() });
    persist(); closeModal(); render(); burst(); toast(`🌱 You’re becoming: ${t.t}`);
  },
  'id-cat': (el) => { const on = !el.classList.contains('on'); el.classList.toggle('on', on); el.setAttribute('aria-pressed', on); },
  'del-id': (el) => { const ids = me().ids; removeWithUndo(ids, ids.findIndex((x) => x.id === el.dataset.id), 'Identity'); },
  'id-vote': (el) => {
    const idn = me().ids.find((x) => x.id === el.dataset.id); if (!idn) return;
    if (idn.kind === 'money') { go('money'); return; }
    if (idn.kind === 'clean') { toast('🛡️ Tonight’s vote: no bad habits. If an urge hits, tap Urge.', { ms: 4500 }); return; }
    if (idn.jokes && !idn.cats?.length) { UI.grow = 'comedy'; go('grow'); return; }
    const [start, end] = nextHalfHour();
    S.schedule.push({ id: uid(), cat: idn.cats[0], title: idn.t, start, end, date: today() });
    persist(); buzz(); render(); toast(`🗓️ ${start}–${end} added to today: ${idn.t}`);
  },
  'write-letter': () => openLetter(),
  'lt-when': (el) => { $$('[data-act="lt-when"]').forEach((b) => { b.classList.toggle('on', b === el); b.setAttribute('aria-checked', b === el); }); },
  'sc-allow': () => native()?.openUsageAccess(),
  'ng-setup': () => openNudgeSetup(),
  'ng-overlay': () => native()?.openOverlay(),
  'ng-save': () => {
    const apps = {};
    for (const r of $$('.ng-row')) if ($('input', r).checked) apps[r.dataset.p] = { n: r.dataset.n, limit: +$('.ng-lim', r).value || 0 };
    S.settings.nudge = { on: Object.keys(apps).length > 0, apps };
    persist(); syncNudge(); closeModal(); render();
    if (!Object.keys(apps).length) { toast('No apps chosen — nudges are off'); return; }
    toast(`🛡️ Light will be there when you open ${Object.values(apps).map((a) => a.n).join(', ')}`, { ms: 4000 });
    if (!native()?.canOverlay()) setTimeout(() => native()?.openOverlay(), 900);
  },
  'ng-off': () => { S.settings.nudge = { ...nudgeCfg(), on: false }; persist(); syncNudge(); render(); toast('Nudges are off'); },
  'ng-breathe': () => { closeModal(); openBreathingEx(BREATHING[0].id); },
  'ng-feed': () => { closeModal(); go('feed'); },
  'ng-future': () => { closeModal(); UI.me = 'future'; go('me'); },
  'ng-vote': (el) => { closeModal(); A['id-vote'](el); },
  'sc-refresh': () => { refreshScreen(true); render(); toast('Screen time updated'); },
  'sc-view': (el) => { UI.scView = el.dataset.v; UI.scAll = false; render(); },
  'sc-all': () => { UI.scAll = !UI.scAll; render(); },
  'app-cat': (el) => openAppCat(el.dataset.p, el.dataset.n),
  'set-app-cat': (el) => { S.settings.appCats = { ...(S.settings.appCats || {}), [el.dataset.p]: el.dataset.v }; persist(); closeModal(); render(); toast('Category saved'); },
  'sc-how': () => openModal(`<div class="row between"><h2>📱 Light for Android</h2><button type="button" class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x', 18)}</button></div>
    <ol class="small how-list"><li>Here in your browser: <strong>Settings → Export backup</strong>, so you can bring your data along.</li>
      <li>Tap <strong>Get the Android app</strong> and open <strong>light.apk</strong>. If Android asks, allow installing from your browser.</li>
      <li>Open Light, go to <strong>Settings → Import backup</strong> and pick the file you exported.</li>
      <li>On the Time page, tap <strong>Allow usage access</strong> and switch Light on.</li></ol>
    <p class="tiny muted">The app opens the same Light, so it updates itself. Screen time never leaves your phone. iPhone doesn't allow apps to read screen time.</p>`, { label: 'Android app' }),
  't-day': (el) => { const n = addDays(UI.tDay || today(), +el.dataset.v); UI.tDay = n === today() ? null : n; render(); },
  't-range': (el) => { UI.tRange = +el.dataset.v; render(); },
  'add-block': () => openBlock(null),
  'edit-block': (el) => openBlock(el.dataset.id),
  'tb-cat': (el) => { UI.tbCat = el.dataset.v; $$('[data-act="tb-cat"]').forEach((b) => { b.classList.toggle('on', b === el); b.setAttribute('aria-checked', b === el); }); },
  'tb-day': (el) => { const on = !el.classList.contains('on'); el.classList.toggle('on', on); el.setAttribute('aria-pressed', on); },
  'tb-quick': (el) => {
    const set = { once: [], all: [0, 1, 2, 3, 4, 5, 6], wk: [1, 2, 3, 4, 5], we: [0, 6] }[el.dataset.v];
    $$('[data-act="tb-day"]').forEach((b) => { const on = set.includes(+b.dataset.v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  },
  'del-block': (el) => {
    const i = S.schedule.findIndex((b) => b.id === el.dataset.id); if (i < 0) return;
    const b = S.schedule[i];
    if (b.rep?.length && !confirm(`Delete "${b.title || timeCat(b.cat)[2]}" from every day it repeats?`)) return;
    closeModal(); removeWithUndo(S.schedule, i, 'Block');
  },
  'skip-block': (el) => {
    const b = S.schedule.find((x) => x.id === el.dataset.id); if (!b) return;
    b.skip = [...(b.skip || []), el.dataset.day]; persist(); closeModal(); render(); toast('Skipped for that day');
  },
  'starter-sched': () => { S.schedule.push(...starterSchedule()); persist(); buzz(); render(); toast('🗓️ Typical day added — tap any block to change it'); },
  'copy-yday': () => {
    const dk = UI.tDay || today(), src = blocksOn(addDays(dk, -1));
    if (!src.length) { toast('Nothing to copy from the day before'); return; }
    S.schedule.push(...src.map((b) => ({ id: uid(), cat: b.cat, title: b.title || '', start: b.start, end: b.end, date: dk })));
    persist(); render(); toast(`Copied ${src.length} blocks`);
  },
  'edit-tx': (el) => openTxEdit(el.dataset.id),
  'etx-type': (el) => {
    $$('[data-act="etx-type"]').forEach((b) => { b.classList.toggle('on', b === el); b.setAttribute('aria-checked', b === el); });
    $('#e-cats').innerHTML = editCats(el.dataset.v, null);
  },
  'etx-cat': (el) => { $$('[data-act="etx-cat"]').forEach((b) => { b.classList.toggle('on', b === el); b.setAttribute('aria-checked', b === el); }); },
  'del-tx': (el) => { const id = el.dataset.id; closeModal(); removeWithUndo(S.tx, S.tx.findIndex((t) => t.id === id), 'Entry'); },
  'edit-loan': (el) => openLoanEdit(el.dataset.id),
  'loan-pay': (el) => {
    const l = loanById(el.dataset.id); if (!l) return;
    Object.assign(UI, { mType: 'loan', mLoanAct: l.dir === 'owe' ? 'pay' : 'collect', mLoan: l.id });
    render(); $('#money-add')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => $('#m-amt')?.focus({ preventScroll: true }), 350);
  },
  'del-loan': (el) => {
    const l = loanById(el.dataset.id); if (!l) return;
    const n = S.tx.filter((t) => t.loanId === l.id).length;
    if (!confirm(`Delete this loan and its ${n} records? This can’t be undone.`)) return;
    for (let i = S.tx.length - 1; i >= 0; i--) if (S.tx[i].loanId === l.id) S.tx.splice(i, 1);
    S.loans.splice(S.loans.indexOf(l), 1);
    persist(); closeModal(); render(); toast('Loan deleted');
  },
  // Feed
  claim: (el) => {
    const k = today(); if ((S.claims[k] || 0) >= CLAIM_CAP) { toast('Daily challenge cap reached — go live your life! 🌍'); return; }
    S.claims[k] = (S.claims[k] || 0) + 1;
    const { it } = reelOf(el); if (it) nudge(S.feedPrefs, it.kind, SIGNAL.claim);
    persist(); addCelebrate(el, '✨ +10 XP — real life wins!');
    el.disabled = true; el.textContent = 'Done ✓';
    $$('[data-claims]').forEach((e) => { e.textContent = `${S.claims[k]}/${CLAIM_CAP} today`; });
  },
  like: (el) => { const { r, it } = reelOf(el); if (it) { const on = !S.feedLikes[it.id]; setLike(r, it, on); } },
  'feed-save': (el) => { const { it } = reelOf(el); if (it) toggleSave(it); },
  reflect: (el) => { const { it } = reelOf(el); if (it) openReflect(it); },
  'read-story': (el) => { const { it } = reelOf(el); if (it) openStory(it); },
  'story-done': () => { markStoryRead(feed.menu, true); closeModal(); },
  'story-save': (el) => { const on = toggleSave(feed.menu); el.setAttribute('aria-pressed', on); el.innerHTML = `${icon('bookmark', 18, on ? 'filled' : '')} <span>${on ? 'Saved' : 'Save'}</span>`; },
  'story-reflect': () => { const it = feed.menu; markStoryRead(it, false); closeModal(); openReflect(it); },
  quiz: (el) => {
    const { r, it } = reelOf(el); if (!it || $('.r-opt[disabled]', r)) return;
    const j = +el.dataset.j, ok = j === it.data.a, first = !(it.id in S.quiz);
    $$('.r-opt', r).forEach((b, k) => { b.disabled = true; if (k === it.data.a) b.classList.add('right'); });
    if (!ok) el.classList.add('wrong');
    $('.r-why', r).hidden = false;
    if (first) S.quiz[it.id] = ok;
    nudge(S.feedPrefs, it.kind, SIGNAL.answer); persist();
    if (ok) { buzz([20, 30, 20]); toast(first ? '🧠 Correct! +5 XP' : '🧠 Correct!'); } else buzz(40);
  },
  poll: (el) => {
    const { r, it } = reelOf(el); if (!it || $('.r-opt[disabled]', r)) return;
    $$('.r-opt', r).forEach((b) => { b.disabled = true; });
    el.classList.add('right');
    const why = $('.r-why', r); why.textContent = it.data.o[+el.dataset.j].r; why.hidden = false;
    nudge(S.feedPrefs, it.kind, SIGNAL.answer); save(); buzz(10);
  },
  punch: (el) => { const p = el.parentElement.querySelector('.r-punch'); el.hidden = true; p.hidden = false; p.classList.add('pop'); buzz(15); },
  'feed-water': (el) => {
    const d = day(); d.water = (d.water || 0) + 1; persist(); buzz();
    el.disabled = true; el.textContent = `💧 Logged · ${d.water}/${S.settings.waterTarget}`;
  },
  'feed-next': () => scrollReel(1),
  'feed-mode': (el) => { feed.mode = el.dataset.v; render({ full: true }); },
  'feed-topic': (el) => {
    feed.topic = el.dataset.v; render({ full: true }); buzz(8);
    // Only the chip row scrolls (never the page), and only when the chips don't all fit.
    const row = $('.feed-topics'), chip = $('.ft-chip.on');
    if (row && chip && row.scrollWidth > row.clientWidth) row.scrollLeft = Math.max(0, chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2);
  },
  'feed-more': (el) => { const { it } = reelOf(el); if (it && !isSpecial(it)) openFeedMenu(it); },
  'more-like': () => { const it = feed.menu; if (!it) return; nudge(S.feedPrefs, it.kind, 5); save(); closeModal(); toast(`${icon('heart', 16)} You’ll see more ${KIND_META[it.kind].tag.toLowerCase()}`); },
  'less-like': () => {
    const it = feed.menu; if (!it) return;
    nudge(S.feedPrefs, it.kind, -6); save(); closeModal();
    toast(`Got it — fewer ${KIND_META[it.kind].tag.toLowerCase()} cards`, { undo: () => { nudge(S.feedPrefs, it.kind, 6); save(); } });
    scrollReel(1);
  },
  'copy-card': async () => {
    const it = feed.menu; if (!it) return;
    try { await navigator.clipboard.writeText(itemText(it)); toast('Copied to clipboard'); } catch { toast('Couldn’t copy on this device'); }
    closeModal();
  },
  share: async (el) => {
    const text = el.dataset.b + '\n— shared from Light';
    const { it } = reelOf(el); if (it) { nudge(S.feedPrefs, it.kind, SIGNAL.share); save(); }
    try {
      if (native()?.share) native().share(text);
      else if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast('Copied to clipboard 📋'); }
    } catch { /* user cancelled */ }
  },
  refeed: () => { save(); render({ full: true }); toast('🔄 Fresh cards'); },
  // Stats
  range: (el) => { UI.range = +el.dataset.v; render(); },
  'm-range': (el) => { UI.mRange = +el.dataset.v; render(); },
  domain: (el) => { UI.domain = el.dataset.v; render(); },
  // Grow
  growtab: (el) => { UI.grow = el.dataset.v; syncHash(true); render(); $('.grow-tabs .on')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); },
  deljoke: (el) => removeWithUndo(S.jokes, S.jokes.findIndex((j) => j.id === el.dataset.id), 'Joke'),
  delsaved: (el) => removeWithUndo(S.saved, +el.dataset.i, 'Saved card'),
  // Settings & data
  ics: () => { download('light-reminders.ics', buildICS(S.settings, today(), location.href.split('#')[0]), 'text/calendar'); toast('📅 Open the downloaded file to add the reminders to your calendar.', { ms: 5000 }); },
  notif: async () => { try { const r = await Notification.requestPermission(); toast(r === 'granted' ? '🔔 Notifications on' : 'Notifications not allowed'); } catch { /* unsupported */ } closeModal(); },
  export: () => { download(`light-backup-${today()}.json`, JSON.stringify(S, null, 2), 'application/json'); toast('Backup downloaded'); },
  import: () => $('#import-file')?.click(),
  'restore-auto': () => {
    const b = backupInfo(); if (!b?.data) return;
    if (!confirm(`Restore your data to how it was on ${fmtDate(b.date)}? Changes since then will be lost.`)) return;
    replaceState(b.data); wiz = null; applyTheme(); closeModal(); render(); toast('Snapshot restored ✓');
  },
  reset: () => {
    if (!confirm('Erase ALL Light data on this device? This cannot be undone. (Export a backup first if unsure.)')) return;
    if (!confirm('Really erase everything?')) return;
    resetState(); wiz = null; applyTheme(); closeModal(); render();
  },
  install: async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; closeModal(); },
};

// Forms (Enter key submits, mobile "Go" button works)
function addLoanRecord(amt, date) {
  const act = UI.mLoanAct, note = $('#m-note')?.value.trim() || '';
  if (act === 'borrow' || act === 'lend') {
    const who = $('#m-who').value.trim(); if (!who) { toast('Enter a name'); $('#m-who').focus(); return; }
    const loan = { id: uid(), dir: act === 'borrow' ? 'owe' : 'owed', who, total: Math.max(0, +$('#m-total').value || 0), due: $('#m-due').value || '', note, created: date };
    S.loans.push(loan);
    S.tx.push({ id: uid(), date, type: act, amount: amt, cat: act, note: '', loanId: loan.id });
    persist(); buzz(); render();
    toast(act === 'borrow' ? `🤝 Loan from ${esc(who)} added — pay it down a little at a time` : `🤲 Money lent to ${esc(who)} recorded`);
    return;
  }
  const loan = loanById(UI.mLoan); if (!loan) { toast('Pick a loan first'); return; }
  S.tx.push({ id: uid(), date, type: act, amount: amt, cat: act, note, loanId: loan.id });
  persist(); buzz();
  const st = loanStatus(loan);
  if (st.done) { burst(); toast(act === 'pay' ? `🎉 Loan from ${esc(loan.who)} paid off!` : `🎉 ${esc(loan.who)} paid you back in full!`, { ms: 4500 }); }
  else toast(act === 'pay' ? `💳 Payment recorded · ${cur(st.left)} left` : `💵 Received · ${cur(st.left)} still owed`);
  render();
}
const FORMS = {
  'gcal-client': () => {
    const v = $('#gc-client').value.trim();
    if (v && !validClientId(v)) { toast('Enter a client ID that ends in .apps.googleusercontent.com'); $('#gc-client').focus(); return; }
    S.settings.gcalClientId = v;
    persist(); render(); toast(v ? 'Client ID saved ✓' : 'Client ID removed');
    if (v) preload();
  },
  deepblock: () => {
    const start = $('#dp-start').value;
    if (!start) { toast('Set a start time'); $('#dp-start').focus(); return; }
    const date = $('[data-act="dp-day"].on')?.dataset.v === 'today' ? today() : addDays(today(), 1);
    const mins = +($('[data-act="dp-len"].on')?.dataset.v || DEFAULT_DURATION);
    const title = $('#dp-title').value.trim();
    const toGoogle = !!$('#dp-gcal')?.checked;
    if ($('#dp-gcal')) S.gcal.auto = toGoogle;
    const b = planDeepBlock({ date, start, mins, title });
    if (title && date !== today()) setTomorrowPlan(title);
    if (date !== today()) { const d = deepDay(); d.shut.tomorrow = 1; }
    persist(); closeModal(); buzz(); render();
    const msg = `🗓️ Deep work booked ${date === today() ? 'today' : 'tomorrow'} at ${fmtClock(minutesOf(start))} · ${mins} min`;
    if (toGoogle) gcalPush(b, `${msg}, and on Google Calendar`); else toast(msg);
  },
  habit: (f) => {
    const name = $('#hb-name').value.trim();
    if (!name) { toast('Please name your habit'); $('#hb-name').focus(); return; }
    const days = $$('[data-act="hb-day"].on').map((b) => +b.dataset.v);
    if (!days.length) { toast('Pick at least one day'); return; }
    const data = { name, days, ic: $('[data-act="hb-ic"].on')?.dataset.v || '🎯', time: $('#hb-time').value || '', note: $('#hb-note').value, identity: $('#hb-identity').value, cue: $('#hb-cue').value, mini: $('#hb-mini').value };
    const id = f.dataset.id;
    if (id) updateHabit(id, data); else addHabit(data);
    closeModal(); persist(); render(); toast(id ? '✓ Habit saved' : `✓ ${name} added`);
  },
  onboard: () => {
    const name = $('#ob-name').value.trim();
    if (!name) { toast('Please enter your name'); $('#ob-name').focus(); return; }
    S.profile = { name, goals: ['#ob-g1', '#ob-g2', '#ob-g3'].map((s) => ({ t: $(s).value.trim(), p: 0 })), why: $('#ob-why').value.trim(), created: today() };
    S.settings.currency = $('#ob-cur').value.trim() || '₱';
    S.settings.budget = Math.max(0, +$('#ob-budget').value || 0);
    S.settings.bedTime = $('#ob-bed').value || '22:30';
    S.settings.wakeTime = $('#ob-wake').value || '06:30';
    persist(); render(); burst(); toast(`Welcome, ${esc(firstName())}! Your light starts today ✨`);
  },
  addtx: () => {
    const amtEl = $('#m-amt'); if (!amtEl) return;
    const amt = +amtEl.value;
    if (!(amt > 0)) { toast('Enter an amount'); amtEl.focus(); return; }
    const date = $('#m-date').value || today();
    if (UI.mType === 'loan') return addLoanRecord(amt, date);
    S.tx.push({ id: uid(), date, type: UI.mType, amount: amt, cat: UI.mCat, note: $('#m-note').value.trim() });
    persist(); buzz();
    if (UI.mType === 'out' && BAD_CATS.includes(UI.mCat)) toast('Logged honestly — that takes courage. This resets that freedom streak; tomorrow is a fresh start.', { ms: 5000 });
    else if (UI.mType === 'save') { burst(); toast(`🏦 ${cur(amt)} saved. Future-you says thanks!`); }
    else toast(UI.mType === 'in' ? '💰 Income logged' : '🧾 Expense logged');
    render();
    $('#m-amt')?.focus();
  },
  identity: () => {
    const t = $('#id-t').value.trim();
    if (!t) { toast('Type who you’re becoming, or tap one above'); $('#id-t').focus(); return; }
    const cats = $$('[data-act="id-cat"].on').map((b) => b.dataset.v);
    me().ids.push({ id: uid(), k: 'custom-' + uid(), ic: '⭐', t, kind: 'time', cats: cats.length ? cats : ['learn'], created: today() });
    persist(); closeModal(); render(); burst(); toast(`🌱 You’re becoming: ${t}`);
  },
  letter: () => {
    const text = $('#lt-text').value.trim();
    if (text.length < 10) { toast('Write a little more to your future self'); $('#lt-text').focus(); return; }
    const days = +($('[data-act="lt-when"].on')?.dataset.v || 365);
    me().letters.push({ id: uid(), date: today(), open: addDays(today(), days), text });
    persist(); closeModal(); render(); toast(`✉️ Sealed until ${fmtDate(addDays(today(), days), { month: 'long', day: 'numeric', year: 'numeric' })}`);
  },
  block: (form) => {
    const start = $('#b-start').value, end = $('#b-end').value;
    if (!start || !end) { toast('Set a start and end time'); (start ? $('#b-end') : $('#b-start')).focus(); return; }
    if (start === end) { toast('Start and end can’t be the same'); $('#b-end').focus(); return; }
    const cat = $('[data-act="tb-cat"].on')?.dataset.v || 'learn';
    const rep = $$('[data-act="tb-day"].on').map((b) => +b.dataset.v);
    const dk = form.dataset.day, fields = { cat, title: $('#b-title').value.trim(), start, end };
    const b = S.schedule.find((x) => x.id === form.dataset.id);
    if (b) {
      Object.assign(b, fields);
      if (rep.length) { b.rep = rep; b.from = b.from || b.date || dk; delete b.date; } else { delete b.rep; delete b.from; delete b.skip; b.date = b.date || dk; }
    } else S.schedule.push({ id: uid(), ...fields, ...(rep.length ? { rep, from: dk } : { date: dk }) });
    UI.tbCat = cat; persist(); closeModal(); buzz(); render(); toast(b ? '✏️ Block updated' : `🗓️ Added · ${fmtHM(blockMins(fields))}`);
  },
  balance: () => {
    const v = $('#bal-v').value;
    if (v === '' || isNaN(+v)) { toast('Enter an amount'); $('#bal-v').focus(); return; }
    setCashNow(+v); persist(); closeModal(); render(); buzz(); toast('💰 Balance updated');
  },
  'edit-tx': (form) => {
    const t = S.tx.find((x) => x.id === form.dataset.id); if (!t) return closeModal();
    const amt = +$('#e-amt').value;
    if (!(amt > 0)) { toast('Enter an amount'); $('#e-amt').focus(); return; }
    const type = $('[data-act="etx-type"].on')?.dataset.v;
    if (type) { t.type = type; t.cat = $('[data-act="etx-cat"].on')?.dataset.v || t.cat; }
    Object.assign(t, { amount: amt, date: $('#e-date').value || t.date, note: $('#e-note').value.trim() });
    persist(); closeModal(); render(); toast('✏️ Record updated');
  },
  'edit-loan': (form) => {
    const l = loanById(form.dataset.id); if (!l) return closeModal();
    const who = $('#l-who').value.trim(); if (!who) { toast('Enter a name'); $('#l-who').focus(); return; }
    Object.assign(l, { who, total: Math.max(0, +$('#l-total').value || 0), due: $('#l-due').value || '', note: $('#l-note').value.trim() });
    persist(); closeModal(); render(); toast('Loan saved');
  },
  addjoke: () => { const t = $('#joke-in').value.trim(); if (!t) { toast('Write a joke first — even a terrible one!'); return; } S.jokes.push({ id: uid(), date: today(), text: t }); persist(); burst(); toast('🎤 Joke saved · +10 XP'); render(); },
  reflect: (form) => {
    const t = $('#rf-text').value.trim(); if (!t) { toast('Write something first'); return; }
    S.journal.push({ id: uid(), date: today(), prompt: $('#rf-prompt').value, text: t });
    nudge(S.feedPrefs, form.dataset.kind, SIGNAL.reflect);
    persist(); closeModal(); toast('📓 Saved to journal · +10 XP');
  },
  addjournal: (form) => { const t = $('#journal-in').value.trim(); if (!t) { toast('Write something first'); return; } S.journal.push({ id: uid(), date: today(), prompt: form.dataset.p, text: t }); persist(); toast('📓 Saved · +10 XP'); render(); },
  settings: () => {
    const st = S.settings, p = S.profile;
    p.name = $('#s-name').value.trim() || p.name;
    p.goals = [0, 1, 2].map((i) => { const t = $('#s-g' + i).value.trim(); const old = p.goals[i]; return { t, p: old && old.t === t ? old.p : 0 }; });
    p.why = $('#s-why').value.trim();
    st.currency = $('#s-cur').value.trim() || st.currency;
    st.budget = Math.max(0, +$('#s-budget').value || 0);
    st.savingsName = $('#s-sname').value.trim() || 'Savings';
    st.savingsGoal = Math.max(0, +$('#s-sgoal').value || 0);
    st.waterTarget = clamp(Math.round(+$('#s-water').value || 8), 1, 30);
    st.sleepTarget = clamp(+$('#s-sleep').value || 8, 4, 12);
    st.bedTime = $('#s-bed').value || st.bedTime;
    st.wakeTime = $('#s-wake').value || st.wakeTime;
    st.socialLimit = Math.max(0, +$('#s-social').value || 0);
    st.deepGoal = clamp(Math.round(+$('#s-deep').value || 60), 5, 600);
    st.shutdownTime = $('#s-shut').value || st.shutdownTime;
    st.weightUnit = $('#s-wu').value;
    st.haptics = $('#s-haptics').checked;
    const lines = (id) => $(id).value.split('\n').map((x) => x.trim()).filter(Boolean);
    if (lines('#s-am').length) st.hygAM = lines('#s-am');
    if (lines('#s-pm').length) st.hygPM = lines('#s-pm');
    persist(); closeModal(); toast('Settings saved ✓');
  },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el && A[el.dataset.act]) { e.preventDefault(); A[el.dataset.act](el); return; }
  if (e.target.id === 'modal' && !wiz) closeModal();
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest('[data-form]');
  if (f && FORMS[f.dataset.form]) { e.preventDefault(); FORMS[f.dataset.form](f); }
});
// Wizard free-text / time / number / range inputs: update the draft without re-rendering (keeps focus & caret).
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.id === 'v-text' && UI.voice) { UI.voice.text = el.value; clearTimeout(voiceT); voiceT = setTimeout(voiceReparse, 250); return; }
  if (el.dataset.vq != null && UI.voice) {
    const it = UI.voice.items[+el.dataset.vq]; if (!it) return;
    it.qty = el.value === '' ? 0 : +el.value;
    if (it.kind === 'goal') { const sub = el.closest('.v-item')?.querySelector('.tiny.muted'); if (sub) sub.innerHTML = `<span>Goals</span> · ${it.from}% → ${clamp(it.from + (+it.qty || 0))}%`; }
    return;
  }
  if (!wiz || !el.dataset.w) return;
  const k = el.dataset.w;
  if (k === 'prio') { wiz.draft.priorities[+el.dataset.i].t = el.value; return; }
  if (k === 'goalp') { wiz.draft.goals[+el.dataset.i].p = +el.value; const v = $('#gp-v' + el.dataset.i); if (v) v.textContent = el.value + '%'; return; }
  wiz.draft[k] = el.dataset.num ? (el.value === '' ? '' : +el.value) : el.value;
  if (k === 'bed' || k === 'wake') { const s = $('#sleep-h'); if (s) s.textContent = sleepHours(wiz.draft) ?? '–'; }
});
document.addEventListener('change', (e) => {
  if (e.target.dataset.vc != null && UI.voice) { const it = UI.voice.items[+e.target.dataset.vc]; if (it) it.cat = e.target.value; return; }
  if (e.target.id === 'sd-plan') { setTomorrowPlan(e.target.value); save(); return; }
  if (e.target.id !== 'import-file') return;
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const data = JSON.parse(r.result);
      if (!data || typeof data !== 'object' || !data.days || !data.settings) throw new Error('bad');
      if (S.profile && !confirm('Replace the data on this device with this backup?')) return;
      replaceState(data); wiz = null; applyTheme(); closeModal(); render(); toast('Backup restored ✓');
    } catch { toast('That file is not a valid Light backup.'); }
  };
  r.readAsText(f);
});
document.addEventListener('keydown', (e) => {
  if (!modalOpen() && UI.tab === 'feed' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) {
    const dir = { ArrowDown: 1, PageDown: 1, j: 1, ' ': 1, ArrowUp: -1, PageUp: -1, k: -1 }[e.key];
    if (dir) { e.preventDefault(); scrollReel(dir); return; }
    if (e.key === 'l') { const r = $('.reel.active'); const it = feed.items[feed.active]; if (r && it && it.kind !== 'pause') setLike(r, it, !S.feedLikes[it.id]); }
    return;
  }
  if (!modalOpen()) return;
  if (e.key === 'Escape') { closeModal(); return; }
  if (e.key === 'Tab') {
    // Focus trap: keep keyboard focus inside the open dialog.
    const f = $$('.sheet button:not([disabled]), .sheet input:not(.sr-only), .sheet select, .sheet textarea, .sheet [href], .sheet summary').filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === $('.sheet'))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});
$('#sos').addEventListener('click', openSOS);
$('#sos').innerHTML = `${icon('wind', 16)}<span>Urge?</span>`;
// The Urge button slides away while you scroll down (so it never covers a card) and comes back when you scroll up or stop.
{
  let lastY = window.scrollY, idle = null;
  window.addEventListener('scroll', () => {
    const y = window.scrollY, b = $('#sos');
    if (Math.abs(y - lastY) < 6) return;
    b.classList.toggle('tuck', y > lastY && y > 120);
    lastY = y;
    clearTimeout(idle); idle = setTimeout(() => b.classList.remove('tuck'), 1200);
  }, { passive: true });
}

// ---------- Platform: PWA install, updates, lifecycle, errors ----------
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });
// Updates: an installed app (above all on Android) is rarely restarted, so Light checks for a new version when it opens,
// every time you come back to it, and every 30 minutes while it's open. If you just came back and haven't touched
// anything yet, the new version loads at once (your data is saved first); otherwise a toast offers Refresh.
let swReg = null, updCheckedAt = 0, resumedAt = Date.now(), touchedAt = 0, updReady = false;
const RESUME_WINDOW = 10000;
const busyNow = () => modalOpen() || !!wiz || !!S.timer && UI.tab === 'focus' || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
function applyUpdate() { if (S.profile) save(); location.reload(); }
function onNewVersion() {
  updReady = true;
  if (Date.now() - resumedAt < RESUME_WINDOW && touchedAt < resumedAt && !busyNow()) { applyUpdate(); return; }
  toast('✨ A new version of Light is ready.', { action: { label: 'Refresh', fn: applyUpdate }, ms: 15000 });
}
/** Ask the browser to look for a new sw.js (at most once a minute unless forced). True if the check ran. */
async function checkUpdate(force = false) {
  if (!swReg || navigator.onLine === false) return false;
  if (!force && Date.now() - updCheckedAt < 60e3) return false;
  updCheckedAt = Date.now();
  try { await swReg.update(); return true; } catch { return false; }
}
function onResume() { resumedAt = Date.now(); checkUpdate(); }
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', async () => {
    try {
      const hadController = !!navigator.serviceWorker.controller;
      swReg = await navigator.serviceWorker.register('sw.js');
      swReg.addEventListener('updatefound', () => {
        const w = swReg.installing;
        w?.addEventListener('statechange', () => { if (w.state === 'activated' && hadController) onNewVersion(); });
      });
      updCheckedAt = Date.now(); // register() just checked
      setInterval(() => { if (document.visibilityState === 'visible') checkUpdate(); }, 30 * 6e4);
    } catch { /* offline support unavailable */ }
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') onResume(); });
  window.addEventListener('lightnative-resume', onResume); // the Android app tells us when it comes back
  window.addEventListener('online', () => checkUpdate());
  document.addEventListener('pointerdown', () => { touchedAt = Date.now(); }, { capture: true, passive: true });
}
navigator.storage?.persist?.().catch(() => {});

let lastDay = today();
// Flush feed memory/preferences when the app is backgrounded or closed (mobile apps rarely get a clean "unload").
window.addEventListener('pagehide', () => { if (S.profile) save(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { if (S.profile) save(); return; }
  if (S.timer && timerLeftMs() <= 0) finishFocus(true);
  if (today() !== lastDay && !modalOpen()) { lastDay = today(); snapshotDaily(); render(); }
});
let errShown = false;
const onErr = (e) => { console.error(e); if (!errShown) { errShown = true; toast('⚠️ Something went wrong. Your data is safe.', { ms: 4000 }); setTimeout(() => { errShown = false; }, 10000); } };
window.addEventListener('error', (e) => onErr(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => onErr(e.reason));

// Debug/testing hook (harmless in production).
window.__light = { get state() { return S; }, scores, computeXP, render, toast, version: APP_VERSION };

// Keep the "Right now" plan current: re-render Today when the time block changes.
let lastBlock = null;
setInterval(() => {
  if (!S.profile || UI.tab !== 'today' || modalOpen() || document.visibilityState !== 'visible') return;
  const id = dayPlan().blocks.find((b) => b.current)?.id;
  if (lastBlock && id !== lastBlock) render();
  lastBlock = id;
}, 60000);

// Back/forward buttons and manual URL edits move between pages.
const onRoute = () => {
  if (!S.profile) return;
  const r = routeFromHash();
  if (r.tab === UI.tab && (!r.grow || r.grow === UI.grow)) return;
  if (modalOpen()) closeModal();
  go(r.tab, r.grow ? { grow: r.grow } : {}, { push: false });
};
window.addEventListener('popstate', onRoute);
// The Calendar page says when it's showing an offline copy, so redraw it when the connection changes.
for (const ev of ['online', 'offline']) window.addEventListener(ev, () => { if (S.profile && UI.tab === 'calendar' && !modalOpen()) render(); });
window.addEventListener('hashchange', onRoute);
window.addEventListener('lightnative-resume', () => {
  if (!S.profile) return;
  if (UI.tab === 'time') { refreshScreen(true); render(); }
  checkNudgeLanding();
});

// ---------- Boot ----------
setLang(S.settings.lang); setLocale(locale());
{ const c = window.confirm.bind(window); window.confirm = (m) => c(tr(m)); } // translate confirm dialogs too
applyTheme();
snapshotDaily();
if (S.profile && awardBadges().length) save();
Object.assign(UI, routeFromHash()); // reopen the page you were on
if (S.profile) syncHash(true);
render();
if (S.timer && timerLeftMs() <= 0) finishFocus(true);
if (S.profile && nudgeCfg().on) syncNudge(); // keeps the phone's copy (language, identity line) current
checkNudgeLanding();
{
  const sp = document.getElementById('splash');
  if (sp) setTimeout(() => { sp.classList.add('done'); setTimeout(() => sp.remove(), 450); }, Math.max(0, 900 - performance.now()));
}
