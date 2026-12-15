// The student and tutor of an assignment get their chat only once the
// student's payment clears: no chat is opened when a proposal is accepted,
// and paying opens one with an automatic greeting from the tutor.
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
import ProposalController from "../controllers/proposalController.js";
import { __verifyAndApplyAssignmentPaymentForTest as verifyAndApply } from "../controllers/assignmentController.js";
import {
  openChatAfterPayment,
  buildPaymentGreeting,
  PAYMENT_GREETING_KIND,
} from "../utils/assignmentChat.js";
import { canTutorSendMessage } from "../utils/chatGate.js";

// These tests write to the database, so they run only through
// `npm run test:db`, which starts a throwaway in-memory MongoDB and sets
// RUN_DB_TESTS=1. Without it they are skipped, even when a config module
// loads DATABASE_URL from backend/.env (which points at the real database),
// and they never run against a database that isn't on this machine.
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

// A socket manager that records what would have been sent live.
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

const seed = async ({ paymentStatus = "pending", status = "proposal_accepted", withTutor = true } = {}) => {
  const tag = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
  const student = await UserModel.create({
    name: `Rahim Student ${tag}`,
    email: `chat-pay-student-${tag}@example.com`,
    password: "Password123!",
    roles: ["user"],
  });
  const tutor = await UserModel.create({
    name: `Karim Tutor ${tag}`,
    email: `chat-pay-tutor-${tag}@example.com`,
    password: "Password123!",
    roles: ["user", "tutor"],
  });
  const assignment = await AssignmentModel.create({
    title: `Calculus homework ${tag}`,
    description: "Integration test for the chat that opens after payment",
    subject: "Mathematics",
    deadline: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
    student: student._id,
    assignedTutor: withTutor ? tutor._id : undefined,
    status,
    paymentStatus,
    agreedPrice: 1500,
    paymentAmount: 1500,
    budget: 1500,
    estimatedCost: 1500,
  });
  return { tag, student, tutor, assignment };
};

const cleanup = async ({ student, tutor, assignment }) => {
  const users = [student?._id, tutor?._id].filter(Boolean);
  const chats = await ChatModel.find({ "participants.user": { $in: users } }).select("_id").lean();
  const chatIds = chats.map((chat) => chat._id);
  await MessageModel.deleteMany({ chat: { $in: chatIds } });
  await ChatModel.deleteMany({ _id: { $in: chatIds } });
  await NotificationModel.deleteMany({ user: { $in: users } });
  if (assignment) {
    await ProposalModel.deleteMany({ assignment: assignment._id });
    await TransactionModel.deleteMany({ "relatedTo.id": assignment._id });
    await PaymentInvoiceModel.deleteMany({ "relatedTo.id": assignment._id });
    await AssignmentModel.deleteOne({ _id: assignment._id });
  }
  await UserModel.deleteMany({ _id: { $in: users } });
};

const chatsOfPair = (a, b) =>
  ChatModel.find({ "participants.user": { $all: [a, b] }, isActive: true }).lean();

test("the greeting thanks the student and says the tutor has started", () => {
  const text = buildPaymentGreeting({ studentName: "Rahim Uddin", assignmentTitle: "Physics lab report" });
  assert.match(text, /^Hi Rahim!/);
  assert.match(text, /Thanks for your payment for "Physics lab report"/);
  assert.match(text, /I've started working on your assignment/);
  assert.match(buildPaymentGreeting({}), /^Hi! Thanks for your payment\./);
  const long = buildPaymentGreeting({ studentName: "A", assignmentTitle: "x".repeat(200) });
  assert.ok(long.includes(`"${"x".repeat(77)}..."`), "long titles are shortened");
});

test("accepting a proposal does not open a chat any more", { skip }, async () => {
  await connect();
  const ctx = await seed({ status: "proposal_received", withTutor: false });
  try {
    const proposal = await ProposalModel.create({
      assignment: ctx.assignment._id,
      tutor: ctx.tutor._id,
      student: ctx.student._id,
      title: "I can help",
      description: "Step by step solutions",
      proposedPrice: 1500,
      estimatedDeliveryTime: 24,
    });

    const res = { statusCode: 200 };
    res.status = (code) => ((res.statusCode = code), res);
    res.json = (body) => ((res.body = body), res);
    await ProposalController.acceptProposal(
      {
        params: { proposalId: String(proposal._id) },
        body: {},
        user: { _id: ctx.student._id, name: ctx.student.name, roles: ["user"] },
        app: appWith(null),
      },
      res
    );

    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    const assignment = await AssignmentModel.findById(ctx.assignment._id).lean();
    assert.equal(assignment.status, "proposal_accepted");
    assert.equal(String(assignment.assignedTutor), String(ctx.tutor._id));
    assert.equal(assignment.chatId, undefined, "no chat is linked before payment");
    assert.equal((await chatsOfPair(ctx.student._id, ctx.tutor._id)).length, 0, "no chat before payment");
    const accepted = await ProposalModel.findById(proposal._id).lean();
    assert.equal(accepted.status, "accepted");
    assert.equal(accepted.conversation, undefined);
  } finally {
    await cleanup(ctx);
  }
});

test("paying opens the chat with a greeting from the tutor", { skip }, async (t) => {
  await connect();
  if (!(await supportsTransactions())) {
    t.skip("Payment verification needs a MongoDB replica set");
    return;
  }
  const ctx = await seed();
  const socket = fakeSocketManager();
  try {
    const result = await verifyAndApply({
      invoiceId: `INV-CHAT-${ctx.tag}`,
      source: "test",
      app: appWith(socket),
      deps: {
        emitPaymentNotificationFn: async () => {},
        verifyPaymentFn: async (id) => ({
          status: "COMPLETED",
          amount: 1500,
          transaction_id: `TXN-${id}`,
          payment_method: "bkash",
          metadata: { assignmentId: String(ctx.assignment._id) },
        }),
      },
    });
    assert.equal(result.didTransitionToPaid, true);

    const chats = await chatsOfPair(ctx.student._id, ctx.tutor._id);
    assert.equal(chats.length, 1, "one chat for the pair");
    const chat = chats[0];
    assert.equal(chat.type, "direct");
    assert.equal(String(result.assignment.chatId), String(chat._id));

    const assignment = await AssignmentModel.findById(ctx.assignment._id).lean();
    assert.equal(assignment.paymentStatus, "paid");
    assert.equal(assignment.status, "in_progress");
    assert.equal(String(assignment.chatId), String(chat._id), "the chat is linked to the assignment");

    const messages = await MessageModel.find({ chat: chat._id }).lean();
    assert.equal(messages.length, 1);
    const [greeting] = messages;
    assert.equal(String(greeting.sender), String(ctx.tutor._id), "sent from the tutor's side");
    assert.equal(greeting.meta.kind, PAYMENT_GREETING_KIND);
    assert.equal(greeting.meta.automatic, true);
    assert.match(greeting.content, /^Hi Rahim!/);
    assert.ok(greeting.content.includes(`Thanks for your payment for "Calculus homework ${ctx.tag}"`));
    assert.equal(String(chat.lastMessage), String(greeting._id), "the greeting is the chat preview");

    const bell = await NotificationModel.findOne({ user: ctx.student._id, type: "new_message" }).lean();
    assert.ok(bell, "the student is notified of the greeting");
    assert.equal(bell.side, "student");
    assert.equal(bell.data.chatId, String(chat._id));

    const join = socket.events.find((e) => e.type === "join");
    assert.deepEqual(join.userIds.map(String).sort(), [String(ctx.student._id), String(ctx.tutor._id)].sort());
    assert.ok(socket.events.some((e) => e.type === "chat" && e.event === "new_message"));
    const updated = socket.events.filter((e) => e.type === "user" && e.event === "chat_updated");
    assert.equal(updated.length, 2, "both chat lists refresh");
    assert.equal(updated[0].data.type, "chat_created");

    // The tutor may write in it straight away, without waiting for the student.
    const gate = await canTutorSendMessage(chat, { _id: ctx.tutor._id, roles: ["user", "tutor"] }, ["user", "tutor"]);
    assert.equal(gate.allowed, true);

    // Running it again (for example a repeated callback) sends nothing new.
    const again = await openChatAfterPayment({ assignment, app: appWith(fakeSocketManager()) });
    assert.equal(again, String(chat._id));
    assert.equal(await MessageModel.countDocuments({ chat: chat._id }), 1, "the greeting is sent once");
  } finally {
    await cleanup(ctx);
  }
});

test("the pair's existing chat is reused and comes back if it was deleted", { skip }, async () => {
  await connect();
  const ctx = await seed({ paymentStatus: "paid", status: "in_progress" });
  try {
    const existing = await ChatModel.create({
      name: "Earlier chat",
      type: "direct",
      createdBy: ctx.student._id,
      participants: [{ user: ctx.student._id }, { user: ctx.tutor._id }],
      hiddenFor: [ctx.student._id],
    });
    await MessageModel.create({ chat: existing._id, sender: ctx.student._id, content: "Hello", type: "text" });

    const chatId = await openChatAfterPayment({ assignment: ctx.assignment.toObject(), app: appWith(null) });

    assert.equal(chatId, String(existing._id));
    assert.equal((await chatsOfPair(ctx.student._id, ctx.tutor._id)).length, 1, "no second chat");
    const chat = await ChatModel.findById(existing._id).lean();
    assert.ok(!chat.hiddenFor || chat.hiddenFor.length === 0, "the chat is back in the student's inbox");
    assert.equal(await MessageModel.countDocuments({ chat: existing._id }), 2);
    const assignment = await AssignmentModel.findById(ctx.assignment._id).lean();
    assert.equal(String(assignment.chatId), String(existing._id));
  } finally {
    await cleanup(ctx);
  }
});

test("no chat is opened for unpaid work or work without a tutor", { skip }, async () => {
  await connect();
  const unpaid = await seed({ paymentStatus: "pending" });
  const noTutor = await seed({ paymentStatus: "paid", status: "in_progress", withTutor: false });
  try {
    assert.equal(await openChatAfterPayment({ assignment: unpaid.assignment.toObject() }), null);
    assert.equal(await openChatAfterPayment({ assignment: noTutor.assignment.toObject() }), null);
    assert.equal((await chatsOfPair(unpaid.student._id, unpaid.tutor._id)).length, 0);
    assert.equal((await chatsOfPair(noTutor.student._id, noTutor.tutor._id)).length, 0);
  } finally {
    await cleanup(unpaid);
    await cleanup(noTutor);
  }
});

test("a tutor still waits for the student in a chat linked to unpaid work", { skip }, async () => {
  await connect();
  const ctx = await seed({ paymentStatus: "pending" });
  try {
    const chat = await ChatModel.create({
      name: "Unpaid chat",
      type: "direct",
      createdBy: ctx.student._id,
      participants: [{ user: ctx.student._id }, { user: ctx.tutor._id }],
    });
    await AssignmentModel.updateOne({ _id: ctx.assignment._id }, { $set: { chatId: chat._id } });

    const gate = await canTutorSendMessage(chat.toObject(), { _id: ctx.tutor._id }, ["user", "tutor"]);
    assert.equal(gate.allowed, false);
    assert.equal(gate.reason, "Wait for the student to start the conversation");
  } finally {
    await cleanup(ctx);
  }
});
