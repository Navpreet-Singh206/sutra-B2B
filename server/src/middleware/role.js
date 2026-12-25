const { AppError } = require("../utils/AppError");

function allowRoles(...roles) {
  return (request, _response, next) => {
    if (!request.auth || !roles.includes(request.auth.role)) {
      return next(new AppError(403, "You do not have access to this area.", "forbidden"));
    }
    return next();
  };
}

module.exports = { allowRoles };
