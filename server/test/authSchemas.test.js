const test = require("node:test");
const assert = require("node:assert/strict");
const {
  businessUpdateSchema,
  loginSchema,
  otpVerifySchema,
  registerSchema
} = require("../src/utils/authSchemas");

const validRegistration = {
  fullName: "Asha Sharma",
  email: "ASHA@example.com",
  phone: "9876543210",
  password: "a-secure-test-password",
  business: {
    name: "Market Store",
    role: "retailer",
    address: {
      line1: "Main Market",
      city: "Jammu",
      state: "Jammu and Kashmir",
      pincode: "180001"
    },
    location: { type: "Point", coordinates: [74.857, 32.7266] }
  }
};

test("registration normalizes email and local Indian mobile numbers", () => {
  const result = registerSchema.parse(validRegistration);

  assert.equal(result.email, "asha@example.com");
  assert.equal(result.phone, "+919876543210");
  assert.deepEqual(result.business.location.coordinates, [74.857, 32.7266]);
});

test("registration rejects public admin accounts and out-of-range map coordinates", () => {
  const adminRegistration = structuredClone(validRegistration);
  adminRegistration.business.role = "admin";
  assert.equal(registerSchema.safeParse(adminRegistration).success, false);

  const invalidLocation = structuredClone(validRegistration);
  invalidLocation.business.location.coordinates = [181, 32];
  assert.equal(registerSchema.safeParse(invalidLocation).success, false);
});

test("driver registration creates a driver account without a business profile", () => {
  const { business, ...driverRegistration } = validRegistration;
  const parsed = registerSchema.parse({ ...driverRegistration, role: "driver" });

  assert.equal(parsed.role, "driver");
  assert.equal(parsed.business, undefined);
  assert.equal(
    registerSchema.safeParse({ ...driverRegistration, role: "admin" }).success,
    false
  );
});

test("passwords exceeding bcrypt's byte limit are rejected", () => {
  const longUtf8Password = "é".repeat(37);
  const registration = { ...validRegistration, password: longUtf8Password };

  assert.equal(registerSchema.safeParse(registration).success, false);
  assert.equal(
    loginSchema.safeParse({ email: "asha@example.com", password: longUtf8Password }).success,
    false
  );
});

test("business profile updates require a GeoJSON point or null", () => {
  assert.equal(
    businessUpdateSchema.safeParse({
      location: { type: "Point", coordinates: [74.857, 32.7266] }
    }).success,
    true
  );
  assert.equal(businessUpdateSchema.safeParse({ location: { coordinates: [1, 2] } }).success, false);
  assert.equal(businessUpdateSchema.safeParse({}).success, false);
});

test("OTP verification requires a numeric code", () => {
  assert.equal(
    otpVerifySchema.safeParse({ phone: "+919876543210", otp: "123456" }).success,
    true
  );
  assert.equal(
    otpVerifySchema.safeParse({ phone: "+919876543210", otp: "12ab56" }).success,
    false
  );
});
