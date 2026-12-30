import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TABS, MAIN_TABS, MORE_TABS, MORE_INFO, isTab, isMain, inMore } from '../js/nav.js';
import { ICON_NAMES } from '../js/icons.js';

test('bottom bar keeps four main tabs plus More', () => {
  assert.deepEqual(MAIN_TABS, ['today', 'habits', 'focus', 'money']);
  assert.ok(MAIN_TABS.length + 1 <= 5, 'at most five slots on a phone');
  assert.ok(ICON_NAMES.includes('grid'), 'More button icon exists');
});

test('every page is reachable: on the bar or under More, never both', () => {
  const ids = TABS.map(([id]) => id);
  assert.deepEqual([...MAIN_TABS, ...MORE_TABS.map(([id]) => id)].sort(), [...ids].sort());
  for (const id of ids) assert.notEqual(isMain(id), inMore(id), id);
  for (const [id, ic] of TABS) assert.ok(ICON_NAMES.includes(ic), `${id} icon`);
});

test('every More page says what is inside', () => {
  for (const [id] of MORE_TABS) assert.ok(MORE_INFO[id]?.length > 5, id);
});

test('unknown pages are neither main nor More', () => {
  assert.equal(isTab('stats'), false);
  assert.equal(inMore('nope'), false);
});

test('simple mode keeps the essentials and only tucks the extras away', async () => {
  const { EXTRA_TABS, shownTabs, moreTabs } = await import('../js/nav.js');
  const simple = shownTabs(true).map(([id]) => id);
  for (const id of [...MAIN_TABS, 'calendar']) assert.ok(simple.includes(id), `${id} stays in simple mode`);
  for (const id of EXTRA_TABS) assert.ok(!simple.includes(id), `${id} is tucked away`);
  assert.deepEqual(shownTabs(false), TABS, 'more features shows every page');
  assert.deepEqual(moreTabs(true).map(([id]) => id), ['calendar']);
  assert.deepEqual(moreTabs(false), MORE_TABS);
});

test('simple mode is on by default and keeps every stored setting', async () => {
  const { DEFAULTS, migrate } = await import('../js/store.js');
  assert.equal(DEFAULTS().settings.simple, true);
  const old = migrate({ v: 3, profile: { name: 'A', goals: [] }, settings: { budget: 9000, theme: 'light' }, tx: [{ id: 'x', date: '2026-12-01', type: 'out', amount: 5, cat: 'food' }] });
  assert.equal(old.settings.simple, true, 'existing users get simple mode');
  assert.equal(old.settings.budget, 9000);
  assert.equal(old.tx.length, 1, 'records are kept');
  assert.equal(migrate({ settings: { simple: false } }).settings.simple, false, 'more features stays on once chosen');
});
