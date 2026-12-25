const express = require("express");
const controller = require("../controllers/product.controller");
const { authenticate } = require("../middleware/auth");
const { allowRoles } = require("../middleware/role");
const { validate, validateParams, validateQuery } = require("../middleware/validate");
const { asyncHandler } = require("../utils/asyncHandler");
const { createProductSchema, updateProductSchema } = require("../utils/catalogSchemas");
const {
  inventoryQuerySchema,
  objectIdParamsSchema,
  productQuerySchema
} = require("../utils/productQuerySchemas");

const router = express.Router();
const businessRoles = allowRoles("supplier", "dealer", "retailer");
const sellerRoles = allowRoles("supplier", "dealer");

router.get(
  "/",
  authenticate,
  businessRoles,
  validateQuery(productQuerySchema),
  asyncHandler(controller.listMarketplace)
);
router.get(
  "/mine",
  authenticate,
  sellerRoles,
  validateQuery(inventoryQuerySchema),
  asyncHandler(controller.listInventory)
);
router.post(
  "/",
  authenticate,
  sellerRoles,
  validate(createProductSchema),
  asyncHandler(controller.createProduct)
);
router.patch(
  "/:id",
  authenticate,
  sellerRoles,
  validateParams(objectIdParamsSchema),
  validate(updateProductSchema),
  asyncHandler(controller.updateProduct)
);
router.delete(
  "/:id",
  authenticate,
  sellerRoles,
  validateParams(objectIdParamsSchema),
  asyncHandler(controller.archiveProduct)
);
router.post(
  "/:id/restore",
  authenticate,
  sellerRoles,
  validateParams(objectIdParamsSchema),
  asyncHandler(controller.restoreProduct)
);

module.exports = router;
