const User = require("../models/User");
const Course = require("../models/Course");
const { softDeleteCourse } = require("../services/courseDeletion.service");
const {
  getAdminStatsData,
  getEnrichedAdminCourses,
} = require("../services/analytics.service");
const {
  escapeRegex,
  parsePagination,
  buildPaginationMeta,
  parseSort,
} = require("../utils/pagination");
const { isValidObjectId, sanitizeUser } = require("../utils/validation");

const ALLOWED_ROLES = new Set(["student", "teacher", "admin"]);

const countActiveAdmins = async () =>
  User.countDocuments({ role: "admin", isActive: true });

const getAllUsers = async (req, res, next) => {
  try {
    const filter = {};

    if (req.query.role && ALLOWED_ROLES.has(req.query.role)) {
      filter.role = req.query.role;
    } else if (req.query.role && req.query.role !== "all") {
      return res.status(400).json({ message: "Invalid role filter" });
    }

    if (req.query.teacherRequestStatus === "requested") {
      filter.teacherRequestStatus = "requested";
    }

    if (req.query.isActive === "true") {
      filter.isActive = true;
    } else if (req.query.isActive === "false") {
      filter.isActive = false;
    }

    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";
    if (search) {
      const escaped = escapeRegex(search);
      filter.$or = [
        { name: { $regex: escaped, $options: "i" } },
        { email: { $regex: escaped, $options: "i" } },
      ];
    }

    const pagination = parsePagination(req.query, {
      defaultLimit: 10,
      maxLimit: 100,
    });
    const sort = parseSort(
      req.query.sort,
      {
        newest: { createdAt: -1, _id: -1 },
        oldest: { createdAt: 1, _id: 1 },
        name_asc: { name: 1, _id: 1 },
        name_desc: { name: -1, _id: -1 },
      },
      { createdAt: -1, _id: -1 }
    );

    let query = User.find(filter).sort(sort).lean();
    if (pagination.enabled) {
      query = query.skip(pagination.skip).limit(pagination.limit);
    }

    if (!pagination.enabled) {
      const users = await query;
      return res.json(users.map(sanitizeUser));
    }

    const [users, total, summaryAgg] = await Promise.all([
      query,
      User.countDocuments(filter),
      User.aggregate([
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            students: {
              $sum: { $cond: [{ $eq: ["$role", "student"] }, 1, 0] },
            },
            teachers: {
              $sum: { $cond: [{ $eq: ["$role", "teacher"] }, 1, 0] },
            },
            admins: {
              $sum: { $cond: [{ $eq: ["$role", "admin"] }, 1, 0] },
            },
            active: { $sum: { $cond: ["$isActive", 1, 0] } },
            pendingTeacherRequests: {
              $sum: {
                $cond: [
                  { $eq: ["$teacherRequestStatus", "requested"] },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
    ]);

    const summary = summaryAgg[0] || {
      total: 0,
      students: 0,
      teachers: 0,
      admins: 0,
      active: 0,
      pendingTeacherRequests: 0,
    };

    res.json({
      data: users.map(sanitizeUser),
      summary: {
        total: summary.total,
        students: summary.students,
        teachers: summary.teachers,
        admins: summary.admins,
        active: summary.active,
        pendingTeacherRequests: summary.pendingTeacherRequests,
      },
      pagination: buildPaginationMeta({ ...pagination, total }),
    });
  } catch (error) {
    next(error);
  }
};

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

const getAllCourses = async (req, res, next) => {
  try {
    const result = await getEnrichedAdminCourses(req.query);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const toggleCoursePublishModeration = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const course = await Course.findOne({
      _id: id,
      isDeleted: { $ne: true },
    }).populate("createdBy", "name email");

    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    if (typeof req.body?.isPublished === "boolean") {
      course.isPublished = req.body.isPublished;
    } else {
      course.isPublished = !course.isPublished;
    }

    await course.save();

    res.json({
      message: course.isPublished
        ? "Course published by admin"
        : "Course unpublished by admin",
      course,
    });
  } catch {
    res.status(500).json({ message: "Failed to update course publish status" });
  }
};

const deleteCourse = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    const archived = await softDeleteCourse(id, req.user.id);
    if (!archived) {
      return res.status(404).json({ message: "Course not found" });
    }

    res.json({
      message:
        "Course archived safely. Historical records and certificates are preserved.",
    });
  } catch {
    res.status(500).json({ message: "Failed to delete course" });
  }
};

const getAdminStats = async (_req, res) => {
  try {
    const stats = await getAdminStatsData();
    res.json(stats);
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
  toggleCoursePublishModeration,
  deleteCourse,
  getAdminStats,
};
