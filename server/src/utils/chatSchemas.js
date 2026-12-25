const { z } = require("zod");

const orderIdParamsSchema = z
  .object({ orderId: z.string().regex(/^[a-f\d]{24}$/i).transform((value) => value.toLowerCase()) })
  .strict();

const chatMessageSchema = z
  .object({ text: z.string().trim().min(1).max(1000) })
  .strict();

module.exports = { chatMessageSchema, orderIdParamsSchema };
