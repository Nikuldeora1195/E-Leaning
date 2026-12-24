const validateEnv = () => {
  const required = ["MONGO_URI", "JWT_SECRET"];
  const missing = required.filter(
    (key) => !process.env[key] || !String(process.env[key]).trim()
  );

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(", ")}`
    );
  }

  if (String(process.env.JWT_SECRET).trim().length < 32) {
    console.warn(
      "SECURITY WARNING: JWT_SECRET is shorter than 32 characters. Use a long random secret in production."
    );
  }

  const rawProvider = String(process.env.STORAGE_PROVIDER || "local")
    .trim()
    .toLowerCase();

  if (rawProvider !== "local" && rawProvider !== "cloudinary") {
    throw new Error(
      `Invalid STORAGE_PROVIDER "${rawProvider}". Allowed values: "local", "cloudinary".`
    );
  }

  if (rawProvider === "cloudinary") {
    const hasCloudinaryUrl =
      typeof process.env.CLOUDINARY_URL === "string" &&
      process.env.CLOUDINARY_URL.trim().startsWith("cloudinary://");

    const missingCloudinary = [
      "CLOUDINARY_CLOUD_NAME",
      "CLOUDINARY_API_KEY",
      "CLOUDINARY_API_SECRET",
    ].filter((key) => !process.env[key] || !String(process.env[key]).trim());

    if (!hasCloudinaryUrl && missingCloudinary.length > 0) {
      throw new Error(
        `STORAGE_PROVIDER=cloudinary requires CLOUDINARY_URL or all of: ${missingCloudinary.join(", ")}`
      );
    }
  } else if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_LOCAL_STORAGE_IN_PROD !== "true"
  ) {
    throw new Error(
      "Production requires STORAGE_PROVIDER=cloudinary to avoid ephemeral local storage loss. Set ALLOW_LOCAL_STORAGE_IN_PROD=true only if using mounted persistent disk."
    );
  }

  if (process.env.NODE_ENV === "production") {
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
      console.warn(
        "CONFIG WARNING: SMTP is not fully configured; password reset emails will not be delivered."
      );
    }
    if (!process.env.FRONTEND_URL && !process.env.CORS_ALLOWED_ORIGINS) {
      console.warn(
        "CONFIG WARNING: FRONTEND_URL/CORS_ALLOWED_ORIGINS is empty; browser cross-origin requests will be rejected."
      );
    }
  }
};

module.exports = { validateEnv };
