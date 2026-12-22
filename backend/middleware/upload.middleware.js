const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const { getAllowedExtension } = require("../utils/fileValidation");

const uploadsDir = path.join(__dirname, "..", "uploads");

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    const ext = getAllowedExtension(file.mimetype, file.originalname);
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
  const ext = getAllowedExtension(file.mimetype, file.originalname);

  if (!ext) {
    const err = new Error(
      "Only JPG, PNG, GIF, WebP images and MP4, WebM, MOV videos are allowed"
    );
    err.statusCode = 400;
    cb(err);
    return;
  }

  cb(null, true);
};

module.exports = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024,
    files: 1,
  },
});
