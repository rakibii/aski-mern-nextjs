import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import UserModel from '../models/User.js';
import ChatModel from '../models/Chat.js';
import MessageModel from '../models/Message.js';
import { canTutorSendMessage as checkTutorCanSend } from '../utils/chatGate.js';
import { findReplyTarget } from '../utils/chatReply.js';
import { notifyNewChatMessage, markChatNotificationsRead } from '../utils/chatNotifications.js';
import logger from '../utils/logger.js';
import { verifySocketToken } from '../utils/socketToken.js';
import { resolveSide, rolesForSide } from '../utils/authSide.js';

// Every connection of a user joins this room, so one emit reaches all of
// their open tabs and devices.
export const userRoom = (userId) => `user:${userId}`;

const MAX_MESSAGE_LENGTH = Number(process.env.CHAT_MAX_MESSAGE_LENGTH || 5000);

const sanitizeOrigin = (value = '') =>
  value.trim().replace(/^['\"]|['\"]$/g, '').replace(/\/+$/, '');

const allowedOrigins = new Set(
  [
    process.env.FRONTEND_HOST,
    ...(process.env.FRONTEND_HOSTS || '').split(','),
    'http://127.0.0.1:3000',
    'http://localhost:3000',
  ]
    .map((origin) => sanitizeOrigin(origin || ''))
    .filter(Boolean)
);

const isOriginAllowed = (origin) => {
  if (!origin) return true;
  return allowedOrigins.has(sanitizeOrigin(origin));
};

const parseCookieHeader = (header = '') =>
  header.split(';').reduce((acc, part) => {
    const [rawKey, ...rest] = part.trim().split('=');
    if (!rawKey) return acc;
    const rawValue = rest.join('=') || '';
    try {
      acc[rawKey] = decodeURIComponent(rawValue);
    } catch {
      acc[rawKey] = rawValue;
    }
    return acc;
  }, {});

export const extractSocketToken = ({ authToken, authorizationHeader, cookieHeader } = {}) => {
  const headerToken = authorizationHeader ? authorizationHeader.split(' ')[1] : undefined;
  const cookies = parseCookieHeader(cookieHeader || '');
  return authToken || headerToken || cookies.accessToken || '';
};

export const verifyAccessSocketToken = (token) => {
  if (!token) return null;
  try {
    return jwt.verify(token, process.env.JWT_ACCESS_TOKEN_SECRET_KEY, {
      algorithms: ['HS256'],
    });
  } catch {
    // Not a login token: accept the short-lived chat pass instead.
    return verifySocketToken(token);
  }
};

export class SocketManager {
  constructor() {
    this.io = null;
    this.connectedUsers = new Map(); // userId -> { sockets: Set<socketId>, userInfo }
    this.userSockets = new Map(); // socketId -> userId
    this.typingUsers = new Map(); // chatId -> Set of userIds
    this.chatRooms = new Map(); // chatId -> Set of socketIds
    this.readThrottle = new Map(); // `${chatId}:${userId}` -> last timestamp
    this.readTrailing = new Map(); // `${chatId}:${userId}` -> pending timer
  }

  async canTutorSendMessage(chat, socketUser, roles) {
    // Shared with the REST send path so both follow the same rule.
    return checkTutorCanSend(chat, socketUser, roles);
  }

  initialize(server) {
    this.io = new Server(server, {
      cors: {
        origin: (origin, callback) => {
          if (isOriginAllowed(origin)) {
            return callback(null, true);
          }
          logger.warn(`Socket.IO CORS blocked origin: ${origin}`);
          return callback(new Error('Not allowed by CORS'));
        },
        methods: ['GET', 'POST'],
        credentials: true
      },
      transports: ['websocket', 'polling'],
      pingTimeout: 60000,
      pingInterval: 25000
    });

    // Authentication middleware
    this.io.use(async (socket, next) => {
      try {
        const token = extractSocketToken({
          authToken: socket.handshake.auth?.token,
          authorizationHeader: socket.handshake.headers.authorization,
          cookieHeader: socket.handshake.headers.cookie,
        });
        
        if (!token) {
          logger.warn('Socket connection denied: No token provided');
          return next(new Error('Authentication token required'));
        }

        const decoded = verifyAccessSocketToken(token);
        if (!decoded) {
          logger.error('Socket JWT verification failed');
          return next(new Error('Invalid authentication token'));
        }

        const userId = decoded._id || decoded.userID || decoded.id;
        if (!userId) {
          logger.error('No user ID found in token:', decoded);
          return next(new Error('Invalid token: no user ID'));
        }

        const user = await UserModel.findById(userId).select('-password');
        
        if (!user) {
          logger.warn(`User not found for ID: ${userId}`);
          return next(new Error('User not found'));
        }

        if (user.status !== 'active') {
          logger.warn(`Socket connection denied: user ${userId} is ${user.status}`);
          return next(new Error('Account is not active'));
        }

        socket.userId = user._id.toString();
        socket.user = user;
        // The side (student or teacher) of the sign-in behind this connection.
        socket.authSide = resolveSide(user.roles, decoded.side);
        
        logger.info(`Socket authentication successful for user: ${user.name} (${user._id})`);
        next();
      } catch (error) {
        logger.error('Socket authentication error:', error.message);
        next(new Error('Authentication failed'));
      }
    });

    this.io.on('connection', (socket) => {
      this.handleConnection(socket);
    });

    logger.info('🔌 Socket.IO server initialized and ready for real-time communication');
    return this.io;
  }

  async handleConnection(socket) {
    const userId = socket.userId;
    const userName = socket.user.name;

    logger.info(`👤 User ${userName} (${userId}) connected with socket ${socket.id}`);

    // Register handlers first, so nothing the client sends right after
    // connecting is lost while we look up their chats.
    this.setupSocketEvents(socket);
    socket.on('disconnect', (reason) => {
      this.handleDisconnection(socket, reason);
    });

    // A person can have several connections open at once (tabs, devices).
    // Track all of them, and put each in the person's own room.
    socket.join(userRoom(userId));
    let connection = this.connectedUsers.get(userId);
    const isFirstConnection = !connection;
    if (!connection) {
      connection = {
        sockets: new Set(),
        userInfo: {
          _id: socket.user._id,
          name: socket.user.name,
          avatar: socket.user.avatar
        }
      };
      this.connectedUsers.set(userId, connection);
    }
    connection.sockets.add(socket.id);
    this.userSockets.set(socket.id, userId);

    // Join user to their chat rooms
    await this.joinUserChats(socket, userId);
    if (!socket.connected) return;

    // Send initial online users snapshot to the newly connected client
    socket.emit('online_users', {
      users: this.getOnlineUsers()
    });

    // Announce "online" only for the person's first open connection
    if (isFirstConnection) {
      socket.broadcast.emit('user_online', {
        userId: userId,
        status: 'online',
        userData: connection.userInfo
      });
    }

    // Send connection confirmation
    socket.emit('connected', {
      message: 'Connected to chat server',
      userId: userId,
      socketId: socket.id
    });
  }

  async joinUserChats(socket, userId) {
    try {
      const userChats = await ChatModel.find({
        'participants.user': userId,
        isActive: true
      }).select('_id').lean();

      // The connection may have closed while we were looking up chats
      if (!socket.connected) return;

      for (const chat of userChats) {
        const chatId = chat._id.toString();
        socket.join(chatId);
        
        // Track chat rooms
        if (!this.chatRooms.has(chatId)) {
          this.chatRooms.set(chatId, new Set());
        }
        this.chatRooms.get(chatId).add(socket.id);
      }

      logger.info(`🏠 User ${socket.user.name} joined ${userChats.length} chat rooms`);
    } catch (error) {
      logger.error('Error joining user chats:', error);
    }
  }

  setupSocketEvents(socket) {
    const userId = socket.userId;
    const userName = socket.user.name;

    // Handle new messages one at a time per connection, so quick messages
    // are saved and delivered in the order they were sent. The optional
    // `ack` callback tells the sender whether the message was saved.
    let sendQueue = Promise.resolve();
    socket.on('send_message', (data, ack) => {
      sendQueue = sendQueue
        .then(() => this.handleSendMessage(socket, data, ack))
        .catch((error) => logger.error('Send queue error:', error));
    });

    // Handle typing indicators
    socket.on('typing_start', (data) => {
      try {
        const { chatId } = data;
        this.handleStartTyping(socket, chatId);
      } catch (error) {
        logger.error('Typing start error:', error);
      }
    });

    socket.on('typing_stop', (data) => {
      try {
        const { chatId } = data;
        this.handleStopTyping(socket, chatId);
      } catch (error) {
        logger.error('Typing stop error:', error);
      }
    });

    // Handle joining a chat
    socket.on('join_chat', async (data) => {
      try {
        const { chatId } = data || {};
        if (!chatId || !mongoose.isValidObjectId(chatId)) {
          socket.emit('error', { message: 'Chat not found or access denied' });
          return;
        }
        
        logger.info(`User ${userName} joining chat: ${chatId}`);

        // Verify user is participant
        const chat = await ChatModel.findOne({
          _id: chatId,
          'participants.user': userId,
          isActive: true
        });

        if (chat) {
          socket.join(chatId);
          
          // Track chat rooms
          if (!this.chatRooms.has(chatId)) {
            this.chatRooms.set(chatId, new Set());
          }
          this.chatRooms.get(chatId).add(socket.id);

          // Notify user they joined successfully
          socket.emit('joined_chat', { chatId });
          
          // Notify others in the chat
          socket.to(chatId).emit('user_joined_chat', {
            chatId,
            user: {
              _id: socket.user._id,
              name: socket.user.name,
              email: socket.user.email
            }
          });

          logger.info(`✅ User ${userName} successfully joined chat: ${chatId}`);
        } else {
          socket.emit('error', { message: 'Chat not found or access denied' });
        }
      } catch (error) {
        logger.error('Join chat error:', error);
        socket.emit('error', { message: 'Failed to join chat' });
      }
    });

    // Handle leaving a chat
    socket.on('leave_chat', (data) => {
      try {
        const { chatId } = data;
        
        logger.info(`User ${userName} leaving chat: ${chatId}`);
        
        socket.leave(chatId);
        
        // Remove from chat rooms tracking
        if (this.chatRooms.has(chatId)) {
          this.chatRooms.get(chatId).delete(socket.id);
          if (this.chatRooms.get(chatId).size === 0) {
            this.chatRooms.delete(chatId);
          }
        }

        this.handleStopTyping(socket, chatId);
        
        socket.emit('left_chat', { chatId });
        
        // Notify others in the chat
        socket.to(chatId).emit('user_left_chat', {
          chatId,
          user: {
            _id: socket.user._id,
            name: socket.user.name,
            email: socket.user.email
          }
        });
      } catch (error) {
        logger.error('Leave chat error:', error);
      }
    });

    // Handle message read status
    socket.on('mark_messages_read', async (data) => {
      try {
        const { chatId } = data || {};
        if (!chatId || !mongoose.isValidObjectId(chatId)) {
          return;
        }

        // At most one update per chat and reader every 1.5 seconds. A call
        // inside that window is not dropped: it runs once when the window
        // ends, so messages that arrive close together are all marked read.
        const throttleKey = `${chatId}:${userId}`;
        const now = Date.now();
        const lastReadAt = this.readThrottle.get(throttleKey) || 0;
        const waitMs = 1500 - (now - lastReadAt);
        if (waitMs > 0) {
          if (!this.readTrailing.has(throttleKey)) {
            const timer = setTimeout(() => {
              this.readTrailing.delete(throttleKey);
              if (socket.connected) {
                this.markMessagesRead(socket, chatId).catch((error) =>
                  logger.error('Mark messages read error:', error)
                );
              }
            }, waitMs);
            if (typeof timer.unref === 'function') timer.unref();
            this.readTrailing.set(throttleKey, timer);
          }
          return;
        }
        await this.markMessagesRead(socket, chatId);
      } catch (error) {
        logger.error('Mark messages read error:', error);
        socket.emit('error', { message: 'Failed to mark messages as read' });
      }
    });

    // A page that starts listening after the connection opened (for
    // example the chat page, opened after the navbar connected) missed the
    // snapshot sent on connect. Let it ask for the current list.
    socket.on('get_online_users', () => {
      socket.emit('online_users', {
        users: this.getOnlineUsers()
      });
    });

    // Handle user presence updates
    socket.on('update_presence', (data) => {
      try {
        const { status } = data; // online, away, busy
        socket.broadcast.emit('user_presence_updated', {
          userId,
          status,
          lastSeen: new Date()
        });
        logger.info(`User ${userName} updated presence to: ${status}`);
      } catch (error) {
        logger.error('Update presence error:', error);
      }
    });
  }

  // Marks the chat's unread messages as read for this socket's user and tells
  // the other people in the chat.
  async markMessagesRead(socket, chatId) {
    const userId = socket.userId;
    const userName = socket.user?.name;
    const now = Date.now();
    const throttleKey = `${chatId}:${userId}`;
    // Drop old entries now and then so this map doesn't grow forever
    if (this.readThrottle.size > 10000) {
      this.readThrottle.forEach((time, key) => {
        if (now - time > 60000) this.readThrottle.delete(key);
      });
    }
    this.readThrottle.set(throttleKey, now);

    // Verify user is participant
    const chat = await ChatModel.findOne({
      _id: chatId,
      'participants.user': userId,
      isActive: true
    });

    if (!chat) {
      socket.emit('error', { message: 'Chat not found or access denied' });
      return;
    }

    // Update messages as read
    const updateResult = await MessageModel.updateMany(
      {
        chat: chatId,
        'readBy.user': { $ne: userId },
        sender: { $ne: userId }, // Don't mark own messages as read
        isDeleted: false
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
      logger.info(`Marked ${updateResult.modifiedCount} messages as read for user ${userName}`);

      // Notify other participants about read status
      socket.to(chatId).emit('messages_read', {
        chatId,
        userId: userId,
        readAt: new Date()
      });
    }

    // Their message notifications for this chat are now read too. Tell all
    // of the reader's open tabs, so unread badges update everywhere.
    const clearedNotifications = await markChatNotificationsRead(userId, chatId);
    if (updateResult.modifiedCount > 0 || clearedNotifications > 0) {
      this.emitToUser(userId, 'unread_changed', { chatId: String(chatId) });
    }
  }

  async handleSendMessage(socket, data = {}, ack) {
    const userId = socket.userId;
    const userName = socket.user.name;
    const { chatId, content, replyTo, tempId } = data || {};
    const reply = typeof ack === 'function' ? ack : null;
    let delivered = false;

    const fail = (message, code) => {
      if (delivered) return;
      if (reply) reply({ ok: false, error: message, code, tempId });
      else socket.emit('error', { message, code });
    };

    try {
      if (!chatId || !mongoose.isValidObjectId(chatId)) {
        return fail('Chat not found or access denied');
      }
      const text = typeof content === 'string' ? content : '';
      if (!text.trim()) {
        return fail('Message cannot be empty', 'EMPTY_MESSAGE');
      }
      if (text.length > MAX_MESSAGE_LENGTH) {
        return fail(`Message is too long (max ${MAX_MESSAGE_LENGTH} characters)`, 'MESSAGE_TOO_LONG');
      }
      if (replyTo && !mongoose.isValidObjectId(replyTo)) {
        return fail('Invalid message to reply to');
      }

      logger.info(`📤 User ${userName} sending message to chat ${chatId} (${text.length} chars)`);

      // Verify user is participant
      const chat = await ChatModel.findOne({
        _id: chatId,
        'participants.user': userId,
        isActive: true
      }).select('_id type participants isLockedUntil assignment').lean();

      if (!chat) {
        return fail('Chat not found or access denied');
      }

      // Enforce chat locked check
      if (chat.isLockedUntil && new Date() < new Date(chat.isLockedUntil)) {
        return fail('This chat is locked until the session starts.', 'CHAT_LOCKED');
      }

      const gate = await this.canTutorSendMessage(chat, socket.user, rolesForSide(socket.user?.roles, socket.authSide));
      if (!gate.allowed) {
        return fail(gate.reason || 'Message not allowed', 'NOT_ALLOWED');
      }

      // A reply must point at a message of this chat that still exists:
      // otherwise any message ID would show that message's text to this chat.
      const replyTarget = await findReplyTarget(replyTo, chat._id);
      if (replyTarget?.invalid) {
        return fail('Invalid message to reply to');
      }

      // Socket messages are always text; files and offers have their own routes
      const newMessage = new MessageModel({
        chat: chatId,
        sender: userId,
        content: text,
        type: 'text',
        replyTo: replyTarget ? replyTarget.message._id : undefined
      });
      await newMessage.save();

      // Build the outgoing message from data we already have, instead of
      // reading the sender back from the database.
      const message = newMessage.toObject();
      message.sender = {
        _id: socket.user._id,
        name: socket.user.name,
        email: socket.user.email,
        avatar: socket.user.avatar
      };
      if (replyTarget) {
        message.replyTo = replyTarget.message;
      }

      // Deliver first, then do the bookkeeping
      const room = String(chatId);
      this.io.to(room).emit('new_message', { message, chatId: room, tempId });
      delivered = true;
      if (reply) reply({ ok: true, message, tempId });

      this.handleStopTyping(socket, room);

      // Update the chat list preview without holding up the next message.
      // The condition stops an older message from replacing a newer preview.
      const sentAt = newMessage.createdAt || new Date();
      ChatModel.updateOne(
        {
          _id: chatId,
          $or: [{ lastActivity: { $lte: sentAt } }, { lastActivity: null }, { lastActivity: { $exists: false } }]
        },
        { $set: { lastMessage: newMessage._id, lastActivity: sentAt }, $unset: { hiddenFor: '' } }
      ).catch((error) => logger.error('Chat preview update error:', error));

      // Notify the other people in the chat (bell + email), without waiting
      notifyNewChatMessage({
        socketManager: this,
        chatId: room,
        participants: chat.participants,
        message,
        sender: socket.user,
        senderSide: socket.authSide
      }).catch((error) => logger.error('Chat notification error:', error));

      logger.info(`✅ Message sent successfully by ${userName} to chat ${room}`);
    } catch (error) {
      logger.error('Send message error:', error);
      fail('Failed to send message');
    }
  }

  handleStartTyping(socket, chatId) {
    // Only relay typing for chats this connection has joined
    if (!chatId || !socket.rooms.has(String(chatId))) return;

    const userId = socket.userId;
    const userName = socket.user.name;
    
    if (!this.typingUsers.has(chatId)) {
      this.typingUsers.set(chatId, new Set());
    }
    
    this.typingUsers.get(chatId).add(userId);
    
    // Notify other participants (exclude sender)
    socket.to(chatId).emit('user_typing', {
      chatId,
      userId,
      userName
    });

    logger.info(`User ${userName} started typing in chat: ${chatId}`);
  }

  handleStopTyping(socket, chatId) {
    // Only relay typing for chats this connection has joined
    if (!chatId || !socket.rooms.has(String(chatId))) return;

    const userId = socket.userId;
    const userName = socket.user.name;
    
    if (this.typingUsers.has(chatId)) {
      this.typingUsers.get(chatId).delete(userId);
      
      if (this.typingUsers.get(chatId).size === 0) {
        this.typingUsers.delete(chatId);
      }
    }
    
    // Notify other participants (exclude sender)
    socket.to(chatId).emit('user_stopped_typing', {
      chatId,
      userId
    });

    logger.info(`User ${userName} stopped typing in chat: ${chatId}`);
  }

  handleDisconnection(socket, reason) {
    const userId = this.userSockets.get(socket.id);
    if (!userId) return;

    this.userSockets.delete(socket.id);

    // Stop tracking this connection in its chat rooms
    this.chatRooms.forEach((socketIds, chatId) => {
      socketIds.delete(socket.id);
      if (socketIds.size === 0) {
        this.chatRooms.delete(chatId);
      }
    });

    const connection = this.connectedUsers.get(userId);
    const userInfo = connection?.userInfo || null;
    connection?.sockets.delete(socket.id);

    // The person still has other connections open, so they are still online
    if (connection && connection.sockets.size > 0) {
      logger.info(
        `🔌 ${userInfo?.name || userId} closed a connection (${reason}); ${connection.sockets.size} still open`
      );
      return;
    }

    // That was their last connection: they are now offline
    this.connectedUsers.delete(userId);
    logger.info(`👋 User ${userInfo?.name || userId} disconnected (${reason})`);

    // Clean up typing indicators
    this.typingUsers.forEach((typingSet, chatId) => {
      if (typingSet.has(userId)) {
        typingSet.delete(userId);
        socket.to(chatId).emit('user_stopped_typing', {
          chatId,
          userId
        });

        if (typingSet.size === 0) {
          this.typingUsers.delete(chatId);
        }
      }
    });

    // Broadcast user offline status
    socket.broadcast.emit('user_offline', {
      userId: userId,
      userData: userInfo
    });
  }

  // Utility methods
  isUserOnline(userId) {
    return this.connectedUsers.has(String(userId));
  }

  getOnlineUsers() {
    return Array.from(this.connectedUsers.values()).map(connection => connection.userInfo);
  }

  getOnlineUserIds() {
    return Array.from(this.connectedUsers.keys());
  }

  // Send to every open connection of a user (all tabs and devices)
  // Close every open connection of this user, e.g. right after a ban. They
  // cannot connect again while their account is not active.
  disconnectUser(userId) {
    if (!this.io || !userId) return;
    this.io.in(userRoom(String(userId))).disconnectSockets(true);
  }

  emitToUser(userId, event, data) {
    if (!this.io || !userId) return false;
    const id = String(userId);
    this.io.to(userRoom(id)).emit(event, data);
    return this.connectedUsers.has(id);
  }

  // Put all open connections of these users into a chat room, e.g. when a
  // chat is created or someone is added, so they get its messages live.
  addUsersToChat(chatId, userIds = []) {
    if (!this.io || !chatId) return;
    const room = String(chatId);
    userIds.filter(Boolean).forEach((uid) => {
      const id = String(uid?._id || uid);
      this.io.in(userRoom(id)).socketsJoin(room);
      const connection = this.connectedUsers.get(id);
      if (connection && connection.sockets.size > 0) {
        if (!this.chatRooms.has(room)) {
          this.chatRooms.set(room, new Set());
        }
        connection.sockets.forEach((socketId) => this.chatRooms.get(room).add(socketId));
      }
    });
  }

  // Take all open connections of these users out of a chat room, e.g. when
  // they leave or are removed, so they stop receiving its messages.
  removeUsersFromChat(chatId, userIds = []) {
    if (!this.io || !chatId) return;
    const room = String(chatId);
    userIds.filter(Boolean).forEach((uid) => {
      const id = String(uid?._id || uid);
      this.io.in(userRoom(id)).socketsLeave(room);
      const connection = this.connectedUsers.get(id);
      const tracked = this.chatRooms.get(room);
      if (connection && tracked) {
        connection.sockets.forEach((socketId) => tracked.delete(socketId));
        if (tracked.size === 0) {
          this.chatRooms.delete(room);
        }
      }
    });
  }

  emitToChat(chatId, event, data) {
    if (!this.io) return;
    this.io.to(String(chatId)).emit(event, data);
    logger.info(`Emitted ${event} to chat ${chatId}`);
  }

  sendToChat(chatId, event, data) {
    return this.emitToChat(chatId, event, data);
  }

  getChatUsers(chatId) {
    const chatSockets = this.chatRooms.get(String(chatId));
    if (!chatSockets) return [];

    const users = new Map();
    chatSockets.forEach(socketId => {
      const userId = this.userSockets.get(socketId);
      if (userId && this.connectedUsers.has(userId)) {
        users.set(userId, this.connectedUsers.get(userId).userInfo);
      }
    });

    return Array.from(users.values());
  }

  // Close all connections
  async close() {
    if (this.io) {
      logger.info('🔌 Closing Socket.IO server...');
      
      // Notify all clients about server shutdown
      this.io.emit('server_shutdown', {
        message: 'Server is shutting down',
        timestamp: new Date()
      });
      
      // Give clients time to receive the message
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Close all socket connections
      this.io.close();
      
      // Clear all maps
      this.connectedUsers.clear();
      this.userSockets.clear();
      this.typingUsers.clear();
      this.chatRooms.clear();
      
      logger.info('✅ Socket.IO server closed successfully');
    }
  }

  // Get server statistics
  getStats() {
    return {
      connectedUsers: this.connectedUsers.size,
      activeChats: this.chatRooms.size,
      typingUsers: Array.from(this.typingUsers.entries()).reduce((acc, [chatId, users]) => {
        acc[chatId] = users.size;
        return acc;
      }, {}),
      totalSockets: this.userSockets.size
    };
  }
}

// Create singleton instance
const socketManager = new SocketManager();

export default socketManager;
