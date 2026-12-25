const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const { ACCESS_TOKEN_SECRET } = require("../config/env");
const { User } = require("../models/User");
const { AppError } = require("../utils/AppError");
const { locationUpdateSchema, shipmentIdParamsSchema } = require("../utils/trackingSchemas");
const shipmentService = require("../services/shipment.service");
const chatService = require("../services/chat.service");
const notificationService = require("../services/notification.service");
const { chatMessageSchema, orderIdParamsSchema } = require("../utils/chatSchemas");

function acknowledgement(callback, result) {
  if (typeof callback === "function") {
    callback(result);
  }
}

function configureSockets(server) {
  const io = new Server(server, { path: "/socket.io" });

  io.use((socket, next) => {
    if (ACCESS_TOKEN_SECRET.length < 32) {
      next(new Error("Live tracking is not configured. Please contact your administrator."));
      return;
    }
    const token = socket.handshake.auth?.token;
    if (typeof token !== "string" || !token) {
      next(new Error("Please sign in to follow this delivery."));
      return;
    }
    try {
      const payload = jwt.verify(token, ACCESS_TOKEN_SECRET, { issuer: "sutra" });
      if (
        typeof payload === "string" ||
        payload.type !== "access" ||
        typeof payload.sub !== "string" ||
        typeof payload.role !== "string"
      ) {
        next(new Error("Your sign-in has expired. Please sign in again."));
        return;
      }
      socket.data.user = { id: payload.sub, role: payload.role };
      next();
    } catch {
      next(new Error("Your sign-in has expired. Please sign in again."));
    }
  });

  shipmentService.setShipmentNotifier((shipment, delayAlert = false) => {
    io.to(`shipment:${shipment.id}`).emit("shipment:updated", shipment);
    if (delayAlert) {
      io.to(`shipment:${shipment.id}`).emit("shipment:delay", {
        message: "This delivery is running later than planned.",
        estimatedArrivalAt: shipment.estimatedArrivalAt
      });
    }
  });
  chatService.setChatNotifier((message) => {
    io.to(`order:${message.orderId}`).emit("chat:message", message);
  });
  notificationService.setNotificationNotifier((businessId, notification) => {
    io.to(`business:${businessId}`).emit("notification:new", notification);
  });

  io.on("connection", (socket) => {
    User.findById(socket.data.user.id)
      .select("business")
      .then((user) => {
        if (user?.business) {
          socket.join(`business:${user.business.toString()}`);
        }
      })
      .catch((error) => {
        console.error("Could not join the notification room:", error.name);
        socket.disconnect(true);
      });

    socket.on("shipment:subscribe", async (payload = {}, callback) => {
      try {
        const parsed = shipmentIdParamsSchema.safeParse({ shipmentId: payload?.shipmentId });
        if (!parsed.success) {
          acknowledgement(callback, { ok: false, message: "We couldn't find that delivery." });
          return;
        }
        const user = await User.findById(socket.data.user.id).select("role business");
        if (!user) {
          acknowledgement(callback, { ok: false, message: "Your account is no longer available." });
          return;
        }
        await shipmentService.findAccessibleShipment(user, parsed.data.shipmentId);
        socket.join(`shipment:${parsed.data.shipmentId}`);
        acknowledgement(callback, { ok: true });
      } catch (error) {
        acknowledgement(callback, {
          ok: false,
          message: error instanceof AppError ? error.message : "We couldn't join this delivery yet."
        });
      }
    });

    socket.on("shipment:location", async (payload = {}, callback) => {
      try {
        if (socket.data.user.role !== "driver") {
          acknowledgement(callback, { ok: false, message: "Only the assigned driver can update a delivery." });
          return;
        }
        const idResult = shipmentIdParamsSchema.safeParse({ shipmentId: payload.shipmentId });
        const locationResult = locationUpdateSchema.safeParse({ location: payload.location });
        if (!idResult.success || !locationResult.success) {
          acknowledgement(callback, { ok: false, message: "Check the delivery location and try again." });
          return;
        }
        const shipment = await shipmentService.updateDriverLocation(
          { _id: socket.data.user.id },
          idResult.data.shipmentId,
          locationResult.data.location
        );
        acknowledgement(callback, { ok: true, shipment });
      } catch (error) {
        acknowledgement(callback, {
          ok: false,
          message: error instanceof AppError ? error.message : "We couldn't update the delivery location."
        });
      }
    });

    socket.on("chat:subscribe", async (payload = {}, callback) => {
      try {
        const parsed = orderIdParamsSchema.safeParse({ orderId: payload?.orderId });
        if (!parsed.success) {
          acknowledgement(callback, { ok: false, message: "We couldn't find that order conversation." });
          return;
        }
        await chatService.assertOrderAccess(socket.data.user.id, parsed.data.orderId);
        socket.join(`order:${parsed.data.orderId}`);
        acknowledgement(callback, { ok: true });
      } catch (error) {
        acknowledgement(callback, {
          ok: false,
          message: error instanceof AppError ? error.message : "We couldn't join this conversation yet."
        });
      }
    });

    socket.on("chat:send", async (payload = {}, callback) => {
      try {
        const params = orderIdParamsSchema.safeParse({ orderId: payload?.orderId });
        const message = chatMessageSchema.safeParse({ text: payload?.text });
        if (!params.success || !message.success) {
          acknowledgement(callback, { ok: false, message: "Write a message and try again." });
          return;
        }
        const result = await chatService.sendOrderMessage(
          socket.data.user.id,
          params.data.orderId,
          message.data.text
        );
        acknowledgement(callback, { ok: true, message: result });
      } catch (error) {
        acknowledgement(callback, {
          ok: false,
          message: error instanceof AppError ? error.message : "We couldn't send that message."
        });
      }
    });
  });

  return io;
}

module.exports = { configureSockets };
