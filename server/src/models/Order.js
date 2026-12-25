const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    productName: { type: String, required: true },
    unit: { type: String, enum: ["crate", "dozen", "litre"], required: true },
    quantity: { type: Number, required: true, min: 0.001 },
    unitPricePaise: { type: Number, required: true, min: 1 },
    lineTotalPaise: { type: Number, required: true, min: 1 }
  },
  { _id: false }
);

const statusEventSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ["placed", "accepted", "packed", "dispatched", "delivered", "cancelled"],
      required: true
    },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    changedAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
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
    sourceQuote: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Quote",
      default: undefined
    },
    items: { type: [orderItemSchema], required: true, validate: [(items) => items.length > 0, "Add at least one product."] },
    totalPaise: { type: Number, required: true, min: 1 },
    currency: { type: String, enum: ["INR"], default: "INR" },
    status: {
      type: String,
      enum: ["placed", "accepted", "packed", "dispatched", "delivered", "cancelled"],
      default: "placed"
    },
    inventoryReleasedAt: { type: Date, default: null },
    inventoryConsumedAt: { type: Date, default: null },
    statusHistory: { type: [statusEventSchema], default: [] }
  },
  { timestamps: true }
);

orderSchema.index({ buyerBusiness: 1, createdAt: -1 });
orderSchema.index({ buyerBusiness: 1, status: 1, createdAt: -1 });
orderSchema.index({ sellerBusiness: 1, status: 1, createdAt: -1 });
orderSchema.index({ sourceQuote: 1 }, { unique: true, sparse: true });

module.exports = {
  Order: mongoose.models.Order || mongoose.model("Order", orderSchema)
};
