const express = require("express");
const controller = require("../controllers/quote.controller");
const { authenticate } = require("../middleware/auth");
const { allowRoles } = require("../middleware/role");
const { validate, validateParams } = require("../middleware/validate");
const { asyncHandler } = require("../utils/asyncHandler");
const {
  acceptQuoteParamsSchema,
  createQuoteSchema,
  createRfqSchema,
  quoteRequestParamsSchema
} = require("../utils/catalogSchemas");

const router = express.Router();
const buyerRoles = allowRoles("dealer", "retailer");
const supplierRoles = allowRoles("supplier", "dealer");

router.post(
  "/requests",
  authenticate,
  buyerRoles,
  validate(createRfqSchema),
  asyncHandler(controller.createRequest)
);
router.get("/requests/mine", authenticate, buyerRoles, asyncHandler(controller.listMyRequests));
router.get(
  "/requests/marketplace",
  authenticate,
  supplierRoles,
  asyncHandler(controller.listMarketplaceRequests)
);
router.get(
  "/requests/:requestId/quotes",
  authenticate,
  buyerRoles,
  validateParams(quoteRequestParamsSchema),
  asyncHandler(controller.listQuotes)
);
router.post(
  "/requests/:requestId/quotes",
  authenticate,
  supplierRoles,
  validateParams(quoteRequestParamsSchema),
  validate(createQuoteSchema),
  asyncHandler(controller.submitQuote)
);
router.post(
  "/requests/:requestId/quotes/:quoteId/accept",
  authenticate,
  buyerRoles,
  validateParams(acceptQuoteParamsSchema),
  asyncHandler(controller.acceptQuote)
);

module.exports = router;
