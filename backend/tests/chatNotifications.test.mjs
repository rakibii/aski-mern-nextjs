import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import NotificationModel from "../models/Notification.js";
import {
  notifyNewChatMessage,
  markChatNotificationsRead,
  MESSAGE_NOTIFICATION_TYPE,
} from "../utils/chatNotifications.js";

// In-memory stand-in for the notifications collection
const store = [];
const matches = (doc, query) =>
  String(doc.user) === String(query.user) &&
  doc.type === query.type &&
  doc.data.chatId === query["data.chatId"] &&
  (query.isRead === undefined || doc.isRead === query.isRead) &&
  (!query.$or ||
    query.$or.some((cond) =>
      cond.isRead === false ? !doc.isRead : cond.createdAt ? doc.createdAt >= cond.createdAt.$gte : false
    ));

NotificationModel.exists = async (query) => (store.some((doc) => matches(doc, query)) ? { _id: 1 } : null);
NotificationModel.create = async (doc) => {
  await new Promise((resolve) => setTimeout(resolve, 5));
  const saved = { _id: new mongoose.Types.ObjectId(), isRead: false, createdAt: new Date(), ...doc };
  store.push(saved);
  return saved;
};
NotificationModel.updateMany = async (query, update) => {
  let modifiedCount = 0;
  store.forEach((doc) => {
    if (matches(doc, query)) {
      Object.assign(doc, update.$set);
      modifiedCount += 1;
    }
  });
  return { modifiedCount };
};

const student = { _id: new mongoose.Types.ObjectId(), name: "Ashikur" };
const tutor = { _id: new mongoose.Types.ObjectId(), name: "Erin" };
const chatId = String(new mongoose.Types.ObjectId());
const participants = [{ user: student._id }, { user: tutor._id }];

const makeSocketManager = () => {
  const sent = [];
  return { sent, emitToUser: (userId, event, data) => sent.push({ userId: String(userId), event, data }) };
};

test("the other person gets one notification with a link to the chat", async () => {
  store.length = 0;
  const socketManager = makeSocketManager();

  await notifyNewChatMessage({ socketManager, chatId, participants, message: { content: "hi", _id: 1 }, sender: student });

  assert.equal(store.length, 1);
  assert.equal(String(store[0].user), String(tutor._id));
  assert.equal(store[0].type, MESSAGE_NOTIFICATION_TYPE);
  assert.equal(store[0].title, "New message from Ashikur");
  assert.equal(store[0].message, "hi");
  assert.equal(store[0].link, `/user/messages?chatId=${chatId}`);
  assert.deepEqual(socketManager.sent.map((s) => [s.userId, s.event]), [[String(tutor._id), "notification"]]);
});

test("no second notification while one is unread or within the quiet period", async () => {
  store.length = 0;
  const socketManager = makeSocketManager();
  const send = (content) =>
    notifyNewChatMessage({ socketManager, chatId, participants, message: { content }, sender: student });

  // two quick messages at once: still only one notification
  await Promise.all([send("one"), send("two")]);
  assert.equal(store.length, 1);

  // read it, then another message right away: still inside the quiet period
  assert.equal(await markChatNotificationsRead(tutor._id, chatId), 1);
  await send("three");
  assert.equal(store.length, 1);

  // after the quiet period, a new message notifies again
  store[0].createdAt = new Date(Date.now() - 11 * 60 * 1000);
  await send("four");
  assert.equal(store.length, 2);
  assert.equal(store[1].message, "four");
});

test("attachments get a short description and the sender is never notified", async () => {
  store.length = 0;
  await notifyNewChatMessage({
    socketManager: makeSocketManager(),
    chatId: String(new mongoose.Types.ObjectId()),
    participants,
    message: { content: "", attachments: [{ filename: "a.pdf" }] },
    sender: tutor,
  });
  assert.equal(store.length, 1);
  assert.equal(String(store[0].user), String(student._id));
  assert.equal(store[0].message, "Sent an attachment");
});
