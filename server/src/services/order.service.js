const { Business } = require("../models/Business");
const { Order } = require("../models/Order");
const { Product } = require("../models/Product");
const { Review } = require("../models/Review");
const { Dispute } = require("../models/Dispute");
const { AppError } = require("../utils/AppError");
const { validateWholeUnits } = require("./product.service");
const shipmentService = require("./shipment.service");
const paymentService = require("./payment.service");
const { createNotificationsBestEffort } = require("./notification.service");

const sellerTransitions = {
  placed: "accepted",
  accepted: "packed",
  packed: "dispatched",
  dispatched: "delivered"
};

function nextSellerStatus(status) {
  return Object.hasOwn(sellerTransitions, status) ? sellerTransitions[status] : null;
}

function orderView(order) {
  return {
    id: order._id.toString(),
    sourceQuote: order.sourceQuote?.toString() || null,
    buyerBusiness: {
      id: order.buyerBusiness._id.toString(),
      name: order.buyerBusiness.name
    },
    sellerBusiness: {
      id: order.sellerBusiness._id.toString(),
      name: order.sellerBusiness.name
    },
    items: order.items.map((item) => ({
      productId: item.product.toString(),
      name: item.productName,
      unit: item.unit,
      quantity: item.quantity,
      unitPriceInRupees: item.unitPricePaise / 100,
      lineTotalInRupees: item.lineTotalPaise / 100
    })),
    totalInRupees: order.totalPaise / 100,
    currency: order.currency,
    status: order.status,
    statusHistory: order.statusHistory.map((event) => ({
      status: event.status,
      changedBy: event.changedBy?.fullName || "Business team",
      changedAt: event.changedAt
    })),
    createdAt: order.createdAt,
    updatedAt: order.updatedAt
  };
}

async function findBusiness(userId) {
  const business = await Business.findOne({ owner: userId });
  if (!business) {
    throw new AppError(404, "We could not find a business profile for your account.", "business_not_found");
  }
  return business;
}

async function populateOrder(order) {
  await order.populate([
    { path: "buyerBusiness", select: "name" },
    { path: "sellerBusiness", select: "name" },
    { path: "statusHistory.changedBy", select: "fullName" }
  ]);
  return orderView(order);
}

async function releaseReservations(order) {
  for (const item of order.items) {
    await Product.updateOne(
      {
        _id: item.product,
        "reservations.orderId": order._id
      },
      {
        $inc: { stockQuantity: item.quantity },
        $pull: { reservations: { orderId: order._id } }
      }
    );
  }
}

async function consumeReservations(order) {
  for (const item of order.items) {
    await Product.updateOne(
      {
        _id: item.product,
        "reservations.orderId": order._id
      },
      { $pull: { reservations: { orderId: order._id } } }
    );
  }
}

async function restoreOrderStock(order) {
  try {
    await releaseReservations(order);
    order.inventoryReleasedAt = new Date();
    await order.save();
  } catch (error) {
    console.error("Could not restore reserved inventory for a cancelled order:", error.name);
    throw new AppError(
      500,
      "Your cancellation is recorded, but we couldn't update the stock just yet. Please contact support.",
      "inventory_restore_failed"
    );
  }
}

async function finalizeDeliveredStock(order) {
  try {
    await consumeReservations(order);
    order.inventoryConsumedAt = new Date();
    await order.save();
  } catch (error) {
    console.error("Could not finalize reserved inventory for a delivered order:", error.name);
    throw new AppError(
      500,
      "The delivery is recorded, but we couldn't finish the stock update just yet. Please contact support.",
      "inventory_finalize_failed"
    );
  }
}

async function rollbackReservations(reservations) {
  try {
    for (const reservation of reservations) {
      await Product.updateOne(
        {
          _id: reservation.productId,
          "reservations.orderId": reservation.orderId
        },
        {
          $inc: { stockQuantity: reservation.quantity },
          $pull: { reservations: { orderId: reservation.orderId } }
        }
      );
    }
  } catch (error) {
    console.error("Could not release inventory after an order creation failure:", error.name);
    throw new AppError(
      500,
      "We couldn't finish this order or restore its stock. Please contact support before trying again.",
      "inventory_rollback_failed"
    );
  }
}

async function listMyOrders(userId) {
  const business = await findBusiness(userId);
  const orders = await Order.find({
    $or: [{ buyerBusiness: business._id }, { sellerBusiness: business._id }]
  })
    .populate("buyerBusiness", "name")
    .populate("sellerBusiness", "name")
    .populate("statusHistory.changedBy", "fullName")
    .sort({ createdAt: -1 })
    .limit(100);

  const orderIds = orders.map((order) => order._id);
  const [reviews, disputes] = orderIds.length
    ? await Promise.all([
        Review.find({ order: { $in: orderIds }, reviewerBusiness: business._id }).select("order rating"),
        Dispute.find({ order: { $in: orderIds } })
          .populate("raisedByBusiness", "name")
          .populate("reportedBusiness", "name")
      ])
    : [[], []];
  const reviewByOrder = new Map(reviews.map((review) => [review.order.toString(), review]));
  const disputeByOrder = new Map(disputes.map((dispute) => [dispute.order.toString(), dispute]));

  return orders.map((order) => {
    const dispute = disputeByOrder.get(order._id.toString());
    return {
      ...orderView(order),
      reputation: {
        myReview: reviewByOrder.has(order._id.toString())
          ? {
              rating: reviewByOrder.get(order._id.toString()).rating
            }
          : null,
        dispute: dispute
          ? {
              status: dispute.status,
              reason: dispute.reason,
              resolution: dispute.resolution,
              raisedByBusiness: {
                id: dispute.raisedByBusiness._id.toString(),
                name: dispute.raisedByBusiness.name
              },
              reportedBusiness: {
                id: dispute.reportedBusiness._id.toString(),
                name: dispute.reportedBusiness.name
              }
            }
          : null
      }
    };
  });
}

async function createOrderInternal(userId, items, priceOverrides = {}, sourceQuote = null) {
  const buyerBusiness = await findBusiness(userId);
  const requestedIds = items.map((item) => item.productId);
  const products = await Product.find({ _id: { $in: requestedIds }, isActive: true });

  if (products.length !== items.length) {
    throw new AppError(404, "One or more products are no longer available.", "product_not_available");
  }

  const sellerId = products[0].sellerBusiness.toString();
  if (products.some((product) => product.sellerBusiness.toString() !== sellerId)) {
    throw new AppError(
      400,
      "Please place separate orders for products from different businesses.",
      "multiple_sellers"
    );
  }
  if (sellerId === buyerBusiness._id.toString()) {
    throw new AppError(400, "You can't order products from your own business.", "self_order");
  }

  const sellerBusiness = products[0].sellerBusiness;
  const orderId = new Order()._id;
  const reservations = [];
  const orderItems = [];
  let totalPaise = 0;
  let orderSaved = false;

  try {
    for (const requestedItem of items) {
      const currentProduct = products.find(
        (product) => product._id.toString() === requestedItem.productId
      );
      validateWholeUnits(currentProduct.unit, [requestedItem.quantity]);

      const reservedProduct = await Product.findOneAndUpdate(
        {
          _id: currentProduct._id,
          sellerBusiness,
          isActive: true,
          unit: currentProduct.unit,
          stockQuantity: { $gte: requestedItem.quantity }
        },
        {
          $inc: { stockQuantity: -requestedItem.quantity },
          $push: {
            reservations: { orderId, quantity: requestedItem.quantity }
          }
        },
        { new: true }
      );
      if (!reservedProduct) {
        throw new AppError(
          409,
          `${currentProduct.name} doesn't have enough stock now. Please refresh and try again.`,
          "insufficient_stock"
        );
      }

      reservations.push({
        productId: reservedProduct._id,
        orderId,
        quantity: requestedItem.quantity
      });

      const productId = reservedProduct._id.toString();
      const unitPricePaise = Object.hasOwn(priceOverrides, productId)
        ? priceOverrides[productId]
        : reservedProduct.pricePaise;
      if (!Number.isSafeInteger(unitPricePaise) || unitPricePaise < 1) {
        throw new AppError(400, "The quoted price is no longer valid.", "invalid_quote_price");
      }
      const lineTotalPaise = Math.max(1, Math.round(unitPricePaise * requestedItem.quantity));
      totalPaise += lineTotalPaise;
      if (!Number.isSafeInteger(totalPaise)) {
        throw new AppError(400, "This order total is too large.", "order_total_too_large");
      }
      orderItems.push({
        product: reservedProduct._id,
        productName: reservedProduct.name,
        unit: reservedProduct.unit,
        quantity: requestedItem.quantity,
        unitPricePaise,
        lineTotalPaise
      });
    }

    const order = new Order({
      _id: orderId,
      buyerBusiness: buyerBusiness._id,
      sellerBusiness,
      sourceQuote: sourceQuote || undefined,
      items: orderItems,
      totalPaise,
      status: "placed",
      statusHistory: [{ status: "placed", changedBy: userId }]
    });
    await order.save();
    orderSaved = true;
    await paymentService.ensureOrderCharge(order, userId);
    await createNotificationsBestEffort([
      createBusinessNotification({
        recipientBusiness: sellerBusiness,
        type: "order_update",
        title: "A new order is waiting",
        body: `${buyerBusiness.name} placed an order. Open Orders to reply.`,
        link: "/app/orders"
      }),
      createBusinessNotification({
        recipientBusiness: buyerBusiness._id,
        type: "order_update",
        title: "Your order is placed",
        body: "The seller has been notified and can now confirm your order.",
        link: "/app/orders"
      })
    ]);
    return populateOrder(order);
  } catch (error) {
    if (orderSaved) {
      await createNotificationsBestEffort([
        paymentService.removeOrderCharge(orderId),
        Order.deleteOne({ _id: orderId })
      ]);
    }
    if (reservations.length > 0) {
      await rollbackReservations(reservations);
    }
    throw error;
  }
}

async function createOrder(userId, items) {
  return createOrderInternal(userId, items);
}

async function createOrderFromQuote(userId, { productId, quantity, unitPricePaise, quoteId }) {
  return createOrderInternal(
    userId,
    [{ productId, quantity }],
    { [productId]: unitPricePaise },
    quoteId
  );
}

async function updateOrderStatus(userId, orderId, targetStatus) {
  const business = await findBusiness(userId);
  const order = await Order.findById(orderId);
  if (!order) {
    throw new AppError(404, "We couldn't find that order.", "order_not_found");
  }

  if (targetStatus === "cancelled") {
    if (order.buyerBusiness.toString() !== business._id.toString()) {
      throw new AppError(403, "Only the buyer can cancel this order.", "forbidden");
    }
    if (order.status === "cancelled" && !order.inventoryReleasedAt) {
      await restoreOrderStock(order);
      await paymentService.voidOrderLedger(order._id);
      return populateOrder(order);
    }
    if (order.status !== "placed") {
      throw new AppError(
        409,
        "This order can only be cancelled before the seller accepts it.",
        "invalid_order_transition"
      );
    }

    const cancelledOrder = await Order.findOneAndUpdate(
      { _id: order._id, buyerBusiness: business._id, status: "placed" },
      {
        $set: { status: "cancelled" },
        $push: { statusHistory: { status: "cancelled", changedBy: userId } }
      },
      { new: true, runValidators: true }
    );
    if (!cancelledOrder) {
      throw new AppError(409, "This order has just changed. Refresh and try again.", "order_changed");
    }
    await restoreOrderStock(cancelledOrder);
    await paymentService.voidOrderLedger(cancelledOrder._id);
    await createNotificationsBestEffort([
      createBusinessNotification({
        recipientBusiness: cancelledOrder.sellerBusiness,
        type: "order_update",
        title: "An order was cancelled",
        body: "The buyer cancelled before you accepted. Stock is available again.",
        link: "/app/orders"
      }),
      createBusinessNotification({
        recipientBusiness: cancelledOrder.buyerBusiness,
        type: "order_update",
        title: "Order cancelled",
        body: "Your order is cancelled and reserved stock has been released.",
        link: "/app/orders"
      })
    ]);
    return populateOrder(cancelledOrder);
  }

  if (order.sellerBusiness.toString() !== business._id.toString()) {
    throw new AppError(403, "Only the selling business can update this order.", "forbidden");
  }
  if (order.status === "delivered" && targetStatus === "delivered" && !order.inventoryConsumedAt) {
    await finalizeDeliveredStock(order);
    return populateOrder(order);
  }

  const expectedStatus = nextSellerStatus(order.status);
  if (targetStatus !== expectedStatus) {
    throw new AppError(
      409,
      "That update isn't available yet. Please follow the order steps in sequence.",
      "invalid_order_transition"
    );
  }

  const updatedOrder = await Order.findOneAndUpdate(
    { _id: order._id, sellerBusiness: business._id, status: order.status },
    {
      $set: { status: targetStatus },
      $push: { statusHistory: { status: targetStatus, changedBy: userId } }
    },
    { new: true, runValidators: true }
  );
  if (!updatedOrder) {
    throw new AppError(409, "This order has just changed. Refresh and try again.", "order_changed");
  }
  if (targetStatus === "delivered") {
    await finalizeDeliveredStock(updatedOrder);
    await shipmentService.markOrderDelivered(updatedOrder._id);
  } else if (targetStatus === "dispatched") {
    await shipmentService.createForDispatchedOrder(updatedOrder);
  }
  const statusLabels = {
    accepted: "confirmed",
    packed: "packed",
    dispatched: "on the way",
    delivered: "delivered"
  };
  await Promise.all([
    createBusinessNotification({
      recipientBusiness: updatedOrder.buyerBusiness,
      type: "order_update",
      title: "Your order has an update",
      body: `The seller marked your order ${statusLabels[targetStatus]}.`,
      link: targetStatus === "dispatched" ? "/app/tracking" : "/app/orders"
    }),
    createBusinessNotification({
      recipientBusiness: updatedOrder.sellerBusiness,
      type: "order_update",
      title: "Order update saved",
      body: `This order is now ${statusLabels[targetStatus]}.`,
      link: "/app/orders"
    })
  ]);
  return populateOrder(updatedOrder);
}

module.exports = {
  createOrder,
  createOrderFromQuote,
  listMyOrders,
  nextSellerStatus,
  orderView,
  updateOrderStatus
};
