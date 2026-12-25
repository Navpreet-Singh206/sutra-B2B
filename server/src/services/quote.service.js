const { Business } = require("../models/Business");
const { Order } = require("../models/Order");
const { Product } = require("../models/Product");
const { Quote } = require("../models/Quote");
const { RequestForQuote } = require("../models/RequestForQuote");
const { AppError } = require("../utils/AppError");
const orderService = require("./order.service");
const { createNotificationsBestEffort } = require("./notification.service");

async function findBusiness(userId) {
  const business = await Business.findOne({ owner: userId });
  if (!business) {
    throw new AppError(404, "We could not find a business profile for your account.", "business_not_found");
  }
  return business;
}

async function expireRequests() {
  await RequestForQuote.updateMany(
    { status: "open", expiresAt: { $lte: new Date() } },
    { $set: { status: "expired" } }
  );
}

function requestView(request) {
  return {
    id: request._id.toString(),
    title: request.title,
    description: request.description,
    category: request.category,
    unit: request.unit,
    quantity: request.quantity,
    requiredBy: request.requiredBy,
    expiresAt: request.expiresAt,
    status: request.status,
    buyerBusiness: {
      id: request.buyerBusiness._id.toString(),
      name: request.buyerBusiness.name,
      city: request.buyerBusiness.address?.city || ""
    },
    createdAt: request.createdAt,
    quoteCount: request.quoteCount,
    myQuote: request.myQuote || null,
    orderId: request.order?._id
      ? request.order._id.toString()
      : request.order?.toString() || null
  };
}

function quoteView(quote) {
  return {
    id: quote._id.toString(),
    product: {
      id: quote.product._id.toString(),
      name: quote.product.name
    },
    supplierBusiness: {
      id: quote.supplierBusiness._id.toString(),
      name: quote.supplierBusiness.name
    },
    unitPriceInRupees: quote.unitPricePaise / 100,
    deliveryDays: quote.deliveryDays,
    message: quote.message,
    status: quote.status,
    createdAt: quote.createdAt
  };
}

async function createRequest(userId, input) {
  const buyerBusiness = await findBusiness(userId);
  const request = await RequestForQuote.create({
    buyerBusiness: buyerBusiness._id,
    ...input,
    requiredBy: input.requiredBy ? new Date(input.requiredBy) : null,
    expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
  });
  await request.populate("buyerBusiness", "name address");
  return requestView(request);
}

async function listMyRequests(userId) {
  await expireRequests();
  const buyerBusiness = await findBusiness(userId);
  const requests = await RequestForQuote.find({ buyerBusiness: buyerBusiness._id })
    .populate("buyerBusiness", "name address")
    .populate("order", "_id")
    .sort({ createdAt: -1 })
    .limit(100);
  const counts = await Quote.aggregate([
    { $match: { request: { $in: requests.map((request) => request._id) } } },
    { $group: { _id: "$request", count: { $sum: 1 } } }
  ]);
  const countByRequest = new Map(counts.map((entry) => [entry._id.toString(), entry.count]));
  return requests.map((request) => {
    request.quoteCount = countByRequest.get(request._id.toString()) || 0;
    return requestView(request);
  });
}

async function listMarketplaceRequests(userId) {
  await expireRequests();
  const supplierBusiness = await findBusiness(userId);
  const requests = await RequestForQuote.find({
    buyerBusiness: { $ne: supplierBusiness._id },
    status: "open",
    expiresAt: { $gt: new Date() }
  })
    .populate("buyerBusiness", "name address")
    .sort({ createdAt: -1 })
    .limit(100);
  const ownQuotes = await Quote.find({
    supplierBusiness: supplierBusiness._id,
    request: { $in: requests.map((request) => request._id) }
  }).select("request status");
  const quoteByRequest = new Map(
    ownQuotes.map((quote) => [quote.request.toString(), { id: quote._id.toString(), status: quote.status }])
  );
  return requests.map((request) => {
    request.myQuote = quoteByRequest.get(request._id.toString()) || null;
    return requestView(request);
  });
}

async function submitQuote(userId, requestId, input) {
  const supplierBusiness = await findBusiness(userId);
  const request = await RequestForQuote.findOne({
    _id: requestId,
    status: "open",
    expiresAt: { $gt: new Date() }
  });
  if (!request) {
    throw new AppError(404, "This request is closed or has expired.", "rfq_closed");
  }
  if (request.buyerBusiness.toString() === supplierBusiness._id.toString()) {
    throw new AppError(400, "You can't quote on your own request.", "own_rfq");
  }
  const product = await Product.findOne({
    _id: input.productId,
    sellerBusiness: supplierBusiness._id,
    isActive: true
  });
  if (!product || product.category !== request.category || product.unit !== request.unit) {
    throw new AppError(
      400,
      "Choose an active product from your inventory with the same category and unit.",
      "product_mismatch"
    );
  }
  if (product.stockQuantity < request.quantity) {
    throw new AppError(409, "There isn't enough stock to quote this quantity.", "insufficient_stock");
  }
  const quote = await Quote.create({
    request: request._id,
    supplierBusiness: supplierBusiness._id,
    product: product._id,
    unitPricePaise: Math.round(input.unitPriceInRupees * 100),
    deliveryDays: input.deliveryDays,
    message: input.message
  });
  await quote.populate([
    { path: "product", select: "name" },
    { path: "supplierBusiness", select: "name" }
  ]);
  await createNotificationsBestEffort([{
    recipientBusiness: request.buyerBusiness,
    type: "new_quote",
    title: "A supplier sent an offer",
    body: `${supplierBusiness.name} replied to your request for ${request.title}.`,
    link: "/app/quotes"
  }]);
  return quoteView(quote);
}

async function listQuotesForBuyer(userId, requestId) {
  const buyerBusiness = await findBusiness(userId);
  const request = await RequestForQuote.findOne({
    _id: requestId,
    buyerBusiness: buyerBusiness._id
  }).populate("buyerBusiness", "name address");
  if (!request) {
    throw new AppError(404, "We couldn't find that request.", "rfq_not_found");
  }
  const quotes = await Quote.find({ request: request._id })
    .populate("product", "name")
    .populate("supplierBusiness", "name")
    .sort({ unitPricePaise: 1, deliveryDays: 1 });
  return { request: requestView(request), quotes: quotes.map(quoteView) };
}

async function acceptQuote(userId, requestId, quoteId) {
  const buyerBusiness = await findBusiness(userId);
  let request = await RequestForQuote.findOne({
    _id: requestId,
    buyerBusiness: buyerBusiness._id
  });
  if (!request) {
    throw new AppError(404, "We couldn't find that request.", "rfq_not_found");
  }
  const quote = await Quote.findOne({ _id: quoteId, request: request._id });
  if (!quote) {
    throw new AppError(404, "We couldn't find that quote.", "quote_not_found");
  }
  if (
    (request.status === "open" && quote.status !== "submitted") ||
    (request.status === "accepted" &&
      request.acceptedQuote?.toString() === quote._id.toString() &&
      quote.status !== "submitted" &&
      quote.status !== "accepted")
  ) {
    throw new AppError(409, "This quote is no longer available.", "quote_closed");
  }

  if (request.status === "open" && request.expiresAt <= new Date()) {
    request.status = "expired";
    await request.save();
    throw new AppError(409, "This request has expired.", "rfq_expired");
  }
  if (request.status === "open") {
    const claimed = await RequestForQuote.findOneAndUpdate(
      { _id: request._id, buyerBusiness: buyerBusiness._id, status: "open", expiresAt: { $gt: new Date() } },
      { $set: { status: "accepted", acceptedQuote: quote._id } },
      { new: true }
    );
    if (!claimed) {
      throw new AppError(409, "This request has just changed. Refresh and try again.", "rfq_changed");
    }
    request = claimed;
  } else if (
    request.status !== "accepted" ||
    request.acceptedQuote?.toString() !== quote._id.toString()
  ) {
    throw new AppError(409, "This request is no longer open for quotes.", "rfq_closed");
  }

  let order = await Order.findOne({ sourceQuote: quote._id });
  try {
    if (!order) {
      const acceptedQuote = await Quote.findOneAndUpdate(
        { _id: quote._id, status: "submitted" },
        { $set: { status: "accepted" } },
        { new: true }
      );
      if (!acceptedQuote && quote.status !== "accepted") {
        const latestQuote = await Quote.findById(quote._id);
        if (latestQuote?.status !== "accepted") {
          throw new AppError(409, "This quote has just changed. Refresh and try again.", "quote_changed");
        }
      }
      const requestProduct = await Product.findOne({
        _id: quote.product,
        sellerBusiness: quote.supplierBusiness,
        isActive: true
      });
      if (!requestProduct) {
        throw new AppError(409, "That product is no longer available. Ask for a new quote.", "product_not_available");
      }
      const orderResult = await orderService.createOrderFromQuote(userId, {
        productId: quote.product.toString(),
        quantity: request.quantity,
        unitPricePaise: quote.unitPricePaise,
        quoteId: quote._id
      });
      order = await Order.findById(orderResult.id);
    }
    if (!order) {
      throw new AppError(500, "We couldn't finish this order. Please try again.", "order_creation_failed");
    }
    request.order = order._id;
    await request.save();
    await Quote.updateMany(
      { request: request._id, _id: { $ne: quote._id }, status: "submitted" },
      { $set: { status: "declined" } }
    );
    await createNotificationsBestEffort([{
      recipientBusiness: quote.supplierBusiness,
      type: "quote_accepted",
      title: "Your offer was accepted",
      body: "The buyer accepted your offer and a new order is ready.",
      link: "/app/orders"
    }]);
    await order.populate([
      { path: "buyerBusiness", select: "name" },
      { path: "sellerBusiness", select: "name" },
      { path: "statusHistory.changedBy", select: "fullName" }
    ]);
    return {
      request: requestView(await request.populate("buyerBusiness", "name address")),
      order: orderService.orderView(order)
    };
  } catch (error) {
    const persistedOrder = await Order.findOne({ sourceQuote: quote._id });
    if (!persistedOrder) {
      await Promise.all([
        Quote.updateOne({ _id: quote._id, status: "accepted" }, { $set: { status: "submitted" } }),
        RequestForQuote.updateOne(
          { _id: request._id, status: "accepted", acceptedQuote: quote._id },
          { $set: { status: "open", acceptedQuote: null, order: null } }
        )
      ]);
    }
    throw error;
  }
}

module.exports = {
  acceptQuote,
  createRequest,
  listMarketplaceRequests,
  listMyRequests,
  listQuotesForBuyer,
  submitQuote
};
