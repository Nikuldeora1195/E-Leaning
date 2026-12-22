const mongoose = require("mongoose");
const { mediaAssetSchema } = require("./schemas/mediaAsset.schema");

const assignmentSchema = new mongoose.Schema(
  {
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    instructions: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },
    dueDate: {
      type: Date,
      required: true,
    },
    maxMarks: {
      type: Number,
      required: true,
      min: 1,
      max: 1000,
    },
    allowResubmission: {
      type: Boolean,
      default: true,
    },
    attachment: {
      type: mediaAssetSchema,
      default: null,
    },
    isPublished: {
      type: Boolean,
      default: false,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

assignmentSchema.index({ course: 1, isDeleted: 1, isPublished: 1, dueDate: 1 });
assignmentSchema.index({ createdBy: 1, isDeleted: 1, createdAt: -1 });

module.exports = mongoose.model("Assignment", assignmentSchema);
