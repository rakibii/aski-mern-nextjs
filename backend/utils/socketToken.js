import jwt from "jsonwebtoken";

// When the website and the backend run on different web addresses (for example
// Vercel and Render), the browser does not send the login cookie on the live
// chat connection. The website then asks for this short-lived pass through its
// own address, where the cookie is sent, and uses it to connect.
//
// The pass is signed with its own key (derived from the access-token key), so
// it only works for the chat connection, never as a normal login token.
const SOCKET_TOKEN_LIFETIME = "2m";
const PURPOSE = "socket";

const socketSecret = () => {
  const base = process.env.JWT_ACCESS_TOKEN_SECRET_KEY;
  return base ? `${base}:${PURPOSE}` : null;
};

// `side` is the side (student or teacher) of the sign-in that asked for it.
export const signSocketToken = (userId, side) => {
  const secret = socketSecret();
  if (!secret || !userId) return null;
  return jwt.sign({ _id: String(userId), purpose: PURPOSE, ...(side ? { side } : {}) }, secret, {
    algorithm: "HS256",
    expiresIn: SOCKET_TOKEN_LIFETIME,
  });
};

export const verifySocketToken = (token) => {
  const secret = socketSecret();
  if (!secret || !token) return null;
  try {
    const decoded = jwt.verify(token, secret, { algorithms: ["HS256"] });
    return decoded?.purpose === PURPOSE ? decoded : null;
  } catch {
    return null;
  }
};
