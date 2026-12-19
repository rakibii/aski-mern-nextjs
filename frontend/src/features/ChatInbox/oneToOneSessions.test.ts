import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSessionItems,
  dateFromLocalParts,
  localDateTimeParts,
  sessionActions,
  sessionBadgeInfo,
  slotMinutes,
  type BookedSession,
} from './oneToOneSessions.ts';

const now = new Date('2026-12-19T12:00:00Z');
const HOUR = 60 * 60 * 1000;
const at = (hoursFromNow: number) => new Date(now.getTime() + hoursFromNow * HOUR).toISOString();

const booked = (overrides: Partial<BookedSession> = {}): BookedSession => ({
  id: 's1',
  tutorId: 'tutor-1',
  studentId: 'student-1',
  scheduledTime: at(24),
  endTime: at(25),
  duration: 60,
  slot: '16:00-17:00',
  price: 500,
  status: 'scheduled',
  paymentStatus: 'paid',
  ...overrides,
});

const work = (overrides: Record<string, unknown> = {}) => ({
  _id: 'a1',
  title: 'Survey data cleaning',
  student: 'student-1',
  assignedTutor: 'tutor-1',
  requestOneToOneSession: true,
  submissionDetails: { oneToOneSessionCompleted: false },
  ...overrides,
});

test('sessions with a time come first, soonest first; ones without a time last', () => {
  const items = buildSessionItems(
    [booked({ id: 'later', scheduledTime: at(48), endTime: at(49) }), booked({ id: 'soon' })],
    [work({ _id: 'untimed' }), work({ _id: 'timed', oneToOneSchedule: { at: at(30), minutes: 45 } })],
    now
  );
  assert.deepEqual(
    items.map((item) => item.id),
    ['soon', 'timed', 'later', 'untimed']
  );
  const timed = items.find((item) => item.id === 'timed')!;
  assert.equal(timed.source, 'assignment');
  assert.equal(timed.minutes, 45);
  assert.equal(timed.end?.toISOString(), new Date(now.getTime() + 30 * HOUR + 45 * 60 * 1000).toISOString());
  assert.equal(items.find((item) => item.id === 'untimed')!.state, 'no_time');
});

test('work without a 1:1 session, or whose session is done, is left out', () => {
  const items = buildSessionItems(
    [booked({ status: 'cancelled' }), booked({ id: 'done', status: 'completed' })],
    [work({ requestOneToOneSession: false }), work({ _id: 'a2', submissionDetails: { oneToOneSessionCompleted: true } })],
    now
  );
  assert.equal(items.length, 0);
});

test('states follow the clock', () => {
  const [upcoming, live, ended, unpaid] = buildSessionItems(
    [
      booked({ id: 'upcoming', scheduledTime: at(2), endTime: at(3) }),
      booked({ id: 'live', scheduledTime: at(-0.5), endTime: at(0.5) }),
      booked({ id: 'ended', scheduledTime: at(-3), endTime: at(-2) }),
      booked({ id: 'unpaid', status: 'pending_payment', paymentStatus: 'pending', scheduledTime: at(5), endTime: at(6) }),
    ],
    [],
    now
  ).sort((a, b) => ['upcoming', 'live', 'ended', 'unpaid'].indexOf(a.id) - ['upcoming', 'live', 'ended', 'unpaid'].indexOf(b.id));
  assert.equal(upcoming.state, 'upcoming');
  assert.equal(live.state, 'live');
  assert.equal(ended.state, 'ended');
  assert.equal(unpaid.state, 'awaiting_payment');
});

test('the badge says scheduled only when a session with a time is coming up', () => {
  const coming = buildSessionItems([booked()], [work()], now);
  assert.deepEqual(sessionBadgeInfo(coming), { label: '1:1 session scheduled', tone: 'progress', dot: true, count: undefined });

  const two = buildSessionItems([booked(), booked({ id: 's2', scheduledTime: at(50), endTime: at(51) })], [], now);
  assert.equal(sessionBadgeInfo(two).count, 2);

  assert.equal(sessionBadgeInfo(buildSessionItems([], [work()], now)).label, '1:1 session: no time yet');
  assert.equal(
    sessionBadgeInfo(buildSessionItems([booked({ status: 'pending_payment' })], [], now)).label,
    '1:1 session: awaiting payment'
  );
  assert.equal(
    sessionBadgeInfo(buildSessionItems([booked({ scheduledTime: at(-3), endTime: at(-2) })], [], now)).label,
    '1:1 session ended'
  );
  assert.equal(sessionBadgeInfo([], 1).label, '1:1 session done');
  assert.equal(sessionBadgeInfo([], 0).label, '1:1 session: none');
});

test('booked sessions: the student moves, cancels, marks done; the tutor can cancel', () => {
  const [upcoming] = buildSessionItems([booked()], [], now);
  assert.deepEqual(sessionActions(upcoming, 'student-1'), {
    setTime: false,
    removeTime: false,
    reschedule: true,
    cancel: true,
    markDone: false,
    pay: false,
  });
  const tutor = sessionActions(upcoming, 'tutor-1');
  assert.equal(tutor.reschedule, false);
  assert.equal(tutor.cancel, true);
  assert.equal(tutor.markDone, false);

  const [ended] = buildSessionItems([booked({ scheduledTime: at(-3), endTime: at(-2) })], [], now);
  assert.equal(sessionActions(ended, 'student-1').markDone, true);
  assert.equal(sessionActions(ended, 'student-1').cancel, false, 'a paid session cannot be cancelled once it ended');
  assert.equal(sessionActions(ended, 'student-1').reschedule, false);

  const [unpaid] = buildSessionItems(
    [booked({ status: 'pending_payment', checkoutUrl: 'https://pay.example/x' })],
    [],
    now
  );
  assert.equal(sessionActions(unpaid, 'student-1').pay, true);
  assert.equal(sessionActions(unpaid, 'student-1').cancel, true);
  assert.equal(sessionActions(unpaid, 'tutor-1').cancel, false);

  // Someone else in a group chat can do nothing
  assert.ok(!Object.values(sessionActions(upcoming, 'someone-else')).some(Boolean));
});

test('a session that came with work: both of them set, change or remove its time', () => {
  const [untimed] = buildSessionItems([], [work()], now);
  assert.equal(sessionActions(untimed, 'student-1').setTime, true);
  assert.equal(sessionActions(untimed, 'tutor-1').setTime, true);
  assert.equal(sessionActions(untimed, 'tutor-1').removeTime, false);

  const [timed] = buildSessionItems([], [work({ oneToOneSchedule: { at: at(5), minutes: 60 } })], now);
  assert.equal(sessionActions(timed, 'student-1').removeTime, true);
  assert.equal(sessionActions(timed, 'tutor-1').removeTime, true);
  assert.equal(sessionActions(timed, 'tutor-1').cancel, false);
});

test('local date and time round-trip; slot lengths', () => {
  const date = dateFromLocalParts('2026-12-22', '16:30')!;
  assert.deepEqual(localDateTimeParts(date), { date: '2026-12-22', time: '16:30' });
  assert.equal(dateFromLocalParts('2026-12-22', ''), null);
  assert.equal(dateFromLocalParts('22/12/2026', '16:30'), null);
  assert.equal(slotMinutes('16:00-17:00'), 60);
  assert.equal(slotMinutes('09:30-10:00'), 30);
  assert.equal(slotMinutes('bad'), null);
});
