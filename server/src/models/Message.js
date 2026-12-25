const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    senderBusiness: { type: mongoose.Schema.Types.ObjectId, ref: "Business", required: true },
    text: { type: String, required: true, trim: true, maxlength: 1000 }
  },
  { timestamps: true }
);

messageSchema.index({ order: 1, createdAt: 1 });

module.exports = { Message: mongoose.models.Message || mongoose.model("Message", messageSchema) };
