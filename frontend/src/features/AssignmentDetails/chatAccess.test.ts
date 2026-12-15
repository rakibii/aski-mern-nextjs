import test from 'node:test';
import assert from 'node:assert/strict';
import { isAssignmentChatOpen } from './chatAccess.ts';

test('no chat before the student pays', () => {
  assert.equal(isAssignmentChatOpen(undefined), false);
  assert.equal(isAssignmentChatOpen({}), false);
  assert.equal(isAssignmentChatOpen({ paymentStatus: 'pending' }), false);
  assert.equal(isAssignmentChatOpen({ paymentStatus: null }), false);
});

test('the chat is open once the payment has cleared, and stays open', () => {
  assert.equal(isAssignmentChatOpen({ paymentStatus: 'paid' }), true);
  assert.equal(isAssignmentChatOpen({ paymentStatus: 'disputed' }), true);
  assert.equal(isAssignmentChatOpen({ paymentStatus: 'refunded' }), true);
});
