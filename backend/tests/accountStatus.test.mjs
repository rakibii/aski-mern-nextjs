import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";

import UserModel from "../models/User.js";
import PlatformSettingsModel from "../models/PlatformSettings.js";
import UserController from "../controllers/userController.js";
import { SocketManager, userRoom } from "../config/socket.js";
import { ACCOUNT_SUSPENDED_MESSAGE, isAccountActive } from "../utils/accountStatus.js";

// A stand-in for a Mongoose query: chainable, and awaitable to `value`.
const queryOf = (value) => {
  const query = {
    select: () => query,
    lean: () => query,
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  };
  return query;
};


const makeRes = () => {
  const res = { statusCode: 200, body: null, cookies: [] };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (body) => {
    res.body = body;
    return res;
  };
  res.cookie = (...args) => {
    res.cookies.push(args);
    return res;
  };
  return res;
};

test("only active accounts count as active", () => {
  assert.equal(isAccountActive({ status: "active" }), true);
  assert.equal(isAccountActive({ status: "banned" }), false);
  assert.equal(isAccountActive({ status: "suspended" }), false);
  assert.equal(isAccountActive(null), false);
});

test("a banned account cannot sign in with email and password", async (t) => {
  const passwordHash = await bcrypt.hash("right-password", 4);
  const bannedUser = {
    _id: "u1",
    email: "banned@example.com",
    is_verified: true,
    password: passwordHash,
    status: "banned",
    roles: ["user"],
  };
  // userLogin loads the password hash with .select("+password").
  t.mock.method(UserModel, "findOne", () => queryOf(bannedUser));
  t.mock.method(PlatformSettingsModel, "findOne", () => ({ lean: async () => null }));

  const res = makeRes();
  await UserController.userLogin(
    { body: { email: bannedUser.email, password: "right-password", role: "user" }, query: {} },
    res
  );
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.message, ACCOUNT_SUSPENDED_MESSAGE);
  assert.equal(res.cookies.length, 0, "no login cookies are set");

  // A wrong password gets the usual answer, so the ban is only shown to the owner.
  const wrong = makeRes();
  await UserController.userLogin(
    { body: { email: bannedUser.email, password: "wrong-password", role: "user" }, query: {} },
    wrong
  );
  assert.equal(wrong.statusCode, 401);
  assert.equal(wrong.body.message, "Invalid email or password");
});

test("banning closes the user's open chat connections", () => {
  const closed = [];
  const manager = new SocketManager();
  manager.io = {
    in: (room) => ({ disconnectSockets: (close) => closed.push({ room, close }) }),
  };
  manager.disconnectUser("abc123");
  assert.deepEqual(closed, [{ room: userRoom("abc123"), close: true }]);
});

// ---- token refresh ----

test("a banned account cannot refresh its login", async (t) => {
  const { default: jwt } = await import("jsonwebtoken");
  const { default: UserRefreshTokenModel } = await import("../models/UserRefreshToken.js");
  const { default: refreshAccessToken } = await import("../utils/refreshAccessTooken.js");

  process.env.JWT_REFRESH_TOKEN_SECRET_KEY ||= "test-refresh-secret";
  const userId = "507f1f77bcf86cd799439011";
  const token = jwt.sign({ _id: userId }, process.env.JWT_REFRESH_TOKEN_SECRET_KEY);

  t.mock.method(UserRefreshTokenModel, "findOne", async () => ({ token, blacklisted: false }));
  t.mock.method(UserModel, "findById", async () => ({ _id: userId, status: "banned", roles: ["user"] }));

  await assert.rejects(
    () => refreshAccessToken({ cookies: { refreshToken: token } }, {}),
    /Unauthorized access/
  );
});

// ---- banning from the admin panel ----

const AdminControllerPromise = import("../controllers/adminController.js");
const AdminLogModelPromise = import("../models/AdminLog.js");
const targetId = "507f1f77bcf86cd799439012";

const banRequest = (socketManager) => ({
  params: { id: targetId },
  body: { reason: "test" },
  user: { _id: "507f1f77bcf86cd799439013" },
  app: { get: (key) => (key === "socketManager" ? socketManager : undefined) },
});

test("admins cannot be banned from the admin panel", async (t) => {
  const { default: AdminController } = await AdminControllerPromise;
  t.mock.method(UserModel, "findById", () => ({
    select: () => ({ lean: async () => ({ _id: targetId, roles: ["user", "admin"] }) }),
  }));
  const update = t.mock.method(UserModel, "findByIdAndUpdate", () => {
    throw new Error("should not update an admin");
  });

  const res = makeRes();
  await AdminController.banUser(banRequest(null), res);
  assert.equal(res.statusCode, 400);
  assert.equal(update.mock.callCount(), 0);
});

test("banning a user saves the ban and closes their open connections", async (t) => {
  const { default: AdminController } = await AdminControllerPromise;
  const { default: AdminLogModel } = await AdminLogModelPromise;
  t.mock.method(UserModel, "findById", () => ({
    select: () => ({ lean: async () => ({ _id: targetId, roles: ["user"] }) }),
  }));
  const update = t.mock.method(UserModel, "findByIdAndUpdate", () => ({
    lean: async () => ({ _id: targetId, roles: ["user"], status: "banned" }),
  }));
  t.mock.method(AdminLogModel, "create", async () => ({}));
  const disconnected = [];

  const res = makeRes();
  await AdminController.banUser(
    banRequest({ disconnectUser: (id) => disconnected.push(String(id)) }),
    res
  );
  assert.equal(res.statusCode, 200);
  assert.equal(update.mock.calls[0].arguments[1].status, "banned");
  assert.deepEqual(disconnected, [targetId]);
});
