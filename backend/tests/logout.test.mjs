import test from "node:test";
import assert from "node:assert/strict";

import UserController from "../controllers/userController.js";
import userRefreshTokenModel from "../models/UserRefreshToken.js";

const makeRes = () => {
  const res = { statusCode: 200, body: null, cleared: [] };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (body) => {
    res.body = body;
    return res;
  };
  res.clearCookie = (name) => {
    res.cleared.push(name);
    return res;
  };
  return res;
};

test("sign-out with no login still clears both cookies and blacklists nothing", async (t) => {
  const update = t.mock.method(userRefreshTokenModel, "findOneAndUpdate", async () => {
    throw new Error("must not run without a token: an empty filter matches another user's token");
  });
  const res = makeRes();
  await UserController.userLogout({ cookies: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.cleared.sort(), ["accessToken", "refreshToken"]);
  assert.equal(update.mock.callCount(), 0);
});

test("sign-out blacklists this browser's refresh token and clears the cookies", async (t) => {
  const update = t.mock.method(userRefreshTokenModel, "findOneAndUpdate", async () => ({}));
  const res = makeRes();
  await UserController.userLogout({ cookies: { refreshToken: "abc" } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(update.mock.calls[0].arguments[0], { token: "abc" });
  assert.deepEqual(res.cleared.sort(), ["accessToken", "refreshToken"]);
});

test("sign-out still clears the cookies if the database call fails", async (t) => {
  t.mock.method(userRefreshTokenModel, "findOneAndUpdate", async () => {
    throw new Error("database down");
  });
  t.mock.method(console, "error", () => {});
  const res = makeRes();
  await UserController.userLogout({ cookies: { refreshToken: "abc" } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.cleared.sort(), ["accessToken", "refreshToken"]);
});
