const nodemailer = require("nodemailer");
const {
  APP_URL,
  EMAIL_FROM,
  SMTP_HOST,
  SMTP_PORT,
  SMTP_SECURE,
  SMTP_USER,
  SMTP_PASS
} = require("../config/env");
const { AppError } = require("../utils/AppError");

function assertConfigured() {
  if (!SMTP_HOST || !EMAIL_FROM) {
    throw new AppError(
      503,
      "Confirmation email is unavailable because SMTP_HOST and EMAIL_FROM are missing in .env.",
      "email_not_configured"
    );
  }
}

function createTransport() {
  assertConfigured();
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_SECURE,
    auth: SMTP_USER || SMTP_PASS ? { user: SMTP_USER, pass: SMTP_PASS } : undefined
  });
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

async function sendEmailVerification({ email, fullName, token }) {
  const link = `${APP_URL.replace(/\/$/, "")}/confirm-email?token=${encodeURIComponent(token)}`;
  const safeName = escapeHtml(fullName);
  const safeLink = escapeHtml(link);
  try {
    await createTransport().sendMail({
      from: EMAIL_FROM,
      to: email,
      subject: "Confirm your Sutra email address",
      text: `Hi ${fullName},\n\nConfirm your Sutra email address by opening this link:\n${link}\n\nThis link expires in 24 hours.`,
      html: `<p>Hi ${safeName},</p><p>Confirm your Sutra email address by opening the link below.</p><p><a href="${safeLink}">Confirm my email</a></p><p>This link expires in 24 hours.</p>`
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(
      502,
      "We couldn't send the confirmation email. Check SMTP settings and try again.",
      "email_provider_error"
    );
  }
}

async function sendPasswordReset({ email, fullName, token }) {
  const link = `${APP_URL.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(token)}`;
  const safeName = escapeHtml(fullName);
  const safeLink = escapeHtml(link);
  try {
    await createTransport().sendMail({
      from: EMAIL_FROM,
      to: email,
      subject: "Reset your Sutra password",
      text: `Hi ${fullName},\n\nReset your Sutra password by opening this link:\n${link}\n\nThis link expires in 30 minutes. If you did not request this, ignore this email.`,
      html: `<p>Hi ${safeName},</p><p>Reset your Sutra password by opening the link below.</p><p><a href="${safeLink}">Reset my password</a></p><p>This link expires in 30 minutes. If you did not request this, ignore this email.</p>`
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(
      502,
      "We couldn't send the password reset email. Check SMTP settings and try again.",
      "email_provider_error"
    );
  }
}

module.exports = { sendEmailVerification, sendPasswordReset };
