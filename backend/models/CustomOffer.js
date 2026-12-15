import mongoose from "mongoose";

const customOfferSchema = new mongoose.Schema(
  {
    assignment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Assignment",
      required: true,
    },
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "chat",
      required: true,
    },
    tutor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    title: {
      type: String,
      required: [true, "Offer title is required"],
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    proposedBudget: {
      type: Number,
      required: true,
      min: 1,
    },
    proposedDeadline: {
      type: Date,
      required: true,
    },
    message: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      // awaiting_payment: the student pressed Accept and was sent to pay; the
      // offer counts as accepted only once that payment clears.
      enum: ["pending", "awaiting_payment", "accepted", "declined", "expired"],
      default: "pending",
    },
    // When the student pressed Accept (and was sent to payment).
    acceptedAt: {
      type: Date,
    },
    // When the student's payment for the offer cleared.
    paidAt: {
      type: Date,
    },
    // The assignment's terms before Accept, so declining an unpaid offer can
    // put them back (see utils/customOfferPayment.js).
    stagedFrom: {
      type: mongoose.Schema.Types.Mixed,
      default: undefined,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

customOfferSchema.index({ conversation: 1, status: 1 });
customOfferSchema.index({ assignment: 1 });
customOfferSchema.index({ tutor: 1 });
customOfferSchema.index({ student: 1 });
customOfferSchema.index({ expiresAt: 1 });

const CustomOfferModel = mongoose.model("CustomOffer", customOfferSchema);

export default CustomOfferModel;
