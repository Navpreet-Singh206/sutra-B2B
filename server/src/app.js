const express = require("express");
const mongoose = require("mongoose");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const { getRedisClient } = require("./config/redis");
const authRoutes = require("./routes/auth.routes");
const businessRoutes = require("./routes/business.routes");
const orderRoutes = require("./routes/order.routes");
const productRoutes = require("./routes/product.routes");
const shipmentRoutes = require("./routes/shipment.routes");
const quoteRoutes = require("./routes/quote.routes");
const chatRoutes = require("./routes/chat.routes");
const notificationRoutes = require("./routes/notification.routes");
const paymentRoutes = require("./routes/payment.routes");
const invoiceRoutes = require("./routes/invoice.routes");
const { errorHandler, notFoundHandler } = require("./middleware/errorHandler");

function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(express.json({ limit: "32kb" }));
  app.use(cookieParser());

  app.get("/api/healthz", (_request, response) => {
    response.status(200).json({ status: "ok" });
  });

  app.get("/api/readyz", (_request, response) => {
    const mongodbReady = mongoose.connection.readyState === 1;
    const redisReady = getRedisClient().isReady;

    if (!mongodbReady || !redisReady) {
      return response.status(503).json({
        status: "not_ready",
        dependencies: {
          mongodb: mongodbReady ? "connected" : "disconnected",
          redis: redisReady ? "connected" : "disconnected"
        }
      });
    }

    return response.status(200).json({
      status: "ready",
      dependencies: {
        mongodb: "connected",
        redis: "connected"
      }
    });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/business", businessRoutes);
  app.use("/api/products", productRoutes);
  app.use("/api/orders", orderRoutes);
  app.use("/api/shipments", shipmentRoutes);
  app.use("/api/quotes", quoteRoutes);
  app.use("/api/chat", chatRoutes);
  app.use("/api/notifications", notificationRoutes);
  app.use("/api/payments", paymentRoutes);
  app.use("/api/invoices", invoiceRoutes);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
