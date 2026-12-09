import mongoose from "mongoose";

// Every gateway invoice that has credited escrow, stored once. The unique
// index on invoiceId means an invoice can never be applied a second time, for
// example by calling the public verify URL with an old invoice after a refund.
const paymentInvoiceSchema = new mongoose.Schema(
  {
    invoiceId: { type: String, required: true, trim: true },
    provider: { type: String, trim: true, default: "uddoktapay" },
    relatedTo: {
      model: { type: String, enum: ["Assignment", "Session"], required: true },
      id: { type: mongoose.Schema.Types.ObjectId, required: true },
    },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "user" },
    amount: { type: Number, min: 0 },
    source: { type: String, trim: true },
    appliedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

paymentInvoiceSchema.index({ invoiceId: 1 }, { unique: true });
paymentInvoiceSchema.index({ "relatedTo.model": 1, "relatedTo.id": 1 });

const PaymentInvoiceModel = mongoose.model("PaymentInvoice", paymentInvoiceSchema);

export default PaymentInvoiceModel;
