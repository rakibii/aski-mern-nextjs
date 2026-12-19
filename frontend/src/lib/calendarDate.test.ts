import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDateParam, toDateParam } from './calendarDate.ts';

test('a day goes into the link and comes back as the same local day', () => {
  const day = new Date(2026, 11, 19);
  assert.equal(toDateParam(day), '2026-12-19');
  const parsed = parseDateParam('2026-12-19');
  assert.ok(parsed);
  assert.equal(parsed.getFullYear(), 2026);
  assert.equal(parsed.getMonth(), 11);
  assert.equal(parsed.getDate(), 19);
});

test('single-digit months and days are padded', () => {
  assert.equal(toDateParam(new Date(2027, 0, 5)), '2027-01-05');
});

test('bad or missing values are ignored', () => {
  assert.equal(parseDateParam(null), null);
  assert.equal(parseDateParam(''), null);
  assert.equal(parseDateParam('19-12-2026'), null);
  assert.equal(parseDateParam('2026-02-31'), null);
  assert.equal(parseDateParam('2026-12-19T00:00'), null);
});
