const { Business } = require("../models/Business");
const { Notification } = require("../models/Notification");
const { AppError } = require("../utils/AppError");

let notifyRealtime = () => {};

function setNotificationNotifier(notifier) {
  notifyRealtime = notifier;
}

function notificationView(notification) {
  return {
    id: notification._id.toString(),
    type: notification.type,
    title: notification.title,
    body: notification.body,
    link: notification.link,
    readAt: notification.readAt,
    createdAt: notification.createdAt
  };
}

async function createBusinessNotification(input) {
  const notification = input.dedupeKey
    ? await Notification.findOneAndUpdate(
        { dedupeKey: input.dedupeKey },
        { $setOnInsert: input },
        { new: true, upsert: true, runValidators: true }
      )
    : await Notification.create(input);
  const view = notificationView(notification);
  notifyRealtime(notification.recipientBusiness.toString(), view);
  return view;
}

async function createNotificationsBestEffort(inputs) {
  const results = await Promise.allSettled(inputs.map((input) => createBusinessNotification(input)));
  for (const result of results) {
    if (result.status === "rejected") {
      console.error("Could not save an in-app notification:", result.reason?.name || "Error");
    }
  }
}

async function findRecipientBusiness(userId) {
  const business = await Business.findOne({ owner: userId }).select("_id");
  if (!business) {
    throw new AppError(404, "We could not find a business profile for your account.", "business_not_found");
  }
  return business;
}

async function listMyNotifications(userId) {
  const business = await findRecipientBusiness(userId);
  const [notifications, unreadCount] = await Promise.all([
    Notification.find({ recipientBusiness: business._id }).sort({ createdAt: -1 }).limit(50),
    Notification.countDocuments({ recipientBusiness: business._id, readAt: null })
  ]);
  return { notifications: notifications.map(notificationView), unreadCount };
}

async function markNotificationRead(userId, notificationId) {
  const business = await findRecipientBusiness(userId);
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, recipientBusiness: business._id },
    { $set: { readAt: new Date() } },
    { new: true }
  );
  if (!notification) {
    throw new AppError(404, "We couldn't find that notification.", "notification_not_found");
  }
  return notificationView(notification);
}

module.exports = {
  createBusinessNotification,
  createNotificationsBestEffort,
  listMyNotifications,
  markNotificationRead,
  setNotificationNotifier
};
