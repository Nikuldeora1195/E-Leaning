const dotenv = require("dotenv");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/User");
const { normalizeEmail, isValidEmail } = require("../utils/validation");

dotenv.config();

const MIN_ADMIN_PASSWORD_LENGTH = 12;

const seedAdmin = async () => {
  const mongoUri = process.env.MONGO_URI;
  const adminName = (process.env.ADMIN_NAME || "").trim();
  const adminEmail = normalizeEmail(process.env.ADMIN_EMAIL);
  const adminPassword = process.env.ADMIN_PASSWORD || "";
  const promoteExisting = process.env.ADMIN_PROMOTE_EXISTING === "true";

  if (!mongoUri || !adminName || !adminEmail || !adminPassword) {
    throw new Error(
      "Required environment variables missing: MONGO_URI, ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD"
    );
  }

  if (!isValidEmail(adminEmail)) {
    throw new Error("ADMIN_EMAIL must be a valid email address");
  }

  if (adminPassword.length < MIN_ADMIN_PASSWORD_LENGTH) {
    throw new Error(
      `ADMIN_PASSWORD must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters long`
    );
  }

  await mongoose.connect(mongoUri);

  const existing = await User.findOne({ email: adminEmail });

  if (existing) {
    if (existing.role === "admin" && existing.isActive) {
      console.log("Admin account already exists and is active. No changes made.");
      return;
    }

    if (!promoteExisting) {
      console.log(
        "A user with ADMIN_EMAIL already exists with a non-admin role or disabled status. Set ADMIN_PROMOTE_EXISTING=true to explicitly promote/activate it."
      );
      return;
    }

    existing.name = adminName;
    existing.role = "admin";
    existing.isActive = true;
    await existing.save();
    console.log("Existing account explicitly promoted to active administrator.");
    return;
  }

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(adminPassword, salt);

  await User.create({
    name: adminName,
    email: adminEmail,
    password: hashedPassword,
    role: "admin",
    isActive: true,
    teacherRequestStatus: "none",
  });

  console.log("Administrator account created successfully.");
};

seedAdmin()
  .catch((error) => {
    console.error("Admin bootstrap failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
