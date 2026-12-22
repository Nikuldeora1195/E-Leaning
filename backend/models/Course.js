const mongoose = require("mongoose");
const { CATEGORY_SLUGS } = require("../constants/categories");
const { mediaAssetSchema } = require("./schemas/mediaAsset.schema");

const courseSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: CATEGORY_SLUGS,
      default: "other",
      trim: true,
      lowercase: true,
    },
    thumbnail: {
      type: mediaAssetSchema,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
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
  {
    timestamps: true,
  }
);

courseSchema.index({ createdBy: 1, isDeleted: 1, createdAt: -1 });
courseSchema.index({ isPublished: 1, isDeleted: 1, createdAt: -1 });
courseSchema.index({ isPublished: 1, isDeleted: 1, category: 1, createdAt: -1 });

module.exports = mongoose.model("Course", courseSchema);
