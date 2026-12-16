import ProposalModel from '../models/Proposal.js';
import MessageModel from '../models/Message.js';
import AssignmentModel from '../models/Assignment.js';
import { PAYMENT_GREETING_KIND } from './assignmentChat.js';

// Chats where someone other than the tutor has already written, or that opened
// when the student paid. Once true it stays true, so we can skip those lookups
// on every later tutor message.
const studentMessagedChats = new Set();
const MAX_CACHED_CHATS = 5000;

const idOf = (value) => (value && value._id ? value._id : value);

const rememberStudentMessaged = (chatKey) => {
  if (studentMessagedChats.size >= MAX_CACHED_CHATS) studentMessagedChats.clear();
  studentMessagedChats.add(chatKey);
};

/**
 * Whether a user may send a message in a chat.
 *
 * Tutors may write once a student has written first, or when they are linked
 * to the chat's work (an active proposal on a direct chat, a direct chat that
 * opened when the student paid, or being the assigned tutor / a proposer on a
 * group chat's assignment). The rule applies
 * to every chat type, so a tutor cannot reach a student first by creating a
 * group chat. With CHAT_TUTOR_MESSAGE_GATE=proposal_accepted, a linked
 * proposal must also be accepted. Used by both the live (Socket.IO) and the
 * REST send paths so the rule is the same whichever path a message takes.
 */
// `sideRoles` are the roles on the side the sender is signed in on (a teacher
// on the student side writes as a student). Defaults to the account's roles.
export const canTutorSendMessage = async (chat, user, sideRoles) => {
  const roles = Array.isArray(sideRoles) ? sideRoles : Array.isArray(user?.roles) ? user.roles : [];
  if (!roles.includes('tutor') || roles.includes('admin') || !chat) {
    return { allowed: true };
  }

  const gate = process.env.CHAT_TUTOR_MESSAGE_GATE || 'user_first';
  const chatKey = String(chat._id);
  const userId = String(user._id);

  // Someone else already wrote in this chat, so the tutor may reply (on a
  // direct chat with the "proposal_accepted" rule, the proposal still has to
  // be checked). Skipping the lookups keeps the tutor's messages as quick to
  // arrive as the student's.
  if (studentMessagedChats.has(chatKey) && (chat.type !== 'direct' || gate !== 'proposal_accepted')) {
    return { allowed: true };
  }
  const otherIds = (chat.participants || [])
    .map((p) => idOf(p.user))
    .filter((id) => id && String(id) !== userId);

  const othersHaveMessaged = async () => {
    if (otherIds.length === 0 || studentMessagedChats.has(chatKey)) return true;
    const exists = await MessageModel.exists({
      chat: chat._id,
      sender: { $in: otherIds },
      isDeleted: false,
    });
    return Boolean(exists);
  };

  if (chat.type === 'direct') {
    const [proposal, studentHasMessaged] = await Promise.all([
      ProposalModel.findOne({ conversation: chat._id, isActive: true }).select('status').lean(),
      othersHaveMessaged(),
    ]);

    if (otherIds.length > 0 && studentHasMessaged) rememberStudentMessaged(chatKey);

    // A chat that opened when the student paid for the tutor's work starts
    // with the tutor's automatic greeting (only the server writes it): the
    // tutor may write in it without waiting for the student.
    const openedByPayment = async () => {
      const greeted = await MessageModel.exists({ chat: chat._id, 'meta.kind': PAYMENT_GREETING_KIND });
      if (greeted) rememberStudentMessaged(chatKey);
      return Boolean(greeted);
    };

    if (proposal && gate === 'proposal_accepted' && proposal.status !== 'accepted') {
      if (await openedByPayment()) return { allowed: true };
      return { allowed: false, reason: 'Proposal must be accepted before messaging' };
    }

    if (!proposal && !studentHasMessaged) {
      if (await openedByPayment()) return { allowed: true };
      return { allowed: false, reason: 'Wait for the student to start the conversation' };
    }

    return { allowed: true };
  }

  // Group chats: the tutor must belong to the chat's assignment, or someone
  // else in the chat must have written first.
  const assignmentId = idOf(chat.assignment);
  const [linkedToAssignment, linkedProposal, studentHasMessaged] = await Promise.all([
    assignmentId
      ? AssignmentModel.exists({ _id: assignmentId, assignedTutor: user._id })
      : Promise.resolve(null),
    assignmentId
      ? ProposalModel.findOne({ assignment: assignmentId, tutor: user._id, isActive: true })
          .select('status')
          .lean()
      : Promise.resolve(null),
    othersHaveMessaged(),
  ]);

  if (otherIds.length > 0 && studentHasMessaged) rememberStudentMessaged(chatKey);

  if (linkedToAssignment || studentHasMessaged) {
    return { allowed: true };
  }
  if (linkedProposal && (gate !== 'proposal_accepted' || linkedProposal.status === 'accepted')) {
    return { allowed: true };
  }
  return { allowed: false, reason: 'Wait for the student to start the conversation' };
};

export default canTutorSendMessage;
