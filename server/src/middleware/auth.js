const jwt = require("jsonwebtoken");
const { ACCESS_TOKEN_SECRET } = require("../config/env");
const { AppError } = require("../utils/AppError");

function authenticate(request, _response, next) {
  const authorization = request.get("authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);

  if (!match) {
    return next(new AppError(401, "Please sign in to continue.", "unauthorized"));
  }

  if (ACCESS_TOKEN_SECRET.length < 32) {
    return next(new AppError(503, "Sign-in is not configured yet.", "auth_not_configured"));
  }

  try {
    const payload = jwt.verify(match[1], ACCESS_TOKEN_SECRET, { issuer: "sutra" });
    if (
      typeof payload === "string" ||
      payload.type !== "access" ||
      typeof payload.sub !== "string" ||
      typeof payload.role !== "string"
    ) {
      throw new AppError(401, "Your sign-in has expired. Please sign in again.", "invalid_token");
    }

    request.auth = { userId: payload.sub, role: payload.role };
    return next();
  } catch (error) {
    if (error instanceof AppError) {
      return next(error);
    }
    if (error instanceof jwt.JsonWebTokenError) {
      return next(new AppError(401, "Your sign-in has expired. Please sign in again.", "invalid_token"));
    }
    return next(error);
  }
}

module.exports = { authenticate };
