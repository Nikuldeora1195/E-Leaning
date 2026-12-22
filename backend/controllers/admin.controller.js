const User = require("../models/User");
const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");
const { isValidObjectId, sanitizeUser } = require("../utils/validation");

const ALLOWED_ROLES = new Set(["student", "teacher", "admin"]);

const countActiveAdmins = async () =>
  User.countDocuments({ role: "admin", isActive: true });

/**
 * @desc Get all users
 * @route GET /api/admin/users
 * @access Admin
 */
const getAllUsers = async (_req, res) => {
  try {
    const users = await User.find();
    res.json(users.map(sanitizeUser));
  } catch {
    res.status(500).json({ message: "Failed to load users" });
  }
};

/**
 * @desc Update user role
 * @route PUT /api/admin/users/:id/role
 * @access Admin
 */
const updateUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body || {};

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    if (typeof role !== "string" || !ALLOWED_ROLES.has(role)) {
      return res.status(400).json({ message: "Invalid role value" });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (user._id.toString() === req.user.id && role !== "admin") {
      return res.status(400).json({
        message: "Administrators cannot demote their own account",
      });
    }

    if (user.role === "admin" && user.isActive && role !== "admin") {
      const activeAdmins = await countActiveAdmins();
      if (activeAdmins <= 1) {
        return res.status(400).json({
          message: "Cannot remove the last active administrator",
        });
      }
    }

    user.role = role;
    if (role === "teacher") {
      user.teacherRequestStatus = "approved";
    } else if (role !== "teacher" && user.teacherRequestStatus === "approved") {
      user.teacherRequestStatus = "none";
    }
    await user.save();

    res.json({ message: "User role updated", user: sanitizeUser(user) });
  } catch {
    res.status(500).json({ message: "Failed to update user role" });
  }
};

/**
 * @desc Approve or reject teacher access request
 * @route PUT /api/admin/users/:id/teacher-request
 * @access Admin
 */
const reviewTeacherRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const { action } = req.body || {};

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    if (action !== "approve" && action !== "reject") {
      return res.status(400).json({ message: "Invalid review action" });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (user.teacherRequestStatus !== "requested") {
      return res.status(400).json({ message: "No pending teacher request" });
    }

    if (user.role === "admin") {
      return res.status(400).json({
        message: "Cannot change an administrator's role via teacher review",
      });
    }

    if (action === "approve") {
      user.role = "teacher";
      user.teacherRequestStatus = "approved";
    } else {
      user.role = "student";
      user.teacherRequestStatus = "rejected";
    }

    await user.save();

    res.json({ message: "Teacher request updated", user: sanitizeUser(user) });
  } catch {
    res.status(500).json({ message: "Failed to review teacher request" });
  }
};

/**
 * @desc Enable / Disable user
 * @route PUT /api/admin/users/:id/status
 * @access Admin
 */
const toggleUserStatus = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (user._id.toString() === req.user.id && user.isActive) {
      return res.status(400).json({
        message: "Administrators cannot disable their own account",
      });
    }

    if (user.role === "admin" && user.isActive) {
      const activeAdmins = await countActiveAdmins();
      if (activeAdmins <= 1) {
        return res.status(400).json({
          message: "Cannot disable the last active administrator",
        });
      }
    }

    user.isActive = !user.isActive;
    await user.save();

    res.json({ message: "User status updated", user: sanitizeUser(user) });
  } catch {
    res.status(500).json({ message: "Failed to update user status" });
  }
};

/**
 * @desc Get all courses
 * @route GET /api/admin/courses
 * @access Admin
 */
const getAllCourses = async (_req, res) => {
  try {
    const courses = await Course.find().populate("createdBy", "name email");
    res.json(courses);
  } catch {
    res.status(500).json({ message: "Failed to load courses" });
  }
};

/**
 * @desc Delete course
 * @route DELETE /api/admin/courses/:id
 * @access Admin
 */
const deleteCourse = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const deleted = await Course.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: "Course not found" });
    }

    res.json({ message: "Course deleted" });
  } catch {
    res.status(500).json({ message: "Failed to delete course" });
  }
};

/**
 * @desc Admin dashboard stats
 * @route GET /api/admin/stats
 * @access Admin
 */
const getAdminStats = async (_req, res) => {
  try {
    const [
      totalUsers,
      totalStudents,
      totalTeachers,
      pendingTeacherRequests,
      totalCourses,
      totalEnrollments,
      completedEnrollments,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: "student" }),
      User.countDocuments({ role: "teacher" }),
      User.countDocuments({ teacherRequestStatus: "requested" }),
      Course.countDocuments(),
      Enrollment.countDocuments(),
      Enrollment.countDocuments({ isCompleted: true }),
    ]);

    const completionRate =
      totalEnrollments > 0
        ? Math.round((completedEnrollments / totalEnrollments) * 100)
        : 0;

    res.json({
      totalUsers,
      totalStudents,
      totalTeachers,
      pendingTeacherRequests,
      totalCourses,
      totalEnrollments,
      completionRate,
    });
  } catch {
    res.status(500).json({ message: "Failed to load admin stats" });
  }
};

module.exports = {
  getAllUsers,
  updateUserRole,
  reviewTeacherRequest,
  toggleUserStatus,
  getAllCourses,
  deleteCourse,
  getAdminStats,
};
