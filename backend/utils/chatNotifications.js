import mongoose from 'mongoose';
import NotificationModel from '../models/Notification.js';
import ChatModel from '../models/Chat.js';
import MessageModel from '../models/Message.js';
import { oppositeSide } from './authSide.js';

export const MESSAGE_NOTIFICATION_TYPE = 'new_message';

// After notifying someone about a chat, wait this long before notifying them
// about the same chat again, so an ongoing conversation doesn't flood them.
const QUIET_PERIOD_MS = Number(process.env.CHAT_NOTIFY_QUIET_MS || 10 * 60 * 1000);

// Guards against two quick messages both creating a notification before
// either has been saved.
const inFlight = new Set();

const idOf = (value) => String(value?._id || value || '');

const previewOf = (message) => {
  const text = typeof message?.content === 'string' ? message.content.trim() : '';
  if (text) return text.length > 120 ? `${text.slice(0, 117)}...` : text;
  if (Array.isArray(message?.attachments) && message.attachments.length) {
    return 'Sent an attachment';
  }
  return 'Sent you a message';
};

/**
 * Tell the other people in a chat about a new message: an entry in their
 * notification bell (which also emails them when email is set up) and a live
 * update to any open tabs. Each person gets at most one message notification
 * per chat until they read it, and at most one per chat every 10 minutes.
 * `senderSide` is the side the sender is signed in on; the people they write
 * to get the notification on the other side (a student writes to a teacher).
 */
export const notifyNewChatMessage = async ({ socketManager, chatId, participants, message, sender, senderSide }) => {
  // An automatic message from Aski has a sender name but no account.
  const senderId = sender && (typeof sender !== 'object' || sender._id) ? idOf(sender) : '';
  const chatKey = idOf(chatId);
  const recipients = [...new Set((participants || []).map((p) => idOf(p?.user ?? p)))].filter(
    (id) => id && id !== senderId
  );
  if (!chatKey || !recipients.length) return [];

  const since = new Date(Date.now() - QUIET_PERIOD_MS);
  const created = [];

  await Promise.all(
    recipients.map(async (userId) => {
      const key = `${userId}:${chatKey}`;
      if (inFlight.has(key)) return;
      inFlight.add(key);
      try {
        const already = await NotificationModel.exists({
          user: userId,
          type: MESSAGE_NOTIFICATION_TYPE,
          'data.chatId': chatKey,
          $or: [{ isRead: false }, { createdAt: { $gte: since } }],
        });
        if (already) return;

        const notification = await NotificationModel.create({
          user: userId,
          side: oppositeSide(senderSide),
          type: MESSAGE_NOTIFICATION_TYPE,
          title: `New message from ${sender?.name || 'someone'}`,
          message: previewOf(message),
          link: `/user/messages?chatId=${chatKey}`,
          data: { chatId: chatKey, messageId: idOf(message?._id), ...(senderId ? { senderId } : {}) },
        });
        const payload = typeof notification.toObject === 'function' ? notification.toObject() : notification;
        created.push(payload);
        socketManager?.emitToUser(userId, 'notification', { notification: payload });
      } finally {
        inFlight.delete(key);
      }
    })
  );

  return created;
};

/** Mark someone's message notifications for a chat as read once they read it. */
export const markChatNotificationsRead = async (userId, chatId) => {
  const result = await NotificationModel.updateMany(
    { user: userId, type: MESSAGE_NOTIFICATION_TYPE, 'data.chatId': idOf(chatId), isRead: false },
    { $set: { isRead: true } }
  );
  return result?.modifiedCount || 0;
};

/** Unread messages across all of someone's chats (same rule as the chat list). */
export const countUnreadMessages = async (userId) => {
  const uid = new mongoose.Types.ObjectId(idOf(userId));
  const chatIds = await ChatModel.find({ 'participants.user': uid, isActive: true }).distinct('_id');
  if (!chatIds.length) return { unreadMessages: 0, unreadChats: 0 };

  const rows = await MessageModel.aggregate([
    {
      $match: {
        chat: { $in: chatIds },
        'readBy.user': { $ne: uid },
        sender: { $ne: uid },
        isDeleted: { $ne: true },
      },
    },
    { $group: { _id: '$chat', count: { $sum: 1 } } },
  ]);

  return {
    unreadMessages: rows.reduce((sum, row) => sum + row.count, 0),
    unreadChats: rows.length,
  };
};
