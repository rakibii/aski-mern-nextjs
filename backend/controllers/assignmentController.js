import AssignmentModel from '../models/Assignment.js';
import SubmissionModel from '../models/Submission.js';
import UserModel from '../models/User.js';
import ProposalModel from '../models/Proposal.js';
import NotificationModel from '../models/Notification.js';
import TransactionModel from "../models/Transaction.js";
import PlatformSettingsModel from "../models/PlatformSettings.js";
import PaymentInvoiceModel from "../models/PaymentInvoice.js";
import { safeSearchRegex } from "../utils/escapeRegex.js";
import {
  OPEN_STATUSES,
  PAYABLE_STATUSES,
  PAYMENT_START_STATUSES,
  amountsMatch,
  computeGracePeriodEnd,
  getAgreedPrice,
  isBeforePayment,
} from "../utils/assignmentRules.js";
import { isApprovedTutor } from "../utils/authRole.js";
import { createCancelToken, cancelTokenMatches } from "../utils/paymentCancelToken.js";
import mongoose from 'mongoose';
import { recalculateTutorDeliveryRate } from '../utils/overdueCron.js';
import {
  createUddoktaCheckout,
  extractInvoiceIdFromValue,
  isSuccessfulCheckoutResponse,
  isUddoktaConfigured,
  isValidUddoktaWebhookRequest,
  normalizePaymentStatus,
  verifyUddoktaPayment,
} from "../utils/uddoktaPay.js";
import { effectiveRoles } from '../utils/authSide.js';
import { openChatAfterPayment, postAssignmentChatNotice } from '../utils/assignmentChat.js';
import {
  EXTENDABLE_STATUSES,
  EXTENSION_MAX_HOURS,
  EXTENSION_MIN_HOURS,
  EXTENSION_NOTICE_KINDS,
  applyExtension,
  buildExtensionNotice,
  extendedDeadline,
  moreTimeLabel,
  parseExtensionHours,
} from '../utils/deadlineExtension.js';
import { completeOfferAfterPayment } from '../utils/customOfferPayment.js';

const parseNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const parseBoolean = (value, fallback = false) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
    if (['false', '0', 'no', 'off'].includes(normalized)) return false;
  }
  if (typeof value === 'number') return value === 1;
  return fallback;
};

const sanitizeText = (value) => (typeof value === "string" ? value.trim() : "");

const isUddoktaMockModeEnabled = () => {
  const raw = sanitizeText(process.env.UDDOKTAPAY_MOCK_MODE || "").toLowerCase();
  return ["1", "true", "yes", "on"].includes(raw);
};

const normalizeMockPaymentMethod = (value) => {
  const normalized = sanitizeText(value).toLowerCase();
  if (["bkash", "nagad", "rocket", "card", "bank"].includes(normalized)) {
    return normalized;
  }
  return "bkash";
};

const createMockInvoiceId = () =>
  `MOCK-${Date.now()}-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;

const buildMockGatewayUrl = ({ backendBaseUrl, assignmentId, invoiceId, method }) => {
  const url = new URL(`${backendBaseUrl}/api/assignments/payment/mock`);
  url.searchParams.set("assignment_id", assignmentId);
  url.searchParams.set("invoice_id", invoiceId);
  url.searchParams.set("method", normalizeMockPaymentMethod(method));
  return url.toString();
};

const getMockVerificationResponse = ({
  invoiceId,
  assignmentId,
  amount,
  method,
  status,
}) => {
  const normalizedStatus = sanitizeText(status || "COMPLETED").toUpperCase();
  const roundedAmount = Number(parseNumber(amount, 0).toFixed(2));
  return {
    full_name: "Mock Customer",
    email: "mock@example.com",
    amount: roundedAmount,
    currency: "BDT",
    fee: 0,
    charged_amount: roundedAmount,
    invoice_id: invoiceId,
    metadata: { assignmentId },
    payment_method: normalizeMockPaymentMethod(method),
    sender_number: "01700000000",
    transaction_id: `MOCK-TXN-${invoiceId}`,
    date: new Date().toISOString(),
    status: normalizedStatus,
  };
};

const isLocalHostValue = (value = "") =>
  /(^https?:\/\/)?(localhost|127\.0\.0\.1)(:\d+)?/i.test(sanitizeText(value));

const getConfiguredPaymentCurrency = (preferredCurrency) => {
  const envCurrency = sanitizeText(
    process.env.UDDOKTAPAY_CURRENCY || process.env.PAYMENT_CURRENCY
  );
  const requested = sanitizeText(preferredCurrency);
  const candidate = (envCurrency || requested || "BDT").toUpperCase();
  return /^[A-Z]{3}$/.test(candidate) ? candidate : "BDT";
};

const getDefaultPlatformFeeRate = () => {
  const parsed = parseNumber(process.env.PLATFORM_FEE_RATE, NaN);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1 ? parsed : 0;
};

const getDefaultMinTransactionFee = () => {
  const parsed = parseNumber(process.env.MIN_TRANSACTION_FEE, NaN);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
};

const isValidUrl = (value) => {
  if (!value) return false;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol);
  } catch {
    return false;
  }
};

const normalizeSubmissionLinks = (raw) => {
  if (!raw) return [];
  const rawLinks = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw.split(",")
      : [];

  return rawLinks
    .map((entry) => {
      if (typeof entry === "string") {
        const trimmed = entry.trim();
        return { url: trimmed, label: "" };
      }
      if (entry && typeof entry === "object") {
        return {
          url: sanitizeText(entry.url),
          label: sanitizeText(entry.label),
        };
      }
      return null;
    })
    .filter((entry) => entry && isValidUrl(entry.url))
    .map((entry) => ({
      url: entry.url,
      label: entry.label || "",
      addedAt: new Date(),
    }));
};

const getFrontendBaseUrl = () => {
  const value = sanitizeText(process.env.FRONTEND_HOST || "");
  if (!value) return "http://localhost:3000";
  return value.replace(/\/+$/, "");
};

const getBackendBaseUrl = (req) => {
  const configured = sanitizeText(process.env.BACKEND_PUBLIC_URL || process.env.BACKEND_HOST || "");
  if (process.env.NODE_ENV === "production" && (!configured || isLocalHostValue(configured))) {
    throw new Error("BACKEND_PUBLIC_URL must be set to a public URL in production");
  }
  const forwardedProto = sanitizeText(req.headers["x-forwarded-proto"]);
  const protocol = forwardedProto || req.protocol || "http";
  const host = sanitizeText(req.get("host"));
  const inferred = host ? `${protocol}://${host}` : "";

  // If env is left at localhost but request comes from a public host, use request host.
  if (configured) {
    if (isLocalHostValue(configured) && inferred && !isLocalHostValue(inferred)) {
      return inferred.replace(/\/+$/, "");
    }
    return configured.replace(/\/+$/, "");
  }

  return inferred ? inferred.replace(/\/+$/, "") : "http://localhost:8000";
};

const buildAssignmentRedirectUrl = ({ assignmentId, paymentState, invoiceId }) => {
  const frontendBaseUrl = getFrontendBaseUrl();
  const path = assignmentId
    ? `/user/assignments/view-details/${assignmentId}`
    : "/user/assignments";
  const url = new URL(`${frontendBaseUrl}${path}`);
  if (paymentState) {
    url.searchParams.set("payment", paymentState);
  }
  if (invoiceId) {
    url.searchParams.set("invoice_id", invoiceId);
  }
  return url.toString();
};

const buildMockStatusActionUrl = ({
  backendBaseUrl,
  assignmentId,
  invoiceId,
  method,
  status,
}) => {
  const actionUrl = new URL(`${backendBaseUrl}/api/assignments/payment/mock-complete`);
  actionUrl.searchParams.set("assignment_id", assignmentId);
  actionUrl.searchParams.set("invoice_id", invoiceId);
  actionUrl.searchParams.set("method", normalizeMockPaymentMethod(method));
  actionUrl.searchParams.set("status", status);
  return actionUrl.toString();
};

const sanitizePaymentSnapshot = (verifyData = {}) => ({
  status: sanitizeText(verifyData.status),
  amount: parseNumber(verifyData.amount, 0),
  fee: parseNumber(verifyData.fee, 0),
  chargedAmount: parseNumber(verifyData.charged_amount, 0),
  transactionId: sanitizeText(verifyData.transaction_id),
  paymentMethod: sanitizeText(verifyData.payment_method),
  senderNumber: sanitizeText(verifyData.sender_number),
  date: sanitizeText(verifyData.date),
});

const findAssignmentIdByInvoiceId = async (invoiceId) => {
  if (!invoiceId) return "";

  const assignmentByGateway = await AssignmentModel.findOne(
    { "paymentGateway.invoiceId": invoiceId },
    { _id: 1 }
  ).lean();

  if (assignmentByGateway?._id) {
    return String(assignmentByGateway._id);
  }

  const paymentTransaction = await TransactionModel.findOne({
    type: "escrow_hold",
    $or: [{ gatewayId: invoiceId }, { "metadata.invoiceId": invoiceId }],
  })
    .sort({ createdAt: -1 })
    .lean();

  if (
    paymentTransaction?.relatedTo?.model === "Assignment" &&
    paymentTransaction?.relatedTo?.id
  ) {
    return String(paymentTransaction.relatedTo.id);
  }

  return "";
};

const emitPaymentNotification = async ({ assignment, app }) => {
  if (!assignment?.assignedTutor) return;

  const student = await UserModel.findById(assignment.student).select("name").lean();
  const actorName = student?.name || "A student";

  const notification = await NotificationModel.create({
    user: assignment.assignedTutor,
    side: "tutor",
    type: "payment_received",
    title: "Payment confirmed",
    message: `${actorName} completed payment for "${assignment.title}".`,
    link: `/user/assignments/view-details/${assignment._id}`,
    data: {
      assignmentId: assignment._id,
    },
  });

  const socketManager = app?.get?.("socketManager");
  if (socketManager) {
    socketManager.emitToUser(String(assignment.assignedTutor), "notification", {
      notification,
    });
  }
};

// A payment the gateway completed but the assignment could not take (wrong
// amount, already paid, or no longer payable). The ledger row is flagged
// refundRequired for the admins; the student is told it will be refunded.
const notifyUnappliedPayment = async ({ assignment, reason, app }) => {
  if (!assignment?.student) return;
  const reasonText =
    reason === "amount_mismatch"
      ? "the amount paid did not match the agreed price"
      : reason === "already_paid"
      ? "this assignment was already paid"
      : "this assignment can no longer be paid";

  const notification = await NotificationModel.create({
    user: assignment.student,
    side: "student",
    type: "payment_not_applied",
    title: "Payment could not be applied",
    message: `Your payment for "${assignment.title}" was received, but ${reasonText}. Our team will refund it.`,
    link: `/user/assignments/view-details/${assignment._id}`,
    data: { assignmentId: assignment._id },
  });

  const socketManager = app?.get?.("socketManager");
  if (socketManager) {
    socketManager.emitToUser(String(assignment.student), "notification", { notification });
  }
};

const verifyAndApplyAssignmentPayment = async ({
  invoiceId,
  source,
  app,
  deps = {},
}) => {
  const cleanInvoiceId = sanitizeText(invoiceId);
  if (!cleanInvoiceId) {
    throw new Error("Invoice ID is required");
  }

  const verifyPaymentFn = deps.verifyPaymentFn || verifyUddoktaPayment;
  const AssignmentRepo = deps.AssignmentModel || AssignmentModel;
  const UserRepo = deps.UserModel || UserModel;
  const TransactionRepo = deps.TransactionModel || TransactionModel;
  const InvoiceRepo = deps.PaymentInvoiceModel || PaymentInvoiceModel;
  const mongooseRepo = deps.mongoose || mongoose;
  const findAssignmentIdByInvoiceIdFn =
    deps.findAssignmentIdByInvoiceIdFn || findAssignmentIdByInvoiceId;
  const emitPaymentNotificationFn =
    deps.emitPaymentNotificationFn || emitPaymentNotification;

  const verifyData = await verifyPaymentFn(cleanInvoiceId);
  const paymentState = normalizePaymentStatus(verifyData?.status);
  const metadata =
    verifyData?.metadata && typeof verifyData.metadata === "object"
      ? verifyData.metadata
      : {};

  let assignmentId = sanitizeText(metadata.assignmentId || metadata.assignment_id);
  if (!assignmentId || !mongoose.Types.ObjectId.isValid(assignmentId)) {
    assignmentId = await findAssignmentIdByInvoiceIdFn(cleanInvoiceId);
  }

  if (!assignmentId || !mongoose.Types.ObjectId.isValid(assignmentId)) {
    throw new Error("Unable to map invoice to assignment");
  }

  const session = await mongooseRepo.startSession();
  let result = null;

  try {
    await session.withTransaction(async () => {
      const currentAssignment = await AssignmentRepo.findById(assignmentId).session(session);
      if (!currentAssignment) {
        throw new Error("Assignment not found");
      }

      const verifySnapshot = sanitizePaymentSnapshot(verifyData);
      const paidAmount = parseNumber(verifySnapshot.amount, 0);
      // The amount to charge comes from the server (the accepted proposal or
      // offer), never from the gateway response or the browser.
      const expectedAmount = getAgreedPrice(currentAssignment);
      const isCompleted = paymentState === "completed";
      const amountMatches = expectedAmount > 0 && amountsMatch(paidAmount, expectedAmount);

      // Each gateway invoice can credit escrow once. A used invoice (for
      // example one whose payment was later refunded) changes nothing.
      const usedInvoice = await InvoiceRepo.findOne({ invoiceId: cleanInvoiceId })
        .session(session)
        .lean();

      if (usedInvoice) {
        result = {
          assignmentId: String(currentAssignment._id),
          paymentState,
          isCompleted,
          didTransitionToPaid: false,
          invoiceAlreadyUsed: true,
          wasAlreadyPaid: currentAssignment.paymentStatus === "paid",
          assignment: currentAssignment.toObject(),
        };
        return;
      }

      const existingGateway = currentAssignment.paymentGateway?.toObject
        ? currentAssignment.paymentGateway.toObject()
        : currentAssignment.paymentGateway || {};
      const gatewayStatus = isCompleted && !amountMatches ? "amount_mismatch" : paymentState;
      const gatewayUpdate = {
        ...existingGateway,
        provider: "uddoktapay",
        invoiceId: cleanInvoiceId,
        transactionId: verifySnapshot.transactionId || existingGateway.transactionId,
        paymentMethod: verifySnapshot.paymentMethod || existingGateway.paymentMethod,
        status: gatewayStatus,
        initiatedAt: existingGateway.initiatedAt || new Date(),
        verifiedAt: new Date(),
        metadata: {
          ...(existingGateway.metadata || {}),
          source,
          latest: verifySnapshot,
          ...(isCompleted && !amountMatches
            ? { amountMismatch: { paid: paidAmount, expected: expectedAmount } }
            : {}),
        },
      };

      let assignmentAfterUpdate = currentAssignment;
      let didTransitionToPaid = false;
      // A completed payment that this assignment cannot take (wrong amount,
      // already paid with another invoice, or cancelled meanwhile) is kept on
      // record and flagged for a manual refund.
      let unappliedReason = "";

      if (isCompleted && amountMatches) {
        const shouldMoveToInProgress =
          currentAssignment.isActive !== false &&
          PAYMENT_START_STATUSES.includes(currentAssignment.status);
        const transitionUpdate = {
          paymentAmount: expectedAmount,
          paymentStatus: "paid",
          paymentGateway: gatewayUpdate,
          ...(currentAssignment.agreedPrice ? {} : { agreedPrice: expectedAmount }),
          ...(shouldMoveToInProgress ? { status: "in_progress" } : {}),
        };

        // Atomic guard: only a payment that is still pending, on work that is
        // still open for payment, can become paid. A refunded or disputed
        // payment is never paid again, and a payment that arrives after the
        // job was cancelled is flagged for a refund instead.
        const transitionedAssignment = await AssignmentRepo.findOneAndUpdate(
          {
            _id: currentAssignment._id,
            paymentStatus: "pending",
            isActive: { $ne: false },
            status: { $in: [...PAYMENT_START_STATUSES, "overdue"] },
          },
          { $set: transitionUpdate },
          { new: true, session }
        );

        if (transitionedAssignment) {
          assignmentAfterUpdate = transitionedAssignment;
          didTransitionToPaid = true;
        } else {
          unappliedReason =
            currentAssignment.paymentStatus === "paid" ? "already_paid" : "not_payable";
        }
      } else if (isCompleted) {
        unappliedReason = "amount_mismatch";
        await AssignmentRepo.updateOne(
          { _id: currentAssignment._id, paymentStatus: "pending" },
          { $set: { paymentGateway: gatewayUpdate } },
          { session }
        );
      } else {
        // Pending, failed or cancelled at the gateway: record it while the
        // assignment is still waiting for payment, without touching a paid or
        // refunded assignment's payment record.
        await AssignmentRepo.updateOne(
          { _id: currentAssignment._id, paymentStatus: "pending" },
          { $set: { paymentGateway: gatewayUpdate } },
          { session }
        );
      }

      if (didTransitionToPaid) {
        const walletUpdate = await UserRepo.updateOne(
          { _id: assignmentAfterUpdate.student },
          { $inc: { "wallet.escrowBalance": expectedAmount } },
          { session }
        );
        if (!walletUpdate?.matchedCount) {
          throw new Error("Student wallet update failed");
        }
      }

      if (didTransitionToPaid || unappliedReason) {
        // Completed invoices are stored once, whether or not they were applied,
        // so they are never processed again.
        await InvoiceRepo.create(
          [
            {
              invoiceId: cleanInvoiceId,
              provider: "uddoktapay",
              relatedTo: { model: "Assignment", id: currentAssignment._id },
              userId: currentAssignment.student,
              amount: paidAmount,
              source: unappliedReason ? `${source}:${unappliedReason}` : source,
            },
          ],
          { session }
        );
      }

      const transactionFilter = {
        type: "escrow_hold",
        "relatedTo.model": "Assignment",
        "relatedTo.id": currentAssignment._id,
      };

      // Only the ledger row of this invoice is updated. A row created before
      // its invoice ID was known may be used, but never another invoice's row.
      let escrowTransaction = await TransactionRepo.findOne({
        ...transactionFilter,
        $or: [{ gatewayId: cleanInvoiceId }, { "metadata.invoiceId": cleanInvoiceId }],
      }).session(session);

      if (!escrowTransaction) {
        escrowTransaction = await TransactionRepo.findOne({
          ...transactionFilter,
          status: "pending",
          $and: [
            { $or: [{ gatewayId: null }, { gatewayId: "" }] },
            { $or: [{ "metadata.invoiceId": null }, { "metadata.invoiceId": "" }] },
          ],
        })
          .sort({ createdAt: -1 })
          .session(session);
      }

      const transactionStatus = didTransitionToPaid
        ? "completed"
        : unappliedReason
        ? "failed"
        : paymentState === "failed"
        ? "failed"
        : paymentState === "cancelled"
        ? "cancelled"
        : "pending";

      const ledgerMetadata = {
        provider: "uddoktapay",
        invoiceId: cleanInvoiceId,
        paymentMethod: verifySnapshot.paymentMethod,
        providerTransactionId: verifySnapshot.transactionId,
        verificationStatus: sanitizeText(verifyData?.status),
        verificationSource: source,
        ...(unappliedReason
          ? {
              refundRequired: true,
              unappliedReason,
              paidAmount,
              expectedAmount,
            }
          : {}),
      };

      if (escrowTransaction) {
        escrowTransaction.gatewayId = cleanInvoiceId;
        escrowTransaction.status = transactionStatus;
        if (didTransitionToPaid) {
          escrowTransaction.amount = expectedAmount;
        } else if (unappliedReason && paidAmount > 0) {
          escrowTransaction.amount = paidAmount;
        }
        escrowTransaction.metadata = {
          ...(escrowTransaction.metadata || {}),
          ...ledgerMetadata,
          paymentMethod:
            verifySnapshot.paymentMethod || escrowTransaction.metadata?.paymentMethod,
          providerTransactionId:
            verifySnapshot.transactionId || escrowTransaction.metadata?.providerTransactionId,
        };
        await escrowTransaction.save({ session });
      } else if (didTransitionToPaid || (unappliedReason && paidAmount > 0)) {
        await TransactionRepo.create(
          [
            {
              userId: currentAssignment.student,
              type: "escrow_hold",
              amount: didTransitionToPaid ? expectedAmount : paidAmount,
              status: transactionStatus,
              gatewayId: cleanInvoiceId,
              relatedTo: { model: "Assignment", id: currentAssignment._id },
              metadata: ledgerMetadata,
            },
          ],
          { session }
        );
      }

      if (!didTransitionToPaid) {
        assignmentAfterUpdate = await AssignmentRepo.findById(currentAssignment._id).session(
          session
        );
      }

      if (!assignmentAfterUpdate) {
        throw new Error("Assignment state update failed");
      }

      result = {
        assignmentId: String(assignmentAfterUpdate._id),
        paymentState: unappliedReason === "amount_mismatch" ? "amount_mismatch" : paymentState,
        isCompleted,
        didTransitionToPaid,
        unappliedReason: unappliedReason || undefined,
        wasAlreadyPaid:
          !didTransitionToPaid && assignmentAfterUpdate.paymentStatus === "paid",
        assignment: assignmentAfterUpdate.toObject(),
      };
    });
  } catch (error) {
    // Two requests verifying the same invoice at once: the other one stored
    // it first, so this one has nothing left to do.
    if (error?.code === 11000 && /invoiceId/.test(String(error?.message || ""))) {
      return {
        assignmentId: String(assignmentId),
        paymentState,
        isCompleted: paymentState === "completed",
        didTransitionToPaid: false,
        invoiceAlreadyUsed: true,
        wasAlreadyPaid: false,
        assignment: null,
      };
    }
    throw error;
  } finally {
    session.endSession();
  }

  if (result?.didTransitionToPaid) {
    // A custom offer the student accepted counts as accepted only now that it
    // is paid: its card in the chat turns to Accepted. Runs before the chat
    // message, so the chat reads "accepted and paid", then Aski's note that work has started.
    const completeOfferFn = deps.completeOfferAfterPaymentFn || completeOfferAfterPayment;
    try {
      await completeOfferFn({ assignment: result.assignment, app });
    } catch (error) {
      console.error("Complete custom offer after payment error:", error?.message || error);
    }

    // The student and tutor can talk once the payment has cleared: open their
    // chat with an automatic message from Aski. The payment is already saved, so a
    // problem here is logged and never fails the payment.
    const openChatFn = deps.openChatAfterPaymentFn || openChatAfterPayment;
    try {
      const chatId = await openChatFn({ assignment: result.assignment, app });
      if (chatId && result.assignment) result.assignment.chatId = chatId;
    } catch (error) {
      console.error("Open chat after payment error:", error?.message || error);
    }

    await emitPaymentNotificationFn({ assignment: result.assignment, app });
  }

  if (result?.unappliedReason && result?.assignment) {
    const notifyFn = deps.notifyUnappliedPaymentFn || notifyUnappliedPayment;
    await notifyFn({ assignment: result.assignment, reason: result.unappliedReason, app }).catch(
      (error) => console.error("Unapplied payment notification error:", error?.message || error)
    );
  }

  return result;
};

const releaseEscrowForCompletion = async ({
  assignmentId,
  ratingValue,
  feedbackComments,
  deps = {},
}) => {
  const AssignmentRepo = deps.AssignmentModel || AssignmentModel;
  const UserRepo = deps.UserModel || UserModel;
  const TransactionRepo = deps.TransactionModel || TransactionModel;
  const SubmissionRepo = deps.SubmissionModel || SubmissionModel;
  const PlatformSettingsRepo = deps.PlatformSettingsModel || PlatformSettingsModel;
  const mongooseRepo = deps.mongoose || mongoose;

  const session = await mongooseRepo.startSession();
  let outcome = { didComplete: false, assignment: null, paymentSummary: null };

  try {
    await session.withTransaction(async () => {
      const transitioned = await AssignmentRepo.findOneAndUpdate(
        { _id: assignmentId, status: { $in: ["submitted", "revision_requested"] } },
        {
          $set: {
            status: "completed",
            feedback: {
              rating: ratingValue,
              comments: feedbackComments || undefined,
              feedbackDate: new Date(),
            },
          },
        },
        { new: true, session }
      );

      if (!transitioned) {
        outcome = { didComplete: false, assignment: null, paymentSummary: null };
        return;
      }

      let paymentSummary = null;
      const amount = parseNumber(
        transitioned.paymentAmount ?? transitioned.estimatedCost ?? transitioned.budget ?? 0,
        0
      );

      if (amount > 0 && transitioned.assignedTutor) {
        const settings = await PlatformSettingsRepo.findOne().session(session).lean();
        const platformFeeRate = parseNumber(
          settings?.platformFeeRate,
          getDefaultPlatformFeeRate()
        );
        const minTransactionFee = parseNumber(
          settings?.minTransactionFee,
          getDefaultMinTransactionFee()
        );
        let platformFee = Math.max(0, amount * platformFeeRate);
        if (platformFee > 0 && minTransactionFee > 0) {
          platformFee = Math.max(platformFee, minTransactionFee);
        }
        const tutorNet = Math.max(0, amount - platformFee);

        const debit = await UserRepo.updateOne(
          { _id: transitioned.student, "wallet.escrowBalance": { $gte: amount } },
          { $inc: { "wallet.escrowBalance": -amount } },
          { session }
        );
        if (debit.modifiedCount !== 1) {
          throw new Error("ESCROW_RELEASE_INSUFFICIENT_FUNDS");
        }

        if (tutorNet > 0) {
          await UserRepo.updateOne(
            { _id: transitioned.assignedTutor },
            { $inc: { "wallet.availableBalance": tutorNet, "wallet.totalEarnings": tutorNet } },
            { session }
          );
        }

        const ledger = [];
        if (tutorNet > 0) {
          ledger.push({
            userId: transitioned.assignedTutor,
            type: "escrow_release",
            amount: tutorNet,
            status: "completed",
            relatedTo: { model: "Assignment", id: transitioned._id },
            metadata: { resolution: "completion" },
          });
        }
        if (platformFee > 0) {
          ledger.push({
            userId: transitioned.assignedTutor,
            type: "platform_fee",
            amount: platformFee,
            status: "completed",
            relatedTo: { model: "Assignment", id: transitioned._id },
            metadata: { resolution: "completion" },
          });
        }
        if (ledger.length) {
          // ordered: true is required to create several documents in a transaction.
          await TransactionRepo.create(ledger, { session, ordered: true });
        }

        paymentSummary = { amount, platformFee, tutorNet };
      }

      const latestSubmission = await SubmissionRepo.findOne({ assignment: transitioned._id })
        .sort({ createdAt: -1, submittedAt: -1 })
        .session(session);
      if (latestSubmission) {
        latestSubmission.status = "completed";
        latestSubmission.review = {
          stars: ratingValue,
          feedback: feedbackComments || undefined,
          reviewedAt: new Date(),
        };
        await latestSubmission.save({ session });
      }

      outcome = {
        didComplete: true,
        assignment: transitioned.toObject(),
        paymentSummary,
      };
    });
  } finally {
    session.endSession();
  }

  return outcome;
};

class AssignmentController {
  // Create a new assignment
  static createAssignment = async (req, res) => {
    try {
      const {
        title,
        description,
        subject,
        topics,
        deadline,
        estimatedCost,
        priority,
        tags,
        requestedTutor,
        requestOneToOneSession,
        videoExplanation,
      } = req.body;
      const studentId = req.user._id;

      // Validate required fields
      if (!title || !description || !subject || !deadline) {
        return res.status(400).json({
          status: 'failed',
          message: 'Title, description, subject, and deadline are required'
        });
      }

      // Process attachments if they exist
      let attachments = [];
      if (req.files && req.files.length > 0) {
        attachments = req.files.map(file => ({
          filename: file.key,
          originalName: file.originalname,
          mimetype: file.mimetype,
          size: file.size,
          url: file.location
        }));
      }

      let requestedTutorId = null;
      if (requestedTutor) {
        if (!mongoose.Types.ObjectId.isValid(requestedTutor)) {
          return res.status(400).json({
            status: 'failed',
            message: 'Invalid tutor ID'
          });
        }

        const tutor = await UserModel.findById(requestedTutor);
        if (!tutor || !tutor.roles.includes('tutor')) {
          return res.status(400).json({
            status: 'failed',
            message: 'Requested tutor is not valid'
          });
        }
        requestedTutorId = tutor._id;
      }

      // Create new assignment
      const parsedEstimatedCost = estimatedCost || 0;
      const assignment = new AssignmentModel({
        title: title.trim(),
        description: description.trim(),
        subject: subject.trim(),
        topics: Array.isArray(topics) ? topics : (topics ? [topics] : []),
        deadline: new Date(deadline),
        estimatedCost: parsedEstimatedCost,
        budget: parsedEstimatedCost,
        requestOneToOneSession: parseBoolean(requestOneToOneSession, false),
        videoExplanation: parseBoolean(videoExplanation, false),
        priority: priority || 'medium',
        tags: Array.isArray(tags) ? tags : (tags ? [tags] : []),
        attachments,
        student: studentId,
        requestedTutor: requestedTutorId,
        status: 'created',
        paymentStatus: 'pending',
        paymentAmount: parsedEstimatedCost
      });

      await assignment.save();

      // Populate student info for response
      await assignment.populate('student', 'name email profileImage');
      await assignment.populate('requestedTutor', 'name email profileImage');

      if (requestedTutorId) {
        const notification = await NotificationModel.create({
          user: requestedTutorId,
          side: "tutor",
          type: "assignment_request",
          title: "New assignment request",
          message: `${assignment.student?.name || "A student"} requested you for "${assignment.title}".`,
          link: `/user/assignments/view-details/${assignment._id}`,
          data: {
            assignmentId: assignment._id,
            studentId: assignment.student?._id,
          },
        });

        const socketManager = req.app.get("socketManager");
        if (socketManager) {
          socketManager.emitToUser(requestedTutorId.toString(), "notification", {
            notification,
          });
        }
      }

      res.status(201).json({
        status: 'success',
        message: 'Assignment created successfully',
        data: assignment
      });

    } catch (error) {
      console.error('Create assignment error:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to create assignment',
        error: error.message
      });
    }
  };

  // Get assignment by ID
  static getAssignment = async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.user._id;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          status: 'failed',
          message: 'Invalid assignment ID'
        });
      }

      const assignment = await AssignmentModel.findById(id)
        .populate('student', 'name email profileImage phone')
        .populate('assignedTutor', 'name email profileImage phone tutorProfile')
        .populate('requestedTutor', 'name email profileImage phone tutorProfile');

      if (!assignment) {
        return res.status(404).json({
          status: 'failed',
          message: 'Assignment not found'
        });
      }

      // Check if user has permission to view this assignment
      const isStudent = assignment.student._id.toString() === userId.toString();
      const isTutor =
        assignment.assignedTutor &&
        assignment.assignedTutor._id.toString() === userId.toString();
      const isAdmin = req.user.roles.includes('admin');
      const openStatuses = ['pending', 'created', 'proposal_received'];
      const canViewOpenAssignment =
        effectiveRoles(req).includes('tutor') &&
        assignment.isActive &&
        openStatuses.includes(assignment.status) &&
        !assignment.assignedTutor &&
        (!assignment.requestedTutor || assignment.requestedTutor._id.toString() === userId.toString());

      if (!isStudent && !isTutor && !isAdmin && !canViewOpenAssignment) {
        return res.status(403).json({
          status: 'failed',
          message: 'Access denied'
        });
      }

      // Update view count and last viewed
      assignment.viewCount += 1;
      assignment.lastViewedAt = new Date();
      await assignment.save();

      // Get additional stats
      const proposalCount = await ProposalModel.countDocuments({ assignment: id });
      const discussionCount = await ProposalModel.countDocuments({ assignment: id, status: 'pending' });

      res.status(200).json({
        status: 'success',
        data: {
          ...assignment.toObject(),
          proposalCount,
          discussionCount
        }
      });

    } catch (error) {
      console.error('Get assignment error:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to fetch assignment',
        error: error.message
      });
    }
  };

  // Get all assignments (with filters)
  static getAllAssignments = async (req, res) => {
    try {
      const {
        page = 1,
        limit = 10,
        status,
        subject,
        priority,
        sortBy = 'createdAt',
        sortOrder = 'desc',
        search
      } = req.query;

      const userId = req.user._id;
      const userRoles = effectiveRoles(req);

      // Build filter query
      let filter = { isActive: true };

      // Role-based filtering
      if (userRoles.includes('admin')) {
        // Admin can see all assignments
      } else if (userRoles.includes('tutor')) {
        filter.$or = [
          status
            ? { assignedTutor: userId }
            : { assignedTutor: userId, status: { $ne: 'overdue' } },
          {
            assignedTutor: null,
            status: { $in: ['pending', 'created', 'proposal_received'] },
            $or: [{ requestedTutor: null }, { requestedTutor: userId }]
          }
        ];
      } else {
        // Students can only see their own assignments
        filter.student = userId;
      }

      // Apply additional filters
      if (status) {
        const statusList = Array.isArray(status)
          ? status.filter(Boolean)
          : typeof status === 'string'
            ? status.split(',').map((value) => value.trim()).filter(Boolean)
            : [];
        if (statusList.length === 1) {
          filter.status = statusList[0];
        } else if (statusList.length > 1) {
          filter.status = { $in: statusList };
        }
      }
      if (req.query.paymentStatus) {
        filter.paymentStatus = req.query.paymentStatus;
      }
      if (subject) filter.subject = safeSearchRegex(subject);
      if (priority) filter.priority = priority;

      // Search functionality
      if (search) {
        const searchFilter = [
          { title: safeSearchRegex(search) },
          { description: safeSearchRegex(search) },
          { subject: safeSearchRegex(search) }
        ];

        if (filter.$or) {
          filter.$and = [{ $or: filter.$or }, { $or: searchFilter }];
          delete filter.$or;
        } else {
          filter.$or = searchFilter;
        }
      }

      // Pagination
      const skip = (parseInt(page) - 1) * parseInt(limit);
      const sortOptions = {};
      sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

      const assignments = await AssignmentModel.find(filter)
        .populate('student', 'name email profileImage')
        .populate('assignedTutor', 'name email profileImage tutorProfile.professionalTitle')
        .populate('requestedTutor', 'name email profileImage tutorProfile.professionalTitle')
        .sort(sortOptions)
        .skip(skip)
        .limit(parseInt(limit));

      const total = await AssignmentModel.countDocuments(filter);

      res.status(200).json({
        status: 'success',
        data: assignments,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(total / parseInt(limit)),
          totalItems: total,
          itemsPerPage: parseInt(limit)
        }
      });

    } catch (error) {
      console.error('Get all assignments error:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to fetch assignments',
        error: error.message
      });
    }
  };

  // Get calendar assignments for current user
  static getMyAssignmentsCalendar = async (req, res) => {
    try {
      const userId = req.user._id;
      const { status } = req.query;

      const filter = {
        isActive: true,
        $or: [{ student: userId }, { assignedTutor: userId }],
      };

      if (status === "IN_PROGRESS") {
        filter.status = { $in: ["created", "proposal_received", "proposal_accepted", "in_progress", "submission_pending", "revision_requested", "assigned", "submitted", "completed", "overdue", "disputed", "resolved"] };
      } else if (status) {
        filter.status = status;
      }

      const assignments = await AssignmentModel.find(filter)
        .select("title deadline status student assignedTutor createdAt")
        .populate("student", "name")
        .populate("assignedTutor", "name")
        .sort({ deadline: 1 })
        .lean();

      const data = assignments.map((assignment) => ({
        id: assignment._id,
        title: assignment.title,
        deadline: assignment.deadline,
        createdAt: assignment.createdAt,
        status: assignment.status,
        assignedTutorName: assignment.assignedTutor?.name || "",
        studentName: assignment.student?.name || "",
      }));

      res.status(200).json({
        success: true,
        data,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: "Unable to fetch assignments",
        code: "SERVER_ERROR",
      });
    }
  };

  // Get assignments by user ID
  static getAssignmentsByUserId = async (req, res) => {
    try {
      const { userId } = req.params;
      const { status, limit = 10, page = 1 } = req.query;
      const requesterId = req.user._id;

      // Validate user ID
      if (!mongoose.Types.ObjectId.isValid(userId)) {
        return res.status(400).json({
          status: 'failed',
          message: 'Invalid user ID'
        });
      }

      // Check if requester has permission
      const isOwnProfile = userId === requesterId.toString();
      const isAdmin = req.user.roles.includes('admin');

      if (!isOwnProfile && !isAdmin) {
        return res.status(403).json({
          status: 'failed',
          message: 'Access denied'
        });
      }

      // Build filter
      let filter = { student: userId, isActive: true };
      if (status) {
        const statusList = Array.isArray(status)
          ? status.filter(Boolean)
          : typeof status === 'string'
            ? status.split(',').map((value) => value.trim()).filter(Boolean)
            : [];
        if (statusList.length === 1) {
          filter.status = statusList[0];
        } else if (statusList.length > 1) {
          filter.status = { $in: statusList };
        }
      }

      // Pagination
      const skip = (parseInt(page) - 1) * parseInt(limit);

      const assignments = await AssignmentModel.find(filter)
        .populate('assignedTutor', 'name email profileImage')
        .populate('requestedTutor', 'name email profileImage')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit));

      const total = await AssignmentModel.countDocuments(filter);

      res.status(200).json({
        status: 'success',
        data: assignments,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(total / parseInt(limit)),
          totalItems: total
        }
      });

    } catch (error) {
      console.error('Get assignments by user ID error:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to fetch user assignments',
        error: error.message
      });
    }
  };

  // Update assignment
  static updateAssignment = async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.user._id;
      const body = req.body || {};

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          status: 'failed',
          message: 'Invalid assignment ID'
        });
      }

      const assignment = await AssignmentModel.findById(id);

      if (!assignment) {
        return res.status(404).json({
          status: 'failed',
          message: 'Assignment not found'
        });
      }

      // Check permissions
      const canEdit = assignment.canEdit(userId) || req.user.roles.includes('admin');

      if (!canEdit) {
        return res.status(403).json({
          status: 'failed',
          message: 'You can only edit assignments in draft or pending status'
        });
      }

      // Only the assignment's own content can be edited here. Status,
      // payment, tutor and other workflow fields are changed by their own
      // actions, never by this request.
      const updateData = {};
      const textFields = ['title', 'description', 'subject'];
      for (const field of textFields) {
        if (body[field] === undefined) continue;
        const value = sanitizeText(body[field]);
        if (!value) {
          return res.status(400).json({
            status: 'failed',
            message: `${field.charAt(0).toUpperCase()}${field.slice(1)} cannot be empty`
          });
        }
        updateData[field] = value;
      }

      if (body.topics !== undefined) {
        const topicList = Array.isArray(body.topics) ? body.topics : [body.topics];
        updateData.topics = topicList
          .filter((topic) => typeof topic === 'string')
          .map((topic) => topic.trim())
          .filter(Boolean);
      }

      if (body.deadline !== undefined) {
        const deadlineValue = new Date(body.deadline);
        if (typeof body.deadline !== 'string' && typeof body.deadline !== 'number') {
          return res.status(400).json({ status: 'failed', message: 'Invalid deadline' });
        }
        if (!Number.isFinite(deadlineValue.getTime())) {
          return res.status(400).json({ status: 'failed', message: 'Invalid deadline' });
        }
        updateData.deadline = deadlineValue;
      }

      // Process new attachments if provided
      if (req.files && req.files.length > 0) {
        const newAttachments = req.files.map(file => ({
          filename: file.key,
          originalName: file.originalname,
          mimetype: file.mimetype,
          size: file.size,
          url: file.location
        }));
        updateData.attachments = [...(assignment.attachments || []), ...newAttachments];
      }

      if (body.budget !== undefined) {
        const budgetValue = Number(body.budget);
        if (!Number.isFinite(budgetValue) || budgetValue <= 0) {
          return res.status(400).json({
            status: 'failed',
            message: 'Budget must be a positive number'
          });
        }
        updateData.budget = budgetValue;
        updateData.estimatedCost = budgetValue;
      } else if (body.estimatedCost !== undefined) {
        const costValue = Number(body.estimatedCost);
        if (!Number.isFinite(costValue) || costValue < 0) {
          return res.status(400).json({
            status: 'failed',
            message: 'Estimated cost must be a valid number'
          });
        }
        updateData.estimatedCost = costValue;
        updateData.budget = costValue;
      }

      // The agreed price is locked once a tutor has been chosen.
      if (
        (updateData.budget !== undefined || updateData.estimatedCost !== undefined) &&
        (assignment.assignedTutor || assignment.paymentStatus === 'paid')
      ) {
        delete updateData.budget;
        delete updateData.estimatedCost;
      }

      if (Object.keys(updateData).length === 0) {
        return res.status(400).json({
          status: 'failed',
          message: 'Nothing to update'
        });
      }

      // Update assignment
      const updatedAssignment = await AssignmentModel.findByIdAndUpdate(
        id,
        { $set: { ...updateData, updatedAt: new Date() } },
        { new: true, runValidators: true }
      ).populate('student', 'name email profileImage')
        .populate('assignedTutor', 'name email profileImage');

      res.status(200).json({
        status: 'success',
        message: 'Assignment updated successfully',
        data: updatedAssignment
      });

    } catch (error) {
      console.error('Update assignment error:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to update assignment',
        error: error.message
      });
    }
  };

  // Delete assignment (soft delete)
  static deleteAssignment = async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.user._id;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          status: 'failed',
          message: 'Invalid assignment ID'
        });
      }

      const assignment = await AssignmentModel.findById(id);

      if (!assignment) {
        return res.status(404).json({
          status: 'failed',
          message: 'Assignment not found'
        });
      }

      // Check permissions
      const isOwner = assignment.student.toString() === userId.toString();
      const isAdmin = req.user.roles.includes('admin');

      if (!isOwner && !isAdmin) {
        return res.status(403).json({
          status: 'failed',
          message: 'Access denied'
        });
      }

      // Once paid, deleting would leave the escrow held with no way to pay
      // the tutor or refund the student. Paid work is cancelled with a refund
      // by an admin, or contested through a dispute.
      if (!isBeforePayment(assignment)) {
        return res.status(409).json({
          status: 'failed',
          message:
            'This assignment has been paid or started, so it cannot be deleted. Ask an admin to cancel it with a refund, or open a dispute.'
        });
      }

      // Soft delete, only if nothing was paid in the meantime
      const deleted = await AssignmentModel.findOneAndUpdate(
        {
          _id: assignment._id,
          paymentStatus: { $nin: ['paid', 'disputed'] },
          status: { $in: [...OPEN_STATUSES, 'proposal_accepted', 'assigned'] },
        },
        { $set: { isActive: false, status: 'cancelled' } },
        { new: true }
      );
      if (!deleted) {
        return res.status(409).json({
          status: 'failed',
          message: 'This assignment changed while you were deleting it. Please reload and try again.'
        });
      }

      // Find all pending proposals for this assignment and mark them withdrawn
      const pendingProposals = await ProposalModel.find({
        assignment: id,
        status: 'pending'
      });

      for (const proposal of pendingProposals) {
        proposal.status = 'withdrawn';
        await proposal.save();

        // Create database notification for tutor
        const notification = await NotificationModel.create({
          user: proposal.tutor,
          side: "tutor",
          type: 'proposal_withdrawn',
          title: 'Assignment Cancelled',
          message: `The assignment "${assignment.title}" has been deleted/cancelled by the student. Your proposal was withdrawn.`,
          link: '/user/assignments',
          data: {
            assignmentId: id,
            proposalId: proposal._id
          }
        });

        // Emit socket events
        const socketManager = req.app.get('socketManager');
        if (socketManager) {
          socketManager.emitToUser(String(proposal.tutor), 'notification', { notification });
          socketManager.emitToUser(String(proposal.tutor), 'proposal_updated', {
            assignmentId: id,
            proposalId: proposal._id,
            status: 'withdrawn'
          });
        }
      }

      res.status(200).json({
        status: 'success',
        message: 'Assignment deleted successfully'
      });

    } catch (error) {
      console.error('Delete assignment error:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to delete assignment',
        error: error.message
      });
    }
  };

  // Assign tutor to assignment
  static assignTutor = async (req, res) => {
    try {
      const { id } = req.params;
      const { tutorId } = req.body;
      const userId = req.user._id;

      if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(tutorId)) {
        return res.status(400).json({
          status: 'failed',
          message: 'Invalid assignment or tutor ID'
        });
      }

      const existingAssignment = await AssignmentModel.findById(id).select(
        'student status paymentStatus isActive budget estimatedCost'
      );
      if (!existingAssignment) {
        return res.status(404).json({
          status: 'failed',
          message: 'Assignment not found'
        });
      }

      const isOwner = existingAssignment.student.toString() === userId.toString();
      const isAdmin = req.user.roles.includes('admin');
      if (!isOwner && !isAdmin) {
        return res.status(403).json({
          status: 'failed',
          message: 'Access denied'
        });
      }

      if (String(tutorId) === existingAssignment.student.toString()) {
        return res.status(400).json({
          status: 'failed',
          message: 'The student cannot be assigned as the tutor'
        });
      }

      const tutor = await UserModel.findById(tutorId).select('roles onboardingStatus status');
      if (!isApprovedTutor(tutor)) {
        return res.status(400).json({
          status: 'failed',
          message: 'Invalid tutor'
        });
      }

      // The price is the new tutor's own proposal if they sent one, otherwise
      // the budget the student set.
      const tutorProposal = await ProposalModel.findOne({
        assignment: id,
        tutor: tutorId,
        isActive: true,
        status: { $in: ['pending', 'accepted'] },
      })
        .select('proposedPrice')
        .lean();
      const proposalPrice = Number(tutorProposal?.proposedPrice);
      const budgetPrice = Number(existingAssignment.budget || existingAssignment.estimatedCost || 0);
      const agreedPrice =
        Number.isFinite(proposalPrice) && proposalPrice > 0
          ? proposalPrice
          : Number.isFinite(budgetPrice) && budgetPrice > 0
            ? budgetPrice
            : 0;

      // The tutor can only be changed before any payment: afterwards the
      // first tutor would lose the job and the payment would be stranded.
      const assignment = await AssignmentModel.findOneAndUpdate(
        {
          _id: id,
          isActive: { $ne: false },
          paymentStatus: 'pending',
          status: { $in: [...OPEN_STATUSES, 'proposal_accepted', 'assigned'] },
        },
        agreedPrice > 0
          ? {
              $set: {
                assignedTutor: tutorId,
                status: 'proposal_accepted',
                agreedPrice,
                paymentAmount: agreedPrice,
              }
            }
          : {
              $set: { assignedTutor: tutorId, status: 'proposal_accepted' },
              $unset: { agreedPrice: '', paymentAmount: '' }
            },
        { new: true }
      ).populate('student', 'name email')
        .populate('assignedTutor', 'name email profileImage');

      if (!assignment) {
        return res.status(409).json({
          status: 'failed',
          message: 'The tutor can only be changed before the assignment is paid'
        });
      }

      res.status(200).json({
        status: 'success',
        message: 'Tutor assigned successfully',
        data: assignment
      });

    } catch (error) {
      console.error('Assign tutor error:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to assign tutor',
        error: error.message
      });
    }
  };

  // Submit assignment work (by tutor)
  static submitWork = async (req, res) => {
    try {
      const { id } = req.params;
      const {
        submissionNotes,
        submissionLinks,
        submissionTitle,
        submissionDescription,
        title,
        description,
        videoExplanationLink,
        oneToOneSessionCompleted,
      } = req.body;
      const tutorId = req.user._id;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          status: 'failed',
          message: 'Invalid assignment ID'
        });
      }

      const assignment = await AssignmentModel.findById(id);

      if (!assignment) {
        return res.status(404).json({
          status: 'failed',
          message: 'Assignment not found'
        });
      }

      // Check if user is the assigned tutor
      if (!assignment.assignedTutor || assignment.assignedTutor.toString() !== tutorId.toString()) {
        return res.status(403).json({
          status: 'failed',
          message: 'Only the assigned tutor can submit work'
        });
      }

      const allowedSubmissionStatuses = [
        "in_progress",
        "submission_pending",
        "revision_requested",
        "assigned",
        "proposal_accepted",
        "overdue",
      ];
      if (!allowedSubmissionStatuses.includes(assignment.status)) {
        return res.status(400).json({
          status: "failed",
          message: "Submission is not allowed in the current assignment status",
        });
      }

      if (assignment.paymentStatus !== 'paid') {
        return res.status(403).json({
          status: 'failed',
          message: 'Payment must be completed before submitting work'
        });
      }

      const sanitizedTitle = sanitizeText(submissionTitle || title);
      const sanitizedDescription = sanitizeText(submissionDescription || description);
      if (!sanitizedTitle || !sanitizedDescription) {
        return res.status(400).json({
          status: "failed",
          message: "Submission title and description are required",
        });
      }

      // Process submission files
      let submissionFiles = [];
      if (req.files && req.files.submissionFiles && req.files.submissionFiles.length > 0) {
        submissionFiles = req.files.submissionFiles.map(file => ({
          filename: file.key,
          originalName: file.originalname,
          mimetype: file.mimetype,
          size: file.size,
          url: file.location
        }));
      } else if (req.files && Array.isArray(req.files) && req.files.length > 0) {
        // Fallback
        submissionFiles = req.files.map(file => ({
          filename: file.key,
          originalName: file.originalname,
          mimetype: file.mimetype,
          size: file.size,
          url: file.location
        }));
      }

      let finalVideoLink = videoExplanationLink ? sanitizeText(videoExplanationLink) : undefined;
      if (req.files && req.files.videoExplanationFile && req.files.videoExplanationFile.length > 0) {
        finalVideoLink = req.files.videoExplanationFile[0].location;
      }


      let parsedLinks = submissionLinks;
      if (typeof parsedLinks === "string") {
        try {
          parsedLinks = JSON.parse(parsedLinks);
        } catch {
          parsedLinks = submissionLinks;
        }
      }
      const normalizedLinks = normalizeSubmissionLinks(parsedLinks);
      const sanitizedNotes = sanitizeText(submissionNotes);

      // A video explanation (uploaded or linked), or a completed 1:1 session
      // the student asked for, counts as submitted work too (the form allows
      // them on their own).
      const sessionDone =
        Boolean(assignment.requestOneToOneSession) &&
        (oneToOneSessionCompleted === 'true' || oneToOneSessionCompleted === true);
      if (
        submissionFiles.length === 0 &&
        normalizedLinks.length === 0 &&
        !sanitizedNotes &&
        !finalVideoLink &&
        !sessionDone
      ) {
        return res.status(400).json({
          status: 'failed',
          message: 'Please include submission files, links, notes, or a video'
        });
      }

      const revisionIndex = Array.isArray(assignment.submissionHistory)
        ? assignment.submissionHistory.length
        : 0;

      const submissionRecord = await SubmissionModel.create({
        assignment: assignment._id,
        student: assignment.student,
        tutor: assignment.assignedTutor,
        title: sanitizedTitle,
        description: sanitizedDescription,
        submissionFiles,
        submissionLinks: normalizedLinks,
        submissionNotes: sanitizedNotes || undefined,
        videoExplanationLink: finalVideoLink,
        oneToOneSessionCompleted: oneToOneSessionCompleted === 'true' || oneToOneSessionCompleted === true,
        revisionIndex,
        submittedAt: new Date(),
        status: "submitted",
      });

      // Update assignment with submission
      assignment.submissionDetails = {
        submissionId: submissionRecord._id,
        title: sanitizedTitle,
        description: sanitizedDescription,
        submittedAt: new Date(),
        submissionFiles,
        submissionLinks: normalizedLinks,
        submissionNotes: sanitizedNotes,
        videoExplanationLink: finalVideoLink,
        oneToOneSessionCompleted: oneToOneSessionCompleted === 'true' || oneToOneSessionCompleted === true,
      };
      const newHistoryItem = {
        submissionId: submissionRecord._id,
        title: sanitizedTitle,
        description: sanitizedDescription,
        submittedAt: new Date(),
        submissionFiles,
        submissionLinks: normalizedLinks,
        submissionNotes: sanitizedNotes,
        videoExplanationLink: finalVideoLink,
        oneToOneSessionCompleted: oneToOneSessionCompleted === 'true' || oneToOneSessionCompleted === true,
        revisionIndex
      };
      
      assignment.submissionHistory = Array.isArray(assignment.submissionHistory)
        ? [...assignment.submissionHistory, newHistoryItem]
        : [newHistoryItem];
      assignment.status = 'submitted';

      await assignment.save();

      const notification = await NotificationModel.create({
        user: assignment.student,
        side: "student",
        type: "submission_ready",
        title: "Submission received",
        message: `${req.user?.name || "Your tutor"} submitted work for "${assignment.title}".`,
        link: `/user/assignments/view-details/${assignment._id}`,
        data: {
          assignmentId: assignment._id,
        },
      });

      const socketManager = req.app.get("socketManager");
      if (socketManager) {
        socketManager.emitToUser(assignment.student.toString(), "notification", {
          notification,
        });
      }

      res.status(200).json({
        status: 'success',
        message: 'Work submitted successfully',
        data: assignment
      });

    } catch (error) {
      console.error('Submit work error:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to submit work',
        error: error.message
      });
    }
  };

  // Initialize UddoktaPay checkout (by student)
  static processPayment = async (req, res) => {
    try {
      const isMockMode = isUddoktaMockModeEnabled();
      if (!isMockMode && !isUddoktaConfigured()) {
        return res.status(500).json({
          status: "failed",
          message: "Payment gateway is not configured",
        });
      }

      const { id } = req.params;
      // The amount is never read from the request: the student pays the price
      // agreed when the proposal or offer was accepted.
      const { method } = req.body || {};
      const userId = req.user._id;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          status: "failed",
          message: "Invalid assignment ID",
        });
      }

      const assignment = await AssignmentModel.findById(id);
      if (!assignment) {
        return res.status(404).json({
          status: "failed",
          message: "Assignment not found",
        });
      }

      if (assignment.student.toString() !== userId.toString()) {
        return res.status(403).json({
          status: "failed",
          message: "Only the student can pay for this assignment",
        });
      }

      if (!assignment.assignedTutor) {
        return res.status(400).json({
          status: "failed",
          message: "Please accept a proposal before paying",
        });
      }

      if (assignment.paymentStatus === "paid") {
        return res.status(400).json({
          status: "failed",
          message: "Payment has already been completed",
        });
      }

      if (
        assignment.isActive === false ||
        assignment.paymentStatus !== "pending" ||
        !PAYABLE_STATUSES.includes(assignment.status)
      ) {
        return res.status(409).json({
          status: "failed",
          message: "This assignment can no longer be paid",
        });
      }

      const paymentAmount = Number(getAgreedPrice(assignment).toFixed(2));
      const checkoutCurrency = getConfiguredPaymentCurrency(
        req.user?.wallet?.currency
      );
      if (!paymentAmount || paymentAmount <= 0) {
        return res.status(400).json({
          status: "failed",
          message: "This assignment has no agreed price yet. Accept a proposal or offer first.",
        });
      }

      const selectedPaymentMethod = isMockMode
        ? normalizeMockPaymentMethod(method)
        : sanitizeText(method) || "uddoktapay";
      const backendBaseUrl = getBackendBaseUrl(req);
      const callbackUrl = new URL(`${backendBaseUrl}/api/assignments/payment/callback`);
      callbackUrl.searchParams.set("assignment_id", String(assignment._id));

      const cancelToken = createCancelToken();
      const cancelUrl = new URL(`${backendBaseUrl}/api/assignments/payment/cancel`);
      cancelUrl.searchParams.set("assignment_id", String(assignment._id));
      cancelUrl.searchParams.set("token", cancelToken);

      const webhookUrl = new URL(`${backendBaseUrl}/api/assignments/payment/webhook`);

      let checkoutUrl = "";
      let invoiceId = "";

      if (isMockMode) {
        invoiceId = createMockInvoiceId();
        checkoutUrl = buildMockGatewayUrl({
          backendBaseUrl,
          assignmentId: String(assignment._id),
          invoiceId,
          method: selectedPaymentMethod,
        });
      } else {
        const checkoutPayload = {
          full_name: req.user?.name || "Student",
          email: req.user?.email || "",
          amount: Number(paymentAmount.toFixed(2)),
          currency: checkoutCurrency,
          metadata: {
            assignmentId: String(assignment._id),
            studentId: String(assignment.student),
            method: selectedPaymentMethod,
            currency: checkoutCurrency,
          },
          redirect_url: callbackUrl.toString(),
          cancel_url: cancelUrl.toString(),
          webhook_url: webhookUrl.toString(),
          return_type: "GET",
        };

        const checkout = await createUddoktaCheckout(checkoutPayload);
        checkoutUrl = sanitizeText(checkout?.payment_url);

        if (!isSuccessfulCheckoutResponse(checkout) || !checkoutUrl) {
          return res.status(502).json({
            status: "failed",
            message: checkout?.message || "Unable to initialize payment",
          });
        }

        invoiceId =
          extractInvoiceIdFromValue(checkout?.invoice_id) ||
          extractInvoiceIdFromValue(checkout?.data) ||
          extractInvoiceIdFromValue(checkoutUrl);
      }

      // Lock the agreed price on the assignment (older assignments only had
      // paymentAmount) and record this checkout. The update only applies while
      // the payment is still pending.
      const previousGateway = assignment.paymentGateway?.toObject
        ? assignment.paymentGateway.toObject()
        : assignment.paymentGateway || {};
      const checkoutUpdate = {
        paymentAmount,
        ...(assignment.agreedPrice ? {} : { agreedPrice: paymentAmount }),
        paymentGateway: {
          ...previousGateway,
          provider: "uddoktapay",
          invoiceId: invoiceId || previousGateway.invoiceId,
          checkoutUrl,
          status: "pending",
          initiatedAt: new Date(),
          metadata: {
            ...(previousGateway.metadata || {}),
            initSource: "assignment_payment",
            currency: checkoutCurrency,
            mode: isMockMode ? "mock" : "live",
            cancelToken,
          },
        },
      };
      const recorded = await AssignmentModel.updateOne(
        { _id: assignment._id, paymentStatus: "pending" },
        { $set: checkoutUpdate }
      );
      if (!recorded.matchedCount) {
        return res.status(409).json({
          status: "failed",
          message: "This assignment can no longer be paid",
        });
      }
      assignment.paymentAmount = paymentAmount;

      // One ledger row per checkout. A row whose invoice ID was never known
      // is reused; rows of earlier checkouts keep their own invoice IDs.
      const existingPendingTransaction = await TransactionModel.findOne({
        type: "escrow_hold",
        "relatedTo.model": "Assignment",
        "relatedTo.id": assignment._id,
        status: "pending",
        $and: [
          { $or: [{ gatewayId: null }, { gatewayId: "" }] },
          { $or: [{ "metadata.invoiceId": null }, { "metadata.invoiceId": "" }] },
        ],
      });

      if (existingPendingTransaction) {
        existingPendingTransaction.amount = paymentAmount;
        existingPendingTransaction.gatewayId = invoiceId || undefined;
        existingPendingTransaction.metadata = {
          ...(existingPendingTransaction.metadata || {}),
          provider: "uddoktapay",
          invoiceId,
          paymentMethod: selectedPaymentMethod,
          currency: checkoutCurrency,
          checkoutUrl,
          mode: isMockMode ? "mock" : "live",
        };
        await existingPendingTransaction.save();
      } else {
        await TransactionModel.create({
          userId,
          type: "escrow_hold",
          amount: paymentAmount,
          status: "pending",
          gatewayId: invoiceId || undefined,
          relatedTo: { model: "Assignment", id: assignment._id },
          metadata: {
            provider: "uddoktapay",
            invoiceId,
            paymentMethod: selectedPaymentMethod,
            currency: checkoutCurrency,
            checkoutUrl,
            mode: isMockMode ? "mock" : "live",
          },
        });
      }

      return res.status(200).json({
        status: "success",
        message: "Payment checkout initialized",
        data: {
          assignmentId: assignment._id,
          paymentStatus: assignment.paymentStatus,
          checkoutUrl,
          invoiceId,
          currency: checkoutCurrency,
        },
      });
    } catch (error) {
      console.error("Payment error:", error);
      return res.status(500).json({
        status: "failed",
        message: error?.message || "Unable to process payment",
      });
    }
  };

  // Local mock gateway screen for sandboxless testing
  static handleMockGateway = async (req, res) => {
    if (!isUddoktaMockModeEnabled()) {
      return res.status(404).send("Mock payment mode is disabled");
    }

    const assignmentId = sanitizeText(req.query?.assignment_id);
    const invoiceId =
      extractInvoiceIdFromValue(req.query?.invoice_id) ||
      extractInvoiceIdFromValue(req.query?.invoiceId) ||
      "";
    const method = normalizeMockPaymentMethod(req.query?.method);

    if (!assignmentId || !invoiceId) {
      return res.status(400).send("assignment_id and invoice_id are required");
    }

    const backendBaseUrl = getBackendBaseUrl(req);
    const successUrl = buildMockStatusActionUrl({
      backendBaseUrl,
      assignmentId,
      invoiceId,
      method,
      status: "COMPLETED",
    });
    const pendingUrl = buildMockStatusActionUrl({
      backendBaseUrl,
      assignmentId,
      invoiceId,
      method,
      status: "PENDING",
    });
    const failedUrl = buildMockStatusActionUrl({
      backendBaseUrl,
      assignmentId,
      invoiceId,
      method,
      status: "FAILED",
    });
    const cancelUrl = new URL(`${backendBaseUrl}/api/assignments/payment/cancel`);
    cancelUrl.searchParams.set("assignment_id", assignmentId);
    cancelUrl.searchParams.set("invoice_id", invoiceId);
    if (mongoose.Types.ObjectId.isValid(assignmentId)) {
      const pendingAssignment = await AssignmentModel.findById(assignmentId)
        .select("paymentGateway.metadata")
        .lean();
      const token = pendingAssignment?.paymentGateway?.metadata?.cancelToken;
      if (token) cancelUrl.searchParams.set("token", token);
    }

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Mock UddoktaPay</title>
  <style>
    body{font-family:Arial,sans-serif;background:#f5f7fb;padding:24px;color:#1f2937}
    .card{max-width:560px;margin:0 auto;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:20px}
    .meta{font-size:14px;color:#4b5563;margin-bottom:16px}
    .row{display:flex;gap:10px;flex-wrap:wrap}
    a.btn{display:inline-block;padding:10px 14px;border-radius:8px;text-decoration:none;font-weight:600}
    .ok{background:#16a34a;color:#fff}
    .pd{background:#0ea5e9;color:#fff}
    .fl{background:#dc2626;color:#fff}
    .cl{background:#6b7280;color:#fff}
    code{background:#f3f4f6;padding:2px 6px;border-radius:6px}
  </style>
</head>
<body>
  <div class="card">
    <h2>Mock UddoktaPay Checkout</h2>
    <p class="meta">Method: <code>${method}</code> | Invoice: <code>${invoiceId}</code></p>
    <div class="row">
      <a class="btn ok" href="${successUrl}">Success</a>
      <a class="btn pd" href="${pendingUrl}">Pending</a>
      <a class="btn fl" href="${failedUrl}">Failed</a>
      <a class="btn cl" href="${cancelUrl.toString()}">Cancel</a>
    </div>
  </div>
</body>
</html>`;

    return res.status(200).send(html);
  };

  // Apply mock gateway status to assignment payment state
  static handleMockPaymentComplete = async (req, res) => {
    if (!isUddoktaMockModeEnabled()) {
      return res.status(404).send("Mock payment mode is disabled");
    }

    const invoiceId =
      extractInvoiceIdFromValue(req.query?.invoice_id) ||
      extractInvoiceIdFromValue(req.query?.invoiceId) ||
      "";
    const assignmentId = sanitizeText(req.query?.assignment_id);
    const method = normalizeMockPaymentMethod(req.query?.method);
    const status = sanitizeText(req.query?.status || "COMPLETED").toUpperCase();

    let redirectAssignmentId = assignmentId;
    let paymentState = "failed";

    try {
      if (!invoiceId || !assignmentId) {
        throw new Error("assignment_id and invoice_id are required");
      }

      if (!mongoose.Types.ObjectId.isValid(assignmentId)) {
        throw new Error("Invalid assignment ID");
      }
      const assignment = await AssignmentModel.findById(assignmentId)
        .select("agreedPrice paymentAmount")
        .lean();
      const amount = getAgreedPrice(assignment);

      const result = await verifyAndApplyAssignmentPayment({
        invoiceId,
        source: "mock_gateway_redirect",
        app: req.app,
        deps: {
          verifyPaymentFn: async (incomingInvoiceId) =>
            getMockVerificationResponse({
              invoiceId: incomingInvoiceId,
              assignmentId,
              amount,
              method,
              status,
            }),
        },
      });

      redirectAssignmentId = result.assignmentId || redirectAssignmentId;
      paymentState = result.paymentState || "failed";
    } catch (error) {
      paymentState = "failed";
    }

    return res.redirect(
      buildAssignmentRedirectUrl({
        assignmentId: redirectAssignmentId,
        paymentState,
        invoiceId,
      })
    );
  };

  // Verify payment by invoice ID and apply state changes
  static verifyPayment = async (req, res) => {
    try {
      const invoiceId =
        sanitizeText(req.query?.invoice_id) ||
        sanitizeText(req.body?.invoice_id) ||
        sanitizeText(req.query?.invoiceId) ||
        sanitizeText(req.body?.invoiceId);

      if (!invoiceId) {
        return res.status(400).json({
          status: "failed",
          message: "Invoice ID is required",
        });
      }

      const result = await verifyAndApplyAssignmentPayment({
        invoiceId,
        source: "manual_verify",
        app: req.app,
      });

      return res.status(200).json({
        status: "success",
        message: "Payment verification completed",
        data: {
          assignmentId: result.assignmentId,
          paymentState: result.paymentState,
        },
      });
    } catch (error) {
      return res.status(500).json({
        status: "failed",
        message: error?.message || "Unable to verify payment",
      });
    }
  };

  // Gateway redirect after customer payment
  static handlePaymentCallback = async (req, res) => {
    const invoiceId =
      extractInvoiceIdFromValue(req.query?.invoice_id) ||
      extractInvoiceIdFromValue(req.query?.invoiceId) ||
      extractInvoiceIdFromValue(req.query);
    const fallbackAssignmentId = sanitizeText(req.query?.assignment_id);

    let assignmentId = fallbackAssignmentId;
    let paymentState = "failed";

    try {
      if (!invoiceId) {
        throw new Error("Invoice ID is missing in callback");
      }

      const result = await verifyAndApplyAssignmentPayment({
        invoiceId,
        source: "gateway_redirect",
        app: req.app,
      });

      assignmentId = result.assignmentId || assignmentId;
      paymentState = result.paymentState || "failed";
    } catch (error) {
      paymentState = "failed";
    }

    return res.redirect(
      buildAssignmentRedirectUrl({
        assignmentId,
        paymentState,
        invoiceId,
      })
    );
  };

  // Gateway cancel redirect
  // This URL is public: only the link handed to the gateway for the current
  // checkout (it carries that checkout's token) can mark it cancelled, and only
  // while the payment is still pending. Anything else just redirects.
  static handlePaymentCancel = async (req, res) => {
    const invoiceId =
      extractInvoiceIdFromValue(req.query?.invoice_id) ||
      extractInvoiceIdFromValue(req.query?.invoiceId) ||
      "";
    const token = sanitizeText(req.query?.token);
    const requestedId = sanitizeText(req.query?.assignment_id);
    let assignmentId = mongoose.Types.ObjectId.isValid(requestedId) ? requestedId : "";

    try {
      if (!assignmentId && invoiceId) {
        assignmentId = await findAssignmentIdByInvoiceId(invoiceId);
      }

      const assignment =
        assignmentId && mongoose.Types.ObjectId.isValid(assignmentId)
          ? await AssignmentModel.findById(assignmentId).select("paymentStatus paymentGateway")
          : null;
      const expectedToken = assignment?.paymentGateway?.metadata?.cancelToken;

      if (
        assignment &&
        assignment.paymentStatus === "pending" &&
        cancelTokenMatches(expectedToken, token)
      ) {
        await AssignmentModel.updateOne(
          { _id: assignment._id, paymentStatus: "pending" },
          {
            $set: {
              "paymentGateway.status": "cancelled",
              "paymentGateway.verifiedAt": new Date(),
              "paymentGateway.metadata.cancelSource": "gateway_redirect",
            },
            $unset: { "paymentGateway.metadata.cancelToken": "" },
          }
        );

        const transactionFilter = {
          type: "escrow_hold",
          "relatedTo.model": "Assignment",
          "relatedTo.id": assignment._id,
          status: "pending",
        };
        if (invoiceId) {
          transactionFilter.$or = [
            { gatewayId: invoiceId },
            { "metadata.invoiceId": invoiceId },
          ];
        }

        await TransactionModel.updateMany(transactionFilter, {
          $set: {
            status: "cancelled",
            "metadata.cancelledAt": new Date().toISOString(),
            "metadata.cancellationSource": "gateway_redirect",
          },
        });
      }
    } catch (error) {
      console.error("Payment cancel error:", error?.message || error);
    }

    return res.redirect(
      buildAssignmentRedirectUrl({
        assignmentId,
        paymentState: "cancelled",
        invoiceId,
      })
    );
  };

  // Gateway webhook
  static handlePaymentWebhook = async (req, res) => {
    try {
      if (!isValidUddoktaWebhookRequest(req)) {
        return res.status(401).json({
          status: "failed",
          message: "Invalid webhook signature",
        });
      }

      const invoiceId =
        extractInvoiceIdFromValue(req.body?.invoice_id) ||
        extractInvoiceIdFromValue(req.body?.invoiceId) ||
        extractInvoiceIdFromValue(req.body);

      if (!invoiceId) {
        return res.status(400).json({
          status: "failed",
          message: "Invoice ID is required",
        });
      }

      const result = await verifyAndApplyAssignmentPayment({
        invoiceId,
        source: "gateway_webhook",
        app: req.app,
      });

      return res.status(200).json({
        status: "success",
        message: "Webhook processed",
        data: {
          assignmentId: result.assignmentId,
          paymentState: result.paymentState,
        },
      });
    } catch (error) {
      return res.status(500).json({
        status: "failed",
        message: error?.message || "Unable to process webhook",
      });
    }
  };

  // Request revision (by student)
  static requestRevision = async (req, res) => {
    try {
      const { id } = req.params;
      const { note } = req.body || {};
      const userId = req.user._id;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          status: "failed",
          message: "Invalid assignment ID",
        });
      }

      const assignment = await AssignmentModel.findById(id);
      if (!assignment) {
        return res.status(404).json({
          status: "failed",
          message: "Assignment not found",
        });
      }

      if (assignment.student.toString() !== userId.toString()) {
        return res.status(403).json({
          status: "failed",
          message: "Only the student can request revisions",
        });
      }

      if (!["submitted", "revision_requested"].includes(assignment.status)) {
        return res.status(400).json({
          status: "failed",
          message: "Revision can only be requested after a submission",
        });
      }

      const noteValue = sanitizeText(note);
      if (!noteValue) {
        return res.status(400).json({
          status: "failed",
          message: "Revision note is required",
        });
      }

      assignment.status = "revision_requested";
      assignment.revisionRequests = Array.isArray(assignment.revisionRequests)
        ? [
            ...assignment.revisionRequests,
            { note: noteValue, requestedAt: new Date(), requestedBy: userId },
          ]
        : [{ note: noteValue, requestedAt: new Date(), requestedBy: userId }];

      const latestSubmission = await SubmissionModel.findOne({ assignment: id })
        .sort({ createdAt: -1, submittedAt: -1 })
        .exec();
      if (latestSubmission) {
        latestSubmission.status = "revision_requested";
        await latestSubmission.save();
      }

      await assignment.save();

      if (assignment.assignedTutor) {
        const notification = await NotificationModel.create({
          user: assignment.assignedTutor,
          side: "tutor",
          type: "revision_requested",
          title: "Revision requested",
          message: `${req.user?.name || "A student"} requested revisions for "${assignment.title}".`,
          link: `/user/assignments/view-details/${assignment._id}`,
          data: {
            assignmentId: assignment._id,
          },
        });

        const socketManager = req.app.get("socketManager");
        if (socketManager) {
          socketManager.emitToUser(String(assignment.assignedTutor), "notification", {
            notification,
          });
        }
      }

      return res.status(200).json({
        status: "success",
        message: "Revision requested",
        data: assignment,
      });
    } catch (error) {
      console.error("Request revision error:", error);
      return res.status(500).json({
        status: "failed",
        message: "Unable to request revision",
      });
    }
  };

  // Submit feedback and complete assignment (by student)
  static submitFeedback = async (req, res) => {
    try {
      const { id } = req.params;
      const { rating, comments } = req.body || {};
      const userId = req.user._id;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          status: "failed",
          message: "Invalid assignment ID",
        });
      }

      let assignment = await AssignmentModel.findById(id);
      if (!assignment) {
        return res.status(404).json({
          status: "failed",
          message: "Assignment not found",
        });
      }

      if (assignment.student.toString() !== userId.toString()) {
        return res.status(403).json({
          status: "failed",
          message: "Only the student can complete this assignment",
        });
      }

      if (!["submitted", "revision_requested"].includes(assignment.status)) {
        return res.status(400).json({
          status: "failed",
          message: "Assignment must be submitted before completion",
        });
      }

      const ratingValue = parseNumber(rating, 0);
      if (!ratingValue) {
        return res.status(400).json({
          status: "failed",
          message: "Rating is required to complete the assignment",
        });
      }
      if (ratingValue < 1 || ratingValue > 5) {
        return res.status(400).json({
          status: "failed",
          message: "Rating must be between 1 and 5",
        });
      }

      const feedbackComments = sanitizeText(comments);

      let outcome;
      try {
        outcome = await releaseEscrowForCompletion({
          assignmentId: id,
          ratingValue,
          feedbackComments,
        });
      } catch (releaseError) {
        if (releaseError.message === "ESCROW_RELEASE_INSUFFICIENT_FUNDS") {
          return res.status(409).json({
            status: "failed",
            message: "Escrow funds are unavailable for release on this assignment",
          });
        }
        throw releaseError;
      }

      if (!outcome.didComplete) {
        const alreadyCompleted = await AssignmentModel.findById(id)
          .populate("assignedTutor", "name email profileImage")
          .populate("student", "name email");
        return res.status(200).json({
          status: "success",
          message: "Assignment already completed",
          data: alreadyCompleted,
        });
      }

      assignment = outcome.assignment;

      // --- Update tutor publicStats (averageRating, totalReviews, completedProjects, successRate) ---
      if (assignment.assignedTutor) {
        try {
          const tutorId = assignment.assignedTutor;

          // Aggregate all completed assignments for this tutor that have a feedback rating
          const ratingAgg = await AssignmentModel.aggregate([
            {
              $match: {
                assignedTutor: tutorId,
                status: "completed",
                "feedback.rating": { $exists: true, $ne: null },
              },
            },
            {
              $group: {
                _id: null,
                averageRating: { $avg: "$feedback.rating" },
                totalReviews: { $sum: 1 },
              },
            },
          ]);

          const completedCount = await AssignmentModel.countDocuments({
            assignedTutor: tutorId,
            status: "completed",
          });

          const totalProjectCount = await AssignmentModel.countDocuments({
            assignedTutor: tutorId,
            status: { $nin: ["draft", "cancelled"] },
          });

          const avg = ratingAgg.length > 0 ? ratingAgg[0].averageRating : 0;
          const reviews = ratingAgg.length > 0 ? ratingAgg[0].totalReviews : 0;
          const successRate =
            totalProjectCount > 0
              ? Math.round((completedCount / totalProjectCount) * 100)
              : 0;

          await UserModel.updateOne(
            { _id: tutorId },
            {
              $set: {
                "publicStats.averageRating": Math.round(avg * 10) / 10,
                "publicStats.totalReviews": reviews,
                "publicStats.completedProjects": completedCount,
                "publicStats.totalProjects": totalProjectCount,
                "publicStats.successRate": successRate,
              },
            }
          );
        } catch (statsErr) {
          // Non-critical: don't fail the request if stats update fails
          console.error("Failed to update tutor publicStats:", statsErr);
        }
      }

      // Also update the student's completedProjects count
      try {
        const studentCompletedCount = await AssignmentModel.countDocuments({
          student: userId,
          status: "completed",
        });
        await UserModel.updateOne(
          { _id: userId },
          { $set: { "publicStats.completedProjects": studentCompletedCount } }
        );
      } catch (studentStatsErr) {
        console.error("Failed to update student stats:", studentStatsErr);
      }

      if (assignment.assignedTutor) {
        const notification = await NotificationModel.create({
          user: assignment.assignedTutor,
          side: "tutor",
          type: "assignment_completed",
          title: "Assignment completed",
          message: `${req.user?.name || "A student"} completed "${assignment.title}".`,
          link: `/user/assignments/view-details/${assignment._id}`,
          data: {
            assignmentId: assignment._id,
          },
        });

        const socketManager = req.app.get("socketManager");
        if (socketManager) {
          socketManager.emitToUser(String(assignment.assignedTutor), "notification", {
            notification,
          });
        }
      }

      return res.status(200).json({
        status: "success",
        message: "Assignment completed",
        data: assignment,
      });
    } catch (error) {
      console.error("Submit feedback error:", error);
      return res.status(500).json({
        status: "failed",
        message: "Unable to complete assignment",
      });
    }
  };

  // Get assignment statistics
  static getAssignmentStats = async (req, res) => {
    try {
      const userId = req.user._id;
      const userRoles = effectiveRoles(req);

      let matchFilter = { isActive: true };

      // Role-based filtering for stats
      if (!userRoles.includes('admin')) {
        if (userRoles.includes('tutor')) {
          matchFilter.assignedTutor = userId;
        } else {
          matchFilter.student = userId;
        }
      }

      const stats = await AssignmentModel.aggregate([
        { $match: matchFilter },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            totalCost: { $sum: '$estimatedCost' }
          }
        }
      ]);

      const totalAssignments = await AssignmentModel.countDocuments(matchFilter);

      res.status(200).json({
        status: 'success',
        data: {
          totalAssignments,
          statusBreakdown: stats,
          totalEstimatedValue: stats.reduce((sum, stat) => sum + stat.totalCost, 0)
        }
      });

    } catch (error) {
      console.error('Get assignment stats error:', error);
      res.status(500).json({
        status: 'failed',
        message: 'Unable to fetch assignment statistics',
        error: error.message
      });
    }
  };

  // ────────────────────────────────────────────────────────────────────────
  // Overdue handling endpoints
  // ────────────────────────────────────────────────────────────────────────

  /**
   * POST /:id/request-extension
   * The tutor asks the student for more time. The student then approves it,
   * gives a different amount of time, or declines (respond / grant below).
   */
  static requestExtension = async (req, res) => {
    try {
      const { id } = req.params;
      const { extensionHours, reason } = req.body;
      const userId = req.user._id;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ status: 'failed', message: 'Invalid assignment ID' });
      }

      const hours = parseExtensionHours(extensionHours);
      if (!hours) {
        return res.status(400).json({
          status: 'failed',
          message: `Extra time must be between ${EXTENSION_MIN_HOURS} and ${EXTENSION_MAX_HOURS} hours (7 days)`,
        });
      }

      const cleanReason = typeof reason === 'string' ? reason.trim().slice(0, 500) : '';
      if (!cleanReason) {
        return res.status(400).json({
          status: 'failed',
          message: 'Please tell the student why you need more time',
        });
      }

      const assignment = await AssignmentModel.findById(id);
      if (!assignment) {
        return res.status(404).json({ status: 'failed', message: 'Assignment not found' });
      }

      const isAssignedTutor =
        assignment.assignedTutor && assignment.assignedTutor.toString() === userId.toString();
      const isStudent = assignment.student.toString() === userId.toString();

      if (!isAssignedTutor) {
        return res.status(403).json({
          status: 'failed',
          message: isStudent
            ? 'Students give extra time directly instead of requesting it'
            : 'Access denied',
        });
      }

      if (!EXTENDABLE_STATUSES.includes(assignment.status)) {
        return res.status(400).json({
          status: 'failed',
          message: 'More time can only be requested for active or overdue assignments',
        });
      }

      // Prevent duplicate pending requests
      if (assignment.overdueExtension?.status === 'pending') {
        return res.status(400).json({
          status: 'failed',
          message: 'A request for more time is already waiting for the student',
        });
      }

      const now = new Date();
      assignment.overdueExtension = {
        requestedBy: userId,
        requestedAt: now,
        extensionHours: hours,
        reason: cleanReason,
        status: 'pending',
        respondedAt: null,
        // What the deadline would be if approved now; the real one is worked
        // out when the student approves, so the tutor gets the full time.
        newDeadline: extendedDeadline(assignment.deadline, hours, now),
        grantedBy: null,
        grantedHours: null,
      };
      await assignment.save();

      const student = await UserModel.findById(assignment.student).select('name').lean();
      const tutorName = req.user?.name || 'Your tutor';
      const more = moreTimeLabel(hours);

      const notification = await NotificationModel.create({
        user: assignment.student,
        side: 'student',
        type: 'extension_requested',
        title: 'Tutor asked for more time',
        message: `${tutorName} asked for ${more} to finish "${assignment.title}". You can approve it, give a different time, or decline.`,
        link: `/user/assignments/view-details/${assignment._id}`,
        data: { assignmentId: assignment._id },
      });

      const socketManager = req.app.get('socketManager');
      if (socketManager) {
        socketManager.emitToUser(String(assignment.student), 'notification', { notification });
      }

      await postAssignmentChatNotice({
        assignment,
        kind: EXTENSION_NOTICE_KINDS.requested,
        texts: buildExtensionNotice({
          kind: EXTENSION_NOTICE_KINDS.requested,
          studentName: student?.name,
          tutorName,
          assignmentTitle: assignment.title,
          hours,
        }),
        actorId: userId,
        app: req.app,
      }).catch((error) => console.error('Extension chat notice error:', error?.message || error));

      return res.status(200).json({
        status: 'success',
        message: 'Request for more time sent',
        data: assignment,
      });
    } catch (error) {
      console.error('Request extension error:', error);
      return res.status(500).json({ status: 'failed', message: 'Unable to request extension' });
    }
  };

  /**
   * POST /:id/respond-extension
   * The other party (the student, for a tutor's request) approves or declines.
   */
  static respondToExtension = async (req, res) => {
    try {
      const { id } = req.params;
      const { action } = req.body; // 'approve' or 'reject'
      const userId = req.user._id;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ status: 'failed', message: 'Invalid assignment ID' });
      }

      if (!['approve', 'reject'].includes(action)) {
        return res.status(400).json({ status: 'failed', message: 'Action must be approve or reject' });
      }

      const assignment = await AssignmentModel.findById(id);
      if (!assignment) {
        return res.status(404).json({ status: 'failed', message: 'Assignment not found' });
      }

      if (assignment.overdueExtension?.status !== 'pending') {
        return res.status(400).json({ status: 'failed', message: 'No pending extension request' });
      }

      // The responder should be the party who did NOT request
      const requestedBy = assignment.overdueExtension.requestedBy?.toString();
      const isStudent = assignment.student.toString() === userId.toString();
      const isTutor =
        assignment.assignedTutor && assignment.assignedTutor.toString() === userId.toString();

      if (requestedBy === userId.toString()) {
        return res.status(403).json({
          status: 'failed',
          message: 'You cannot respond to your own extension request',
        });
      }

      if (!isStudent && !isTutor) {
        return res.status(403).json({ status: 'failed', message: 'Access denied' });
      }

      const hours = Number(assignment.overdueExtension.extensionHours) || 0;
      const requestedByTutor =
        Boolean(requestedBy) &&
        Boolean(assignment.assignedTutor) &&
        requestedBy === assignment.assignedTutor.toString();

      if (action === 'approve') {
        applyExtension(assignment, { hours, grantedBy: userId });
      } else {
        assignment.overdueExtension.status = 'rejected';
        assignment.overdueExtension.respondedAt = new Date();
      }

      await assignment.save();

      // Notify the requester
      const recipientId = assignment.overdueExtension.requestedBy;
      const responderName = req.user?.name || 'User';
      if (recipientId) {
        const more = moreTimeLabel(hours);
        const notification = await NotificationModel.create({
          user: recipientId,
          side: requestedByTutor ? 'tutor' : 'student',
          type: 'extension_response',
          title: action === 'approve' ? 'More time approved' : 'More time declined',
          message:
            action === 'approve'
              ? `${responderName} approved ${more} for "${assignment.title}". The new deadline is on the assignment page.`
              : `${responderName} declined your request for more time on "${assignment.title}". Please submit as soon as you can.`,
          link: `/user/assignments/view-details/${assignment._id}`,
          data: { assignmentId: assignment._id },
        });

        const socketManager = req.app.get('socketManager');
        if (socketManager) {
          socketManager.emitToUser(String(recipientId), 'notification', { notification });
        }
      }

      // Older requests made by students have no chat notice.
      if (requestedByTutor) {
        const tutor = await UserModel.findById(assignment.assignedTutor).select('name').lean();
        const kind =
          action === 'approve' ? EXTENSION_NOTICE_KINDS.approved : EXTENSION_NOTICE_KINDS.declined;
        await postAssignmentChatNotice({
          assignment,
          kind,
          texts: buildExtensionNotice({
            kind,
            studentName: responderName,
            tutorName: tutor?.name,
            assignmentTitle: assignment.title,
            hours,
          }),
          actorId: userId,
          app: req.app,
        }).catch((error) => console.error('Extension chat notice error:', error?.message || error));
      }

      return res.status(200).json({
        status: 'success',
        message: action === 'approve' ? 'Extra time approved' : 'Request declined',
        data: assignment,
      });
    } catch (error) {
      console.error('Respond to extension error:', error);
      return res.status(500).json({ status: 'failed', message: 'Unable to process extension response' });
    }
  };

  /**
   * POST /:id/grant-extension
   * The student gives the tutor extra time: without being asked, or as a
   * different amount than the tutor asked for (which answers that request).
   */
  static grantExtension = async (req, res) => {
    try {
      const { id } = req.params;
      const { extensionHours } = req.body;
      const userId = req.user._id;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ status: 'failed', message: 'Invalid assignment ID' });
      }

      const hours = parseExtensionHours(extensionHours);
      if (!hours) {
        return res.status(400).json({
          status: 'failed',
          message: `Extra time must be between ${EXTENSION_MIN_HOURS} and ${EXTENSION_MAX_HOURS} hours (7 days)`,
        });
      }

      const assignment = await AssignmentModel.findById(id);
      if (!assignment) {
        return res.status(404).json({ status: 'failed', message: 'Assignment not found' });
      }

      if (assignment.student.toString() !== userId.toString()) {
        return res.status(403).json({
          status: 'failed',
          message: 'Only the student can give extra time',
        });
      }

      if (!assignment.assignedTutor) {
        return res.status(400).json({ status: 'failed', message: 'This assignment has no tutor yet' });
      }

      if (!EXTENDABLE_STATUSES.includes(assignment.status)) {
        return res.status(400).json({
          status: 'failed',
          message: 'Extra time can only be given on active or overdue assignments',
        });
      }

      const answeredTutorRequest =
        assignment.overdueExtension?.status === 'pending' &&
        String(assignment.overdueExtension.requestedBy || '') === assignment.assignedTutor.toString();

      applyExtension(assignment, { hours, grantedBy: userId });
      await assignment.save();

      const studentName = req.user?.name || 'Your student';
      const more = moreTimeLabel(hours);

      const notification = await NotificationModel.create({
        user: assignment.assignedTutor,
        side: 'tutor',
        type: 'extension_granted',
        title: 'You got more time',
        message: `${studentName} gave you ${more} to finish "${assignment.title}". The new deadline is on the assignment page.`,
        link: `/user/assignments/view-details/${assignment._id}`,
        data: { assignmentId: assignment._id },
      });

      const socketManager = req.app.get('socketManager');
      if (socketManager) {
        socketManager.emitToUser(String(assignment.assignedTutor), 'notification', { notification });
      }

      const tutor = await UserModel.findById(assignment.assignedTutor).select('name').lean();
      await postAssignmentChatNotice({
        assignment,
        kind: EXTENSION_NOTICE_KINDS.granted,
        texts: buildExtensionNotice({
          kind: EXTENSION_NOTICE_KINDS.granted,
          studentName,
          tutorName: tutor?.name,
          assignmentTitle: assignment.title,
          hours,
        }),
        actorId: userId,
        app: req.app,
      }).catch((error) => console.error('Extension chat notice error:', error?.message || error));

      return res.status(200).json({
        status: 'success',
        message: answeredTutorRequest ? 'Extra time given (request answered)' : 'Extra time given',
        data: assignment,
      });
    } catch (error) {
      console.error('Grant extension error:', error);
      return res.status(500).json({ status: 'failed', message: 'Unable to give extra time' });
    }
  };

  /**
   * POST /:id/cancel-overdue
   * Student cancels an overdue assignment and gets a refund.
   */
  static cancelOverdueAssignment = async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.user._id;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ status: 'failed', message: 'Invalid assignment ID' });
      }

      const assignment = await AssignmentModel.findById(id);
      if (!assignment) {
        return res.status(404).json({ status: 'failed', message: 'Assignment not found' });
      }

      // Only the student can cancel
      if (assignment.student.toString() !== userId.toString()) {
        return res.status(403).json({ status: 'failed', message: 'Only the student can cancel' });
      }

      if (assignment.status !== 'overdue') {
        return res.status(400).json({
          status: 'failed',
          message: 'Only overdue assignments can be cancelled with this action',
        });
      }

      // Check grace period — student must wait until grace period ends.
      // Assignments marked overdue without one get the standard grace period
      // counted from the deadline.
      const now = new Date();
      const gracePeriodEndsAt =
        assignment.gracePeriodEndsAt || computeGracePeriodEnd(assignment.deadline);
      if (now < gracePeriodEndsAt) {
        const remainingMs = gracePeriodEndsAt.getTime() - now.getTime();
        const remainingHours = Math.ceil(remainingMs / (60 * 60 * 1000));
        return res.status(400).json({
          status: 'failed',
          message: `Please wait ${remainingHours} more hour(s) before cancelling. The tutor has a grace period to submit.`,
        });
      }

      let finalAssignment = null;
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const transitioned = await AssignmentModel.findOneAndUpdate(
            { _id: id, status: 'overdue' },
            { $set: { status: 'cancelled', isActive: false } },
            { new: true, session }
          );

          if (!transitioned) {
            return;
          }

          if (transitioned.paymentStatus === 'paid' && transitioned.paymentAmount > 0) {
            const refundAmount = transitioned.paymentAmount;

            const debit = await UserModel.updateOne(
              { _id: transitioned.student, 'wallet.escrowBalance': { $gte: refundAmount } },
              {
                $inc: {
                  'wallet.escrowBalance': -refundAmount,
                  'wallet.availableBalance': refundAmount,
                },
              },
              { session }
            );

            if (debit.modifiedCount !== 1) {
              throw new Error('OVERDUE_REFUND_INSUFFICIENT_ESCROW');
            }

            await TransactionModel.create(
              [
                {
                  userId: transitioned.student,
                  type: 'refund',
                  amount: refundAmount,
                  status: 'completed',
                  relatedTo: { model: 'Assignment', id: transitioned._id },
                  metadata: {
                    reason: 'overdue_cancellation',
                    originalPaymentAmount: refundAmount,
                  },
                },
              ],
              { session }
            );

            await AssignmentModel.updateOne(
              { _id: transitioned._id },
              {
                $set: {
                  paymentStatus: 'refunded',
                  'paymentGateway.refundedAt': new Date(),
                  'paymentGateway.refundReference': `OVERDUE-CANCEL-${transitioned._id}`,
                },
              },
              { session }
            );
            transitioned.paymentStatus = 'refunded';
          }

          await ProposalModel.updateMany(
            { assignment: transitioned._id, status: 'pending' },
            { $set: { status: 'withdrawn' } },
            { session }
          );

          finalAssignment = transitioned;
        });
      } finally {
        session.endSession();
      }

      if (!finalAssignment) {
        return res.status(409).json({
          status: 'failed',
          message: 'Assignment is no longer overdue or was already cancelled',
        });
      }

      if (finalAssignment.assignedTutor) {
        const studentUser = await UserModel.findById(finalAssignment.student).select('name').lean();
        const notification = await NotificationModel.create({
          user: finalAssignment.assignedTutor,
          side: "tutor",
          type: 'assignment_cancelled_overdue',
          title: 'Assignment cancelled (overdue)',
          message: `${studentUser?.name || 'The student'} cancelled "${finalAssignment.title}" because it was overdue.`,
          link: '/user/assignments',
          data: { assignmentId: finalAssignment._id },
        });

        const socketManager = req.app.get('socketManager');
        if (socketManager) {
          socketManager.emitToUser(String(finalAssignment.assignedTutor), 'notification', {
            notification,
          });
        }

        await recalculateTutorDeliveryRate(finalAssignment.assignedTutor);
      }

      return res.status(200).json({
        status: 'success',
        message: 'Assignment cancelled and refund processed',
        data: finalAssignment,
      });
    } catch (error) {
      console.error('Cancel overdue assignment error:', error);
      return res.status(500).json({ status: 'failed', message: 'Unable to cancel assignment' });
    }
  };
}

export { verifyAndApplyAssignmentPayment as __verifyAndApplyAssignmentPaymentForTest };
export { releaseEscrowForCompletion as __releaseEscrowForCompletionForTest };
export default AssignmentController;
