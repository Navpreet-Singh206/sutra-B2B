const { Business } = require("../models/Business");
const { Dispute } = require("../models/Dispute");
const { Order } = require("../models/Order");
const { Payment } = require("../models/Payment");
const { Review } = require("../models/Review");
const { Shipment } = require("../models/Shipment");
const { AppError } = require("../utils/AppError");
const { createNotificationsBestEffort } = require("./notification.service");

const SCORE_WEIGHTS = { onTime: 50, paymentCompletion: 30, disputeFree: 20 };
const ON_TIME_GRACE_MS = 15 * 60 * 1000;

function deliveredAt(order) {
  for (let index = order.statusHistory.length - 1; index >= 0; index -= 1) {
    if (order.statusHistory[index].status === "delivered") {
      return order.statusHistory[index].changedAt;
    }
  }
  return null;
}

function reviewView(review) {
  return {
    id: review._id.toString(),
    reviewerBusiness: review.reviewerBusiness?.name || "Sutra business",
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt
  };
}

function calculateTrustScore({ deliveredOrderCount, onTimeRate, paymentCompletionRate, disputeFreeRate }) {
  const rates = { onTime: onTimeRate, paymentCompletion: paymentCompletionRate, disputeFree: disputeFreeRate };
  const availableMetrics = Object.entries(rates).filter(([, rate]) => rate !== null);
  const weightTotal = availableMetrics.reduce((total, [key]) => total + SCORE_WEIGHTS[key], 0);
  const score =
    deliveredOrderCount >= 3 && weightTotal
      ? Math.round(
          availableMetrics.reduce(
            (total, [key, rate]) => total + rate * SCORE_WEIGHTS[key],
            0
          ) / weightTotal * 100
        )
      : null;
  return {
    score,
    label:
      score === null
        ? "Building trust on Sutra"
        : score >= 90
          ? "Great partner"
          : score >= 75
            ? "Trusted business"
            : "Growing together",
    weights: SCORE_WEIGHTS,
    deliveredOrderCount,
    components: { onTimeRate, paymentCompletionRate, disputeFreeRate }
  };
}

async function getBusinessReputation(businessId) {
  const business = await Business.findById(businessId).select("name role");
  if (!business) {
    throw new AppError(404, "We couldn't find that business.", "business_not_found");
  }

  const orders = await Order.find({
    status: "delivered",
    $or: [{ buyerBusiness: business._id }, { sellerBusiness: business._id }]
  })
    .select("_id buyerBusiness sellerBusiness totalPaise statusHistory")
    .lean();
  const orderIds = orders.map((order) => order._id);
  const [shipments, disputes, payments, reviewSummary, recentReviews, openDisputeCount] = await Promise.all([
    orderIds.length
      ? Shipment.find({ order: { $in: orderIds } }).select("order expectedDeliveryAt").lean()
      : [],
    orderIds.length
      ? Dispute.find({ order: { $in: orderIds }, reportedBusiness: business._id })
          .select("order status")
          .lean()
      : [],
    orderIds.length
      ? Payment.find({ order: { $in: orderIds }, entryType: "payment", status: "received" })
          .select("order amountPaise")
          .lean()
      : [],
    Review.aggregate([
      { $match: { subjectBusiness: business._id } },
      { $group: { _id: null, averageRating: { $avg: "$rating" }, count: { $sum: 1 } } }
    ]),
    Review.find({ subjectBusiness: business._id })
      .populate("reviewerBusiness", "name")
      .sort({ createdAt: -1 })
      .limit(10),
    Dispute.countDocuments({ reportedBusiness: business._id, status: "open" })
  ]);

  const sellerOrders = orders.filter(
    (order) => order.sellerBusiness.toString() === business._id.toString()
  );
  const buyerOrders = orders.filter(
    (order) => order.buyerBusiness.toString() === business._id.toString()
  );
  const deliveredAtByOrder = new Map(
    orders.map((order) => [order._id.toString(), deliveredAt(order)])
  );
  const shipmentByOrder = new Map(
    shipments.map((shipment) => [shipment.order.toString(), shipment])
  );
  const eligibleDeliveries = sellerOrders
    .map((order) => ({ order, shipment: shipmentByOrder.get(order._id.toString()) }))
    .filter(({ order, shipment }) => shipment?.expectedDeliveryAt && deliveredAtByOrder.get(order._id.toString()));
  const onTimeDeliveries = eligibleDeliveries.filter(({ order, shipment }) => {
    const dueAt = new Date(shipment.expectedDeliveryAt).getTime() + ON_TIME_GRACE_MS;
    return new Date(deliveredAtByOrder.get(order._id.toString())).getTime() <= dueAt;
  }).length;

  const disputeOrderIds = new Set(disputes.map((dispute) => dispute.order.toString()));
  const paymentByOrder = new Map();
  for (const payment of payments) {
    const key = payment.order.toString();
    paymentByOrder.set(key, (paymentByOrder.get(key) || 0) + payment.amountPaise);
  }
  const buyerOrderValue = buyerOrders.reduce((total, order) => total + order.totalPaise, 0);
  const receivedPaymentValue = buyerOrders.reduce(
    (total, order) => total + Math.min(order.totalPaise, paymentByOrder.get(order._id.toString()) || 0),
    0
  );
  const paymentCompletionRate = buyerOrderValue
    ? Math.min(1, receivedPaymentValue / buyerOrderValue)
    : null;
  const disputeFreeRate = orders.length
    ? Math.max(0, 1 - disputeOrderIds.size / orders.length)
    : null;
  const trustScore = calculateTrustScore({
    deliveredOrderCount: orders.length,
    onTimeRate: eligibleDeliveries.length ? onTimeDeliveries / eligibleDeliveries.length : null,
    paymentCompletionRate,
    disputeFreeRate
  });

  return {
    business: { id: business._id.toString(), name: business.name, role: business.role },
    trustScore,
    disputes: { reportedCount: disputes.length, openCount: openDisputeCount },
    reviews: {
      averageRating: reviewSummary.length ? Number(reviewSummary[0].averageRating.toFixed(1)) : null,
      count: reviewSummary[0]?.count || 0,
      recent: recentReviews.map(reviewView)
    }
  };
}

async function findOrderAndBusiness(userId, orderId) {
  const business = await Business.findOne({ owner: userId }).select("_id name");
  if (!business) {
    throw new AppError(404, "We couldn't find your business profile.", "business_not_found");
  }
  const order = await Order.findOne({
    _id: orderId,
    $or: [{ buyerBusiness: business._id }, { sellerBusiness: business._id }]
  });
  if (!order) {
    throw new AppError(404, "We couldn't find that order.", "order_not_found");
  }
  return { business, order };
}

async function createOrderReview(userId, orderId, input) {
  const { business, order } = await findOrderAndBusiness(userId, orderId);
  if (order.status !== "delivered") {
    throw new AppError(409, "You can leave feedback after the order is delivered.", "order_not_delivered");
  }
  const subjectBusiness =
    order.buyerBusiness.toString() === business._id.toString()
      ? order.sellerBusiness
      : order.buyerBusiness;
  let review;
  try {
    review = await Review.create({
      order: order._id,
      reviewerBusiness: business._id,
      subjectBusiness,
      ...input
    });
  } catch (error) {
    if (error.code === 11000) {
      throw new AppError(409, "Your business has already reviewed this order.", "review_already_exists");
    }
    throw error;
  }
  await createNotificationsBestEffort([{
    recipientBusiness: subjectBusiness,
    type: "order_update",
    title: "A business left feedback",
    body: `${business.name} shared feedback after an order.`,
    link: "/app/orders"
  }]);
  return { id: review._id.toString(), rating: review.rating, comment: review.comment };
}

async function openOrderDispute(userId, orderId, input) {
  const { business, order } = await findOrderAndBusiness(userId, orderId);
  if (order.status === "cancelled") {
    throw new AppError(409, "A cancelled order cannot have a dispute.", "order_cancelled");
  }
  const reportedBusiness =
    order.buyerBusiness.toString() === business._id.toString()
      ? order.sellerBusiness
      : order.buyerBusiness;
  let dispute;
  try {
    dispute = await Dispute.create({
      order: order._id,
      raisedByBusiness: business._id,
      reportedBusiness,
      ...input
    });
  } catch (error) {
    if (error.code === 11000) {
      throw new AppError(409, "A dispute has already been opened for this order.", "dispute_already_exists");
    }
    throw error;
  }
  await createNotificationsBestEffort([{
    recipientBusiness: reportedBusiness,
    type: "order_update",
    title: "An order needs your attention",
    body: `${business.name} opened a dispute. Please review the order conversation.`,
    link: "/app/orders"
  }]);
  return { id: dispute._id.toString(), status: dispute.status, reason: dispute.reason };
}

async function resolveOrderDispute(userId, orderId, resolution) {
  const { business } = await findOrderAndBusiness(userId, orderId);
  const dispute = await Dispute.findOneAndUpdate(
    { order: orderId, reportedBusiness: business._id, status: "open" },
    { $set: { status: "resolved", resolution, resolvedAt: new Date() } },
    { new: true, runValidators: true }
  );
  if (!dispute) {
    throw new AppError(404, "There isn't an open dispute for this order that you can resolve.", "dispute_not_found");
  }
  await createNotificationsBestEffort([{
    recipientBusiness: dispute.raisedByBusiness,
    type: "order_update",
    title: "An order dispute was updated",
    body: `${business.name} marked the dispute resolved.`,
    link: "/app/orders"
  }]);
  return { id: dispute._id.toString(), status: dispute.status, resolution: dispute.resolution };
}

module.exports = {
  calculateTrustScore,
  createOrderReview,
  getBusinessReputation,
  openOrderDispute,
  resolveOrderDispute
};
