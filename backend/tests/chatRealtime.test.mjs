import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import { SocketManager, userRoom } from "../config/socket.js";
import ChatModel from "../models/Chat.js";
import MessageModel from "../models/Message.js";
import ProposalModel from "../models/Proposal.js";
import NotificationModel from "../models/Notification.js";
import { canTutorSendMessage } from "../utils/chatGate.js";

// ---- tiny stand-ins for Socket.IO, so the manager can run without a server ----

const makeIo = () => {
  const emitted = [];
  const roomOps = [];
  return {
    emitted,
    roomOps,
    to: (room) => ({ emit: (event, data) => emitted.push({ room, event, data }) }),
    in: (room) => ({
      socketsJoin: (target) => roomOps.push({ op: "join", room, target }),
      socketsLeave: (target) => roomOps.push({ op: "leave", room, target }),
    }),
  };
};

let socketCounter = 0;
const makeSocket = (user, broadcasts) => {
  const handlers = {};
  const socket = {
    id: `s${++socketCounter}`,
    userId: String(user._id),
    user,
    connected: true,
    rooms: new Set(),
    emitted: [],
    join(room) {
      this.rooms.add(room);
    },
    leave(room) {
      this.rooms.delete(room);
    },
    on(event, fn) {
      handlers[event] = fn;
    },
    emit(event, data) {
      this.emitted.push({ event, data });
    },
    to: () => ({ emit: () => {} }),
    broadcast: { emit: (event, data) => broadcasts.push({ event, data }) },
    trigger(event, ...args) {
      return handlers[event]?.(...args);
    },
  };
  return socket;
};

const makeUser = (name, roles = ["user"]) => ({
  _id: new mongoose.Types.ObjectId(),
  name,
  email: `${name.toLowerCase()}@example.com`,
  roles,
});

// No database in these tests: users have no chats yet
const originalFind = ChatModel.find;
ChatModel.find = () => ({ select: () => ({ lean: async () => [] }) });
// ...and message notifications are covered in chatNotifications.test.mjs
NotificationModel.exists = async () => ({ _id: 1 });

test("a person with several connections stays online until the last one closes", async () => {
  const manager = new SocketManager({ offlineGraceMs: 0 });
  manager.io = makeIo();
  const broadcasts = [];
  const student = makeUser("Student");

  const tabA = makeSocket(student, broadcasts);
  const tabB = makeSocket(student, broadcasts);
  await manager.handleConnection(tabA);
  await manager.handleConnection(tabB);

  assert.equal(broadcasts.filter((b) => b.event === "user_online").length, 1);
  assert.equal(manager.connectedUsers.get(String(student._id)).sockets.size, 2);
  assert.ok(tabA.rooms.has(userRoom(student._id)));
  assert.ok(tabB.rooms.has(userRoom(student._id)));

  manager.handleDisconnection(tabA, "client namespace disconnect");
  assert.equal(broadcasts.filter((b) => b.event === "user_offline").length, 0);
  assert.equal(manager.isUserOnline(student._id), true);

  manager.handleDisconnection(tabB, "transport close");
  assert.equal(broadcasts.filter((b) => b.event === "user_offline").length, 1);
  assert.equal(manager.isUserOnline(student._id), false);
});

test("a page that starts listening late can ask who is online", async () => {
  const manager = new SocketManager();
  manager.io = makeIo();
  const broadcasts = [];
  const student = makeUser("Student");
  const tutor = makeUser("Tutor", ["user", "tutor"]);

  const studentTab = makeSocket(student, broadcasts);
  const tutorTab = makeSocket(tutor, broadcasts);
  await manager.handleConnection(studentTab);
  await manager.handleConnection(tutorTab);

  studentTab.emitted = [];
  studentTab.trigger("get_online_users");
  const reply = studentTab.emitted.find((e) => e.event === "online_users");
  assert.ok(reply, "online_users is sent back");
  const ids = reply.data.users.map((u) => String(u._id));
  assert.ok(ids.includes(String(tutor._id)));
  assert.ok(ids.includes(String(student._id)));
  // Presence goes to everyone connected, so it must not carry email addresses
  assert.ok(reply.data.users.every((u) => !("email" in u)));
  const online = broadcasts.find((b) => b.event === "user_online");
  assert.ok(!("email" in online.data.userData));
});

test("emitToUser reaches every connection through the person's room", async () => {
  const manager = new SocketManager();
  manager.io = makeIo();
  const student = makeUser("Student");
  await manager.handleConnection(makeSocket(student, []));

  const reached = manager.emitToUser(student._id, "notification", { title: "Hi" });
  assert.equal(reached, true);
  assert.deepEqual(manager.io.emitted.at(-1), {
    room: userRoom(student._id),
    event: "notification",
    data: { title: "Hi" },
  });
});

test("addUsersToChat and removeUsersFromChat move all of a person's connections", () => {
  const manager = new SocketManager();
  manager.io = makeIo();
  const chatId = new mongoose.Types.ObjectId();
  const tutorId = new mongoose.Types.ObjectId();

  manager.addUsersToChat(chatId, [tutorId]);
  manager.removeUsersFromChat(chatId, [tutorId]);

  assert.deepEqual(manager.io.roomOps, [
    { op: "join", room: userRoom(tutorId), target: String(chatId) },
    { op: "leave", room: userRoom(tutorId), target: String(chatId) },
  ]);
});

test("quick messages are saved and delivered in the order they were sent", async () => {
  const manager = new SocketManager();
  manager.io = makeIo();
  const student = makeUser("Student");
  const socket = makeSocket(student, []);
  manager.setupSocketEvents(socket);
  const chatId = String(new mongoose.Types.ObjectId());
  socket.rooms.add(chatId);

  const originalFindOne = ChatModel.findOne;
  const originalUpdateOne = ChatModel.updateOne;
  const originalSave = MessageModel.prototype.save;
  ChatModel.findOne = () => ({
    select: () => ({
      lean: async () => ({ _id: chatId, type: "direct", participants: [{ user: student._id }] }),
    }),
  });
  ChatModel.updateOne = async () => ({});
  // Make earlier messages slower to save, which used to reorder them
  const saved = [];
  MessageModel.prototype.save = async function () {
    const delay = { "burst 1": 60, "burst 2": 40, "burst 3": 20, "burst 4": 0 }[this.content] ?? 0;
    await new Promise((resolve) => setTimeout(resolve, delay));
    this.createdAt = new Date();
    saved.push(this.content);
    return this;
  };

  try {
    const acks = [];
    for (let i = 1; i <= 4; i += 1) {
      socket.trigger("send_message", { chatId, content: `burst ${i}`, tempId: `t${i}` }, (res) => acks.push(res));
    }
    await new Promise((resolve) => setTimeout(resolve, 400));

    const delivered = manager.io.emitted
      .filter((e) => e.event === "new_message")
      .map((e) => e.data.message.content);
    assert.deepEqual(saved, ["burst 1", "burst 2", "burst 3", "burst 4"]);
    assert.deepEqual(delivered, ["burst 1", "burst 2", "burst 3", "burst 4"]);
    assert.deepEqual(acks.map((a) => [a.ok, a.tempId]), [
      [true, "t1"],
      [true, "t2"],
      [true, "t3"],
      [true, "t4"],
    ]);
    // the sender comes from the connection, not an extra database read
    assert.equal(manager.io.emitted.find((e) => e.event === "new_message").data.message.sender.name, "Student");
  } finally {
    ChatModel.findOne = originalFindOne;
    ChatModel.updateOne = originalUpdateOne;
    MessageModel.prototype.save = originalSave;
  }
});

test("empty and invalid messages are refused with a reason", async () => {
  const manager = new SocketManager();
  manager.io = makeIo();
  const socket = makeSocket(makeUser("Student"), []);
  const acks = [];

  await manager.handleSendMessage(socket, { chatId: "not-an-id", content: "hi" }, (r) => acks.push(r));
  await manager.handleSendMessage(socket, { chatId: String(new mongoose.Types.ObjectId()), content: "   " }, (r) => acks.push(r));

  assert.deepEqual(acks.map((a) => a.ok), [false, false]);
  assert.equal(acks[1].code, "EMPTY_MESSAGE");
});

test("tutor rule: reply after the student writes, with a proposal, or once the student has paid", async () => {
  const tutor = makeUser("Tutor", ["user", "tutor"]);
  const student = makeUser("Student");
  const chat = {
    _id: new mongoose.Types.ObjectId(),
    type: "direct",
    participants: [{ user: student._id }, { user: tutor._id }],
  };

  const originalProposalFindOne = ProposalModel.findOne;
  const originalExists = MessageModel.exists;
  let proposal = null;
  let studentWrote = false;
  let greeted = false;
  ProposalModel.findOne = () => ({ select: () => ({ lean: async () => proposal }) });
  MessageModel.exists = async (filter) =>
    filter["meta.kind"] === "payment_greeting"
      ? (greeted ? { _id: 1 } : null)
      : (studentWrote ? { _id: 1 } : null);

  try {
    assert.deepEqual(await canTutorSendMessage(chat, student), { allowed: true });
    assert.equal((await canTutorSendMessage(chat, tutor)).allowed, false);

    proposal = { status: "pending" };
    assert.equal((await canTutorSendMessage(chat, tutor)).allowed, true);

    // A chat that opened when the student paid (it starts with the tutor's
    // automatic greeting).
    proposal = null;
    greeted = true;
    assert.equal((await canTutorSendMessage(chat, tutor)).allowed, true);

    const other = { ...chat, _id: new mongoose.Types.ObjectId() };
    greeted = false;
    studentWrote = true;
    assert.equal((await canTutorSendMessage(other, tutor)).allowed, true);
  } finally {
    ProposalModel.findOne = originalProposalFindOne;
    MessageModel.exists = originalExists;
  }
});

test("a quick reconnect doesn't make someone flash offline", async () => {
  const manager = new SocketManager({ offlineGraceMs: 80 });
  manager.io = makeIo();
  const broadcasts = [];
  const student = makeUser("Student");
  const count = (event) => broadcasts.filter((b) => b.event === event).length;

  const first = makeSocket(student, broadcasts);
  await manager.handleConnection(first);
  assert.equal(count("user_online"), 1);

  // Page reload: the old connection closes, a new one opens a moment later
  manager.handleDisconnection(first, "transport close");
  assert.equal(manager.isUserOnline(student._id), true, "still online during the grace period");
  const second = makeSocket(student, broadcasts);
  await manager.handleConnection(second);
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(count("user_offline"), 0, "nobody was told they went offline");
  assert.equal(count("user_online"), 1, "nor that they came online again");

  // Really gone: "offline" goes out once the grace period ends
  manager.handleDisconnection(second, "transport close");
  assert.equal(count("user_offline"), 0);
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(count("user_offline"), 1);
  assert.equal(manager.isUserOnline(student._id), false);
});

test("joining a chat that the connection already joined needs no database lookup", async () => {
  const manager = new SocketManager();
  manager.io = makeIo();
  const student = makeUser("Student");
  const socket = makeSocket(student, []);
  manager.setupSocketEvents(socket);
  const chatId = String(new mongoose.Types.ObjectId());
  socket.rooms.add(chatId);
  socket.chatsReady = Promise.resolve();

  const originalFindOne = ChatModel.findOne;
  let lookups = 0;
  ChatModel.findOne = () => {
    lookups += 1;
    return { select: () => ({ lean: async () => null }) };
  };
  try {
    await socket.trigger("join_chat", { chatId });
    assert.equal(lookups, 0);
    assert.deepEqual(socket.emitted.at(-1), { event: "joined_chat", data: { chatId } });

    // A chat it hasn't joined is still checked
    await socket.trigger("join_chat", { chatId: String(new mongoose.Types.ObjectId()) });
    assert.equal(lookups, 1);
  } finally {
    ChatModel.findOne = originalFindOne;
  }
});

test("a reply's original message is loaded alongside the chat check, not after it", async () => {
  const manager = new SocketManager();
  manager.io = makeIo();
  const student = makeUser("Student");
  const socket = makeSocket(student, []);
  const chatId = String(new mongoose.Types.ObjectId());
  const replyTo = String(new mongoose.Types.ObjectId());

  const originalChatFindOne = ChatModel.findOne;
  const originalUpdateOne = ChatModel.updateOne;
  const originalMessageFindOne = MessageModel.findOne;
  const originalSave = MessageModel.prototype.save;
  let replyLookupStarted = false;
  let replyStartedBeforeChatCheckEnded = null;
  ChatModel.findOne = () => ({
    select: () => ({
      lean: async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        replyStartedBeforeChatCheckEnded = replyLookupStarted;
        return { _id: chatId, type: "direct", participants: [{ user: student._id }] };
      },
    }),
  });
  MessageModel.findOne = () => {
    replyLookupStarted = true;
    return { lean: async () => ({ _id: replyTo, chat: chatId, content: "earlier" }) };
  };
  ChatModel.updateOne = async () => ({});
  MessageModel.prototype.save = async function () {
    this.createdAt = new Date();
    return this;
  };

  try {
    const acks = [];
    await manager.handleSendMessage(socket, { chatId, content: "a reply", replyTo }, (r) => acks.push(r));
    assert.equal(acks[0]?.ok, true);
    assert.equal(replyStartedBeforeChatCheckEnded, true);
    assert.equal(manager.io.emitted.find((e) => e.event === "new_message").data.message.replyTo.content, "earlier");
  } finally {
    ChatModel.findOne = originalChatFindOne;
    ChatModel.updateOne = originalUpdateOne;
    MessageModel.findOne = originalMessageFindOne;
    MessageModel.prototype.save = originalSave;
  }
});

test("once the student has written, the tutor's messages skip the proposal lookup", async () => {
  const tutor = makeUser("Tutor", ["user", "tutor"]);
  const student = makeUser("Student");
  const chat = {
    _id: new mongoose.Types.ObjectId(),
    type: "direct",
    participants: [{ user: student._id }, { user: tutor._id }],
  };

  const originalProposalFindOne = ProposalModel.findOne;
  const originalExists = MessageModel.exists;
  let proposalLookups = 0;
  ProposalModel.findOne = () => {
    proposalLookups += 1;
    return { select: () => ({ lean: async () => null }) };
  };
  MessageModel.exists = async () => ({ _id: 1 }); // the student wrote

  try {
    assert.equal((await canTutorSendMessage(chat, tutor)).allowed, true);
    assert.equal(proposalLookups, 1);
    // Remembered for this chat: later messages need no lookups
    assert.equal((await canTutorSendMessage(chat, tutor)).allowed, true);
    assert.equal((await canTutorSendMessage(chat, tutor)).allowed, true);
    assert.equal(proposalLookups, 1);
  } finally {
    ProposalModel.findOne = originalProposalFindOne;
    MessageModel.exists = originalExists;
  }
});

test.after(() => {
  ChatModel.find = originalFind;
});
