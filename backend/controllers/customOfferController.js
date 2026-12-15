import mongoose from "mongoose";
import CustomOfferModel from "../models/CustomOffer.js";
import ChatModel from "../models/Chat.js";
import AssignmentModel from "../models/Assignment.js";
import ProposalModel from "../models/Proposal.js";
import MessageModel from "../models/Message.js";
import { effectiveRoles } from '../utils/authSide.js';
import { isApprovedTutor } from '../utils/authRole.js';
import { isBeforePayment } from '../utils/assignmentRules.js';
import TransactionModel from "../models/Transaction.js";
import {
  ACTIVE_OFFER_STATUSES,
  applyOfferTerms,
  completeOfferAfterPayment,
  restoreAssignmentFromOffer,
  snapshotAssignment,
} from "../utils/customOfferPayment.js";

const CUSTOM_OFFER_EXPIRY_DAYS = Number(process.env.CUSTOM_OFFER_EXPIRY_DAYS || 3);

const isFutureDate = (value) => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.getTime() > Date.now();
};

const buildExpiry = () => {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + Math.max(1, CUSTOM_OFFER_EXPIRY_DAYS));
  return expiresAt;
};

// Send the offer's card again to everyone in the chat, so its status (and the
// student's buttons) change live on both sides.
const broadcastOfferMessages = async (req, offer) => {
  const socketManager = req.app?.get?.("socketManager");
  if (!socketManager || !offer?.conversation) return;
  try {
    const chatId = String(offer.conversation);
    const messages = await MessageModel.find({
      chat: offer.conversation,
      type: "offer",
      "meta.offerId": offer._id,
    }).populate("sender", "name email avatar");
    messages.forEach((message) =>
      socketManager.sendToChat(chatId, "message_edited", { message, chatId })
    );
  } catch (error) {
    console.error("Offer live update error:", error?.message || error);
  }
};

class CustomOfferController {
  static getActiveOffer = async (req, res) => {
    try {
      const { chatId } = req.params;
      const userId = req.user._id;

      const chat = await ChatModel.findOne({
        _id: chatId,
        "participants.user": userId,
        isActive: true,
      });

      if (!chat) {
        return res.status(404).json({
          status: "failed",
          message: "Chat not found or access denied",
        });
      }

      const offer = await CustomOfferModel.findOne({
        conversation: chatId,
        status: { $in: ACTIVE_OFFER_STATUSES },
      })
        .select("-stagedFrom")
        .populate("tutor", "name email profileImage")
        .populate("student", "name email profileImage")
        .lean();

      if (!offer) {
        return res.status(200).json({
          status: "success",
          data: null,
        });
      }

      // Only an unanswered offer expires. One waiting for payment stays, so a
      // payment that is still on its way can complete it.
      if (offer.status === "pending" && offer.expiresAt && offer.expiresAt.getTime() < Date.now()) {
        await MessageModel.updateMany(
          { chat: offer.conversation, type: "offer", "meta.offerId": offer._id },
          { $set: { "meta.status": "expired" } }
        );
        await CustomOfferModel.deleteOne({ _id: offer._id });
        await broadcastOfferMessages(req, offer);
        return res.status(200).json({
          status: "success",
          data: null,
        });
      }

      // Paid, but the step after payment did not finish: finish it now.
      if (offer.status === "awaiting_payment") {
        const assignment = await AssignmentModel.findById(offer.assignment)
          .select("paymentStatus assignedTutor")
          .lean();
        if (assignment?.paymentStatus === "paid") {
          await completeOfferAfterPayment({ assignment, app: req.app });
          return res.status(200).json({
            status: "success",
            data: null,
          });
        }
      }

      return res.status(200).json({
        status: "success",
        data: offer,
      });
    } catch (error) {
      return res.status(500).json({
        status: "failed",
        message: "Unable to fetch custom offer",
      });
    }
  };

  static createOffer = async (req, res) => {
    try {
      const { conversationId, assignmentId, title, description, proposedBudget, proposedDeadline, message } = req.body || {};
      const userId = req.user._id;
      const roles = effectiveRoles(req);

      if (!roles.includes("tutor") || !isApprovedTutor(req.user)) {
        return res.status(403).json({
          status: "failed",
          message: "Only approved tutors can send custom offers",
        });
      }

      if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
        return res.status(400).json({
          status: "failed",
          message: "Conversation is required",
        });
      }

      if (assignmentId && !mongoose.Types.ObjectId.isValid(assignmentId)) {
        return res.status(400).json({
          status: "failed",
          message: "Invalid assignment",
        });
      }

      const budgetValue = Number(proposedBudget);
      if (!Number.isFinite(budgetValue) || budgetValue <= 0) {
        return res.status(400).json({
          status: "failed",
          message: "Budget must be a positive number",
        });
      }

      if (!isFutureDate(proposedDeadline)) {
        return res.status(400).json({
          status: "failed",
          message: "Deadline must be a future date",
        });
      }

      const chat = await ChatModel.findOne({
        _id: conversationId,
        "participants.user": userId,
        isActive: true,
      });

      if (!chat) {
        return res.status(404).json({
          status: "failed",
          message: "Chat not found or access denied",
        });
      }



      const openOffer = await CustomOfferModel.findOne({
        conversation: conversationId,
        status: { $in: ACTIVE_OFFER_STATUSES },
      });

      if (openOffer) {
        return res.status(400).json({
          status: "failed",
          message:
            openOffer.status === "awaiting_payment"
              ? "The student accepted your last offer and is paying for it"
              : "There is already a pending custom offer for this conversation",
        });
      }

      // A new offer with its own title is a new assignment. Only an offer
      // without a title falls back to the chat's assignment: reusing it for a
      // new title used to overwrite the student's earlier assignment.
      const hasNewTitle = typeof title === "string" && title.trim().length > 0;
      let assignment = assignmentId
        ? await AssignmentModel.findById(assignmentId)
        : !hasNewTitle && chat.assignment
          ? await AssignmentModel.findById(chat.assignment)
          : null;

      if (assignmentId && !assignment) {
        return res.status(404).json({
          status: "failed",
          message: "Assignment not found",
        });
      }

      const studentParticipant = chat.participants.find(
        (participant) => {
           const participantId = participant.user._id || participant.user;
           return participantId.toString() !== userId.toString();
        }
      );

      if (!studentParticipant) {
        return res.status(400).json({
          status: "failed",
          message: "Unable to identify student for this conversation",
        });
      }

      const studentId = String(studentParticipant.user?._id || studentParticipant.user);

      if (assignment) {
        // The offer must be for this chat's student's own assignment, still
        // before payment, and not already given to another tutor.
        if (String(assignment.student) !== studentId) {
          return res.status(403).json({
            status: "failed",
            message: "You can only send an offer for this student's own assignment",
          });
        }
        if (!isBeforePayment(assignment) || assignment.isActive === false) {
          return res.status(409).json({
            status: "failed",
            message: "This assignment is already paid or closed, so it cannot get a new offer",
          });
        }
        if (assignment.assignedTutor && String(assignment.assignedTutor) !== String(userId)) {
          return res.status(409).json({
            status: "failed",
            message: "This assignment already has a tutor",
          });
        }
      }

      if (!assignment) {
        if (!title) {
          return res.status(400).json({
            status: "failed",
            message: "Assignment title is required for a new offer",
          });
        }
        
        assignment = await AssignmentModel.create({
          title: title.trim(),
          description: description?.trim() || title.trim(),
          subject: "Custom",
          student: studentParticipant.user,
          deadline: new Date(proposedDeadline),
          budget: budgetValue,
          estimatedCost: budgetValue,
          status: "draft",
        });

        chat.assignment = assignment._id;
        chat.assignmentTitle = assignment.title;
        await chat.save();
      }

      let proposal = await ProposalModel.findOne({
        conversation: conversationId,
        tutor: userId,
        isActive: true,
      });

      if (!proposal) {
        proposal = await ProposalModel.create({
          assignment: assignment._id,
          tutor: userId,
          student: studentParticipant.user,
          title: assignment.title,
          description: assignment.description,
          proposedPrice: budgetValue,
          estimatedDeliveryTime: 24,
          conversation: conversationId,
          status: "pending",
        });
      }

      const offer = await CustomOfferModel.create({
        assignment: assignment._id,
        conversation: conversationId,
        tutor: userId,
        student: studentParticipant.user,
        title: typeof title === "string" ? title.trim() : assignment.title,
        description: typeof description === "string" ? description.trim() : assignment.description,
        proposedBudget: budgetValue,
        proposedDeadline: new Date(proposedDeadline),
        message: typeof message === "string" ? message.trim() : "",
        status: "pending",
        expiresAt: buildExpiry(),
      });

      const offerMessage = await MessageModel.create({
        chat: conversationId,
        sender: userId,
        type: "offer",
        content: "",
        meta: {
          offerId: offer._id,
          // Who may answer it, so the student's buttons show as soon as the
          // card arrives, without reloading the chat.
          student: String(offer.student),
          tutor: String(offer.tutor),
          title: offer.title,
          description: offer.description,
          proposedBudget: offer.proposedBudget,
          proposedDeadline: offer.proposedDeadline,
          message: offer.message,
          status: offer.status,
          expiresAt: offer.expiresAt,
        },
      });

      chat.lastMessage = offerMessage._id;
      chat.lastActivity = new Date();
      chat.hiddenFor = [];
      await chat.save();

      const socketManager = req.app.get("socketManager");
      if (socketManager) {
        await offerMessage.populate("sender", "name email avatar");
        socketManager.sendToChat(conversationId, "new_message", {
          message: offerMessage,
          chatId: conversationId,
        });
      }

      return res.status(201).json({
        status: "success",
        message: "Custom offer sent",
        data: offer,
      });
    } catch (error) {
      return res.status(500).json({
        status: "failed",
        message: "Unable to send custom offer",
      });
    }
  };

  // Accept on a custom offer does not accept it yet: it puts the offer's terms
  // on the assignment and sends the student to payment. The offer counts as
  // accepted once that payment clears (completeOfferAfterPayment). Pressing
  // Accept again (for example after leaving the payment page) returns the same
  // assignment to pay for.
  static acceptOffer = async (req, res) => {
    const session = await mongoose.startSession();
    const shouldFallbackToNoTransaction = (error) => {
      const message = error?.message || "";
      return (
        message.includes("Transaction numbers are only allowed") ||
        message.includes("Transactions are not supported") ||
        message.includes("replica set") ||
        message.includes("mongos")
      );
    };
    try {
      const { offerId } = req.params;
      const userId = req.user._id;

      if (!mongoose.Types.ObjectId.isValid(offerId)) {
        return res.status(400).json({
          status: "failed",
          message: "Invalid offer ID",
        });
      }

      let responsePayload;
      let stagedOffer = null;
      let paidAssignment = null;

      const processAccept = async (activeSession) => {
        stagedOffer = null;
        paidAssignment = null;
        const offerQuery = CustomOfferModel.findOne({
          _id: offerId,
          status: { $in: ACTIVE_OFFER_STATUSES },
        });
        const offer = activeSession ? await offerQuery.session(activeSession) : await offerQuery;

        if (!offer) {
          throw new Error("Offer not found");
        }

        if (offer.student.toString() !== userId.toString()) {
          throw new Error("Not authorized to accept this offer");
        }

        const assignmentQuery = AssignmentModel.findById(offer.assignment);
        const assignment = activeSession
          ? await assignmentQuery.session(activeSession)
          : await assignmentQuery;
        if (!assignment) {
          throw new Error("Assignment not found");
        }

        // An offer only applies to the student's own assignment, before any
        // payment, and never takes the job from another tutor: accepting one
        // on paid work used to make it unpaid again and strand the payment.
        if (String(assignment.student) !== String(offer.student)) {
          throw new Error("Not authorized to accept this offer");
        }

        if (offer.status === "awaiting_payment") {
          // Already accepted and sent to payment.
          if (assignment.paymentStatus === "paid") {
            paidAssignment = assignment.toObject();
            return;
          }
          if (!isBeforePayment(assignment) || assignment.isActive === false) {
            throw new Error("OFFER_ASSIGNMENT_NOT_OPEN");
          }
          if (String(assignment.assignedTutor || "") !== String(offer.tutor)) {
            throw new Error("OFFER_ASSIGNMENT_HAS_TUTOR");
          }
        } else {
          if (offer.expiresAt && offer.expiresAt.getTime() < Date.now()) {
            throw new Error("Offer has expired");
          }
          if (!isBeforePayment(assignment) || assignment.isActive === false) {
            throw new Error("OFFER_ASSIGNMENT_NOT_OPEN");
          }
          if (assignment.assignedTutor && String(assignment.assignedTutor) !== String(offer.tutor)) {
            throw new Error("OFFER_ASSIGNMENT_HAS_TUTOR");
          }

          offer.stagedFrom = snapshotAssignment(assignment);
          applyOfferTerms(assignment, offer);
          await assignment.save(activeSession ? { session: activeSession } : undefined);

          offer.status = "awaiting_payment";
          offer.acceptedAt = new Date();
          offer.markModified("stagedFrom");
          await offer.save(activeSession ? { session: activeSession } : undefined);

          await MessageModel.updateMany(
            { chat: offer.conversation, type: "offer", "meta.offerId": offer._id },
            { $set: { "meta.status": "awaiting_payment" } },
            activeSession ? { session: activeSession } : undefined
          );
          stagedOffer = offer;
        }

        responsePayload = {
          offerId: offer._id,
          status: "awaiting_payment",
          assignmentId: assignment._id,
          amount: assignment.agreedPrice ?? offer.proposedBudget,
          budget: assignment.budget,
          deadline: assignment.deadline,
        };
      };

      try {
        await session.withTransaction(async () => {
          await processAccept(session);
        });
      } catch (error) {
        if (shouldFallbackToNoTransaction(error)) {
          await processAccept(null);
        } else {
          throw error;
        }
      }

      if (paidAssignment) {
        // Paid already (the step after payment did not finish): finish it.
        await completeOfferAfterPayment({ assignment: paidAssignment, app: req.app });
        return res.status(409).json({
          status: "failed",
          message: "This offer is already paid and accepted",
        });
      }

      if (stagedOffer) {
        await broadcastOfferMessages(req, stagedOffer);
      }

      return res.status(200).json({
        status: "success",
        message: "Complete the payment to accept this offer",
        data: responsePayload,
      });
    } catch (error) {
      const offerErrors = {
        OFFER_ASSIGNMENT_NOT_OPEN: [409, "This assignment is already paid or closed, so the offer can no longer be accepted"],
        OFFER_ASSIGNMENT_HAS_TUTOR: [409, "This assignment already has another tutor"],
      };
      if (offerErrors[error.message]) {
        const [code, text] = offerErrors[error.message];
        return res.status(code).json({ status: "failed", message: text });
      }
      const message =
        error.message === "Offer not found"
          ? "Offer not found"
          : error.message || "Unable to accept offer";
      const statusCode =
        message === "Offer not found" || message === "Offer has expired" || message === "Assignment not found"
          ? 404
          : message.includes("Not authorized")
            ? 403
            : 500;
      return res.status(statusCode).json({
        status: "failed",
        message,
      });
    } finally {
      session.endSession();
    }
  };

  static declineOffer = async (req, res) => {
    const session = await mongoose.startSession();
    const shouldFallbackToNoTransaction = (error) => {
      const message = error?.message || "";
      return (
        message.includes("Transaction numbers are only allowed") ||
        message.includes("Transactions are not supported") ||
        message.includes("replica set") ||
        message.includes("mongos")
      );
    };
    try {
      const { offerId } = req.params;
      const userId = req.user._id;

      if (!mongoose.Types.ObjectId.isValid(offerId)) {
        return res.status(400).json({
          status: "failed",
          message: "Invalid offer ID",
        });
      }

      let declineMessage = null;
      let conversationId = null;
      let declinedOffer = null;

      const processDecline = async (activeSession) => {
        declineMessage = null;
        declinedOffer = null;
        const offerQuery = CustomOfferModel.findOne({
          _id: offerId,
          status: { $in: ACTIVE_OFFER_STATUSES },
        });
        const offer = activeSession ? await offerQuery.session(activeSession) : await offerQuery;

        if (!offer) {
          throw new Error("Offer not found");
        }

        if (offer.student.toString() !== userId.toString()) {
          throw new Error("Not authorized to decline this offer");
        }

        if (offer.status === "awaiting_payment") {
          // Accepted but not paid: the assignment gets its earlier terms back.
          // Once paid, the offer can no longer be declined.
          const assignmentQuery = AssignmentModel.findById(offer.assignment).select("paymentStatus");
          const assignment = activeSession
            ? await assignmentQuery.session(activeSession)
            : await assignmentQuery;
          if (assignment?.paymentStatus && assignment.paymentStatus !== "pending") {
            throw new Error("OFFER_ALREADY_PAID");
          }
          const restored = await restoreAssignmentFromOffer({ offer, session: activeSession });
          if (!restored) {
            const latestQuery = AssignmentModel.findById(offer.assignment).select("paymentStatus");
            const latest = activeSession ? await latestQuery.session(activeSession) : await latestQuery;
            if (latest?.paymentStatus && latest.paymentStatus !== "pending") {
              throw new Error("OFFER_ALREADY_PAID");
            }
          } else {
            // The checkout started for this offer is closed; a payment that
            // still arrives for it no longer matches and is flagged for refund.
            await AssignmentModel.updateOne(
              { _id: offer.assignment, paymentStatus: "pending", "paymentGateway.status": "pending" },
              {
                $set: {
                  "paymentGateway.status": "cancelled",
                  "paymentGateway.metadata.cancelSource": "offer_declined",
                },
                $unset: { "paymentGateway.metadata.cancelToken": "" },
              },
              activeSession ? { session: activeSession } : undefined
            );
            await TransactionModel.updateMany(
              {
                type: "escrow_hold",
                "relatedTo.model": "Assignment",
                "relatedTo.id": offer.assignment,
                status: "pending",
              },
              {
                $set: {
                  status: "cancelled",
                  "metadata.cancelledAt": new Date().toISOString(),
                  "metadata.cancellationSource": "offer_declined",
                },
              },
              activeSession ? { session: activeSession } : undefined
            );
          }
        }

        await MessageModel.updateMany(
          { chat: offer.conversation, type: "offer", "meta.offerId": offer._id },
          { $set: { "meta.status": "declined" } },
          activeSession ? { session: activeSession } : undefined
        );

        const decline = await MessageModel.create(
          [
            {
              chat: offer.conversation,
              sender: userId,
              content: "Custom offer declined.",
              type: "text",
            },
          ],
          activeSession ? { session: activeSession } : undefined
        );

        await ChatModel.updateOne(
          { _id: offer.conversation },
          { $set: { lastMessage: decline[0]._id, lastActivity: new Date() }, $unset: { hiddenFor: "" } },
          activeSession ? { session: activeSession } : undefined
        );

        if (activeSession) {
          await CustomOfferModel.deleteOne({ _id: offer._id }).session(activeSession);
        } else {
          await CustomOfferModel.deleteOne({ _id: offer._id });
        }

        declineMessage = decline[0];
        declinedOffer = offer;
        conversationId = offer.conversation?.toString();
      };

      try {
        await session.withTransaction(async () => {
          await processDecline(session);
        });
      } catch (error) {
        if (shouldFallbackToNoTransaction(error)) {
          await processDecline(null);
        } else {
          throw error;
        }
      }

      if (declineMessage && conversationId) {
        await broadcastOfferMessages(req, declinedOffer);
        const socketManager = req.app.get("socketManager");
        if (socketManager) {
          const populated = await MessageModel.findById(declineMessage._id).populate(
            "sender",
            "name email avatar"
          );
          socketManager.sendToChat(conversationId, "new_message", {
            message: populated || declineMessage,
            chatId: conversationId,
          });
        }
      }

      return res.status(200).json({
        status: "success",
        message: "Custom offer declined",
      });
    } catch (error) {
      if (error.message === "OFFER_ALREADY_PAID") {
        return res.status(409).json({
          status: "failed",
          message: "This offer is already paid, so it can no longer be declined",
        });
      }
      const message =
        error.message === "Offer not found"
          ? "Offer not found"
          : error.message || "Unable to decline offer";
      const statusCode =
        message === "Offer not found" ? 404 : message.includes("Not authorized") ? 403 : 500;
      return res.status(statusCode).json({
        status: "failed",
        message,
      });
    } finally {
      session.endSession();
    }
  };
}

export default CustomOfferController;
