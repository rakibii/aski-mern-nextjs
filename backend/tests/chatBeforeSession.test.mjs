import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import mongoose from "mongoose";

import { SocketManager } from "../config/socket.js";
import ChatModel from "../models/Chat.js";
import MessageModel from "../models/Message.js";
import ProposalModel from "../models/Proposal.js";
import NotificationModel from "../models/Notification.js";
import chatRoutes from "../routes/chatRoutes.js";

// A booked session must not stop a student and tutor from talking before it
// starts. The tutor rule (tutor waits for the student to write first) still applies.

const makeIo = () => {
  const emitted = [];
  return {
    emitted,
    to: (room) => ({ emit: (event, data) => emitted.push({ room, event, data }) }),
    in: () => ({ socketsJoin: () => {}, socketsLeave: () => {} }),
  };
};

const makeUser = (name, roles = ["user"]) => ({
  _id: new mongoose.Types.ObjectId(),
  name,
  email: `${name.toLowerCase()}@example.com`,
  roles,
});

const makeSocket = (user) => ({
  id: `s-${user.name}`,
  userId: String(user._id),
  user,
  connected: true,
  rooms: new Set(),
  emit: () => {},
  to: () => ({ emit: () => {} }),
});

const withStubs = async (chat, { studentWrote }, fn) => {
  const originals = {
    findOne: ChatModel.findOne,
    updateOne: ChatModel.updateOne,
    save: MessageModel.prototype.save,
    exists: MessageModel.exists,
    proposal: ProposalModel.findOne,
    notif: NotificationModel.exists,
  };
  ChatModel.findOne = () => ({ select: () => ({ lean: async () => chat }) });
  ChatModel.updateOne = async () => ({});
  MessageModel.prototype.save = async function () {
    this.createdAt = new Date();
    return this;
  };
  MessageModel.exists = async () => (studentWrote() ? { _id: 1 } : null);
  ProposalModel.findOne = () => ({ select: () => ({ lean: async () => null }) });
  NotificationModel.exists = async () => ({ _id: 1 });
  try {
    await fn();
  } finally {
    ChatModel.findOne = originals.findOne;
    ChatModel.updateOne = originals.updateOne;
    MessageModel.prototype.save = originals.save;
    MessageModel.exists = originals.exists;
    ProposalModel.findOne = originals.proposal;
    NotificationModel.exists = originals.notif;
  }
};

test("a student can message the tutor before a booked session starts", async () => {
  const student = makeUser("Student");
  const tutor = makeUser("Tutor", ["user", "tutor"]);
  const chat = {
    _id: new mongoose.Types.ObjectId(),
    type: "direct",
    participants: [{ user: student._id }, { user: tutor._id }],
    // a chat left locked by an older version: session starts tomorrow
    isLockedUntil: new Date(Date.now() + 24 * 60 * 60 * 1000),
  };
  let studentWrote = false;

  await withStubs(chat, { studentWrote: () => studentWrote }, async () => {
    const manager = new SocketManager();
    manager.io = makeIo();

    // The tutor still cannot write first
    const tutorAcks = [];
    await manager.handleSendMessage(makeSocket(tutor), { chatId: String(chat._id), content: "hello" }, (r) =>
      tutorAcks.push(r)
    );
    assert.equal(tutorAcks[0].ok, false);
    assert.equal(tutorAcks[0].code, "NOT_ALLOWED");

    // The student can write before the session starts
    const studentAcks = [];
    await manager.handleSendMessage(
      makeSocket(student),
      { chatId: String(chat._id), content: "Hi, see you tomorrow", tempId: "t1" },
      (r) => studentAcks.push(r)
    );
    assert.equal(studentAcks[0].ok, true, studentAcks[0].error);
    studentWrote = true;

    // ...and the tutor can then reply, still before the session
    const replyAcks = [];
    await manager.handleSendMessage(makeSocket(tutor), { chatId: String(chat._id), content: "See you!" }, (r) =>
      replyAcks.push(r)
    );
    assert.equal(replyAcks[0].ok, true, replyAcks[0].error);
  });
});

test("the REST send routes have no session lock in front of them", () => {
  const sendRoutes = chatRoutes.stack.filter(
    (layer) => layer.route && layer.route.methods.post && /\/messages(\/file)?$/.test(layer.route.path)
  );
  assert.equal(sendRoutes.length, 2);
  for (const layer of sendRoutes) {
    const names = layer.route.stack.map((s) => s.name);
    assert.ok(!names.includes("enforceChatLock"), `${layer.route.path} still has the chat lock`);
  }
});

test("paying for or moving a session does not lock the chat", () => {
  for (const file of ["../controllers/sessionController.js", "../controllers/sessionPaymentController.js"]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.ok(!/isLockedUntil/.test(source), `${file} still sets a chat lock`);
  }
});
