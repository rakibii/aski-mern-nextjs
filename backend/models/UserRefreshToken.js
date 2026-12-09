import mongoose from "mongoose";

// Defined Schema
const userRefreshTokenSchema = new mongoose.Schema({
    userId: {type: mongoose.Schema.Types.ObjectId, ref: 'User',required: true},
    token: {type: String, required: true},
    blacklisted: {type: Boolean, default: false},
    // Set when this token is exchanged for a new one. For a short time after
    // that, requests that still carry it (sent in parallel with the one that
    // refreshed) get the same new token instead of signing the person out.
    replacedAt: {type: Date, default: null},
    replacedByToken: {type: String, default: null},
    createdAt: { type: Date, default: Date.now, expires: '5d' }
});

userRefreshTokenSchema.index({ token: 1 });
userRefreshTokenSchema.index({ userId: 1 });

//Model
const userRefreshTokenModel = mongoose.model("UserRefreshToken", userRefreshTokenSchema);

export default userRefreshTokenModel;
