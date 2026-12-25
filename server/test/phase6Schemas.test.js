const test = require("node:test");
const assert = require("node:assert/strict");
const { chatMessageSchema } = require("../src/utils/chatSchemas");
const { recordPaymentSchema } = require("../src/utils/paymentSchemas");
const { Notification } = require("../src/models/Notification");
const { createNotificationsBestEffort } = require("../src/services/notification.service");
const { calculateTrustScore } = require("../src/services/reputation.service");
const {
  disputeSchema,
  reviewSchema,
  resolveDisputeSchema
} = require("../src/utils/reputationSchemas");

test("payment records accept paise precision and reject invalid amounts or methods", () => {
  const payment = { amountInRupees: 125.5, method: "upi", note: " ref " };
  assert.deepEqual(recordPaymentSchema.parse(payment), {
    amountInRupees: 125.5,
    method: "upi",
    note: "ref"
  });
  assert.equal(recordPaymentSchema.safeParse({ ...payment, amountInRupees: 125.555 }).success, false);
  assert.equal(recordPaymentSchema.safeParse({ ...payment, amountInRupees: 0 }).success, false);
  assert.equal(recordPaymentSchema.safeParse({ ...payment, method: "credit_card" }).success, false);
  assert.equal(recordPaymentSchema.safeParse({ ...payment, unexpected: true }).success, false);
});

test("order chat messages must contain non-empty text within the supported limit", () => {
  assert.equal(chatMessageSchema.safeParse({ text: "  On the way  " }).data.text, "On the way");
  assert.equal(chatMessageSchema.safeParse({ text: "   " }).success, false);
  assert.equal(chatMessageSchema.safeParse({ text: "x".repeat(1001) }).success, false);
});

test("notification outages are logged without failing the business action", async () => {
  const originalCreate = Notification.create;
  const originalConsoleError = console.error;
  const errors = [];
  Notification.create = async (input) => {
    if (input.title === "Offline") {
      throw new Error("database unavailable");
    }
    return {
      ...input,
      _id: { toString: () => "notification-id" },
      createdAt: new Date(),
      readAt: null
    };
  };
  console.error = (...args) => errors.push(args);

  try {
    await assert.doesNotReject(
      createNotificationsBestEffort([
        { recipientBusiness: "business-id", type: "order_update", title: "Saved", body: "Order saved" },
        { recipientBusiness: "business-id", type: "order_update", title: "Offline", body: "Notification offline" }
      ])
    );
    assert.equal(errors.length, 1);
    assert.equal(errors[0][0], "Could not save an in-app notification:");
  } finally {
    Notification.create = originalCreate;
    console.error = originalConsoleError;
  }
});

test("reviews and disputes require bounded, useful input", () => {
  assert.equal(reviewSchema.safeParse({ rating: 5, comment: "Helpful seller" }).success, true);
  assert.equal(reviewSchema.safeParse({ rating: 6 }).success, false);
  assert.equal(disputeSchema.safeParse({ reason: "Items were damaged on arrival." }).success, true);
  assert.equal(disputeSchema.safeParse({ reason: "No" }).success, false);
  assert.equal(resolveDisputeSchema.safeParse({ resolution: "Replacement delivered." }).success, true);
  assert.equal(resolveDisputeSchema.safeParse({ resolution: "OK" }).success, false);
});

test("trust scoring waits for three delivered orders and transparently weights available data", () => {
  assert.equal(
    calculateTrustScore({
      deliveredOrderCount: 2,
      onTimeRate: 1,
      paymentCompletionRate: 1,
      disputeFreeRate: 1
    }).score,
    null
  );
  assert.equal(
    calculateTrustScore({
      deliveredOrderCount: 3,
      onTimeRate: 1,
      paymentCompletionRate: 0.5,
      disputeFreeRate: 1
    }).score,
    85
  );
  assert.equal(
    calculateTrustScore({
      deliveredOrderCount: 3,
      onTimeRate: null,
      paymentCompletionRate: null,
      disputeFreeRate: 0.5
    }).score,
    50
  );
});
