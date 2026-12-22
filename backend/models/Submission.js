const mongoose = require("mongoose");
const { mediaAssetSchema } = require("./schemas/mediaAsset.schema");

const submissionSchema = new mongoose.Schema(
  {
    assignment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Assignment",
      required: true,
    },
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    textResponse: {
      type: String,
      default: "",
      trim: true,
      maxlength: 10000,
    },
    attachment: {
      type: mediaAssetSchema,
      default: null,
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ["submitted", "resubmitted", "graded"],
      default: "submitted",
    },
    marksAwarded: {
      type: Number,
      default: null,
      min: 0,
    },
    feedback: {
      type: String,
      default: "",
      trim: true,
      maxlength: 3000,
    },
    gradedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    gradedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

submissionSchema.index({ assignment: 1, student: 1 }, { unique: true });
submissionSchema.index({ course: 1, student: 1 });
submissionSchema.index({ assignment: 1, status: 1, submittedAt: -1 });

module.exports = mongoose.model("Submission", submissionSchema);
