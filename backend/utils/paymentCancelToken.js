import crypto from "crypto";

// The gateway's cancel URL is public (the browser is sent there after the
// person leaves the payment page). Each checkout gets a random token that is
// stored with the payment and added to that URL, so only the URL handed to the
// gateway for this checkout can cancel it.
export const createCancelToken = () => crypto.randomBytes(24).toString("hex");

export const cancelTokenMatches = (expected, provided) => {
  if (typeof expected !== "string" || typeof provided !== "string") return false;
  if (!expected || expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
};
