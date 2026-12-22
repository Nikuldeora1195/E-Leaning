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

const ALLOWED_DOCUMENT_TYPES = new Map([
  ["application/pdf", [".pdf"]],
  ["text/plain", [".txt"]],
  [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    [".docx"],
  ],
]);

const ALLOWED_MIME_TYPES = new Map([
  ...ALLOWED_IMAGE_TYPES,
  ...ALLOWED_VIDEO_TYPES,
]);

const ALLOWED_ASSIGNMENT_DOC_TYPES = new Map([
  ...ALLOWED_DOCUMENT_TYPES,
  ...ALLOWED_IMAGE_TYPES,
]);

const MAX_THUMBNAIL_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_DOCUMENT_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

const getAllowedExtension = (
  mimetype,
  originalname = "",
  allowedMap = ALLOWED_MIME_TYPES
) => {
  const allowedExts = allowedMap.get(mimetype);
  if (!allowedExts) return null;

  const ext = path.extname(originalname).toLowerCase();
  if (allowedExts.includes(ext)) {
    return ext;
  }

  return null;
};

const readFileHeader = (filePath, length = 64) => {
  const fd = fs.openSync(filePath, "r");
  try {
    const buffer = Buffer.alloc(length);
    const bytesRead = fs.readSync(fd, buffer, 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    fs.closeSync(fd);
  }
};

const isLikelyPlainText = (buffer) => {
  if (!buffer || buffer.length === 0) return false;
  for (let i = 0; i < buffer.length; i += 1) {
    const byte = buffer[i];
    // Reject NUL bytes and disallowed ASCII control characters (allow \t, \n, \r)
    if (
      byte === 0x00 ||
      (byte < 0x09) ||
      (byte > 0x0d && byte < 0x20)
    ) {
      return false;
    }
  }
  return true;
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

  // PDF: %PDF-
  if (
    buffer.length >= 5 &&
    buffer.subarray(0, 5).toString("ascii") === "%PDF-"
  ) {
    return "application/pdf";
  }

  // ZIP-based OOXML (DOCX): PK 03 04 (or empty/spanned PK header)
  if (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    ((buffer[2] === 0x03 && buffer[3] === 0x04) ||
      (buffer[2] === 0x05 && buffer[3] === 0x06) ||
      (buffer[2] === 0x07 && buffer[3] === 0x08))
  ) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }

  return null;
};

const verifyUploadedFileSignature = (filePath, expectedMimetype) => {
  const header = readFileHeader(filePath, 512);

  if (expectedMimetype === "text/plain") {
    const binaryMatch = detectFileTypeFromHeader(header);
    if (binaryMatch) {
      return { valid: false, detected: binaryMatch };
    }
    const validText = isLikelyPlainText(header);
    return {
      valid: validText,
      detected: validText ? "text/plain" : null,
    };
  }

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

const getResourceTypeFromMime = (mimeType = "") => {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  return "raw";
};

const sanitizeOriginalFilename = (name = "file") => {
  const base = path.basename(String(name)).replace(/[\r\n"]/g, "");
  return base.replace(/[^a-zA-Z0-9._ -]/g, "_").slice(0, 120) || "file";
};

module.exports = {
  ALLOWED_IMAGE_TYPES,
  ALLOWED_VIDEO_TYPES,
  ALLOWED_DOCUMENT_TYPES,
  ALLOWED_MIME_TYPES,
  ALLOWED_ASSIGNMENT_DOC_TYPES,
  MAX_THUMBNAIL_SIZE_BYTES,
  MAX_IMAGE_SIZE_BYTES,
  MAX_DOCUMENT_SIZE_BYTES,
  MAX_VIDEO_SIZE_BYTES,
  getAllowedExtension,
  detectFileTypeFromHeader,
  verifyUploadedFileSignature,
  getResourceTypeFromMime,
  sanitizeOriginalFilename,
};
