import mongoose from 'mongoose';
import ChatModel from '../models/Chat.js';
import SessionModel from '../models/Session.js';
import AssignmentModel from '../models/Assignment.js';
import UserModel from '../models/User.js';
import { pendingHoldCutoff } from '../utils/sessionSlots.js';
import { postAssignmentChatNotice, postPairChatNotice } from '../utils/assignmentChat.js';
import {
  ONE_TO_ONE_NOTICE_KINDS,
  ONE_TO_ONE_OPEN_STATUSES,
  buildOneToOneNotice,
  oneToOnePlanningBlock,
  parseOneToOneTime,
  serializeBookedSession,
} from '../utils/oneToOneSessions.js';

const isTutorAccount = (user) => Array.isArray(user?.roles) && user.roles.includes('tutor');

const namesOf = async (studentId, tutorId) => {
  const people = await UserModel.find({ _id: { $in: [studentId, tutorId] } })
    .select('name')
    .lean();
  const nameOf = (id) => people.find((person) => String(person._id) === String(id))?.name || '';
  return { studentName: nameOf(studentId), tutorName: nameOf(tutorId) };
};

// The 1:1 sessions shown in the chat's "1:1 session" pop-up. See
// utils/oneToOneSessions.js for the two kinds and who may change what.
class OneToOneController {
  /**
   * GET /api/chat/:chatId/sessions
   * The open booked sessions between the person and the others in this chat
   * (paid ones not yet done, and the student's unpaid ones still at the
   * payment page), how
   * many are done, and who is the student and who the tutor, so the pop-up
   * can offer to book one. The 1:1 sessions that came with assignments are
   * on the chat's assignments (GET /api/chat/:chatId/assignments).
   */
  static listChatSessions = async (req, res) => {
    try {
      const { chatId } = req.params;
      const userId = req.user._id;

      if (!mongoose.Types.ObjectId.isValid(chatId)) {
        return res.status(400).json({ status: 'failed', message: 'Invalid chat ID' });
      }

      const chat = await ChatModel.findOne({
        _id: chatId,
        'participants.user': userId,
        isActive: true,
      })
        .select('participants type')
        .lean();
      if (!chat) {
        return res.status(404).json({ status: 'failed', message: 'Chat not found' });
      }

      const memberIds = chat.participants.map((participant) => participant.user);
      const others = memberIds.filter((id) => String(id) !== String(userId));

      // Only sessions this person is part of, with someone else in this chat.
      const pairFilter = {
        $or: [
          { student: userId, tutor: { $in: others } },
          { tutor: userId, student: { $in: others } },
        ],
      };

      const [sessions, doneCount, members] = await Promise.all([
        SessionModel.find({
          $and: [
            pairFilter,
            {
              $or: [
                { status: 'scheduled', paymentStatus: 'paid' },
                // An unpaid booking only shows to the student, while they
                // can still pay for it.
                {
                  status: 'pending_payment',
                  paymentStatus: { $ne: 'paid' },
                  student: userId,
                  createdAt: { $gte: pendingHoldCutoff() },
                },
              ],
            },
          ],
        })
          .sort({ scheduledTime: 1 })
          .limit(50)
          .lean(),
        SessionModel.countDocuments({ $and: [pairFilter, { status: 'completed' }] }),
        chat.type === 'direct' && memberIds.length === 2
          ? UserModel.find({ _id: { $in: memberIds } }).select('roles').lean()
          : [],
      ]);

      // A student and a tutor talking one to one: the student can book.
      let pair = null;
      const tutors = members.filter(isTutorAccount);
      const students = members.filter((member) => !isTutorAccount(member));
      if (tutors.length === 1 && students.length === 1) {
        pair = { studentId: String(students[0]._id), tutorId: String(tutors[0]._id) };
      }

      return res.status(200).json({
        status: 'success',
        data: {
          sessions: sessions.map((session) => serializeBookedSession(session, userId)),
          doneCount,
          pair,
        },
      });
    } catch (error) {
      console.error('Chat sessions error:', error);
      return res.status(500).json({ status: 'failed', message: 'Unable to load the 1:1 sessions' });
    }
  };

  /**
   * PUT /api/assignments/:id/one-to-one-session  { at, minutes }
   * Set or move the time of the 1:1 session that came with this assignment.
   * The student or the assigned tutor; posts a notice in their chat.
   */
  static setAssignmentTime = async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.user._id;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ status: 'failed', message: 'Invalid assignment ID' });
      }

      const parsed = parseOneToOneTime(req.body || {});
      if (parsed.error) {
        return res.status(400).json({ status: 'failed', message: parsed.error });
      }

      const assignment = await AssignmentModel.findById(id).lean();
      const block = oneToOnePlanningBlock(assignment, userId);
      if (block) {
        return res.status(block.status).json({ status: 'failed', message: block.message });
      }

      const previous = assignment.oneToOneSchedule || {};
      const hadTime = Boolean(previous.at);
      if (
        hadTime &&
        new Date(previous.at).getTime() === parsed.at.getTime() &&
        Number(previous.minutes) === parsed.minutes
      ) {
        return res.status(200).json({
          status: 'success',
          message: 'Nothing changed',
          data: { assignmentId: String(assignment._id), oneToOneSchedule: previous },
        });
      }

      const schedule = { at: parsed.at, minutes: parsed.minutes, setBy: userId, setAt: new Date() };
      // Same checks again in the update, in case the work changed meanwhile.
      const updated = await AssignmentModel.updateOne(
        {
          _id: assignment._id,
          requestOneToOneSession: true,
          paymentStatus: 'paid',
          status: { $in: ONE_TO_ONE_OPEN_STATUSES },
          'submissionDetails.oneToOneSessionCompleted': { $ne: true },
        },
        { $set: { oneToOneSchedule: schedule } }
      );
      if (!updated.matchedCount) {
        return res.status(409).json({
          status: 'failed',
          message: 'This work changed meanwhile. Please reload and try again.',
        });
      }

      const actor = String(assignment.student) === String(userId) ? 'student' : 'tutor';
      const kind = hadTime ? ONE_TO_ONE_NOTICE_KINDS.timeMoved : ONE_TO_ONE_NOTICE_KINDS.timeSet;
      const names = await namesOf(assignment.student, assignment.assignedTutor);
      await postAssignmentChatNotice({
        assignment,
        kind,
        texts: buildOneToOneNotice({ kind, actor, at: parsed.at, assignmentTitle: assignment.title, ...names }),
        actorId: userId,
        app: req.app,
        meta: { when: parsed.at.toISOString() },
        silent: false,
      }).catch((error) => console.error('1:1 session notice error:', error?.message || error));

      return res.status(200).json({
        status: 'success',
        message: hadTime ? 'Session moved' : 'Session time set',
        data: { assignmentId: String(assignment._id), oneToOneSchedule: schedule },
      });
    } catch (error) {
      console.error('Set 1:1 session time error:', error);
      return res.status(500).json({ status: 'failed', message: 'Unable to save the session time' });
    }
  };

  /**
   * DELETE /api/assignments/:id/one-to-one-session
   * Remove the time of this assignment's 1:1 session (the session itself
   * stays part of the work). The student or the assigned tutor.
   */
  static clearAssignmentTime = async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.user._id;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ status: 'failed', message: 'Invalid assignment ID' });
      }

      const assignment = await AssignmentModel.findById(id).lean();
      const block = oneToOnePlanningBlock(assignment, userId);
      if (block) {
        return res.status(block.status).json({ status: 'failed', message: block.message });
      }

      if (!assignment.oneToOneSchedule?.at) {
        return res.status(200).json({
          status: 'success',
          message: 'This session has no time set',
          data: { assignmentId: String(assignment._id), oneToOneSchedule: null },
        });
      }

      const cleared = await AssignmentModel.updateOne(
        { _id: assignment._id, 'oneToOneSchedule.at': { $ne: null } },
        {
          $set: {
            oneToOneSchedule: { at: null, minutes: null, setBy: userId, setAt: new Date() },
          },
        }
      );

      if (cleared.modifiedCount) {
        const actor = String(assignment.student) === String(userId) ? 'student' : 'tutor';
        const kind = ONE_TO_ONE_NOTICE_KINDS.timeCleared;
        const names = await namesOf(assignment.student, assignment.assignedTutor);
        await postAssignmentChatNotice({
          assignment,
          kind,
          texts: buildOneToOneNotice({ kind, actor, assignmentTitle: assignment.title, ...names }),
          actorId: userId,
          app: req.app,
          silent: false,
        }).catch((error) => console.error('1:1 session notice error:', error?.message || error));
      }

      return res.status(200).json({
        status: 'success',
        message: 'Session time removed',
        data: { assignmentId: String(assignment._id), oneToOneSchedule: null },
      });
    } catch (error) {
      console.error('Clear 1:1 session time error:', error);
      return res.status(500).json({ status: 'failed', message: 'Unable to remove the session time' });
    }
  };
}

/**
 * Post the notice for a change to a booked session (booked, moved, cancelled,
 * done) in the pair's chat. Never throws: the change itself already happened.
 */
export const postBookedSessionNotice = async ({
  session,
  kind,
  actor,
  actorId,
  refunded = false,
  silent = false,
  app,
}) => {
  try {
    if (!session?.student || !session?.tutor) return null;
    const names = await namesOf(session.student, session.tutor);
    const texts = buildOneToOneNotice({ kind, actor, at: session.scheduledTime, refunded, ...names });
    if (!texts) return null;
    return await postPairChatNotice({
      chatId: session.chat,
      studentId: session.student,
      tutorId: session.tutor,
      kind,
      texts,
      actorId,
      app,
      meta: {
        sessionId: String(session._id),
        when: new Date(session.scheduledTime).toISOString(),
      },
      silent,
    });
  } catch (error) {
    console.error('Session chat notice error:', error?.message || error);
    return null;
  }
};

export default OneToOneController;
