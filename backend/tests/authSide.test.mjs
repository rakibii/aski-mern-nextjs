import { test } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import {
  effectiveRoles,
  isTeacherSide,
  notificationMatchesSide,
  notificationSideQuery,
  oppositeSide,
  resolveSide,
  rolesForSide,
} from "../utils/authSide.js";
import { signSocketToken, verifySocketToken } from "../utils/socketToken.js";
import { canTutorSendMessage } from "../utils/chatGate.js";

const TEACHER = ["user", "tutor"];
const STUDENT = ["user", "student"];
const ADMIN = ["user", "admin"];

test("one email, one role: a teacher account is always on the teacher side", () => {
  assert.equal(resolveSide(TEACHER, "student"), "tutor");
  assert.equal(resolveSide(TEACHER, "user"), "tutor");
});

test("a teacher signing in on the teacher side is on the teacher side", () => {
  assert.equal(resolveSide(TEACHER, "tutor"), "tutor");
});

test("a student can never end up on the teacher side", () => {
  assert.equal(resolveSide(STUDENT, "tutor"), "student");
  assert.equal(resolveSide(["user"], "tutor"), "student");
});

test("admins are always on the admin side", () => {
  assert.equal(resolveSide(ADMIN, "student"), "admin");
  assert.equal(resolveSide(ADMIN, "tutor"), "admin");
  assert.equal(resolveSide(ADMIN, undefined), "admin");
});

test("tokens issued before sides existed keep the old behaviour", () => {
  assert.equal(resolveSide(TEACHER, undefined), "tutor");
  assert.equal(resolveSide(STUDENT, undefined), "student");
  assert.equal(resolveSide(TEACHER, "nonsense"), "tutor");
});

test("on the student side the teacher role is left out", () => {
  assert.deepEqual(rolesForSide(TEACHER, "student"), ["user"]);
  assert.deepEqual(rolesForSide(["tutor"], "student"), ["user"]);
  assert.deepEqual(rolesForSide(["TUTOR", "user"], "student"), ["user"]);
});

test("on the teacher and admin sides the roles are unchanged", () => {
  assert.deepEqual(rolesForSide(TEACHER, "tutor"), TEACHER);
  assert.deepEqual(rolesForSide(ADMIN, "admin"), ADMIN);
});

test("rolesForSide never changes the account's own roles array", () => {
  const roles = ["user", "tutor"];
  rolesForSide(roles, "student");
  assert.deepEqual(roles, ["user", "tutor"]);
});

test("effectiveRoles and isTeacherSide follow the request's side", () => {
  const user = { roles: TEACHER };
  assert.deepEqual(effectiveRoles({ user, authSide: "student" }), ["user"]);
  assert.equal(isTeacherSide({ user, authSide: "student" }), false);
  assert.equal(isTeacherSide({ user, authSide: "tutor" }), true);
  assert.equal(user.roles.includes("tutor"), true, "the account keeps its teacher role");
});

test("the chat pass carries the side", () => {
  process.env.JWT_ACCESS_TOKEN_SECRET_KEY ||= "test-secret";
  const withSide = verifySocketToken(signSocketToken("abc", "student"));
  assert.equal(withSide._id, "abc");
  assert.equal(withSide.side, "student");
  const withoutSide = verifySocketToken(signSocketToken("abc"));
  assert.equal(withoutSide.side, undefined);
});

test("a teacher on the student side is not held back by the teacher chat rule", async () => {
  const chat = { _id: "c1", type: "direct" };
  const user = { _id: "u1", roles: TEACHER };
  const asStudent = await canTutorSendMessage(chat, user, ["user"]);
  assert.equal(asStudent.allowed, true);
});

test("generateTokens puts the side and the side's roles in the token", async () => {
  process.env.JWT_ACCESS_TOKEN_SECRET_KEY ||= "test-secret";
  process.env.JWT_REFRESH_TOKEN_SECRET_KEY ||= "test-refresh-secret";
  const { default: RefreshModel } = await import("../models/UserRefreshToken.js");
  // No database in this test: stub the two calls generateTokens makes.
  const originalDelete = RefreshModel.deleteMany;
  const originalSave = RefreshModel.prototype.save;
  RefreshModel.deleteMany = async () => ({});
  RefreshModel.prototype.save = async function () { return this; };
  try {
    const { default: generateTokens } = await import("../utils/generateTokens.js");
    const user = { _id: "507f1f77bcf86cd799439011", roles: TEACHER };

    // A teacher account asking for the student side still gets the teacher side.
    const asked = await generateTokens(user, "student");
    assert.equal(asked.side, "tutor");
    assert.equal(jwt.decode(asked.accessToken).side, "tutor");

    const studentUser = { _id: "507f1f77bcf86cd799439012", roles: STUDENT };
    const student = await generateTokens(studentUser, "student");
    const studentPayload = jwt.decode(student.accessToken);
    assert.equal(student.side, "student");
    assert.equal(studentPayload.side, "student");
    assert.deepEqual(studentPayload.roles, STUDENT);
    assert.equal(jwt.decode(student.refreshToken).side, "student", "refresh keeps the side");

    const teacher = await generateTokens(user, "tutor");
    assert.deepEqual(jwt.decode(teacher.accessToken).roles, TEACHER);
    assert.deepEqual(user.roles, TEACHER, "the account's roles are not changed");
  } finally {
    RefreshModel.deleteMany = originalDelete;
    RefreshModel.prototype.save = originalSave;
  }
});

// ---- notifications follow the side ----

test("a teacher on the student side only gets student notifications (and 'any')", () => {
  const q = notificationSideQuery({ user: { roles: TEACHER }, authSide: "student" });
  assert.deepEqual(q, { $or: [{ side: "student" }, { side: "any" }] });
});

test("a teacher on the teacher side also gets their older notifications without a side", () => {
  const q = notificationSideQuery({ user: { roles: TEACHER }, authSide: "tutor" });
  assert.deepEqual(q, { $or: [{ side: "tutor" }, { side: "any" }, { side: null }] });
});

test("a student gets student notifications and their older ones", () => {
  const q = notificationSideQuery({ user: { roles: STUDENT }, authSide: "student" });
  assert.deepEqual(q, { $or: [{ side: "student" }, { side: "any" }, { side: null }] });
});

test("admins and requests without a side are not filtered", () => {
  assert.deepEqual(notificationSideQuery({ user: { roles: ADMIN }, authSide: "admin" }), {});
  assert.deepEqual(notificationSideQuery({ user: { roles: STUDENT } }), {});
});

test("live notifications are matched to the side", () => {
  assert.equal(notificationMatchesSide({ side: "tutor" }, "student"), false);
  assert.equal(notificationMatchesSide({ side: "student" }, "student"), true);
  assert.equal(notificationMatchesSide({ side: "any" }, "student"), true);
  assert.equal(notificationMatchesSide({}, "student"), true);
});

test("a message goes to the other side of the conversation", () => {
  assert.equal(oppositeSide("student"), "tutor");
  assert.equal(oppositeSide("tutor"), "student");
  assert.equal(oppositeSide(undefined), "any");
});
