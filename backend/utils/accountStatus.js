// Only "active" accounts may sign in or use the API. An admin can ban an
// account from the admin panel, which sets its status to "banned".
export const ACCOUNT_SUSPENDED_MESSAGE =
  "This account has been suspended. Contact support if you think this is a mistake.";

export const isAccountActive = (user) => user?.status === "active";
