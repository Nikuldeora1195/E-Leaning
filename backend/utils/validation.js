const mongoose = require("mongoose");

const isValidObjectId = (id) =>
  typeof id === "string" && mongoose.Types.ObjectId.isValid(id);

const normalizeEmail = (email) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";

const isValidEmail = (email) =>
  typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const sanitizeUser = (user) => {
  if (!user) return null;
  const plain = typeof user.toObject === "function" ? user.toObject() : user;

  return {
    _id: plain._id,
    name: plain.name,
    email: plain.email,
    role: plain.role,
    teacherRequestStatus: plain.teacherRequestStatus || "none",
    isActive: Boolean(plain.isActive),
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

module.exports = {
  isValidObjectId,
  normalizeEmail,
  isValidEmail,
  sanitizeUser,
};
