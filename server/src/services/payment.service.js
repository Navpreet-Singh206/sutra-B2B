const { Business } = require("../models/Business");
const { Order } = require("../models/Order");
const { Payment } = require("../models/Payment");
const { AppError } = require("../utils/AppError");
const { createNotificationsBestEffort } = require("./notification.service");

async function findBusiness(userId) {
  const business = await Business.findOne({ owner: userId });
  if (!business) {
    throw new AppError(404, "We could not find a business profile for your account.", "business_not_found");
  }
  return business;
}

async function ensureOrderCharge(order, userId) {
  return Payment.findOneAndUpdate(
    { order: order._id, entryType: "charge" },
    {
      $setOnInsert: {
        order: order._id,
        buyerBusiness: order.buyerBusiness,
        sellerBusiness: order.sellerBusiness,
        entryType: "charge",
        amountPaise: order.totalPaise,
        amountPaidPaise: 0,
        status: "due",
        recordedBy: userId
      }
    },
    { new: true, upsert: true, runValidators: true }
  );
}

async function removeOrderCharge(orderId) {
  await Payment.deleteOne({ order: orderId, entryType: "charge", status: "due", amountPaidPaise: 0 });
}

async function listMyLedger(userId) {
  const business = await findBusiness(userId);
  const orders = await Order.find({
    $or: [{ buyerBusiness: business._id }, { sellerBusiness: business._id }],
    status: { $ne: "cancelled" }
  })
    .sort({ createdAt: -1 })
    .limit(100);
  await Promise.all(orders.map((order) => ensureOrderCharge(order, userId)));
  const entries = await Payment.find({
    $or: [{ buyerBusiness: business._id }, { sellerBusiness: business._id }]
  })
    .populate("order", "status createdAt")
    .populate("buyerBusiness", "name")
    .populate("sellerBusiness", "name")
    .sort({ createdAt: -1 })
    .limit(500);
  const byOrder = new Map();
  for (const entry of entries) {
    const orderId = entry.order._id.toString();
    if (!byOrder.has(orderId)) {
      byOrder.set(orderId, {
        orderId,
        orderStatus: entry.order.status,
        createdAt: entry.order.createdAt,
        buyerBusiness: {
          id: entry.buyerBusiness._id.toString(),
          name: entry.buyerBusiness.name
        },
        sellerBusiness: {
          id: entry.sellerBusiness._id.toString(),
          name: entry.sellerBusiness.name
        },
        charge: null,
        payments: []
      });
    }
    const ledgerOrder = byOrder.get(orderId);
    if (entry.entryType === "charge") {
      ledgerOrder.charge = {
        amountInRupees: entry.amountPaise / 100,
        amountPaidInRupees: entry.amountPaidPaise / 100,
        outstandingInRupees: Math.max(0, entry.amountPaise - entry.amountPaidPaise) / 100,
        status: entry.status
      };
    } else {
      ledgerOrder.payments.push({
        id: entry._id.toString(),
        amountInRupees: entry.amountPaise / 100,
        status: entry.status,
        method: entry.method,
        note: entry.note,
        createdAt: entry.createdAt
      });
    }
  }
  return [...byOrder.values()].map((item) => ({
    ...item,
    direction: item.buyerBusiness.id === business._id.toString() ? "you_owe" : "you_are_owed"
  }));
}

async function recordPayment(userId, orderId, input) {
  const buyerBusiness = await findBusiness(userId);
  const order = await Order.findOne({ _id: orderId, buyerBusiness: buyerBusiness._id });
  if (!order) {
    throw new AppError(404, "We couldn't find an order you can pay.", "order_not_found");
  }
  if (["cancelled", "placed"].includes(order.status)) {
    throw new AppError(409, "Payments can be recorded after the seller accepts the order.", "order_not_payable");
  }
  const charge = await ensureOrderCharge(order, userId);
  const amountPaise = Math.round(input.amountInRupees * 100);
  const reservedCharge = await Payment.findOneAndUpdate(
    {
      _id: charge._id,
      entryType: "charge",
      status: "due",
      amountPaidPaise: { $lte: charge.amountPaise - amountPaise }
    },
    { $inc: { amountPaidPaise: amountPaise } },
    { new: true }
  );
  if (!reservedCharge) {
    throw new AppError(409, "That amount is more than the remaining balance.", "payment_exceeds_balance");
  }

  let payment;
  try {
    payment = await Payment.create({
      order: order._id,
      buyerBusiness: order.buyerBusiness,
      sellerBusiness: order.sellerBusiness,
      entryType: "payment",
      amountPaise,
      status: "submitted",
      method: input.method,
      note: input.note,
      recordedBy: userId
    });
  } catch (error) {
    await Payment.updateOne({ _id: charge._id }, { $inc: { amountPaidPaise: -amountPaise } });
    throw error;
  }
  await createNotificationsBestEffort([
    createBusinessNotification({
      recipientBusiness: order.sellerBusiness,
      type: "payment_update",
      title: "Payment recorded",
      body: `${buyerBusiness.name} marked INR ${(amountPaise / 100).toFixed(2)} as paid.`,
      link: "/app/payments"
    }),
    createBusinessNotification({
      recipientBusiness: order.buyerBusiness,
      type: "payment_update",
      title: "Payment shared",
      body: `Your INR ${(amountPaise / 100).toFixed(2)} payment is waiting for the seller to confirm.`,
      link: "/app/payments"
    })
  ]);
  return {
    id: payment._id.toString(),
    orderId: order._id.toString(),
    amountInRupees: amountPaise / 100,
    status: payment.status,
    method: payment.method,
    createdAt: payment.createdAt
  };
}

async function acknowledgePayment(userId, paymentId) {
  const sellerBusiness = await findBusiness(userId);
  const payment = await Payment.findOneAndUpdate(
    {
      _id: paymentId,
      sellerBusiness: sellerBusiness._id,
      entryType: "payment",
      status: "submitted"
    },
    { $set: { status: "received", receivedAt: new Date() } },
    { new: true }
  );
  if (!payment) {
    throw new AppError(404, "There isn't a payment waiting for your confirmation.", "payment_not_found");
  }
  await createNotificationsBestEffort([
    createBusinessNotification({
      recipientBusiness: payment.buyerBusiness,
      type: "payment_update",
      title: "Payment confirmed",
      body: `${sellerBusiness.name} confirmed receiving your payment.`,
      link: "/app/payments"
    }),
    createBusinessNotification({
      recipientBusiness: payment.sellerBusiness,
      type: "payment_update",
      title: "Payment received",
      body: `You confirmed INR ${(payment.amountPaise / 100).toFixed(2)}.`,
      link: "/app/payments"
    })
  ]);
  return { id: payment._id.toString(), status: payment.status, receivedAt: payment.receivedAt };
}

async function voidOrderLedger(orderId) {
  await Payment.updateMany({ order: orderId, status: { $in: ["due", "submitted"] } }, { $set: { status: "void" } });
}

module.exports = {
  acknowledgePayment,
  ensureOrderCharge,
  listMyLedger,
  recordPayment,
  removeOrderCharge,
  voidOrderLedger
};
