const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const {
  ALLOWED_IMAGE_TYPES,
  ALLOWED_MIME_TYPES,
  ALLOWED_ASSIGNMENT_DOC_TYPES,
  MAX_THUMBNAIL_SIZE_BYTES,
  MAX_VIDEO_SIZE_BYTES,
  MAX_DOCUMENT_SIZE_BYTES,
  getAllowedExtension,
} = require("../utils/fileValidation");
const { safeUnlink } = require("../services/storage.service");

// Staging directory is intentionally outside public /uploads so unverified files are never served.
const tempUploadDir = path.join(__dirname, "..", "storage", "tmp");

if (!fs.existsSync(tempUploadDir)) {
  fs.mkdirSync(tempUploadDir, { recursive: true });
}

const createUploader = ({ allowedMap, maxSizeBytes, errorMessage }) => {
  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, tempUploadDir);
    },
    filename: (_req, file, cb) => {
      const ext = getAllowedExtension(file.mimetype, file.originalname, allowedMap);
      if (!ext) {
        const err = new Error("Unsupported file type or extension");
        err.statusCode = 400;
        cb(err);
        return;
      }
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  });

  const fileFilter = (_req, file, cb) => {
    const ext = getAllowedExtension(file.mimetype, file.originalname, allowedMap);
    if (!ext) {
      const err = new Error(errorMessage);
      err.statusCode = 400;
      cb(err);
      return;
    }
    cb(null, true);
  };

  return multer({
    storage,
    fileFilter,
    limits: {
      fileSize: maxSizeBytes,
      files: 1,
    },
  });
};

const mediaUpload = createUploader({
  allowedMap: ALLOWED_MIME_TYPES,
  maxSizeBytes: MAX_VIDEO_SIZE_BYTES,
  errorMessage:
    "Only JPG, PNG, GIF, WebP images and MP4, WebM, MOV videos are allowed",
});

const thumbnailUpload = createUploader({
  allowedMap: ALLOWED_IMAGE_TYPES,
  maxSizeBytes: MAX_THUMBNAIL_SIZE_BYTES,
  errorMessage: "Only JPG, PNG, GIF, and WebP images up to 5 MB are allowed",
});

const documentUpload = createUploader({
  allowedMap: ALLOWED_ASSIGNMENT_DOC_TYPES,
  maxSizeBytes: MAX_DOCUMENT_SIZE_BYTES,
  errorMessage:
    "Only PDF, DOCX, TXT, and image (JPG, PNG, GIF, WebP) files up to 15 MB are allowed",
});

// Preserve default export compatibility with existing lesson media upload route.
module.exports = mediaUpload;
module.exports.mediaUpload = mediaUpload;
module.exports.thumbnailUpload = thumbnailUpload;
module.exports.documentUpload = documentUpload;
module.exports.safeUnlink = safeUnlink;
module.exports.tempUploadDir = tempUploadDir;
