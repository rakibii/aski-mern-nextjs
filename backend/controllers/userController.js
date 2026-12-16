import UserModel from "../models/User.js";
import { ACCOUNT_SUSPENDED_MESSAGE, isAccountActive } from "../utils/accountStatus.js";
import bcrypt from 'bcryptjs'
import sendEmailVerifyOTP from "../utils/sendEmailVerifyOtp.js";
import EmailVerificationModel from "../models/EmailVerification.js";
import generateTokens from "../utils/generateTokens.js";
import setTokensCookies from "../utils/setTokensCookies.js";
import refreshAccessToken from "../utils/refreshAccessTooken.js";
import userRefreshTokenModel from "../models/UserRefreshToken.js";
import transporter from "../config/emailConfig.js";
import jwt from "jsonwebtoken";
import { signSocketToken } from "../utils/socketToken.js";
import PlatformSettingsModel from "../models/PlatformSettings.js";
import {
    buildAvailabilityPayload,
    validateAvailability,
} from "../utils/tutorAvailability.js";
import {
    canUserUseLoginRole,
    EMAIL_ROLE_CONFLICT,
    emailRoleConflict,
    getEmailRoleConflictMessage,
    isApprovedTutor,
    dropUnfinishedTeacherApplication,
    ensureStudentRole,
    getRoleMismatchMessage,
    normalizeUserRoles,
    startTeacherApplication,
    switchToStudent,
    normalizeLoginRole,
} from "../utils/authRole.js";
import crypto from "crypto";
import mongoose from "mongoose";
import TutorApplicationModel from "../models/TutorApplication.js";
import { effectiveRoles, rolesForSide } from "../utils/authSide.js";
import { getCookieClearOptions } from "../utils/cookieOptions.js";

const loadPlatformSettings = async () => {
    try {
        return await PlatformSettingsModel.findOne().lean();
    } catch (error) {
        return null;
    }
};

const normalizeStringList = (value) => {
    if (Array.isArray(value)) {
        return value
            .map((item) => (typeof item === "string" ? item.trim() : ""))
            .filter(Boolean);
    }

    if (typeof value === "string") {
        return value
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean);
    }

    return [];
};

// Request values used in database lookups must be plain strings: an object
// such as {"$ne": "0"} would otherwise act as a query operator.
const asString = (value) => (typeof value === "string" ? value.trim() : "");
const asEmail = (value) => asString(value).toLowerCase();

// Wrong codes allowed for one email verification code before it is deleted.
const MAX_OTP_ATTEMPTS = Number(process.env.MAX_OTP_ATTEMPTS || 5);

// How recent a sign-in must be to change the password without the current one
// (accounts made with Google have a random password nobody knows).
const RECENT_SIGN_IN_SECONDS = Number(process.env.RECENT_SIGN_IN_SECONDS || 10 * 60);

const otpMatches = (expected, provided) => {
    const a = Buffer.from(String(expected ?? ""));
    const b = Buffer.from(String(provided ?? ""));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
};

// Escape text before putting it into an email's HTML.
const escapeHtml = (value) =>
    String(value).replace(/[&<>"']/g, (ch) => (
        { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
    ));

// Password reset links are signed with the current password hash, so a link
// stops working as soon as the password changes (it can be used only once).
const passwordResetSecret = (user) =>
    `${user._id}${process.env.JWT_ACCESS_TOKEN_SECRET_KEY}${user.password || ""}`;

// Sign-in time carried in the access token (see utils/generateTokens.js).
const signInTimeOf = (req) => {
    const header = req.headers?.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : req.cookies?.accessToken;
    if (!token) return 0;
    const decoded = jwt.decode(token);
    return Number.isFinite(decoded?.authTime) ? decoded.authTime : 0;
};

const parseOptionalNumber = (value) => {
    if (value === undefined || value === null || value === "") return undefined;
    const parsed = Number(value);
    return Number.isNaN(parsed) ? undefined : parsed;
};

// Errors from refreshAccessToken that mean the login is over, not that the
// server failed. verifyRefreshToken throws a plain { error: true } object.
const SESSION_ENDED_MESSAGES = new Set(["invalid refresh token", "user not found", "unauthorized access"]);
export const isSessionEndedError = (error) =>
    Boolean(error) &&
    (error.error === true || SESSION_ENDED_MESSAGES.has(String(error.message || "").toLowerCase()));

class UserController {

    //User Registration
    static userRegistration = async (req, res) => {
        try {
            const settings = await loadPlatformSettings();
            if (settings?.maintenance?.enabled) {
                return res.status(503).json({
                    status: "failed",
                    message: settings?.maintenance?.message || "Maintenance mode is active. Please try again later.",
                });
            }
            if (settings?.registration?.disabled) {
                return res.status(403).json({
                    status: "failed",
                    message: settings?.registration?.reason || "Registrations are temporarily disabled.",
                });
            }

            const name = asString(req.body?.name);
            const email = asEmail(req.body?.email);
            const password = typeof req.body?.password === "string" ? req.body.password : "";
            const password_confirmation =
                typeof req.body?.password_confirmation === "string" ? req.body.password_confirmation : "";
            // "Apply as a teacher" sign-up: the account starts a teacher
            // application, like signing in as a teacher does.
            const signUpAsTeacher = normalizeLoginRole(req.body?.role || req.body?.side) === "tutor";

            //check if all required field are provided
            if (!name || !email || !password || !password_confirmation) {
                return res.status(400).json({ status: "failed", message: "All field are required" });
            }

            //check if Password and Confirm Password don't match
            if (password !== password_confirmation) {
                return res.status(409).json({ status: "failed", message: "Password and Confirm Password don't match" });
            }

            //check if Email already exists
            const existingUser = await UserModel.findOne({ email });
            if (existingUser) {
                // If user exists but not verified, send new OTP
                if (!existingUser.is_verified) {
                    // Not verified yet, so nothing has been done with it: the
                    // new sign-up decides whether it is a student or a teacher
                    // account.
                    const roleChanged = signUpAsTeacher
                        ? startTeacherApplication(existingUser)
                        : dropUnfinishedTeacherApplication(existingUser);
                    if (roleChanged) {
                        await existingUser.save();
                    }
                    try {
                        await sendEmailVerifyOTP(req, existingUser);
                    } catch (mailError) {
                        return res.status(503).json({
                            status: "failed",
                            message: "Email exists but OTP delivery is unavailable right now. Please try again shortly.",
                        });
                    }
                    return res.status(409).json({ 
                        status: "failed", 
                        message: "Email exists but not verified. New verification code has been sent to your email." 
                    });
                }
                // One email, one role: say so when the email is already
                // registered for the other role.
                const conflict = emailRoleConflict(existingUser.roles, signUpAsTeacher ? "tutor" : "user");
                if (conflict) {
                    return res.status(409).json({
                        status: "failed",
                        code: EMAIL_ROLE_CONFLICT,
                        registeredAs: conflict.accountType,
                        message: conflict.message,
                    });
                }
                // If user exists and is verified, return error
                return res.status(409).json({ status: "failed", message: "Email already exists" });
            }

            // Generate salt and hash password
            const salt = await bcrypt.genSalt(Number(process.env.SALT));
            const hashedPassword = await bcrypt.hash(password, salt);

            //Create new user
            const newUserDoc = new UserModel({ name, email, password: hashedPassword });
            if (signUpAsTeacher) {
                startTeacherApplication(newUserDoc);
            }
            const newUser = await newUserDoc.save();

            try {
                await sendEmailVerifyOTP(req, newUser);
            } catch (mailError) {
                await UserModel.deleteOne({ _id: newUser._id });
                return res.status(503).json({
                    status: "failed",
                    message: "Registration could not be completed because OTP email delivery is unavailable. Please try again later.",
                });
            }

            //send success response
            res.status(201).json({
                status: "success",
                message: "Registration Success",
                user: { id: newUser._id, email: newUser.email }
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ status: "failed", message: "Unable to Register, please try again later" });
        }
    }
    //User Email Verification
    static verifyEmail = async (req, res) => {
        try {

            // Extract request body parameters (plain strings only)
            const email = asEmail(req.body?.email);
            const otp = asString(
                typeof req.body?.otp === "number" ? String(req.body.otp) : req.body?.otp
            );

            if (!email || !otp) {
                return res.status(400).json({ status: "failed", message: "All field are required" });
            }

            // Check if email doesn't exists
            const existingUser = await UserModel.findOne({ email });
            if (!existingUser) {
                return res.status(404).json({ status: "failed", message: "Email Doesn't exists" });
            }

            // check if user email already verified
            if (existingUser.is_verified) {
                return res.status(400).json({ status: "failed", message: "Email is already verified" });
            }

            const emailVerification = await EmailVerificationModel.findOne({ userId: existingUser._id })
                .sort({ createdAt: -1 });
            if (!emailVerification) {
                return res.status(400).json({
                    status: "failed",
                    message: "This code has expired. Please request a new code.",
                });
            }

            if (!otpMatches(emailVerification.otp, otp)) {
                // Count wrong codes; too many deletes the code so it cannot be
                // guessed. A new code is sent only when the person asks for one.
                const attempts = (emailVerification.attempts || 0) + 1;
                if (attempts >= MAX_OTP_ATTEMPTS) {
                    await EmailVerificationModel.deleteMany({ userId: existingUser._id });
                    return res.status(429).json({
                        status: "failed",
                        message: "Too many wrong codes. Please request a new code.",
                    });
                }
                await EmailVerificationModel.updateOne(
                    { _id: emailVerification._id },
                    { $set: { attempts } }
                );
                const left = MAX_OTP_ATTEMPTS - attempts;
                return res.status(400).json({
                    status: "failed",
                    message: `Invalid code. You have ${left} ${left === 1 ? "try" : "tries"} left.`,
                });
            }

            // Check if OTP is expired
            const currentTime = new Date();
            const expiredTime = new Date(emailVerification.createdAt.getTime() + 15 * 60 * 1000);
            if (currentTime > expiredTime) {
                await EmailVerificationModel.deleteMany({ userId: existingUser._id });
                return res.status(400).json({
                    status: "failed",
                    message: "This code has expired. Please request a new code.",
                });
            }

            // OTP is valid and not expired,mark email as verified
            existingUser.is_verified = true;
            await existingUser.save();

            // Delete email verification data from database
            await EmailVerificationModel.deleteMany({ userId: existingUser._id });

            // Auto-login: generate tokens and set cookies
            const { accessToken, refreshToken, accessTokenExp, refreshTokenExp } = await generateTokens(existingUser);
            setTokensCookies(res, accessToken, refreshToken, accessTokenExp, refreshTokenExp);

            res.status(200).json({
                status: "Success",
                message: "Email Verified",
                user: {
                    id: existingUser._id,
                    email: existingUser.email,
                    name: existingUser.name,
                    roles: existingUser.roles,
                    onboardingStatus: existingUser.onboardingStatus,
                    status: existingUser.status,
                },
            });


        } catch (error) {
            console.error(error);
            res.status(500).json({ status: "failed", message: "Unable to Register, please try again later" });
        }
    }

    // Resend email verification OTP
    static resendVerificationOtp = async (req, res) => {
        try {
            const email = asEmail(req.body?.email);
            if (!email) {
                return res.status(400).json({ status: "failed", message: "Email is required" });
            }

            const user = await UserModel.findOne({ email });
            if (!user) {
                return res.status(404).json({ status: "failed", message: "User not Registered" });
            }
            if (user.is_verified) {
                return res.status(400).json({ status: "failed", message: "Account is already verified" });
            }

            try {
                await sendEmailVerifyOTP(req, user);
            } catch (mailError) {
                return res.status(503).json({ status: "failed", message: "Unable to send OTP right now. Please try again shortly." });
            }

            return res.status(200).json({ status: "success", message: "A new OTP has been sent to your email" });
        } catch (error) {
            console.error(error);
            return res.status(500).json({ status: "failed", message: "Unable to resend OTP, please try again later" });
        }
    }

    // User Login
    static userLogin = async (req, res) => {
        try {
            const email = asEmail(req.body?.email);
            const password = typeof req.body?.password === "string" ? req.body.password : "";
            const requestedRole = normalizeLoginRole(req.body?.role || req.query?.role);

            if (!email || !password) {
                return res.status(400).json({ status: "failed", message: "All field are required" });
            }

            if (!requestedRole) {
                return res.status(400).json({
                    status: "failed",
                    message: "Login role is required (user, tutor, or admin)",
                });
            }

            // Find user by email (the password hash is only loaded here)
            const user = await UserModel.findOne({ email }).select("+password");

            // Check if User exists
            if (!user) {
                return res.status(404).json({ status: "failed", message: "User not Registered" });
            }

            const settings = await loadPlatformSettings();
            if (settings?.maintenance?.enabled && !user.roles.includes("admin")) {
                return res.status(503).json({
                    status: "failed",
                    message: settings?.maintenance?.message || "Maintenance mode is active. Please try again later.",
                });
            }

            // check if user exisits
            if (!user.is_verified) {
                return res.status(401).json({ status: "failed", message: "Your Account is not verified" });
            }

            // Compare Password
            const isMatch = await bcrypt.compare(password, user.password);
            if (!isMatch) {
                return res.status(401).json({ status: "failed", message: "Invalid email or password" });
            }

            // Banned accounts cannot sign in. Checked after the password, so
            // only the account's owner learns that it is suspended.
            if (!isAccountActive(user)) {
                return res.status(403).json({ status: "failed", message: ACCOUNT_SUSPENDED_MESSAGE });
            }

            // Every non-admin account carries the "user" role; older teacher
            // accounts made with Google were missing it.
            if (ensureStudentRole(user)) {
                await user.save();
            }

            // One email, one role: a teacher account can't sign in on the
            // student login and a student account can't sign in on the
            // teacher login. Checked after the password, so only the
            // account's owner learns which role the email is registered for.
            const conflict = emailRoleConflict(user.roles, requestedRole);
            if (conflict) {
                return res.status(403).json({
                    status: "failed",
                    code: EMAIL_ROLE_CONFLICT,
                    registeredAs: conflict.accountType,
                    message: conflict.message,
                });
            }

            if (!canUserUseLoginRole(user.roles, requestedRole)) {
                return res.status(403).json({
                    status: "failed",
                    message: getRoleMismatchMessage(requestedRole),
                });
            }

            const requestedSide =
                requestedRole === "user" ? "student"
                    : requestedRole === "tutor" ? "tutor"
                        : undefined;

            // Generate TOKEN
            const { accessToken, refreshToken, accessTokenExp, refreshTokenExp, side } =
                await generateTokens(user, requestedSide);

            // Set Cookies
            setTokensCookies(res, accessToken, refreshToken, accessTokenExp, refreshTokenExp);

            //Send  success Response with Tokens
            res.status(200).json({
                user: { 
                    id: user._id, 
                    email: user.email, 
                    name: user.name, 
                    roles: rolesForSide(user.roles, side),
                    side,
                    onboardingStatus: user.onboardingStatus,
                    status: user.status
                },
                status: "success",
                message: "Login Successful",
                login_role: requestedRole,
            })

        } catch (error) {
            console.error(error);
            res.status(500).json({ status: "failed", message: "Unable to login, please try again later" });
        }
    }

    // Get New Access Token OR Refresh Token
    static getNewAccessToken = async (req, res) => {
        try {
            // Get new access TOken using refresh Token
            const { newAccessToken,newRefreshToken,newAccessTokenExp,newRefreshTokenExp } = await refreshAccessToken(req, res);

            //Set New Tokens to Cookie
            setTokensCookies(res, newAccessToken, newRefreshToken, newAccessTokenExp, newRefreshTokenExp)

            res.status(200).json({
                status: "success",
                message: "New tokens generated",
            });

        } catch (error) {
            // A missing, expired or revoked login (or a banned account): the
            // person has to sign in again. Answer 401, not 500, so pages stop
            // retrying (an open tab used to retry every 30 seconds all night).
            if (isSessionEndedError(error)) {
                return res.status(401).json({ status: "failed", message: "Your session has ended. Please sign in again." });
            }
            console.error(error);
            res.status(500).json({ status: "failed", message: "Unable to generate Access Token" });
        }
    }

    //Profile or Logged in User
    static userProfile = async (req, res) => {
        const user = req.user?.toObject ? req.user.toObject() : { ...req.user };
        if (user.wallet) {
            delete user.wallet.withdrawalHistory;
        }
        // The website decides student or teacher pages from these roles, so
        // send the roles of the side this sign-in is on.
        user.roles = effectiveRoles(req);
        user.side = req.authSide;
        res.send({ user });
    }

    //Change Password
    static changePassword = async (req,res) => {
        try {
            const {password, password_confirmation} = req.body;
            const currentPassword =
                typeof req.body?.current_password === "string" ? req.body.current_password : "";
            if(!password || !password_confirmation){
                return res.status(400).json({status:"failed", message:"New and Confirm Password are requried!"})
            }

            if(password !== password_confirmation){
                return res.status(400).json({status:"failed", message:"New and Confirm Password Do not match."})
            }

            if(typeof password !== "string" || password.length < 8){
                return res.status(400).json({status:"failed", message:"Password must be at least 8 characters."})
            }

            // Someone using a session that was left signed in must not be able
            // to lock the owner out: the current password is required, or a
            // sign-in within the last few minutes (Google accounts have a
            // random password nobody knows, so they sign in again instead).
            const account = await UserModel.findById(req.user._id).select("+password");
            if (!account) {
                return res.status(404).json({status:"failed", message:"User not found"});
            }
            if (currentPassword) {
                const matches = await bcrypt.compare(currentPassword, account.password || "");
                if (!matches) {
                    return res.status(400).json({status:"failed", message:"Your current password is not correct."});
                }
            } else {
                const signedInAt = signInTimeOf(req);
                const recent = signedInAt > 0 && Date.now() / 1000 - signedInAt <= RECENT_SIGN_IN_SECONDS;
                if (!recent) {
                    return res.status(400).json({
                        status:"failed",
                        message:"Enter your current password. If you signed up with Google, sign out, sign in again with Google and change your password within 10 minutes.",
                        code: "CURRENT_PASSWORD_REQUIRED",
                    });
                }
            }

            const salt = await bcrypt.genSalt(10);
            const  newHashPassword = await bcrypt.hash(password, salt);

            await UserModel.findByIdAndUpdate(req.user._id, {$set: { password: newHashPassword }});

            // Sign out every other session and keep this one signed in.
            const { accessToken, refreshToken, accessTokenExp, refreshTokenExp } =
                await generateTokens(account, req.authSide);
            setTokensCookies(res, accessToken, refreshToken, accessTokenExp, refreshTokenExp);

            res.status(200).json({status:"success", message:"Password Changed successfully!"});
            
        } catch (error) {
            console.error(error);
            return res.status(500).json({status:"failed", message:"Unable to change password, Please Try again later!"})
        }
    }

    // Send Password Reset link via Email.
    // The reply is the same whether or not an account uses the email, so the
    // form can't be used to find out who has an Aski account. Send failures are
    // logged on the server instead of shown to the visitor.
    static sendUserPasswordResetEmail = async (req, res) => {
        const genericReply = {
            status: "success",
            message: "If an account exists for that email, we've sent a link to reset your password. Please check your inbox and spam folder.",
        };

        const email = asEmail(req.body?.email);
        if(!email){
            return res.status(400).json({status:"failed", message:"Please enter a valid email address."});
        }

        try {
            const user = await UserModel.findOne({ email }).select("+password");
            if(!user){
                return res.status(200).json(genericReply);
            }

            // Generate token for password reset. It is tied to the current
            // password, so it stops working once the password is changed.
            const token = jwt.sign({ userID: user._id }, passwordResetSecret(user), { expiresIn: '1h' });

            const frontendHost = (process.env.FRONTEND_HOST || "").replace(/\/+$/, "");
            const resetLink = `${frontendHost}/account/reset-password-confirm/${user._id}/${token}`;
            const name = escapeHtml(user.name || "there");

            await transporter.sendMail({
                to: user.email,
                subject: "Reset your Aski password",
                html: `<p>Hello ${name},</p>
<p>We received a request to reset the password for your Aski account.</p>
<p><a href="${resetLink}">Click here to reset your password</a>. This link expires in 1 hour and can be used once.</p>
<p>If you didn't ask for this, you can ignore this email and your password will stay the same.</p>`,
                text: `Hello ${user.name || "there"},\n\nWe received a request to reset the password for your Aski account.\n\nReset your password here (this link expires in 1 hour and can be used once):\n${resetLink}\n\nIf you didn't ask for this, you can ignore this email and your password will stay the same.`,
            });

            return res.status(200).json(genericReply);
        } catch (error) {
            console.error("Password reset email failed:", error);
            return res.status(200).json(genericReply);
        }
    }
    //Password Reset
    static userPasswordReset = async (req, res) => {
        try {
            const { password, password_confirmation} = req.body;
            const { id, token } = req.params;

            if (!mongoose.Types.ObjectId.isValid(id) || typeof token !== "string") {
                return res.status(400).json({status:"failed", message:"This reset link is not valid. Please request a new one."});
            }
            
            // Find user by ID
            const user = await UserModel.findById(id).select("+password");
            if(!user) {
                return res.status(404).json({status:"failed", message:"User Not Found!"})  // Added return
            }
            
            // Validate Token (fails once the password has been changed)
            try {
                jwt.verify(token, passwordResetSecret(user));
            } catch (tokenError) {
                if (tokenError?.name === "TokenExpiredError") throw tokenError;
                return res.status(400).json({status:"failed", message:"This reset link has already been used or is not valid. Please request a new one."});
            }

            // check if password and password_confirmation are provided
            if(!password || !password_confirmation){
                return res.status(400).json({status:"failed", message:"New and Confirm Password are requried!"})
            }

            if(password !== password_confirmation){
                return res.status(400).json({status:"failed", message:"New and Confirm Password Do not match."})
            }

            if(typeof password !== "string" || password.length < 8){
                return res.status(400).json({status:"failed", message:"Password must be at least 8 characters."})
            }

            const salt = await bcrypt.genSalt(10);
            const newHashPassword = await bcrypt.hash(password, salt);

            await UserModel.findByIdAndUpdate(user._id, {$set: { password: newHashPassword }});

            // Sign out every session of this account.
            await userRefreshTokenModel.deleteMany({ userId: user._id });

            res.status(200).json({status:"success", message:"Password Changed successfully!"});

        } catch (error) {
            console.error(error);  // Add error logging
            if (error.name === "TokenExpiredError"){
                return res.status(400).json({status:"failed", message:"Token expired, Please request a new password reset link."})
            }
            return res.status(500).json({status:"failed", message:"Unable to reset password, Please Try again later!"})
        }
    }
    // Update User Profile
    static updateUserProfile = async (req, res) => {
        try {
            const userId = req.user._id;
            const { 
                name, 
                bio, 
                hourlyRate, 
                halfHourlyRate,
                allowedSessionDurations,
                offdays,
                experienceYears, 
                expertiseSubjects, 
                skills,
                qualification,
                professionalTitle,
                currentInstitution,
                teachingMode,
                achievements,
                availableDays,
                availableTimeSlots,
                city,
                country,
                languages,
                bankDetails,
            } = req.body;

            const user = await UserModel.findById(userId);

            if (!user) {
                return res.status(404).json({ status: "failed", message: "User not found" });
            }

            // Update basic info
            if (name !== undefined) {
                const trimmedName = String(name).trim();
                if (trimmedName) {
                    user.name = trimmedName;
                }
            }
            if (bio !== undefined) user.about = String(bio).trim(); // Updating root 'about'
            if (city !== undefined) user.city = String(city).trim();
            if (country !== undefined) user.country = String(country).trim();
            if (languages !== undefined) {
                user.languages = normalizeStringList(languages);
            }

            // Update bank details if provided
            if (bankDetails !== undefined) {
                if (bankDetails === null) {
                    if (user.wallet) {
                        user.wallet.bankDetails = undefined;
                    }
                } else if (typeof bankDetails === "object") {
                    if (!user.wallet) {
                        user.wallet = {
                            availableBalance: 0,
                            escrowBalance: 0,
                            totalEarnings: 0,
                            currency: "BDT",
                        };
                    }
                    
                    const paymentMethod = bankDetails.paymentMethod || "bank";
                    const sanitizedBankDetails = { paymentMethod };

                    if (paymentMethod === "bank") {
                        const requiredBankFields = [
                            "accountName",
                            "accountNumber",
                            "bankName",
                            "branchName",
                            "routingNumber",
                        ];
                        for (const field of requiredBankFields) {
                            sanitizedBankDetails[field] = String(bankDetails[field] || "").trim();
                        }
                    } else if (paymentMethod === "mobile_banking") {
                        const requiredMobileFields = ["provider", "mobileNumber", "accountType"];
                        for (const field of requiredMobileFields) {
                            sanitizedBankDetails[field] = String(bankDetails[field] || "").trim();
                        }
                    } else if (paymentMethod === "card") {
                        const requiredCardFields = ["cardholderName", "cardNumber", "cardType"];
                        for (const field of requiredCardFields) {
                            sanitizedBankDetails[field] = String(bankDetails[field] || "").trim();
                        }
                    }

                    user.wallet.bankDetails = sanitizedBankDetails;
                }
            }

            // Update Tutor Profile specific fields if user is a tutor
            if (user.roles.includes('tutor')) {
                if (!user.tutorProfile) {
                    user.tutorProfile = {};
                }

                if (bio !== undefined) user.tutorProfile.bio = String(bio).trim();

                const parsedRate = parseOptionalNumber(hourlyRate);
                if (parsedRate !== undefined) {
                    user.tutorProfile.hourlyRate = parsedRate;
                }

                const parsedHalfHourlyRate = parseOptionalNumber(halfHourlyRate);
                if (parsedHalfHourlyRate !== undefined) {
                    user.tutorProfile.halfHourlyRate = parsedHalfHourlyRate;
                }

                if (allowedSessionDurations !== undefined) {
                    user.tutorProfile.allowedSessionDurations = Array.isArray(allowedSessionDurations)
                        ? allowedSessionDurations.map(Number).filter(Boolean)
                        : [30, 60];
                }

                if (offdays !== undefined) {
                    user.tutorProfile.offdays = Array.isArray(offdays)
                        ? offdays.filter((d) => typeof d === "string")
                        : [];
                }

                const parsedExperience = parseOptionalNumber(experienceYears);
                if (parsedExperience !== undefined) {
                    user.tutorProfile.experienceYears = parsedExperience;
                }
                
                if (expertiseSubjects !== undefined) {
                    user.tutorProfile.expertiseSubjects = normalizeStringList(expertiseSubjects);
                }

                if (skills !== undefined) {
                    user.tutorProfile.skills = normalizeStringList(skills);
                }

                if (qualification !== undefined) user.tutorProfile.qualification = String(qualification).trim();
                if (professionalTitle !== undefined) user.tutorProfile.professionalTitle = String(professionalTitle).trim();
                if (currentInstitution !== undefined) user.tutorProfile.currentInstitution = String(currentInstitution).trim();
                if (teachingMode !== undefined) {
                    const normalizedMode =
                        typeof teachingMode === "string"
                            ? teachingMode.trim()
                            : teachingMode;
                    user.tutorProfile.teachingMode = normalizedMode || undefined;
                }
                if (achievements !== undefined) user.tutorProfile.achievements = String(achievements).trim();

                if (availableDays !== undefined || availableTimeSlots !== undefined) {
                    const currentDays = Array.isArray(user.tutorProfile.availableDays)
                        ? user.tutorProfile.availableDays
                        : [];
                    const currentSlots = Array.isArray(user.tutorProfile.availableTimeSlots)
                        ? user.tutorProfile.availableTimeSlots
                        : [];

                    const availabilityPayload = buildAvailabilityPayload(
                        availableDays !== undefined ? availableDays : currentDays,
                        availableTimeSlots !== undefined ? availableTimeSlots : currentSlots
                    );

                    const validationError = validateAvailability(
                        availabilityPayload.availableDays,
                        availabilityPayload.availableTimeSlots
                    );

                    if (validationError) {
                        return res.status(400).json({
                            status: "failed",
                            message: validationError,
                        });
                    }

                    user.tutorProfile.availableDays = availabilityPayload.availableDays;
                    user.tutorProfile.availableTimeSlots = availabilityPayload.availableTimeSlots;
                }
            }

            await user.save();

            res.status(200).json({
                status: "success",
                message: "Profile updated successfully",
                user: {
                    id: user._id,
                    name: user.name,
                    email: user.email,
                    roles: user.roles,
                    tutorProfile: user.tutorProfile,
                    about: user.about,
                    city: user.city,
                    country: user.country,
                    languages: user.languages,
                    wallet: user.wallet ? {
                        availableBalance: user.wallet.availableBalance,
                        escrowBalance: user.wallet.escrowBalance,
                        totalEarnings: user.wallet.totalEarnings,
                        currency: user.wallet.currency,
                        bankDetails: user.wallet.bankDetails,
                    } : undefined,
                }
            });

        } catch (error) {
            console.error('Update profile error:', error);
            res.status(500).json({ status: "failed", message: "Unable to update profile" });
        }
    }

    //Logout
    static userLogout = async ( req, res) => {
        try {

            // Blacklist the refresh token so it can't be used again. Only when
            // there is one: an empty filter would match another user's token.
            const refreshToken = req.cookies?.refreshToken;
            if (typeof refreshToken === "string" && refreshToken) {
                try {
                    await userRefreshTokenModel.findOneAndUpdate(
                        { token: refreshToken },
                        { $set: { blacklisted: true } }
                    );
                } catch (error) {
                    // Still clear the cookies below.
                    console.error("Logout: could not blacklist refresh token", error);
                }
            }

            // clear access token and refresh token from cookies
            res.clearCookie('accessToken', getCookieClearOptions({ httpOnly: true }));
            res.clearCookie('refreshToken', getCookieClearOptions({ httpOnly: true }));
            
            res.status(200).json({status: "success", message: "Logout Successful"});
        } catch (error) {
            console.error(error);
            res.status(500).json({status: "failed", message: "Unable to logout, Try again later!"});
        }
    }

    // "Continue as a student" on /account/student-or-teacher: the account's
    // unfinished or waiting teacher application is withdrawn and the account
    // becomes a student account. Approved teachers keep their teacher role and
    // switch to the student side. Admins can't switch.
    static continueAsStudent = async (req, res) => {
        try {
            const user = await UserModel.findById(req.user?._id);
            if (!user) {
                return res.status(404).json({ status: "failed", message: "Account not found" });
            }

            const roles = normalizeUserRoles(user.roles);
            if (roles.includes("admin")) {
                return res.status(403).json({
                    status: "failed",
                    message: "Admin accounts can't switch to a student account",
                });
            }

            // One email, one role: an approved teacher account can't be used as
            // a student account.
            if (roles.includes("tutor") && isApprovedTutor(user)) {
                return res.status(403).json({
                    status: "failed",
                    code: EMAIL_ROLE_CONFLICT,
                    registeredAs: "tutor",
                    message: getEmailRoleConflictMessage("tutor"),
                });
            }

            // An unfinished or waiting teacher application is withdrawn and the
            // account becomes a student account.
            if (roles.includes("tutor") && switchToStudent(user)) {
                // Take the application out of the admin's review queue first, so
                // it can't be approved after the person chose to be a student.
                await TutorApplicationModel.deleteMany({
                    user: user._id,
                    applicationStatus: { $in: ["pending", "under_review"] },
                });
                await user.save();
            }

            // The roles are inside the sign-in tokens, so issue new ones.
            const { accessToken, refreshToken, accessTokenExp, refreshTokenExp, side } =
                await generateTokens(user, "student");
            setTokensCookies(res, accessToken, refreshToken, accessTokenExp, refreshTokenExp);

            res.status(200).json({
                status: "success",
                message: "You're now using Aski as a student",
                user: {
                    id: user._id,
                    email: user.email,
                    name: user.name,
                    roles: rolesForSide(user.roles, side),
                    side,
                    onboardingStatus: user.onboardingStatus,
                },
            });
        } catch (error) {
            console.error("Continue as student error:", error?.message || error);
            res.status(500).json({ status: "failed", message: "Couldn't switch to a student account. Please try again." });
        }
    }

    // Short-lived pass for the live chat connection (see utils/socketToken.js)
    static socketToken = async (req, res) => {
        const token = signSocketToken(req.user?._id, req.authSide);
        if (!token) {
            return res.status(500).json({ status: "failed", message: "Chat is not available right now" });
        }
        res.set("Cache-Control", "no-store");
        res.status(200).json({ status: "success", token });
    }

    // Lightweight auth check — returns user info if authenticated
    static userMe = async (req, res) => {
        res.status(200).json({
            status: "success",
            user: {
                id: req.user._id,
                email: req.user.email,
                name: req.user.name,
                roles: effectiveRoles(req),
                side: req.authSide,
                profileImage: req.user.profileImage,
                onboardingStatus: req.user.onboardingStatus,
                status: req.user.status,
            },
        });
    }

}

export default UserController;
