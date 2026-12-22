const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    // Allow production operators to disable autoIndex and verify readiness before creating unique indexes.
    const autoIndex = process.env.MONGOOSE_AUTO_INDEX !== "false";
    await mongoose.connect(process.env.MONGO_URI, { autoIndex });
    console.log("MongoDB connected");
  } catch (error) {
    console.error("MongoDB connection failed", error.message);
    process.exit(1);
  }
};

module.exports = connectDB;
