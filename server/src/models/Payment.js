const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true },
    buyerBusiness: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      required: true
    },
    sellerBusiness: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      required: true
    },
    entryType: { type: String, enum: ["charge", "payment"], required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    amountPaidPaise: { type: Number, min: 0, default: 0 },
    status: { type: String, enum: ["due", "submitted", "received", "void"], required: true },
    method: { type: String, enum: ["cash", "bank_transfer", "upi", "other"], default: null },
    note: { type: String, trim: true, maxlength: 200, default: "" },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    receivedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

paymentSchema.index({ buyerBusiness: 1, createdAt: -1 });
paymentSchema.index({ sellerBusiness: 1, createdAt: -1 });
paymentSchema.index(
  { order: 1, entryType: 1 },
  { unique: true, partialFilterExpression: { entryType: "charge" } }
);

module.exports = { Payment: mongoose.models.Payment || mongoose.model("Payment", paymentSchema) };
