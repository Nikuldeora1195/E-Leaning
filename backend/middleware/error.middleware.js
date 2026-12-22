const multer = require("multer");

const errorHandler = (err, _req, res, _next) => {
  const isProduction = process.env.NODE_ENV === "production";

  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ message: "File exceeds maximum allowed size" });
    }
    return res.status(400).json({ message: "Invalid file upload request" });
  }

  if (err?.name === "CastError") {
    return res.status(400).json({ message: "Invalid resource identifier" });
  }

  if (err?.name === "ValidationError") {
    return res.status(400).json({ message: "Invalid request data" });
  }

  if (err?.code === 11000) {
    return res.status(409).json({ message: "Resource already exists" });
  }

  if (err?.name === "JsonWebTokenError" || err?.name === "TokenExpiredError") {
    return res.status(401).json({ message: "Not authorized, invalid token" });
  }

  const explicitStatus = err?.statusCode || (res.statusCode !== 200 ? res.statusCode : 500);
  const statusCode = explicitStatus >= 400 && explicitStatus < 600 ? explicitStatus : 500;

  if (statusCode >= 500 && !isProduction && process.env.NODE_ENV !== "test") {
    console.error("Unhandled server error:", err?.message || err);
  }

  const safeMessage =
    statusCode >= 500 && isProduction
      ? "Internal Server Error"
      : err?.message || "Internal Server Error";

  res.status(statusCode).json({
    message: safeMessage,
  });
};

module.exports = errorHandler;
