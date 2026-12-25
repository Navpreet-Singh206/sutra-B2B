const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    recipientBusiness: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      required: true
    },
    type: {
      type: String,
      enum: [
        "order_update",
        "new_quote",
        "quote_accepted",
        "chat_message",
        "payment_update",
        "reorder_reminder",
        "payment_reminder"
      ],
      required: true
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    body: { type: String, required: true, trim: true, maxlength: 500 },
    link: { type: String, trim: true, maxlength: 200, default: "/app" },
    dedupeKey: { type: String, trim: true, maxlength: 200, default: undefined },
    readAt: { type: Date, default: null }
  },
  { timestamps: true }
);

notificationSchema.index({ recipientBusiness:  1, createdAt: -1 });
notificationSchema.index({ recipientBusiness: 1, readAt: 1 });
notificationSchema.index({ dedupeKey: 1 }, { unique: true, sparse: true });

module.exports = {
  Notification: mongoose.models.Notification || mongoose.model("Notification", notificationSchema)
};
