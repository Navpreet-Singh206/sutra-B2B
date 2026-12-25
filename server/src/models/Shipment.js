const mongoose = require("mongoose");

const pointSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["Point"], default: "Point" },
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
  },
  { _id: false }
);

const locationEventSchema = new mongoose.Schema(
  {
    location: { type: pointSchema, required: true },
    recordedAt: { type: Date, required: true, default: Date.now }
  },
  { _id: false }
);

const lineSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["LineString"], default: "LineString" },
    coordinates: { type: [[Number]], default: [] }
  },
  { _id: false }
);

const shipmentSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true, unique: true },
    buyerBusiness: { type: mongoose.Schema.Types.ObjectId, ref: "Business", required: true },
    sellerBusiness: { type: mongoose.Schema.Types.ObjectId, ref: "Business", required: true },
    driver: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    origin: { type: pointSchema, default: null },
    destination: { type: pointSchema, default: null },
    currentLocation: { type: pointSchema, default: null },
    route: { type: lineSchema, default: null },
    status: {
      type: String,
      enum: ["awaiting_driver", "in_transit", "delayed", "delivered"],
      default: "awaiting_driver"
    },
    dispatchedAt: { type: Date, required: true },
    expectedDeliveryAt: { type: Date, default: null },
    estimatedArrivalAt: { type: Date, default: null },
    distanceRemainingMeters: { type: Number, min: 0, default: null },
    etaSource: { type: String, enum: ["osrm", "estimated"], default: null },
    delayAlertSentAt: { type: Date, default: null },
    lastLocationAt: { type: Date, default: null },
    locationHistory: { type: [locationEventSchema], default: [] }
  },
  { timestamps: true }
);

shipmentSchema.index({ buyerBusiness: 1, status: 1 });
shipmentSchema.index({ sellerBusiness: 1, status: 1 });
shipmentSchema.index({ driver: 1, status: 1 });

module.exports = {
  Shipment: mongoose.models.Shipment || mongoose.model("Shipment", shipmentSchema)
};
