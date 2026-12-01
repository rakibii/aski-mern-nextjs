import jwt from 'jsonwebtoken';
import userRefreshTokenModel from '../models/UserRefreshToken.js';
import { resolveSide, rolesForSide } from './authSide.js';

// `requestedSide` is the side of Aski this sign-in uses ("student" or
// "tutor"; see utils/authSide.js). The tokens carry the side and the roles
// that apply on it, so the website and the API both follow the side.
const generateTokens = async (user, requestedSide) => {
  try {
    const side = resolveSide(user.roles, requestedSide);
    const payload = { _id: user._id, roles: rolesForSide(user.roles, side), side };

    const accessTokenExp = Math.floor(Date.now() / 1000) + 900;
    const accessToken = jwt.sign(
      { ...payload, exp: accessTokenExp },
      process.env.JWT_ACCESS_TOKEN_SECRET_KEY
    );

    const refreshTokenExp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7;
    const refreshToken = jwt.sign(
      { ...payload, exp: refreshTokenExp },
      process.env.JWT_REFRESH_TOKEN_SECRET_KEY
    );

    // Remove old tokens
    await userRefreshTokenModel.deleteMany({ userId: user._id });

    // Save new refresh token
    await new userRefreshTokenModel({
      userId: user._id,
      token: refreshToken,
    }).save();

    return { accessToken, refreshToken, accessTokenExp, refreshTokenExp, side };
  } catch (error) {
    throw error;
  }
};

export default generateTokens;