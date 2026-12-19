// Small badges for the assignments shown in the chat (side panel and the
// status bar above the messages): New, Overdue, In progress, Due soon, and so
// on. Pure functions so they can be tested without a browser.

export type BadgeTone =
  | 'new'
  | 'danger'
  | 'progress'
  | 'warning'
  | 'review'
  | 'revision'
  | 'neutral';

export interface AssignmentBadgeInfo {
  key: string;
  label: string;
  tone: BadgeTone;
  /** A small dot before the label, for the badges that need to stand out. */
  dot?: boolean;
}

type AssignmentLike = {
  status?: string | null;
  deadline?: string | Date | null;
  createdAt?: string | Date | null;
  paymentGateway?: { verifiedAt?: string | Date | null } | null;
  overdueExtension?: {
    status?: string | null;
    newDeadline?: string | Date | null;
  } | null;
};

const HOUR_MS = 60 * 60 * 1000;
/** Work counts as new for a day after it starts (payment cleared). */
export const NEW_FOR_MS = 24 * HOUR_MS;
/** Work is due soon in the last day before its deadline. */
export const DUE_SOON_MS = 24 * HOUR_MS;

// Paid work the tutor is still doing.
const WORKING_STATUSES = ['proposal_accepted', 'assigned', 'in_progress', 'submission_pending', 'revision_requested'];
// Work that only just started (a revision is not new work).
const STARTED_STATUSES = ['proposal_accepted', 'assigned', 'in_progress', 'submission_pending'];

const timeOf = (value?: string | Date | null): number => {
  if (!value) return NaN;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : NaN;
};

const OVERDUE: AssignmentBadgeInfo = { key: 'overdue', label: 'Overdue', tone: 'danger', dot: true };

/** The badge for the assignment's status. */
export const statusBadge = (status?: string | null): AssignmentBadgeInfo => {
  switch (status) {
    case 'overdue':
      return OVERDUE;
    case 'in_progress':
    case 'assigned':
    case 'submission_pending':
      return { key: 'status', label: 'In progress', tone: 'progress' };
    case 'proposal_accepted':
      return { key: 'status', label: 'Accepted', tone: 'progress' };
    case 'revision_requested':
      return { key: 'status', label: 'Revision', tone: 'revision' };
    case 'submitted':
      return { key: 'status', label: 'Submitted', tone: 'review' };
    case 'completed':
      return { key: 'status', label: 'Completed', tone: 'review' };
    case 'disputed':
      return { key: 'status', label: 'Disputed', tone: 'danger' };
    case 'cancelled':
      return { key: 'status', label: 'Cancelled', tone: 'neutral' };
    default: {
      const text = String(status || 'open').replace(/_/g, ' ');
      return { key: 'status', label: text.charAt(0).toUpperCase() + text.slice(1), tone: 'neutral' };
    }
  }
};

/**
 * Every badge for one assignment, in reading order: New, its status (Overdue
 * once the deadline has passed), Time requested or Extended, Due soon.
 */
export const assignmentBadges = (
  assignment: AssignmentLike | null | undefined,
  now: Date = new Date()
): AssignmentBadgeInfo[] => {
  if (!assignment) return [];
  const status = assignment.status || '';
  const nowMs = now.getTime();
  const deadline = timeOf(assignment.deadline);
  const working = WORKING_STATUSES.includes(status);
  // The server marks work overdue every 15 minutes; show it right away.
  const late = status === 'overdue' || (working && Number.isFinite(deadline) && deadline <= nowMs);

  const badges: AssignmentBadgeInfo[] = [];

  const startedAt = timeOf(assignment.paymentGateway?.verifiedAt) || timeOf(assignment.createdAt);
  if (
    !late &&
    STARTED_STATUSES.includes(status) &&
    Number.isFinite(startedAt) &&
    startedAt <= nowMs &&
    nowMs - startedAt < NEW_FOR_MS
  ) {
    badges.push({ key: 'new', label: 'New', tone: 'new', dot: true });
  }

  badges.push(late ? OVERDUE : statusBadge(status));

  const extension = assignment.overdueExtension;
  if (extension?.status === 'pending') {
    badges.push({ key: 'time-requested', label: 'Time requested', tone: 'warning' });
  } else if (
    extension?.status === 'approved' &&
    working &&
    !late &&
    Number.isFinite(deadline) &&
    timeOf(extension.newDeadline) === deadline
  ) {
    // The current deadline is the one the student gave.
    badges.push({ key: 'extended', label: 'Extended', tone: 'progress' });
  }

  if (working && !late && Number.isFinite(deadline) && deadline - nowMs <= DUE_SOON_MS) {
    badges.push({ key: 'due-soon', label: 'Due soon', tone: 'warning' });
  }

  return badges;
};

/** How many of the assignments carry each badge, for the chat's status bar. */
export const countBadges = (
  assignments: AssignmentLike[] | null | undefined,
  now: Date = new Date()
): Record<string, number> => {
  const counts: Record<string, number> = {};
  for (const assignment of assignments || []) {
    for (const badge of assignmentBadges(assignment, now)) {
      const key = badge.key === 'status' ? `status:${badge.label}` : badge.key;
      counts[key] = (counts[key] || 0) + 1;
    }
  }
  return counts;
};
