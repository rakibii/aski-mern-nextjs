import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAssignmentUpdate,
  canEditAssignment,
  isBudgetLocked,
  isEditableStatus,
} from './editAssignment.ts';

const owner = 'student-1';

test('the student can edit until a proposal is accepted', () => {
  for (const status of ['draft', 'pending', 'created', 'proposal_received']) {
    assert.equal(canEditAssignment({ status, student: { _id: owner } }, owner), true, status);
  }
  for (const status of ['proposal_accepted', 'in_progress', 'submitted', 'completed', 'cancelled']) {
    assert.equal(isEditableStatus(status), false, status);
    assert.equal(canEditAssignment({ status, student: { _id: owner } }, owner), false, status);
  }
});

test('nobody else can edit, and a missing user or assignment means no edit', () => {
  assert.equal(canEditAssignment({ status: 'created', student: { _id: owner } }, 'tutor-9'), false);
  assert.equal(canEditAssignment({ status: 'created', student: owner }, owner), true);
  assert.equal(canEditAssignment({ status: 'created', student: { _id: owner } }, undefined), false);
  assert.equal(canEditAssignment(null, owner), false);
});

test('the price is locked once a tutor is chosen or paid', () => {
  assert.equal(isBudgetLocked({ assignedTutor: { _id: 't' } }), true);
  assert.equal(isBudgetLocked({ paymentStatus: 'paid' }), true);
  assert.equal(isBudgetLocked({ paymentStatus: 'pending' }), false);
});

const fields = {
  title: '  Calculus help ',
  description: ' Chapter 3 ',
  subject: 'Mathematics',
  deadline: '2027-01-05T10:00:00.000Z',
  topics: [] as string[],
  budget: 500,
};

test('without new files the update is plain JSON, so topics can be cleared', () => {
  const body = buildAssignmentUpdate(fields, { budgetLocked: false });
  assert.deepEqual(body, {
    title: 'Calculus help',
    description: 'Chapter 3',
    subject: 'Mathematics',
    deadline: '2027-01-05T10:00:00.000Z',
    topics: [],
    budget: 500,
  });
});

test('a locked or empty budget is not sent', () => {
  const locked = buildAssignmentUpdate(fields, { budgetLocked: true }) as Record<string, unknown>;
  assert.equal('budget' in locked, false);
  const empty = buildAssignmentUpdate({ ...fields, budget: undefined }, { budgetLocked: false }) as Record<string, unknown>;
  assert.equal('budget' in empty, false);
});

test('new files turn the update into a form with every field', () => {
  const file = new File(['x'], 'notes.pdf', { type: 'application/pdf' });
  const form = buildAssignmentUpdate(
    { ...fields, topics: ['Limits', 'Derivatives'] },
    { budgetLocked: false, newFiles: [file] }
  );
  assert.ok(form instanceof FormData);
  assert.equal(form.get('title'), 'Calculus help');
  assert.equal(form.get('budget'), '500');
  assert.deepEqual(form.getAll('topics'), ['Limits', 'Derivatives']);
  assert.equal(form.getAll('attachments').length, 1);
});

test('a form with no topics sends one empty entry so the server clears them', () => {
  const file = new File(['x'], 'notes.pdf', { type: 'application/pdf' });
  const form = buildAssignmentUpdate(fields, { budgetLocked: false, newFiles: [file] }) as FormData;
  assert.deepEqual(form.getAll('topics'), ['']);
});
