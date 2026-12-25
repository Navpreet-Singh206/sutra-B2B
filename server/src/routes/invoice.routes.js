const express = require("express");
const controller = require("../controllers/invoice.controller");
const { authenticate } = require("../middleware/auth");
const { allowRoles } = require("../middleware/role");
const { validateParams } = require("../middleware/validate");
const { asyncHandler } = require("../utils/asyncHandler");
const { orderIdParamsSchema } = require("../utils/paymentSchemas");

const router = express.Router();

router.get(
  "/:orderId",
  authenticate,
  allowRoles("supplier", "dealer", "retailer"),
  validateParams(orderIdParamsSchema),
  asyncHandler(controller.downloadInvoice)
);

module.exports = router;
