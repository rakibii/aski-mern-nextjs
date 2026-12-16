import MessageModel from '../models/Message.js';
import ChatModel from '../models/Chat.js';
import { canTutorSendMessage as checkTutorCanSend } from '../utils/chatGate.js';
import { findReplyTarget } from '../utils/chatReply.js';
import { effectiveRoles } from '../utils/authSide.js';
import {
  notifyNewChatMessage,
  markChatNotificationsRead,
  countUnreadMessages
} from '../utils/chatNotifications.js';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const buildPublicFileUrl = (req, relativePath) => {
  if (!relativePath) return relativePath;
  if (relativePath.startsWith('http')) return relativePath;
  const baseUrl =
    process.env.BACKEND_PUBLIC_URL ||
    `${req.protocol}://${req.get('host')}`;
  return `${baseUrl}${relativePath}`;
};

// Same rule as the live chat (utils/chatGate.js), so a message is allowed or
// refused the same way whichever path it takes.
const canTutorSendMessage = ({ chat, user, roles }) => checkTutorCanSend(chat, user, roles);

const MAX_MESSAGE_LENGTH = Number(process.env.CHAT_MAX_MESSAGE_LENGTH || 5000);

const senderSummary = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  avatar: user.avatar
});

class MessageController {
  // Send a text message (REST API backup - main sending happens via Socket.IO)
  static sendMessage = async (req, res) => {
    try {
      const { chatId, content, replyTo, tempId } = req.body;
      const chatIdFromParams = req.params.chatId;
      const userId = req.user._id;
      const socketManager = req.app.get('socketManager');

      const actualChatId = chatIdFromParams || chatId;

      const text = typeof content === 'string' ? content : '';
      if (!text.trim()) {
        return res.status(400).json({ status: 'failed', message: 'Message cannot be empty' });
      }
      if (text.length > MAX_MESSAGE_LENGTH) {
        return res.status(400).json({
          status: 'failed',
          message: `Message is too long (max ${MAX_MESSAGE_LENGTH} characters)`
        });
      }

      // Verify user is participant of the chat
      const chat = await ChatModel.findOne({
        _id: actualChatId,
        'participants.user': userId,
        isActive: true
      });

      if (!chat) {
        console.log('❌ Chat access denied:', {
          actualChatId,
          userId: userId.toString(),
          reason: 'Chat not found or user not participant'
        });
        return res.status(403).json({
          status: 'failed',
          message: 'Chat not found or access denied'
        });
      }

      const gate = await canTutorSendMessage({ chat, user: req.user, roles: effectiveRoles(req) });
      if (!gate.allowed) {
        return res.status(403).json({
          status: 'failed',
          message: gate.reason || 'Message not allowed'
        });
      }

      // A reply must point at a message of this chat that still exists.
      const replyTarget = await findReplyTarget(replyTo, chat._id);
      if (replyTarget?.invalid) {
        return res.status(400).json({ status: 'failed', message: 'Invalid message to reply to' });
      }

      const newMessage = new MessageModel({
        chat: actualChatId,
        sender: userId,
        content: text,
        type: 'text',
        replyTo: replyTarget ? replyTarget.message._id : undefined
      });

      await newMessage.save();

      // Build the outgoing message from data we already have
      const message = newMessage.toObject();
      message.sender = senderSummary(req.user);
      if (replyTarget) {
        message.replyTo = replyTarget.message;
      }

      // Deliver first, then do the bookkeeping
      if (socketManager) {
        socketManager.sendToChat(actualChatId, 'new_message', {
          message,
          chatId: String(actualChatId),
          tempId
        });
      }

      res.status(201).json({
        status: 'success',
        message: 'Message sent successfully',
        data: message
      });

      // Notify the other people in the chat (bell + email), without waiting
      notifyNewChatMessage({
        socketManager,
        chatId: actualChatId,
        participants: chat.participants,
        message,
        sender: req.user,
        senderSide: req.authSide
      }).catch((error) => console.error('Chat notification error:', error));

      await ChatModel.updateOne(
        { _id: actualChatId },
        {
          $set: { lastMessage: newMessage._id, lastActivity: newMessage.createdAt || new Date() },
          // A new message brings the chat back for anyone who deleted it.
          $unset: { hiddenFor: '' }
        }
      );
    } catch (error) {
      console.error('Send message error:', error);
      // The reply may already have gone out (only the bookkeeping failed)
      if (!res.headersSent) {
        res.status(500).json({
          status: 'failed',
          message: 'Unable to send message'
        });
      }
    }
  };

  // Send a message with file attachments
  static sendFileMessage = async (req, res) => {
    try {
      const { chatId, content, replyTo } = req.body;
      const chatIdFromParams = req.params.chatId;
      const userId = req.user._id;
      const files = req.files;
      const socketManager = req.app.get('socketManager');

      const actualChatId = chatIdFromParams || chatId;

      if (!files || files.length === 0) {
        return res.status(400).json({
          status: 'failed',
          message: 'No files uploaded'
        });
      }

      // Verify user is participant of the chat
      const chat = await ChatModel.findOne({
        _id: actualChatId,
        'participants.user': userId,
        isActive: true
      });

      if (!chat) {
        return res.status(403).json({
          status: 'failed',
          message: 'Chat not found or access denied'
        });
      }

      const gate = await canTutorSendMessage({ chat, user: req.user, roles: effectiveRoles(req) });
      if (!gate.allowed) {
        return res.status(403).json({
          status: 'failed',
          message: gate.reason || 'Message not allowed'
        });
      }

      // A reply must point at a message of this chat that still exists.
      const replyTarget = await findReplyTarget(replyTo, chat._id);
      if (replyTarget?.invalid) {
        return res.status(400).json({ status: 'failed', message: 'Invalid message to reply to' });
      }

      // Process file attachments (handling both local and S3)
      const attachments = files.map(file => {
        return {
          filename: file.filename || path.basename(file.key || file.location || ''),
          originalName: file.originalname,
          mimetype: file.mimetype,
          size: file.size,
          url: file.location || buildPublicFileUrl(req, `/uploads/chat-files/${file.filename}`)
        };
      });

      // Determine message type based on file types
      const hasImages = attachments.some(att => att.mimetype.startsWith('image/'));
      const hasVideos = attachments.some(att => att.mimetype.startsWith('video/'));
      let messageType = 'file';
      if (hasImages) messageType = 'image';
      else if (hasVideos) messageType = 'video';

      const newMessage = new MessageModel({
        chat: actualChatId,
        sender: userId,
        content: content || '',
        type: messageType,
        attachments,
        replyTo: replyTarget ? replyTarget.message._id : undefined
      });

      await newMessage.save();

      // Build the outgoing message from data we already have
      const message = newMessage.toObject();
      message.sender = senderSummary(req.user);
      if (replyTarget) {
        message.replyTo = replyTarget.message;
      }

      // Deliver first, then do the bookkeeping
      if (socketManager) {
        socketManager.sendToChat(actualChatId, 'new_message', {
          message,
          chatId: String(actualChatId),
          tempId: req.body?.tempId
        });
      }

      res.status(201).json({
        status: 'success',
        message: 'File message sent successfully',
        data: message
      });

      // Notify the other people in the chat (bell + email), without waiting
      notifyNewChatMessage({
        socketManager,
        chatId: actualChatId,
        participants: chat.participants,
        message,
        sender: req.user,
        senderSide: req.authSide
      }).catch((error) => console.error('Chat notification error:', error));

      await ChatModel.updateOne(
        { _id: actualChatId },
        {
          $set: { lastMessage: newMessage._id, lastActivity: newMessage.createdAt || new Date() },
          $unset: { hiddenFor: '' }
        }
      );
    } catch (error) {
      console.error('Send file message error:', error);
      // The reply may already have gone out (only the bookkeeping failed)
      if (!res.headersSent) {
        res.status(500).json({
          status: 'failed',
          message: 'Unable to send file message'
        });
      }
    }
  };

  // Total unread messages across the user's chats (for the top-bar badge)
  static getUnreadCount = async (req, res) => {
    try {
      const data = await countUnreadMessages(req.user._id);
      res.status(200).json({ status: 'success', data });
    } catch (error) {
      console.error('Unread count error:', error);
      res.status(500).json({ status: 'failed', message: 'Unable to count unread messages' });
    }
  };

  // Get messages for a chat
  static getChatMessages = async (req, res) => {
    try {
      const { chatId } = req.params;
      const { page = 1, limit = 50, before } = req.query;
      const userId = req.user._id;

      const limitNumber = Number(limit) || 50;
      const beforeDate = before ? new Date(before) : null;

      // Each database trip takes a while, so the participant check runs at the
      // same time as the message lookups; their results are only sent once the
      // check has passed.
      const findChat = ChatModel.findOne({
        _id: chatId,
        'participants.user': userId
      }).select('_id').lean();

      const withPeople = (query) =>
        query
          .populate('sender', 'name email avatar')
          .populate({
            path: 'replyTo',
            // Only replies to messages of this chat that still exist
            match: { chat: chatId, isDeleted: { $ne: true } },
            populate: {
              path: 'sender',
              select: 'name email avatar'
            }
          });

      const denied = () =>
        res.status(403).json({
          status: 'failed',
          message: 'Chat not found or access denied'
        });

      if (beforeDate && !Number.isNaN(beforeDate.getTime())) {
        const [chat, olderDesc] = await Promise.all([
          findChat,
          withPeople(
            MessageModel.find({
              chat: chatId,
              isDeleted: { $ne: true },
              createdAt: { $lt: beforeDate }
            })
          )
            .sort({ createdAt: -1 })
            .limit(limitNumber + 1)
        ]);
        if (!chat) return denied();

        const hasMore = olderDesc.length > limitNumber;
        const pageItems = (hasMore ? olderDesc.slice(0, limitNumber) : olderDesc).reverse();

        return res.status(200).json({
          status: 'success',
          data: {
            messages: pageItems,
            hasMore
          }
        });
      }

      const pageNumber = Number(page) || 1;
      // A fresh filter for each query (queries may change the object they get)
      const visibleMessages = () => ({ chat: chatId, isDeleted: { $ne: true } });

      let chat;
      let totalMessages;
      let messages;
      if (pageNumber === 1) {
        // The newest page (what opening a chat loads): newest first, then in
        // time order, so it doesn't have to wait for the count.
        let newestDesc;
        [chat, totalMessages, newestDesc] = await Promise.all([
          findChat,
          MessageModel.countDocuments(visibleMessages()),
          withPeople(MessageModel.find(visibleMessages()))
            .sort({ createdAt: -1, _id: -1 })
            .limit(limitNumber)
        ]);
        if (!chat) return denied();
        messages = newestDesc.reverse();
      } else {
        [chat, totalMessages] = await Promise.all([
          findChat,
          MessageModel.countDocuments(visibleMessages())
        ]);
        if (!chat) return denied();

        const skipCount = Math.max(totalMessages - pageNumber * limitNumber, 0);
        messages = await withPeople(MessageModel.find(visibleMessages()))
          .sort({ createdAt: 1, _id: 1 })
          .limit(limitNumber)
          .skip(skipCount);
      }

      res.status(200).json({
        status: 'success',
        data: {
          messages,
          currentPage: pageNumber,
          totalPages: Math.ceil(totalMessages / limitNumber),
          totalMessages
        }
      });
    } catch (error) {
      console.error('Get chat messages error:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to fetch messages'
      });
    }
  };

  // Mark messages as read
  static markMessagesAsRead = async (req, res) => {
    try {
      const { chatId } = req.params;
      const userId = req.user._id;
      const socketManager = req.app.get('socketManager');

      // Verify user is participant of the chat
      const chat = await ChatModel.findOne({
        _id: chatId,
        'participants.user': userId
      });

      if (!chat) {
        return res.status(403).json({
          status: 'failed',
          message: 'Chat not found or access denied'
        });
      }

      // Every call marks what is unread now (the update only touches unread
      // messages, so repeating it is cheap). Dropping calls that came within
      // a short time of the last one left later messages unread.

      // Update all unread messages in this chat
      const updateResult = await MessageModel.updateMany(
        {
          chat: chatId,
          'readBy.user': { $ne: userId },
          sender: { $ne: userId }, // Don't mark own messages as read
          isDeleted: { $ne: true }
        },
        {
          $push: {
            readBy: {
              user: userId,
              readAt: new Date()
            }
          }
        }
      );

      if (updateResult.modifiedCount > 0) {
        console.log(`✅ Marked ${updateResult.modifiedCount} messages as read`);

        // Notify via Socket.IO
        if (socketManager) {
          socketManager.sendToChat(chatId, 'messages_read', {
            chatId,
            userId: userId.toString()
          });
        }
      }

      // Their message notifications for this chat are now read too. Tell all
      // of the reader's open tabs, so unread badges update everywhere.
      const clearedNotifications = await markChatNotificationsRead(userId, chatId);
      if (socketManager && (updateResult.modifiedCount > 0 || clearedNotifications > 0)) {
        socketManager.emitToUser(String(userId), 'unread_changed', { chatId: String(chatId) });
      }

      res.status(200).json({
        status: 'success',
        message: 'Messages marked as read',
        markedCount: updateResult.modifiedCount
      });
    } catch (error) {
      console.error('Mark messages as read error:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to mark messages as read'
      });
    }
  };

  // Delete a message
  static deleteMessage = async (req, res) => {
    try {
      const { messageId } = req.params;
      const userId = req.user._id;
      const socketManager = req.app.get('socketManager');

      const message = await MessageModel.findOne({
        _id: messageId,
        sender: userId
      });

      if (!message) {
        return res.status(404).json({
          status: 'failed',
          message: 'Message not found or access denied'
        });
      }

      message.isDeleted = true;
      message.deletedAt = new Date();
      await message.save();

      // If it was the chat's latest message, the inbox preview moves to the
      // latest message that still exists (or to none).
      let lastMessage;
      const chat = await ChatModel.findOne({ _id: message.chat, lastMessage: message._id })
        .select('_id participants')
        .lean();
      if (chat) {
        const previous = await MessageModel.findOne({ chat: message.chat, isDeleted: { $ne: true } })
          .sort({ createdAt: -1 })
          .populate('sender', 'name email avatar')
          .lean();
        await ChatModel.updateOne(
          { _id: chat._id, lastMessage: message._id },
          previous ? { $set: { lastMessage: previous._id } } : { $unset: { lastMessage: '' } }
        );
        lastMessage = previous || null;
      }

      // Notify via Socket.IO
      if (socketManager) {
        socketManager.sendToChat(message.chat.toString(), 'message_deleted', {
          messageId: messageId,
          chatId: message.chat.toString(),
          ...(lastMessage !== undefined ? { lastMessage } : {})
        });
        if (chat) {
          (chat.participants || []).forEach((participant) =>
            socketManager.emitToUser(String(participant.user), 'chat_updated', {
              chatId: message.chat.toString(),
              type: 'message_deleted'
            })
          );
        }
      }

      res.status(200).json({
        status: 'success',
        message: 'Message deleted successfully'
      });
    } catch (error) {
      console.error('Delete message error:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to delete message'
      });
    }
  };

  // Edit a message
  static editMessage = async (req, res) => {
    try {
      const { messageId } = req.params;
      const { content } = req.body;
      const userId = req.user._id;
      const socketManager = req.app.get('socketManager');

      const message = await MessageModel.findOne({
        _id: messageId,
        sender: userId,
        type: 'text',
        isDeleted: false
      });

      if (!message) {
        return res.status(404).json({
          status: 'failed',
          message: 'Message not found or cannot be edited'
        });
      }

      message.content = content;
      message.editedAt = new Date();
      await message.save();

      await message.populate('sender', 'name email avatar');

      // Notify via Socket.IO
      if (socketManager) {
        socketManager.sendToChat(message.chat.toString(), 'message_edited', {
          message: message,
          chatId: message.chat.toString()
        });
      }

      res.status(200).json({
        status: 'success',
        message: 'Message edited successfully',
        data: message
      });
    } catch (error) {
      console.error('Edit message error:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to edit message'
      });
    }
  };
}

export default MessageController;
