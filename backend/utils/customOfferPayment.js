import CustomOfferModel from '../models/CustomOffer.js';
import MessageModel from '../models/Message.js';
import ChatModel from '../models/Chat.js';
import ProposalModel from '../models/Proposal.js';
import AssignmentModel from '../models/Assignment.js';

// A custom offer is accepted only once the student has paid for it.
//
//   pending           the tutor sent it; the student can Accept or Decline
//   awaiting_payment  the student pressed Accept and was sent to payment; the
//                     assignment already carries the offer's terms, because
//                     checkout charges the assignment's agreed price
//   accepted          the payment cleared (completeOfferAfterPayment)
//
// Declining an offer that is waiting for payment puts the assignment back the
// way it was before Accept (restoreAssignmentFromOffer).

/** Offers that still block a new offer in the same chat. */
export const ACTIVE_OFFER_STATUSES = ['pending', 'awaiting_payment'];

/** Automatic chat message posted for the student when the offer is paid. */
export const OFFER_ACCEPTED_KIND = 'offer_accepted';

/** Assignment fields an offer changes on Accept, kept so Decline can undo it. */
export const STAGED_ASSIGNMENT_FIELDS = [
  'title',
  'description',
  'budget',
  'estimatedCost',
  'deadline',
  'status',
  'assignedTutor',
  'paymentStatus',
  'paymentAmount',
  'agreedPrice',
  'chatId',
];

const idOf = (value) => (value && value._id ? value._id : value);

/** The assignment's offer-related fields as they are now (missing ones as null). */
export const snapshotAssignment = (assignment) => {
  const source =
    assignment && typeof assignment.toObject === 'function' ? assignment.toObject() : assignment || {};
  return STAGED_ASSIGNMENT_FIELDS.reduce((snapshot, field) => {
    const value = source[field];
    snapshot[field] = value === undefined ? null : idOf(value);
    return snapshot;
  }, {});
};

/** Put the offer's terms on the assignment, so the student can pay for them. */
export const applyOfferTerms = (assignment, offer) => {
  assignment.title = offer.title || assignment.title;
  assignment.description = offer.description || assignment.description;
  assignment.budget = offer.proposedBudget;
  assignment.estimatedCost = offer.proposedBudget;
  assignment.deadline = offer.proposedDeadline;
  // Offer-created assignments start in draft; accepting the offer moves them
  // on like any other, so they can be paid and the tutor can submit later.
  if (['draft', 'pending', 'created', 'proposal_received', 'assigned'].includes(assignment.status)) {
    assignment.status = 'proposal_accepted';
  }
  assignment.assignedTutor = offer.tutor;
  assignment.paymentStatus = 'pending';
  assignment.paymentAmount = offer.proposedBudget;
  assignment.agreedPrice = offer.proposedBudget;
  assignment.chatId = assignment.chatId || offer.conversation;
  return assignment;
};

/**
 * Undo Accept on an offer that was never paid: the assignment gets back the
 * terms it had before. Only an assignment that is still unpaid and still
 * assigned to the offer's tutor is changed. Returns false when the assignment
 * no longer matches (for example, the payment cleared meanwhile).
 */
export const restoreAssignmentFromOffer = async ({ offer, session, deps = {} } = {}) => {
  const Assignment = deps.AssignmentModel || AssignmentModel;
  const snapshot = offer?.stagedFrom;
  if (!offer?.assignment || !snapshot || typeof snapshot !== 'object') return false;

  const $set = {};
  const $unset = {};
  STAGED_ASSIGNMENT_FIELDS.forEach((field) => {
    const value = snapshot[field];
    if (value === null || value === undefined) {
      // Title, description and deadline always existed; never blank them.
      if (!['title', 'description', 'deadline', 'status', 'paymentStatus'].includes(field)) {
        $unset[field] = '';
      }
    } else {
      $set[field] = value;
    }
  });

  const update = {};
  if (Object.keys($set).length) update.$set = $set;
  if (Object.keys($unset).length) update.$unset = $unset;
  if (!Object.keys(update).length) return false;

  const result = await Assignment.updateOne(
    {
      _id: idOf(offer.assignment),
      assignedTutor: idOf(offer.tutor),
      paymentStatus: 'pending',
    },
    update,
    session ? { session } : undefined
  );
  return Boolean(result?.matchedCount ?? result?.n);
};

/**
 * The student's payment for an assignment cleared: the custom offer that was
 * waiting for it is now accepted. Its card in the chat turns to Accepted for
 * both people, the student's automatic "accepted" message is posted, and the
 * other tutors' open proposals on the assignment are closed.
 *
 * Safe to call more than once and for assignments with no offer: it then does
 * nothing and returns null. Returns the chat ID otherwise.
 */
export const completeOfferAfterPayment = async ({ assignment, app, deps = {} } = {}) => {
  const Offer = deps.CustomOfferModel || CustomOfferModel;
  const Message = deps.MessageModel || MessageModel;
  const Chat = deps.ChatModel || ChatModel;
  const Proposal = deps.ProposalModel || ProposalModel;

  const assignmentId = idOf(assignment?._id);
  const tutorId = idOf(assignment?.assignedTutor);
  if (!assignmentId || !tutorId || assignment?.paymentStatus !== 'paid') return null;

  const now = new Date();
  // Claimed in one step, so two payment confirmations (redirect and webhook)
  // cannot both post the accepted message.
  const offer = await Offer.findOneAndUpdate(
    { assignment: assignmentId, tutor: tutorId, status: 'awaiting_payment' },
    { $set: { status: 'accepted', paidAt: now } },
    { new: true }
  );
  if (!offer) return null;

  const conversationId = idOf(offer.conversation);

  await Message.updateMany(
    { chat: conversationId, type: 'offer', 'meta.offerId': offer._id },
    { $set: { 'meta.status': 'accepted', 'meta.paidAt': now } }
  );

  await Proposal.updateMany(
    { assignment: assignmentId, status: 'pending', tutor: { $ne: tutorId } },
    { $set: { status: 'rejected', rejectedAt: now } }
  );
  await Proposal.updateMany(
    { conversation: conversationId, tutor: tutorId, status: 'pending' },
    { $set: { status: 'accepted', acceptedAt: now } }
  );

  const confirmation = await Message.create({
    chat: conversationId,
    sender: idOf(offer.student),
    content: 'Custom offer accepted and paid.',
    type: 'text',
    meta: {
      kind: OFFER_ACCEPTED_KIND,
      automatic: true,
      offerId: String(offer._id),
      assignmentId: String(assignmentId),
    },
  });

  await Chat.updateOne(
    { _id: conversationId },
    {
      $set: { lastMessage: confirmation._id, lastActivity: now },
      $unset: { hiddenFor: '' },
    }
  );

  const socketManager = app?.get?.('socketManager');
  if (socketManager) {
    try {
      const chatId = String(conversationId);
      const offerMessages = await Message.find({
        chat: conversationId,
        type: 'offer',
        'meta.offerId': offer._id,
      }).populate('sender', 'name email avatar');
      offerMessages.forEach((message) =>
        socketManager.sendToChat(chatId, 'message_edited', { message, chatId })
      );
      const populated = await Message.findById(confirmation._id).populate(
        'sender',
        'name email avatar'
      );
      socketManager.sendToChat(chatId, 'new_message', {
        message: populated || confirmation,
        chatId,
      });
    } catch (error) {
      console.error('Offer accepted live update error:', error?.message || error);
    }
  }

  return String(conversationId);
};

export default completeOfferAfterPayment;
