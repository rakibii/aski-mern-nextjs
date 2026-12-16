import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IDLE_TYPING_STATE,
  nextTypingStart,
  TYPING_EXPIRE_MS,
  TYPING_RESEND_MS,
  typingStopTarget,
} from './typing.ts';

test('the first key press sends a typing signal', () => {
  const { state, send } = nextTypingStart(IDLE_TYPING_STATE, 'chat-1', 1_000);
  assert.equal(send, true);
  assert.deepEqual(state, { chatId: 'chat-1', sentAt: 1_000 });
});

test('steady typing sends one signal every few seconds, not one per key', () => {
  let state = IDLE_TYPING_STATE;
  let sent = 0;
  // 10 seconds of typing, a key every 100 ms
  for (let now = 0; now <= 10_000; now += 100) {
    const next = nextTypingStart(state, 'chat-1', now);
    state = next.state;
    if (next.send) sent += 1;
  }
  assert.equal(sent, Math.floor(10_000 / TYPING_RESEND_MS) + 1);
});

test('typing in another chat signals that chat straight away', () => {
  const first = nextTypingStart(IDLE_TYPING_STATE, 'chat-1', 1_000);
  const other = nextTypingStart(first.state, 'chat-2', 1_100);
  assert.equal(other.send, true);
  assert.equal(other.state.chatId, 'chat-2');
});

test('the stop signal goes to the chat that was signalled, or nowhere', () => {
  assert.equal(typingStopTarget(IDLE_TYPING_STATE), null);
  const { state } = nextTypingStart(IDLE_TYPING_STATE, 'chat-9', 1_000);
  assert.equal(typingStopTarget(state), 'chat-9');
});

test('the indicator outlives the gap between repeated signals', () => {
  // Otherwise "typing…" would flicker off between two signals
  assert.ok(TYPING_EXPIRE_MS > TYPING_RESEND_MS);
});
