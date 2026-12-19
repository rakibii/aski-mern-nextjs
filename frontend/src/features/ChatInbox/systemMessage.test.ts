import test from 'node:test';
import assert from 'node:assert/strict';
import { formatNoticeTime, isSystemMessage, messageTextFor } from './systemMessage.ts';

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

test('a time in a notice ({when}) is shown in the reader\'s own time zone', () => {
  const at = '2026-12-22T05:00:00.000Z';
  const notice = {
    type: 'system',
    content: '1:1 session moved to Tue 22 Dec, 05:00 UTC 🔄',
    meta: {
      kind: 'session_moved',
      when: at,
      studentId: 'student-1',
      tutorId: 'tutor-1',
      text: { student: 'You moved the 1:1 session to {when} 🔄', tutor: 'Nadia moved the 1:1 session to {when} 🔄' },
    },
  };
  const local = formatNoticeTime(at);
  assert.match(local, /^[A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}, \d{1,2}:\d{2} (AM|PM)$/);
  assert.equal(messageTextFor(notice, 'student-1'), `You moved the 1:1 session to ${local} 🔄`);
  assert.equal(messageTextFor(notice, 'tutor-1'), `Nadia moved the 1:1 session to ${local} 🔄`);
  // Others get the stored content, which has the time in UTC.
  assert.equal(messageTextFor(notice, 'admin-1'), notice.content);
  // A notice whose time is missing still reads as a sentence.
  assert.equal(
    messageTextFor({ ...notice, meta: { ...notice.meta, when: undefined } }, 'student-1'),
    'You moved the 1:1 session to the planned time 🔄'
  );
});
