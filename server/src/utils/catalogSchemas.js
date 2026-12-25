const { z } = require("zod");

const productCategories = ["groceries", "household_supplies"];
const productUnits = ["crate", "dozen", "litre"];

const quantitySchema = z.number().positive().max(100000);
const moneySchema = z
  .number()
  .positive()
  .max(1000000)
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 0.000001, {
    message: "Enter a price with no more than two decimal places."
  });

const createProductSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    description: z.string().trim().max(1000).optional().default(""),
    category: z.enum(productCategories),
    unit: z.enum(productUnits),
    priceInRupees: moneySchema,
    stockQuantity: z.number().min(0).max(100000),
    reorderThreshold: z.number().min(0).max(100000)
  })
  .strict()
  .superRefine((product, context) => {
    if (product.unit !== "litre") {
      for (const field of ["stockQuantity", "reorderThreshold"]) {
        if (!Number.isInteger(product[field])) {
          context.addIssue({
            code: "custom",
            path: [field],
            message: `${product.unit} quantities must be whole numbers.`
          });
        }
      }
    }
  });

const updateProductSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().max(1000).optional(),
    category: z.enum(productCategories).optional(),
    unit: z.enum(productUnits).optional(),
    priceInRupees: moneySchema.optional(),
    stockQuantity: z.number().min(0).max(100000).optional(),
    reorderThreshold: z.number().min(0).max(100000).optional()
  })
  .strict()
  .refine((updates) => Object.keys(updates).length > 0, "Add at least one product change.");

const orderCreateSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            productId: z
              .string()
              .regex(/^[a-f\d]{24}$/i)
              .transform((value) => value.toLowerCase()),
            quantity: quantitySchema
          })
          .strict()
      )
      .min(1)
      .max(50)
  })
  .strict()
  .superRefine((order, context) => {
    const ids = order.items.map((item) => item.productId);
    if (new Set(ids).size !== ids.length) {
      context.addIssue({
        code: "custom",
        path: ["items"],
        message: "Add each product only once."
      });
    }
  });

const orderStatusSchema = z
  .object({
    status: z.enum(["accepted", "packed", "dispatched", "delivered", "cancelled"])
  })
  .strict();

const createRfqSchema = z
  .object({
    title: z.string().trim().min(2).max(160),
    description: z.string().trim().max(1000).optional().default(""),
    category: z.enum(productCategories),
    unit: z.enum(productUnits),
    quantity: quantitySchema,
    requiredBy: z.string().datetime().optional()
  })
  .strict()
  .superRefine((request, context) => {
    if (request.unit !== "litre" && !Number.isInteger(request.quantity)) {
      context.addIssue({
        code: "custom",
        path: ["quantity"],
        message: `${request.unit} quantities must be whole numbers.`
      });
    }
  });

const createQuoteSchema = z
  .object({
    productId: z.string().regex(/^[a-f\d]{24}$/i).transform((value) => value.toLowerCase()),
    unitPriceInRupees: moneySchema,
    deliveryDays: z.number().int().min(1).max(30),
    message: z.string().trim().max(500).optional().default("")
  })
  .strict();

const quoteRequestParamsSchema = z
  .object({ requestId: z.string().regex(/^[a-f\d]{24}$/i).transform((value) => value.toLowerCase()) })
  .strict();

const acceptQuoteParamsSchema = z
  .object({
    requestId: z.string().regex(/^[a-f\d]{24}$/i).transform((value) => value.toLowerCase()),
    quoteId: z.string().regex(/^[a-f\d]{24}$/i).transform((value) => value.toLowerCase())
  })
  .strict();

module.exports = {
  acceptQuoteParamsSchema,
  createProductSchema,
  createQuoteSchema,
  createRfqSchema,
  orderCreateSchema,
  orderStatusSchema,
  productCategories,
  productUnits,
  quoteRequestParamsSchema,
  updateProductSchema
};
