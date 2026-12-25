const express = require("express");
const controller = require("../controllers/chat.controller");
const { authenticate } = require("../middleware/auth");
const { allowRoles } = require("../middleware/role");
const { validate, validateParams } = require("../middleware/validate");
const { asyncHandler } = require("../utils/asyncHandler");
const { chatMessageSchema, orderIdParamsSchema } = require("../utils/chatSchemas");

const router = express.Router();
const businessRoles = allowRoles("supplier", "dealer", "retailer");

router.get(
  "/orders/:orderId/messages",
  authenticate,
  businessRoles,
  validateParams(orderIdParamsSchema),
  asyncHandler(controller.listMessages)
);
router.post(
  "/orders/:orderId/messages",
  authenticate,
  businessRoles,
  validateParams(orderIdParamsSchema),
  validate(chatMessageSchema),
  asyncHandler(controller.sendMessage)
);

module.exports = router;
