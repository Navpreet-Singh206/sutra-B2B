const express = require("express");
const controller = require("../controllers/business.controller");
const { authenticate } = require("../middleware/auth");
const { allowRoles } = require("../middleware/role");
const { validate, validateParams } = require("../middleware/validate");
const { asyncHandler } = require("../utils/asyncHandler");
const { businessUpdateSchema } = require("../utils/authSchemas");
const { businessIdParamsSchema } = require("../utils/reputationSchemas");

const router = express.Router();
const businessRoles = allowRoles("supplier", "dealer", "retailer");

router.get("/me", authenticate, businessRoles, asyncHandler(controller.getMyBusiness));
router.get(
  "/:businessId/reputation",
  authenticate,
  businessRoles,
  validateParams(businessIdParamsSchema),
  asyncHandler(controller.getBusinessReputation)
);
router.patch(
  "/me",
  authenticate,
  businessRoles,
  validate(businessUpdateSchema),
  asyncHandler(controller.updateMyBusiness)
);

module.exports = router;
