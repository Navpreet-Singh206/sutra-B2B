const { AppError } = require("../utils/AppError");

function validate(schema) {
  return (request, _response, next) => {
    const result = schema.safeParse(request.body);

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message
      }));
      return next(
        new AppError(400, "Please check the information and try again.", "validation_error", details)
      );
    }

    request.validatedBody = result.data;
    return next();
  };
}

function validatePart(schema, requestKey, location) {
  return (request, _response, next) => {
    const result = schema.safeParse(request[requestKey]);

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message
      }));
      return next(
        new AppError(400, "Please check the information and try again.", "validation_error", details)
      );
    }

    request[location] = result.data;
    return next();
  };
}

const validateQuery = (schema) => validatePart(schema, "query", "validatedQuery");
const validateParams = (schema) => validatePart(schema, "params", "validatedParams");

module.exports = { validate, validateParams, validateQuery };
