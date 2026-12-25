const mongoose = require("mongoose");

const businessSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true
    },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    legalName: { type: String, trim: true, maxlength: 160 },
    tradeName: { type: String, trim: true, maxlength: 160 },
    role: {
      type: String,
      enum: ["supplier", "dealer", "retailer"],
      required: true
    },
    gstin: { type: String, trim: true, uppercase: true, maxlength: 15 },
    contactEmail: { type: String, required: true, lowercase: true, trim: true },
    contactPhone: { type: String, required: true, trim: true },
    address: {
      line1: { type: String, trim: true, maxlength: 200 },
      city: { type: String, trim: true, maxlength: 100 },
      state: { type: String, trim: true, maxlength: 100 },
      pincode: { type: String, trim: true, maxlength: 12 }
    },
    location: {
      type: {
        type: String,
        enum: ["Point"],
        default: "Point"
      },
      coordinates: {
        type: [Number],
        validate: {
          validator(value) {
            return (
              value.length === 2 &&
              value[0] >= -180 &&
              value[0] <= 180 &&
              value[1] >= -90 &&
              value[1] <= 90
            );
          },
          message: "Location must contain longitude and latitude."
        }
      }
    }
  },
  { timestamps: true }
);

businessSchema.index({ location: "2dsphere" });

module.exports = {
  Business: mongoose.models.Business || mongoose.model("Business", businessSchema)
};
