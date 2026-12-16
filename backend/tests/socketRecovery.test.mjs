// A real Socket.IO server and client (no database): a connection that drops
// for a moment comes back with everything that was sent while it was gone.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { io as connectClient } from "socket.io-client";

if (!process.env.JWT_ACCESS_TOKEN_SECRET_KEY) {
  process.env.JWT_ACCESS_TOKEN_SECRET_KEY = "test-access-secret";
}

const { SocketManager, userRoom } = await import("../config/socket.js");
const { default: UserModel } = await import("../models/User.js");
const { default: ChatModel } = await import("../models/Chat.js");

const student = {
  _id: new mongoose.Types.ObjectId(),
  name: "Student",
  roles: ["user"],
  status: "active",
};
let accountStatus = "active";

// Stand-ins for the database: the login check, the ban check, and the chat list
const originalFindById = UserModel.findById;
const originalFind = ChatModel.find;
UserModel.findById = () => ({
  select: (fields) =>
    fields === "status"
      ? { lean: async () => ({ status: accountStatus }) }
      : Promise.resolve({ ...student, status: accountStatus }),
});
ChatModel.find = () => ({ select: () => ({ lean: async () => [] }) });

const waitFor = async (check, what, timeoutMs = 3000) => {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeoutMs) throw new Error(`Timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

const startServer = async () => {
  const httpServer = createServer();
  const manager = new SocketManager({ offlineGraceMs: 0 });
  manager.initialize(httpServer);
  await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const { port } = httpServer.address();
  return {
    manager,
    url: `http://127.0.0.1:${port}`,
    close: async () => {
      manager.io.close();
      await new Promise((resolve) => httpServer.close(resolve));
    },
  };
};

const connect = (url) => {
  const token = jwt.sign({ _id: String(student._id) }, process.env.JWT_ACCESS_TOKEN_SECRET_KEY, {
    expiresIn: "5m",
  });
  // Reconnect by hand in these tests, to control the timing of the drop
  return connectClient(url, { auth: { token }, transports: ["websocket"], reconnection: false });
};

const userId = String(student._id);

test("after a short drop the connection is restored, with the events it missed", async () => {
  accountStatus = "active";
  const server = await startServer();
  const client = connect(server.url);
  const notifications = [];
  let confirmations = 0;
  client.on("notification", (data) => notifications.push(data));
  client.on("connected", () => {
    confirmations += 1;
  });

  try {
    await waitFor(() => confirmations === 1, "the first connection");
    assert.equal(client.recovered, false);

    // The network drops (not a logout)
    client.io.engine.close();
    await waitFor(() => !server.manager.connectedUsers.has(userId), "the server to notice the drop");

    // Sent while the connection is down
    server.manager.emitToUser(userId, "notification", { notification: { _id: "n1", title: "New proposal" } });

    client.connect();
    await waitFor(() => confirmations === 2, "the connection to come back");
    assert.equal(client.recovered, true, "the server restored the connection");
    assert.deepEqual(
      notifications.map((n) => n.notification._id),
      ["n1"],
      "the missed notification arrived"
    );

    // The returning connection is a full member again: same person, same room
    assert.equal(server.manager.connectedUsers.get(userId).sockets.size, 1);
    const [serverSocket] = await server.manager.io.in(userRoom(userId)).fetchSockets();
    assert.ok(serverSocket, "back in the person's room");
    server.manager.emitToUser(userId, "notification", { notification: { _id: "n2" } });
    await waitFor(() => notifications.length === 2, "a live notification after the drop");
  } finally {
    client.disconnect();
    await server.close();
  }
});

test("a connection that comes back after the account was banned is closed", async () => {
  accountStatus = "active";
  const server = await startServer();
  const client = connect(server.url);
  let confirmations = 0;
  client.on("connected", () => {
    confirmations += 1;
  });
  let closedByServer = false;
  client.on("disconnect", (reason) => {
    if (reason === "io server disconnect") closedByServer = true;
  });

  try {
    await waitFor(() => confirmations === 1, "the first connection");
    client.io.engine.close();
    await waitFor(() => !server.manager.connectedUsers.has(userId), "the server to notice the drop");

    accountStatus = "banned";
    client.connect();
    await waitFor(() => closedByServer, "the server to close the returning connection");
    assert.equal(confirmations, 1, "it was never confirmed");
  } finally {
    accountStatus = "active";
    client.disconnect();
    await server.close();
  }
});

test("signing out ends the connection for good: the next one starts fresh", async () => {
  accountStatus = "active";
  const server = await startServer();
  const client = connect(server.url);
  let confirmations = 0;
  client.on("connected", () => {
    confirmations += 1;
  });

  try {
    await waitFor(() => confirmations === 1, "the first connection");
    client.disconnect();
    await waitFor(() => !server.manager.connectedUsers.has(userId), "the server to notice");
    client.connect();
    await waitFor(() => confirmations === 2, "a new connection");
    assert.equal(client.recovered, false);
  } finally {
    client.disconnect();
    await server.close();
  }
});

test.after(() => {
  UserModel.findById = originalFindById;
  ChatModel.find = originalFind;
});
