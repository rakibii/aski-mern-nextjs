import mongoose from 'mongoose';
import ChatModel from '../models/Chat.js';
import MessageModel from '../models/Message.js';
import UserModel from '../models/User.js';
import AssignmentModel from '../models/Assignment.js';
import { notifyNewChatMessage } from './chatNotifications.js';

// Marks the automatic message Aski posts in the chat when the student's
// payment clears, so it is sent once per assignment and the chat window can
// show it as a notice from Aski.
export const PAYMENT_GREETING_KIND = 'payment_greeting';

// Kept short: the messages are one line in the chat and the inbox preview.
const MAX_TITLE_LENGTH = 40;

const idOf = (value) => (value && value._id ? value._id : value);

const firstNameOf = (name) => (typeof name === 'string' ? name.trim().split(/\s+/)[0] : '');

const shortTitle = (title) => {
  const text = typeof title === 'string' ? title.trim() : '';
  return text.length > MAX_TITLE_LENGTH ? `${text.slice(0, MAX_TITLE_LENGTH - 3)}...` : text;
};

/**
 * The automatic message Aski posts when the student has paid: a short text
 * for the student, another for the tutor (each ends with one emoji), and a
 * neutral one stored as the message content for anyone else (admins).
 */
export const buildPaymentGreetings = ({ studentName, tutorName, assignmentTitle } = {}) => {
  const student = firstNameOf(studentName);
  const tutor = firstNameOf(tutorName);
  const title = shortTitle(assignmentTitle);
  const work = title ? `"${title}"` : 'your assignment';
  return {
    student: `Thanks for your payment! ${tutor || 'Your tutor'} has started working on ${work} 🚀`,
    tutor: `${student || 'Your student'} has paid for ${title ? `"${title}"` : 'the assignment'}. You can start working now 💪`,
    content: `Payment confirmed${title ? ` for "${title}"` : ''}. This chat is now open 💬`,
  };
};

/**
 * Open the chat between a student and their tutor once the student's payment
 * for an assignment has cleared, and post an automatic message from Aski
 * (a system message with no sender) that each of them sees in their own words.
 *
 * Before payment there is no chat for the pair (the Message buttons stay
 * hidden). Their existing chat is reused if they already have one; otherwise a
 * new one is created. The chat is linked to the assignment, comes back for
 * anyone who had deleted it, and the message is posted once per assignment, so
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
    User.findById(tutorId).select('name').lean(),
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
  let texts = null;
  if (!alreadyGreeted) {
    texts = buildPaymentGreetings({
      studentName: student.name,
      tutorName: tutor.name,
      assignmentTitle: assignment.title,
    });
    const greeting = await Message.create({
      chat: chatId,
      type: 'system',
      content: texts.content,
      meta: {
        kind: PAYMENT_GREETING_KIND,
        automatic: true,
        assignmentId: String(assignmentId),
        studentId: String(studentId),
        tutorId: String(tutorId),
        text: { student: texts.student, tutor: texts.tutor },
      },
    });
    message = typeof greeting.toObject === 'function' ? greeting.toObject() : greeting;
    message.sender = null;
  }

  // Show the chat (again) for both people, with the message as its preview.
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

  // The student gets a "New message from Aski" bell with their text. The
  // tutor already gets a "Payment confirmed" bell for the same event.
  if (message) {
    await notify({
      socketManager,
      chatId: String(chatId),
      participants: [String(studentId)],
      message: { _id: message._id, content: texts.student },
      sender: { name: 'Aski' },
      senderSide: 'tutor',
    }).catch((error) =>
      console.error('Payment greeting notification error:', error?.message || error)
    );
  }

  return String(chatId);
};

/**
 * Post an automatic notice from Aski (a system message with no sender) in the
 * chat between a student and a tutor. `texts` holds one text for the student,
 * one for the tutor and a neutral `content`. The person whose action it
 * reports (`actorId`) has it marked as read. `meta` adds fields to the
 * message's meta (such as assignmentId or sessionId, which also go with the
 * live "chat_updated" signal). A `silent` notice doesn't pop up for the other
 * person (use it when they get a bell notification of their own). Nothing is
 * posted when the pair has no chat. Returns the message, or null.
 */
export const postPairChatNotice = async ({
  chatId,
  studentId: student,
  tutorId: tutor,
  kind,
  texts,
  actorId,
  app,
  meta = {},
  silent = false,
  deps = {},
} = {}) => {
  const Chat = deps.ChatModel || ChatModel;
  const Message = deps.MessageModel || MessageModel;

  const studentId = idOf(student);
  const tutorId = idOf(tutor);
  if (!studentId || !tutorId || !texts) return null;

  const pair = { $all: [studentId, tutorId] };
  let chat = null;
  if (chatId && mongoose.Types.ObjectId.isValid(String(idOf(chatId)))) {
    chat = await Chat.findOne({
      _id: idOf(chatId),
      'participants.user': pair,
      isActive: true,
    }).lean();
  }
  if (!chat) {
    chat = await Chat.findOne({ type: 'direct', 'participants.user': pair, isActive: true }).lean();
  }
  if (!chat) return null;

  const created = await Message.create({
    chat: chat._id,
    type: 'system',
    content: texts.content,
    meta: {
      ...meta,
      kind,
      automatic: true,
      silent: Boolean(silent),
      studentId: String(studentId),
      tutorId: String(tutorId),
      text: { student: texts.student, tutor: texts.tutor },
    },
    readBy: actorId ? [{ user: idOf(actorId), readAt: new Date() }] : [],
  });
  const message = typeof created.toObject === 'function' ? created.toObject() : created;
  message.sender = null;

  await Chat.updateOne(
    { _id: chat._id },
    {
      $set: { lastMessage: message._id, lastActivity: message.createdAt || new Date() },
      $unset: { hiddenFor: '' },
    }
  );

  const socketManager = app?.get?.('socketManager');
  if (socketManager) {
    try {
      const members = [String(studentId), String(tutorId)];
      const related = {};
      if (meta.assignmentId) related.assignmentId = String(meta.assignmentId);
      if (meta.sessionId) related.sessionId = String(meta.sessionId);
      socketManager.addUsersToChat(chat._id, members);
      socketManager.sendToChat(chat._id, 'new_message', { message, chatId: String(chat._id) });
      members.forEach((userId) =>
        socketManager.emitToUser(userId, 'chat_updated', {
          chatId: String(chat._id),
          ...related,
          type: 'chat_updated',
        })
      );
    } catch (error) {
      console.error('Chat notice live update error:', error?.message || error);
    }
  }

  return message;
};

/**
 * Post an automatic notice from Aski in the chat between the assignment's
 * student and tutor, such as "Rashed asked for 2 more days". The bell already
 * tells the other person (a notification of its own), so it is silent unless
 * `silent` is false. Nothing is posted when the pair has no chat yet (work
 * that isn't paid has none). Returns the message, or null.
 */
export const postAssignmentChatNotice = async ({
  assignment,
  kind,
  texts,
  actorId,
  app,
  meta = {},
  silent = true,
  deps = {},
} = {}) => {
  const assignmentId = idOf(assignment?._id);
  if (!assignmentId || !assignment?.assignedTutor) return null;
  return postPairChatNotice({
    chatId: assignment.chatId,
    studentId: assignment.student,
    tutorId: assignment.assignedTutor,
    kind,
    texts,
    actorId,
    app,
    meta: { ...meta, assignmentId: String(assignmentId) },
    silent,
    deps,
  });
};
