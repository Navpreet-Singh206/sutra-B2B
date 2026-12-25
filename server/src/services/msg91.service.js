const { MSG91_AUTH_KEY, MSG91_TEMPLATE_ID } = require("../config/env");
const { AppError } = require("../utils/AppError");

const MSG91_API = "https://control.msg91.com/api/v5/otp";

function ensureConfigured() {
  if (!MSG91_AUTH_KEY || !MSG91_TEMPLATE_ID) {
    throw new AppError(
      503,
      "Phone verification is not configured yet. Please try again later.",
      "otp_not_configured"
    );
  }
}

function toMsg91Mobile(phone) {
  return phone.replace(/\D/g, "");
}

async function requestProvider(url) {
  let response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: {
        authkey: MSG91_AUTH_KEY,
        accept: "application/json"
      },
      signal: AbortSignal.timeout(10000)
    });
  } catch {
    throw new AppError(502, "Phone verification is temporarily unavailable.", "otp_provider_error");
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new AppError(502, "Phone verification is temporarily unavailable.", "otp_provider_error");
  }

  if (!response.ok) {
    throw new AppError(502, "Phone verification is temporarily unavailable.", "otp_provider_error");
  }
  return result;
}

async function sendOtp(phone) {
  ensureConfigured();
  const query = new URLSearchParams({
    template_id: MSG91_TEMPLATE_ID,
    mobile: toMsg91Mobile(phone)
  });
  const result = await requestProvider(`${MSG91_API}?${query}`);

  if (result.type !== "success") {
    throw new AppError(502, "Phone verification is temporarily unavailable.", "otp_provider_error");
  }
}

async function verifyOtp(phone, otp) {
  ensureConfigured();
  const query = new URLSearchParams({
    mobile: toMsg91Mobile(phone),
    otp
  });
  const result = await requestProvider(`${MSG91_API}/verify?${query}`);
  return result.type === "success";
}

module.exports = { assertConfigured: ensureConfigured, sendOtp, verifyOtp };
