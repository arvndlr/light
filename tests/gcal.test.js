// Google Calendar sync: the pure parts (events, agenda, clashes, block → event, client ID) and that
// nothing goes to the network while signed out.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { replaceState, migrate, DEFAULTS, S } from '../js/store.js';
import {
  normalize, spanOn, eventsOn, agenda, clashes, eventForBlock, blockToEvent, safeLink, validClientId, clientId, connected, hasToken,
  connect, disconnect, errorText, gcal, SCOPE_READ, SCOPE_WRITE, layoutDay, freeGaps, colorOf, dayItems, EVENT_COLORS, DEFAULT_COLOR,
} from '../js/gcal.js';
import { planDeepBlock } from '../js/deep.js';
import { today, addDays, parseKey } from '../js/util.js';

const T = today();
const at = (k, h, m = 0) => { const d = parseKey(k); d.setHours(h, m); return d.toISOString(); };
const ev = (id, k, h1, h2, extra = {}) => ({ id, status: 'confirmed', summary: `Event ${id}`, htmlLink: `https://www.google.com/calendar/event?eid=${id}`, start: { dateTime: at(k, h1) }, end: { dateTime: at(k, h2) }, ...extra });
beforeEach(() => { const s = DEFAULTS(); s.profile = { name: 'Test', goals: [], why: '', created: T }; replaceState(s); });

test('scopes are the narrow "owned" ones', () => {
  assert.equal(SCOPE_READ, 'https://www.googleapis.com/auth/calendar.events.owned.readonly');
  assert.equal(SCOPE_WRITE, 'https://www.googleapis.com/auth/calendar.events.owned');
});

test('old data gets an empty Google Calendar record and keeps everything else', () => {
  const old = DEFAULTS(); delete old.gcal; old.schedule = [{ id: 'x', cat: 'deep', start: '08:00', end: '08:50', date: T }];
  const m = migrate(old);
  assert.deepEqual(m.gcal, {});
  assert.equal(m.schedule.length, 1);
  assert.equal(m.settings.gcalClientId, '');
  assert.equal(connected(), false);
});

test('normalize keeps what Light needs and drops cancelled or broken events', () => {
  const n = normalize([
    ev('a', T, 9, 10, { location: 'Room 301' }),
    { id: 'b', status: 'cancelled', start: { dateTime: at(T, 9) } },
    { id: 'c', start: { date: T }, end: { date: addDays(T, 1) }, summary: '' },
    { id: 'd', start: { dateTime: 'nope' } },
    { id: 'e', start: { dateTime: at(T, 9) }, end: { dateTime: at(T, 10) }, htmlLink: 'https://evil.example/x', extendedProperties: { private: { lightBlock: 'blk' } } },
    null,
  ]);
  assert.deepEqual(n.map((x) => x.id), ['a', 'c', 'e']);
  assert.equal(n[0].loc, 'Room 301');
  assert.equal(n[1].allDay, true);
  assert.equal(n[1].t, '(No title)');
  assert.equal(n[2].link, '', 'links outside Google Calendar are dropped');
  assert.equal(n[2].light, 'blk');
});

test('safe links: only Google Calendar over https', () => {
  assert.ok(safeLink('https://www.google.com/calendar/event?eid=1'));
  assert.ok(safeLink('https://calendar.google.com/calendar/u/0/r'));
  assert.equal(safeLink('http://www.google.com/calendar'), '');
  assert.equal(safeLink('javascript:alert(1)'), '');
  assert.equal(safeLink('https://google.com.evil.example/'), '');
});

test('events land on the right days, including all-day and overnight ones', () => {
  const [timed, allDay, overnight] = normalize([
    ev('a', T, 9, 10),
    { id: 'b', start: { date: T }, end: { date: addDays(T, 2) } },
    { id: 'c', start: { dateTime: at(T, 22) }, end: { dateTime: at(addDays(T, 1), 2) } },
  ]);
  assert.deepEqual(spanOn(timed, T), { s: 540, e: 600, allDay: false, cont: false });
  assert.equal(spanOn(timed, addDays(T, 1)), null);
  assert.ok(spanOn(allDay, addDays(T, 1)).allDay);
  assert.equal(spanOn(allDay, addDays(T, 2)), null, 'all-day end date is exclusive');
  assert.deepEqual(spanOn(overnight, T), { s: 1320, e: 1440, allDay: false, cont: false });
  assert.deepEqual(spanOn(overnight, addDays(T, 1)), { s: 0, e: 120, allDay: false, cont: true });
  assert.deepEqual(eventsOn(T, [timed, overnight, allDay]).map((x) => x.id), ['b', 'a', 'c'], 'all-day first, then by time');
});

test('clashes: a deep work block that overlaps a meeting, but not its own copy on Google', () => {
  const b = planDeepBlock({ date: T, start: '09:30', mins: 50, title: 'Lecture slides' });
  const events = normalize([ev('m', T, 9, 10), ev('n', T, 11, 12), { ...ev('own', T, 9, 10), extendedProperties: { private: { lightBlock: b.id } } }]);
  assert.deepEqual(clashes(b, T, events).map((x) => x.id), ['m']);
  assert.equal(eventForBlock(b, events).id, 'own');
});

test('agenda: Google events plus deep work blocks that are not on Google yet, only days with something on', () => {
  const b1 = planDeepBlock({ date: T, start: '08:00', mins: 50, title: 'Capstone' });
  const b2 = planDeepBlock({ date: addDays(T, 1), start: '13:00', mins: 25 });
  b2.gcalId = 'g2';
  gcal().events = normalize([ev('x', T, 10, 11), ev('g2', addDays(T, 1), 13, 14), ev('far', addDays(T, 20), 9, 10)]);
  const a = agenda(T, 14);
  assert.deepEqual(a.map((d) => d.k), [T, addDays(T, 1)]);
  assert.deepEqual(a[0].items.map((i) => i.kind), ['light', 'g']);
  assert.equal(a[0].items[0].b.id, b1.id);
  assert.deepEqual(a[1].items.map((i) => i.id || i.b?.id), ['g2'], 'a block already on Google shows once');
});

test('a deep work block becomes a Google event in your time zone, tagged with its Light id', () => {
  const b = planDeepBlock({ date: '2027-01-04', start: '23:30', mins: 50, title: 'Write CPET 240 lab' });
  const e = blockToEvent(b, 'Asia/Manila');
  assert.equal(e.summary, 'Deep work: Write CPET 240 lab');
  assert.deepEqual(e.start, { dateTime: '2027-01-04T23:30:00', timeZone: 'Asia/Manila' });
  assert.deepEqual(e.end, { dateTime: '2027-01-05T00:20:00', timeZone: 'Asia/Manila' }, 'past midnight ends the next day');
  assert.equal(e.extendedProperties.private.lightBlock, b.id);
});

test('client ID: only real Google web client IDs count, and this device wins over config', () => {
  assert.equal(validClientId('123-abc.apps.googleusercontent.com'), true);
  assert.equal(validClientId('GOCSPX-secret'), false);
  assert.equal(validClientId(''), false);
  assert.ok(validClientId(clientId()), 'the built-in ID from js/config.js is valid');
  S.settings.gcalClientId = ' 123-abc.apps.googleusercontent.com ';
  assert.equal(clientId(), '123-abc.apps.googleusercontent.com');
});

test('signed out, nothing touches the network', async () => {
  const realFetch = globalThis.fetch; let calls = 0;
  globalThis.fetch = () => { calls++; return Promise.reject(new Error('no')); };
  try {
    assert.equal(hasToken(), false);
    S.settings.gcalClientId = 'not-an-id';
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
    await assert.rejects(connect(), (e) => e.code === 'offline');
    disconnect();
    assert.equal(calls, 0);
    assert.deepEqual(S.gcal, {});
  } finally { globalThis.fetch = realFetch; }
});

test('disconnect forgets the copy and the links on blocks, but keeps the blocks', () => {
  const b = planDeepBlock({ date: T, start: '08:00' }); b.gcalId = 'g1';
  Object.assign(gcal(), { on: true, email: 'me@example.com', events: normalize([ev('g1', T, 8, 9)]) });
  disconnect();
  assert.deepEqual(S.gcal, {});
  assert.equal(S.schedule.length, 1);
  assert.equal(S.schedule[0].gcalId, undefined);
});

test('every error has a plain message', () => {
  for (const c of ['shell', 'noclient', 'offline', 'load', 'blocked', 'closed', 'denied', 'scope', 'disabled', 'auth', 'net', 'api', 'other']) assert.ok(errorText({ code: c }).length > 10, c);
});

test('calendar layout: overlapping events sit side by side, others get the full width', () => {
  const l = layoutDay([{ s: 540, e: 600 }, { s: 570, e: 630 }, { s: 600, e: 660 }, { s: 700, e: 720 }]);
  assert.deepEqual(l.map((x) => [x.col, x.cols]), [[0, 2], [1, 2], [0, 2], [0, 1]]);
  assert.deepEqual(layoutDay([]), []);
  const three = layoutDay([{ s: 600, e: 700 }, { s: 600, e: 700 }, { s: 600, e: 700 }]);
  assert.deepEqual(three.map((x) => x.col).sort(), [0, 1, 2]);
  assert.ok(three.every((x) => x.cols === 3));
});

test('free time: gaps long enough for deep work, ignoring all-day events', () => {
  const items = [{ s: 540, e: 600 }, { s: 700, e: 760 }, { allDay: true, s: 0, e: 1440 }];
  assert.deepEqual(freeGaps(items, 480, 1020, 50), [{ s: 480, e: 540 }, { s: 600, e: 700 }, { s: 760, e: 1020 }]);
  assert.deepEqual(freeGaps(items, 480, 1020, 120), [{ s: 760, e: 1020 }]);
  assert.deepEqual(freeGaps([{ s: 400, e: 1100 }], 480, 1020), []);
});

test('event colors follow Google Calendar, with a default blue', () => {
  const [a, b, c] = normalize([{ ...ev('a', T, 9, 10), colorId: '11' }, ev('b', T, 9, 10), { ...ev('c', T, 9, 10), colorId: '99' }]);
  assert.equal(colorOf(a), EVENT_COLORS[11]);
  assert.equal(colorOf(b), DEFAULT_COLOR);
  assert.equal(colorOf(c), DEFAULT_COLOR, 'unknown color ids fall back');
});

test('one day for the timeline: events and Light-only deep work, with clashes', () => {
  const b = planDeepBlock({ date: T, start: '09:30', mins: 50, title: 'Slides' });
  gcal().events = normalize([ev('m', T, 9, 10)]);
  const items = dayItems(T);
  assert.deepEqual(items.map((x) => x.kind), ['g', 'light']);
  assert.equal(items[1].b.id, b.id);
  assert.equal(items[1].clash[0].id, 'm');
  assert.deepEqual(dayItems(addDays(T, 1)), []);
});
