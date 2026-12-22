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
      "name email role isActive teacherRequestStatus"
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
