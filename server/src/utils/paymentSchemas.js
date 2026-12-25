const { z } = require("zod");

const orderIdParamsSchema = z
  .object({ orderId: z.string().regex(/^[a-f\d]{24}$/i).transform((value) => value.toLowerCase()) })
  .strict();
const paymentIdParamsSchema = z
  .object({ paymentId: z.string().regex(/^[a-f\d]{24}$/i).transform((value) => value.toLowerCase()) })
  .strict();
const recordPaymentSchema = z
  .object({
    amountInRupees: z
      .number()
      .positive()
      .max(1_000_000)
      .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 0.000001, {
        message: "Enter an amount with no more than two decimal places."
      }),
    method: z.enum(["cash", "bank_transfer", "upi", "other"]),
    note: z.string().trim().max(200).optional().default("")
  })
  .strict();

module.exports = { orderIdParamsSchema, paymentIdParamsSchema, recordPaymentSchema };
