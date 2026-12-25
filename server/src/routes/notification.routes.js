const express = require("express");
const controller = require("../controllers/notification.controller");
const { authenticate } = require("../middleware/auth");
const { allowRoles } = require("../middleware/role");
const { validateParams } = require("../middleware/validate");
const { asyncHandler } = require("../utils/asyncHandler");
const { notificationIdParamsSchema } = require("../utils/notificationSchemas");

const router = express.Router();
const businessRoles = allowRoles("supplier", "dealer", "retailer");

router.get("/", authenticate, businessRoles, asyncHandler(controller.listMyNotifications));
router.patch(
  "/:notificationId/read",
  authenticate,
  businessRoles,
  validateParams(notificationIdParamsSchema),
  asyncHandler(controller.markRead)
);

module.exports = router;
