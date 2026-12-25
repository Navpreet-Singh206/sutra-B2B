const quoteService = require("../services/quote.service");

async function createRequest(request, response) {
  const rfq = await quoteService.createRequest(
    request.auth.userId,
    request.validatedBody
  );
  response.status(201).json({ request: rfq });
}

async function listMyRequests(request, response) {
  response.status(200).json({
    requests: await quoteService.listMyRequests(request.auth.userId)
  });
}

async function listMarketplaceRequests(request, response) {
  response.status(200).json({
    requests: await quoteService.listMarketplaceRequests(request.auth.userId)
  });
}

async function submitQuote(request, response) {
  const quote = await quoteService.submitQuote(
    request.auth.userId,
    request.validatedParams.requestId,
    request.validatedBody
  );
  response.status(201).json({ quote });
}

async function listQuotes(request, response) {
  const result = await quoteService.listQuotesForBuyer(
    request.auth.userId,
    request.validatedParams.requestId
  );
  response.status(200).json(result);
}

async function acceptQuote(request, response) {
  const result = await quoteService.acceptQuote(
    request.auth.userId,
    request.validatedParams.requestId,
    request.validatedParams.quoteId
  );
  response.status(200).json(result);
}

module.exports = {
  acceptQuote,
  createRequest,
  listMarketplaceRequests,
  listMyRequests,
  listQuotes,
  submitQuote
};
