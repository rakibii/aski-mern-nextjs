import mongoose from 'mongoose';
import ChatModel from '../models/Chat.js';
import UserModel from '../models/User.js';
import MessageModel from '../models/Message.js';
import ProposalModel from '../models/Proposal.js';
import AssignmentModel from '../models/Assignment.js';
import { effectiveRoles } from '../utils/authSide.js';
import { normalizeUserRoles } from '../utils/authRole.js';

const isPlatformAdmin = (req) => normalizeUserRoles(req.user?.roles).includes('admin');

// The people who belong to an assignment: its student and its assigned tutor.
const assignmentMemberIds = (assignment) =>
  [assignment?.student, assignment?.assignedTutor].filter(Boolean).map((id) => String(id));

// Keep the live chat in step with who is in a chat: put new members' open
// connections in the chat room (so its messages reach them without a page
// reload), take removed members out, and tell members their chat list changed.
const syncChatMembership = (req, chatId, { add = [], remove = [], notify = [], type = 'chat_updated' } = {}) => {
  const socketManager = req.app.get('socketManager');
  if (!socketManager || !chatId) return;
  try {
    if (add.length) socketManager.addUsersToChat(chatId, add);
    if (remove.length) socketManager.removeUsersFromChat(chatId, remove);
    notify.forEach((userId) =>
      socketManager.emitToUser(String(userId), 'chat_updated', { chatId: String(chatId), type })
    );
  } catch (error) {
    console.error('Chat membership sync error:', error);
  }
};

const participantIds = (chat) =>
  (chat?.participants || []).map((p) => String(p.user?._id || p.user));

class ChatController {
  // Create a new chat
  static createChat = async (req, res) => {
    try {
      const {
        name,
        description,
        type = 'group',
        participants = [],
        tutorId,
        assignmentId,
        proposalId
      } = req.body;
      const userId = req.user._id;

      console.log('Creating chat:', { type, tutorId, participants, userId: userId.toString() });

      let chatParticipants = [];
      let chatName = name;
      let assignment = null;

      if (type === 'direct' && tutorId) {
        // Every account has the "user" role, so the side of this sign-in
        // decides: only someone on the student side starts a direct chat.
        const sideRoles = normalizeUserRoles(effectiveRoles(req));
        const isStudent =
          !sideRoles.includes('tutor') &&
          (sideRoles.includes('student') || sideRoles.includes('user'));

        if (!isStudent) {
          return res.status(403).json({
            status: 'failed',
            message: 'Only students can initiate direct chats'
          });
        }

        if (!mongoose.Types.ObjectId.isValid(tutorId) || String(tutorId) === String(userId)) {
          return res.status(400).json({
            status: 'failed',
            message: 'Invalid tutor'
          });
        }

        let proposal = null;
        if (proposalId) {
          proposal = await ProposalModel.findById(proposalId);
        } else if (assignmentId) {
          proposal = await ProposalModel.findOne({
            assignment: assignmentId,
            tutor: tutorId,
            student: userId,
            isActive: true
          });
        }
        
        // No longer returning 403 if proposal is missing, allowing direct contact.

        const tutor = await UserModel.findById(tutorId).select('name email avatar roles');
        if (!tutor || !normalizeUserRoles(tutor.roles).includes('tutor')) {
          return res.status(404).json({
            status: 'failed',
            message: 'Tutor not found'
          });
        }

        if (proposal && proposal.assignment) {
          assignment = await AssignmentModel.findById(proposal.assignment).select('title');
        } else if (assignmentId && mongoose.Types.ObjectId.isValid(assignmentId)) {
          assignment = await AssignmentModel.findById(assignmentId).select('title');
        }

        console.log('Resolved assignment:', assignment?._id, assignment?.title);

        // Check if direct chat already exists between these two users
        const existingChat = await ChatModel.findOne({
          type: 'direct',
          'participants.user': { $all: [userId, tutorId] },
          isActive: true
        }).populate('participants.user', 'name email avatar roles');

        if (existingChat) {
          // Opening it again brings it back if this person had deleted it.
          if ((existingChat.hiddenFor || []).some((id) => String(id) === String(userId))) {
            await ChatModel.updateOne({ _id: existingChat._id }, { $pull: { hiddenFor: userId } });
          }
          return res.status(200).json({
            status: 'success',
            message: 'Direct chat already exists',
            chat: existingChat
          });
        }

        chatParticipants = [
          { user: userId, role: 'member' },
          { user: tutorId, role: 'member' }
        ];

        // Generate name for direct chat
        const currentUser = await UserModel.findById(userId).select('name');
        if (!currentUser) {
          return res.status(401).json({
            status: 'failed',
            message: 'User not found in database'
          });
        }
        chatName = `${currentUser.name} & ${tutor.name}`;
        console.log('Generating chat name:', chatName);

      } else if (type === 'group') {
        // For group chats
        if (!Array.isArray(participants) || participants.length === 0) {
          return res.status(400).json({
            status: 'failed',
            message: 'Group chat must have at least one participant'
          });
        }

        if (!participants.every((id) => mongoose.Types.ObjectId.isValid(id))) {
          return res.status(400).json({
            status: 'failed',
            message: 'Some participants not found'
          });
        }

        // Group chats are for admins, or for the members of one assignment
        // (its student and its tutor). Otherwise a tutor could put any
        // student in a group and message them first.
        if (!isPlatformAdmin(req)) {
          if (!assignmentId || !mongoose.Types.ObjectId.isValid(assignmentId)) {
            return res.status(403).json({
              status: 'failed',
              message: 'Group chats can only be created for an assignment you belong to'
            });
          }
          assignment = await AssignmentModel.findById(assignmentId).select('title student assignedTutor');
          const members = assignmentMemberIds(assignment);
          const everyoneBelongs = [String(userId), ...participants.map(String)].every((id) =>
            members.includes(id)
          );
          if (!assignment || !everyoneBelongs) {
            return res.status(403).json({
              status: 'failed',
              message: 'Group chats can only include the assignment\'s student and tutor'
            });
          }
        }

        // Validate all participants exist
        const validParticipants = await UserModel.find({
          _id: { $in: participants }
        }).select('_id');

        if (validParticipants.length !== new Set(participants.map(String)).size) {
          return res.status(400).json({
            status: 'failed',
            message: 'Some participants not found'
          });
        }

        chatParticipants = [
          { user: userId, role: 'admin' },
          ...participants.map(participantId => ({
            user: participantId,
            role: 'member'
          }))
        ];
      }

      const newChat = new ChatModel({
        // The Chat model requires a name. Direct chats use the generated
        // "Student & Tutor" name; dropping it made every direct chat fail to save.
        name: chatName,
        description: type === 'group' ? description : undefined,
        type,
        participants: chatParticipants,
        createdBy: userId,
        assignment: type === 'group' ? (assignmentId || assignment?._id || undefined) : undefined,
        assignmentTitle: type === 'group' ? (assignment?.title || undefined) : undefined,
        isActive: true,
        lastActivity: new Date()
      });

      await newChat.save();
      
      // Populate participants
      await newChat.populate('participants.user', 'name email avatar roles');
      await newChat.populate('createdBy', 'name email avatar');

      console.log('Chat created successfully:', newChat._id);

      const members = participantIds(newChat);
      syncChatMembership(req, newChat._id, {
        add: members,
        notify: members.filter((id) => id !== userId.toString()),
        type: 'chat_created'
      });

      res.status(201).json({
        status: 'success',
        message: 'Chat created successfully',
        chat: newChat
      });
    } catch (error) {
      console.error('Create chat error:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to create chat',
        error: error.message,
        details: error.errors ? Object.values(error.errors).map(e => e.message) : undefined
      });
    }
  };

  // Get user's chats
  static getUserChats = async (req, res) => {
    try {
      const { page = 1, limit = 20 } = req.query;
      const userId = req.user._id;

      const pageNumber = Math.max(1, Number(page) || 1);
      const limitNumber = Math.min(Math.max(1, Number(limit) || 20), 500);

      // Booked sessions no longer lock a chat. Clear any lock left from before
      // (alongside the lookups below, which each take a database trip), and
      // leave it out of the answer, so the chat window shows no countdown.
      const clearOldLocks = ChatModel.updateMany(
        { 'participants.user': userId, isLockedUntil: { $exists: true } },
        { $unset: { isLockedUntil: '' } }
      ).catch((error) => console.error('Clear chat locks error:', error));

      // Chats this person deleted from their inbox are left out.
      const visibleChatsFilter = {
        'participants.user': userId,
        isActive: true,
        hiddenFor: { $ne: userId }
      };

      const [totalChats, chatDocs] = await Promise.all([
        ChatModel.countDocuments(visibleChatsFilter),
        ChatModel.find(visibleChatsFilter)
          .sort({ lastActivity: -1 })
          .limit(limitNumber)
          .skip((pageNumber - 1) * limitNumber)
      ]);

      // Load the people, previews and unread counts at the same time
      const chatIds = chatDocs.map(chat => chat._id);
      const [chats, unreadCounts] = await Promise.all([
        ChatModel.populate(chatDocs, [
          { path: 'participants.user', select: 'name email avatar roles' },
          { path: 'createdBy', select: 'name email avatar' },
          { path: 'assignment', select: 'title description deadline estimatedCost budget student' },
          { path: 'session' },
          {
            path: 'lastMessage',
            populate: {
              path: 'sender',
              select: 'name email avatar'
            }
          }
        ]),
        chatIds.length > 0
          ? MessageModel.aggregate([
              {
                $match: {
                  chat: { $in: chatIds },
                  'readBy.user': { $ne: userId },
                  sender: { $ne: userId },
                  isDeleted: { $ne: true }
                }
              },
              {
                $group: {
                  _id: '$chat',
                  count: { $sum: 1 }
                }
              }
            ])
          : [],
        clearOldLocks
      ]);

      const unreadCountsByChat = unreadCounts.reduce((acc, item) => {
        acc[item._id.toString()] = item.count;
        return acc;
      }, {});

      const chatsWithUnread = chats.map(chat => {
        const { isLockedUntil, ...plain } = chat.toObject();
        return {
          ...plain,
          unreadCount: unreadCountsByChat[chat._id.toString()] || 0
        };
      });

      res.status(200).json({
        status: 'success',
        data: {
          chats: chatsWithUnread,
          currentPage: pageNumber,
          totalPages: Math.ceil(totalChats / limitNumber),
          totalChats
        }
      });
    } catch (error) {
      console.error('Get user chats error:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to fetch chats'
      });
    }
  };

  // Get chat details
  static getChatDetails = async (req, res) => {
    try {
      const { chatId } = req.params;
      const userId = req.user._id;

      const chat = await ChatModel.findOne({
        _id: chatId,
        'participants.user': userId,
        isActive: true
      })
      .populate('participants.user', 'name email avatar roles')
      .populate('createdBy', 'name email avatar')
      .populate('assignment', 'title description deadline estimatedCost budget student')
      .populate('session')
      .populate({
        path: 'lastMessage',
        populate: {
          path: 'sender',
          select: 'name email avatar'
        }
      });

      if (!chat) {
        return res.status(404).json({
          status: 'failed',
          message: 'Chat not found or access denied'
        });
      }

      res.status(200).json({
        status: 'success',
        chat
      });
    } catch (error) {
      console.error('Get chat details error:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to fetch chat details'
      });
    }
  };

  // Add participants to chat
  static addParticipants = async (req, res) => {
    try {
      const { chatId } = req.params;
      const { userId: newUserId } = req.body;
      const userId = req.user._id;

      if (!mongoose.Types.ObjectId.isValid(newUserId)) {
        return res.status(400).json({
          status: 'failed',
          message: 'Invalid user'
        });
      }

      const chat = await ChatModel.findOne({
        _id: chatId,
        'participants.user': userId,
        type: 'group',
        isActive: true
      });

      if (!chat) {
        return res.status(404).json({
          status: 'failed',
          message: 'Chat not found or access denied'
        });
      }

      // Only the chat's admin (its creator) or a platform admin may add
      // people, and only people who belong to the chat's assignment.
      const requester = chat.participants.find((p) => String(p.user) === String(userId));
      const platformAdmin = isPlatformAdmin(req);
      if (!platformAdmin && requester?.role !== 'admin') {
        return res.status(403).json({
          status: 'failed',
          message: 'Only the chat admin can add people'
        });
      }
      if (!platformAdmin) {
        const assignment = chat.assignment
          ? await AssignmentModel.findById(chat.assignment).select('student assignedTutor').lean()
          : null;
        if (!assignment || !assignmentMemberIds(assignment).includes(String(newUserId))) {
          return res.status(403).json({
            status: 'failed',
            message: 'Only the assignment\'s student and tutor can be added to this chat'
          });
        }
      }

      const newUser = await UserModel.exists({ _id: newUserId });
      if (!newUser) {
        return res.status(404).json({
          status: 'failed',
          message: 'User not found'
        });
      }

      // Check if user is already a participant
      const isAlreadyParticipant = chat.participants.some(
        p => p.user.toString() === newUserId
      );

      if (isAlreadyParticipant) {
        return res.status(400).json({
          status: 'failed',
          message: 'User is already a participant'
        });
      }

      // Add new participant
      chat.participants.push({
        user: newUserId,
        role: 'member'
      });

      await chat.save();
      await chat.populate('participants.user', 'name email avatar roles');

      syncChatMembership(req, chat._id, {
        add: [newUserId],
        notify: participantIds(chat).filter((id) => id !== userId.toString())
      });

      res.status(200).json({
        status: 'success',
        message: 'Participant added successfully',
        chat
      });
    } catch (error) {
      console.error('Add participants error:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to add participant'
      });
    }
  };

  // Remove participant from chat
  static removeParticipant = async (req, res) => {
    try {
      const { chatId, participantId } = req.params;
      const userId = req.user._id;

      const chat = await ChatModel.findOne({
        _id: chatId,
        'participants.user': userId,
        type: 'group',
        isActive: true
      });

      if (!chat) {
        return res.status(404).json({
          status: 'failed',
          message: 'Chat not found or access denied'
        });
      }

      // Check if user has permission (admin or removing themselves)
      const currentUserParticipant = chat.participants.find(
        p => p.user.toString() === userId.toString()
      );

      if (currentUserParticipant.role !== 'admin' && userId.toString() !== participantId) {
        return res.status(403).json({
          status: 'failed',
          message: 'Permission denied'
        });
      }

      // Remove participant
      chat.participants = chat.participants.filter(
        p => p.user.toString() !== participantId
      );

      await chat.save();
      await chat.populate('participants.user', 'name email avatar roles');

      syncChatMembership(req, chat._id, {
        remove: [participantId],
        notify: [participantId, ...participantIds(chat)]
      });

      res.status(200).json({
        status: 'success',
        message: 'Participant removed successfully',
        chat
      });
    } catch (error) {
      console.error('Remove participant error:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to remove participant'
      });
    }
  };

  // Leave chat
  static leaveChat = async (req, res) => {
    try {
      const { chatId } = req.params;
      const userId = req.user._id;

      const chat = await ChatModel.findOne({
        _id: chatId,
        'participants.user': userId,
        isActive: true
      });

      if (!chat) {
        return res.status(404).json({
          status: 'failed',
          message: 'Chat not found or access denied'
        });
      }

      const membersBefore = participantIds(chat);

      // A direct chat is removed from this person's inbox only; the other
      // person keeps it, and it comes back if a new message arrives.
      if (chat.type === 'direct') {
        await ChatModel.updateOne({ _id: chat._id }, { $addToSet: { hiddenFor: userId } });
        syncChatMembership(req, chat._id, { notify: [userId.toString()] });
      } else {
        // For group chats, remove the user
        chat.participants = chat.participants.filter(
          p => p.user.toString() !== userId.toString()
        );

        // If no participants left, deactivate the chat
        if (chat.participants.length === 0) {
          chat.isActive = false;
        }

        await chat.save();
        syncChatMembership(req, chat._id, { remove: [userId.toString()], notify: membersBefore });
      }

      res.status(200).json({
        status: 'success',
        message: 'Left chat successfully'
      });
    } catch (error) {
      console.error('Leave chat error:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to leave chat'
      });
    }
  };

  // Get active assignments between chat participants
  static getActiveAssignments = async (req, res) => {
    try {
      const { chatId } = req.params;
      const userId = req.user._id;

      const chat = await ChatModel.findOne({
        _id: chatId,
        'participants.user': userId,
        isActive: true
      });

      if (!chat) {
        return res.status(404).json({
          status: 'failed',
          message: 'Chat not found'
        });
      }

      // Identify the participants in this chat
      const participants = chat.participants.map(p => p.user.toString());
      
      const assignments = await AssignmentModel.find({
        student: { $in: participants },
        assignedTutor: { $in: participants },
        // Overdue work is still the pair's open work: it shows in the chat so
        // the student can extend the deadline or cancel for a refund there.
        status: { $in: ['assigned', 'in_progress', 'submission_pending', 'revision_requested', 'submitted', 'overdue'] },
        paymentStatus: 'paid'
      }).sort({ deadline: 1 });

      res.status(200).json({
        status: 'success',
        data: assignments
      });
    } catch (error) {
      console.error('Error fetching active assignments:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to fetch active assignments'
      });
    }
  };
}

export default ChatController;
