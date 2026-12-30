const { z } = require("zod");

function normalizePhone(value) {
  const compact = value.replace(/[\s()-]/g, "");
  if (/^[6-9]\d{9}$/.test(compact)) {
    return `+91${compact}`;
  }
  if (/^\+?[1-9]\d{7,14}$/.test(compact)) {
    return `+${compact.replace(/^\+/, "")}`;
  }
  return compact;
}

const phoneSchema = z
  .string()
  .trim()
  .transform(normalizePhone)
  .pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, "Enter a valid phone number with country code."));

const emailSchema = z
  .string()
  .trim()
  .email("Enter a valid email address.")
  .max(254)
  .transform((value) => value.toLowerCase());
const passwordSchema = z
  .string()
  .min(8)
  .max(128)
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Password must be 72 bytes or fewer.");

const optionalText = (maxLength) =>
  z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    z.string().trim().max(maxLength).optional()
  );

const locationSchema = z
  .object({
    type: z.literal("Point"),
    coordinates: z.tuple([
      z.number().min(-180).max(180),
      z.number().min(-90).max(90)
    ])
  })
  .strict();

const businessRegistrationSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    legalName: optionalText(160),
    tradeName: optionalText(160),
    role: z.enum(["supplier", "dealer", "retailer"]),
    gstin: optionalText(15).transform((value) => value?.toUpperCase()),
    address: z
      .object({
        line1: z.string().trim().min(2).max(200),
        city: z.string().trim().min(2).max(100),
        state: z.string().trim().min(2).max(100),
        pincode: z.string().trim().min(2).max(12)
      })
      .strict(),
    location: locationSchema.optional()
  })
  .strict();

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100),
    email: emailSchema,
    phone: phoneSchema,
    password: passwordSchema,
    role: z.literal("driver").optional(),
    business: businessRegistrationSchema.optional()
  })
  .strict()
  .superRefine((input, context) => {
    if ((!input.business && input.role !== "driver") || (input.business && input.role)) {
      context.addIssue({
        code: "custom",
        path: ["business"],
        message: "Create a business account or choose the driver account type."
      });
    }
  });

const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1).max(128).refine(
      (value) => Buffer.byteLength(value, "utf8") <= 72,
      "Password must be 72 bytes or fewer."
    )
  })
  .strict();

const otpSendSchema = z.object({ phone: phoneSchema }).strict();
const otpVerifySchema = z
  .object({
    phone: phoneSchema,
    otp: z.string().trim().regex(/^\d{4,8}$/, "Enter the code from your text message.")
  })
  .strict();
const emailConfirmationSchema = z.object({ token: z.string().trim().min(20).max(200) }).strict();
const emailResendSchema = z.object({ email: emailSchema }).strict();
const passwordResetRequestSchema = z.object({ email: emailSchema }).strict();
const passwordResetSchema = z
  .object({
    token: z.string().trim().min(20).max(200),
    password: passwordSchema
  })
  .strict();
const ownOtpVerifySchema = z
  .object({
    otp: z.string().trim().regex(/^\d{4,8}$/, "Enter the code from your text message.")
  })
  .strict();

const businessUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    legalName: optionalText(160),
    tradeName: optionalText(160),
    gstin: optionalText(15).transform((value) => value?.toUpperCase()),
    address: z
      .object({
        line1: z.string().trim().min(2).max(200).optional(),
        city: z.string().trim().min(2).max(100).optional(),
        state: z.string().trim().min(2).max(100).optional(),
        pincode: z.string().trim().min(2).max(12).optional()
      })
      .strict()
      .optional(),
    location: z.union([locationSchema, z.null()]).optional()
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Add at least one profile change.");

module.exports = {
  businessUpdateSchema,
  emailConfirmationSchema,
  emailResendSchema,
  loginSchema,
  otpSendSchema,
  otpVerifySchema,
  ownOtpVerifySchema,
  passwordResetRequestSchema,
  passwordResetSchema,
  registerSchema
};
