const express = require("express");
const controller = require("../controllers/payment.controller");
const { authenticate } = require("../middleware/auth");
const { allowRoles } = require("../middleware/role");
const { validate, validateParams } = require("../middleware/validate");
const { asyncHandler } = require("../utils/asyncHandler");
const {
  orderIdParamsSchema,
  paymentIdParamsSchema,
  recordPaymentSchema
} = require("../utils/paymentSchemas");

const router = express.Router();
const businessRoles = allowRoles("supplier", "dealer", "retailer");

router.get("/", authenticate, businessRoles, asyncHandler(controller.listLedger));
router.post(
  "/orders/:orderId",
  authenticate,
  allowRoles("dealer", "retailer"),
  validateParams(orderIdParamsSchema),
  validate(recordPaymentSchema),
  asyncHandler(controller.recordPayment)
);
router.patch(
  "/:paymentId/receive",
  authenticate,
  allowRoles("supplier", "dealer"),
  validateParams(paymentIdParamsSchema),
  asyncHandler(controller.acknowledgePayment)
);

module.exports = router;
