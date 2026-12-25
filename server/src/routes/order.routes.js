const express = require("express");
const controller = require("../controllers/order.controller");
const { authenticate } = require("../middleware/auth");
const { allowRoles } = require("../middleware/role");
const { validate, validateParams } = require("../middleware/validate");
const { asyncHandler } = require("../utils/asyncHandler");
const { orderCreateSchema, orderStatusSchema } = require("../utils/catalogSchemas");
const { orderIdParamsSchema } = require("../utils/productQuerySchemas");
const { disputeSchema, resolveDisputeSchema, reviewSchema } = require("../utils/reputationSchemas");

const router = express.Router();
const businessRoles = allowRoles("supplier", "dealer", "retailer");
const buyerRoles = allowRoles("dealer", "retailer");

router.get("/", authenticate, businessRoles, asyncHandler(controller.listMyOrders));
router.post(
  "/",
  authenticate,
  buyerRoles,
  validate(orderCreateSchema),
  asyncHandler(controller.createOrder)
);
router.patch(
  "/:orderId/status",
  authenticate,
  businessRoles,
  validateParams(orderIdParamsSchema),
  validate(orderStatusSchema),
  asyncHandler(controller.updateOrderStatus)
);
router.post(
  "/:orderId/reviews",
  authenticate,
  businessRoles,
  validateParams(orderIdParamsSchema),
  validate(reviewSchema),
  asyncHandler(controller.createReview)
);
router.post(
  "/:orderId/disputes",
  authenticate,
  businessRoles,
  validateParams(orderIdParamsSchema),
  validate(disputeSchema),
  asyncHandler(controller.openDispute)
);
router.patch(
  "/:orderId/disputes/resolve",
  authenticate,
  businessRoles,
  validateParams(orderIdParamsSchema),
  validate(resolveDisputeSchema),
  asyncHandler(controller.resolveDispute)
);

module.exports = router;
