const { createApp } = require("./app");
const { connectDb } = require("./config/db");
const { PORT } = require("./config/env");
const { closeRedis, connectRedis } = require("./config/redis");
const mongoose = require("mongoose");
const { User } = require("./models/User");
const { Business } = require("./models/Business");
const { Shipment } = require("./models/Shipment");
const { Order } = require("./models/Order");
const { Quote } = require("./models/Quote");
const { RequestForQuote } = require("./models/RequestForQuote");
const { Message } = require("./models/Message");
const { Notification } = require("./models/Notification");
const { Payment } = require("./models/Payment");
const { Review } = require("./models/Review");
const { Dispute } = require("./models/Dispute");
const { Product } = require("./models/Product");
const { startReminderJobs, stopReminderJobs } = require("./jobs/reorderReminder.job");
const { configureSockets } = require("./sockets");

async function start() {
  await connectDb();
  await connectRedis();
  await Promise.all([
    User.init(),
    Business.init(),
    Product.init(),
    Order.init(),
    Shipment.init(),
    Quote.init(),
    RequestForQuote.init(),
    Message.init(),
    Notification.init(),
    Payment.init(),
    Review.init(),
    Dispute.init()
  ]);
  await startReminderJobs();

  const app = createApp();
  const server = require("node:http").createServer(app);
  const io = configureSockets(server);
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Sutra API listening on port ${PORT}.`);
  });

  let isShuttingDown = false;
  const shutdown = () => {
    if (isShuttingDown) {
      return;
    }
    isShuttingDown = true;

    io.close(async (error) => {
      if (error) {
        console.error("Socket server shutdown failed:", error.name);
        process.exitCode = 1;
      }

      try {
        await stopReminderJobs();
        await closeRedis();
        await mongoose.disconnect();
      } catch (shutdownError) {
        console.error("Service shutdown failed:", shutdownError.name);
        process.exitCode = 1;
      }
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start().catch((error) => {
  console.error("Startup failed while connecting to required services:", error.name);
  Promise.allSettled([closeRedis(), mongoose.disconnect()]).finally(() => {
    process.exitCode = 1;
  });
});
