const mongoose = require("mongoose");

const certificateSchema = new mongoose.Schema(
  {
    verificationCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    enrollment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Enrollment",
      required: true,
      unique: true,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },
    // Immutable historical snapshots preserved even if user/course changes or course is archived.
    studentNameSnapshot: {
      type: String,
      required: true,
      trim: true,
    },
    courseTitleSnapshot: {
      type: String,
      required: true,
      trim: true,
    },
    instructorNameSnapshot: {
      type: String,
      default: "Instructor",
      trim: true,
    },
    completedAt: {
      type: Date,
      required: true,
    },
    issuedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

certificateSchema.index({ student: 1, issuedAt: -1 });

module.exports = mongoose.model("Certificate", certificateSchema);
