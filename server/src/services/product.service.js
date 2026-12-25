const { Business } = require("../models/Business");
const { Product } = require("../models/Product");
const { AppError } = require("../utils/AppError");

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function productView(product) {
  const seller = product.sellerBusiness;
  return {
    id: product._id.toString(),
    name: product.name,
    description: product.description,
    category: product.category,
    unit: product.unit,
    priceInRupees: product.pricePaise / 100,
    stockQuantity: product.stockQuantity,
    reorderThreshold: product.reorderThreshold,
    isLowStock: product.stockQuantity <= product.reorderThreshold,
    isActive: product.isActive,
    sellerBusiness: seller && seller.name
      ? { id: seller._id.toString(), name: seller.name, role: seller.role }
      : { id: seller.toString() },
    updatedAt: product.updatedAt
  };
}

async function findBusiness(userId) {
  const business = await Business.findOne({ owner: userId });
  if (!business) {
    throw new AppError(404, "We could not find a business profile for your account.", "business_not_found");
  }
  return business;
}

function validateWholeUnits(unit, fields) {
  if (unit === "litre") {
    return;
  }
  if (fields.some((value) => !Number.isInteger(value))) {
    throw new AppError(
      400,
      `${unit} quantities must be whole numbers.`,
      "invalid_unit_quantity"
    );
  }
}

async function listMarketplace(userId, filters) {
  const business = await findBusiness(userId);
  const query = { isActive: true, sellerBusiness: { $ne: business._id } };
  if (filters.category) {
    query.category = filters.category;
  }
  if (filters.search) {
    const search = new RegExp(escapeRegex(filters.search), "i");
    query.$or = [{ name: search }, { description: search }];
  }

  const [products, total] = await Promise.all([
    Product.find(query)
      .populate("sellerBusiness", "name role")
      .sort({ updatedAt: -1, _id: 1 })
      .skip((filters.page - 1) * filters.limit)
      .limit(filters.limit),
    Product.countDocuments(query)
  ]);
  return {
    products: products.map(productView),
    page: filters.page,
    limit: filters.limit,
    total
  };
}

async function listInventory(userId, lowStockOnly) {
  const business = await findBusiness(userId);
  const products = await Product.find({ sellerBusiness: business._id })
    .populate("sellerBusiness", "name role")
    .sort({ isActive: -1, updatedAt: -1, _id: 1 });
  const visibleProducts = products
    .map(productView)
    .filter((product) => !lowStockOnly || (product.isActive && product.isLowStock));

  return {
    products: visibleProducts,
    lowStockCount: products.filter(
      (product) => product.isActive && product.stockQuantity <= product.reorderThreshold
    ).length
  };
}

async function createProduct(userId, input) {
  const business = await findBusiness(userId);
  validateWholeUnits(input.unit, [input.stockQuantity, input.reorderThreshold]);

  const product = await Product.create({
    sellerBusiness: business._id,
    name: input.name,
    description: input.description,
    category: input.category,
    unit: input.unit,
    pricePaise: Math.round(input.priceInRupees * 100),
    stockQuantity: input.stockQuantity,
    reorderThreshold: input.reorderThreshold
  });
  await product.populate("sellerBusiness", "name role");
  return productView(product);
}

async function updateProduct(userId, productId, input) {
  const business = await findBusiness(userId);
  const product = await Product.findOne({ _id: productId, sellerBusiness: business._id });
  if (!product) {
    throw new AppError(404, "We could not find that product in your inventory.", "product_not_found");
  }

  const nextUnit = input.unit || product.unit;
  const nextStock = input.stockQuantity ?? product.stockQuantity;
  const nextThreshold = input.reorderThreshold ?? product.reorderThreshold;
  validateWholeUnits(nextUnit, [nextStock, nextThreshold]);
  if (nextUnit !== product.unit && product.reservations.length > 0) {
    throw new AppError(
      409,
      "The unit can't be changed while this product is in an open order.",
      "product_has_open_orders"
    );
  }

  for (const field of ["name", "description", "category", "unit", "stockQuantity", "reorderThreshold"]) {
    if (Object.hasOwn(input, field)) {
      product[field] = input[field];
    }
  }
  if (Object.hasOwn(input, "priceInRupees")) {
    product.pricePaise = Math.round(input.priceInRupees * 100);
  }

  await product.save();
  await product.populate("sellerBusiness", "name role");
  return productView(product);
}

async function archiveProduct(userId, productId) {
  const business = await findBusiness(userId);
  const product = await Product.findOneAndUpdate(
    { _id: productId, sellerBusiness: business._id, isActive: true },
    { $set: { isActive: false } },
    { new: true }
  ).populate("sellerBusiness", "name role");
  if (!product) {
    throw new AppError(404, "We could not find an active product in your inventory.", "product_not_found");
  }
  return productView(product);
}

async function restoreProduct(userId, productId) {
  const business = await findBusiness(userId);
  const product = await Product.findOneAndUpdate(
    { _id: productId, sellerBusiness: business._id, isActive: false },
    { $set: { isActive: true } },
    { new: true }
  ).populate("sellerBusiness", "name role");
  if (!product) {
    throw new AppError(404, "We could not find an archived product in your inventory.", "product_not_found");
  }
  return productView(product);
}

module.exports = {
  archiveProduct,
  createProduct,
  listInventory,
  listMarketplace,
  productView,
  restoreProduct,
  updateProduct,
  validateWholeUnits
};
