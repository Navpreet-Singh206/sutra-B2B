const express = require("express");
const controller = require("../controllers/auth.controller");
const { authenticate } = require("../middleware/auth");
const { loginLimiter, otpLimiter, otpVerifyLimiter } = require("../middleware/rateLimit");
const { validate } = require("../middleware/validate");
const { asyncHandler } = require("../utils/asyncHandler");
const {
  loginSchema,
  otpSendSchema,
  otpVerifySchema,
  ownOtpVerifySchema,
  registerSchema
} = require("../utils/authSchemas");

const router = express.Router();

router.post("/register", loginLimiter, validate(registerSchema), asyncHandler(controller.register));
router.post("/login", loginLimiter, validate(loginSchema), asyncHandler(controller.login));
router.post("/otp/send", otpLimiter, validate(otpSendSchema), asyncHandler(controller.sendOtp));
router.post("/otp/verify", otpVerifyLimiter, validate(otpVerifySchema), asyncHandler(controller.verifyOtp));
router.post("/refresh", asyncHandler(controller.refresh));
router.post("/logout", asyncHandler(controller.logout));
router.get("/me", authenticate, asyncHandler(controller.me));
router.post(
  "/phone/otp/send",
  authenticate,
  otpLimiter,
  asyncHandler(controller.sendOwnPhoneOtp)
);
router.post(
  "/phone/otp/verify",
  authenticate,
  otpVerifyLimiter,
  validate(ownOtpVerifySchema),
  asyncHandler(controller.verifyOwnPhoneOtp)
);

module.exports = router;
