const mongoose = require("mongoose");

const disputeSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true, unique: true },
    raisedByBusiness: { type: mongoose.Schema.Types.ObjectId, ref: "Business", required: true },
    reportedBusiness: { type: mongoose.Schema.Types.ObjectId, ref: "Business", required: true },
    reason: { type: String, required: true, trim: true, minlength: 10, maxlength: 1000 },
    status: { type: String, enum: ["open", "resolved"], default: "open" },
    resolution: { type: String, trim: true, maxlength: 1000, default: "" },
    resolvedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

disputeSchema.index({ reportedBusiness: 1, status: 1, createdAt: -1 });
disputeSchema.index({ raisedByBusiness: 1, createdAt: -1 });

module.exports = {
  Dispute: mongoose.models.Dispute || mongoose.model("Dispute", disputeSchema)
};
