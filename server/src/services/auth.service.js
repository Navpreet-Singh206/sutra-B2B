const bcrypt = require("bcrypt");
const { createHash, randomUUID, timingSafeEqual } = require("node:crypto");
const jwt = require("jsonwebtoken");
const { ACCESS_TOKEN_SECRET, ACCESS_TOKEN_TTL, REFRESH_TOKEN_SECRET, REFRESH_TOKEN_TTL_DAYS } =
  require("../config/env");
const { Business } = require("../models/Business");
const { User } = require("../models/User");
const { AppError } = require("../utils/AppError");
const msg91 = require("./msg91.service");
const emailService = require("./email.service");

const TOKEN_ISSUER = "sutra";
const REFRESH_COOKIE = "sutra_refresh";

function ensureTokenSecrets() {
  if (ACCESS_TOKEN_SECRET.length < 32 || REFRESH_TOKEN_SECRET.length < 32) {
    throw new AppError(
      503,
      "Account creation is unavailable because ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET are missing or shorter than 32 characters in .env. Set both values in .env (not .env.example), then run docker compose up -d --force-recreate server.",
      "auth_not_configured"
    );
  }
}

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function hashesMatch(left, right) {
  const leftBuffer = Buffer.from(left, "hex");
  const rightBuffer = Buffer.from(right, "hex");
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function publicUser(user) {
  const business = user.business && typeof user.business === "object" && user.business.name
    ? {
        id: user.business._id.toString(),
        name: user.business.name,
        role: user.business.role,
        location: user.business.location || null
      }
    : null;

  return {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isEmailVerified: user.isEmailVerified !== false,
    isPhoneVerified: user.isPhoneVerified,
    business
  };
}

async function issueSession(user) {
  ensureTokenSecrets();

  const now = new Date();
  const expiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  const tokenId = randomUUID();
  const accessToken = jwt.sign(
    { type: "access", role: user.role },
    ACCESS_TOKEN_SECRET,
    {
      subject: user._id.toString(),
      issuer: TOKEN_ISSUER,
      expiresIn: ACCESS_TOKEN_TTL
    }
  );
  const refreshToken = jwt.sign(
    { type: "refresh" },
    REFRESH_TOKEN_SECRET,
    {
      subject: user._id.toString(),
      issuer: TOKEN_ISSUER,
      jwtid: tokenId,
      expiresIn: `${REFRESH_TOKEN_TTL_DAYS}d`
    }
  );

  user.refreshSessions = user.refreshSessions.filter((session) => session.expiresAt > now);
  user.refreshSessions.push({
    tokenId,
    tokenHash: hashToken(refreshToken),
    expiresAt
  });
  await user.save();

  return { accessToken, refreshToken, user: publicUser(user) };
}

function normalizeRefreshToken(token) {
  ensureTokenSecrets();
  try {
    const payload = jwt.verify(token, REFRESH_TOKEN_SECRET, { issuer: TOKEN_ISSUER });
    if (
      typeof payload === "string" ||
      payload.type !== "refresh" ||
      typeof payload.sub !== "string" ||
      typeof payload.jti !== "string"
    ) {
      throw new jwt.JsonWebTokenError("Invalid refresh token.");
    }
    return payload;
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      throw new AppError(401, "Your session has expired. Please sign in again.", "invalid_refresh_token");
    }
    throw error;
  }
}

async function register(input) {
  const token = randomUUID();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const passwordHash = await bcrypt.hash(input.password, 12);
  const user = new User({
    fullName: input.fullName,
    email: input.email,
    phone: input.phone,
    passwordHash,
    isEmailVerified: false,
    emailVerificationTokenHash: tokenHash,
    emailVerificationExpiresAt: expiresAt,
    role: input.business?.role || input.role
  });
  let business;

  try {
    if (input.business) {
      business = new Business({
        owner: user._id,
        name: input.business.name,
        legalName: input.business.legalName,
        tradeName: input.business.tradeName,
        role: input.business.role,
        gstin: input.business.gstin,
        contactEmail: input.email,
        contactPhone: input.phone,
        address: input.business.address,
        location: input.business.location
      });
      await business.save();
      user.business = business._id;
    }
    await user.save();
  } catch (error) {
    if (business) {
      await Business.deleteOne({ _id: business._id });
    }
    throw error;
  }

  if (business) {
    user.business = business;
  }
  try {
    await emailService.sendEmailVerification({
      email: user.email,
      fullName: user.fullName,
      token
    });
  } catch (error) {
    await User.deleteOne({ _id: user._id });
    if (business) {
      await Business.deleteOne({ _id: business._id });
    }
    throw error;
  }

  return {
    emailVerificationRequired: true,
    email: user.email,
    message: "Account created. Check your email and confirm your address before signing in."
  };
}

async function loginWithPassword({ email, password }) {
  ensureTokenSecrets();
  const user = await User.findOne({ email }).select("+passwordHash").populate("business");
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new AppError(401, "Email or password doesn't match. Please try again.", "invalid_credentials");
  }
  if (user.isEmailVerified === false) {
    throw new AppError(
      403,
      "Confirm your email address before signing in. Check your inbox or request a new link.",
      "email_not_verified"
    );
  }
  return issueSession(user);
}

async function confirmEmail(token) {
  const user = await User.findOne({
    emailVerificationTokenHash: hashToken(token),
    emailVerificationExpiresAt: { $gt: new Date() }
  });
  if (!user) {
    throw new AppError(400, "This confirmation link is invalid or has expired.", "invalid_email_token");
  }
  user.isEmailVerified = true;
  user.emailVerificationTokenHash = undefined;
  user.emailVerificationExpiresAt = undefined;
  await user.save();
  return { message: "Your email address has been confirmed. You can now sign in." };
}

async function resendEmailConfirmation(email) {
  const user = await User.findOne({ email }).select("+emailVerificationTokenHash");
  if (!user) {
    return { message: "If an account uses this email, a new confirmation link has been sent." };
  }
  if (user.isEmailVerified === true) {
    throw new AppError(409, "This email address is already confirmed.", "email_already_verified");
  }
  const token = randomUUID();
  user.emailVerificationTokenHash = hashToken(token);
  user.emailVerificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await user.save();
  await emailService.sendEmailVerification({ email: user.email, fullName: user.fullName, token });
  return { message: "A new confirmation link has been sent." };
}

async function requestPasswordReset(email) {
  const user = await User.findOne({ email }).select("+passwordResetTokenHash");
  if (!user) {
    return { message: "If an account uses this email, a password reset link has been sent." };
  }
  const token = randomUUID();
  user.passwordResetTokenHash = hashToken(token);
  user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();
  try {
    await emailService.sendPasswordReset({ email: user.email, fullName: user.fullName, token });
  } catch (error) {
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = undefined;
    await user.save();
    throw error;
  }
  return { message: "If an account uses this email, a password reset link has been sent." };
}

async function resetPassword({ token, password }) {
  const user = await User.findOne({
    passwordResetTokenHash: hashToken(token),
    passwordResetExpiresAt: { $gt: new Date() }
  }).select("+passwordResetTokenHash");
  if (!user) {
    throw new AppError(400, "This password reset link is invalid or has expired.", "invalid_reset_token");
  }
  user.passwordHash = await bcrypt.hash(password, 12);
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  user.refreshSessions = [];
  await user.save();
  return { message: "Your password has been changed. You can now sign in." };
}

async function requestLoginOtp(phone) {
  msg91.assertConfigured();
  const userExists = await User.exists({ phone });
  if (userExists) {
    await msg91.sendOtp(phone);
  }
}

async function requestOwnPhoneOtp(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, "We could not find your account.", "user_not_found");
  }
  if (user.isPhoneVerified) {
    throw new AppError(409, "Your phone number is already verified.", "phone_already_verified");
  }
  await msg91.sendOtp(user.phone);
}

async function verifyPhoneWithOtp(phone, otp) {
  const isValid = await msg91.verifyOtp(phone, otp);
  if (!isValid) {
    throw new AppError(401, "That code didn't work. Check it and try again.", "invalid_otp");
  }
  const user = await User.findOne({ phone }).populate("business");
  if (!user) {
    throw new AppError(401, "That code didn't work. Check it and try again.", "invalid_otp");
  }
  user.isPhoneVerified = true;
  const session = await issueSession(user);
  return session;
}

async function verifyOwnPhoneWithOtp(userId, otp) {
  const user = await User.findById(userId).populate("business");
  if (!user) {
    throw new AppError(404, "We could not find your account.", "user_not_found");
  }
  const isValid = await msg91.verifyOtp(user.phone, otp);
  if (!isValid) {
    throw new AppError(401, "That code didn’t work. Check it and try again.", "invalid_otp");
  }
  user.isPhoneVerified = true;
  await user.save();
  return publicUser(user);
}

async function refreshSession(token) {
  if (!token) {
    throw new AppError(401, "Please sign in to continue.", "unauthorized");
  }
  const payload = normalizeRefreshToken(token);
  const user = await User.findById(payload.sub).populate("business");
  if (!user) {
    throw new AppError(401, "Your session has expired. Please sign in again.", "invalid_refresh_token");
  }

  const sessionIndex = user.refreshSessions.findIndex((session) => session.tokenId === payload.jti);
  if (sessionIndex < 0) {
    throw new AppError(401, "Your session has expired. Please sign in again.", "invalid_refresh_token");
  }
  const session = user.refreshSessions[sessionIndex];
  if (session.expiresAt <= new Date() || !hashesMatch(session.tokenHash, hashToken(token))) {
    user.refreshSessions.splice(sessionIndex, 1);
    await user.save();
    throw new AppError(401, "Your session has expired. Please sign in again.", "invalid_refresh_token");
  }

  user.refreshSessions.splice(sessionIndex, 1);
  return issueSession(user);
}

async function revokeRefreshSession(token) {
  if (!token || REFRESH_TOKEN_SECRET.length < 32) {
    return;
  }

  let payload;
  try {
    payload = jwt.verify(token, REFRESH_TOKEN_SECRET, { issuer: TOKEN_ISSUER });
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return;
    }
    throw error;
  }

  if (typeof payload === "string" || typeof payload.sub !== "string" || typeof payload.jti !== "string") {
    return;
  }
  const user = await User.findById(payload.sub);
  if (user) {
    user.refreshSessions = user.refreshSessions.filter((session) => session.tokenId !== payload.jti);
    await user.save();
  }
}

async function getCurrentUser(userId) {
  const user = await User.findById(userId).populate("business");
  if (!user) {
    throw new AppError(401, "Your account is no longer available. Please sign in again.", "user_not_found");
  }
  return publicUser(user);
}

module.exports = {
  REFRESH_COOKIE,
  confirmEmail,
  getCurrentUser,
  loginWithPassword,
  publicUser,
  refreshSession,
  register,
  requestPasswordReset,
  resendEmailConfirmation,
  requestLoginOtp,
  requestOwnPhoneOtp,
  revokeRefreshSession,
  resetPassword,
  verifyOwnPhoneWithOtp,
  verifyPhoneWithOtp
};
