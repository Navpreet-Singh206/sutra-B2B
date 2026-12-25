const test = require("node:test");
const assert = require("node:assert/strict");
const { haversineMeters, isDelayed } = require("../src/services/eta.service");
const {
  assignDriverSchema,
  locationUpdateSchema
} = require("../src/utils/trackingSchemas");

test("driver location requires longitude and latitude within valid bounds", () => {
  assert.equal(
    locationUpdateSchema.safeParse({ location: { coordinates: [74.857, 32.7266] } }).success,
    true
  );
  assert.equal(
    locationUpdateSchema.safeParse({ location: { coordinates: [181, 32.7266] } }).success,
    false
  );
});

test("driver assignment requires a MongoDB user id", () => {
  assert.equal(assignDriverSchema.safeParse({ driverId: "0123456789abcdef01234567" }).success, true);
  assert.equal(assignDriverSchema.safeParse({ driverId: "driver-1" }).success, false);
});

test("ETA delay uses a 15-minute grace period and distance estimates stay non-negative", () => {
  const expected = new Date("2026-01-01T10:00:00.000Z");
  assert.equal(isDelayed(new Date(expected.getTime() + 15 * 60_000), expected), false);
  assert.equal(isDelayed(new Date(expected.getTime() + 16 * 60_000), expected), true);
  assert.equal(haversineMeters([74.857, 32.7266], [74.857, 32.7266]), 0);
});
