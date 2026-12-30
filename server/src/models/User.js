const mongoose = require("mongoose");

const refreshSessionSchema = new mongoose.Schema(
  {
    tokenId: { type: String, required: true },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true }
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 100 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254
    },
    phone: { type: String, required: true, unique: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ["supplier", "dealer", "retailer", "driver", "admin"],
      required: true
    },
    business: { type: mongoose.Schema.Types.ObjectId, ref: "Business" },
    isEmailVerified: { type: Boolean, default: false },
    emailVerificationTokenHash: { type: String, select: false },
    emailVerificationExpiresAt: { type: Date, select: false },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpiresAt: { type: Date, select: false },
    isPhoneVerified: { type: Boolean, default: false },
    refreshSessions: { type: [refreshSessionSchema], default: [] }
  },
  { timestamps: true }
);

module.exports = {
  User: mongoose.models.User || mongoose.model("User", userSchema)
};
