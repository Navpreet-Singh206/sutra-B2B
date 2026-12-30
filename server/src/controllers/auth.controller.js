const { COOKIE_SECURE, REFRESH_TOKEN_TTL_DAYS } = require("../config/env");
const authService = require("../services/auth.service");

const refreshCookieOptions = {
  httpOnly: true,
  secure: COOKIE_SECURE,
  sameSite: "lax",
  path: "/api/auth"
};

function setRefreshCookie(response, refreshToken) {
  response.cookie(authService.REFRESH_COOKIE, refreshToken, {
    ...refreshCookieOptions,
    maxAge: REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000
  });
}

function clearRefreshCookie(response) {
  response.clearCookie(authService.REFRESH_COOKIE, refreshCookieOptions);
}

async function register(request, response) {
  const result = await authService.register(request.validatedBody);
  response.status(201).json(result);
}

async function confirmEmail(request, response) {
  const result = await authService.confirmEmail(request.validatedBody.token);
  response.status(200).json(result);
}

async function resendEmail(request, response) {
  const result = await authService.resendEmailConfirmation(request.validatedBody.email);
  response.status(202).json(result);
}

async function requestPasswordReset(request, response) {
  const result = await authService.requestPasswordReset(request.validatedBody.email);
  response.status(202).json(result);
}

async function resetPassword(request, response) {
  const result = await authService.resetPassword(request.validatedBody);
  response.status(200).json(result);
}

async function login(request, response) {
  const session = await authService.loginWithPassword(request.validatedBody);
  setRefreshCookie(response, session.refreshToken);
  response.status(200).json({
    accessToken: session.accessToken,
    user: session.user
  });
}

async function sendOtp(request, response) {
  await authService.requestLoginOtp(request.validatedBody.phone);
  response.status(202).json({
    message: "If an account uses this number, a code has been sent."
  });
}

async function verifyOtp(request, response) {
  const session = await authService.verifyPhoneWithOtp(
    request.validatedBody.phone,
    request.validatedBody.otp
  );
  setRefreshCookie(response, session.refreshToken);
  response.status(200).json({
    accessToken: session.accessToken,
    user: session.user
  });
}

async function sendOwnPhoneOtp(request, response) {
  await authService.requestOwnPhoneOtp(request.auth.userId);
  response.status(202).json({ message: "A verification code has been sent to your phone." });
}

async function verifyOwnPhoneOtp(request, response) {
  const user = await authService.verifyOwnPhoneWithOtp(
    request.auth.userId,
    request.validatedBody.otp
  );
  response.status(200).json({ user });
}

async function refresh(request, response) {
  const session = await authService.refreshSession(
    request.cookies[authService.REFRESH_COOKIE]
  );
  setRefreshCookie(response, session.refreshToken);
  response.status(200).json({
    accessToken: session.accessToken,
    user: session.user
  });
}

async function logout(request, response) {
  await authService.revokeRefreshSession(request.cookies[authService.REFRESH_COOKIE]);
  clearRefreshCookie(response);
  response.status(204).end();
}

async function me(request, response) {
  const user = await authService.getCurrentUser(request.auth.userId);
  response.status(200).json({ user });
}

module.exports = {
  confirmEmail,
  login,
  logout,
  me,
  refresh,
  register,
  resendEmail,
  requestPasswordReset,
  resetPassword,
  sendOtp,
  sendOwnPhoneOtp,
  verifyOtp,
  verifyOwnPhoneOtp
};
