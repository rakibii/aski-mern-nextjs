// The 1:1 sessions shown in the chat's "1:1 session" pop-up, and the badge in
// the status bar that opens it. Two kinds (see backend/utils/oneToOneSessions.js):
//
// - booked live sessions: the student picks one of the tutor's slots and pays.
//   The student can move or cancel it and mark it done; the tutor can cancel.
// - the 1:1 session a student asked for with an assignment: part of the paid
//   work. Either of them can set a time for it, change it or remove it.
//
// Pure functions so they can be tested without a browser.

import type { BadgeTone } from './assignmentBadges';

export type BookedSession = {
  id: string;
  tutorId: string;
  studentId: string;
  subject?: string;
  scheduledTime: string;
  endTime?: string | null;
  duration?: number | null;
  slot?: string | null;
  price?: number | null;
  status: string;
  paymentStatus?: string | null;
  checkoutUrl?: string;
};

type AssignmentLike = {
  _id?: string;
  title?: string | null;
  student?: string | { _id?: string } | null;
  assignedTutor?: string | { _id?: string } | null;
  requestOneToOneSession?: boolean | null;
  submissionDetails?: { oneToOneSessionCompleted?: boolean | null } | null;
  oneToOneSchedule?: { at?: string | Date | null; minutes?: number | null } | null;
};

export type SessionState = 'awaiting_payment' | 'upcoming' | 'live' | 'ended' | 'no_time';

export type SessionItem = {
  key: string;
  source: 'booked' | 'assignment';
  /** The booked session's ID, or the assignment's. */
  id: string;
  start: Date | null;
  end: Date | null;
  minutes: number | null;
  state: SessionState;
  studentId: string;
  tutorId: string;
  assignmentTitle?: string;
  price?: number | null;
  slot?: string | null;
  checkoutUrl?: string;
};

const MINUTE_MS = 60 * 1000;
export const DEFAULT_SESSION_MINUTES = 60;

const dateOf = (value?: string | Date | null): Date | null => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
};

const idOf = (value: unknown): string => {
  if (!value) return '';
  if (typeof value === 'object' && value !== null && '_id' in value) {
    return String((value as { _id?: unknown })._id ?? '');
  }
  return String(value);
};

const stateOf = (start: Date | null, end: Date | null, now: Date): SessionState => {
  if (!start) return 'no_time';
  if (start.getTime() > now.getTime()) return 'upcoming';
  if (end && end.getTime() > now.getTime()) return 'live';
  return 'ended';
};

/** Assignments in the chat that came with a 1:1 session not done yet. */
export const assignmentsWithOpenSession = (assignments: AssignmentLike[] = []) =>
  assignments.filter((a) => a?.requestOneToOneSession && !a?.submissionDetails?.oneToOneSessionCompleted);

/** Assignments in the chat whose 1:1 session the tutor has ticked off. */
export const assignmentsWithDoneSession = (assignments: AssignmentLike[] = []) =>
  assignments.filter((a) => a?.requestOneToOneSession && a?.submissionDetails?.oneToOneSessionCompleted);

/**
 * Every open 1:1 session between the pair: the ones with a time first, soonest
 * first, then the ones still without a time.
 */
export const buildSessionItems = (
  booked: BookedSession[] = [],
  assignments: AssignmentLike[] = [],
  now: Date = new Date()
): SessionItem[] => {
  const items: SessionItem[] = [];

  booked.forEach((session) => {
    if (!session?.id) return;
    const start = dateOf(session.scheduledTime);
    const minutes = Number(session.duration) || null;
    const end =
      dateOf(session.endTime) ?? (start && minutes ? new Date(start.getTime() + minutes * MINUTE_MS) : null);
    if (session.status !== 'scheduled' && session.status !== 'pending_payment') return;
    items.push({
      key: `booked-${session.id}`,
      source: 'booked',
      id: String(session.id),
      start,
      end,
      minutes,
      state: session.status === 'pending_payment' ? 'awaiting_payment' : stateOf(start, end, now),
      studentId: String(session.studentId || ''),
      tutorId: String(session.tutorId || ''),
      price: session.price ?? null,
      slot: session.slot ?? null,
      checkoutUrl: session.checkoutUrl,
    });
  });

  assignmentsWithOpenSession(assignments).forEach((assignment) => {
    const id = idOf(assignment._id);
    if (!id) return;
    const start = dateOf(assignment.oneToOneSchedule?.at);
    const minutes = start ? Number(assignment.oneToOneSchedule?.minutes) || DEFAULT_SESSION_MINUTES : null;
    const end = start && minutes ? new Date(start.getTime() + minutes * MINUTE_MS) : null;
    items.push({
      key: `assignment-${id}`,
      source: 'assignment',
      id,
      start,
      end,
      minutes,
      state: stateOf(start, end, now),
      studentId: idOf(assignment.student),
      tutorId: idOf(assignment.assignedTutor),
      assignmentTitle: assignment.title || 'Assignment',
    });
  });

  return items.sort((a, b) => {
    if (a.start && b.start) return a.start.getTime() - b.start.getTime();
    if (a.start) return -1;
    if (b.start) return 1;
    return 0;
  });
};

export type SessionBadgeInfo = { label: string; tone: BadgeTone; dot?: boolean; count?: number };

/**
 * The status bar badge that opens the pop-up: scheduled when a session with a
 * time is coming up (or on now), otherwise what the sessions are waiting for.
 */
export const sessionBadgeInfo = (items: SessionItem[], doneCount = 0): SessionBadgeInfo => {
  const coming = items.filter((item) => item.state === 'upcoming' || item.state === 'live');
  if (coming.length > 0) {
    return {
      label: '1:1 session scheduled',
      tone: 'progress',
      dot: true,
      count: coming.length > 1 ? coming.length : undefined,
    };
  }
  if (items.some((item) => item.state === 'no_time')) return { label: '1:1 session: no time yet', tone: 'warning' };
  if (items.some((item) => item.state === 'awaiting_payment')) {
    return { label: '1:1 session: awaiting payment', tone: 'warning' };
  }
  if (items.some((item) => item.state === 'ended')) return { label: '1:1 session ended', tone: 'review' };
  if (doneCount > 0) return { label: '1:1 session done', tone: 'review' };
  return { label: '1:1 session: none', tone: 'neutral' };
};

/** What the person looking (`viewerId`) may do with a session. */
export const sessionActions = (item: SessionItem, viewerId: string) => {
  const isStudent = Boolean(viewerId) && item.studentId === viewerId;
  const isTutor = Boolean(viewerId) && item.tutorId === viewerId;

  if (item.source === 'assignment') {
    const canPlan = isStudent || isTutor;
    return {
      setTime: canPlan,
      removeTime: canPlan && Boolean(item.start),
      reschedule: false,
      cancel: false,
      markDone: false,
      pay: false,
    };
  }

  const scheduled = item.state === 'upcoming' || item.state === 'live' || item.state === 'ended';
  return {
    setTime: false,
    removeTime: false,
    // Only a paid session that hasn't started can move to another slot.
    reschedule: isStudent && item.state === 'upcoming',
    // A paid session can be cancelled (and refunded) until it has ended.
    cancel:
      (isStudent && item.state === 'awaiting_payment') ||
      ((isStudent || isTutor) && (item.state === 'upcoming' || item.state === 'live')),
    // Marking it done pays the tutor, so only once it has started.
    markDone: isStudent && scheduled && item.state !== 'upcoming',
    pay: isStudent && item.state === 'awaiting_payment' && Boolean(item.checkoutUrl),
  };
};

/** "YYYY-MM-DD" and "HH:MM" of a date in the browser's own time zone. */
export const localDateTimeParts = (date: Date) => {
  const pad = (value: number) => String(value).padStart(2, '0');
  return {
    date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  };
};

/** A local date ("YYYY-MM-DD") and time ("HH:MM") as one Date, or null. */
export const dateFromLocalParts = (date: string, time: string): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const [year, month, day] = date.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  const value = new Date(year, month - 1, day, hours, minutes, 0, 0);
  return Number.isFinite(value.getTime()) ? value : null;
};

/** Minutes of a slot such as "16:00-17:00", or null. */
export const slotMinutes = (slot?: string | null): number | null => {
  const match = /^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/.exec(slot || '');
  if (!match) return null;
  const minutes = Number(match[3]) * 60 + Number(match[4]) - (Number(match[1]) * 60 + Number(match[2]));
  return minutes > 0 ? minutes : null;
};
