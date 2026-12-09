const LOGIN_ROLE_ALIASES = {
  student: "user",
};

export const LOGIN_ROLES = ["user", "tutor", "admin"];

export const normalizeLoginRole = (value) => {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (!normalized) return null;
  const aliased = LOGIN_ROLE_ALIASES[normalized] || normalized;
  return LOGIN_ROLES.includes(aliased) ? aliased : null;
};

// Google sign-in is only for students ("user") and tutors. Admins sign in
// with email and password. Returns "user" or "tutor" (missing or unknown
// values default to "user"), or null when an admin role is requested.
export const resolveGoogleLoginRole = (value) => {
  const role = normalizeLoginRole(value);
  if (role === "admin") return null;
  return role === "tutor" ? "tutor" : "user";
};

// Every account starts with the "user" role, which is the student role on the
// website (the seed accounts also carry "student"). Tutors and admins get
// their own role added on top, so a student account is a "user" or "student"
// account that is neither a tutor nor an admin. Use this in Mongo queries:
// { roles: studentRolesFilter() }.
export const studentRolesFilter = () => ({
  $in: ["user", "student"],
  $nin: ["tutor", "admin"],
});

export const normalizeUserRoles = (roles) => {
  if (!Array.isArray(roles)) return [];
  return roles
    .map((role) => (typeof role === "string" ? role.trim().toLowerCase() : ""))
    .filter(Boolean);
};

// Teacher applications that were never submitted, or were turned down.
// Submitted ("under_review") and approved ones are never changed here.
const UNFINISHED_TEACHER_APPLICATION = ["pending", "incomplete", "rejected"];

// Removes the teacher role and makes the account a plain student account.
const makeStudentAccount = (user) => {
  user.roles = (user.roles || []).filter(
    (role) => normalizeUserRoles([role])[0] !== "tutor"
  );
  if (!normalizeUserRoles(user.roles).includes("user")) user.roles.push("user");
  user.onboardingStatus = "completed";
};

/**
 * True when the account's teacher application was submitted and is waiting
 * for an admin. Signing in as a student with such an account asks the person
 * what to do (see /account/student-or-teacher) instead of silently opening
 * the teacher pages or dropping the application.
 */
export const hasTeacherApplicationUnderReview = (user) => {
  const roles = normalizeUserRoles(user?.roles);
  return (
    roles.includes("tutor") &&
    !roles.includes("admin") &&
    user?.onboardingStatus === "under_review"
  );
};

/**
 * Signing in as a student with an account whose teacher application was never
 * submitted (or was rejected) makes it a plain student account again, so the
 * person lands on the student side instead of the teacher application.
 * Signing in as a teacher later starts the application again.
 * Changes the user document and returns true when something changed; the
 * caller saves it.
 */
export const dropUnfinishedTeacherApplication = (user) => {
  const roles = normalizeUserRoles(user?.roles);
  if (!roles.includes("tutor") || roles.includes("admin")) return false;
  if (!UNFINISHED_TEACHER_APPLICATION.includes(user.onboardingStatus)) return false;

  makeStudentAccount(user);
  return true;
};

/**
 * The person chose "Continue as a student": an account whose teacher
 * application is unfinished or waiting for review becomes a plain student
 * account. Approved teachers and admins are never changed. Changes the user
 * document and returns true when something changed; the caller saves it and
 * takes the waiting application out of the review queue.
 */
export const switchToStudent = (user) => {
  const roles = normalizeUserRoles(user?.roles);
  if (!roles.includes("tutor") || roles.includes("admin")) return false;
  if (
    !UNFINISHED_TEACHER_APPLICATION.includes(user.onboardingStatus) &&
    user.onboardingStatus !== "under_review"
  ) {
    return false;
  }

  makeStudentAccount(user);
  return true;
};

/**
 * Signing in as a teacher with a student account starts a teacher application
 * (the account gets the teacher role and goes to the application form).
 * Changes the user document and returns true when something changed; the
 * caller saves it.
 */
export const startTeacherApplication = (user) => {
  const roles = normalizeUserRoles(user?.roles);
  if (roles.includes("tutor") || roles.includes("admin")) return false;

  user.roles = [...(user.roles || []), "tutor"];
  user.onboardingStatus = "pending";
  return true;
};

/**
 * Every non-admin account can use the student side, so it must carry the
 * "user" role. Accounts made by "Apply as a teacher" with Google used to get
 * ["tutor"] only and could not sign in as a student. Changes the user document
 * and returns true when something changed; the caller saves it.
 */
export const ensureStudentRole = (user) => {
  const roles = normalizeUserRoles(user?.roles);
  if (!user || roles.includes("admin")) return false;
  if (roles.includes("user") || roles.includes("student")) return false;
  user.roles = [...(user.roles || []), "user"];
  return true;
};

// onboardingStatus values that mean an admin approved the teacher application.
export const APPROVED_TEACHER_STATUSES = ["approved", "completed"];

/**
 * True for a teacher an admin has approved, whose account is active. Plain
 * student accounts also use onboardingStatus "completed", so the teacher role
 * is required as well.
 */
export const isApprovedTutor = (user) => {
  if (!user) return false;
  const roles = normalizeUserRoles(user.roles);
  return (
    roles.includes("tutor") &&
    APPROVED_TEACHER_STATUSES.includes(user.onboardingStatus) &&
    (user.status === undefined || user.status === "active")
  );
};

export const canUserUseLoginRole = (roles, loginRole) => {
  const requestedRole = normalizeLoginRole(loginRole);
  if (!requestedRole) return false;

  const normalizedRoles = normalizeUserRoles(roles);
  const isAdmin = normalizedRoles.includes("admin");

  // Keep admin access isolated to the admin entrypoint.
  if (isAdmin) {
    return requestedRole === "admin";
  }

  if (requestedRole === "admin") return false;
  if (requestedRole === "tutor") return normalizedRoles.includes("tutor");

  return normalizedRoles.includes("user") || normalizedRoles.includes("student");
};

export const getRoleMismatchMessage = (requestedRole) => {
  if (requestedRole === "admin") {
    return "You do not have admin access for this login entrypoint";
  }
  if (requestedRole === "tutor") {
    return "You do not have tutor access for this login entrypoint";
  }
  return "You do not have user access for this login entrypoint";
};
