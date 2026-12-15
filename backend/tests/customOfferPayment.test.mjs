// A custom offer is accepted only once the student has paid for it: Accept
// sends the student to payment, and the payment clearing accepts the offer.
// Declining an offer that was accepted but not paid puts the assignment back.
import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import UserModel from "../models/User.js";
import ChatModel from "../models/Chat.js";
import MessageModel from "../models/Message.js";
import AssignmentModel from "../models/Assignment.js";
import ProposalModel from "../models/Proposal.js";
import NotificationModel from "../models/Notification.js";
import TransactionModel from "../models/Transaction.js";
import PaymentInvoiceModel from "../models/PaymentInvoice.js";
import CustomOfferModel from "../models/CustomOffer.js";
import CustomOfferController from "../controllers/customOfferController.js";
import { __verifyAndApplyAssignmentPaymentForTest as verifyAndApply } from "../controllers/assignmentController.js";
import {
  completeOfferAfterPayment,
  OFFER_ACCEPTED_KIND,
} from "../utils/customOfferPayment.js";
import { PAYMENT_GREETING_KIND } from "../utils/assignmentChat.js";

// Writes to the database: runs only through `npm run test:db` (a throwaway
// in-memory MongoDB, RUN_DB_TESTS=1), never against a database elsewhere.
const isLocalDatabase = (url) => /^mongodb:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url);
const databaseUrl =
  process.env.RUN_DB_TESTS === "1" && isLocalDatabase(process.env.DATABASE_URL || "")
    ? process.env.DATABASE_URL
    : "";
const skip = !databaseUrl ? "Run npm run test:db to run the database tests" : false;

test.after(async () => {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});

const connect = async () => {
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(databaseUrl, { dbName: "aski-db" });
  }
};

const supportsTransactions = async () => {
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  return Boolean(hello?.setName || hello?.msg === "isdbgrid");
};

const fakeSocketManager = () => {
  const events = [];
  return {
    events,
    addUsersToChat: (chatId, userIds) => events.push({ type: "join", chatId: String(chatId), userIds }),
    sendToChat: (chatId, event, data) => events.push({ type: "chat", chatId: String(chatId), event, data }),
    emitToUser: (userId, event, data) => events.push({ type: "user", userId: String(userId), event, data }),
  };
};

const appWith = (socketManager) => ({
  get: (key) => (key === "socketManager" ? socketManager : undefined),
});

const call = async (handler, { user, params = {}, body = {}, app = appWith(null), authSide }) => {
  const res = { statusCode: 200 };
  res.status = (code) => ((res.statusCode = code), res);
  res.json = (payload) => ((res.body = payload), res);
  await handler({ params, body, user, app, authSide }, res);
  return res;
};

const inDays = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

const seed = async () => {
  const tag = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
  const student = await UserModel.create({
    name: `Rahim Student ${tag}`,
    email: `offer-student-${tag}@example.com`,
    password: "Password123!",
    roles: ["user"],
  });
  const tutor = await UserModel.create({
    name: `Karim Tutor ${tag}`,
    email: `offer-tutor-${tag}@example.com`,
    password: "Password123!",
    roles: ["user", "tutor"],
    onboardingStatus: "approved",
  });
  const otherTutor = await UserModel.create({
    name: `Other Tutor ${tag}`,
    email: `offer-other-${tag}@example.com`,
    password: "Password123!",
    roles: ["user", "tutor"],
    onboardingStatus: "approved",
  });
  const chat = await ChatModel.create({
    name: "Offer chat",
    type: "direct",
    createdBy: student._id,
    participants: [{ user: student._id }, { user: tutor._id }],
  });
  await MessageModel.create({ chat: chat._id, sender: student._id, content: "Hi, can you help?", type: "text" });
  const studentUser = { _id: student._id, name: student.name, email: student.email, roles: ["user"] };
  const tutorUser = {
    _id: tutor._id,
    name: tutor.name,
    roles: ["user", "tutor"],
    onboardingStatus: "approved",
    status: "active",
  };
  return { tag, student, tutor, otherTutor, chat, studentUser, tutorUser };
};

const cleanup = async ({ student, tutor, otherTutor, chat }) => {
  const users = [student?._id, tutor?._id, otherTutor?._id].filter(Boolean);
  const assignments = await AssignmentModel.find({ student: student?._id }).select("_id").lean();
  const assignmentIds = assignments.map((a) => a._id);
  const chats = await ChatModel.find({ "participants.user": { $in: users } }).select("_id").lean();
  const chatIds = [...chats.map((c) => c._id), chat?._id].filter(Boolean);
  await MessageModel.deleteMany({ chat: { $in: chatIds } });
  await ChatModel.deleteMany({ _id: { $in: chatIds } });
  await CustomOfferModel.deleteMany({ conversation: { $in: chatIds } });
  await NotificationModel.deleteMany({ user: { $in: users } });
  await ProposalModel.deleteMany({ assignment: { $in: assignmentIds } });
  await TransactionModel.deleteMany({ "relatedTo.id": { $in: assignmentIds } });
  await PaymentInvoiceModel.deleteMany({ "relatedTo.id": { $in: assignmentIds } });
  await AssignmentModel.deleteMany({ _id: { $in: assignmentIds } });
  await UserModel.deleteMany({ _id: { $in: users } });
};

const sendOffer = async (ctx, overrides = {}, socket = null) =>
  call(CustomOfferController.createOffer, {
    user: ctx.tutorUser,
    app: appWith(socket),
    body: {
      conversationId: String(ctx.chat._id),
      title: `Statistics project ${ctx.tag}`,
      description: "Regression analysis with a short report",
      proposedBudget: 1200,
      proposedDeadline: inDays(5).toISOString(),
      message: "I can start today.",
      ...overrides,
    },
  });

const offerMessage = (chatId) => MessageModel.findOne({ chat: chatId, type: "offer" }).sort({ createdAt: -1 }).lean();

const pay = (assignmentId, amount, socket, invoiceId) =>
  verifyAndApply({
    invoiceId,
    source: "test",
    app: appWith(socket),
    deps: {
      emitPaymentNotificationFn: async () => {},
      verifyPaymentFn: async (id) => ({
        status: "COMPLETED",
        amount,
        transaction_id: `TXN-${id}`,
        payment_method: "bkash",
        metadata: { assignmentId: String(assignmentId) },
      }),
    },
  });

test("the offer card names its student, so the Accept buttons show without a reload", { skip }, async () => {
  await connect();
  const ctx = await seed();
  const socket = fakeSocketManager();
  try {
    const res = await sendOffer(ctx, {}, socket);
    assert.equal(res.statusCode, 201, JSON.stringify(res.body));

    const card = await offerMessage(ctx.chat._id);
    assert.equal(card.meta.student, String(ctx.student._id));
    assert.equal(card.meta.tutor, String(ctx.tutor._id));
    assert.equal(card.meta.status, "pending");

    const live = socket.events.find((e) => e.event === "new_message");
    assert.ok(live, "the card is sent live");
    assert.equal(live.data.message.meta.student, String(ctx.student._id));
  } finally {
    await cleanup(ctx);
  }
});

test("Accept sends the student to payment; the offer is accepted only when the payment clears", { skip }, async (t) => {
  await connect();
  if (!(await supportsTransactions())) {
    t.skip("Payment verification needs a MongoDB replica set");
    return;
  }
  const ctx = await seed();
  const socket = fakeSocketManager();
  try {
    assert.equal((await sendOffer(ctx)).statusCode, 201);
    const offer = await CustomOfferModel.findOne({ conversation: ctx.chat._id }).lean();

    // Another tutor's open proposal on the same assignment.
    const otherProposal = await ProposalModel.create({
      assignment: offer.assignment,
      tutor: ctx.otherTutor._id,
      student: ctx.student._id,
      title: "Me too",
      description: "I can also do it",
      proposedPrice: 900,
      estimatedDeliveryTime: 24,
    });

    // The tutor cannot accept their own offer.
    const byTutor = await call(CustomOfferController.acceptOffer, {
      user: ctx.tutorUser,
      params: { offerId: String(offer._id) },
    });
    assert.equal(byTutor.statusCode, 403);

    const accepted = await call(CustomOfferController.acceptOffer, {
      user: ctx.studentUser,
      params: { offerId: String(offer._id) },
      app: appWith(socket),
    });
    assert.equal(accepted.statusCode, 200, JSON.stringify(accepted.body));
    assert.equal(accepted.body.data.status, "awaiting_payment");
    assert.equal(String(accepted.body.data.assignmentId), String(offer.assignment));

    // Not accepted yet: waiting for payment, nothing posted, nobody closed out.
    const waiting = await CustomOfferModel.findById(offer._id).lean();
    assert.equal(waiting.status, "awaiting_payment");
    assert.equal((await offerMessage(ctx.chat._id)).meta.status, "awaiting_payment");
    assert.equal(await MessageModel.countDocuments({ chat: ctx.chat._id, type: "text", content: /accepted/i }), 0);
    assert.equal((await ProposalModel.findById(otherProposal._id).lean()).status, "pending");
    assert.ok(
      socket.events.some((e) => e.event === "message_edited" && e.data.message.meta.status === "awaiting_payment"),
      "the tutor's card changes live"
    );

    // The assignment carries the offer's terms, so checkout charges them.
    const staged = await AssignmentModel.findById(offer.assignment).lean();
    assert.equal(String(staged.assignedTutor), String(ctx.tutor._id));
    assert.equal(staged.agreedPrice, 1200);
    assert.equal(staged.status, "proposal_accepted");
    assert.equal(staged.paymentStatus, "pending");

    // Pressing Accept again (back from the payment page) gives the same assignment.
    const again = await call(CustomOfferController.acceptOffer, {
      user: ctx.studentUser,
      params: { offerId: String(offer._id) },
    });
    assert.equal(again.statusCode, 200);
    assert.equal(String(again.body.data.assignmentId), String(offer.assignment));

    // The tutor cannot send a second offer meanwhile.
    const second = await sendOffer(ctx, { title: "Another job" });
    assert.equal(second.statusCode, 400);

    // The payment clears.
    const paySocket = fakeSocketManager();
    const result = await pay(offer.assignment, 1200, paySocket, `INV-OFFER-${ctx.tag}`);
    assert.equal(result.didTransitionToPaid, true);

    const done = await CustomOfferModel.findById(offer._id).lean();
    assert.equal(done.status, "accepted");
    assert.ok(done.paidAt);
    const card = await offerMessage(ctx.chat._id);
    assert.equal(card.meta.status, "accepted");
    assert.ok(card.meta.paidAt);

    // The after-payment message comes from Aski as a "system" message.
    const texts = await MessageModel.find({ chat: ctx.chat._id, type: { $in: ["text", "system"] } })
      .sort({ createdAt: 1, _id: 1 })
      .lean();
    const acceptedIndex = texts.findIndex((m) => m.meta?.kind === OFFER_ACCEPTED_KIND);
    const greetingIndex = texts.findIndex((m) => m.meta?.kind === PAYMENT_GREETING_KIND);
    assert.ok(acceptedIndex > 0, "an accepted message is posted");
    assert.equal(String(texts[acceptedIndex].sender), String(ctx.student._id));
    assert.equal(texts[acceptedIndex].meta.automatic, true);
    assert.ok(greetingIndex > acceptedIndex, "the after-payment message follows in the same chat");

    assert.equal((await ProposalModel.findById(otherProposal._id).lean()).status, "rejected");
    const own = await ProposalModel.findOne({ conversation: ctx.chat._id, tutor: ctx.tutor._id }).lean();
    assert.equal(own.status, "accepted");

    const assignment = await AssignmentModel.findById(offer.assignment).lean();
    assert.equal(assignment.paymentStatus, "paid");
    assert.equal(assignment.status, "in_progress");
    assert.equal(String(assignment.chatId), String(ctx.chat._id));

    assert.ok(paySocket.events.some((e) => e.event === "message_edited" && e.data.message.meta.status === "accepted"));

    // Running it again (redirect and webhook both arrive) posts nothing new.
    const count = await MessageModel.countDocuments({ chat: ctx.chat._id });
    assert.equal(await completeOfferAfterPayment({ assignment, app: appWith(null) }), null);
    assert.equal(await MessageModel.countDocuments({ chat: ctx.chat._id }), count);

    // The chat has no open offer now, so the tutor may send a new one.
    const active = await call(CustomOfferController.getActiveOffer, {
      user: ctx.tutorUser,
      params: { chatId: String(ctx.chat._id) },
    });
    assert.equal(active.body.data, null);
  } finally {
    await cleanup(ctx);
  }
});

test("declining after Accept, without paying, puts the assignment back", { skip }, async () => {
  await connect();
  const ctx = await seed();
  try {
    assert.equal((await sendOffer(ctx)).statusCode, 201);
    const offer = await CustomOfferModel.findOne({ conversation: ctx.chat._id }).lean();
    const before = await AssignmentModel.findById(offer.assignment).lean();
    assert.equal(before.status, "draft");

    await call(CustomOfferController.acceptOffer, {
      user: ctx.studentUser,
      params: { offerId: String(offer._id) },
    });
    // A checkout was started and left.
    await TransactionModel.create({
      userId: ctx.student._id,
      type: "escrow_hold",
      amount: 1200,
      status: "pending",
      relatedTo: { model: "Assignment", id: offer.assignment },
      metadata: { invoiceId: `INV-LEFT-${ctx.tag}` },
      gatewayId: `INV-LEFT-${ctx.tag}`,
    });

    const declined = await call(CustomOfferController.declineOffer, {
      user: ctx.studentUser,
      params: { offerId: String(offer._id) },
    });
    assert.equal(declined.statusCode, 200, JSON.stringify(declined.body));

    const after = await AssignmentModel.findById(offer.assignment).lean();
    assert.equal(after.status, "draft");
    assert.equal(after.assignedTutor, undefined, "no tutor any more");
    assert.equal(after.agreedPrice, undefined, "nothing to pay");
    assert.equal(after.paymentStatus, "pending");

    assert.equal(await CustomOfferModel.countDocuments({ _id: offer._id }), 0);
    assert.equal((await offerMessage(ctx.chat._id)).meta.status, "declined");
    const ledger = await TransactionModel.findOne({ "relatedTo.id": offer.assignment }).lean();
    assert.equal(ledger.status, "cancelled");
  } finally {
    await cleanup(ctx);
  }
});

test("declining new terms for an assigned job keeps the earlier terms", { skip }, async () => {
  await connect();
  const ctx = await seed();
  try {
    const job = await AssignmentModel.create({
      title: `Essay ${ctx.tag}`,
      description: "1500 words",
      subject: "English",
      deadline: inDays(3),
      student: ctx.student._id,
      assignedTutor: ctx.tutor._id,
      status: "proposal_accepted",
      paymentStatus: "pending",
      agreedPrice: 800,
      paymentAmount: 800,
      budget: 800,
      estimatedCost: 800,
    });

    const res = await sendOffer(ctx, { assignmentId: String(job._id), title: job.title, proposedBudget: 1000 });
    assert.equal(res.statusCode, 201, JSON.stringify(res.body));
    const offer = await CustomOfferModel.findOne({ conversation: ctx.chat._id }).lean();
    assert.equal(String(offer.assignment), String(job._id));

    await call(CustomOfferController.acceptOffer, { user: ctx.studentUser, params: { offerId: String(offer._id) } });
    assert.equal((await AssignmentModel.findById(job._id).lean()).agreedPrice, 1000);

    await call(CustomOfferController.declineOffer, { user: ctx.studentUser, params: { offerId: String(offer._id) } });
    const after = await AssignmentModel.findById(job._id).lean();
    assert.equal(after.agreedPrice, 800);
    assert.equal(after.budget, 800);
    assert.equal(String(after.assignedTutor), String(ctx.tutor._id), "still the same tutor");
    assert.equal(after.status, "proposal_accepted");
  } finally {
    await cleanup(ctx);
  }
});

test("a new offer with its own title is a new assignment, not the chat's earlier one", { skip }, async () => {
  await connect();
  const ctx = await seed();
  try {
    assert.equal((await sendOffer(ctx, { title: `First ${ctx.tag}` })).statusCode, 201);
    const first = await CustomOfferModel.findOne({ conversation: ctx.chat._id }).lean();
    await call(CustomOfferController.declineOffer, { user: ctx.studentUser, params: { offerId: String(first._id) } });

    assert.equal((await sendOffer(ctx, { title: `Second ${ctx.tag}`, proposedBudget: 500 })).statusCode, 201);
    const second = await CustomOfferModel.findOne({ conversation: ctx.chat._id }).lean();
    assert.notEqual(String(second.assignment), String(first.assignment));
    const firstAssignment = await AssignmentModel.findById(first.assignment).lean();
    assert.equal(firstAssignment.title, `First ${ctx.tag}`, "the earlier assignment is untouched");
  } finally {
    await cleanup(ctx);
  }
});

test("an unanswered offer past its expiry is marked expired on its card", { skip }, async () => {
  await connect();
  const ctx = await seed();
  try {
    assert.equal((await sendOffer(ctx)).statusCode, 201);
    const offer = await CustomOfferModel.findOne({ conversation: ctx.chat._id });
    offer.expiresAt = new Date(Date.now() - 60 * 1000);
    await offer.save();

    const active = await call(CustomOfferController.getActiveOffer, {
      user: ctx.studentUser,
      params: { chatId: String(ctx.chat._id) },
    });
    assert.equal(active.body.data, null);
    assert.equal((await offerMessage(ctx.chat._id)).meta.status, "expired");

    const late = await call(CustomOfferController.acceptOffer, {
      user: ctx.studentUser,
      params: { offerId: String(offer._id) },
    });
    assert.equal(late.statusCode, 404);
  } finally {
    await cleanup(ctx);
  }
});
