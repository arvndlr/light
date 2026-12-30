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
