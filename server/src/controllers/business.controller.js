const businessService = require("../services/business.service");
const reputationService = require("../services/reputation.service");

async function getMyBusiness(request, response) {
  const business = await businessService.getMyBusiness(request.auth.userId);
  response.status(200).json({ business });
}

async function updateMyBusiness(request, response) {
  const business = await businessService.updateMyBusiness(
    request.auth.userId,
    request.validatedBody
  );
  response.status(200).json({ business });
}

async function getBusinessReputation(request, response) {
  const reputation = await reputationService.getBusinessReputation(
    request.validatedParams.businessId
  );
  response.status(200).json({ reputation });
}

module.exports = { getBusinessReputation, getMyBusiness, updateMyBusiness };
