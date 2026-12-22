const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { sendPasswordResetEmail } = require("../services/email.service");
const { normalizeEmail, isValidEmail } = require("../utils/validation");

const MIN_PASSWORD_LENGTH = 8;
const RESET_TOKEN_TTL_MINUTES = 30;
const GENERIC_RESET_MESSAGE =
  "If an active account exists for that email, we have sent password reset instructions.";

const hashResetToken = (rawToken) =>
  crypto.createHash("sha256").update(String(rawToken)).digest("hex");

const getFrontendBaseUrl = () => {
  const explicit = (process.env.FRONTEND_APP_URL || "").trim();
  if (explicit) return explicit.replace(/\/+$/, "");

  const firstOrigin = (process.env.FRONTEND_URL || "")
    .split(",")
    .map((item) => item.trim())
    .find(Boolean);

  return (firstOrigin || "http://localhost:5173").replace(/\/+$/, "");
};

const registerUser = async (req, res) => {
  try {
    const { name, email, password, teacherAccessRequested } = req.body || {};

    const trimmedName = typeof name === "string" ? name.trim() : "";
    const normalizedEmail = normalizeEmail(email);

    if (!trimmedName || !normalizedEmail || typeof password !== "string") {
      return res.status(400).json({
        message: "Name, email, and password are required",
      });
    }

    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({ message: "Please enter a valid email" });
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`,
      });
    }

    const userExists = await User.findOne({ email: normalizedEmail }).select(
      "_id"
    );
    if (userExists) {
      return res.status(400).json({ message: "User already exists" });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Public registration always creates a student account; ignore any client-supplied role.
    const user = await User.create({
      name: trimmedName,
      email: normalizedEmail,
      password: hashedPassword,
      role: "student",
      teacherRequestStatus:
        teacherAccessRequested === true ? "requested" : "none",
    });

    res.status(201).json({
      message: "User registered successfully",
      userId: user._id,
    });
  } catch (error) {
    if (error && error.code === 11000) {
      return res.status(400).json({ message: "User already exists" });
    }
    res.status(500).json({ message: "Registration failed" });
  }
};

const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail || typeof password !== "string" || !password) {
      return res.status(400).json({
        message: "Email and password are required",
      });
    }

    const user = await User.findOne({ email: normalizedEmail }).select(
      "+password"
    );
    if (!user) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

    if (!user.isActive) {
      return res.status(403).json({
        message: "Account is disabled. Please contact an administrator.",
      });
    }

    const token = jwt.sign(
      {
        id: user._id.toString(),
        role: user.role,
        name: user.name,
        email: user.email,
        tv: typeof user.tokenVersion === "number" ? user.tokenVersion : 0,
      },
      process.env.JWT_SECRET,
      { expiresIn: "2d" }
    );

    res.json({
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        teacherRequestStatus: user.teacherRequestStatus,
      },
    });
  } catch {
    res.status(500).json({ message: "Login failed" });
  }
};

const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body || {};
    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
      return res.status(400).json({ message: "Please enter a valid email" });
    }

    const user = await User.findOne({ email: normalizedEmail }).select(
      "name email isActive resetPasswordTokenHash resetPasswordExpiresAt"
    );

    // Always return a generic message to prevent account enumeration.
    if (!user || !user.isActive) {
      return res.status(200).json({ message: GENERIC_RESET_MESSAGE });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = hashResetToken(rawToken);
    const expiresAt = new Date(
      Date.now() + RESET_TOKEN_TTL_MINUTES * 60 * 1000
    );

    // Overwriting the stored hash invalidates any previously issued reset token.
    user.resetPasswordTokenHash = tokenHash;
    user.resetPasswordExpiresAt = expiresAt;
    await user.save();

    const resetUrl = `${getFrontendBaseUrl()}/reset-password/${rawToken}`;

    try {
      await sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        resetUrl,
        expiresMinutes: RESET_TOKEN_TTL_MINUTES,
      });
    } catch {
      // Do not leak delivery errors or account existence to callers.
    }

    return res.status(200).json({ message: GENERIC_RESET_MESSAGE });
  } catch {
    return res.status(500).json({ message: "Unable to process password reset request" });
  }
};

const resetPassword = async (req, res) => {
  try {
    const { token, password } = req.body || {};
    const rawToken = typeof token === "string" ? token.trim() : "";

    if (!rawToken || rawToken.length < 32 || rawToken.length > 128) {
      return res.status(400).json({
        message: "Reset link is invalid or has expired.",
      });
    }

    if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`,
      });
    }

    const tokenHash = hashResetToken(rawToken);
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Atomically consume the single-use token so concurrent requests cannot both succeed.
    const updatedUser = await User.findOneAndUpdate(
      {
        resetPasswordTokenHash: tokenHash,
        resetPasswordExpiresAt: { $gt: new Date() },
        isActive: true,
      },
      {
        $set: {
          password: hashedPassword,
          resetPasswordTokenHash: null,
          resetPasswordExpiresAt: null,
          passwordChangedAt: new Date(),
        },
        $inc: { tokenVersion: 1 },
      },
      { returnDocument: "after" }
    ).select("_id");

    if (!updatedUser) {
      return res.status(400).json({
        message: "Reset link is invalid or has expired.",
      });
    }

    return res.status(200).json({
      message:
        "Password has been reset successfully. Please log in with your new password.",
    });
  } catch {
    return res.status(500).json({ message: "Failed to reset password" });
  }
};

module.exports = {
  registerUser,
  loginUser,
  forgotPassword,
  resetPassword,
  RESET_TOKEN_TTL_MINUTES,
};
