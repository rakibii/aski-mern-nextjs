import test from 'node:test';
import assert from 'node:assert/strict';
import {
  durationLabel,
  moreTimeLabel,
  extendedDeadline,
  idOf,
  firstNameOf,
} from './extraTime.ts';

test('durations read as hours or whole days', () => {
  assert.equal(durationLabel(12), '12 hours');
  assert.equal(durationLabel(1), '1 hour');
  assert.equal(durationLabel(24), '1 day');
  assert.equal(durationLabel(48), '2 days');
  assert.equal(durationLabel(168), '7 days');
  assert.equal(durationLabel(36), '36 hours');
  assert.equal(moreTimeLabel(24), '1 more day');
  assert.equal(moreTimeLabel(72), '3 more days');
  assert.equal(moreTimeLabel(12), '12 more hours');
});

test('extra time counts from now when the deadline has passed', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  const passed = '2026-12-18T12:00:00Z';
  assert.equal(extendedDeadline(passed, 24, now).toISOString(), '2026-12-20T12:00:00.000Z');
});

test('extra time counts from the deadline when it is still ahead', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  const ahead = '2026-12-20T00:00:00Z';
  assert.equal(extendedDeadline(ahead, 12, now).toISOString(), '2026-12-20T12:00:00.000Z');
});

test('ids and names work for plain and populated fields', () => {
  assert.equal(idOf('abc'), 'abc');
  assert.equal(idOf({ _id: 'abc', name: 'Rashed Islam' }), 'abc');
  assert.equal(idOf(null), '');
  assert.equal(firstNameOf({ _id: 'abc', name: 'Rashed Islam' }), 'Rashed');
  assert.equal(firstNameOf('abc'), '');
});
