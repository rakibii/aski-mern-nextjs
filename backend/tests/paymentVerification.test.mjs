// Regression tests for the payment fixes (C1, C3, M11), run against an
// in-memory store so they need no database.
import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import AssignmentController, {
  __verifyAndApplyAssignmentPaymentForTest as verifyAndApply,
} from "../controllers/assignmentController.js";
import AssignmentModel from "../models/Assignment.js";
import TransactionModel from "../models/Transaction.js";
import { createFakeModel, fakeMongoose } from "./helpers/fakeStore.mjs";

const objectId = () => new mongoose.Types.ObjectId();

// One assignment with an agreed price, its student, and the stores the
// verification code writes to.
const setupPayment = ({
  agreedPrice = 1000,
  status = "proposal_accepted",
  paymentStatus = "pending",
  isActive = true,
  escrowBalance = 0,
  openChatError = null,
} = {}) => {
  const Assignment = createFakeModel({ name: "assignments" });
  const User = createFakeModel({ name: "users" });
  const Transaction = createFakeModel({ name: "transactions" });
  const Invoice = createFakeModel({ name: "paymentinvoices", unique: ["invoiceId"] });

  const student = User.insert({ wallet: { escrowBalance } });
  const assignment = Assignment.insert({
    student: student._id,
    assignedTutor: objectId(),
    status,
    paymentStatus,
    isActive,
    agreedPrice,
    paymentAmount: agreedPrice,
    paymentGateway: {},
  });

  const notified = [];
  const chatsOpened = [];
  const gateway = { status: "COMPLETED", amount: agreedPrice };

  const verify = (invoiceId) =>
    verifyAndApply({
      invoiceId,
      source: "test",
      deps: {
        AssignmentModel: Assignment,
        UserModel: User,
        TransactionModel: Transaction,
        PaymentInvoiceModel: Invoice,
        mongoose: fakeMongoose,
        verifyPaymentFn: async (id) => ({
          status: gateway.status,
          amount: gateway.amount,
          transaction_id: `TXN-${id}`,
          payment_method: "bkash",
          metadata: { assignmentId: String(assignment._id) },
        }),
        emitPaymentNotificationFn: async () => notified.push("paid"),
        notifyUnappliedPaymentFn: async ({ reason }) => notified.push(reason),
        completeOfferAfterPaymentFn: async () => null,
        openChatAfterPaymentFn: async ({ assignment: paid }) => {
          if (openChatError) throw openChatError;
          chatsOpened.push(String(paid._id));
          return "chat-1";
        },
      },
    });

  return { Assignment, User, Transaction, Invoice, student, assignment, gateway, notified, chatsOpened, verify };
};

const escrowOf = (User, student) => Number(User.get(student._id).wallet.escrowBalance || 0);

test("C1: a payment of less than the agreed price is not applied and is flagged for refund", async () => {
  const ctx = setupPayment({ agreedPrice: 1000 });
  ctx.gateway.amount = 1;

  const result = await ctx.verify("INV-SHORT");

  assert.equal(result.didTransitionToPaid, false);
  assert.equal(result.unappliedReason, "amount_mismatch");
  assert.equal(result.paymentState, "amount_mismatch");
  const assignment = ctx.Assignment.get(ctx.assignment._id);
  assert.equal(assignment.paymentStatus, "pending", "work must not start on a short payment");
  assert.equal(assignment.status, "proposal_accepted");
  assert.equal(escrowOf(ctx.User, ctx.student), 0, "no escrow is credited");

  const ledger = ctx.Transaction.docs.filter((row) => row.type === "escrow_hold");
  assert.equal(ledger.length, 1);
  assert.equal(ledger[0].status, "failed");
  assert.equal(ledger[0].metadata.refundRequired, true);
  assert.equal(ledger[0].metadata.expectedAmount, 1000);
  assert.equal(ledger[0].metadata.paidAmount, 1);
  assert.equal(ctx.Invoice.docs.length, 1, "the invoice is recorded so it is never processed again");
  assert.deepEqual(ctx.notified, ["amount_mismatch"]);
});

test("C1: the agreed price is charged even if a checkout row recorded another amount", async () => {
  const ctx = setupPayment({ agreedPrice: 1000 });
  // A ledger row left by an old checkout that took the amount from the browser.
  ctx.Transaction.insert({
    userId: ctx.student._id,
    type: "escrow_hold",
    amount: 1,
    status: "pending",
    gatewayId: "INV-OK",
    relatedTo: { model: "Assignment", id: ctx.assignment._id },
    metadata: { invoiceId: "INV-OK" },
  });

  const result = await ctx.verify("INV-OK");

  assert.equal(result.didTransitionToPaid, true);
  const assignment = ctx.Assignment.get(ctx.assignment._id);
  assert.equal(assignment.paymentStatus, "paid");
  assert.equal(assignment.status, "in_progress");
  assert.equal(escrowOf(ctx.User, ctx.student), 1000);
  const ledger = ctx.Transaction.docs.filter((row) => row.type === "escrow_hold");
  assert.equal(ledger.length, 1);
  assert.equal(ledger[0].status, "completed");
  assert.equal(ledger[0].amount, 1000, "the ledger shows the agreed price");
  assert.deepEqual(ctx.notified, ["paid"]);
});

test("C3: an invoice credits escrow once, even after the payment was refunded", async () => {
  const ctx = setupPayment({ agreedPrice: 800 });

  const first = await ctx.verify("INV-ONCE");
  assert.equal(first.didTransitionToPaid, true);
  assert.equal(escrowOf(ctx.User, ctx.student), 800);

  // An admin refunds the job: escrow goes back to the student.
  await ctx.Assignment.updateOne(
    { _id: ctx.assignment._id },
    { $set: { paymentStatus: "refunded", status: "cancelled" } }
  );
  await ctx.User.updateOne({ _id: ctx.student._id }, { $set: { "wallet.escrowBalance": 0 } });

  // Anyone can call the public verify URL with the old invoice again.
  const replay = await ctx.verify("INV-ONCE");
  assert.equal(replay.didTransitionToPaid, false);
  assert.equal(replay.invoiceAlreadyUsed, true);
  assert.equal(escrowOf(ctx.User, ctx.student), 0, "escrow is not credited a second time");
  assert.equal(ctx.Assignment.get(ctx.assignment._id).paymentStatus, "refunded");
});

test("C3: a refunded assignment is never paid again, even for an invoice that was never recorded", async () => {
  // Invoices from before the registry existed are not in it.
  const ctx = setupPayment({ agreedPrice: 500, paymentStatus: "refunded", status: "cancelled" });

  const result = await ctx.verify("INV-OLD");

  assert.equal(result.didTransitionToPaid, false);
  assert.equal(result.unappliedReason, "not_payable");
  assert.equal(escrowOf(ctx.User, ctx.student), 0);
  assert.equal(ctx.Assignment.get(ctx.assignment._id).paymentStatus, "refunded");
  assert.deepEqual(ctx.notified, ["not_payable"]);
});

test("C3: a payment that arrives after the job was cancelled is recorded for a refund, not applied", async () => {
  const ctx = setupPayment({ agreedPrice: 700, isActive: false, status: "cancelled" });

  const result = await ctx.verify("INV-LATE");

  assert.equal(result.didTransitionToPaid, false);
  assert.equal(result.unappliedReason, "not_payable");
  assert.equal(escrowOf(ctx.User, ctx.student), 0);
  const ledger = ctx.Transaction.docs.find((row) => row.gatewayId === "INV-LATE");
  assert.ok(ledger, "the payment is kept on the ledger");
  assert.equal(ledger.metadata.refundRequired, true);
});

test("M11: verifying an old checkout's invoice never overwrites another checkout's ledger row", async () => {
  const ctx = setupPayment({ agreedPrice: 600 });
  // Two checkouts were started; the second one is the newest.
  ctx.Transaction.insert({
    type: "escrow_hold",
    amount: 600,
    status: "pending",
    gatewayId: "INV-FIRST",
    relatedTo: { model: "Assignment", id: ctx.assignment._id },
    metadata: { invoiceId: "INV-FIRST" },
    createdAt: new Date(Date.now() - 60_000),
  });
  ctx.Transaction.insert({
    type: "escrow_hold",
    amount: 600,
    status: "pending",
    gatewayId: "INV-SECOND",
    relatedTo: { model: "Assignment", id: ctx.assignment._id },
    metadata: { invoiceId: "INV-SECOND" },
    createdAt: new Date(),
  });

  ctx.gateway.status = "PENDING";
  await ctx.verify("INV-FIRST");

  const second = ctx.Transaction.docs.find((row) => row.gatewayId === "INV-SECOND");
  assert.equal(second.status, "pending");
  assert.equal(second.metadata.invoiceId, "INV-SECOND", "the newest row keeps its own invoice");
});

test("C1: checkout charges the agreed price, never the amount sent by the browser", async (t) => {
  const previousMockMode = process.env.UDDOKTAPAY_MOCK_MODE;
  process.env.UDDOKTAPAY_MOCK_MODE = "true";
  t.after(() => {
    if (previousMockMode === undefined) delete process.env.UDDOKTAPAY_MOCK_MODE;
    else process.env.UDDOKTAPAY_MOCK_MODE = previousMockMode;
  });

  const studentId = objectId();
  const assignmentId = objectId();
  const doc = {
    _id: assignmentId,
    student: studentId,
    assignedTutor: objectId(),
    status: "proposal_accepted",
    paymentStatus: "pending",
    isActive: true,
    agreedPrice: 1000,
    paymentAmount: 1000,
    paymentGateway: {},
  };
  t.mock.method(AssignmentModel, "findById", async () => doc);
  const recorded = [];
  t.mock.method(AssignmentModel, "updateOne", async (filter, update) => {
    recorded.push({ filter, update });
    return { matchedCount: 1 };
  });
  t.mock.method(TransactionModel, "findOne", async () => null);
  const ledger = [];
  t.mock.method(TransactionModel, "create", async (row) => {
    ledger.push(row);
    return row;
  });

  const req = {
    params: { id: String(assignmentId) },
    body: { amount: 1, method: "bkash" },
    user: { _id: studentId, name: "Student", email: "student@example.com" },
    headers: {},
    protocol: "http",
    get: () => "localhost:8000",
  };
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };

  await AssignmentController.processPayment(req, res);

  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(ledger.length, 1);
  assert.equal(ledger[0].amount, 1000, "the ledger row holds the agreed price");
  assert.equal(recorded[0].update.$set.paymentAmount, 1000);
  assert.deepEqual(recorded[0].filter.paymentStatus, "pending", "only a pending payment is updated");
  assert.match(
    recorded[0].update.$set.paymentGateway.metadata.cancelToken,
    /^[a-f0-9]{48}$/,
    "each checkout gets its own cancel token (C4)"
  );
});

test("a cleared payment opens the student and tutor's chat, once", async () => {
  const ctx = setupPayment({ agreedPrice: 900 });

  const result = await ctx.verify("INV-CHAT");
  assert.equal(result.didTransitionToPaid, true);
  assert.deepEqual(ctx.chatsOpened, [String(ctx.assignment._id)]);
  assert.equal(result.assignment.chatId, "chat-1");

  const replay = await ctx.verify("INV-CHAT");
  assert.equal(replay.didTransitionToPaid, false);
  assert.equal(ctx.chatsOpened.length, 1, "a replayed invoice opens nothing");
});

test("no chat is opened when the payment is not applied", async () => {
  const ctx = setupPayment({ agreedPrice: 900 });
  ctx.gateway.amount = 10;

  const result = await ctx.verify("INV-SHORT-CHAT");
  assert.equal(result.didTransitionToPaid, false);
  assert.deepEqual(ctx.chatsOpened, []);
});

test("a problem opening the chat never fails the payment", async () => {
  const ctx = setupPayment({ agreedPrice: 900, openChatError: new Error("chat store down") });

  const result = await ctx.verify("INV-CHAT-ERR");
  assert.equal(result.didTransitionToPaid, true);
  assert.equal(ctx.Assignment.get(ctx.assignment._id).paymentStatus, "paid");
  assert.equal(escrowOf(ctx.User, ctx.student), 900);
  assert.deepEqual(ctx.notified, ["paid"], "the tutor is still told about the payment");
});
