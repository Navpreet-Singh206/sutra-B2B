const { Business } = require("../models/Business");
const { Shipment } = require("../models/Shipment");
const { User } = require("../models/User");
const { AppError } = require("../utils/AppError");
const { getRoute, isDelayed } = require("./eta.service");

let notifyShipment = () => {};

function setShipmentNotifier(notifier) {
  notifyShipment = notifier;
}

function pointView(point) {
  return point?.coordinates?.length === 2 ? { coordinates: point.coordinates } : null;
}

function shipmentView(shipment) {
  return {
    id: shipment._id.toString(),
    orderId: shipment.order.toString(),
    status: shipment.status,
    buyerBusiness: {
      id: shipment.buyerBusiness._id.toString(),
      name: shipment.buyerBusiness.name
    },
    sellerBusiness: {
      id: shipment.sellerBusiness._id.toString(),
      name: shipment.sellerBusiness.name
    },
    driver: shipment.driver
      ? {
          id: shipment.driver._id.toString(),
          fullName: shipment.driver.fullName,
          phone: shipment.driver.phone
        }
      : null,
    origin: pointView(shipment.origin),
    destination: pointView(shipment.destination),
    currentLocation: pointView(shipment.currentLocation),
    route: shipment.route?.coordinates?.length
      ? { coordinates: shipment.route.coordinates }
      : null,
    dispatchedAt: shipment.dispatchedAt,
    expectedDeliveryAt: shipment.expectedDeliveryAt,
    estimatedArrivalAt: shipment.estimatedArrivalAt,
    distanceRemainingMeters: shipment.distanceRemainingMeters,
    etaSource: shipment.etaSource,
    lastLocationAt: shipment.lastLocationAt,
    delayAlertSentAt: shipment.delayAlertSentAt
  };
}

async function populateShipment(shipment) {
  await shipment.populate([
    { path: "buyerBusiness", select: "name" },
    { path: "sellerBusiness", select: "name" },
    { path: "driver", select: "fullName phone" }
  ]);
  return shipmentView(shipment);
}

async function createForDispatchedOrder(order) {
  const [seller, buyer] = await Promise.all([
    Business.findById(order.sellerBusiness).select("location"),
    Business.findById(order.buyerBusiness).select("location")
  ]);
  const origin = seller?.location?.coordinates?.length === 2 ? seller.location : null;
  const destination = buyer?.location?.coordinates?.length === 2 ? buyer.location : null;
  const dispatchedAt = new Date();
  let routeData = null;
  if (origin && destination) {
    routeData = await getRoute(origin.coordinates, destination.coordinates);
  }

  const shipment = await Shipment.findOneAndUpdate(
    { order: order._id },
    {
      $setOnInsert: {
        order: order._id,
        buyerBusiness: order.buyerBusiness,
        sellerBusiness: order.sellerBusiness,
        origin,
        destination,
        status: "awaiting_driver",
        dispatchedAt,
        expectedDeliveryAt: routeData
          ? new Date(dispatchedAt.getTime() + routeData.durationSeconds * 1000)
          : null,
        estimatedArrivalAt: routeData
          ? new Date(dispatchedAt.getTime() + routeData.durationSeconds * 1000)
          : null,
        distanceRemainingMeters: routeData?.distanceMeters ?? null,
        etaSource: routeData?.source ?? null,
        route: routeData ? { type: "LineString", coordinates: routeData.coordinates } : null
      }
    },
    { new: true, upsert: true, runValidators: true }
  );
  const result = await populateShipment(shipment);
  notifyShipment(result);
  return result;
}

function shipmentQueryForUser(user) {
  return user.role === "driver"
    ? { driver: user._id }
    : { $or: [{ buyerBusiness: user.business }, { sellerBusiness: user.business }] };
}

async function listMyShipments(user) {
  if (!user.business && user.role !== "driver") {
    throw new AppError(404, "We could not find a business profile for your account.", "business_not_found");
  }
  const shipments = await Shipment.find(shipmentQueryForUser(user))
    .populate("buyerBusiness", "name")
    .populate("sellerBusiness", "name")
    .populate("driver", "fullName phone")
    .sort({ dispatchedAt: -1 })
    .limit(100);
  return shipments.map(shipmentView);
}

async function findAccessibleShipment(user, shipmentId) {
  const query = { _id: shipmentId, ...shipmentQueryForUser(user) };
  const shipment = await Shipment.findOne(query);
  if (!shipment) {
    throw new AppError(404, "We couldn't find that delivery.", "shipment_not_found");
  }
  return shipment;
}

async function getAccessibleShipment(user, shipmentId) {
  return populateShipment(await findAccessibleShipment(user, shipmentId));
}

async function listDrivers() {
  return User.find({ role: "driver" })
    .select("fullName phone")
    .sort({ fullName: 1 })
    .limit(100)
    .lean()
    .then((users) =>
      users.map((user) => ({
        id: user._id.toString(),
        fullName: user.fullName,
        phone: user.phone
      }))
    );
}

async function assignDriver(user, shipmentId, driverId) {
  const shipment = await Shipment.findOne({
    _id: shipmentId,
    sellerBusiness: user.business
  });
  if (!shipment) {
    throw new AppError(404, "We couldn't find that delivery.", "shipment_not_found");
  }
  if (shipment.status === "delivered") {
    throw new AppError(409, "This delivery is already complete.", "shipment_completed");
  }
  const driver = await User.findOne({ _id: driverId, role: "driver" }).select("_id");
  if (!driver) {
    throw new AppError(404, "Choose an active driver account.", "driver_not_found");
  }

  shipment.driver = driver._id;
  if (shipment.status === "awaiting_driver") {
    shipment.status = "in_transit";
  }
  await shipment.save();
  const result = await populateShipment(shipment);
  notifyShipment(result);
  return result;
}

async function updateDriverLocation(user, shipmentId, location) {
  const shipment = await Shipment.findOne({ _id: shipmentId, driver: user._id });
  if (!shipment) {
    throw new AppError(404, "This delivery isn't assigned to your account.", "shipment_not_found");
  }
  if (shipment.status === "delivered") {
    throw new AppError(409, "This delivery is already complete.", "shipment_completed");
  }

  const recordedAt = new Date();
  const point = { type: "Point", coordinates: location.coordinates };
  let routeData = null;
  if (shipment.destination?.coordinates?.length === 2) {
    routeData = await getRoute(location.coordinates, shipment.destination.coordinates);
  }
  shipment.currentLocation = point;
  shipment.lastLocationAt = recordedAt;
  shipment.locationHistory.push({ location: point, recordedAt });
  if (shipment.locationHistory.length > 100) {
    shipment.locationHistory.splice(0, shipment.locationHistory.length - 100);
  }
  if (routeData) {
    shipment.distanceRemainingMeters = routeData.distanceMeters;
    shipment.estimatedArrivalAt = new Date(recordedAt.getTime() + routeData.durationSeconds * 1000);
    shipment.etaSource = routeData.source;
    shipment.route = { type: "LineString", coordinates: routeData.coordinates };
    const delayed = isDelayed(shipment.estimatedArrivalAt, shipment.expectedDeliveryAt);
    shipment.status = delayed ? "delayed" : "in_transit";
    if (delayed && !shipment.delayAlertSentAt) {
      shipment.delayAlertSentAt = recordedAt;
    }
  }
  await shipment.save();
  const result = await populateShipment(shipment);
  notifyShipment(result, Boolean(shipment.delayAlertSentAt && shipment.delayAlertSentAt.getTime() === recordedAt.getTime()));
  return result;
}

async function markOrderDelivered(orderId) {
  const shipment = await Shipment.findOneAndUpdate(
    { order: orderId },
    { $set: { status: "delivered" } },
    { new: true }
  );
  if (shipment) {
    const result = await populateShipment(shipment);
    notifyShipment(result);
  }
}

module.exports = {
  assignDriver,
  createForDispatchedOrder,
  findAccessibleShipment,
  getAccessibleShipment,
  listDrivers,
  listMyShipments,
  markOrderDelivered,
  setShipmentNotifier,
  shipmentView,
  updateDriverLocation
};
