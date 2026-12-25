const { Queue, Worker } = require("bullmq");
const { REDIS_HOST, REDIS_PASSWORD, REDIS_PORT } = require("../config/env");
const { Notification } = require("../models/Notification");
const { Payment } = require("../models/Payment");
const { Product } = require("../models/Product");
const { createBusinessNotification } = require("../services/notification.service");

const QUEUE_NAME = "sutra-reminders";
const DAILY_INTERVAL = 24 * 60 * 60 * 1000;
const connection = {
  host: REDIS_HOST,
  port: REDIS_PORT,
  password: REDIS_PASSWORD,
  maxRetriesPerRequest: null
};

let queue;
let worker;

function dayKey(date) {
  return date.toISOString().slice(0, 10);
}

async function sendReorderReminders(now) {
  const products = await Product.find({
    isActive: true,
    $expr: { $lte: ["$stockQuantity", "$reorderThreshold"] }
  })
    .select("_id name sellerBusiness stockQuantity unit")
    .limit(1000);
  const keyDate = dayKey(now);
  for (const product of products) {
    await createBusinessNotification({
      recipientBusiness: product.sellerBusiness,
      type: "reorder_reminder",
      title: "A product is running low",
      body: `${product.name} has ${product.stockQuantity} ${product.unit} left.`,
      link: "/app/inventory",
      dedupeKey: `reorder:${product._id.toString()}:${keyDate}`
    });
  }
}

async function sendPaymentReminders(now) {
  const cutoff = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
  const charges = await Payment.find({
    entryType: "charge",
    status: "due",
    createdAt: { $lte: cutoff },
    $expr: { $gt: ["$amountPaise", "$amountPaidPaise"] }
  })
    .select("_id order buyerBusiness amountPaise amountPaidPaise")
    .limit(1000);
  const keyDate = dayKey(now);
  for (const charge of charges) {
    const balance = (charge.amountPaise - charge.amountPaidPaise) / 100;
    await createBusinessNotification({
      recipientBusiness: charge.buyerBusiness,
      type: "payment_reminder",
      title: "A payment is still due",
      body: `INR ${balance.toFixed(2)} is still due for an order.`,
      link: "/app/payments",
      dedupeKey: `payment:${charge.order.toString()}:${keyDate}`
    });
  }
}

async function processReminderJob(job) {
  if (job.name !== "daily-check") {
    throw new Error(`Unknown reminder job: ${job.name}`);
  }
  const now = new Date();
  await sendReorderReminders(now);
  await sendPaymentReminders(now);
}

async function startReminderJobs() {
  queue = new Queue(QUEUE_NAME, {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: "exponential", delay: 60_000 },
      removeOnComplete: 100,
      removeOnFail: 100
    }
  });
  worker = new Worker(QUEUE_NAME, processReminderJob, { connection, concurrency: 1 });
  worker.on("failed", (job, error) => {
    console.error(`Reminder job ${job?.name || "unknown"} failed:`, error.name);
  });
  await Promise.all([queue.waitUntilReady(), worker.waitUntilReady()]);
  const repeatableJobs = await queue.getRepeatableJobs();
  if (!repeatableJobs.some((job) => job.name === "daily-check")) {
    await queue.add("daily-check", {}, { repeat: { every: DAILY_INTERVAL } });
  }
}

async function stopReminderJobs() {
  await Promise.all([worker?.close(), queue?.close()]);
  worker = undefined;
  queue = undefined;
}

module.exports = { startReminderJobs, stopReminderJobs };
