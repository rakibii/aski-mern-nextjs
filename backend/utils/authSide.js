import { normalizeUserRoles } from "./authRole.js";

// Which side of Aski a sign-in uses. An approved teacher can also use Aski as a
// student with the same account: the side they signed in on is kept in the
// sign-in tokens, and the rest of the site follows it. To change sides, sign
// out and sign in on the other login.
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

// ---- notifications ----
//
// Each notification records the side it is for: "student", "tutor", or "any"
// (shown on both, e.g. a broadcast to everyone). The bell shows the
// notifications of the side the person is signed in on.

/**
 * Mongo query clause for the notifications that belong to this request's
 * side. Notifications made before sides existed have no side; they follow the
 * account: a teacher account's older ones were sent to it as a teacher, so
 * they show on the teacher side, and a student account's show as usual.
 */
export const notificationSideQuery = (req) => {
  const side = req?.authSide;
  if (side !== "student" && side !== "tutor") return {};

  const isTeacherAccount = normalizeUserRoles(req?.user?.roles).includes("tutor");
  const clauses = [{ side }, { side: "any" }];
  if (!isTeacherAccount || side === "tutor") clauses.push({ side: null });
  return { $or: clauses };
};

/**
 * True when a notification belongs to the given side (used for live updates,
 * which skip the database query).
 */
export const notificationMatchesSide = (notification, side) => {
  if (side !== "student" && side !== "tutor") return true;
  const own = notification?.side;
  return !own || own === "any" || own === side;
};

/**
 * In a conversation between a student and a teacher, the person receiving a
 * message is on the other side from the sender.
 */
export const oppositeSide = (side) =>
  side === "student" ? "tutor" : side === "tutor" ? "student" : "any";
