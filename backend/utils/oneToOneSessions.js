// 1:1 sessions between a student and a tutor, as the chat's "1:1 session"
// pop-up shows them. There are two kinds:
//
// - Booked live sessions (models/Session.js): the student picks one of the
//   tutor's slots and pays for it. The student can move it to another slot,
//   either of them can cancel it (a paid one is refunded), and the student
//   marks it done, which pays the tutor.
// - The 1:1 session a student asked for with an assignment ("Request 1:1
//   Session" when posting it). It is part of the paid work, so it has no
//   payment of its own. Either of them can set a time for it, change it or
//   remove it; the tutor ticks it off when submitting the work.
//
// Each change posts a short notice from Aski in the pair's chat. The time in a
// notice is written as {when} and each reader sees it in their own time zone
// (frontend features/ChatInbox/systemMessage.ts); the stored content, which
// admins see, carries the time in UTC.

export const WHEN_TOKEN = '{when}';

export const ONE_TO_ONE_NOTICE_KINDS = {
  booked: 'session_booked',
  moved: 'session_moved',
  cancelled: 'session_cancelled',
  done: 'session_done',
  timeSet: 'one_to_one_time_set',
  timeMoved: 'one_to_one_time_moved',
  timeCleared: 'one_to_one_time_cleared',
};

export const ONE_TO_ONE_MIN_MINUTES = 15;
export const ONE_TO_ONE_MAX_MINUTES = 240;
export const ONE_TO_ONE_DEFAULT_MINUTES = 60;
const MAX_DAYS_AHEAD = 365;
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

// Work whose included 1:1 session can still be planned: paid and not finished.
export const ONE_TO_ONE_OPEN_STATUSES = [
  'assigned',
  'in_progress',
  'submission_pending',
  'revision_requested',
  'submitted',
  'overdue',
];

const MAX_TITLE_LENGTH = 40;

const firstNameOf = (name) => (typeof name === 'string' ? name.trim().split(/\s+/)[0] : '');

const shortTitle = (title) => {
  const text = typeof title === 'string' ? title.trim() : '';
  return text.length > MAX_TITLE_LENGTH ? `${text.slice(0, MAX_TITLE_LENGTH - 3)}...` : text;
};

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (value) => String(value).padStart(2, '0');

/** "Mon 22 Dec, 05:00 UTC": the time in stored notice content. */
export const utcWhen = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${DAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}, ${pad(
    date.getUTCHours()
  )}:${pad(date.getUTCMinutes())} UTC`;
};

/**
 * Check a time for an assignment's 1:1 session: a start in the future (within
 * a year) and a length of 15 to 240 whole minutes (60 when not given).
 * Returns { at, minutes } or { error }.
 */
export const parseOneToOneTime = ({ at, minutes } = {}, now = new Date()) => {
  const start = at ? new Date(at) : null;
  if (!start || Number.isNaN(start.getTime())) {
    return { error: 'Pick a date and time for the session' };
  }
  if (start.getTime() <= now.getTime()) {
    return { error: 'Pick a time that has not passed yet' };
  }
  if (start.getTime() > now.getTime() + MAX_DAYS_AHEAD * DAY_MS) {
    return { error: 'Pick a time within the next year' };
  }

  const length =
    minutes === undefined || minutes === null || minutes === ''
      ? ONE_TO_ONE_DEFAULT_MINUTES
      : Number(minutes);
  if (!Number.isInteger(length) || length < ONE_TO_ONE_MIN_MINUTES || length > ONE_TO_ONE_MAX_MINUTES) {
    return {
      error: `The session can be ${ONE_TO_ONE_MIN_MINUTES} to ${ONE_TO_ONE_MAX_MINUTES} minutes long`,
    };
  }
  // Whole minutes only, so the same time reads the same everywhere.
  start.setSeconds(0, 0);
  return { at: start, minutes: length };
};

const idOf = (value) => String(value && value._id ? value._id : value || '');

/**
 * Whether `userId` may plan the 1:1 session that came with `assignment`.
 * Returns null when they may, or { status, message } explaining why not.
 */
export const oneToOnePlanningBlock = (assignment, userId) => {
  if (!assignment) return { status: 404, message: 'Assignment not found' };
  const me = idOf(userId);
  const isStudent = idOf(assignment.student) === me;
  const isTutor = assignment.assignedTutor && idOf(assignment.assignedTutor) === me;
  if (!isStudent && !isTutor) {
    return { status: 403, message: 'Only the student and the tutor of this work can plan its 1:1 session' };
  }
  if (!assignment.requestOneToOneSession) {
    return { status: 400, message: 'This assignment has no 1:1 session' };
  }
  if (assignment.paymentStatus !== 'paid' || !ONE_TO_ONE_OPEN_STATUSES.includes(assignment.status)) {
    return { status: 400, message: 'The 1:1 session can be planned while the work is paid and open' };
  }
  if (assignment.submissionDetails?.oneToOneSessionCompleted) {
    return { status: 400, message: 'This 1:1 session is already done' };
  }
  return null;
};

/**
 * The texts of an automatic notice about a 1:1 session: one for the student,
 * one for the tutor (each ends with one emoji) and a neutral `content` with
 * the time in UTC. `actor` is "student" or "tutor": who made the change.
 * Role texts carry {when}, which each reader sees in their own time zone.
 */
export const buildOneToOneNotice = ({
  kind,
  actor = 'student',
  studentName,
  tutorName,
  at,
  assignmentTitle,
  refunded = false,
} = {}) => {
  const names = { student: firstNameOf(studentName) || 'Your student', tutor: firstNameOf(tutorName) || 'Your tutor' };
  const other = actor === 'tutor' ? 'student' : 'tutor';
  const actorName = names[actor];
  const title = shortTitle(assignmentTitle);
  const forWork = title ? ` for "${title}"` : '';
  const utc = utcWhen(at);
  const K = ONE_TO_ONE_NOTICE_KINDS;

  // Same sentence for both people, with "You" for the one who did it.
  const both = (build, emoji) => ({
    [actor]: `${build('You')} ${emoji}`,
    [other]: `${build(actorName)} ${emoji}`,
  });

  let texts;
  let content;
  switch (kind) {
    case K.booked:
      texts = {
        student: `Your 1:1 session with ${names.tutor} is booked for ${WHEN_TOKEN} 📅`,
        tutor: `${names.student} booked a 1:1 session with you for ${WHEN_TOKEN} 📅`,
      };
      content = `1:1 session booked for ${utc} 📅`;
      break;
    case K.moved:
    case K.timeMoved:
      texts = both((who) => `${who} moved the 1:1 session${forWork} to ${WHEN_TOKEN}`, '🔄');
      content = `1:1 session${forWork} moved to ${utc} 🔄`;
      break;
    case K.timeSet:
      texts = both((who) => `${who} set the 1:1 session${forWork} for ${WHEN_TOKEN}`, '📅');
      content = `1:1 session${forWork} set for ${utc} 📅`;
      break;
    case K.timeCleared:
      texts = both((who) => `${who} removed the time of the 1:1 session${forWork}`, '🗓️');
      content = `Time of the 1:1 session${forWork} removed 🗓️`;
      break;
    case K.cancelled: {
      const refundNote = refunded ? '. The payment is back in your wallet' : '';
      texts = {
        [actor]: `You cancelled the 1:1 session on ${WHEN_TOKEN}${actor === 'student' ? refundNote : ''} ❌`,
        [other]: `${actorName} cancelled the 1:1 session on ${WHEN_TOKEN}${other === 'student' ? refundNote : ''} ❌`,
      };
      content = `1:1 session on ${utc} cancelled${refunded ? ' and refunded' : ''} ❌`;
      break;
    }
    case K.done:
      texts = {
        student: `You marked the 1:1 session on ${WHEN_TOKEN} as done ✅`,
        tutor: `${names.student} marked the 1:1 session on ${WHEN_TOKEN} as done. Your payment is in your wallet ✅`,
      };
      content = `1:1 session on ${utc} done ✅`;
      break;
    default:
      return null;
  }
  return { student: texts.student, tutor: texts.tutor, content };
};

/** A booked session as the chat's pop-up needs it. */
export const serializeBookedSession = (session, viewerId) => {
  const isStudent = idOf(session.student) === idOf(viewerId);
  const checkoutUrl = session.paymentGateway?.checkoutUrl;
  return {
    id: String(session._id),
    tutorId: idOf(session.tutor),
    studentId: idOf(session.student),
    subject: session.subject || '',
    scheduledTime: session.scheduledTime,
    endTime: session.endTime,
    duration: session.duration,
    slot: session.slot,
    price: session.price,
    status: session.status,
    paymentStatus: session.paymentStatus,
    createdAt: session.createdAt,
    // The payment page link is the student's own.
    ...(isStudent && session.status === 'pending_payment' && checkoutUrl ? { checkoutUrl } : {}),
  };
};
