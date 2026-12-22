const fs = require("fs");
const path = require("path");

const ALLOWED_IMAGE_TYPES = new Map([
  ["image/jpeg", [".jpg", ".jpeg"]],
  ["image/png", [".png"]],
  ["image/gif", [".gif"]],
  ["image/webp", [".webp"]],
]);

const ALLOWED_VIDEO_TYPES = new Map([
  ["video/mp4", [".mp4"]],
  ["video/webm", [".webm"]],
  ["video/quicktime", [".mov"]],
]);

const ALLOWED_MIME_TYPES = new Map([
  ...ALLOWED_IMAGE_TYPES,
  ...ALLOWED_VIDEO_TYPES,
]);

const getAllowedExtension = (mimetype, originalname = "") => {
  const allowedExts = ALLOWED_MIME_TYPES.get(mimetype);
  if (!allowedExts) return null;

  const ext = path.extname(originalname).toLowerCase();
  if (allowedExts.includes(ext)) {
    return ext;
  }

  return null;
};

const readFileHeader = (filePath, length = 32) => {
  const fd = fs.openSync(filePath, "r");
  try {
    const buffer = Buffer.alloc(length);
    const bytesRead = fs.readSync(fd, buffer, 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    fs.closeSync(fd);
  }
};

const detectFileTypeFromHeader = (buffer) => {
  if (!buffer || buffer.length < 4) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // GIF: GIF87a or GIF89a
  if (buffer.length >= 6) {
    const ascii6 = buffer.subarray(0, 6).toString("ascii");
    if (ascii6 === "GIF87a" || ascii6 === "GIF89a") {
      return "image/gif";
    }
  }

  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  // WebM / Matroska EBML header: 1A 45 DF A3
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return "video/webm";
  }

  // MP4 / MOV ISO BMFF: ....ftyp<brand>
  if (
    buffer.length >= 12 &&
    buffer.subarray(4, 8).toString("ascii") === "ftyp"
  ) {
    const brand = buffer.subarray(8, 12).toString("ascii").toLowerCase();
    if (brand === "qt  ") {
      return "video/quicktime";
    }
    return "video/mp4";
  }

  return null;
};

const verifyUploadedFileSignature = (filePath, expectedMimetype) => {
  const header = readFileHeader(filePath, 32);
  const detected = detectFileTypeFromHeader(header);

  if (!detected) {
    return { valid: false, detected: null };
  }

  // Allow MP4/QuickTime ISO BMFF interchange where major brand may be qt or mp4/isom
  const isBmffMatch =
    (expectedMimetype === "video/mp4" ||
      expectedMimetype === "video/quicktime") &&
    (detected === "video/mp4" || detected === "video/quicktime");

  return {
    valid: detected === expectedMimetype || isBmffMatch,
    detected,
  };
};

module.exports = {
  ALLOWED_IMAGE_TYPES,
  ALLOWED_VIDEO_TYPES,
  ALLOWED_MIME_TYPES,
  getAllowedExtension,
  detectFileTypeFromHeader,
  verifyUploadedFileSignature,
};
