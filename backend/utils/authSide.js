import { normalizeUserRoles } from "./authRole.js";

// Which side of Aski a sign-in uses. An approved teacher can also use Aski as a
// student with the same account: the side they signed in on is kept in the
// sign-in tokens, and the rest of the site follows it.
//
//   "student" - the student side (every non-admin account can use it)
//   "tutor"   - the teacher side (accounts with the teacher role)
//   "admin"   - admin accounts, which have no other side
export const SIDES = ["student", "tutor", "admin"];

const SIDE_ALIASES = { user: "student", teacher: "tutor" };

export const normalizeSide = (value) => {
  if (typeof value !== "string") return null;
  const lowered = value.trim().toLowerCase();
  const side = SIDE_ALIASES[lowered] || lowered;
  return SIDES.includes(side) ? side : null;
};

/**
 * The side a sign-in ends up on. `requested` is the side asked for (the login
 * page used, a switch, or the side stored in an older token). Without one,
 * the account's own roles decide, which is how sign-ins worked before sides
 * existed: teachers on the teacher side, everyone else on the student side.
 */
export const resolveSide = (roles, requested) => {
  const normalized = normalizeUserRoles(roles);
  if (normalized.includes("admin")) return "admin";

  const isTeacher = normalized.includes("tutor");
  const side = normalizeSide(requested);
  if (side === "student") return "student";
  if (side === "tutor") return isTeacher ? "tutor" : "student";
  return isTeacher ? "tutor" : "student";
};

/**
 * The roles that apply to a sign-in on a side. On the student side the
 * teacher role is left out, so every check that asks "is this a teacher?"
 * treats the sign-in as a student one. The account in the database keeps all
 * of its roles; this never changes it.
 */
export const rolesForSide = (roles, side) => {
  const list = Array.isArray(roles) ? [...roles] : [];
  if (side !== "student") return list;

  const studentRoles = list.filter((role) => normalizeUserRoles([role])[0] !== "tutor");
  if (!normalizeUserRoles(studentRoles).some((role) => role === "user" || role === "student")) {
    studentRoles.push("user");
  }
  return studentRoles;
};

/** The roles of the signed-in user on the side of this request. */
export const effectiveRoles = (req) => rolesForSide(req?.user?.roles, req?.authSide);

/** True when the signed-in user is using the teacher side on this request. */
export const isTeacherSide = (req) =>
  normalizeUserRoles(effectiveRoles(req)).includes("tutor");

/**
 * The sides this account can switch between. Only approved teachers have two:
 * a student starts teaching through the teacher application, and an
 * unfinished application belongs on the teacher side until it is approved.
 */
export const availableSides = (user) => {
  const roles = normalizeUserRoles(user?.roles);
  if (roles.includes("admin")) return ["admin"];
  if (roles.includes("tutor") && user?.onboardingStatus === "approved") {
    return ["student", "tutor"];
  }
  return [roles.includes("tutor") ? "tutor" : "student"];
};
