const { z } = require("zod");

const businessIdParamsSchema = z
  .object({ businessId: z.string().regex(/^[a-f\d]{24}$/i).transform((value) => value.toLowerCase()) })
  .strict();
const orderIdParamsSchema = z
  .object({ orderId: z.string().regex(/^[a-f\d]{24}$/i).transform((value) => value.toLowerCase()) })
  .strict();
const reviewSchema = z
  .object({
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(500).optional().default("")
  })
  .strict();
const disputeSchema = z
  .object({ reason: z.string().trim().min(10).max(1000) })
  .strict();
const resolveDisputeSchema = z
  .object({ resolution: z.string().trim().min(3).max(1000) })
  .strict();

module.exports = {
  businessIdParamsSchema,
  disputeSchema,
  orderIdParamsSchema,
  resolveDisputeSchema,
  reviewSchema
};
