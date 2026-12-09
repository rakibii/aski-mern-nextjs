import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import passport from "passport";
import UserModel from "../models/User.js";
import generateTokens from "../utils/generateTokens.js";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { isAccountActive } from "../utils/accountStatus.js";
import {
  dropUnfinishedTeacherApplication,
  ensureStudentRole,
  hasTeacherApplicationUnderReview,
  normalizeUserRoles,
  resolveGoogleLoginRole,
  startTeacherApplication,
} from "../utils/authRole.js";

passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: `${process.env.FRONTEND_HOST || "http://localhost:3000"}/auth/google/callback`,
      passReqToCallback: true,
    },
    async (req, accessToken, refreshToken, profile, done) => {
      try {
        // Google sign-in is for students and tutors only.
        const role = resolveGoogleLoginRole(req.query.state || "");
        if (!role) {
          return done(null, { blocked: "admin" });
        }

        let user = await UserModel.findOne({ email: profile._json.email });

        // Admin accounts sign in with email and password only. Stop before
        // changing the account or issuing tokens.
        if (user && normalizeUserRoles(user.roles).includes("admin")) {
          return done(null, { blocked: "admin" });
        }

        // Banned accounts cannot sign in with Google either.
        if (user && !isAccountActive(user)) {
          return done(null, { blocked: "suspended" });
        }

        let isNewTutor = false;

        if (!user) {
          // Google accounts sign in through Google, so they get a long random
          // password that nobody knows (it used to be built from the name and
          // Google ID, which could be guessed). They can set their own
          // password with "Forgot password".
          const newPass = crypto.randomBytes(32).toString("hex");

          const salt = await bcrypt.genSalt(Number(process.env.SALT));
          const hashedPassword = await bcrypt.hash(newPass, salt);

          // Every account can use the student side, so teachers get "user"
          // too (["tutor"] alone could not sign in as a student).
          const roles = role === "tutor" ? ["user", "tutor"] : ["user"];
          const onboardingStatus = role === "tutor" ? "pending" : "completed";

          user = await UserModel.create({
            name: profile._json.name,
            email: profile._json.email,
            is_verified: true,
            password: hashedPassword,
            roles: roles,
            onboardingStatus: onboardingStatus,
          });

          if (role === "tutor") {
            isNewTutor = true;
          }
        } else {
          // Older teacher accounts made with Google lack the "user" role.
          const studentRoleAdded = ensureStudentRole(user);
          let changed = studentRoleAdded;
          if (role === "tutor") {
            if (startTeacherApplication(user)) {
              changed = true;
              isNewTutor = true;
            }
          } else if (dropUnfinishedTeacherApplication(user)) {
            // Signed in as a student: an unfinished teacher application no
            // longer sends them to the teacher application form.
            changed = true;
          }
          if (changed) {
            await user.save();
          }
        }

        // Sign in on the side that was chosen, as with email sign-in. While a
        // teacher application is waiting for review, the account keeps its
        // usual side until the person picks one on /account/student-or-teacher.
        const requestedSide =
          role === "tutor" ? "tutor"
            : hasTeacherApplicationUnderReview(user) ? undefined
              : "student";

        // ✅ CRITICAL: Generate tokens here
        const {
          accessToken: jwtAccessToken,
          refreshToken: jwtRefreshToken,
          accessTokenExp,
          refreshTokenExp,
        } = await generateTokens(user, requestedSide);


        return done(null, {
          user,
          accessToken: jwtAccessToken,
          refreshToken: jwtRefreshToken,
          accessTokenExp,
          refreshTokenExp,
          isNewTutor,
        });
      } catch (error) {
        console.error("❌ Google Auth Error:", error);
        return done(error);
      }
    }
  )
);

passport.serializeUser((user, done) => {
  done(null, user);
});

passport.deserializeUser((user, done) => {
  done(null, user);
});

export default passport;
