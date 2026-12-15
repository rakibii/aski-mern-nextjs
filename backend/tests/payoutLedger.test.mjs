// Paying a tutor with a platform fee writes two ledger rows (the tutor's
// escrow_release and the platform_fee) in one transaction. Mongoose refuses
// create() with a session and several documents unless ordered: true is set,
// so these tests use a non-zero fee to cover all three payout paths:
// a student approving finished work, a completed session, and an admin
// releasing a disputed assignment.
//
// They write to the database, so they run only against a database on this
// machine (npm run test:db starts a throwaway in-memory one), never against
// a DATABASE_URL that a config module may have loaded from backend/.env.

import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import AssignmentModel from "../models/Assignment.js";
import AdminLogModel from "../models/AdminLog.js";
import SessionModel from "../models/Session.js";
import TransactionModel from "../models/Transaction.js";
import UserModel from "../models/User.js";
import AdminController from "../controllers/adminController.js";
import { __releaseEscrowForCompletionForTest } from "../controllers/assignmentController.js";
import { __releaseSessionEscrowForTest } from "../controllers/sessionPaymentController.js";

const isLocalDatabase = (url) => /^mongodb:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url);
const databaseUrl = isLocalDatabase(process.env.DATABASE_URL || "") ? process.env.DATABASE_URL : "";
const skip = !databaseUrl ? "Run npm run test:db to run the database tests" : false;

const tenPercentFee = {
  findOne: () => ({
    session: () => ({ lean: async () => ({ platformFeeRate: 0.1, minTransactionFee: 0 }) }),
  }),
};

const newSeed = () => `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;

const makeUsers = async (seed, escrowBalance) => {
  const student = await UserModel.create({
    name: `Payout Student ${seed}`,
    email: `payout-student-${seed}@example.com`,
    password: "Password123!",
    roles: ["user"],
    wallet: { escrowBalance },
  });
  const tutor = await UserModel.create({
    name: `Payout Tutor ${seed}`,
    email: `payout-tutor-${seed}@example.com`,
    password: "Password123!",
    roles: ["tutor"],
  });
  return { student, tutor };
};

const makeAssignment = (seed, student, tutor, { amount, status }) =>
  AssignmentModel.create({
    title: `Payout Assignment ${seed}`,
    description: "Payout ledger integration test",
    subject: "Testing",
    deadline: new Date(Date.now() + 24 * 60 * 60 * 1000),
    student: student._id,
    assignedTutor: tutor._id,
    status,
    paymentStatus: "paid",
    paymentAmount: amount,
    budget: amount,
  });

const ledgerFor = (model, id) =>
  TransactionModel.find({ "relatedTo.model": model, "relatedTo.id": id }).lean();

const byType = (rows) => Object.fromEntries(rows.map((row) => [row.type, row]));

const cleanup = async ({ assignment, session, student, tutor }) => {
  if (assignment) {
    await TransactionModel.deleteMany({ "relatedTo.model": "Assignment", "relatedTo.id": assignment });
    await AdminLogModel.deleteMany({ targetId: assignment });
    await AssignmentModel.deleteOne({ _id: assignment });
  }
  if (session) {
    await TransactionModel.deleteMany({ "relatedTo.model": "Session", "relatedTo.id": session });
    await SessionModel.deleteOne({ _id: session });
  }
  if (student) await UserModel.deleteOne({ _id: student });
  if (tutor) await UserModel.deleteOne({ _id: tutor });
};

test.before(async () => {
  if (databaseUrl && mongoose.connection.readyState === 0) {
    await mongoose.connect(databaseUrl, { dbName: "aski-db" });
  }
});

test.after(async () => {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});

test("approving finished work pays the tutor minus the platform fee and records both", { skip }, async () => {
  const seed = newSeed();
  const amount = 1000;
  const ids = {};
  try {
    const { student, tutor } = await makeUsers(seed, amount);
    const assignment = await makeAssignment(seed, student, tutor, { amount, status: "submitted" });
    Object.assign(ids, { student: student._id, tutor: tutor._id, assignment: assignment._id });

    const outcome = await __releaseEscrowForCompletionForTest({
      assignmentId: assignment._id,
      ratingValue: 5,
      feedbackComments: "Great work",
      deps: { PlatformSettingsModel: tenPercentFee },
    });

    assert.equal(outcome.didComplete, true);
    assert.deepEqual(outcome.paymentSummary, { amount, platformFee: 100, tutorNet: 900 });

    const [freshStudent, freshTutor, freshAssignment, rows] = await Promise.all([
      UserModel.findById(student._id).lean(),
      UserModel.findById(tutor._id).lean(),
      AssignmentModel.findById(assignment._id).lean(),
      ledgerFor("Assignment", assignment._id),
    ]);
    assert.equal(Number(freshStudent.wallet?.escrowBalance || 0), 0, "student's escrow is released");
    assert.equal(Number(freshTutor.wallet?.availableBalance || 0), 900, "tutor gets the amount minus the fee");
    assert.equal(Number(freshTutor.wallet?.totalEarnings || 0), 900);
    assert.equal(freshAssignment.status, "completed");

    assert.equal(rows.length, 2, "one escrow_release row and one platform_fee row");
    const rowsByType = byType(rows);
    assert.equal(Number(rowsByType.escrow_release?.amount), 900);
    assert.equal(Number(rowsByType.platform_fee?.amount), 100);
    assert.equal(String(rowsByType.escrow_release.userId), String(tutor._id));
    assert.equal(String(rowsByType.platform_fee.userId), String(tutor._id));
  } finally {
    await cleanup(ids);
  }
});

test("completing a paid session pays the tutor minus the platform fee and records both", { skip }, async () => {
  const seed = newSeed();
  const amount = 700;
  const ids = {};
  try {
    const { student, tutor } = await makeUsers(seed, amount);
    const session = await SessionModel.create({
      tutor: tutor._id,
      student: student._id,
      subject: "Testing",
      scheduledTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
      endTime: new Date(Date.now() + 25 * 60 * 60 * 1000),
      duration: 60,
      slot: "10:00-11:00",
      price: amount,
      billingType: "hourly",
      status: "scheduled",
      paymentStatus: "paid",
    });
    Object.assign(ids, { student: student._id, tutor: tutor._id, session: session._id });

    const outcome = await __releaseSessionEscrowForTest({
      sessionId: session._id,
      deps: { PlatformSettingsModel: tenPercentFee },
    });
    assert.equal(outcome.didComplete, true);

    const [freshStudent, freshTutor, rows] = await Promise.all([
      UserModel.findById(student._id).lean(),
      UserModel.findById(tutor._id).lean(),
      ledgerFor("Session", session._id),
    ]);
    assert.equal(Number(freshStudent.wallet?.escrowBalance || 0), 0);
    assert.equal(Number(freshTutor.wallet?.availableBalance || 0), 630);

    assert.equal(rows.length, 2, "one escrow_release row and one platform_fee row");
    const rowsByType = byType(rows);
    assert.equal(Number(rowsByType.escrow_release?.amount), 630);
    assert.equal(Number(rowsByType.platform_fee?.amount), 70);
  } finally {
    await cleanup(ids);
  }
});

test("an admin releasing a disputed assignment pays the tutor minus the platform fee and records both", { skip }, async () => {
  const seed = newSeed();
  const amount = 500;
  const ids = {};
  // Used only when the database holds no platform settings document.
  const previousRate = process.env.PLATFORM_FEE_RATE;
  process.env.PLATFORM_FEE_RATE = "0.1";
  try {
    const { student, tutor } = await makeUsers(seed, amount);
    const assignment = await makeAssignment(seed, student, tutor, { amount, status: "disputed" });
    Object.assign(ids, { student: student._id, tutor: tutor._id, assignment: assignment._id });

    const res = {
      statusCode: 0,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      },
    };
    await AdminController.resolveDispute(
      {
        params: { id: String(assignment._id) },
        body: { resolutionType: "release", reason: "Payout ledger test" },
        user: { _id: new mongoose.Types.ObjectId() },
      },
      res
    );

    assert.equal(res.statusCode, 200, `dispute resolved (got: ${res.body?.message})`);
    const { platformFee, tutorAmount } = res.body.data;
    assert.ok(platformFee > 0, "this test needs a non-zero platform fee");
    assert.equal(platformFee + tutorAmount, amount);

    const [freshTutor, freshAssignment, rows] = await Promise.all([
      UserModel.findById(tutor._id).lean(),
      AssignmentModel.findById(assignment._id).lean(),
      ledgerFor("Assignment", assignment._id),
    ]);
    assert.equal(Number(freshTutor.wallet?.availableBalance || 0), tutorAmount);
    assert.equal(freshAssignment.status, "resolved");

    assert.equal(rows.length, 2, "one escrow_release row and one platform_fee row");
    const rowsByType = byType(rows);
    assert.equal(Number(rowsByType.escrow_release?.amount), tutorAmount);
    assert.equal(Number(rowsByType.platform_fee?.amount), platformFee);
  } finally {
    if (previousRate === undefined) delete process.env.PLATFORM_FEE_RATE;
    else process.env.PLATFORM_FEE_RATE = previousRate;
    await cleanup(ids);
  }
});
