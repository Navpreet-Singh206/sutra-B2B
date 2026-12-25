require("dotenv").config();

const env = {
  PORT: Number(process.env.PORT || 3000),
  MONGO_URI: process.env.MONGO_URI || "mongodb://127.0.0.1:27017/sutra",
  REDIS_HOST: process.env.REDIS_HOST || "127.0.0.1",
  REDIS_PORT: Number(process.env.REDIS_PORT || 6379),
  REDIS_PASSWORD: process.env.REDIS_PASSWORD || undefined,
  NODE_ENV: process.env.NODE_ENV || "development",
  ACCESS_TOKEN_SECRET: process.env.ACCESS_TOKEN_SECRET || "",
  REFRESH_TOKEN_SECRET: process.env.REFRESH_TOKEN_SECRET || "",
  ACCESS_TOKEN_TTL: process.env.ACCESS_TOKEN_TTL || "15m",
  REFRESH_TOKEN_TTL_DAYS: Number(process.env.REFRESH_TOKEN_TTL_DAYS || 7),
  COOKIE_SECURE: process.env.COOKIE_SECURE === "true",
  MSG91_AUTH_KEY: process.env.MSG91_AUTH_KEY || "",
  MSG91_TEMPLATE_ID: process.env.MSG91_TEMPLATE_ID || ""
};

if (!Number.isInteger(env.PORT) || env.PORT < 1 || env.PORT > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}

if (!Number.isInteger(env.REDIS_PORT) || env.REDIS_PORT < 1 || env.REDIS_PORT > 65535) {
  throw new Error("REDIS_PORT must be an integer between 1 and 65535.");
}

if (!Number.isInteger(env.REFRESH_TOKEN_TTL_DAYS) || env.REFRESH_TOKEN_TTL_DAYS < 1) {
  throw new Error("REFRESH_TOKEN_TTL_DAYS must be a positive integer.");
}

if (!/^\d+[smhd]$/.test(env.ACCESS_TOKEN_TTL)) {
  throw new Error("ACCESS_TOKEN_TTL must be a duration such as 15m or 1h.");
}

module.exports = env;
