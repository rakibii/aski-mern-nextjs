import test from 'node:test';
import assert from 'node:assert/strict';
import { assignmentBadges, countBadges, statusBadge } from './assignmentBadges.ts';

const now = new Date('2026-12-19T12:00:00Z');
const hoursFromNow = (hours: number) => new Date(now.getTime() + hours * 3600e3).toISOString();
const labels = (assignment: any) => assignmentBadges(assignment, now).map((badge) => badge.label);

test('work paid in the last day is New', () => {
  assert.deepEqual(
    labels({ status: 'in_progress', deadline: hoursFromNow(72), paymentGateway: { verifiedAt: hoursFromNow(-3) } }),
    ['New', 'In progress']
  );
  assert.deepEqual(
    labels({ status: 'in_progress', deadline: hoursFromNow(72), paymentGateway: { verifiedAt: hoursFromNow(-30) } }),
    ['In progress']
  );
  // No payment date: when it was posted
  assert.deepEqual(labels({ status: 'in_progress', deadline: hoursFromNow(72), createdAt: hoursFromNow(-2) }), [
    'New',
    'In progress',
  ]);
});

test('overdue work shows Overdue, also before the server has marked it', () => {
  assert.deepEqual(labels({ status: 'overdue', deadline: hoursFromNow(-6) }), ['Overdue']);
  assert.deepEqual(
    labels({ status: 'in_progress', deadline: hoursFromNow(-0.1), createdAt: hoursFromNow(-1) }),
    ['Overdue']
  );
});

test('the last day before the deadline is Due soon', () => {
  assert.deepEqual(labels({ status: 'in_progress', deadline: hoursFromNow(5), createdAt: hoursFromNow(-48) }), [
    'In progress',
    'Due soon',
  ]);
  // Delivered work is not due soon
  assert.deepEqual(labels({ status: 'submitted', deadline: hoursFromNow(5) }), ['Submitted']);
});

test('a request for more time, and a deadline the student extended', () => {
  assert.deepEqual(
    labels({ status: 'overdue', deadline: hoursFromNow(-6), overdueExtension: { status: 'pending' } }),
    ['Overdue', 'Time requested']
  );
  const newDeadline = hoursFromNow(30);
  assert.deepEqual(
    labels({
      status: 'in_progress',
      deadline: newDeadline,
      createdAt: hoursFromNow(-72),
      overdueExtension: { status: 'approved', newDeadline },
    }),
    ['In progress', 'Extended']
  );
  // An older extension whose deadline has since changed is not shown
  assert.deepEqual(
    labels({
      status: 'in_progress',
      deadline: hoursFromNow(60),
      createdAt: hoursFromNow(-72),
      overdueExtension: { status: 'approved', newDeadline },
    }),
    ['In progress']
  );
});

test('status labels', () => {
  assert.equal(statusBadge('revision_requested').label, 'Revision');
  assert.equal(statusBadge('proposal_accepted').label, 'Accepted');
  assert.equal(statusBadge('submission_pending').label, 'In progress');
  assert.equal(statusBadge('something_else').label, 'Something else');
});

test('counts for the status bar', () => {
  const counts = countBadges(
    [
      { status: 'overdue', deadline: hoursFromNow(-6), overdueExtension: { status: 'pending' } },
      { status: 'in_progress', deadline: hoursFromNow(5), createdAt: hoursFromNow(-2) },
      { status: 'in_progress', deadline: hoursFromNow(50), createdAt: hoursFromNow(-50) },
    ],
    now
  );
  assert.equal(counts.overdue, 1);
  assert.equal(counts['time-requested'], 1);
  assert.equal(counts.new, 1);
  assert.equal(counts['due-soon'], 1);
  assert.equal(counts['status:In progress'], 2);
});
