import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import UserModel from "../models/User.js";
import PlatformSettingsModel from "../models/PlatformSettings.js";
import userRefreshTokenModel from "../models/UserRefreshToken.js";
import UserController from "../controllers/userController.js";
import {
  dropUnfinishedTeacherApplication,
  startTeacherApplication,
} from "../utils/authRole.js";

process.env.JWT_ACCESS_TOKEN_SECRET_KEY ||= "test-access-secret";
process.env.JWT_REFRESH_TOKEN_SECRET_KEY ||= "test-refresh-secret";

// ---- the two rules ----

test("signing in as a student drops a teacher application that was never submitted", () => {
  for (const status of ["pending", "incomplete", "rejected"]) {
    const user = { roles: ["user", "tutor"], onboardingStatus: status };
    assert.equal(dropUnfinishedTeacherApplication(user), true, status);
    assert.deepEqual(user.roles, ["user"]);
    assert.equal(user.onboardingStatus, "completed");
  }
  // A teacher-only account (created by "Apply as a teacher" with Google) becomes a student.
  const tutorOnly = { roles: ["tutor"], onboardingStatus: "pending" };
  assert.equal(dropUnfinishedTeacherApplication(tutorOnly), true);
  assert.deepEqual(tutorOnly.roles, ["user"]);
});

test("submitted applications, approved teachers and admins are never changed", () => {
  for (const status of ["under_review", "approved", "completed"]) {
    const user = { roles: ["user", "tutor"], onboardingStatus: status };
    assert.equal(dropUnfinishedTeacherApplication(user), false, status);
    assert.deepEqual(user.roles, ["user", "tutor"]);
  }
  const admin = { roles: ["user", "admin", "tutor"], onboardingStatus: "pending" };
  assert.equal(dropUnfinishedTeacherApplication(admin), false);
  const student = { roles: ["user"], onboardingStatus: "completed" };
  assert.equal(dropUnfinishedTeacherApplication(student), false);
});

test("signing in as a teacher with a student account starts a teacher application", () => {
  const student = { roles: ["user", "student"], onboardingStatus: "completed" };
  assert.equal(startTeacherApplication(student), true);
  assert.deepEqual(student.roles, ["user", "student", "tutor"]);
  assert.equal(student.onboardingStatus, "pending");

  const tutor = { roles: ["user", "tutor"], onboardingStatus: "approved" };
  assert.equal(startTeacherApplication(tutor), false);
  assert.equal(tutor.onboardingStatus, "approved");
  assert.equal(startTeacherApplication({ roles: ["user", "admin"] }), false);
});

// ---- email sign-in ----

const makeRes = () => {
  const res = { statusCode: 200, body: null, cookies: {} };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (body) => {
    res.body = body;
    return res;
  };
  res.cookie = (name, value) => {
    res.cookies[name] = value;
    return res;
  };
  return res;
};

const signIn = async (t, user, role) => {
  t.mock.method(UserModel, "findOne", async () => user);
  t.mock.method(PlatformSettingsModel, "findOne", () => ({ lean: async () => null }));
  t.mock.method(userRefreshTokenModel, "deleteMany", async () => ({}));
  t.mock.method(userRefreshTokenModel.prototype, "save", async function () {
    return this;
  });
  const res = makeRes();
  await UserController.userLogin(
    { body: { email: user.email, password: "right-password", role }, query: {} },
    res
  );
  return res;
};

const makeUser = async (roles, onboardingStatus) => {
  const user = {
    _id: "507f1f77bcf86cd799439011",
    email: "person@example.com",
    name: "Person",
    is_verified: true,
    status: "active",
    password: await bcrypt.hash("right-password", 4),
    roles,
    onboardingStatus,
    saved: 0,
  };
  user.save = async () => {
    user.saved += 1;
    return user;
  };
  return user;
};

test("email sign-in as a student with an unfinished teacher application lands as a student", async (t) => {
  const user = await makeUser(["user", "tutor"], "pending");
  const res = await signIn(t, user, "user");
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.user.roles, ["user"]);
  assert.equal(res.body.user.onboardingStatus, "completed");
  assert.equal(user.saved, 1);
  // The login token carries the new roles, so no page sends them to the teacher form.
  assert.deepEqual(jwt.decode(res.cookies.accessToken).roles, ["user"]);
});

test("email sign-in as a student keeps an approved teacher unchanged", async (t) => {
  const user = await makeUser(["user", "tutor"], "approved");
  const res = await signIn(t, user, "user");
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.user.roles, ["user", "tutor"]);
  assert.equal(user.saved, 0);
});

test("email sign-in as a teacher with a student account starts the application", async (t) => {
  const user = await makeUser(["user"], "completed");
  const res = await signIn(t, user, "tutor");
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.user.roles, ["user", "tutor"]);
  assert.equal(res.body.user.onboardingStatus, "pending");
  assert.equal(user.saved, 1);
});
