import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import UserModel from "../models/User.js";
import PlatformSettingsModel from "../models/PlatformSettings.js";
import userRefreshTokenModel from "../models/UserRefreshToken.js";
import UserController from "../controllers/userController.js";
import TutorApplicationModel from "../models/TutorApplication.js";
import {
  accountTypeOf,
  dropUnfinishedTeacherApplication,
  emailRoleConflict,
  hasTeacherApplicationUnderReview,
  startTeacherApplication,
  switchToStudent,
} from "../utils/authRole.js";

// A stand-in for a Mongoose query: chainable, and awaitable to `value`.
const queryOf = (value) => {
  const query = {
    select: () => query,
    lean: () => query,
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  };
  return query;
};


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
  // userLogin loads the password hash with .select("+password").
  t.mock.method(UserModel, "findOne", () => queryOf(user));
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

test("email sign-in as a student with a teacher account (any stage) is refused with a warning", async (t) => {
  for (const status of ["pending", "incomplete", "rejected", "under_review", "approved", "completed"]) {
    t.mock.restoreAll();
    const user = await makeUser(["user", "tutor"], status);
    const res = await signIn(t, user, "user");
    assert.equal(res.statusCode, 403, status);
    assert.equal(res.body.code, "email_role_conflict");
    assert.equal(res.body.registeredAs, "tutor");
    assert.match(res.body.message, /registered as a teacher/);
    assert.deepEqual(user.roles, ["user", "tutor"], "the account is not changed");
    assert.equal(user.onboardingStatus, status);
    assert.equal(res.cookies.accessToken, undefined, "no sign-in tokens");
  }
});

test("email sign-in with the wrong password never reveals the account's role", async (t) => {
  const user = await makeUser(["user", "tutor"], "approved");
  t.mock.method(UserModel, "findOne", () => queryOf(user));
  t.mock.method(PlatformSettingsModel, "findOne", () => ({ lean: async () => null }));
  const res = makeRes();
  await UserController.userLogin(
    { body: { email: user.email, password: "wrong-password", role: "user" }, query: {} },
    res
  );
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.code, undefined);
});

test("email sign-in as a teacher puts an approved teacher on the teacher side", async (t) => {
  const user = await makeUser(["user", "tutor"], "approved");
  const res = await signIn(t, user, "tutor");
  assert.equal(res.statusCode, 200);
  assert.equal(user.saved, 0);
  assert.equal(res.body.user.side, "tutor");
  assert.deepEqual(res.body.user.roles, ["user", "tutor"]);
  assert.equal(jwt.decode(res.cookies.accessToken).side, "tutor");
});

test("email sign-in as a teacher with a student account is refused with a warning", async (t) => {
  const user = await makeUser(["user"], "completed");
  const res = await signIn(t, user, "tutor");
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, "email_role_conflict");
  assert.equal(res.body.registeredAs, "student");
  assert.match(res.body.message, /registered as a student/);
  assert.deepEqual(user.roles, ["user"], "no teacher application is started");
  assert.equal(user.onboardingStatus, "completed");
  assert.equal(user.saved, 0);
});

test("email sign-in as a student with a student account works", async (t) => {
  const user = await makeUser(["user"], "completed");
  const res = await signIn(t, user, "user");
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.user.side, "student");
});

test("an application waiting for review is recognised, other states are not", () => {
  assert.equal(hasTeacherApplicationUnderReview({ roles: ["user", "tutor"], onboardingStatus: "under_review" }), true);
  assert.equal(hasTeacherApplicationUnderReview({ roles: ["tutor"], onboardingStatus: "under_review" }), true);
  assert.equal(hasTeacherApplicationUnderReview({ roles: ["user", "tutor"], onboardingStatus: "approved" }), false);
  assert.equal(hasTeacherApplicationUnderReview({ roles: ["user"], onboardingStatus: "under_review" }), false);
  assert.equal(hasTeacherApplicationUnderReview({ roles: ["admin", "tutor"], onboardingStatus: "under_review" }), false);
});

test("continuing as a student switches unfinished and waiting applications only", () => {
  for (const status of ["pending", "incomplete", "rejected", "under_review"]) {
    const user = { roles: ["user", "tutor"], onboardingStatus: status };
    assert.equal(switchToStudent(user), true, status);
    assert.deepEqual(user.roles, ["user"]);
    assert.equal(user.onboardingStatus, "completed");
  }
  const tutorOnly = { roles: ["tutor"], onboardingStatus: "under_review" };
  assert.equal(switchToStudent(tutorOnly), true);
  assert.deepEqual(tutorOnly.roles, ["user"]);

  const approved = { roles: ["user", "tutor"], onboardingStatus: "approved" };
  assert.equal(switchToStudent(approved), false);
  assert.deepEqual(approved.roles, ["user", "tutor"]);
  assert.equal(switchToStudent({ roles: ["user", "admin", "tutor"], onboardingStatus: "under_review" }), false);
  assert.equal(switchToStudent({ roles: ["user"], onboardingStatus: "completed" }), false);
});

test("email sign-in as a teacher with a teacher-only account adds the user role", async (t) => {
  // Teacher-only accounts (made by "Apply as a teacher" with Google before
  // the H13 fix) gain the "user" role every account carries.
  const user = await makeUser(["tutor"], "under_review");
  const res = await signIn(t, user, "tutor");
  assert.equal(res.statusCode, 200);
  assert.deepEqual(user.roles, ["tutor", "user"]);
  assert.equal(res.body.user.side, "tutor");
});

test("email sign-in as a student with a teacher-only account is refused", async (t) => {
  const user = await makeUser(["tutor"], "approved");
  const res = await signIn(t, user, "user");
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.registeredAs, "tutor");
});

const continueAsStudent = async (t, user) => {
  t.mock.method(UserModel, "findById", async () => user);
  const removed = [];
  t.mock.method(TutorApplicationModel, "deleteMany", async (filter) => {
    removed.push(filter);
    return { deletedCount: 1 };
  });
  t.mock.method(userRefreshTokenModel, "deleteMany", async () => ({}));
  t.mock.method(userRefreshTokenModel.prototype, "save", async function () {
    return this;
  });
  const res = makeRes();
  await UserController.continueAsStudent({ user: { _id: user._id } }, res);
  return { res, removed };
};

test("continue as a student withdraws the waiting application and issues student tokens", async (t) => {
  const user = await makeUser(["user", "tutor"], "under_review");
  const { res, removed } = await continueAsStudent(t, user);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.user.roles, ["user"]);
  assert.equal(res.body.user.onboardingStatus, "completed");
  assert.equal(user.saved, 1);
  // Out of the admin's review queue, so it can't be approved afterwards.
  assert.equal(removed.length, 1);
  assert.equal(removed[0].user, user._id);
  assert.deepEqual(removed[0].applicationStatus, { $in: ["pending", "under_review"] });
  assert.deepEqual(jwt.decode(res.cookies.accessToken).roles, ["user"]);
});

test("continue as a student refuses approved teachers and admins", async (t) => {
  // One email, one role: an approved teacher can't use the account as a student.
  const approved = await makeUser(["user", "tutor"], "approved");
  const first = await continueAsStudent(t, approved);
  assert.equal(first.res.statusCode, 403);
  assert.equal(first.res.body.code, "email_role_conflict");
  assert.equal(first.removed.length, 0);
  assert.equal(approved.saved, 0);
  assert.deepEqual(approved.roles, ["user", "tutor"]);
  assert.equal(first.res.cookies.accessToken, undefined);

  t.mock.restoreAll();
  const admin = await makeUser(["user", "admin"], "completed");
  const second = await continueAsStudent(t, admin);
  assert.equal(second.res.statusCode, 403);
  assert.equal(admin.saved, 0);
});


// ---- one email, one role: sign-up and helpers ----

test("accountTypeOf and emailRoleConflict", () => {
  assert.equal(accountTypeOf(["user"]), "student");
  assert.equal(accountTypeOf(["user", "student"]), "student");
  assert.equal(accountTypeOf(["user", "tutor"]), "tutor");
  assert.equal(accountTypeOf(["tutor"]), "tutor");
  assert.equal(accountTypeOf(["user", "admin"]), "admin");

  assert.equal(emailRoleConflict(["user"], "user"), null);
  assert.equal(emailRoleConflict(["user"], "student"), null);
  assert.equal(emailRoleConflict(["user", "tutor"], "tutor"), null);
  assert.equal(emailRoleConflict(["user", "tutor"], "user").accountType, "tutor");
  assert.equal(emailRoleConflict(["user"], "tutor").accountType, "student");
  assert.equal(emailRoleConflict(["user", "admin"], "tutor"), null, "admins are handled elsewhere");
  assert.equal(emailRoleConflict(["user"], "admin"), null);
});

const register = async (t, existing, role) => {
  t.mock.method(UserModel, "findOne", async () => existing);
  t.mock.method(PlatformSettingsModel, "findOne", () => ({ lean: async () => null }));
  const res = makeRes();
  await UserController.userRegistration(
    {
      body: {
        name: "Person",
        email: "person@example.com",
        password: "Password1!",
        password_confirmation: "Password1!",
        role,
      },
    },
    res
  );
  return res;
};

test("signing up as a teacher with a verified student email is refused with a warning", async (t) => {
  const existing = await makeUser(["user"], "completed");
  const res = await register(t, existing, "tutor");
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.code, "email_role_conflict");
  assert.equal(res.body.registeredAs, "student");
  assert.deepEqual(existing.roles, ["user"]);
});

test("signing up as a student with a verified teacher email is refused with a warning", async (t) => {
  const existing = await makeUser(["user", "tutor"], "approved");
  const res = await register(t, existing, "user");
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.registeredAs, "tutor");
});

test("signing up again with the same role gives the usual already-registered message", async (t) => {
  const existing = await makeUser(["user"], "completed");
  const res = await register(t, existing, "user");
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.code, undefined);
  assert.equal(res.body.message, "Email already exists");
});
