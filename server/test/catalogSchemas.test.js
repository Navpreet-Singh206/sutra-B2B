const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createProductSchema,
  createQuoteSchema,
  createRfqSchema,
  orderCreateSchema,
  orderStatusSchema,
  updateProductSchema
} = require("../src/utils/catalogSchemas");
const { nextSellerStatus } = require("../src/services/order.service");
const { validateWholeUnits } = require("../src/services/product.service");

const product = {
  name: "Apples",
  description: "",
  category: "groceries",
  unit: "crate",
  priceInRupees: 1200.5,
  stockQuantity: 8,
  reorderThreshold: 2
};

test("product schema accepts configured categories, units and public INR prices", () => {
  assert.equal(createProductSchema.safeParse(product).success, true);
  assert.equal(
    createProductSchema.safeParse({
      ...product,
      category: "household_supplies",
      unit: "litre",
      stockQuantity: 2.5,
      reorderThreshold: 0.5
    }).success,
    true
  );
});

test("product schema rejects fractional crates and non-paise prices", () => {
  assert.equal(createProductSchema.safeParse({ ...product, stockQuantity: 1.5 }).success, false);
  assert.equal(createProductSchema.safeParse({ ...product, priceInRupees: 1.001 }).success, false);
  assert.equal(createProductSchema.safeParse({ ...product, category: "unlisted" }).success, false);
});

test("product updates reject empty changes and validate price updates", () => {
  assert.equal(updateProductSchema.safeParse({}).success, false);
  assert.equal(updateProductSchema.safeParse({ priceInRupees: 25.5 }).success, true);
  assert.equal(updateProductSchema.safeParse({ priceInRupees: 25.555 }).success, false);
});

test("orders require unique product lines and positive quantities", () => {
  const productId = "0123456789abcdef01234567";
  assert.equal(
    orderCreateSchema.safeParse({
      items: [{ productId, quantity: 2 }]
    }).success,
    true
  );
  assert.equal(
    orderCreateSchema.safeParse({
      items: [
        { productId, quantity: 1 },
        { productId, quantity: 2 }
      ]
    }).success,
    false
  );
  assert.equal(
    orderCreateSchema.safeParse({ items: [{ productId, quantity: 0 }] }).success,
    false
  );
});

test("order status input accepts only defined seller and buyer actions", () => {
  assert.equal(orderStatusSchema.safeParse({ status: "accepted" }).success, true);
  assert.equal(orderStatusSchema.safeParse({ status: "cancelled" }).success, true);
  assert.equal(orderStatusSchema.safeParse({ status: "placed" }).success, false);
});

test("seller updates move forward one step and never cancel an order", () => {
  assert.equal(nextSellerStatus("placed"), "accepted");
  assert.equal(nextSellerStatus("accepted"), "packed");
  assert.equal(nextSellerStatus("packed"), "dispatched");
  assert.equal(nextSellerStatus("dispatched"), "delivered");
  assert.equal(nextSellerStatus("delivered"), null);
  assert.equal(nextSellerStatus("cancelled"), null);
});

test("only litres allow fractional stock and order quantities", () => {
  assert.equal(validateWholeUnits("crate", [1, 2]), undefined);
  assert.throws(() => validateWholeUnits("dozen", [1.5]), { code: "invalid_unit_quantity" });
  assert.equal(validateWholeUnits("litre", [1.5]), undefined);
});

test("RFQs accept configured product units and reject fractional whole-unit requests", () => {
  const rfq = {
    title: "Basmati rice",
    category: "groceries",
    unit: "crate",
    quantity: 3
  };
  assert.equal(createRfqSchema.safeParse(rfq).success, true);
  assert.equal(createRfqSchema.safeParse({ ...rfq, quantity: 1.5 }).success, false);
  assert.equal(
    createRfqSchema.safeParse({ ...rfq, unit: "litre", quantity: 1.5 }).success,
    true
  );
});

test("supplier quotes require an inventory product, valid INR price and bounded delivery", () => {
  const quote = {
    productId: "0123456789abcdef01234567",
    unitPriceInRupees: 125.5,
    deliveryDays: 2,
    message: "Ready to ship"
  };
  assert.equal(createQuoteSchema.safeParse(quote).success, true);
  assert.equal(createQuoteSchema.safeParse({ ...quote, deliveryDays: 31 }).success, false);
  assert.equal(createQuoteSchema.safeParse({ ...quote, unitPriceInRupees: 125.555 }).success, false);
});
