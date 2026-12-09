import jwt from 'jsonwebtoken';
import userRefreshTokenModel from '../models/UserRefreshToken.js';
import { resolveSide, rolesForSide } from './authSide.js';

const ACCESS_TOKEN_TTL_SECONDS = 900;
const REFRESH_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7;

/**
 * Signs a new access/refresh token pair without touching the database.
 *
 * `requestedSide` is the side of Aski this sign-in uses ("student" or
 * "tutor"; see utils/authSide.js). The tokens carry the side and the roles
 * that apply on it, so the website and the API both follow the side.
 * `authTime` is when the person last signed in (seconds); a refresh keeps the
 * original sign-in time, so sensitive actions can ask for a recent sign-in.
 */
export const signTokens = (user, requestedSide, { authTime } = {}) => {
  const side = resolveSide(user.roles, requestedSide);
  const nowSeconds = Math.floor(Date.now() / 1000);
  const payload = {
    _id: user._id,
    roles: rolesForSide(user.roles, side),
    side,
    authTime: Number.isFinite(authTime) ? authTime : nowSeconds,
  };

  const accessTokenExp = nowSeconds + ACCESS_TOKEN_TTL_SECONDS;
  const accessToken = jwt.sign(
    { ...payload, exp: accessTokenExp },
    process.env.JWT_ACCESS_TOKEN_SECRET_KEY
  );

  const refreshTokenExp = nowSeconds + REFRESH_TOKEN_TTL_SECONDS;
  const refreshToken = jwt.sign(
    { ...payload, exp: refreshTokenExp },
    process.env.JWT_REFRESH_TOKEN_SECRET_KEY
  );

  return { accessToken, refreshToken, accessTokenExp, refreshTokenExp, side };
};

// Signs in: issues new tokens and ends every other session of this account.
const generateTokens = async (user, requestedSide, options = {}) => {
  const tokens = signTokens(user, requestedSide, options);

  // Remove old tokens
  await userRefreshTokenModel.deleteMany({ userId: user._id });

  // Save new refresh token
  await new userRefreshTokenModel({
    userId: user._id,
    token: tokens.refreshToken,
  }).save();

  return tokens;
};

export default generateTokens;
