// The chat's task list includes the pair's overdue work, so the student can
// extend the deadline or cancel for a refund from the chat.
import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import UserModel from "../models/User.js";
import ChatModel from "../models/Chat.js";
import AssignmentModel from "../models/Assignment.js";
import ChatController from "../controllers/chatController.js";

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

test("overdue paid work shows in the chat's task list; unpaid or cancelled work does not", { skip }, async () => {
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(databaseUrl, { dbName: "aski-db" });
  }
  const tag = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
  const student = await UserModel.create({
    name: `Overdue Student ${tag}`,
    email: `overdue-student-${tag}@example.com`,
    password: "Password123!",
    roles: ["user"],
  });
  const tutor = await UserModel.create({
    name: `Overdue Tutor ${tag}`,
    email: `overdue-tutor-${tag}@example.com`,
    password: "Password123!",
    roles: ["user", "tutor"],
  });
  const chat = await ChatModel.create({
    name: "Overdue chat",
    type: "direct",
    createdBy: student._id,
    participants: [{ user: student._id }, { user: tutor._id }],
  });
  const base = {
    description: "Chat task list test",
    subject: "Mathematics",
    student: student._id,
    assignedTutor: tutor._id,
    agreedPrice: 500,
    paymentAmount: 500,
    budget: 500,
  };
  const past = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
  const future = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  const created = await AssignmentModel.create([
    {
      ...base,
      title: `Overdue ${tag}`,
      deadline: past,
      status: "overdue",
      paymentStatus: "paid",
      gracePeriodEndsAt: new Date(past.getTime() + 24 * 60 * 60 * 1000),
    },
    { ...base, title: `Running ${tag}`, deadline: future, status: "in_progress", paymentStatus: "paid" },
    { ...base, title: `Unpaid ${tag}`, deadline: future, status: "proposal_accepted", paymentStatus: "pending" },
    { ...base, title: `Cancelled ${tag}`, deadline: past, status: "cancelled", paymentStatus: "refunded" },
  ]);

  try {
    const res = { statusCode: 200 };
    res.status = (code) => ((res.statusCode = code), res);
    res.json = (body) => ((res.body = body), res);
    await ChatController.getActiveAssignments(
      { params: { chatId: String(chat._id) }, user: { _id: student._id } },
      res
    );

    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    const titles = res.body.data.map((a) => a.title);
    assert.deepEqual(titles, [`Overdue ${tag}`, `Running ${tag}`]);
    const overdue = res.body.data[0];
    assert.equal(overdue.status, "overdue");
    assert.ok(overdue.gracePeriodEndsAt, "the panel needs the grace period end to time Cancel");
  } finally {
    await AssignmentModel.deleteMany({ _id: { $in: created.map((a) => a._id) } });
    await ChatModel.deleteOne({ _id: chat._id });
    await UserModel.deleteMany({ _id: { $in: [student._id, tutor._id] } });
  }
});
