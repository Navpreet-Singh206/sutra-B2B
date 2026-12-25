const { User } = require("../models/User");
const { AppError } = require("../utils/AppError");
const shipmentService = require("../services/shipment.service");

async function findUser(userId) {
  const user = await User.findById(userId).select("role business");
  if (!user) {
    throw new AppError(401, "Your account is no longer available. Please sign in again.", "user_not_found");
  }
  return user;
}

async function listMyShipments(request, response) {
  const shipments = await shipmentService.listMyShipments(await findUser(request.auth.userId));
  response.status(200).json({ shipments });
}

async function getShipment(request, response) {
  const user = await findUser(request.auth.userId);
  const shipment = await shipmentService.getAccessibleShipment(
    user,
    request.validatedParams.shipmentId
  );
  response.status(200).json({ shipment });
}

async function listDrivers(_request, response) {
  const drivers = await shipmentService.listDrivers();
  response.status(200).json({ drivers });
}

async function assignDriver(request, response) {
  const shipment = await shipmentService.assignDriver(
    await findUser(request.auth.userId),
    request.validatedParams.shipmentId,
    request.validatedBody.driverId
  );
  response.status(200).json({ shipment });
}

async function updateLocation(request, response) {
  const shipment = await shipmentService.updateDriverLocation(
    { _id: request.auth.userId },
    request.validatedParams.shipmentId,
    request.validatedBody.location
  );
  response.status(200).json({ shipment });
}

module.exports = {
  assignDriver,
  getShipment,
  listDrivers,
  listMyShipments,
  updateLocation
};
