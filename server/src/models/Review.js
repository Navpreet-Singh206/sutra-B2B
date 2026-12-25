const mongoose = require("mongoose");

const reviewSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true },
    reviewerBusiness: { type: mongoose.Schema.Types.ObjectId, ref: "Business", required: true },
    subjectBusiness: { type: mongoose.Schema.Types.ObjectId, ref: "Business", required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: 500, default: "" }
  },
  { timestamps: true }
);

reviewSchema.index({ order: 1, reviewerBusiness: 1 }, { unique: true });
reviewSchema.index({ subjectBusiness: 1, createdAt: -1 });

module.exports = {
  Review: mongoose.models.Review || mongoose.model("Review", reviewSchema)
};
