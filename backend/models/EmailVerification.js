import mongoose from "mongoose";

// Defined Schema
const emailVerificationSchema = new mongoose.Schema({
    userId: {type: mongoose.Schema.Types.ObjectId, ref: 'User',required: true},
    otp: {type: String, required: true},
    // Wrong codes entered for this OTP; after MAX_OTP_ATTEMPTS it is deleted.
    attempts: {type: Number, default: 0},
    createdAt: { type: Date, default: Date.now, expires: '15m' }
});

//Model
const EmailVerificationModel = mongoose.model("EmailVerification", emailVerificationSchema);

export default EmailVerificationModel;