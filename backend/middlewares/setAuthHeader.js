import jwt from "jsonwebtoken";
import refreshAccessToken from "../utils/refreshAccessTooken.js";
import setTokensCookies from "../utils/setTokensCookies.js";
import { getCookieClearOptions } from "../utils/cookieOptions.js";

const INVALID_REFRESH_TTL_MS = Number(process.env.INVALID_REFRESH_TTL_MS || 5 * 60 * 1000);
const INVALID_REFRESH_MAX_ENTRIES = Number(process.env.INVALID_REFRESH_MAX_ENTRIES || 5000);
const invalidRefreshCache = new Map();

// Remembers refresh tokens that just failed, so repeated requests with the
// same bad cookie skip the database. Entries expire after the TTL and the map
// never holds more than INVALID_REFRESH_MAX_ENTRIES (random cookies used to
// make it grow without limit).
export const rememberInvalidRefreshToken = (token, now = Date.now()) => {
    if (!token) return;
    if (invalidRefreshCache.size >= INVALID_REFRESH_MAX_ENTRIES) {
        for (const [key, time] of invalidRefreshCache) {
            if (now - time >= INVALID_REFRESH_TTL_MS) invalidRefreshCache.delete(key);
        }
        // Still full: drop the oldest entries (a Map keeps insertion order).
        while (invalidRefreshCache.size >= INVALID_REFRESH_MAX_ENTRIES) {
            const oldestKey = invalidRefreshCache.keys().next().value;
            invalidRefreshCache.delete(oldestKey);
        }
    }
    invalidRefreshCache.delete(token);
    invalidRefreshCache.set(token, now);
};

export const isRememberedInvalid = (token, now = Date.now()) => {
    const cachedAt = invalidRefreshCache.get(token);
    if (!cachedAt) return false;
    if (now - cachedAt < INVALID_REFRESH_TTL_MS) return true;
    invalidRefreshCache.delete(token);
    return false;
};

export const invalidRefreshCacheSize = () => invalidRefreshCache.size;

const isTokenExpired = (token) => {
    if (!token) {
        return true;
    }
    try {
        const decodedToken = jwt.decode(token);
        if (!decodedToken || !decodedToken.exp) {
            return true;
        }
        const currentTime = Date.now() / 1000;
        return decodedToken.exp < currentTime;
    } catch (error) {
        console.error('Error decoding token:', error);
        return true;
    }
}

// This middleware will set Authorization header and will refresh access token on expire
const AccessTokenAutoRefresh = async (req, res, next) => {
    try {
        const accessToken = req.cookies.accessToken;
        
        // FIXED: Check if access token exists AND is not expired
        if (accessToken && !isTokenExpired(accessToken)) {
            req.headers['authorization'] = `Bearer ${accessToken}`;
            return next(); // Token is valid, proceed
        }

        // FIXED: If access token is missing or expired, refresh tokens
        if (!accessToken || isTokenExpired(accessToken)) {
            const refreshToken = req.cookies.refreshToken;
            
            // If Refresh token is also missing, throwing an error
            if (!refreshToken) {
                throw new Error('Refresh token is missing');
            }

            if (isRememberedInvalid(refreshToken)) {
                throw new Error('Invalid refresh token');
            }

            // Check if refresh token is expired
            if (isTokenExpired(refreshToken)) {
                throw new Error('Refresh token is expired');
            }

            // Access token is expired, make a refresh token request
            const { newAccessToken, newRefreshToken, newAccessTokenExp, newRefreshTokenExp } = await refreshAccessToken(req, res);

            // Set cookies with new tokens
            setTokensCookies(res, newAccessToken, newRefreshToken, newAccessTokenExp, newRefreshTokenExp);

            req.headers['authorization'] = `Bearer ${newAccessToken}`;
        }
        
        next();

    } catch (error) {
        console.error('Error adding access token to header', error.message);

        // Check if response has already been sent
        if (!res.headersSent) {
            // Clear cookies on error
            res.clearCookie('accessToken', getCookieClearOptions({ httpOnly: true }));
            res.clearCookie('refreshToken', getCookieClearOptions({ httpOnly: true }));

            const refreshToken = req.cookies.refreshToken;
            if (refreshToken && error.message) {
                const message = error.message.toLowerCase();
                if (message.includes('refresh') || message.includes('unauthorized') || message.includes('invalid')) {
                    rememberInvalidRefreshToken(refreshToken);
                }
            }

            res.status(401).json({
                status: 'failed',
                message: 'Unauthorized - Please login again'
            });
        }
    }
}

export default AccessTokenAutoRefresh;
