const productService = require("../services/product.service");

async function listMarketplace(request, response) {
  const result = await productService.listMarketplace(
    request.auth.userId,
    request.validatedQuery
  );
  response.status(200).json(result);
}

async function listInventory(request, response) {
  const result = await productService.listInventory(
    request.auth.userId,
    request.validatedQuery.lowStockOnly
  );
  response.status(200).json(result);
}

async function createProduct(request, response) {
  const product = await productService.createProduct(request.auth.userId, request.validatedBody);
  response.status(201).json({ product });
}

async function updateProduct(request, response) {
  const product = await productService.updateProduct(
    request.auth.userId,
    request.validatedParams.id,
    request.validatedBody
  );
  response.status(200).json({ product });
}

async function archiveProduct(request, response) {
  const product = await productService.archiveProduct(
    request.auth.userId,
    request.validatedParams.id
  );
  response.status(200).json({ product });
}

async function restoreProduct(request, response) {
  const product = await productService.restoreProduct(
    request.auth.userId,
    request.validatedParams.id
  );
  response.status(200).json({ product });
}

module.exports = {
  archiveProduct,
  createProduct,
  listInventory,
  listMarketplace,
  restoreProduct,
  updateProduct
};
