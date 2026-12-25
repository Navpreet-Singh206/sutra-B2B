const rateLimit = require("express-rate-limit");

function createRateLimiter(limit, message) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler(_request, response) {
      response.status(429).json({
        error: {
          code: "rate_limit_exceeded",
          message
        }
      });
    }
  });
}

const loginLimiter = createRateLimiter(10, "Too many sign-in attempts. Please wait and try again.");
const otpLimiter = createRateLimiter(5, "Too many code requests. Please wait and try again.");
const otpVerifyLimiter = createRateLimiter(10, "Too many code attempts. Please wait and try again.");

module.exports = { loginLimiter, otpLimiter, otpVerifyLimiter };
