const { AppError } = require("../utils/AppError");

function notFoundHandler(_request, _response, next) {
  next(new AppError(404, "We could not find that page.", "not_found"));
}

function errorHandler(error, _request, response, _next) {
  if (response.headersSent) {
    return;
  }

  if (error.code === 11000) {
    const message = error.keyPattern?.email || error.keyPattern?.phone
      ? "An account already uses that email or phone number."
      : error.keyPattern?.request && error.keyPattern?.supplierBusiness
        ? "Your business has already sent an offer for this request."
        : "This record already exists.";
    response.status(409).json({
      error: {
        code: "already_exists",
        message
      }
    });
    return;
  }

  if (error.name === "ValidationError" || error.name === "CastError") {
    response.status(400).json({
      error: {
        code: "invalid_request",
        message: "Please check the information and try again."
      }
    });
    return;
  }

  if (error.type === "entity.parse.failed" || error.status === 413) {
    response.status(error.status).json({
      error: {
        code: error.status === 413 ? "request_too_large" : "invalid_json",
        message:
          error.status === 413
            ? "This request is too large. Please send a smaller request."
            : "We couldn't read that request. Please check its format."
      }
    });
    return;
  }

  const statusCode = error instanceof AppError ? error.statusCode : 500;
  const message =
    error instanceof AppError ? error.message : "Something went wrong. Please try again.";
  if (!(error instanceof AppError)) {
    console.error("Unhandled API error:", error);
  }
  const payload = {
    error: {
      code: error instanceof AppError ? error.code : "internal_error",
      message
    }
  };

  if (error instanceof AppError && error.details) {
    payload.error.details = error.details;
  }
  if (statusCode >= 500) {
    console.error("Request failed:", error.name);
  }

  response.status(statusCode).json(payload);
}

module.exports = { errorHandler, notFoundHandler };
