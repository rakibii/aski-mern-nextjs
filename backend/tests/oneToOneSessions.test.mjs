// 1:1 sessions in the chat's pop-up: booked live sessions (book, move,
// cancel, done) and the 1:1 session that came with an assignment (set,
// change or remove its time). Each change posts a notice in the pair's chat.
import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import {
  ONE_TO_ONE_NOTICE_KINDS as K,
  WHEN_TOKEN,
  buildOneToOneNotice,
  oneToOnePlanningBlock,
  parseOneToOneTime,
  serializeBookedSession,
  utcWhen,
} from "../utils/oneToOneSessions.js";
import UserModel from "../models/User.js";
import ChatModel from "../models/Chat.js";
import MessageModel from "../models/Message.js";
import AssignmentModel from "../models/Assignment.js";
import SessionModel from "../models/Session.js";
import TransactionModel from "../models/Transaction.js";
import NotificationModel from "../models/Notification.js";
import OneToOneController from "../controllers/oneToOneController.js";
import SessionController from "../controllers/sessionController.js";
import SessionPaymentController from "../controllers/sessionPaymentController.js";

const HOUR = 60 * 60 * 1000;
const now = new Date("2026-12-19T12:00:00Z");

test("a session time must be in the future, within a year, 15 to 240 minutes", () => {
  const ok = parseOneToOneTime({ at: "2026-12-22T05:00:30Z", minutes: 45 }, now);
  assert.equal(ok.at.toISOString(), "2026-12-22T05:00:00.000Z", "seconds are dropped");
  assert.equal(ok.minutes, 45);
  assert.equal(parseOneToOneTime({ at: "2026-12-22T05:00:00Z" }, now).minutes, 60, "60 minutes by default");

  assert.ok(parseOneToOneTime({}, now).error);
  assert.ok(parseOneToOneTime({ at: "not a date" }, now).error);
  assert.ok(parseOneToOneTime({ at: "2026-12-19T11:59:00Z" }, now).error, "past");
  assert.ok(parseOneToOneTime({ at: "2028-01-01T00:00:00Z" }, now).error, "over a year ahead");
  assert.ok(parseOneToOneTime({ at: "2026-12-22T05:00:00Z", minutes: 10 }, now).error);
  assert.ok(parseOneToOneTime({ at: "2026-12-22T05:00:00Z", minutes: 241 }, now).error);
  assert.ok(parseOneToOneTime({ at: "2026-12-22T05:00:00Z", minutes: 30.5 }, now).error);
});

test("notices: one text per person with {when}, the stored content in UTC", () => {
  const at = "2026-12-22T05:00:00Z";
  assert.equal(utcWhen(at), "Tue 22 Dec, 05:00 UTC");

  const moved = buildOneToOneNotice({
    kind: K.timeMoved,
    actor: "tutor",
    studentName: "Nadia Rahman",
    tutorName: "Rashed Islam",
    at,
    assignmentTitle: "Survey data cleaning",
  });
  assert.equal(moved.tutor, `You moved the 1:1 session for "Survey data cleaning" to ${WHEN_TOKEN} 🔄`);
  assert.equal(moved.student, `Rashed moved the 1:1 session for "Survey data cleaning" to ${WHEN_TOKEN} 🔄`);
  assert.equal(moved.content, '1:1 session for "Survey data cleaning" moved to Tue 22 Dec, 05:00 UTC 🔄');

  const cancelledByTutor = buildOneToOneNotice({
    kind: K.cancelled,
    actor: "tutor",
    studentName: "Nadia",
    tutorName: "Rashed",
    at,
    refunded: true,
  });
  assert.match(cancelledByTutor.student, /^Rashed cancelled .* The payment is back in your wallet ❌$/);
  assert.equal(cancelledByTutor.tutor, `You cancelled the 1:1 session on ${WHEN_TOKEN} ❌`);

  const booked = buildOneToOneNotice({ kind: K.booked, studentName: "Nadia", tutorName: "Rashed", at });
  assert.equal(booked.student, `Your 1:1 session with Rashed is booked for ${WHEN_TOKEN} 📅`);
  assert.equal(booked.tutor, `Nadia booked a 1:1 session with you for ${WHEN_TOKEN} 📅`);

  const cleared = buildOneToOneNotice({ kind: K.timeCleared, actor: "student", studentName: "Nadia", tutorName: "Rashed" });
  assert.ok(!cleared.student.includes(WHEN_TOKEN));
  assert.equal(buildOneToOneNotice({ kind: "unknown" }), null);
});

test("only the pair may plan an assignment's 1:1 session, while the work is paid and open", () => {
  const student = new mongoose.Types.ObjectId();
  const tutor = new mongoose.Types.ObjectId();
  const work = {
    student,
    assignedTutor: tutor,
    requestOneToOneSession: true,
    paymentStatus: "paid",
    status: "in_progress",
  };
  assert.equal(oneToOnePlanningBlock(work, student), null);
  assert.equal(oneToOnePlanningBlock(work, tutor), null);
  assert.equal(oneToOnePlanningBlock(work, new mongoose.Types.ObjectId()).status, 403);
  assert.equal(oneToOnePlanningBlock({ ...work, requestOneToOneSession: false }, student).status, 400);
  assert.equal(oneToOnePlanningBlock({ ...work, paymentStatus: "pending" }, student).status, 400);
  assert.equal(oneToOnePlanningBlock({ ...work, status: "completed" }, student).status, 400);
  assert.equal(
    oneToOnePlanningBlock({ ...work, submissionDetails: { oneToOneSessionCompleted: true } }, tutor).status,
    400
  );
  assert.equal(oneToOnePlanningBlock(null, student).status, 404);
});

test("the payment page link of an unpaid booking goes only to the student", () => {
  const student = new mongoose.Types.ObjectId();
  const tutor = new mongoose.Types.ObjectId();
  const session = {
    _id: new mongoose.Types.ObjectId(),
    student,
    tutor,
    scheduledTime: now,
    status: "pending_payment",
    paymentGateway: { checkoutUrl: "https://pay.example/abc" },
  };
  assert.equal(serializeBookedSession(session, student).checkoutUrl, "https://pay.example/abc");
  assert.equal(serializeBookedSession(session, tutor).checkoutUrl, undefined);
});

// ── Database tests: through `npm run test:db` only (in-memory MongoDB) ──────

const isLocalDatabase = (url) => /^mongodb:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url);
const databaseUrl =
  process.env.RUN_DB_TESTS === "1" && isLocalDatabase(process.env.DATABASE_URL || "")
    ? process.env.DATABASE_URL
    : "";
const skip = !databaseUrl ? "Run npm run test:db to run the database tests" : false;

test.after(async () => {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});

const makeRes = () => {
  const res = { statusCode: 200, body: null };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (payload) => {
    res.body = payload;
    return res;
  };
  return res;
};

const fakeApp = () => {
  const events = [];
  const socketManager = {
    emitToUser: (userId, event, payload) => events.push({ to: String(userId), event, payload }),
    sendToChat: (chatId, event, payload) => events.push({ chat: String(chatId), event, payload }),
    addUsersToChat: () => {},
  };
  return { events, app: { get: (key) => (key === "socketManager" ? socketManager : null) } };
};

const call = async (handler, { params = {}, user, body = {}, app }) => {
  const res = makeRes();
  await handler({ params, body, user, app }, res);
  return res;
};

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const setup = async () => {
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(databaseUrl, { dbName: "aski-db" });
  }
  const tag = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
  const student = await UserModel.create({
    name: `Nadia Student${tag}`,
    email: `one-to-one-student-${tag}@example.com`,
    password: "Password123!",
    roles: ["user"],
  });
  const tutor = await UserModel.create({
    name: `Rashed Tutor${tag}`,
    email: `one-to-one-tutor-${tag}@example.com`,
    password: "Password123!",
    roles: ["user", "tutor"],
    onboardingStatus: "approved",
    status: "active",
    tutorProfile: {
      hourlyRate: 500,
      availableDays: WEEKDAYS,
      availableTimeSlots: WEEKDAYS.map((day) => ({ day, slots: ["10:00-11:00", "16:00-17:00", "18:00-18:30"] })),
    },
  });
  const stranger = await UserModel.create({
    name: `Someone Else${tag}`,
    email: `one-to-one-other-${tag}@example.com`,
    password: "Password123!",
    roles: ["user"],
  });
  const chat = await ChatModel.create({
    name: "1:1 chat",
    type: "direct",
    createdBy: student._id,
    participants: [{ user: student._id }, { user: tutor._id }],
  });
  const assignment = await AssignmentModel.create({
    title: "Survey data cleaning",
    description: "1:1 session test",
    subject: "Statistics",
    student: student._id,
    assignedTutor: tutor._id,
    chatId: chat._id,
    status: "in_progress",
    paymentStatus: "paid",
    paymentAmount: 700,
    budget: 700,
    requestOneToOneSession: true,
    deadline: new Date(Date.now() + 72 * HOUR),
  });
  const as = (user) => ({ _id: user._id, name: user.name, roles: user.roles });
  const cleanup = async () => {
    const people = [student._id, tutor._id, stranger._id];
    await Promise.all([
      AssignmentModel.deleteOne({ _id: assignment._id }),
      SessionModel.deleteMany({ $or: [{ student: { $in: people } }, { tutor: { $in: people } }] }),
      TransactionModel.deleteMany({ userId: { $in: people } }),
      MessageModel.deleteMany({ chat: chat._id }),
      ChatModel.deleteOne({ _id: chat._id }),
      NotificationModel.deleteMany({ user: { $in: people } }),
      UserModel.deleteMany({ _id: { $in: people } }),
    ]);
  };
  return { student, tutor, stranger, chat, assignment, as, cleanup };
};

const inDays = (days, hour, minute = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, minute, 0, 0);
  return date;
};

const ymd = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

test("either of them sets, moves and removes the time of the work's 1:1 session", { skip }, async () => {
  const ctx = await setup();
  try {
    const { app, events } = fakeApp();
    const params = { id: String(ctx.assignment._id) };
    const first = new Date(Date.now() + 48 * HOUR);

    const stranger = await call(OneToOneController.setAssignmentTime, {
      params, user: ctx.as(ctx.stranger), body: { at: first.toISOString() }, app,
    });
    assert.equal(stranger.statusCode, 403);

    const past = await call(OneToOneController.setAssignmentTime, {
      params, user: ctx.as(ctx.tutor), body: { at: new Date(Date.now() - HOUR).toISOString() }, app,
    });
    assert.equal(past.statusCode, 400);

    const set = await call(OneToOneController.setAssignmentTime, {
      params, user: ctx.as(ctx.tutor), body: { at: first.toISOString(), minutes: 45 }, app,
    });
    assert.equal(set.statusCode, 200, JSON.stringify(set.body));
    let fresh = await AssignmentModel.findById(ctx.assignment._id).lean();
    assert.equal(new Date(fresh.oneToOneSchedule.at).getTime(), Math.floor(first.getTime() / 60000) * 60000);
    assert.equal(fresh.oneToOneSchedule.minutes, 45);
    assert.equal(String(fresh.oneToOneSchedule.setBy), String(ctx.tutor._id));

    const setNotice = await MessageModel.findOne({ chat: ctx.chat._id, "meta.kind": K.timeSet }).lean();
    assert.ok(setNotice, "a notice is posted in the chat");
    assert.equal(setNotice.type, "system");
    assert.equal(setNotice.meta.silent, false, "it pops up for the student");
    assert.equal(setNotice.meta.when, fresh.oneToOneSchedule.at.toISOString());
    assert.match(setNotice.meta.text.student, /^Rashed set the 1:1 session for "Survey data cleaning" for \{when\} 📅$/);
    assert.deepEqual(setNotice.readBy.map((entry) => String(entry.user)), [String(ctx.tutor._id)]);
    assert.ok(
      events.some((e) => e.event === "chat_updated" && e.to === String(ctx.student._id) && e.payload.assignmentId),
      "both get a live update"
    );

    // The same time again changes nothing and posts nothing
    const same = await call(OneToOneController.setAssignmentTime, {
      params, user: ctx.as(ctx.student), body: { at: fresh.oneToOneSchedule.at.toISOString(), minutes: 45 }, app,
    });
    assert.equal(same.statusCode, 200);
    assert.equal(same.body.message, "Nothing changed");

    const later = new Date(Date.now() + 72 * HOUR);
    const moved = await call(OneToOneController.setAssignmentTime, {
      params, user: ctx.as(ctx.student), body: { at: later.toISOString(), minutes: 60 }, app,
    });
    assert.equal(moved.statusCode, 200);
    assert.equal(moved.body.message, "Session moved");
    const movedNotice = await MessageModel.findOne({ chat: ctx.chat._id, "meta.kind": K.timeMoved }).lean();
    assert.match(movedNotice.meta.text.tutor, /^Nadia moved the 1:1 session/);

    const cleared = await call(OneToOneController.clearAssignmentTime, { params, user: ctx.as(ctx.tutor), app });
    assert.equal(cleared.statusCode, 200);
    fresh = await AssignmentModel.findById(ctx.assignment._id).lean();
    assert.equal(fresh.oneToOneSchedule.at, null);
    assert.ok(await MessageModel.findOne({ chat: ctx.chat._id, "meta.kind": K.timeCleared }).lean());

    // Clearing again is a no-op without a second notice
    await call(OneToOneController.clearAssignmentTime, { params, user: ctx.as(ctx.tutor), app });
    assert.equal(await MessageModel.countDocuments({ chat: ctx.chat._id, "meta.kind": K.timeCleared }), 1);

    // Once the tutor has ticked it off, it can't be planned
    await AssignmentModel.updateOne(
      { _id: ctx.assignment._id },
      { $set: { "submissionDetails.oneToOneSessionCompleted": true } }
    );
    const afterDone = await call(OneToOneController.setAssignmentTime, {
      params, user: ctx.as(ctx.student), body: { at: later.toISOString() }, app,
    });
    assert.equal(afterDone.statusCode, 400);
  } finally {
    await ctx.cleanup();
  }
});

test("the pop-up lists the pair's open booked sessions; unpaid ones only for the student", { skip }, async () => {
  const ctx = await setup();
  try {
    const base = { tutor: ctx.tutor._id, student: ctx.student._id, subject: "1:1", price: 500, billingType: "hourly", duration: 60 };
    const make = (days, extra) =>
      SessionModel.create({
        ...base,
        scheduledTime: inDays(days, 10),
        endTime: inDays(days, 11),
        slot: "10:00-11:00",
        chat: ctx.chat._id,
        ...extra,
      });
    const paid = await make(2, { status: "scheduled", paymentStatus: "paid" });
    const unpaid = await make(3, {
      status: "pending_payment",
      paymentStatus: "pending",
      paymentGateway: { checkoutUrl: "https://pay.example/1" },
    });
    const stale = await make(4, { status: "pending_payment", paymentStatus: "pending" });
    // (createdAt is immutable in Mongoose: set it on the collection)
    await SessionModel.collection.updateOne({ _id: stale._id }, { $set: { createdAt: new Date(Date.now() - 5 * HOUR) } });
    await make(5, { status: "completed", paymentStatus: "paid" });
    await make(6, { status: "cancelled", paymentStatus: "refunded" });
    await make(7, { status: "scheduled", paymentStatus: "paid", student: ctx.stranger._id });

    const params = { chatId: String(ctx.chat._id) };
    const asStudent = await call(OneToOneController.listChatSessions, { params, user: ctx.as(ctx.student) });
    assert.equal(asStudent.statusCode, 200, JSON.stringify(asStudent.body));
    assert.deepEqual(
      asStudent.body.data.sessions.map((s) => s.id),
      [String(paid._id), String(unpaid._id)]
    );
    assert.equal(asStudent.body.data.sessions[1].checkoutUrl, "https://pay.example/1");
    assert.equal(asStudent.body.data.doneCount, 1);
    assert.deepEqual(asStudent.body.data.pair, { studentId: String(ctx.student._id), tutorId: String(ctx.tutor._id) });

    const asTutor = await call(OneToOneController.listChatSessions, { params, user: ctx.as(ctx.tutor) });
    assert.deepEqual(asTutor.body.data.sessions.map((s) => s.id), [String(paid._id)]);

    const outsider = await call(OneToOneController.listChatSessions, { params, user: ctx.as(ctx.stranger) });
    assert.equal(outsider.statusCode, 404);
  } finally {
    await ctx.cleanup();
  }
});

test("moving, cancelling and finishing a booked session posts a notice in the chat", { skip }, async () => {
  const ctx = await setup();
  try {
    const { app } = fakeApp();
    const start = inDays(2, 16);
    const session = await SessionModel.create({
      tutor: ctx.tutor._id,
      student: ctx.student._id,
      subject: "1:1",
      scheduledTime: start,
      endTime: inDays(2, 17),
      duration: 60,
      slot: "16:00-17:00",
      price: 500,
      billingType: "hourly",
      chat: ctx.chat._id,
      status: "scheduled",
      paymentStatus: "paid",
    });
    await UserModel.updateOne({ _id: ctx.student._id }, { $set: { "wallet.escrowBalance": 1000 } });

    // A 30-minute slot can't take a 60-minute session
    const target = inDays(3, 10);
    const wrongLength = await call(SessionController.modifySession, {
      params: { id: String(session._id) }, user: ctx.as(ctx.student), body: { date: ymd(target), slot: "18:00-18:30" }, app,
    });
    assert.equal(wrongLength.statusCode, 400);

    const moved = await call(SessionController.modifySession, {
      params: { id: String(session._id) }, user: ctx.as(ctx.student), body: { date: ymd(target), slot: "10:00-11:00" }, app,
    });
    assert.equal(moved.statusCode, 200, JSON.stringify(moved.body));
    const movedNotice = await MessageModel.findOne({ chat: ctx.chat._id, "meta.kind": K.moved }).lean();
    assert.ok(movedNotice);
    assert.equal(movedNotice.meta.sessionId, String(session._id));
    assert.equal(movedNotice.meta.when, inDays(3, 10).toISOString());
    assert.match(movedNotice.meta.text.tutor, /^Nadia moved the 1:1 session to \{when\} 🔄$/);

    // The tutor can't move it
    const tutorMoves = await call(SessionController.modifySession, {
      params: { id: String(session._id) }, user: ctx.as(ctx.tutor), body: { date: ymd(target), slot: "16:00-17:00" }, app,
    });
    assert.equal(tutorMoves.statusCode, 404);

    // The tutor cancels: the student is refunded and told in the chat
    const cancelled = await call(SessionPaymentController.cancelSession, {
      params: { id: String(session._id) }, user: ctx.as(ctx.tutor), app,
    });
    assert.equal(cancelled.statusCode, 200, JSON.stringify(cancelled.body));
    assert.equal(cancelled.body.data.refunded, true);
    const cancelNotice = await MessageModel.findOne({ chat: ctx.chat._id, "meta.kind": K.cancelled }).lean();
    assert.match(cancelNotice.meta.text.student, /^Rashed cancelled the 1:1 session on \{when\}\. The payment is back in your wallet ❌$/);
    const student = await UserModel.findById(ctx.student._id).lean();
    assert.equal(student.wallet.escrowBalance, 500);
    assert.equal(student.wallet.availableBalance, 500);

    // A second paid session, marked done by the student
    const second = await SessionModel.create({
      tutor: ctx.tutor._id,
      student: ctx.student._id,
      subject: "1:1",
      scheduledTime: new Date(Date.now() - 2 * HOUR),
      endTime: new Date(Date.now() - HOUR),
      duration: 60,
      slot: "09:00-10:00",
      price: 500,
      billingType: "hourly",
      chat: ctx.chat._id,
      status: "scheduled",
      paymentStatus: "paid",
    });
    const done = await call(SessionPaymentController.completeSession, {
      params: { id: String(second._id) }, user: ctx.as(ctx.student), app,
    });
    assert.equal(done.statusCode, 200, JSON.stringify(done.body));
    const doneNotice = await MessageModel.findOne({ chat: ctx.chat._id, "meta.kind": K.done }).lean();
    assert.ok(doneNotice);
    assert.match(doneNotice.meta.text.tutor, /Your payment is in your wallet ✅$/);
  } finally {
    await ctx.cleanup();
  }
});
