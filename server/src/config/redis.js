const { createClient } = require("redis");
const { REDIS_HOST, REDIS_PASSWORD, REDIS_PORT } = require("./env");

const redisClient = createClient({
  socket: {
    host: REDIS_HOST,
    port: REDIS_PORT
  },
  password: REDIS_PASSWORD
});

redisClient.on("error", (error) => {
  console.error("Redis client error:", error.name);
});

async function connectRedis() {
  if (!redisClient.isOpen) {
    await redisClient.connect();
  }
}

async function closeRedis() {
  if (redisClient.isOpen) {
    await redisClient.quit();
  }
}

function getRedisClient() {
  return redisClient;
}

module.exports = { closeRedis, connectRedis, getRedisClient };
