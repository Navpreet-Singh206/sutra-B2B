const express = require("express");
const controller = require("../controllers/shipment.controller");
const { authenticate } = require("../middleware/auth");
const { allowRoles } = require("../middleware/role");
const { validate, validateParams } = require("../middleware/validate");
const { asyncHandler } = require("../utils/asyncHandler");
const {
  assignDriverSchema,
  locationUpdateSchema,
  shipmentIdParamsSchema
} = require("../utils/trackingSchemas");

const router = express.Router();
router.get(
  "/drivers",
  authenticate,
  allowRoles("supplier", "dealer"),
  asyncHandler(controller.listDrivers)
);
router.get("/", authenticate, allowRoles("supplier", "dealer", "retailer", "driver"), asyncHandler(controller.listMyShipments));
router.get(
  "/:shipmentId",
  authenticate,
  allowRoles("supplier", "dealer", "retailer", "driver"),
  validateParams(shipmentIdParamsSchema),
  asyncHandler(controller.getShipment)
);
router.patch(
  "/:shipmentId/driver",
  authenticate,
  allowRoles("supplier", "dealer"),
  validateParams(shipmentIdParamsSchema),
  validate(assignDriverSchema),
  asyncHandler(controller.assignDriver)
);
router.patch(
  "/:shipmentId/location",
  authenticate,
  allowRoles("driver"),
  validateParams(shipmentIdParamsSchema),
  validate(locationUpdateSchema),
  asyncHandler(controller.updateLocation)
);

module.exports = router;
