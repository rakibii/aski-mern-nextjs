// Regression tests for the December 2026 code review: one or more tests per
// critical issue (C2, C4 to C12), plus the high and medium rules that can be
// checked without a database. C1 and C3 are in paymentVerification.test.mjs.
import "../utils/expressAsyncErrors.js";
import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import mongoose from "mongoose";

import sanitizeInput, { stripOperatorKeys } from "../middlewares/sanitizeInput.js";
import AssignmentController from "../controllers/assignmentController.js";
import AdminController from "../controllers/adminController.js";
import ProfileController from "../controllers/profileController.js";
import ReportController from "../controllers/reportController.js";
import UserController from "../controllers/userController.js";
import ChatController from "../controllers/chatController.js";
import adminRoutes from "../routes/adminRoutes.js";
import AssignmentModel from "../models/Assignment.js";
import UserModel from "../models/User.js";
import AdminLogModel from "../models/AdminLog.js";
import ReportModel from "../models/Report.js";
import MessageModel from "../models/Message.js";
import ProposalModel from "../models/Proposal.js";
import { canTutorSendMessage } from "../utils/chatGate.js";
import { findReplyTarget } from "../utils/chatReply.js";
import { cancelTokenMatches, createCancelToken } from "../utils/paymentCancelToken.js";
import {
  amountsMatch,
  computeGracePeriodEnd,
  getAgreedPrice,
  isBeforePayment,
} from "../utils/assignmentRules.js";
import { ensureStudentRole, isApprovedTutor } from "../utils/authRole.js";
import { slotTakenFilter, PENDING_PAYMENT_HOLD_MINUTES } from "../utils/sessionSlots.js";
import { gradeQuiz, publicQuestion } from "../utils/quizGrading.js";
import {
  invalidRefreshCacheSize,
  isRememberedInvalid,
  rememberInvalidRefreshToken,
} from "../middlewares/setAuthHeader.js";
import { createFakeModel, matches } from "./helpers/fakeStore.mjs";

const objectId = () => new mongoose.Types.ObjectId();

const makeRes = () => {
  const res = { statusCode: 200, body: null, redirectedTo: null };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (payload) => {
    res.body = payload;
    return res;
  };
  res.redirect = (url) => {
    res.redirectedTo = url;
    return res;
  };
  return res;
};

// A stand-in for a Mongoose query: chainable, and awaitable to `value`.
const queryOf = (value) => {
  const query = {
    select: () => query,
    lean: () => query,
    sort: () => query,
    session: () => query,
    populate: () => query,
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  };
  return query;
};

const failIfCalled = (label) => () => {
  throw new Error(`${label} must not be called`);
};

// ---- C2: assignment edits accept only the assignment's own fields ----

test("C2: an assignment edit ignores payment, status and tutor fields", async (t) => {
  const studentId = objectId();
  const assignmentId = objectId();
  t.mock.method(AssignmentModel, "findById", async () => ({
    _id: assignmentId,
    student: studentId,
    status: "pending",
    paymentStatus: "pending",
    assignedTutor: null,
    attachments: [],
    canEdit: () => true,
  }));
  let saved = null;
  t.mock.method(AssignmentModel, "findByIdAndUpdate", (id, update) => {
    saved = update;
    return queryOf({ _id: id });
  });

  const req = {
    params: { id: String(assignmentId) },
    user: { _id: studentId, roles: ["user"] },
    body: {
      title: "Updated title",
      paymentStatus: "paid",
      status: "in_progress",
      assignedTutor: String(objectId()),
      agreedPrice: 1,
      isActive: true,
    },
  };
  const res = makeRes();
  await AssignmentController.updateAssignment(req, res);

  assert.equal(res.statusCode, 200);
  const fields = Object.keys(saved.$set).filter((key) => key !== "updatedAt");
  assert.deepEqual(fields, ["title"]);
});

test("C2: the budget cannot change once a tutor has been chosen", async (t) => {
  const studentId = objectId();
  t.mock.method(AssignmentModel, "findById", async () => ({
    _id: objectId(),
    student: studentId,
    status: "pending",
    paymentStatus: "pending",
    assignedTutor: objectId(),
    attachments: [],
    canEdit: () => true,
  }));
  let saved = null;
  t.mock.method(AssignmentModel, "findByIdAndUpdate", (id, update) => {
    saved = update;
    return queryOf({ _id: id });
  });

  const res = makeRes();
  await AssignmentController.updateAssignment(
    {
      params: { id: String(objectId()) },
      user: { _id: studentId, roles: ["user"] },
      body: { title: "Same work", budget: 1 },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(saved.$set.budget, undefined);
  assert.equal(saved.$set.estimatedCost, undefined);
});

// ---- C4: public payment routes cannot crash the server ----

test("C4: a rejected async route returns an error response instead of crashing", async (t) => {
  const app = express();
  app.get("/boom", async () => {
    throw new Error("boom");
  });
  app.use((error, req, res, next) => {
    res.status(500).json({ message: error.message });
  });

  let unhandled = 0;
  const onUnhandled = () => {
    unhandled += 1;
  };
  process.on("unhandledRejection", onUnhandled);

  const server = app.listen(0);
  t.after(() => {
    server.close();
    process.off("unhandledRejection", onUnhandled);
  });
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();

  const response = await fetch(`http://127.0.0.1:${port}/boom`);
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { message: "boom" });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(unhandled, 0);
});

test("C4: the public cancel URL with a malformed ID redirects without querying", async (t) => {
  t.mock.method(AssignmentModel, "findById", failIfCalled("findById"));
  const res = makeRes();
  await AssignmentController.handlePaymentCancel({ query: { assignment_id: "x" } }, res);
  assert.match(res.redirectedTo, /payment=cancelled/);
});

test("C4: only the checkout's own cancel token can cancel a pending payment", async (t) => {
  const assignmentId = objectId();
  const token = createCancelToken();
  t.mock.method(AssignmentModel, "findById", () =>
    queryOf({
      _id: assignmentId,
      paymentStatus: "pending",
      paymentGateway: { metadata: { cancelToken: token } },
    })
  );
  const updates = t.mock.method(AssignmentModel, "updateOne", async () => ({ matchedCount: 1 }));
  t.mock.method(mongoose.model("transaction"), "updateMany", async () => ({}));

  await AssignmentController.handlePaymentCancel(
    { query: { assignment_id: String(assignmentId), token: "wrong" } },
    makeRes()
  );
  await AssignmentController.handlePaymentCancel(
    { query: { assignment_id: String(assignmentId) } },
    makeRes()
  );
  assert.equal(updates.mock.callCount(), 0, "no change without the right token");

  await AssignmentController.handlePaymentCancel(
    { query: { assignment_id: String(assignmentId), token } },
    makeRes()
  );
  assert.equal(updates.mock.callCount(), 1);
  assert.equal(cancelTokenMatches(token, token), true);
  assert.equal(cancelTokenMatches(token, token.slice(0, -1)), false);
  assert.equal(cancelTokenMatches(undefined, ""), false);
});

// ---- C5: query operators in request input ----

test("C5: request input loses every $ key and prototype key", () => {
  const body = JSON.parse(
    '{"email":"a@b.c","otp":{"$ne":"0"},"nested":{"list":[{"$where":"1","ok":1}]},"__proto__":{"admin":true}}'
  );
  const query = { email: { $regex: "^ab" }, page: "2" };
  const req = { body, query, params: { id: "1" } };
  let nexted = false;
  sanitizeInput(req, {}, () => {
    nexted = true;
  });

  assert.equal(nexted, true);
  assert.deepEqual(req.body.otp, {});
  assert.deepEqual(req.body.nested.list, [{ ok: 1 }]);
  assert.equal(Object.prototype.hasOwnProperty.call(req.body, "__proto__"), false);
  assert.deepEqual(req.query.email, {});
  assert.equal(req.query.page, "2");
  // Buffers, dates and file objects are left alone.
  const date = new Date();
  assert.equal(stripOperatorKeys(date), date);
});

test("C5: email codes and reset links accept only plain strings", async (t) => {
  t.mock.method(UserModel, "findOne", failIfCalled("UserModel.findOne"));

  const verifyRes = makeRes();
  await UserController.verifyEmail({ body: { email: "a@b.c", otp: { $ne: "0" } } }, verifyRes);
  assert.equal(verifyRes.statusCode, 400);

  const resetRes = makeRes();
  await UserController.sendUserPasswordResetEmail({ body: { email: { $regex: "^ab" } } }, resetRes);
  assert.equal(resetRes.statusCode, 400);
});

// ---- C6: tutors cannot mark themselves verified ----

test("C6: a profile update keeps the stored verification status", async (t) => {
  const userId = objectId();
  t.mock.method(UserModel, "findById", () =>
    queryOf({ tutorProfile: { verificationStatus: "Pending" } })
  );
  let saved = null;
  t.mock.method(UserModel, "findByIdAndUpdate", (id, update) => {
    saved = update;
    return queryOf({ _id: id });
  });

  const res = makeRes();
  await ProfileController.updateProfile(
    {
      params: { userId: String(userId) },
      user: { _id: userId, roles: ["user", "tutor"] },
      body: { tutorProfile: { verificationStatus: "Verified", bio: "Hello" } },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(saved.tutorProfile.verificationStatus, "Pending");
  assert.equal(
    "verificationStatus" in ProfileController.validateTutorProfile({ verificationStatus: "Verified" }),
    false
  );
});

// ---- C7: admin wallet adjustments and broadcasts can be logged ----

test("C7: the audit log accepts wallet adjustments and broadcasts", () => {
  const actions = AdminLogModel.schema.path("actionType").enumValues;
  for (const action of ["WALLET_ADJUSTMENT", "SEND_BROADCAST"]) {
    assert.ok(actions.includes(action), action);
    const entry = new AdminLogModel({
      adminId: objectId(),
      actionType: action,
      targetId: objectId(),
      targetType: "User",
    });
    assert.equal(entry.validateSync()?.errors?.actionType, undefined, action);
  }
});

// ---- C8: only admins with the payments privilege move money ----

test("C8: withdrawals and wallet adjustments require the payments privilege", () => {
  const routeOf = (method, path) =>
    adminRoutes.stack.find((layer) => layer.route?.path === path && layer.route.methods[method])
      ?.route;

  const callFirst = (route, user) => {
    const res = makeRes();
    let nexted = false;
    route.stack[0].handle({ user }, res, () => {
      nexted = true;
    });
    return { nexted, status: res.statusCode };
  };

  for (const path of [
    "/withdrawals/:id/process",
    "/withdrawals/:id/reject",
    "/finance/adjustment",
  ]) {
    const route = routeOf("post", path);
    assert.ok(route, path);
    assert.ok(route.stack.length >= 2, `${path} has a privilege check before the handler`);
    const moderator = callFirst(route, { adminRole: "moderator", adminPrivileges: {} });
    assert.equal(moderator.nexted, false, path);
    assert.equal(moderator.status, 403, path);
    const payments = callFirst(route, {
      adminRole: "admin",
      adminPrivileges: { canManagePayments: true },
    });
    assert.equal(payments.nexted, true, path);
  }
});

// ---- C9: force-cancel refunds only paid, unreleased work, once ----

const forceCancel = async (assignment, t, { claimed = assignment, escrow = 0 } = {}) => {
  t.mock.method(AssignmentModel, "findById", async () => assignment);
  const claim = t.mock.method(AssignmentModel, "findOneAndUpdate", async () => claimed);
  const release = t.mock.method(AssignmentModel, "updateOne", () => Promise.resolve({}));
  t.mock.method(UserModel, "findById", () => queryOf({ wallet: { escrowBalance: escrow } }));
  const res = makeRes();
  await AdminController.forceCancelAssignment(
    { params: { id: String(assignment._id) }, body: { reason: "test" }, user: { _id: objectId() } },
    res
  );
  return { res, claim, release };
};

test("C9: force-cancel refuses unpaid and already released work", async (t) => {
  const unpaid = await forceCancel(
    { _id: objectId(), paymentStatus: "pending", status: "pending", paymentAmount: 500 },
    t
  );
  assert.equal(unpaid.res.statusCode, 409);
  assert.equal(unpaid.claim.mock.callCount(), 0);
});

test("C9: force-cancel refuses work whose payment was already released", async (t) => {
  const completed = await forceCancel(
    { _id: objectId(), paymentStatus: "paid", status: "completed", paymentAmount: 500 },
    t
  );
  assert.equal(completed.res.statusCode, 409);
  assert.equal(completed.claim.mock.callCount(), 0);
});

test("C9: force-cancel runs once and checks escrow before any refund is sent", async (t) => {
  const assignment = {
    _id: objectId(),
    student: objectId(),
    paymentStatus: "paid",
    status: "in_progress",
    paymentAmount: 500,
  };
  const alreadyClaimed = await forceCancel(assignment, t, { claimed: null });
  assert.equal(alreadyClaimed.res.statusCode, 409, "a second run is refused");
  t.mock.restoreAll();

  const shortEscrow = await forceCancel(assignment, t, { escrow: 100 });
  assert.equal(shortEscrow.res.statusCode, 409, "no refund when escrow does not hold the payment");
  assert.equal(shortEscrow.release.mock.callCount(), 1, "the claim is released for a later retry");
});

// ---- C10: reports cannot block admins; assignment reports block the owner ----

const takeReportAction = async (t, report, targetRoles) => {
  t.mock.method(ReportModel, "findById", async () => ({ ...report, save: async () => {} }));
  t.mock.method(UserModel, "findById", () => queryOf({ roles: targetRoles }));
  const suspended = t.mock.method(UserModel, "updateOne", async () => ({}));
  const res = makeRes();
  await ReportController.takeAction(
    {
      params: { reportId: String(objectId()) },
      body: { action: "block_user" },
      user: { _id: objectId() },
      app: { get: () => null },
    },
    res
  );
  return { res, suspended };
};

test("C10: a report action cannot block an admin", async (t) => {
  const { res, suspended } = await takeReportAction(
    t,
    { reportedType: "user", reportedId: objectId() },
    ["user", "admin"]
  );
  assert.equal(res.statusCode, 400);
  assert.equal(suspended.mock.callCount(), 0);
});

test("C10: blocking from an assignment report suspends the assignment's owner", async (t) => {
  const ownerId = objectId();
  const assignmentId = objectId();
  t.mock.method(AssignmentModel, "findById", () => queryOf({ student: ownerId }));
  const { suspended } = await takeReportAction(
    t,
    { reportedType: "assignment", reportedId: assignmentId },
    ["user"]
  );
  assert.equal(suspended.mock.callCount(), 1);
  assert.equal(String(suspended.mock.calls[0].arguments[0]._id), String(ownerId));
});

// ---- C11: replies only to messages of the same chat ----

test("C11: a reply must point at a live message of the same chat", async () => {
  const Messages = createFakeModel({ name: "messages" });
  const chatId = objectId();
  const otherChatId = objectId();
  const own = Messages.insert({ chat: chatId, content: "hello", isDeleted: false });
  const elsewhere = Messages.insert({ chat: otherChatId, content: "private" });
  const deleted = Messages.insert({ chat: chatId, content: "gone", isDeleted: true });

  assert.equal(await findReplyTarget(undefined, chatId, Messages), null);
  assert.equal((await findReplyTarget(String(own._id), chatId, Messages)).message.content, "hello");
  assert.deepEqual(await findReplyTarget(String(elsewhere._id), chatId, Messages), { invalid: true });
  assert.deepEqual(await findReplyTarget(String(deleted._id), chatId, Messages), { invalid: true });
  assert.deepEqual(await findReplyTarget("not-an-id", chatId, Messages), { invalid: true });
});

// ---- C12: tutors cannot reach a student first through a group chat ----

test("C12: a tutor cannot write first in a group chat they are not linked to", async (t) => {
  t.mock.method(MessageModel, "exists", async () => null);
  t.mock.method(AssignmentModel, "exists", async () => null);
  t.mock.method(ProposalModel, "findOne", () => queryOf(null));

  const tutor = { _id: objectId(), roles: ["user", "tutor"] };
  const chat = {
    _id: objectId(),
    type: "group",
    assignment: objectId(),
    participants: [{ user: tutor._id }, { user: objectId() }],
  };
  assert.equal((await canTutorSendMessage(chat, tutor, ["tutor"])).allowed, false);
});

test("C12: the assignment's own tutor and platform admins may write in its group chat", async (t) => {
  t.mock.method(MessageModel, "exists", async () => null);
  t.mock.method(AssignmentModel, "exists", async () => ({ _id: objectId() }));
  t.mock.method(ProposalModel, "findOne", () => queryOf(null));

  const tutor = { _id: objectId(), roles: ["user", "tutor"] };
  const chat = {
    _id: objectId(),
    type: "group",
    assignment: objectId(),
    participants: [{ user: tutor._id }, { user: objectId() }],
  };
  assert.equal((await canTutorSendMessage(chat, tutor, ["tutor"])).allowed, true);
  const admin = { _id: objectId(), roles: ["user", "admin"] };
  assert.equal((await canTutorSendMessage(chat, admin, ["user", "admin"])).allowed, true);
});

test("C12: only admins or an assignment's members can create a group chat", async () => {
  const res = makeRes();
  await ChatController.createChat(
    {
      body: { type: "group", participants: [String(objectId())] },
      user: { _id: objectId(), roles: ["user", "tutor"] },
      authSide: "tutor",
    },
    res
  );
  assert.equal(res.statusCode, 403);
});

// ---- High and medium rules ----

test("H1/H2/H3: delete, reassign and new offers are allowed only before payment", () => {
  assert.equal(isBeforePayment({ status: "pending", paymentStatus: "pending" }), true);
  assert.equal(isBeforePayment({ status: "proposal_accepted", paymentStatus: "pending" }), true);
  assert.equal(isBeforePayment({ status: "in_progress", paymentStatus: "paid" }), false);
  assert.equal(isBeforePayment({ status: "proposal_accepted", paymentStatus: "paid" }), false);
  assert.equal(isBeforePayment({ status: "submitted", paymentStatus: "pending" }), false);
  assert.equal(isBeforePayment(null), false);
});

test("H6: the grace period ends 24 hours after the deadline", () => {
  const deadline = new Date("2026-12-01T10:00:00Z");
  assert.equal(computeGracePeriodEnd(deadline).toISOString(), "2026-12-02T10:00:00.000Z");
});

test("H12: only approved, active tutors can be hired or send proposals", () => {
  assert.equal(isApprovedTutor({ roles: ["user", "tutor"], onboardingStatus: "approved" }), true);
  assert.equal(isApprovedTutor({ roles: ["user", "tutor"], onboardingStatus: "completed" }), true);
  assert.equal(isApprovedTutor({ roles: ["user", "tutor"], onboardingStatus: "under_review" }), false);
  assert.equal(isApprovedTutor({ roles: ["user"], onboardingStatus: "completed" }), false);
  assert.equal(
    isApprovedTutor({ roles: ["tutor"], onboardingStatus: "approved", status: "banned" }),
    false
  );
});

test("H13: every account except an admin-only one gets the student role", () => {
  const googleTeacher = { roles: ["tutor"] };
  assert.equal(ensureStudentRole(googleTeacher), true);
  assert.deepEqual(googleTeacher.roles, ["tutor", "user"]);
  const student = { roles: ["user"] };
  assert.equal(ensureStudentRole(student), false);
  const admin = { roles: ["admin"] };
  assert.equal(ensureStudentRole(admin), false);
  assert.deepEqual(admin.roles, ["admin"]);
});

test("C1: prices come from the server and are compared to the paisa", () => {
  assert.equal(getAgreedPrice({ agreedPrice: 1000, paymentAmount: 1 }), 1000);
  assert.equal(getAgreedPrice({ paymentAmount: 750 }), 750);
  assert.equal(getAgreedPrice({}), 0);
  assert.equal(amountsMatch("1000.00", 1000), true);
  assert.equal(amountsMatch(0.1 + 0.2, 0.3), true);
  assert.equal(amountsMatch(999.99, 1000), false);
  assert.equal(amountsMatch(1, 1000), false);
  assert.equal(amountsMatch(undefined, 1000), false);
});

test("M6: the cache of rejected refresh tokens has a size limit", () => {
  const start = Date.now();
  for (let index = 0; index < 6000; index += 1) {
    rememberInvalidRefreshToken(`token-${index}`, start + index);
  }
  assert.ok(invalidRefreshCacheSize() <= 5000);
  assert.equal(isRememberedInvalid("token-5999", start + 6000), true);
  assert.equal(isRememberedInvalid("token-0", start + 6000), false);
});

test("M7: an abandoned checkout stops holding the tutor's slot", () => {
  const now = new Date();
  const filter = slotTakenFilter(now);
  const minutesAgo = (minutes) => new Date(now.getTime() - minutes * 60 * 1000);
  assert.equal(matches({ status: "scheduled", createdAt: minutesAgo(600) }, filter), true);
  assert.equal(matches({ status: "pending_payment", createdAt: minutesAgo(1) }, filter), true);
  assert.equal(
    matches({ status: "pending_payment", createdAt: minutesAgo(PENDING_PAYMENT_HOLD_MINUTES + 1) }, filter),
    false
  );
  assert.equal(matches({ status: "cancelled", createdAt: minutesAgo(1) }, filter), false);
});

test("Teacher quiz: the browser never receives answers, and the server grades", () => {
  const questions = [
    { id: 1, question: "2 + 2", options: ["3", "4"], correctAnswer: 1, explanation: "Sum", topic: "Math" },
    { id: 2, question: "Capital of France", options: ["Paris", "Rome"], correctAnswer: 0, topic: "Geo" },
  ];
  const visible = questions.map(publicQuestion);
  for (const question of visible) {
    assert.equal("correctAnswer" in question, false);
    assert.equal("explanation" in question, false);
  }
  const graded = gradeQuiz(questions, [{ questionId: 1, selectedAnswer: 1 }, { questionId: 2, selectedAnswer: 1 }]);
  assert.equal(graded.totalQuestions, 2);
  assert.equal(graded.correctAnswers, 1);
  assert.equal(graded.answers.filter((entry) => entry.isCorrect).length, 1);
});
