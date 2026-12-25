const mongoose = require("mongoose");

const quoteSchema = new mongoose.Schema(
  {
    request: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RequestForQuote",
      required: true
    },
    supplierBusiness: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      required: true
    },
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    unitPricePaise: { type: Number, required: true, min: 1 },
    deliveryDays: { type: Number, required: true, min: 1, max: 30 },
    message: { type: String, trim: true, maxlength: 500, default: "" },
    status: {
      type: String,
      enum: ["submitted", "accepted", "declined"],
      default: "submitted"
    }
  },
  { timestamps: true }
);

quoteSchema.index({ request: 1, supplierBusiness: 1 }, { unique: true });

module.exports = { Quote: mongoose.models.Quote || mongoose.model("Quote", quoteSchema) };
