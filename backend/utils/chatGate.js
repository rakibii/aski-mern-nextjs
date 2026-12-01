import ProposalModel from '../models/Proposal.js';
import MessageModel from '../models/Message.js';

// Chats where the student has already written. Once true it stays true, so we
// can skip that lookup on every later tutor message.
const studentMessagedChats = new Set();
const MAX_CACHED_CHATS = 5000;

const idOf = (value) => (value && value._id ? value._id : value);

/**
 * Whether a user may send a message in a chat.
 *
 * Only tutors in direct chats are gated: they may write once the student has
 * written first, or when an active proposal is linked to the chat. With
 * CHAT_TUTOR_MESSAGE_GATE=proposal_accepted, a linked proposal must also be
 * accepted. Used by both the live (Socket.IO) and the REST send paths so the
 * rule is the same whichever path a message takes.
 */
// `sideRoles` are the roles on the side the sender is signed in on (a teacher
// on the student side writes as a student). Defaults to the account's roles.
export const canTutorSendMessage = async (chat, user, sideRoles) => {
  const roles = Array.isArray(sideRoles) ? sideRoles : Array.isArray(user?.roles) ? user.roles : [];
  if (!roles.includes('tutor') || chat?.type !== 'direct') {
    return { allowed: true };
  }

  const gate = process.env.CHAT_TUTOR_MESSAGE_GATE || 'user_first';
  const chatKey = String(chat._id);
  const userId = String(user._id);
  const student = (chat.participants || []).find((p) => String(idOf(p.user)) !== userId);

  const [proposal, studentHasMessaged] = await Promise.all([
    ProposalModel.findOne({ conversation: chat._id, isActive: true }).select('status').lean(),
    !student || studentMessagedChats.has(chatKey)
      ? Promise.resolve(true)
      : MessageModel.exists({ chat: chat._id, sender: idOf(student.user), isDeleted: false }).then(Boolean),
  ]);

  if (student && studentHasMessaged) {
    if (studentMessagedChats.size >= MAX_CACHED_CHATS) studentMessagedChats.clear();
    studentMessagedChats.add(chatKey);
  }

  if (proposal && gate === 'proposal_accepted' && proposal.status !== 'accepted') {
    return { allowed: false, reason: 'Proposal must be accepted before messaging' };
  }

  if (!proposal && !studentHasMessaged) {
    return { allowed: false, reason: 'Wait for the student to start the conversation' };
  }

  return { allowed: true };
};

export default canTutorSendMessage;
