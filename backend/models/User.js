const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    password: {
      type: String,
      required: true,
      select: false
    },
    role: {
      type: String,
      enum: ["student", "teacher", "admin"],
      default: "student"
    },
    teacherRequestStatus: {
      type: String,
      enum: ["none", "requested", "approved", "rejected"],
      default: "none"
    },
    isActive: {
  type: Boolean,
  default: true
}

  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("User", userSchema);
