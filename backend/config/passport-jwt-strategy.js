import UserModel from "../models/User.js";
import { Strategy as JwtStrategy, ExtractJwt } from 'passport-jwt';
import passport from "passport";
import { resolveSide } from "../utils/authSide.js";

var opts = {
    jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
    secretOrKey: process.env.JWT_ACCESS_TOKEN_SECRET_KEY,
    algorithms: ['HS256'],
    passReqToCallback: true
}

passport.use(new JwtStrategy(opts, async function (req, jwt_payload, done) {
    try {
        const user = await UserModel.findOne({_id:jwt_payload._id}).select('-password')
        if (user && user.status === 'active') {
            // The side (student or teacher) this sign-in is on. req.user stays
            // the real account; use effectiveRoles(req) for role checks.
            req.authSide = resolveSide(user.roles, jwt_payload.side);
            return done(null, user);
        }
        return done(null, false);
    } catch (error) {
        return done(error, false);
    }
}));