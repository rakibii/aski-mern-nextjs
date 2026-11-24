import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

process.env.JWT_ACCESS_TOKEN_SECRET_KEY = "test-access-secret";

const { signSocketToken, verifySocketToken } = await import("../utils/socketToken.js");
const { verifyAccessSocketToken } = await import("../config/socket.js");

test("chat pass is accepted by the chat connection", () => {
  const token = signSocketToken("64b7f0c2a1b2c3d4e5f60718");
  assert.ok(token);
  assert.equal(verifySocketToken(token)._id, "64b7f0c2a1b2c3d4e5f60718");
  assert.equal(verifyAccessSocketToken(token)._id, "64b7f0c2a1b2c3d4e5f60718");
});

test("chat pass cannot be used as a normal login token", () => {
  const token = signSocketToken("64b7f0c2a1b2c3d4e5f60718");
  assert.throws(() => jwt.verify(token, process.env.JWT_ACCESS_TOKEN_SECRET_KEY, { algorithms: ["HS256"] }));
});

test("normal login tokens still work for the chat connection", () => {
  const access = jwt.sign({ _id: "64b7f0c2a1b2c3d4e5f60718", roles: ["user"] }, process.env.JWT_ACCESS_TOKEN_SECRET_KEY, {
    algorithm: "HS256",
    expiresIn: "5m",
  });
  assert.equal(verifyAccessSocketToken(access)._id, "64b7f0c2a1b2c3d4e5f60718");
  assert.equal(verifySocketToken(access), null);
});

test("expired or tampered passes are refused", () => {
  const expired = jwt.sign({ _id: "x", purpose: "socket" }, `${process.env.JWT_ACCESS_TOKEN_SECRET_KEY}:socket`, {
    algorithm: "HS256",
    expiresIn: -10,
  });
  assert.equal(verifySocketToken(expired), null);
  assert.equal(verifyAccessSocketToken(`${signSocketToken("x")}tampered`), null);
});
