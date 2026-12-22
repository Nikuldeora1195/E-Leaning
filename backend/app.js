const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const path = require("path");

const healthRoutes = require("./routes/health.routes");
const publicRoutes = require("./routes/public.routes");
const authRoutes = require("./routes/auth.routes");
const userRoutes = require("./routes/user.routes");
const courseRoutes = require("./routes/course.routes");
const enrollmentRoutes = require("./routes/enrollment.routes");
const notificationRoutes = require("./routes/notification.routes");
const contentRoutes = require("./routes/content.routes");
const adminRoutes = require("./routes/admin.routes");
const certificateRoutes = require("./routes/certificate.routes");
const quizRoutes = require("./routes/quiz.routes");
const reviewRoutes = require("./routes/review.routes");
const assignmentRoutes = require("./routes/assignment.routes");
const errorHandler = require("./middleware/error.middleware");

const parseOrigins = (raw) =>
  (raw || "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

const createApp = () => {
  const app = express();
  const isProduction = process.env.NODE_ENV === "production";
  const isTest = process.env.NODE_ENV === "test";

  // Trust proxy in production (or when explicitly configured) so req.protocol & IP rate limits work behind Render/proxies.
  if (process.env.TRUST_PROXY !== undefined) {
    const parsed = Number(process.env.TRUST_PROXY);
    app.set(
      "trust proxy",
      Number.isNaN(parsed) ? process.env.TRUST_PROXY === "true" : parsed
    );
  } else if (isProduction) {
    app.set("trust proxy", 1);
  }

  // Build explicit CORS allowlist (no wildcard *.vercel.app matching).
  const devOrigins = isProduction
    ? []
    : [
        "http://localhost:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5174",
      ];

  const configuredOrigins = [
    ...parseOrigins(process.env.FRONTEND_URL),
    ...parseOrigins(process.env.CORS_ALLOWED_ORIGINS),
  ];

  const allowedOrigins = new Set([...devOrigins, ...configuredOrigins]);

  const corsOptions = {
    origin: (origin, callback) => {
      // Allow non-browser requests (health checks, server-to-server, curl)
      if (!origin) {
        return callback(null, true);
      }

      const normalized = origin.trim().replace(/\/+$/, "");
      if (allowedOrigins.has(normalized)) {
        return callback(null, true);
      }

      const err = new Error("Origin not allowed by CORS");
      err.statusCode = 403;
      return callback(err);
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
  };

  // Security headers compatible with cross-origin frontend media playback.
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
      crossOriginEmbedderPolicy: false,
    })
  );

  // Apply CORS before body parsers and routes so errors/preflights include CORS headers.
  app.use(cors(corsOptions));

  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));

  // Rate limiters (disabled during automated tests unless explicitly enabled)
  if (!isTest) {
    const generalLimiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: Number(process.env.API_RATE_LIMIT_MAX) || 300,
      standardHeaders: true,
      legacyHeaders: false,
      message: { message: "Too many requests. Please try again later." },
    });

    const authLimiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: Number(process.env.AUTH_RATE_LIMIT_MAX) || 20,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        message: "Too many authentication attempts. Please try again later.",
      },
    });

    const passwordResetLimiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: Number(process.env.PASSWORD_RESET_RATE_LIMIT_MAX) || 10,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        message: "Too many password reset requests. Please try again later.",
      },
    });

    app.use("/api", generalLimiter);
    app.use("/api/auth/forgot-password", passwordResetLimiter);
    app.use("/api/auth/reset-password", passwordResetLimiter);
    app.use("/api/auth", authLimiter);
  }

  app.get("/", (_req, res) => {
    res.send("LearnMax Backend is Live!");
  });

  app.use(
    "/uploads",
    express.static(path.join(__dirname, "uploads"), {
      dotfiles: "ignore",
      index: false,
    })
  );

  app.use("/api/health", healthRoutes);
  app.use("/api/public", publicRoutes);
  app.use("/api/auth", authRoutes);
  app.use("/api/users", userRoutes);
  app.use("/api/courses", courseRoutes);
  app.use("/api/enroll", enrollmentRoutes);
  app.use("/api/notifications", notificationRoutes);
  app.use("/api/content", contentRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/certificates", certificateRoutes);
  app.use("/api/quizzes", quizRoutes);
  app.use("/api/reviews", reviewRoutes);
  app.use("/api/assignments", assignmentRoutes);

  // Debug/test routes disabled in production (must be explicitly opted in outside production).
  if (!isProduction && process.env.ENABLE_DEBUG_ROUTES === "true") {
    app.use("/api/protected", require("./routes/protected.routes"));
    app.use("/api/role-test", require("./routes/role-test.routes"));
  }

  app.use((_req, res) => {
    res.status(404).json({ message: "Route not found" });
  });

  app.use(errorHandler);

  return app;
};

module.exports = createApp;
