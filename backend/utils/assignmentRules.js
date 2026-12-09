// Shared rules for assignment status and money, so every handler asks the same
// questions ("has money moved yet?", "is this work still active?") the same way.

/** Statuses before a tutor is chosen. */
export const OPEN_STATUSES = ["draft", "created", "pending", "proposal_received"];

/** Statuses in which the student may pay (a tutor has been agreed, nothing paid yet). */
export const PAYABLE_STATUSES = [
  "proposal_accepted",
  "assigned",
  // Assignments created by a custom offer used to stay in draft after the
  // offer was accepted; they can still be paid.
  "draft",
  "pending",
  "created",
  "proposal_received",
];

/**
 * Statuses that move to in_progress once payment is confirmed. The same list
 * as PAYABLE_STATUSES: payment for anything else (for example a cancelled job)
 * is recorded, but does not restart the work.
 */
export const PAYMENT_START_STATUSES = PAYABLE_STATUSES;

/** Paid work that is still running: escrow is held and not yet released. */
export const ACTIVE_WORK_STATUSES = [
  "proposal_accepted",
  "in_progress",
  "submission_pending",
  "revision_requested",
  "assigned",
  "submitted",
  "overdue",
  "disputed",
];

/**
 * Statuses whose escrow has already been paid out (to the tutor, or split by a
 * dispute decision). Paid work in any other status, including cancelled work
 * whose payment arrived late, may still be cancelled with a refund.
 */
export const RELEASED_STATUSES = ["completed", "resolved"];

/** Hours after the deadline before a student may cancel overdue work. */
export const GRACE_PERIOD_HOURS = 24;

export const computeGracePeriodEnd = (deadline, hours = GRACE_PERIOD_HOURS) => {
  const base = deadline ? new Date(deadline) : new Date();
  const time = Number.isFinite(base.getTime()) ? base.getTime() : Date.now();
  return new Date(time + hours * 60 * 60 * 1000);
};

/**
 * True while no money has moved for this assignment: it may still be deleted,
 * re-assigned or changed by a new offer.
 */
export const isBeforePayment = (assignment) =>
  Boolean(assignment) &&
  assignment.paymentStatus !== "paid" &&
  assignment.paymentStatus !== "disputed" &&
  [...OPEN_STATUSES, "proposal_accepted", "assigned"].includes(assignment.status);

const toNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : NaN;
};

/**
 * Gateway amounts are compared to the paisa, in whole paisa, so floating
 * point error (1000 - 999.99 is 0.00999...) cannot make them match.
 */
export const amountsMatch = (paid, expected) => {
  const a = toNumber(paid);
  const b = toNumber(expected);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return Math.round(a * 100) === Math.round(b * 100);
};

/**
 * The price the student and tutor agreed, as stored on the server. Never taken
 * from the request. agreedPrice is set when a proposal or custom offer is
 * accepted; older assignments only have paymentAmount, which acceptance also
 * sets.
 */
export const getAgreedPrice = (assignment) => {
  if (!assignment) return 0;
  const agreed = toNumber(assignment.agreedPrice);
  if (Number.isFinite(agreed) && agreed > 0) return agreed;
  const fallback = toNumber(assignment.paymentAmount);
  return Number.isFinite(fallback) && fallback > 0 ? fallback : 0;
};
