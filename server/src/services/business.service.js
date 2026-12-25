const { Business } = require("../models/Business");
const { AppError } = require("../utils/AppError");

function businessView(business) {
  return {
    id: business._id.toString(),
    name: business.name,
    legalName: business.legalName || "",
    tradeName: business.tradeName || "",
    role: business.role,
    gstin: business.gstin || "",
    contactEmail: business.contactEmail,
    contactPhone: business.contactPhone,
    address: business.address,
    location: business.location || null
  };
}

async function findOwnedBusiness(userId) {
  const business = await Business.findOne({ owner: userId });
  if (!business) {
    throw new AppError(404, "We could not find a business profile for your account.", "business_not_found");
  }
  return business;
}

async function getMyBusiness(userId) {
  return businessView(await findOwnedBusiness(userId));
}

async function updateMyBusiness(userId, updates) {
  const business = await findOwnedBusiness(userId);
  for (const field of ["name", "legalName", "tradeName", "gstin"]) {
    if (Object.hasOwn(updates, field)) {
      business[field] = updates[field];
    }
  }
  if (updates.address) {
    business.address = {
      line1: business.address.line1,
      city: business.address.city,
      state: business.address.state,
      pincode: business.address.pincode,
      ...updates.address
    };
  }
  if (Object.hasOwn(updates, "location")) {
    business.location = updates.location || undefined;
  }

  await business.save();
  return businessView(business);
}

module.exports = { getMyBusiness, updateMyBusiness };
