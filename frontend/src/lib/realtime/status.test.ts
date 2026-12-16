import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getRealtimeState,
  noticeDelayMs,
  noticeText,
  setRealtimeStatus,
  shouldShowNotice,
  subscribeRealtimeStatus,
  SERVER_REALTIME_STATE,
  type RealtimeState,
} from './status.ts';

const at = (status: RealtimeState['status'], since: number): RealtimeState => ({ status, since });

test('a short drop is never mentioned; a long one is', () => {
  const dropped = at('reconnecting', 1_000);
  assert.equal(shouldShowNotice(dropped, 1_000 + 3_999), false);
  assert.equal(shouldShowNotice(dropped, 1_000 + 4_000), true);
});

test('going offline is mentioned sooner than a reconnect, a slow first connection much later', () => {
  const offline = noticeDelayMs('offline');
  const reconnecting = noticeDelayMs('reconnecting');
  const connecting = noticeDelayMs('connecting');
  assert.ok(offline !== null && reconnecting !== null && connecting !== null);
  assert.ok(offline < reconnecting);
  assert.ok(reconnecting < connecting);
});

test('connected and signed-out states never show a notice', () => {
  assert.equal(shouldShowNotice(at('connected', 1), 10_000_000), false);
  assert.equal(shouldShowNotice(at('signed-out', 1), 10_000_000), false);
  assert.equal(noticeText('connected'), '');
  assert.equal(noticeText('signed-out'), '');
});

test('the server-rendered state shows nothing, so the first paint has no notice', () => {
  assert.equal(shouldShowNotice(SERVER_REALTIME_STATE, Date.now()), false);
  assert.ok(Object.isFrozen(SERVER_REALTIME_STATE));
});

test('listeners hear about real changes only, and can stop listening', () => {
  let calls = 0;
  const stop = subscribeRealtimeStatus(() => {
    calls += 1;
  });
  try {
    setRealtimeStatus('connected', 5_000);
    const first = getRealtimeState();
    assert.deepEqual(first, { status: 'connected', since: 5_000 });

    // Same status again: no new state object, no re-render
    setRealtimeStatus('connected', 6_000);
    assert.equal(getRealtimeState(), first);
    assert.equal(calls, 1);

    setRealtimeStatus('reconnecting', 7_000);
    assert.equal(calls, 2);
    assert.deepEqual(getRealtimeState(), { status: 'reconnecting', since: 7_000 });
  } finally {
    stop();
  }
  setRealtimeStatus('connected', 8_000);
  assert.equal(calls, 2);
});
