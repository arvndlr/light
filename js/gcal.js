// Google Calendar for Light: sign in with Google right in the browser (no server of ours), show the
// upcoming events from your main Google calendar, and add booked deep work blocks to it.
//
// Privacy: signed out, nothing here touches the network and Light works fully offline as before.
// The sign-in token lives only in this browser tab's memory (and sessionStorage, so a reload within the hour
// doesn't ask again); it is never saved with your data or in a backup. A copy of the next 14 days of events
// is kept on the device (S.gcal) so the Calendar page still works offline.
//
// Scopes, narrowest that do the job:
//   reading  → calendar.events.owned.readonly  (see events on calendars you own)
//   writing  → calendar.events.owned           (asked only the first time you add a deep work block to Google)
import { S } from './store.js';
import { today, addDays, parseKey, minutesOf, hhmm } from './util.js';
import { blockMins } from './time.js';
import { deepBlocksOn } from './deep.js';
import { GOOGLE_CLIENT_ID } from './config.js';

export const SCOPE_READ = 'https://www.googleapis.com/auth/calendar.events.owned.readonly';
export const SCOPE_WRITE = 'https://www.googleapis.com/auth/calendar.events.owned';
export const DAYS_AHEAD = 14;
const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const FIELDS = 'id,status,summary,location,htmlLink,colorId,start,end,extendedProperties/private';
const GIS_SRC = 'https://accounts.google.com/gsi/client';
const TOKEN_KEY = 'light.gcal.token';
const CLIENT_RE = /^[\w-]+\.apps\.googleusercontent\.com$/;

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
/** The saved Google Calendar record: { on, email, events, at, from, to, write, auto }. Created on demand. */
export function gcal() {
  if (!isObj(S.gcal)) S.gcal = {};
  if (!Array.isArray(S.gcal.events)) S.gcal.events = [];
  return S.gcal;
}
export const connected = () => !!(isObj(S.gcal) && S.gcal.on);

// ---------- Setup ----------
export const validClientId = (id) => CLIENT_RE.test(String(id || '').trim());
/** The client ID pasted on this device wins over the one in js/config.js. */
export const clientId = () => [S.settings?.gcalClientId, GOOGLE_CLIENT_ID].map((x) => String(x || '').trim()).find(validClientId) || '';
/** The Light Android app is a WebView, and Google doesn't allow its sign-in inside WebViews. */
export const inAndroidShell = () => typeof window !== 'undefined' && (!!window.LightNative || /LightAndroid/.test(globalThis.navigator?.userAgent || ''));
export const timeZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Manila'; } catch { return 'Asia/Manila'; } };

// ---------- Events (pure) ----------
/** Only links into Google Calendar itself are kept, so a tap can't lead anywhere else. */
export function safeLink(u) {
  try { const x = new URL(u); return x.protocol === 'https:' && ['www.google.com', 'calendar.google.com'].includes(x.hostname) ? x.href : ''; } catch { return ''; }
}
const DATE_RE = /^\d{4}-\d\d-\d\d$/;
/** Google's event list → small records we keep: { id, t, loc, link, allDay, s, e, light }. Cancelled or broken ones are dropped. */
export function normalize(items = []) {
  const out = [];
  for (const x of Array.isArray(items) ? items : []) {
    if (!isObj(x) || x.status === 'cancelled' || !isObj(x.start)) continue;
    const allDay = !!x.start.date;
    const s = allDay ? x.start.date : x.start.dateTime;
    let e = allDay ? x.end?.date : x.end?.dateTime;
    if (allDay ? !DATE_RE.test(s || '') : isNaN(Date.parse(s))) continue;
    if (allDay ? !DATE_RE.test(e || '') || e <= s : isNaN(Date.parse(e)) || Date.parse(e) < Date.parse(s)) e = allDay ? addDays(s, 1) : s;
    out.push({
      id: String(x.id || ''), t: String(x.summary || '').trim().slice(0, 200) || '(No title)', loc: String(x.location || '').trim().slice(0, 200),
      link: safeLink(x.htmlLink), allDay, s, e, light: x.extendedProperties?.private?.lightBlock || null, c: EVENT_COLORS[x.colorId] ? String(x.colorId) : '',
    });
  }
  return out;
}

/** Where an event sits on day k, in minutes since midnight: { s, e, allDay, cont } or null if it's not on that day. */
export function spanOn(ev, k) {
  if (ev.allDay) return ev.s <= k && k < ev.e ? { s: 0, e: 1440, allDay: true } : null;
  const d0 = parseKey(k).getTime(), d1 = parseKey(addDays(k, 1)).getTime();
  const a = Date.parse(ev.s), b = Math.max(a, Date.parse(ev.e));
  const on = a === b ? a >= d0 && a < d1 : a < d1 && b > d0;
  if (!on) return null;
  return { s: Math.max(0, Math.round((a - d0) / 6e4)), e: Math.min(1440, Math.round((b - d0) / 6e4)), allDay: false, cont: a < d0 };
}

/** Google events on day k, all-day first, then by start time. */
export function eventsOn(k, events = S.gcal?.events || []) {
  return events.map((ev) => ({ ev, sp: spanOn(ev, k) })).filter((x) => x.sp)
    .sort((x, y) => (y.sp.allDay - x.sp.allDay) || x.sp.s - y.sp.s || x.sp.e - y.sp.e)
    .map(({ ev, sp }) => ({ ...ev, ...sp }));
}

/** The Google event that is this Light block, if it's already on Google Calendar. */
export const eventForBlock = (b, events = S.gcal?.events || []) => events.find((ev) => (b.gcalId && ev.id === b.gcalId) || ev.light === b.id) || null;

/** Timed Google events that overlap a Light block on day k (the block's own copy on Google doesn't count). */
export function clashes(b, k, events = S.gcal?.events || []) {
  const s = minutesOf(b.start), e = Math.min(1440, s + blockMins(b)), mine = eventForBlock(b, events);
  return eventsOn(k, events).filter((ev) => !ev.allDay && ev.id !== mine?.id && ev.s < e && ev.e > s);
}

/**
 * The days ahead as an agenda: Google events plus Light's booked deep work blocks that aren't on Google yet.
 * [{ k, items: [{ kind: 'g', ...event } | { kind: 'light', b, s, e, clash: [events] }] }], only days with something on them.
 */
export function agenda(from = today(), n = DAYS_AHEAD, events = S.gcal?.events || []) {
  const days = [];
  for (let i = 0; i < n; i++) {
    const k = addDays(from, i);
    const g = eventsOn(k, events).map((ev) => {
      // A deep work block that's already on Google still warns about meetings it overlaps.
      const b = ev.light && !ev.allDay ? (S.schedule || []).find((x) => x.id === ev.light) : null;
      return { kind: 'g', ...ev, ...(b ? { clash: clashes(b, k, events) } : {}) };
    });
    const light = deepBlocksOn(k).filter((b) => !eventForBlock(b, events))
      .map((b) => { const s = minutesOf(b.start); return { kind: 'light', b, s, e: Math.min(1440, s + blockMins(b)), clash: clashes(b, k, events) }; });
    const items = [...g, ...light].sort((x, y) => (!!y.allDay - !!x.allDay) || x.s - y.s);
    if (items.length) days.push({ k, items });
  }
  return days;
}

/** A Light deep work block as a Google Calendar event (in your own time zone, tagged so Light can find it again). */
export function blockToEvent(b, tz = timeZone()) {
  const s = minutesOf(b.start), end = s + blockMins(b);
  return {
    summary: `Deep work: ${String(b.title || 'Deep work').slice(0, 60)}`,
    description: 'Booked in Light. Phone in another room, notifications off, one clear task.',
    start: { dateTime: `${b.date}T${hhmm(s)}:00`, timeZone: tz },
    end: { dateTime: `${addDays(b.date, Math.floor(end / 1440))}T${hhmm(end)}:00`, timeZone: tz },
    transparency: 'opaque',
    extendedProperties: { private: { lightBlock: String(b.id) } },
  };
}

// ---------- Calendar page layout (pure) ----------
/** Google Calendar's own event colors (colorId → hex). Events without one take the default blue. */
export const EVENT_COLORS = {
  1: '#7986cb', 2: '#33b679', 3: '#8e24aa', 4: '#e67c73', 5: '#f6bf26', 6: '#f4511e', 7: '#039be5', 8: '#616161', 9: '#3f51b5', 10: '#0b8043', 11: '#d50000',
};
export const DEFAULT_COLOR = '#039be5';
export const colorOf = (ev) => EVENT_COLORS[ev?.c] || DEFAULT_COLOR;

/**
 * Side-by-side columns for overlapping items in a day timeline (like Google Calendar).
 * items: [{ s, e }] in minutes. Returns new objects with col (0-based) and cols (columns in its overlap group).
 */
export function layoutDay(items) {
  const sorted = items.map((x, i) => ({ ...x, _i: i })).sort((a, b) => a.s - b.s || b.e - a.e);
  const out = [];
  let group = [], colsEnd = [], groupEnd = -1;
  const close = () => { for (const x of group) x.cols = colsEnd.length; out.push(...group); group = []; colsEnd = []; };
  for (const x of sorted) {
    const e = Math.max(x.e, x.s + 15); // very short items still need room
    if (group.length && x.s >= groupEnd) close();
    let col = colsEnd.findIndex((end) => end <= x.s);
    if (col < 0) { col = colsEnd.length; colsEnd.push(e); } else colsEnd[col] = e;
    group.push({ ...x, col });
    groupEnd = Math.max(groupEnd, e);
    if (group.length === 1) groupEnd = e;
  }
  if (group.length) close();
  return out.sort((a, b) => a._i - b._i).map(({ _i, ...x }) => x);
}

/** Free stretches of at least min minutes between from and to (minutes), around timed items [{ s, e }]. */
export function freeGaps(items, from, to, min = 50) {
  const busy = items.filter((x) => !x.allDay && x.e > from && x.s < to).map((x) => [Math.max(from, x.s), Math.min(to, x.e)]).sort((a, b) => a[0] - b[0]);
  const gaps = [];
  let t = from;
  for (const [s, e] of busy) { if (s - t >= min) gaps.push({ s: t, e: s }); t = Math.max(t, e); }
  if (to - t >= min) gaps.push({ s: t, e: to });
  return gaps;
}

/** Everything on day k for the timeline: Google events and Light's deep work blocks that aren't on Google yet. */
export function dayItems(k, events = S.gcal?.events || []) {
  return agenda(k, 1, events)[0]?.items || [];
}

// ---------- Sign-in (Google Identity Services, token flow) ----------
export class GcalError extends Error { constructor(code, detail = '') { super(code); this.code = code; this.detail = detail; } }
const fail = (code, detail) => new GcalError(code, detail);

let tok = null; // { access, exp, scope }
const session = () => { try { return globalThis.sessionStorage || null; } catch { return null; } };
const hasScope = (scope, s) => String(scope || '').split(/\s+/).includes(s);
function readTok() {
  if (tok) return tok;
  try { const t = JSON.parse(session()?.getItem(TOKEN_KEY)); if (t?.access && t.exp > Date.now()) tok = t; } catch { /* none */ }
  return tok;
}
export function forgetToken() { tok = null; try { session()?.removeItem(TOKEN_KEY); } catch { /* none */ } }
/** A token good for at least another minute (and allowed to add events, if write). */
export function hasToken(write = false) {
  const t = readTok();
  if (!t || t.exp < Date.now() + 60e3) return false;
  return write ? hasScope(t.scope, SCOPE_WRITE) : hasScope(t.scope, SCOPE_READ) || hasScope(t.scope, SCOPE_WRITE);
}

let gisP = null;
/** Load Google's sign-in library, only when you ask to connect. */
export function loadGIS() {
  const ready = () => globalThis.google?.accounts?.oauth2;
  if (ready()) return Promise.resolve(ready());
  if (gisP) return gisP;
  gisP = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = GIS_SRC; s.async = true;
    s.onload = () => (ready() ? res(ready()) : (gisP = null, rej(fail('load'))));
    s.onerror = () => { gisP = null; s.remove(); rej(fail('load')); };
    document.head.appendChild(s);
  });
  return gisP;
}
/** Start loading the library early (e.g. when the Calendar page opens), so a tap can open the sign-in popup right away. */
export const preload = () => { if (clientId() && !inAndroidShell() && globalThis.navigator?.onLine !== false) loadGIS().catch(() => {}); };

/**
 * Ask Google for a token. Opens Google's sign-in popup (the first time, or once the hour is up), so call it from a tap.
 * write: also ask to add events (only needed to put deep work blocks on Google Calendar).
 */
export async function connect({ write = false } = {}) {
  if (hasToken(write)) return tok;
  if (inAndroidShell()) throw fail('shell');
  const id = clientId();
  if (!id) throw fail('noclient');
  if (globalThis.navigator?.onLine === false) throw fail('offline');
  const oauth = await loadGIS();
  const g = gcal();
  const scope = write || g.write ? SCOPE_WRITE : SCOPE_READ;
  return new Promise((res, rej) => {
    const client = oauth.initTokenClient({
      client_id: id, scope, include_granted_scopes: true,
      callback: (r) => {
        if (!r || r.error) return rej(fail(r?.error === 'access_denied' ? 'denied' : 'auth', r?.error_description || r?.error || ''));
        const ok = write ? oauth.hasGrantedAllScopes(r, SCOPE_WRITE) : oauth.hasGrantedAnyScope(r, SCOPE_READ, SCOPE_WRITE);
        if (!ok) return rej(fail('scope'));
        tok = { access: r.access_token, exp: Date.now() + (+r.expires_in || 3600) * 1000, scope: r.scope || scope };
        try { session()?.setItem(TOKEN_KEY, JSON.stringify(tok)); } catch { /* private mode: memory only */ }
        g.on = true;
        g.write = hasScope(tok.scope, SCOPE_WRITE);
        res(tok);
      },
      error_callback: (e) => rej(fail(e?.type === 'popup_failed_to_open' ? 'blocked' : e?.type === 'popup_closed' ? 'closed' : 'auth')),
    });
    client.requestAccessToken(g.on ? { prompt: '' } : {});
  });
}

async function api(url, { method = 'GET', body } = {}) {
  if (!hasToken()) throw fail('auth');
  let r;
  try {
    r = await fetch(url, { method, headers: { Authorization: `Bearer ${tok.access}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch { throw fail(globalThis.navigator?.onLine === false ? 'offline' : 'net'); }
  if (r.status === 401) { forgetToken(); throw fail('auth'); }
  if (!r.ok) {
    const j = await r.json().catch(() => null), msg = JSON.stringify(j?.error || '');
    if (r.status === 403 && /has not been used|is disabled|accessNotConfigured|SERVICE_DISABLED/i.test(msg)) throw fail('disabled');
    if (r.status === 403 && /insufficient|scope/i.test(msg)) throw fail('scope');
    throw fail('api', String(r.status));
  }
  return r.status === 204 ? null : r.json();
}

/** Fetch the next 14 days from your main Google calendar and keep a copy on the device. Call save() after. */
export async function sync(now = Date.now()) {
  const from = today(now), to = addDays(from, DAYS_AHEAD);
  const q = new URLSearchParams({
    timeMin: parseKey(from).toISOString(), timeMax: parseKey(to).toISOString(), singleEvents: 'true', orderBy: 'startTime',
    maxResults: '250', fields: `summary,items(${FIELDS})`,
  });
  const j = await api(`${API}?${q}`);
  const g = gcal();
  Object.assign(g, { on: true, events: normalize(j?.items), email: String(j?.summary || '').slice(0, 120), at: now, from, to });
  // A block's link to its Google copy survives even if it was booked on another device.
  for (const b of S.schedule || []) { if (b.cat !== 'deep' || b.gcalId) continue; const ev = g.events.find((x) => x.light === b.id); if (ev) b.gcalId = ev.id; }
  return g;
}

/** Put a Light deep work block on your Google calendar (once). Needs a write token: connect({ write: true }) first. Call save() after. */
export async function pushBlock(b) {
  const g = gcal(), have = eventForBlock(b, g.events);
  if (have) { b.gcalId = have.id; return have; }
  if (!hasToken(true)) throw fail('auth');
  const ev = await api(`${API}?fields=${encodeURIComponent(FIELDS)}`, { method: 'POST', body: blockToEvent(b) });
  const [n] = normalize([ev]);
  b.gcalId = String(ev?.id || '');
  if (n) g.events = [...g.events.filter((x) => x.id !== n.id), n];
  return n || null;
}

/** Sign out: tell Google to drop Light's access, and forget the token and the events copy on this device. */
export function disconnect() {
  const t = readTok()?.access;
  forgetToken();
  S.gcal = {};
  for (const b of S.schedule || []) delete b.gcalId;
  if (!t) return;
  try {
    if (globalThis.google?.accounts?.oauth2) globalThis.google.accounts.oauth2.revoke(t, () => {});
    else fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(t)}`, { method: 'POST' }).catch(() => {});
  } catch { /* offline: the token runs out within the hour anyway */ }
}

/** What to tell you when something didn't work. */
export function errorText(e) {
  return ({
    shell: 'Google doesn’t allow its sign-in inside the Light Android app. Open Light in Chrome (or the installed web app) to connect.',
    noclient: 'Add your Google client ID first (see the setup steps below).',
    offline: 'You’re offline. Connect to the internet and try again.',
    load: 'Couldn’t reach Google. Check your internet and try again.',
    blocked: 'The Google sign-in window was blocked. Allow pop-ups for Light and try again.',
    closed: 'Google sign-in was closed before it finished.',
    denied: 'Google sign-in was cancelled, so nothing was connected.',
    scope: 'Light didn’t get permission for your calendar. Connect again and tick the calendar box.',
    disabled: 'The Google Calendar API is turned off in your Google Cloud project. Turn it on (setup step 2) and try again.',
    auth: 'Your Google sign-in ran out. Tap Connect to sign in again.',
    net: 'Couldn’t reach Google Calendar. Check your internet and try again.',
    api: 'Google Calendar didn’t answer properly. Try again in a minute.',
  })[e?.code] || 'Something went wrong with Google Calendar. Try again.';
}
