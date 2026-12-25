const { Business } = require("../models/Business");
const { Message } = require("../models/Message");
const { Order } = require("../models/Order");
const { AppError } = require("../utils/AppError");
const { createNotificationsBestEffort } = require("./notification.service");

let notifyRealtime = () => {};

function setChatNotifier(notifier) {
  notifyRealtime = notifier;
}

function messageView(message) {
  return {
    id: message._id.toString(),
    orderId: message.order.toString(),
    text: message.text,
    sender: {
      id: message.sender._id.toString(),
      fullName: message.sender.fullName
    },
    senderBusiness: message.senderBusiness.name,
    createdAt: message.createdAt
  };
}

async function assertOrderAccess(userId, orderId) {
  const business = await Business.findOne({ owner: userId });
  if (!business) {
    throw new AppError(404, "We couldn't find your business profile.", "business_not_found");
  }
  const order = await Order.findOne({
    _id: orderId,
    $or: [{ buyerBusiness: business._id }, { sellerBusiness: business._id }]
  });
  if (!order) {
    throw new AppError(404, "We couldn't find that order conversation.", "order_not_found");
  }
  return { business, order };
}

async function listOrderMessages(userId, orderId) {
  await assertOrderAccess(userId, orderId);
  const messages = await Message.find({ order: orderId })
    .populate("sender", "fullName")
    .populate("senderBusiness", "name")
    .sort({ createdAt: 1 })
    .limit(200);
  return messages.map(messageView);
}

async function sendOrderMessage(userId, orderId, text) {
  const { business, order } = await assertOrderAccess(userId, orderId);
  const message = await Message.create({
    order: order._id,
    sender: userId,
    senderBusiness: business._id,
    text
  });
  await message.populate([
    { path: "sender", select: "fullName" },
    { path: "senderBusiness", select: "name" }
  ]);
  const view = messageView(message);
  const recipientBusiness =
    order.buyerBusiness.toString() === business._id.toString()
      ? order.sellerBusiness
      : order.buyerBusiness;
  await createNotificationsBestEffort([{
    recipientBusiness,
    type: "chat_message",
    title: "New order message",
    body: `${business.name}: ${text.slice(0, 120)}`,
    link: "/app/orders"
  }]);
  notifyRealtime(view);
  return view;
}

module.exports = {
  assertOrderAccess,
  listOrderMessages,
  sendOrderMessage,
  setChatNotifier
};
