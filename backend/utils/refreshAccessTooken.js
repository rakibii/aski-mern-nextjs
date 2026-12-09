import jwt from 'jsonwebtoken';
import verifyRefreshToken from "./verifyRefreshToken.js";
import userRefreshTokenModel from "../models/UserRefreshToken.js";
import { signTokens } from "./generateTokens.js";
import UserModel from '../models/User.js';
import { isAccountActive } from './accountStatus.js';

// After a refresh token is exchanged, requests that were already on their way
// with it (the browser sends several at once when the access token expires)
// get the same new token for this long, instead of a failed refresh that signs
// the person out at random.
export const REFRESH_GRACE_MS = Number(process.env.REFRESH_TOKEN_GRACE_MS || 30 * 1000);

const decodeExp = (token) => {
    const decoded = jwt.decode(token);
    return decoded?.exp;
};

// Tokens for a request that carried a refresh token another request has just
// exchanged: a fresh access token and the refresh token that replaced it.
const reuseSuccessor = (user, tokenDetails, record) => {
    const replacedAt = record?.replacedAt ? new Date(record.replacedAt).getTime() : 0;
    if (!record?.replacedByToken || !replacedAt || Date.now() - replacedAt > REFRESH_GRACE_MS) {
        return null;
    }
    const { accessToken, accessTokenExp } = signTokens(user, tokenDetails.side, {
        authTime: tokenDetails.authTime,
    });
    return {
        newAccessToken: accessToken,
        newRefreshToken: record.replacedByToken,
        newAccessTokenExp: accessTokenExp,
        newRefreshTokenExp: decodeExp(record.replacedByToken),
    };
};

const refreshAccessToken = async (req, res) => {
    const oldRefreshToken = req.cookies.refreshToken;

    // Verify Refresh Token is valid or not
    const { tokenDetails, error } = await verifyRefreshToken(oldRefreshToken);

    if (error) {
        throw new Error('Invalid refresh token');
    }

    const user = await UserModel.findById(tokenDetails._id);
    if (!user) {
        throw new Error('User not found');
    }

    // A banned account cannot get new tokens, which ends its session.
    if (!isAccountActive(user)) {
        throw new Error('Unauthorized access');
    }

    // Find the specific token that matches, not just any token for the user
    const userRefreshToken = await userRefreshTokenModel.findOne({
        userId: tokenDetails._id,
        token: oldRefreshToken
    });

    if (!userRefreshToken || userRefreshToken.blacklisted) {
        throw new Error('Unauthorized access');
    }

    // Already exchanged by a parallel request: hand out the same new token.
    if (userRefreshToken.replacedAt) {
        const reused = reuseSuccessor(user, tokenDetails, userRefreshToken);
        if (!reused) throw new Error('Unauthorized access');
        return reused;
    }

    // Keep the side this sign-in was on (student or teacher) and the time of
    // the original sign-in.
    const tokens = signTokens(user, tokenDetails.side, {
        authTime: Number.isFinite(tokenDetails.authTime) ? tokenDetails.authTime : 0,
    });

    // Only one request may exchange this token; the others reuse its result.
    const claimed = await userRefreshTokenModel.findOneAndUpdate(
        { _id: userRefreshToken._id, replacedAt: null },
        { $set: { replacedAt: new Date(), replacedByToken: tokens.refreshToken } },
        { new: true }
    );

    if (!claimed) {
        const latest = await userRefreshTokenModel.findById(userRefreshToken._id);
        const reused = reuseSuccessor(user, tokenDetails, latest);
        if (!reused) throw new Error('Unauthorized access');
        return reused;
    }

    await new userRefreshTokenModel({ userId: user._id, token: tokens.refreshToken }).save();

    // One session per account, as before: other sessions' tokens are removed.
    // The token just exchanged is kept for the grace period above.
    await userRefreshTokenModel.deleteMany({
        userId: user._id,
        _id: { $ne: userRefreshToken._id },
        token: { $ne: tokens.refreshToken },
    });

    return {
        newAccessToken: tokens.accessToken,
        newRefreshToken: tokens.refreshToken,
        newAccessTokenExp: tokens.accessTokenExp,
        newRefreshTokenExp: tokens.refreshTokenExp
    };
}

export default refreshAccessToken
