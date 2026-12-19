// Extra time on overdue work: the tutor asks for more time; the student
// approves, gives a different amount, declines, or gives time unasked.
import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import {
  applyExtension,
  buildExtensionNotice,
  extendedDeadline,
  moreTimeLabel,
  parseExtensionHours,
  EXTENSION_NOTICE_KINDS,
} from "../utils/deadlineExtension.js";
import UserModel from "../models/User.js";
import ChatModel from "../models/Chat.js";
import MessageModel from "../models/Message.js";
import NotificationModel from "../models/Notification.js";
import AssignmentModel from "../models/Assignment.js";
import AssignmentController from "../controllers/assignmentController.js";

const HOUR = 60 * 60 * 1000;

test("extra time is 1 to 168 whole hours", () => {
  assert.equal(parseExtensionHours(24), 24);
  assert.equal(parseExtensionHours("48"), 48);
  assert.equal(parseExtensionHours(1), 1);
  assert.equal(parseExtensionHours(168), 168);
  assert.equal(parseExtensionHours(0), null);
  assert.equal(parseExtensionHours(169), null);
  assert.equal(parseExtensionHours(1.5), null);
  assert.equal(parseExtensionHours("abc"), null);
  assert.equal(parseExtensionHours(undefined), null);
});

test("durations read as more hours or days", () => {
  assert.equal(moreTimeLabel(12), "12 more hours");
  assert.equal(moreTimeLabel(24), "1 more day");
  assert.equal(moreTimeLabel(48), "2 more days");
  assert.equal(moreTimeLabel(36), "36 more hours");
});

test("extra time counts from now once the deadline has passed", () => {
  const now = new Date("2026-12-19T12:00:00Z");
  assert.equal(
    extendedDeadline(new Date("2026-12-17T00:00:00Z"), 24, now).toISOString(),
    "2026-12-20T12:00:00.000Z"
  );
  assert.equal(
    extendedDeadline(new Date("2026-12-20T00:00:00Z"), 24, now).toISOString(),
    "2026-12-21T00:00:00.000Z"
  );
});

test("approving a request puts overdue paid work back in progress with a fresh deadline", () => {
  const now = new Date("2026-12-19T12:00:00Z");
  const tutorId = new mongoose.Types.ObjectId();
  const studentId = new mongoose.Types.ObjectId();
  const assignment = {
    status: "overdue",
    paymentStatus: "paid",
    deadline: new Date("2026-12-18T12:00:00Z"),
    overdueMarkedAt: new Date("2026-12-18T12:15:00Z"),
    gracePeriodEndsAt: new Date("2026-12-19T12:00:00Z"),
    overdueExtension: {
      requestedBy: tutorId,
      requestedAt: new Date("2026-12-18T13:00:00Z"),
      extensionHours: 48,
      reason: "Data needs another pass",
      status: "pending",
      // Worked out when the tutor asked, a day ago
      newDeadline: new Date("2026-12-20T13:00:00Z"),
    },
  };

  applyExtension(assignment, { hours: 48, grantedBy: studentId, now });

  assert.equal(assignment.status, "in_progress");
  assert.equal(assignment.deadline.toISOString(), "2026-12-21T12:00:00.000Z");
  assert.equal(assignment.overdueMarkedAt, null);
  assert.equal(assignment.gracePeriodEndsAt, null);
  assert.equal(assignment.overdueExtension.status, "approved");
  assert.equal(String(assignment.overdueExtension.requestedBy), String(tutorId));
  assert.equal(assignment.overdueExtension.extensionHours, 48);
  assert.equal(assignment.overdueExtension.grantedHours, 48);
  assert.equal(String(assignment.overdueExtension.grantedBy), String(studentId));
  assert.equal(assignment.overdueExtension.reason, "Data needs another pass");
});

test("giving time without a request records only the grant", () => {
  const now = new Date("2026-12-19T12:00:00Z");
  const studentId = new mongoose.Types.ObjectId();
  const assignment = {
    status: "overdue",
    paymentStatus: "paid",
    deadline: new Date("2026-12-18T12:00:00Z"),
    overdueExtension: { status: "rejected", requestedBy: new mongoose.Types.ObjectId(), extensionHours: 72 },
  };
  applyExtension(assignment, { hours: 12, grantedBy: studentId, now });
  assert.equal(assignment.deadline.toISOString(), "2026-12-20T00:00:00.000Z");
  assert.equal(assignment.overdueExtension.requestedBy, null);
  assert.equal(assignment.overdueExtension.extensionHours, 12);
  assert.equal(assignment.overdueExtension.grantedHours, 12);
  assert.equal(assignment.overdueExtension.status, "approved");
});

test("chat notices: one text per person, first names, short title, one emoji at the end", () => {
  const texts = buildExtensionNotice({
    kind: EXTENSION_NOTICE_KINDS.requested,
    studentName: "Nadia Rahman",
    tutorName: "Rashed Islam",
    assignmentTitle: "Survey data cleaning",
    hours: 48,
  });
  assert.equal(texts.student, 'Rashed asked for 2 more days to finish "Survey data cleaning" ⏳');
  assert.equal(texts.tutor, 'You asked Nadia for 2 more days on "Survey data cleaning" ⏳');

  const granted = buildExtensionNotice({
    kind: EXTENSION_NOTICE_KINDS.granted,
    studentName: "Nadia Rahman",
    tutorName: "Rashed Islam",
    assignmentTitle: "A very long assignment title that goes on and on and on",
    hours: 24,
  });
  assert.equal(granted.tutor, 'Nadia gave you 1 more day to finish "A very long assignment title that goe..." 💪');
  for (const kind of Object.values(EXTENSION_NOTICE_KINDS)) {
    const notice = buildExtensionNotice({ kind, studentName: "A", tutorName: "B", assignmentTitle: "T", hours: 12 });
    assert.ok(notice.student && notice.tutor && notice.content, kind);
  }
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

const call = async (handler, { id, user, body = {}, app }) => {
  const res = makeRes();
  await handler({ params: { id: String(id) }, body, user, app }, res);
  return res;
};

const setup = async () => {
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(databaseUrl, { dbName: "aski-db" });
  }
  const tag = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
  const student = await UserModel.create({
    name: `Nadia Student${tag}`,
    email: `extra-time-student-${tag}@example.com`,
    password: "Password123!",
    roles: ["user"],
  });
  const tutor = await UserModel.create({
    name: `Rashed Tutor${tag}`,
    email: `extra-time-tutor-${tag}@example.com`,
    password: "Password123!",
    roles: ["user", "tutor"],
  });
  const chat = await ChatModel.create({
    name: "Extra time chat",
    type: "direct",
    createdBy: student._id,
    participants: [{ user: student._id }, { user: tutor._id }],
  });
  const assignment = await AssignmentModel.create({
    title: "Survey data cleaning",
    description: "Extra time test",
    subject: "Statistics",
    student: student._id,
    assignedTutor: tutor._id,
    chatId: chat._id,
    status: "overdue",
    paymentStatus: "paid",
    paymentAmount: 700,
    budget: 700,
    deadline: new Date(Date.now() - 6 * HOUR),
    overdueMarkedAt: new Date(Date.now() - 5 * HOUR),
    gracePeriodEndsAt: new Date(Date.now() + 18 * HOUR),
  });
  const asStudent = { _id: student._id, name: student.name };
  const asTutor = { _id: tutor._id, name: tutor.name };
  const cleanup = async () => {
    await Promise.all([
      AssignmentModel.deleteOne({ _id: assignment._id }),
      MessageModel.deleteMany({ chat: chat._id }),
      ChatModel.deleteOne({ _id: chat._id }),
      NotificationModel.deleteMany({ user: { $in: [student._id, tutor._id] } }),
      UserModel.deleteMany({ _id: { $in: [student._id, tutor._id] } }),
    ]);
  };
  return { student, tutor, chat, assignment, asStudent, asTutor, cleanup };
};

test("tutor asks for more time, the student approves: back in progress, notices in the chat", { skip }, async () => {
  const ctx = await setup();
  try {
    const { app, events } = fakeApp();

    // A reason is required
    const noReason = await call(AssignmentController.requestExtension, {
      id: ctx.assignment._id, user: ctx.asTutor, body: { extensionHours: 48, reason: "  " }, app,
    });
    assert.equal(noReason.statusCode, 400);

    // Students give time; they don't ask for it
    const studentAsks = await call(AssignmentController.requestExtension, {
      id: ctx.assignment._id, user: ctx.asStudent, body: { extensionHours: 48, reason: "x" }, app,
    });
    assert.equal(studentAsks.statusCode, 403);

    const asked = await call(AssignmentController.requestExtension, {
      id: ctx.assignment._id,
      user: ctx.asTutor,
      body: { extensionHours: 48, reason: "The data needs another pass" },
      app,
    });
    assert.equal(asked.statusCode, 200, JSON.stringify(asked.body));

    let fresh = await AssignmentModel.findById(ctx.assignment._id).lean();
    assert.equal(fresh.status, "overdue");
    assert.equal(fresh.overdueExtension.status, "pending");
    assert.equal(fresh.overdueExtension.extensionHours, 48);

    const bell = await NotificationModel.findOne({ user: ctx.student._id, type: "extension_requested" }).lean();
    assert.ok(bell, "the student gets a bell notification");
    assert.equal(bell.side, "student");

    const notice = await MessageModel.findOne({ chat: ctx.chat._id, "meta.kind": "extension_requested" }).lean();
    assert.ok(notice, "a notice is posted in the pair's chat");
    assert.equal(notice.type, "system");
    assert.equal(notice.meta.silent, true);
    assert.match(notice.meta.text.student, /^Rashed asked for 2 more days/);
    assert.deepEqual(notice.readBy.map((r) => String(r.user)), [String(ctx.tutor._id)]);
    assert.ok(events.some((e) => e.event === "new_message"));
    assert.ok(events.some((e) => e.event === "chat_updated" && e.to === String(ctx.student._id)));

    // A second request while one is waiting is refused
    const again = await call(AssignmentController.requestExtension, {
      id: ctx.assignment._id, user: ctx.asTutor, body: { extensionHours: 12, reason: "again" }, app,
    });
    assert.equal(again.statusCode, 400);

    // The tutor can't approve their own request
    const selfApprove = await call(AssignmentController.respondToExtension, {
      id: ctx.assignment._id, user: ctx.asTutor, body: { action: "approve" }, app,
    });
    assert.equal(selfApprove.statusCode, 403);

    const before = Date.now();
    const approved = await call(AssignmentController.respondToExtension, {
      id: ctx.assignment._id, user: ctx.asStudent, body: { action: "approve" }, app,
    });
    assert.equal(approved.statusCode, 200, JSON.stringify(approved.body));

    fresh = await AssignmentModel.findById(ctx.assignment._id).lean();
    assert.equal(fresh.status, "in_progress");
    assert.equal(fresh.overdueExtension.status, "approved");
    assert.equal(fresh.overdueMarkedAt, null);
    assert.equal(fresh.gracePeriodEndsAt, null);
    // 48 hours from when the student approved, not from the old deadline
    const gained = fresh.deadline.getTime() - before;
    assert.ok(gained >= 48 * HOUR - 1000 && gained <= 48 * HOUR + 60_000, `deadline moved ${gained} ms`);

    const tutorBell = await NotificationModel.findOne({ user: ctx.tutor._id, type: "extension_response" }).lean();
    assert.ok(tutorBell);
    assert.equal(tutorBell.side, "tutor");
    assert.equal(tutorBell.title, "More time approved");

    const approvedNotice = await MessageModel.findOne({ chat: ctx.chat._id, "meta.kind": "extension_approved" }).lean();
    assert.ok(approvedNotice);
    assert.match(approvedNotice.meta.text.tutor, /^Nadia approved 2 more days/);
    assert.deepEqual(approvedNotice.readBy.map((r) => String(r.user)), [String(ctx.student._id)]);

    // The chat's side panel still lists it (now in progress)
    const chatDoc = await ChatModel.findById(ctx.chat._id).lean();
    assert.equal(String(chatDoc.lastMessage), String(approvedNotice._id));
  } finally {
    await ctx.cleanup();
  }
});

test("the student declines, then gives a different time; giving time answers a request", { skip }, async () => {
  const ctx = await setup();
  try {
    const { app } = fakeApp();

    await call(AssignmentController.requestExtension, {
      id: ctx.assignment._id, user: ctx.asTutor, body: { extensionHours: 168, reason: "Need a week" }, app,
    });
    const declined = await call(AssignmentController.respondToExtension, {
      id: ctx.assignment._id, user: ctx.asStudent, body: { action: "reject" }, app,
    });
    assert.equal(declined.statusCode, 200);
    let fresh = await AssignmentModel.findById(ctx.assignment._id).lean();
    assert.equal(fresh.status, "overdue");
    assert.equal(fresh.overdueExtension.status, "rejected");
    assert.ok(await MessageModel.exists({ chat: ctx.chat._id, "meta.kind": "extension_declined" }));

    // Ask again; the student gives 1 day instead of 3
    await call(AssignmentController.requestExtension, {
      id: ctx.assignment._id, user: ctx.asTutor, body: { extensionHours: 72, reason: "Three days please" }, app,
    });

    // Only the student can give time, and only 1-168 hours
    const tutorGives = await call(AssignmentController.grantExtension, {
      id: ctx.assignment._id, user: ctx.asTutor, body: { extensionHours: 24 }, app,
    });
    assert.equal(tutorGives.statusCode, 403);
    const tooMuch = await call(AssignmentController.grantExtension, {
      id: ctx.assignment._id, user: ctx.asStudent, body: { extensionHours: 500 }, app,
    });
    assert.equal(tooMuch.statusCode, 400);

    const given = await call(AssignmentController.grantExtension, {
      id: ctx.assignment._id, user: ctx.asStudent, body: { extensionHours: 24 }, app,
    });
    assert.equal(given.statusCode, 200, JSON.stringify(given.body));
    fresh = await AssignmentModel.findById(ctx.assignment._id).lean();
    assert.equal(fresh.status, "in_progress");
    assert.equal(fresh.overdueExtension.status, "approved");
    assert.equal(fresh.overdueExtension.extensionHours, 72, "what the tutor asked for");
    assert.equal(fresh.overdueExtension.grantedHours, 24, "what the student gave");
    assert.ok(fresh.deadline.getTime() > Date.now() + 23 * HOUR);

    const tutorBell = await NotificationModel.findOne({ user: ctx.tutor._id, type: "extension_granted" }).lean();
    assert.ok(tutorBell);
    assert.match(tutorBell.message, /gave you 1 more day/);
    const notice = await MessageModel.findOne({ chat: ctx.chat._id, "meta.kind": "extension_granted" }).lean();
    assert.match(notice.meta.text.tutor, /^Nadia gave you 1 more day/);

    // Now nothing is waiting: a response is refused
    const late = await call(AssignmentController.respondToExtension, {
      id: ctx.assignment._id, user: ctx.asStudent, body: { action: "approve" }, app,
    });
    assert.equal(late.statusCode, 400);
  } finally {
    await ctx.cleanup();
  }
});

test("giving time without a chat still works (no notice posted)", { skip }, async () => {
  const ctx = await setup();
  try {
    await ChatModel.deleteOne({ _id: ctx.chat._id });
    const { app } = fakeApp();
    const given = await call(AssignmentController.grantExtension, {
      id: ctx.assignment._id, user: ctx.asStudent, body: { extensionHours: 12 }, app,
    });
    assert.equal(given.statusCode, 200);
    assert.equal(await MessageModel.countDocuments({ chat: ctx.chat._id }), 0);
    const fresh = await AssignmentModel.findById(ctx.assignment._id).lean();
    assert.equal(fresh.status, "in_progress");
  } finally {
    await ctx.cleanup();
  }
});
