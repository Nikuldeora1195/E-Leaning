const mongoose = require("mongoose");

const mediaAssetSchema = new mongoose.Schema(
  {
    provider: {
      type: String,
      enum: ["local", "cloudinary"],
      required: true,
    },
    assetId: {
      type: String,
      required: true,
      trim: true,
    },
    resourceType: {
      type: String,
      enum: ["image", "video", "raw"],
      default: "raw",
    },
    deliveryType: {
      type: String,
      enum: ["upload", "authenticated"],
      default: "authenticated",
    },
    format: {
      type: String,
      default: "",
      trim: true,
    },
    url: {
      type: String,
      default: "",
      trim: true,
    },
    mimeType: {
      type: String,
      default: "",
      trim: true,
    },
    bytes: {
      type: Number,
      default: 0,
    },
    originalName: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { _id: false }
);

const toPublicAssetSummary = (asset) => {
  if (!asset || !asset.assetId) return null;
  return {
    originalName: asset.originalName || "attachment",
    mimeType: asset.mimeType || "application/octet-stream",
    bytes: asset.bytes || 0,
    resourceType: asset.resourceType || "raw",
    format: asset.format || "",
  };
};

module.exports = {
  mediaAssetSchema,
  toPublicAssetSummary,
};
