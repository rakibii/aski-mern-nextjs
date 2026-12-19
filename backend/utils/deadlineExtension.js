// Extra time on an assignment's deadline. The tutor asks for more time on
// overdue work; the student approves it, gives a different amount, or
// declines. The student can also give extra time without being asked.

export const EXTENSION_MIN_HOURS = 1;
export const EXTENSION_MAX_HOURS = 168; // 7 days

const HOUR_MS = 60 * 60 * 1000;

// Kinds of the automatic chat notices Aski posts for these events.
export const EXTENSION_NOTICE_KINDS = {
  requested: 'extension_requested',
  approved: 'extension_approved',
  granted: 'extension_granted',
  declined: 'extension_declined',
};

/** Statuses in which the deadline can still be moved. */
export const EXTENDABLE_STATUSES = [
  'overdue',
  'in_progress',
  'submission_pending',
  'revision_requested',
  'proposal_accepted',
  'assigned',
];

/** Whole hours between 1 and 168, or null when the value is not one. */
export const parseExtensionHours = (value) => {
  const hours = Number(value);
  if (!Number.isInteger(hours)) return null;
  if (hours < EXTENSION_MIN_HOURS || hours > EXTENSION_MAX_HOURS) return null;
  return hours;
};

/** "12 more hours", "1 more day", "2 more days", "36 more hours". */
export const moreTimeLabel = (hours) => {
  const value = Number(hours) || 0;
  if (value > 0 && value % 24 === 0) {
    const days = value / 24;
    return `${days} more ${days === 1 ? 'day' : 'days'}`;
  }
  return `${value} more ${value === 1 ? 'hour' : 'hours'}`;
};

/**
 * The deadline after giving `hours` more: counted from the current deadline,
 * or from now when the deadline has already passed, so the tutor always gets
 * the full extra time from the moment it is given.
 */
export const extendedDeadline = (deadline, hours, now = new Date()) => {
  const current = deadline ? new Date(deadline).getTime() : 0;
  const base = Math.max(Number.isFinite(current) ? current : 0, now.getTime());
  return new Date(base + hours * HOUR_MS);
};

/**
 * Move the assignment's deadline by `hours` and, if it was overdue, put it
 * back to work. Changes the document in place; the caller saves it.
 */
export const applyExtension = (assignment, { hours, grantedBy, now = new Date() }) => {
  const newDeadline = extendedDeadline(assignment.deadline, hours, now);
  assignment.deadline = newDeadline;

  if (assignment.status === 'overdue') {
    assignment.status = assignment.paymentStatus === 'paid' ? 'in_progress' : 'proposal_accepted';
    assignment.overdueMarkedAt = null;
    assignment.gracePeriodEndsAt = null;
  }

  const request = assignment.overdueExtension || {};
  const answersRequest = request.status === 'pending';
  assignment.overdueExtension = {
    requestedBy: answersRequest ? request.requestedBy : null,
    requestedAt: answersRequest ? request.requestedAt : null,
    extensionHours: answersRequest ? request.extensionHours : hours,
    reason: answersRequest ? request.reason : null,
    status: 'approved',
    respondedAt: now,
    newDeadline,
    grantedBy: grantedBy || null,
    grantedHours: hours,
  };

  return newDeadline;
};

const MAX_TITLE_LENGTH = 40;

const firstNameOf = (name) => (typeof name === 'string' ? name.trim().split(/\s+/)[0] : '');

const quotedTitle = (title) => {
  const text = typeof title === 'string' ? title.trim() : '';
  if (!text) return '';
  return `"${text.length > MAX_TITLE_LENGTH ? `${text.slice(0, MAX_TITLE_LENGTH - 3)}...` : text}"`;
};

/**
 * The chat notice for an extension event: one short text for the student,
 * one for the tutor (each ends with one emoji), and a neutral one stored as
 * the message content for anyone else.
 */
export const buildExtensionNotice = ({ kind, studentName, tutorName, assignmentTitle, hours }) => {
  const student = firstNameOf(studentName) || 'The student';
  const tutor = firstNameOf(tutorName) || 'The tutor';
  const title = quotedTitle(assignmentTitle);
  const work = title || 'the assignment';
  const more = moreTimeLabel(hours);

  switch (kind) {
    case EXTENSION_NOTICE_KINDS.requested:
      return {
        student: `${tutor} asked for ${more} to finish ${work} ⏳`,
        tutor: `You asked ${student} for ${more} on ${work} ⏳`,
        content: `More time requested for ${work} ⏳`,
      };
    case EXTENSION_NOTICE_KINDS.approved:
      return {
        student: `You gave ${tutor} ${more} for ${work} ✅`,
        tutor: `${student} approved ${more} for ${work}. Keep going 💪`,
        content: `Extra time approved for ${work} ✅`,
      };
    case EXTENSION_NOTICE_KINDS.granted:
      return {
        student: `You gave ${tutor} ${more} for ${work} ✅`,
        tutor: `${student} gave you ${more} to finish ${work} 💪`,
        content: `Extra time given for ${work} ✅`,
      };
    case EXTENSION_NOTICE_KINDS.declined:
      return {
        student: `You declined ${tutor}'s request for more time on ${work} ⏰`,
        tutor: `${student} declined more time for ${work}. Please submit as soon as you can ⏰`,
        content: `Request for more time declined for ${work} ⏰`,
      };
    default:
      return null;
  }
};
