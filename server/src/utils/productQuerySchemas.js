const { z } = require("zod");
const { productCategories } = require("./catalogSchemas");

const productQuerySchema = z
  .object({
    category: z.enum(productCategories).optional(),
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50)
  })
  .strict();

const inventoryQuerySchema = z
  .object({
    lowStockOnly: z
      .enum(["true", "false"])
      .optional()
      .transform((value) => value === "true")
  })
  .strict();

const objectIdParamsSchema = z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }).strict();
const orderIdParamsSchema = z
  .object({ orderId: z.string().regex(/^[a-f\d]{24}$/i) })
  .strict();

module.exports = { inventoryQuerySchema, objectIdParamsSchema, orderIdParamsSchema, productQuerySchema };
