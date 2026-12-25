const mongoose = require("mongoose");

const requestForQuoteSchema = new mongoose.Schema(
  {
    buyerBusiness: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      required: true
    },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 1000, default: "" },
    category: { type: String, enum: ["groceries", "household_supplies"], required: true },
    unit: { type: String, enum: ["crate", "dozen", "litre"], required: true },
    quantity: { type: Number, required: true, min: 0.001 },
    requiredBy: { type: Date, default: null },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
    },
    status: {
      type: String,
      enum: ["open", "accepted", "expired", "cancelled"],
      default: "open"
    },
    acceptedQuote: { type: mongoose.Schema.Types.ObjectId, ref: "Quote", default: null },
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", default: null }
  },
  { timestamps: true }
);

requestForQuoteSchema.index({ buyerBusiness: 1, createdAt: -1 });
requestForQuoteSchema.index({ status: 1, expiresAt: 1, category: 1 });

module.exports = {
  RequestForQuote:
    mongoose.models.RequestForQuote || mongoose.model("RequestForQuote", requestForQuoteSchema)
};
