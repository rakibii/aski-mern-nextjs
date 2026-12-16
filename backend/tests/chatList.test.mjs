import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import UserModel from "../models/User.js";
import ChatModel from "../models/Chat.js";
import MessageModel from "../models/Message.js";
import ChatController from "../controllers/chatController.js";
import MessageController from "../controllers/messageController.js";

const databaseUrl = process.env.DATABASE_URL || "";
const skip = !databaseUrl ? "Set DATABASE_URL to run DB integration tests" : false;

const connect = async () => {
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(databaseUrl, { dbName: "aski-db" });
    return true;
  }
  return false;
};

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

const makeUser = (seed, label, roles) =>
  UserModel.create({
    name: `List ${label} ${seed}`,
    email: `list-${label.toLowerCase()}-${seed}@example.com`,
    password: "Password123!",
    roles,
  });

const listChats = async (userId, query = {}) => {
  const res = makeRes();
  await ChatController.getUserChats({ query, user: { _id: userId } }, res);
  return res;
};

test(
  "chat list: newest first, people and last message filled in, unread counts, hidden chats left out",
  { skip },
  async () => {
    const seed = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
    let connectedHere = false;
    const users = [];
    const chats = [];
    try {
      connectedHere = await connect();
      const student = await makeUser(seed, "Student", ["user"]);
      const tutorA = await makeUser(seed, "TutorA", ["tutor"]);
      const tutorB = await makeUser(seed, "TutorB", ["tutor"]);
      users.push(student, tutorA, tutorB);

      const now = Date.now();
      const older = await ChatModel.create({
        name: `List older ${seed}`,
        type: "direct",
        createdBy: student._id,
        participants: [{ user: student._id }, { user: tutorA._id }],
        lastActivity: new Date(now - 60_000),
        // A lock left over from before booked sessions stopped locking chats
        isLockedUntil: new Date(now + 3_600_000),
      });
      const newer = await ChatModel.create({
        name: `List newer ${seed}`,
        type: "direct",
        createdBy: student._id,
        participants: [{ user: student._id }, { user: tutorB._id }],
        lastActivity: new Date(now - 1_000),
      });
      const hidden = await ChatModel.create({
        name: `List hidden ${seed}`,
        type: "direct",
        createdBy: student._id,
        participants: [{ user: student._id }, { user: tutorB._id }],
        lastActivity: new Date(now),
        hiddenFor: [student._id],
      });
      chats.push(older, newer, hidden);

      // Two unread messages from tutor B, one already read, one deleted, one
      // written by the student (never unread for them).
      const sent = await MessageModel.insertMany([
        { chat: newer._id, sender: tutorB._id, content: "hello" },
        { chat: newer._id, sender: tutorB._id, content: "are you there?" },
        { chat: newer._id, sender: tutorB._id, content: "seen", readBy: [{ user: student._id }] },
        { chat: newer._id, sender: tutorB._id, content: "gone", isDeleted: true },
        { chat: newer._id, sender: student._id, content: "hi!" },
      ]);
      await ChatModel.updateOne({ _id: newer._id }, { $set: { lastMessage: sent[4]._id } });

      const res = await listChats(student._id);
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.status, "success");

      const { chats: list, totalChats, totalPages, currentPage } = res.body.data;
      assert.equal(totalChats, 2, "the chat the student deleted is left out");
      assert.equal(totalPages, 1);
      assert.equal(currentPage, 1);
      assert.deepEqual(
        list.map((chat) => chat._id.toString()),
        [newer._id.toString(), older._id.toString()],
        "most recent activity first"
      );

      const [first, second] = list;
      assert.equal(first.unreadCount, 2);
      assert.equal(second.unreadCount, 0);

      const names = first.participants.map((p) => p.user.name).sort();
      assert.deepEqual(names, [tutorB.name, student.name].sort());
      assert.equal(first.createdBy.name, student.name);
      assert.equal(first.lastMessage.content, "hi!");
      assert.equal(first.lastMessage.sender.name, student.name);
      assert.equal(first.lastMessage.sender.password, undefined);

      assert.equal("isLockedUntil" in second, false, "old locks are not sent");
      const stored = await ChatModel.findById(older._id).lean();
      assert.equal(stored.isLockedUntil, undefined, "old locks are cleared in the database");

      const paged = await listChats(student._id, { page: 2, limit: 1 });
      assert.equal(paged.body.data.totalChats, 2);
      assert.equal(paged.body.data.totalPages, 2);
      assert.deepEqual(
        paged.body.data.chats.map((chat) => chat._id.toString()),
        [older._id.toString()]
      );
    } finally {
      const chatIds = chats.map((chat) => chat._id);
      await MessageModel.deleteMany({ chat: { $in: chatIds } });
      await ChatModel.deleteMany({ _id: { $in: chatIds } });
      await UserModel.deleteMany({ _id: { $in: users.map((user) => user._id) } });
      if (connectedHere && mongoose.connection.readyState !== 0) await mongoose.disconnect();
    }
  }
);

test(
  "opening a chat: replies show the message they answer, and older pages carry on without gaps",
  { skip },
  async () => {
    const seed = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
    let connectedHere = false;
    const users = [];
    let chatId;
    try {
      connectedHere = await connect();
      const student = await makeUser(seed, "Student", ["user"]);
      const tutor = await makeUser(seed, "Tutor", ["tutor"]);
      users.push(student, tutor);

      const chat = await ChatModel.create({
        name: `List replies ${seed}`,
        type: "direct",
        createdBy: student._id,
        participants: [{ user: student._id }, { user: tutor._id }],
      });
      chatId = chat._id;

      // Messages sent in the same millisecond: paging must still not skip one
      // where two pages meet.
      const sameTime = new Date(Date.now() - 10_000);
      const docs = Array.from({ length: 7 }, (_, i) => ({
        chat: chat._id,
        sender: i % 2 === 0 ? student._id : tutor._id,
        content: `same-time-${i}`,
        createdAt: sameTime,
        updatedAt: sameTime,
      }));
      const inserted = await MessageModel.insertMany(docs, { timestamps: false });
      const reply = await MessageModel.create({
        chat: chat._id,
        sender: tutor._id,
        content: "answering you",
        replyTo: inserted[0]._id,
      });

      const fetch = async (page, limit) => {
        const res = makeRes();
        await MessageController.getChatMessages(
          { params: { chatId: chat._id.toString() }, query: { page, limit }, user: { _id: student._id } },
          res
        );
        return res;
      };

      const page1 = await fetch(1, 3);
      assert.equal(page1.statusCode, 200);
      const newest = page1.body.data.messages.at(-1);
      assert.equal(newest._id.toString(), reply._id.toString());
      assert.equal(newest.replyTo.content, "same-time-0");
      assert.equal(newest.replyTo.sender.name, student.name);
      assert.equal(newest.sender.name, tutor.name);

      const page2 = await fetch(2, 3);
      const page3 = await fetch(3, 3);
      const seen = [page3, page2, page1].flatMap((res) =>
        res.body.data.messages.map((m) => m._id.toString())
      );
      // The oldest page may overlap the next one (the app merges them), but no
      // message may go missing.
      assert.equal(new Set(seen).size, 8, "every message appears across the pages");
    } finally {
      if (chatId) {
        await MessageModel.deleteMany({ chat: chatId });
        await ChatModel.deleteOne({ _id: chatId });
      }
      await UserModel.deleteMany({ _id: { $in: users.map((user) => user._id) } });
      if (connectedHere && mongoose.connection.readyState !== 0) await mongoose.disconnect();
    }
  }
);
