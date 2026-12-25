const notificationService = require("../services/notification.service");

async function listMyNotifications(request, response) {
  const result = await notificationService.listMyNotifications(request.auth.userId);
  response.status(200).json(result);
}

async function markRead(request, response) {
  const notification = await notificationService.markNotificationRead(
    request.auth.userId,
    request.validatedParams.notificationId
  );
  response.status(200).json({ notification });
}

module.exports = { listMyNotifications, markRead };
