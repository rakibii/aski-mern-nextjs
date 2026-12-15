import test from 'node:test';
import assert from 'node:assert/strict';
import { isSystemMessage, messageTextFor } from './systemMessage.ts';

const paymentMessage = {
  type: 'system',
  content: 'Payment confirmed for "Physics lab report". This chat is now open 💬',
  meta: {
    kind: 'payment_greeting',
    studentId: 'student-1',
    tutorId: 'tutor-1',
    text: {
      student: 'Thanks for your payment! Karim has started working on "Physics lab report" 🚀',
      tutor: 'Rahim has paid for "Physics lab report". You can start working now 💪',
    },
  },
};

test('the student and the tutor each see their own text', () => {
  assert.equal(messageTextFor(paymentMessage, 'student-1'), paymentMessage.meta.text.student);
  assert.equal(messageTextFor(paymentMessage, 'tutor-1'), paymentMessage.meta.text.tutor);
});

test('anyone else, or a message without both texts, gets the plain content', () => {
  assert.equal(messageTextFor(paymentMessage, 'admin-1'), paymentMessage.content);
  assert.equal(messageTextFor(paymentMessage, null), paymentMessage.content);
  assert.equal(
    messageTextFor({ ...paymentMessage, meta: { ...paymentMessage.meta, text: { student: '' } } }, 'student-1'),
    paymentMessage.content
  );
});

test('messages people send are shown as written', () => {
  const ordinary = { type: 'text', content: 'Hello', meta: paymentMessage.meta };
  assert.equal(isSystemMessage(ordinary), false);
  assert.equal(messageTextFor(ordinary, 'tutor-1'), 'Hello');
  assert.equal(isSystemMessage(paymentMessage), true);
  assert.equal(messageTextFor(undefined, 'tutor-1'), '');
});
