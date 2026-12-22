const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { isValidObjectId } = require("../utils/validation");

const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Not authorized, no token" });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ message: "Not authorized, no token" });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: "Not authorized, invalid token" });
  }

  if (!decoded?.id || !isValidObjectId(String(decoded.id))) {
    return res.status(401).json({ message: "Not authorized, invalid token" });
  }

  try {
    const user = await User.findById(decoded.id).select(
      "name email role isActive teacherRequestStatus tokenVersion passwordChangedAt"
    );

    if (!user) {
      return res
        .status(401)
        .json({ message: "Not authorized, account no longer exists" });
    }

    if (!user.isActive) {
      return res.status(403).json({
        message: "Account is disabled. Please contact an administrator.",
      });
    }

    const tokenVersion = typeof decoded.tv === "number" ? decoded.tv : 0;
    const currentVersion =
      typeof user.tokenVersion === "number" ? user.tokenVersion : 0;
    if (tokenVersion !== currentVersion) {
      return res.status(401).json({
        message: "Session expired due to security update. Please log in again.",
      });
    }

    if (user.passwordChangedAt && decoded.iat) {
      const changedAtSeconds = Math.floor(
        new Date(user.passwordChangedAt).getTime() / 1000
      );
      if (decoded.iat < changedAtSeconds) {
        return res.status(401).json({
          message: "Session expired after password change. Please log in again.",
        });
      }
    }

    req.user = {
      id: user._id.toString(),
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      teacherRequestStatus: user.teacherRequestStatus,
    };

    next();
  } catch (error) {
    next(error);
  }
};

module.exports = protect;
