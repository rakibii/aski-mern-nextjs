// The student and tutor of an assignment can message each other only once the
// student has paid: the chat opens (with a greeting from the tutor) when the
// payment clears, from the Submission step on. Before that, no Message button
// is shown on either side.
const PAID_STATES = ['paid', 'disputed', 'refunded'];

type PaymentInfo = { paymentStatus?: string | null } | null | undefined;

export const isAssignmentChatOpen = (assignment: PaymentInfo): boolean =>
  Boolean(assignment?.paymentStatus && PAID_STATES.includes(assignment.paymentStatus));
