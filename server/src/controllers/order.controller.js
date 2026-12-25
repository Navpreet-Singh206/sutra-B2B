const orderService = require("../services/order.service");
const reputationService = require("../services/reputation.service");

async function listMyOrders(request, response) {
  const orders = await orderService.listMyOrders(request.auth.userId);
  response.status(200).json({ orders });
}

async function createOrder(request, response) {
  const order = await orderService.createOrder(
    request.auth.userId,
    request.validatedBody.items
  );
  response.status(201).json({ order });
}

async function updateOrderStatus(request, response) {
  const order = await orderService.updateOrderStatus(
    request.auth.userId,
    request.validatedParams.orderId,
    request.validatedBody.status
  );
  response.status(200).json({ order });
}

async function createReview(request, response) {
  const review = await reputationService.createOrderReview(
    request.auth.userId,
    request.validatedParams.orderId,
    request.validatedBody
  );
  response.status(201).json({ review });
}

async function openDispute(request, response) {
  const dispute = await reputationService.openOrderDispute(
    request.auth.userId,
    request.validatedParams.orderId,
    request.validatedBody
  );
  response.status(201).json({ dispute });
}

async function resolveDispute(request, response) {
  const dispute = await reputationService.resolveOrderDispute(
    request.auth.userId,
    request.validatedParams.orderId,
    request.validatedBody.resolution
  );
  response.status(200).json({ dispute });
}

module.exports = {
  createOrder,
  createReview,
  listMyOrders,
  openDispute,
  resolveDispute,
  updateOrderStatus
};
