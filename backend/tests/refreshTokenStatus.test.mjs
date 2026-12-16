import test from "node:test";
import assert from "node:assert/strict";

const { default: UserController, isSessionEndedError } = await import("../controllers/userController.js");

test("an ended login is told apart from a server failure", () => {
  // verifyRefreshToken throws a plain object
  assert.equal(isSessionEndedError({ error: true, message: "Invalid refresh Token" }), true);
  assert.equal(isSessionEndedError(new Error("Invalid refresh token")), true);
  assert.equal(isSessionEndedError(new Error("User not found")), true);
  assert.equal(isSessionEndedError(new Error("Unauthorized access")), true);
  assert.equal(isSessionEndedError(new Error("connection timed out")), false);
  assert.equal(isSessionEndedError(undefined), false);
});

test("renewing a login without a valid refresh token answers 401, not 500", async () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    cookie() {},
    clearCookie() {},
  };
  // No refresh cookie at all: the check fails before any database lookup
  // (the stored-token lookup is replaced so the test needs no database).
  const { default: UserRefreshToken } = await import("../models/UserRefreshToken.js");
  const originalFindOne = UserRefreshToken.findOne;
  UserRefreshToken.findOne = async () => null;
  try {
    await UserController.getNewAccessToken({ cookies: {} }, res);
  } finally {
    UserRefreshToken.findOne = originalFindOne;
  }
  assert.equal(res.statusCode, 401);
  assert.equal(res.body?.status, "failed");
});
