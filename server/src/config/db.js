const mongoose = require("mongoose");
const { MONGO_URI } = require("./env");

async function connectDb() {
  await mongoose.connect(MONGO_URI);
}

module.exports = { connectDb };
