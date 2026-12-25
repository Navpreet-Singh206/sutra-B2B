const { z } = require("zod");

const notificationIdParamsSchema = z
  .object({ notificationId: z.string().regex(/^[a-f\d]{24}$/i).transform((value) => value.toLowerCase()) })
  .strict();

module.exports = { notificationIdParamsSchema };
