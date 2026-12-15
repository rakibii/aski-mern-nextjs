import mongoose from 'mongoose';
import ChatModel from '../models/Chat.js';
import MessageModel from '../models/Message.js';
import UserModel from '../models/User.js';
import AssignmentModel from '../models/Assignment.js';
import { notifyNewChatMessage } from './chatNotifications.js';

// Marks the automatic greeting a tutor "sends" when the student's payment
// clears, so it is sent once per assignment and the chat window can label it.
export const PAYMENT_GREETING_KIND = 'payment_greeting';

const MAX_TITLE_LENGTH = 80;

const idOf = (value) => (value && value._id ? value._id : value);

const firstNameOf = (name) => (typeof name === 'string' ? name.trim().split(/\s+/)[0] : '');

const shortTitle = (title) => {
  const text = typeof title === 'string' ? title.trim() : '';
  return text.length > MAX_TITLE_LENGTH ? `${text.slice(0, MAX_TITLE_LENGTH - 3)}...` : text;
};

/** The greeting the tutor sends when the student has paid. */
export const buildPaymentGreeting = ({ studentName, assignmentTitle } = {}) => {
  const firstName = firstNameOf(studentName);
  const title = shortTitle(assignmentTitle);
  const hello = firstName ? `Hi ${firstName}!` : 'Hi!';
  const thanks = title
    ? `Thanks for your payment for "${title}".`
    : 'Thanks for your payment.';
  return `${hello} ${thanks} I've started working on your assignment and I'll keep you updated here. If you have any questions or extra details, just send me a message.`;
};

/**
 * Open the chat between a student and their tutor once the student's payment
 * for an assignment has cleared, and send an automatic greeting from the tutor.
 *
 * Before payment there is no chat for the pair (the Message buttons stay
 * hidden). Their existing chat is reused if they already have one; otherwise a
 * new one is created. The chat is linked to the assignment, comes back for
 * anyone who had deleted it, and the greeting is sent once per assignment, so
 * calling this again changes nothing. Returns the chat ID, or null when the
 * assignment has no tutor or is not paid.
 */
export const openChatAfterPayment = async ({ assignment, app, deps = {} } = {}) => {
  const Chat = deps.ChatModel || ChatModel;
  const Message = deps.MessageModel || MessageModel;
  const User = deps.UserModel || UserModel;
  const Assignment = deps.AssignmentModel || AssignmentModel;
  const notify = deps.notifyNewChatMessageFn || notifyNewChatMessage;

  const assignmentId = idOf(assignment?._id);
  const studentId = idOf(assignment?.student);
  const tutorId = idOf(assignment?.assignedTutor);
  if (!assignmentId || !studentId || !tutorId || assignment?.paymentStatus !== 'paid') {
    return null;
  }
  if (String(studentId) === String(tutorId)) return null;

  const [student, tutor] = await Promise.all([
    User.findById(studentId).select('name').lean(),
    User.findById(tutorId).select('name email avatar').lean(),
  ]);
  if (!student || !tutor) return null;

  const pair = { $all: [studentId, tutorId] };

  // The chat already linked to this assignment (a custom offer's chat), else
  // the pair's direct chat, else a new one.
  let chat = null;
  if (assignment.chatId && mongoose.Types.ObjectId.isValid(String(idOf(assignment.chatId)))) {
    chat = await Chat.findOne({
      _id: idOf(assignment.chatId),
      'participants.user': pair,
      isActive: true,
    }).lean();
  }
  if (!chat) {
    chat = await Chat.findOne({ type: 'direct', 'participants.user': pair, isActive: true }).lean();
  }

  let created = false;
  if (!chat) {
    const newChat = await Chat.create({
      name: `${student.name || 'Student'} & ${tutor.name || 'Tutor'}`,
      type: 'direct',
      participants: [
        { user: studentId, role: 'member' },
        { user: tutorId, role: 'member' },
      ],
      createdBy: studentId,
      isActive: true,
      lastActivity: new Date(),
    });
    chat = typeof newChat.toObject === 'function' ? newChat.toObject() : newChat;
    created = true;
  }

  const chatId = chat._id;
  if (String(idOf(assignment.chatId) || '') !== String(chatId)) {
    await Assignment.updateOne({ _id: assignmentId }, { $set: { chatId } });
  }

  const alreadyGreeted = await Message.exists({
    chat: chatId,
    'meta.kind': PAYMENT_GREETING_KIND,
    'meta.assignmentId': String(assignmentId),
  });

  let message = null;
  if (!alreadyGreeted) {
    const greeting = await Message.create({
      chat: chatId,
      sender: tutorId,
      content: buildPaymentGreeting({
        studentName: student.name,
        assignmentTitle: assignment.title,
      }),
      type: 'text',
      meta: {
        kind: PAYMENT_GREETING_KIND,
        automatic: true,
        assignmentId: String(assignmentId),
      },
    });
    message = typeof greeting.toObject === 'function' ? greeting.toObject() : greeting;
    message.sender = { _id: tutor._id, name: tutor.name, email: tutor.email, avatar: tutor.avatar };
  }

  // Show the chat (again) for both people, with the greeting as its preview.
  await Chat.updateOne(
    { _id: chatId },
    {
      $set: message
        ? { lastMessage: message._id, lastActivity: message.createdAt || new Date() }
        : { lastActivity: new Date() },
      $unset: { hiddenFor: '' },
    }
  );

  const socketManager = app?.get?.('socketManager');
  const members = [String(studentId), String(tutorId)];
  if (socketManager) {
    try {
      socketManager.addUsersToChat(chatId, members);
      if (message) {
        socketManager.sendToChat(chatId, 'new_message', { message, chatId: String(chatId) });
      }
      members.forEach((userId) =>
        socketManager.emitToUser(userId, 'chat_updated', {
          chatId: String(chatId),
          assignmentId: String(assignmentId),
          type: created ? 'chat_created' : 'chat_updated',
        })
      );
    } catch (error) {
      console.error('Payment chat live update error:', error?.message || error);
    }
  }

  // The student gets the usual "new message" bell (and email) for the greeting.
  if (message) {
    await notify({
      socketManager,
      chatId: String(chatId),
      participants: chat.participants || members.map((user) => ({ user })),
      message,
      sender: tutor,
      senderSide: 'tutor',
    }).catch((error) =>
      console.error('Payment greeting notification error:', error?.message || error)
    );
  }

  return String(chatId);
};

export default openChatAfterPayment;
