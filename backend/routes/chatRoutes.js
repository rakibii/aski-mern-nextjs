import express from 'express';
import ChatController from '../controllers/chatController.js';
import OneToOneController from '../controllers/oneToOneController.js';
import MessageController from '../controllers/messageController.js';
import checkUserAuth from '../middlewares/auth-middleware.js';
import AccessTokenAutoRefresh from '../middlewares/setAuthHeader.js';
import { uploadChatFiles } from '../config/s3Config.js';
import sanitizeInput from '../middlewares/sanitizeInput.js';

const router = express.Router();

// Middleware to handle cookie-based authentication and refresh tokens
router.use(AccessTokenAutoRefresh);

// Middleware to protect all chat routes
router.use(checkUserAuth);

// Chat routes
router.post('/create', ChatController.createChat);
router.get('/list', ChatController.getUserChats);
router.get('/unread-count', MessageController.getUnreadCount);
router.get('/:chatId/assignments', ChatController.getActiveAssignments);
// Booked 1:1 sessions between the pair (the chat's "1:1 session" pop-up)
router.get('/:chatId/sessions', OneToOneController.listChatSessions);
router.get('/:chatId', ChatController.getChatDetails);
router.post('/:chatId/participants', ChatController.addParticipants);
router.delete('/:chatId/participants/:participantId', ChatController.removeParticipant);
router.post('/:chatId/leave', ChatController.leaveChat);

// Message routes
// A booked session never locks the chat: students and tutors can talk before
// it starts. Who may write is still decided by the tutor rule (utils/chatGate.js).
router.post('/:chatId/messages', MessageController.sendMessage);
router.post('/:chatId/messages/file', uploadChatFiles.array('files', 5), sanitizeInput, MessageController.sendFileMessage);
router.get('/:chatId/messages', MessageController.getChatMessages);
router.post('/:chatId/messages/read', MessageController.markMessagesAsRead);
router.put('/messages/:messageId', MessageController.editMessage);
router.delete('/messages/:messageId', MessageController.deleteMessage);

export default router;
