const { z } = require("zod");

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i).transform((value) => value.toLowerCase());
const pointSchema = z
  .object({
    coordinates: z.tuple([
      z.number().finite().min(-180).max(180),
      z.number().finite().min(-90).max(90)
    ])
  })
  .strict();

const locationUpdateSchema = z.object({ location: pointSchema }).strict();
const assignDriverSchema = z.object({ driverId: objectIdSchema }).strict();
const shipmentIdParamsSchema = z.object({ shipmentId: objectIdSchema }).strict();

module.exports = {
  assignDriverSchema,
  locationUpdateSchema,
  shipmentIdParamsSchema
};
