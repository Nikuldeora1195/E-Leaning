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
};

module.exports = { validateEnv };
