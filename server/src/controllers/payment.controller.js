const paymentService = require("../services/payment.service");

async function listLedger(request, response) {
  const entries = await paymentService.listMyLedger(request.auth.userId);
  response.status(200).json({ entries });
}

async function recordPayment(request, response) {
  const payment = await paymentService.recordPayment(
    request.auth.userId,
    request.validatedParams.orderId,
    request.validatedBody
  );
  response.status(201).json({ payment });
}

async function acknowledgePayment(request, response) {
  const payment = await paymentService.acknowledgePayment(
    request.auth.userId,
    request.validatedParams.paymentId
  );
  response.status(200).json({ payment });
}

module.exports = { acknowledgePayment, listLedger, recordPayment };
