const DELAY_GRACE_MINUTES = 15;
const AVERAGE_SPEED_METERS_PER_SECOND = 35_000 / 3_600;

function haversineMeters(from, to) {
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const [longitude1, latitude1] = from;
  const [longitude2, latitude2] = to;
  const latitudeDelta = radians(latitude2 - latitude1);
  const longitudeDelta = radians(longitude2 - longitude1);
  const value =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(latitude1)) *
      Math.cos(radians(latitude2)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

async function getRoute(from, to) {
  const url = new URL(
    `https://router.project-osrm.org/route/v1/driving/${from[0]},${from[1]};${to[0]},${to[1]}`
  );
  url.searchParams.set("overview", "full");
  url.searchParams.set("geometries", "geojson");

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) {
      throw new Error("Routing service returned an unsuccessful response.");
    }
    const result = await response.json();
    const route = result.routes?.[0];
    if (
      result.code !== "Ok" ||
      !Number.isFinite(route?.distance) ||
      !Number.isFinite(route?.duration) ||
      !Array.isArray(route?.geometry?.coordinates)
    ) {
      throw new Error("Routing service returned no usable route.");
    }
    return {
      distanceMeters: route.distance,
      durationSeconds: route.duration,
      coordinates: route.geometry.coordinates,
      source: "osrm"
    };
  } catch {
    const distanceMeters = haversineMeters(from, to);
    return {
      distanceMeters,
      durationSeconds: distanceMeters / AVERAGE_SPEED_METERS_PER_SECOND,
      coordinates: [from, to],
      source: "estimated"
    };
  }
}

function isDelayed(estimatedArrivalAt, expectedDeliveryAt) {
  if (!estimatedArrivalAt || !expectedDeliveryAt) {
    return false;
  }
  return (
    estimatedArrivalAt.getTime() - expectedDeliveryAt.getTime() >
    DELAY_GRACE_MINUTES * 60 * 1000
  );
}

module.exports = { DELAY_GRACE_MINUTES, getRoute, haversineMeters, isDelayed };
