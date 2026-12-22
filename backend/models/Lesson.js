const mongoose = require("mongoose");
const { mediaAssetSchema } = require("./schemas/mediaAsset.schema");

const lessonSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    imageUrl: {
      type: String,
      default: "",
    },
    videoUrl: {
      type: String,
      default: "",
    },
    imageAsset: {
      type: mediaAssetSchema,
      default: null,
    },
    videoAsset: {
      type: mediaAssetSchema,
      default: null,
    },
    section: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Section",
      required: true,
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

lessonSchema.index({ section: 1, order: 1 });

module.exports = mongoose.model("Lesson", lessonSchema);
