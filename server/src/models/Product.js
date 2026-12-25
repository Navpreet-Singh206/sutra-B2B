const mongoose = require("mongoose");

const productSchema = new mongoose.Schema(
  {
    sellerBusiness: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      required: true
    },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 1000, default: "" },
    category: {
      type: String,
      enum: ["groceries", "household_supplies"],
      required: true
    },
    unit: {
      type: String,
      enum: ["crate", "dozen", "litre"],
      required: true
    },
    pricePaise: { type: Number, required: true, min: 1, max: 100000000 },
    stockQuantity: { type: Number, required: true, min: 0 },
    reorderThreshold: { type: Number, required: true, min: 0 },
    reservations: {
      type: [
        new mongoose.Schema(
          {
            orderId: { type: mongoose.Schema.Types.ObjectId, required: true },
            quantity: { type: Number, required: true, min: 0.001 }
          },
          { _id: false }
        )
      ],
      default: []
    },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

productSchema.index({ sellerBusiness: 1, isActive: 1, updatedAt: -1 });
productSchema.index({ category: 1, isActive: 1 });
productSchema.index({ "reservations.orderId": 1 });

module.exports = {
  Product: mongoose.models.Product || mongoose.model("Product", productSchema)
};
